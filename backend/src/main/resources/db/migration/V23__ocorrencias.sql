-- Ocorrências e o histórico de cada uma (demanda 023). Tabelas de negócio, isoladas por empresa.
-- Nesta fase, "registrada por", responsável, o "quem" do histórico e a OS ficam em texto, como na
-- massa (RN-3); a ligação com o usuário e com a OS (V24) vem na 023b.
CREATE TABLE movia.ocorrencia (
    id              uuid          PRIMARY KEY,
    empresa_id      uuid          NOT NULL REFERENCES movia.empresa (id),
    numero          varchar(20)   NOT NULL,
    data_hora       timestamptz   NOT NULL,
    tipo            varchar(20)   NOT NULL
        CHECK (tipo IN ('atraso', 'quebra', 'acidente', 'passageiro', 'avaria', 'objeto_esquecido')),
    gravidade       varchar(5)    NOT NULL CHECK (gravidade IN ('baixa', 'media', 'alta')),
    status          varchar(15)   NOT NULL CHECK (status IN ('aberta', 'em_tratamento', 'resolvida')),
    descricao       text          NOT NULL,
    viagem_id       uuid          REFERENCES movia.viagem (id),
    veiculo_id      uuid          REFERENCES movia.veiculo (id),
    motorista_id    uuid          REFERENCES movia.motorista (id),
    os              varchar(20),
    registrada_por  varchar(120)  NOT NULL,
    responsavel     varchar(120),
    criado_em       timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ocorrencia_numero_uk UNIQUE (empresa_id, numero)
);

CREATE INDEX ocorrencia_data_idx ON movia.ocorrencia (empresa_id, data_hora DESC);
CREATE INDEX ocorrencia_viagem_idx ON movia.ocorrencia (empresa_id, viagem_id);
CREATE INDEX ocorrencia_veiculo_idx ON movia.ocorrencia (empresa_id, veiculo_id);

CREATE TABLE movia.ocorrencia_evento (
    id              uuid          PRIMARY KEY,
    empresa_id      uuid          NOT NULL REFERENCES movia.empresa (id),
    ocorrencia_id   uuid          NOT NULL REFERENCES movia.ocorrencia (id),
    quando          timestamptz   NOT NULL,
    quem            varchar(120)  NOT NULL,
    o_que           text          NOT NULL
);

CREATE INDEX ocorrencia_evento_idx ON movia.ocorrencia_evento (empresa_id, ocorrencia_id, quando);

ALTER TABLE movia.ocorrencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ocorrencia FORCE ROW LEVEL SECURITY;
CREATE POLICY ocorrencia_isolamento ON movia.ocorrencia
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.ocorrencia_evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ocorrencia_evento FORCE ROW LEVEL SECURITY;
CREATE POLICY ocorrencia_evento_isolamento ON movia.ocorrencia_evento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.ocorrencia_evento; DROP TABLE movia.ocorrencia;
