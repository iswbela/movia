-- Medições do mês por contrato, com os itens do cálculo, as viagens com falha e o histórico (demanda 026).
-- Tabelas de negócio, isoladas por empresa. Nesta fase os totais e os itens são gravados, como na massa, e
-- não recalculados a partir das viagens (RN-2); a pontualidade é calculada na leitura (RN-3). A geração a
-- partir das viagens, o abono e as versões vêm na 026b.
CREATE TABLE movia.medicao (
    id                        uuid           PRIMARY KEY,
    empresa_id                uuid           NOT NULL REFERENCES movia.empresa (id),
    contrato_id               uuid           NOT NULL REFERENCES movia.contrato (id),
    -- Sempre o dia 1 do mês da competência.
    competencia               date           NOT NULL CHECK (extract(day FROM competencia) = 1),
    versao                    integer        NOT NULL DEFAULT 1 CHECK (versao >= 1),
    status                    varchar(20)    NOT NULL
        CHECK (status IN ('rascunho', 'em_conferencia', 'enviada_ao_cliente', 'aprovada', 'faturada', 'contestada')),
    nota_fiscal               varchar(30),
    dias_operacao             integer        NOT NULL CHECK (dias_operacao >= 0),
    km_em_linha               integer        NOT NULL CHECK (km_em_linha >= 0),
    viagens_previstas         integer        NOT NULL CHECK (viagens_previstas >= 0),
    viagens_realizadas        integer        NOT NULL CHECK (viagens_realizadas >= 0),
    viagens_nao_realizadas    integer        NOT NULL CHECK (viagens_nao_realizadas >= 0),
    viagens_extras            integer        NOT NULL CHECK (viagens_extras >= 0),
    atrasos_acima_tolerancia  integer        NOT NULL CHECK (atrasos_acima_tolerancia >= 0),
    valor_total               numeric(14,2)  NOT NULL,
    criado_em                 timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT medicao_contrato_competencia_uk UNIQUE (empresa_id, contrato_id, competencia)
);

CREATE INDEX medicao_competencia_idx ON movia.medicao (empresa_id, competencia);

CREATE TABLE movia.medicao_item (
    id          uuid           PRIMARY KEY,
    empresa_id  uuid           NOT NULL REFERENCES movia.empresa (id),
    medicao_id  uuid           NOT NULL REFERENCES movia.medicao (id),
    ordem       integer        NOT NULL,
    descricao   text           NOT NULL,
    -- Glosa entra negativa.
    valor       numeric(14,2)  NOT NULL,
    CONSTRAINT medicao_item_ordem_uk UNIQUE (medicao_id, ordem)
);

CREATE INDEX medicao_item_idx ON movia.medicao_item (empresa_id, medicao_id, ordem);

CREATE TABLE movia.medicao_falha (
    id          uuid           PRIMARY KEY,
    empresa_id  uuid           NOT NULL REFERENCES movia.empresa (id),
    medicao_id  uuid           NOT NULL REFERENCES movia.medicao (id),
    viagem_id   uuid           NOT NULL REFERENCES movia.viagem (id),
    tipo        varchar(15)    NOT NULL CHECK (tipo IN ('nao_realizada', 'atraso')),
    atraso_min  integer        CHECK (atraso_min > 0),
    motivo      text           NOT NULL,
    glosa       numeric(14,2)  NOT NULL CHECK (glosa >= 0),
    abonavel    boolean        NOT NULL DEFAULT false,
    CONSTRAINT medicao_falha_atraso_ck CHECK ((tipo = 'atraso') = (atraso_min IS NOT NULL))
);

CREATE INDEX medicao_falha_idx ON movia.medicao_falha (empresa_id, medicao_id);

CREATE TABLE movia.medicao_evento (
    id          uuid           PRIMARY KEY,
    empresa_id  uuid           NOT NULL REFERENCES movia.empresa (id),
    medicao_id  uuid           NOT NULL REFERENCES movia.medicao (id),
    quando      timestamptz    NOT NULL,
    quem        varchar(120)   NOT NULL,
    o_que       text           NOT NULL
);

CREATE INDEX medicao_evento_idx ON movia.medicao_evento (empresa_id, medicao_id, quando);

ALTER TABLE movia.medicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.medicao FORCE ROW LEVEL SECURITY;
CREATE POLICY medicao_isolamento ON movia.medicao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.medicao_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.medicao_item FORCE ROW LEVEL SECURITY;
CREATE POLICY medicao_item_isolamento ON movia.medicao_item
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.medicao_falha ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.medicao_falha FORCE ROW LEVEL SECURITY;
CREATE POLICY medicao_falha_isolamento ON movia.medicao_falha
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.medicao_evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.medicao_evento FORCE ROW LEVEL SECURITY;
CREATE POLICY medicao_evento_isolamento ON movia.medicao_evento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.medicao_evento; DROP TABLE movia.medicao_falha;
-- DROP TABLE movia.medicao_item; DROP TABLE movia.medicao;
