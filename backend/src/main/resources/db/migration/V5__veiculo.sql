-- Ônibus da frota (demanda 005). Tabela de negócio, isolada por empresa.
CREATE TABLE movia.veiculo (
    id              uuid         PRIMARY KEY,
    empresa_id      uuid         NOT NULL REFERENCES movia.empresa (id),
    prefixo         varchar(10)  NOT NULL CHECK (prefixo ~ '^[A-Za-z0-9-]+$'),
    placa           varchar(7)   NOT NULL CHECK (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
    tipo            varchar(10)  NOT NULL CHECK (tipo IN ('onibus', 'micro', 'van')),
    modelo          varchar(80)  NOT NULL,
    carroceria      varchar(80),
    ano             smallint     NOT NULL CHECK (ano BETWEEN 1950 AND 2100),
    lugares         smallint     NOT NULL CHECK (lugares > 0),
    km_atual        integer      CHECK (km_atual >= 0),
    ar_condicionado boolean      NOT NULL,
    acessibilidade  boolean      NOT NULL DEFAULT false,
    ativo           boolean      NOT NULL DEFAULT true,
    criado_em       timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT veiculo_prefixo_uk UNIQUE (empresa_id, prefixo),
    CONSTRAINT veiculo_placa_uk UNIQUE (empresa_id, placa)
);

ALTER TABLE movia.veiculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.veiculo FORCE ROW LEVEL SECURITY;

CREATE POLICY veiculo_isolamento ON movia.veiculo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
