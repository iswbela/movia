---
id: 048
titulo: Subir o Movia numa hospedagem com contêineres (Render agora, Railway depois) sem prender o projeto a ela
status: em_revisao
prioridade: MVP
depende_de: []
telas: []
perfis: []
criada_em: 2026-10-27
---

# 048 — Implantação portátil

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Até aqui o Movia só roda na máquina, pelo `docker compose` (a hospedagem ficou fora da 001). A Isabela quer o sistema no ar para demonstração. O Railway, a primeira opção, está fora do ar; a escolha agora é o Render, com a volta para o Railway quando ele voltar.

Três peças do ambiente local não servem numa hospedagem:
- o `Dockerfile` do frontend roda o `ng serve` e manda o `/api` para `http://backend:8090`, um endereço que só existe no compose;
- os papéis do banco (`movia_owner` e `movia_app`) são criados pelo `infra/postgres/init/20-movia-papeis.sh`, que só roda na primeira subida do contêiner do Postgres;
- o MinIO é um contêiner do compose; a hospedagem precisa de um storage compatível com S3 de fora.

## Objetivo
Quem tem acesso ao painel da hospedagem sobe banco, backend e frontend só com os Dockerfiles do repositório, um script SQL e variáveis de ambiente, e leva tudo para outra hospedagem trocando só as variáveis.

## Regras de negócio
- **RN-1** Nada do código depende da hospedagem: a configuração é por variável de ambiente, com as mesmas chaves em qualquer lugar. O arquivo próprio do Render (`render.yaml`) é opcional e não é lido por mais nada.
- **RN-2** O navegador fala só com o endereço do frontend: o `/api` passa pelo nginx do frontend até o backend. Os cookies da sessão e do CSRF continuam no domínio do frontend (mesma origem, como no local).
- **RN-3** O isolamento entre empresas continua igual: a aplicação conecta com `movia_app` (sem `BYPASSRLS`, sem ser dona de nada) e as migrações com `movia_owner` (demanda 001).
- **RN-4** Nenhum segredo no repositório: senhas e segredos são gerados no painel da hospedagem.
- **RN-5** A demonstração usa o perfil `local`, com as empresas e as pessoas fictícias do seed. O resumo diário por e-mail fica desligado enquanto não houver um servidor de e-mail.

## Critérios de aceite
- **CA-1** A imagem de `frontend/Dockerfile.producao` serve o build de produção na porta de `PORT` (padrão 8080), devolve o `index.html` nas rotas do Angular (ex.: `/viagens`) e encaminha `/api/...` para `MOVIA_BACKEND_ENDERECO`, com HTTP ou HTTPS.
- **CA-2** O envio de um arquivo de 10 MB passa pelo nginx (o limite do backend é 12 MB).
- **CA-3** O `infra/postgres/papeis.sql`, rodado com o usuário administrador num Postgres vazio, deixa o banco como o script do compose: PostGIS e pgcrypto, os dois papéis com as senhas dadas e o schema `movia` do dono. Rodado de novo, não falha e só troca as senhas.
- **CA-4** O backend aceita o banco por `MOVIA_DB_URL` ou pelas partes `MOVIA_DB_HOST`, `MOVIA_DB_PORTA` e `MOVIA_DB_NOME`, e a porta por `MOVIA_BACKEND_PORT` ou `PORT`. Sem nenhuma delas, o comportamento local não muda.
- **CA-5** O `docker compose up --build` e o `scripts/verificar.sh` continuam passando como na `main`.

## Fora do escopo
- Escolher a hospedagem definitiva e um domínio próprio.
- Perfil de produção sem o seed, com a criação do primeiro admin do sistema: fica para uma demanda própria.
- Backups, monitoramento e alertas.
- Servidor de e-mail de verdade (ADR-035: escolher o provedor é implantação).

## Perguntas em aberto
- [x] (bloqueante? não) Plano pago? — Não: a Isabela não quer pagar nada pelo projeto por enquanto. O guia usa os planos gratuitos e avisa os limites (o banco gratuito do Render expira em 30 dias; o serviço dorme sem uso).
- [x] (bloqueante? não) Qual storage S3? — Qualquer um compatível (Cloudflare R2, Backblaze B2, MinIO próprio). O guia mostra as variáveis; a escolha é de quem implanta.

## Notas do analista
O que muda entre Render e Railway são só os endereços nas variáveis. No Railway, a referência de variáveis monta o `MOVIA_DB_URL` direto e o storage pode ser um MinIO com volume.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- `frontend/Dockerfile.producao` + `frontend/nginx.conf.template`: build do Angular e nginx oficial. O template usa `PORT`, `MOVIA_BACKEND_ENDERECO` e os resolvedores de DNS do contêiner (`NGINX_ENTRYPOINT_LOCAL_RESOLVERS`), para o endereço do backend ser resolvido a cada 30 s e não ficar preso ao IP da subida. O `frontend/Dockerfile` do compose não muda.
- `infra/postgres/papeis.sql`: o mesmo preparo do `20-movia-papeis.sh`, idempotente, para rodar com `psql` no banco da hospedagem. O `.sh` continua sendo o do compose e dos testes.
- `application.yml`: `MOVIA_DB_URL` com as partes como padrão e `server.port` com `PORT` como segundo padrão.
- `render.yaml`: banco, backend e frontend no plano gratuito, com os segredos gerados pelo Render e os endereços pedidos na criação.
- `docs/implantacao.md`: o passo a passo do Render e o que muda no Railway.

## Notas do dev
Branch: `demanda/048-implantacao-portatil`.

**Como testar:** o workflow manual `Implantação` (`.github/workflows/implantacao.yml`) sobe tudo como a hospedagem: Postgres 17 com PostGIS e um administrador dono do banco, com `CREATEROLE` e sem superusuário (como o do Render); o `papeis.sql` duas vezes e a recusa com um papel sem `CREATEROLE`; o backend pela imagem, com o banco em partes e a porta em `PORT`; o frontend pelo `Dockerfile.producao`. Depois entra como `diretor.lessa@exemplo.com.br` pelo nginx, com o cookie do CSRF e a origem do site, abre uma rota do Angular direto e manda um corpo de 11 MB sem 413. O Docker desta máquina estava parado (socket travado), por isso a checagem roda no GitHub.

**Decisões tomadas**
- **Frontend em contêiner com nginx, não site estático do Render:** o encaminhamento de `/api` fica no repositório e vale em qualquer hospedagem; o navegador continua numa origem só, sem mexer em CORS nem em `SameSite`.
- **Resolver do nginx pelos DNS do contêiner** (`NGINX_ENTRYPOINT_LOCAL_RESOLVERS` da imagem oficial): com o endereço numa variável, o nginx resolve o nome a cada 30 s, e o backend pode trocar de IP sem reiniciar o frontend.
- **`papeis.sql` separado do `20-movia-papeis.sh`:** o `.sh` é lido pelos testes (Testcontainers) e pelo compose, na primeira subida do contêiner; o `.sql` é idempotente e confere `CREATEROLE` antes de começar. O `GRANT movia_owner TO CURRENT_USER` é o que deixa um administrador sem superusuário entregar o schema ao dono.
- **Postgres 17 no Render:** o compose usa o 18; as migrações não usam nada do 18, e o workflow sobe o 17 para conferir.
- **Resumo diário desligado na demonstração** com `MOVIA_RESUMO_VERIFICACAO=-`: no perfil local o e-mail aponta para o Mailpit, que não existe lá, e a verificação tentaria de novo a cada minuto.

**Débitos**
- Perfil de produção sem o seed, com a criação do primeiro admin do sistema.
- Levar dados entre bancos com `FORCE ROW LEVEL SECURITY` (exige `BYPASSRLS`).

## Resultado do QA
