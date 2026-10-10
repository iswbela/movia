-- Enviar as alterações da escala do dia aos motoristas (demanda 015c). O Movia não envia nada sozinho: a
-- pessoa copia a mensagem ou abre o WhatsApp e, depois, marca as alterações como enviadas. Cada "Marcar
-- como enviadas" vira uma linha de envio (quem, quando, quantas alterações, os motoristas e o texto), e
-- as alterações daquela prévia passam a apontar para ele. Antes do envio, uma ação pode ser desfeita: a
-- linha fica marcada como desfeita, nunca é apagada (ADR-010). A V40 é da 010 e a V41 da 026b.
CREATE TABLE movia.escala_envio (
    id           uuid          PRIMARY KEY,
    empresa_id   uuid          NOT NULL REFERENCES movia.empresa (id),
    dia          date          NOT NULL,
    -- A ordem de gravação, para achar o último envio do dia mesmo com a mesma hora.
    ordem        bigint        GENERATED ALWAYS AS IDENTITY,
    autor_id     uuid,
    autor_nome   varchar(120)  NOT NULL,
    enviado_em   timestamptz   NOT NULL,
    quantidade   integer       NOT NULL CHECK (quantidade > 0),
    -- "Bruno Carvalho e Vinícius Lima".
    motoristas   text          NOT NULL,
    -- A mensagem como estava na prévia (fica aqui, não no histórico).
    texto        text          NOT NULL
);

CREATE INDEX escala_envio_dia_idx ON movia.escala_envio (empresa_id, dia);

ALTER TABLE movia.escala_envio ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.escala_envio FORCE ROW LEVEL SECURITY;
CREATE POLICY escala_envio_isolamento ON movia.escala_envio
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro do envio não muda nem se apaga.
REVOKE UPDATE, DELETE ON movia.escala_envio FROM ${papelApp};

-- A ordem de gravação das alterações (as da mesma hora também), o envio e o desfazer.
ALTER TABLE movia.escala_alteracao
    ADD COLUMN ordem         bigint        GENERATED ALWAYS AS IDENTITY,
    ADD COLUMN envio_id      uuid          REFERENCES movia.escala_envio (id),
    ADD COLUMN desfeita_em   timestamptz,
    ADD COLUMN desfeita_por  varchar(120),
    ADD CONSTRAINT escala_alteracao_enviada_ou_desfeita_ck CHECK (enviada_em IS NULL OR desfeita_em IS NULL);

CREATE INDEX escala_alteracao_envio_idx ON movia.escala_alteracao (empresa_id, envio_id);

-- Um afastamento ativo por viagem: depois de desfeito, pode ser afastado de novo.
DROP INDEX movia.escala_alteracao_afastamento_uk;
CREATE UNIQUE INDEX escala_alteracao_afastamento_uk ON movia.escala_alteracao (empresa_id, viagem_id)
    WHERE tipo = 'afastamento' AND desfeita_em IS NULL;

-- Para desfazer:
--   DROP INDEX movia.escala_alteracao_afastamento_uk;
--   CREATE UNIQUE INDEX escala_alteracao_afastamento_uk ON movia.escala_alteracao (empresa_id, viagem_id)
--       WHERE tipo = 'afastamento';
--   DROP INDEX movia.escala_alteracao_envio_idx;
--   ALTER TABLE movia.escala_alteracao DROP CONSTRAINT escala_alteracao_enviada_ou_desfeita_ck,
--       DROP COLUMN desfeita_por, DROP COLUMN desfeita_em, DROP COLUMN envio_id, DROP COLUMN ordem;
--   DROP TABLE movia.escala_envio;
