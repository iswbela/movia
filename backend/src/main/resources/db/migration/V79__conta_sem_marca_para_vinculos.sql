-- SCRUM-6: o admin Movia acessa todos os clientes sem vínculos ativos.
-- O bloqueio da conta serializa cadastro, edição e reativação de vínculos com a promoção (V64).
-- Nenhuma tabela de negócio é lida fora do contexto da própria empresa.
CREATE FUNCTION movia.conta_aceita_vinculos(p_usuario uuid)
    RETURNS boolean
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_admin boolean;
BEGIN
    SELECT u.admin_sistema INTO v_admin FROM movia.usuario u WHERE u.id = p_usuario FOR UPDATE;
    RETURN NOT coalesce(v_admin, true);
END
$$;

REVOKE ALL ON FUNCTION movia.conta_aceita_vinculos(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.conta_aceita_vinculos(uuid) TO ${papelApp};

-- Para desfazer: DROP FUNCTION movia.conta_aceita_vinculos(uuid);
