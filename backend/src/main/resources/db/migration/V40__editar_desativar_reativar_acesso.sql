-- Editar o usuário, desativar e reativar o acesso (demanda 010, ADR-029).
--
-- A tabela movia.usuario continua fechada para a aplicação (ADR-016): a troca do nome passa só pela
-- função renomear_conta. Nenhuma função nova devolve a marca de admin do sistema nem diz em que outra
-- empresa a pessoa tem acesso.
--
-- Reversão: DROP das funções renomear_conta e empresas_com_vinculo; volta de pessoas_da_empresa à
-- forma da V37 (DROP e CREATE, com o mesmo GRANT); ALTER TABLE movia.vinculo DROP CONSTRAINT
-- vinculo_desativacao_coerente, DROP COLUMN versao, desativado_em e motivo_desativacao; ALTER TABLE
-- movia.usuario DROP COLUMN versao. Os vínculos desativados continuam desativados (ativo = false).

-- Vínculo: versão para a edição simultânea (RN-11) e data e motivo da desativação (RN-12). O autor
-- fica no histórico. Vínculos desativados antes desta demanda (seed antigo) ficam sem data.
ALTER TABLE movia.vinculo
    ADD COLUMN versao             integer      NOT NULL DEFAULT 0,
    ADD COLUMN desativado_em      timestamptz,
    ADD COLUMN motivo_desativacao varchar(200),
    ADD CONSTRAINT vinculo_desativacao_coerente CHECK (NOT ativo OR (desativado_em IS NULL AND motivo_desativacao IS NULL));

-- Conta: versão para a edição simultânea do nome (RN-11).
ALTER TABLE movia.usuario ADD COLUMN versao integer NOT NULL DEFAULT 0;

-- A lista passa a trazer os vínculos desativados da empresa do contexto (RN-1), com a data, a
-- situação da conta (RN-15) e a versão da conta (RN-11). Os vínculos inativos de quem tem a marca
-- de admin do sistema ficam de fora: o acesso dele vem da marca, não do vínculo (007, RN-2).
-- so_pelo_suporte continua sem dizer qual empresa, nem quantas.
DROP FUNCTION movia.pessoas_da_empresa();

CREATE FUNCTION movia.pessoas_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, email varchar, perfil varchar, senha_provisoria boolean,
                   so_pelo_suporte boolean, vinculo_ativo boolean, desativado_em timestamptz,
                   conta_ativa boolean, versao_da_conta integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.email, v.perfil, u.senha_provisoria,
           u.admin_sistema OR EXISTS (
               SELECT 1
                 FROM movia.vinculo outro
                WHERE outro.usuario_id = u.id AND outro.empresa_id <> v.empresa_id AND outro.ativo),
           v.ativo, v.desativado_em, u.ativo, u.versao
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND (v.ativo OR NOT u.admin_sistema)
     ORDER BY u.nome
$$;

-- Troca o nome da conta (RN-8), só para quem tem vínculo ativo na empresa do contexto e só se a
-- versão ainda é a lida pelo painel (RN-11). Quem pode trocar o nome de quem é conferido pela
-- aplicação (RN-8).
CREATE FUNCTION movia.renomear_conta(p_usuario uuid, p_versao integer, p_nome text)
    RETURNS boolean
    LANGUAGE sql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH renomeada AS (
        UPDATE movia.usuario u
           SET nome = btrim(p_nome), versao = u.versao + 1
         WHERE u.id = p_usuario AND u.ativo AND u.versao = p_versao
           AND EXISTS (SELECT 1
                         FROM movia.vinculo v
                        WHERE v.usuario_id = u.id AND v.empresa_id = movia.empresa_atual() AND v.ativo)
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM renomeada)
$$;

-- Empresas em que a conta tem vínculo, ativo ou não: onde vai a entrada da troca de nome (RN-17).
CREATE FUNCTION movia.empresas_com_vinculo(p_usuario uuid)
    RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT v.empresa_id FROM movia.vinculo v WHERE v.usuario_id = p_usuario ORDER BY v.empresa_id $$;

REVOKE ALL ON FUNCTION movia.pessoas_da_empresa() FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.renomear_conta(uuid, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.empresas_com_vinculo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.pessoas_da_empresa() TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.renomear_conta(uuid, integer, text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.empresas_com_vinculo(uuid) TO ${papelApp};
