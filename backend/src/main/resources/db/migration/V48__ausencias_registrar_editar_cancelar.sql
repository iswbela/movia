-- Folgas, férias e afastamentos registrados na ficha do motorista (demanda 034). A tabela da 015a (V29)
-- ganha o tipo "afastamento" (RN-1), o limite de 200 caracteres no motivo ou observação (RN-2), quem
-- registrou (nulo = "Sistema", como as 3 ausências da massa), a versão para a edição simultânea (RN-8) e o
-- cancelamento com quem, quando e o motivo (RN-7). Nada se apaga: a aplicação só insere, lê e altera.
ALTER TABLE movia.ausencia_motorista DROP CONSTRAINT ausencia_motorista_tipo_check;
ALTER TABLE movia.ausencia_motorista ALTER COLUMN tipo TYPE varchar(12);
ALTER TABLE movia.ausencia_motorista ADD CONSTRAINT ausencia_motorista_tipo_check
    CHECK (tipo IN ('folga', 'ferias', 'afastamento'));
ALTER TABLE movia.ausencia_motorista ADD CONSTRAINT ausencia_motorista_observacao_ck
    CHECK (observacao IS NULL OR char_length(observacao) <= 200);

ALTER TABLE movia.ausencia_motorista
    ADD COLUMN registrada_por_id    uuid,
    ADD COLUMN registrada_por_nome  varchar(120),
    ADD COLUMN versao               integer       NOT NULL DEFAULT 0,
    ADD COLUMN cancelada_em         timestamptz,
    ADD COLUMN cancelada_por_id     uuid,
    ADD COLUMN cancelada_por_nome   varchar(120),
    ADD COLUMN motivo_cancelamento  varchar(200),
    ADD CONSTRAINT ausencia_motorista_cancelamento_ck CHECK (
        (cancelada_em IS NULL AND cancelada_por_nome IS NULL AND motivo_cancelamento IS NULL)
        OR (cancelada_em IS NOT NULL AND cancelada_por_nome IS NOT NULL AND motivo_cancelamento IS NOT NULL));

-- Nada se apaga em silêncio (ADR-010): a aplicação cancela, não exclui.
REVOKE DELETE ON movia.ausencia_motorista FROM ${papelApp};

-- Para desfazer:
-- GRANT DELETE ON movia.ausencia_motorista TO ${papelApp};
-- ALTER TABLE movia.ausencia_motorista DROP CONSTRAINT ausencia_motorista_cancelamento_ck,
--     DROP COLUMN motivo_cancelamento, DROP COLUMN cancelada_por_nome, DROP COLUMN cancelada_por_id,
--     DROP COLUMN cancelada_em, DROP COLUMN versao, DROP COLUMN registrada_por_nome, DROP COLUMN registrada_por_id,
--     DROP CONSTRAINT ausencia_motorista_observacao_ck, DROP CONSTRAINT ausencia_motorista_tipo_check;
-- DELETE FROM movia.ausencia_motorista WHERE tipo = 'afastamento';
-- ALTER TABLE movia.ausencia_motorista ALTER COLUMN tipo TYPE varchar(10);
-- ALTER TABLE movia.ausencia_motorista ADD CONSTRAINT ausencia_motorista_tipo_check CHECK (tipo IN ('folga', 'ferias'));
