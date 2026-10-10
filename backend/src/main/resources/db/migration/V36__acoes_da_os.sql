-- Ações sobre a OS (demanda 024b): concluir com custos e km, cancelar, reabrir como retrabalho e a
-- ligação da OS preventiva com os itens do plano. "Na oficina", próximo e situação do plano
-- continuam calculados na leitura (024, RN-2 e RN-3).
ALTER TABLE movia.ordem_servico
    -- Custos informados na conclusão (RN-7 e RN-8). Ficam guardados na reabertura (RN-12).
    ADD COLUMN custo_pecas     numeric(14, 2) CHECK (custo_pecas BETWEEN 0 AND 999999.99),
    ADD COLUMN custo_mao_obra  numeric(14, 2) CHECK (custo_mao_obra BETWEEN 0 AND 999999.99),
    ADD COLUMN km_conclusao    integer        CHECK (km_conclusao BETWEEN 0 AND 9999999),
    ADD COLUMN reaberta_em     timestamptz,
    -- Desde quando a OS prende o ônibus ("parado há", RN-13 e CA-3); nulo conta da abertura.
    ADD COLUMN parado_desde    timestamptz,
    -- Muda a cada ação na OS; a edição da 024c usa para recusar a gravação simultânea.
    ADD COLUMN versao          integer        NOT NULL DEFAULT 0;

-- Alvos das chaves compostas da ligação: a OS e o item precisam ser da mesma empresa e do mesmo ônibus.
ALTER TABLE movia.ordem_servico
    ADD CONSTRAINT ordem_servico_empresa_veiculo_uk UNIQUE (empresa_id, veiculo_id, id);
ALTER TABLE movia.plano_preventivo
    ADD CONSTRAINT plano_preventivo_empresa_veiculo_uk UNIQUE (empresa_id, veiculo_id, id);

-- Itens do plano atendidos por uma OS preventiva (RN-10). Concluir a OS atualiza o último km e a
-- última data de cada um (RN-9).
CREATE TABLE movia.ordem_servico_plano (
    empresa_id          uuid  NOT NULL REFERENCES movia.empresa (id),
    ordem_servico_id    uuid  NOT NULL,
    plano_preventivo_id uuid  NOT NULL,
    veiculo_id          uuid  NOT NULL,
    PRIMARY KEY (empresa_id, ordem_servico_id, plano_preventivo_id),
    CONSTRAINT ordem_servico_plano_os_fk FOREIGN KEY (empresa_id, veiculo_id, ordem_servico_id)
        REFERENCES movia.ordem_servico (empresa_id, veiculo_id, id),
    CONSTRAINT ordem_servico_plano_item_fk FOREIGN KEY (empresa_id, veiculo_id, plano_preventivo_id)
        REFERENCES movia.plano_preventivo (empresa_id, veiculo_id, id)
);

CREATE INDEX ordem_servico_plano_item_idx ON movia.ordem_servico_plano (empresa_id, plano_preventivo_id);

ALTER TABLE movia.ordem_servico_plano ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.ordem_servico_plano FORCE ROW LEVEL SECURITY;
CREATE POLICY ordem_servico_plano_isolamento ON movia.ordem_servico_plano
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer:
--   DROP TABLE movia.ordem_servico_plano;
--   ALTER TABLE movia.plano_preventivo DROP CONSTRAINT plano_preventivo_empresa_veiculo_uk;
--   ALTER TABLE movia.ordem_servico DROP CONSTRAINT ordem_servico_empresa_veiculo_uk;
--   ALTER TABLE movia.ordem_servico DROP COLUMN versao, DROP COLUMN parado_desde, DROP COLUMN reaberta_em,
--       DROP COLUMN km_conclusao, DROP COLUMN custo_mao_obra, DROP COLUMN custo_pecas;
