-- Gerado por scripts/gerar_seed_rentabilidade.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Custos estimados fictícios da Irmãos Lessa por contrato, só no perfil "local" (028): só os custos (RN-4),
-- competência no mês anterior ao de hoje. A receita vem da medição na leitura (RN-2).
-- Desde a 030c, também a frota por tipo de veículo e as premissas de referência (RN-1).
-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,
                                       manutencao, veiculos, motoristas_alocados, km_estimado)
SELECT r.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', r.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,
       r.combustivel, r.motoristas, r.manutencao, r.veiculos, r.motoristas_alocados, r.km_estimado
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
  CROSS JOIN (VALUES
    ('8a4130f3-5122-522c-8863-6884884a6422'::uuid, '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7'::uuid, '86229.79'::numeric, '74200.00'::numeric, '21007.19'::numeric, '31200.00'::numeric, '14'::integer, '36219'::integer),
    ('6fe2fca6-0e11-5a7c-805b-2714b9bd9637'::uuid, '2d3e1745-fcf5-50dc-89da-9005d108abae'::uuid, '6807.38'::numeric, '21200.00'::numeric, '2078.51'::numeric, '9800.00'::numeric, '4'::integer, '4619'::integer),
    ('2a23d8be-ce8e-534e-bfc0-6c717b5b6df7'::uuid, 'fe28fa84-fa33-5f78-b8e9-a5c39f398a35'::uuid, '19498.50'::numeric, '31800.00'::numeric, '4750.20'::numeric, '23400.00'::numeric, '6'::integer, '8190'::integer),
    ('ec8de5a8-2d0d-54bf-8ded-bd8bf4420b74'::uuid, '59824d7b-a8b9-5216-82a0-255bd0e64959'::uuid, '2223.73'::numeric, '10600.00'::numeric, '802.78'::numeric, '8200.00'::numeric, '2'::integer, '1934'::integer),
    ('8de9b7dd-2382-5267-b14b-c408dac559cf'::uuid, '78d47153-b97b-5f7d-9e65-ae9f335cb302'::uuid, '1330.44'::numeric, '21200.00'::numeric, '612.56'::numeric, '3300.00'::numeric, '4'::integer, '1612'::integer)
  ) AS r (id, contrato_id, combustivel, motoristas, manutencao, veiculos, motoristas_alocados, km_estimado)
ON CONFLICT (id) DO UPDATE SET
    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia,
    combustivel = EXCLUDED.combustivel, motoristas = EXCLUDED.motoristas, manutencao = EXCLUDED.manutencao,
    veiculos = EXCLUDED.veiculos, motoristas_alocados = EXCLUDED.motoristas_alocados,
    km_estimado = EXCLUDED.km_estimado;

-- 030c, RN-1: a frota estimada de cada contrato por tipo de veículo.
INSERT INTO movia.rentabilidade_frota (id, empresa_id, contrato_id, competencia, tipo_veiculo, quantidade, km)
SELECT f.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', f.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,
       f.tipo_veiculo, f.quantidade, f.km
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
  CROSS JOIN (VALUES
    ('84984ff2-4ee4-577c-926e-7570c376d888'::uuid, '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7'::uuid, 'onibus', 4, 36219),
    ('5f1d55f9-f5d9-5379-ad16-67d65e677614'::uuid, '2d3e1745-fcf5-50dc-89da-9005d108abae'::uuid, 'micro', 2, 4619),
    ('e1a8f055-83f0-5690-885c-cc54df3016d9'::uuid, 'fe28fa84-fa33-5f78-b8e9-a5c39f398a35'::uuid, 'onibus', 3, 8190),
    ('7b14f186-0154-5dc2-8d7f-ab469c79a954'::uuid, '59824d7b-a8b9-5216-82a0-255bd0e64959'::uuid, 'micro', 1, 967),
    ('9d6a9b02-5dee-5da9-9303-cda2adee8c1e'::uuid, '59824d7b-a8b9-5216-82a0-255bd0e64959'::uuid, 'van', 1, 967),
    ('85551173-6bfd-50bf-bdc1-8585dab5fd56'::uuid, '78d47153-b97b-5f7d-9e65-ae9f335cb302'::uuid, 'van', 1, 1612)
  ) AS f (id, contrato_id, tipo_veiculo, quantidade, km)
ON CONFLICT (id) DO UPDATE SET
    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia,
    tipo_veiculo = EXCLUDED.tipo_veiculo, quantidade = EXCLUDED.quantidade, km = EXCLUDED.km;

-- 030c, RN-1: as premissas de referência da competência.
INSERT INTO movia.rentabilidade_premissa (id, empresa_id, competencia, diesel_litro, consumo_onibus, consumo_micro, consumo_van, custo_motorista, manutencao_onibus, manutencao_micro, manutencao_van, seguro_onibus, seguro_micro, seguro_van)
SELECT '317e6f52-f67a-511e-99b9-d2f1c5511a07'::uuid, '6f1c2a40-1e55-4a7a-9c1d-000000000001', (date_trunc('month', dia.d) - interval '1 month')::date,
       6.19, 2.6, 4.2, 7.5, 5300.00, 0.58, 0.45, 0.38, 7800.00, 4900.00, 3300.00
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
ON CONFLICT (id) DO UPDATE SET
    competencia = EXCLUDED.competencia,
    diesel_litro = EXCLUDED.diesel_litro,
    consumo_onibus = EXCLUDED.consumo_onibus,
    consumo_micro = EXCLUDED.consumo_micro,
    consumo_van = EXCLUDED.consumo_van,
    custo_motorista = EXCLUDED.custo_motorista,
    manutencao_onibus = EXCLUDED.manutencao_onibus,
    manutencao_micro = EXCLUDED.manutencao_micro,
    manutencao_van = EXCLUDED.manutencao_van,
    seguro_onibus = EXCLUDED.seguro_onibus,
    seguro_micro = EXCLUDED.seguro_micro,
    seguro_van = EXCLUDED.seguro_van;

SELECT set_config('app.empresa_id', '', true);
