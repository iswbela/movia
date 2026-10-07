-- Fundação multiempresa (demanda 001).
-- Roda com o papel dono (movia_owner). A aplicação usa ${papelApp}, que não é dono de nada.

-- Privilégios da aplicação: só DML, nunca DDL. Valem para toda tabela criada daqui em diante.
GRANT USAGE ON SCHEMA movia TO ${papelApp};
ALTER DEFAULT PRIVILEGES IN SCHEMA movia GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${papelApp};
ALTER DEFAULT PRIVILEGES IN SCHEMA movia GRANT USAGE, SELECT ON SEQUENCES TO ${papelApp};

-- Empresa do contexto da transação, definida com set_config('app.empresa_id', <id>, true).
-- Sem contexto devolve NULL, e "empresa_id = NULL" nunca é verdadeiro: falha fechada.
-- O nullif cobre a conexão reaproveitada pelo pool: depois de um set_config local,
-- o parâmetro volta como '' (e não NULL), e ''::uuid seria erro em vez de "nenhuma linha".
CREATE FUNCTION movia.empresa_atual() RETURNS uuid
    LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.empresa_id', true), '')::uuid $$;

-- Empresa (tenant). Também isolada: no contexto de uma empresa, só a linha dela é visível.
CREATE TABLE movia.empresa (
    id        uuid         PRIMARY KEY,
    codigo    varchar(3)   NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z]{3}$'),
    nome      varchar(120) NOT NULL,
    ativa     boolean      NOT NULL DEFAULT true,
    criada_em timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE movia.empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.empresa FORCE ROW LEVEL SECURITY;

CREATE POLICY empresa_isolamento ON movia.empresa
    USING (id = movia.empresa_atual())
    WITH CHECK (id = movia.empresa_atual());

-- Cadastro de empresas não é da aplicação (fora do escopo da 001).
REVOKE INSERT, UPDATE, DELETE ON movia.empresa FROM ${papelApp};

-- Caminho privilegiado e explícito para listar todas as empresas (jobs e seleção de empresa).
-- A função roda com os direitos do dono, a única política sem filtro é só de leitura e só
-- para o dono, e o retorno se limita a id, código, nome e situação.
CREATE POLICY empresa_listagem_privilegiada ON movia.empresa
    FOR SELECT TO CURRENT_USER
    USING (true);

CREATE FUNCTION movia.listar_empresas()
    RETURNS TABLE (id uuid, codigo varchar, nome varchar, ativa boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT e.id, e.codigo, e.nome, e.ativa FROM movia.empresa e ORDER BY e.nome $$;

REVOKE ALL ON FUNCTION movia.listar_empresas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.listar_empresas() TO ${papelApp};
