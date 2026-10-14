---
id: 021
titulo: Bloquear por alguns minutos a entrada com um e-mail depois de várias senhas erradas seguidas
status: concluida
prioridade: MVP
depende_de: [002, 003]
telas: ["Movia Login 1a (Login)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
criada_em: 2026-10-08
---

# 021 — Bloquear por alguns minutos a entrada com um e-mail depois de várias senhas erradas seguidas

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje o login (`POST /api/sessao/entrar`, 002) aceita tentativas sem limite. Quem conhece ou adivinha um e-mail pode testar senhas sem parar. A 002 combinou com a Isabela uma demanda própria para isso, **obrigatória antes do uso real** pela Irmãos Lessa (002, P-3), e avisou: "sem a demanda da P-3, o login não deve ser exposto na internet com dados reais" (002, Notas do analista). A 008 e a 009 repetem o aviso e deixam o bloqueio fora do escopo delas.

O que já existe e não muda:
- e-mail inexistente, senha errada e conta inativa recebem a mesma resposta 401, "E-mail ou senha incorretos.", com tempo de resposta igual (002, RN-7 e CA-7);
- a falha de login vai só para o log da aplicação, com o e-mail mascarado e sem a senha, e não para o histórico de nenhuma empresa (003, RN-9 e CA-13);
- a identidade do usuário é global, sem RLS, e fechada para a aplicação (ADR-016).

O design não tem o estado de "conta bloqueada" (002, P-3). Esta demanda usa o alerta de erro que a tela 1a já tem.

## Objetivo
Depois de 5 tentativas erradas seguidas com o mesmo e-mail, a entrada com esse e-mail fica bloqueada por 15 minutos, com uma mensagem clara na tela de login que diz a hora em que dá para tentar de novo, sem revelar se o e-mail tem conta no Movia.

## Histórias
- Como dona do produto, quero que ninguém consiga testar senhas sem limite no login, para poder abrir o Movia na internet com dados reais.
- Como usuário que errou a senha várias vezes, quero saber que fui bloqueado e a que horas posso tentar de novo, para não ficar tentando à toa.
- Como usuário com o Movia aberto, quero continuar trabalhando mesmo que alguém erre a minha senha em outro lugar, para não ser tirado do sistema por terceiros.

## Regras de negócio

**Contagem**
- **RN-1** **Por e-mail informado.** As falhas são contadas pelo e-mail digitado, normalizado como na 002 (RN-1): minúsculo e sem espaços nas pontas. Isso vale **também para e-mail sem conta no Movia**, para que a resposta nunca revele se a conta existe (002, RN-7). _(fonte: 002 RN-1 e RN-7; decisão da coordenação, 08/10/2026)_
- **RN-2** **O que conta como falha:** os três casos que hoje recebem o 401 genérico (002, RN-7):
  - e-mail sem conta;
  - senha errada;
  - conta inativa, **mesmo com a senha certa**.

  **Não contam:**
  - senha certa numa conta ativa sem empresa (403 "Sua conta não tem acesso a nenhuma empresa.", 002 RN-9), porque a senha estava certa;
  - pedido recusado pela validação, com e-mail ou senha vazios (400);
  - tentativa recusada durante o bloqueio (RN-6).

  A senha provisória (009) é uma senha como as outras: errar conta, acertar zera. _(fonte: decisão da coordenação, 08/10/2026; pedido vazio e senha provisória: [HIPÓTESE])_
- **RN-3** **Limite e prazo:** **5 falhas seguidas** no mesmo e-mail bloqueiam a entrada com esse e-mail por **15 minutos**. Os dois valores são configuráveis no backend (propriedades da aplicação) e valem para todo o Movia, **não por empresa**, porque o usuário é global (ADR-016). _(fonte: decisão da coordenação, 08/10/2026; valores: [HIPÓTESE], pergunta P-1)_
- **RN-4** **Quando o contador volta a zero:**
  - ao entrar com sucesso;
  - com a senha certa numa conta ativa sem empresa (o caso da RN-2 que não conta como falha) [HIPÓTESE], porque a senha certa prova que é o dono (pergunta P-6);
  - quando o bloqueio vence: a contagem recomeça do zero.

  Não há janela de tempo: falhas espaçadas (por exemplo, uma por dia) se acumulam até uma dessas três situações. _(fonte: decisão da coordenação, 08/10/2026; sem janela: [HIPÓTESE], pergunta P-2)_

**Bloqueio**
- **RN-5** **A falha que completa o limite** já devolve a resposta de bloqueio (RN-7), e não "E-mail ou senha incorretos.". O bloqueio começa no instante dessa falha e termina 15 minutos depois. As falhas anteriores continuam com o 401 da 002, sem informar quantas tentativas restam. _(fonte: decisão da coordenação, 08/10/2026; não informar o que resta: [HIPÓTESE], para não ajudar quem está testando senhas)_
- **RN-6** **Durante o bloqueio,** toda tentativa com aquele e-mail:
  - é recusada **sem conferir a senha**, mesmo que ela esteja certa;
  - **não prolonga** o bloqueio: o fim continua o mesmo;
  - não conta como falha nova;
  - não cria sessão.

  Vale igual para e-mail sem conta e para conta inativa. _(fonte: decisão da coordenação, 08/10/2026)_
- **RN-7** **Resposta do bloqueio:** HTTP **429** em `ProblemDetail` pt-BR, com:
  - título "Muitas tentativas de entrada.";
  - detalhe "Por segurança, o acesso com este e-mail foi bloqueado por alguns minutos. Tente novamente às HH:MM.";
  - cabeçalho `Retry-After` com os segundos que faltam até o fim do bloqueio, em número inteiro arredondado para cima.

  HH:MM é a hora do fim do bloqueio no horário de Brasília (`America/Sao_Paulo`), em 24 h, qualquer que seja o fuso do servidor. Se o fim cair no meio de um minuto, a hora mostrada é a do minuto seguinte, para que tentar na hora mostrada sempre funcione. A resposta é a mesma, na forma, para e-mail com ou sem conta. _(fonte: decisão da coordenação, 08/10/2026; arredondamento: [HIPÓTESE]; textos: pergunta P-4)_
- **RN-8** **Só aquele e-mail:** o bloqueio é do e-mail, e não da pessoa, do aparelho nem da rede. Outro e-mail entra normalmente. O admin do sistema (007) não tem exceção. O bloqueio **não encerra sessões já abertas** com aquele e-mail. _(fonte: decisão da coordenação, 08/10/2026; sessões abertas: [HIPÓTESE], para que errar a senha de alguém não derrube o trabalho dessa pessoa)_
- **RN-9** **Sem desbloqueio manual:** o bloqueio só termina quando vence. Nenhuma rota da API desbloqueia, consulta o contador ou lista e-mails bloqueados. Gerar uma nova senha provisória (009) também não desbloqueia. _(muda depois: pela resposta à P-3, a 021-b e a 009 fazem a senha provisória encerrar o bloqueio)_ _(fonte: decisão da coordenação, 08/10/2026; 009: [HIPÓTESE]; pergunta P-3)_

**Tela de login (1a)**
- **RN-10** **Alerta na tela:** com a resposta 429, a tela 1a mostra no topo do formulário o **mesmo alerta de erro** do "E-mail ou senha incorretos." (002, CA-6), com o título e o detalhe vindos da API. Diferenças em relação ao 401:
  - a borda do campo Senha **não** fica vermelha;
  - o alerta continua visível enquanto a pessoa digita e só é trocado na próxima tentativa de entrar.

  Como no 401: o e-mail digitado é mantido, os campos e o botão são liberados, e a mensagem é anunciada a leitores de tela (002, RN-27). O 429 **não** cai no alerta de falha de conexão (002, CA-8). _(fonte: decisão da coordenação, 08/10/2026; design 1a sem estado de bloqueio, 002 P-3; alerta que permanece: [HIPÓTESE])_

**Log e auditoria**
- **RN-11** **Log da aplicação,** sempre com o e-mail mascarado (`di***@exemplo.com.br`, 003 RN-9) e nunca com a senha:
  - cada falha: a linha que já existe, "Tentativa de entrada recusada para di***@exemplo.com.br";
  - o início de um bloqueio: um aviso "Login bloqueado por tentativas para di***@exemplo.com.br";
  - cada tentativa recusada durante o bloqueio: "Tentativa de entrada durante bloqueio para di***@exemplo.com.br".

  Nada vai para o histórico de nenhuma empresa, porque não há empresa definida (003, RN-9). _(fonte: 003 RN-9; decisão da coordenação, 08/10/2026; texto da terceira linha: [HIPÓTESE])_

**Dados e isolamento**
- **RN-12** **Onde fica a contagem:** numa tabela **global**, sem `empresa_id` e sem RLS, como `movia.usuario` (ADR-016). Ela é **fechada para o papel da aplicação**, que não lê, não insere, não altera e não apaga nada nela diretamente. O acesso é só por funções do banco com privilégio (como `credencial_por_email`), que recebem um e-mail e devolvem só o necessário para aquele e-mail (se está bloqueado e até quando). Nenhuma função lista e-mails. A exceção fica registrada em `docs/decisoes.md`, na ADR-016 ou numa ADR nova. A tabela nunca guarda a senha. _(fonte: ADR-016; decisão da coordenação, 08/10/2026)_
- **RN-13** **Tentativas ao mesmo tempo:** a contagem é atômica. Tentativas simultâneas com o mesmo e-mail não perdem falhas, e no máximo 4 delas recebem o 401 antes do bloqueio. _(fonte: [HIPÓTESE], consequência da RN-3: sem isso, um ataque em paralelo passaria do limite)_

## Critérios de aceite
Relógio dos testes de backend: **08/10/2026, 10:00:00** (fuso `America/Sao_Paulo`), controlado pelo teste. Valores padrão (5 falhas, 15 minutos), exceto no CA-14. Cada teste começa sem nenhuma falha registrada. "Senha certa" é a do seed (`MOVIA_SEED_SENHA`).

**Contagem e bloqueio (API)**
- **CA-1** (4 falhas não bloqueiam) Dado `diretor.lessa@exemplo.com.br`, Quando erra a senha 4 vezes seguidas, Então as 4 respostas são 401 "E-mail ou senha incorretos." com o detalhe "Verifique seus dados e tente novamente." (002, CA-6), sem cabeçalho `Retry-After` e sem nenhuma informação de tentativas restantes.
- **CA-2** (a 5ª bloqueia) Dado o CA-1, Quando o Sr. Lessa erra a 5ª vez, às 10:00, Então a resposta é 429 em `ProblemDetail` pt-BR, com o título "Muitas tentativas de entrada.", o detalhe "Por segurança, o acesso com este e-mail foi bloqueado por alguns minutos. Tente novamente às 10:15." e o cabeçalho `Retry-After: 900`.
- **CA-3** (senha certa recusada, sem prolongar) Dado o CA-2, Quando o Sr. Lessa tenta às 10:05 com a **senha certa**, Então recebe 429 com "Tente novamente às 10:15." e `Retry-After: 600`, e nenhuma sessão é criada (`GET /api/sessao` com os cookies da resposta recebe 401). Quando erra a senha às 10:14:59, Então recebe 429 com "Tente novamente às 10:15." e `Retry-After: 1`.
- **CA-4** (prazo vencido) Dado o CA-2, Quando o Sr. Lessa entra com a senha certa às 10:15, Então entra direto na Irmãos Lessa (002, CA-12). Dado outro bloqueio do Sr. Lessa já vencido, sem entrar depois, Quando ele erra 4 vezes, Então as 4 respostas são 401, e a 5ª falha bloqueia de novo (o contador recomeçou do zero).
- **CA-5** (sucesso zera) Dado o Sr. Lessa, Quando erra 4 vezes, entra com a senha certa, sai e erra mais 4 vezes, Então as 8 falhas recebem 401, e a próxima tentativa com a senha certa entra.
- **CA-6** (e-mail sem conta e conta inativa) Dado `ninguem@exemplo.com.br`, que não tem conta, Quando erra 5 vezes, Então as 4 primeiras respostas têm o mesmo código e o mesmo corpo do CA-1, e a 5ª tem o mesmo código, o mesmo corpo e o mesmo cabeçalho do CA-2. Dado uma conta inativa, criada no teste, Quando tenta 5 vezes com a **senha certa**, Então as 4 primeiras recebem 401 e a 5ª recebe 429.
- **CA-7** (e-mail normalizado) Dado o Sr. Lessa, Quando erra 2 vezes com " Diretor.Lessa@Exemplo.com.br ", 2 vezes com "diretor.lessa@exemplo.com.br" e 1 vez com "DIRETOR.LESSA@EXEMPLO.COM.BR", Então a 5ª falha recebe 429. Quando tenta em seguida com qualquer uma das três formas, Então recebe 429.
- **CA-8** (um e-mail não afeta outro; sem exceção por perfil) Dado `equipe.movia@exemplo.com.br` (admin do sistema), Quando erra 5 vezes, Então a 5ª recebe 429, como qualquer outro usuário. Quando, em seguida, `diretor.lessa@exemplo.com.br` entra com a senha certa, Então entra normalmente. Quando `ninguem@exemplo.com.br` erra 1 vez, Então recebe 401.
- **CA-9** (sessão aberta continua) Dado `patricia.moura@exemplo.com.br` com uma sessão aberta na Irmãos Lessa, Quando outra pessoa erra a senha dela 5 vezes, Então a sessão aberta continua valendo (`GET /api/inicio` com o cookie dela responde 200), e uma nova entrada com o e-mail dela recebe 429.
- **CA-10** (conta sem empresa) Dado um usuário ativo sem nenhum vínculo ativo, criado no teste, com 4 falhas, Quando entra com a senha certa, Então recebe 403 "Sua conta não tem acesso a nenhuma empresa." (002, CA-13), e não 429. Quando erra mais 4 vezes, Então as 4 respostas são 401 (a senha certa zerou o contador, RN-4), e a falha seguinte recebe 429.
- **CA-11** (tentativas ao mesmo tempo) Dado `ninguem@exemplo.com.br` sem falhas, Quando 10 tentativas erradas com esse e-mail são enviadas ao mesmo tempo, Então no máximo 4 respostas são 401, as demais são 429, e a tentativa seguinte, com qualquer senha, recebe 429.

**Log, auditoria e isolamento**
- **CA-12** (log sem senha e nada no histórico) Dado o log da aplicação capturado durante o CA-1, o CA-2 e o CA-3, Quando ele é lido, Então:
  - há as linhas de falha e uma única linha de aviso "Login bloqueado por tentativas para di***@exemplo.com.br";
  - as tentativas do CA-3 aparecem como "Tentativa de entrada durante bloqueio para di***@exemplo.com.br";
  - nenhuma linha contém as senhas usadas nem o e-mail completo `diretor.lessa@exemplo.com.br`.

  E a quantidade de registros no histórico de cada uma das 7 empresas é a mesma antes e depois.
- **CA-13** (tabela fechada para a aplicação) Dado o papel de banco da aplicação, Quando ele tenta, por query nativa, ler, inserir, alterar ou apagar linhas na tabela de tentativas, Então o banco recusa cada operação por falta de permissão. A tabela aparece no teste de catálogo da 001 como exceção justificada (sem `empresa_id`, como `usuario`), e a documentação OpenAPI não tem nenhuma rota que consulte, liste, zere ou desbloqueie tentativas.

**Configuração e horário**
- **CA-14** (valores configuráveis) Dado o backend configurado no teste com limite de **2** falhas e prazo de **1 minuto**, Quando o Sr. Lessa erra 2 vezes às 10:00, Então a 1ª resposta é 401 e a 2ª é 429, com "Tente novamente às 10:01." e `Retry-After: 60`. Quando entra com a senha certa às 10:01, Então entra. Sem configuração, os valores são 5 e 15 minutos (CA-1 e CA-2).
- **CA-15** (fuso e arredondamento) Dado o servidor com fuso UTC, Quando o bloqueio começa às 13:00:00 UTC (10:00 em Brasília), Então a mensagem diz "Tente novamente às 10:15.". Dado um bloqueio que começa às 10:00:20 (Brasília), Então a mensagem diz "Tente novamente às 10:16." e o cabeçalho é `Retry-After: 900`.

**Tela de login (1a)**
- **CA-16** (alerta na tela) Dado a tela de login com a API respondendo 429 com o título e o detalhe do CA-2, Quando o usuário clica em "Entrar", Então:
  - aparece no topo do formulário o alerta de erro (`role="alert"`) com "Muitas tentativas de entrada." e "Por segurança, o acesso com este e-mail foi bloqueado por alguns minutos. Tente novamente às 10:15.";
  - a borda da Senha não fica vermelha, e o campo não fica marcado como inválido para leitores de tela;
  - o e-mail digitado é mantido, e os campos e o botão "Entrar" ficam liberados;
  - não aparece "Não foi possível entrar agora.".

  Quando o usuário digita no e-mail ou na senha, Então o alerta continua. Quando tenta de novo e a API responde 401, Então a tela volta ao comportamento da 002 (CA-6).
- **CA-17** (ponta a ponta) Dado o backend com os valores padrão e um e-mail sem conta, único em cada execução (ex.: `ninguem+<carimbo>@exemplo.com.br`), Quando o teste Playwright, na tela 1a, erra a senha 4 vezes, Então vê "E-mail ou senha incorretos." a cada vez. Quando erra a 5ª, Então vê "Muitas tentativas de entrada." e "Tente novamente às HH:MM.", em que HH:MM é a hora local da 5ª tentativa mais 15 minutos (arredondada para cima, RN-7), e a resposta da API tem `Retry-After` entre 1 e 900. O teste entra no job "Ponta a ponta" do CI, não usa nenhum e-mail do seed, e os demais testes de ponta a ponta continuam passando.

**Registro de decisões**
- **CA-18** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então a tabela de tentativas está registrada como exceção global fechada para a aplicação (ADR-016 atualizada ou ADR nova), com os valores padrão e os nomes das propriedades que os mudam.

**Não se aplica nesta demanda:**
- permissões por perfil além do CA-8: o login é igual para todos os perfis;
- estados de vazio e carregando novos: o "Entrando…" da 002 (CA-5) continua igual;
- sem conexão no app do motorista;
- formatos pt-BR além da hora em 24 h (CA-2, CA-15).

## Dados de teste
- **Seed local** (002, 006 e 007). Não há dado de negócio: o `docs/design/dados-ficticios.json` não é usado.

  | Usuário | Usado em |
  |---|---|
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | CA-1 a CA-5, CA-7, CA-8 (entra normalmente), CA-12, CA-14, CA-15 |
  | Equipe Movia (`equipe.movia@exemplo.com.br`, admin do sistema) | CA-8 |
  | Patrícia Moura (`patricia.moura@exemplo.com.br`) | CA-9 |

- **E-mail sem conta:** `ninguem@exemplo.com.br` (CA-6, CA-8, CA-11). No ponta a ponta, um e-mail sem conta diferente a cada execução (CA-17).
- **Criados pelo próprio teste:** conta inativa (CA-6); conta ativa sem nenhum vínculo ativo (CA-10).
- **As 7 empresas do seed** (001): contagem do histórico antes e depois (CA-12).

## Fora do escopo
- **Desbloqueio manual** por um administrador ou pelo suporte: o bloqueio só vence sozinho (pergunta P-3). Fica para uma demanda futura, possivelmente junto da tela de usuários (010).
- **Limite por IP ou por rede:** fica para a infraestrutura (proxy reverso), antes da exposição na internet.
- **Captcha.**
- **Aviso por e-mail** ao dono da conta quando ela é bloqueada (pergunta P-5; depende de envio de e-mail, 020).
- **Tela de "Acessos"** ou relatório de tentativas para o diretor (003, pergunta em aberto).
- **Registro das falhas e bloqueios no histórico** de empresa (003, RN-9).
- **Contagem regressiva** ou botão desabilitado até a hora do desbloqueio na tela: o botão "Entrar" continua habilitado, e uma nova tentativa recebe o mesmo 429.
- **Bloqueio permanente** ou progressivo (prazos maiores a cada bloqueio).
- **Autenticação de dois fatores.**
- **Mudanças na 002 e na 009** além do que o login precisa para o 429.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Bloquear por 15 minutos depois de 5 senhas erradas seguidas está bom? Os dois números podem ser mudados sem mexer no código. — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** ficam 5 falhas e 15 minutos. Condição para abrir na internet: limite por IP no proxy reverso e a 021-b entregue.
- [x] **P-2** (bloqueante? não) Hoje as falhas não "esquecem" com o tempo: quem erra a senha uma vez por dia, sem nunca acertar no meio, é bloqueado no 5º dia. Prefere que as falhas antigas deixem de contar depois de um tempo sem errar (por exemplo, 24 horas)? — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** sim, janela de 24 h: uma falha mais de 24 h depois da anterior recomeça a contagem em 1, e linhas sem falha há mais de 24 h são apagadas. Entra na 021-b, que também troca o resumo do e-mail por um HMAC com segredo do servidor (o `sha256` puro se reverte com uma lista de e-mails).
- [x] **P-3** (bloqueante? não) Não há como desbloquear antes do prazo: o suporte orienta a pessoa a esperar 15 minutos. Quer um botão "Desbloquear" para o administrador numa demanda futura (por exemplo, na tela de usuários da 010)? — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** não haverá botão "Desbloquear". Definir uma senha provisória (009) passa a encerrar o bloqueio e zerar as falhas, porque o administrador confirma a identidade por fora e a senha nova é desconhecida de quem atacava; isso substitui a última frase da RN-9. A 021-b cria a função do banco e a 009 a chama. Para o diretor-admin bloqueado, o suporte da plataforma segue um procedimento documentado, sem tela. Um botão do admin da empresa foi descartado porque o usuário é global: desbloquear na empresa A liberaria também na B.
- [x] **P-4** (bloqueante? não) Os textos "Muitas tentativas de entrada." e "Por segurança, o acesso com este e-mail foi bloqueado por alguns minutos. Tente novamente às HH:MM." podem ficar assim? — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** o detalhe muda na 021-b para "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa." O título continua "Muitas tentativas de entrada.".
- [x] **P-5** (bloqueante? não) Quando houver envio de e-mail (020), o dono da conta deve receber um aviso de que ela foi bloqueada? — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** sim, na 020: só para conta existente e ativa, só na falha que começa o bloqueio, no máximo 1 aviso a cada 24 h por e-mail e sem nenhum link de ação. Texto: "Sua conta ficou bloqueada até HH:MM (horário de Brasília) por várias senhas erradas. Se foi você, é só esperar. Se não foi, avise o responsável da sua empresa."
- [x] **P-6** (bloqueante? não) Uma conta sem empresa que acerta a senha zera as falhas anteriores (RN-4), porque a senha certa prova que é o dono. Pode ser assim? — quem responde: Isabela **Resposta (decidida por um conselho de revisão a pedido da Isabela, 08/10/2026):** sim, como está.

## Notas do analista
- **Tamanho estimado:** P (até 1 dia): uma tabela e funções no banco, a regra no `POST /api/sessao/entrar`, o tratamento do 429 na tela 1a e os testes. Não há corte sensato: é o mínimo antes do uso real (002, P-3).
- **Ordem:** pode ser feita em paralelo às demandas de usuários (008 a 010) e precisa estar concluída antes do uso real com a Irmãos Lessa.
- **Risco de bloqueio provocado:** quem conhece o e-mail de alguém pode mantê-lo bloqueado, errando 5 vezes a cada 15 minutos. Por isso as sessões abertas não caem (RN-8) e o prazo é curto. O limite por IP no proxy reverso (fora do escopo) completa a proteção e deve existir antes da exposição na internet.
- **Crescimento da tabela:** como e-mails sem conta também contam (RN-1), alguém pode encher a tabela com e-mails inventados. O dev decide, no plano técnico, se guarda o e-mail legível ou só um resumo (hash) dele, e se apaga registros sem falha pendente (zerados ou com bloqueio vencido), desde que as regras continuem valendo. Apagar falhas pendentes muda a RN-4 (pergunta P-2).
- **Testes existentes:** testes que erram a senha de usuários do seed (002 CA-6; 003 CA-13) podem acumular falhas entre si. A contagem precisa ser zerada entre os testes, e nenhum teste de ponta a ponta pode bloquear um e-mail do seed, senão os outros testes passam a receber 429.
- **Tela:** hoje a tela 1a trata qualquer código diferente de 401 e 403 como falha de conexão (002, CA-8). O 429 precisa de tratamento próprio (RN-10).
- **Ligação:**
  - 002: fecha a P-3 e o aviso de risco das notas;
  - 003: as falhas continuam só no log (RN-9);
  - 008 e 009: deixam de ter o bloqueio como pendência antes do uso real;
  - 010 ou demanda futura: desbloqueio manual (P-3);
  - 020: aviso por e-mail (P-5).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V12, ADR-022):** tabela `movia.tentativa_de_login` (`email_resumo` = SHA-256 do e-mail normalizado, `falhas`, `bloqueado_ate`), fechada para o papel da aplicação. Funções `SECURITY DEFINER`:
  - `fim_do_bloqueio_de_login(email, agora)`: fim do bloqueio, se ainda valer;
  - `registrar_falha_de_login(email, agora, limite, prazo)`: conta a falha com a linha travada (`FOR UPDATE`, RN-13). Bloqueio valendo: não conta nem prolonga. Bloqueio vencido: recomeça do zero. Falha que completa o limite: bloqueia e devolve `bloqueou = true`;
  - `confirmar_senha_certa(email, agora)`: senha certa (RN-4 e RN-6). Zera as falhas, a menos que o e-mail já esteja bloqueado; nesse caso devolve o fim do bloqueio e não apaga nada;
  - `limpar_bloqueios_vencidos(agora)`: limpeza de hora em hora.
- **Backend (`empresas.internal`):**
  - `ConfiguracaoDoLogin` (`movia.login.limite-de-falhas`, `movia.login.bloqueio`; padrão 5 e 15m);
  - `TentativasDeLogin`: chamadas às funções, relógio injetável (`Clock` opcional, como em `ServicoDeOnibus`) e a limpeza agendada;
  - `SessaoController.entrar`: consulta o bloqueio antes de conferir a senha; na falha, registra e devolve 429 se bloqueou ou se já estava bloqueado; na senha certa, chama `confirmar_senha_certa` antes de conferir as empresas (RN-4, conta sem empresa) e responde 429 se falhas em paralelo já bloquearam o e-mail (RN-6);
  - `ErroDeAcesso.bloqueado` monta o 429 (hora de Brasília arredondada para cima, segundos arredondados para cima) e `ErrosDaApi` acrescenta o `Retry-After`.
- **Frontend:** `Entrar.mostrarErroDeEntrada` trata o 429 como o 401/403, sem marcar a senha. Como `limparErroDeEntrada` só limpa o alerta do 401, o do 429 fica enquanto a pessoa digita.

## Notas do dev
Branch: `demanda/021-bloqueio-por-tentativas-de-login`. Migração **V12** (V9 e V10 são da 013a/013b, V11 da 008, V13 e V14 reservadas para a 009 e a 010). ADR-022.

**Critério → teste**

| CA | Teste |
|---|---|
| CA-1 a CA-11 | `BloqueioDeLoginTest.ca1_…` a `ca11_…` |
| CA-12 | `BloqueioDeLoginTest.ca12_oLogNaoTemSenhaNemEmailENadaVaiParaOHistorico` |
| CA-13 | `BloqueioDeLoginTest.ca13_aTabelaDeTentativasEhFechadaParaAAplicacao` |
| CA-14 | `BloqueioConfiguravelTest` (limite 2, prazo 1 min) e `RespostaDoBloqueioTest.ca14_…` (valores inválidos recusados); os padrões 5 e 15 min estão no CA-1 e no CA-2 |
| CA-15 | `RespostaDoBloqueioTest.ca15_…` (fuso do servidor em UTC, arredondamento) e `BloqueioDeLoginTest.ca15_…` |
| CA-16 | `entrar.spec.ts`, "021 CA-16" |
| CA-17 | `e2e/bloqueio-021.spec.ts` |
| CA-18 | ADR-022 em `docs/decisoes.md` |

**Decisões**
- **E-mail guardado só como resumo (SHA-256):** a nota do analista deixou a escolha para o dev. Como e-mails sem conta também contam, guardar só o resumo evita que e-mails inventados fiquem legíveis no banco.
- **Limpeza:** apaga só bloqueios vencidos (que já não têm falhas pendentes), então a RN-4 continua valendo.
- **Testes de backend com usuários criados no teste, e não os do seed:** o padrão dos testes de sessão (002) é criar empresa e usuário com e-mail único (`lessa.<sufixo>@exemplo.com.br`), para que as falhas de um teste não contem em outro. O papel de cada usuário do seed citado nos CAs (Sr. Lessa, Equipe Movia como admin do sistema, Patrícia) é reproduzido com usuários de teste equivalentes. Por isso o e-mail mascarado no log do CA-12 é `le***@exemplo.com.br`.
- **CA-12, histórico:** o teste conta o histórico da empresa do usuário e de uma segunda empresa, antes e depois, e não das 7 empresas do seed, que não existem no banco de teste.
- **CA-13, catálogo:** a exceção fica num teste próprio (sem `empresa_id`, sem e-mail legível, papel da aplicação sem permissão), e não no `CatalogoRlsTest`, que só olha tabelas com `empresa_id` e está sendo alterado pela 013a. O teste de catálogo continua passando porque a tabela não tem `empresa_id`.

**Como testar manualmente**
1. Com o backend local, erre a senha 5 vezes com qualquer e-mail (de preferência um que não exista, para não bloquear um usuário do seed).
2. Nas 4 primeiras, a tela mostra "E-mail ou senha incorretos."; na 5ª, "Muitas tentativas de entrada." com a hora (agora + 15 min).
3. Para liberar antes do prazo: `DELETE FROM movia.tentativa_de_login WHERE email_resumo = movia.resumo_do_email('e-mail');` com o papel dono (ADR-022).

**Correções depois da 1ª rodada do QA**
- **D-1 (alta):** a senha certa passa por `confirmar_senha_certa`, que só apaga as falhas se o e-mail não estiver bloqueado e, se estiver, devolve o fim do bloqueio (429). Assim, uma senha certa conferida em paralelo com falhas não entra depois do bloqueio nem o apaga. Teste novo: `BloqueioDeLoginTest.ca11_senhaCertaNoMeioDeUmaRajadaNaoVenceNemApagaOBloqueio` (10 senhas erradas e 1 certa ao mesmo tempo; depois, a tentativa seguinte recebe 429) e, depois da aprovação, `ca11_senhaCertaConferidaDepoisDaQuintaFalhaNaoApagaOBloqueio`, que força a ordem que a rajada só produz às vezes.
- **D-2 (baixa):** `registrar_falha_de_login` cria ou trava a linha numa só instrução (`INSERT … ON CONFLICT DO UPDATE … RETURNING`), então uma limpeza ou uma senha certa em paralelo não fazem a falha se perder.
- **D-3 (baixa):** quando o 429 vem de um bloqueio completado em paralelo, o log diz "Tentativa de entrada durante bloqueio", e não "recusada".
- **Observação:** `resumo_do_email` também ganhou `REVOKE … FROM PUBLIC`.
- Como a V12 ainda não tinha entrado na `main`, as mudanças foram feitas nela mesma, sem migração nova.

**Débitos e riscos**
- **Crescimento da tabela (observação do QA):** linhas com 1 a 4 falhas, sem bloqueio, nunca são apagadas, porque a RN-4 não tem janela de tempo. Com e-mails inventados, a tabela cresce sem limite (cada linha tem cerca de 60 bytes). A resposta à P-2 (janela de 24 h, por exemplo) resolve: a limpeza passaria a apagar falhas antigas.
- **Ordem das migrações (observação do QA):** a V12 tem número maior que as da 013a (V9), da 013b (V10) e da 008 (V11), que ainda não entraram, e o Flyway não aceita migrações fora de ordem. O CI usa banco novo e não é afetado. Quem aplicar a V12 num banco local antes delas precisa recriar o banco quando elas chegarem (`docker compose down -v`). O mais simples é fazer o merge da 021 depois da 008 e da 013a/013b, ou recriar o banco local.
- Sem limite por IP: quem conhece um e-mail consegue mantê-lo bloqueado. Fica para o proxy reverso, antes da exposição na internet.
- A verificação local ficou limitada: o disco da máquina de desenvolvimento encheu durante o trabalho (paginação do Windows em 43 GB) e o Docker parou. Os testes de backend (Testcontainers), de frontend e o ponta a ponta rodaram no CI do PR #12: backend com 107 testes, 18 deles desta demanda; frontend com o CA-16; ponta a ponta com 12 testes, o CA-17 passando de primeira.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
- **1ª rodada: reprovada** (08/10/2026). Relatório: [`docs/qa/021-bloqueio-por-tentativas-de-login.md`](../qa/021-bloqueio-por-tentativas-de-login.md). Os 18 critérios estão cobertos e o CI do PR #12 estava verde, mas o D-1 (alta) reprovou: numa rajada em paralelo, a senha certa entrava depois da 5ª falha e `zerar_falhas_de_login` apagava o bloqueio vigente (RN-6, RN-9 e RN-13). D-2 e D-3 eram baixos. Observações: crescimento da tabela e ordem das migrações.
- **2ª rodada: aprovada** (08/10/2026). Relatório: [`docs/qa/021-bloqueio-por-tentativas-de-login.md`](../qa/021-bloqueio-por-tentativas-de-login.md), seção "2ª rodada". O commit `a41bf5e` corrige D-1 (`confirmar_senha_certa` não apaga nem vence um bloqueio completado em paralelo), D-2 (`INSERT … ON CONFLICT DO UPDATE … RETURNING`) e D-3 (log "durante bloqueio"), e faz o `REVOKE` de `resumo_do_email`. CI verde (run 37811864618: backend 108 testes, ponta a ponta 12). Sem regressão no CA-10 nem no CA-12. Observações: teste de rajada probabilístico, "Plano técnico" ainda cita `zerar_falhas_de_login`, responsivo não verificado em navegador. As duas primeiras foram atendidas depois da aprovação (teste determinístico e plano técnico corrigido), sem mudança de código de produto, e o responsivo foi conferido no navegador em 390 e 1440 px (seção final do relatório).
