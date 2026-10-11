-- Cobrar a nota vencida pelo WhatsApp (demanda 030d). O Movia não envia nada sozinho: "Aprovar e enviar"
-- registra a cobrança e abre a conversa no WhatsApp com a mensagem pronta (link wa.me, sem API). Cada
-- cobrança vira uma linha: a conta a receber, o contato e o telefone daquele momento, o tom, o texto da
-- mensagem, quem e quando. A cobrança não se edita nem se apaga (ADR-010). O texto fica só aqui, não no
-- histórico da empresa (RN-9). Uma cobrança por conta e por dia (RN-8 e RN-10), garantida pelo índice único,
-- também no clique duplo.
CREATE TABLE movia.conta_cobranca (
    id                uuid          PRIMARY KEY,
    empresa_id        uuid          NOT NULL REFERENCES movia.empresa (id),
    conta_receber_id  uuid          NOT NULL REFERENCES movia.conta_receber (id),
    -- O dia de São Paulo em que a cobrança foi feita.
    dia               date          NOT NULL,
    cobrada_em        timestamptz   NOT NULL,
    autor_id          uuid,
    autor_nome        varchar(120)  NOT NULL,
    contato_nome      varchar(120)  NOT NULL,
    contato_telefone  varchar(20)   NOT NULL,
    tom               varchar(10)   NOT NULL CHECK (tom IN ('cordial', 'direto')),
    texto             text          NOT NULL CHECK (length(texto) BETWEEN 1 AND 2000)
);

CREATE UNIQUE INDEX conta_cobranca_por_dia_uk ON movia.conta_cobranca (empresa_id, conta_receber_id, dia);

ALTER TABLE movia.conta_cobranca ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.conta_cobranca FORCE ROW LEVEL SECURITY;
CREATE POLICY conta_cobranca_isolamento ON movia.conta_cobranca
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- A aplicação só insere e lê.
REVOKE UPDATE, DELETE ON movia.conta_cobranca FROM ${papelApp};

-- Para desfazer:
--   DROP TABLE movia.conta_cobranca;
