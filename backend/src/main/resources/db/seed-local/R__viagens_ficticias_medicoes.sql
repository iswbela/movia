-- Gerado por scripts/gerar_seed_medicoes.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Medições fictícias da Irmãos Lessa, só no perfil "local" (026): totais gravados como na massa (RN-2),
-- competência no mês anterior ao de hoje e o histórico relativo ao dia de hoje.
-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);

INSERT INTO movia.medicao (id, empresa_id, contrato_id, competencia, status, nota_fiscal, dias_operacao,
                           km_em_linha, viagens_previstas, viagens_realizadas, viagens_nao_realizadas,
                           viagens_extras, atrasos_acima_tolerancia, valor_total, nf_numero, nf_vencimento)
SELECT m.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', m.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,
       m.status, m.nota_fiscal, m.dias_operacao, m.km_em_linha, m.viagens_previstas, m.viagens_realizadas,
       m.viagens_nao_realizadas, m.viagens_extras, m.atrasos_acima_tolerancia, m.valor_total, m.nf_numero,
       dia.d + m.nf_vencimento
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
  CROSS JOIN (VALUES
    ('252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '2c65cf45-e7e9-5a22-96a8-c21baa8b76a7'::uuid, 'em_conferencia'::text, NULL::text, '30'::integer, '27861'::integer, '720'::integer, '716'::integer, '4'::integer, '3'::integer, '7'::integer, '233020.00'::numeric, NULL::integer, NULL::integer),
    ('17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '2d3e1745-fcf5-50dc-89da-9005d108abae'::uuid, 'enviada_ao_cliente'::text, NULL::text, '26'::integer, '3553'::integer, '208'::integer, '207'::integer, '1'::integer, '2'::integer, '2'::integer, '44935.00'::numeric, NULL::integer, NULL::integer),
    ('385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, 'fe28fa84-fa33-5f78-b8e9-a5c39f398a35'::uuid, 'aprovada'::text, NULL::text, '21'::integer, '6300'::integer, '252'::integer, '252'::integer, '0'::integer, '0'::integer, '3'::integer, '85680.00'::numeric, NULL::integer, NULL::integer),
    ('404ee2f5-06cb-5552-81c1-83a9bb2d0967'::uuid, '59824d7b-a8b9-5216-82a0-255bd0e64959'::uuid, 'faturada'::text, 'NF 1.284'::text, '21'::integer, '1488'::integer, '84'::integer, '84'::integer, '0'::integer, '1'::integer, '0'::integer, '24580.00'::numeric, '1284'::integer, '25'::integer),
    ('498c5a1b-d140-58a2-aa6a-77bf359fd415'::uuid, '78d47153-b97b-5f7d-9e65-ae9f335cb302'::uuid, 'rascunho'::text, NULL::text, '30'::integer, '1240'::integer, '120'::integer, '120'::integer, '0'::integer, '4'::integer, '1'::integer, '22320.00'::numeric, NULL::integer, NULL::integer)
  ) AS m (id, contrato_id, status, nota_fiscal, dias_operacao, km_em_linha, viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras, atrasos_acima_tolerancia, valor_total, nf_numero, nf_vencimento)
ON CONFLICT (id) DO UPDATE SET
    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia, status = EXCLUDED.status,
    nota_fiscal = EXCLUDED.nota_fiscal, dias_operacao = EXCLUDED.dias_operacao,
    km_em_linha = EXCLUDED.km_em_linha, viagens_previstas = EXCLUDED.viagens_previstas,
    viagens_realizadas = EXCLUDED.viagens_realizadas, viagens_nao_realizadas = EXCLUDED.viagens_nao_realizadas,
    viagens_extras = EXCLUDED.viagens_extras, atrasos_acima_tolerancia = EXCLUDED.atrasos_acima_tolerancia,
    valor_total = EXCLUDED.valor_total, versao = 1, previa_versao = NULL, enviada_em = NULL,
    enviada_para = NULL, aprovada_em = NULL, aprovada_por = NULL, aprovacao = NULL, contestada_em = NULL,
    contestada_por = NULL, contestacao = NULL, nf_numero = EXCLUDED.nf_numero,
    nf_vencimento = EXCLUDED.nf_vencimento;

INSERT INTO movia.medicao_item (id, empresa_id, medicao_id, ordem, descricao, valor, tipo_glosa)
SELECT i.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', i.medicao_id, i.ordem, i.descricao, i.valor, i.tipo_glosa
  FROM (VALUES
    ('e9ae5627-da09-5d9a-b0ea-207a02bf608a'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '1'::integer, 'Valor mensal — 4 veículos × R$ 58.500,00'::text, '234000.00'::numeric, NULL::text),
    ('097ed8ba-0a29-51b3-8803-4d50021ce8da'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '2'::integer, 'Viagens extras — 3 × R$ 890,00'::text, '2670.00'::numeric, NULL::text),
    ('88d4bc4a-fb6b-5946-a040-ac20a096c661'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '3'::integer, 'Glosa — 4 viagens não realizadas × R$ 650,00'::text, '-2600.00'::numeric, 'nao_realizada'::text),
    ('372d4e27-7738-53f9-86b4-6008c1f39f7a'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '4'::integer, 'Glosa — 7 atrasos acima da tolerância × R$ 150,00'::text, '-1050.00'::numeric, 'atraso'::text),
    ('f340fadf-5b45-5fe2-b2f7-9385b79817ce'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '1'::integer, 'Viagens realizadas — 207 × R$ 215,00'::text, '44505.00'::numeric, NULL::text),
    ('c66a7f9a-6cf6-5050-90af-be3a1261ace9'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '2'::integer, 'Viagens extras — 2 × R$ 215,00'::text, '430.00'::numeric, NULL::text),
    ('91675ac8-0819-5669-89ef-abae5a5c4c8c'::uuid, '385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, '1'::integer, 'Km rodados em linha — 6.300 km × R$ 13,60'::text, '85680.00'::numeric, NULL::text),
    ('d522d5b1-77a0-5f8a-a96c-6391e1c60fc4'::uuid, '404ee2f5-06cb-5552-81c1-83a9bb2d0967'::uuid, '1'::integer, 'Valor mensal — veículo 1012 (micro), linha 401'::text, '13800.00'::numeric, NULL::text),
    ('ed9fab92-e18e-5484-becd-1f4c887af185'::uuid, '404ee2f5-06cb-5552-81c1-83a9bb2d0967'::uuid, '2'::integer, 'Valor mensal — veículo 1016 (van), linha 402'::text, '10400.00'::numeric, NULL::text),
    ('bfff1de1-5e3e-5c69-92b3-c1cfc75d2ed0'::uuid, '404ee2f5-06cb-5552-81c1-83a9bb2d0967'::uuid, '3'::integer, 'Viagens extras — 1 × R$ 380,00'::text, '380.00'::numeric, NULL::text),
    ('a018a5a5-0863-5190-a5d0-12120cb2aa2a'::uuid, '498c5a1b-d140-58a2-aa6a-77bf359fd415'::uuid, '1'::integer, 'Viagens realizadas — 120 × R$ 180,00'::text, '21600.00'::numeric, NULL::text),
    ('1ecf28bf-077c-5b15-9d77-759575cb1ac3'::uuid, '498c5a1b-d140-58a2-aa6a-77bf359fd415'::uuid, '2'::integer, 'Viagens extras — 4 × R$ 180,00'::text, '720.00'::numeric, NULL::text)
  ) AS i (id, medicao_id, ordem, descricao, valor, tipo_glosa)
ON CONFLICT (id) DO UPDATE SET
    medicao_id = EXCLUDED.medicao_id, ordem = EXCLUDED.ordem, descricao = EXCLUDED.descricao,
    valor = EXCLUDED.valor, tipo_glosa = EXCLUDED.tipo_glosa, abonados = 0;

INSERT INTO movia.medicao_falha (id, empresa_id, medicao_id, viagem_id, tipo, atraso_min, motivo, glosa, abonavel)
SELECT f.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', f.medicao_id, f.viagem_id, f.tipo, f.atraso_min, f.motivo, f.glosa, f.abonavel
  FROM (VALUES
    ('27abc570-3548-5a23-bbf4-7677e53b6be5'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '367b6820-a8ba-58ef-99ad-75aff663d1f3'::uuid, 'nao_realizada'::text, NULL::integer, 'Via interditada pela polícia (manifestação)'::text, '650.00'::numeric, false::boolean),
    ('411cf6a7-dc45-5a28-aa5f-7b17714734b7'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '8b5ba812-c4f8-5a0a-9b6d-3ea307082b10'::uuid, 'nao_realizada'::text, NULL::integer, 'Pneu furado na saída da garagem'::text, '650.00'::numeric, false::boolean),
    ('3a6847f1-786f-536f-a291-320459efb80b'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '03ec5d54-eecc-5b48-9ca4-021efdd39ced'::uuid, 'nao_realizada'::text, NULL::integer, 'Quebra do veículo sem reserva disponível a tempo'::text, '650.00'::numeric, false::boolean),
    ('cc8692b7-1498-570c-8cda-a4a375be9fc2'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '950f1537-cbe5-5834-b204-9bfb81a57787'::uuid, 'atraso'::text, '39'::integer, 'Chuva forte'::text, '150.00'::numeric, false::boolean),
    ('99542015-0831-5fe2-b2bf-af61fb67a9d2'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '9074bf8d-760b-5bd7-8ac6-20c298d133fa'::uuid, 'atraso'::text, '23'::integer, 'Saída atrasada da garagem'::text, '150.00'::numeric, false::boolean),
    ('6e7c4659-2acb-5e45-bdea-551853b3586c'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '14f08696-8fa2-58e0-ba55-baa8270711d7'::uuid, 'nao_realizada'::text, NULL::integer, 'Motorista faltou sem aviso'::text, '650.00'::numeric, false::boolean),
    ('6b92f51a-dc2d-5053-bd03-fbd9c4e1c58d'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '4e8f436d-30a1-5a0f-8d35-0df6ded1de6b'::uuid, 'atraso'::text, '22'::integer, 'Desvio por obra'::text, '150.00'::numeric, false::boolean),
    ('7ba9d0f5-c53c-5afd-804d-f689a2e7608b'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '37b8180f-8291-5b54-bbd6-59d322322691'::uuid, 'atraso'::text, '29'::integer, 'Trânsito intenso'::text, '150.00'::numeric, false::boolean),
    ('4c8977f2-fc56-584d-a803-ed4c00fb44b4'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '9dcea903-71a7-5617-bfba-5f169925ff75'::uuid, 'atraso'::text, '38'::integer, 'Acidente na via'::text, '150.00'::numeric, false::boolean),
    ('2b24fa17-335b-5d35-820f-1e8c0312206a'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '56adda4a-53e2-558f-8935-7c46499b0c4c'::uuid, 'atraso'::text, '23'::integer, 'Passageiro passou mal no trajeto'::text, '150.00'::numeric, false::boolean),
    ('67109a80-4f94-581f-8cbd-82717a56f8d8'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, 'cdbbec81-d426-5551-a6c1-006315ec2b91'::uuid, 'atraso'::text, '26'::integer, 'Bloqueio na via (obra) autorizado pelo cliente'::text, '150.00'::numeric, true::boolean),
    ('ea13cc5c-5b08-5b59-a661-07aebd0365bc'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '9218ab40-6937-52bc-a747-c21d30a55183'::uuid, 'nao_realizada'::text, NULL::integer, 'Quebra do veículo sem reserva disponível a tempo'::text, '0.00'::numeric, false::boolean),
    ('d3f149ee-c2a5-5a9b-8f2d-cc09e9d139ad'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '415d981e-74e8-5535-8dad-a1f11fb394aa'::uuid, 'atraso'::text, '36'::integer, 'Trânsito intenso'::text, '0.00'::numeric, false::boolean),
    ('780c0b88-ca5d-55da-ad09-6f5be5c33ff8'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '2ab90b4d-2a31-52e8-b2e8-801f5dc46cc7'::uuid, 'atraso'::text, '25'::integer, 'Chuva forte'::text, '0.00'::numeric, false::boolean),
    ('725d881e-cacd-5033-8c03-c6c8060e12b1'::uuid, '385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, 'ded8ed13-47cb-52be-b8a2-40e5b3fad007'::uuid, 'atraso'::text, '13'::integer, 'Trânsito intenso'::text, '0.00'::numeric, false::boolean),
    ('d5aecece-2cf5-5905-8fd3-349c2930964e'::uuid, '385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, '31204275-9f08-5cd8-9575-4c6c7485ce43'::uuid, 'atraso'::text, '22'::integer, 'Chuva forte'::text, '0.00'::numeric, false::boolean),
    ('14477b83-48cb-5c70-9f1b-b395b525e2fb'::uuid, '385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, '2cdd35c2-b01d-5315-abe1-02d80ada77cb'::uuid, 'atraso'::text, '25'::integer, 'Acidente na via'::text, '0.00'::numeric, false::boolean),
    ('27e76b9c-e48d-572c-b4a4-a28f861ba260'::uuid, '498c5a1b-d140-58a2-aa6a-77bf359fd415'::uuid, 'c040d2c6-a949-5a1d-8de5-b3ad2b989b62'::uuid, 'atraso'::text, '35'::integer, 'Trânsito intenso'::text, '0.00'::numeric, false::boolean)
  ) AS f (id, medicao_id, viagem_id, tipo, atraso_min, motivo, glosa, abonavel)
ON CONFLICT (id) DO UPDATE SET
    medicao_id = EXCLUDED.medicao_id, viagem_id = EXCLUDED.viagem_id, tipo = EXCLUDED.tipo,
    atraso_min = EXCLUDED.atraso_min, motivo = EXCLUDED.motivo, glosa = EXCLUDED.glosa,
    abonavel = EXCLUDED.abonavel, abonada_em = NULL, abonada_por = NULL, abonada_por_id = NULL,
    abono_justificativa = NULL;

INSERT INTO movia.medicao_evento (id, empresa_id, medicao_id, quando, quem, o_que)
SELECT e.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', e.medicao_id, (dia.d + e.quando) AT TIME ZONE 'America/Sao_Paulo', e.quem,
       e.o_que
  FROM (SELECT '${diaDaMassa}'::date AS d) dia
  CROSS JOIN (VALUES
    ('84eb56d1-5ac5-52f0-acf1-572a19328880'::uuid, '252772ed-6f8f-545c-a6f1-73b55e7ada01'::uuid, '-5 days 08:00'::interval, 'sistema'::text, 'Medição gerada a partir das viagens do mês'::text),
    ('4214927a-7414-5ae1-9728-d2c86c3981b2'::uuid, '17116e10-c069-585e-8ef3-bf6a470bd22d'::uuid, '-5 days 08:00'::interval, 'sistema'::text, 'Medição gerada a partir das viagens do mês'::text),
    ('ecf770fd-8ad4-5bb3-8293-f63a74600384'::uuid, '385a50d0-ff8b-5be3-b440-912e5e7e8fd3'::uuid, '-5 days 08:00'::interval, 'sistema'::text, 'Medição gerada a partir das viagens do mês'::text),
    ('658b3353-d646-58fb-bcf9-e05f7d928706'::uuid, '404ee2f5-06cb-5552-81c1-83a9bb2d0967'::uuid, '-5 days 08:00'::interval, 'sistema'::text, 'Medição gerada a partir das viagens do mês'::text),
    ('f4e5a009-9419-5e6c-a042-a8a85cf3f6d4'::uuid, '498c5a1b-d140-58a2-aa6a-77bf359fd415'::uuid, '-5 days 08:00'::interval, 'sistema'::text, 'Medição gerada a partir das viagens do mês'::text)
  ) AS e (id, medicao_id, quando, quem, o_que)
ON CONFLICT (id) DO UPDATE SET
    medicao_id = EXCLUDED.medicao_id, quando = EXCLUDED.quando, quem = EXCLUDED.quem,
    o_que = EXCLUDED.o_que;

-- O histórico volta ao da massa: saem as linhas que as ações da 026b registraram nas medições do seed.
DELETE FROM movia.medicao_evento
 WHERE medicao_id IN ('252772ed-6f8f-545c-a6f1-73b55e7ada01', '17116e10-c069-585e-8ef3-bf6a470bd22d', '385a50d0-ff8b-5be3-b440-912e5e7e8fd3', '404ee2f5-06cb-5552-81c1-83a9bb2d0967', '498c5a1b-d140-58a2-aa6a-77bf359fd415')
   AND id NOT IN ('84eb56d1-5ac5-52f0-acf1-572a19328880', '4214927a-7414-5ae1-9728-d2c86c3981b2', 'ecf770fd-8ad4-5bb3-8293-f63a74600384', '658b3353-d646-58fb-bcf9-e05f7d928706', 'f4e5a009-9419-5e6c-a042-a8a85cf3f6d4');

-- As contas a receber lançadas pelas medições do seed saem (026c); a da NF da massa fica ligada à medição.
DELETE FROM movia.conta_receber
 WHERE medicao_id IN ('252772ed-6f8f-545c-a6f1-73b55e7ada01', '17116e10-c069-585e-8ef3-bf6a470bd22d', '385a50d0-ff8b-5be3-b440-912e5e7e8fd3', '404ee2f5-06cb-5552-81c1-83a9bb2d0967', '498c5a1b-d140-58a2-aa6a-77bf359fd415')
   AND id NOT IN ('323843c6-c3e6-55f0-81bb-14da7ee2bc1d');

UPDATE movia.conta_receber SET medicao_id = '404ee2f5-06cb-5552-81c1-83a9bb2d0967' WHERE id = '323843c6-c3e6-55f0-81bb-14da7ee2bc1d';

SELECT set_config('app.empresa_id', '', true);
