-- Resumo diário por e-mail e link público para o WhatsApp (demanda 020, ADR-034): a escolha de cada pessoa, a
-- fotografia do Início de cada perfil às 05:00 e o registro de cada envio. As três tabelas são de negócio:
-- empresa_id, RLS forçado, política pela empresa do contexto e índice começando por empresa_id.

-- Quem ligou ou desligou o resumo, por pessoa e empresa (RN-2 e RN-3). Sem linha, vale o padrão do perfil:
-- ligado para administrador e diretor, desligado para os outros. O histórico fica em movia.historico.
CREATE TABLE movia.resumo_escolha (
    empresa_id  uuid        NOT NULL REFERENCES movia.empresa (id),
    usuario_id  uuid        NOT NULL REFERENCES movia.usuario (id),
    ligado      boolean     NOT NULL,
    alterado_em timestamptz NOT NULL,
    PRIMARY KEY (empresa_id, usuario_id)
);

ALTER TABLE movia.resumo_escolha ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.resumo_escolha FORCE ROW LEVEL SECURITY;
CREATE POLICY resumo_escolha_isolamento ON movia.resumo_escolha
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- A escolha muda, mas não se apaga.
REVOKE DELETE ON movia.resumo_escolha FROM ${papelApp};

-- A fotografia do Início de um perfil num dia (RN-4): o conteúdo já vem sem dado sensível (RN-6) e é o mesmo no
-- e-mail, no texto do WhatsApp e no link público. Uma por empresa, dia e perfil.
CREATE TABLE movia.resumo_fotografia (
    id         uuid        PRIMARY KEY,
    empresa_id uuid        NOT NULL REFERENCES movia.empresa (id),
    dia        date        NOT NULL,
    perfil     varchar(20) NOT NULL,
    gerado_em  timestamptz NOT NULL,
    -- Fim do dia do resumo em São Paulo: o link vale até aqui (RN-10).
    expira_em  timestamptz NOT NULL,
    conteudo   jsonb       NOT NULL,
    CONSTRAINT resumo_fotografia_dia_uk UNIQUE (empresa_id, dia, perfil),
    CONSTRAINT resumo_fotografia_empresa_uk UNIQUE (empresa_id, id)
);

ALTER TABLE movia.resumo_fotografia ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.resumo_fotografia FORCE ROW LEVEL SECURITY;
CREATE POLICY resumo_fotografia_isolamento ON movia.resumo_fotografia
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- A fotografia não muda nem se apaga.
REVOKE UPDATE, DELETE ON movia.resumo_fotografia FROM ${papelApp};

-- Um envio por pessoa, empresa e dia (RN-8): pendente até sair, com nova tentativa a cada 15 minutos até o fim da
-- janela, e "falhou" depois dela. O e-mail não fica gravado aqui: sai da conta na hora do envio.
CREATE TABLE movia.resumo_envio (
    id                   uuid        PRIMARY KEY,
    empresa_id           uuid        NOT NULL REFERENCES movia.empresa (id),
    usuario_id           uuid        NOT NULL REFERENCES movia.usuario (id),
    dia                  date        NOT NULL,
    fotografia_id        uuid        NOT NULL,
    situacao             varchar(10) NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente', 'enviado', 'falhou')),
    tentativas           integer     NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
    proxima_tentativa_em timestamptz NOT NULL,
    tentar_ate           timestamptz NOT NULL,
    enviado_em           timestamptz,
    criado_em            timestamptz NOT NULL,
    CONSTRAINT resumo_envio_dia_uk UNIQUE (empresa_id, usuario_id, dia),
    CONSTRAINT resumo_envio_fotografia_fk FOREIGN KEY (empresa_id, fotografia_id)
        REFERENCES movia.resumo_fotografia (empresa_id, id),
    CONSTRAINT resumo_envio_enviado_coerente CHECK ((situacao = 'enviado') = (enviado_em IS NOT NULL))
);

CREATE INDEX resumo_envio_pendente_idx ON movia.resumo_envio (empresa_id, situacao, proxima_tentativa_em);

ALTER TABLE movia.resumo_envio ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.resumo_envio FORCE ROW LEVEL SECURITY;
CREATE POLICY resumo_envio_isolamento ON movia.resumo_envio
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O registro do envio não se apaga.
REVOKE DELETE ON movia.resumo_envio FROM ${papelApp};

-- Para desfazer:
--   DROP TABLE movia.resumo_envio;
--   DROP TABLE movia.resumo_fotografia;
--   DROP TABLE movia.resumo_escolha;
