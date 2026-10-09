# QA da demanda 021-b: janela de 24 h, resumo com segredo e encerramento do bloqueio de login

- **Demanda:** `docs/demandas/021b-janela-e-desbloqueio-por-senha-provisoria.md`
- **Branch / PR:** `demanda/021b-janela-e-desbloqueio-por-senha-provisoria`, PR #13 (commit `97c03d5`, base: branch da 021, PR #12)
- **Data:** 08/10/2026
- **Veredito:** **aprovada com ressalvas** (1 defeito baixo, D-1; nenhum defeito alto, médio ou de isolamento)

## Como foi verificado

1. **Leitura do código e dos testes** contra as RN-1 a RN-16 e os CA-1 a CA-23. Diff `demanda/021…...HEAD`: V15, `ConfiguracaoDoLogin`, `TentativasDeLogin`, `ErroDeAcesso`, `application.yml`, `.env.example`, CI, testes novos (`JanelaEDesbloqueioTest`, `JanelaComBloqueioLongoTest`, `JanelaConfiguravelTest`, `ConfiguracaoDoLoginTest`, `MigracaoDasTentativasTest`), testes da 021 alterados, `entrar.spec.ts`, `e2e/bloqueio-021.spec.ts`, `docs/suporte.md`, ADR-023, README e `docs/regras.md`.
2. **Backend local, do zero:** `./mvnw verify` sem `MOVIA_LOGIN_SEGREDO` no ambiente: **140 testes, 0 falhas, 0 erros, 0 ignorados**. Desta demanda: `JanelaEDesbloqueioTest` 17, `ConfiguracaoDoLoginTest` 9, `JanelaComBloqueioLongoTest` 1, `JanelaConfiguravelTest` 1, `MigracaoDasTentativasTest` 1 e `RespostaDoBloqueioTest` 5. Da 021: `BloqueioDeLoginTest` 16 e `BloqueioConfiguravelTest` 1.
3. **Frontend local, do zero:** `npm ci`, `lint` sem erros, `test` com 90 testes em 13 arquivos, e `build` concluído.
4. **CI do PR #13** (run `37845589281`, commit `97c03d5`), todos os jobs verdes:
   - backend: `Tests run: 140, Failures: 0, Errors: 0, Skipped: 0`;
   - frontend: verde;
   - "Nenhum teste desligado": verde;
   - ponta a ponta: `12 passed`, incluindo "021 CA-17 e 021b CA-15".
5. **App local de QA**, com tudo descartado no fim:
   - banco do `compose.yaml` num projeto próprio (`COMPOSE_PROJECT_NAME=movia-qa021b`, porta 5499);
   - backend (jar do `verify`) no perfil local, na porta 8099, com um segredo gerado por `openssl rand -base64 48` e guardado só fora do repositório;
   - `ng serve --port 4206`, com um proxy fora do git;
   - navegador: Chrome via Playwright, com um script fora do repositório.
   - O `.claude/launch.json` não foi usado nem alterado.
6. **Subida do backend real** (jar) com valores inválidos de segredo e de janela, e sondas de concorrência e de vazamento do segredo (abaixo).

## Critérios de aceite

| CA | Resultado | Evidência |
|---|---|---|
| CA-1 | passou | `JanelaEDesbloqueioTest.ca1_…`: 4 vezes 401 em 08/10 (10:00 a 10:03). Em 09/10 às 10:02, 429 com o detalhe novo das 10:17 e `Retry-After: 900`. Na V15, `p_agora - v_ultima > p_janela` é estrito. |
| CA-2 | passou | `ca2_…`: em 09/10 às 10:04, 401. Depois mais 3 vezes 401, e às 10:08 vem 429 das 10:23. |
| CA-3 | passou | `ca3_…`: 4 falhas a cada 23 h com `ninguem@`. A de 12/10 às 07:00 (24h00 depois da anterior) recebe 429 das 07:15. |
| CA-4 | passou | `JanelaComBloqueioLongoTest` (prazo de 48 h): senha certa em 09/10 às 10:01 recebe 429 com `Retry-After: 86340` e `GET /api/sessao` 401; em 10/10 às 10:00, 200. Conferido também no app local: bloqueio de 48 h gravado com falha de 25 h atrás. Senha certa e errada pela API: 429. A limpeza manteve a linha, e `ultima_falha` não mudou com as recusas (RN-1 e RN-2). |
| CA-5 | passou | `JanelaConfiguravelTest` (limite 2, prazo e janela de 1 min): 401 às 10:00:00, 401 às 10:01:01 e 429 "10:03" com `Retry-After: 60` às 10:01:30. `ConfiguracaoDoLoginTest`: `0`, `-1h`, `abc` e vazio. **No jar real:** `MOVIA_LOGIN_JANELA` igual a `abc`, `0`, `-1h` ou vazio faz o backend terminar com "APPLICATION FAILED TO START", e todas as mensagens citam `movia.login.janela`. O padrão de 24 h vem de `${MOVIA_LOGIN_JANELA:24h}`. |
| CA-6 | passou | `ca6_…`: as 5 linhas são gravadas pela função com instantes no passado, e a limpeza roda pelo método agendado. Ficam 3 linhas, com os resumos de b, c e e. Depois: `a` recebe 4 vezes 401, `b` recebe 401, 401 e 429, `c` recebe 429 "10:05" e `e` recebe 429. |
| CA-7 | passou | `ca7_formasEquivalentes…`: 4 vezes 401, depois 429, e a forma 1 recebe 429. `ca7_noCalculoDoResumo…`: as 5 formas dão o mesmo resumo, e `joao` dá outro. Os bytes das formas no teste foram conferidos: U+00E3; `a`+U+0303; espaços e maiúsculas; U+00A0; U+FF4A e U+FF4F. |
| CA-8 | passou | `ca8_outroSegredoDaOutroResumo` (32 bytes, igual com o mesmo segredo e diferente com outro) e `ca8_trocarOSegredo…`: 4 falhas gravadas com o outro segredo, depois 4 vezes 401 e 429. O teste inverte qual segredo é o "antigo", mas a situação é a mesma. |
| CA-9 | passou | `ca9_…`: uma linha. O resumo é diferente de `sha256` do e-mail normalizado e do digitado (`" Diretor.Lessa@Exemplo.com.br "`). A tabela não tem coluna de texto nem `@`/`lessa` na linha, e `to_regprocedure('movia.resumo_do_email(text)')` é nulo. |
| CA-10 | passou | **Jar real:** sem `MOVIA_LOGIN_SEGREDO`, termina com "Defina a variável de ambiente MOVIA_LOGIN_SEGREDO …". Com 31 caracteres, termina com "MOVIA_LOGIN_SEGREDO (movia.login.segredo) precisa ter pelo menos 32 caracteres", e o valor não aparece na saída. O log inteiro do `verify` local (140 testes) não contém nenhum dos 3 segredos fictícios dos testes, e o log do backend local não contém o segredo gerado. **Veja o D-1:** o mínimo é contado em unidades UTF-16, e não em caracteres. |
| CA-11 | passou | `MigracaoDasTentativasTest`: banco próprio migrado até a V12, com 1 bloqueio vigente e 1 linha com 3 falhas gravados pelas funções da V12. Depois de migrar até a última versão, a tabela fica com 0 linhas (`DELETE` na V15). |
| CA-12 | passou | `ca12_…`: 429 `application/problem+json`, com o título e o detalhe exatos das 10:15 e `Retry-After: 900`. Para `ninguem@`, o mesmo código, o mesmo corpo (comparado como texto) e o mesmo cabeçalho. |
| CA-13 | passou | `RespostaDoBloqueioTest.ca13_021b_…`: com a JVM em UTC, 13:00Z dá "10:15 (horário de Brasília)."; início às 10:00:20 dá 10:16 e `Retry-After: 900`. Pela API: `JanelaEDesbloqueioTest.ca13_…`. |
| CA-14 | passou | `entrar.spec.ts`, "021 CA-16 e 021b CA-14": só o texto mudou. As demais asserções do CA-16 da 021 continuam lá. |
| CA-15 | passou | CI, job "Ponta a ponta": "021 CA-17 e 021b CA-15" passou. A expressão regular exige "(horário de Brasília)." e o teste exige "Se esqueceu a senha…". Usa `ninguem+<carimbo>@`, sem e-mail do seed. Não rodou localmente (as portas do Playwright estão com outras sessões); a tela foi conferida no navegador no CA-21. |
| CA-16 | passou | `ca16_…`: o bloqueio é encerrado às 10:05 (o método devolve `true`), a senha certa recebe 200 com `empresa.id` da empresa do teste, depois vêm 4 vezes 401 e 429 "10:20". |
| CA-17 | passou | `ca17_…`: `" NINGUEM@exemplo.com.br "` encerra as 3 falhas (o método devolve `true`), depois 4 vezes 401 e 429. Com `nunca.tentou@`, devolve `false`, sem erro, e a tabela fica com o mesmo número de linhas. |
| CA-18 | passou | `ca18_…`: `ninguem@` continua com 429 "10:15", e `outro.ninguem@` recebe 401 e depois 429. |
| CA-19 | passou | `ca19_…`: SELECT, INSERT, UPDATE e DELETE recusados, `resumo_do_email_com_segredo` recusada para a aplicação, `encerrar` executável, lista do catálogo igual à da ADR-023, resultados sem `text`/`bytea` e OpenAPI sem rota. **No banco local**, com `movia_app`, confirmei as recusas e as mesmas 5 funções, todas `SECURITY DEFINER`. O segredo não está em `pg_proc` nem em `pg_db_role_setting`. Desvio declarado (as funções recebem também o segredo e a configuração): **cumpre a intenção**. Veja O-1. |
| CA-20 | passou | `ca20_…`: o log tem "Tentativas de login zeradas para di***@exemplo.com.br" e não tem o e-mail completo, as senhas nem o segredo. O histórico das 2 empresas não muda. |
| CA-21 | passou | Passo a passo pela tela e por `docs/suporte.md`, ao pé da letra (abaixo). |
| CA-22 | passou | `docs/suporte.md` tem o procedimento da RN-14 (quando usar, identidade, consulta, encerrar, registro e troca do segredo) e os 5 casos, cada um com "o que a pessoa vê", "por que acontece" e "o que fazer". A ADR-023 cobre janela, HMAC, normalização, limpeza, função de encerrar, propriedades e variáveis, e a condição para abrir na internet. O `DELETE … resumo_do_email` só sobrevive no arquivo da 021, que não é editado, como prevê a demanda. README ("Por onde começar") e `docs/regras.md` ("Estrutura") citam o documento. |
| CA-23 | passou | Os testes da 021 continuam presentes e verdes, sem `@Disabled` (job "Nenhum teste desligado" verde). Nas asserções, só mudou o texto do detalhe (`endsWith` → `startsWith` nos `ca15_`). Também mudaram as assinaturas das funções em `ca11_senhaCertaConferidaDepois…` e o construtor em `ca14_`, como declarado nas Notas do dev. A suíte completa passa local e no CI. |

### CA-21 pela tela (08/10/2026, 18:27 a 18:30)

Ambiente: banco do `compose.yaml` com `COMPOSE_PROJECT_NAME=movia-qa021b`. Essa variável só serve para não usar o banco de outra sessão e não muda nenhum comando do documento. Backend na 8099 e tela na 4206.

1. **Tela 1a, 1440 px:** `julio.ramos@exemplo.com.br` com 5 senhas erradas. As 4 primeiras deram 401 e "E-mail ou senha incorretos.". A 5ª deu 429 com `Retry-After: 900` e "Muitas tentativas de entrada. / Tente novamente às 18:43 (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.". O bloqueio foi às 18:27:50, então 18:42:50 arredonda para 18:43. A senha ficou sem `com-erro`.
2. **Passo 2 do documento:** `read -rs MOVIA_LOGIN_SEGREDO && export MOVIA_LOGIN_SEGREDO`, com o valor colado da entrada padrão, e `export MOVIA_EMAIL=…`.
3. **Passo 3 (consulta):** `bloqueado | 18:43 | 08/10/2026 18:42:49`, a mesma hora da tela.
4. **Passo 4 (encerrar):** `falhas e bloqueio encerrados`. Ao repetir o passo 3: `sem bloqueio`.
5. **Tela 1a:** a senha certa recebeu 200 com a empresa `IML / Irmãos Lessa` e levou a `/inicio` ("Júlio Ramos, Tráfego").

Nenhum comando fora do documento foi necessário, e o segredo não foi gravado em arquivo do repositório. Os logs da aplicação e do Postgres não tinham o segredo. Detalhe de uso, sem defeito: quando a primeira tentativa recebeu o valor sem quebra de linha no fim, o `read` devolveu erro e o `export` não rodou. A consulta respondeu "Segredo do login ausente ou com menos de 32 caracteres", exatamente como o documento avisa. Num terminal, colar e apertar Enter funciona.

### Responsivo do texto novo do 429

- **1440 px:** o alerta fica na coluna do formulário, com o título em negrito e o detalhe em 3 linhas. Sem rolagem horizontal (`scrollWidth <= clientWidth`).
- **390 px** (celular, escala 2): o alerta fica em 5 linhas, sem corte, e os campos e o botão aparecem inteiros. Sem rolagem horizontal. A 6ª tentativa, durante o bloqueio, recebeu 429 com a mesma hora 18:43 e `Retry-After: 897`, então o prazo não se estende.

## Pontos pedidos pela revisão

**Desvio do CA-19 (segredo e configuração como parâmetros).** Cumpre a intenção:
- **Nada lista e-mails:** nenhuma função percorre a tabela devolvendo linhas. Quatro devolvem um escalar (`timestamptz`, `boolean` ou `integer`), e `registrar_falha_de_login` devolve sempre uma única linha `(timestamptz, boolean)`. Nenhuma devolve e-mail nem resumo.
- **A aplicação não lê a tabela:** conferido pelo teste e no banco local com `movia_app`. A função do resumo também fica fechada.
- **O segredo não fica no banco:** sem um segredo guardado, uma cópia do banco não reverte o resumo, que é o objetivo da RN-6.
- **O que o desvio acrescenta:** a aplicação escolhe o instante e a configuração de cada chamada (veja O-1).

**O segredo não vaza.**
- **Log da aplicação:**
  - 0 ocorrências no `verify` completo (3 segredos de teste) e no backend local;
  - a subida com segredo de 31 caracteres não mostra o valor;
  - o `toString` esconde o segredo;
  - o erro de banco forçado (e-mail com `\u0000`) registra só o SQL com `?`.
- **Log do Postgres:**
  - 0 ocorrências;
  - no erro forçado, aparecem só `STATEMENT: … fim_do_bloqueio_de_login($1, $2, $3)` e `CONTEXT: unnamed portal parameter $1`, sem valores, porque `log_parameter_max_length_on_error = 0` e `log_statement = none`.
- **Mensagens de erro:**
  - as mensagens de subida e a do banco citam só o nome da variável;
  - a resposta da API a um erro interno não traz detalhes.
- **CI:** o valor fictício `ci-segredo-…` aparece só no eco do bloco `env:` de cada passo do job, como as senhas fictícias que já estavam lá. A RN-7 permite isso.

**Concorrência (D-1 da 021).** A janela entra só em `registrar_falha_de_login`, depois do teste `v_ate > p_agora`. Um bloqueio vigente sempre volta antes, sem contar falha e sem renovar `ultima_falha`, e `confirmar_senha_certa` não mudou: só apaga sem bloqueio vigente, e reconsulta. Sondas contra o backend local, cada uma com 10 senhas erradas e 1 certa disparadas juntas, mais 1 errada logo depois:

| Rodada | 4 falhas antigas (> 24 h) antes | Senha certa | Erradas 401 / 429 | Tentativa seguinte |
|---|---|---|---|---|
| 1 | não | 200 | 7 / 3 | 429 |
| 2 | sim | 200 | 6 / 4 | 429 |
| 3 | não | 429 | 4 / 6 | 429 |
| 4 | sim | 200 | 8 / 2 | 429 |
| 5 a 8 | alternado | 429 | 4 / 6 | 429 |
| extra | sim (4 falhas) | 429 | 4 / 6 | 429 |

- **Senha certa com 200:** sempre veio com 5 ou mais respostas 401. Isso só acontece quando a senha certa zerou a contagem antes da 5ª falha, como numa sequência normal.
- **O padrão do defeito antigo nunca apareceu:** seria a senha certa com 200 e exatamente 4 respostas 401.
- **No fim de toda rajada, o e-mail ficou bloqueado.**
- **Falhas antigas fora da janela:** recomeçaram a contagem (4 respostas 401 novas), sem abrir brecha.
- **Teste determinístico da 021:** `ca11_senhaCertaConferidaDepoisDaQuintaFalha…` continua verde com as funções novas.

**Itens gerais do QA**
- **Isolamento entre empresas:** só o CA-19 e o CA-20 se aplicam, e os dois passaram. A tabela é global e não tem empresa.
- **Permissões por perfil:** não se aplicam, porque não há rota nem tela. A OpenAPI não tem rota nova (CA-19).
- **Estados:** não se aplicam.
- **Auditoria:** por desenho, nada vai para o histórico (CA-20). O procedimento do suporte manda registrar o atendimento fora do Movia.
- **pt-BR:** hora em 24 h com "(horário de Brasília)", sem termo técnico. A saída da consulta do suporte também está em pt-BR.
- **Responsivo:** 390 e 1440 px conferidos.
- **Regressão:** suíte completa verde, local e no CI.

## Defeitos

### D-1 (baixa): segredo com caracteres fora do plano básico passa na validação com menos de 32 caracteres e derruba todo login

- **Onde:**
  - `ConfiguracaoDoLogin.java`: `segredo.length() < TAMANHO_MINIMO_DO_SEGREDO` conta unidades UTF-16;
  - `V15`: `length(p_segredo) < 32` conta caracteres.
- **Regra:** RN-7, "com menos de 32 caracteres, o backend também não sobe".
- **Como reproduzir:**
  1. Suba o backend com `movia.login.segredo` igual a 16 vezes o caractere U+1F511 (16 caracteres, 32 unidades UTF-16). Eu passei por um `.properties` com `🔑` repetido, em `--spring.config.additional-location`.
  2. Tente entrar com qualquer e-mail.
- **Esperado:** o backend não sobe e a mensagem cita `MOVIA_LOGIN_SEGREDO`.
- **Obtido:**
  - o backend sobe (`/actuator/health` UP);
  - todo `POST /api/sessao/entrar` falha no banco com "Segredo do login ausente ou com menos de 32 caracteres";
  - a tela recebe 401 "Sua sessão terminou." (veja O-2). Ninguém consegue entrar.
- **Gravidade baixa:** é um erro de configuração improvável (o procedimento manda usar `openssl rand -base64 48`, que só gera ASCII), não vaza nada e aparece logo no primeiro login.
- **Sugestão:** contar code points no Java (`segredo.codePointCount(0, segredo.length())`) e cobrir com um teste.

## Observações (não reprovam)

- **O-1, parâmetros escolhidos por quem chama:**
  - as funções aceitam o instante, o limite, o prazo e a janela que a aplicação passar;
  - com o papel da aplicação, `limpar_tentativas_de_login('infinity', '0')` apaga a tabela inteira, inclusive os bloqueios vigentes, e devolve a quantidade de linhas;
  - `registrar_falha_de_login` com um prazo enorme bloqueia um e-mail por anos.
  - **O que já existia:** a V12 já confiava em `p_agora`, `p_limite` e `p_prazo`. A janela só acrescenta apagar falhas pendentes, e quem controla o papel da aplicação já tem o segredo e pode encerrar qualquer e-mail conhecido.
  - **Não fere o CA-19:** nada é listado e nada devolve e-mail.
  - **Sugestão:** registrar na ADR-023 que as funções confiam nos valores de quem chama.
- **O-2, erro interno no login aparece como "Sua sessão terminou.":** uma exceção não tratada em `/api/sessao/entrar` acaba em `/error` e volta 401 "Sua sessão terminou. Entre novamente.". Aconteceu com o e-mail com `\u0000` e com o D-1. O comportamento já existia e está fora desta demanda, mas confunde quem foi bloqueado por configuração. Sugestão: uma demanda para responder 500 com "Não foi possível entrar agora.".
- **O-3, hora sem data:** com prazo maior que 24 h, a mensagem diz só "às 17:35" quando o fim é no dia seguinte (visto no teste do CA-4 no app local). A nota do analista já aceita isso; com o prazo padrão não acontece.
- **O-4, log de parâmetros do Postgres:** o padrão de `log_parameter_max_length` é `-1`, ou seja, sem limite. A ADR-023 já manda usar `0` se alguém ligar `log_statement` ou `log_min_duration_statement`. Vale incluir isso no checklist de produção junto com o limite por IP.
- **O-5, procedimento do suporte:**
  - o comando de exemplo usa `docker compose exec`, que depende das variáveis do `.env` do compose;
  - fora do ambiente local, o documento já mostra a troca pela conexão `psql "host=…"`;
  - a versão mínima declarada (psql 16, por causa do `\bind`) está correta.
- **O-6, CA-5 e CA-10 no backend real:** os testes usam `ApplicationContextRunner`. Conferi no jar que os mesmos valores impedem a subida, com as mesmas mensagens.

## Arquivos e ambiente

- **Relatório:** este arquivo. Nenhum código de produto nem teste do repositório foi alterado.
- **Scripts e prints de QA:** ficaram fora do repositório, no diretório temporário da sessão.
- **Ambiente descartado no fim:** banco `movia-qa021b` (contêiner e volume), backend na 8099, `ng serve` na 4206 e o arquivo com o segredo gerado.

## Depois do QA (dev, 08/10/2026)

- **D-1 corrigido:** `ConfiguracaoDoLogin` conta o tamanho do segredo em caracteres (`codePointCount`), como o `length()` do banco. Teste novo `ConfiguracaoDoLoginTest.ca10_segredoConfereCaracteresComoOBanco`: 16 emojis (32 unidades UTF-16) impedem a subida; 32 caracteres acentuados sobem.
- **O-1 e O-4 registradas na ADR-023** (consequências): as funções confiam no instante e na configuração da aplicação (risco aceito), e o checklist de produção confere `log_parameter_max_length = 0`.
- **O-2** (erro interno no login aparece como "Sua sessão terminou.") fica para uma demanda própria; **O-3, O-5 e O-6** não pedem mudança.

