-- Primeiro acesso numa implantação sem seed (049): cria o primeiro admin do sistema, com senha provisória
-- (troca obrigatória no primeiro login), e a primeira empresa, por padrão HML · Homologação. Os outros
-- usuários e empresas entram pela tela. Roda uma vez, com o papel dono (movia_owner), depois da primeira
-- subida do backend, que cria as tabelas. Se já existe um admin do sistema, não muda nada.
--
-- psql "host=<host> port=5432 dbname=movia user=movia_owner" -v nome="Ana Souza" \
--      -v email="ana@exemplo.com.br" -v senha="<senha provisória>" -f infra/postgres/primeiro-acesso.sql
-- Opcionais: -v empresa_sigla=HML -v empresa_nome="Homologação"
\set ON_ERROR_STOP on
-- Este arquivo é UTF-8, também no psql do Windows.
SET client_encoding = 'UTF8';

\if :{?nome}
\else
    \echo 'Passe o nome do admin do sistema: -v nome="..."'
    SELECT 1/0 AS falta_nome;
\endif
\if :{?email}
\else
    \echo 'Passe o e-mail do admin do sistema: -v email="..."'
    SELECT 1/0 AS falta_email;
\endif
\if :{?senha}
\else
    \echo 'Passe a senha provisória: -v senha="..."'
    SELECT 1/0 AS falta_senha;
\endif
\if :{?empresa_sigla}
\else
    \set empresa_sigla HML
\endif
\if :{?empresa_nome}
\else
    \set empresa_nome 'Homologação'
\endif

SELECT EXISTS (SELECT FROM movia.usuario WHERE admin_sistema) AS ja_tem_admin \gset
\if :ja_tem_admin
    \echo 'Já existe um admin do sistema: nada foi mudado. Cadastre os outros acessos pela tela.'
    \quit
\endif

BEGIN;
SELECT gen_random_uuid() AS admin_id, gen_random_uuid() AS empresa_id \gset

-- O mesmo formato de senha da aplicação ({bcrypt}) e a marca dada pela própria conta, que é a primeira.
INSERT INTO movia.usuario (id, nome, email, senha_hash, senha_provisoria, admin_sistema)
VALUES (:'admin_id', btrim(:'nome'), lower(btrim(:'email')),
        '{bcrypt}' || public.crypt(:'senha', public.gen_salt('bf', 10)), true, true);
INSERT INTO movia.admin_do_sistema_registro (usuario_id, marca, autor_id)
VALUES (:'admin_id', true, :'admin_id');

-- Como o cadastro de clientes pela tela (V64): a empresa e o catálogo padrão de documentos dela.
SELECT movia.criar_empresa(:'empresa_id', upper(btrim(:'empresa_sigla')), :'empresa_nome', :'admin_id');
COMMIT;

\echo 'Primeiro acesso criado: entre com o e-mail e a senha provisória, crie a sua senha e escolha a empresa.'
