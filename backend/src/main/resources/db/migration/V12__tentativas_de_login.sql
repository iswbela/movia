-- Bloqueio por tentativas erradas de login (demanda 021, ADR-022).

-- Falhas seguidas por e-mail informado, inclusive e-mail sem conta (RN-1). Tabela global, como
-- movia.usuario (ADR-016): sem empresa_id e fechada para a aplicação, que só usa as funções abaixo
-- (RN-12). Guarda o resumo SHA-256 do e-mail normalizado, e não o e-mail: e-mails inventados por
-- quem testa senhas não ficam legíveis no banco.
CREATE TABLE movia.tentativa_de_login (
    email_resumo  bytea       PRIMARY KEY,
    falhas        integer     NOT NULL DEFAULT 0 CHECK (falhas >= 0),
    bloqueado_ate timestamptz
);

REVOKE ALL ON movia.tentativa_de_login FROM ${papelApp};

CREATE FUNCTION movia.resumo_do_email(p_email text)
    RETURNS bytea
    LANGUAGE sql IMMUTABLE
AS $$ SELECT sha256(convert_to(lower(btrim(p_email)), 'UTF8')) $$;

-- Fim do bloqueio do e-mail, se ele ainda estiver bloqueado em p_agora; senão, nulo (RN-6).
CREATE FUNCTION movia.fim_do_bloqueio_de_login(p_email text, p_agora timestamptz)
    RETURNS timestamptz
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT t.bloqueado_ate
      FROM movia.tentativa_de_login t
     WHERE t.email_resumo = movia.resumo_do_email(p_email) AND t.bloqueado_ate > p_agora
$$;

-- Conta uma falha, de forma atômica (RN-13): a linha do e-mail fica travada até o fim da chamada.
-- - Bloqueio ainda valendo: não conta nem prolonga (RN-6); devolve o fim e bloqueou = false.
-- - Bloqueio vencido: a contagem recomeça do zero (RN-4).
-- - Falha que completa o limite: bloqueia até p_agora + p_prazo (RN-5) e devolve bloqueou = true.
CREATE FUNCTION movia.registrar_falha_de_login(p_email text, p_agora timestamptz, p_limite integer,
        p_prazo interval)
    RETURNS TABLE (fim_do_bloqueio timestamptz, bloqueou boolean)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_resumo bytea := movia.resumo_do_email(p_email);
    v_falhas integer;
    v_ate    timestamptz;
BEGIN
    -- Cria ou trava a linha numa só instrução: uma limpeza ou uma senha certa em paralelo não
    -- deixam a falha sem linha para contar.
    INSERT INTO movia.tentativa_de_login AS t (email_resumo) VALUES (v_resumo)
        ON CONFLICT (email_resumo) DO UPDATE SET falhas = t.falhas
        RETURNING t.falhas, t.bloqueado_ate INTO v_falhas, v_ate;

    IF v_ate > p_agora THEN
        RETURN QUERY SELECT v_ate, false;
        RETURN;
    END IF;
    IF v_ate IS NOT NULL THEN
        v_falhas := 0;
        v_ate := NULL;
    END IF;

    v_falhas := v_falhas + 1;
    IF v_falhas >= p_limite THEN
        v_falhas := 0;
        v_ate := p_agora + p_prazo;
    END IF;

    UPDATE movia.tentativa_de_login t
       SET falhas = v_falhas, bloqueado_ate = v_ate
     WHERE t.email_resumo = v_resumo;

    RETURN QUERY SELECT v_ate, v_ate IS NOT NULL;
END
$$;

-- Senha certa (RN-4 e RN-6): apaga as falhas, a menos que o e-mail já esteja bloqueado, e devolve
-- o fim do bloqueio nesse caso. Falhas em paralelo podem completar o limite enquanto a senha certa
-- é conferida: ela então não entra nem apaga o bloqueio.
CREATE FUNCTION movia.confirmar_senha_certa(p_email text, p_agora timestamptz)
    RETURNS timestamptz
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_resumo bytea := movia.resumo_do_email(p_email);
    v_ate    timestamptz;
BEGIN
    DELETE FROM movia.tentativa_de_login t
     WHERE t.email_resumo = v_resumo AND coalesce(t.bloqueado_ate <= p_agora, true);

    SELECT t.bloqueado_ate INTO v_ate
      FROM movia.tentativa_de_login t
     WHERE t.email_resumo = v_resumo AND t.bloqueado_ate > p_agora;
    RETURN v_ate;
END
$$;

-- Limpeza: bloqueios vencidos já não guardam falhas (a contagem recomeça do zero), então a linha
-- pode sair. Falhas pendentes, sem bloqueio, ficam (RN-4: não há janela de tempo).
CREATE FUNCTION movia.limpar_bloqueios_vencidos(p_agora timestamptz)
    RETURNS integer
    LANGUAGE sql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH apagadas AS (
        DELETE FROM movia.tentativa_de_login t WHERE t.bloqueado_ate <= p_agora RETURNING 1
    )
    SELECT count(*)::integer FROM apagadas
$$;

REVOKE ALL ON FUNCTION movia.resumo_do_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.fim_do_bloqueio_de_login(text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.registrar_falha_de_login(text, timestamptz, integer, interval) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.confirmar_senha_certa(text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.limpar_bloqueios_vencidos(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.fim_do_bloqueio_de_login(text, timestamptz) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.registrar_falha_de_login(text, timestamptz, integer, interval) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.confirmar_senha_certa(text, timestamptz) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.limpar_bloqueios_vencidos(timestamptz) TO ${papelApp};
