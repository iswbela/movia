-- Demanda 013b: desativar e reativar motorista (ADR-010) e proteção contra edição simultânea.
-- Vem depois da V9 (motoristas, 013a). As operações "desativacao" e "reativacao" do histórico já existem.
ALTER TABLE movia.motorista
    ADD COLUMN ativo              boolean     NOT NULL DEFAULT true,
    ADD COLUMN desativado_em      timestamptz,
    ADD COLUMN motivo_desativacao varchar(20) CHECK (motivo_desativacao IN ('saiu_da_empresa', 'mudou_de_funcao',
                                                                          'cadastro_por_engano', 'outros')),
    ADD COLUMN versao             integer     NOT NULL DEFAULT 0,
    ADD CONSTRAINT motorista_desativacao_coerente CHECK (
        (ativo AND desativado_em IS NULL AND motivo_desativacao IS NULL)
        OR (NOT ativo AND desativado_em IS NOT NULL AND motivo_desativacao IS NOT NULL));
