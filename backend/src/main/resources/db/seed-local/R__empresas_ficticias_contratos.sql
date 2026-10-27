-- Gerado por scripts/gerar_seed_contratos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Clientes, contratos e turnos fictícios da Irmãos Lessa, só no perfil "local" (014a).

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.cliente (id, empresa_id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone,
                           contato_email) VALUES
    ('123a5248-0e4c-557e-a2a7-c8b7a38ae52c', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Mineração Pedra Alta', '23.456.789/0001-01', 'Itabirito/MG', 'Renata Duarte', 'Analista de Facilities', '(31) 90000-0101', 'renata.duarte@pedraalta.exemplo'),
    ('18cc9b4d-242d-56d7-8e18-31d116a36972', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Laticínios Vertente', '34.567.890/0001-12', 'Sete Lagoas/MG', 'Marcelo Antunes', 'Coordenador de RH', '(31) 90000-0202', 'marcelo.antunes@vertente.exemplo'),
    ('2ef26c47-1801-5d50-8d55-f47074504f4a', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Metalúrgica Ferrovale', '45.678.901/0001-23', 'Betim/MG', 'Sílvia Rangel', 'Compras', '(31) 90000-0303', 'silvia.rangel@ferrovale.exemplo'),
    ('943fe035-dd36-50ce-8bb6-a734d188a942', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Atlas Log — Centro de Distribuição', '56.789.012/0001-34', 'Contagem/MG', 'Diego Furtado', 'Gerente Administrativo', '(31) 90000-0404', 'diego.furtado@atlaslog.exemplo'),
    ('ab232f6d-408e-58dd-8c94-e7c7fccbadab', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Hospital Vida Plena', '67.890.123/0001-45', 'Belo Horizonte/MG', 'Enf. Cláudia Reis', 'Gestão de Pessoas', '(31) 90000-0505', 'claudia.reis@vidaplena.exemplo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
                            dias_operacao, tolerancia_atraso_min, cobranca_modelo, valor_mensal_por_veiculo,
                            valor_mensal_micro, valor_mensal_van, valor_por_viagem, valor_por_km, minimo_mensal,
                            valor_viagem_extra, glosa_viagem_nao_realizada, glosa_atraso, reajuste_indice,
                            reajuste_data_base, reajuste_proximo, idade_maxima_veiculo_anos, tipo_veiculo_exigido,
                            ar_condicionado_exigido, outras_exigencias, dias_semana, tipos_aceitos) VALUES
    ('2c65cf45-e7e9-5a22-96a8-c21baa8b76a7', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '123a5248-0e4c-557e-a2a7-c8b7a38ae52c', 'CT-2024-007', 'Transporte de funcionários — 3 turnos, todos os dias', '2024-03-01', '2027-02-28', 'todos os dias', 10, 'fixo_mensal_por_veiculo', 58500.00, NULL, NULL, NULL, NULL, NULL, 890.00, 650.00, 150.00, 'IPCA', '01/03', '2027-03-01', 8, 'onibus', true, 'Cinto de segurança em todos os assentos
Motorista com curso de transporte coletivo válido
Relatório mensal de pontualidade e ocupação', '{1,2,3,4,5,6,7}'::smallint[], '{onibus}'::varchar(10)[]),
    ('2d3e1745-fcf5-50dc-89da-9005d108abae', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '18cc9b4d-242d-56d7-8e18-31d116a36972', 'CT-2025-002', 'Transporte de funcionários — 2 turnos, segunda a sábado', '2025-01-15', '2026-12-31', 'segunda a sábado', 15, 'por_viagem', NULL, NULL, NULL, 215.00, NULL, NULL, 215.00, NULL, NULL, 'INPC', '01/01', '2027-01-01', 10, 'micro', false, NULL, '{1,2,3,4,5,6}'::smallint[], '{micro}'::varchar(10)[]),
    ('fe28fa84-fa33-5f78-b8e9-a5c39f398a35', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2ef26c47-1801-5d50-8d55-f47074504f4a', 'CT-2023-011', 'Transporte de funcionários — 2 turnos, segunda a sexta', '2023-07-01', '2028-06-30', 'segunda a sexta', 10, 'por_km', NULL, NULL, NULL, NULL, 13.60, 80000.00, NULL, NULL, NULL, 'IPCA', '01/07', '2027-07-01', 10, 'onibus', false, NULL, '{1,2,3,4,5}'::smallint[], '{onibus}'::varchar(10)[]),
    ('59824d7b-a8b9-5216-82a0-255bd0e64959', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '943fe035-dd36-50ce-8bb6-a734d188a942', 'CT-2025-009', 'Transporte do turno administrativo — segunda a sexta', '2025-11-01', '2027-10-31', 'segunda a sexta', 15, 'fixo_mensal_por_veiculo', NULL, 13800.00, 10400.00, NULL, NULL, NULL, 380.00, NULL, NULL, 'IPCA', '01/11', '2026-11-01', 6, 'micro ou van', true, NULL, '{1,2,3,4,5}'::smallint[], '{micro,van}'::varchar(10)[]),
    ('78d47153-b97b-5f7d-9e65-ae9f335cb302', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'ab232f6d-408e-58dd-8c94-e7c7fccbadab', 'CT-2026-001', 'Transporte de plantonistas — 12x36, todos os dias', '2026-02-01', '2027-01-31', 'todos os dias', 10, 'por_viagem', NULL, NULL, NULL, 180.00, NULL, NULL, 180.00, NULL, NULL, 'IPCA', '01/02', '2027-02-01', 7, 'van', true, NULL, '{1,2,3,4,5,6,7}'::smallint[], '{van}'::varchar(10)[])
ON CONFLICT (id) DO NOTHING;

INSERT INTO movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem) VALUES
    ('f92f0fb3-20ef-5f7d-b80e-d4ff167b535d', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7', 'A', '06:00', '14:00', 1),
    ('5e839535-f4a2-5891-9005-891e805049e5', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7', 'B', '14:00', '22:00', 2),
    ('c06faaed-3a5b-5b4c-888b-8c20a00836c7', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7', 'C', '22:00', '06:00', 3),
    ('91eda890-83d3-5686-8cc9-b3e9edd72e82', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2d3e1745-fcf5-50dc-89da-9005d108abae', '1º', '05:00', '13:20', 1),
    ('49e5ddc8-a1c3-5056-85cc-572e4bd02848', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2d3e1745-fcf5-50dc-89da-9005d108abae', '2º', '13:20', '21:40', 2),
    ('57da5819-b88c-5f24-add2-6cc2c99f73d7', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'fe28fa84-fa33-5f78-b8e9-a5c39f398a35', '1º', '06:00', '15:00', 1),
    ('826d5d8b-e40d-5788-ae37-589d658f820f', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'fe28fa84-fa33-5f78-b8e9-a5c39f398a35', '2º', '15:00', '23:48', 2),
    ('14b0a796-10f8-5c0d-9830-b795df1d2f45', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '59824d7b-a8b9-5216-82a0-255bd0e64959', 'ADM', '08:00', '18:00', 1),
    ('9356eed9-e016-5d03-bdbd-fccc48db2575', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '78d47153-b97b-5f7d-9e65-ae9f335cb302', 'Diurno', '07:00', '19:00', 1),
    ('6351aebd-7de5-56a6-bd50-45f9b2d598a7', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '78d47153-b97b-5f7d-9e65-ae9f335cb302', 'Noturno', '19:00', '07:00', 2)
ON CONFLICT (id) DO NOTHING;

-- Veículos contratados no fixo mensal (014c). Num banco que já tinha os contratos, a V70 os converteu com
-- quantidade 1 (a V18 não tinha o campo): aqui eles ganham a quantidade da massa.
INSERT INTO movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem) VALUES
    ('192efd27-3f02-59bc-80fd-025a09305261', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7', 'onibus', 4, 58500.00, 1),
    ('ac165c02-4588-5936-8fae-10b05f219412', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '59824d7b-a8b9-5216-82a0-255bd0e64959', 'micro', 1, 13800.00, 1),
    ('97229ad1-e847-5719-8b4e-21fda33fa25a', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '59824d7b-a8b9-5216-82a0-255bd0e64959', 'van', 1, 10400.00, 2)
ON CONFLICT (empresa_id, contrato_id, tipo) DO UPDATE SET quantidade = EXCLUDED.quantidade
    WHERE movia.contrato_veiculo.quantidade = 1 AND EXCLUDED.quantidade <> 1;

SELECT set_config('app.empresa_id', '', true);
