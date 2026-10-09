-- Janela de 24 horas, resumo do e-mail com segredo e encerramento do bloqueio de login
-- (demanda 021-b, ADR-023). A V12 (demanda 021) não muda; tudo o que muda está aqui.
--
-- O segredo (MOVIA_LOGIN_SEGREDO) fica só no servidor da aplicação. Cada função recebe o segredo
-- como parâmetro da chamada e o usa para calcular o resumo; o banco não o guarda em tabela, função
-- nem configuração, então uma cópia do banco não basta para descobrir quais e-mails erraram.
--
-- Reversão: não há volta automática. Para voltar à V12, apague as linhas, remova as funções e a
-- coluna criadas aqui e recrie as funções da V12 (V12__tentativas_de_login.sql).

-- RN-8: as linhas gravadas com o resumo sem segredo nunca mais seriam encontradas.
DELETE FROM movia.tentativa_de_login;

DROP FUNCTION movia.fim_do_bloqueio_de_login(text, timestamptz);
DROP FUNCTION movia.registrar_falha_de_login(text, timestamptz, integer, interval);
DROP FUNCTION movia.confirmar_senha_certa(text, timestamptz);
DROP FUNCTION movia.limpar_bloqueios_vencidos(timestamptz);
DROP FUNCTION movia.resumo_do_email(text);

-- Instante da última falha que contou (RN-1 e RN-4). Recusas durante um bloqueio não mexem nela.
ALTER TABLE movia.tentativa_de_login ADD COLUMN ultima_falha timestamptz NOT NULL;

-- Resumo do e-mail (RN-5 e RN-6): HMAC-SHA256, com o segredo, do e-mail normalizado nesta ordem:
-- forma NFKC, sem espaços nas pontas e em minúsculas pela tabela do Unicode (pg_c_utf8), que não
-- depende do idioma configurado no servidor. Fechada para a aplicação: só as funções abaixo a usam.
CREATE FUNCTION movia.resumo_do_email_com_segredo(p_email text, p_segredo text)
    RETURNS bytea
    LANGUAGE plpgsql IMMUTABLE
    SET search_path = movia, pg_temp
AS $$
BEGIN
    IF p_segredo IS NULL OR length(p_segredo) < 32 THEN
        RAISE EXCEPTION 'Segredo do login ausente ou com menos de 32 caracteres (MOVIA_LOGIN_SEGREDO).';
    END IF;
    IF p_email IS NULL THEN
        RAISE EXCEPTION 'E-mail ausente.';
    END IF;
    RETURN public.hmac(convert_to(lower(btrim(normalize(p_email, NFKC)) COLLATE pg_c_utf8), 'UTF8'),
                       convert_to(p_segredo, 'UTF8'), 'sha256');
END
$$;

-- Fim do bloqueio do e-mail, se ele ainda estiver bloqueado em p_agora; senão, nulo (021, RN-6).
CREATE FUNCTION movia.fim_do_bloqueio_de_login(p_email text, p_segredo text, p_agora timestamptz)
    RETURNS timestamptz
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT t.bloqueado_ate
      FROM movia.tentativa_de_login t
     WHERE t.email_resumo = movia.resumo_do_email_com_segredo(p_email, p_segredo)
       AND t.bloqueado_ate > p_agora
$$;

-- Conta uma falha, de forma atômica (021, RN-13): a linha do e-mail fica travada até o fim da chamada.
-- - Bloqueio ainda valendo: não conta, não prolonga e não renova a janela (021, RN-6; RN-1 e RN-2);
--   devolve o fim e bloqueou = false.
-- - Bloqueio vencido: a contagem recomeça do zero (021, RN-4).
-- - Última falha há mais que p_janela: a contagem recomeça do zero (RN-1). Exatamente p_janela
--   depois ainda conta como seguida.
-- - Falha que completa o limite: bloqueia até p_agora + p_prazo (021, RN-5) e devolve bloqueou = true.
CREATE FUNCTION movia.registrar_falha_de_login(p_email text, p_segredo text, p_agora timestamptz,
        p_limite integer, p_prazo interval, p_janela interval)
    RETURNS TABLE (fim_do_bloqueio timestamptz, bloqueou boolean)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_resumo bytea := movia.resumo_do_email_com_segredo(p_email, p_segredo);
    v_falhas integer;
    v_ate    timestamptz;
    v_ultima timestamptz;
BEGIN
    -- Cria ou trava a linha numa só instrução: uma limpeza ou uma senha certa em paralelo não
    -- deixam a falha sem linha para contar.
    INSERT INTO movia.tentativa_de_login AS t (email_resumo, ultima_falha) VALUES (v_resumo, p_agora)
        ON CONFLICT (email_resumo) DO UPDATE SET falhas = t.falhas
        RETURNING t.falhas, t.bloqueado_ate, t.ultima_falha INTO v_falhas, v_ate, v_ultima;

    IF v_ate > p_agora THEN
        RETURN QUERY SELECT v_ate, false;
        RETURN;
    END IF;
    IF v_ate IS NOT NULL OR p_agora - v_ultima > p_janela THEN
        v_falhas := 0;
        v_ate := NULL;
    END IF;

    v_falhas := v_falhas + 1;
    IF v_falhas >= p_limite THEN
        v_falhas := 0;
        v_ate := p_agora + p_prazo;
    END IF;

    UPDATE movia.tentativa_de_login t
       SET falhas = v_falhas, bloqueado_ate = v_ate, ultima_falha = p_agora
     WHERE t.email_resumo = v_resumo;

    RETURN QUERY SELECT v_ate, v_ate IS NOT NULL;
END
$$;

-- Senha certa (021, RN-4 e RN-6): apaga as falhas, a menos que o e-mail já esteja bloqueado, e
-- devolve o fim do bloqueio nesse caso. Falhas em paralelo podem completar o limite enquanto a senha
-- certa é conferida: ela então não entra nem apaga o bloqueio.
CREATE FUNCTION movia.confirmar_senha_certa(p_email text, p_segredo text, p_agora timestamptz)
    RETURNS timestamptz
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_resumo bytea := movia.resumo_do_email_com_segredo(p_email, p_segredo);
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

-- Encerra o bloqueio e zera as falhas de um e-mail (RN-10 e RN-11): depois dela, o e-mail fica como
-- se nunca tivesse errado. Mexe só naquele e-mail e devolve só se havia falhas ou bloqueio para ele.
-- É a mesma função para a aplicação (senha provisória, 009) e para o suporte (docs/suporte.md).
CREATE FUNCTION movia.encerrar_bloqueio_de_login(p_email text, p_segredo text)
    RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
BEGIN
    DELETE FROM movia.tentativa_de_login t
     WHERE t.email_resumo = movia.resumo_do_email_com_segredo(p_email, p_segredo);
    RETURN FOUND;
END
$$;

-- Limpeza periódica (RN-4): bloqueios vencidos (que já não guardam falhas) e linhas sem bloqueio cuja
-- última falha passou da janela. Nunca apaga um bloqueio vigente nem uma falha dentro da janela. O
-- efeito é o mesmo da RN-1, então a contagem não depende de a limpeza ter rodado.
CREATE FUNCTION movia.limpar_tentativas_de_login(p_agora timestamptz, p_janela interval)
    RETURNS integer
    LANGUAGE sql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH apagadas AS (
        DELETE FROM movia.tentativa_de_login t
         WHERE t.bloqueado_ate <= p_agora
            OR (t.bloqueado_ate IS NULL AND p_agora - t.ultima_falha > p_janela)
        RETURNING 1
    )
    SELECT count(*)::integer FROM apagadas
$$;

REVOKE ALL ON FUNCTION movia.resumo_do_email_com_segredo(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.fim_do_bloqueio_de_login(text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.registrar_falha_de_login(text, text, timestamptz, integer, interval, interval)
    FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.confirmar_senha_certa(text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.encerrar_bloqueio_de_login(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.limpar_tentativas_de_login(timestamptz, interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.fim_do_bloqueio_de_login(text, text, timestamptz) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.registrar_falha_de_login(text, text, timestamptz, integer, interval, interval)
    TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.confirmar_senha_certa(text, text, timestamptz) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.encerrar_bloqueio_de_login(text, text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.limpar_tentativas_de_login(timestamptz, interval) TO ${papelApp};
