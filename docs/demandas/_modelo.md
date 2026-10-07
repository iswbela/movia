---
id: NNN
titulo: <verbo + resultado, ex.: "Trocar veículo de uma viagem na escala do dia">
status: rascunho   # rascunho | pronta | em_desenvolvimento | em_revisao | reprovada | aprovada | concluida
prioridade: MVP    # MVP | Fase 2 | Futuro
depende_de: []     # ex.: [003, 005]
telas: []          # ex.: [A2]
perfis: []         # ex.: [diretor, trafego]
criada_em: AAAA-MM-DD
---

# NNN — <título>

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Por que isso importa, para quem, o que acontece hoje (planilha, WhatsApp…). Cite a fonte.

## Objetivo
Uma frase: o que o usuário consegue fazer quando a demanda estiver pronta.

## Histórias
- Como <perfil>, quero <ação>, para <resultado>.

## Regras de negócio
- **RN-1** … _(fonte: contexto.md / design A2 / [HIPÓTESE])_

## Critérios de aceite
- **CA-1** Dado … Quando … Então …
- **CA-2** (isolamento) Dado um usuário da empresa B, Quando … Então …
- **CA-3** (permissão) …
- **CA-4** (estados) …
- **CA-5** (auditoria) …

## Dados de teste
Registros do `docs/design/dados-ficticios.json` usados em cada CA.

## Fora do escopo
- …

## Perguntas em aberto
- [ ] (bloqueante? sim/não) Pergunta — quem responde: Isabela / diretor do cliente-piloto

## Notas do analista
Cortes propostos, riscos, ligação com outras demandas.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/NNN-slug`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/NNN-slug.md`.
