---
id: 039
titulo: Deixar a tela Relatórios igual ao design atual
status: concluida
prioridade: MVP
depende_de: [029, 026, 028]
telas: ["docs/design/atual/Relatorios.dc.html (tela inteira, inclusive o script do fim)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: nenhuma
criada_em: 2026-10-10
---

# 039 — Deixar a tela Relatórios igual ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 029 entregou o relatório do mês por cliente a partir das exportações antigas do design. O resultado funciona, mas parece outra tela: cabeçalho com `<select>`, 4 números soltos, dois quadros e uma tabela "Por cliente". O design atual (`docs/design/atual/Relatorios.dc.html`, ADR-011) organiza o mês em indicadores com destaque, faturamento por cliente, pontualidade por contrato, atrasos por motivo, viagens por dia e o resultado por contrato. A linha 11 do `docs/polimento.md` ("conferir contra o design oficial") vale para esta tela.

Esta demanda leva a tela ao design **sem mudar as contas da 029** (RN-2 da 029), as permissões (RN-4 da 029) nem o painel do cliente. Os números de dinheiro vêm das telas que já os calculam: Medições (026) e Rentabilidade (028).

### O que existe hoje e o que muda

| Bloco do design | Hoje (029) | Com a 039 |
|---|---|---|
| Cabeçalho "Relatórios" + "Como foi a operação em setembro" + período | `h1` "Relatórios", subtítulo e `<select>` de mês | rótulo pequeno, título grande, linha do período, botão-pílula do mês, "Exportar PDF" (Em breve) |
| 4 indicadores com mini gráfico e "vs ago" | 4 números (viagens, não realizadas, atrasos, pontualidade) | Faturamento, Margem operacional, Viagens realizadas e Pontualidade, sem mini gráfico e sem comparação (RN-9) |
| Evolução em 12 meses + Leitura do mês | não existe | fora do escopo (não há histórico; RN-9) |
| Faturamento por cliente (rosca) | não existe | novo, com os valores das medições (026) |
| Pontualidade por contrato | existe, com eixo de 97% a 100% | ajuste fino ao design; sem a linha de meta |
| Atrasos e viagens perdidas | existe, com todos os motivos | até 6 linhas, como no design (RN-6) |
| Viagens por dia | não existe | novo, com os números das viagens (precisa de campo novo na API da 029) |
| Frota em setembro | não existe | fora do escopo (RN-9) |
| Resultado por contrato | tabela "Por cliente" | substitui a tabela "Por cliente"; o clique na linha continua abrindo o painel do cliente |

## Objetivo
O escritório abre "Relatórios" e vê o mês como no design: indicadores, faturamento por cliente, pontualidade, falhas por motivo, viagens por dia e o resultado por contrato. Os números são os mesmos de Medições, Rentabilidade e da 029.

## Histórias
- Como diretor, quero ver em uma tela como foi o mês, em dinheiro e em serviço, para decidir sem abrir três telas.
- Como tráfego, quero ver a pontualidade, as falhas e as viagens por dia do mês, sem ver valores, porque dinheiro não é comigo.

## Regras de negócio
- **RN-1** **Contas sem mudança.** Previstas, realizadas, não realizadas, atrasos e pontualidade seguem a RN-2 da 029, e as ocorrências por cliente seguem a RN-3 da 029. A tela não recalcula nada que a API já devolve. _(fonte: 029)_
- **RN-2** **Dinheiro vem de onde já é calculado:**
  - faturamento de cada contrato = valor da medição da competência (`GET /api/medicoes?competencia=AAAA-MM`, 026);
  - custo de cada contrato = soma dos 4 custos estimados, e margem = receita − custo, com a margem % da RN-3 da 028 (`GET /api/rentabilidade?competencia=AAAA-MM`);
  - status da medição de cada contrato = o da 026 (RN-4).

  A tela só chama essas duas APIs para os perfis que veem Financeiro (RN-8). A API de Relatórios continua sem valores. _(fonte: 026 RN-7; 028 RN-2 e RN-3; 029 RN-4)_
- **RN-3** **Contas da apresentação** (todas com os números das APIs, arredondadas meia para cima):
  - faturamento em mil reais com uma casa: R$ 410.535,00 → "R$ 410,5 mil";
  - "média de R$ N por viagem" = faturamento total ÷ realizadas, sem casas: 410.535,00 ÷ 1.379 → "R$ 298";
  - "N% das previstas" = realizadas ÷ previstas, com uma casa: 1.379 ÷ 1.384 → "99,6%";
  - participação de cada cliente na rosca = valor do contrato ÷ faturamento total, com uma casa.

  _(fonte: design, `renderVals()`; conta conferida com a massa)_
- **RN-4** **Cabeçalho:**
  - rótulo "Relatórios" e título "Como foi a operação em setembro"; no mês atual, "Como está a operação em outubro" [HIPÓTESE];
  - linha do período: "1º a 30/09/2026 · 5 contratos · N veículos". N = veículos distintos das viagens realizadas do mês. No mês atual: "1º a 06/10/2026 · até agora · …";
  - "dados fechados em 01/10 às 06:00" do design não entra: o Movia não tem fechamento do mês;
  - botão-pílula do mês, com ícone de calendário e seta: "Setembro 2026"; no mês atual, "Outubro 2026 (até hoje)". Abre a lista dos 12 meses da 029 (o atual e os 11 anteriores), e o mês continua no endereço (`?mes=2026-09`);
  - "Exportar PDF", escuro, como no design, mas desabilitado com a dica "Em breve".

  _(fonte: design; 029)_
- **RN-5** **Indicadores** (cartões do design, nesta ordem):
  - **Faturamento**: "R$ 410,5 mil" e "média de R$ 298 por viagem";
  - **Margem operacional**: "7,4%" e "R$ 30,3 mil após custos estimados". O design diz "custos diretos"; aqui vale o nome da 028;
  - **Viagens realizadas**: "1.379 / 1.384" e "99,6% das previstas · N extras". N = viagens extras concluídas no mês, contadas pelas viagens;
  - **Pontualidade**: "99,1%" e "13 atrasos acima da tolerância". O design diz "acima de 10 min · meta 99%": a tolerância é por contrato e não há meta cadastrada (`docs/polimento.md`).

  _(fonte: design; 026; 028; 029)_
- **RN-6** **Atrasos e viagens perdidas:**
  - subtítulo "18 falhas em setembro, por motivo". O design diz "ocorrências", mas no Movia ocorrência é outra coisa (023);
  - legenda "Atraso acima da tolerância · 13" e "Não realizada · 5";
  - no máximo 6 linhas: os 5 motivos com mais falhas (no empate, pela ordem alfabética) e, se sobrar algum, a linha "Outros motivos" com a soma dos demais;
  - cada barra é dividida entre atraso e não realizada, com a largura proporcional ao motivo com mais falhas, como no design.

  _(fonte: design; 029; "Outros motivos": [HIPÓTESE], para caber nas 6 linhas do design)_
- **RN-7** **Viagens por dia:**
  - uma barra por dia do mês, empilhada: realizadas, não realizadas e extras;
  - realizadas em azul nos dias úteis e em azul-claro no sábado e no domingo. Feriado não é reconhecido, porque o Movia não tem calendário de feriados [HIPÓTESE];
  - escala vertical em múltiplos de 20, até o primeiro múltiplo de 20 acima do maior dia (em setembro, 0 · 20 · 40 · 60) [HIPÓTESE];
  - ao passar o mouse, a dica "ter, 01/09" com Previstas, Realizadas, Não realizadas (se houver), Extras (se houver) e, em vermelho, o motivo de cada não realizada do dia;
  - chips "1.384 previstas", "5 não realizadas" e "N extras";
  - no mês atual, só os dias até hoje.

  A API da 029 ganha a lista por dia, e a regra de contagem continua a da 029. _(fonte: design, `days`; 029 RN-2)_
- **RN-8** **Perfis** (sem mudança na 029 e na 028):
  - `administrador`, `diretor` e `administrativo` veem a tela inteira;
  - `trafego` vê a tela sem dinheiro. Os cartões Faturamento e Margem e o quadro "Faturamento por cliente" não aparecem. Em "Resultado por contrato" só ficam as colunas Contrato, Viagens e Pontualidade, e o link "Ir para medições →" não aparece. A tela não chama `/api/medicoes` nem `/api/rentabilidade` para ele;
  - `manutencao`, `motorista` e `cliente` continuam com 403 e "Acesso não autorizado".

  _(fonte: 029 RN-4; 028 RN-5; 026 RN-6)_
- **RN-9** **Sem dado, sem bloco.** Evolução em 12 meses, mini gráficos dos cartões, "comparando com agosto" e os "▲ x% vs ago", "Leitura do mês", "Frota em setembro" e a linha de meta não entram. A massa tem viagens a partir de 01/09 e medição só de setembro, e não existe meta nem cálculo de disponibilidade da frota. Nenhum número é inventado. _(fonte: brief de fidelidade; HANDOFF §3 "rico, mas verdadeiro")_
- **RN-10** **Resultado por contrato:**
  - colunas Contrato (cliente em negrito e o número do contrato embaixo) · Viagens · Pontualidade · Faturamento · Custo · Margem (barra e %) · Medição (status);
  - ordem: das mais previstas para as menos previstas (720, 252, 208, 120, 84), a mesma ordem do design;
  - a barra da margem vai de 0% a 30% [HIPÓTESE, tirada das larguras do design]. Cores: verde a partir de 20%, amarelo de 12% a 20% e laranja abaixo de 12% [HIPÓTESE]. Margem negativa em vermelho, com "▼" e "prejuízo", como na 028;
  - o status da medição é o selo da 026, com cor, ícone e texto. É link para o detalhe da medição;
  - linha de total: "Total · 5 contratos";
  - clicar na linha abre o painel do cliente da 029 (`?cliente=<id>`), que não muda;
  - a linha "Sem cliente (garagem ou sem viagem)" da 029 continua no fim, antes do total, quando houver, com "N ocorrências" embaixo do nome e "—" nas outras colunas;
  - subtítulo "Setembro 2026 · margem = faturamento − custos estimados (combustível, motoristas, manutenção e veículos)" e o link "Ir para medições →" (`/financeiro/medicoes?competencia=2026-09`).

  _(fonte: design; 026; 028; 029; cores e eixo: [HIPÓTESE])_
- **RN-11** **Faturamento por cliente (rosca):** uma fatia por cliente, do maior valor para o menor, com as cores do design na ordem (azul, roxo, laranja, verde, amarelo). No centro, "410,5" e "R$ mil no mês". Ao passar o mouse numa linha, a fatia engrossa, as outras ficam apagadas e o centro mostra a participação e o nome. _(fonte: design, `cli`)_
- **RN-12** **Pontualidade por contrato:** como na 029 (ordem, eixo de 97% a 100%, marcas 97% · 98% · 99% · 100%), com o subtítulo "Eixo de 97% a 100%", sem a marca da meta, e todas as barras azuis. Embaixo, "Menor pontualidade: Metalúrgica Ferrovale, 3 atrasos em 252 viagens." [HIPÓTESE no texto, no lugar da frase da meta]. _(fonte: design; 029; `docs/polimento.md` "meta de pontualidade")_
- **RN-13** **Estilo:** cartões brancos com cantos de 18 px (indicadores) e 20 px (quadros), sombra leve, títulos de quadro com 18 px em negrito e subtítulo cinza, espaçamentos e grade do design, com 1 a 3 quadros por linha. Fonte Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar da Manrope e dos vermelhos do design (#e23a2b nas não realizadas). _(fonte: ADR-011)_

## Critérios de aceite
Dados: seed local da IML (com 026, 028 e a extensão da 029), D = 06/10/2026, relógio às 06:40.

- **CA-1** (cabeçalho e indicadores) Dado `diretor.lessa@exemplo.com.br`, Quando abre "Relatórios", Então vê:
  - "Relatórios", "Como foi a operação em setembro" e "1º a 30/09/2026 · 5 contratos · N veículos" (N confere com uma contagem no banco das viagens realizadas de setembro);
  - o botão "Setembro 2026" e "Exportar PDF" desabilitado com "Em breve";
  - os cartões "Faturamento": "R$ 410,5 mil" e "média de R$ 298 por viagem"; "Margem operacional": "7,4%" e "R$ 30,3 mil após custos estimados"; "Viagens realizadas": "1.379 / 1.384" e "99,6% das previstas · 0 extras"; "Pontualidade": "99,1%" e "13 atrasos acima da tolerância";
  - nenhum mini gráfico, "vs ago", "comparando com…", "Evolução em 12 meses", "Leitura do mês" nem "Frota em setembro".
- **CA-2** (faturamento por cliente) Então o quadro "Faturamento por cliente", com o subtítulo "Setembro 2026", lista nesta ordem:

  | Cliente | % | Valor |
  |---|---|---|
  | Mineração Pedra Alta | 56,8% | R$ 233,0 mil |
  | Metalúrgica Ferrovale | 20,9% | R$ 85,7 mil |
  | Laticínios Vertente | 10,9% | R$ 44,9 mil |
  | Atlas Log — Centro de Distribuição | 6,0% | R$ 24,6 mil |
  | Hospital Vida Plena | 5,4% | R$ 22,3 mil |

  No centro, "410,5" e "R$ mil no mês". Quando passa o mouse em Metalúrgica Ferrovale, Então o centro mostra "20,9%" e "Metalúrgica Ferrovale", e as outras fatias ficam apagadas.
- **CA-3** (pontualidade e motivos) Então:
  - "Pontualidade por contrato" mostra Atlas Log — Centro de Distribuição 100,0% · 0 atrasos, Hospital Vida Plena 99,2% · 1 atraso, Laticínios Vertente 99,0% · 2 atrasos, Mineração Pedra Alta 99,0% · 7 atrasos e Metalúrgica Ferrovale 98,8% · 3 atrasos, nesta ordem, sem a marca de meta, e a frase "Menor pontualidade: Metalúrgica Ferrovale, 3 atrasos em 252 viagens.";
  - "Atrasos e viagens perdidas" mostra "18 falhas em setembro, por motivo" e 6 linhas: "Trânsito intenso" 4, "Chuva forte" 3, "Acidente na via" 2, "Quebra do veículo sem reserva disponível a tempo" 2, o primeiro em ordem alfabética dos motivos com 1 falha e "Outros motivos" 6. As linhas somam 18.
- **CA-4** (viagens por dia) Então "Viagens por dia" mostra 30 barras, com os chips "1.384 previstas", "5 não realizadas" e "0 extras" e a escala 0 · 20 · 40 · 60. As previstas são 52 em cada dia útil, 36 aos sábados, 28 aos domingos e 36 em 07/09, e a soma dá 1.384. 06/09 e 13/09 ficam em azul-claro, e 07/09 em azul. Quando passa o mouse num dia com viagem não realizada, Então a dica mostra o dia no formato "qua, 02/09", Previstas, Realizadas, Não realizadas e o motivo em vermelho. Num dia sem falha, a dica não tem a linha "Não realizadas". A API devolve os 30 dias e a soma das não realizadas por dia é 5.
- **CA-5** (resultado por contrato) Então "Resultado por contrato" mostra:

  | Contrato | Viagens | Pontualidade | Faturamento | Custo | Margem | Medição |
  |---|---|---|---|---|---|---|
  | Mineração Pedra Alta · CT-2024-007 | 716 / 720 | 99,0% | R$ 233,0 mil | R$ 212,6 mil | 8,7% | Em conferência |
  | Metalúrgica Ferrovale · CT-2023-011 | 252 / 252 | 98,8% | R$ 85,7 mil | R$ 79,4 mil | 7,3% | Aprovada pelo cliente |
  | Laticínios Vertente · CT-2025-002 | 207 / 208 | 99,0% | R$ 44,9 mil | R$ 39,9 mil | 11,2% | Enviada ao cliente |
  | Hospital Vida Plena · CT-2026-001 | 120 / 120 | 99,2% | R$ 22,3 mil | R$ 26,4 mil | ▼ −18,5% prejuízo | Rascunho |
  | Atlas Log — Centro de Distribuição · CT-2025-009 | 84 / 84 | 100,0% | R$ 24,6 mil | R$ 21,8 mil | 11,2% | Faturada · NF 1.284 |
  | **Total · 5 contratos** | **1.379 / 1.384** | **99,1%** | **R$ 410,5 mil** | **R$ 380,2 mil** | **7,4%** | |

  As margens positivas ficam em laranja, e a do Vida Plena em vermelho. Quando clica no selo "Em conferência", Então abre a medição do CT-2024-007. Quando clica na linha da Metalúrgica Ferrovale, Então abre o painel da 029 com os 3 atrasos (16/09, 18/09 e 28/09) e "Nenhuma ocorrência registrada neste mês.". "Ir para medições →" abre Medições em setembro.
- **CA-6** (mês atual) Quando escolhe "Outubro 2026 (até hoje)", Então o título é "Como está a operação em outubro", o período é "1º a 06/10/2026 · até agora · …", e os números operacionais são os do CA-3 da 029 (com o resumo "230 / 230", como nas notas do dev da 029). Faturamento e Margem mostram "—", com "Sem medição de outubro" e "Sem custos estimados de outubro" [HIPÓTESE no texto]. A rosca mostra "Nenhuma medição neste mês.". O resultado por contrato mostra "—" em Faturamento, Custo, Margem e Medição, e a linha "Sem cliente (garagem ou sem viagem)" com "3 ocorrências". "Viagens por dia" mostra só de 01/10 a 06/10.
- **CA-7** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego), Quando abre "Relatórios", Então vê só os cartões "Viagens realizadas" e "Pontualidade", não vê "Faturamento por cliente", e o "Resultado por contrato" tem só Contrato, Viagens e Pontualidade, sem "Ir para medições →". Nenhuma chamada a `/api/medicoes` ou `/api/rentabilidade` sai da tela (teste de componente). Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a tela inteira. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então `/relatorios` mostra "Acesso não autorizado", e a API responde 403, como na 029.
- **CA-8** (isolamento) Dado as empresas A e B do teste da 029 (CA-6), cada uma com uma viagem concluída com atraso num dia diferente, Quando um usuário de B abre o relatório do mês, Então a lista por dia só tem a viagem de B, a contagem de veículos é 1, e a rosca e o resultado por contrato só mostram o contrato de B.
- **CA-9** (estados) _(testes de componente)_
  - Dado a API de Relatórios lenta, Então cada quadro mostra o esqueleto no formato dele (cartões, rosca, barras, tabela).
  - Dado que a API de Relatórios falha, Então aparece o erro da 029 com "Tentar de novo".
  - Dado que só `/api/medicoes` ou `/api/rentabilidade` falha, Então os quadros de dinheiro mostram "Não foi possível carregar os valores do mês." com "Tentar de novo", e os quadros de operação continuam.
  - Dado um mês sem viagens, Então aparece "Nenhuma viagem neste mês." (029).
- **CA-10** (comparação visual) Dado o app em 1440 × 900 com o diretor em setembro e o `Relatorios.dc.html` aberto no navegador na mesma largura, Quando as duas capturas são postas lado a lado (anexadas ao PR), Então a estrutura, a ordem dos blocos, os textos, os espaçamentos, os cantos e as sombras batem. As diferenças aceitas são só estas:
  - Poppins e #E11D2E no lugar da Manrope e dos vermelhos do design;
  - os números da massa no lugar dos do protótipo (410,5 e não 410,6; margens da 028; motivos da massa);
  - sem mini gráficos, comparações, "Evolução em 12 meses", "Leitura do mês", "Frota em setembro" e linha de meta (RN-9). Por isso, "Viagens por dia" ocupa a linha inteira;
  - "falhas" no lugar de "ocorrências", "acima da tolerância" no lugar de "> 10 min", sem "dados fechados em…";
  - "Exportar PDF" desabilitado; selo da medição com ícone (026 RN-4); "Outros motivos" quando houver;
  - a casca (menu e topo) é a da 004.

  O design não tem versão de celular: não há comparação em 375 px.
- **CA-11** (nada quebra) Os testes da 029 (`RelatoriosComOSeedTest`, `RelatoriosApiTest`) continuam passando com os mesmos números. `relatorios.spec.ts` e `e2e/relatorios.spec.ts` mudam só no que é apresentação ("Por cliente" vira "Resultado por contrato", seletor vira botão-pílula), e cada mudança fica listada nas notas do dev.

**Não se aplica:** auditoria (tela só de leitura); sem conexão do app do motorista; placa (a tela não mostra placa).

## Dados de teste
| Registro | Usado em |
|---|---|
| 5 medições de setembro (026): R$ 410.535,00, status de cada contrato | CA-1, CA-2, CA-5 |
| 5 custos de setembro (028): total R$ 380.241,08, margem 7,4%, Vida Plena −18,5% | CA-1, CA-5 |
| Viagens de setembro da 029: 1.384 previstas, 1.379 realizadas, 5 não realizadas, 13 atrasos, 18 motivos | CA-1, CA-3, CA-4, CA-5 |
| Metalúrgica Ferrovale: atrasos em 16/09, 18/09 e 28/09 | CA-5 |
| Outubro: OC-0401 a OC-0406, "Sem cliente" com 3 | CA-6 |
| `diretor.lessa`, `julio.ramos`, `patricia.moura`, `edson.pires`, `renata.duarte`; empresas A e B do teste | CA-7, CA-8 |

## Fora do escopo
- Evolução em 12 meses, mini gráficos, comparação com o mês anterior ("comparando com agosto", "▲ 3,2% vs ago"): demanda futura, quando houver histórico de medições e viagens.
- "Leitura do mês" (frases automáticas): precisa de regras de negócio que ninguém definiu.
- "Frota em setembro" (disponibilidade, dias em operação, reserva e manutenção, km rodados, consumo, custo por km, "mais tempo parado"): demanda futura. Consumo não tem dado, e a disponibilidade precisa de regra.
- Meta de pontualidade por contrato; calendário de feriados.
- Exportar PDF (o botão fica "Em breve"); enviar ao cliente; portal do cliente (B5).
- Casca (menu, busca, sino, usuário): é da 004.
- Qualquer mudança nas contas da 029, na receita da 026 ou nos custos da 028.

## Perguntas em aberto
- [x] (bloqueante? não) O tráfego vê Relatórios sem dinheiro (RN-8). Prefere esconder também a coluna "Medição" (status) dele, ou mostrar? — quem responde: Isabela. **Recomendação:** esconder, como está, porque a medição é do Financeiro (026 RN-6). **Decidido pela recomendação (dev, 14/10/2026):** o tráfego não vê a coluna "Medição".
- [x] (bloqueante? não) "Viagens por dia" com 0 extras em setembro enquanto Medições mostra 10 extras: a massa de viagens não tem as extras de setembro (029, notas do analista). Gerar as 10 extras no seed? — quem responde: Isabela. **Recomendação:** sim, numa demanda de massa, para os dois números baterem. **Decidido pela recomendação (dev, 14/10/2026):** fica para uma demanda de massa; a 039 não mexe no seed e mostra "0 extras", que é o que as viagens dizem.

## Notas do analista
- **Tamanho:** cerca de 3 dias, quase tudo no frontend (rosca, barras empilhadas com dica, cartões e tabela). O backend só ganha a lista por dia, as extras e a contagem de veículos na resposta de `/api/relatorios`, sem tabela e sem migração. Se apertar, corte nesta ordem: (1) a dica dos dias (fica só a barra); (2) o realce da rosca ao passar o mouse.
- **Versões do design:** só há uma. As propriedades do protótipo (`comparar`, `tendencia`, `leitura`) controlam blocos que ficam fora (RN-9).
- **Divergências de número com o protótipo:** o design mostra margens de 24,3%, 25,3% etc. e "R$ 410,6 mil". Vale a massa (028 e `docs/polimento.md`). O design mostra motivos que não existem na massa ("Pane mecânica"); valem os textos da massa (029).
- **Ordem do resultado por contrato:** pelas previstas, que reproduz a ordem do design sem campo novo e resolve, nesta tela, o item "ordem das linhas igual ao design" do `docs/polimento.md`.
- **Celular:** o design não tem versão de celular; para não rolar de lado em 375 px (`e2e/celular.spec.ts`), abaixo de 768 px só o dia 1 e os múltiplos de 5 têm número embaixo das barras.
- **Polimento:** ao entregar, o dev tira de `docs/polimento.md` a linha "Relatórios · meta de pontualidade" (vira fora do escopo registrado aqui) e atualiza a linha 11 para dizer que Relatórios foi conferido.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend, `relatorios`:** a resposta de `GET /api/relatorios` ganha `dias` (um por dia do mês, até hoje no mês atual: previstas, realizadas, não realizadas, extras e os motivos das não realizadas, com a regra de contagem da 029), `extras` (extras concluídas no mês) e `veiculos` (veículos distintos das viagens concluídas). Tudo calculado na leitura, com as viagens que o serviço já lê; sem tabela e sem migração.
- **Backend, `rentabilidade`:** `GET /api/rentabilidade` aceita `?competencia=AAAA-MM` (RN-2). Sem o parâmetro, segue como hoje (a última competência com custos); com ele, devolve a competência pedida ou a lista vazia se ela não tem custos. As contas da 028 não mudam.
- **Frontend, `relatorios/`:** a tela é refeita pelo `Relatorios.dc.html`: cabeçalho com o botão-pílula do mês e "Exportar PDF" (Em breve), 4 cartões, rosca do faturamento, pontualidade por contrato, atrasos por motivo (até 6 linhas), viagens por dia com dica e o resultado por contrato. Medições e Rentabilidade são lidas pelos serviços que já existem (`MedicoesService.listar` e uma chamada nova com a competência), só para quem vê o Financeiro; a falha delas não derruba os quadros de operação. O painel do cliente da 029 não muda.
- **Testes:** `RelatoriosComOSeedTest` e `RelatoriosApiTest` ganham os casos da 039 sem mexer nos números da 029; teste do parâmetro da rentabilidade; `relatorios.spec.ts` reescrito nos blocos de apresentação; `e2e/relatorios.spec.ts` ajustado ao botão-pílula e à tabela nova.
- **Riscos:** a rosca e as barras são SVG/CSS próprios (sem biblioteca de gráfico); a contagem de veículos usa o veículo da viagem e não os trechos.
## Notas do dev
Branch: `demanda/039-relatorios-fiel-ao-design`.

**Como testar manualmente**
1. Suba o ambiente local (README) com o seed e entre como `diretor.lessa@exemplo.com.br`. Para os números exatos dos CAs, o seed precisa estar com D = 06/10/2026 (`--spring.flyway.placeholders.diaDaMassa=2026-10-06`).
2. Abra "Relatórios": setembro, com os 4 cartões, a rosca, a pontualidade, os motivos (6 linhas), as 30 barras por dia e o resultado por contrato. Passe o mouse numa linha da rosca e num dia com não realizada.
3. Clique no selo "Em conferência" (abre a medição) e numa linha da tabela (abre o painel da 029). "Ir para medições →" abre Medições em setembro.
4. No botão "Setembro 2026", escolha "Outubro 2026 (até hoje)": título "Como está…", "até agora", cartões de dinheiro com "—" e a linha "Sem cliente".
5. Entre como `julio.ramos@exemplo.com.br` (tráfego): só "Viagens realizadas" e "Pontualidade", sem rosca e com 3 colunas na tabela. No DevTools, nenhuma chamada a `/api/medicoes` ou `/api/rentabilidade`.

**Testes por CA**
| CA | Teste |
|---|---|
| CA-1 | `relatorios.spec.ts` "039 CA-1: cabeçalho, botão do mês…" e "039 CA-1 e RN-4: o botão do mês abre os 12 meses…"; `RelatoriosComOSeedTest.d039_ca1_veiculosDasConcluidasDeSetembro_0Extras_eODinheiroDasMedicoesEDaRentabilidade` (veículos contra o banco, R$ 410.535,00, R$ 298, R$ 380.241,08 e 7,4%); `e2e/relatorios.spec.ts` |
| CA-2 | `relatorios.spec.ts` "039 CA-2: faturamento por cliente…"; função `fatiasDaRosca` em "039 RN-10 e RN-11" |
| CA-3 | `relatorios.spec.ts` "039 CA-3: pontualidade sem meta…" e "039 RN-6"; `RelatoriosComOSeedTest.ca2_motivosSomam18…` (029, sem mudança) |
| CA-4 | `RelatoriosComOSeedTest.d039_ca4_trintaDiasDeSetembro_comAsPrevistasPorDiaDaSemana_e5NaoRealizadasComMotivo` (30 dias, 52/36/28 e 36 em 07/09, soma 1.384, 5 não realizadas); `relatorios.spec.ts` "039 CA-4: 30 barras…" e "039 RN-7" |
| CA-5 | `relatorios.spec.ts` "039 CA-5: resultado por contrato…" e "039 CA-5 e 029 CA-2: a linha da Ferrovale abre o painel…" |
| CA-6 | `RelatoriosComOSeedTest.d039_ca6_outubroSoAteHoje_semMedicaoNemCustoDeOutubro`; `relatorios.spec.ts` "039 CA-6"; `e2e/relatorios.spec.ts` (mês atual) |
| CA-7 | `relatorios.spec.ts` "039 CA-7" (tráfego sem chamar `/api/medicoes` e `/api/rentabilidade`, administrativo, manutenção); `RelatoriosComOSeedTest.d039_ca7_trafegoVeOsDiasMasNaoOsValores` e `ca5_trafegoEAdministrativoVeem…` (029); `RelatoriosApiTest.ca5_quatroPerfisVeem_manutencaoMotoristaEClienteRecebem403` (029); `e2e/relatorios.spec.ts` "039 CA-7" e "029 CA-5" |
| CA-8 | `RelatoriosApiTest.d039_ca8_empresaBVeSoOsDiasOVeiculoEOContratoDela` (dias, veículo, medições e rentabilidade só da empresa B) |
| CA-9 | `relatorios.spec.ts` "039 CA-9: esqueleto de cada quadro…" e "039 CA-9: dinheiro carregando e depois com erro…" |
| CA-10 | Capturas em 1440 de largura do app (diretor, setembro, seed com D = 06/10/2026) e do `Relatorios.dc.html`, comparadas lado a lado; o resultado está na descrição do PR. As imagens não sobem pelo `gh`: anexar pela interface do GitHub |
| CA-11 | `RelatoriosComOSeedTest` e `RelatoriosApiTest` da 029 passam sem mudar números; mudanças de apresentação listadas abaixo |

**Mudanças nos testes da 029 (CA-11), só de apresentação**
- `relatorios.spec.ts`: o `h1` passou a ser o título "Como foi a operação em setembro" e "Relatórios" virou o rótulo pequeno (`.rotulo-da-tela`); o `<select>` virou o botão-pílula (`.pilula-do-mes`) com o menu dos 12 meses, e o rótulo do mês virou "Setembro 2026" / "Outubro 2026 (até hoje)"; a tabela "Por cliente" (`.tabela-relatorio`) virou "Resultado por contrato" (`.tabela-resultado`), ordenada pelas previstas e com a linha de total; os 4 números soltos viraram os cartões do design; o quadro por motivo mostra até 6 linhas. O painel do cliente e os textos dele não mudaram.
- `e2e/relatorios.spec.ts`: mesmas trocas (rótulo, `h1`, botão-pílula, `.tabela-resultado`, cartões); ganhou o teste do tráfego (039 CA-7).
- `RelatoriosApiTest`: o cenário ganhou o dia da viagem como parâmetro (o padrão continua 8) e o id do contrato no `record`, para o CA-8.

**Decisões**
- **Rentabilidade por competência:** `GET /api/rentabilidade` aceita `?competencia=AAAA-MM` (RN-2 cita essa chamada, que não existia). Sem o parâmetro, nada muda para o Financeiro (030c); com uma competência sem custos, vem `competencia: null` e a lista vazia. A tela ainda descarta uma resposta de outra competência.
- **Veículos do período:** veículos distintos das viagens concluídas do mês (regulares e extras), pelo veículo gravado na viagem; os trechos (troca de veículo no meio da viagem) não entram [HIPÓTESE].
- **Motivos (RN-6):** com até 6 motivos aparecem todos; com 7 ou mais, os 5 maiores e "Outros motivos". Mostrar "Outros motivos" com um único motivo esconderia o nome dele sem ganhar espaço. A ordem do empate é a alfabética em português (`localeCompare`).
- **Resultado por contrato:** uma linha por cliente da 029, com os contratos dele embaixo do nome; medição e custos entram pelo número do contrato. Na massa, cada cliente tem um contrato. A margem do total e do cartão usa só os contratos com medição e custo (como a 028).
- **Margem negativa:** "▼ −18,5% prejuízo" no vermelho da marca, sem barra (a barra vai de 0% a 30%). Margem total negativa também fica no vermelho da marca no cartão.
- **Legenda de "Viagens por dia":** "Fim de semana" no lugar de "Fim de semana e feriado", porque feriado não é reconhecido (RN-7).
- **Falha só do dinheiro (CA-9):** os cartões de Faturamento e Margem mostram "—" e a frase, e a rosca e o resultado por contrato mostram a frase com "Tentar de novo". Os quadros de operação continuam.
- **Exportar PDF:** botão desabilitado com a dica "Em breve" ao passar o mouse e "(em breve)" para leitor de tela.
- **Estilo:** a tela deixou de usar `frota/lista-de-onibus.scss` e tem os próprios arquivos de estilo (`relatorios.scss`, `graficos-do-relatorio.scss`, `tabela-do-relatorio.scss`, `estados-do-relatorio.scss`), separados pelo orçamento de 12 kB por arquivo. As cores novas viraram tokens `--mv-relatorio-*` em `styles.scss`; o vermelho das não realizadas passou a ser o da marca.
- **Polimento:** saiu de `docs/polimento.md` a linha "Relatórios · meta de pontualidade", e a linha da conferência com o design diz que Relatórios foi conferido.

**Débitos**
- Gerar as extras de setembro no seed (pergunta 2), para "Viagens por dia" e Medições baterem.
- Se um cliente tiver mais de um contrato, o resultado continua numa linha por cliente; separar por contrato pede a lista por contrato na API da 029.


<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
