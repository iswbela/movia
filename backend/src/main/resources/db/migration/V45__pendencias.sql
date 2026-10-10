-- A Pendência (demanda 016b, ADR-006): um problema ou um prazo, com alvo, responsável, prazo, status e
-- histórico (o histórico fica em movia.historico, ADR-019). Tabela de negócio, isolada por empresa.
-- Nesta demanda só se cria o tipo "problema", de origem "manual", com um veículo ou um motorista como
-- alvo; "prazo", as outras origens e os status "resolvida" e "cancelada" ficam reservados (016c e 017).
CREATE TABLE movia.pendencia (
    id                  uuid          PRIMARY KEY,
    empresa_id          uuid          NOT NULL REFERENCES movia.empresa (id),
    tipo                varchar(10)   NOT NULL CHECK (tipo IN ('problema', 'prazo')),
    origem              varchar(10)   NOT NULL CHECK (origem IN ('manual', 'regra', 'conflito')),
    categoria           varchar(20)   NOT NULL
        CHECK (categoria IN ('pneu_furado', 'quebrou', 'ar_condicionado', 'motorista_faltou', 'acidente',
                             'abastecer', 'outro')),
    veiculo_id          uuid          REFERENCES movia.veiculo (id),
    motorista_id        uuid          REFERENCES movia.motorista (id),
    impede_rodar        boolean       NOT NULL,
    observacao          varchar(500),
    -- O papel de quem cuida e, se houver, a pessoa (o nome guardado como estava no aviso ou na troca).
    responsavel_papel   varchar(20)   NOT NULL
        CHECK (responsavel_papel IN ('manutencao', 'trafego', 'administrativo', 'diretor', 'administrador')),
    responsavel_id      uuid,
    responsavel_nome    varchar(120),
    prazo               timestamptz,
    status              varchar(15)   NOT NULL
        CHECK (status IN ('aberta', 'em_andamento', 'resolvida', 'cancelada')),
    avisada_por         uuid          NOT NULL,
    avisada_por_nome    varchar(120)  NOT NULL,
    avisada_em          timestamptz   NOT NULL,
    versao              integer       NOT NULL DEFAULT 0,
    -- O alvo é um veículo ou um motorista, nunca os dois nem nenhum (RN-1).
    CONSTRAINT pendencia_um_alvo CHECK ((veiculo_id IS NULL) <> (motorista_id IS NULL)),
    CONSTRAINT pendencia_pessoa_com_nome CHECK ((responsavel_id IS NULL) = (responsavel_nome IS NULL))
);

CREATE INDEX pendencia_status_idx ON movia.pendencia (empresa_id, status, avisada_em);
CREATE INDEX pendencia_veiculo_idx ON movia.pendencia (empresa_id, veiculo_id) WHERE veiculo_id IS NOT NULL;
CREATE INDEX pendencia_motorista_idx ON movia.pendencia (empresa_id, motorista_id) WHERE motorista_id IS NOT NULL;

ALTER TABLE movia.pendencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.pendencia FORCE ROW LEVEL SECURITY;
CREATE POLICY pendencia_isolamento ON movia.pendencia
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Quem pode ser responsável (RN-6, "Outra pessoa"): as pessoas com vínculo ativo e conta ativa na
-- empresa do contexto, com o perfil nela. A equipe Movia (marca de admin do sistema) não aparece. Sem
-- contexto, movia.empresa_atual() é nula e nada volta.
CREATE FUNCTION movia.equipe_da_empresa()
    RETURNS TABLE (id uuid, nome varchar, perfil varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.id, u.nome, v.perfil
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND v.ativo AND u.ativo AND NOT u.admin_sistema
     ORDER BY u.nome
$$;

REVOKE ALL ON FUNCTION movia.equipe_da_empresa() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.equipe_da_empresa() TO ${papelApp};

-- Para desfazer:
--   DROP FUNCTION movia.equipe_da_empresa();
--   DROP TABLE movia.pendencia;
