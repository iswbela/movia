-- Ajustes das batidas do ponto (demanda 047b). A batida importada nunca muda nem é apagada (RN-1): cada ajuste é um
-- registro novo, também imutável. Os cálculos da 047a usam as batidas válidas depois dos ajustes, na leitura.
--   inclusao        hora nova, sem alvo;
--   correcao        aponta a batida (importada ou de outro ajuste) e dá a hora nova; a original fica riscada;
--   desconsideracao aponta a batida, que sai do cálculo e fica riscada;
--   desfazer        aponta outro ajuste, que deixa de valer (CA-9); ele também tem motivo e nada some.
-- A chave estrangeira composta do ajuste para a batida precisa desta chave única.
ALTER TABLE movia.ponto_batida ADD CONSTRAINT ponto_batida_empresa_uk UNIQUE (empresa_id, id);

CREATE TABLE movia.ponto_ajuste (
    id               uuid          PRIMARY KEY,
    empresa_id       uuid          NOT NULL REFERENCES movia.empresa (id),
    motorista_id     uuid          NOT NULL REFERENCES movia.motorista (id),
    dia              date          NOT NULL,
    tipo             varchar(16)   NOT NULL CHECK (tipo IN ('inclusao', 'correcao', 'desconsideracao', 'desfazer')),
    batida_id        uuid,
    alvo_ajuste_id   uuid,
    marcada_em       timestamptz,
    motivo           varchar(30)   NOT NULL CHECK (motivo IN ('Esqueceu de bater', 'Relógio com defeito', 'Papeleta',
                                                             'Batida duplicada', 'Outro')),
    motivo_texto     varchar(200),
    feito_por        uuid          NOT NULL,
    feito_por_nome   varchar(120)  NOT NULL,
    feito_em         timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ponto_ajuste_empresa_uk UNIQUE (empresa_id, id),
    CONSTRAINT ponto_ajuste_batida_fk FOREIGN KEY (empresa_id, batida_id)
        REFERENCES movia.ponto_batida (empresa_id, id),
    CONSTRAINT ponto_ajuste_alvo_fk FOREIGN KEY (empresa_id, alvo_ajuste_id)
        REFERENCES movia.ponto_ajuste (empresa_id, id),
    -- RN-2: "Outro" pede o texto.
    CONSTRAINT ponto_ajuste_motivo_ck CHECK (motivo <> 'Outro' OR btrim(coalesce(motivo_texto, '')) <> ''),
    CONSTRAINT ponto_ajuste_forma_ck CHECK (
        (tipo = 'inclusao' AND marcada_em IS NOT NULL AND batida_id IS NULL AND alvo_ajuste_id IS NULL)
     OR (tipo = 'correcao' AND marcada_em IS NOT NULL AND num_nonnulls(batida_id, alvo_ajuste_id) = 1)
     OR (tipo = 'desconsideracao' AND marcada_em IS NULL AND num_nonnulls(batida_id, alvo_ajuste_id) = 1)
     OR (tipo = 'desfazer' AND marcada_em IS NULL AND batida_id IS NULL AND alvo_ajuste_id IS NOT NULL)),
    -- RN-5: a hora nova fica no dia do espelho ou até 12 h depois da meia-noite.
    CONSTRAINT ponto_ajuste_hora_ck CHECK (marcada_em IS NULL OR (
        marcada_em >= (dia::timestamp AT TIME ZONE 'America/Sao_Paulo')
        AND marcada_em < ((dia + 1)::timestamp + interval '12 hours') AT TIME ZONE 'America/Sao_Paulo'))
);

-- Um ajuste só se desfaz uma vez.
CREATE UNIQUE INDEX ponto_ajuste_desfazer_uk ON movia.ponto_ajuste (empresa_id, alvo_ajuste_id) WHERE tipo = 'desfazer';
CREATE INDEX ponto_ajuste_motorista_idx ON movia.ponto_ajuste (empresa_id, motorista_id, dia);

ALTER TABLE movia.ponto_ajuste ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ponto_ajuste FORCE ROW LEVEL SECURITY;
CREATE POLICY ponto_ajuste_isolamento ON movia.ponto_ajuste
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O ajuste é imutável para a aplicação: desfazer é outro ajuste.
REVOKE UPDATE, DELETE ON movia.ponto_ajuste FROM ${papelApp};

-- Para desfazer:
--   DROP TABLE movia.ponto_ajuste; ALTER TABLE movia.ponto_batida DROP CONSTRAINT ponto_batida_empresa_uk;
