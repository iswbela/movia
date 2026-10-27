-- Cadastrar e editar clientes e contratos, encerrar contrato e desativar cliente (demanda 014c, RN-18).
-- Nada se apaga: o cliente é desativado com motivo e o contrato é encerrado numa data com motivo. As colunas
-- da V18 continuam (o texto dos dias, os valores mensais por tipo e o tipo exigido em texto), porque a escala,
-- a medição e o financeiro ainda as leem; a aplicação grava as duas formas juntas.

-- Cliente: desativação (data e motivo) e versão (edição simultânea, RN-21).
ALTER TABLE movia.cliente
    ADD COLUMN ativo              boolean      NOT NULL DEFAULT true,
    ADD COLUMN desativado_em      timestamptz,
    ADD COLUMN desativacao_motivo varchar(200),
    ADD COLUMN versao             integer      NOT NULL DEFAULT 0,
    ADD CONSTRAINT cliente_desativacao_coerente
        CHECK ((ativo AND desativado_em IS NULL AND desativacao_motivo IS NULL)
            OR (NOT ativo AND desativado_em IS NOT NULL AND btrim(desativacao_motivo) <> ''));

-- Nome único na empresa sem diferenciar maiúsculas nem espaços nas pontas, contando os desativados (RN-4);
-- CNPJ único na empresa pelos dígitos. São a garantia final contra dois cadastros simultâneos (RN-19).
CREATE UNIQUE INDEX cliente_nome_normalizado_uk ON movia.cliente (empresa_id, lower(btrim(nome)));
CREATE UNIQUE INDEX cliente_cnpj_uk ON movia.cliente (empresa_id, regexp_replace(cnpj, '[^0-9]', '', 'g'))
    WHERE cnpj IS NOT NULL;

-- Contrato: dias da semana (1 = segunda ... 7 = domingo, ISO), tipos aceitos como conjunto, encerramento
-- (data e motivo; o fim efetivo é a data de encerramento, se houver, RN-15) e versão.
ALTER TABLE movia.contrato
    ADD COLUMN dias_semana         smallint[],
    ADD COLUMN tipos_aceitos       varchar(10)[],
    ADD COLUMN encerramento_data   date,
    ADD COLUMN encerramento_motivo varchar(200),
    ADD COLUMN versao              integer NOT NULL DEFAULT 0,
    ADD CONSTRAINT contrato_encerramento_coerente
        CHECK ((encerramento_data IS NULL AND encerramento_motivo IS NULL)
            OR (encerramento_data IS NOT NULL AND encerramento_data <= vigencia_fim
                AND btrim(encerramento_motivo) <> ''));

-- O texto da V18 em dias da semana: "todos os dias", "segunda a sexta", "segunda a sábado" e listas como
-- "segunda, quarta e sexta". Texto desconhecido recusa a gravação, em vez de inventar dias.
CREATE FUNCTION movia.dias_da_semana_do_texto(p_texto text)
    RETURNS smallint[]
    LANGUAGE plpgsql IMMUTABLE
    SET search_path = movia, pg_temp
AS $$
DECLARE
    t text := lower(btrim(p_texto));
    nomes text[] := ARRAY['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
    parte text;
    dias smallint[] := '{}';
    i integer;
    a integer;
    b integer;
BEGIN
    IF t = 'todos os dias' THEN
        RETURN '{1,2,3,4,5,6,7}';
    END IF;
    IF t ~ '^[^ ,]+ a [^ ,]+$' THEN
        a := array_position(nomes, split_part(t, ' a ', 1));
        b := array_position(nomes, split_part(t, ' a ', 2));
        IF a IS NULL OR b IS NULL OR b < a THEN
            RAISE EXCEPTION 'Dias de operação desconhecidos: %', p_texto;
        END IF;
        FOR i IN a..b LOOP
            dias := dias || i::smallint;
        END LOOP;
        RETURN dias;
    END IF;
    FOREACH parte IN ARRAY regexp_split_to_array(t, '\s*,\s*|\s+e\s+') LOOP
        i := array_position(nomes, parte);
        IF i IS NULL THEN
            RAISE EXCEPTION 'Dias de operação desconhecidos: %', p_texto;
        END IF;
        IF NOT (i::smallint = ANY (dias)) THEN
            dias := dias || i::smallint;
        END IF;
    END LOOP;
    RETURN (SELECT array_agg(d ORDER BY d) FROM unnest(dias) d);
END
$$;

-- O tipo exigido em texto ("onibus", "micro ou van") como conjunto; vazio = qualquer tipo.
CREATE FUNCTION movia.tipos_do_texto(p_texto text)
    RETURNS varchar(10)[]
    LANGUAGE sql IMMUTABLE
    SET search_path = movia, pg_temp
AS $$
    SELECT coalesce(array_agg(DISTINCT p ORDER BY p) FILTER (WHERE p IN ('onibus', 'micro', 'van')), '{}')::varchar(10)[]
      FROM unnest(regexp_split_to_array(lower(btrim(coalesce(p_texto, ''))), '\s+ou\s+|\s*,\s*|\s*/\s*')) p
$$;

-- Veículos contratados no fixo mensal: tipo, quantidade e valor mensal por veículo (RN-12, P-4).
CREATE TABLE movia.contrato_veiculo (
    id            uuid          PRIMARY KEY,
    empresa_id    uuid          NOT NULL REFERENCES movia.empresa (id),
    contrato_id   uuid          NOT NULL REFERENCES movia.contrato (id),
    tipo          varchar(10)   NOT NULL CHECK (tipo IN ('onibus', 'micro', 'van')),
    quantidade    smallint      NOT NULL CHECK (quantidade BETWEEN 1 AND 99),
    valor_mensal  numeric(12,2) NOT NULL CHECK (valor_mensal > 0),
    ordem         smallint      NOT NULL,
    CONSTRAINT contrato_veiculo_tipo_uk UNIQUE (empresa_id, contrato_id, tipo)
);

ALTER TABLE movia.contrato_veiculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.contrato_veiculo FORCE ROW LEVEL SECURITY;
CREATE POLICY contrato_veiculo_isolamento ON movia.contrato_veiculo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Converte o que a V18 já tem, empresa por empresa (o RLS está forçado também para o dono). O valor mensal
-- "por veículo" vira o tipo exigido do contrato (ou ônibus); a V18 não tinha a quantidade, que entra como 1
-- [HIPÓTESE] e se corrige editando o contrato (o seed local grava as quantidades da massa).
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', e.id::text, true);
        UPDATE movia.contrato
           SET dias_semana = movia.dias_da_semana_do_texto(dias_operacao),
               tipos_aceitos = movia.tipos_do_texto(tipo_veiculo_exigido);
        INSERT INTO movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem)
        SELECT gen_random_uuid(), c.empresa_id, c.id, v.tipo, 1, v.valor, v.ordem
          FROM movia.contrato c
          CROSS JOIN LATERAL (VALUES
                (CASE WHEN c.tipo_veiculo_exigido IN ('micro', 'van') THEN c.tipo_veiculo_exigido ELSE 'onibus' END,
                 c.valor_mensal_por_veiculo, 1),
                ('micro', c.valor_mensal_micro, 2),
                ('van', c.valor_mensal_van, 3)) AS v (tipo, valor, ordem)
         WHERE c.cobranca_modelo = 'fixo_mensal_por_veiculo' AND v.valor IS NOT NULL AND v.valor > 0
        ON CONFLICT (empresa_id, contrato_id, tipo) DO NOTHING;
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;

-- Quem grava só as colunas da V18 (o seed antigo, os testes de outros módulos) ganha as novas pelo texto.
CREATE FUNCTION movia.contrato_preencher_conjuntos()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = movia, pg_temp
AS $$
BEGIN
    IF NEW.dias_semana IS NULL THEN
        NEW.dias_semana := movia.dias_da_semana_do_texto(NEW.dias_operacao);
    END IF;
    IF NEW.tipos_aceitos IS NULL THEN
        NEW.tipos_aceitos := movia.tipos_do_texto(NEW.tipo_veiculo_exigido);
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER contrato_preencher_conjuntos
    BEFORE INSERT ON movia.contrato
    FOR EACH ROW EXECUTE FUNCTION movia.contrato_preencher_conjuntos();

ALTER TABLE movia.contrato
    ALTER COLUMN dias_semana SET NOT NULL,
    ALTER COLUMN tipos_aceitos SET NOT NULL,
    ADD CONSTRAINT contrato_dias_semana_validos
        CHECK (cardinality(dias_semana) >= 1 AND dias_semana <@ '{1,2,3,4,5,6,7}'::smallint[]),
    ADD CONSTRAINT contrato_tipos_aceitos_validos
        CHECK (tipos_aceitos <@ '{onibus,micro,van}'::varchar(10)[]);

-- Para desfazer:
--   DROP TRIGGER contrato_preencher_conjuntos ON movia.contrato; DROP FUNCTION movia.contrato_preencher_conjuntos();
--   DROP TABLE movia.contrato_veiculo; DROP FUNCTION movia.tipos_do_texto(text);
--   DROP FUNCTION movia.dias_da_semana_do_texto(text);
--   ALTER TABLE movia.contrato DROP CONSTRAINT contrato_encerramento_coerente, DROP COLUMN dias_semana,
--       DROP COLUMN tipos_aceitos, DROP COLUMN encerramento_data, DROP COLUMN encerramento_motivo, DROP COLUMN versao;
--   DROP INDEX movia.cliente_cnpj_uk; DROP INDEX movia.cliente_nome_normalizado_uk;
--   ALTER TABLE movia.cliente DROP CONSTRAINT cliente_desativacao_coerente, DROP COLUMN ativo,
--       DROP COLUMN desativado_em, DROP COLUMN desativacao_motivo, DROP COLUMN versao;
