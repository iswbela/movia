# Pacote 050 — ordem, dependências e trilhas

Pedido da Isabela de 27/10/2026. Todas as demandas estão `pronta`; as decisões tomadas pelo analista estão marcadas como `[DECISÃO]` em cada uma.

## Trilhas (um dev por trilha, em paralelo)

| Trilha | Ordem | Demandas |
|---|---|---|
| 1 · Acesso | 050a → 050b → 050c → 050d → 050e → 050f | permissões no lugar dos perfis fixos; perfis pela tela e vários perfis por usuário; usuários de todos os clientes e admins Movia; clientes com filtros, inativar e reativar; planos e funcionalidades; escolher e trocar de cliente |
| 2 · Operadores e ponto | 051a → 051b → 052 → 053 | Operadores com cargos; telas de motorista só com o cargo Motorista; ponto lançado à mão, arquivo de exemplo e largura; fadiga com respiro do botão e largura |
| 3 · Casca e telas | 057 → 056 → 058 → 054 → 055 | submenus flutuantes, logo e sino; Configurações redesenhada e engrenagem; "Reportar um problema" e gaveta do aviso; fotos do ônibus; gráficos dos custos |

## Dependências

- 050a é a base da trilha 1. 050b e 050c dependem dela; 050d depende da 046 e da 050a; 050e de 050a, 050b e 050d; 050f de 050a e 050d.
- 051b depende da 051a; 052 depende da 051b (lista de motoristas) e da 047d. **051a e 051b vão juntas para a demonstração** (com só a 051a, um mecânico apareceria na escala).
- Trilha 3 não depende das outras. A 058 corrige o bug da tela vazia: vale priorizá-la se a trilha atrasar.
- Nenhuma demanda de uma trilha espera outra trilha. Os pontos de contato estão abaixo.

## Mudanças em relação à quebra sugerida

- A sugestão 050a (permissões e perfis) virou 050a (modelo, migração e aplicação) + 050b (tela de perfis e vários perfis), porque trocar ~100 regras de acesso já ocupa os 3 dias.
- A sugestão 050b (usuários + clientes) virou 050c (usuários) + 050d (clientes).
- A sugestão 050c (planos) virou 050e; a 050d (troca de cliente) virou 050f.
- A sugestão 051 virou 051a (tela e cargos) + 051b (filtro pelo cargo em 8 módulos).

## Arquivos que cada trilha toca

**Trilha 1:** backend `empresas` (`Perfil`, `UsuarioLogado`, `SessaoController`, `SegurancaConfig`), `usuarios`, `plataforma`, as constantes e os `@PreAuthorize` de todos os controladores, os `*NoInicio`, `notificacoes` (resumo), migrações e `R__usuarios_ficticios.sql`; frontend `nucleo/sessao.ts`, `casca/menu.ts`, `casca/casca.ts` e `casca.html` (só o menu do nome e o menu por permissão), `entrar/selecao-de-empresa.*`, `usuarios/*`, `plataforma/*`, `app.routes.ts` (rotas da Plataforma) e os `pode*` de cada módulo (`escala-api.ts`, `fadiga-api.ts`, `viagem.ts`, `manutencao.ts`, `pendencia.ts`, `para-e-prazo.ts`, `contrato.ts`, `ponto-api.ts`, `ocorrencia.ts`, `relatorio.ts`, fichas e listas que usam `podeAdministrar`).

**Trilha 2:** backend `motoristas`, as leituras de motorista em `escala`, `viagens`, `linhas`, `ocorrencias`, `mapa`, `pendencias`, `ponto`, `fadiga` e nos alertas de documento, migrações e `R__motoristas_ficticios.sql`; frontend `motoristas/*`, o item "Motoristas" de `casca/menu.ts`, `app.routes.ts` (rotas de operadores), `ponto/*`, `fadiga/*.scss` e `lista-da-fadiga.html`.

**Trilha 3:** frontend `casca/casca.html`, `casca.ts`, `casca.scss` (lateral, sino e o texto do botão), `casca/icone-do-menu.ts`, `configuracoes/*`, `pendencias/*` (gaveta, modal e textos), `app.routes.ts` (rota do aviso), `frota/ficha-do-onibus.*`, `frota/painel-do-onibus.*`, `frota/aba-custos-do-onibus.ts`, `frota/problemas-e-consertos.ts`, `docs/design/atual/Configuracoes.html` e `LEIA-ME.md`; backend `frota` (fotos), mensagens de `pendencias`, migrações.

## Pontos de contato e como evitar conflito

| Arquivo | Trilhas | Combinado |
|---|---|---|
| `casca/menu.ts` | 1 e 2 | A trilha 1 troca `perfis` por permissões e mexe no grupo Plataforma; a 2 só troca rótulo e rota do item Motoristas. A trilha 3 não mexe neste arquivo (o painel flutuante fica em `casca.*`, o ícone em `icone-do-menu.ts`). |
| `casca/casca.html` e `casca.ts` | 1 e 3 | A trilha 1 mexe no menu do nome e na leitura das permissões; a 3, no menu lateral, no sino e no texto "Reportar". |
| `app.routes.ts` | 1, 2 e 3 | Cada trilha só acrescenta ou muda o bloco das próprias rotas. |
| Controladores do backend | 1 com 2 e 3 | Endpoints novos das trilhas 2 e 3 usam a constante de autorização que já existe no módulo (ex.: `MotoristasController.SO_ADMINISTRADOR`, `PontoController.IMPORTAM`, `OnibusController.SO_ADMINISTRADOR`), nunca `hasAnyRole` escrito à mão. A 050a troca as constantes, e o resto acompanha. |
| `ficha-do-motorista.html` | 1, 2 e 3 | Conflito de uma linha no botão "Reportar um problema" (058); quem entrar depois ajusta. |
| `ficha-do-onibus.*` | 1 e 3 | A trilha 1 só troca `podeAdministrar` por permissão. |
| `ponto-api.ts`, `fadiga-api.ts` | 1 e 2 | A trilha 1 só troca os `pode*`; a 2 mexe no resto. |
| Migrações (Flyway) | todas | Não reservar faixas: antes do merge, renomear a migração para o próximo número livre na `main` (a última hoje é V71). |

## Ordem de merge sugerida

1. **050a o quanto antes:** é a que mais espalha mudança. As trilhas 2 e 3 trazem a `main` para a branch logo depois dela.
2. Depois, cada trilha segue a sua ordem; 051a e 051b entram em sequência.
3. Antes de cada merge: `scripts/verificar.sh` verde na branch atualizada com a `main`.
