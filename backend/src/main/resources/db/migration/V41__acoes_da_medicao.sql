-- Ações da medição (demanda 026b): iniciar a conferência, abonar a glosa com recálculo e versão, conferir a
-- prévia da versão atual e marcar como enviada ao cliente. A medição continua gravada (RN-1): o abono muda
-- só o item de glosa do tipo da falha e o total, que é a soma dos itens (RN-6).
ALTER TABLE movia.medicao
    -- A versão cuja prévia foi conferida (RN-9): o envio só vale com a prévia da versão atual.
    ADD COLUMN previa_versao  integer       CHECK (previa_versao >= 1),
    -- Quando e para quem foi marcada como enviada (RN-10); o envio de verdade é Fase 2.
    ADD COLUMN enviada_em     timestamptz,
    ADD COLUMN enviada_para   varchar(160);

ALTER TABLE movia.medicao_item
    -- A que tipo de falha a glosa se refere (RN-6); nulo nos itens que não são glosa.
    ADD COLUMN tipo_glosa  varchar(15)  CHECK (tipo_glosa IN ('nao_realizada', 'atraso')),
    -- Falhas desse tipo abonadas ("· 1 abonado"); a descrição já traz a contagem cobrada.
    ADD COLUMN abonados    integer      NOT NULL DEFAULT 0 CHECK (abonados >= 0);

ALTER TABLE movia.medicao_falha
    -- O abono (RN-6): justificativa, quem e quando. Não se desfaz nesta demanda (RN-8).
    ADD COLUMN abonada_em             timestamptz,
    ADD COLUMN abonada_por            varchar(120),
    ADD COLUMN abonada_por_id         uuid,
    ADD COLUMN abono_justificativa    text,
    ADD CONSTRAINT medicao_falha_abono_ck CHECK (
        (abonada_em IS NULL) = (abono_justificativa IS NULL)
        AND (abonada_em IS NULL) = (abonada_por IS NULL));

-- A ordem do histórico da medição, mesmo com duas ações no mesmo instante (a mais recente no topo, RN-12).
ALTER TABLE movia.medicao_evento
    ADD COLUMN sequencia bigint GENERATED ALWAYS AS IDENTITY;

CREATE INDEX medicao_evento_sequencia_idx ON movia.medicao_evento (empresa_id, medicao_id, sequencia);

-- Para desfazer:
-- DROP INDEX movia.medicao_evento_sequencia_idx;
-- ALTER TABLE movia.medicao_evento DROP COLUMN sequencia;
-- ALTER TABLE movia.medicao_falha DROP CONSTRAINT medicao_falha_abono_ck, DROP COLUMN abono_justificativa,
--     DROP COLUMN abonada_por_id, DROP COLUMN abonada_por, DROP COLUMN abonada_em;
-- ALTER TABLE movia.medicao_item DROP COLUMN abonados, DROP COLUMN tipo_glosa;
-- ALTER TABLE movia.medicao DROP COLUMN enviada_para, DROP COLUMN enviada_em, DROP COLUMN previa_versao;
