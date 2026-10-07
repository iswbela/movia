-- Histórico imutável por empresa (demanda 003, ADR-019).
CREATE TABLE movia.historico (
    id          uuid         PRIMARY KEY,
    sequencia   bigint       GENERATED ALWAYS AS IDENTITY,
    empresa_id  uuid         NOT NULL REFERENCES movia.empresa (id),
    ocorrido_em timestamptz  NOT NULL,
    autor_tipo  varchar(10)  NOT NULL CHECK (autor_tipo IN ('usuario', 'sistema')),
    autor_id    uuid,
    autor_nome  varchar(120) NOT NULL,
    entidade    varchar(60)  NOT NULL,
    registro_id uuid         NOT NULL,
    operacao    varchar(20)  NOT NULL CHECK (operacao IN ('criacao', 'alteracao', 'desativacao', 'cancelamento',
                                                          'exclusao', 'entrada', 'escolha_empresa', 'saida',
                                                          'sessao_expirada')),
    alteracoes  jsonb        NOT NULL DEFAULT '[]',
    detalhe     jsonb,
    motivo      text
);

CREATE INDEX historico_registro_idx ON movia.historico (empresa_id, entidade, registro_id, sequencia DESC);

ALTER TABLE movia.historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.historico FORCE ROW LEVEL SECURITY;

CREATE POLICY historico_isolamento ON movia.historico
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Imutável: a aplicação só insere e lê (RN-4).
REVOKE UPDATE, DELETE, TRUNCATE ON movia.historico FROM ${papelApp};

-- Nome do usuário para registrar a expiração de uma sessão (o job só conhece o id).
CREATE FUNCTION movia.nome_do_usuario(p_usuario uuid)
    RETURNS varchar
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT u.nome FROM movia.usuario u WHERE u.id = p_usuario $$;

REVOKE ALL ON FUNCTION movia.nome_do_usuario(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.nome_do_usuario(uuid) TO ${papelApp};
