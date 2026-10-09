-- Gerado por scripts/gerar_seed_documentos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.
-- Documentos fictícios dos motoristas da Irmãos Lessa, sem arquivo, só no perfil "local".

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
SELECT d.id::uuid, '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'motorista', d.motorista::uuid, t.id, d.validade::date
  FROM (VALUES
    ('21a698d0-19f4-5595-88f5-0bfec205f36b', 'd7f9f5b4-ee31-5708-b20b-6234960768ad', 'CNH', '2027-03-26'),
    ('32302a96-86c7-5b30-9964-d0cc5fb28925', 'd7f9f5b4-ee31-5708-b20b-6234960768ad', 'Curso de transporte coletivo', '2030-05-24'),
    ('85e47576-44f9-57e8-8345-51a925ef6c7b', 'd7f9f5b4-ee31-5708-b20b-6234960768ad', 'Exame toxicológico', '2027-09-07'),
    ('a8f876b2-69fd-56ec-97f5-a1090b9cb18a', '4c0d06c1-4817-55fc-b80e-2a14f068c26c', 'CNH', '2029-01-08'),
    ('87be89e5-ca1a-5f9e-b517-dde010814fe9', '4c0d06c1-4817-55fc-b80e-2a14f068c26c', 'Curso de transporte coletivo', '2027-12-03'),
    ('398607be-963e-5f41-bb09-7bfda769a1aa', '4c0d06c1-4817-55fc-b80e-2a14f068c26c', 'Exame toxicológico', '2028-02-13'),
    ('d44a3fb0-5ec9-5f94-bd72-b969327d461f', '6a1ce99d-a1e1-5b70-add0-967a29c5ccc1', 'CNH', '2031-01-08'),
    ('d46f831e-3218-5f55-ad4d-712d5f1e4b34', '6a1ce99d-a1e1-5b70-add0-967a29c5ccc1', 'Curso de transporte coletivo', '2030-01-06'),
    ('a3d8721b-5371-505f-b0e1-9299c7bbd78d', '6a1ce99d-a1e1-5b70-add0-967a29c5ccc1', 'Exame toxicológico', '2028-02-10'),
    ('9bb48f1f-9483-5331-80bc-72542ce5a75f', '81de6791-adfa-53a8-9ec2-8359db034102', 'CNH', '2027-11-20'),
    ('f15aee1e-0ea3-5dcf-b199-b9820f0aa0ec', '81de6791-adfa-53a8-9ec2-8359db034102', 'Curso de transporte coletivo', '2028-04-23'),
    ('f5c74cf1-cc62-5fb2-bbca-51ff53410f35', '81de6791-adfa-53a8-9ec2-8359db034102', 'Exame toxicológico', '2028-07-17'),
    ('4bfc6445-e2b8-501b-bf3f-86d336a87635', 'bd02a7a1-0861-5dcd-addf-520801be2ed9', 'CNH', '2027-02-05'),
    ('ac6043dc-f169-5d0e-bcb2-5b4132e1f89e', 'bd02a7a1-0861-5dcd-addf-520801be2ed9', 'Curso de transporte coletivo', '2029-08-09'),
    ('4a9d2393-fa5e-576b-978d-d5428860c010', 'bd02a7a1-0861-5dcd-addf-520801be2ed9', 'Exame toxicológico', '2027-03-28'),
    ('ea769c09-9bf1-5c53-9c6b-e2b07691f9e3', '4eac52fe-8bd4-5167-9f18-f282e20b7ca4', 'CNH', '2028-05-26'),
    ('b4a9b6e8-015a-5cce-896f-4298bbff2f19', '4eac52fe-8bd4-5167-9f18-f282e20b7ca4', 'Curso de transporte coletivo', '2030-04-07'),
    ('bb1dc10b-039f-5ca1-8ab8-3be2e0d714c0', '4eac52fe-8bd4-5167-9f18-f282e20b7ca4', 'Exame toxicológico', '2027-02-20'),
    ('3f7a8ab5-bf10-5a6e-9dfe-3fed919c129d', '4f72fc73-f161-54ad-9545-6624051df927', 'CNH', '2029-03-15'),
    ('31b16fe9-783b-5646-99c0-0cafadc8264c', '4f72fc73-f161-54ad-9545-6624051df927', 'Curso de transporte coletivo', '2027-05-05'),
    ('8a7301a4-999b-542f-be54-93c5bb7db948', '4f72fc73-f161-54ad-9545-6624051df927', 'Exame toxicológico', '2028-08-21'),
    ('3913eba9-1c1d-5633-9164-d8cf2649960f', '70a82ecf-3983-58d1-a2bf-00a21777a601', 'CNH', '2030-08-13'),
    ('b55dac60-4bd2-57c0-b4ce-df7577ba39ea', '70a82ecf-3983-58d1-a2bf-00a21777a601', 'Curso de transporte coletivo', '2029-02-08'),
    ('47667744-de81-5893-af0a-d23ef95a9bb3', '70a82ecf-3983-58d1-a2bf-00a21777a601', 'Exame toxicológico', '2027-06-19'),
    ('8de3ec81-5773-50eb-a62b-1d93a6f5496a', '9607d0b6-0e22-5623-97a7-b44a42f3c448', 'CNH', '2030-02-11'),
    ('407239ab-b779-5ad9-9cd0-f72f4e19b648', '9607d0b6-0e22-5623-97a7-b44a42f3c448', 'Curso de transporte coletivo', '2028-09-19'),
    ('5a96a4e5-e092-55e5-ab7a-05c9314f7b1f', '9607d0b6-0e22-5623-97a7-b44a42f3c448', 'Exame toxicológico', '2026-10-05'),
    ('3fac9f2b-8d3d-50b8-91ad-f1e367f03a5d', '5460f0ec-d9ae-501c-9054-a9519113c09f', 'CNH', '2029-11-19'),
    ('67b24768-c293-57d7-b814-737227f38b99', '5460f0ec-d9ae-501c-9054-a9519113c09f', 'Curso de transporte coletivo', '2030-10-24'),
    ('1e5744d8-c2b9-5ff4-b266-c31ba2e3f7ed', '5460f0ec-d9ae-501c-9054-a9519113c09f', 'Exame toxicológico', '2027-03-07'),
    ('72ae55c3-481b-5df7-b4bb-25e8bc546450', 'd3697737-a791-566a-9b06-7a938a140f6e', 'CNH', '2029-08-09'),
    ('8a6421c8-60c0-5858-b4f8-6f39be85b5f8', 'd3697737-a791-566a-9b06-7a938a140f6e', 'Curso de transporte coletivo', '2027-01-17'),
    ('6e11a065-9b04-5f40-8d37-d720ad2b4669', 'd3697737-a791-566a-9b06-7a938a140f6e', 'Exame toxicológico', '2027-03-15'),
    ('f51a5d7f-5b78-5e1f-a928-cbbd0bad7ce7', '8c9f005a-9ebd-5e17-9e09-b84c4a807ded', 'CNH', '2030-12-04'),
    ('6da97945-eb37-5106-b1b1-f88be6ccab61', '8c9f005a-9ebd-5e17-9e09-b84c4a807ded', 'Curso de transporte coletivo', '2028-05-23'),
    ('d685b519-1fe9-5de7-8e9b-b7582ab7be29', '8c9f005a-9ebd-5e17-9e09-b84c4a807ded', 'Exame toxicológico', '2028-01-04'),
    ('fa9ec31a-0afb-5b7c-bc0b-dc511c91418b', 'd7802153-ba07-561c-a7fe-2204f40a99e9', 'CNH', '2028-09-23'),
    ('3c22def9-9afa-5b9c-b6d2-90d2f1c6f2a5', 'd7802153-ba07-561c-a7fe-2204f40a99e9', 'Curso de transporte coletivo', '2027-10-10'),
    ('a9a526f7-45cf-5be4-988e-70e6ca53e9fd', 'd7802153-ba07-561c-a7fe-2204f40a99e9', 'Exame toxicológico', '2027-02-10'),
    ('71209c2f-2a4b-5293-bf70-9f0102ca729c', '27d99f70-6211-52a2-97ea-d02f502bf9c9', 'CNH', '2028-05-22'),
    ('88f69608-4612-510c-a9ad-d2761e96daf7', '27d99f70-6211-52a2-97ea-d02f502bf9c9', 'Curso de transporte coletivo', '2027-06-17'),
    ('ecf78c8b-f55f-5264-9c9b-2475c9b9312a', '27d99f70-6211-52a2-97ea-d02f502bf9c9', 'Exame toxicológico', '2028-10-17'),
    ('6b82bbd9-b86c-5663-8433-a3465d1e133b', 'd91142e5-9de9-5ce8-91ab-aad0589c7a03', 'CNH', '2030-12-04'),
    ('13a1d363-cb6d-5125-9a45-644913e83100', 'd91142e5-9de9-5ce8-91ab-aad0589c7a03', 'Curso de transporte coletivo', '2030-01-20'),
    ('eeeaa499-ee53-560f-bcdf-99e829a15e09', 'd91142e5-9de9-5ce8-91ab-aad0589c7a03', 'Exame toxicológico', '2028-09-28'),
    ('c7119d79-2d27-55b8-a310-a62b2aabf1d0', '4d26ccad-62f5-5df3-84c3-ede03a0afa3a', 'CNH', '2029-06-15'),
    ('5493350f-0e8b-51d4-a894-69e1cf7b79a1', '4d26ccad-62f5-5df3-84c3-ede03a0afa3a', 'Curso de transporte coletivo', '2029-07-16'),
    ('244f9423-ee6d-5589-a168-234754e7494a', '4d26ccad-62f5-5df3-84c3-ede03a0afa3a', 'Exame toxicológico', '2027-05-25'),
    ('3271d82b-6d7a-5f83-9907-7f9b8df3869e', '025833ff-2964-5932-b694-12c4e0f30a7c', 'CNH', '2028-03-18'),
    ('be429e8f-8170-5aa4-9c54-5e6251b45d41', '025833ff-2964-5932-b694-12c4e0f30a7c', 'Curso de transporte coletivo', '2028-07-07'),
    ('d7fedeb7-7e5e-5517-8d17-9329a0a95099', '025833ff-2964-5932-b694-12c4e0f30a7c', 'Exame toxicológico', '2028-10-09'),
    ('310ab9d4-f676-5762-ad3f-c95d07bfdec1', '54aefc52-550c-5eb9-8414-3949410caad2', 'CNH', '2026-10-20'),
    ('5b1abc43-1251-54fb-9b61-09db098f6778', '54aefc52-550c-5eb9-8414-3949410caad2', 'Curso de transporte coletivo', '2027-01-19'),
    ('db76d12a-a1db-5d2b-b99e-8de358c8b596', '54aefc52-550c-5eb9-8414-3949410caad2', 'Exame toxicológico', '2027-06-23'),
    ('e8e345c6-f0f9-5104-88c4-be6f0c07cd2d', 'cacf450c-ba1b-5ad4-b042-cbfd49b47cb7', 'CNH', '2028-07-07'),
    ('76cc597a-31fd-519c-b6e3-8f9518e29e63', 'cacf450c-ba1b-5ad4-b042-cbfd49b47cb7', 'Curso de transporte coletivo', '2027-11-30'),
    ('5b3aeb2a-8f98-5098-9fbe-a072bd1302a3', 'cacf450c-ba1b-5ad4-b042-cbfd49b47cb7', 'Exame toxicológico', '2027-04-03'),
    ('370b8c3d-978f-5f00-9593-c128aab7cf2b', 'b79512ef-852f-5657-a177-0d108ae249f2', 'CNH', '2031-05-13'),
    ('0f730972-9dd7-583e-a742-e8d9d4fd5ed5', 'b79512ef-852f-5657-a177-0d108ae249f2', 'Curso de transporte coletivo', '2029-03-02'),
    ('e055e57b-9705-579e-b4b5-511a7b6aa398', 'b79512ef-852f-5657-a177-0d108ae249f2', 'Exame toxicológico', '2026-12-06'),
    ('eb871f91-a81b-5835-9a8e-ea1cfbd841ec', 'ca24aac7-0226-55a7-bfc2-885263e61a7d', 'CNH', '2029-11-21'),
    ('2bfa370f-7fb5-57a5-9df9-5cdb87c25873', 'ca24aac7-0226-55a7-bfc2-885263e61a7d', 'Curso de transporte coletivo', '2030-09-01'),
    ('8b116050-92ba-5799-82ae-23a6a234fecf', 'ca24aac7-0226-55a7-bfc2-885263e61a7d', 'Exame toxicológico', '2027-05-14'),
    ('d03b19eb-cb00-5382-b6be-5dfef7dc3486', '29434a05-27d4-55bd-98ab-8f8477ba6805', 'CNH', '2027-12-23'),
    ('cecc6d61-eb40-5f95-ab40-f177ebd88f4f', '29434a05-27d4-55bd-98ab-8f8477ba6805', 'Curso de transporte coletivo', '2029-06-20'),
    ('663b1cf9-d86a-5d85-98e3-b11ab2b6252e', '29434a05-27d4-55bd-98ab-8f8477ba6805', 'Exame toxicológico', '2027-03-28'),
    ('8cb180db-8ac6-5598-b20b-0fc52e799969', 'ab56faff-d69e-5121-b0b2-a078d63f05ec', 'CNH', '2030-01-08'),
    ('c2857711-34b3-5033-bf11-645ecedaaf43', 'ab56faff-d69e-5121-b0b2-a078d63f05ec', 'Curso de transporte coletivo', '2026-11-03'),
    ('5f8d396e-ada6-558e-91c1-08a630519ec8', 'ab56faff-d69e-5121-b0b2-a078d63f05ec', 'Exame toxicológico', '2027-06-13'),
    ('c208ea6a-9377-555a-b8bb-d236617068ad', 'aa7d4f5a-5a81-5106-8b52-e7c7c34cd7e4', 'CNH', '2028-03-22'),
    ('371fa5b1-f7aa-5734-9629-10f1be0be834', 'aa7d4f5a-5a81-5106-8b52-e7c7c34cd7e4', 'Curso de transporte coletivo', '2029-01-01'),
    ('00b6f197-5ca8-5462-8cf2-8d54c4e8921a', 'aa7d4f5a-5a81-5106-8b52-e7c7c34cd7e4', 'Exame toxicológico', '2029-01-28'),
    ('18354953-bacd-5879-9d6b-1c0786675e54', 'b742f945-e924-5255-a8ea-2ae224937869', 'CNH', '2027-08-15'),
    ('337b17c4-5c37-5c55-8c13-dd5108e4af2e', 'b742f945-e924-5255-a8ea-2ae224937869', 'Curso de transporte coletivo', '2029-04-03'),
    ('df465621-d551-55b2-a011-1415ff44c995', 'b742f945-e924-5255-a8ea-2ae224937869', 'Exame toxicológico', '2027-06-30'),
    ('6030980e-d5c4-5d34-87c8-2450c910cf22', '8ad1f48a-1688-5d73-a5de-5dfc9e15beee', 'CNH', '2029-06-29'),
    ('1ffc15cf-fc37-5bd5-9401-26ddde958c05', '8ad1f48a-1688-5d73-a5de-5dfc9e15beee', 'Curso de transporte coletivo', '2028-05-08'),
    ('5585c996-f5ff-55d6-9eec-9c41801a5ca6', '8ad1f48a-1688-5d73-a5de-5dfc9e15beee', 'Exame toxicológico', '2027-06-21'),
    ('394deaec-d461-5082-bb07-bb1a0f7e70c0', '0cf5ef05-c1db-5fdb-9067-37818c43d9d2', 'CNH', '2027-04-25'),
    ('4eee9e6a-a6d3-5812-90e5-cd50e1deac9d', '0cf5ef05-c1db-5fdb-9067-37818c43d9d2', 'Curso de transporte coletivo', '2030-01-24'),
    ('398408d1-63e0-5019-99a2-c293fdadd028', '0cf5ef05-c1db-5fdb-9067-37818c43d9d2', 'Exame toxicológico', '2028-08-25'),
    ('63cba5e3-4250-5952-9aab-3f1bfd4ef046', 'd19c2c24-ce08-538e-9aca-260e06ebcd76', 'CNH', '2030-09-04'),
    ('4e0e2f92-e86a-5bd9-9cc8-7cc15ecfabdf', 'd19c2c24-ce08-538e-9aca-260e06ebcd76', 'Curso de transporte coletivo', '2030-02-03'),
    ('2e9aa5cc-813b-5ea7-9824-3550a3c7e462', 'd19c2c24-ce08-538e-9aca-260e06ebcd76', 'Exame toxicológico', '2028-08-12'),
    ('d46ab471-6a31-581b-b02a-9874aef5dd46', 'c6adea1a-8788-5d49-9551-e559478801d9', 'CNH', '2029-12-13'),
    ('0d10e7e0-0880-5c6c-956e-333cb08f52e7', 'c6adea1a-8788-5d49-9551-e559478801d9', 'Curso de transporte coletivo', '2029-02-01'),
    ('77a0ebda-aa09-544a-a26a-443cff970af2', 'c6adea1a-8788-5d49-9551-e559478801d9', 'Exame toxicológico', '2027-01-20'),
    ('9630acb7-c0b1-53d6-b25c-a7f8cb5e42bb', '2eb0dd24-3eda-5436-8ced-220aeede45b3', 'CNH', '2031-03-07'),
    ('d0cf9ea2-a0e4-578f-92f7-0ddb03d6982c', '2eb0dd24-3eda-5436-8ced-220aeede45b3', 'Curso de transporte coletivo', '2027-05-20'),
    ('6bbfc7f6-6255-58d1-895c-57ac4c6f15ed', '2eb0dd24-3eda-5436-8ced-220aeede45b3', 'Exame toxicológico', '2028-06-10'),
    ('9551d8dd-be55-5ef5-8f42-7b80fc7b4215', 'b97519ed-086e-5145-a213-c6f3c4898aad', 'CNH', '2028-06-13'),
    ('b6dfdb99-c895-565c-8ad9-2324541b0be8', 'b97519ed-086e-5145-a213-c6f3c4898aad', 'Curso de transporte coletivo', '2028-02-24'),
    ('208db60f-fb53-5028-955e-1ee3391a1423', 'b97519ed-086e-5145-a213-c6f3c4898aad', 'Exame toxicológico', '2027-05-18')
  ) AS d (id, motorista, tipo, validade)
  JOIN movia.tipo_documento t ON t.dono_tipo = 'motorista' AND t.nome = d.tipo
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
