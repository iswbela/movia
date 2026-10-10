-- Resposta do cliente, nota fiscal e "Faturada" (demanda 026c). Só colunas novas, sem tabela nova. A
-- aprovação e a contestação são registradas pelo financeiro (o portal do cliente é Fase 2); a nota é
-- emitida fora do Movia, que só guarda o número e o vencimento.
ALTER TABLE movia.medicao
    -- RN-2: quem registrou, quando e como o cliente aprovou.
    ADD COLUMN aprovada_em      timestamptz,
    ADD COLUMN aprovada_por     varchar(120),
    ADD COLUMN aprovacao        text,
    -- RN-3: quem registrou, quando e o que o cliente contestou (a última contestação).
    ADD COLUMN contestada_em    timestamptz,
    ADD COLUMN contestada_por   varchar(120),
    ADD COLUMN contestacao      text,
    -- RN-4: o número da NF (1285, mostrado "NF 1.285" em nota_fiscal) e o vencimento.
    ADD COLUMN nf_numero        integer      CHECK (nf_numero > 0),
    ADD COLUMN nf_vencimento    date,
    ADD CONSTRAINT medicao_aprovacao_ck CHECK ((aprovada_em IS NULL) = (aprovacao IS NULL)),
    ADD CONSTRAINT medicao_contestacao_ck CHECK ((contestada_em IS NULL) = (contestacao IS NULL));

-- RN-5: a NF é única na empresa; outra empresa pode usar o mesmo número.
CREATE UNIQUE INDEX medicao_nf_numero_uk ON movia.medicao (empresa_id, nf_numero) WHERE nf_numero IS NOT NULL;

-- RN-6: a conta a receber lançada pela medição faturada; nula nas contas sem medição (ex.: CR-1276).
ALTER TABLE movia.conta_receber
    ADD COLUMN medicao_id uuid REFERENCES movia.medicao (id);

CREATE UNIQUE INDEX conta_receber_medicao_uk ON movia.conta_receber (medicao_id) WHERE medicao_id IS NOT NULL;

-- Para desfazer:
-- DROP INDEX movia.conta_receber_medicao_uk;
-- ALTER TABLE movia.conta_receber DROP COLUMN medicao_id;
-- DROP INDEX movia.medicao_nf_numero_uk;
-- ALTER TABLE movia.medicao DROP CONSTRAINT medicao_contestacao_ck, DROP CONSTRAINT medicao_aprovacao_ck,
--     DROP COLUMN nf_vencimento, DROP COLUMN nf_numero, DROP COLUMN contestacao, DROP COLUMN contestada_por,
--     DROP COLUMN contestada_em, DROP COLUMN aprovacao, DROP COLUMN aprovada_por, DROP COLUMN aprovada_em;
