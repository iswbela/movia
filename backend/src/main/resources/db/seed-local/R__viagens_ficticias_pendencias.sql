-- Gerado por scripts/gerar_seed_pendencias.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- O aviso do 1009 (016c, RN-12), só no perfil "local": quebrou, não roda, Em andamento com o
-- Tráfego · Júlio Ramos, ligado à OC-0405 e à OS-0241, com a hora relativa ao dia de hoje.
-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

-- Ao reaplicar, o aviso volta ao estado da massa, sem histórico (como as viagens, ADR-030).
DELETE FROM movia.historico WHERE entidade = 'pendencia' AND registro_id = '3bc341af-d265-5fcb-b141-cbcc0ff6ce11';

INSERT INTO movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, motorista_id, impede_rodar,
                             observacao, responsavel_papel, responsavel_id, responsavel_nome, prazo, status,
                             avisada_por, avisada_por_nome, avisada_em, versao, ocorrencia_id, os_id,
                             encerrada_por, encerrada_por_nome, encerrada_em, encerramento,
                             solucao_aplicada_em)
SELECT '3bc341af-d265-5fcb-b141-cbcc0ff6ce11', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'problema', 'manual', 'quebrou', '52da3979-9233-5b82-adf3-6381b9eb68a2', NULL, true,
       'Pane elétrica: não ligou após a parada no ponto 2 (Av. Babita Camargos, 800).', 'trafego', '7b3e9d10-5a1c-4c2e-8f00-000000000003', 'Júlio Ramos', NULL,
       'em_andamento', '7b3e9d10-5a1c-4c2e-8f00-000000000003', 'Júlio Ramos',
       ('${diaDaMassa}'::date + interval '0 days 05:29') AT TIME ZONE 'America/Sao_Paulo', 0,
       '8059944c-e748-5a79-a6d9-78f67ed75895', 'dc94299f-20dc-5a34-be5d-390a0271a276', NULL, NULL, NULL, NULL, NULL
ON CONFLICT (id) DO UPDATE SET
    tipo = EXCLUDED.tipo, origem = EXCLUDED.origem, categoria = EXCLUDED.categoria,
    veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id, impede_rodar = EXCLUDED.impede_rodar,
    observacao = EXCLUDED.observacao, responsavel_papel = EXCLUDED.responsavel_papel,
    responsavel_id = EXCLUDED.responsavel_id, responsavel_nome = EXCLUDED.responsavel_nome,
    prazo = EXCLUDED.prazo, status = EXCLUDED.status, avisada_por = EXCLUDED.avisada_por,
    avisada_por_nome = EXCLUDED.avisada_por_nome, avisada_em = EXCLUDED.avisada_em, versao = EXCLUDED.versao,
    ocorrencia_id = EXCLUDED.ocorrencia_id, os_id = EXCLUDED.os_id, encerrada_por = EXCLUDED.encerrada_por,
    encerrada_por_nome = EXCLUDED.encerrada_por_nome, encerrada_em = EXCLUDED.encerrada_em,
    encerramento = EXCLUDED.encerramento, solucao_aplicada_em = EXCLUDED.solucao_aplicada_em;

SELECT set_config('app.empresa_id', '', true);
