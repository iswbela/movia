-- Gerado por scripts/gerar_seed_ocorrencias.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Ocorrências fictícias da Irmãos Lessa, só no perfil "local" (023), com as datas relativas ao dia de hoje.
-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao, viagem_id,
                              veiculo_id, motorista_id, os, registrada_por, responsavel)
SELECT o.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', o.numero, (dia.d + o.data_hora) AT TIME ZONE 'America/Sao_Paulo', o.tipo,
       o.gravidade, o.status, o.descricao, o.viagem_id, o.veiculo_id, o.motorista_id, o.os, o.registrada_por,
       o.responsavel
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('7fdb7d18-07a1-53c7-bad4-967fdf27533f'::uuid, 'OC-0406'::text, '0 days 06:04'::interval, 'atraso'::text, 'media'::text, 'aberta'::text, 'Trânsito intenso no Anel Rodoviário (acidente na pista). Chegada 14 min após o previsto — acima da tolerância do contrato (10 min).'::text, '9e33b5c6-b161-51c7-9816-e74283f196db'::uuid, '7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, '81de6791-adfa-53a8-9ec2-8359db034102'::uuid, NULL::text, 'motorista (app)'::text, 'Júlio Ramos (tráfego)'::text),
    ('8059944c-e748-5a79-a6d9-78f67ed75895'::uuid, 'OC-0405'::text, '0 days 05:28'::interval, 'quebra'::text, 'alta'::text, 'em_tratamento'::text, 'Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 (Av. Babita Camargos, 800). 21 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados nos pontos 3 e 4. Guincho acionado.'::text, '7b6522d4-d66f-5061-8bd8-7517db1005d0'::uuid, '52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, 'cacf450c-ba1b-5ad4-b042-cbfd49b47cb7'::uuid, 'OS-0241'::text, 'motorista (app)'::text, 'Júlio Ramos (tráfego)'::text),
    ('4ee93f9d-644d-5f15-86d3-3e35fd7ca724'::uuid, 'OC-0404'::text, '0 days 04:31'::interval, 'passageiro'::text, 'baixa'::text, 'aberta'::text, 'Passageiro da lista não estava no ponto Bairro Progresso. Motorista aguardou 3 min e seguiu.'::text, '1f5b3039-9742-5fe5-9ede-cd77f041c248'::uuid, '57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, 'd7802153-ba07-561c-a7fe-2204f40a99e9'::uuid, NULL::text, 'motorista (app)'::text, 'Júlio Ramos (tráfego)'::text),
    ('49617d8e-1bfa-5b91-913b-8867a2cd9d70'::uuid, 'OC-0403'::text, '-1 days 22:41'::interval, 'objeto_esquecido'::text, 'baixa'::text, 'resolvida'::text, 'Mochila preta esquecida no ônibus 1003 (linha 103). Guardada na garagem.'::text, NULL::uuid, '341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, NULL::uuid, NULL::text, 'tráfego'::text, 'Júlio Ramos (tráfego)'::text),
    ('85cc6c09-21af-58b7-bbff-8da789dc661b'::uuid, 'OC-0402'::text, '-3 days 14:12'::interval, 'avaria'::text, 'media'::text, 'resolvida'::text, 'Retrovisor direito quebrado em manobra no pátio do cliente (Ferrovale).'::text, NULL::uuid, 'd316df4c-311f-5feb-a73f-7954e5579d70'::uuid, NULL::uuid, 'OS-0235'::text, 'tráfego'::text, 'Júlio Ramos (tráfego)'::text),
    ('6cf6d873-5c9b-5b67-afd8-5280cea81c37'::uuid, 'OC-0401'::text, '-5 days 06:18'::interval, 'atraso'::text, 'media'::text, 'resolvida'::text, 'Chuva forte na BR-040, atraso de 22 min (linha 101).'::text, NULL::uuid, '667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, NULL::uuid, NULL::text, 'tráfego'::text, 'Júlio Ramos (tráfego)'::text)
  ) AS o (id, numero, data_hora, tipo, gravidade, status, descricao, viagem_id, veiculo_id, motorista_id, os, registrada_por, responsavel)
ON CONFLICT (id) DO UPDATE SET
    numero = EXCLUDED.numero, data_hora = EXCLUDED.data_hora, tipo = EXCLUDED.tipo,
    gravidade = EXCLUDED.gravidade, status = EXCLUDED.status, descricao = EXCLUDED.descricao,
    viagem_id = EXCLUDED.viagem_id, veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id,
    os = EXCLUDED.os, registrada_por = EXCLUDED.registrada_por, responsavel = EXCLUDED.responsavel;

INSERT INTO movia.ocorrencia_evento (id, empresa_id, ocorrencia_id, quando, quem, o_que)
SELECT e.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', e.ocorrencia_id, (dia.d + e.quando) AT TIME ZONE 'America/Sao_Paulo', e.quem,
       e.o_que
  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,
                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia
  CROSS JOIN (VALUES
    ('eb3cfdad-1044-5a6b-8d03-579f15fbc3b7'::uuid, '7fdb7d18-07a1-53c7-bad4-967fdf27533f'::uuid, '0 days 06:04'::interval, 'motorista (app)'::text, 'Ocorrência registrada'::text),
    ('f8575061-55bc-5651-ab95-1877cc8d475e'::uuid, '8059944c-e748-5a79-a6d9-78f67ed75895'::uuid, '0 days 05:29'::interval, 'motorista (app)'::text, 'Ocorrência de quebra registrada (um toque)'::text),
    ('669ba19a-5ec6-5e20-88ac-4e02cd8a66e0'::uuid, '8059944c-e748-5a79-a6d9-78f67ed75895'::uuid, '0 days 05:33'::interval, 'Júlio Ramos'::text, 'Reserva 1007 enviado da garagem'::text),
    ('84629bce-4acd-5ea4-a956-762d65c0511b'::uuid, '8059944c-e748-5a79-a6d9-78f67ed75895'::uuid, '0 days 05:40'::interval, 'Edson Pires'::text, 'OS-0241 aberta'::text),
    ('eff2b48a-bd0f-5d02-9319-b1412ab99677'::uuid, '8059944c-e748-5a79-a6d9-78f67ed75895'::uuid, '0 days 06:05'::interval, 'motorista (app)'::text, 'Passageiros transferidos para o 1007'::text),
    ('1f8f9070-bb16-53a2-a351-8d99f09a6212'::uuid, '4ee93f9d-644d-5f15-86d3-3e35fd7ca724'::uuid, '0 days 04:31'::interval, 'motorista (app)'::text, 'Ocorrência registrada'::text),
    ('2188993e-d867-5e90-b0a1-de906d244fcc'::uuid, '49617d8e-1bfa-5b91-913b-8867a2cd9d70'::uuid, '-1 days 22:41'::interval, 'Júlio Ramos'::text, 'Ocorrência registrada'::text),
    ('dbd1e126-4793-5c9b-be48-d0b354fc518e'::uuid, '85cc6c09-21af-58b7-bbff-8da789dc661b'::uuid, '-3 days 14:12'::interval, 'Júlio Ramos'::text, 'Ocorrência registrada'::text),
    ('f5ec51da-6e40-54f6-95f8-602888a37527'::uuid, '6cf6d873-5c9b-5b67-afd8-5280cea81c37'::uuid, '-5 days 06:18'::interval, 'Júlio Ramos'::text, 'Ocorrência registrada'::text)
  ) AS e (id, ocorrencia_id, quando, quem, o_que)
ON CONFLICT (id) DO UPDATE SET
    ocorrencia_id = EXCLUDED.ocorrencia_id, quando = EXCLUDED.quando, quem = EXCLUDED.quem,
    o_que = EXCLUDED.o_que;

SELECT set_config('app.empresa_id', '', true);
