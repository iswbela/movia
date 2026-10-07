---
id: 001
titulo: Subir o esqueleto do Movia com isolamento entre empresas garantido no banco
status: em_revisao
prioridade: MVP
depende_de: []
telas: []
perfis: []
criada_em: 2026-10-07
---

# 001 — Subir o esqueleto do Movia com isolamento entre empresas garantido no banco

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O Movia nasce multiempresa (ADR-001) e o isolamento entre empresas tem de ser imposto no banco, com Row-Level Security, e coberto por teste (docs/regras.md, PROMPT-DEV §6). Ainda não há código de produto. Antes de qualquer tela, precisamos da fundação: os projetos `backend/` e `frontend/`, o ambiente local com um comando, as migrações, o isolamento por empresa provado contra um Postgres real, a verificação das fronteiras entre módulos e o CI.

O antigo item "001 Esqueleto" do HANDOFF §12 passava de 3 dias e foi dividido em três demandas:
- **001 (esta):** esqueleto, multiempresa/RLS, teste de isolamento, Spring Modulith, docker compose e CI;
- **002:** login, perfis e as telas de login, seleção de empresa e carregamento;
- **003:** auditoria.

## Objetivo
A Isabela sobe banco, armazenamento de arquivos e backend com um comando, e o CI prova a cada PR que uma empresa não lê nem altera dados de outra, nem por query nativa nem por job.

## Histórias
- Como desenvolvedora, quero subir o ambiente local com um comando, para começar qualquer demanda sem configuração manual.
- Como dona do produto, quero que o CI falhe se uma empresa conseguir ver ou alterar dados de outra, para nunca vender um SaaS que vaza dados entre clientes.
- Como desenvolvedora, quero que o build quebre quando um módulo acessar o interior de outro, para manter o monólito modular saudável.

## Regras de negócio
- **RN-1** Versões da stack: **Java 25 (LTS)**, **Spring Boot 4.1.x**, **Angular 22**, com **Node ^22.22.3 ou ^24.15**. Ficam registradas na ADR-004. _(fonte: decisão da Isabela em 07/10/2026; ADR-004)_
- **RN-2** Pacote raiz `br.com.movia`. Cada módulo é um pacote de primeiro nível (PROMPT-DEV §5). Nesta demanda só nasce o módulo `empresas` (e o que for transversal para o contexto de empresa). Os demais módulos só são criados quando a demanda deles chegar. _(fonte: ADR-005, PROMPT-DEV §5)_
- **RN-3** Toda tabela de negócio tem `empresa_id uuid not null`, um índice que começa por `empresa_id`, `ENABLE` e `FORCE ROW LEVEL SECURITY` e uma política `USING (empresa_id = current_setting('app.empresa_id', true)::uuid)` com o mesmo `WITH CHECK`. _(fonte: PROMPT-DEV §6)_
- **RN-4** Falha fechada: sem contexto de empresa definido, nenhuma linha é lida e nenhuma linha é gravada. _(fonte: PROMPT-DEV §6)_
- **RN-5** A aplicação conecta com um papel de banco **sem** `BYPASSRLS`, que não é superusuário e não é dono das tabelas. As migrações (Flyway) rodam com o papel dono. As credenciais dos dois papéis vêm de variáveis de ambiente. _(fonte: PROMPT-DEV §6 e §7.6)_
- **RN-6** O contexto de empresa é definido **a cada transação** com `set_config('app.empresa_id', <id>, true)` (vale só para a transação e não vaza pelo pool de conexões). O id vem do contexto autenticado (a partir da 002) ou do executor de jobs, **nunca** de parâmetro da requisição. _(fonte: PROMPT-DEV §6)_
- **RN-7** A tabela de empresas também é protegida: no contexto de uma empresa, só a linha dela é visível. A listagem de todas as empresas existe apenas por um **caminho privilegiado, explícito e restrito**, que devolve só o mínimo necessário (id, código, nome, ativa). Esse caminho é usado pelo executor de jobs (aqui) e pela seleção de empresa (002). _(fonte: PROMPT-DEV §6, "Só a listagem de empresas usa um caminho privilegiado e explícito")_
- **RN-8** Empresa tem, no mínimo: id (UUID), código de 3 letras maiúsculas (único), nome e situação ativa/inativa. _(fonte: design "Movia Login" 3a, selo de código de 3 letras; ADR-012)_
- **RN-9** Jobs percorrem as empresas **ativas** e executam a tarefa empresa por empresa, cada uma na sua transação e com o seu contexto. Uma falha na empresa A é registrada no log e não impede a execução nas demais. _(fonte: PROMPT-DEV §6; continuidade em caso de falha: [HIPÓTESE], motivada pelo risco do HANDOFF §11 "um alerta que falha pode gerar ônibus parado")_
- **RN-10** Nunca desligar nem contornar o RLS, nem em seed, nem em teste, nem "temporariamente". O teste de isolamento nunca é desligado nem marcado como ignorado. _(fonte: docs/regras.md, PROMPT-DEV §6)_
- **RN-11** IDs em UUID; instantes em `timestamptz`; dia de operação em `date`; fuso `America/Sao_Paulo`. _(fonte: PROMPT-DEV §5)_
- **RN-12** Sem segredos no repositório: senhas e chaves só por variável de ambiente; o repositório traz um `.env.example` com valores de exemplo e o `.env` real fica fora do Git. _(fonte: PROMPT-DEV §7.6)_
- **RN-13** Dados de desenvolvimento (seed) só no ambiente local: as 7 empresas fictícias da seção "Dados de teste". Nenhum seed roda automaticamente fora do ambiente local. O seed respeita o RLS (RN-10). _(fonte: ADR-012; restrição ao ambiente local: [HIPÓTESE])_
- **RN-14** Testes que envolvem banco rodam contra PostgreSQL + PostGIS real (Testcontainers), com a **mesma imagem** do docker compose. Nada de H2. _(fonte: PROMPT-DEV §4)_

## Critérios de aceite

**Ambiente local**
- **CA-1** Dado um clone limpo do repositório e um `.env` copiado do `.env.example`, Quando a desenvolvedora executa o comando único de subida documentado no README, Então sobem o PostgreSQL com a extensão PostGIS disponível (`SELECT postgis_version()` responde) e o MinIO respondendo no seu endpoint de saúde.
- **CA-2** Dado o ambiente do CA-1 no ar, Quando o backend é iniciado no perfil local, Então as migrações do Flyway são aplicadas com o papel dono, a aplicação conecta com o papel da aplicação, o endpoint de saúde responde "UP" e as 7 empresas fictícias existem com os códigos da seção "Dados de teste".
- **CA-3** Dado o repositório, Quando se procura por senhas, chaves ou tokens em arquivos versionados, Então não há nenhum valor real: só o `.env.example`, com valores de exemplo, e o `.env` aparece no `.gitignore`.

**Papéis do banco**
- **CA-4** Dado o banco migrado, Quando um teste consulta o catálogo do Postgres sobre o papel da aplicação, Então ele não tem `BYPASSRLS`, não é superusuário e não é dono de nenhuma tabela do schema da aplicação.

**Isolamento (RLS): teste automatizado com Testcontainers, empresas A e B criadas no próprio teste**
- **CA-5** (catálogo) Dado o banco migrado, Quando o teste percorre todas as tabelas do schema da aplicação que têm a coluna `empresa_id`, Então cada uma tem RLS habilitado **e** forçado, uma política com `USING` e `WITH CHECK` baseada em `app.empresa_id` e um índice que começa por `empresa_id`. Se uma tabela nova não cumprir isso, o teste falha e aponta o nome da tabela.
- **CA-6** (falha fechada) Dado que existem dados das empresas A e B, Quando uma transação roda **sem** contexto de empresa, Então toda leitura numa tabela de negócio devolve zero linhas e toda inserção é rejeitada.
- **CA-7** (leitura pela camada de persistência) Dado um registro da empresa A, Quando a aplicação, no contexto da empresa B, lista os registros e busca o registro de A pelo id, Então a lista contém apenas registros de B e a busca por id retorna "não encontrado".
- **CA-8** (escrita) Dado um registro da empresa A, Quando a aplicação, no contexto da empresa B, tenta alterar e excluir esse registro, Então nenhuma linha é afetada e o registro de A fica igual. E Quando, no contexto de B, tenta inserir um registro com `empresa_id` de A, Então a inserção é rejeitada pelo banco.
- **CA-9** (query nativa) Dado dados de A e B, Quando a aplicação, no contexto de B, executa uma query SQL nativa sem nenhum filtro por empresa (ex.: `select * from <tabela>`), Então só vêm linhas de B. E um `update` nativo sem filtro altera só linhas de B.
- **CA-10** (pool de conexões) Dado um pool configurado com **uma única conexão** no teste, Quando uma transação roda no contexto de A e, em seguida, outra transação roda nessa mesma conexão sem definir contexto, Então a segunda não enxerga nenhuma linha de A.
- **CA-11** (job) Dado A e B ativas, cada uma com seus registros, e uma empresa C inativa, Quando o executor de jobs roda uma tarefa de teste que conta os registros visíveis, Então a tarefa roda uma vez para A e uma vez para B (não para C), e cada execução enxerga só os registros da própria empresa.
- **CA-12** (job com falha) Dado A e B ativas, Quando a tarefa de teste lança erro na execução de A, Então o erro é registrado no log com o id da empresa, a execução de B acontece normalmente e enxerga só os dados de B.
- **CA-13** (tabela de empresas) Dado as empresas A e B, Quando a aplicação, no contexto de B, consulta diretamente a tabela de empresas, Então vê apenas a linha de B. E Quando usa o caminho privilegiado de listagem (RN-7), Então recebe A e B apenas com id, código, nome e situação.
- **CA-14** Dado o código do repositório, Quando o CI roda, Então nenhum teste de isolamento está desligado ou marcado como ignorado; se estiver, o CI falha. _(verificação automática no CI)_

**Módulos e build**
- **CA-15** Dado o backend, Quando os testes rodam, Então o teste de verificação do Spring Modulith (`ApplicationModules.of(...).verify()`) passa. E Dado que se cria, numa branch descartável, uma dependência de um módulo para uma classe interna de outro, Quando os testes rodam, Então esse teste falha. _(passo manual descrito nas Notas do dev)_
- **CA-16** Dado o `frontend/`, Quando se executam lint, testes e build do Angular com a versão de Node fixada no projeto, Então os três passam. O projeto não tem telas de produto nesta demanda.

**CI**
- **CA-17** Dado um PR aberto ou um push na `main`, Quando o GitHub Actions roda, Então executa build e testes do backend (incluindo Testcontainers e o teste do Modulith) e lint, testes e build do frontend. Qualquer falha marca o PR como reprovado.

**Registro de decisões**
- **CA-18** Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então a ADR-004 traz as versões exatas usadas (Java, Spring Boot, Spring Modulith, Angular, Node, PostgreSQL e PostGIS) e há uma ADR nova com a escolha da ferramenta de build do backend (Gradle ou Maven) e o porquê.
- **CA-19** Dado o README, Quando uma pessoa nova segue apenas o que está escrito, Então consegue subir o ambiente, rodar o backend e rodar os testes (incluindo o pré-requisito de Docker para os Testcontainers).

**Não se aplica nesta demanda:** permissões por perfil, estados de tela (vazio, carregando, erro, sem conexão, sem permissão), auditoria e formatos pt-BR na interface, porque não há tela nem usuário. Entram na 002 e na 003.

## Dados de teste
- **Seed local (CA-2):** as 7 empresas fictícias abaixo, todas ativas. Só a Irmãos Lessa é real (nome autorizado, ADR-012); as demais são fictícias, sem dados próprios.

| Código | Nome |
|---|---|
| IML | Irmãos Lessa |
| VIP | Viação Ipê Dourado |
| EVS | Expresso Vale Sereno |
| RQT | Rota Quaresmeira |
| FPC | Fretamentos Pedra Clara |
| TLG | Translago Fretamento |
| CNV | Caminhos do Norte Viagens |

- **Testes de isolamento (CA-5 a CA-14):** as empresas A, B e C são criadas pelo próprio teste, com UUIDs gerados, e não dependem do seed. Os registros de negócio usados para provar o isolamento ficam numa **tabela de amostra criada só no ambiente de teste**, com a mesma estrutura e a mesma política de RLS exigidas pela RN-3. Motivo: esta demanda não cria nenhuma tabela de negócio real; as demandas seguintes (002 em diante) estendem o teste às tabelas reais, e o CA-5 garante que toda tabela nova com `empresa_id` cumpra a regra.
- `docs/design/dados-ficticios.json`: não é usado nesta demanda, além da Irmãos Lessa (`emp_lessa`).

## Fora do escopo
- Login, usuários, perfis e qualquer tela (demanda 002).
- Auditoria (demanda 003).
- Biblioteca de componentes e tokens visuais do Angular (demanda 002).
- Integração da aplicação com o MinIO (upload, buckets, URLs): só o serviço sobe no compose. A integração entra com documentos e fotos.
- Agendador de prazos e qualquer job de negócio: aqui só existe o executor por empresa e a tarefa de teste.
- Cadastro, edição ou desativação de empresas pela interface ou pela API.
- Deploy, hospedagem de produção, backups e monitoramento.
- Módulos `frota`, `motoristas`, `contratos`, `operacao`, `pendencias`, `notificacoes` e `financeiro`.
- `mobile/` (Flutter, fase 2).

## Perguntas em aberto
- [ ] (bloqueante? não) A hospedagem de produção ainda não está decidida (PROMPT-DEV §11). O CI desta demanda só builda e testa, sem deploy. — quem responde: Isabela
- [x] (bloqueante? não) O PROMPT-DEV §10, item 6, ainda descreve a 001 com login e auditoria. Atualizar o texto para "001 a 003"? — quem responde: Isabela. **Resolvido:** texto atualizado.

## Notas do analista
- **Exceção à fatia vertical:** esta demanda não tem tela, porque é a fundação. O valor entregue e verificável é "o ambiente sobe com um comando e o CI prova o isolamento". A primeira fatia de ponta a ponta é a 002.
- **Tabela de amostra só de teste:** escolhida para não inventar uma tabela de negócio só para testar. O risco é o teste provar o mecanismo e não as tabelas reais. Esse risco é coberto pelo CA-5 (catálogo, que vale para toda tabela futura) e pela obrigação de cada demanda seguinte incluir as suas tabelas no teste A/B.
- **Tamanho estimado:** M (2 a 3 dias). Se apertar, o primeiro corte é o CA-14 (verificação automática de teste ignorado), que pode virar revisão manual do QA.
- **Encadeamento:** 001 → 002 (login e perfis, usa o caminho privilegiado da RN-7 para a seleção de empresa) → 003 (auditoria) → 004 (cadastro de ônibus).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Módulo `empresas`** (`br.com.movia.empresas`):
  - API pública: `EmpresaContexto` (`ScopedValue` do Java 25), `ExecutorPorEmpresa`, `ListagemPrivilegiadaDeEmpresas` e `EmpresaResumo`;
  - interno (`internal`): `TransacaoComEmpresa`, um `JpaTransactionManager` que faz o `set_config` no início de cada transação, e `ListagemPrivilegiadaJdbc`.
- **Migrações (Flyway, papel dono):**
  - `V1__multiempresa`: privilégios padrão do papel da aplicação, `movia.empresa_atual()`, a tabela `empresa` com RLS forçado e `movia.listar_empresas()`;
  - `db/seed-local/R__empresas_ficticias`: só no perfil `local`;
  - `db/teste/V9000__amostra_isolamento`: só nos testes.
- **Papéis:** `infra/postgres/init/20-movia-papeis.sh` cria `movia_owner` e `movia_app` e roda no compose e no Testcontainers, com o mesmo arquivo e a mesma imagem.
- **Riscos tratados:**
  - parâmetro vazio no pool, resolvido com `nullif` (ADR-015);
  - dono das tabelas sujeito ao RLS (FORCE), então o seed e os testes inserem empresa no próprio contexto;
  - porta 8080 ocupada na máquina local, então o padrão é a 8090.

## Notas do dev
Branch: `demanda/001-esqueleto-multiempresa-rls`.

**CA → teste**

| CA | Como é coberto |
|---|---|
| CA-1 | Manual: `docker compose up -d`; `select postgis_version()` respondeu 3.6 e o MinIO devolveu 200 em `/minio/health/live` |
| CA-2 | `AplicacaoSobeTest` (saúde UP e PostGIS) + `SeedLocalTest` (7 empresas) + manual: `spring-boot:run` no perfil local, saúde UP na 8090 |
| CA-3 | `SemSegredosNoRepositorioTest` (senha só por `${VAR}`; `.env` ignorado, `.env.example` versionado) |
| CA-4 | `PapeisDoBancoTest` (sem superusuário, sem BYPASSRLS, não é dono de nada; migrações instaladas pelo dono) |
| CA-5 | `CatalogoRlsTest` (toda tabela com `empresa_id`: RLS habilitado e forçado, política USING/WITH CHECK e índice; aponta a tabela que falhar) |
| CA-6 | `IsolamentoEntreEmpresasTest.ca6_*` |
| CA-7 | `IsolamentoEntreEmpresasTest.ca7_*` |
| CA-8 | `IsolamentoEntreEmpresasTest.ca8_*` |
| CA-9 | `IsolamentoEntreEmpresasTest.ca9_*` (JDBC e consulta nativa pelo JPA) |
| CA-10 | `PoolDeConexoesTest` (pool com 1 conexão; confere que é o mesmo `pg_backend_pid`) |
| CA-11 | `ExecutorPorEmpresaTest.ca11_*` (inativa não roda) |
| CA-12 | `ExecutorPorEmpresaTest.ca12_*` (log com o id da empresa) |
| CA-13 | `IsolamentoEntreEmpresasTest.ca13_*` (tabela de empresas isolada, listagem privilegiada com 4 campos, aplicação sem permissão de cadastrar empresa) |
| CA-14 | Job "Nenhum teste desligado" no CI (procura `@Disabled`, `assume*`, `@EnabledIf`/`@DisabledIf` e `skip` no front) |
| CA-15 | `ModulosTest`. Passo manual feito: uma classe em `br.com.movia.frota` usando `empresas.internal.*` derrubou o teste com "Module 'frota' depends on non-exposed type"; a classe foi removida |
| CA-16 | `npm run lint`, `npm test` e `npm run build` em `frontend/` |
| CA-17 | `.github/workflows/ci.yml` (jobs backend, frontend e testes desligados) |
| CA-18 | ADR-004 (versões exatas) e ADR-014 (Maven) em `docs/decisoes.md` |
| CA-19 | README, seção "Ambiente local" |

**Prova de que os testes pegam vazamento:** trocar temporariamente a política da amostra por `USING (true)` fez 6 testes falharem e 1 dar erro (isolamento, executor e catálogo). A alteração foi revertida.

**Como testar manualmente**
1. `cp .env.example .env` e `docker compose up -d`.
2. `cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=local`.
3. Abrir `http://localhost:8090/actuator/health`; deve responder `{"status":"UP"}`.
4. `docker compose exec postgres psql -U postgres -d movia -c "select codigo, nome from movia.empresa"`: lista as 7 empresas (o superusuário do container ignora o RLS; a aplicação não).

**Decisões**
- Maven (ADR-014).
- `movia.empresa_atual()` com `nullif` no lugar da expressão literal da RN-3 (ADR-015).
- Contexto por `ScopedValue`: precisa ser ligado antes de abrir a transação. Contexto ligado dentro de uma transação já aberta não tem efeito (falha fechada).
- Os papéis dos dois bancos usam `search_path = movia, public`: tabelas no `movia` e PostGIS no `public`.
- Porta padrão do backend: 8090, configurável por `MOVIA_BACKEND_PORT`.
- O `R__empresas_ficticias` só roda no perfil `local`; não há perfil padrão, então produção nunca roda o seed por esquecimento.

**Débitos e avisos**
- A imagem do MinIO da Chainguard só tem a tag `latest` gratuita, o que pode mudar o comportamento sem aviso. Rever quando a integração com arquivos chegar.
- O CI ainda não rodou no GitHub. Ele roda com o PR; o resultado aparece na aba Checks.
- O frontend é só a casca: tokens visuais, biblioteca de componentes e locale pt-BR ficam para a 002.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/001-esqueleto-multiempresa-rls.md`.
