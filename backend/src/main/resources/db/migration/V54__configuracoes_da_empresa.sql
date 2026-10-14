-- Configurações da empresa (demanda 035, ADR-032): nome, telefone e logo da empresa, faixas dos prazos dos
-- documentos e limites da "próxima" preventiva, mudados pelo administrador da própria empresa.

-- Nome da empresa: exceção pequena e explícita ao "cadastro de empresas não é da aplicação" (V1). A aplicação
-- pode mudar só a coluna nome; a política empresa_isolamento (FOR ALL, USING e WITH CHECK pela empresa do
-- contexto) limita a mudança à linha da própria empresa. Inserir e apagar continuam fechados.
GRANT UPDATE (nome) ON movia.empresa TO ${papelApp};

-- Todo logo enviado, para nada se apagar (ADR-010 e ADR-024): o arquivo fica no object storage pela chave
-- gerada pela aplicação, e trocar ou remover só muda qual é o atual (empresa_dados.logo_id).
CREATE TABLE movia.empresa_logo (
    id          uuid         PRIMARY KEY,
    empresa_id  uuid         NOT NULL REFERENCES movia.empresa (id),
    chave       varchar(200) NOT NULL,
    tipo        varchar(20)  NOT NULL CHECK (tipo IN ('image/png', 'image/jpeg')),
    tamanho     integer      NOT NULL CHECK (tamanho > 0 AND tamanho <= 1048576),
    enviado_em  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT empresa_logo_empresa_uk UNIQUE (empresa_id, id)
);

ALTER TABLE movia.empresa_logo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.empresa_logo FORCE ROW LEVEL SECURITY;
CREATE POLICY empresa_logo_isolamento ON movia.empresa_logo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro do logo enviado é imutável.
REVOKE UPDATE, DELETE ON movia.empresa_logo FROM ${papelApp};

-- Telefone de contato (só os dígitos, com DDD) e logo atual, uma linha por empresa. A versão protege a seção
-- "Dados da empresa" (nome, telefone e logo) de duas gravações ao mesmo tempo.
CREATE TABLE movia.empresa_dados (
    empresa_id  uuid        PRIMARY KEY REFERENCES movia.empresa (id),
    telefone    varchar(11) CHECK (telefone ~ '^[1-9][0-9]{9,10}$'),
    logo_id     uuid,
    versao      integer     NOT NULL DEFAULT 0,
    alterado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT empresa_dados_logo_fk FOREIGN KEY (empresa_id, logo_id) REFERENCES movia.empresa_logo (empresa_id, id)
);

ALTER TABLE movia.empresa_dados ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.empresa_dados FORCE ROW LEVEL SECURITY;
CREATE POLICY empresa_dados_isolamento ON movia.empresa_dados
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Faixas dos prazos dos documentos: a versão protege a seção "Prazos dos documentos".
ALTER TABLE movia.faixa_severidade ADD COLUMN versao integer NOT NULL DEFAULT 0;

-- Limites da preventiva "próxima" (024, RN-2): faltam até N km ou N dias. Sem linha, valem 1.000 km e 15 dias.
CREATE TABLE movia.preventiva_limite (
    empresa_id  uuid    PRIMARY KEY REFERENCES movia.empresa (id),
    km          integer NOT NULL CHECK (km BETWEEN 100 AND 20000),
    dias        integer NOT NULL CHECK (dias BETWEEN 1 AND 90),
    versao      integer NOT NULL DEFAULT 0
);

ALTER TABLE movia.preventiva_limite ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.preventiva_limite FORCE ROW LEVEL SECURITY;
CREATE POLICY preventiva_limite_isolamento ON movia.preventiva_limite
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer:
--   DROP TABLE movia.preventiva_limite;
--   ALTER TABLE movia.faixa_severidade DROP COLUMN versao;
--   DROP TABLE movia.empresa_dados;
--   DROP TABLE movia.empresa_logo;
--   REVOKE UPDATE (nome) ON movia.empresa FROM <papel da aplicação>;
