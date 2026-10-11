---
id: 030a
titulo: Abrir o Financeiro numa tela só, com o período, a visão do período, o que precisa de atenção e as movimentações
status: em_revisao
prioridade: MVP
depende_de: [026, 026c, 027, 028]
telas: ["Financeiro.dc.html (tela única \"Como está o dinheiro\"): cabeçalho, Período e Filtros, Visão do período, O que precisa de atenção, Contas a receber e a pagar, Movimentações, Ainda não existe"]
perfis: [administrador, diretor, administrativo]
migracao: nenhuma
criada_em: 2026-10-10
---

# 030a — Financeiro numa tela só: período, visão do período, atenção e movimentações

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje o Financeiro é um grupo do menu com três telas separadas (Medições, Contas e Rentabilidade), feitas na trilha rápida a partir do PROMPT-DESIGN. O design atual (`docs/design/atual/Financeiro.dc.html`, ADR-011) trocou isso por **uma tela só, "Como está o dinheiro"**, e as telas atuais se desviaram dele. A Isabela pediu a tela do design, igual.

A tela inteira passa de ~3 dias, então foi dividida em quatro demandas encadeadas. Esta é a primeira: já entrega a tela visível, no menu, com os dados que existem (contas da 027 e medições da 026):

| Demanda | O que entrega |
|---|---|
| **030a** (esta) | menu, cabeçalho, Período e Filtros, Visão do período, O que precisa de atenção (3 itens), Contas a receber e a pagar, Movimentações e "Ainda não existe" |
| 030b | Caixa projetado (gráfico diário, menor saldo, simulação) e o item de atenção do caixa; a tela antiga de Contas sai |
| 030c | "Os contratos parecem rentáveis?" com as premissas editáveis, a gaveta do contrato e o item de atenção do prejuízo; a tela antiga de Rentabilidade sai |
| 030d | gaveta da conta ("De onde vem") e o modal "Cobrar a NF 1.282 do Diego?" |

## Objetivo
O diretor clica em "Financeiro" e vê, numa tela só, o resultado do período escolhido, o que pede ação dele, a posição das contas de hoje e a lista de movimentações com busca, abas e ordenação, como no design.

## Histórias
- Como diretor, quero escolher um período e ver receitas, despesas e resultado, para saber como está o dinheiro sem abrir planilha.
- Como diretor, quero clicar num cliente ou numa categoria e ver só aquilo, para entender de onde vem e para onde vai o dinheiro.
- Como administrativo, quero ver as contas vencidas e as que vencem em 7 dias e chegar na lista delas com um clique, para pagar e cobrar em dia.

## Regras de negócio
- **RN-1** **Menu e rotas.** _(fonte: design, menu lateral do `Financeiro.dc.html`; decisão desta demanda, P-1)_
  - "Financeiro" vira **um item só, sem submenu**, com a rota `/financeiro`, depois de "Cadastros" e antes do separador de "Relatórios". Só `administrador`, `diretor` e `administrativo` veem o item.
  - Medições, Contas e Rentabilidade **saem do menu**.
  - A lista e o detalhe de Medições (`/financeiro/medicoes` e `/financeiro/medicoes/:id`) continuam, como telas de detalhe e do fluxo 4, abertas por links (item de atenção, cartão "Setembro" do Início e, na 030c, "Abrir medição →"). Com elas abertas, o item "Financeiro" do menu fica marcado.
  - `/financeiro/contas` e `/financeiro/rentabilidade` continuam funcionando, só pelo endereço, até a 030b e a 030c as substituírem.
  - Os links do cartão "Próximos 30 dias" do Início (ADR-027, `ContasNoInicio` e `Cartao.link` "contas") passam a abrir `/financeiro` no estado equivalente: "a receber" → aba A receber; "em atraso" → aba A receber, período Este ano, Status Vencida; "a pagar" → aba A pagar.
- **RN-2** **Estado no endereço.** Período (e as datas do personalizado), filtros, aba, busca e ordenação ficam no endereço (ex.: `/financeiro?periodo=mes&aba=receber&status=vencida`), como na 027. Recarregar a página mantém o que estava na tela. Nomes dos parâmetros: escolha do dev. _(fonte: 027, filtros no endereço)_
- **RN-3** **"Hoje" e a data de referência.** _(fonte: design, `ref = pagoEm || venc`)_
  - "Hoje" (D) é o dia de `America/Sao_Paulo`. Nos testes, D = 06/10/2026.
  - A data de referência de cada conta é a do recebimento ou do pagamento, se quitada; senão, o vencimento.
  - Toda conta a receber é uma **Receita**, com a categoria "Medição" [HIPÓTESE: hoje só a medição faturada lança conta a receber]. Toda conta a pagar é uma **Despesa**, com a categoria gravada (027, RN-4).
  - **Situação** de cada conta (027, RN-2): paga ou recebida (quitada), vencida (vencimento antes de hoje e não quitada) ou em aberto (o resto).
- **RN-4** **Nome do cliente na tela.** Não existe nome curto do cliente. A tela usa o nome do cadastro **até o primeiro " — "** ("Atlas Log — Centro de Distribuição" → "Atlas Log"; "Mineração Pedra Alta" fica inteiro). O design usa "Pedra Alta", "Vertente", "Ferrovale" e "Vida Plena": diferença aceita (P-3). _(fonte: [HIPÓTESE])_
- **RN-5** **Contrato da conta a receber.** É o contrato da medição ligada à conta (026c), se houver. Sem medição ligada, é o contrato do cliente, se ele tiver um só. Se tiver mais de um, a coluna mostra só o cliente. Conta a pagar mostra "sem contrato", em cinza. _(fonte: design, coluna "Contrato · cliente"; [HIPÓTESE] na regra)_
- **RN-6** **Cabeçalho.** _(fonte: design)_
  - Rótulo "Financeiro" e título "Como está o dinheiro".
  - À direita: "Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026", com a hora em que a tela carregou. "Dados desde" é o mês da data mais antiga (vencimento ou quitação) entre as contas da empresa [HIPÓTESE]. Empresa sem conta: só "Hoje: …".
  - O selo "dados de exemplo" e o "Relógio da demo" do design **não** entram (são do protótipo).
- **RN-7** **Período.** Faixa branca presa no alto ao rolar (sticky), com "Período" e os atalhos, nesta ordem: Hoje · Esta semana · Este mês (aberto ao entrar) · Mês anterior · Este trimestre · Este ano · Personalizado. _(fonte: design, `range()`)_
  - Esta semana: de segunda a domingo da semana de D. Trimestre e ano: os do calendário que contêm D.
  - Personalizado mostra "de" e "até" (datas); se "de" vier depois de "até", a tela troca as duas. Ao entrar no personalizado, vale do 1º dia do mês anterior ao último dia do mês de D [HIPÓTESE; o design usa 01/09 a 31/10].
  - Ao lado, o intervalo em dd/mm/aaaa: "01/10/2026 a 31/10/2026" (um dia só: "06/10/2026").
- **RN-8** **Filtros.** O botão "Filtros" abre a faixa com 5 seleções e "Limpar": _(fonte: design, `selects`)_
  - Cliente (Todos + clientes da empresa); Contrato (Todos + "CT-2024-007 · Mineração Pedra Alta"…); Categoria (Todas, "Medição (receita)" e as categorias das contas a pagar da empresa); Tipo (Receitas e despesas, Receitas, Despesas); Status (Todos, Em aberto, Vencida, Paga ou recebida).
  - Cada filtro ativo vira um chip azul "Cliente: Atlas Log ×"; o "×" tira só ele. O botão mostra a quantidade ("Filtros 1") e fica azul com filtro ativo ou com a faixa aberta.
  - Os filtros valem para a Visão do período, as abas e a lista. Filtro por cliente ou contrato deixa as despesas de fora (elas não têm cliente).
- **RN-9** **Visão do período** ("<Atalho> · <intervalo> · pela data de vencimento ou de pagamento"), sobre as contas com data de referência no período e nos filtros: _(fonte: design, `ps`, `byCli`, `byCat`)_
  - **Receitas**, **Despesas** e o **resultado** (receitas − despesas), em reais sem centavos.
  - Embaixo de cada um, a composição: "R$ 236.460 recebido · R$ 410.618 em aberto · R$ 24.200 vencido" (só as partes que existem; nada: "nada no período"); nas despesas, "pago".
  - Com alguma conta não quitada no período, o rótulo é "Resultado previsto" e o texto "inclui contas ainda não pagas ou recebidas"; com tudo quitado, "Resultado" e "tudo já pago e recebido". Resultado positivo leva "+"; negativo, "−" e a cor laranja do design.
  - **Receitas por cliente** ("clique para filtrar"): todos os clientes, do maior para o menor, com barra, valor e % das receitas (sem casa decimal). Cliente sem receita: "—", esmaecido.
  - **Despesas por categoria** ("as N categorias das contas a pagar"): o mesmo, por categoria.
  - Clicar numa linha liga o filtro de cliente ou de categoria; clicar de novo desliga. A linha filtrada fica com fundo cinza.
  - Período começando antes do "dados desde", com dados: "Antes de setembro/2026 não há dados no sistema; o período mostra só o que existe."
- **RN-10** **Período sem nenhuma conta** (antes dos filtros): a Visão do período dá lugar a um aviso com botão. _(fonte: design, `vazio`)_
  - Período todo antes do "dados desde": "Sem dados neste período" · "Os registros do Movia começam em setembro/2026. Não há receitas nem despesas antes disso — nada foi estimado para preencher." · "Ver este mês".
  - Período começando depois de D + 30, ou sem nenhuma conta em aberto vencendo depois dele: "Nenhuma conta lançada para <intervalo>" · "Ainda não há receitas nem despesas com vencimento neste intervalo. Elas aparecem aqui quando forem lançadas (as medições de outubro fecham em 01/11)." · "Ver este mês". O mês é o de D [HIPÓTESE no texto].
  - Senão: "Nada vence hoje, 06/10" (Hoje) ou "Nada vence em <intervalo>" · "Próximo vencimento: qua, 07/10 — Folha de pagamento e FGTS (R$ 157.600)." (as contas do primeiro vencimento em aberto depois do período, com a descrição até o " — ") · "Ver esta semana".
- **RN-11** **O que precisa de atenção** ("Só o que pede uma ação sua, tirado das contas, medições e contratos."), com a quantidade no selo escuro. Nesta demanda, três tipos, nesta ordem. Os outros dois entram na 030b (caixa) e na 030c (prejuízo). Valores em reais sem centavos. _(fonte: design, `attn`; regras de geração [HIPÓTESE], porque o design escreve os textos à mão)_
  1. **Conta a receber vencida** (um item por conta, ponto vermelho): "NF 1.282 da Atlas Log está vencida" · "Medição de agosto · venceu em 30/09 · contato: Diego Furtado, Gerente Administrativo" · "R$ 24.200" · "vencida há 6 dias" (vermelho).
     - "NF 1.282" é a descrição até o " — ". O mês vem da medição ligada ou, sem ela, do "medição ago/2026" da descrição; sem os dois, o trecho "Medição de …" some.
     - Sem contato no cliente, o trecho "contato: …" some.
     - **Botão nesta demanda: "Ver as contas"**, que abre a aba A receber, período Este ano, Status Vencida, e rola até a lista. A 030d troca por "Cobrar o Diego".
  2. **Pagamentos dos próximos dias** (ponto laranja): as contas a pagar em aberto com vencimento de D a D + 2 [HIPÓTESE: o design diz "até quinta, 08/10"]. "3 pagamentos até quinta, 08/10" · "Folha de pagamento (R$ 143.900) e FGTS (R$ 13.700) amanhã · Distribuidora de diesel (R$ 59.800) na quinta" · "R$ 217.400" · "amanhã" (laranja).
     - As contas são agrupadas por dia ("hoje", "amanhã", "na <dia da semana>"), com a descrição até o " — ".
     - "Ver as contas" abre a aba A pagar, período Esta semana, sem filtros nem busca, e rola até a lista.
     - Uma conta só: "1 pagamento até …". Nenhuma: o item não aparece.
  3. **Medições do mês anterior não enviadas** (ponto cinza): as medições da competência anterior em rascunho, em conferência ou contestadas. "2 medições de setembro ainda não foram enviadas" · "Mineração Pedra Alta (em conferência, R$ 233.020) e Hospital Vida Plena (rascunho, R$ 22.320) · sem envio, não há nota" · "R$ 255.340" · "competência set" (cinza) · "Abrir medições" (abre `/financeiro/medicoes`). Uma só: "1 medição de setembro ainda não foi enviada".
  - Sem nenhum item: "Nada pede a sua ação agora." [HIPÓTESE no texto], com o selo "0".
- **RN-12** **Contas a receber e a pagar** ("posição de hoje, 06/10 · clique num número para ver as contas"). Independe do período e dos filtros. Dois quadros, "A receber" e "A pagar", cada um com o total pendente (não quitadas) e três números clicáveis: _(fonte: design, `bucket`)_
  - **Vencidas**: soma e "N contas" (vermelho); sem nenhuma, "nenhuma" e "em dia".
  - **Vencem em 7 dias**: em aberto com vencimento até D + 7, "N contas até 13/10".
  - **Recebidas** / **Pagas** (verde): quitadas nos últimos 30 dias, "N conta(s) em setembro" quando todas são do mesmo mês; senão, "N contas nos últimos 30 dias" [HIPÓTESE].
  - Clicar abre a aba do quadro, período Este ano, Status Vencida, Em aberto ou Paga ou recebida, sem busca, e rola até a lista.
- **RN-13** **Movimentações**: _(fonte: design, `rows`, `cols`, `tabs`)_
  - Abas "Todas · 15", "A receber · 5", "A pagar · 10" (a contagem segue o período e os filtros); busca "Buscar por descrição, cliente, contrato ou NF" (descrição, número, nome do cliente, contrato e categoria, sem diferenciar maiúsculas); e "15 movimentações" ("1 movimentação").
  - Colunas: Data (dd/mm e o dia da semana embaixo) · Descrição (em negrito, com o número embaixo) · Tipo (Receita verde, Despesa) · Categoria · Contrato · cliente · Status · Valor ("+R$ 233.730" verde; "−R$ 143.900").
  - **Status**: Recebida / Paga (verde); Vencida (vermelho); Vence hoje e Vence amanhã (laranja); "Vence em N dias" até 7 dias (cinza); depois, A receber / A pagar (cinza).
  - Ordem inicial pela data, do mais antigo ao mais novo, e, no mesmo dia, pelo número. Data e Valor ordenam: o primeiro clique ordena crescente (↑), o segundo inverte (↓).
  - Rodapé: "Período: Este mês (01/10/2026 a 31/10/2026) · ordenado por data". A frase "· clique numa linha para ver de onde vem" e o clique na linha entram na 030d.
  - Sem resultado: "Nenhuma movimentação com essa busca ou esses filtros" (ou "Nenhuma movimentação em <intervalo>", se o período não tem conta) e "Limpar busca e filtros", que limpa busca, filtros e aba.
- **RN-14** **Seções das próximas demandas.** No lugar do design, enquanto não chegam: _(fonte: plano-acelerado §2, "Em breve" sem número)_
  - "Caixa projetado", ao lado de "O que precisa de atenção": cartão com o título e "Em breve", sem número;
  - "Os contratos parecem rentáveis?": cartão com o título, "Em breve" e o link "Ver a rentabilidade de setembro →" para `/financeiro/rentabilidade`.
- **RN-15** **"Ainda não existe no Movia"** no rodapé, com a borda tracejada do design: "Contas bancárias e conciliação · Centro de custos · Parcelas e recorrências · Dados do rastreador (fase 2)". _(fonte: design)_
- **RN-16** **Cores e fonte** (ADR-011): layout, textos, espaçamentos, cantos e sombras vêm do design. A fonte é Poppins. Os vermelhos de marca do design (#e23a2b, #c6281a: menu ativo, contadores) viram #E11D2E (hover #C8152A). As cores de estado vêm do design: vencida #b3261a sobre #fdecea, laranja #a3470a, verde #1b6b33, azul dos chips #2456a8 sobre #e8eefb.
- **RN-17** **Perfis.** `administrador`, `diretor` e `administrativo` veem a tela. `trafego`, `manutencao`, `motorista` e `cliente` não veem o item no menu, e `/financeiro` mostra "Acesso não autorizado" (007), com 403 na API. _(fonte: 026 RN-6, 027 RN-5)_
- **RN-18** **Só leitura.** Nada é gravado nesta demanda, e não há auditoria nova. _(fonte: escopo)_

## Critérios de aceite
Dados: seed local da IML (026, 026c, 027), D = 06/10/2026, relógio do teste 06/10/2026 06:40, `diretor.lessa@exemplo.com.br` salvo indicação.

- **CA-1** (menu e entrada) Dado o diretor, Então o menu mostra "Financeiro" sem submenu, e não mostra "Medições", "Contas" nem "Rentabilidade". Quando clica, Então abre `/financeiro` com "Financeiro", "Como está o dinheiro", "Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026" e o atalho "Este mês" marcado, com "01/10/2026 a 31/10/2026". Quando abre `/financeiro/medicoes/<id do CT-2024-007>`, Então o detalhe da medição abre como antes, com "Financeiro" marcado no menu.
- **CA-2** (Visão do período, Este mês) Então vê "Visão do período" · "Este mês · 01/10/2026 a 31/10/2026 · pela data de vencimento ou de pagamento" e:
  - Receitas "R$ 410.618" · "R$ 410.618 em aberto"; Despesas "R$ 303.230" · "R$ 303.230 em aberto"; "Resultado previsto" "+R$ 107.388" · "inclui contas ainda não pagas ou recebidas";
  - Receitas por cliente, nesta ordem: Mineração Pedra Alta R$ 233.730 57% · Metalúrgica Ferrovale R$ 84.048 20% · Laticínios Vertente R$ 45.580 11% · Atlas Log R$ 24.580 6% · Hospital Vida Plena R$ 22.680 6%;
  - Despesas por categoria ("as 6 categorias das contas a pagar"): Pessoal R$ 143.900 47% · Combustível R$ 59.800 20% · Encargos R$ 56.300 19% · Frota R$ 23.790 8% · Manutenção R$ 16.640 5% · Administrativo R$ 2.800 1%.
- **CA-3** (outros períodos)
  - Mês anterior: Receitas "R$ 260.660" · "R$ 236.460 recebido · R$ 24.200 vencido"; Despesas "R$ 61.950" · "R$ 61.950 pago"; "Resultado previsto" "+R$ 198.710"; abas "Todas · 3", "A receber · 2", "A pagar · 1".
  - Este ano: Receitas "R$ 671.278" · "R$ 236.460 recebido · R$ 410.618 em aberto · R$ 24.200 vencido"; Despesas "R$ 365.180"; "+R$ 306.098"; e o aviso "Antes de setembro/2026 não há dados no sistema; o período mostra só o que existe.".
  - Hoje: no lugar da visão, "Nada vence hoje, 06/10" · "Próximo vencimento: qua, 07/10 — Folha de pagamento e FGTS (R$ 157.600)." · "Ver esta semana", que leva a Esta semana: Receitas "R$ 233.730", Despesas "R$ 221.820", "+R$ 11.910".
  - Personalizado de 01/07/2026 a 31/07/2026: "Sem dados neste período" e o texto da RN-10; "Ver este mês" volta a Este mês.
- **CA-4** (filtros pelos gráficos e pelo botão) Em Este mês:
  - Quando clica em "Atlas Log" nas receitas, Então aparece o chip "Cliente: Atlas Log ×", o botão mostra "Filtros 1", Receitas "R$ 24.580", Despesas "R$ 0" · "nada no período", e a lista tem 1 movimentação (NF 1.284). Quando clica de novo em "Atlas Log", Então o filtro sai.
  - Quando clica em "Frota" nas despesas, Então Despesas "R$ 23.790", o resultado "−R$ 23.790" em laranja, e a lista tem 3 movimentações (CP-0904, CP-0906 e CP-0908).
  - Quando abre "Filtros", escolhe Tipo "Receitas" e Status "Vencida" em Este ano, Então a lista tem só a NF 1.282, e os dois chips aparecem. "Limpar" tira os dois.
  - Quando recarrega a página com um filtro ligado, Então o filtro, o período e a aba continuam.
- **CA-5** (O que precisa de atenção) Então o selo mostra "3" e os itens, nesta ordem, com os textos exatos da RN-11:
  - "NF 1.282 da Atlas Log está vencida" … "R$ 24.200" · "vencida há 6 dias" · "Ver as contas";
  - "3 pagamentos até quinta, 08/10" … "R$ 217.400" · "amanhã" · "Ver as contas";
  - "2 medições de setembro ainda não foram enviadas" … "R$ 255.340" · "competência set" · "Abrir medições".
  - Quando clica em "Ver as contas" do segundo, Então a lista mostra a aba "A pagar", período Esta semana, 5 contas (CP-0901 a CP-0905), e a tela rola até ela. Quando clica em "Abrir medições", Então abre a lista de Medições de setembro.
- **CA-6** (posição de hoje) Então "A receber" pendente "R$ 434.818", com Vencidas "R$ 24.200" · "1 conta", Vencem em 7 dias "R$ 256.410" · "2 contas até 13/10" e Recebidas "R$ 236.460" · "1 conta em setembro". "A pagar" pendente "R$ 303.230", com Vencidas "nenhuma" · "em dia", Vencem em 7 dias "R$ 221.820" · "5 contas até 13/10" e Pagas "R$ 61.950" · "1 conta em setembro". Quando clica em "Vencidas" de A receber, Então a lista mostra a aba A receber, período Este ano, o chip "Status: Vencida" e só a NF 1.282.
- **CA-7** (Movimentações) Em Este mês, Então a lista tem "15 movimentações", começando por 07/10 "qua", "Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)", "CP-0901", Despesa, Pessoal, "sem contrato", "Vence amanhã" (laranja), "−R$ 143.900"; e a linha de 10/10 da NF 1.279 mostra "CT-2024-007 · Mineração Pedra Alta", "Vence em 4 dias" e "+R$ 233.730" em verde.
  - Quando busca "diesel", Então "1 movimentação" (CP-0903).
  - Quando ordena por Valor, Então a primeira é "Rastreamento — mensalidade 18 veículos" (−R$ 1.620) e o rodapé diz "ordenado por valor"; clicando de novo, a primeira é a NF 1.279.
  - Quando busca "xyz", Então "Nenhuma movimentação com essa busca ou esses filtros" e "Limpar busca e filtros", que volta às 15.
  - Clicar numa linha não abre nada nesta demanda.
- **CA-8** (links do Início) Dado o cartão "Próximos 30 dias" do Início, Quando o diretor clica em "+ R$ 24.200 em atraso", Então abre `/financeiro` na aba A receber, período Este ano, Status Vencida, só com a NF 1.282. "a receber" abre a aba A receber, e "a pagar", a aba A pagar.
- **CA-9** (seções das próximas demandas e rodapé) Então "Caixa projetado" e "Os contratos parecem rentáveis?" aparecem no lugar do design com "Em breve", sem número; o segundo tem "Ver a rentabilidade de setembro →", que abre `/financeiro/rentabilidade`. No fim, "Ainda não existe no Movia" com os 4 itens da RN-15. Nenhum texto da tela diz "Trajeto".
- **CA-10** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo) e `marcela.bastos@exemplo.com.br` (administrador), Então veem a tela. Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então não veem "Financeiro" no menu, `/financeiro` mostra "Acesso não autorizado" e a API responde 403.
- **CA-11** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um cliente, uma conta a receber vencida, uma conta a pagar e uma medição em rascunho, Quando um usuário de B abre o Financeiro, Então a visão, os gráficos, os itens de atenção, a posição e a lista mostram só as de B, e a busca pelo número da conta de A não acha nada.
- **CA-12** (estados, teste de componente) Dado uma resposta lenta, Então aparece o esqueleto das seções. Dado que a API falha ou não há conexão, Então aparece o erro com "Tentar de novo", que chama de novo. Dado uma empresa sem nenhuma conta nem medição, Então o cabeçalho não tem "dados desde", a visão mostra "Nenhuma conta lançada para 01/10/2026 a 31/10/2026", a atenção mostra "Nada pede a sua ação agora." e a posição mostra "R$ 0" nos dois quadros.
- **CA-13** (comparação visual) Dado o seed com D = 06/10/2026, Quando o dev captura, em janela de **1440 px** de largura, a tela `/financeiro` (diretor, Este mês, filtros fechados) e o `docs/design/atual/Financeiro.dc.html` aberto no navegador a partir da pasta dele, e põe as duas capturas lado a lado no PR, Então as seções desta demanda aparecem na mesma ordem, com a mesma disposição (Período em faixa, Visão com 3 números e 2 gráficos, Atenção e Caixa lado a lado, Rentabilidade, Contas e Movimentações, rodapé), os mesmos textos e os mesmos números, salvo estas **diferenças aceitas**:
  - Poppins no lugar de Manrope e o vermelho da marca #E11D2E nos destaques (RN-16);
  - a casca do produto (logo, menu com os itens do produto, topo) no lugar da do protótipo, sem "Reiniciar demo";
  - sem o selo "dados de exemplo"; "Hoje: …" no lugar de "Relógio da demo: …";
  - nomes de cliente pela RN-4 ("Mineração Pedra Alta" no lugar de "Pedra Alta");
  - o texto do item de pagamentos com as descrições das contas (RN-11, item 2);
  - os itens de atenção do caixa e do prejuízo, o botão "Cobrar o Diego", o Caixa projetado e a Rentabilidade, que chegam na 030b, na 030c e na 030d;
  - "Movia" no lugar de "Trajeto".

## Dados de teste
Do `docs/design/dados-ficticios.json`, já no seed da 026, da 026c e da 027 (datas relativas a D):

| Registro | Uso |
|---|---|
| `contas_receber` CR-1279 a CR-1284 (em aberto e a NF 1.282 vencida) e CR-1276 (recebida em 10/09) | CA-2, CA-3, CA-5, CA-6, CA-7, CA-8 |
| `contas_pagar` CP-0901 a CP-0910 e CP-0895 (paga em 23/09) | CA-2 a CA-7 |
| `clientes` cli_atlas (contato Diego Furtado, Gerente Administrativo) | CA-5 |
| `medicoes` de setembro: CT-2024-007 (em conferência, R$ 233.020) e CT-2026-001 (rascunho, R$ 22.320); CT-2025-009 ligada à CR-1284 | CA-5, CA-7 (RN-5) |
| Usuários `diretor.lessa`, `patricia.moura`, `marcela.bastos`, `julio.ramos`, `edson.pires`, `renata.duarte` (@exemplo.com.br) | CA-1, CA-10 |
| Empresas A e B criadas no teste | CA-11, CA-12 |

## Fora do escopo
- Caixa projetado (030b); rentabilidade, premissas e gaveta do contrato (030c); gaveta da conta e cobrança (030d).
- Lançar, editar, baixar ou cancelar conta, e informar o saldo (027b).
- Nome curto do cliente no cadastro (P-3).
- Exportar, imprimir, gráficos de outros meses, comparação entre períodos.
- Mudar a lista e o detalhe de Medições (continuam como estão).
- Apagar as telas antigas de Contas e Rentabilidade (030b e 030c).

## Perguntas em aberto
- [x] (bloqueante? não) **P-1** Medições, Contas e Rentabilidade continuam como subitens do Financeiro? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação; plano-acelerado §9):** não. No design, Financeiro é um item só. Ele abre a tela nova; Medições continua como tela de detalhe e do fluxo 4, aberta por links; Contas sai na 030b e Rentabilidade na 030c, porque o conteúdo delas cabe na tela nova (o saldo e o saldo previsto entram no Caixa projetado; os custos por categoria entram na gaveta do contrato).
- [x] (bloqueante? não) **P-2** O que mostrar de dado que não existe no banco? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação):** com o rótulo do próprio design ("estimativa", "projeção", "dado real") quando é cálculo sobre dado real; quando o dado não existe, "Em breve" (seção ainda não feita) ou o bloco "Ainda não existe". Nada é inventado para preencher.
- [x] (bloqueante? não) **P-3** Criar o "nome curto" do cliente no cadastro, para a tela dizer "Pedra Alta"? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação):** não agora. Vale a RN-4, e a diferença fica aceita na comparação visual. Se a Isabela quiser, vira demanda pequena do cadastro de clientes.
- [x] (bloqueante? não) **P-4** "Pagamentos dos próximos dias" olha quantos dias para a frente? — quem responde: diretor do cliente-piloto. **Resposta (coordenação, 10/10/2026, pela recomendação):** de hoje até depois de amanhã, como no design ("até quinta, 08/10"). Pode virar configuração da empresa depois.

## Notas do analista
- **Ordem:** 030a primeiro. A 030b e a 030c dependem só da 030a e podem andar em paralelo; a 030d depende da 030c (a gaveta da conta abre a do contrato).
- **Estimativa:** ~3 dias (a leitura das contas por período, a montagem da atenção e a tela). É a maior das quatro; se apertar, o corte é deixar a RN-10 (avisos de período vazio) só com o texto genérico.
- **Valores sem centavos:** o design mostra reais sem centavos em toda a tela (só a gaveta tem centavos, na 030d), como o cartão do Início (027). As telas de detalhe (Medições) continuam com centavos.
- **Datas relativas:** os números dos CAs valem com D = 06/10/2026, como nos testes da 027. Em outro dia, o seed desloca as contas, mas não os dias da semana: os textos "até quinta" e "em setembro" mudam. Isso é aceito (plano §4).
- **Risco:** os testes do menu (`casca.spec.ts`) e do Início (links da 027) mudam de lado. A tela antiga de Contas continua com os seus testes até a 030b.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend, módulo novo `financeiro`** (`br.com.movia.financeiro`): `GET /api/financeiro`, só leitura, para administrador, diretor e administrativo (403 para os outros). Uma chamada traz o dia e a hora de São Paulo, os clientes (nome e contato), os contratos, **todas** as contas da empresa (a receber e a pagar, com a data de referência, a categoria e o contrato da RN-5 já resolvidos) e as medições da competência anterior ainda não enviadas. As contas de período, filtros, abas, busca, ordem, atenção e posição ficam na tela, como no design (o volume de contas de uma empresa de fretamento é pequeno). Módulo novo porque `medicoes` já depende de `contas` (lançamento da 026c): a leitura junta `contas`, `medicoes` e `contratos` sem criar ciclo.
- **APIs públicas novas, só leitura:** `ContasDaEmpresa.todas()` (módulo `contas`), `MedicoesDaEmpresa.porIds(...)` e `ContratosDaEmpresa.clientes()`. O RLS isola as empresas; nenhuma tabela nova, **sem migração**.
- **Início:** `ContasNoInicio` e o link "contas" do cartão "Próximos 30 dias" passam a abrir `/financeiro` (a receber, em atraso, a pagar). Os links do saldo continuam em `/financeiro/contas` até a 030b trazer o caixa.
- **Frontend:** `app/financeiro/` com o modelo e as contas puras (`financeiro.ts`), a tela (`tela-do-financeiro.*`) e tokens novos `--mv-financeiro-*` no `styles.scss`. Rota `/financeiro`; menu com o item "Financeiro" sem filhos (só a entrada do item, sem mexer no visual da casca, que está na 038). Estado no endereço: `periodo`, `de`, `ate`, `cliente`, `contrato`, `categoria`, `tipo`, `status`, `aba`, `busca`, `ordem`.
- **Riscos:** conflito com a 038 em `menu.ts`/`casca.spec.ts` (mexo só no item Financeiro); textos que dependem do dia (D = 06/10/2026 nos testes).

## Notas do dev
Branch: `demanda/030a-financeiro-tela-unica`. Sem migração.

**Como testar manualmente:** subir o ambiente local com o seed (D = hoje), entrar como `diretor.lessa@exemplo.com.br` e clicar em "Financeiro" no menu. Conferir o período (atalhos e personalizado), clicar num cliente e numa categoria dos gráficos, abrir "Filtros", usar os botões da atenção e os números da posição de hoje, buscar, trocar de aba, ordenar por Data e Valor e recarregar a página (o estado fica no endereço). No Início, os links "a receber", "+ R$ … em atraso", "a pagar" e o "contas" do cartão "Próximos 30 dias" abrem `/financeiro`. Com `julio.ramos@exemplo.com.br`, o item some do menu e `/financeiro` mostra "Acesso não autorizado".

**Testes por CA:**
- CA-1: `casca.spec.ts` "030a CA-1" (item só, `/financeiro`, marcado em `/financeiro/medicoes/:id`); `financeiro.spec.ts` "CA-1 (RN-6)" e "CA-1: cabeçalho"; `FinanceiroComOSeedTest.ca1_…`.
- CA-2: `financeiro.spec.ts` "CA-2: Este mês…" e "CA-2: Visão do período…"; `FinanceiroComOSeedTest.ca2_ca7_…`.
- CA-3: `financeiro.spec.ts` "CA-3: Mês anterior e Este ano", "CA-3: Hoje sem conta…", "CA-3: Hoje mostra o aviso…", "CA-3: Este ano avisa…".
- CA-4: `financeiro.spec.ts` "CA-4: Atlas Log…" e "CA-4: clicar em Atlas Log… recarregar mantém".
- CA-5: `financeiro.spec.ts` "CA-5: os três itens…" e "CA-5: o selo com 3…"; `FinanceiroComOSeedTest.ca5_…` (contato e medições não enviadas da massa).
- CA-6: `financeiro.spec.ts` "CA-6: a posição de hoje…" (função e tela).
- CA-7: `financeiro.spec.ts` "CA-7: Este mês com 15…" e "CA-7: 15 movimentações…".
- CA-8: `financeiro.spec.ts` "CA-8: o link em atraso…" e "CA-8: a pagar…"; `FinanceiroComOSeedTest.ca8_…`; `ContasComOSeedTest` e `InicioComOSeedTest` com os links novos.
- CA-9: `financeiro.spec.ts` "CA-9: Caixa e Rentabilidade Em breve…" (inclui a ordem das seções e nenhum "Trajeto").
- CA-10: `FinanceiroComOSeedTest.ca10_…` (administrativo e administrador 200; tráfego, manutenção e cliente 403), `FinanceiroApiTest.ca10_…` (com motorista); `financeiro.spec.ts` "CA-10".
- CA-11: `FinanceiroApiTest.ca11_empresaBVeSoAsSuasContasClientesContratosEMedicoes` (contas, clientes, contratos e medição em rascunho só de B; nada da A no corpo, o que cobre a busca pelo número da A).
- CA-12: `financeiro.spec.ts` "CA-12: esqueleto…", "CA-12: empresa sem conta…" e "CA-12: empresa sem conta nem medição…".
- CA-13: capturas em `docs/qa/capturas/030a/design.png` e `app.png` (1440 px; a do app com respostas falsas da API iguais à massa).

**Decisões:**
- Módulo novo `financeiro` (só leitura, `GET /api/financeiro`), porque `medicoes` já depende de `contas`; usa as APIs públicas novas `ContasDaEmpresa.todas()`, `MedicoesDaEmpresa.porIds(...)` e `ContratosDaEmpresa.clientes()`. A API manda todas as contas da empresa; período, filtros, atenção, posição e lista são contados na tela, como no design.
- Parâmetros do endereço: `periodo` (hoje, semana, mes-anterior, trimestre, ano, personalizado; sem ele, Este mês), `de`, `ate`, `cliente` (id), `contrato` (número), `categoria`, `tipo` (receita ou despesa), `status` (aberta, vencida, quitada), `aba` (receber ou pagar), `busca`, `ordem` (valor, -valor, -data).
- Links do Início: "a receber" `/financeiro?aba=receber`; "em atraso" `/financeiro?aba=receber&periodo=ano&status=vencida`; "a pagar" `/financeiro?aba=pagar`; título "contas" `/financeiro`. Os links de "saldo hoje" e "saldo previsto" continuam em `/financeiro/contas`, que tem o saldo, até a 030b trazer o Caixa projetado.
- "Abrir medições" abre `/financeiro/medicoes?competencia=2026-09`.
- Recebidas/Pagas sem nenhuma conta nos últimos 30 dias: "R$ 0" e "0 contas nos últimos 30 dias" [HIPÓTESE]. Prazo do item de pagamentos: "hoje", "amanhã" ou "em N dias" do primeiro vencimento.
- A busca ignora maiúsculas e acentos.
- O Financeiro fica marcado no menu em `/financeiro/medicoes`, `/financeiro/contas` e `/financeiro/rentabilidade` pelo começo da rota (o `routerLinkActive` já existente da casca); não mexi no visual do menu (038).
- Estilos em dois arquivos (`tela-do-financeiro.scss` e `lista-do-financeiro.scss`) para caber no orçamento de 8 kB por folha; tokens novos `--mv-financeiro-*` e `--mv-raio-faixa` no `styles.scss`.

**Diferenças em relação ao design que sobraram (todas na lista aceita do CA-13, salvo as marcadas):**
- Poppins e o vermelho da marca; casca do produto; sem o selo "dados de exemplo"; "Hoje: …"; nomes completos dos clientes (RN-4), que cortam com "…" nas colunas estreitas (gráfico de receitas e "Contrato · cliente"); "Movia"; Caixa projetado e Rentabilidade "Em breve"; sem os itens do caixa e do prejuízo; "Ver as contas" no lugar de "Cobrar o Diego".
- **Fora da lista:** as descrições da massa têm "(fictícia)"/"(fictício)" ("Distribuidora de diesel (fictícia)"), então o texto do item de pagamentos e o próximo vencimento trazem o sufixo; é dado do seed, não da tela.
- **Fora da lista:** com Poppins, mais larga que Manrope, o apoio "1 conta em setembro" das Recebidas/Pagas quebra em duas linhas em 1440 px.
- **CA-7 e a massa:** a busca "diesel" acha 2 contas na massa (CP-0903 e a CP-0909 "Oficina Diesel Forte"); o CA espera 1. A busca segue a RN-13 (descrição); o teste confere as duas e usa "distribuidora de diesel" para o caso de 1 resultado. Sugestão ao analista: ajustar o CA-7.

**Débitos:** a tela antiga de Contas e a de Rentabilidade continuam (saem na 030b e na 030c). Os e2e de Playwright não foram tocados nem rodados (`celular.spec.ts` ainda lista as rotas antigas, que continuam existindo).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/030a-financeiro-tela-unica-periodo-visao-atencao-e-movimentacoes.md`.
