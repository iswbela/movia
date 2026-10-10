-- Gerado por scripts/gerar_seed_manutencao.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- OS e plano preventivo fictícios da Irmãos Lessa, só no perfil "local" (024), com as datas relativas ao dia de hoje.
-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao, oficina_tipo,
                                 oficina_nome, responsavel, abertura, previsao, conclusao, impede_rodar,
                                 retrabalho, observacao, motivo_cancelamento, custo_pecas, custo_mao_obra)
SELECT v.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', v.numero, v.veiculo_id, v.tipo, v.status, v.origem, v.descricao, v.oficina_tipo,
       v.oficina_nome, v.responsavel, (dia.d + v.abertura) AT TIME ZONE 'America/Sao_Paulo',
       (dia.d + v.previsao) AT TIME ZONE 'America/Sao_Paulo', (dia.d + v.conclusao) AT TIME ZONE 'America/Sao_Paulo',
       v.impede_rodar, v.retrabalho, v.observacao, v.motivo_cancelamento, v.custo_pecas, v.custo_mao_obra
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('dc94299f-20dc-5a34-be5d-390a0271a276'::uuid, 241::integer, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'corretiva'::text, 'em_diagnostico'::text, 'ocorrência OC-0405 (quebra em viagem)'::text, 'Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '0 days 05:40'::interval, '1 days 12:00'::interval, NULL::interval, true, false, NULL::text, NULL::text, NULL::numeric, NULL::numeric),
    ('a19865d4-de1a-5dcb-947c-e68ee0993bb9'::uuid, 240::integer, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'preventiva'::text, 'aberta'::text, 'plano (troca de óleo — faltam 420 km)'::text, 'Troca de óleo do motor e filtros (15.000 km). Agendada para quinta, sem viagens do 1005 no horário.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '-1 days 16:10'::interval, '2 days 09:00'::interval, NULL::interval, false, false, NULL::text, NULL::text, NULL::numeric, NULL::numeric),
    ('f84e27a1-b957-539e-ad95-3eb03cfccd62'::uuid, 239::integer, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'corretiva'::text, 'aberta'::text, 'checklist do motorista'::text, 'Ar-condicionado do salão gelando pouco.'::text, 'terceirizada'::text, 'Refrigeração Frio Bom (fictícia)'::text, 'Edson Pires'::text, '-1 days 19:55'::interval, '3 days 18:00'::interval, NULL::interval, false, false, NULL::text, NULL::text, NULL::numeric, NULL::numeric),
    ('210a89dd-9d86-5984-8deb-cee510c370c4'::uuid, 238::integer, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'preventiva'::text, 'em_execucao'::text, 'plano (revisão de freios — vencida há 150 km)'::text, 'Revisão de freios + lubrificação geral.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '-1 days 08:00'::interval, '0 days 17:00'::interval, NULL::interval, true, false, NULL::text, NULL::text, 1840.00::numeric, NULL::numeric),
    ('b7162b35-7582-544c-98fb-172625d321f1'::uuid, 236::integer, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'corretiva'::text, 'aguardando_peca'::text, 'tráfego'::text, 'Ruído na suspensão traseira (não impede rodar). Bucha da barra estabilizadora.'::text, 'terceirizada'::text, 'Oficina Diesel Forte (fictícia)'::text, 'Edson Pires'::text, '-4 days 10:20'::interval, '3 days 18:00'::interval, NULL::interval, false, false, NULL::text, NULL::text, 1290.00::numeric, NULL::numeric),
    ('0516197e-314a-56fe-90de-e8c64dfc9cff'::uuid, 235::integer, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'corretiva'::text, 'concluida'::text, 'ocorrência OC-0402 (avaria no pátio do cliente)'::text, 'Troca do retrovisor direito.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '-3 days 15:00'::interval, '-2 days 12:00'::interval, '-2 days 10:30'::interval, false, false, NULL::text, NULL::text, 680.00::numeric, 120.00::numeric),
    ('ccd2ef1e-337a-560d-b6ad-6783ff7944ad'::uuid, 233::integer, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'corretiva'::text, 'concluida'::text, 'checklist do motorista'::text, 'Pneu dianteiro esquerdo com desgaste irregular — troca de 2 pneus.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '-5 days 07:30'::interval, '-5 days 15:00'::interval, '-5 days 13:10'::interval, false, false, 'Alinhamento do 1003 está vencido (−1.200 km) — provável causa.'::text, NULL::text, 4600.00::numeric, 150.00::numeric),
    ('775a0564-403a-565a-b0ea-521a39970fcc'::uuid, 231::integer, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'corretiva'::text, 'concluida'::text, 'tráfego'::text, 'Freio traseiro chiando — reaberta 2 dias após a conclusão.'::text, 'terceirizada'::text, 'Oficina Diesel Forte (fictícia)'::text, 'Edson Pires'::text, '-10 days 09:00'::interval, '-9 days 18:00'::interval, '-6 days 16:00'::interval, true, true, NULL::text, NULL::text, 950.00::numeric, 600.00::numeric),
    ('3d25b35a-00ab-5d8b-a618-8c3a3f1a0a62'::uuid, 230::integer, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'preventiva'::text, 'cancelada'::text, 'plano (lubrificação)'::text, 'Lubrificação geral.'::text, 'propria'::text, NULL::text, 'Edson Pires'::text, '-11 days 08:00'::interval, NULL::interval, NULL::interval, false, false, NULL::text, 'Duplicada (feita junto com a OS-0228).'::text, NULL::numeric, NULL::numeric)
  ) AS v (id, numero, veiculo_id, tipo, status, origem, descricao, oficina_tipo, oficina_nome, responsavel, abertura, previsao, conclusao, impede_rodar, retrabalho, observacao, motivo_cancelamento, custo_pecas, custo_mao_obra)
ON CONFLICT (id) DO UPDATE SET
    numero = EXCLUDED.numero, veiculo_id = EXCLUDED.veiculo_id, tipo = EXCLUDED.tipo, status = EXCLUDED.status,
    origem = EXCLUDED.origem, descricao = EXCLUDED.descricao, oficina_tipo = EXCLUDED.oficina_tipo,
    oficina_nome = EXCLUDED.oficina_nome, responsavel = EXCLUDED.responsavel, abertura = EXCLUDED.abertura,
    previsao = EXCLUDED.previsao, conclusao = EXCLUDED.conclusao, impede_rodar = EXCLUDED.impede_rodar,
    retrabalho = EXCLUDED.retrabalho, observacao = EXCLUDED.observacao,
    motivo_cancelamento = EXCLUDED.motivo_cancelamento, custo_pecas = EXCLUDED.custo_pecas,
    custo_mao_obra = EXCLUDED.custo_mao_obra, km_conclusao = NULL, reaberta_em = NULL, parado_desde = NULL;

INSERT INTO movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, intervalo_dias, ultimo_km,
                                    ultima_data)
SELECT v.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', v.veiculo_id, v.item, v.intervalo_km, v.intervalo_dias, v.ultimo_km,
       dia.d + v.ultima_data
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('36654ff9-f315-5ea9-9a18-a5772c61b694'::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 660934::integer, -123::integer),
    ('417b9193-04be-54be-ba6a-300df2727f82'::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 661623::integer, NULL::integer),
    ('24048ce8-a4f4-5af0-8fe7-c555c2b9a29e'::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 643149::integer, NULL::integer),
    ('260bd979-f297-5b0e-8239-cec5e40fcf25'::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 661934::integer, NULL::integer),
    ('0aaea18c-8561-5a6c-a6b9-e99cbaec70c4'::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -93::integer),
    ('65513cb6-6375-570a-a293-96786e297a31'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 647133::integer, -138::integer),
    ('c1d2e150-960a-5842-8bf4-86b58b8106f9'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 649248::integer, NULL::integer),
    ('b1b4ac71-a9f3-54c9-8410-de457572a674'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 644536::integer, NULL::integer),
    ('73de3ded-e782-52ce-b89d-c3c233c17882'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 642642::integer, NULL::integer),
    ('dac132ca-7878-5e95-823a-ff8f77990c07'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -122::integer),
    ('ddc52057-68bb-5af7-b778-6d2660dfe8e8'::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 418196::integer, -93::integer),
    ('a153ba97-10c4-5ce9-9e4d-7b8d81a4e5e5'::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 415665::integer, NULL::integer),
    ('40d56f0b-c5b0-57cd-9133-7c8c84c0f271'::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 404406::integer, NULL::integer),
    ('33718055-4181-5969-9829-576fd4d4ee99'::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 398846::integer, NULL::integer),
    ('98338b0c-00c8-56af-9e29-36eee03dbffe'::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -132::integer),
    ('b0da75c6-60c7-5192-aeda-aa0b5ed3c8be'::uuid, 'dc98f035-40dd-55e6-8467-344d57523748'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 334996::integer, -113::integer),
    ('1b7d7960-10e7-5c61-b5c7-f2376dd21a2a'::uuid, 'dc98f035-40dd-55e6-8467-344d57523748'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 337472::integer, NULL::integer),
    ('845be072-df4b-5e9d-bc9d-005f834ff41d'::uuid, 'dc98f035-40dd-55e6-8467-344d57523748'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 324355::integer, NULL::integer),
    ('f1c105a4-85ff-53ac-b153-0ee90b5ff99f'::uuid, 'dc98f035-40dd-55e6-8467-344d57523748'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 324932::integer, NULL::integer),
    ('bcd6e1b5-4093-5ab1-ad52-55defc1f9f55'::uuid, 'dc98f035-40dd-55e6-8467-344d57523748'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -113::integer),
    ('d6cdaba7-37c8-531b-b307-3c3c3f0609ff'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 487289::integer, -62::integer),
    ('fd82815f-84aa-5248-8f6e-d3fd3021a4c1'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 497637::integer, NULL::integer),
    ('3a3a4da2-262e-5b9f-a672-96929202d87c'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 495849::integer, NULL::integer),
    ('9cd68905-7e03-591d-9c84-6bc1a2300330'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 491145::integer, NULL::integer),
    ('0886a9f5-3325-51b5-bd7b-768037b097b7'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -26::integer),
    ('fa9c4a42-0acd-570a-86ea-0de5b06ef36d'::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 681255::integer, -45::integer),
    ('6320f53b-6c66-5601-8aed-077a980247f3'::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 682585::integer, NULL::integer),
    ('14477a34-2d0d-5f53-84a3-d396612e4613'::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 674364::integer, NULL::integer),
    ('6af048ee-6f37-5e98-91ff-6762f919da62'::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 675509::integer, NULL::integer),
    ('02cf3b02-02a4-5c3b-a9b3-6330c55d0348'::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -21::integer),
    ('4f332f8b-5567-5c21-9f74-6236a814129b'::uuid, '935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 261768::integer, -22::integer),
    ('3a4533d3-44c8-5d05-a9d5-02039e2944cf'::uuid, '935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 264670::integer, NULL::integer),
    ('1b27f8ad-7d31-5331-962a-086aa4d9928d'::uuid, '935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 251061::integer, NULL::integer),
    ('465eab76-e7d9-59bb-9071-4dd34f31bc83'::uuid, '935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 263950::integer, NULL::integer),
    ('30d32215-a719-5857-b6bf-6eb068260c6c'::uuid, '935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -107::integer),
    ('ed6a706c-ab49-53e1-a5a6-30c655253038'::uuid, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 857307::integer, -108::integer),
    ('b8d1a3e2-606f-5061-a9bd-3c936551e950'::uuid, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 854620::integer, NULL::integer),
    ('52eb0d3c-931a-53b1-b757-cab185893b3f'::uuid, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 853673::integer, NULL::integer),
    ('38507bba-19ec-50ea-9333-1b5d270ef4bf'::uuid, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 848130::integer, NULL::integer),
    ('73f02961-81a4-5511-8175-1f32c3143c7e'::uuid, '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -35::integer),
    ('d0244ecc-a132-57d3-a955-e065699a2fec'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 771228::integer, -60::integer),
    ('ebad5559-2447-5859-ab16-27dc89671fc8'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 775107::integer, NULL::integer),
    ('413736c8-0ccc-5ef0-921d-f5e18c4c4ea2'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 758526::integer, NULL::integer),
    ('763a3dc5-db73-56d7-8409-ddc68056a67b'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 769508::integer, NULL::integer),
    ('d2293382-f3b6-5c9f-bfde-aa5e31bdfbe4'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -69::integer),
    ('96242e2d-4028-5bb8-bab4-7f575c64f4c3'::uuid, '7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 232053::integer, -113::integer),
    ('c92a02b9-9f68-51fa-884b-356634b30b50'::uuid, '7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 238926::integer, NULL::integer),
    ('c870e2cc-ca59-5aab-ad0a-216293de5aa3'::uuid, '7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 219246::integer, NULL::integer),
    ('e4ba1a96-5ec0-5ff7-8e9f-9cc2a64598b8'::uuid, '7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 227250::integer, NULL::integer),
    ('ab66ad36-8131-59ad-9edf-a0f80a5c7bb2'::uuid, '7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -110::integer),
    ('26b3cab4-8f55-5865-9273-e885945728ea'::uuid, 'afd53707-fe13-5aba-9525-97359c30497b'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 714021::integer, -125::integer),
    ('6fc5e952-5512-5da7-a386-83401bc2350b'::uuid, 'afd53707-fe13-5aba-9525-97359c30497b'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 717497::integer, NULL::integer),
    ('47a22f16-5259-5f96-8661-01617b90c227'::uuid, 'afd53707-fe13-5aba-9525-97359c30497b'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 715108::integer, NULL::integer),
    ('ff8fa49d-d03b-5283-a9e5-3de0df117ea3'::uuid, 'afd53707-fe13-5aba-9525-97359c30497b'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 717738::integer, NULL::integer),
    ('9956dfd1-4eba-5499-8b83-cadfbd82047b'::uuid, 'afd53707-fe13-5aba-9525-97359c30497b'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -66::integer),
    ('f53456a1-d05f-5a19-a070-babcef2742c3'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 273366::integer, -112::integer),
    ('15dde1d2-bb37-576c-b120-60f8933c8971'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 273666::integer, NULL::integer),
    ('0197670b-b732-50c5-b9c1-51ce63648f6d'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 262661::integer, NULL::integer),
    ('8c1f8f6f-090b-5212-b2a6-d3e533ca61e3'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 274183::integer, NULL::integer),
    ('331afa6b-46ce-5e71-95f1-9fce39cb902d'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -57::integer),
    ('c3187484-1b7f-51bd-8e29-ee8f1b69f960'::uuid, '57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 462025::integer, -121::integer),
    ('306ae1d6-ccc1-5182-a87a-3f35580aed39'::uuid, '57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 458798::integer, NULL::integer),
    ('e382dbed-554b-5cdd-85ad-5df4dc3ded54'::uuid, '57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 452487::integer, NULL::integer),
    ('49c7dfa8-56dd-5c70-bd66-ec93d9421d8a'::uuid, '57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 453647::integer, NULL::integer),
    ('417b307d-77c7-555f-8cf9-defd64dbe7eb'::uuid, '71b4ae84-783c-5324-8a5c-d953d247f808'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 421498::integer, -138::integer),
    ('e056dfb4-9084-5eec-83ce-41c0b7fa11c6'::uuid, '71b4ae84-783c-5324-8a5c-d953d247f808'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 422836::integer, NULL::integer),
    ('07939fe2-4285-5633-867e-96dd26f18c32'::uuid, '71b4ae84-783c-5324-8a5c-d953d247f808'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 410781::integer, NULL::integer),
    ('0bbdbf9c-e3f5-5e95-a393-e97b7997ad1e'::uuid, '71b4ae84-783c-5324-8a5c-d953d247f808'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 424153::integer, NULL::integer),
    ('c8153d61-b127-5f03-81aa-fd54f7753c76'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 331957::integer, -58::integer),
    ('0eb102da-294a-563f-b454-1647b80c48aa'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 325780::integer, NULL::integer),
    ('6283e2a9-aa19-5655-8ece-8975dfa0dfeb'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 303479::integer, NULL::integer),
    ('eff0895d-a5b3-5b04-8746-2df6421a56e9'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 326076::integer, NULL::integer),
    ('4e61ca8e-b2a7-594a-83d3-5e840690135b'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -46::integer),
    ('fa60c089-1bcd-56ed-ae7f-d7e6e59b6b10'::uuid, 'f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 208045::integer, -61::integer),
    ('3cd9ade1-7df3-55bd-b572-ca236f89cc6e'::uuid, 'f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 216274::integer, NULL::integer),
    ('a69cbee3-a5f7-5683-bfa5-1c9f0debc190'::uuid, 'f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 210925::integer, NULL::integer),
    ('1488e36d-98fb-5de7-b78c-bec43d628632'::uuid, 'f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 210018::integer, NULL::integer),
    ('7a1fcff0-49a7-54ad-af71-e70e5ce1c6df'::uuid, 'f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -122::integer),
    ('53f68836-6048-5c23-8387-6e47acdc1092'::uuid, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 281242::integer, -128::integer),
    ('d728648d-be05-5012-b0f1-10ab8fc64a32'::uuid, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 285347::integer, NULL::integer),
    ('43311561-42b7-5c77-993d-7f68e14c1c42'::uuid, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 275591::integer, NULL::integer),
    ('2ef0dc1a-d81c-58ae-afb3-628b71b3236a'::uuid, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 281937::integer, NULL::integer),
    ('e057e93c-5348-5715-990c-62291e078e19'::uuid, 'e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -126::integer),
    ('c5a6fe45-d63a-5df1-bf0b-b6a9e4337cb7'::uuid, 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, 'Troca de óleo do motor e filtros'::text, 15000::integer, 180::integer, 136636::integer, -77::integer),
    ('06c7dc1d-7d6b-5d03-b570-dcb9c9fbe456'::uuid, 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, 'Lubrificação geral'::text, 10000::integer, NULL::integer, 141687::integer, NULL::integer),
    ('ef05da43-f03c-5f3f-b254-a83bf99f09fa'::uuid, 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, 'Revisão de freios'::text, 30000::integer, NULL::integer, 120253::integer, NULL::integer),
    ('e26b978e-3119-5447-94d3-5c9217a22952'::uuid, 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, 'Alinhamento e balanceamento'::text, 20000::integer, NULL::integer, 135791::integer, NULL::integer),
    ('fa614609-2905-5cf3-b82c-e2cb7eb9c2fc'::uuid, 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, 'Revisão do ar-condicionado'::text, NULL::integer, 180::integer, NULL::integer, -132::integer)
  ) AS v (id, veiculo_id, item, intervalo_km, intervalo_dias, ultimo_km, ultima_data)
ON CONFLICT (id) DO UPDATE SET
    veiculo_id = EXCLUDED.veiculo_id, item = EXCLUDED.item, intervalo_km = EXCLUDED.intervalo_km,
    intervalo_dias = EXCLUDED.intervalo_dias, ultimo_km = EXCLUDED.ultimo_km, ultima_data = EXCLUDED.ultima_data;

INSERT INTO movia.ordem_servico_plano (empresa_id, ordem_servico_id, plano_preventivo_id, veiculo_id)
SELECT '6f1c2a40-1e55-4a7a-9c1d-000000000001', v.ordem_servico_id, v.plano_preventivo_id, v.veiculo_id
  FROM (VALUES
    ('a19865d4-de1a-5dcb-947c-e68ee0993bb9'::uuid, 'd6cdaba7-37c8-531b-b307-3c3c3f0609ff'::uuid, '551a00a7-6e55-5557-b99f-6325421bc069'::uuid),
    ('210a89dd-9d86-5984-8deb-cee510c370c4'::uuid, '6283e2a9-aa19-5655-8ece-8975dfa0dfeb'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid),
    ('210a89dd-9d86-5984-8deb-cee510c370c4'::uuid, '0eb102da-294a-563f-b454-1647b80c48aa'::uuid, 'd9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid),
    ('3d25b35a-00ab-5d8b-a618-8c3a3f1a0a62'::uuid, '15dde1d2-bb37-576c-b120-60f8933c8971'::uuid, '8ad67684-b767-5938-a308-9ded7f10db62'::uuid)
  ) AS v (ordem_servico_id, plano_preventivo_id, veiculo_id)
ON CONFLICT DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
