-- Demanda 017b: a pendência de prazo, aberta e encerrada pela "Conferência de prazos", e o registro de
-- cada execução da conferência (era a V55; renumerada para depois da V58, que entrou antes na main).
--
-- A pendência de prazo (RN-10): tipo "prazo", origem "regra", categoria "documento" ou "preventiva", a
-- fonte (o documento ou o item do plano) e o alvo (o dono do documento ou o ônibus do item). As ligações
-- levam o empresa_id na chave estrangeira, como na V49: o banco recusa ligar registros de empresas
-- diferentes, porque a checagem da chave estrangeira não passa pelo RLS.

-- O par (empresa_id, id) como alvo das chaves estrangeiras compostas.
ALTER TABLE movia.documento ADD CONSTRAINT documento_empresa_id_uk UNIQUE (empresa_id, id);
ALTER TABLE movia.plano_preventivo ADD CONSTRAINT plano_preventivo_empresa_id_uk UNIQUE (empresa_id, id);
ALTER TABLE movia.veiculo ADD CONSTRAINT veiculo_empresa_id_uk UNIQUE (empresa_id, id);
ALTER TABLE movia.motorista ADD CONSTRAINT motorista_empresa_id_uk UNIQUE (empresa_id, id);

-- As categorias do prazo só valem no tipo prazo, e as do problema só no tipo problema.
ALTER TABLE movia.pendencia DROP CONSTRAINT pendencia_categoria_check;
ALTER TABLE movia.pendencia
    ADD CONSTRAINT pendencia_categoria_check CHECK (
        (tipo = 'problema' AND categoria IN ('pneu_furado', 'quebrou', 'ar_condicionado', 'motorista_faltou',
                                             'acidente', 'abastecer', 'outro'))
        OR (tipo = 'prazo' AND origem = 'regra' AND categoria IN ('documento', 'preventiva')));

-- O sistema abre o prazo: "avisada por" fica vazia (RN-10), e só no prazo.
ALTER TABLE movia.pendencia ALTER COLUMN avisada_por DROP NOT NULL;
ALTER TABLE movia.pendencia ALTER COLUMN avisada_por_nome DROP NOT NULL;

ALTER TABLE movia.pendencia
    ADD COLUMN documento_id        uuid,
    ADD COLUMN plano_preventivo_id uuid,
    ADD CONSTRAINT pendencia_documento_fk FOREIGN KEY (empresa_id, documento_id)
        REFERENCES movia.documento (empresa_id, id),
    ADD CONSTRAINT pendencia_plano_preventivo_fk FOREIGN KEY (empresa_id, plano_preventivo_id)
        REFERENCES movia.plano_preventivo (empresa_id, id),
    -- O alvo também é da mesma empresa.
    ADD CONSTRAINT pendencia_veiculo_empresa_fk FOREIGN KEY (empresa_id, veiculo_id)
        REFERENCES movia.veiculo (empresa_id, id),
    ADD CONSTRAINT pendencia_motorista_empresa_fk FOREIGN KEY (empresa_id, motorista_id)
        REFERENCES movia.motorista (empresa_id, id),
    -- Prazo: exatamente uma fonte, a da categoria; problema: nenhuma.
    ADD CONSTRAINT pendencia_fonte_ck CHECK (
        CASE WHEN tipo = 'prazo'
             THEN (categoria = 'documento' AND documento_id IS NOT NULL AND plano_preventivo_id IS NULL)
               OR (categoria = 'preventiva' AND plano_preventivo_id IS NOT NULL AND documento_id IS NULL
                   AND veiculo_id IS NOT NULL)
             ELSE documento_id IS NULL AND plano_preventivo_id IS NULL
        END),
    -- O prazo nunca impede rodar: quem tira da escala é o documento vencido (011a, 011b, 015a).
    ADD CONSTRAINT pendencia_prazo_roda_ck CHECK (tipo <> 'prazo' OR NOT impede_rodar),
    ADD CONSTRAINT pendencia_avisada_por_ck CHECK (
        (tipo = 'prazo') = (avisada_por IS NULL) AND (tipo = 'prazo') = (avisada_por_nome IS NULL));

-- RN-8: no máximo uma pendência de prazo aberta por documento e por item do plano, garantido pelo banco,
-- mesmo com duas conferências ao mesmo tempo ou mais de uma instância da aplicação.
CREATE UNIQUE INDEX pendencia_prazo_documento_uk ON movia.pendencia (empresa_id, documento_id)
    WHERE documento_id IS NOT NULL AND status IN ('aberta', 'em_andamento');
CREATE UNIQUE INDEX pendencia_prazo_plano_uk ON movia.pendencia (empresa_id, plano_preventivo_id)
    WHERE plano_preventivo_id IS NOT NULL AND status IN ('aberta', 'em_andamento');
CREATE INDEX pendencia_tipo_idx ON movia.pendencia (empresa_id, tipo, status);

-- RN-14: cada conferência de cada empresa, concluída ou não. Nunca é alterada nem apagada pela aplicação.
-- Na falha, só uma mensagem curta e técnica, sem dado pessoal; o detalhe do erro vai para o log.
CREATE TABLE movia.conferencia_de_prazos (
    id               uuid          PRIMARY KEY,
    empresa_id       uuid          NOT NULL REFERENCES movia.empresa (id),
    dia              date          NOT NULL,
    iniciada_em      timestamptz   NOT NULL,
    terminada_em     timestamptz   NOT NULL,
    inicio           varchar(10)   NOT NULL CHECK (inicio IN ('agendada', 'repeticao', 'pedida')),
    pedida_por       uuid,
    pedida_por_nome  varchar(120),
    resultado        varchar(10)   NOT NULL CHECK (resultado IN ('concluida', 'falhou')),
    abertas          integer       NOT NULL DEFAULT 0 CHECK (abertas >= 0),
    encerradas       integer       NOT NULL DEFAULT 0 CHECK (encerradas >= 0),
    mantidas         integer       NOT NULL DEFAULT 0 CHECK (mantidas >= 0),
    falha            varchar(200),
    CONSTRAINT conferencia_de_prazos_pedida_ck CHECK ((inicio = 'pedida') = (pedida_por_nome IS NOT NULL)),
    CONSTRAINT conferencia_de_prazos_falha_ck CHECK ((resultado = 'falhou') = (falha IS NOT NULL)),
    CONSTRAINT conferencia_de_prazos_tempo_ck CHECK (terminada_em >= iniciada_em)
);

CREATE INDEX conferencia_de_prazos_dia_idx ON movia.conferencia_de_prazos (empresa_id, dia, iniciada_em DESC);
CREATE INDEX conferencia_de_prazos_concluida_idx ON movia.conferencia_de_prazos (empresa_id, iniciada_em DESC)
    WHERE resultado = 'concluida';

ALTER TABLE movia.conferencia_de_prazos ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.conferencia_de_prazos FORCE ROW LEVEL SECURITY;
CREATE POLICY conferencia_de_prazos_isolamento ON movia.conferencia_de_prazos
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

REVOKE UPDATE, DELETE, TRUNCATE ON movia.conferencia_de_prazos FROM ${papelApp};

-- Para desfazer (as pendências de prazo precisam sair antes, com o histórico delas):
--   DROP TABLE movia.conferencia_de_prazos;
--   DELETE FROM movia.pendencia WHERE tipo = 'prazo';
--   DROP INDEX movia.pendencia_tipo_idx;
--   DROP INDEX movia.pendencia_prazo_plano_uk;
--   DROP INDEX movia.pendencia_prazo_documento_uk;
--   ALTER TABLE movia.pendencia DROP CONSTRAINT pendencia_avisada_por_ck, DROP CONSTRAINT pendencia_prazo_roda_ck,
--       DROP CONSTRAINT pendencia_fonte_ck, DROP CONSTRAINT pendencia_motorista_empresa_fk,
--       DROP CONSTRAINT pendencia_veiculo_empresa_fk, DROP CONSTRAINT pendencia_plano_preventivo_fk,
--       DROP CONSTRAINT pendencia_documento_fk, DROP COLUMN plano_preventivo_id, DROP COLUMN documento_id;
--   ALTER TABLE movia.pendencia ALTER COLUMN avisada_por_nome SET NOT NULL, ALTER COLUMN avisada_por SET NOT NULL;
--   ALTER TABLE movia.pendencia DROP CONSTRAINT pendencia_categoria_check;
--   ALTER TABLE movia.pendencia ADD CONSTRAINT pendencia_categoria_check CHECK (categoria IN ('pneu_furado',
--       'quebrou', 'ar_condicionado', 'motorista_faltou', 'acidente', 'abastecer', 'outro'));
--   ALTER TABLE movia.motorista DROP CONSTRAINT motorista_empresa_id_uk;
--   ALTER TABLE movia.veiculo DROP CONSTRAINT veiculo_empresa_id_uk;
--   ALTER TABLE movia.plano_preventivo DROP CONSTRAINT plano_preventivo_empresa_id_uk;
--   ALTER TABLE movia.documento DROP CONSTRAINT documento_empresa_id_uk;
