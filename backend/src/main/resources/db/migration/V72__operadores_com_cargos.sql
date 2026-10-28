-- Operadores com cargos (demanda 051a). O cadastro de motoristas passa a guardar qualquer pessoa da operação
-- (mecânico, manobrista...), cada uma com um cargo. Os cargos são de cada cliente; Motorista e Mecânico vêm em
-- todo cliente, marcados como padrão, e não podem ser renomeados nem excluídos (RN-3). Excluir um cargo do
-- cliente só o marca como excluído: ele sai da lista e da escolha, e o nome continua no histórico (RN-4).
CREATE TABLE movia.cargo (
    id           uuid         PRIMARY KEY,
    empresa_id   uuid         NOT NULL REFERENCES movia.empresa (id),
    nome         varchar(40)  NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 40 AND nome = btrim(nome)),
    padrao       varchar(20)  CHECK (padrao IN ('motorista', 'mecanico')),
    excluido_em  timestamptz,
    versao       integer      NOT NULL DEFAULT 0,
    criado_em    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT cargo_empresa_uk UNIQUE (empresa_id, id),
    CONSTRAINT cargo_padrao_nao_exclui CHECK (padrao IS NULL OR excluido_em IS NULL)
);

-- Um cargo padrão de cada por empresa, e o nome único entre os cargos não excluídos, sem diferenciar
-- maiúsculas e acentos ("MECÂNICO" = "mecanico"). A aplicação confere antes, com a mensagem; o índice segura
-- dois cadastros ao mesmo tempo.
CREATE UNIQUE INDEX cargo_padrao_uk ON movia.cargo (empresa_id, padrao) WHERE padrao IS NOT NULL;
CREATE UNIQUE INDEX cargo_nome_uk ON movia.cargo (empresa_id,
    lower(translate(nome, 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
                          'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')))
    WHERE excluido_em IS NULL;

ALTER TABLE movia.cargo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.cargo FORCE ROW LEVEL SECURITY;
CREATE POLICY cargo_isolamento ON movia.cargo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Nada se apaga: excluir é marcar.
REVOKE DELETE ON movia.cargo FROM ${papelApp};

-- Cargos padrão de uma empresa. Idempotente. Define o contexto da empresa (RLS) e devolve o anterior ao sair,
-- para quem chama no meio de uma transação (o gatilho abaixo) continuar no contexto em que estava.
CREATE FUNCTION movia.criar_cargos_padrao(p_empresa uuid)
    RETURNS void
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
DECLARE
    v_antes text := current_setting('app.empresa_id', true);
BEGIN
    PERFORM set_config('app.empresa_id', p_empresa::text, true);
    INSERT INTO movia.cargo (id, empresa_id, nome, padrao)
    VALUES (gen_random_uuid(), p_empresa, 'Motorista', 'motorista'),
           (gen_random_uuid(), p_empresa, 'Mecânico', 'mecanico')
    ON CONFLICT DO NOTHING;
    PERFORM set_config('app.empresa_id', coalesce(v_antes, ''), true);
END
$$;

REVOKE ALL ON FUNCTION movia.criar_cargos_padrao(uuid) FROM PUBLIC;

-- Cliente novo (pela Plataforma, pelo seed ou pelos testes) já nasce com os cargos padrão (CA-10).
CREATE FUNCTION movia.cargos_padrao_da_empresa_nova()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    PERFORM movia.criar_cargos_padrao(NEW.id);
    RETURN NULL;
END
$$;

CREATE TRIGGER empresa_cargos_padrao AFTER INSERT ON movia.empresa
    FOR EACH ROW EXECUTE FUNCTION movia.cargos_padrao_da_empresa_nova();

-- Cargos para as empresas que já existem.
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM movia.criar_cargos_padrao(e.id);
    END LOOP;
END
$$;

-- O cargo de cada operador, sempre do próprio cliente (chave composta com a empresa, RN-10).
ALTER TABLE movia.motorista ADD COLUMN cargo_id uuid;

-- Todos os motoristas que já existem, ativos e desativados, ficam com o cargo Motorista (RN-9).
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', e.id::text, true);
        UPDATE movia.motorista m
           SET cargo_id = (SELECT c.id FROM movia.cargo c WHERE c.empresa_id = e.id AND c.padrao = 'motorista')
         WHERE m.empresa_id = e.id AND m.cargo_id IS NULL;
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;

-- Quem grava sem dizer o cargo (o seed, a importação da planilha, os testes antigos) grava um Motorista.
CREATE FUNCTION movia.cargo_motorista_por_padrao()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    IF NEW.cargo_id IS NULL THEN
        NEW.cargo_id := (SELECT c.id FROM movia.cargo c WHERE c.empresa_id = NEW.empresa_id AND c.padrao = 'motorista');
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER motorista_cargo_por_padrao BEFORE INSERT ON movia.motorista
    FOR EACH ROW EXECUTE FUNCTION movia.cargo_motorista_por_padrao();

ALTER TABLE movia.motorista
    ALTER COLUMN cargo_id SET NOT NULL,
    ADD CONSTRAINT motorista_cargo_fk FOREIGN KEY (empresa_id, cargo_id) REFERENCES movia.cargo (empresa_id, id);

CREATE INDEX motorista_cargo_idx ON movia.motorista (empresa_id, cargo_id);

-- CNH (número e categoria) só é obrigatória para o cargo Motorista; a aplicação confere (RN-6).
ALTER TABLE movia.motorista
    ALTER COLUMN cnh_numero DROP NOT NULL,
    ALTER COLUMN cnh_categoria DROP NOT NULL;

-- Para desfazer (só sem operadores fora do cargo Motorista e sem CNH vazia):
--   ALTER TABLE movia.motorista ALTER COLUMN cnh_numero SET NOT NULL, ALTER COLUMN cnh_categoria SET NOT NULL;
--   DROP TRIGGER motorista_cargo_por_padrao ON movia.motorista;
--   DROP FUNCTION movia.cargo_motorista_por_padrao();
--   ALTER TABLE movia.motorista DROP COLUMN cargo_id;
--   DROP TRIGGER empresa_cargos_padrao ON movia.empresa;
--   DROP FUNCTION movia.cargos_padrao_da_empresa_nova();
--   DROP FUNCTION movia.criar_cargos_padrao(uuid);
--   DROP TABLE movia.cargo;
