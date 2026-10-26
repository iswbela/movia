-- Ponto dos motoristas (demanda 047a): as batidas importadas do arquivo AFD do relógio, o registro de cada
-- importação e as regras de jornada da empresa. O trabalhado, as extras e as noturnas são calculados na leitura e
-- não são gravados (RN-6). O arquivo AFD não é guardado (RN-9): só as batidas dos motoristas reconhecidos.

-- Regras de jornada da empresa (RN-5); sem linha, os padrões [HIPÓTESE]: 08:00 por dia, 44:00 por semana, extra
-- 50% no dia útil e no sábado e 100% no domingo, noturno das 22:00 às 05:00 com hora de 52:30 e adicional de 20%.
CREATE TABLE movia.ponto_regra (
    empresa_id             uuid      PRIMARY KEY REFERENCES movia.empresa (id),
    jornada_diaria_min     integer   NOT NULL CHECK (jornada_diaria_min BETWEEN 60 AND 720),
    jornada_semanal_min    integer   NOT NULL CHECK (jornada_semanal_min BETWEEN 60 AND 4320),
    extra_util_pct         smallint  NOT NULL CHECK (extra_util_pct BETWEEN 0 AND 200),
    extra_domingo_pct      smallint  NOT NULL CHECK (extra_domingo_pct BETWEEN 0 AND 200),
    noturno_inicio_min     integer   NOT NULL CHECK (noturno_inicio_min BETWEEN 0 AND 1439),
    noturno_fim_min        integer   NOT NULL CHECK (noturno_fim_min BETWEEN 0 AND 1439),
    hora_noturna_seg       integer   NOT NULL CHECK (hora_noturna_seg BETWEEN 1800 AND 3600),
    adicional_noturno_pct  smallint  NOT NULL CHECK (adicional_noturno_pct BETWEEN 0 AND 200),
    versao                 integer   NOT NULL DEFAULT 0,
    CONSTRAINT ponto_regra_noturno_ck CHECK (noturno_inicio_min <> noturno_fim_min)
);

-- Cada importação de um AFD (RN-2): o nome do arquivo, quem, quando e as contagens. Os não reconhecidos guardam
-- só o CPF mascarado e quantas batidas ele tinha: [{"cpf": "***.***.*89-00", "batidas": 38}].
CREATE TABLE movia.ponto_importacao (
    id                  uuid          PRIMARY KEY,
    empresa_id          uuid          NOT NULL REFERENCES movia.empresa (id),
    arquivo             varchar(255)  NOT NULL CHECK (btrim(arquivo) <> ''),
    relogio_serie       varchar(17)   NOT NULL CHECK (btrim(relogio_serie) <> ''),
    importada_por       uuid          NOT NULL,
    importada_por_nome  varchar(120)  NOT NULL,
    importada_em        timestamptz   NOT NULL DEFAULT now(),
    primeiro_dia        date,
    ultimo_dia          date,
    lidas               integer       NOT NULL CHECK (lidas >= 0),
    novas               integer       NOT NULL CHECK (novas >= 0),
    repetidas           integer       NOT NULL CHECK (repetidas >= 0),
    nao_reconhecidas    integer       NOT NULL CHECK (nao_reconhecidas >= 0),
    nao_reconhecidos    jsonb         NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(nao_reconhecidos) = 'array'),
    CONSTRAINT ponto_importacao_empresa_uk UNIQUE (empresa_id, id),
    CONSTRAINT ponto_importacao_periodo_ck CHECK (primeiro_dia IS NULL OR ultimo_dia >= primeiro_dia)
);

CREATE INDEX ponto_importacao_quando_idx ON movia.ponto_importacao (empresa_id, importada_em DESC);

-- Uma batida do relógio de um motorista reconhecido pelo CPF. Não duplica: a chave é empresa + nº de série do
-- relógio + NSR (RN-2). A batida importada nunca muda nem é apagada (os ajustes da 047b são registros novos).
CREATE TABLE movia.ponto_batida (
    id             uuid         PRIMARY KEY,
    empresa_id     uuid         NOT NULL REFERENCES movia.empresa (id),
    motorista_id   uuid         NOT NULL REFERENCES movia.motorista (id),
    marcada_em     timestamptz  NOT NULL,
    relogio_serie  varchar(17)  NOT NULL,
    nsr            bigint       NOT NULL CHECK (nsr > 0),
    importacao_id  uuid         NOT NULL,
    CONSTRAINT ponto_batida_nsr_uk UNIQUE (empresa_id, relogio_serie, nsr),
    CONSTRAINT ponto_batida_importacao_fk FOREIGN KEY (empresa_id, importacao_id)
        REFERENCES movia.ponto_importacao (empresa_id, id) DEFERRABLE INITIALLY DEFERRED
);
-- Diferida: as batidas entram antes do registro da importação, que já nasce com as contagens finais (ele não
-- muda depois).

CREATE INDEX ponto_batida_motorista_idx ON movia.ponto_batida (empresa_id, motorista_id, marcada_em);
CREATE INDEX ponto_batida_quando_idx ON movia.ponto_batida (empresa_id, marcada_em);

ALTER TABLE movia.ponto_regra ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_regra FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_regra_isolamento ON movia.ponto_regra
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.ponto_importacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_importacao FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_importacao_isolamento ON movia.ponto_importacao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.ponto_batida ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_batida FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_batida_isolamento ON movia.ponto_batida
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- A importação e a batida importada são imutáveis para a aplicação.
REVOKE UPDATE, DELETE ON movia.ponto_importacao FROM ${papelApp};
REVOKE UPDATE, DELETE ON movia.ponto_batida FROM ${papelApp};

-- Para desfazer:
--   DROP TABLE movia.ponto_batida; DROP TABLE movia.ponto_importacao; DROP TABLE movia.ponto_regra;
