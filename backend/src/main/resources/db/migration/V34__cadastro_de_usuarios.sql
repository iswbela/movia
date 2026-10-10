-- Cadastro de usuários (demanda 008, ADR-029).
--
-- A tabela movia.usuario continua fechada para a aplicação (ADR-016): o cadastro e a lista passam só
-- pelas funções abaixo, que nunca leem nem devolvem a senha nem a marca de admin do sistema.
--
-- Reversão: DROP das três funções e ALTER TABLE movia.usuario DROP COLUMN senha_provisoria. As contas
-- criadas pelo cadastro continuam válidas, com a senha provisória como senha comum.

-- Senha provisória: criada pelo sistema no cadastro (RN-15); a 009 exige a troca no primeiro acesso.
ALTER TABLE movia.usuario ADD COLUMN senha_provisoria boolean NOT NULL DEFAULT false;

-- Conta pelo e-mail normalizado, sem a senha nem a marca: para saber se o e-mail já tem conta no
-- Movia e se ela está ativa (RN-14).
CREATE FUNCTION movia.conta_por_email(p_email text)
    RETURNS TABLE (id uuid, nome varchar, ativo boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT u.id, u.nome, u.ativo FROM movia.usuario u WHERE u.email = lower(btrim(p_email)) $$;

-- Cria a conta com a senha provisória (só o hash). Nunca dá a marca de admin do sistema (007, RN-8).
CREATE FUNCTION movia.criar_conta(p_id uuid, p_nome text, p_email text, p_senha_hash text)
    RETURNS void
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    INSERT INTO movia.usuario (id, nome, email, senha_hash, senha_provisoria, admin_sistema)
    VALUES (p_id, btrim(p_nome), lower(btrim(p_email)), p_senha_hash, true, false)
$$;

-- Pessoas com vínculo ativo na empresa do contexto, com o perfil nela (RN-4). Sem contexto,
-- movia.empresa_atual() é nula e nada volta. Não devolve nada dos vínculos com outras empresas (RN-2).
CREATE FUNCTION movia.pessoas_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, email varchar, perfil varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.email, v.perfil
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND v.ativo AND u.ativo
     ORDER BY u.nome
$$;

REVOKE ALL ON FUNCTION movia.conta_por_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.criar_conta(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.pessoas_da_empresa() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.conta_por_email(text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.criar_conta(uuid, text, text, text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.pessoas_da_empresa() TO ${papelApp};
