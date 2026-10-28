-- Perfis pela tela e vários perfis por usuário (demanda 050b).
--
-- Para desfazer:
--   DROP FUNCTION movia.uso_dos_perfis();
--   CREATE OR REPLACE FUNCTION movia.empresa_perfis_padrao() com o corpo da V74 (só criar_perfis_padrao).

-- Quantos vínculos têm cada perfil, somando todos os clientes (RN-3: os ativos na coluna Usuários; RN-6: qualquer
-- vínculo, ativo ou desativado, impede excluir). Só os números, pelo código do perfil, sem dizer quem nem onde.
CREATE FUNCTION movia.uso_dos_perfis()
    RETURNS TABLE (codigo varchar, ativos bigint, todos bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT p.codigo, count(v.id) FILTER (WHERE v.ativo), count(v.id)
      FROM movia.perfil p
      LEFT JOIN movia.vinculo_perfil vp ON vp.perfil_id = p.id
      LEFT JOIN movia.vinculo v ON v.id = vp.vinculo_id
     GROUP BY p.codigo
$$;

REVOKE ALL ON FUNCTION movia.uso_dos_perfis() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.uso_dos_perfis() TO ${papelApp};

-- O cliente novo nasce com o conjunto de perfis vigente (RN-2): a cópia dos perfis de um cliente que já tem, com
-- as permissões de cada um; sem nenhum cliente com perfis, os padrão da V74. Roda com o dono, que lê os perfis de
-- todos os clientes; grava só no cliente novo, que é o do contexto (RLS da empresa).
CREATE OR REPLACE FUNCTION movia.empresa_perfis_padrao()
    RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_modelo uuid;
BEGIN
    SELECT p.empresa_id INTO v_modelo
      FROM movia.perfil p
     WHERE p.empresa_id <> NEW.id
     ORDER BY p.criado_em, p.empresa_id
     LIMIT 1;
    IF v_modelo IS NULL THEN
        PERFORM movia.criar_perfis_padrao(NEW.id, 'perfis padrão do cliente novo');
        RETURN NULL;
    END IF;
    INSERT INTO movia.perfil (id, empresa_id, codigo, nome, descricao, ordem, padrao, administrador, acessa_gestao,
                              versao)
    SELECT gen_random_uuid(), NEW.id, m.codigo, m.nome, m.descricao, m.ordem, m.padrao, m.administrador,
           m.acessa_gestao, m.versao
      FROM movia.perfil m
     WHERE m.empresa_id = v_modelo;
    INSERT INTO movia.perfil_permissao (empresa_id, perfil_id, permissao)
    SELECT NEW.id, novo.id, pp.permissao
      FROM movia.perfil_permissao pp
      JOIN movia.perfil m ON m.id = pp.perfil_id
      JOIN movia.perfil novo ON novo.empresa_id = NEW.id AND novo.codigo = m.codigo
     WHERE m.empresa_id = v_modelo;
    INSERT INTO movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
                                 operacao, alteracoes, detalhe)
    SELECT gen_random_uuid(), NEW.id, now(), 'sistema', 'Sistema', 'perfil', novo.id, 'criacao',
           jsonb_build_array(
               jsonb_build_object('campo', 'nome', 'antes', NULL, 'depois', novo.nome, 'sensivel', false),
               jsonb_build_object('campo', 'permissoes', 'antes', NULL, 'depois',
                                  CASE WHEN novo.administrador THEN 'todas'
                                       ELSE (SELECT string_agg(pp.permissao, ', ' ORDER BY pp.permissao)
                                               FROM movia.perfil_permissao pp WHERE pp.perfil_id = novo.id) END,
                                  'sensivel', false)),
           jsonb_build_object('tarefa', 'perfis do cliente novo', 'perfil', novo.codigo)
      FROM movia.perfil novo
     WHERE novo.empresa_id = NEW.id;
    RETURN NULL;
END
$$;
