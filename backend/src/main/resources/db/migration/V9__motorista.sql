-- Motoristas (demanda 013a). Tabela de negócio, isolada por empresa. CPF e número da CNH só com
-- os dígitos e únicos na empresa (a mesma pessoa pode estar em duas empresas).
CREATE TABLE movia.motorista (
    id                 uuid         PRIMARY KEY,
    empresa_id         uuid         NOT NULL REFERENCES movia.empresa (id),
    nome               varchar(120) NOT NULL CHECK (btrim(nome) <> ''),
    cpf                varchar(11)  NOT NULL CHECK (cpf ~ '^[0-9]{11}$'),
    telefone           varchar(11)  NOT NULL CHECK (telefone ~ '^[0-9]{10,11}$'),
    cnh_numero         varchar(11)  NOT NULL CHECK (cnh_numero ~ '^[0-9]{11}$'),
    cnh_categoria      varchar(1)   NOT NULL CHECK (cnh_categoria IN ('D', 'E')),
    admissao           date,
    criado_em          timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT motorista_cpf_uk UNIQUE (empresa_id, cpf),
    CONSTRAINT motorista_cnh_uk UNIQUE (empresa_id, cnh_numero)
);

ALTER TABLE movia.motorista ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.motorista FORCE ROW LEVEL SECURITY;

CREATE POLICY motorista_isolamento ON movia.motorista
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O histórico ganha a leitura de dado sensível ("mostrar CPF"). A lista inclui a reativação, que
-- também entra com a demanda 006, para esta migração valer com ou sem ela.
ALTER TABLE movia.historico DROP CONSTRAINT historico_operacao_check;
ALTER TABLE movia.historico ADD CONSTRAINT historico_operacao_check
    CHECK (operacao IN ('criacao', 'alteracao', 'desativacao', 'reativacao', 'cancelamento', 'exclusao', 'entrada',
                        'escolha_empresa', 'saida', 'sessao_expirada', 'leitura'));
