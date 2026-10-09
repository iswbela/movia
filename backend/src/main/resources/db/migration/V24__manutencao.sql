-- Ordens de serviço e plano preventivo (demanda 024, só leitura). Tabelas de negócio, isoladas por
-- empresa. O ônibus é referenciado por id. "Na oficina", próximo, faltam e situação do plano são
-- calculados na leitura, nunca gravados (RN-2 e RN-3). Custos, peças, fotos e histórico das
-- transições ficam para a 024b.
CREATE TABLE movia.ordem_servico (
    id                   uuid          PRIMARY KEY,
    empresa_id           uuid          NOT NULL REFERENCES movia.empresa (id),
    numero               integer       NOT NULL CHECK (numero BETWEEN 1 AND 999999),
    veiculo_id           uuid          NOT NULL REFERENCES movia.veiculo (id),
    tipo                 varchar(10)   NOT NULL CHECK (tipo IN ('preventiva', 'corretiva')),
    status               varchar(15)   NOT NULL
        CHECK (status IN ('aberta', 'em_diagnostico', 'aguardando_peca', 'em_execucao', 'concluida', 'cancelada')),
    -- Texto nesta fase (RN-5): ligar à ocorrência e ao usuário fica para a 023 e a 024b.
    origem               varchar(200)  NOT NULL,
    descricao            text          NOT NULL,
    oficina_tipo         varchar(12)   NOT NULL CHECK (oficina_tipo IN ('propria', 'terceirizada')),
    oficina_nome         varchar(120),
    responsavel          varchar(120),
    abertura             timestamptz   NOT NULL,
    previsao             timestamptz,
    conclusao            timestamptz,
    impede_rodar         boolean       NOT NULL DEFAULT false,
    retrabalho           boolean       NOT NULL DEFAULT false,
    observacao           text,
    motivo_cancelamento  text,
    criado_em            timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ordem_servico_numero_uk UNIQUE (empresa_id, numero),
    CONSTRAINT ordem_servico_oficina_ck CHECK (oficina_tipo = 'propria' OR oficina_nome IS NOT NULL),
    CONSTRAINT ordem_servico_conclusao_ck CHECK (status = 'concluida' OR conclusao IS NULL),
    CONSTRAINT ordem_servico_cancelamento_ck CHECK (status = 'cancelada' OR motivo_cancelamento IS NULL)
);

CREATE INDEX ordem_servico_veiculo_idx ON movia.ordem_servico (empresa_id, veiculo_id, abertura);
CREATE INDEX ordem_servico_status_idx ON movia.ordem_servico (empresa_id, status);

CREATE TABLE movia.plano_preventivo (
    id              uuid          PRIMARY KEY,
    empresa_id      uuid          NOT NULL REFERENCES movia.empresa (id),
    veiculo_id      uuid          NOT NULL REFERENCES movia.veiculo (id),
    item            varchar(120)  NOT NULL,
    intervalo_km    integer       CHECK (intervalo_km > 0),
    intervalo_dias  integer       CHECK (intervalo_dias > 0),
    ultimo_km       integer       CHECK (ultimo_km >= 0),
    ultima_data     date,
    criado_em       timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT plano_preventivo_item_uk UNIQUE (empresa_id, veiculo_id, item),
    -- Intervalo em km e/ou dias, cada um com o seu "último" (RN-2).
    CONSTRAINT plano_preventivo_intervalo_ck CHECK (intervalo_km IS NOT NULL OR intervalo_dias IS NOT NULL),
    CONSTRAINT plano_preventivo_km_ck CHECK ((intervalo_km IS NULL) = (ultimo_km IS NULL)),
    CONSTRAINT plano_preventivo_dias_ck CHECK ((intervalo_dias IS NULL) = (ultima_data IS NULL))
);

ALTER TABLE movia.ordem_servico ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ordem_servico FORCE ROW LEVEL SECURITY;
CREATE POLICY ordem_servico_isolamento ON movia.ordem_servico
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.plano_preventivo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.plano_preventivo FORCE ROW LEVEL SECURITY;
CREATE POLICY plano_preventivo_isolamento ON movia.plano_preventivo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.plano_preventivo; DROP TABLE movia.ordem_servico;
