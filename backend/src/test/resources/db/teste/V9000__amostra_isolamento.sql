-- Tabela de amostra que só existe no ambiente de teste (demanda 001, "Dados de teste").
-- Segue exatamente a regra de toda tabela de negócio (RN-3) e serve para provar o isolamento.
CREATE TABLE movia.amostra (
    id         uuid         PRIMARY KEY,
    empresa_id uuid         NOT NULL REFERENCES movia.empresa (id),
    descricao  varchar(200) NOT NULL
);

CREATE INDEX amostra_empresa_idx ON movia.amostra (empresa_id);

ALTER TABLE movia.amostra ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.amostra FORCE ROW LEVEL SECURITY;

CREATE POLICY amostra_isolamento ON movia.amostra
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
