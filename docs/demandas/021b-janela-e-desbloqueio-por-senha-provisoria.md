---
id: 021b
titulo: Esquecer as senhas erradas antigas, proteger o resumo do e-mail e permitir que a senha provisória encerre o bloqueio de login
status: concluida
prioridade: MVP
depende_de: [021]
telas: ["Movia Login 1a (Login)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
criada_em: 2026-10-08
---

# 021-b — Esquecer as senhas erradas antigas, proteger o resumo do e-mail e permitir que a senha provisória encerre o bloqueio de login

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 021 bloqueia por 15 minutos a entrada com um e-mail depois de 5 senhas erradas seguidas (PR #12, aprovada pelo QA, aguardando merge). A Isabela pediu a um conselho de revisão que respondesse às perguntas P-1 a P-6 da 021, e as respostas estão registradas lá. **A 021 não muda.** O que ficou para depois está nesta demanda, que é **obrigatória antes de abrir o Movia na internet** (021, resposta à P-1).

Problemas que esta demanda resolve:
- **Falhas que nunca esquecem (021, P-2):** hoje, quem erra a senha uma vez por dia, sem acertar no meio, é bloqueado no 5º dia. E as linhas com 1 a 4 falhas, sem bloqueio, nunca são apagadas, então quem inventa e-mails faz a tabela crescer sem limite (021, "Débitos e riscos").
- **Resumo do e-mail reversível (achado do conselho, LGPD):** a tabela guarda `sha256(lower(btrim(email)))` (V12, `movia.resumo_do_email`). Quem tiver uma cópia da tabela e uma lista de e-mails conhecidos descobre quais deles erraram a senha, calculando o mesmo resumo para cada um.
- **Texto do bloqueio sem saída (021, P-4):** a mensagem diz a hora, mas não diz o fuso nem o que fazer se a pessoa esqueceu a senha.
- **Sem forma de encerrar o bloqueio (021, P-3):** o conselho descartou o botão "Desbloquear" e decidiu que definir uma senha provisória (009) encerra o bloqueio. Falta a capacidade de banco e de backend que a 009 vai chamar, e um procedimento para o suporte quando não há quem gere a senha.

O que já existe e continua valendo: tudo o que a 021 define, em especial o limite e o prazo (RN-3), a falha que bloqueia (RN-5), o bloqueio que não se prolonga nem confere a senha (RN-6), a resposta 429 com `Retry-After` (RN-7, salvo o texto do detalhe), o bloqueio só do e-mail sem derrubar sessões (RN-8), o alerta da tela 1a (RN-10), o log (RN-11), a tabela fechada para a aplicação (RN-12, ADR-022) e a contagem atômica (RN-13).

## Objetivo
Falhas com mais de 24 horas deixam de contar, o e-mail fica guardado num resumo que não se reverte sem um segredo do servidor, a mensagem de bloqueio diz o fuso e o que fazer, e existe uma forma segura de encerrar o bloqueio de um e-mail, pronta para a 009 usar e documentada para o suporte.

## Histórias
- Como usuário que erra a senha de vez em quando, quero que um erro de dias atrás não conte contra mim, para não ser bloqueado sem ter tentado várias vezes seguidas.
- Como dona do produto, quero que uma cópia da tabela de tentativas não revele quais e-mails erraram a senha, para cumprir a LGPD antes de abrir o Movia na internet.
- Como usuário bloqueado, quero saber o horário em Brasília e a quem pedir uma nova senha, para não ficar tentando à toa.
- Como admin da empresa, quero que a senha provisória que eu gero já libere a entrada da pessoa, para ela não esperar o bloqueio vencer (a tela é da 009).
- Como suporte da plataforma, quero um procedimento escrito para encerrar o bloqueio e entender os casos mais comuns, para atender quem não tem a quem pedir uma senha nova.

## Regras de negócio

**Janela de 24 horas**
- **RN-1** **Falha antiga não conta.** Uma falha que chega **mais de 24 horas depois da falha anterior** do mesmo e-mail recomeça a contagem: ela passa a ser a falha número 1. Exatamente 24 horas depois ainda conta como seguida. "Falha anterior" é a última que contou: as tentativas recusadas durante um bloqueio (021, RN-6) não contam e não renovam a janela. A janela vale para os mesmos casos que contam como falha (021, RN-2), inclusive e-mail sem conta. Esta regra substitui a última frase da RN-4 da 021 ("Não há janela de tempo…"); as três situações que zeram o contador continuam valendo. _(fonte: 021, resposta à P-2)_
- **RN-2** **A janela não mexe no bloqueio.** Um bloqueio vigente termina só quando vence (ou pela RN-10), mesmo que a falha que o começou tenha mais de 24 horas (caso de um prazo configurado maior que a janela). Início, duração, mensagem e `Retry-After` do bloqueio seguem a 021 (RN-5 a RN-8). _(fonte: 021, resposta à P-2: "nada muda no bloqueio")_
- **RN-3** **Configurável** como o limite e o prazo da 021 (RN-3): uma propriedade da aplicação, com padrão de **24 horas**, igual para todo o Movia. Valor vazio, zero, negativo ou que não seja uma duração impede o backend de subir, como os valores inválidos de limite e prazo da 021. Nome sugerido: `movia.login.janela` (variável `MOVIA_LOGIN_JANELA`); o dev confirma o nome na ADR. _(fonte: pedido da Isabela, 08/10/2026; nome: [HIPÓTESE])_
- **RN-4** **Limpeza.** A limpeza periódica da 021 (de hora em hora) continua apagando os bloqueios vencidos e passa a apagar também as linhas **sem bloqueio vigente** cuja última falha tem **mais de 24 horas** (o valor da janela). Ela nunca apaga:
  - uma linha com bloqueio vigente, qualquer que seja a idade da falha que o começou;
  - uma linha com falha dentro da janela (24 horas ou menos).

  Apagar uma linha antiga tem o mesmo efeito da RN-1 (a próxima falha é a número 1), então o resultado da contagem é o mesmo com ou sem a limpeza ter rodado. _(fonte: 021, resposta à P-2)_

**Resumo do e-mail**
- **RN-5** **Normalização do e-mail para a contagem,** nesta ordem:
  1. forma Unicode **NFKC** (formas equivalentes viram uma só: letra acentuada composta ou decomposta, letras de largura total, espaço não separável);
  2. sem espaços nas pontas;
  3. minúsculas, com o mesmo resultado qualquer que seja o idioma configurado no servidor.

  A normalização não tira acentos: "joão" e "joao" são e-mails diferentes. Ela vale só para a chave da contagem; a busca da conta no login continua como na 002 (RN-1). _(fonte: achado do conselho, 08/10/2026; busca da conta inalterada: [HIPÓTESE], para não mudar o login fora do escopo)_
- **RN-6** **Resumo com segredo.** A tabela de tentativas guarda só o **HMAC-SHA256** do e-mail normalizado (RN-5), calculado com um segredo do servidor. Ela não guarda o e-mail legível, nem o SHA-256 sem segredo, nem a senha. A função `movia.resumo_do_email` da V12, que calcula o SHA-256 sem segredo, deixa de existir, e o procedimento de liberação da ADR-022 (`DELETE … WHERE email_resumo = movia.resumo_do_email(…)`) é substituído pelo da RN-14. _(fonte: achado do conselho, 08/10/2026)_
- **RN-7** **O segredo:**
  - vem de uma variável de ambiente do servidor, sem valor padrão na configuração da aplicação: sem ela, o backend não sobe, com uma mensagem que cita o nome da variável;
  - com menos de 32 caracteres, o backend também não sobe [HIPÓTESE: tamanho mínimo para um segredo de HMAC-SHA256];
  - para o ambiente local e os testes, o dev decide de onde vem o valor (por exemplo, `.env.example` e a configuração dos testes), desde que seja claramente fictício e nunca usado fora deles;
  - nunca aparece no log da aplicação, em resposta da API, no repositório (salvo o valor fictício de desenvolvimento e teste) nem em tabela ou função que o papel da aplicação consiga ler.

  Nome sugerido: `MOVIA_LOGIN_SEGREDO`; o dev confirma na ADR. _(fonte: pedido da Isabela, 08/10/2026; PROMPT-DEV §7, "sem segredos no código")_
- **RN-8** **Descarte das linhas antigas.** A migração V15 apaga todas as linhas da tabela de tentativas, porque elas foram gravadas com o resumo antigo e nunca mais seriam encontradas. Efeito aceito: cada e-mail perde, no máximo, uma contagem em andamento ou um bloqueio vigente, porque esses dados são passageiros (duram no máximo 24 horas ou até o fim do bloqueio). **Trocar o segredo tem o mesmo efeito:** as contagens e os bloqueios em andamento são esquecidos, e as linhas antigas ficam órfãs até a limpeza apagá-las (RN-4). _(fonte: pedido da Isabela, 08/10/2026)_

**Mensagem do bloqueio**
- **RN-9** **Novo texto do 429.** O título continua "Muitas tentativas de entrada.". O detalhe passa a ser:

  "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa."

  HH:MM segue a 021 (RN-7): fim do bloqueio no horário de Brasília (`America/Sao_Paulo`), em 24 h, qualquer que seja o fuso do servidor, arredondado para o minuto seguinte se o fim cair no meio de um minuto. O `Retry-After` não muda. A resposta continua a mesma, na forma, para e-mail com ou sem conta. A tela 1a mostra o título e o detalhe vindos da API (021, RN-10), sem texto fixo; os testes de unidade e de ponta a ponta da tela passam a esperar o texto novo. _(fonte: 021, resposta à P-4)_

**Encerrar o bloqueio**
- **RN-10** **Capacidade "encerrar o bloqueio e zerar as falhas de um e-mail".** Depois dela, o e-mail fica como se nunca tivesse errado: sem bloqueio e com a contagem em zero. Ela:
  - vale para e-mail com ou sem conta, normalizado como na RN-5;
  - com um e-mail sem falhas nem bloqueio, não faz nada e não dá erro;
  - mexe só naquele e-mail: outros e-mails continuam com as suas falhas e os seus bloqueios;
  - não mexe na senha, na conta, nos vínculos nem nas sessões abertas (encerrar sessões, quando for o caso, é da 009, RN-10).

  _(fonte: 021, resposta à P-3)_
- **RN-11** **Como ela é oferecida:**
  - uma **função do banco com privilégio**, no padrão da ADR-022: recebe um e-mail, não lista e-mails e não devolve e-mail nem resumo (no máximo, se havia falhas ou bloqueio para aquele e-mail). O papel da aplicação e o papel dono podem executá-la. O papel da aplicação continua sem ler, inserir, alterar ou apagar nada diretamente na tabela (021, RN-12);
  - um **método no backend** que chama essa função, para a 009 usar quando o administrador definir uma senha provisória.

  **Nenhuma rota da API** encerra bloqueio, zera falhas, consulta o contador ou lista e-mails (continua a RN-9 da 021). Esta demanda não chama o método a partir de nenhuma tela nem rota. _(fonte: 021, resposta à P-3; pedido da Isabela, 08/10/2026)_
- **RN-12** **Log.** Cada chamada ao método do backend grava no log da aplicação a linha "Tentativas de login zeradas para di***@exemplo.com.br", com o e-mail mascarado como na 021 (RN-11) e sem o segredo. Nada vai para o histórico de empresa: quem gera a senha provisória já fica no histórico pela 009 (RN-12). _(fonte: 003 RN-9; texto: [HIPÓTESE])_
- **RN-13** **Senha provisória.** Esta regra substitui a última frase da RN-9 da 021 ("Gerar uma nova senha provisória (009) também não desbloqueia"): quando a 009 chamar o método da RN-11, definir uma senha provisória passa a encerrar o bloqueio e zerar as falhas daquele e-mail. Até a 009 fazer essa chamada, nada muda no comportamento visível. Não haverá botão "Desbloquear": como o usuário é global (ADR-016), desbloquear na empresa A liberaria também na B. _(fonte: 021, resposta à P-3)_

**Suporte e documentação**
- **RN-14** **Procedimento do suporte**, num documento novo `docs/suporte.md`, sem tela. Ele diz:
  - **quando usar:** quando não há quem gere uma senha provisória pela 009, ou quando a pessoa sabe a senha e não pode esperar o bloqueio vencer. Exemplos: o próprio diretor que é o admin da empresa, ou a equipe Movia (admin do sistema);
  - **confirmar a identidade** de quem pede por um canal já conhecido da equipe Movia (por exemplo, ligar de volta para o telefone do contrato), nunca só pelo canal por onde chegou o pedido [HIPÓTESE];
  - **como encerrar:** com o papel dono (`movia_owner`), chamando **a mesma função** da RN-11, com o passo a passo e o comando, incluindo como usar o segredo (RN-7) sem gravá-lo em arquivo do repositório;
  - **como saber se um e-mail está bloqueado e até quando:** pela linha "Login bloqueado por tentativas para di***@…" no log (o e-mail mascarado pode coincidir entre pessoas, então serve como pista) ou por uma consulta com o papel dono que, dado um e-mail, mostra se há bloqueio e até que horas (horário de Brasília);
  - **registrar o atendimento:** quem pediu, como a identidade foi confirmada, quem executou e quando, no registro de atendimentos da equipe Movia [HIPÓTESE: o lugar desse registro é decisão da equipe Movia], porque o procedimento pelo banco não deixa histórico no Movia;
  - **como trocar o segredo** e o efeito disso (RN-8), para quando houver suspeita de vazamento [HIPÓTESE].

  _(fonte: 021, resposta à P-3; pedido da Isabela, 08/10/2026)_
- **RN-15** **Guia de casos**, no mesmo documento, cada caso com "o que a pessoa vê", "por que acontece" e "o que fazer":
  - **Conta inativa:** a pessoa recebe "E-mail ou senha incorretos." mesmo com a senha certa (002, RN-7) e, na 5ª tentativa, o bloqueio, sem entender por quê. Encerrar o bloqueio não resolve: o responsável da empresa precisa conferir se o acesso dela está ativo (tela de usuários, 008 e 010).
  - **Login compartilhado** (por exemplo, `operacao@`): o erro de uma pessoa bloqueia todas que usam o mesmo e-mail. Orientação: esperar o prazo e recomendar um acesso por pessoa, porque o histórico registra quem fez cada coisa (003).
  - **Integração ou aparelho que repete a senha antiga** (navegador, celular ou sistema com a senha salva): o dono é bloqueado de novo logo depois de cada vencimento, sem ter errado. Orientação: achar e atualizar a senha salva. Gerar senha provisória ou encerrar o bloqueio não adianta enquanto o aparelho continuar tentando.
  - **Esqueceu a senha:** o responsável da empresa gera uma senha provisória (009), o que já encerra o bloqueio (RN-13). Se a pessoa é o próprio admin da empresa, quem gera é a equipe Movia como admin do sistema (009, RN-8).
  - **Como saber se um e-mail está bloqueado:** remete à RN-14.

  _(fonte: casos levantados pelo conselho de revisão, 08/10/2026)_
- **RN-16** **Registro das decisões:**
  - a ADR do login (ADR-022 emendada ou ADR-023, à escolha do dev) passa a descrever a janela, o HMAC com segredo, a normalização, a nova limpeza, a função de encerrar o bloqueio, os nomes das propriedades e das variáveis, e remete a `docs/suporte.md` no lugar do `DELETE` com `resumo_do_email`;
  - a mesma ADR registra a **condição para abrir o Movia na internet:** limite de tentativas por IP no proxy reverso e esta demanda (021-b) entregue;
  - `docs/suporte.md` entra na tabela "Por onde começar" do `README.md` e na "Estrutura" de `docs/regras.md`.

  _(fonte: 021, resposta à P-1; pedido da Isabela, 08/10/2026)_

## Critérios de aceite
Relógio dos testes de backend: **08/10/2026, 10:00:00** (fuso `America/Sao_Paulo`), controlado pelo teste, salvo quando o CA diz outra data. Valores padrão (5 falhas, 15 minutos, janela de 24 horas), salvo quando o CA diz outros. Cada teste começa sem nenhuma falha registrada e com um segredo de teste fixo. "Senha certa" é a da conta usada no teste. Como na 021 (Notas do dev), os papéis do seed citados abaixo podem ser reproduzidos por usuários criados no teste; nesse caso, o e-mail mascarado do log muda junto. "Detalhe novo das HH:MM" quer dizer "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.".

**Janela de 24 horas**
- **CA-1** (falha com 23h59 conta) Dado o Sr. Lessa (`diretor.lessa@exemplo.com.br`), Quando erra a senha em 08/10 às 10:00, 10:01, 10:02 e 10:03, Então as 4 respostas são 401. Quando erra de novo em **09/10 às 10:02** (23h59 depois da anterior), Então recebe 429 com o detalhe novo das 10:17 e `Retry-After: 900`.
- **CA-2** (falha com 24h01 recomeça) Dado as mesmas 4 falhas do CA-1, Quando o Sr. Lessa erra em **09/10 às 10:04** (24h01 depois da anterior), Então recebe 401. Quando erra às 10:05, 10:06 e 10:07, Então recebe 401 nas três (a contagem recomeçou em 1). Quando erra às 10:08, Então recebe 429 com o detalhe novo das 10:23.
- **CA-3** (conta desde a anterior, e não desde a primeira; 24h00 conta) Dado `ninguem@exemplo.com.br`, sem conta, Quando erra em 08/10 às 10:00, 09/10 às 09:00, 10/10 às 08:00 e 11/10 às 07:00 (23 horas entre uma e outra), Então as 4 respostas são 401. Quando erra em **12/10 às 07:00** (exatamente 24 horas depois da anterior), Então recebe 429.
- **CA-4** (a janela não encerra o bloqueio) Dado o backend configurado no teste com prazo de bloqueio de **48 horas**, e o Sr. Lessa bloqueado pela 5ª falha em 08/10 às 10:00, Quando tenta com a **senha certa** em 09/10 às 10:01 (24h01 depois da falha que bloqueou), Então recebe 429 com `Retry-After: 86340`, e nenhuma sessão é criada. Quando tenta com a senha certa em 10/10 às 10:00, Então entra.
- **CA-5** (janela configurável) Dado o backend configurado no teste com limite de **2** falhas, prazo de **1 minuto** e janela de **1 minuto**, Quando o Sr. Lessa erra às 10:00:00, Então recebe 401. Quando erra às 10:01:01, Então recebe 401 (recomeçou). Quando erra às 10:01:30, Então recebe 429 com o detalhe novo das 10:03 e `Retry-After: 60`. Dado a janela configurada como `0`, `-1h` ou `abc`, Quando o backend sobe, Então ele não sobe, como com os valores inválidos de limite e prazo da 021, e a mensagem de erro cita a propriedade. Sem configuração, a janela é de 24 horas (CA-1 e CA-2).

**Limpeza**
- **CA-6** (o que a limpeza apaga e o que mantém) Dado as linhas abaixo, gravadas pelo próprio teste com instantes no passado (por e-mails sem conta), e a limpeza executada em 08/10 às 10:00:

  | E-mail | Situação | Depois da limpeza |
  |---|---|---|
  | `a.limpeza@exemplo.com.br` | 2 falhas, a última em 07/10 às 09:59 (24h01 antes) | apagada |
  | `b.limpeza@exemplo.com.br` | 2 falhas, a última em 07/10 às 10:01 (23h59 antes) | mantida |
  | `c.limpeza@exemplo.com.br` | bloqueada em 08/10 às 09:50, até 10:05 (vigente) | mantida |
  | `d.limpeza@exemplo.com.br` | bloqueada em 08/10 às 09:30, até 09:45 (vencido) | apagada |
  | `e.limpeza@exemplo.com.br` | bloqueada com prazo de 48 horas em 07/10 às 09:00, até 09/10 às 09:00 (vigente, falha com 25 horas) | mantida |

  Então a consulta pelo papel dono mostra exatamente 3 linhas. E, às 10:00:
  - `a.limpeza` erra 4 vezes e recebe 401 nas 4 (recomeçou);
  - `b.limpeza` erra 3 vezes e recebe 401, 401 e 429 (manteve as 2 falhas);
  - `c.limpeza` tenta e recebe 429 com o detalhe novo das 10:05;
  - `e.limpeza` tenta e recebe 429.

**Resumo do e-mail**
- **CA-7** (formas equivalentes do mesmo e-mail) Dado o e-mail sem conta `joão.teste@exemplo.com.br`, Quando erra a senha uma vez com cada forma abaixo, nesta ordem, Então as 4 primeiras respostas são 401 e a 5ª é 429. Quando tenta em seguida com a forma 1, Então recebe 429.
  1. `joão.teste@exemplo.com.br`, com "ã" composto (U+00E3);
  2. `joa` + til combinante (U+0303) + `o.teste@exemplo.com.br` (decomposto);
  3. `  JOÃO.Teste@Exemplo.com.br  ` (espaços nas pontas e maiúsculas);
  4. espaço não separável (U+00A0) + `joão.teste@exemplo.com.br`;
  5. `ｊｏãｏ.teste@exemplo.com.br`, com "j" e "o" de largura total (U+FF4A e U+FF4F).

  E, num teste de unidade do cálculo do resumo, as 5 formas dão o mesmo resumo, e `joao.teste@exemplo.com.br` (sem til) dá um resumo diferente.
- **CA-8** (outro segredo, outro resumo) Dado o e-mail `diretor.lessa@exemplo.com.br`, Quando o resumo é calculado duas vezes com o mesmo segredo, Então os dois são iguais. Quando é calculado com um segundo segredo, Então é diferente. Dado o Sr. Lessa com 4 falhas gravadas com o primeiro segredo, Quando o backend passa a usar o segundo segredo e ele erra mais 4 vezes, Então as 4 respostas são 401, e a 5ª falha com o segundo segredo recebe 429 (a troca do segredo esqueceu as falhas, RN-8).
- **CA-9** (sem SHA-256 puro) Dado uma falha de `diretor.lessa@exemplo.com.br`, Quando o papel dono lê a tabela de tentativas, Então:
  - há exatamente uma linha, e o resumo dela é diferente de `sha256('diretor.lessa@exemplo.com.br')` (texto em UTF-8) e diferente do SHA-256 do e-mail como foi digitado;
  - nenhuma coluna da tabela guarda o e-mail em texto;
  - a função `movia.resumo_do_email(text)` não existe mais no banco.
- **CA-10** (segredo obrigatório e fora do log) Dado o backend sem a variável do segredo e sem nenhum valor de teste ou local, Quando ele sobe, Então não sobe, e a mensagem de erro cita o nome da variável. Dado um segredo com 31 caracteres, Então também não sobe. Dado o log da aplicação capturado durante os testes de backend desta demanda, Quando ele é lido, Então nenhuma linha contém o valor do segredo de teste.
- **CA-11** (linhas antigas descartadas) Dado um banco migrado até a V12, com uma linha de bloqueio vigente e uma com 3 falhas, gravadas pelo resumo antigo, Quando as migrações seguintes são aplicadas, Então a tabela de tentativas fica sem nenhuma linha.

**Mensagem do bloqueio**
- **CA-12** (texto novo na API) Dado o Sr. Lessa, Quando erra a senha 5 vezes às 10:00, Então a 5ª resposta é 429 em `ProblemDetail` pt-BR, com o título "Muitas tentativas de entrada.", o detalhe "Tente novamente às 10:15 (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa." e `Retry-After: 900`. Dado `ninguem@exemplo.com.br`, Quando erra 5 vezes às 10:00, Então a 5ª resposta tem o mesmo código, o mesmo corpo e o mesmo cabeçalho.
- **CA-13** (fuso e arredondamento) Dado o servidor com fuso UTC, Quando o bloqueio começa às 13:00:00 UTC (10:00 em Brasília), Então o detalhe começa com "Tente novamente às 10:15 (horário de Brasília).". Dado um bloqueio que começa às 10:00:20 (Brasília), Então o detalhe começa com "Tente novamente às 10:16 (horário de Brasília)." e o cabeçalho é `Retry-After: 900`.
- **CA-14** (tela 1a) Dado a tela de login com a API respondendo 429 com o título e o detalhe do CA-12, Quando o usuário clica em "Entrar", Então o alerta de erro (`role="alert"`) mostra "Muitas tentativas de entrada." e "Tente novamente às 10:15 (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.", e o resto do comportamento do CA-16 da 021 continua igual (senha sem borda vermelha, e-mail mantido, campos e botão liberados, sem "Não foi possível entrar agora.", alerta que continua enquanto a pessoa digita).
- **CA-15** (ponta a ponta) Dado o teste de ponta a ponta da 021 (CA-17), com um e-mail sem conta diferente a cada execução, Quando erra a 5ª senha na tela 1a, Então vê "Muitas tentativas de entrada.", "Tente novamente às HH:MM (horário de Brasília)." e "Se esqueceu a senha, peça uma nova ao responsável da sua empresa.", com HH:MM como na 021 (hora local da 5ª tentativa mais 15 minutos, arredondada para cima). O teste continua no job "Ponta a ponta" do CI, sem usar e-mail do seed.

**Encerrar o bloqueio**
- **CA-16** (encerra o bloqueio e zera) Dado o Sr. Lessa bloqueado pela 5ª falha às 10:00, Quando o método do backend da RN-11 é chamado com o e-mail dele às 10:05, Então, às 10:05, a senha certa entra direto na Irmãos Lessa. Quando ele sai e erra a senha 4 vezes, Então as 4 respostas são 401, e a 5ª é 429 com o detalhe novo das 10:20.
- **CA-17** (sem bloqueio, e e-mail sem linha) Dado `ninguem@exemplo.com.br` com 3 falhas e sem bloqueio, Quando o método é chamado com " NINGUEM@exemplo.com.br " (normalizado, RN-5), Então a pessoa erra mais 4 vezes e recebe 401 nas 4, e a 5ª é 429. Dado `nunca.tentou@exemplo.com.br`, sem nenhuma falha, Quando o método é chamado, Então não há erro, e a quantidade de linhas na tabela (pelo papel dono) é a mesma antes e depois.
- **CA-18** (só aquele e-mail) Dado o Sr. Lessa e `ninguem@exemplo.com.br` bloqueados às 10:00, e `outro.ninguem@exemplo.com.br` com 3 falhas, Quando o método é chamado com o e-mail do Sr. Lessa, Então `ninguem@exemplo.com.br` continua recebendo 429 com o detalhe novo das 10:15, e `outro.ninguem@exemplo.com.br` erra mais 2 vezes e recebe 401 e 429 (manteve as 3 falhas).
- **CA-19** (tabela fechada; nada lista) Dado o papel de banco da aplicação, Quando ele tenta, por query nativa, ler, inserir, alterar ou apagar linhas na tabela de tentativas, Então o banco recusa cada operação (021, CA-13). Quando ele executa a função de encerrar com um e-mail, Então consegue. E:
  - a lista das funções que o papel da aplicação pode executar sobre as tentativas está na ADR (RN-16), e o teste confere essa lista no catálogo do banco;
  - cada uma dessas funções recebe um e-mail ou um instante e devolve no máximo uma linha, sem e-mail e sem resumo;
  - a documentação OpenAPI não tem nenhuma rota que encerre bloqueio, zere, consulte ou liste tentativas.
- **CA-20** (log e histórico) Dado o CA-16, Quando o log da aplicação é lido, Então há a linha "Tentativas de login zeradas para di***@exemplo.com.br", e nenhuma linha contém o e-mail completo, a senha ou o segredo. E a quantidade de registros no histórico da empresa do usuário e de uma segunda empresa é a mesma antes e depois da chamada.

**Suporte e documentação**
- **CA-21** (procedimento do suporte, passo manual) Dado o backend local, Quando o QA segue `docs/suporte.md` ao pé da letra:
  1. erra 5 vezes a senha de um usuário do seed local (por exemplo, `julio.ramos@exemplo.com.br`) na tela 1a;
  2. usa a consulta de "como saber se está bloqueado", com o papel dono, e vê que o e-mail está bloqueado até a hora mostrada na tela (horário de Brasília);
  3. encerra o bloqueio pelo procedimento, com o papel dono;
  4. repete a consulta e vê que não há bloqueio;
  5. entra com a senha certa na tela 1a;

  Então cada passo funciona sem nenhum comando fora do documento, e o segredo não precisou ser gravado em arquivo do repositório.
- **CA-22** (documentos) Dado o fim da demanda, Quando se abrem os documentos, Então:
  - `docs/suporte.md` tem o procedimento da RN-14 e os cinco casos da RN-15, cada um com "o que a pessoa vê", "por que acontece" e "o que fazer";
  - a ADR do login (RN-16) descreve a janela, o HMAC com segredo, a normalização, a limpeza, a função de encerrar, os nomes das propriedades e variáveis, e a condição para abrir o Movia na internet (limite por IP no proxy reverso e a 021-b entregue);
  - nenhum documento ensina mais a liberar um e-mail com `DELETE … movia.resumo_do_email(…)`;
  - `docs/suporte.md` aparece no `README.md` ("Por onde começar") e em `docs/regras.md` ("Estrutura").

**A 021 continua valendo**
- **CA-23** (sem regressão) Dado os testes da 021 (`BloqueioDeLoginTest`, `BloqueioConfiguravelTest`, `RespostaDoBloqueioTest`, `entrar.spec.ts` "021 CA-16" e `e2e/bloqueio-021.spec.ts`), Quando rodam depois desta demanda, Então todos passam, nenhum foi removido ou desligado, e as únicas mudanças nas asserções são o texto do detalhe do 429 (021, CA-2, CA-3, CA-14, CA-15, CA-16 e CA-17). Os demais testes de backend, de frontend e de ponta a ponta continuam passando no CI.

**Não se aplica nesta demanda:**
- isolamento entre empresas além do CA-19 e do CA-20: a tabela é global e não tem dado de empresa (ADR-022);
- permissões por perfil: o login é igual para todos os perfis (021), e a capacidade de encerrar não tem rota nem tela;
- estados de vazio e carregando novos, e sem conexão no app do motorista;
- formatos pt-BR além da hora em 24 h com o fuso escrito (CA-12, CA-13).

## Dados de teste
- **Seed local** (002, 006 e 007). Não há dado de negócio: o `docs/design/dados-ficticios.json` não é usado.

  | Usuário | Usado em |
  |---|---|
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | CA-1, CA-2, CA-4, CA-5, CA-8, CA-9, CA-12, CA-16, CA-18, CA-20 |
  | Júlio Ramos (`julio.ramos@exemplo.com.br`, tráfego), só no passo manual, no banco local | CA-21 |

  Nos testes automatizados, vale o padrão da 021: usuários criados no teste com os mesmos papéis.
- **E-mails sem conta:** `ninguem@exemplo.com.br` (CA-3, CA-12, CA-17, CA-18), `outro.ninguem@exemplo.com.br` (CA-18), `nunca.tentou@exemplo.com.br` (CA-17), `joão.teste@exemplo.com.br` e as suas cinco formas (CA-7), `a.limpeza@` a `e.limpeza@exemplo.com.br` (CA-6). No ponta a ponta, um e-mail sem conta diferente a cada execução (CA-15).
- **Configurações de teste:** prazo de 48 horas (CA-4, `e.limpeza` no CA-6); limite 2, prazo 1 minuto e janela 1 minuto (CA-5); dois segredos fictícios diferentes, com pelo menos 32 caracteres (CA-8), e um com 31 (CA-10).
- **Banco na V12** com linhas gravadas pelo resumo antigo (CA-11).
- **Duas empresas** criadas no teste: contagem do histórico antes e depois (CA-20).

## Fora do escopo
- **Botão "Desbloquear"** para qualquer perfil: descartado pelo conselho (021, P-3), porque o usuário é global e desbloquear na empresa A liberaria também na B.
- **A 009 chamar o método de encerrar** quando o administrador define uma senha provisória, e a troca da senha provisória contar falhas no mesmo contador: ficam na **009** (a Isabela avisa a sessão dela).
- **Aviso por e-mail** ao dono da conta bloqueada: fica na **020**, com as regras da resposta à P-5 da 021 (só conta existente e ativa, só na falha que começa o bloqueio, no máximo 1 aviso a cada 24 horas, sem link de ação).
- **Limite de tentativas por IP ou por rede:** fica na **infraestrutura** (proxy reverso). Esta demanda só registra a condição de abertura (RN-16).
- **Captcha** e **autenticação de dois fatores.**
- **Tela ou rota** para consultar, listar, zerar ou encerrar bloqueios, inclusive para o admin do sistema.
- **Normalizar Unicode na busca da conta** do login (002, RN-1): só a chave da contagem muda (RN-5).
- **Mudanças no bloqueio** (limite, prazo, bloqueio progressivo ou permanente) e nas sessões abertas.
- **Mudanças no arquivo da 021:** ela não é editada; o que muda nela está dito aqui (RN-1 substitui a última frase da RN-4; RN-13 substitui a última frase da RN-9; RN-9 muda o detalhe da RN-7).

## Perguntas em aberto
Nenhuma. As decisões vieram das respostas às P-1 a P-5 da 021. As hipóteses (tamanho mínimo do segredo, textos de log, confirmação de identidade e registro do atendimento pelo suporte, busca da conta sem Unicode, nomes das propriedades) estão marcadas como [HIPÓTESE] e não impedem o desenvolvimento.

## Notas do analista
- **Tamanho estimado:** P a M (cerca de 1,5 dia): migração V15 (descarte, coluna ou forma de saber a última falha, troca do resumo, funções novas ou alteradas), cálculo do resumo com segredo e normalização, janela na contagem e na limpeza, função e método de encerrar, troca do texto do 429 e dos testes da 021, e os documentos (`docs/suporte.md`, ADR, README, regras). Não há corte sensato, porque tudo é condição para abrir na internet. Se apertar, o texto do 429 (RN-9) é a parte mais independente e pode ir num PR separado.
- **Numeração da migração:** **V15**. A V13 e a V14 continuam reservadas para a 009 e a 010 (Notas do dev da 021), e a V16 e a V17 ficam com a 011 (Motoristas), combinado entre as sessões em 08/10/2026. A V12 ainda não está na `main`, mas já foi aprovada no PR #12, então esta demanda não a altera: tudo vai na V15.
- **Onde calcular o resumo:** é decisão do dev (no backend ou no banco), registrada na ADR. Em qualquer caso, o segredo não pode chegar ao papel da aplicação por tabela ou função legível (RN-7), e o procedimento do suporte precisa conseguir usar a mesma função com o papel dono (RN-14). Se o segredo for passado ao banco como parâmetro, vale conferir que ele não vai para o log do banco.
- **Normalização só na chave (RN-5):** quem digita o próprio e-mail numa forma Unicode equivalente, mas diferente (por exemplo, com letra de largura total), conta falha no mesmo contador da conta verdadeira, mas o login não acha a conta (401). É raro e só deixa a proteção mais rígida. Se um dia isso incomodar, a busca da conta passa a usar a mesma normalização, em outra demanda.
- **Prazo maior que a janela:** a mensagem mostra só HH:MM, sem a data. Com o prazo padrão (15 minutos) isso não importa. O CA-4 usa 48 horas só para provar que a janela não encerra o bloqueio; na prática, o prazo deve ficar em minutos.
- **Diretor-admin bloqueado:** se ele esqueceu a senha, a equipe Movia, como admin do sistema, pode gerar uma senha provisória pela 009 (RN-8), o que já encerra o bloqueio. O procedimento pelo banco (RN-14) serve para quem sabe a senha e não pode esperar, para a própria equipe Movia, e para o período antes de a 009 chamar o método.
- **Manual da 021:** o passo 3 de "Como testar manualmente" da 021 usa `resumo_do_email`, que deixa de existir. Como a 021 não é editada, o lugar certo passa a ser `docs/suporte.md`.
- **Ligação:**
  - 021: completa as respostas às P-1 a P-4;
  - 009: chama o método da RN-11 ao definir a senha provisória e faz a troca da senha provisória contar falhas no mesmo contador;
  - 020: aviso por e-mail (021, P-5);
  - infraestrutura: limite por IP no proxy reverso, junto com esta demanda, antes de abrir na internet.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V15, ADR-023):** apaga as linhas da V12 (RN-8), troca as funções da V12 por versões que recebem também o segredo e acrescenta a coluna `ultima_falha`.
  - `resumo_do_email_com_segredo(email, segredo)`: HMAC-SHA256 (`pgcrypto`, já instalado pelo script de papéis) de `lower(btrim(normalize(email, NFKC)) COLLATE pg_c_utf8)` (RN-5 e RN-6). Fica fechada para a aplicação; só as funções abaixo a usam.
  - `registrar_falha_de_login(email, segredo, agora, limite, prazo, janela)`: a lógica da V12 mais a janela (RN-1): sem bloqueio vigente e com a última falha há mais que a janela, a contagem recomeça em 1. Recusa durante bloqueio não mexe em `ultima_falha`.
  - `fim_do_bloqueio_de_login`, `confirmar_senha_certa`: as da V12, com o segredo.
  - `encerrar_bloqueio_de_login(email, segredo)`: apaga a linha do e-mail e diz se havia uma (RN-10 e RN-11).
  - `limpar_tentativas_de_login(agora, janela)`: bloqueios vencidos e linhas sem bloqueio com a última falha fora da janela (RN-4).
  - `resumo_do_email(text)` deixa de existir.
- **Onde fica o segredo:** só na variável `MOVIA_LOGIN_SEGREDO` do servidor. O backend o passa às funções como parâmetro de cada chamada (nunca no texto do SQL); o banco não o guarda em tabela, função nem configuração. Assim o resumo tem um só cálculo, no banco, e o suporte usa as mesmas funções com o papel dono (RN-14).
- **Backend (`empresas.internal`):** `ConfiguracaoDoLogin` ganha `janela` (padrão 24h) e `segredo` (sem padrão, pelo menos 32 caracteres, nunca no `toString`); `TentativasDeLogin` passa segredo e janela às funções, ganha `encerrarBloqueio(email)` com o log da RN-12 e a limpeza nova; `ErroDeAcesso.bloqueado` com o detalhe novo (RN-9).
- **Frontend:** só os textos esperados nos testes da 021 (`entrar.spec.ts` e `e2e/bloqueio-021.spec.ts`).
- **Configuração:** segredo fictício em `.env.example`, nos testes (`TesteIntegrado`) e no job de ponta a ponta do CI.
- **Documentos:** `docs/suporte.md` (novo), ADR-023, ADR-022 remetendo à 023, `README.md` e `docs/regras.md`.
- **Riscos:** o segredo trafega até o banco em cada login, como parâmetro; com o log padrão do Postgres ele não é gravado, mas ligar `log_statement`/`log_min_duration_statement` em produção exige `log_parameter_max_length = 0` (registrado na ADR). A V15 exige `pgcrypto` e Postgres 17 ou mais novo (`pg_c_utf8`).

## Notas do dev
Branch: `demanda/021b-janela-e-desbloqueio-por-senha-provisoria` (parte da branch da 021, PR #12). Migração **V15**. **ADR-023** (a ADR-022 ganhou só uma nota de remissão e perdeu o `DELETE … resumo_do_email`).

**Critério → teste** (backend em `backend/src/test/java/br/com/movia/empresas/internal/`)

| CA | Teste |
|---|---|
| CA-1, CA-2, CA-3 | `JanelaEDesbloqueioTest.ca1_…`, `ca2_…`, `ca3_…` |
| CA-4 | `JanelaComBloqueioLongoTest.ca4_…` (prazo de 48 h) |
| CA-5 | `JanelaConfiguravelTest.ca5_…` (limite 2, prazo e janela de 1 min); `ConfiguracaoDoLoginTest.ca5_…` (`0`, `-1h`, `abc` e vazio impedem a subida, e a mensagem cita `movia.login.janela`); padrão de 24 h: `ConfiguracaoDoLoginTest.ca10_oApplicationYml…` e o efeito nos CA-1 e CA-2 |
| CA-6 | `JanelaEDesbloqueioTest.ca6_…` (as 5 linhas gravadas pela função com instantes no passado; limpeza pelo método agendado) |
| CA-7 | `JanelaEDesbloqueioTest.ca7_formasEquivalentes…` (API) e `ca7_noCalculoDoResumo…` (função do resumo) |
| CA-8 | `JanelaEDesbloqueioTest.ca8_outroSegredoDaOutroResumo` e `ca8_trocarOSegredo…` |
| CA-9 | `JanelaEDesbloqueioTest.ca9_…` |
| CA-10 | `ConfiguracaoDoLoginTest.ca10_…` (sem a variável, valor sem resolver, em branco, 31 caracteres, `toString`); `JanelaEDesbloqueioTest.ca10_…` e `ca20_…` (log da aplicação sem o segredo) |
| CA-11 | `MigracaoDasTentativasTest.ca11_…` (banco próprio migrado até a V12, linhas gravadas pelas funções da V12, depois até a última) |
| CA-12 | `JanelaEDesbloqueioTest.ca12_…` |
| CA-13 | `RespostaDoBloqueioTest.ca13_021b_…` (servidor em UTC; 10:00:20 → 10:16) e `JanelaEDesbloqueioTest.ca13_…` (API) |
| CA-14 | `frontend/src/app/entrar/entrar.spec.ts`, "021 CA-16 e 021b CA-14" |
| CA-15 | `frontend/e2e/bloqueio-021.spec.ts`, "021 CA-17 e 021b CA-15" (job "Ponta a ponta" do CI) |
| CA-16, CA-17, CA-18 | `JanelaEDesbloqueioTest.ca16_…`, `ca17_…`, `ca18_…` |
| CA-19 | `JanelaEDesbloqueioTest.ca19_…` (permissões, lista de funções no catálogo igual à da ADR-023, argumentos e resultados, OpenAPI, e o log do Postgres sem o segredo) |
| CA-20 | `JanelaEDesbloqueioTest.ca20_…` |
| CA-21 | passo manual (abaixo), conferido pelo dev em 08/10/2026 |
| CA-22 | `docs/suporte.md`, ADR-023, `README.md` ("Por onde começar" e ambiente local) e `docs/regras.md` ("Estrutura") |
| CA-23 | `BloqueioDeLoginTest` (16 testes), `BloqueioConfiguravelTest`, `RespostaDoBloqueioTest`, `entrar.spec.ts` "021 CA-16" e `e2e/bloqueio-021.spec.ts` continuam rodando |

**Decisões**
- **HMAC calculado no banco, segredo só no servidor da aplicação:** a função `resumo_do_email_com_segredo`, fechada para a aplicação, faz a normalização e o HMAC (`pgcrypto`). O backend passa o segredo em cada chamada, como parâmetro de `PreparedStatement`, e o banco não o guarda. Assim há um só cálculo, usado igual pela aplicação e pelo suporte, que chama as mesmas funções com o papel dono. Com o log padrão do Postgres, os parâmetros não são gravados (o `ca19` lê o log do contêiner depois de um erro com o segredo como parâmetro). A ADR-023 registra o cuidado com `log_parameter_max_length` para quem ligar o log de comandos.
- **Minúsculas sem depender do idioma:** `COLLATE pg_c_utf8` (Postgres 17+; a imagem é a 18).
- **Funções novas em vez de alterar as da V12:** a V15 apaga as linhas, remove as funções da V12 e cria as novas com o segredo (e a janela, em `registrar_falha_de_login`). Além do e-mail ou do instante, as funções recebem o segredo e os valores de configuração.
- **Janela:** coluna `ultima_falha`, atualizada só pela falha que conta. A janela vale só sem bloqueio vigente; bloqueio vencido continua zerando como na 021.
- **Padrão da janela no `application.yml`** (`${MOVIA_LOGIN_JANELA:24h}`), e não no `@DefaultValue` do record: com `@DefaultValue`, um valor vazio virava o padrão em silêncio, e a RN-3 pede que vazio impeça a subida.
- **Segredo ausente:** o `application.yml` declara `segredo: ${MOVIA_LOGIN_SEGREDO}` sem padrão. Quando a variável falta, o Spring entrega o texto sem resolver; `ConfiguracaoDoLogin` recusa esse caso, o valor vazio e o com menos de 32 caracteres, sempre citando `MOVIA_LOGIN_SEGREDO` e nunca o valor. O `toString` esconde o segredo. Valores fictícios: `.env.example`, `TesteIntegrado.SEGREDO_DO_LOGIN` e o job de ponta a ponta do CI.
- **`encerrarBloqueio(email)`** fica em `TentativasDeLogin` (pacote `empresas.internal`, onde também ficarão os usuários da 009) e devolve se havia falhas ou bloqueio. Nenhuma rota o chama.
- **Testes com o "Sr. Lessa" criado no teste** (`diretor.lessa.<sufixo>@exemplo.com.br`), para que o log mascarado seja `di***@exemplo.com.br`, como nos CAs. A classe nova esvazia a tabela de tentativas (papel dono) antes de cada teste, então os e-mails sem conta dos CAs (`ninguem@`, `a.limpeza@` …) são usados literalmente.
- **Testes da 021 alterados:** além do texto do detalhe, as chamadas diretas às funções em `BloqueioDeLoginTest.ca11_senhaCertaConferidaDepois…` usam a assinatura nova (com o segredo), e `RespostaDoBloqueioTest.ca14_…` usa o construtor novo de `ConfiguracaoDoLogin`. Nos `ca15_` da 021, `endsWith("… 10:15.")` virou `startsWith("Tente novamente às 10:15 (horário de Brasília).")`. Os nomes dos testes do frontend ganharam "021b CA-14/CA-15". Nada foi removido nem desligado.

**Como testar manualmente (CA-21)**
1. Acrescente ao `.env` a linha `MOVIA_LOGIN_SEGREDO` do `.env.example` (ou outra com 32 caracteres ou mais) e suba o banco, o backend no perfil local e o frontend (README).
2. Na tela 1a, erre 5 vezes a senha de `julio.ramos@exemplo.com.br`: a 5ª mostra "Muitas tentativas de entrada." e "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.".
3. Siga `docs/suporte.md`, "Encerrar o bloqueio de um e-mail", passos 2 a 4: a consulta mostra "bloqueado" com a mesma HH:MM da tela; o encerramento responde "falhas e bloqueio encerrados"; a consulta seguinte, "sem bloqueio".
4. Entre com a senha do seed: entra direto na Irmãos Lessa.

Conferido pelo dev em 08/10/2026 com um banco descartável e o backend na porta 8098. As tentativas foram feitas pela API com `curl`, e não pela tela, e com `docker exec` no lugar de `docker compose exec`, porque o banco não era o do compose. A 429 disse 18:22, a consulta mostrou "bloqueado / 18:22", o encerramento e a nova consulta deram o esperado, a entrada respondeu 200 na Irmãos Lessa, e nem o log da aplicação nem o do Postgres tinham o segredo. Sem o segredo no terminal, a consulta falha com "Segredo do login ausente ou com menos de 32 caracteres". Armadilha encontrada ao montar o procedimento: no `\bind`, `:'variavel'` manda as aspas junto; o certo é `:variavel`, como está no documento.

**Débitos e riscos**
- **`.env` existentes:** quem já tem `.env` precisa acrescentar `MOVIA_LOGIN_SEGREDO`, senão o backend não sobe (avisado no README). A produção precisa da variável antes do deploy.
- **Segredo em trânsito:** vai ao banco em cada login, como parâmetro. Ligar `log_statement`/`log_min_duration_statement` sem `log_parameter_max_length = 0` o gravaria no log do banco (ADR-023).
- **Requisitos do banco:** `pgcrypto` e Postgres 17+ (`pg_c_utf8`). O ambiente local, os testes e o CI já atendem; a hospedagem de produção ainda não foi decidida.
- **Arquivo da 021:** o passo 3 de "Como testar manualmente" da 021 ainda mostra o `DELETE … resumo_do_email(…)`, porque a 021 não é editada (Notas do analista). Os documentos vivos (ADR, README e `docs/suporte.md`) não ensinam mais esse caminho.
- **Ponta a ponta local:** não rodou nesta máquina (as portas 4200 e 8090 do Playwright estão com outras sessões). Fica para o job "Ponta a ponta" do CI.
- **Verificação local:** backend `./mvnw verify` com 140 testes e 0 falhas (31 desta demanda); frontend `lint`, `test` (90 testes) e `build` verdes.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
- **1ª rodada: aprovada com ressalvas** (08/10/2026). Relatório: [`docs/qa/021b-janela-e-desbloqueio-por-senha-provisoria.md`](../qa/021b-janela-e-desbloqueio-por-senha-provisoria.md). Os 23 CAs passaram, sem falha de isolamento nem vazamento do segredo, e a janela não reabre o D-1 da 021 (9 rajadas). CI do PR #13 verde (run 37845589281, ponta a ponta 12). Um defeito baixo, D-1 (o Java e o banco contavam o tamanho do segredo de jeitos diferentes), corrigido em seguida com teste; as observações O-1 e O-4 entraram na ADR-023, e a O-2 (erro interno no login aparece como "Sua sessão terminou.") fica para uma demanda própria.
