# Movia

Plataforma de gestão (SaaS multiempresa) para empresas de **fretamento contínuo**: escala, viagens, frota, manutenção, motoristas, medição mensal e financeiro. Cliente-piloto: Irmãos Lessa.

**Status:** descoberta + protótipo de design. Ainda não há código de produto.

## Por onde começar

> **Comece pelo [`HANDOFF.md`](HANDOFF.md)**: resume tudo o que foi decidido na descoberta e no protótipo.

| Arquivo | Para quê |
|---|---|
| `docs/PROMPT-DEV.md` | Prompt de contexto do agente de desenvolvimento (stack, arquitetura, regras) |
| `docs/design/prototipo/` | Telas do protótipo (editor de design), referência visual |
| `docs/design/PROMPT-DESIGN.md` | Prompt para gerar o protótipo na ferramenta de design |
| `docs/design/prompts-design.md` | Prompts das rodadas de ajuste (Home, Viagens, Cadastros) |
| `docs/design/dados-ficticios-design.json` | Dados reduzidos para anexar junto com o prompt |
| `docs/design/dados-ficticios.json` | Massa completa (mock do front e testes) |
| `docs/contexto.md` | O que sabemos do negócio, hipóteses e perguntas em aberto |
| `docs/decisoes.md` | Decisões tomadas e pendentes |
| `docs/regras.md` | Regras e fluxo de trabalho |

## Fluxo de trabalho

Pedido → demanda (`docs/demandas/`) → desenvolvimento na branch `demanda/NNN-slug` → QA (`docs/qa/`) → merge. Detalhes e status em `docs/regras.md`.

## Regenerar dados e prompt

```bash
python3 scripts/montar_prompt_design.py   # gera dados, valida (scripts/validar_dados.py) e monta o prompt
```

Edite `docs/design/prompt-design.base.md` (texto) ou `scripts/gerar_dados_ficticios.py` (dados). Nunca edite o `PROMPT-DESIGN.md` direto.

> Todos os dados do repositório são fictícios. Não versionar dados reais de pessoas, clientes ou contratos.
