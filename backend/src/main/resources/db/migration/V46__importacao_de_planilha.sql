-- Registro das importações de planilha (demanda 012, RN-20; ADR-031). Cada importação concluída guarda
-- quem, quando, o nome do arquivo (sem caminho, até 120 caracteres) e a aba, o que foi importado, os
-- números, os cadastros criados (id e rótulo, ex.: o prefixo) e as linhas com erro (nº, identificação
-- como estava na planilha e as mensagens, nunca RENAVAM nem chassi). O arquivo não é guardado.
-- Leituras e conferências que não terminaram em importação não são registradas.
-- Tabela de negócio, isolada por empresa. A V45 é da 016b.
CREATE TABLE movia.importacao (
    id                 uuid          PRIMARY KEY,
    empresa_id         uuid          NOT NULL REFERENCES movia.empresa (id),
    o_que              varchar(20)   NOT NULL CHECK (o_que ~ '^[a-z_]+$'),
    importado_em       timestamptz   NOT NULL,
    autor_id           uuid          NOT NULL,
    autor_nome         varchar(120)  NOT NULL,
    arquivo            varchar(120)  NOT NULL,
    aba                varchar(120),
    linhas_lidas       integer       NOT NULL CHECK (linhas_lidas BETWEEN 0 AND 500),
    cadastrados        integer       NOT NULL CHECK (cadastrados >= 0),
    ja_cadastrados     integer       NOT NULL CHECK (ja_cadastrados >= 0),
    com_erro           integer       NOT NULL CHECK (com_erro >= 0),
    lista_cadastrados  jsonb         NOT NULL,
    linhas_com_erro    jsonb         NOT NULL
);

CREATE INDEX importacao_empresa_idx ON movia.importacao (empresa_id, o_que, importado_em DESC);

ALTER TABLE movia.importacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.importacao FORCE ROW LEVEL SECURITY;
CREATE POLICY importacao_isolamento ON movia.importacao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro nunca é alterado nem apagado pela aplicação (RN-20, ADR-010): ela só insere e lê.
REVOKE UPDATE, DELETE, TRUNCATE ON movia.importacao FROM ${papelApp};

-- Para desfazer: DROP TABLE movia.importacao;
