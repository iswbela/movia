-- Gerado por scripts/gerar_seed_documentos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Documentos fictícios dos veículos da Irmãos Lessa, sem arquivo, só no perfil "local".

-- Catálogo padrão de tipos e faixas para todas as empresas fictícias (as do seed são criadas
-- depois da migração V16, que só alcança as empresas que já existiam).
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM movia.criar_catalogo_de_documentos(e.id);
    END LOOP;
END
$$;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
SELECT d.id::uuid, '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'veiculo', d.veiculo::uuid, t.id, d.validade::date
  FROM (VALUES
    ('693d9060-7114-51d1-9ce2-8e3dcfb9ec5c', '667df18a-9d95-5dc9-b8d8-42592ddfafcc', 'CRLV', '2027-07-10'),
    ('a4bf1a59-e269-51e5-9118-1729997a10a9', '667df18a-9d95-5dc9-b8d8-42592ddfafcc', 'Seguro APP/RC', '2027-04-27'),
    ('7ce6d169-841c-5942-a9f8-36f96668d8a5', '667df18a-9d95-5dc9-b8d8-42592ddfafcc', 'Licença de fretamento', '2026-12-12'),
    ('4c15e088-f159-599b-b4fc-53a38211221f', '667df18a-9d95-5dc9-b8d8-42592ddfafcc', 'Aferição do cronotacógrafo', '2028-03-27'),
    ('a26c7da7-869e-54a7-a834-c68c8c76b67b', '7310ba28-0de8-5013-9bee-68f960d5dc26', 'CRLV', '2027-05-15'),
    ('29b3d004-e049-5bc0-b529-3aeec826472d', '7310ba28-0de8-5013-9bee-68f960d5dc26', 'Seguro APP/RC', '2027-01-07'),
    ('9c1f39c3-69e1-51f6-a886-7d3d630c94b7', '7310ba28-0de8-5013-9bee-68f960d5dc26', 'Licença de fretamento', '2027-05-14'),
    ('12ea5039-37e1-5c7d-8be6-d6f6e3f86aef', '7310ba28-0de8-5013-9bee-68f960d5dc26', 'Aferição do cronotacógrafo', '2028-05-29'),
    ('bf6e5d88-e096-5c9d-8d49-c3828c540fb5', '341af7a4-47d0-54d0-9115-739dd9cf2122', 'CRLV', '2027-07-09'),
    ('8dfbace8-a37c-5024-8745-92da2eaa3c36', '341af7a4-47d0-54d0-9115-739dd9cf2122', 'Seguro APP/RC', '2026-10-15'),
    ('73e18f6d-573a-5cab-b068-7de9b39d1c15', '341af7a4-47d0-54d0-9115-739dd9cf2122', 'Licença de fretamento', '2027-06-23'),
    ('6c4e741d-c383-5645-9b91-1d72fece94e7', '341af7a4-47d0-54d0-9115-739dd9cf2122', 'Aferição do cronotacógrafo', '2026-11-27'),
    ('fc4de3ae-2d76-5dc3-8f83-c5bfeea0cd09', 'dc98f035-40dd-55e6-8467-344d57523748', 'CRLV', '2027-07-04'),
    ('7f26b2a1-406d-5b51-8ec6-82bcb104b016', 'dc98f035-40dd-55e6-8467-344d57523748', 'Seguro APP/RC', '2027-09-14'),
    ('e0f891ce-9176-5d21-bf6c-abe79806f40b', 'dc98f035-40dd-55e6-8467-344d57523748', 'Licença de fretamento', '2027-07-19'),
    ('532669e1-5b7f-59f2-8fcf-275bfdb7d100', 'dc98f035-40dd-55e6-8467-344d57523748', 'Aferição do cronotacógrafo', '2027-05-23'),
    ('987a800c-0e28-5351-8bc1-abac771cce69', '551a00a7-6e55-5557-b99f-6325421bc069', 'CRLV', '2027-03-18'),
    ('e2a591df-5c35-551c-8539-f13fa72998ca', '551a00a7-6e55-5557-b99f-6325421bc069', 'Seguro APP/RC', '2027-07-20'),
    ('7aa7087e-e5b3-526d-acde-e67b74d9449d', '551a00a7-6e55-5557-b99f-6325421bc069', 'Licença de fretamento', '2027-05-28'),
    ('a462016e-cc63-5a56-a3ee-1ed7a58274ef', '551a00a7-6e55-5557-b99f-6325421bc069', 'Aferição do cronotacógrafo', '2026-11-29'),
    ('ce7c7276-7b7d-5a4e-9340-0edbc6e48a54', 'd316df4c-311f-5feb-a73f-7954e5579d70', 'CRLV', '2027-01-07'),
    ('f180a397-7055-5f2f-b541-f93e5bcf8c0c', 'd316df4c-311f-5feb-a73f-7954e5579d70', 'Seguro APP/RC', '2027-02-01'),
    ('4491c708-3a3a-520d-a18a-a8a9e6ee4574', 'd316df4c-311f-5feb-a73f-7954e5579d70', 'Licença de fretamento', '2026-11-27'),
    ('27debbcd-534a-5651-9561-7eca90e6c9f6', 'd316df4c-311f-5feb-a73f-7954e5579d70', 'Aferição do cronotacógrafo', '2026-10-28'),
    ('6cc3f6be-b17a-547e-8dec-0a50a261ccf9', '935e3930-a604-5c86-a0ea-5db8ccf3c991', 'CRLV', '2027-06-24'),
    ('581c9112-263a-5d49-847f-ec123db0498b', '935e3930-a604-5c86-a0ea-5db8ccf3c991', 'Seguro APP/RC', '2027-09-27'),
    ('338a944a-f927-5751-94ac-be470dd2fcfb', '935e3930-a604-5c86-a0ea-5db8ccf3c991', 'Licença de fretamento', '2027-05-12'),
    ('f09a4fb3-8eaa-5e82-b0b8-d4dc87bad67b', '935e3930-a604-5c86-a0ea-5db8ccf3c991', 'Aferição do cronotacógrafo', '2026-12-02'),
    ('946c696d-5c42-5337-8d8c-3d128234c19e', '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb', 'CRLV', '2027-05-26'),
    ('35258713-5939-5a67-93a1-f20dbb62a404', '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb', 'Seguro APP/RC', '2027-07-14'),
    ('39dc140a-7f71-5a68-b38d-0bd9cfd6b4b4', '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb', 'Licença de fretamento', '2026-12-17'),
    ('b4c60642-3393-5ae6-bb9f-4a32e8c8b2f0', '6ac152c4-99e9-5a3e-9a0c-1daff8a38ddb', 'Aferição do cronotacógrafo', '2027-09-12'),
    ('cf458e68-8eeb-5979-ade2-f8afc0a974c8', '52da3979-9233-5b82-adf3-6381b9eb68a2', 'CRLV', '2027-04-01'),
    ('98972408-2153-51dc-8d28-c24dfdba8682', '52da3979-9233-5b82-adf3-6381b9eb68a2', 'Seguro APP/RC', '2027-05-15'),
    ('b616ffbc-373d-55e6-8eb4-d750b2ed2a5b', '52da3979-9233-5b82-adf3-6381b9eb68a2', 'Licença de fretamento', '2027-07-15'),
    ('f9f0904d-5ad4-50c2-92ff-ce2310569429', '52da3979-9233-5b82-adf3-6381b9eb68a2', 'Aferição do cronotacógrafo', '2028-08-28'),
    ('23dcbc41-907e-528d-b4fa-5d1a7d74f16e', '7543aea5-fae5-50a1-b6ce-d2d68c76163b', 'CRLV', '2027-03-17'),
    ('45a4fef6-9e85-5971-88a7-dc4bf2246c20', '7543aea5-fae5-50a1-b6ce-d2d68c76163b', 'Seguro APP/RC', '2027-07-23'),
    ('28688a41-cdb0-5794-aadd-b90d8686f9b7', '7543aea5-fae5-50a1-b6ce-d2d68c76163b', 'Licença de fretamento', '2026-12-08'),
    ('60d5e4d5-33d0-5089-a873-e4f91c0dbff9', '7543aea5-fae5-50a1-b6ce-d2d68c76163b', 'Aferição do cronotacógrafo', '2028-01-07'),
    ('5be8bfcb-9942-5288-8b83-b01686000dfb', 'afd53707-fe13-5aba-9525-97359c30497b', 'CRLV', '2027-08-31'),
    ('2a0add74-b528-56c3-9dfe-9010eb7626fb', 'afd53707-fe13-5aba-9525-97359c30497b', 'Seguro APP/RC', '2027-01-25'),
    ('2681fa1d-5e6a-5e38-b90a-34f3ce62197b', 'afd53707-fe13-5aba-9525-97359c30497b', 'Licença de fretamento', '2026-09-30'),
    ('6b8b77de-a724-5744-8332-311f4652ea67', 'afd53707-fe13-5aba-9525-97359c30497b', 'Aferição do cronotacógrafo', '2028-01-31'),
    ('5299a208-391d-51ea-ae99-616a2f0f8f1e', '8ad67684-b767-5938-a308-9ded7f10db62', 'CRLV', '2027-05-15'),
    ('2abd44d0-8a68-5c91-955a-831edad3f277', '8ad67684-b767-5938-a308-9ded7f10db62', 'Seguro APP/RC', '2027-03-20'),
    ('b6870dc0-46bd-5814-976f-cb279993708b', '8ad67684-b767-5938-a308-9ded7f10db62', 'Licença de fretamento', '2027-03-24'),
    ('0b0d48d3-59ee-595f-86f8-210e735d1863', '8ad67684-b767-5938-a308-9ded7f10db62', 'Aferição do cronotacógrafo', '2028-08-07'),
    ('89778cae-0460-5229-9c84-197e12e0057b', '57bf98da-862d-509f-bf1f-24ce52e3c161', 'CRLV', '2027-01-05'),
    ('b3b23926-2a98-535b-913d-40f87c9c3a9b', '57bf98da-862d-509f-bf1f-24ce52e3c161', 'Seguro APP/RC', '2026-12-13'),
    ('8aaf948c-6241-5264-95a0-4a1e27b5a91d', '57bf98da-862d-509f-bf1f-24ce52e3c161', 'Licença de fretamento', '2027-03-22'),
    ('cd45cbee-945b-59c5-a1d1-bc044a98d1e7', '57bf98da-862d-509f-bf1f-24ce52e3c161', 'Aferição do cronotacógrafo', '2028-06-18'),
    ('47eac46f-6af7-52c5-897c-bdbc5bff1b5f', '71b4ae84-783c-5324-8a5c-d953d247f808', 'CRLV', '2026-10-31'),
    ('7555dd55-287b-529a-b481-2b1f7b290424', '71b4ae84-783c-5324-8a5c-d953d247f808', 'Seguro APP/RC', '2027-04-27'),
    ('2177f1a7-3979-508f-ad97-50abc097609e', '71b4ae84-783c-5324-8a5c-d953d247f808', 'Licença de fretamento', '2027-01-21'),
    ('48428dad-b305-560b-b429-ec93f736a70f', '71b4ae84-783c-5324-8a5c-d953d247f808', 'Aferição do cronotacógrafo', '2028-07-21'),
    ('6eaa7c7e-6b83-5876-a370-d172ea013e2f', 'd9b1938d-ae48-559a-8754-7bfa491eaf7a', 'CRLV', '2027-07-01'),
    ('d8797a24-7dc6-5a8a-8bab-7b0089753931', 'd9b1938d-ae48-559a-8754-7bfa491eaf7a', 'Seguro APP/RC', '2027-04-05'),
    ('d63a0263-b348-51e7-8d6b-c930f0a6bb8e', 'd9b1938d-ae48-559a-8754-7bfa491eaf7a', 'Licença de fretamento', '2026-12-15'),
    ('f876acc4-5773-563a-befb-a8eceedd75cd', 'd9b1938d-ae48-559a-8754-7bfa491eaf7a', 'Aferição do cronotacógrafo', '2028-02-15'),
    ('90a538ee-0e39-59df-9efd-00c23c8ee1bc', 'f754fa71-c23f-5249-9d6d-a2853815a562', 'CRLV', '2027-07-14'),
    ('03bd05f3-b797-50a2-a45c-b92b9933bae0', 'f754fa71-c23f-5249-9d6d-a2853815a562', 'Seguro APP/RC', '2027-09-19'),
    ('397337a5-5c69-52f2-a63f-6caa632c4d10', 'f754fa71-c23f-5249-9d6d-a2853815a562', 'Licença de fretamento', '2027-03-26'),
    ('88e39030-9e69-5bc3-abef-5104d92052c2', 'f754fa71-c23f-5249-9d6d-a2853815a562', 'Aferição do cronotacógrafo', '2027-11-28'),
    ('09c9f00b-ae73-5c88-a192-4c8a949c6a0d', 'e422a8c7-ab71-52ae-94e3-c20609edd2af', 'CRLV', '2027-02-22'),
    ('aa7ef436-728e-57c3-a064-83277bb3694f', 'e422a8c7-ab71-52ae-94e3-c20609edd2af', 'Seguro APP/RC', '2027-09-11'),
    ('b2cb5021-7a84-5692-841d-cb486a874069', 'e422a8c7-ab71-52ae-94e3-c20609edd2af', 'Licença de fretamento', '2026-12-23'),
    ('d0964b1e-bb96-5d7c-a822-a9cbb70a7982', 'e422a8c7-ab71-52ae-94e3-c20609edd2af', 'Aferição do cronotacógrafo', '2027-03-11'),
    ('5eb130e0-a508-5853-b84a-731baba33234', 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab', 'CRLV', '2027-08-09'),
    ('2e118844-07e5-5e10-83fa-c574ff3865e0', 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab', 'Seguro APP/RC', '2027-05-04'),
    ('e0780ee7-dfde-52ce-a722-d4a45d8a7132', 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab', 'Licença de fretamento', '2027-05-02'),
    ('9d5261a4-6cda-5673-ad71-d91bad91ba62', 'cc15b10c-f5f5-53bf-a3aa-c7c0e44910ab', 'Aferição do cronotacógrafo', '2028-03-08')
  ) AS d (id, veiculo, tipo, validade)
  JOIN movia.tipo_documento t ON t.dono_tipo = 'veiculo' AND t.nome = d.tipo
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
