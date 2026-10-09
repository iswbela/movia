-- Clientes, contratos e os turnos de cada contrato (demanda 014a). Tabelas de negócio, isoladas por
-- empresa. A situação (vigente, a iniciar, encerrado) é calculada pela vigência, não gravada.
CREATE TABLE movia.cliente (
    id                uuid         PRIMARY KEY,
    empresa_id        uuid         NOT NULL REFERENCES movia.empresa (id),
    nome              varchar(120) NOT NULL CHECK (btrim(nome) <> ''),
    cnpj              varchar(18),
    cidade            varchar(80),
    contato_nome      varchar(120),
    contato_cargo     varchar(80),
    contato_telefone  varchar(20),
    contato_email     varchar(120),
    criado_em         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT cliente_nome_uk UNIQUE (empresa_id, nome)
);

CREATE TABLE movia.contrato (
    id                          uuid          PRIMARY KEY,
    empresa_id                  uuid          NOT NULL REFERENCES movia.empresa (id),
    cliente_id                  uuid          NOT NULL REFERENCES movia.cliente (id),
    numero                      varchar(20)   NOT NULL CHECK (btrim(numero) <> ''),
    objeto                      varchar(200),
    vigencia_inicio             date          NOT NULL,
    vigencia_fim                date          NOT NULL,
    dias_operacao               varchar(40)   NOT NULL,
    tolerancia_atraso_min       smallint      NOT NULL CHECK (tolerancia_atraso_min BETWEEN 0 AND 120),
    -- Cobrança: o modelo diz quais valores valem (RN-4 da 014a).
    cobranca_modelo             varchar(30)   NOT NULL
        CHECK (cobranca_modelo IN ('fixo_mensal_por_veiculo', 'por_viagem', 'por_km')),
    valor_mensal_por_veiculo    numeric(12,2),
    valor_mensal_micro          numeric(12,2),
    valor_mensal_van            numeric(12,2),
    valor_por_viagem            numeric(12,2),
    valor_por_km                numeric(12,2),
    minimo_mensal               numeric(12,2),
    valor_viagem_extra          numeric(12,2),
    glosa_viagem_nao_realizada  numeric(12,2),
    glosa_atraso                numeric(12,2),
    reajuste_indice             varchar(10),
    reajuste_data_base          varchar(5),
    reajuste_proximo            date,
    idade_maxima_veiculo_anos   smallint      CHECK (idade_maxima_veiculo_anos BETWEEN 1 AND 40),
    tipo_veiculo_exigido        varchar(30),
    ar_condicionado_exigido     boolean       NOT NULL DEFAULT false,
    -- Outras exigências, uma por linha.
    outras_exigencias           text,
    criado_em                   timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT contrato_numero_uk UNIQUE (empresa_id, numero),
    CONSTRAINT contrato_vigencia_coerente CHECK (vigencia_fim >= vigencia_inicio)
);

CREATE INDEX contrato_cliente_idx ON movia.contrato (empresa_id, cliente_id);

CREATE TABLE movia.contrato_turno (
    id           uuid        PRIMARY KEY,
    empresa_id   uuid        NOT NULL REFERENCES movia.empresa (id),
    contrato_id  uuid        NOT NULL REFERENCES movia.contrato (id),
    codigo       varchar(10) NOT NULL CHECK (btrim(codigo) <> ''),
    inicio       time        NOT NULL,
    fim          time        NOT NULL,
    ordem        smallint    NOT NULL,
    CONSTRAINT contrato_turno_codigo_uk UNIQUE (empresa_id, contrato_id, codigo)
);

ALTER TABLE movia.cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.cliente FORCE ROW LEVEL SECURITY;
CREATE POLICY cliente_isolamento ON movia.cliente
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.contrato ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.contrato FORCE ROW LEVEL SECURITY;
CREATE POLICY contrato_isolamento ON movia.contrato
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.contrato_turno ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.contrato_turno FORCE ROW LEVEL SECURITY;
CREATE POLICY contrato_turno_isolamento ON movia.contrato_turno
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
