-- Usuários do ambiente local (perfil "local"). Pessoas fictícias de docs/design/dados-ficticios.json,
-- com e-mails no domínio exemplo.com.br (ADR-012). A senha vem de MOVIA_SEED_SENHA e é gravada
-- só como hash bcrypt.

INSERT INTO movia.usuario (id, nome, email, senha_hash) VALUES
    ('7b3e9d10-5a1c-4c2e-8f00-000000000001', 'Sr. Lessa',      'diretor.lessa@exemplo.com.br',  '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000002', 'Patrícia Moura', 'patricia.moura@exemplo.com.br', '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000003', 'Júlio Ramos',    'julio.ramos@exemplo.com.br',    '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000004', 'Edson Pires',    'edson.pires@exemplo.com.br',    '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000005', 'Renata Duarte',  'renata.duarte@exemplo.com.br',  '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000006', 'Equipe Movia',   'equipe.movia@exemplo.com.br',   '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10))),
    ('7b3e9d10-5a1c-4c2e-8f00-000000000007', 'Marcela Bastos', 'marcela.bastos@exemplo.com.br', '{bcrypt}' || public.crypt('${senhaSeed}', public.gen_salt('bf', 10)))
ON CONFLICT (id) DO NOTHING;

-- Vínculos, cada um inserido no contexto da própria empresa (respeita o RLS).
SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000101', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000001', 'diretor'),
    ('9c5a2f00-0000-4000-8000-000000000102', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000002', 'administrativo'),
    ('9c5a2f00-0000-4000-8000-000000000103', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000003', 'trafego'),
    ('9c5a2f00-0000-4000-8000-000000000104', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000004', 'manutencao'),
    ('9c5a2f00-0000-4000-8000-000000000105', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000005', 'cliente'),
    ('9c5a2f00-0000-4000-8000-000000000106', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador'),
    -- Admin da empresa (demanda 006, RN-32): administrador só na Irmãos Lessa.
    ('9c5a2f00-0000-4000-8000-000000000107', '6f1c2a40-1e55-4a7a-9c1d-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000007', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

-- Equipe Movia: perfil administrador em todas as empresas (P-6, a revisar).
SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000002', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000206', '6f1c2a40-1e55-4a7a-9c1d-000000000002', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000003', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000306', '6f1c2a40-1e55-4a7a-9c1d-000000000003', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000004', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000406', '6f1c2a40-1e55-4a7a-9c1d-000000000004', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000005', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000506', '6f1c2a40-1e55-4a7a-9c1d-000000000005', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000006', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000606', '6f1c2a40-1e55-4a7a-9c1d-000000000006', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000007', true);
INSERT INTO movia.vinculo (id, empresa_id, usuario_id, perfil) VALUES
    ('9c5a2f00-0000-4000-8000-000000000706', '6f1c2a40-1e55-4a7a-9c1d-000000000007', '7b3e9d10-5a1c-4c2e-8f00-000000000006', 'administrador')
ON CONFLICT (empresa_id, usuario_id) DO NOTHING;

SELECT set_config('app.empresa_id', '', true);
