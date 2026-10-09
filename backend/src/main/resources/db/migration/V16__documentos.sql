-- Documentos com validade (demanda 011a, ADR-024 e ADR-025). Tipos e faixas de severidade são
-- configuração por empresa; o documento pertence a um dono (veículo, motorista, empresa ou contrato)
-- referenciado por id. A situação (vencido, crítico...) é calculada na leitura e nunca é gravada.

CREATE TABLE movia.tipo_documento (
    id                  uuid        PRIMARY KEY,
    empresa_id          uuid        NOT NULL REFERENCES movia.empresa (id),
    nome                varchar(60) NOT NULL CHECK (btrim(nome) <> ''),
    dono_tipo           varchar(10) NOT NULL CHECK (dono_tipo IN ('veiculo', 'motorista', 'empresa', 'contrato')),
    obrigatorio         boolean     NOT NULL,
    abertura_registrada boolean     NOT NULL DEFAULT false,
    ordem               smallint    NOT NULL,
    ativo               boolean     NOT NULL DEFAULT true,
    CONSTRAINT tipo_documento_nome_uk UNIQUE (empresa_id, dono_tipo, nome)
);

ALTER TABLE movia.tipo_documento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.tipo_documento FORCE ROW LEVEL SECURITY;
CREATE POLICY tipo_documento_isolamento ON movia.tipo_documento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Faixas de severidade: "crítico" até N dias e "atenção" até M dias (HANDOFF §6, regra 1).
CREATE TABLE movia.faixa_severidade (
    empresa_id   uuid     PRIMARY KEY REFERENCES movia.empresa (id),
    critico_dias smallint NOT NULL,
    atencao_dias smallint NOT NULL,
    CONSTRAINT faixa_severidade_coerente CHECK (0 <= critico_dias AND critico_dias < atencao_dias AND atencao_dias <= 365)
);

ALTER TABLE movia.faixa_severidade ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.faixa_severidade FORCE ROW LEVEL SECURITY;
CREATE POLICY faixa_severidade_isolamento ON movia.faixa_severidade
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Documento: no máximo um atual por dono e tipo; renovar guarda o anterior como substituído
-- (nada se apaga, ADR-010). O arquivo é opcional e fica no object storage, pela chave.
CREATE TABLE movia.documento (
    id              uuid         PRIMARY KEY,
    empresa_id      uuid         NOT NULL REFERENCES movia.empresa (id),
    dono_tipo       varchar(10)  NOT NULL CHECK (dono_tipo IN ('veiculo', 'motorista', 'empresa', 'contrato')),
    dono_id         uuid         NOT NULL,
    tipo_id         uuid         NOT NULL REFERENCES movia.tipo_documento (id),
    validade        date         NOT NULL,
    atual           boolean      NOT NULL DEFAULT true,
    substituido_em  timestamptz,
    arquivo_chave   varchar(200),
    arquivo_nome    varchar(120),
    arquivo_tipo    varchar(40)  CHECK (arquivo_tipo IN ('application/pdf', 'image/jpeg', 'image/png')),
    arquivo_tamanho integer      CHECK (arquivo_tamanho > 0),
    criado_em       timestamptz  NOT NULL DEFAULT now(),
    versao          integer      NOT NULL DEFAULT 0,
    CONSTRAINT documento_substituicao_coerente CHECK ((atual AND substituido_em IS NULL) OR (NOT atual AND substituido_em IS NOT NULL)),
    CONSTRAINT documento_arquivo_coerente CHECK (
        (arquivo_chave IS NULL AND arquivo_nome IS NULL AND arquivo_tipo IS NULL AND arquivo_tamanho IS NULL)
        OR (arquivo_chave IS NOT NULL AND arquivo_nome IS NOT NULL AND arquivo_tipo IS NOT NULL AND arquivo_tamanho IS NOT NULL))
);

CREATE UNIQUE INDEX documento_atual_uk ON movia.documento (empresa_id, dono_tipo, dono_id, tipo_id) WHERE atual;
CREATE INDEX documento_dono_idx ON movia.documento (empresa_id, dono_tipo, dono_id);

ALTER TABLE movia.documento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.documento FORCE ROW LEVEL SECURITY;
CREATE POLICY documento_isolamento ON movia.documento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Catálogo padrão de tipos e faixas de uma empresa (RN-4 e RN-5 da 011a). Idempotente. Roda com
-- o papel dono e define o contexto da empresa (RLS). Uso pela equipe Movia: ver o README.
CREATE FUNCTION movia.criar_catalogo_de_documentos(p_empresa uuid)
    RETURNS void
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    PERFORM set_config('app.empresa_id', p_empresa::text, true);
    INSERT INTO movia.tipo_documento (id, empresa_id, nome, dono_tipo, obrigatorio, abertura_registrada, ordem)
    VALUES (gen_random_uuid(), p_empresa, 'CRLV', 'veiculo', true, true, 1),
           (gen_random_uuid(), p_empresa, 'Seguro APP/RC', 'veiculo', true, false, 2),
           (gen_random_uuid(), p_empresa, 'Licença de fretamento', 'veiculo', true, false, 3),
           (gen_random_uuid(), p_empresa, 'Aferição do cronotacógrafo', 'veiculo', true, false, 4),
           (gen_random_uuid(), p_empresa, 'CNH', 'motorista', true, true, 1),
           (gen_random_uuid(), p_empresa, 'Curso de transporte coletivo', 'motorista', true, true, 2),
           (gen_random_uuid(), p_empresa, 'Exame toxicológico', 'motorista', true, true, 3)
    ON CONFLICT (empresa_id, dono_tipo, nome) DO NOTHING;
    INSERT INTO movia.faixa_severidade (empresa_id, critico_dias, atencao_dias)
    VALUES (p_empresa, 15, 30)
    ON CONFLICT (empresa_id) DO NOTHING;
END
$$;

REVOKE ALL ON FUNCTION movia.criar_catalogo_de_documentos(uuid) FROM PUBLIC;

-- Catálogo para as empresas que já existem.
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM movia.criar_catalogo_de_documentos(e.id);
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;
