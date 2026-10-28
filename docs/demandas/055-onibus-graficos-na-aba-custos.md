---
id: 055
titulo: Explicar os gastos do ônibus com gráficos na aba Custos da ficha
status: concluida
prioridade: MVP
depende_de: [042, 024b]
telas: ["Ficha do ônibus, aba Custos (042 RN-17)", "Sem design de gráfico: padrão dos gráficos de Relatórios (039) e do Financeiro (030b)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 055 — Gráficos na aba Custos do ônibus

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026): "Aba Custos: gráficos que expliquem os gastos (sugestão: evolução mensal e distribuição por categoria)."

Hoje a aba Custos (042 RN-17) mostra dois números: "Oficina no mês" (o mês anterior, fechado) e "Oficina no ano" (janeiro até ele), somando peças e mão de obra das OS **concluídas**, pela data de conclusão, com a nota "Diesel e custo por km entram quando o sistema registrar o abastecimento." O único custo que o Movia registra por ônibus é o da oficina: peças e mão de obra de cada OS (024b RN-14), com o tipo (preventiva ou corretiva) e a oficina (própria ou terceirizada).

## Objetivo
Quem abre a aba Custos entende, sem planilha, como o gasto de oficina do ônibus evoluiu mês a mês e para onde ele foi.

## Histórias
- Como diretor, quero ver o gasto de oficina do ônibus mês a mês, para saber se ele está ficando caro.
- Como manutenção, quero ver quanto foi corretiva e quanto foi preventiva, para planejar melhor.

## Regras de negócio
- **RN-1** **Mesma base dos números de hoje:** só OS concluídas, pela data de conclusão (fuso de São Paulo), valor = peças + mão de obra; OS sem custo informado contam zero e são citadas ("2 consertos sem custo informado"); OS abertas não entram, como no subtítulo de hoje. _(fonte: 042 RN-17; 024b RN-14)_
- **RN-2** **Período:** os **12 meses** até o mês atual, que aparece como "parcial". Acima dos gráficos, o total dos 12 meses e a média por mês fechado. Os quadros de hoje ("Oficina no mês" e "Oficina no ano") continuam. _(fonte: [DECISÃO], para comparar com o mesmo mês do ano anterior)_
- **RN-3** **Gráfico 1, "Gasto por mês":** barras por mês, cada barra dividida em **Peças** e **Mão de obra**, com legenda; ao passar o mouse ou focar uma barra, o detalhe "set/2026 · R$ 1.550,00 · peças R$ 950,00 · mão de obra R$ 600,00 · 2 consertos". Mês sem gasto: barra vazia com "R$ 0,00" no detalhe. _(fonte: pedido da Isabela, "evolução mensal")_
- **RN-4** **Gráfico 2, "Para onde foi":** a divisão do total dos 12 meses em **Corretiva** e **Preventiva** (barra horizontal de 100% ou rosca), com valor e porcentagem de cada; abaixo, a mesma divisão por **oficina própria** e **terceirizada**. Porcentagens com uma casa decimal e soma 100,0%. _(fonte: pedido da Isabela, "distribuição por categoria"; categorias que o Movia já registra)_
- **RN-5** **Os 5 consertos mais caros** do período, numa lista curta abaixo dos gráficos (nº da OS, data de conclusão, tipo, descrição curta e valor), cada um abrindo a OS sobre a ficha (`/onibus/:id/os/:os`). _(fonte: [DECISÃO], para explicar os picos do gráfico)_
- **RN-6** **Formatos pt-BR:** "R$ 1.550,00", meses "set/2026", datas dd/mm/aaaa. _(fonte: regras do analista)_
- **RN-7** **Acessibilidade:** cada gráfico tem título e um resumo em texto para leitor de tela (ex.: "Maior gasto em jul/2026, R$ 4.750,00"); as cores não são a única diferença entre Peças e Mão de obra (legenda com padrão ou rótulo). _(fonte: acessibilidade)_
- **RN-8** **Estados:** carregando (esqueleto dos quadros e dos gráficos); erro com "Tentar de novo" (como hoje); **sem nenhum gasto nos 12 meses**: os quadros com R$ 0,00 e, no lugar dos gráficos, "Nenhum conserto com custo nos últimos 12 meses." _(fonte: 042)_
- **RN-9** **Quem vê:** todos que veem a aba Custos hoje. O link da OS só abre para quem vê Manutenção (024). _(fonte: 042; 024)_

## Critérios de aceite
Relógio dos testes fixo (ex.: 15/10/2026, São Paulo).
- **CA-1** (evolução) Dado um ônibus de teste com OS concluídas em jul/2026 (peças R$ 4.600,00, mão de obra R$ 150,00), set/2026 (R$ 950,00 e R$ 600,00) e out/2026 (R$ 680,00 e R$ 120,00), Quando o Sr. Lessa abre a aba Custos, Então o gráfico mostra 12 barras de nov/2025 a out/2026, "out/2026" marcado como parcial, e o detalhe de set/2026 é "R$ 1.550,00 · peças R$ 950,00 · mão de obra R$ 600,00 · 1 conserto".
- **CA-2** (total e média) Dado o CA-1, Então o total dos 12 meses é R$ 7.100,00 e a média por mês fechado é R$ 572,73 (R$ 6.300,00 / 11, de nov/2025 a set/2026).
- **CA-3** (distribuição) Dado o CA-1 com a OS de jul corretiva própria, a de set corretiva terceirizada e a de out preventiva própria, Então "Para onde foi" mostra Corretiva R$ 6.300,00 (88,7%) e Preventiva R$ 800,00 (11,3%); Própria R$ 5.550,00 (78,2%) e Terceirizada R$ 1.550,00 (21,8%).
- **CA-4** (fora da conta) Dado uma OS aberta com custo e uma concluída em out/2025, Então nenhuma das duas entra nos gráficos nem no total.
- **CA-5** (sem custo informado) Dado uma OS concluída em ago/2026 sem custo, Então ago/2026 aparece com R$ 0,00 e a nota "1 conserto sem custo informado".
- **CA-6** (mais caros) Dado o CA-1, Então a lista mostra as 3 OS da mais cara para a mais barata; Quando o Edson (Manutenção) clica na primeira, Então a OS abre sobre a ficha.
- **CA-7** (vazio) Dado um ônibus sem conserto com custo nos 12 meses, Então aparece "Nenhum conserto com custo nos últimos 12 meses." e os quadros com R$ 0,00.
- **CA-8** (estados) Dado a manutenção do ônibus lenta ou falhando, Então aparecem o esqueleto ou o erro com "Tentar de novo".
- **CA-9** (acessibilidade) Dado um leitor de tela, Então cada gráfico tem título e o resumo em texto da RN-7.
- **CA-10** (massa) Dado o ônibus 1003 da massa da HML (OS-0233 concluída, R$ 4.600,00 + R$ 150,00), Quando o Sr. Lessa abre a aba Custos, Então o mês da conclusão mostra R$ 4.750,00, corretiva e própria.
- **CA-11** (isolamento) Dado as empresas A e B, Quando um usuário de B pede os custos de um ônibus de A pela API, Então recebe 404.

## Dados de teste
- Massa da HML: ônibus 1003 e a OS-0233 (troca de 2 pneus, concluída, peças R$ 4.600,00 e mão de obra R$ 150,00), de `R__veiculos_ficticios_manutencao.sql`. A massa só tem OS dos últimos dias; as dos meses anteriores (CA-1 a CA-6) são criadas pelos testes.
- Sr. Lessa (Diretor), Edson Pires (Manutenção).

## Fora do escopo
- Diesel, pneus por km, custo por km e outros custos que o Movia ainda não registra.
- Comparar ônibus entre si; exportar; escolher outro período.
- Gráfico de custos fora da ficha (Financeiro, Rentabilidade).

## Perguntas em aberto
- [x] (não bloqueante) Quais categorias? — [DECISÃO] as que o Movia já registra: peças × mão de obra, corretiva × preventiva, própria × terceirizada (RN-3 e RN-4).

## Notas do analista
- **Tamanho:** 2 dias.
- Os gráficos seguem o padrão já construído no projeto (Relatórios, Financeiro), sem biblioteca nova por esta demanda; se o dev precisar de uma, registra na ADR.
- **Arquivos:** `aba-custos-do-onibus.ts` e `problemas-e-consertos.ts` (função `custosDaOficina`); a 054 mexe na ficha, não na aba.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Só frontend, sem rota nova:** os dados já vêm de `GET /api/manutencao/onibus/{id}` (todas as OS do ônibus, com peças, mão de obra, tipo, oficina e conclusão), que a ficha carrega.
- `frota/graficos-dos-custos.ts`: função pura com os 12 meses até o atual (parcial), total, média por mês fechado, OS sem custo, divisão corretiva/preventiva e própria/terceirizada (uma casa, soma 100,0%), os 5 mais caros e os resumos para leitor de tela. Mesma base dos quadros da 042 (só concluídas, pela conclusão em São Paulo).
- `aba-custos-do-onibus.ts`: os gráficos abaixo dos quadros, no padrão de barras de Relatórios (039), sem biblioteca nova; o link de cada OS vai a `/onibus/:id/os/:os`; esqueleto do gráfico no carregando; frase do vazio.
- **Isolamento (CA-11):** a rota já existente responde 404 para outra empresa, provado em `ProblemasDoOnibusIsolamentoTest`.
## Notas do dev
**Como testar à mão** (seed local, `diretor.lessa@exemplo.com.br`): ficha do 1003 → aba Custos: os quadros de antes, o total e a média dos 12 meses, "Gasto por mês" (passar o mouse ou focar uma barra mostra o detalhe), "Para onde foi" e "Os consertos mais caros", com a OS-0233 (R$ 4.750,00, corretiva).

**Testes por CA** (relógio fixo em 15/10/2026 nos unitários)
- CA-1: `custos-055.spec.ts` "CA-1/RN-2 e RN-3 …" e "CA-1/RN-3: 12 colunas …".
- CA-2: "CA-2/RN-2 …" (R$ 7.100,00 e R$ 572,73).
- CA-3: "CA-3/RN-4 …" (88,7% e 11,3%; 78,2% e 21,8%).
- CA-4: "CA-4/RN-1 …".
- CA-5: "CA-5/RN-1 …".
- CA-6: "CA-6/RN-5 …" e "CA-6/RN-5 e CA-9/RN-7 …"; e2e `onibus-055.spec.ts` "CA-6: a manutenção abre a OS mais cara sobre a ficha".
- CA-7: "CA-7/RN-8 …" (função e tela).
- CA-8: "CA-8/RN-8 …".
- CA-9: "CA-9/RN-7 …" e "CA-6/RN-5 e CA-9/RN-7 …"; e2e "CA-10 e CA-9 …".
- CA-10: e2e "CA-10 e CA-9 …" (OS-0233 da massa no mês da conclusão, corretiva e própria).
- CA-11: backend `ProblemasDoOnibusIsolamentoTest` (já existente: `/api/manutencao/onibus/{id}` de outra empresa responde 404); a aba não chama outra rota.

**Decisões**
- [DECISÃO] Barras empilhadas para "Gasto por mês" e barra horizontal de 100% para "Para onde foi" (RN-4 permitia barra ou rosca); peças em grafite cheio e mão de obra em listras vermelhas, para a cor não ser a única diferença (RN-7).
- [DECISÃO] Na arredondagem para uma casa, a última fatia com valor fica com o resto, para a soma dar 100,0%.
- [DECISÃO] Empate de valor entre consertos caros: o mais recente primeiro.
- [DECISÃO] Embaixo das barras, o mês curto ("set"), com o ano no primeiro mês e em janeiro, e "parcial" no mês atual; o rótulo inteiro ("set/2026") fica no detalhe e no nome acessível de cada barra.
- Sem biblioteca de gráficos nova.

**Débitos**
- Nenhum.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Lint, testes unitários, build e os e2e das telas tocadas (`onibus-055`, `onibus-042`) verdes na branch.
