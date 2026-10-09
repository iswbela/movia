-- Gerado por scripts/gerar_seed_crlv.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- RENAVAM e chassi fictícios dos veículos da Irmãos Lessa, só no perfil "local" (011c).

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
UPDATE movia.veiculo v
   SET renavam = c.renavam, chassi = c.chassi
  FROM (VALUES
    ('667df18a-9d95-5dc9-b8d8-42592ddfafcc'::uuid, '00000010014', '9MVSEED0000001001'),
    ('7310ba28-0de8-5013-9bee-68f960d5dc26'::uuid, '00000010022', '9MVSEED0000001002'),
    ('341af7a4-47d0-54d0-9115-739dd9cf2122'::uuid, '00000010030', '9MVSEED0000001003'),
    ('dc98f035-40dd-55e6-8467-344d57523748'::uuid, '00000010049', '9MVSEED0000001004'),
    ('551a00a7-6e55-5557-b99f-6325421bc069'::uuid, '00000010057', '9MVSEED0000001005'),
    ('d316df4c-311f-5feb-a73f-7954e5579d70'::uuid, '00000010065', '9MVSEED0000001006'),
    ('935e3930-a604-5c86-a0ea-5db8ccf3c991'::uuid, '00000010073', '9MVSEED0000001007'),
    ('6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb'::uuid, '00000010081', '9MVSEED0000001008'),
    ('52da3979-9233-5b82-adf3-6381b9eb68a2'::uuid, '00000010090', '9MVSEED0000001009'),
    ('7543aea5-fae5-50a1-b6ce-d2d68c76163b'::uuid, '00000010103', '9MVSEED0000001010'),
    ('afd53707-fe13-5aba-9525-97359c30497b'::uuid, '00000010111', '9MVSEED0000001011'),
    ('8ad67684-b767-5938-a308-9ded7f10db62'::uuid, '00000010120', '9MVSEED0000001012'),
    ('57bf98da-862d-509f-bf1f-24ce52e3c161'::uuid, '00000010138', '9MVSEED0000001013'),
    ('71b4ae84-783c-5324-8a5c-d953d247f808'::uuid, '00000010146', '9MVSEED0000001014'),
    ('d9b1938d-ae48-559a-8754-7bfa491eaf7a'::uuid, '00000010154', '9MVSEED0000001015'),
    ('f754fa71-c23f-5249-9d6d-a2853815a562'::uuid, '00000010162', '9MVSEED0000001016'),
    ('e422a8c7-ab71-52ae-94e3-c20609edd2af'::uuid, '00000010170', '9MVSEED0000001017'),
    ('cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab'::uuid, '00000010189', '9MVSEED0000001018')
  ) AS c (id, renavam, chassi)
 WHERE v.id = c.id;

SELECT set_config('app.empresa_id', '', true);
