-- Primeiro acesso com a senha provisória e nova senha provisória (demanda 009, ADR-029).
--
-- A tabela movia.usuario continua fechada para a aplicação (ADR-016): a troca e a nova senha
-- passam só pelas funções abaixo. Nenhuma devolve a marca de admin do sistema nem diz em que outra
-- empresa a pessoa tem acesso.
--
-- Reversão: DROP das funções hash_da_senha_provisoria, criar_senha_propria, definir_senha_provisoria
-- e empresas_com_vinculo_ativo; volta de credencial_por_email à forma da V8 e de pessoas_da_empresa à
-- forma da V34 (DROP e CREATE, com os mesmos GRANT). Os hashes PBKDF2 gravados continuam válidos.

-- A credencial passa a dizer se a senha é provisória, para o login exigir a troca (RN-1).
DROP FUNCTION movia.credencial_por_email(text);

CREATE FUNCTION movia.credencial_por_email(p_email text)
    RETURNS TABLE (id uuid, nome varchar, senha_hash varchar, ativo boolean, admin_sistema boolean,
                   senha_provisoria boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.senha_hash, u.ativo, u.admin_sistema, u.senha_provisoria
      FROM movia.usuario u
     WHERE u.email = lower(btrim(p_email))
$$;

-- A lista ganha o selo "Aguardando primeiro acesso" (RN-6) e a indicação de que só a equipe Movia
-- gera a nova senha (RN-8): a pessoa tem vínculo ativo em outra empresa ou é admin do sistema. A
-- indicação não diz qual empresa, nem quantas.
DROP FUNCTION movia.pessoas_da_empresa();

CREATE FUNCTION movia.pessoas_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, email varchar, perfil varchar, senha_provisoria boolean,
                   so_pelo_suporte boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.email, v.perfil, u.senha_provisoria,
           u.admin_sistema OR EXISTS (
               SELECT 1
                 FROM movia.vinculo outro
                WHERE outro.usuario_id = u.id AND outro.empresa_id <> v.empresa_id AND outro.ativo)
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND v.ativo AND u.ativo
     ORDER BY u.nome
$$;

-- Hash da senha provisória da conta, ou nulo se a senha já não é provisória: para recusar a nova
-- senha igual à provisória (RN-3) e para a troca só valer sobre a mesma senha lida.
CREATE FUNCTION movia.hash_da_senha_provisoria(p_usuario uuid)
    RETURNS varchar
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.senha_hash FROM movia.usuario u WHERE u.id = p_usuario AND u.ativo AND u.senha_provisoria
$$;

-- Troca a senha provisória pela senha da própria pessoa (RN-5). Só troca se a senha ainda é a mesma
-- provisória lida antes: uma nova senha provisória gerada no meio do caminho vence.
CREATE FUNCTION movia.criar_senha_propria(p_usuario uuid, p_hash_provisoria text, p_hash_nova text)
    RETURNS boolean
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH trocada AS (
        UPDATE movia.usuario u
           SET senha_hash = p_hash_nova, senha_provisoria = false
         WHERE u.id = p_usuario AND u.ativo AND u.senha_provisoria AND u.senha_hash = p_hash_provisoria
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM trocada)
$$;

-- Nova senha provisória (RN-10), só para quem tem vínculo ativo na empresa do contexto: sem
-- contexto, ou para pessoa de outra empresa, nada muda (CA-14). Quem pode gerar para quem tem
-- acesso a outras empresas é conferido pela aplicação (RN-8).
CREATE FUNCTION movia.definir_senha_provisoria(p_usuario uuid, p_hash text)
    RETURNS boolean
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH definida AS (
        UPDATE movia.usuario u
           SET senha_hash = p_hash, senha_provisoria = true
         WHERE u.id = p_usuario AND u.ativo
           AND EXISTS (SELECT 1
                         FROM movia.vinculo v
                        WHERE v.usuario_id = u.id AND v.empresa_id = movia.empresa_atual() AND v.ativo)
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM definida)
$$;

-- Empresas em que a conta tem vínculo ativo: onde vai o registro "criou a própria senha" (RN-12).
CREATE FUNCTION movia.empresas_com_vinculo_ativo(p_usuario uuid)
    RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT v.empresa_id FROM movia.vinculo v WHERE v.usuario_id = p_usuario AND v.ativo ORDER BY v.empresa_id $$;

REVOKE ALL ON FUNCTION movia.credencial_por_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.pessoas_da_empresa() FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.hash_da_senha_provisoria(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.criar_senha_propria(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.definir_senha_provisoria(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.empresas_com_vinculo_ativo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.credencial_por_email(text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.pessoas_da_empresa() TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.hash_da_senha_provisoria(uuid) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.criar_senha_propria(uuid, text, text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.definir_senha_provisoria(uuid, text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.empresas_com_vinculo_ativo(uuid) TO ${papelApp};
