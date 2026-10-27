-- Fechamento do mês do ponto (demanda 047d). Cada fechar e cada reabrir é um registro novo e imutável: a situação
-- do mês é a do último registro dele (sem registro, aberto). Nada se apaga, e o histórico fica completo (RN-3).
--   fechamento  só com o mês sem dia incompleto (RN-1, conferido pela aplicação na leitura, que é onde o dia é
--               calculado); trava a importação e os ajustes do mês (RN-2);
--   reabertura  só o administrador, com motivo obrigatório (RN-3).
-- A ordem é a da coluna sequencia, não a hora: a aplicação serializa o fechar e o reabrir de cada empresa com uma
-- trava (pg_advisory_xact_lock), e a hora da transação pode vir antes da de outra que pegou a trava primeiro.
CREATE TABLE movia.ponto_fechamento (
    id              uuid          PRIMARY KEY,
    empresa_id      uuid          NOT NULL REFERENCES movia.empresa (id),
    mes             date          NOT NULL CHECK (extract(day FROM mes) = 1),
    acao            varchar(10)   NOT NULL CHECK (acao IN ('fechamento', 'reabertura')),
    motivo          varchar(200),
    feito_por       uuid          NOT NULL,
    feito_por_nome  varchar(120)  NOT NULL,
    feito_em        timestamptz   NOT NULL DEFAULT now(),
    sequencia       bigint        GENERATED ALWAYS AS IDENTITY,
    -- RN-3: reabrir pede motivo; fechar não tem.
    CONSTRAINT ponto_fechamento_motivo_ck CHECK (
        (acao = 'reabertura' AND btrim(coalesce(motivo, '')) <> '')
     OR (acao = 'fechamento' AND motivo IS NULL))
);

CREATE INDEX ponto_fechamento_mes_idx ON movia.ponto_fechamento (empresa_id, mes, sequencia DESC);

ALTER TABLE movia.ponto_fechamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_fechamento FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_fechamento_isolamento ON movia.ponto_fechamento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro é imutável para a aplicação: reabrir é outro registro.
REVOKE UPDATE, DELETE ON movia.ponto_fechamento FROM ${papelApp};

-- RN-2 e CA-3: a importação conta as batidas novas recusadas por cair num mês fechado ("N em mês fechado").
ALTER TABLE movia.ponto_importacao
    ADD COLUMN em_mes_fechado integer NOT NULL DEFAULT 0 CHECK (em_mes_fechado >= 0);

-- Para desfazer:
--   DROP TABLE movia.ponto_fechamento; ALTER TABLE movia.ponto_importacao DROP COLUMN em_mes_fechado;
