-- Exclusão da viagem sem apagar a linha (demanda 018b, RN-10): a viagem excluída sai das listas e das
-- consultas públicas do dia e do período, mas continua gravada com quem excluiu, quando e o motivo. O nº
-- dela continua ocupado naquele dia (viagem_numero_uk), e a falha de medição e a ocorrência que apontam
-- para ela continuam valendo.
ALTER TABLE movia.viagem
    ADD COLUMN excluida_em     timestamptz,
    ADD COLUMN excluida_por    varchar(120),
    ADD COLUMN motivo_exclusao text,
    ADD CONSTRAINT viagem_exclusao_ck CHECK (
        (excluida_em IS NULL AND excluida_por IS NULL AND motivo_exclusao IS NULL)
        OR (excluida_em IS NOT NULL AND excluida_por IS NOT NULL AND motivo_exclusao IS NOT NULL));

-- As consultas do dia e das abas olham só as não excluídas.
CREATE INDEX viagem_data_ativa_idx ON movia.viagem (empresa_id, data) WHERE excluida_em IS NULL;

-- Para desfazer:
-- DROP INDEX movia.viagem_data_ativa_idx;
-- ALTER TABLE movia.viagem DROP CONSTRAINT viagem_exclusao_ck, DROP COLUMN motivo_exclusao,
--     DROP COLUMN excluida_por, DROP COLUMN excluida_em;
