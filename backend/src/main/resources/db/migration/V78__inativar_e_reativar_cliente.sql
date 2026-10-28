-- Inativar e reativar um cliente do Movia (demanda 050d). Nada é apagado: a empresa só deixa de aparecer na escolha
-- do login (empresas_do_usuario, V74), as tarefas automáticas e a integração da fadiga param (já leem só as ativas),
-- e as sessões abertas nela terminam (pela aplicação). Os vínculos, perfis e dados ficam como estão.
--
-- Para desfazer:
--   DROP FUNCTION movia.definir_situacao_da_empresa(uuid, boolean, uuid, text);
--   ALTER TABLE movia.empresa DROP COLUMN motivo_da_inativacao, DROP COLUMN inativada_por,
--       DROP COLUMN inativa_desde;

-- Quando, por quem (o nome, como no histórico) e por que o cliente foi inativado; nulos no cliente ativo.
ALTER TABLE movia.empresa
    ADD COLUMN inativa_desde timestamptz,
    ADD COLUMN inativada_por varchar(120),
    ADD COLUMN motivo_da_inativacao varchar(200);

-- Inativa (com motivo) ou reativa a empresa do contexto. Só um admin do sistema ativo muda (a aplicação confere a
-- sessão, e a função confere de novo pelo autor), e o Movia nunca fica sem um cliente ativo (RN-5): a trava
-- serializa duas inativações ao mesmo tempo. Devolve se a situação mudou (já estava assim: nada é gravado).
CREATE FUNCTION movia.definir_situacao_da_empresa(p_id uuid, p_ativa boolean, p_autor uuid, p_motivo text)
    RETURNS boolean
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_autor varchar;
    v_mudou integer;
BEGIN
    SELECT u.nome INTO v_autor FROM movia.usuario u WHERE u.id = p_autor AND u.ativo AND u.admin_sistema;
    IF v_autor IS NULL THEN
        RAISE EXCEPTION 'Só o admin do sistema inativa ou reativa clientes' USING ERRCODE = '42501';
    END IF;
    IF movia.empresa_atual() IS DISTINCT FROM p_id THEN
        RAISE EXCEPTION 'A empresa precisa estar no contexto da transação' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('movia.situacao_das_empresas'));
    IF NOT p_ativa THEN
        IF p_motivo IS NULL OR btrim(p_motivo) = '' THEN
            RAISE EXCEPTION 'Informe o motivo' USING ERRCODE = '22023';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM movia.empresa e WHERE e.ativa AND e.id <> p_id) THEN
            RAISE EXCEPTION 'ultimo_cliente_ativo' USING ERRCODE = 'P0001';
        END IF;
        UPDATE movia.empresa e
           SET ativa = false, inativa_desde = now(), inativada_por = v_autor, motivo_da_inativacao = btrim(p_motivo)
         WHERE e.id = p_id AND e.ativa;
    ELSE
        UPDATE movia.empresa e
           SET ativa = true, inativa_desde = NULL, inativada_por = NULL, motivo_da_inativacao = NULL
         WHERE e.id = p_id AND NOT e.ativa;
    END IF;
    GET DIAGNOSTICS v_mudou = ROW_COUNT;
    RETURN v_mudou > 0;
END
$$;

REVOKE ALL ON FUNCTION movia.definir_situacao_da_empresa(uuid, boolean, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.definir_situacao_da_empresa(uuid, boolean, uuid, text) TO ${papelApp};
