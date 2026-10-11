-- Gerado por scripts/gerar_seed_escala.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Folgas e férias dos motoristas fictícios da Irmãos Lessa, só no perfil "local" (015a), com as datas
-- relativas ao dia de hoje. Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

-- Na virada do dia a demonstração recomeça (ADR-030, demanda 034): as ausências registradas na tela
-- saem, com as entradas delas no histórico dos motoristas, e as da massa voltam ao original.
DELETE FROM movia.historico
 WHERE entidade = 'motorista'
   AND detalhe->>'acao' IN ('ausencia_registrada', 'ausencia_alterada', 'ausencia_cancelada');
DELETE FROM movia.ausencia_motorista WHERE registrada_por_nome IS NOT NULL;

INSERT INTO movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim, observacao)
SELECT a.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', a.motorista_id, a.tipo, dia.d + a.inicio, dia.d + a.fim, a.observacao
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
  CROSS JOIN (VALUES
    ('73ad06ee-c506-5c34-aed7-d53ea0c90436'::uuid, '0cf5ef05-c1db-5fdb-9067-37818c43d9d2'::uuid, 'folga'::text, 0, 0, 'Equipe 12x36 do Hospital Vida Plena — folga hoje'::text),
    ('f5b9e185-aa2f-5392-825a-37e17d7c2bd8'::uuid, 'd19c2c24-ce08-538e-9aca-260e06ebcd76'::uuid, 'folga'::text, 0, 0, 'Equipe 12x36 do Hospital Vida Plena — folga hoje'::text),
    ('7839c16c-7245-5db6-b703-d30d1a4361e6'::uuid, 'b97519ed-086e-5145-a213-c6f3c4898aad'::uuid, 'ferias'::text, -15, 14, 'Férias de 21/09 a 20/10/2026'::text)
  ) AS a (id, motorista_id, tipo, inicio, fim, observacao)
ON CONFLICT (id) DO UPDATE SET
    motorista_id = EXCLUDED.motorista_id, tipo = EXCLUDED.tipo, inicio = EXCLUDED.inicio,
    fim = EXCLUDED.fim, observacao = EXCLUDED.observacao, versao = 0, cancelada_em = NULL,
    cancelada_por_id = NULL, cancelada_por_nome = NULL, motivo_cancelamento = NULL;
