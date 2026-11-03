-- SCRUM-7: verificação em duas etapas com código de aplicativo autenticador (TOTP). A conta é global
-- (ADR-016), então a tabela também é, fechada para a aplicação como movia.usuario: só as funções
-- abaixo leem e gravam. O segredo pendente do cadastro fica na sessão HTTP, nunca aqui.
CREATE TABLE movia.dois_fatores (
    usuario_id    uuid        PRIMARY KEY REFERENCES movia.usuario (id) ON DELETE CASCADE,
    segredo       varchar(64) NOT NULL,
    -- Último passo de 30 s aceito: o mesmo código não entra duas vezes.
    ultimo_passo  bigint      NOT NULL,
    cadastrado_em timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON movia.dois_fatores FROM ${papelApp};

-- O segredo da conta ativa, ou nada se ela não cadastrou a verificação.
CREATE FUNCTION movia.segredo_de_dois_fatores(p_usuario uuid)
    RETURNS varchar
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT d.segredo
      FROM movia.dois_fatores d
      JOIN movia.usuario u ON u.id = d.usuario_id
     WHERE d.usuario_id = p_usuario AND u.ativo
$$;

-- Grava o cadastro confirmado pelo primeiro código. Não troca um cadastro que já existe.
CREATE FUNCTION movia.cadastrar_dois_fatores(p_usuario uuid, p_segredo text, p_passo bigint)
    RETURNS boolean
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH gravado AS (
        INSERT INTO movia.dois_fatores (usuario_id, segredo, ultimo_passo)
        SELECT u.id, p_segredo, p_passo FROM movia.usuario u WHERE u.id = p_usuario AND u.ativo
        ON CONFLICT (usuario_id) DO NOTHING
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM gravado)
$$;

-- Aceita o passo do código só se ele é mais novo que o último aceito, de uma vez: dois pedidos com o
-- mesmo código, em paralelo, não entram os dois.
CREATE FUNCTION movia.usar_passo_de_dois_fatores(p_usuario uuid, p_passo bigint)
    RETURNS boolean
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH usado AS (
        UPDATE movia.dois_fatores d
           SET ultimo_passo = p_passo
         WHERE d.usuario_id = p_usuario AND d.ultimo_passo < p_passo
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM usado)
$$;

REVOKE ALL ON FUNCTION movia.segredo_de_dois_fatores(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.cadastrar_dois_fatores(uuid, text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.usar_passo_de_dois_fatores(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.segredo_de_dois_fatores(uuid) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.cadastrar_dois_fatores(uuid, text, bigint) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.usar_passo_de_dois_fatores(uuid, bigint) TO ${papelApp};

-- Remover a verificação de uma conta (celular perdido) é procedimento do suporte, como dono do banco
-- (docs/suporte.md): nenhuma função da aplicação apaga o cadastro.

-- Para desfazer: DROP FUNCTION movia.usar_passo_de_dois_fatores(uuid, bigint);
-- DROP FUNCTION movia.cadastrar_dois_fatores(uuid, text, bigint); DROP FUNCTION movia.segredo_de_dois_fatores(uuid);
-- DROP TABLE movia.dois_fatores;
