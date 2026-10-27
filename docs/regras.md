# Movia — regras e fluxo de trabalho

Movia é um SaaS **multiempresa** de gestão para empresas de **fretamento contínuo** (transporte de funcionários de empresas clientes, sob contrato). O cliente-piloto é a **Irmãos Lessa**.

- **Fase atual:** descoberta + protótipo de design. **Ainda não há código de produto.**
- **Stack:** Angular + Spring Boot (monólito modular) + PostgreSQL/PostGIS com RLS + Flutter na fase 2 (ADR-004). Contexto de desenvolvimento: `docs/PROMPT-DEV.md`.

## Leia antes de qualquer tarefa

0. `HANDOFF.md`: resumo de tudo o que foi decidido (visão, domínio, regras, escopo, estado do protótipo).
1. `docs/contexto.md`: o que sabemos do negócio, hipóteses e perguntas em aberto.
2. `docs/decisoes.md`: decisões tomadas e pendentes.
3. `docs/design/PROMPT-DESIGN.md`, seções 2 (glossário), 3 (perfis) e 12 (comportamentos): especificação de comportamento.
4. O design de referência (ADR-011): é a referência visual. Em divergência visual entre o design e qualquer texto, vale o design.
5. A demanda em `docs/demandas/` em que você está trabalhando.

## Regras

- **Não invente fatos sobre o negócio.** O que não está em `docs/contexto.md` ou na demanda é `[HIPÓTESE]` e deve ser escrito assim.
- **Só dados fictícios no repositório.** Nada de nomes, CPFs, placas ou contratos reais de qualquer pessoa ou empresa (LGPD). Exceção autorizada: o nome e o logo da Irmãos Lessa (ADR-012). A massa fictícia fica só na empresa `HML · Homologação`; a `IML · Irmãos Lessa` do seed fica sem dados fictícios (ADR-038). A massa oficial é `docs/design/dados-ficticios.json`, gerada por `scripts/gerar_dados_ficticios.py`.
- **Multiempresa sempre.** Toda tabela de negócio tem `empresa_id`, e o isolamento entre empresas é imposto no banco com RLS e coberto por teste. Nunca desligue ou contorne o isolamento, nem "temporariamente".
- **A Irmãos Lessa é piloto, não molde.** Regras específicas dela (forma de cobrança, turnos, documentos) viram configuração por empresa ou por contrato, nunca código fixo.
- **Escopo pequeno.** Cada demanda deve caber em até ~3 dias de trabalho de uma pessoa. Na dúvida, corte e registre o resto como nova demanda.
- **Português do Brasil** na interface e na documentação. Termos de domínio seguem o glossário (viagem, linha, turno, escala, medição, glosa, prefixo, OS).
- **Nada se apaga em silêncio.** Viagem iniciada, OS e medição só são canceladas ou corrigidas com motivo e histórico (auditoria).
- **Commits e PRs** em português, sem linhas de coautoria nem assinatura de ferramenta.

## Fluxo de trabalho

```
pedido da Isabela
   └─► analista ──► docs/demandas/NNN-slug.md   (status: pronta)
                       └─► dev ──► branch demanda/NNN-slug + PR   (status: em_revisao)
                                     └─► qa ──► docs/qa/NNN-slug.md   (aprovada | reprovada)
                                                  └─► Isabela revisa e faz o merge   (status: concluida)
```

| Status da demanda | Quem coloca | Significado |
|---|---|---|
| `rascunho` | analista | Tem pergunta bloqueante em aberto |
| `pronta` | analista | Critérios de aceite claros, pode desenvolver |
| `em_desenvolvimento` | dev | Em andamento |
| `em_revisao` | dev | PR aberto, aguardando QA |
| `reprovada` | qa | Volta para o dev, com o relatório |
| `aprovada` | qa | Pronta para o merge |
| `concluida` | Isabela | Merge feito |

Cada papel só altera as seções da demanda que são dele (veja `docs/demandas/_modelo.md`).

## Estrutura

```
docs/regras.md        este arquivo
docs/contexto.md      negócio, hipóteses, perguntas em aberto
docs/decisoes.md      registro de decisões (ADR curto)
docs/demandas/        uma demanda por arquivo (NNN-slug.md) + _modelo.md
docs/qa/              relatórios de teste por demanda
docs/suporte.md       procedimentos do suporte da plataforma (bloqueio de login)
docs/design/          prompt de design, dados fictícios e protótipo
scripts/              geração de dados e montagem do prompt
```
