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

-- Vínculos, cada um inserido no contexto da própria empresa (respeita o RLS), com o perfil padrão de cada pessoa
-- (050a): o vínculo e os perfis dele entram na mesma transação, porque o banco recusa vínculo sem perfil.
SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
WITH novo (id, usuario_id, perfil) AS (VALUES
    ('9c5a2f00-0000-4000-8000-000000000101'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000001'::uuid, 'diretor'),
    ('9c5a2f00-0000-4000-8000-000000000102'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000002'::uuid, 'administrativo'),
    ('9c5a2f00-0000-4000-8000-000000000103'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000003'::uuid, 'trafego'),
    ('9c5a2f00-0000-4000-8000-000000000104'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000004'::uuid, 'manutencao'),
    ('9c5a2f00-0000-4000-8000-000000000105'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000005'::uuid, 'cliente'),
    -- Administrador (demanda 006, RN-32): só na Homologação.
    ('9c5a2f00-0000-4000-8000-000000000107'::uuid, '7b3e9d10-5a1c-4c2e-8f00-000000000007'::uuid, 'administrador')
), vinculos AS (
    INSERT INTO movia.vinculo (id, empresa_id, usuario_id)
    SELECT n.id, '6f1c2a40-1e55-4a7a-9c1d-000000000001', n.usuario_id FROM novo n
    ON CONFLICT (empresa_id, usuario_id) DO NOTHING
    RETURNING id
)
INSERT INTO movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
SELECT p.empresa_id, v.id, p.id
  FROM vinculos v
  JOIN novo n ON n.id = v.id
  JOIN movia.perfil p ON p.empresa_id = '6f1c2a40-1e55-4a7a-9c1d-000000000001' AND p.codigo = n.perfil;

-- Equipe Movia: admin do sistema (demanda 007, RN-14). O acesso vem da marca, não de vínculo.
UPDATE movia.usuario SET admin_sistema = true WHERE id = '7b3e9d10-5a1c-4c2e-8f00-000000000006';

-- Nos bancos que já tinham o seed da 002, os vínculos antigos da equipe Movia ficam inativos,
-- cada um no contexto da própria empresa (respeita o RLS).
DO $$
DECLARE
    v_empresa uuid;
BEGIN
    FOR v_empresa IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', v_empresa::text, true);
        UPDATE movia.vinculo SET ativo = false
         WHERE empresa_id = v_empresa AND usuario_id = '7b3e9d10-5a1c-4c2e-8f00-000000000006' AND ativo;
    END LOOP;
END $$;

SELECT set_config('app.empresa_id', '', true);
