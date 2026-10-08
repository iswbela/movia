# QA da demanda 021: bloqueio por tentativas erradas de login

- **Demanda:** `docs/demandas/021-bloqueio-por-tentativas-de-login.md`
- **Branch / PR:** `demanda/021-bloqueio-por-tentativas-de-login`, PR #12 (commit `be3a0c3`)
- **Data:** 08/10/2026
- **Veredito:** **reprovada** (1 defeito de gravidade alta, 2 baixos)

## Como foi verificado

O disco da máquina estava cheio e o Docker, parado, então nada foi compilado nem executado localmente. A verificação foi:

1. **Leitura do código e dos testes** contra as RN-1 a RN-13 e os CA-1 a CA-18. Diff `origin/main...HEAD`: migração V12, `TentativasDeLogin`, `ConfiguracaoDoLogin`, `SessaoController.entrar`, `ErroDeAcesso`, `ErrosDaApi`, `application.yml`, `entrar.ts`, `entrar.spec.ts`, `e2e/bloqueio-021.spec.ts` e ADR-022.
2. **Resultado do CI do PR #12**, somente leitura (`gh pr checks 12`, `gh run view --log`):
   - run `37809457674` (commit `64e83c4`, último com código), tudo verde:
     - backend: `Tests run: 107, Failures: 0, Errors: 0, Skipped: 0`, com `BloqueioDeLoginTest` 14, `BloqueioConfiguravelTest` 1 e `RespostaDoBloqueioTest` 3;
     - frontend: lint, 90 testes em 13 arquivos e build;
     - ponta a ponta: `12 passed`, incluindo `021 CA-17`;
   - run `37810173348` (commit `be3a0c3`, que só muda o texto da demanda): todos os jobs verdes.

## Critérios de aceite

| CA | Resultado | Evidência |
|---|---|---|
| CA-1 | passou | `BloqueioDeLoginTest.ca1_…`: 4 vezes 401 com título e detalhe da 002, sem `Retry-After` e sem "tentativa" nem "rest" no corpo (`assertRecusado`). |
| CA-2 | passou | `ca2_…`: 429 `application/problem+json`, título, detalhe "… às 10:15.", `Retry-After: 900` e nenhum cookie de sessão. O padrão 5 e 15 min vem do `application.yml` (`${MOVIA_LOGIN_LIMITE_DE_FALHAS:5}`, `${MOVIA_LOGIN_BLOQUEIO:15m}`), sem propriedade de teste que o substitua. |
| CA-3 | passou | `ca3_…`: senha certa às 10:05 recebe 429 "10:15" com `Retry-After: 600`, e `GET /api/sessao` recebe 401. Às 10:14:59 recebe `Retry-After: 1`. O código não prolonga: a consulta prévia (`SessaoController.java:93`) recusa antes do bcrypt, e `registrar_falha_de_login` devolve o fim vigente sem alterá-lo (V12:53-56). |
| CA-4 | passou | `ca4_…`: às 10:15 recebe 200 (limite `bloqueado_ate > p_agora`, estrito). Bloqueio vencido seguido de 4 vezes 401 e da 5ª com 429 "10:45" (V12:57-60 recomeça do zero). Ressalva de teste: só confere o 200, e não que a resposta já traz a empresa (002, CA-12). O caminho de entrada não mudou e está coberto pela 002. |
| CA-5 | passou | `ca5_…`: 4 falhas, entrada com sucesso, saída, 4 vezes 401 e senha certa com 200. |
| CA-6 | passou | `ca6_…`: compara código, corpo e `Retry-After` de e-mail sem conta com os de conta real nas 5 respostas. Conta inativa com a senha certa: 4 vezes 401 e depois 429. Pelo código, os dois caminhos fazem as mesmas chamadas ao banco e o mesmo bcrypt (com `hashDeComparacao`), então não há diferença de tempo nova. |
| CA-7 | passou | `ca7_…`: espaços e maiúsculas misturados, 2 + 2 + 1 falhas, depois 429 nas três formas. O resumo (`lower(btrim())`) usa a mesma normalização de `credencial_por_email`, então nenhuma grafia escapa da contagem e ainda acha a conta. |
| CA-8 | passou | `ca8_…`: admin do sistema criado no teste é bloqueado. Outro diretor entra com 200, e um e-mail sem conta recebe 401. |
| CA-9 | passou | `ca9_…`: a sessão aberta continua com `GET /api/inicio` 200, e uma nova entrada recebe 429. |
| CA-10 | passou | `ca10_…`: 403 "Sua conta não tem acesso a nenhuma empresa.", depois 4 vezes 401 e então 429. O zerar fica antes da consulta de empresas (`SessaoController.java:114`). |
| CA-11 | passou | `ca11_…`: 10 tentativas erradas em paralelo, no máximo 4 com 401, as demais com 429, e a seguinte com 429. **Mas veja o D-1:** com a senha certa no meio da rajada, a RN-6 e a RN-13 não se sustentam. |
| CA-12 | passou | `ca12_…`: 5 linhas "recusada", 1 "Login bloqueado", 2 "durante bloqueio", nenhuma senha nem e-mail completo, e o histórico igual antes e depois. Desvios registrados nas notas do dev e aceitos: usuário de teste (`le***`) e 2 empresas em vez das 7 do seed, que não existem no banco de teste. |
| CA-13 | passou | `ca13_…`: SELECT, INSERT, UPDATE e DELETE recusados com "permission denied for table tentativa_de_login" na causa raiz. A tabela não tem colunas `empresa_id` nem `email`. A OpenAPI não tem rota com tentativ, bloque ou desbloq. O desvio "teste próprio em vez do `CatalogoRlsTest`" está registrado e é aceito: o catálogo só enumera tabelas com `empresa_id`, não tem lista de exceções e também não cita `usuario`. Permissões na V12: `REVOKE ALL` na tabela (anula o `ALTER DEFAULT PRIVILEGES` da V1); funções `SECURITY DEFINER` com `search_path` fixo, `REVOKE … FROM PUBLIC` e `GRANT EXECUTE` só ao papel da aplicação. |
| CA-14 | passou | `BloqueioConfiguravelTest`: limite 2 e prazo 1m dão 401 e depois 429 "10:01" com `Retry-After: 60`, e às 10:01 a entrada tem 200. O padrão está coberto pelo CA-1 e pelo CA-2. Ressalva de teste: `RespostaDoBloqueioTest.ca14_…` monta o record com 5 e 15 min explícitos, então não prova o `@DefaultValue`. Só a parte de valores inválidos tem efeito. |
| CA-15 | passou | `RespostaDoBloqueioTest.ca15_…`: com o fuso da JVM em UTC, 13:00Z aparece como 10:15. Início às 10:00:20 dá 10:16 e `Retry-After: 900`. Os 899,001 s viram 1. Ponta a ponta em `BloqueioDeLoginTest.ca15_…`. O código usa a zona `America/Sao_Paulo` explícita, e não a do servidor. |
| CA-16 | passou | `entrar.spec.ts`, "021 CA-16". Confere: `role=alert` com título e detalhe, Senha sem `com-erro` e com `aria-invalid="false"`, e-mail mantido, campo e botão liberados, sem "Não foi possível entrar agora.", alerta mantido ao digitar e volta ao comportamento da 002 com 401. Pelo código (`entrar.ts:169-185`), o alerta só sai em `limparErroDeEntrada` quando `senhaIncorreta` é verdadeiro, o que nunca acontece no 429. |
| CA-17 | passou | `e2e/bloqueio-021.spec.ts`, no job "Ponta a ponta" (`12 passed`). E-mail `ninguem+<carimbo>`, 4 vezes 401 com a mensagem, depois 429 com `Retry-After` entre 1 e 900 e a hora calculada em Brasília, arredondada para cima, aceitando o instante antes ou depois do clique. Nenhum outro teste de ponta a ponta erra a senha de usuário do seed. |
| CA-18 | passou | ADR-022 em `docs/decisoes.md`: tabela global fechada, funções, valores padrão, propriedades `movia.login.limite-de-falhas` e `movia.login.bloqueio`, e variáveis de ambiente. |

**Itens gerais do QA:**
- **Isolamento entre empresas:** não se aplica a dado de empresa. A tabela é global e fechada (CA-13), e nada vai para o histórico (CA-12).
- **Permissões por perfil:** não se aplicam (fora do escopo, salvo o CA-8).
- **Estados:** não se aplicam.
- **pt-BR:** hora em 24 h e textos sem termo técnico.
- **Responsivo 390 / 1440 px:** não verificado em navegador por causa da restrição do ambiente. O 429 reaproveita o mesmo alerta do 401, sem marcação nova, então o risco é baixo.
- **Regressão:** suíte completa verde no CI.

## Defeitos

### D-1 (alta): uma rajada em paralelo testa mais senhas que o limite, e a senha certa entra depois do bloqueio, apagando-o

- **Onde:**
  - `backend/src/main/java/br/com/movia/empresas/internal/SessaoController.java:93-114`;
  - `backend/src/main/resources/db/migration/V12__tentativas_de_login.sql:77-81` (`zerar_falhas_de_login`).
- **Regras afetadas:**
  - RN-6: durante o bloqueio, a tentativa é recusada sem conferir a senha, mesmo certa, e não cria sessão;
  - RN-9: o bloqueio só termina quando vence;
  - RN-13: o objetivo dela é que "um ataque em paralelo [não] passe do limite".
- **Causa:** a consulta do bloqueio (linha 93) e a conferência da senha (bcrypt, linha 100) não são atômicas. Quando a senha confere, o código chama `zerar_falhas_de_login` (linha 114) sem consultar o bloqueio de novo, e a função faz `DELETE` da linha **mesmo com `bloqueado_ate` no futuro**.
- **O que acontece:** numa rajada de N pedidos simultâneos para o mesmo e-mail, todos passam pela consulta prévia (alguns ms) antes de qualquer bcrypt terminar (dezenas a centenas de ms). As falhas são contadas de forma atômica, e só 4 recebem 401, como exige o CA-11. Já o pedido com a senha certa **nunca passa por `registrar_falha_de_login`**: ele recebe 200, cria sessão e apaga o bloqueio já em vigor, mesmo que termine depois da 5ª falha.
- **Efeito:** o limite real deixa de ser 5 senhas a cada 15 minutos e passa a ser "o tamanho da rajada" (até cerca de 200, as threads do Tomcat), e o 200 em meio aos 429 revela a senha certa. É exatamente o ataque que a RN-13 queria impedir.
- **Como reproduzir** (teste de backend no molde do `ca11_…`, ou `curl` em paralelo contra o backend local com os valores padrão):
  1. Crie um diretor com a senha `SENHA` e nenhuma falha.
  2. Com um `CountDownLatch`, dispare ao mesmo tempo 10 `POST /api/sessao/entrar` com senha errada e 1 com `SENHA`.
  3. Logo depois, faça 1 tentativa com senha errada.
  - **Esperado:** em qualquer ordem válida, a senha certa só recebe 200 se chegar antes da 5ª falha registrada. No fim da rajada o e-mail está bloqueado, então o passo 3 recebe 429.
  - **Obtido (pela leitura do código):** a senha certa recebe 200 qualquer que seja a posição dela na rajada. O log mostra "Login bloqueado por tentativas …" antes da entrada com sucesso. Quando o pedido certo termina por último, a linha com o bloqueio é apagada e o passo 3 recebe 401.
- **Sugestão (decisão do dev):** quando a senha confere, use uma função atômica, por exemplo `confirmar_senha_certa(email, agora)`, que trava a linha (`FOR UPDATE`):
  - se houver bloqueio vigente, devolve o fim, e a resposta é 429 sem sessão e sem zerar;
  - se não houver, apaga a linha.

  Acrescente um teste com a senha certa dentro de uma rajada.

### D-2 (baixa): uma falha concorrente com a limpeza agendada pode se perder

- **Onde:** `V12__tentativas_de_login.sql:46-70`, junto com `limpar_bloqueios_vencidos`.
- **Causa:** `registrar_falha_de_login` faz o `INSERT … ON CONFLICT DO NOTHING`, que encontra a linha de um bloqueio vencido. Antes do `SELECT … FOR UPDATE`, a limpeza de hora em hora (ou um `zerar` concorrente) apaga essa linha. O `SELECT` não acha nada, `v_falhas` fica nulo, `v_falhas + 1` continua nulo, o `UPDATE` não altera linha nenhuma e a função devolve `(null, false)`.
- **Efeito:** a falha não é contada, contra a RN-13 ("não perdem falhas"). Em qualquer ordem serial, a contagem terminaria em 1. A janela é estreita e só existe para linhas de bloqueio vencido no minuto da limpeza.
- **Como reproduzir:** o caso precisa de duas transações intercaladas:
  1. Na sessão A, apague a linha logo depois do `INSERT` da sessão B (por exemplo, com um `pg_sleep` de teste entre os comandos).
  2. Confira que a função devolve `(null, false)` e que não existe linha para o e-mail.
- **Sugestão:** se o `SELECT … FOR UPDATE` não achar linha, repita o `INSERT` (laço) ou use um único `INSERT … ON CONFLICT DO UPDATE … RETURNING`.

### D-3 (baixa): log da tentativa recusada pelo bloqueio, no caso concorrente

- **Onde:** `SessaoController.java:103-110`.
- **Causa:** quando `registrar_falha_de_login` devolve um bloqueio já vigente (`bloqueou = false`, o caso da rajada do D-1), a resposta é 429, mas o log registra "Tentativa de entrada recusada para …" em vez de "Tentativa de entrada durante bloqueio para …" (RN-11, 3ª linha).
- **Efeito:** só a leitura do log fica inexata. Não há vazamento de dados.

## Observações e riscos (não reprovam)

- **O-1, crescimento da tabela:** linhas com 1 a 4 falhas, sem bloqueio, nunca são apagadas (por desenho, RN-4 e P-2). Quem inventa e-mails consegue crescer a tabela sem limite, uma linha por e-mail. A nota do analista pediu atenção a isso. A escolha do resumo SHA-256 resolve a legibilidade, mas não o volume, e o risco não está em "Débitos e riscos". Sugestão: registrar o risco, ligado ao limite por IP no proxy.
- **O-2, ordem das migrações:** a V12 entra antes da V9 (013a), da V10 (013b) e da V11 (008), e o Flyway não tem `out-of-order`. Um banco local que já aplicou a V12 recusa a V9, a V10 e a V11 quando elas chegarem ("Detected resolved migration not applied to database"). O CI usa banco novo e não é afetado. Sugestão: merge na ordem numérica ou recriar o banco local, com aviso no README ou na nota do dev.
- **O-3, `movia.resumo_do_email`:** está sem `REVOKE … FROM PUBLIC`. É inofensiva, porque só calcula o resumo e não lê a tabela. Fica registrado.
- **O-4, testes:** o CA-4 não confere a empresa na resposta, e `RespostaDoBloqueioTest.ca14_…` é tautológico quanto ao padrão (ver a tabela). Não reprovam, porque o critério está coberto por outros testes.
- **Enumeração:** nenhuma diferença de código, corpo, cabeçalho ou caminho de execução entre e-mail com e sem conta, nem durante nem fora do bloqueio.
- **Log:** sempre com `mascarar()`, e a senha nunca é registrada.
- **Hora e arredondamento:**
  - o fim vem do banco com precisão de microssegundos, então em produção a hora mostrada é quase sempre o minuto seguinte a agora + 15 min, o que está de acordo com a RN-7;
  - o `Retry-After` arredonda os milissegundos para cima, com mínimo de 1;
  - o fuso `America/Sao_Paulo` não tem horário de verão desde 2019.

## Para voltar ao QA

- Corrigir o D-1 e cobri-lo com um teste de rajada com a senha certa (sugestão: novo CA a combinar com o analista, ou extensão do CA-11).
- O D-2 e o D-3 podem ser corrigidos junto ou registrados como débito.

## 2ª rodada (08/10/2026)

Commit verificado: `a41bf5e` (PR #12). A verificação foi por leitura do código e dos testes pela API do GitHub e pelo CI, porque o disco da máquina continua cheio (nada foi compilado nem rodado localmente).

**CI (run 37811864618, commit a41bf5e):** todos os jobs verdes.
- Backend: 108 testes sem falha; `BloqueioDeLoginTest` 15, `BloqueioConfiguravelTest` 1, `RespostaDoBloqueioTest` 3.
- Frontend: lint, 13 arquivos de teste e build.
- Ponta a ponta: 12 aprovados.
- "Nenhum teste desligado": verde.

| Defeito da 1ª rodada | Resultado | Evidência |
|---|---|---|
| D-1 (alta): senha certa em paralelo entra depois da 5ª falha e apaga o bloqueio | **corrigido** | Veja abaixo. |
| D-2 (baixa): falha perdida se a linha some entre o `INSERT` e o `SELECT … FOR UPDATE` | **corrigido** | Veja abaixo. |
| D-3 (baixa): log "recusada" no 429 vindo de bloqueio em paralelo | **corrigido** | Veja abaixo. |
| Observação: `resumo_do_email` sem `REVOKE … FROM PUBLIC` | **corrigido** | `V12`: `REVOKE ALL ON FUNCTION movia.resumo_do_email(text) FROM PUBLIC`. |
| Observações: crescimento da tabela e ordem das migrações | **registradas** | Estão nos "Débitos e riscos" da demanda, ligadas à P-2 e à ordem do merge. |

**D-1: como a correção funciona**
- `zerar_falhas_de_login` deu lugar a `confirmar_senha_certa(email, agora)`.
- A função apaga a linha só se não houver bloqueio valendo (`coalesce(bloqueado_ate <= p_agora, true)`). Depois consulta de novo e devolve o fim do bloqueio, se houver.
- `SessaoController` responde 429 nesse caso e só cria a sessão quando volta vazio.

**D-1: análise da concorrência (READ COMMITTED, função `VOLATILE`)**
- **5ª falha grava primeiro:** o `DELETE` espera a trava da linha e reavalia o `WHERE` na versão já bloqueada, então não apaga. O `SELECT` seguinte tem foto nova e enxerga o bloqueio, e a resposta é 429.
- **Senha certa grava primeiro:** ela chegou antes da 5ª falha e entra, como numa sequência. As falhas seguintes recomeçam em 1 e bloqueiam na 5ª.
- **Resposta ao atacante:** o 429 da senha certa é igual ao das senhas erradas (mesmo corpo, mesmo `Retry-After`, bcrypt nos dois casos), então não revela a senha.
- **Sequência normal:** o bloqueio vigente continua barrado antes do bcrypt (`fim_do_bloqueio_de_login`). Com bloqueio vencido, a senha certa apaga a linha e entra, como no CA-4.

**D-1: teste novo `ca11_senhaCertaNoMeioDeUmaRajadaNaoVenceNemApagaOBloqueio`**
- Dispara 10 senhas erradas e 1 certa ao mesmo tempo. Depois exige que a tentativa seguinte receba 429, às 10:15, com `Retry-After: 900`.
- Com o código antigo, falharia sempre que a senha certa terminasse depois da 5ª falha.

**D-2:** `registrar_falha_de_login` passou a criar ou travar a linha numa só instrução: `INSERT … ON CONFLICT (email_resumo) DO UPDATE SET falhas = t.falhas RETURNING …`.
- Se uma limpeza ou uma senha certa apaga a linha ao mesmo tempo, o `INSERT` espera, tenta de novo e cria a linha com 1 falha.
- A função sempre recebe uma linha travada, e a falha não se perde.

**D-3:** quando `registrar_falha_de_login` devolve `bloqueou = false` com um fim de bloqueio, o log diz "Tentativa de entrada durante bloqueio" e a resposta é 429. Também passa a dizer isso quando a senha certa esbarra num bloqueio em paralelo. O caminho normal continua igual: "recusada" e, na 5ª, "Login bloqueado por tentativas".

**Regressão nos pontos pedidos**
- **CA-12, ordem e contagem dos logs:**
  - a linha "recusada" agora é gravada depois de contar a falha, mas continua antes de "Login bloqueado";
  - as contagens do teste continuam valendo (5 "recusada", 1 "bloqueado", 2 "durante bloqueio");
  - o e-mail continua mascarado, sem senha;
  - `ca12` passou.
- **CA-10, conta sem empresa:** `confirmar_senha_certa` roda antes de conferir as empresas, como o zerar antigo. A senha certa zera e responde 403; depois vêm 4 respostas 401 e a 5ª falha recebe 429. `ca10` passou.
- **Demais CAs:** os testes da 1ª rodada continuam passando (CA-1 a CA-18), e o frontend não mudou.
- **Isolamento:** a tabela continua fechada (`ca13`), a função nova é `SECURITY DEFINER` com `search_path` fixo e `EXECUTE` só para o papel da aplicação.

**Observações (não reprovam)**
- **O1:** o teste de rajada é probabilístico, porque depende da ordem em que as threads terminam. Ele passa com o código novo em qualquer ordem, mas pegaria o defeito antigo só em parte das execuções. Fica sugerido um teste determinístico direto na função: 5 falhas, depois `confirmar_senha_certa`, que deve devolver o fim do bloqueio sem apagar a linha.
- **O2:** o "Plano técnico" da demanda ainda cita `zerar_falhas_de_login` e "na senha certa, zera antes de conferir as empresas". Falta trocar por `confirmar_senha_certa` e pelo 429 em paralelo.
- **O3:** não verifiquei o responsivo (390 e 1440 px) em navegador, nas duas rodadas. A tela não mudou desde a 1ª rodada, o 429 reaproveita o alerta do 401 e o CA-17 passa no ponta a ponta.

**Veredito da 2ª rodada: aprovada.** D-1, D-2 e D-3 foram corrigidos sem regressão. Ficam só as observações O1 a O3, que não são defeitos.

**Depois da aprovação (dev):** O1 e O2 foram atendidas no commit seguinte, que só acrescenta o teste determinístico `ca11_senhaCertaConferidaDepoisDaQuintaFalhaNaoApagaOBloqueio` e corrige o "Plano técnico", sem mudar código de produto.

**Verificação local da O3 (08/10/2026, dev, depois da aprovação):** com o disco liberado, o backend do commit `6793592` rodou localmente (`./mvnw verify`: 109 testes, nenhuma falha) e a tela foi conferida no navegador, com banco descartável e um e-mail de teste sem conta.
- **390 px:** as 4 primeiras senhas erradas mostram "E-mail ou senha incorretos."; a 5ª recebe 429 e mostra "Muitas tentativas de entrada." com "Tente novamente às 15:48." (bloqueio até 15:47:21, arredondado para o minuto seguinte, como na RN do CA-15). Sem rolagem horizontal.
- **1440 px:** a mesma mensagem, sem rolagem horizontal. Uma 6ª tentativa recebeu 429 com a mesma hora (o prazo não se estende).
- **Log e banco:** 5 "recusada", 1 "Login bloqueado" e 1 "durante bloqueio", sempre com o e-mail mascarado (`ve***@exemplo.test`); a tabela guarda só o resumo do e-mail.
