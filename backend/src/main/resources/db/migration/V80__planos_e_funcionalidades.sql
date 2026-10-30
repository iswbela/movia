-- Planos e funcionalidades (demanda 050e). Cada cliente (empresa) tem exatamente um plano; o plano libera
-- funcionalidades, e cada permissão do catálogo (050a) pertence a uma funcionalidade. O acesso efetivo de uma pessoa
-- é plano ∩ perfis, calculado pela aplicação a cada requisição.
--
-- As tabelas são da plataforma, sem empresa (como movia.usuario e movia.admin_do_sistema_registro): a aplicação só
-- as lê. Gravar passa pelas funções abaixo, que conferem de novo que o autor é um admin do sistema ativo e registram
-- quem, quando e antes → depois em movia.plataforma_registro. Preços e regras comerciais são só registrados: o Movia
-- não cobra nada.
--
-- Para desfazer:
--   DROP TRIGGER empresa_com_plano ON movia.empresa; DROP FUNCTION movia.empresa_com_plano();
--   DROP FUNCTION movia.definir_plano_da_empresa(uuid, uuid, uuid);
--   DROP FUNCTION movia.clientes_por_plano();
--   DROP FUNCTION movia.gravar_funcionalidade(text, text, text, integer, uuid, jsonb);
--   DROP FUNCTION movia.gravar_plano(uuid, text, numeric, integer, boolean, boolean, text, text[], integer, uuid, jsonb);
--   ALTER TABLE movia.empresa DROP COLUMN plano_id;
--   DROP TABLE movia.plataforma_registro, movia.plano_funcionalidade, movia.plano, movia.funcionalidade;

-- Catálogo de funcionalidades (RN-1): o código é do sistema (br.com.movia.empresas.Funcionalidade) e não muda; o
-- nome exibido e a descrição são o rótulo comercial, editável pelo admin Movia.
CREATE TABLE movia.funcionalidade (
    codigo    varchar(40)  PRIMARY KEY,
    nome      varchar(60)  NOT NULL CHECK (btrim(nome) <> ''),
    descricao varchar(200),
    ordem     integer      NOT NULL,
    versao    integer      NOT NULL DEFAULT 0
);

-- Plano (RN-5). Preço vazio = "Sob consulta". No máximo um plano principal. Nada se apaga: só fica inativo.
CREATE TABLE movia.plano (
    id                uuid          PRIMARY KEY,
    nome              varchar(40)   NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 2 AND 40),
    preco_por_onibus  numeric(14,2) CHECK (preco_por_onibus > 0),
    minimo_de_onibus  integer       CHECK (minimo_de_onibus BETWEEN 1 AND 999),
    principal         boolean       NOT NULL DEFAULT false,
    ativo             boolean       NOT NULL DEFAULT true,
    observacoes       varchar(1000),
    versao            integer       NOT NULL DEFAULT 0,
    criado_em         timestamptz   NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX plano_um_so_principal ON movia.plano (principal) WHERE principal;
CREATE UNIQUE INDEX plano_nome_unico ON movia.plano (lower(btrim(nome)));

CREATE TABLE movia.plano_funcionalidade (
    plano_id       uuid        NOT NULL REFERENCES movia.plano (id),
    funcionalidade varchar(40) NOT NULL REFERENCES movia.funcionalidade (codigo),
    PRIMARY KEY (plano_id, funcionalidade)
);

-- Registro da plataforma (RN-17): criar e editar plano e editar funcionalidade, com quem, quando e antes → depois.
CREATE TABLE movia.plataforma_registro (
    id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    entidade    varchar(40)  NOT NULL CHECK (entidade IN ('plano', 'funcionalidade')),
    registro    varchar(60)  NOT NULL,
    operacao    varchar(20)  NOT NULL CHECK (operacao IN ('criacao', 'alteracao')),
    alteracoes  jsonb        NOT NULL DEFAULT '[]',
    autor_id    uuid         NOT NULL REFERENCES movia.usuario (id),
    autor_nome  varchar(120) NOT NULL,
    ocorrido_em timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX plataforma_registro_idx ON movia.plataforma_registro (entidade, registro, ocorrido_em DESC);

-- A aplicação lê o catálogo e os planos a cada requisição (plano ∩ perfis); gravar, só pelas funções.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON movia.funcionalidade, movia.plano, movia.plano_funcionalidade
    FROM ${papelApp};
REVOKE ALL ON movia.plataforma_registro FROM ${papelApp};

-- Carga do catálogo, na ordem da tela (nomes da RN-9).
INSERT INTO movia.funcionalidade (codigo, nome, descricao, ordem) VALUES
    ('inicio', 'Início', 'O que precisa de atenção hoje. Faz parte de todo plano.', 1),
    ('onibus', 'Ônibus', 'Cadastro dos ônibus, documentos, problemas e consertos.', 2),
    ('operadores', 'Operadores e documentos', 'Cadastro dos motoristas e demais operadores, documentos e ausências.', 3),
    ('alertas_e_pendencias', 'Alertas e pendências', 'Alertas de prazos, avisos de problema e o que fazer com eles.', 4),
    ('escala', 'Escala', 'Escala do dia, conflitos, trocas e envio das alterações.', 5),
    ('viagens', 'Viagens', 'Viagens do dia e o que rodou de fato.', 6),
    ('ocorrencias', 'Ocorrências', 'Ocorrências da operação.', 7),
    ('resumo_diario', 'Resumo diário', 'Resumo do dia por e-mail e link para o WhatsApp.', 8),
    ('importacao_de_planilha', 'Importação de planilha', 'Importar a planilha de ônibus e de motoristas.', 9),
    ('clientes_e_contratos', 'Clientes, contratos e linhas', 'Clientes, contratos, linhas, pontos, escala padrão e passageiros.', 10),
    ('medicao', 'Medição com glosas', 'Medição mensal pelas regras do contrato, com glosas, envio e aprovação.', 11),
    ('relatorios', 'Relatórios ao cliente', 'Relatórios do mês por cliente.', 12),
    ('manutencao', 'Manutenção', 'Ordens de serviço e plano preventivo.', 13),
    ('mapa', 'Mapa', 'Linhas, pontos e veículos em viagem.', 14),
    ('financeiro', 'Financeiro', 'Visão do mês, contas a pagar e a receber e caixa.', 15),
    ('rentabilidade', 'Rentabilidade', 'Rentabilidade por contrato.', 16),
    ('fadiga', 'Fadiga', 'Eventos de fadiga dos motoristas e descanso.', 17),
    ('ponto', 'Ponto', 'Ponto dos motoristas, espelho, ajustes e fechamento do mês.', 18);

-- Carga dos planos (RN-9). Ids fixos: o seed local usa o do Completo.
INSERT INTO movia.plano (id, nome, preco_por_onibus, minimo_de_onibus, principal, observacoes) VALUES
    ('5a0e0050-0e00-4e50-8000-000000000001', 'Essencial', 25.00, 10, false,
     'Usuários ilimitados. Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses. Anual: 2 meses grátis. Sem cobrança automática.'),
    ('5a0e0050-0e00-4e50-8000-000000000002', 'Profissional', 45.00, 10, true,
     'Usuários ilimitados. Ponto e Fadiga como adicional, cobrado por motorista (ainda sem cobrança). Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses. Anual: 2 meses grátis. Sem cobrança automática.'),
    ('5a0e0050-0e00-4e50-8000-000000000003', 'Completo', 65.00, 10, false,
     'Usuários ilimitados. Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses. Anual: 2 meses grátis. Sem cobrança automática.'),
    ('5a0e0050-0e00-4e50-8000-000000000004', 'Grupo', NULL, NULL, false,
     'Vários CNPJs; depende de visão consolidada que ainda não existe. Só cadastro. Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses. Anual: 2 meses grátis. Sem cobrança automática.');

-- Essencial: Início a Clientes, contratos e linhas (RN-10); Profissional: + medição, relatórios, manutenção e mapa;
-- Completo e Grupo: todas.
INSERT INTO movia.plano_funcionalidade (plano_id, funcionalidade)
SELECT '5a0e0050-0e00-4e50-8000-000000000001'::uuid, f.codigo FROM movia.funcionalidade f WHERE f.ordem <= 10
UNION ALL
SELECT '5a0e0050-0e00-4e50-8000-000000000002'::uuid, f.codigo FROM movia.funcionalidade f WHERE f.ordem <= 14
UNION ALL
SELECT '5a0e0050-0e00-4e50-8000-000000000003'::uuid, f.codigo FROM movia.funcionalidade f
UNION ALL
SELECT '5a0e0050-0e00-4e50-8000-000000000004'::uuid, f.codigo FROM movia.funcionalidade f;

-- Todo cliente tem exatamente um plano (RN-8). Os que já existem começam no Completo (RN-11), empresa por empresa,
-- no contexto de cada uma (o RLS da empresa continua valendo).
ALTER TABLE movia.empresa ADD COLUMN plano_id uuid REFERENCES movia.plano (id);

DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', e.id::text, true);
        UPDATE movia.empresa SET plano_id = '5a0e0050-0e00-4e50-8000-000000000003' WHERE id = e.id;
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;

ALTER TABLE movia.empresa ALTER COLUMN plano_id SET NOT NULL;
CREATE INDEX empresa_plano_idx ON movia.empresa (plano_id);

-- Empresa criada sem plano (pelo primeiro acesso, pelo seed ou direto no banco) nasce no plano principal (RN-8);
-- sem principal ativo, no primeiro plano ativo.
CREATE FUNCTION movia.empresa_com_plano()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    IF NEW.plano_id IS NULL THEN
        SELECT p.id INTO NEW.plano_id FROM movia.plano p WHERE p.ativo ORDER BY p.principal DESC, p.criado_em, p.nome
         LIMIT 1;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER empresa_com_plano
    BEFORE INSERT ON movia.empresa
    FOR EACH ROW EXECUTE FUNCTION movia.empresa_com_plano();

-- Quantos clientes (ativos e inativos) estão em cada plano (RN-4). Só os números: nenhum dado de empresa sai daqui.
CREATE FUNCTION movia.clientes_por_plano()
    RETURNS TABLE (plano_id uuid, clientes bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT e.plano_id, count(*) FROM movia.empresa e GROUP BY e.plano_id $$;

-- Cria (p_versao nulo) ou altera um plano. Só um admin do sistema ativo grava; a trava serializa as gravações, para
-- que "marcar um principal desmarca o outro" nunca deixe dois. Devolve false se a versão mudou (nada é gravado).
CREATE FUNCTION movia.gravar_plano(p_id uuid, p_nome text, p_preco numeric, p_minimo integer, p_principal boolean,
                                   p_ativo boolean, p_observacoes text, p_funcionalidades text[], p_versao integer,
                                   p_autor uuid, p_alteracoes jsonb)
    RETURNS boolean
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_autor varchar;
    o record;
BEGIN
    SELECT u.nome INTO v_autor FROM movia.usuario u WHERE u.id = p_autor AND u.ativo AND u.admin_sistema;
    IF v_autor IS NULL THEN
        RAISE EXCEPTION 'Só o admin do sistema grava planos' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('movia.planos'));
    IF p_versao IS NOT NULL AND NOT EXISTS (SELECT 1 FROM movia.plano p WHERE p.id = p_id AND p.versao = p_versao) THEN
        RETURN false;
    END IF;
    IF p_principal THEN
        FOR o IN SELECT p.id FROM movia.plano p WHERE p.principal AND p.id <> p_id LOOP
            UPDATE movia.plano SET principal = false, versao = versao + 1 WHERE id = o.id;
            INSERT INTO movia.plataforma_registro (entidade, registro, operacao, alteracoes, autor_id, autor_nome)
            VALUES ('plano', o.id::text, 'alteracao',
                    '[{"campo": "principal", "antes": "sim", "depois": "não"}]'::jsonb, p_autor, v_autor);
        END LOOP;
    END IF;
    IF p_versao IS NULL THEN
        INSERT INTO movia.plano (id, nome, preco_por_onibus, minimo_de_onibus, principal, ativo, observacoes)
        VALUES (p_id, btrim(p_nome), p_preco, p_minimo, p_principal, p_ativo, p_observacoes);
    ELSE
        UPDATE movia.plano
           SET nome = btrim(p_nome), preco_por_onibus = p_preco, minimo_de_onibus = p_minimo,
               principal = p_principal, ativo = p_ativo, observacoes = p_observacoes, versao = versao + 1
         WHERE id = p_id;
        DELETE FROM movia.plano_funcionalidade WHERE plano_id = p_id;
    END IF;
    -- Início faz parte de todo plano (RN-1).
    INSERT INTO movia.plano_funcionalidade (plano_id, funcionalidade)
    SELECT DISTINCT p_id, f FROM unnest(p_funcionalidades || ARRAY['inicio']) AS f;
    INSERT INTO movia.plataforma_registro (entidade, registro, operacao, alteracoes, autor_id, autor_nome)
    VALUES ('plano', p_id::text, CASE WHEN p_versao IS NULL THEN 'criacao' ELSE 'alteracao' END,
            coalesce(p_alteracoes, '[]'::jsonb), p_autor, v_autor);
    RETURN true;
END
$$;

-- Muda o nome exibido e a descrição de uma funcionalidade (RN-1). O código e as permissões não mudam.
CREATE FUNCTION movia.gravar_funcionalidade(p_codigo text, p_nome text, p_descricao text, p_versao integer,
                                            p_autor uuid, p_alteracoes jsonb)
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
        RAISE EXCEPTION 'Só o admin do sistema grava funcionalidades' USING ERRCODE = '42501';
    END IF;
    UPDATE movia.funcionalidade
       SET nome = btrim(p_nome), descricao = p_descricao, versao = versao + 1
     WHERE codigo = p_codigo AND versao = p_versao;
    GET DIAGNOSTICS v_mudou = ROW_COUNT;
    IF v_mudou = 0 THEN
        RETURN false;
    END IF;
    INSERT INTO movia.plataforma_registro (entidade, registro, operacao, alteracoes, autor_id, autor_nome)
    VALUES ('funcionalidade', p_codigo, 'alteracao', coalesce(p_alteracoes, '[]'::jsonb), p_autor, v_autor);
    RETURN true;
END
$$;

-- Muda o plano da empresa do contexto (RN-12). Só um admin do sistema ativo; o plano novo precisa estar ativo (RN-5).
-- Devolve se mudou (já estava nele: nada é gravado). Nada mais muda: perfis, vínculos e dados ficam como estão.
CREATE FUNCTION movia.definir_plano_da_empresa(p_id uuid, p_plano uuid, p_autor uuid)
    RETURNS boolean
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_mudou integer;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM movia.usuario u WHERE u.id = p_autor AND u.ativo AND u.admin_sistema) THEN
        RAISE EXCEPTION 'Só o admin do sistema muda o plano do cliente' USING ERRCODE = '42501';
    END IF;
    IF movia.empresa_atual() IS DISTINCT FROM p_id THEN
        RAISE EXCEPTION 'A empresa precisa estar no contexto da transação' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM movia.plano p WHERE p.id = p_plano AND p.ativo)
       AND NOT EXISTS (SELECT 1 FROM movia.empresa e WHERE e.id = p_id AND e.plano_id = p_plano) THEN
        RAISE EXCEPTION 'plano_inativo' USING ERRCODE = 'P0001';
    END IF;
    UPDATE movia.empresa e SET plano_id = p_plano WHERE e.id = p_id AND e.plano_id <> p_plano;
    GET DIAGNOSTICS v_mudou = ROW_COUNT;
    RETURN v_mudou > 0;
END
$$;

REVOKE ALL ON FUNCTION movia.clientes_por_plano() FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.gravar_plano(uuid, text, numeric, integer, boolean, boolean, text, text[], integer, uuid, jsonb)
    FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.gravar_funcionalidade(text, text, text, integer, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.definir_plano_da_empresa(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.clientes_por_plano() TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.gravar_plano(uuid, text, numeric, integer, boolean, boolean, text, text[], integer, uuid, jsonb)
    TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.gravar_funcionalidade(text, text, text, integer, uuid, jsonb) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.definir_plano_da_empresa(uuid, uuid, uuid) TO ${papelApp};
