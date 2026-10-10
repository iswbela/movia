-- Gerado por scripts/gerar_seed_rentabilidade.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Custos estimados fictícios da Irmãos Lessa por contrato, só no perfil "local" (028): só os custos (RN-4),
-- competência no mês anterior ao de hoje. A receita vem da medição na leitura (RN-2).
-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,
                                       manutencao, veiculos, motoristas_alocados, km_estimado)
SELECT r.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', r.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,
       r.combustivel, r.motoristas, r.manutencao, r.veiculos, r.motoristas_alocados, r.km_estimado
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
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

SELECT set_config('app.empresa_id', '', true);
