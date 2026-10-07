-- Gerado por scripts/gerar_seed_veiculos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Ônibus fictícios da Irmãos Lessa, só no perfil "local". Inseridos no contexto da empresa (RLS).

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares, km_atual,
                           ar_condicionado, acessibilidade) VALUES
    ('667df18a-9d95-5dc9-b8d8-42592ddfafcc', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1001', 'GWK4R35', 'onibus', 'Volkswagen 17.230 OD', 'Marcopolo Torino', 2019, 44, 664567, true, false),
    ('7310ba28-0de8-5013-9bee-68f960d5dc26', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1002', 'RSZ0D11', 'onibus', 'Mercedes-Benz O-500 U', 'Caio Millennium', 2018, 46, 652086, true, false),
    ('341af7a4-47d0-54d0-9115-739dd9cf2122', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1003', 'QOM3A20', 'onibus', 'Volkswagen 17.230 OD', 'Marcopolo Torino', 2021, 44, 420046, true, false),
    ('dc98f035-40dd-55e6-8467-344d57523748', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1004', 'RVP0A95', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2022, 46, 340578, true, false),
    ('551a00a7-6e55-5557-b99f-6325421bc069', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1005', 'GNQ3F55', 'onibus', 'Volkswagen 17.230 OD', 'Marcopolo Torino', 2020, 44, 501869, true, false),
    ('d316df4c-311f-5feb-a73f-7954e5579d70', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1006', 'RWH3D25', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2019, 46, 689096, true, false),
    ('935e3930-a604-5c86-a0ea-5db8ccf3c991', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1007', 'GOX9M96', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2023, 46, 270377, true, true),
    ('6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1008', 'GKK7F82', 'onibus', 'Mercedes-Benz O-500 U', 'Caio Millennium', 2016, 46, 858833, true, false),
    ('52da3979-9233-5b82-adf3-6381b9eb68a2', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1009', 'HDP0R23', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2017, 46, 778310, true, false),
    ('7543aea5-fae5-50a1-b6ce-d2d68c76163b', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1010', 'QCC1Y66', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2024, 46, 241086, true, true),
    ('afd53707-fe13-5aba-9525-97359c30497b', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1011', 'PFG9J23', 'onibus', 'Mercedes-Benz OF-1721', 'Caio Apache Vip', 2018, 46, 721312, true, false),
    ('8ad67684-b767-5938-a308-9ded7f10db62', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1012', 'PXF0N11', 'micro', 'Volare W9 Fly', NULL, 2022, 30, 279491, true, false),
    ('57bf98da-862d-509f-bf1f-24ce52e3c161', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1013', 'ROF5Q39', 'micro', 'Volare W9 Fly', NULL, 2019, 30, 466762, false, false),
    ('71b4ae84-783c-5324-8a5c-d953d247f808', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1014', 'RVM0Z47', 'micro', 'Volare V8L', NULL, 2020, 32, 428390, false, false),
    ('d9b1938d-ae48-559a-8754-7bfa491eaf7a', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1015', 'QSR9C94', 'micro', 'Volare W9 Fly', NULL, 2021, 30, 333629, true, false),
    ('f754fa71-c23f-5249-9d6d-a2853815a562', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1016', 'PDP2Q11', 'van', 'Renault Master Executive', NULL, 2023, 16, 218195, true, true),
    ('e422a8c7-ab71-52ae-94e3-c20609edd2af', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1017', 'PMX1X30', 'van', 'Renault Master Executive', NULL, 2021, 16, 287853, true, false),
    ('cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '1018', 'GJK8Y81', 'van', 'Renault Master Executive', NULL, 2024, 16, 143263, true, true)
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
