-- Criar e editar linhas, pontos, horários e escala padrão, e desativar linha (demanda 014d).
--
-- Linha: a vigência da escala padrão ("Vale de" e "Vale até", RN-2), a situação com quem, quando, o
-- motivo e a última viagem da desativação (RN-14) e a versão da edição simultânea (RN-21). "Vale de"
-- vazio vale o início do contrato: as linhas gravadas antes desta migração (e as dos testes que
-- inserem direto no banco) continuam valendo como antes; a API sempre grava a data.
ALTER TABLE movia.linha
    ADD COLUMN vale_de               date,
    ADD COLUMN vale_ate              date,
    ADD COLUMN ativa                 boolean       NOT NULL DEFAULT true,
    ADD COLUMN desativada_em         timestamptz,
    ADD COLUMN desativada_por        varchar(120),
    ADD COLUMN motivo_desativacao    varchar(300),
    ADD COLUMN ultima_viagem_em      date,
    ADD COLUMN versao                integer       NOT NULL DEFAULT 0,
    ADD CONSTRAINT linha_vigencia_ck CHECK (vale_ate IS NULL OR vale_de IS NULL OR vale_ate >= vale_de),
    ADD CONSTRAINT linha_desativacao_ck CHECK (
        (ativa AND desativada_em IS NULL AND desativada_por IS NULL AND motivo_desativacao IS NULL
            AND ultima_viagem_em IS NULL)
        OR (NOT ativa AND desativada_em IS NOT NULL AND desativada_por IS NOT NULL
            AND motivo_desativacao IS NOT NULL AND ultima_viagem_em IS NOT NULL));

-- Ponto removido não some (RN-7): fica gravado, marcado com quem e quando. A ordem só é única entre os
-- pontos que continuam na linha.
ALTER TABLE movia.ponto_embarque
    ADD COLUMN removido_em   timestamptz,
    ADD COLUMN removido_por  varchar(120),
    ADD CONSTRAINT ponto_embarque_removido_ck CHECK ((removido_em IS NULL) = (removido_por IS NULL)),
    DROP CONSTRAINT ponto_embarque_ordem_uk;

CREATE UNIQUE INDEX ponto_embarque_ordem_uk ON movia.ponto_embarque (empresa_id, linha_id, ordem)
    WHERE removido_em IS NULL;

-- Horários da linha (RN-10): no máximo uma ida e uma volta por turno da linha, com a saída prevista e os
-- dias da semana em que rodam, pela data de saída. Os dias ficam num número de 7 bits: segunda = 1,
-- terça = 2, quarta = 4 ... domingo = 64 (bit isodow - 1). A chegada é calculada (saída + duração).
CREATE TABLE movia.linha_horario (
    id          uuid         PRIMARY KEY,
    empresa_id  uuid         NOT NULL REFERENCES movia.empresa (id),
    linha_id    uuid         NOT NULL REFERENCES movia.linha (id),
    turno_id    uuid         NOT NULL REFERENCES movia.contrato_turno (id),
    sentido     varchar(5)   NOT NULL CHECK (sentido IN ('ida', 'volta')),
    saida       time         NOT NULL,
    dias        smallint     NOT NULL CHECK (dias BETWEEN 1 AND 127),
    CONSTRAINT linha_horario_sentido_uk UNIQUE (empresa_id, linha_id, turno_id, sentido)
);

ALTER TABLE movia.linha_horario ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.linha_horario FORCE ROW LEVEL SECURITY;
CREATE POLICY linha_horario_isolamento ON movia.linha_horario
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Desfazer (manual): DROP TABLE movia.linha_horario; DROP INDEX movia.ponto_embarque_ordem_uk;
--   ALTER TABLE movia.ponto_embarque DROP COLUMN removido_em, DROP COLUMN removido_por,
--     ADD CONSTRAINT ponto_embarque_ordem_uk UNIQUE (empresa_id, linha_id, ordem);
--   ALTER TABLE movia.linha DROP COLUMN vale_de, ... DROP COLUMN versao;
