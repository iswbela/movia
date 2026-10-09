-- Viagens e trechos (demanda 018a). Tabelas de negócio, isoladas por empresa. A viagem é o que rodou
-- (ou vai rodar) de fato numa linha, turno e sentido; o trecho registra a troca de veículo no meio da
-- viagem (ex.: quebra). O status é gravado; o atraso é um selo sobre o status (RN-2).
CREATE TABLE movia.viagem (
    id                      uuid          PRIMARY KEY,
    empresa_id              uuid          NOT NULL REFERENCES movia.empresa (id),
    data                    date          NOT NULL,
    numero                  smallint      NOT NULL CHECK (numero BETWEEN 1 AND 9999),
    contrato_id             uuid          NOT NULL REFERENCES movia.contrato (id),
    linha_id                uuid          NOT NULL REFERENCES movia.linha (id),
    turno_id                uuid          NOT NULL REFERENCES movia.contrato_turno (id),
    sentido                 varchar(5)    NOT NULL CHECK (sentido IN ('ida', 'volta')),
    tipo                    varchar(10)   NOT NULL DEFAULT 'regular' CHECK (tipo IN ('regular', 'extra')),
    status                  varchar(15)   NOT NULL
        CHECK (status IN ('programada', 'em_andamento', 'concluida', 'cancelada', 'nao_realizada')),
    saida_prevista          timestamptz,
    chegada_prevista        timestamptz,
    saida_real              timestamptz,
    chegada_real            timestamptz,
    veiculo_id              uuid          REFERENCES movia.veiculo (id),
    motorista_id            uuid          REFERENCES movia.motorista (id),
    passageiros_previstos   smallint      CHECK (passageiros_previstos >= 0),
    passageiros_embarcados  smallint      CHECK (passageiros_embarcados >= 0),
    km_previsto             numeric(7,1)  CHECK (km_previsto >= 0),
    km_inicial              integer       CHECK (km_inicial >= 0),
    km_final                integer       CHECK (km_final >= 0),
    atraso_min              smallint      NOT NULL DEFAULT 0 CHECK (atraso_min >= 0),
    observacao              text,
    motivo                  text,
    criado_em               timestamptz   NOT NULL DEFAULT now(),
    -- Adiável: o seed local desloca as datas a cada subida e pode trocar números de dia no meio.
    CONSTRAINT viagem_numero_uk UNIQUE (empresa_id, data, numero) DEFERRABLE INITIALLY IMMEDIATE
);

CREATE INDEX viagem_linha_idx ON movia.viagem (empresa_id, linha_id, data);

CREATE TABLE movia.viagem_trecho (
    id           uuid         PRIMARY KEY,
    empresa_id   uuid         NOT NULL REFERENCES movia.empresa (id),
    viagem_id    uuid         NOT NULL REFERENCES movia.viagem (id),
    ordem        smallint     NOT NULL CHECK (ordem > 0),
    veiculo_id   uuid         REFERENCES movia.veiculo (id),
    inicio       timestamptz,
    fim          timestamptz,
    km_inicial   integer      CHECK (km_inicial >= 0),
    km_final     integer      CHECK (km_final >= 0),
    observacao   text,
    CONSTRAINT viagem_trecho_ordem_uk UNIQUE (empresa_id, viagem_id, ordem)
);

ALTER TABLE movia.viagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.viagem FORCE ROW LEVEL SECURITY;
CREATE POLICY viagem_isolamento ON movia.viagem
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.viagem_trecho ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.viagem_trecho FORCE ROW LEVEL SECURITY;
CREATE POLICY viagem_trecho_isolamento ON movia.viagem_trecho
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.viagem_trecho; DROP TABLE movia.viagem;
