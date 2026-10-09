-- Demanda 011c: RENAVAM e chassi do ônibus (dados sensíveis, mascarados na leitura) e os arquivos
-- que um documento teve antes de ter o arquivo substituído no painel. Nada se apaga (ADR-010).

ALTER TABLE movia.veiculo
    ADD COLUMN renavam varchar(11),
    ADD COLUMN chassi  varchar(17),
    ADD CONSTRAINT veiculo_renavam_formato CHECK (renavam ~ '^[0-9]{11}$'),
    ADD CONSTRAINT veiculo_chassi_formato CHECK (chassi ~ '^[A-HJ-NPR-Z0-9]{17}$');

-- Únicos na empresa, contando os desativados (RN-2).
CREATE UNIQUE INDEX veiculo_renavam_uk ON movia.veiculo (empresa_id, renavam) WHERE renavam IS NOT NULL;
CREATE UNIQUE INDEX veiculo_chassi_uk ON movia.veiculo (empresa_id, chassi) WHERE chassi IS NOT NULL;

CREATE TABLE movia.documento_arquivo_anterior (
    id              uuid         PRIMARY KEY,
    empresa_id      uuid         NOT NULL REFERENCES movia.empresa (id),
    documento_id    uuid         NOT NULL REFERENCES movia.documento (id),
    arquivo_chave   varchar(200) NOT NULL,
    arquivo_nome    varchar(120) NOT NULL,
    arquivo_tipo    varchar(40)  NOT NULL CHECK (arquivo_tipo IN ('application/pdf', 'image/jpeg', 'image/png')),
    arquivo_tamanho integer      NOT NULL CHECK (arquivo_tamanho > 0),
    substituido_em  timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX documento_arquivo_anterior_documento_idx ON movia.documento_arquivo_anterior (empresa_id, documento_id);

ALTER TABLE movia.documento_arquivo_anterior ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.documento_arquivo_anterior FORCE ROW LEVEL SECURITY;
CREATE POLICY documento_arquivo_anterior_isolamento ON movia.documento_arquivo_anterior
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());
