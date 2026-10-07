-- Usuários, vínculos e perfis (demanda 002).

-- Identidade global (ADR-016): um usuário atravessa empresas, então esta tabela não tem
-- empresa_id nem RLS. Ela não guarda dado de negócio e fica trancada para a aplicação: só é
-- lida pelas funções de autenticação abaixo.
CREATE TABLE movia.usuario (
    id         uuid         PRIMARY KEY,
    nome       varchar(120) NOT NULL,
    email      varchar(254) NOT NULL,
    senha_hash varchar(200) NOT NULL,
    ativo      boolean      NOT NULL DEFAULT true,
    criado_em  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT usuario_email_normalizado CHECK (email = lower(btrim(email)))
);

CREATE UNIQUE INDEX usuario_email_uk ON movia.usuario (email);

REVOKE ALL ON movia.usuario FROM ${papelApp};

-- Vínculo: o acesso de um usuário a uma empresa, com o perfil que vale nela. Tabela de negócio.
CREATE TABLE movia.vinculo (
    id         uuid        PRIMARY KEY,
    empresa_id uuid        NOT NULL REFERENCES movia.empresa (id),
    usuario_id uuid        NOT NULL REFERENCES movia.usuario (id),
    perfil     varchar(20) NOT NULL CHECK (perfil IN ('administrador', 'diretor', 'administrativo',
                                                      'trafego', 'manutencao', 'motorista', 'cliente')),
    ativo      boolean     NOT NULL DEFAULT true,
    criado_em  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT vinculo_empresa_usuario_uk UNIQUE (empresa_id, usuario_id)
);

CREATE INDEX vinculo_usuario_idx ON movia.vinculo (usuario_id);

ALTER TABLE movia.vinculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.vinculo FORCE ROW LEVEL SECURITY;

CREATE POLICY vinculo_isolamento ON movia.vinculo
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- Leitura sem filtro só para o dono, que é quem roda as funções privilegiadas abaixo.
CREATE POLICY vinculo_leitura_privilegiada ON movia.vinculo
    FOR SELECT TO CURRENT_USER
    USING (true);

-- Credencial pelo e-mail normalizado. Única leitura da tabela de usuários pela aplicação.
CREATE FUNCTION movia.credencial_por_email(p_email text)
    RETURNS TABLE (id uuid, nome varchar, senha_hash varchar, ativo boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$ SELECT u.id, u.nome, u.senha_hash, u.ativo FROM movia.usuario u WHERE u.email = lower(btrim(p_email)) $$;

-- Empresas ativas em que o usuário tem vínculo ativo, com o perfil de cada uma (RN-8 da 002).
CREATE FUNCTION movia.empresas_do_usuario(p_usuario uuid)
    RETURNS TABLE (id uuid, codigo varchar, nome varchar, perfil varchar)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT e.id, e.codigo, e.nome, v.perfil
      FROM movia.vinculo v
      JOIN movia.empresa e ON e.id = v.empresa_id
     WHERE v.usuario_id = p_usuario AND v.ativo AND e.ativa
     ORDER BY e.nome
$$;

-- A quem procurar na empresa do contexto: o primeiro diretor ativo em ordem alfabética.
CREATE FUNCTION movia.contato_da_empresa()
    RETURNS varchar
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT u.nome
      FROM movia.vinculo v
      JOIN movia.usuario u ON u.id = v.usuario_id
     WHERE v.empresa_id = movia.empresa_atual() AND v.perfil = 'diretor' AND v.ativo AND u.ativo
     ORDER BY u.nome
     LIMIT 1
$$;

REVOKE ALL ON FUNCTION movia.credencial_por_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.empresas_do_usuario(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION movia.contato_da_empresa() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.credencial_por_email(text) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.empresas_do_usuario(uuid) TO ${papelApp};
GRANT EXECUTE ON FUNCTION movia.contato_da_empresa() TO ${papelApp};
