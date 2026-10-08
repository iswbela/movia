-- Demanda 006: desativar e reativar ônibus (ADR-010) e proteção contra edição simultânea.
ALTER TABLE movia.veiculo
    ADD COLUMN desativado_em      timestamptz,
    ADD COLUMN motivo_desativacao varchar(20) CHECK (motivo_desativacao IN ('vendido', 'sucata', 'devolvido')),
    ADD COLUMN versao             integer     NOT NULL DEFAULT 0,
    ADD CONSTRAINT veiculo_desativacao_coerente CHECK (
        (ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL)
        OR (NOT ativo AND desativado_em IS NOT NULL AND motivo_desativacao IS NOT NULL));

-- O histórico ganha a operação de reativação.
ALTER TABLE movia.historico DROP CONSTRAINT historico_operacao_check;
ALTER TABLE movia.historico ADD CONSTRAINT historico_operacao_check
    CHECK (operacao IN ('criacao', 'alteracao', 'desativacao', 'reativacao', 'cancelamento', 'exclusao', 'entrada',
                        'escolha_empresa', 'saida', 'sessao_expirada'));
