-- Permissões no lugar dos perfis fixos (demanda 050a, ADR-047).
--
-- O catálogo de permissões é do código (br.com.movia.empresas.Permissao): aqui só ficam os perfis de cada empresa,
-- as permissões que cada perfil guarda e os perfis de cada vínculo. O perfil Administrador não guarda lista: tem
-- todas as permissões do catálogo, calculadas pela aplicação. As três tabelas são de negócio: empresa_id, RLS
-- forçado, política pela empresa do contexto e índice começando por empresa_id.
--
-- Para desfazer (com os dados de antes, um perfil por vínculo):
--   ALTER TABLE movia.vinculo ADD COLUMN perfil varchar(20);
--   UPDATE movia.vinculo v SET perfil = (SELECT p.codigo FROM movia.vinculo_perfil vp JOIN movia.perfil p
--          ON p.id = vp.perfil_id WHERE vp.vinculo_id = v.id ORDER BY p.ordem LIMIT 1)  -- empresa por empresa (RLS)
--   ALTER TABLE movia.vinculo ALTER COLUMN perfil SET NOT NULL, ADD CHECK (perfil IN (...os 7 códigos...));
--   recriar movia.empresas_do_usuario (V8), movia.pessoas_da_empresa (V40) e movia.equipe_da_empresa (V45);
--   ALTER TABLE movia.resumo_fotografia RENAME COLUMN chave TO perfil (e o tipo varchar(20), depois de apagar as
--   fotografias com chave longa);
--   DROP TRIGGER empresa_perfis_padrao ON movia.empresa; DROP TRIGGER vinculo_com_perfil ON movia.vinculo;
--   DROP TRIGGER vinculo_perfil_sem_zerar ON movia.vinculo_perfil; DROP FUNCTION movia.vinculo_tem_perfil();
--   DROP FUNCTION movia.empresa_perfis_padrao(); DROP FUNCTION movia.criar_perfis_padrao(uuid, text);
--   DROP TABLE movia.vinculo_perfil, movia.perfil_permissao, movia.perfil;
--   ALTER TABLE movia.vinculo DROP CONSTRAINT vinculo_empresa_id_uk.

-- Perfil de uma empresa (RN-4). O código não muda: o "Para" dos avisos usa "manutencao" e "trafego" (016b).
CREATE TABLE movia.perfil (
    id            uuid         PRIMARY KEY,
    empresa_id    uuid         NOT NULL REFERENCES movia.empresa (id),
    codigo        varchar(40)  NOT NULL,
    nome          varchar(40)  NOT NULL,
    descricao     varchar(200),
    ordem         integer      NOT NULL,
    -- Perfil padrão, entregue com o sistema (050b não deixa renomear nem excluir).
    padrao        boolean      NOT NULL DEFAULT false,
    -- Administrador: todas as permissões do catálogo, sem lista própria (RN-6).
    administrador boolean      NOT NULL DEFAULT false,
    -- Motorista e Cliente (fase 2) não entram na gestão.
    acessa_gestao boolean      NOT NULL DEFAULT true,
    versao        integer      NOT NULL DEFAULT 0,
    criado_em     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT perfil_codigo_uk UNIQUE (empresa_id, codigo),
    CONSTRAINT perfil_empresa_id_uk UNIQUE (empresa_id, id)
);

ALTER TABLE movia.perfil ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.perfil FORCE ROW LEVEL SECURITY;
CREATE POLICY perfil_isolamento ON movia.perfil
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
-- Leitura sem filtro só para o dono, que roda as funções privilegiadas (como no vínculo, V2).
CREATE POLICY perfil_leitura_privilegiada ON movia.perfil
    FOR SELECT TO CURRENT_USER
    USING (true);

-- As permissões que um perfil guarda: códigos do catálogo do sistema (RN-1).
CREATE TABLE movia.perfil_permissao (
    empresa_id uuid        NOT NULL,
    perfil_id  uuid        NOT NULL,
    permissao  varchar(60) NOT NULL CHECK (permissao ~ '^[a-z][a-z_]*$'),
    PRIMARY KEY (empresa_id, perfil_id, permissao),
    FOREIGN KEY (empresa_id, perfil_id) REFERENCES movia.perfil (empresa_id, id) ON DELETE CASCADE
);

ALTER TABLE movia.perfil_permissao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.perfil_permissao FORCE ROW LEVEL SECURITY;
CREATE POLICY perfil_permissao_isolamento ON movia.perfil_permissao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
CREATE POLICY perfil_permissao_leitura_privilegiada ON movia.perfil_permissao
    FOR SELECT TO CURRENT_USER
    USING (true);

-- Os perfis de um vínculo (RN-5): um ou mais, nunca zero.
ALTER TABLE movia.vinculo ADD CONSTRAINT vinculo_empresa_id_uk UNIQUE (empresa_id, id);

CREATE TABLE movia.vinculo_perfil (
    empresa_id uuid NOT NULL,
    vinculo_id uuid NOT NULL,
    perfil_id  uuid NOT NULL,
    PRIMARY KEY (empresa_id, vinculo_id, perfil_id),
    FOREIGN KEY (empresa_id, vinculo_id) REFERENCES movia.vinculo (empresa_id, id) ON DELETE CASCADE,
    FOREIGN KEY (empresa_id, perfil_id) REFERENCES movia.perfil (empresa_id, id)
);

CREATE INDEX vinculo_perfil_perfil_idx ON movia.vinculo_perfil (empresa_id, perfil_id);

ALTER TABLE movia.vinculo_perfil ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.vinculo_perfil FORCE ROW LEVEL SECURITY;
CREATE POLICY vinculo_perfil_isolamento ON movia.vinculo_perfil
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
CREATE POLICY vinculo_perfil_leitura_privilegiada ON movia.vinculo_perfil
    FOR SELECT TO CURRENT_USER
    USING (true);

-- Nunca zero perfis (CA-6): conferido no fim da transação, para o vínculo e os perfis dele entrarem juntos. Roda
-- com o dono, que lê os vínculos de todas as empresas, para conferir mesmo se o contexto mudou na transação.
CREATE FUNCTION movia.vinculo_tem_perfil()
    RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_vinculo uuid;
BEGIN
    IF TG_TABLE_NAME = 'vinculo' THEN
        v_vinculo := NEW.id;
    ELSE
        v_vinculo := OLD.vinculo_id;
    END IF;
    IF EXISTS (SELECT 1 FROM movia.vinculo v WHERE v.id = v_vinculo)
       AND NOT EXISTS (SELECT 1 FROM movia.vinculo_perfil vp WHERE vp.vinculo_id = v_vinculo) THEN
        RAISE EXCEPTION 'O acesso precisa de pelo menos um perfil' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER vinculo_com_perfil
    AFTER INSERT ON movia.vinculo
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION movia.vinculo_tem_perfil();

CREATE CONSTRAINT TRIGGER vinculo_perfil_sem_zerar
    AFTER DELETE OR UPDATE ON movia.vinculo_perfil
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION movia.vinculo_tem_perfil();

-- Os perfis padrão de uma empresa (RN-4), com as permissões que reproduzem o acesso de antes da 050a (RN-1, RN-2 e
-- a matriz do CA-1). Idempotente: só cria o que falta. Precisa do contexto da empresa (RLS). A criação entra no
-- histórico da empresa com o autor "Sistema" e a tarefa dada (RN-13).
CREATE FUNCTION movia.criar_perfis_padrao(p_empresa uuid, p_tarefa text)
    RETURNS void
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
DECLARE
    r    record;
    v_id uuid;
BEGIN
    FOR r IN
        SELECT *
          FROM (VALUES
            ('administrador', 'Administrador', 1, true, true, ARRAY[]::text[]),
            ('diretor', 'Diretor', 2, false, true, ARRAY[
                'acessar_onibus', 'acessar_operadores', 'registrar_ausencias', 'mostrar_dados_sensiveis',
                'acessar_alertas', 'reportar_problema', 'tratar_avisos', 'conferir_prazos', 'acessar_escala',
                'alterar_escala', 'acessar_viagens', 'alterar_viagens', 'excluir_viagens_realizadas',
                'acessar_ocorrencias', 'receber_resumo_diario', 'acessar_clientes', 'editar_contratos', 'editar_linhas',
                'acessar_medicoes', 'conduzir_medicoes', 'acessar_relatorios', 'acessar_manutencao', 'gerar_os',
                'acessar_mapa', 'acessar_financeiro', 'lancar_contas', 'acessar_rentabilidade', 'acessar_fadiga',
                'tratar_fadiga', 'acessar_ponto']),
            ('administrativo', 'Administrativo', 3, false, true, ARRAY[
                'acessar_onibus', 'acessar_operadores', 'mostrar_dados_sensiveis', 'acessar_alertas',
                'reportar_problema', 'tratar_avisos', 'acessar_escala', 'acessar_viagens', 'acessar_ocorrencias',
                'receber_resumo_diario', 'acessar_clientes', 'editar_contratos', 'acessar_medicoes',
                'conduzir_medicoes', 'acessar_relatorios', 'acessar_manutencao', 'acessar_mapa', 'acessar_financeiro',
                'lancar_contas', 'acessar_rentabilidade', 'acessar_fadiga', 'acessar_ponto', 'ajustar_ponto',
                'fechar_mes_do_ponto']),
            ('trafego', 'Tráfego', 4, false, true, ARRAY[
                'acessar_onibus', 'acessar_operadores', 'registrar_ausencias', 'mostrar_dados_sensiveis',
                'acessar_alertas', 'reportar_problema', 'tratar_avisos', 'acessar_escala', 'alterar_escala',
                'acessar_viagens', 'alterar_viagens', 'acessar_ocorrencias', 'receber_resumo_diario',
                'acessar_clientes', 'editar_linhas', 'acessar_relatorios', 'acessar_manutencao', 'acessar_mapa',
                'acessar_fadiga', 'tratar_fadiga']),
            ('manutencao', 'Manutenção', 5, false, true, ARRAY[
                'acessar_onibus', 'mostrar_dados_sensiveis', 'acessar_alertas', 'reportar_problema', 'tratar_avisos',
                'acessar_ocorrencias', 'receber_resumo_diario', 'acessar_manutencao', 'gerar_os']),
            ('motorista', 'Motorista', 6, false, false, ARRAY[]::text[]),
            ('cliente', 'Cliente', 7, false, false, ARRAY[]::text[])
          ) AS t (codigo, nome, ordem, administrador, gestao, permissoes)
    LOOP
        CONTINUE WHEN EXISTS (SELECT 1 FROM movia.perfil p WHERE p.empresa_id = p_empresa AND p.codigo = r.codigo);
        v_id := gen_random_uuid();
        INSERT INTO movia.perfil (id, empresa_id, codigo, nome, ordem, padrao, administrador, acessa_gestao)
        VALUES (v_id, p_empresa, r.codigo, r.nome, r.ordem, true, r.administrador, r.gestao);
        INSERT INTO movia.perfil_permissao (empresa_id, perfil_id, permissao)
        SELECT p_empresa, v_id, unnest(r.permissoes);
        INSERT INTO movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
                                     operacao, alteracoes, detalhe)
        VALUES (gen_random_uuid(), p_empresa, now(), 'sistema', 'Sistema', 'perfil', v_id, 'criacao',
                jsonb_build_array(
                    jsonb_build_object('campo', 'nome', 'antes', NULL, 'depois', r.nome, 'sensivel', false),
                    jsonb_build_object('campo', 'permissoes', 'antes', NULL, 'depois',
                                       CASE WHEN r.administrador THEN 'todas' ELSE array_to_string(r.permissoes, ', ') END,
                                       'sensivel', false)),
                jsonb_build_object('tarefa', p_tarefa, 'perfil', r.codigo));
    END LOOP;
END
$$;

REVOKE ALL ON FUNCTION movia.criar_perfis_padrao(uuid, text) FROM PUBLIC;

-- Todo cliente nasce com os perfis padrão (RN-4, CA-9): pela tela da plataforma (V64), pelo seed ou direto no banco.
-- A inserção da empresa já exige o contexto dela (RLS da empresa, V1), que vale para os perfis também.
CREATE FUNCTION movia.empresa_perfis_padrao()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    PERFORM movia.criar_perfis_padrao(NEW.id, 'perfis padrão do cliente novo');
    RETURN NULL;
END
$$;

CREATE TRIGGER empresa_perfis_padrao
    AFTER INSERT ON movia.empresa
    FOR EACH ROW EXECUTE FUNCTION movia.empresa_perfis_padrao();

-- Migração sem perda (RN-8): em cada empresa, os perfis padrão e, em cada vínculo (ativo ou desativado), o perfil
-- padrão do mesmo código que ele tinha. Cada vínculo migrado entra no histórico da empresa (RN-13).
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', e.id::text, true);
        PERFORM movia.criar_perfis_padrao(e.id, 'migração 050a');
        INSERT INTO movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
        SELECT v.empresa_id, v.id, p.id
          FROM movia.vinculo v
          JOIN movia.perfil p ON p.empresa_id = v.empresa_id AND p.codigo = v.perfil
         WHERE v.empresa_id = e.id;
        INSERT INTO movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
                                     operacao, alteracoes, detalhe)
        SELECT gen_random_uuid(), v.empresa_id, now(), 'sistema', 'Sistema', 'usuario', v.usuario_id, 'alteracao',
               '[]'::jsonb,
               jsonb_build_object('tarefa', 'migração 050a', 'evento', 'migrou o perfil para as permissões',
                                  'perfil', v.perfil)
          FROM movia.vinculo v
         WHERE v.empresa_id = e.id;
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;

-- O perfil sai do vínculo: os perfis ficam em movia.vinculo_perfil.
ALTER TABLE movia.vinculo DROP COLUMN perfil;

-- Empresas que o usuário pode escolher: as de vínculo ativo, ou todas as ativas para o admin do sistema (V8). Os
-- perfis de cada uma são lidos pela aplicação, já no contexto da empresa escolhida.
DROP FUNCTION movia.empresas_do_usuario(uuid);

CREATE FUNCTION movia.empresas_do_usuario(p_usuario uuid)
    RETURNS TABLE (id uuid, codigo varchar, nome varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    WITH admin AS (
        SELECT EXISTS (SELECT 1 FROM movia.usuario u WHERE u.id = p_usuario AND u.ativo AND u.admin_sistema) AS sim
    )
    SELECT e.id, e.codigo, e.nome
      FROM movia.empresa e, admin
     WHERE admin.sim AND e.ativa
    UNION ALL
    SELECT e.id, e.codigo, e.nome
      FROM movia.vinculo v
      JOIN movia.empresa e ON e.id = v.empresa_id, admin
     WHERE NOT admin.sim AND v.usuario_id = p_usuario AND v.ativo AND e.ativa
     ORDER BY nome
$$;

REVOKE ALL ON FUNCTION movia.empresas_do_usuario(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.empresas_do_usuario(uuid) TO ${papelApp};

-- Lista de usuários (V40) com os perfis do vínculo: códigos separados por vírgula, na ordem dos perfis.
DROP FUNCTION movia.pessoas_da_empresa();

CREATE FUNCTION movia.pessoas_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, email varchar, perfis varchar, senha_provisoria boolean,
                   so_pelo_suporte boolean, vinculo_ativo boolean, desativado_em timestamptz,
                   conta_ativa boolean, versao_da_conta integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, u.email,
           (SELECT string_agg(p.codigo, ',' ORDER BY p.ordem, p.nome)
              FROM movia.vinculo_perfil vp
              JOIN movia.perfil p ON p.id = vp.perfil_id
             WHERE vp.vinculo_id = v.id)::varchar,
           u.senha_provisoria,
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

REVOKE ALL ON FUNCTION movia.pessoas_da_empresa() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.pessoas_da_empresa() TO ${papelApp};

-- Quem pode ser responsável por um aviso (V45), com os perfis do vínculo.
DROP FUNCTION movia.equipe_da_empresa();

CREATE FUNCTION movia.equipe_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, perfis varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome,
           (SELECT string_agg(p.codigo, ',' ORDER BY p.ordem, p.nome)
              FROM movia.vinculo_perfil vp
              JOIN movia.perfil p ON p.id = vp.perfil_id
             WHERE vp.vinculo_id = v.id)::varchar
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND v.ativo AND u.ativo AND NOT u.admin_sistema
     ORDER BY u.nome
$$;

REVOKE ALL ON FUNCTION movia.equipe_da_empresa() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.equipe_da_empresa() TO ${papelApp};

-- A fotografia do resumo diário passa a ser por conjunto de permissões (RN-10): quem tem as mesmas permissões vê o
-- mesmo Início. As fotografias de antes ficam com o código do perfil na chave e expiram no fim do dia delas.
ALTER TABLE movia.resumo_fotografia RENAME COLUMN perfil TO chave;
ALTER TABLE movia.resumo_fotografia ALTER COLUMN chave TYPE text;

-- As sessões abertas guardavam o perfil fixo: terminam, e a próxima entrada já lê os perfis novos.
DELETE FROM movia.spring_session;
