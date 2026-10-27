-- Local da garagem da Homologação (040, RN-3), só no perfil "local". Nome, descrição e coordenadas
-- fictícias, tiradas do design (Mapa.html, SITES.garagem). Inserido no contexto da empresa (RLS).

SELECT set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true);
INSERT INTO movia.garagem (id, empresa_id, nome, descricao, latitude, longitude) VALUES
    ('0a4c7e2b-6d1f-5b3a-9e8c-040000000001', '6f1c2a40-1e55-4a7a-9c1d-000000000001', 'Garagem Homologação',
     'Contagem · pátio e oficina própria', -19.9300, -44.0700)
ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome;

SELECT set_config('app.empresa_id', '', true);
