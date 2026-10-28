-- Fotos do ônibus (demanda 054): até três, uma por posição da galeria da ficha (frente, lateral e interior).
-- Toda foto enviada fica registrada e o arquivo continua no object storage, pela chave gerada pela aplicação
-- (ADR-010 e ADR-024): trocar ou excluir só marca quando ela saiu da galeria (retirada_em).
CREATE TABLE movia.veiculo_foto (
    id                uuid          PRIMARY KEY,
    empresa_id        uuid          NOT NULL REFERENCES movia.empresa (id),
    veiculo_id        uuid          NOT NULL REFERENCES movia.veiculo (id),
    posicao           varchar(10)   NOT NULL CHECK (posicao IN ('frente', 'lateral', 'interior')),
    chave             varchar(200)  NOT NULL,
    tipo              varchar(20)   NOT NULL CHECK (tipo IN ('image/png', 'image/jpeg')),
    tamanho           integer       NOT NULL CHECK (tamanho > 0 AND tamanho <= 10485760),
    enviada_por       uuid,
    enviada_por_nome  varchar(120)  NOT NULL,
    enviada_em        timestamptz   NOT NULL DEFAULT now(),
    retirada_em       timestamptz,
    CONSTRAINT veiculo_foto_retirada_ck CHECK (retirada_em IS NULL OR retirada_em >= enviada_em)
);

-- Uma foto atual por posição de cada ônibus.
CREATE UNIQUE INDEX veiculo_foto_atual_uk ON movia.veiculo_foto (empresa_id, veiculo_id, posicao)
    WHERE retirada_em IS NULL;
CREATE INDEX veiculo_foto_veiculo_ix ON movia.veiculo_foto (empresa_id, veiculo_id);

ALTER TABLE movia.veiculo_foto ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.veiculo_foto FORCE ROW LEVEL SECURITY;
CREATE POLICY veiculo_foto_isolamento ON movia.veiculo_foto
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro da foto é imutável: a aplicação só marca a retirada e nunca apaga.
REVOKE UPDATE, DELETE ON movia.veiculo_foto FROM ${papelApp};
GRANT UPDATE (retirada_em) ON movia.veiculo_foto TO ${papelApp};

-- Para desfazer:
--   DROP TABLE movia.veiculo_foto;
