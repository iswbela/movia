# Plano acelerado: todas as telas do menu com dados

> Aprovado pela Isabela em 09/10/2026. Vale a partir da `main` em `da82646` (linha 011 completa).
> Este plano **não substitui** `docs/regras.md`: ele define uma **trilha rápida** para as telas que ainda estão vazias.

## 1. Princípio

**Primeiro cobrir todas as telas, depois aprofundar.** Todo item do menu ganha logo uma tela que funciona, com dados do banco vindos da massa fictícia e **só para leitura** (lista e detalhe). As ações (trocar, abonar, transicionar, criar) vêm depois, na onda 5, com o rigor de sempre.

A **Home (Início)** é a primeira tela e a vitrine do sistema. Cada demanda seguinte, além de entregar a sua tela, **acende o seu cartão na Home**.

## 2. O que continua obrigatório e o que fica mais leve

| Continua obrigatório | Fica mais leve na trilha rápida |
|---|---|
| `empresa_id`, RLS e teste de isolamento em toda tabela nova | Demanda curta (seção 6): até ~60 linhas, 5 a 8 critérios de aceite, só o caminho principal e os perfis |
| Só dados fictícios (`docs/design/dados-ficticios.json`) | Fidelidade ao design no layout e nos dados; o acabamento vai para `docs/polimento.md` |
| Toda alteração de dado com histórico e motivo, como hoje | QA rápido: 1 teste ponta a ponta por tela, mais o isolamento; merge com o CI verde |
| Português do Brasil e glossário | Uma demanda por tela, de meio a 1 dia |
| Nada de dado inventado na tela: o que ainda não existe aparece como "Em breve", sem número | Sem perguntas bloqueantes: na dúvida, `[HIPÓTESE]` e segue |

Sufixo **`a`** = a versão só de leitura da trilha rápida. As ações da mesma tela viram a demanda **`b`** na onda 5.

## 3. Contrato entre as telas: os cartões da Home

Para que as demandas trabalhem juntas sem conflito de merge, **a Home não conhece os módulos**. Cada módulo entrega a sua parte.

- **Backend.** A 019a cria o módulo `inicio` com uma interface pública, por exemplo `ContribuicaoDoInicio`. Os módulos implementam essa interface, e o `inicio` recebe a lista de implementações por injeção. Cada contribuição devolve:
  - o seu **cartão**: chave, ordem, título, número principal, detalhes (rótulo, valor, severidade e link para a lista já filtrada) e perfis que veem;
  - os seus itens de **"Precisa de você agora"**: texto, severidade, rótulo e rota da ação.
- **Endpoint único:** `GET /api/inicio`, que monta tudo para a empresa e o perfil da sessão.
- **Frontend.** A Home desenha os cartões de forma genérica a partir da resposta. Um cartão sem contribuição aparece no seu lugar do design como "Em breve", sem número. Componentes especiais (linha do tempo das viagens, mapa) entram em `frontend/src/app/inicio/cartoes/`, um arquivo por cartão.
- **Ordem e donos dos cartões** (design A1):

| Ordem | Cartão | Quem acende |
|---|---|---|
| 0 | Precisa de você agora | cada módulo com os seus itens (019a: documento vencido; 015a: conflitos; 023: quebra aberta) |
| 1 | Viagens de hoje + linha do tempo | 018a |
| 2 | Mapa dos veículos em viagem | 025 |
| 3 | Frota e motoristas | **019a** (frota e motoristas já existem) |
| 4 | Ocorrências e alertas | **019a** (alertas, via `DocumentosDosDonos.situacao`); 023 (ocorrências) |
| 5 | Mês anterior (medido, faturado, pontualidade) | 026 |
| 6 | Próximos 30 dias (a receber, em atraso, a pagar, saldo) | 027 |

Os cartões 5 e 6 só aparecem para `administrador`, `diretor` e `administrativo`.

## 4. Massa fictícia e relógio

- Cada módulo gera o seu seed local com `scripts/gerar_seed_<modulo>.py`, no molde de `gerar_seed_veiculos.py`. A saída é `db/seed-local/R__<modulo>_ficticios.sql`, com ids estáveis (`uuid5`) e a empresa IML.
- **Datas de operação relativas ao dia de hoje.** O relógio da massa é 06/10/2026, 06:40. Viagens, escala, ocorrências e contas entram no seed como `CURRENT_DATE + (data_da_massa - DATE '2026-10-06')`. Assim a Home e a Escala têm "hoje" sempre que alguém abre o sistema. Os seeds de documentos (011) continuam com datas fixas: os números dos alertas mudam com o tempo, e isso é aceito.
- Os seeds só rodam no perfil `local`, como hoje.

## 5. Ondas, agentes e reservas

Cada linha é uma demanda curta, com um agente `analista` (escreve) e um agente `dev` (implementa). Migrações e ADRs estão **reservados**. Quem fizer o merge fora da ordem renomeia a migração para o próximo número livre antes do merge.

| Onda | Demanda | Tela | Depende de | Migração | Quem |
|---|---|---|---|---|---|
| **0** | **019a** | **Início (Home) com o contrato de cartões** | 011, 013 | (sem tabela) · ADR-027 | agentes desta coordenação, **primeiro** |
| 1 | 014a | Clientes e contratos (lista e ficha) | — | V18 | sessão "Cadastro de motoristas" |
| 1 | 014b | Linhas e pontos, com a escala padrão | 014a | V19 | sessão "Cadastro de motoristas" |
| 1 | 022 | Passageiros da linha | 014b | V33 (era V20 e depois V28; as outras entraram antes) | sessão "Cadastro de motoristas" |
| 2 | 018a | Viagens (abas Já aconteceram / Hoje / Marcadas, mais o detalhe) | 014b | V21 | trilha Operação |
| 2 | 018c | Massa de viagens regulares: 30 dias passados e 7 marcados (só seed) | 018a | (sem tabela) | trilha Operação |
| 2 | 015a | Escala do dia, só para ver, com os conflitos calculados | 018a | V29 (era V22; a V23 entrou antes e V24 a V28 estão reservadas) | trilha Operação |
| 2 | 023 | Ocorrências (lista e detalhe) | 018a | V23 | trilha Operação |
| 3 | 016a | Alertas e vencimentos (lista por severidade e contador no sino) | 011 | (sem tabela) | trilha Atenção |
| 3 | 024 | Manutenção: OS em kanban só para ver, planos preventivos e aba na ficha do ônibus | 005 | V24 | trilha Atenção |
| 3 | 025 | Mapa: linhas, pontos e veículos em viagem | 014b, 018a | (sem tabela) | trilha Atenção |
| 4 | 026 | Medições (lista do mês e detalhe com glosas) | 014a, 018a | V30 (era V25) | trilha Financeiro |
| 4 | 027 | Contas a pagar e a receber | 014a | V31 (era V26) | trilha Financeiro |
| 4 | 028 | Rentabilidade por contrato | 026 (a 027 não é necessária: 028, RN-4) | V32 (era V27) | trilha Financeiro |
| 4 | 029 | Relatórios (pontualidade e ocorrências por cliente), com o seed das viagens até 01/09 | 018a, 018c, 023 | (sem tabela) | trilha Financeiro |
| 5 | 015b, 016, 017, 018b, 024b, 026b, 012, 020 | Ações: troca na escala e envio, pendências e "Avisar um problema", agendador, criar e editar viagens, transições de OS, abonar glosa, importar planilha, resumo diário | ondas 1 a 4 | próximas livres | rigor normal (`_modelo.md`) |

A sessão de Usuários continua a 008, a 009 e a 010 no fluxo normal.

ADRs: 019a reserva o ADR-027. As outras demandas pegam o próximo número livre na `main` ao abrir o PR.

### Simultaneidade

A máquina não aguenta muitos builds ao mesmo tempo (falta de memória e disco em 08/10/2026). Por isso:

- **No máximo 3 agentes `dev` compilando ao mesmo tempo**, somando todas as sessões.
- Os agentes `analista` só escrevem Markdown e podem rodar em paralelo à vontade, adiantando as demandas das próximas ondas.
- Cada `dev` trabalha num **worktree próprio** criado a partir da `origin/main` (`../movia-<slug>`) e usa portas próprias para o ponta a ponta.
- O CI é a referência da suíte completa.

## 6. Demanda curta (modelo da trilha rápida)

```markdown
---
id: NNNa
titulo: <tela> só para ver
status: pronta
trilha: rapida
depende_de: []
telas: []          # do design (Mapa.html) e do PROMPT-DESIGN
perfis: []
migracao: VNN      # reservada no plano-acelerado.md
criada_em: AAAA-MM-DD
---

# NNNa — <título>

## Objetivo
Uma frase.

## O que a tela mostra
Lista, colunas, filtros, detalhe e estados vazio/erro, com os números da massa que devem aparecer.

## Cartão na Home
O que esta demanda contribui para `GET /api/inicio` (cartão e itens de "Precisa de você agora"), ou "nenhum".

## Regras
RN curtas, só as que mudam o que aparece. O resto é [HIPÓTESE] ou fica para a demanda b.

## Critérios de aceite
5 a 8 CAs: caminho principal, perfil que não vê, isolamento entre empresas e o cartão na Home.

## Fora do escopo
Toda ação de alterar dado (vai para NNNb) e o acabamento (vai para docs/polimento.md).

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->
```

## 7. Plano de cada agente

### 019a — Início (Home), primeiro

- **Analista:** ler o design (`Mapa.html` no projeto Sistema) e o A1 do PROMPT-DESIGN, e escrever a 019a no modelo curto.
- **Dev:**
  - criar o módulo `inicio` (contrato da seção 3) e `GET /api/inicio`;
  - implementar as contribuições que já existem: frota (aptos, parados por documento, desativados fora), motoristas (pode e não pode dirigir), alertas por severidade (vencido, crítico, atenção, planejamento) via `DocumentosDosDonos.situacao` e itens de "Precisa de você" para documento vencido;
  - fazer a tela com todos os cartões do design no lugar: os que ainda não têm dono aparecem "Em breve", sem número;
  - "atualizado às HH:MM";
  - cada número leva à lista já filtrada quando ela existe (Ônibus e Motoristas já existem).
- **Entrega para os outros:** o contrato documentado no ADR-027 e um exemplo de contribuição que sirva de receita.

### 014a, 014b e 022 — Cadastros (sessão "Cadastro de motoristas")

- **014a:** tabelas `cliente` e `contrato` com seed de 5 clientes e 5 contratos; lista e ficha só para ver; sem cartão na Home.
- **014b:** `linha`, `ponto_embarque` e a escala padrão (veículo e motorista padrão por turno); 12 linhas e 50 pontos; ficha da linha com os pontos em ordem.
- **022:** passageiros por linha e turno (821), só nome, matrícula e ponto (LGPD).
- **Para os outros:** consultas públicas de linhas e contratos que a 018a, a 026 e a 027 vão usar.

### 018a, 015a e 023 — Operação

- **018a:** `viagem` com seed relativo a hoje (53 viagens de hoje, mais o histórico da massa); abas e detalhe; acende o cartão 1, com a linha do tempo.
- **015a:** quadro da escala por linha e horário; conflitos **calculados** a partir de "Pode dirigir", "Parado (documento)" e sobreposição de horário; itens bloqueantes em "Precisa de você".
- **023:** ocorrências com seed (6); lista e detalhe; acende a parte de ocorrências do cartão 4 e a quebra em "Precisa de você".

### 016a, 024 e 025 — Atenção

- **016a:** tela de alertas por severidade, a partir dos documentos de ônibus e motoristas, e contador no sino do topo; reaproveita a contribuição de alertas da 019a.
- **024:** ordens de serviço (9) e planos preventivos (88) só para ver; kanban por status; aba Manutenção na ficha do ônibus.
- **025:** mapa das linhas e pontos, e veículos em viagem pela posição prevista (sem rastreador), com aviso de que a posição é estimada; acende o cartão 2.

### 026, 027, 028 e 029 — Financeiro e relatórios

- **026:** medições do mês (5) com as glosas e o status; acende o cartão 5.
- **027:** contas a pagar (11) e a receber (7), em atraso e a vencer, e saldo; acende o cartão 6.
- **028:** rentabilidade por contrato, com o aviso "custos estimados — regras de rateio a confirmar".
- **029:** relatório por cliente com pontualidade e ocorrências do mês.

## 8. Polimento

Tudo o que for detalhe visual, texto fino ou caso de borda encontrado na trilha rápida vai para `docs/polimento.md` (tela, o que falta, origem). Ao fim de cada onda, 1 dia de polimento.

## 9. Perguntas não bloqueantes

Desde 10/10/2026, as perguntas não bloqueantes das demandas (as que o analista já escreve com uma recomendação) são decididas pela coordenação, normalmente pela recomendação, e a resposta é registrada na própria demanda. A Isabela delegou essas decisões. Continuam com ela as perguntas bloqueantes, as que dependem de fato do negócio (conversa com o diretor) e as que não têm volta.
