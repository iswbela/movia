-- Ausências do motorista: folga e férias (demanda 015a, RN-7). Tabela de negócio, isolada por empresa.
-- Só leitura nesta demanda ("Fora hoje" da Escala do dia); o cadastro vem na 015b.
-- Reservada como V22 no plano acelerado; virou V29 porque a V23 entrou antes e V24 a V28 estão reservadas.
CREATE TABLE movia.ausencia_motorista (
    id            uuid          PRIMARY KEY,
    empresa_id    uuid          NOT NULL REFERENCES movia.empresa (id),
    motorista_id  uuid          NOT NULL REFERENCES movia.motorista (id),
    tipo          varchar(10)   NOT NULL CHECK (tipo IN ('folga', 'ferias')),
    inicio        date          NOT NULL,
    fim           date          NOT NULL,
    observacao    text,
    criado_em     timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ausencia_motorista_periodo_ck CHECK (fim >= inicio)
);

CREATE INDEX ausencia_motorista_periodo_idx ON movia.ausencia_motorista (empresa_id, inicio, fim);
CREATE INDEX ausencia_motorista_motorista_idx ON movia.ausencia_motorista (empresa_id, motorista_id);

ALTER TABLE movia.ausencia_motorista ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ausencia_motorista FORCE ROW LEVEL SECURITY;
CREATE POLICY ausencia_motorista_isolamento ON movia.ausencia_motorista
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.ausencia_motorista;
