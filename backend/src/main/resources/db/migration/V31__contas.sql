-- Contas a receber, contas a pagar e o saldo bancário (demanda 027, RN-1). Tabelas de negócio, isoladas por
-- empresa. Só leitura nesta fase: a situação (quitada, em atraso, a vencer) é calculada na leitura e não é
-- gravada (RN-2). Lançar, baixar e informar o saldo vêm na 027b.
CREATE TABLE movia.conta_receber (
    id            uuid           PRIMARY KEY,
    empresa_id    uuid           NOT NULL REFERENCES movia.empresa (id),
    -- "CR-1279".
    numero        varchar(20)    NOT NULL CHECK (btrim(numero) <> ''),
    cliente_id    uuid           NOT NULL REFERENCES movia.cliente (id),
    descricao     text           NOT NULL CHECK (btrim(descricao) <> ''),
    valor         numeric(14,2)  NOT NULL CHECK (valor > 0),
    vencimento    date           NOT NULL,
    recebido_em   date,
    criado_em     timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT conta_receber_numero_uk UNIQUE (empresa_id, numero)
);

CREATE INDEX conta_receber_vencimento_idx ON movia.conta_receber (empresa_id, vencimento);

CREATE TABLE movia.conta_pagar (
    id            uuid           PRIMARY KEY,
    empresa_id    uuid           NOT NULL REFERENCES movia.empresa (id),
    -- "CP-0901".
    numero        varchar(20)    NOT NULL CHECK (btrim(numero) <> ''),
    -- Fornecedor e categoria em texto: não há cadastro de fornecedores (RN-4).
    descricao     text           NOT NULL CHECK (btrim(descricao) <> ''),
    categoria     varchar(40)    NOT NULL CHECK (btrim(categoria) <> ''),
    valor         numeric(14,2)  NOT NULL CHECK (valor > 0),
    vencimento    date           NOT NULL,
    pago_em       date,
    criado_em     timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT conta_pagar_numero_uk UNIQUE (empresa_id, numero)
);

CREATE INDEX conta_pagar_vencimento_idx ON movia.conta_pagar (empresa_id, vencimento);

-- Um saldo por dia; o de hoje é o último informado até hoje (RN-3).
CREATE TABLE movia.saldo_bancario (
    id            uuid           PRIMARY KEY,
    empresa_id    uuid           NOT NULL REFERENCES movia.empresa (id),
    data          date           NOT NULL,
    valor         numeric(14,2)  NOT NULL,
    observacao    text,
    criado_em     timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT saldo_bancario_data_uk UNIQUE (empresa_id, data)
);

ALTER TABLE movia.conta_receber ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.conta_receber FORCE ROW LEVEL SECURITY;
CREATE POLICY conta_receber_isolamento ON movia.conta_receber
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.conta_pagar ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.conta_pagar FORCE ROW LEVEL SECURITY;
CREATE POLICY conta_pagar_isolamento ON movia.conta_pagar
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.saldo_bancario ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.saldo_bancario FORCE ROW LEVEL SECURITY;
CREATE POLICY saldo_bancario_isolamento ON movia.saldo_bancario
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.saldo_bancario; DROP TABLE movia.conta_pagar; DROP TABLE movia.conta_receber;
