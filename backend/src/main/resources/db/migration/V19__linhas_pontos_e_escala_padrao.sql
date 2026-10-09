-- Linhas, pontos de embarque e a escala padrão de cada linha por turno (demanda 014b). Tabelas de
-- negócio, isoladas por empresa. A Escala do dia (015a) e as Viagens (018a) partem da escala padrão.
CREATE TABLE movia.linha (
    id             uuid          PRIMARY KEY,
    empresa_id     uuid          NOT NULL REFERENCES movia.empresa (id),
    contrato_id    uuid          NOT NULL REFERENCES movia.contrato (id),
    codigo         varchar(10)   NOT NULL CHECK (btrim(codigo) <> ''),
    nome           varchar(120)  NOT NULL CHECK (btrim(nome) <> ''),
    km_por_viagem  numeric(7,1)  CHECK (km_por_viagem > 0),
    duracao_min    smallint      CHECK (duracao_min > 0),
    criado_em      timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT linha_codigo_uk UNIQUE (empresa_id, codigo)
);

CREATE INDEX linha_contrato_idx ON movia.linha (empresa_id, contrato_id);

CREATE TABLE movia.ponto_embarque (
    id                     uuid          PRIMARY KEY,
    empresa_id             uuid          NOT NULL REFERENCES movia.empresa (id),
    linha_id               uuid          NOT NULL REFERENCES movia.linha (id),
    ordem                  smallint      NOT NULL CHECK (ordem > 0),
    nome                   varchar(120)  NOT NULL CHECK (btrim(nome) <> ''),
    minutos_antes_chegada  smallint      NOT NULL CHECK (minutos_antes_chegada >= 0),
    latitude               numeric(9,6),
    longitude              numeric(9,6),
    CONSTRAINT ponto_embarque_ordem_uk UNIQUE (empresa_id, linha_id, ordem)
);

CREATE TABLE movia.escala_padrao (
    id            uuid  PRIMARY KEY,
    empresa_id    uuid  NOT NULL REFERENCES movia.empresa (id),
    linha_id      uuid  NOT NULL REFERENCES movia.linha (id),
    turno_id      uuid  NOT NULL REFERENCES movia.contrato_turno (id),
    veiculo_id    uuid  REFERENCES movia.veiculo (id),
    motorista_id  uuid  REFERENCES movia.motorista (id),
    CONSTRAINT escala_padrao_turno_uk UNIQUE (empresa_id, linha_id, turno_id)
);

ALTER TABLE movia.linha ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.linha FORCE ROW LEVEL SECURITY;
CREATE POLICY linha_isolamento ON movia.linha
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.ponto_embarque ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_embarque FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_embarque_isolamento ON movia.ponto_embarque
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.escala_padrao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.escala_padrao FORCE ROW LEVEL SECURITY;
CREATE POLICY escala_padrao_isolamento ON movia.escala_padrao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
