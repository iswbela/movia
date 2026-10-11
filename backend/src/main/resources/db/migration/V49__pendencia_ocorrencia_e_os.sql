-- Demanda 016c: a pendência ligada à ocorrência e à OS, dar como resolvida ou cancelar, e a OS da
-- ocorrência por referência (até aqui era o texto "OS-0241", V23). As ligações levam o empresa_id na
-- chave estrangeira: o banco recusa ligar registros de empresas diferentes (RN-11), porque a checagem
-- da chave estrangeira não passa pelo RLS.

-- O par (empresa_id, id) como alvo das chaves estrangeiras compostas.
ALTER TABLE movia.ocorrencia ADD CONSTRAINT ocorrencia_empresa_id_uk UNIQUE (empresa_id, id);
ALTER TABLE movia.ordem_servico ADD CONSTRAINT ordem_servico_empresa_id_uk UNIQUE (empresa_id, id);

-- A pendência: a ocorrência (no máximo uma pendência por ocorrência) e o conserto (OS), ambos opcionais;
-- quem deu como resolvida ou cancelou, quando e o texto ("O que foi feito?" ou o motivo); e quando a
-- solução sugerida foi aplicada ("Resolver agora"), para o aviso do cancelamento (RN-9).
ALTER TABLE movia.pendencia
    ADD COLUMN ocorrencia_id       uuid,
    ADD COLUMN os_id               uuid,
    ADD COLUMN encerrada_por       uuid,
    ADD COLUMN encerrada_por_nome  varchar(120),
    ADD COLUMN encerrada_em        timestamptz,
    ADD COLUMN encerramento        varchar(300),
    ADD COLUMN solucao_aplicada_em timestamptz,
    ADD CONSTRAINT pendencia_ocorrencia_fk FOREIGN KEY (empresa_id, ocorrencia_id)
        REFERENCES movia.ocorrencia (empresa_id, id),
    ADD CONSTRAINT pendencia_os_fk FOREIGN KEY (empresa_id, os_id)
        REFERENCES movia.ordem_servico (empresa_id, id),
    ADD CONSTRAINT pendencia_encerrada_ck CHECK (
        (status IN ('resolvida', 'cancelada')) = (encerrada_em IS NOT NULL)
        AND (encerrada_em IS NULL) = (encerramento IS NULL)
        AND (encerrada_em IS NULL) = (encerrada_por_nome IS NULL));

CREATE UNIQUE INDEX pendencia_ocorrencia_uk ON movia.pendencia (empresa_id, ocorrencia_id)
    WHERE ocorrencia_id IS NOT NULL;
CREATE INDEX pendencia_os_idx ON movia.pendencia (empresa_id, os_id) WHERE os_id IS NOT NULL;

-- A ocorrência aponta para a OS por referência.
ALTER TABLE movia.ocorrencia
    ADD COLUMN os_id uuid,
    ADD CONSTRAINT ocorrencia_os_fk FOREIGN KEY (empresa_id, os_id)
        REFERENCES movia.ordem_servico (empresa_id, id);

CREATE INDEX ocorrencia_os_idx ON movia.ocorrencia (empresa_id, os_id) WHERE os_id IS NOT NULL;

-- O texto "OS-0241" vira a referência à OS 241 da mesma empresa, empresa por empresa (o RLS está
-- forçado também para o dono). Texto que não acha a OS fica sem ligação.
DO $$
DECLARE
    e record;
BEGIN
    FOR e IN SELECT id FROM movia.listar_empresas() LOOP
        PERFORM set_config('app.empresa_id', e.id::text, true);
        UPDATE movia.ocorrencia o
           SET os_id = os.id
          FROM movia.ordem_servico os
         WHERE os.empresa_id = o.empresa_id
           AND o.os ~ '^OS-[0-9]+$'
           AND os.numero = substring(o.os FROM 4)::integer;
    END LOOP;
    PERFORM set_config('app.empresa_id', '', true);
END
$$;

-- Depois disso o texto deixa de ser a fonte: a API devolve o número e o id pela referência.
ALTER TABLE movia.ocorrencia DROP COLUMN os;

-- Para desfazer:
--   ALTER TABLE movia.ocorrencia ADD COLUMN os varchar(20);
--   (empresa por empresa) UPDATE movia.ocorrencia o SET os = 'OS-' || lpad(os.numero::text, 4, '0')
--       FROM movia.ordem_servico os WHERE os.id = o.os_id;
--   DROP INDEX movia.ocorrencia_os_idx;
--   ALTER TABLE movia.ocorrencia DROP CONSTRAINT ocorrencia_os_fk, DROP COLUMN os_id;
--   DROP INDEX movia.pendencia_os_idx;
--   DROP INDEX movia.pendencia_ocorrencia_uk;
--   ALTER TABLE movia.pendencia DROP CONSTRAINT pendencia_encerrada_ck, DROP CONSTRAINT pendencia_os_fk,
--       DROP CONSTRAINT pendencia_ocorrencia_fk, DROP COLUMN solucao_aplicada_em, DROP COLUMN encerramento,
--       DROP COLUMN encerrada_em, DROP COLUMN encerrada_por_nome, DROP COLUMN encerrada_por,
--       DROP COLUMN os_id, DROP COLUMN ocorrencia_id;
--   ALTER TABLE movia.ordem_servico DROP CONSTRAINT ordem_servico_empresa_id_uk;
--   ALTER TABLE movia.ocorrencia DROP CONSTRAINT ocorrencia_empresa_id_uk;
