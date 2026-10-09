-- Gerado por scripts/gerar_seed_contas.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Contas a receber, contas a pagar e o saldo fictícios da Irmãos Lessa, só no perfil "local" (027), com
-- as datas relativas ao dia de hoje. A situação é calculada na leitura (RN-2).
-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento, recebido_em)
SELECT c.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', c.numero, c.cliente_id, c.descricao, c.valor, dia.d + c.vencimento,
       dia.d + c.recebido_em
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('ef2eaa21-2f8a-5d46-ac46-e8088277968f'::uuid, 'CR-1279'::text, '123a5248-0e4c-557e-a2a7-c8b7a38ae52c'::uuid, 'NF 1.279 — medição ago/2026'::text, '233730.00'::numeric, '4'::integer, NULL::integer),
    ('77565c02-8729-57b6-8da6-e0e3f95a6fbf'::uuid, 'CR-1280'::text, '2ef26c47-1801-5d50-8d55-f47074504f4a'::uuid, 'NF 1.280 — medição ago/2026'::text, '84048.00'::numeric, '9'::integer, NULL::integer),
    ('a46dc981-662f-5c56-8079-33602d28fea5'::uuid, 'CR-1281'::text, '18cc9b4d-242d-56d7-8e18-31d116a36972'::uuid, 'NF 1.281 — medição ago/2026'::text, '45580.00'::numeric, '14'::integer, NULL::integer),
    ('08ba9308-7a4d-5180-98e6-3c00953292ba'::uuid, 'CR-1282'::text, '943fe035-dd36-50ce-8bb6-a734d188a942'::uuid, 'NF 1.282 — medição ago/2026'::text, '24200.00'::numeric, '-6'::integer, NULL::integer),
    ('0578127d-5dc7-57ac-bfb1-a396310f5104'::uuid, 'CR-1283'::text, 'ab232f6d-408e-58dd-8c94-e7c7fccbadab'::uuid, 'NF 1.283 — medição ago/2026'::text, '22680.00'::numeric, '6'::integer, NULL::integer),
    ('323843c6-c3e6-55f0-81bb-14da7ee2bc1d'::uuid, 'CR-1284'::text, '943fe035-dd36-50ce-8bb6-a734d188a942'::uuid, 'NF 1.284 — medição set/2026'::text, '24580.00'::numeric, '25'::integer, NULL::integer),
    ('35159efb-0d1a-5043-88db-c281cbb155f3'::uuid, 'CR-1276'::text, '123a5248-0e4c-557e-a2a7-c8b7a38ae52c'::uuid, 'NF 1.276 — medição jul/2026'::text, '236460.00'::numeric, '-26'::integer, '-26'::integer)
  ) AS c (id, numero, cliente_id, descricao, valor, vencimento, recebido_em)
ON CONFLICT (id) DO UPDATE SET
    numero = EXCLUDED.numero, cliente_id = EXCLUDED.cliente_id, descricao = EXCLUDED.descricao,
    valor = EXCLUDED.valor, vencimento = EXCLUDED.vencimento, recebido_em = EXCLUDED.recebido_em;

INSERT INTO movia.conta_pagar (id, empresa_id, numero, descricao, categoria, valor, vencimento, pago_em)
SELECT c.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', c.numero, c.descricao, c.categoria, c.valor, dia.d + c.vencimento,
       dia.d + c.pago_em
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('1794cab3-aa7f-5209-9e9a-9dc00c13e77a'::uuid, 'CP-0901'::text, 'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)'::text, 'Pessoal'::text, '143900.00'::numeric, '1'::integer, NULL::integer),
    ('5c38482b-0e64-5158-901a-53c3e17d2c97'::uuid, 'CP-0902'::text, 'FGTS — setembro'::text, 'Encargos'::text, '13700.00'::numeric, '1'::integer, NULL::integer),
    ('36e178b3-2311-57c4-9f9a-6dd04a8ccb17'::uuid, 'CP-0903'::text, 'Distribuidora de diesel (fictícia)'::text, 'Combustível'::text, '59800.00'::numeric, '2'::integer, NULL::integer),
    ('a267d0b5-ae11-5cfd-a55c-cbceb3da679e'::uuid, 'CP-0904'::text, 'Rastreamento — mensalidade 18 veículos'::text, 'Frota'::text, '1620.00'::numeric, '4'::integer, NULL::integer),
    ('82762336-135c-5ee6-acc2-f206ab0f5890'::uuid, 'CP-0905'::text, 'Escritório de contabilidade (fictício)'::text, 'Administrativo'::text, '2800.00'::numeric, '4'::integer, NULL::integer),
    ('d5d6bbbd-243a-5a7b-8da1-1c0a4c4042df'::uuid, 'CP-0906'::text, 'Financiamento ônibus 1010 — parcela 14/48'::text, 'Frota'::text, '9870.00'::numeric, '9'::integer, NULL::integer),
    ('14e1ba38-1cd2-526d-a6cd-e2d7c4cfe4cb'::uuid, 'CP-0907'::text, 'INSS — setembro'::text, 'Encargos'::text, '42600.00'::numeric, '14'::integer, NULL::integer),
    ('e0de2938-66c9-5f3e-94b3-6759e86055bf'::uuid, 'CP-0908'::text, 'Seguro da frota — parcela 7/12'::text, 'Frota'::text, '12300.00'::numeric, '14'::integer, NULL::integer),
    ('9648e0ba-e23e-5dcc-9226-d1889f7b7bf4'::uuid, 'CP-0909'::text, 'Oficina Diesel Forte (fictícia) — OS-0231 e OS-0236'::text, 'Manutenção'::text, '2840.00'::numeric, '19'::integer, NULL::integer),
    ('58aebfd0-e589-5f73-a6f9-a13fbe7477ef'::uuid, 'CP-0910'::text, 'Pneus — 6 unidades (fictício)'::text, 'Manutenção'::text, '13800.00'::numeric, '24'::integer, NULL::integer),
    ('97b3c3a3-eb7d-53cf-a711-98bf138afb77'::uuid, 'CP-0895'::text, 'Distribuidora de diesel (fictícia)'::text, 'Combustível'::text, '61950.00'::numeric, '-13'::integer, '-13'::integer)
  ) AS c (id, numero, descricao, categoria, valor, vencimento, pago_em)
ON CONFLICT (id) DO UPDATE SET
    numero = EXCLUDED.numero, descricao = EXCLUDED.descricao, categoria = EXCLUDED.categoria,
    valor = EXCLUDED.valor, vencimento = EXCLUDED.vencimento, pago_em = EXCLUDED.pago_em;

INSERT INTO movia.saldo_bancario (id, empresa_id, data, valor, observacao)
SELECT s.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', dia.d + s.data, s.valor, s.observacao
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('6cc98833-51a7-52b6-a4b6-363348589653'::uuid, '0'::integer, '248400.00'::numeric, 'Saldo consolidado das contas (fictício)'::text)
  ) AS s (id, data, valor, observacao)
ON CONFLICT (id) DO UPDATE SET
    data = EXCLUDED.data, valor = EXCLUDED.valor, observacao = EXCLUDED.observacao;

SELECT set_config('app.empresa_id', '', true);
