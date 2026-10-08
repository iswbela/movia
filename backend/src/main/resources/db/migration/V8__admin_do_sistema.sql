-- Admin do sistema (demanda 007, ADR-021).

-- Marca global no usuário: acesso a todas as empresas ativas, sem vínculo (RN-2). A tabela de
-- usuários continua fechada para a aplicação; a marca só é lida pelas funções abaixo e só é dada
-- ou retirada direto no banco, pela equipe Movia (RN-8, README).
ALTER TABLE movia.usuario ADD COLUMN admin_sistema boolean NOT NULL DEFAULT false;

-- Indicação "admin do sistema" em cada entrada feita por ele (RN-11 e RN-12).
ALTER TABLE movia.historico ADD COLUMN autor_admin_sistema boolean NOT NULL DEFAULT false;

-- A credencial passa a trazer a marca, para a sessão montar o rótulo e o histórico.
DROP FUNCTION movia.credencial_por_email(text);

CREATE FUNCTION movia.credencial_por_email(p_email text)
    RETURNS TABLE (id uuid, nome varchar, senha_hash varchar, ativo boolean, admin_sistema boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.senha_hash, u.ativo, u.admin_sistema
      FROM movia.usuario u
     WHERE u.email = lower(btrim(p_email))
$$;

-- Empresas que o usuário pode escolher, com o perfil de cada uma:
-- - admin do sistema ativo: todas as empresas ativas, sempre como administrador, mesmo onde
--   tiver vínculo com outro perfil (RN-3, RN-4 e RN-5);
-- - demais: as empresas ativas com vínculo ativo (RN-8 da 002).
CREATE OR REPLACE FUNCTION movia.empresas_do_usuario(p_usuario uuid)
    RETURNS TABLE (id uuid, codigo varchar, nome varchar, perfil varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH admin AS (
        SELECT EXISTS (SELECT 1 FROM movia.usuario u WHERE u.id = p_usuario AND u.ativo AND u.admin_sistema) AS sim
    )
    SELECT e.id, e.codigo, e.nome, 'administrador'::varchar
      FROM movia.empresa e, admin
     WHERE admin.sim AND e.ativa
    UNION ALL
    SELECT e.id, e.codigo, e.nome, v.perfil
      FROM movia.vinculo v
      JOIN movia.empresa e ON e.id = v.empresa_id, admin
     WHERE NOT admin.sim AND v.usuario_id = p_usuario AND v.ativo AND e.ativa
     ORDER BY nome
$$;

-- Nome e marca de um usuário, para registrar a expiração da sessão (o job só conhece o id).
-- Substitui movia.nome_do_usuario (V4).
DROP FUNCTION movia.nome_do_usuario(uuid);

CREATE FUNCTION movia.autor_da_sessao(p_usuario uuid)
    RETURNS TABLE (nome varchar, admin_sistema boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT u.nome, u.admin_sistema FROM movia.usuario u WHERE u.id = p_usuario $$;

-- A tela "sem permissão" não indica mais ninguém da empresa (P-4 da 007).
DROP FUNCTION movia.contato_da_empresa();

REVOKE ALL ON FUNCTION movia.credencial_por_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.autor_da_sessao(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.credencial_por_email(text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.autor_da_sessao(uuid) TO ${papelApp};
