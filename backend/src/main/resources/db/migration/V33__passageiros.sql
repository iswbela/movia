-- Passageiros de cada linha e turno (demanda 022). Tabela de negócio, isolada por empresa. Pela LGPD,
-- só o nome, a matrícula do cliente e o ponto de embarque (RN-2).
CREATE TABLE movia.passageiro (
    id          uuid          PRIMARY KEY,
    empresa_id  uuid          NOT NULL REFERENCES movia.empresa (id),
    cliente_id  uuid          NOT NULL REFERENCES movia.cliente (id),
    linha_id    uuid          NOT NULL REFERENCES movia.linha (id),
    turno_id    uuid          NOT NULL REFERENCES movia.contrato_turno (id),
    ponto_id    uuid          NOT NULL REFERENCES movia.ponto_embarque (id),
    nome        varchar(120)  NOT NULL CHECK (btrim(nome) <> ''),
    matricula   varchar(30)   NOT NULL CHECK (btrim(matricula) <> ''),
    ativo       boolean       NOT NULL DEFAULT true,
    CONSTRAINT passageiro_matricula_uk UNIQUE (empresa_id, cliente_id, matricula)
);

CREATE INDEX passageiro_linha_idx ON movia.passageiro (empresa_id, linha_id, turno_id);

ALTER TABLE movia.passageiro ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.passageiro FORCE ROW LEVEL SECURITY;
CREATE POLICY passageiro_isolamento ON movia.passageiro
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
