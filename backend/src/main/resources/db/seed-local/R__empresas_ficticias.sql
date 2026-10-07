-- Seed do ambiente local (perfil "local"). Nunca roda em outro ambiente.
-- Respeita o RLS: cada empresa é inserida no próprio contexto.
-- Só a Irmãos Lessa é real (nome autorizado, ADR-012); as demais são fictícias.

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.empresa (id, codigo, nome) VALUES
    ('6f1c2a40-1e55-4a7a-9c1d-000000000001', 'IML', 'Irmãos Lessa') ON CONFLICT (id) DO NOTHING;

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
