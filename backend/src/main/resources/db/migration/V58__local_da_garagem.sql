-- Local da garagem de cada empresa (demanda 040, RN-3): onde o Mapa põe os ônibus na garagem, na oficina e
-- parados por documento. Tabela de negócio, isolada por empresa. Uma garagem por empresa nesta fase (mais de
-- uma fica fora do escopo); sem tela de cadastro ainda: só o seed preenche.
CREATE TABLE movia.garagem (
    id          uuid           PRIMARY KEY,
    empresa_id  uuid           NOT NULL REFERENCES movia.empresa (id),
    nome        varchar(120)   NOT NULL CHECK (btrim(nome) <> ''),
    descricao   varchar(200),
    latitude    numeric(9,6)   NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude   numeric(9,6)   NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    criado_em   timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT garagem_empresa_uk UNIQUE (empresa_id)
);

ALTER TABLE movia.garagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.garagem FORCE ROW LEVEL SECURITY;
CREATE POLICY garagem_isolamento ON movia.garagem
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Para desfazer: DROP TABLE movia.garagem;
