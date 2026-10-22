-- Clientes e admins do sistema (demanda 046): o admin do sistema cadastra as empresas clientes do Movia
-- (nome, sigla, telefone e logo) e dá ou retira a marca de admin do sistema de outras contas, pela tela.
-- Antes, as duas coisas eram feitas só direto no banco, pela equipe Movia (V1, V8 e README).

-- Cria a empresa e o catálogo padrão de documentos dela (V16). Só um admin do sistema ativo cria: a
-- aplicação confere a sessão, e a função confere de novo pelo autor. Define a empresa do contexto da
-- transação, para o RLS aceitar a linha e para o resto do cadastro (dados e logo) entrar nela.
CREATE FUNCTION movia.criar_empresa(p_id uuid, p_codigo text, p_nome text, p_autor uuid)
    RETURNS void
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM movia.usuario u WHERE u.id = p_autor AND u.ativo AND u.admin_sistema) THEN
        RAISE EXCEPTION 'Só o admin do sistema cadastra empresas' USING ERRCODE = '42501';
    END IF;
    PERFORM set_config('app.empresa_id', p_id::text, true);
    INSERT INTO movia.empresa (id, codigo, nome) VALUES (p_id, p_codigo, btrim(p_nome));
    PERFORM movia.criar_catalogo_de_documentos(p_id);
END
$$;

-- A sigla muda pela tela do admin do sistema, como o nome (V54): só a linha da empresa do contexto.
GRANT UPDATE (codigo) ON movia.empresa TO ${papelApp};

-- Quem deu ou retirou a marca de admin do sistema, e quando. Registro da plataforma, sem empresa: só as
-- funções abaixo leem e gravam.
CREATE TABLE movia.admin_do_sistema_registro (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id  uuid        NOT NULL REFERENCES movia.usuario (id),
    marca       boolean     NOT NULL,
    autor_id    uuid        NOT NULL REFERENCES movia.usuario (id),
    ocorrido_em timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON movia.admin_do_sistema_registro FROM ${papelApp};

-- Admins do sistema, com a conta ativa ou não, em ordem de nome. Sem a senha.
CREATE FUNCTION movia.admins_do_sistema()
    RETURNS TABLE (id uuid, nome varchar, email varchar, ativo boolean, senha_provisoria boolean,
                   desde timestamptz)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.email, u.ativo, u.senha_provisoria,
           (SELECT max(r.ocorrido_em) FROM movia.admin_do_sistema_registro r WHERE r.usuario_id = u.id AND r.marca)
      FROM movia.usuario u
     WHERE u.admin_sistema
     ORDER BY u.nome
$$;

-- Dá ou retira a marca. Só um admin do sistema ativo muda, nunca a própria marca, e a conta que recebe
-- precisa estar ativa. Devolve se a marca mudou (já estava assim: nada é gravado).
CREATE FUNCTION movia.definir_admin_do_sistema(p_usuario uuid, p_marca boolean, p_autor uuid)
    RETURNS boolean
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_mudou integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM movia.usuario u WHERE u.id = p_autor AND u.ativo AND u.admin_sistema) THEN
        RAISE EXCEPTION 'Só o admin do sistema muda a marca' USING ERRCODE = '42501';
    END IF;
    IF p_usuario = p_autor THEN
        RAISE EXCEPTION 'O admin do sistema não muda a própria marca' USING ERRCODE = '42501';
    END IF;
    UPDATE movia.usuario u SET admin_sistema = p_marca
     WHERE u.id = p_usuario AND u.admin_sistema <> p_marca AND (u.ativo OR NOT p_marca);
    GET DIAGNOSTICS v_mudou = ROW_COUNT;
    IF v_mudou > 0 THEN
        INSERT INTO movia.admin_do_sistema_registro (usuario_id, marca, autor_id) VALUES (p_usuario, p_marca, p_autor);
    END IF;
    RETURN v_mudou > 0;
END
$$;

REVOKE ALL ON FUNCTION movia.criar_empresa(uuid, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.admins_do_sistema() FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.definir_admin_do_sistema(uuid, boolean, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.criar_empresa(uuid, text, text, uuid) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.admins_do_sistema() TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.definir_admin_do_sistema(uuid, boolean, uuid) TO ${papelApp};

-- Para desfazer:
--   DROP FUNCTION movia.definir_admin_do_sistema(uuid, boolean, uuid);
--   DROP FUNCTION movia.admins_do_sistema();
--   DROP TABLE movia.admin_do_sistema_registro;
--   REVOKE UPDATE (codigo) ON movia.empresa FROM <papel da aplicação>;
--   DROP FUNCTION movia.criar_empresa(uuid, text, text, uuid);
