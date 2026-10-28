---
id: 059
titulo: Levar o banco do Movia para o Neon, mantendo os dados (Cloud Run pronto, mas parado)
status: em_revisao
prioridade: MVP
depende_de: [048, 049]
telas: []
perfis: []
criada_em: 2026-10-28
---

# 059 — Banco no Neon, mantendo os dados

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O Movia está no Render gratuito desde 27/10 (048 e 049). Lá, o backend leva uns 4 minutos para acordar, e o login chegou a cair no meio da subida. Além disso, o banco gratuito expira em 30 dias, por volta de 26/11. O Railway, o plano B, não volta. A Isabela quer outra hospedagem gratuita e quer manter o banco como está, com os dados de hoje. Jira: SCRUM-9.

## Objetivo
O banco do Movia passa para o Neon, com os mesmos dados que tinha no Render, e o backend do Render passa a usá-lo. O caminho pelo Google Cloud Run fica pronto para depois.

## Regras de negócio
- **RN-1** Nenhum custo e nenhum cartão: só os planos gratuitos do Neon e do Render.
- **RN-2** Os dados vão como estão: usuários (com as senhas), empresas, cadastros, histórico e sessões.
- **RN-3** O isolamento entre empresas não é desligado nem contornado durante a cópia (regras do projeto): sem `NO FORCE ROW LEVEL SECURITY`, sem `BYPASSRLS`.
- **RN-4** Continua portátil (ADR-039): os mesmos Dockerfiles e as mesmas variáveis, e nada no código depende do Google nem do Neon.
- **RN-5** Os arquivos continuam no bucket atual do Backblaze B2.

## Critérios de aceite
- **CA-1** O `scripts/copiar_banco.py` copia todas as tabelas da origem para um destino com as mesmas migrações e sem dados. No fim, a conferência mostra as mesmas linhas por tabela e por empresa nos dois bancos.
- **CA-2** Rodado de novo, o script não copia nada e só confere. Com `--conferir`, ele compara sem gravar.
- **CA-3** O script recusa:
  - bancos em migrações diferentes;
  - conexão que não seja do dono das tabelas;
  - destino com linhas que a origem não tem.

  Em qualquer divergência, nada é gravado.
- **CA-4** No banco copiado, o login funciona com a senha antiga, e os sequenciais (`GENERATED ... AS IDENTITY`) continuam de onde a origem parou.
- **CA-5** O backend do Render, com `MOVIA_DB_URL` apontando para o Neon, sobe e mostra os dados copiados.
- **CA-7** O `scripts/movia/implantar-cloud-run.ps1` fica pronto para subir o backend e o frontend no Cloud Run, com as variáveis do arquivo local, fora do git. Ele não é usado agora.
- **CA-6** Com `MOVIA_DB_CONEXOES_OCIOSAS=0`, o pool não segura conexões paradas. Sem as variáveis, o pool fica como antes.

## Fora do escopo
- Domínio próprio.
- Backups automáticos do Neon além do que o plano grátis já dá.
- Garantir a conferência de prazos das 04:30 com o serviço dormindo (já era assim no Render).

## Perguntas em aberto
- [x] (bloqueante? não) Qual hospedagem? A Isabela escolheu Neon e Google Cloud Run em 28/10. No mesmo dia, ao ligar o faturamento, o Google pediu um pré-pagamento de R$ 200, e ela preferiu ficar com o Render para o backend e o frontend, com o banco no Neon, sem cartão. O script do Cloud Run fica no repositório, testado com o `gcloud` simulado.
- [x] (bloqueante? não) Região? `us-east1` no Cloud Run e `us-east-1` no Neon. `us-east1` está nas regiões da cota grátis do Cloud Run, e as duas ficam perto uma da outra e do Render de hoje (Virgínia).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- `application.yml`: `minimum-idle` e `idle-timeout` do Hikari por variável, com o padrão do Hikari quando a variável não vem.
- `scripts/copiar_banco.py` (psycopg 3):
  - lê as tabelas, as colunas e as chaves estrangeiras do catálogo, e grava as tabelas mãe antes das filhas;
  - nas tabelas que apontam para si mesmas (`ponto_ajuste`), grava a linha apontada antes da que aponta;
  - usa o texto do próprio Postgres (`::text` na leitura, `::tipo` na gravação), sem perda, PostGIS incluído;
  - compara origem e destino como multiconjuntos de linhas.
- `scripts/movia/implantar-cloud-run.ps1` + `infra/cloud-run/`: build no Cloud Build (`imagem.cloudbuild.yaml`), limpeza das imagens antigas (`limpeza-das-imagens.json`) e o modelo das variáveis (`backend.env.exemplo.yaml`).
- `scripts/movia/rodar-sql.ps1`: roda o `papeis.sql` (e os outros scripts SQL) com o `psql` de uma imagem do Postgres, com as senhas pedidas sem eco e repassadas por variável de ambiente.
- `docs/implantacao.md` (seções Render com o banco no Neon, Cloud Run e Levar os dados) e ADR-041.

## Notas do dev
Branch: `demanda/059-implantacao-neon-e-cloud-run`.

**Como testei:**
- **Bancos:** dois Postgres 17 com PostGIS, preparados pelo `papeis.sql` com um administrador sem superusuário, como no Render.
- **Origem:** o backend subiu com o seed local, com 8 empresas e 4.260 linhas.
- **Destino:** o backend subiu sem perfil, com as tabelas vazias.
- **Cópia:**
  - o `--conferir` apontou as faltas e saiu com 1;
  - a cópia levou 18 s e conferiu;
  - um segundo `--conferir` saiu com 0, e a cópia rodada de novo não copiou nada.
- **Backend no banco copiado:** o login com a senha do seed funcionou, e o histórico continuou da sequência 60.
- **Recusa:** a conexão com o `movia_app` foi recusada.
- **Ordenação:** a das tabelas que apontam para si mesmas foi testada à parte, com cadeia e com ciclo.
- **Script de implantação:** rodou com o `gcloud` simulado, conferindo os comandos e o arquivo de variáveis montado.
- **`rodar-sql.ps1`:** rodou o `papeis.sql` num Postgres com PostGIS, com os prompts simulados. Os dois papéis entraram com as senhas digitadas, e as variáveis de ambiente foram limpas no fim.
- **Ainda não testado:** a implantação de verdade no Cloud Run, parada pelo pré-pagamento.

**Decisões tomadas**
- **Copiar empresa por empresa em vez de `pg_dump`:** o dump exigiria desligar o `FORCE ROW LEVEL SECURITY` ou um usuário com `BYPASSRLS`. As políticas de leitura privilegiada do dono (empresa, vínculo, perfis) mostram todas as linhas, então cada leitura filtra também pela coluna da empresa.
- **Gatilhos do destino desligados durante a carga** (`DISABLE TRIGGER USER`, na mesma transação): o gatilho de empresa nova criaria os cargos e perfis padrão, que já vêm da origem. As chaves estrangeiras continuam valendo.
- **Imagens pelo Cloud Build com um `cloudbuild.yaml`:** o `gcloud run deploy --source` não aceita outro Dockerfile, e o frontend usa o `Dockerfile.producao`.
- **Variáveis num arquivo local fora do git** em vez do Secret Manager: é uma pessoa só no projeto, e o painel do Cloud Run já mostra as variáveis só para quem é dono do projeto, como no Render.

## Resultado do QA
Sem QA, por decisão da Isabela.
