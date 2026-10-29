---
id: SCRUM-6
titulo: Desativar vínculos anteriores ao tornar admin Movia
status: em_revisao
criada_em: 2026-10-29
---

# SCRUM-6 — Permissão administrador

## Escopo e regras

Origem: https://isacisneirosdev.atlassian.net/browse/SCRUM-6.
A caixa Admin Movia, o acesso a todos os clientes e as ações de dar/retirar a marca já existem (050c).
Esta demanda substitui a regra de preservação dos vínculos ativos da 050c RN-7 e CA-6.

- Dar a marca desativa os vínculos ativos anteriores, inclusive em clientes inativos, sem apagar perfis nem histórico.
- Vínculos já desativados mantêm seus motivos e datas.
- A marca e a desativação são uma transação só, com registro no histórico de cada cliente e encerramento das sessões.
- Retirar a marca mantém os vínculos desativados. Decisão confirmada pela Isabela em 29/10/2026.
- Um admin Movia não recebe novos vínculos nem reativa os antigos. Após retirar a marca, a concessão/reativação explícita volta a ser permitida.
- As mesmas regras valem para Tornar admin Movia, Novo usuário com e-mail existente e a rota anterior de cadastro de admins.

## Plano técnico

- `ServicoDeAdmins`: desativação por cliente na transação da promoção, via `TrocaDeEmpresa`, com RLS e auditoria.
- Migração V79: função restrita para bloquear a linha da conta durante concessão, edição ou reativação de vínculos. A promoção usa o mesmo bloqueio ao atualizar a marca, evitando permissões concorrentes.
- Interface: confirmações explicam a desativação e a ausência de restauração automática; linhas de vínculos de admins Movia ficam sem ações de acesso.
- Preservar identidade, senha, perfis, isolamento e autorizações existentes.

## Validação

- `AdminsEUsuariosDoClienteTest`: cadastro por e-mail existente, caixa Admin Movia, vínculos em vários clientes, cliente inativo, senha preservada, acesso global, recusa de vínculo/reativação enquanto admin e reativação explícita após retirar a marca.
- `UsuariosDeTodosOsClientesComOSeedTest`: promoção pela lista, sessões encerradas, vínculo desativado, auditoria e retirada sem restauração.
- `usuarios-050c.spec.ts`: caixa e seção desabilitada existentes, confirmações atualizadas e vínculo antigo sem ações enquanto admin.
- Resultados finais em `docs/qa/SCRUM-6-permissao-administrador.md`.
