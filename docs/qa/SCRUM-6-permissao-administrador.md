# SCRUM-6 — Permissão administrador

Data: 29/10/2026. Branch: `codex/scrum-6-admin-movia`.

## Critérios e evidências

| Critério do Jira | Evidência |
|---|---|
| Caixa Admin Movia | `usuarios-050c.spec.ts` CA-5 e o teste Chrome `scrum-6-admin-movia.spec.ts` |
| Marcar torna admin do sistema | `AdminsEUsuariosDoClienteTest.scrum6_checkboxDesativaTodosOsVinculos_eImpedeNovosAcessosEnquantoAdmin` e o fluxo Chrome |
| Impedir vínculos enquanto admin | Recusa pela API de cadastro do cliente; reativação recusada; formulário com os controles de cliente desabilitados |
| Acesso a todos os clientes | Testes de admin novo/existente, entrada em outro cliente com o rótulo Admin Movia, sem vínculo ativo |
| Desativar vínculos anteriores | Vários clientes, inclusive inativo; promoção pela lista e pelo e-mail existente; motivo registrado no histórico |
| Retirar não restaura vínculos | Testes de API e Chrome: vínculos continuam desativados, sessões terminam e reativação explícita volta a ser permitida |

## Verificações concluídas

- Frontend: lint, 1.412 testes e build de produção aprovados; após acrescentar a regressão, os 14 testes da tela Usuários passaram.
- Backend: 47 testes das cinco classes de usuários aprovados, sem falhas, erros ou testes ignorados. Inclui edição/desativação/reativação, API, marca de admin, auditoria, sessões e isolamento entre clientes.
- Chrome: `scrum-6-admin-movia.spec.ts` aprovado contra a aplicação local, com banco e armazenamento descartáveis.
- Reprodução do fluxo: com o ambiente local do README no ar, executar `npm run e2e -- e2e/scrum-6-admin-movia.spec.ts` em `frontend/`, definindo `MOVIA_SEED_SENHA`.
- Migração V79 aplicada em PostgreSQL real, com RLS ativo e a aplicação sem privilégios de dono.
- Nenhum teste desabilitado encontrado; `git diff --check` aprovado.
- GitHub Actions não foi utilizado.

## Verificação completa do backend

Em andamento: 52 classes concluídas com sucesso no primeiro grupo; as 131 restantes divididas em três contêineres isolados. O manifesto e os relatórios locais conferem a cobertura de todas as 183 classes, sem exclusões.

## Resultado

Critérios da SCRUM-6 aprovados. Aguardando o encerramento da verificação completa antes do merge.
