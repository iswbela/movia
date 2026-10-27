---
id: 049
titulo: Subir a implantação sem o seed e criar o primeiro acesso por script
status: em_revisao
prioridade: MVP
depende_de: [048]
telas: []
perfis: [admin do sistema]
criada_em: 2026-10-27
---

# 049 — Primeiro acesso sem o seed

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 048 subia a hospedagem com o perfil `local`, que traz a massa fictícia e os usuários do seed, todos com a mesma senha (`MOVIA_SEED_SENHA`). No primeiro deploy no Render, a Isabela pediu o contrário: nada do seed; as pessoas, mesmo fictícias, são cadastradas no sistema como se fossem reais, cada uma com a própria senha. Sem o seed, o banco sobe vazio e ninguém entra, porque a primeira empresa e o primeiro admin do sistema só existiam pelo seed (ADR-037: "com nenhuma empresa ativa, a primeira continua sendo criada no banco").

## Objetivo
Quem implanta cria, uma vez, o primeiro admin do sistema e a primeira empresa; o resto entra pela tela.

## Regras de negócio
- **RN-1** A hospedagem sobe sem perfil: nenhum dado do seed entra (nem a HML da ADR-038).
- **RN-2** O `infra/postgres/primeiro-acesso.sql`, rodado com o papel dono, cria o admin do sistema (nome e e-mail dados, senha provisória) e a primeira empresa, por padrão `HML · Homologação`, com o catálogo padrão de documentos, como o cadastro de clientes pela tela (V64).
- **RN-3** No primeiro login, a senha provisória só deixa criar a senha nova (009); depois disso o admin entra na empresa.
- **RN-4** Se já existe um admin do sistema, o script não muda nada.

## Critérios de aceite
- **CA-1** Num banco recém-migrado, o script cria exatamente um usuário e uma empresa; rodado de novo, os números não mudam.
- **CA-2** O admin entra com a senha provisória pelo nginx do frontend, recebe `criarSenha`, cria a senha e entra na Homologação.
- **CA-3** O `render.yaml` não pede mais `MOVIA_SEED_SENHA` nem liga o perfil `local`.

## Fora do escopo
- Tela para criar o primeiro admin.
- Levar dados de um banco para outro.

## Perguntas em aberto
- [x] (bloqueante? sim) Como criar o primeiro acesso? — Script SQL, como o `papeis.sql` (Isabela, 27/10).
- [x] (bloqueante? sim) Qual a primeira empresa? — `HML · Homologação` (Isabela, 27/10).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- `infra/postgres/primeiro-acesso.sql`: usuário com `senha_provisoria` e `admin_sistema`, hash `{bcrypt}` pelo pgcrypto (o formato da aplicação), registro da marca com o próprio admin como autor e `movia.criar_empresa`. Tudo numa transação.
- `render.yaml`: sem `SPRING_PROFILES_ACTIVE` e sem `MOVIA_SEED_SENHA`.
- Workflow `Implantação`: backend sem perfil, o script duas vezes, a contagem de usuários e empresas e o login com a troca da senha provisória pelo nginx.
- `docs/implantacao.md` e atualização da ADR-039.

## Notas do dev
Branch: `demanda/049-primeiro-acesso-sem-seed`.

## Resultado do QA
Sem QA, por decisão da Isabela.
