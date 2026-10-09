-- Custos estimados por contrato e competência, para a Rentabilidade (demanda 028). Tabela de negócio, isolada
-- por empresa. Os custos são estimativas gravadas (RN-4): não saem das contas a pagar nem da manutenção, e a
-- regra de rateio ainda está a confirmar. A receita não é copiada: vem da medição na leitura (RN-2), e o custo
-- total, a margem e a margem % são calculados na leitura (RN-3).
CREATE TABLE movia.rentabilidade_custo (
    id                   uuid           PRIMARY KEY,
    empresa_id           uuid           NOT NULL REFERENCES movia.empresa (id),
    contrato_id          uuid           NOT NULL REFERENCES movia.contrato (id),
    -- Sempre o dia 1 do mês da competência.
    competencia          date           NOT NULL CHECK (extract(day FROM competencia) = 1),
    combustivel          numeric(14,2)  NOT NULL CHECK (combustivel >= 0),
    motoristas           numeric(14,2)  NOT NULL CHECK (motoristas >= 0),
    manutencao           numeric(14,2)  NOT NULL CHECK (manutencao >= 0),
    -- Veículos: seguro e depreciação.
    veiculos             numeric(14,2)  NOT NULL CHECK (veiculos >= 0),
    motoristas_alocados  integer        NOT NULL CHECK (motoristas_alocados >= 0),
    km_estimado          integer        NOT NULL CHECK (km_estimado >= 0),
    criado_em            timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT rentabilidade_custo_contrato_competencia_uk UNIQUE (empresa_id, contrato_id, competencia)
);

CREATE INDEX rentabilidade_custo_competencia_idx ON movia.rentabilidade_custo (empresa_id, competencia);

ALTER TABLE movia.rentabilidade_custo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.rentabilidade_custo FORCE ROW LEVEL SECURITY;
CREATE POLICY rentabilidade_custo_isolamento ON movia.rentabilidade_custo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.rentabilidade_custo;
