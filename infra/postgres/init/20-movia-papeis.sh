#!/bin/bash
# Cria os papéis do Movia na primeira subida do banco (docker compose e Testcontainers).
#   movia_owner: dono do schema e das tabelas; só as migrações (Flyway) usam.
#   movia_app:   papel da aplicação; sem BYPASSRLS, sem superusuário, não é dono de nada.
# As senhas vêm de variáveis de ambiente; nada fica no repositório.
set -euo pipefail

: "${MOVIA_DB_OWNER_PASSWORD:?defina MOVIA_DB_OWNER_PASSWORD}"
: "${MOVIA_DB_APP_PASSWORD:?defina MOVIA_DB_APP_PASSWORD}"

psql -v ON_ERROR_STOP=1 \
     --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v owner_pw="$MOVIA_DB_OWNER_PASSWORD" \
     -v app_pw="$MOVIA_DB_APP_PASSWORD" \
     -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE movia_owner LOGIN PASSWORD :'owner_pw'
    NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE movia_app LOGIN PASSWORD :'app_pw'
    NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
-- Hash de senha no seed do ambiente local.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
GRANT CONNECT ON DATABASE :"db" TO movia_owner, movia_app;

CREATE SCHEMA movia AUTHORIZATION movia_owner;
REVOKE ALL ON SCHEMA movia FROM PUBLIC;

-- Tabelas do Movia em "movia"; funções e tipos do PostGIS em "public".
ALTER ROLE movia_owner SET search_path = movia, public;
ALTER ROLE movia_app SET search_path = movia, public;
SQL
