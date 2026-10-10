-- Alterações da escala do dia (demanda 015b, RN-9): cada troca de veículo ou de motorista confirmada na
-- Escala e cada "Afastar após a chegada" ficam registrados como alteração de hoje, ainda não enviada aos
-- motoristas (enviada_em nulo). As viagens trocadas numa mesma confirmação têm a mesma ação (acao_id),
-- que a 015c desfaz junta. Nada se apaga: a aplicação só insere, lê e (na 015c) marca o envio.
-- Tabela de negócio, isolada por empresa. Era a próxima livre: a V37 é da 009 e a V38 da 024c.
CREATE TABLE movia.escala_alteracao (
    id             uuid          PRIMARY KEY,
    empresa_id     uuid          NOT NULL REFERENCES movia.empresa (id),
    dia            date          NOT NULL,
    acao_id        uuid          NOT NULL,
    tipo           varchar(12)   NOT NULL CHECK (tipo IN ('veiculo', 'motorista', 'afastamento')),
    viagem_id      uuid          NOT NULL REFERENCES movia.viagem (id),
    -- Na troca: o veículo ou o motorista de antes e o de depois, com o rótulo (prefixo ou nome) da hora.
    -- No afastamento: o motorista afastado em "antes" e "depois" vazio.
    antes_id       uuid,
    antes_rotulo   varchar(120),
    depois_id      uuid,
    depois_rotulo  varchar(120),
    motivo         text,
    autor_id       uuid,
    autor_nome     varchar(120)  NOT NULL,
    criada_em      timestamptz   NOT NULL DEFAULT now(),
    enviada_em     timestamptz,
    CONSTRAINT escala_alteracao_troca_ck CHECK (tipo = 'afastamento' OR depois_id IS NOT NULL),
    CONSTRAINT escala_alteracao_afastamento_ck CHECK (tipo <> 'afastamento' OR antes_id IS NOT NULL)
);

CREATE INDEX escala_alteracao_dia_idx ON movia.escala_alteracao (empresa_id, dia);
CREATE INDEX escala_alteracao_acao_idx ON movia.escala_alteracao (empresa_id, acao_id);
-- Um afastamento só por viagem em andamento (RN-8): o segundo pedido recebe 409.
CREATE UNIQUE INDEX escala_alteracao_afastamento_uk ON movia.escala_alteracao (empresa_id, viagem_id)
    WHERE tipo = 'afastamento';

ALTER TABLE movia.escala_alteracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.escala_alteracao FORCE ROW LEVEL SECURITY;
CREATE POLICY escala_alteracao_isolamento ON movia.escala_alteracao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Nada se apaga em silêncio (ADR-010): a aplicação não exclui alterações.
REVOKE DELETE ON movia.escala_alteracao FROM ${papelApp};

-- Para desfazer: DROP TABLE movia.escala_alteracao;
