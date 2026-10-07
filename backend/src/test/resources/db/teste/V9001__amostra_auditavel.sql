-- Entidade auditável que só existe no ambiente de teste (demanda 003, "Dados de teste"):
-- um campo comum, um numérico e um sensível.
CREATE TABLE movia.amostra_auditavel (
    id         uuid          PRIMARY KEY,
    empresa_id uuid          NOT NULL REFERENCES movia.empresa (id),
    nome       varchar(120)  NOT NULL,
    valor      numeric(14,2) NOT NULL,
    segredo    varchar(60)
);

CREATE INDEX amostra_auditavel_empresa_idx ON movia.amostra_auditavel (empresa_id);

ALTER TABLE movia.amostra_auditavel ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.amostra_auditavel FORCE ROW LEVEL SECURITY;

CREATE POLICY amostra_auditavel_isolamento ON movia.amostra_auditavel
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
