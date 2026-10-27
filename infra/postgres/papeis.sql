-- Preparo do banco do Movia numa hospedagem (048): o mesmo do init/20-movia-papeis.sh, que só roda na
-- primeira subida do contêiner do compose. Roda uma vez, com o usuário administrador do banco, antes da
-- primeira subida do backend; rodado de novo, só troca as senhas.
--   movia_owner: dono do schema e das tabelas; só as migrações (Flyway) usam.
--   movia_app:   papel da aplicação; sem BYPASSRLS, sem superusuário, não é dono de nada.
--
-- psql "<conexão do administrador>" -v owner_pw="$MOVIA_DB_OWNER_PASSWORD" \
--      -v app_pw="$MOVIA_DB_APP_PASSWORD" -f infra/postgres/papeis.sql
\set ON_ERROR_STOP on

\if :{?owner_pw}
\else
    \echo 'Passe a senha do movia_owner: -v owner_pw=...'
    SELECT 1/0 AS falta_owner_pw;
\endif
\if :{?app_pw}
\else
    \echo 'Passe a senha do movia_app: -v app_pw=...'
    SELECT 1/0 AS falta_app_pw;
\endif

SELECT rolsuper OR rolcreaterole AS pode_criar_papeis FROM pg_roles WHERE rolname = current_user \gset
\if :pode_criar_papeis
\else
    \echo 'Este usuário não pode criar papéis (CREATEROLE). Use o usuário administrador do banco.'
    SELECT 1/0 AS sem_createrole;
\endif

-- Funções e tipos do PostGIS em "public"; pgcrypto para o hash de senha do seed.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'movia_owner') AS criar_owner,
       NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'movia_app') AS criar_app \gset
\if :criar_owner
CREATE ROLE movia_owner NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
\endif
\if :criar_app
CREATE ROLE movia_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
\endif
ALTER ROLE movia_owner WITH LOGIN PASSWORD :'owner_pw';
ALTER ROLE movia_app WITH LOGIN PASSWORD :'app_pw';

SELECT current_database() AS db \gset
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO movia_owner, movia_app;

-- Fora do superusuário, entregar o schema a outro papel exige ser membro dele.
GRANT movia_owner TO CURRENT_USER;
CREATE SCHEMA IF NOT EXISTS movia AUTHORIZATION movia_owner;
REVOKE ALL ON SCHEMA movia FROM PUBLIC;

-- Tabelas do Movia em "movia"; funções e tipos do PostGIS em "public".
ALTER ROLE movia_owner SET search_path = movia, public;
ALTER ROLE movia_app SET search_path = movia, public;

\echo 'Banco pronto para o Movia: papéis movia_owner e movia_app, schema movia.'
