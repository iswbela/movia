-- Seed do ambiente local (perfil "local"). Nunca roda em outro ambiente.
-- Respeita o RLS: cada empresa é inserida no próprio contexto.
-- A HML (Homologação) é o tenant de teste e guarda toda a massa fictícia. A IML (Irmãos Lessa, nome
-- autorizado, ADR-012) é o tenant do cliente-piloto e fica sem dados fictícios. As demais são fictícias.
-- O "DO UPDATE" leva os bancos locais antigos, em que o id ...0001 era a IML, para a HML, e libera o
-- código IML antes da nova Irmãos Lessa (o código é único).

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000001', 'HML', 'Homologação')
ON CONFLICT (id) DO UPDATE SET codigo = EXCLUDED.codigo, nome = EXCLUDED.nome;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000008', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000008', 'IML', 'Irmãos Lessa') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000002', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000002', 'VIP', 'Viação Ipê Dourado') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000003', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000003', 'EVS', 'Expresso Vale Sereno') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000004', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000004', 'RQT', 'Rota Quaresmeira') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000005', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000005', 'FPC', 'Fretamentos Pedra Clara') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000006', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000006', 'TLG', 'Translago Fretamento') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000007', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000007', 'CNV', 'Caminhos do Norte Viagens') ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
