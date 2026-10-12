-- Frota estimada de cada contrato e premissas de referência da competência, para a Rentabilidade com
-- premissas (demanda 030c, RN-1). Tabelas de negócio, isoladas por empresa. Com elas, a tela refaz a conta
-- dos custos estimados da 028 (movia.rentabilidade_custo) quando o diretor muda uma premissa: custo estimado
-- = custo gravado × base com as premissas da tela ÷ base com as premissas de referência (RN-3). As premissas
-- mudadas na tela não são gravadas (RN-7): aqui ficam só as de referência.

-- Quantos veículos de cada tipo o contrato usou na competência e quantos km cada tipo rodou. A soma dos km
-- bate com o km_estimado da 028.
CREATE TABLE movia.rentabilidade_frota (
    id            uuid         PRIMARY KEY,
    empresa_id    uuid         NOT NULL REFERENCES movia.empresa (id),
    contrato_id   uuid         NOT NULL REFERENCES movia.contrato (id),
    -- Sempre o dia 1 do mês da competência.
    competencia   date         NOT NULL CHECK (extract(day FROM competencia) = 1),
    tipo_veiculo  varchar(10)  NOT NULL CHECK (tipo_veiculo IN ('onibus', 'micro', 'van')),
    quantidade    integer      NOT NULL CHECK (quantidade > 0),
    km            integer      NOT NULL CHECK (km >= 0),
    criado_em     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT rentabilidade_frota_tipo_uk UNIQUE (empresa_id, contrato_id, competencia, tipo_veiculo)
);

CREATE INDEX rentabilidade_frota_competencia_idx ON movia.rentabilidade_frota (empresa_id, competencia);

ALTER TABLE movia.rentabilidade_frota ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.rentabilidade_frota FORCE ROW LEVEL SECURITY;
CREATE POLICY rentabilidade_frota_isolamento ON movia.rentabilidade_frota
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- As premissas de referência da competência, uma linha por empresa e mês: o preço do litro do diesel, o
-- consumo (km/L), o custo mensal de cada motorista alocado, a manutenção por km e o seguro e desgaste por
-- veículo e mês, por tipo de veículo.
CREATE TABLE movia.rentabilidade_premissa (
    id                  uuid           PRIMARY KEY,
    empresa_id          uuid           NOT NULL REFERENCES movia.empresa (id),
    competencia         date           NOT NULL CHECK (extract(day FROM competencia) = 1),
    diesel_litro        numeric(10,2)  NOT NULL CHECK (diesel_litro > 0),
    consumo_onibus      numeric(6,2)   NOT NULL CHECK (consumo_onibus > 0),
    consumo_micro       numeric(6,2)   NOT NULL CHECK (consumo_micro > 0),
    consumo_van         numeric(6,2)   NOT NULL CHECK (consumo_van > 0),
    custo_motorista     numeric(12,2)  NOT NULL CHECK (custo_motorista > 0),
    manutencao_onibus   numeric(10,2)  NOT NULL CHECK (manutencao_onibus > 0),
    manutencao_micro    numeric(10,2)  NOT NULL CHECK (manutencao_micro > 0),
    manutencao_van      numeric(10,2)  NOT NULL CHECK (manutencao_van > 0),
    seguro_onibus       numeric(12,2)  NOT NULL CHECK (seguro_onibus > 0),
    seguro_micro        numeric(12,2)  NOT NULL CHECK (seguro_micro > 0),
    seguro_van          numeric(12,2)  NOT NULL CHECK (seguro_van > 0),
    criado_em           timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT rentabilidade_premissa_competencia_uk UNIQUE (empresa_id, competencia)
);

ALTER TABLE movia.rentabilidade_premissa ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.rentabilidade_premissa FORCE ROW LEVEL SECURITY;
CREATE POLICY rentabilidade_premissa_isolamento ON movia.rentabilidade_premissa
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.rentabilidade_premissa; DROP TABLE movia.rentabilidade_frota;
