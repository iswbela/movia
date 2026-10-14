---
id: 032a
titulo: Deixar a lista de Viagens igual ao design atual (abas, filtros, indicadores, gráficos e tabela)
status: concluida
prioridade: MVP
depende_de: [018a, 018b, 018c, 018d, 029]
telas: ["docs/design/atual/Viagens 1b.dc.html (versão escolhida): cabeçalho, abas, faixa de filtros com o botão 'Filtros', indicadores, gráficos de cada aba, tabela e paginação", "docs/design/atual/Viagens.dc.html (1a): mesma estrutura, mais espaçada; só para comparar", "docs/design/atual/LEIA-ME.md (exceções de fonte, cor e nome)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
migracao: nenhuma
criada_em: 2026-10-10
---

# 032a — Deixar a lista de Viagens igual ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A tela Viagens (018a, 018b, 018c e 018d) foi feita com as exportações antigas do protótipo. O design atual (`docs/design/atual/`, baixado em 10/10/2026) mudou a lista: indicadores em cartões por aba, um gráfico por aba ("Viagens por dia", "Pontualidade por cliente", "Por que atrasou ou não aconteceu", "O dia, das 04h à 01h" e "Viagens marcadas por dia"), o período como seletor ao lado da busca, oito filtros, a tabela com outras colunas e outros textos, e a aba "Já aconteceram" passou a incluir as viagens de hoje que já terminaram. Pela ADR-011, o design manda na apresentação e na interação.

O pedido (lista, abas, painel e as ações de criar, editar, cancelar e excluir) passa de 3 dias e foi dividido:
- **032a (esta):** a lista inteira (cabeçalho, abas, filtros, indicadores, gráficos, tabela e paginação), com o pouco de backend que ela pede;
- **032b:** o painel da viagem, os painéis "Nova viagem", "Editar" e "Corrigir", os modais de cancelar, marcar como não realizada e excluir, e os avisos de rodapé.

## Objetivo
Quem abre Viagens vê a lista exatamente como no design 1b: cada aba com os indicadores e o gráfico dela, filtros que se abrem no botão "Filtros", e a tabela com as colunas, os selos e os textos do design. As regras, as permissões e os números das demandas 018 continuam valendo.

## Histórias
- Como diretor, quero ver de cara a pontualidade e as falhas dos últimos 7 dias, para saber se a operação está bem sem montar planilha.
- Como tráfego, quero ver as viagens marcadas por dia, para enxergar o dia que está sem motorista ou com extra.
- Como qualquer pessoa do escritório, quero clicar num indicador ou num dia do gráfico e ver só aquelas viagens na tabela.

## Escolha entre as versões 1a e 1b
**Recomendação: 1b** (`Viagens 1b.dc.html`). A coordenação decide (plano acelerado, §9).
- **A tabela aparece mais cedo.** Na 1b, os filtros ficam fechados atrás do botão "Filtros", com o número de filtros ativos, e os indicadores são compactos (22 px, em vez de 30 px). Os gráficos da aba "Já aconteceram" ficam lado a lado e mais baixos (96 px, em vez de 170 px). Em 1440 px, a tabela começa na primeira tela. A lista é a ferramenta de trabalho do dia, e o gráfico é apoio.
- **É mais perto do que já existe.** O produto já tem o botão "Filtros" que abre e fecha os chips (018a). A 1b o mantém, e a 1a o tira.
- **O período inicial é mais leve.** Na 1b, "Já aconteceram" abre em "Últimos 7 dias" (282 viagens na massa), e não no mês anterior inteiro (1.384). "Setembro/2026" fica a um clique.
- O painel da viagem, os formulários, os modais e os avisos são iguais nas duas versões. Só a lista muda.
- **Custo da 1b:** com os filtros fechados, quem não conhece a tela não vê os chips. Isso é compensado pelo número no botão e pela faixa de filtros ativos, que aparece mesmo com os filtros fechados (como no design).

## Regras de negócio

**Exceções fixas ao design** _(fonte: ADR-011; `docs/design/atual/LEIA-ME.md`)_
- **RN-1** Fonte Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar da Manrope e dos vermelhos do design (#e23a2b, #c6281a, #b3261a e #ae1800). As outras cores do design (verde #2a9d4f, laranja #e0702a, azul #2f6fd6, cinzas e fundos) ficam como estão. Não entram: o selo "dados de exemplo", "Relógio da demo: ter 06/10/2026, 06:40" e o "Reiniciar demo". O nome é Movia.

**Cabeçalho e abas** _(fonte: design 1b, linhas 48 a 70)_
- **RN-2** O cabeçalho mostra:
  - o sobretítulo "Viagens" e o título "Todas as viagens, feitas e marcadas" (24 px, peso 800);
  - à direita, o botão grafite "Nova viagem" com o ícone "+", só para quem cria (018d, RN-15);
  - o botão "Exportar ▾" não entra (RN-20).

  Abaixo do cabeçalho, as abas vêm num seletor em pílula (fundo branco; a aba ativa em #24221f com texto branco): "Já aconteceram", "Hoje" e "Marcadas".
- **RN-3** **O que entra em cada aba** (substitui a 018a, RN-4, que era hipótese):
  - **Já aconteceram:** as viagens com data antes de hoje (D), mais as de hoje já terminadas (Concluída ou Não realizada);
  - **Hoje:** todas as de D, inclusive as terminadas. As de hoje terminadas aparecem nas duas abas;
  - **Marcadas:** as de depois de D.

  A viagem excluída (018b, RN-10) não aparece em nenhuma aba, a não ser com o filtro "Status: excluída" (RN-9). _(fonte: design, `inTab`; [HIPÓTESE] na exclusão, que o design trata como status)_
- **RN-4** **Período e ordem iniciais de cada aba:**

  | Aba | Atalhos de período | Período inicial | Ordem inicial |
  |---|---|---|---|
  | Já aconteceram | "Hoje", "Ontem", "Últimos 7 dias" (D−6 a D), "Setembro/2026" (o mês anterior), "Personalizado" | Últimos 7 dias | Data, da mais recente para a mais antiga |
  | Hoje | nenhum (o seletor não aparece) | — | Saída prevista, da mais cedo para a mais tarde |
  | Marcadas | "Amanhã", "Próximos 7 dias", "Próximos 30 dias", "Personalizado" | Próximos 7 dias | Data, da mais próxima para a mais distante |

  Ao trocar de aba, o período e a ordem voltam aos iniciais da aba, e o filtro de Status é limpo. A busca e os outros filtros continuam. _(fonte: design 1b, `tabDefaults` e `setTab`)_

**Faixa de filtros** _(fonte: design 1b, linhas 72 a 118)_
- **RN-5** A faixa é um cartão branco com cantos de 20 px. A primeira linha tem:
  - a busca "Buscar por nº da viagem, linha, motorista ou ônibus", em pílula cinza (a regra da busca não muda, 018a);
  - o seletor de período em pílula, só em "Já aconteceram" e "Marcadas", com o atalho ativo em grafite;
  - em "Personalizado", os dois campos de data com "até" entre eles;
  - o botão "Filtros", com o ícone de três traços. Ele mostra, em vermelho da marca, o número de filtros ativos (RN-8) e a seta "▾" (fechado) ou "▴" (aberto). Aberto, fica grafite com texto branco; fechado, fica cinza (#f5f6f8).

  **Os filtros começam fechados.** Abertos, mostram os 8 chips (RN-6) e o interruptor "Só com problema" (38 × 22 px, trilho grafite quando ligado). "Visões salvas" não entra (RN-20).
- **RN-6** **Chips:** Cliente, Linha, Turno, Sentido, Tipo, Status, Motorista e Ônibus, nesta ordem. Cada chip:
  - abre um menu com a busca "Buscar cliente" (e assim por diante, com o nome do chip em minúscula);
  - lista as opções com caixa de marcar e a quantidade de viagens no período da aba. Sem nenhuma, aparece "Nada encontrado.";
  - tem os botões "Limpar" e "Pronto";
  - com seleção, fica grafite e mostra o número de opções marcadas.

  As opções vêm das viagens da aba no período:
  - Linha aparece como "302 · Contagem (Cidade Industrial) → Ferrovale";
  - Tipo: "regular" e "extra";
  - Motorista e Ônibus têm a opção "A definir" para quem não tem;
  - Status usa os nomes da tela (RN-12): "atrasada", "não realizada", "em andamento", "no horário", "programada", "cancelada" e "excluída", nesta ordem.

  _(fonte: design, `chips`, `val`, `optLabel` e `C.ORD`)_
- **RN-7** **Filtros no endereço:** os 8 chips, a busca, "Só com problema", o período e as datas continuam no endereço, como na 018a, com os nomes `cliente`, `linha`, `turno`, `sentido`, `tipo`, `status`, `motorista` e `onibus`. O link do Início `/viagens?aba=hoje&problema=atraso` continua valendo, com o filtro ativo "Atraso acima da tolerância". O endereço antigo `status=concluida` passa a valer como "no horário" mais "atrasada" [HIPÓTESE, para links salvos não quebrarem].
- **RN-8** **Filtros ativos:** abaixo da faixa, separada por um traço, aparece uma pílula azul (#e8eefb, texto #2456a8) com "×" para cada filtro, mesmo com os filtros fechados:
  - um valor de chip: "Cliente: Mineração Pedra Alta", "Status: atrasada";
  - "Só com problema";
  - a busca: "Busca: “1009”".

  Depois delas vem "Limpar filtros", sublinhado, em vermelho da marca. **O período não vira pílula**, porque já está no seletor. O número do botão "Filtros" é a quantidade dessas pílulas. "Limpar filtros" tira chips, busca e "Só com problema", e não mexe no período. _(fonte: design, `active` e `limpar`)_
- **RN-9** **Status "excluída":** só com esse valor marcado no chip Status a lista traz as viagens excluídas da aba, em cinza riscado. Para isso, a API da lista aceita pedir as excluídas, que voltam com a marca de excluída. Sem o pedido, nada muda em relação à 018b. _(fonte: design, `showEx` e o texto "Para ver, filtre Status: excluída."; 018b, RN-10)_

**Indicadores** _(fonte: design 1b, linhas 121 a 129 e `kpis`)_
- **RN-10** Os indicadores ficam numa grade de cartões brancos, com cantos de 18 px. Cada cartão tem o rótulo (14 px), o valor (22 px, peso 800) e uma linha de apoio (14 px, cinza). Os que filtram mostram a dica "Clique para filtrar a tabela". Clicar marca o filtro, e clicar de novo tira. Com o filtro marcado, o cartão ganha um contorno grafite de 2 px.

  As contas usam as viagens da aba no período e com os filtros, **sem as canceladas e sem as excluídas**.

  | Aba | Cartão | Valor | Linha de apoio | Cor do valor | Clique filtra |
  |---|---|---|---|---|---|
  | Já aconteceram | Viagens realizadas | no horário + atrasadas | "de N (x%)", com N = todas as do cartão | padrão | — |
  | | Pontualidade | (realizadas − atrasadas) ÷ realizadas, com 1 casa ("98,6%"; 100 vira "100%"; sem realizadas, "—") | "pela tolerância de cada contrato" | padrão | — |
  | | Atrasos acima da tolerância | atrasadas | "na chegada, pela tolerância do contrato" | laranja (#a3470a) se > 0 | Status: atrasada |
  | | Não realizadas | não realizadas | "entram como falta na medição" | vermelho (#b3261a → marca) se > 0 | Status: não realizada |
  | | Extras | tipo extra | "fora da escala regular" | padrão | Tipo: extra |
  | Hoje | Viagens hoje | todas | "ter 06/10"; com cancelada, "ter 06/10 · 1 cancelada" | padrão | — |
  | | Concluídas | no horário + atrasadas | "até as HH:MM" (agora); com não realizada, "1 não realizada" | verde (#1b6b33) | — |
  | | Em andamento | em andamento | "agora" | azul (#2456a8) | Status: em andamento |
  | | Programadas | programadas | "até a 01h" | padrão | Status: programada |
  | | Atrasadas | atrasadas | "acima da tolerância" | laranja se > 0 | Status: atrasada |
  | Marcadas | Viagens no período | todas | "07/10 a 13/10" (ou "qua 07/10" num dia só) | padrão | — |
  | | Extras marcadas | tipo extra | "fora da escala regular" | padrão | Tipo: extra |
  | | Sem motorista ou ônibus definido | sem motorista ou sem ônibus | "definir antes de publicar a escala"; com 0, "tudo definido" | laranja se > 0 | Motorista: A definir |

  _(fonte: design, `kpis`. Adaptados: "meta 99%" e "mais de 10 min" saem, porque os contratos não têm meta (029) e a tolerância muda por contrato (10 ou 15 min na massa). O "1 cancelada" na aba Hoje mantém a 018b, RN-17 [HIPÓTESE no lugar do texto])_
- **RN-11** **Achado da aba Já aconteceram:** sem filtro de Linha, quando uma linha tem 3 ou mais atrasos e não tem todos, aparece a faixa laranja (#fff5ea) com o ícone de gráfico:
  - o texto "3 dos 13 atrasos foram na linha 104";
  - o complemento ", todos na saída das 05h" só quando todos esses atrasos saíram na mesma hora cheia;
  - à direita, "Ver essas viagens →", que filtra Linha: 104 e Status: atrasada.

  _(fonte: design, `insight`)_

**Gráficos de cada aba** _(fonte: design 1b, linhas 135 a 196)_
- **RN-12** **Status na tela** (substitui os textos da 018a, RN-2, e da 018b). Os rótulos são em minúscula, com ícone, fundo e cor do design. A pílula da tabela e a do painel usam a mesma tabela:

  | Situação | Rótulo | Ícone | Fundo / texto | Ponto do gráfico |
  |---|---|---|---|---|
  | Concluída dentro da tolerância | no horário | ✓ | #eaf6ef / #1b6b33 | #2a9d4f |
  | Concluída acima da tolerância | atrasada | ! | #fff0e3 / #a3470a | #e0702a |
  | Não realizada | não realizada | × | #fdecea / marca | marca |
  | Em andamento | em andamento | ▶ | #e8eefb / #2456a8 | #2f6fd6 |
  | Programada | programada | ○ | #f0f1f3 / #4b4a48 | #b0afad |
  | Cancelada | cancelada (riscado) | ⊘ | #f0f1f3 / #6b6966 | #dcdee2 |
  | Excluída | excluída (riscado) | – | #f0f1f3 / #6b6966 | #dcdee2 |

  A regra de "atrasada" continua a da 018a, RN-3.
- **RN-13** **Já aconteceram**: três cartões lado a lado, que quebram para baixo em tela estreita:
  - **"Viagens por dia"**:
    - uma coluna por dia do período, até 62 dias, com 96 px de altura;
    - cada coluna empilha não realizadas (vermelho, em cima), atrasadas (laranja) e no horário (verde, embaixo), na escala do maior dia;
    - legenda "no horário", "atrasada" e "não realizada";
    - abaixo de cada coluna, o rótulo do dia: até 10 dias, dia da semana e dia ("qua" / "30"); com mais, só o dia ("30"). O dia com falha fica em laranja, peso 700;
    - a dica de cada coluna é "qua 30/09: 52 viagens · 50 no horário · 2 atrasadas · clique para ver o dia", sem os trechos zerados;
    - clicar na coluna troca o período para "Personalizado" naquele dia.
  - **"Pontualidade por cliente"**:
    - uma barra horizontal por cliente com viagens realizadas no período, em ordem alfabética [HIPÓTESE]. Cada barra mostra o nome (cortado com "…"), a barra (10 px; verde se ≥ 99%, laranja abaixo) e o valor;
    - a escala vai de min(97, menor valor − 1)% a 100%, com o eixo "97%" e "100%";
    - **sem a linha de meta** e sem "meta 99%" (029: os contratos não têm meta). O subtítulo é "clique num cliente para filtrar";
    - clicar filtra Cliente.
  - **"Por que atrasou ou não aconteceu"**:
    - subtítulo "18 ocorrências · 13 atrasos e 5 não realizadas" (singular com 1);
    - uma barra laranja por motivo, agrupado pelo texto gravado na viagem, como na 029 (sem categorias inventadas), da maior quantidade para a menor e, no empate, em ordem alfabética;
    - até 6 linhas. O resto soma numa última linha, "Outros motivos" [HIPÓTESE];
    - viagem sem motivo conta como "Sem motivo informado" [HIPÓTESE].
- **RN-14** **Hoje**: o cartão "O dia, das 04h à 01h", com o subtítulo "cada traço é uma saída · clique para ver a viagem":
  - as horas 04h, 07h, 10h, 13h, 16h, 19h, 22h e 01h, com linhas-guia claras;
  - a marca vermelha (marca) "agora HH:MM", pela hora atual, que some fora das 04h à 01h (018a, RN-8);
  - um traço de 7 × 9 px por viagem na saída prevista, com a cor do ponto (RN-12). Traços na mesma faixa de 10 minutos empilham para cima (15 px cada);
  - a dica de cada traço é "007 · 05:10 · linha 302 · Vinícius Lima · atrasada" (ou "motorista a definir");
  - clicar abre a viagem;
  - a legenda é "no horário", "atrasada", "em andamento" e "programada";
  - a cancelada não tem traço (018b, RN-17).

  Este gráfico não é o do Início: lá a barra de atraso continua vermelha e a legenda continua a da 018a. O dev não muda o cartão do Início.
- **RN-15** **Marcadas**: o cartão "Viagens marcadas por dia · próximos 14 dias":
  - legenda "regular" (#9aa0a8) e "extra" (#2f6fd6);
  - uma coluna por dia, de D+1 a D+14, com 84 px, que empilha extras (em cima) e regulares, e o total acima;
  - rótulos "qua" / "07";
  - os dias fora do período escolhido ficam com 40% de opacidade;
  - a dica é "qua 07/10: 52 regulares, 0 extras · clique para ver o dia";
  - clicar troca o período para "Personalizado" naquele dia.

  A faixa do feriado ("12/10 · Feriado (N. Sra. Aparecida) — confirmar com os clientes quais turnos rodam") e a cor laranja do dia de feriado não entram, porque o sistema não tem cadastro de feriados (RN-20).

**Tabela e paginação** _(fonte: design 1b, linhas 198 a 245 e `rows`)_
- **RN-16** O cartão da tabela tem:
  - o título da aba: "Viagens que já aconteceram", "Viagens de hoje" ou "Viagens marcadas";
  - ao lado, o total: "282 viagens · 30/09 a 06/10", "53 viagens · ter 06/10" ou "308 viagens · 07/10 a 13/10", com separador de milhar e "1 viagem" no singular.

  As colunas, na grade do design (sem a coluna de seleção, RN-20), são estas:

  | Coluna | Conteúdo |
  |---|---|
  | Nº | "007" em negrito; abaixo, o selo verde "nova" na viagem criada há menos de 24 h (018d, RN-5) |
  | Data | "06/10" e, abaixo, o dia da semana em cinza ("ter") |
  | Saída prevista → real | "05:10 → 05:10". A real fica em peso 600, e em laranja quando passa mais de 5 min da prevista; sem real, "—" |
  | Cliente / Linha | o cliente em negrito; abaixo, em cinza e cortado com "…", "302 · Contagem (Cidade Industrial) → Ferrovale" |
  | Turno e sentido | "1º · ida"; na extra, "ADM · ida · extra" (o selo "Extra" da 018a sai) |
  | Ônibus | o prefixo em peso 600; na viagem com trechos, "1009 → 1007"; sem ônibus, o selo laranja "a definir" |
  | Motorista | o nome, cortado com "…"; sem motorista, o selo laranja "Motorista a definir" |
  | Passageiros | "32 / 36"; sem embarcados, "— / 36" |
  | Status | a pílula da RN-12 (o motivo da não realizada sai daqui e vai para a dica do ícone de problema) |
  | Atraso | "+41 min" quando há atraso e chegada real. Fica em laranja, peso 800, acima da tolerância, e em cinza dentro dela. Na não realizada ou sem atraso, "—" |
  | (sem título) | o triângulo de problema (marca), na viagem com problema (018a, RN-3). A dica é o motivo gravado; sem motivo, "Atraso de 41 min" ou "Não realizada" |

  Clicar na linha abre o painel (018a). O menu "⋯" da linha sai (RN-17).
- **RN-17** **Sem o "⋯" na linha.** As ações (Editar, Cancelar viagem, Excluir e Marcar como não realizada) ficam só no rodapé do painel, como no design (032b). Isso desfaz a 018b, RN-13, e a 018d, RN-17, só na lista. As regras de quem pode o quê não mudam. _(fonte: design, a tabela não tem menu)_
- **RN-18** **Ordenação:** todos os títulos de coluna ordenam. A coluna ativa mostra "↑" ou "↓", e as outras mostram "↕" esmaecido. Clicar na coluna ativa inverte a ordem. Clicar em outra ordena do menor para o maior, exceto Atraso e Passageiros, que começam do maior. No empate, vale data, saída e nº. Status ordena por: atrasada, não realizada, em andamento, no horário, programada, cancelada e excluída. _(fonte: design, `cols` e `cmp`)_
- **RN-19** **Paginação:** 20 por página. O rodapé da tabela mostra "1–20 de 282" à esquerda e, à direita, "‹ Anterior", "Página 1 de 15" e "Próxima ›", com o botão sem destino esmaecido. Sem viagens, aparece "0 viagens". Viagem destacada (RN-21) muda a página para a dela. A paginação compartilhada de Ônibus e Motoristas não muda: se precisar, o dev parametriza o componente. _(fonte: design, `pageLabel`)_
- **RN-20** **Não entram nesta demanda** (diferenças aceitas, ver "Fora do escopo"): "Exportar ▾", "Visões salvas", a coluna de seleção com as ações em lote, a faixa e a cor do feriado, e a meta de 99%.
- **RN-21** **Linha destacada:** quando a 032b pede para destacar uma viagem (depois de criar), a linha fica com fundo verde-claro (#eaf6ef) até a próxima troca de filtro ou de página. _(fonte: design, `focusId`)_

**Estados** _(fonte: 018a; design)_
- **RN-22** Os estados existentes continuam:
  - carregando: esqueleto;
  - erro ou sem conexão: "Não foi possível carregar as viagens. Verifique sua conexão e tente de novo." com "Tentar de novo";
  - aba sem viagens: "Nenhuma viagem registrada.", "Nenhuma viagem hoje." ou "Nenhuma viagem marcada.";
  - sem permissão: "Acesso não autorizado" (007).

  **Filtro sem resultado** passa ao design: "Nenhuma viagem com esses filtros" (17 px, peso 700) e o botão grafite "Limpar filtros". Nos estados de carregando, de erro e de aba vazia, os indicadores e os gráficos mostram zero ou não aparecem; o dev escolhe e registra.

**Backend que a lista pede** _(sem migração)_
- **RN-23** Na API da lista (`GET /api/viagens?aba=`):
  - `aba=aconteceram` passa a trazer também as de D com status Concluída ou Não realizada (RN-3);
  - cada viagem traz o nome da linha (para "302 · Contagem (Cidade Industrial) → Ferrovale") e os prefixos dos ônibus dos trechos, em ordem (para "1009 → 1007");
  - um parâmetro pede as excluídas, que voltam com a marca (RN-9).

  As consultas públicas (`doDia`, `doPeriodo`), o Início, a Escala, os Relatórios e as Medições não mudam. Perfis e isolamento continuam os da 018a (RN-6) e da 018b (CA-15).

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026 (terça), com a massa da 018c estendida pela 029 (regulares de 01/09 a D−1 e de D+1 a D+7). Usuário `diretor.lessa@exemplo.com.br`, salvo indicação. Contas conferidas na massa:
- D−6 a D−1: 52 + 52 + 52 + 36 + 28 + 52 = 272 viagens, todas concluídas;
- em D: 10 concluídas (8 no horário; a 004 e a 007 acima da tolerância);
- em 30/09: os atrasos V-20260930-043 (104, Pedra Alta, 26 min) e V-20260930-025 (202, Vertente, 25 min).

**Já aconteceram**
- **CA-1** (abertura e indicadores, 7 dias) Dado o diretor, Quando abre Viagens pelo menu, Então:
  - a aba "Já aconteceram" vem aberta, com "Últimos 7 dias" marcado e os filtros fechados (botão "Filtros ▾", sem número);
  - os indicadores são "Viagens realizadas" 282 ("de 282 (100%)"), "Pontualidade" "98,6%", "Atrasos acima da tolerância" 4 (laranja), "Não realizadas" 0 e "Extras" 0;
  - o título é "Viagens que já aconteceram", com "282 viagens · 30/09 a 06/10";
  - o rodapé mostra "1–20 de 282" e "Página 1 de 15";
  - a primeira linha é de 06/10 ("ter"), uma das 10 concluídas de hoje;
  - não há faixa de achado (nenhuma linha tem 3 atrasos no período).
- **CA-2** (gráfico por dia) Na mesma tela, "Viagens por dia" tem 7 colunas, de "qua 30" a "ter 06":
  - "qua 30" tem 50 no horário e 2 atrasadas, com o rótulo em laranja, e a dica "qua 30/09: 52 viagens · 50 no horário · 2 atrasadas · clique para ver o dia";
  - "dom 04" tem 28 no horário;
  - "ter 06" tem 8 no horário e 2 atrasadas.

  Quando o diretor clica em "qua 30", Então o período passa a "Personalizado", de 30/09/2026 até 30/09/2026, e a tabela mostra "52 viagens · qua 30/09" (num dia só, o total mostra o dia da semana e a data).
- **CA-3** (setembro) Quando o diretor escolhe "Setembro/2026", Então:
  - os indicadores são 1.379 ("de 1.384 (99,6%)"), "99,1%", 13, 5 e 0;
  - o total é "1.384 viagens · 01/09 a 30/09", com "Página 1 de 70";
  - "Pontualidade por cliente" mostra, em ordem alfabética, Atlas Log — Centro de Distribuição "100%", Hospital Vida Plena "99,2%", Laticínios Vertente "99,0%", Metalúrgica Ferrovale "98,8%" (barra laranja) e Mineração Pedra Alta "99,0%". Não há linha de meta;
  - "Por que atrasou ou não aconteceu" mostra "18 ocorrências · 13 atrasos e 5 não realizadas", com "Trânsito intenso" 4 e "Chuva forte" 3 nas duas primeiras linhas;
  - a faixa de achado diz "3 dos 13 atrasos foram na linha 104" (sem complemento de hora, porque os três saíram em turnos diferentes).

  Quando clica em "Ver essas viagens →", Então a tabela mostra 3 viagens, com as pílulas "Linha: 104" e "Status: atrasada" e o botão "Filtros 2".
- **CA-4** (indicador que filtra) Dado "Setembro/2026", Quando o diretor clica em "Não realizadas", Então o cartão ganha o contorno grafite, a tabela mostra 5 viagens "× não realizada", e a dica do triângulo da V-20260908-010 é "Quebra do veículo sem reserva disponível a tempo". Quando clica de novo, Então volta a 1.384.
- **CA-5** (aba inclui as de hoje terminadas) Dado `GET /api/viagens?aba=aconteceram` sem período, Então vêm 1.614 viagens: as 1.604 da 029 mais as 10 concluídas de D. A 010 de D (em andamento) e a 015 de D (programada) não vêm. A aba Hoje continua com 53.

**Hoje**
- **CA-6** (indicadores e gráfico) Dado a aba Hoje, Então:
  - os indicadores são "Viagens hoje" 53 ("ter 06/10"), "Concluídas" 10 ("até as HH:MM", com a hora atual), "Em andamento" 4, "Programadas" 39 e "Atrasadas" 2;
  - "O dia, das 04h à 01h" tem 53 traços (8 verdes, 2 laranja, 4 azuis e 39 cinza), e o traço da 007 tem a dica "007 · 05:10 · linha 302 · Vinícius Lima · atrasada";
  - o período não aparece, e a tabela vem pela saída prevista, com "53 viagens · ter 06/10".

  Quando o diretor clica no traço da 007, Então o painel da 007 abre. Quando clica em "Em andamento", Então a tabela mostra 4 viagens e a pílula "Status: em andamento".
- **CA-7** (linha da 007 e da 053) Na aba Hoje:
  - a linha da 007 mostra "007", "06/10" / "ter", "05:10 → 05:10", "Metalúrgica Ferrovale" / "302 · Contagem (Cidade Industrial) → Ferrovale", "1º · ida", "1009 → 1007", "Vinícius Lima", "32 / 36", "! atrasada", "+41 min" em laranja e o triângulo de problema;
  - a linha da 053 mostra "ADM · ida · extra", 1016, Paulo Barbosa, "○ programada", "— / " seguido dos passageiros previstos da massa, e Atraso "—".
- **CA-8** (cancelada na aba Hoje, 018b) Dado a 053 cancelada (018b, CA-1), Então "Viagens hoje" mostra 52 com "ter 06/10 · 1 cancelada", "Programadas" 38, a linha da 053 tem "⊘ cancelada" riscado, e o gráfico tem 52 traços.

**Marcadas**
- **CA-9** (indicadores e gráfico) Dado a aba Marcadas, Então:
  - "Próximos 7 dias" vem marcado;
  - os indicadores são "Viagens no período" 308 ("07/10 a 13/10"), "Extras marcadas" 0 e "Sem motorista ou ônibus definido" 0 ("tudo definido");
  - "Viagens marcadas por dia" tem 14 colunas: qua 07 52, qui 08 52, sex 09 52, sáb 10 36, dom 11 28, seg 12 36, ter 13 52, e de qua 14 a ter 20 com 0, esmaecidas;
  - a primeira linha da tabela é a 001 de 07/10, "qua", "04:15 → —", "202 · …", "1º · ida", "○ programada";
  - o total é "308 viagens · 07/10 a 13/10".
- **CA-10** (a definir) Dado uma viagem criada pela 018d em D+1 sem motorista, Então ela tem o selo "nova" abaixo do nº e "Motorista a definir" em laranja, "Sem motorista ou ônibus definido" mostra 1 em laranja e, ao ser clicado, filtra "Motorista: A definir".

**Filtros**
- **CA-11** (botão Filtros, chips e pílulas) Dado a aba Hoje, Quando o diretor clica em "Filtros", Então o botão fica grafite com "▴" e aparecem os chips Cliente, Linha, Turno, Sentido, Tipo, Status, Motorista e Ônibus e o interruptor "Só com problema". Quando marca Cliente "Mineração Pedra Alta" e liga "Só com problema", Então:
  - aparecem as pílulas "Cliente: Mineração Pedra Alta ×" e "Só com problema ×";
  - o botão mostra "Filtros 2";
  - a tabela mostra só a 004.

  Quando fecha os filtros, Então as pílulas continuam visíveis. Quando clica em "Limpar filtros", Então voltam as 53 e o botão fica sem número.
- **CA-12** (busca e sem resultado) Quando o diretor busca "1009" na aba Hoje, Então vê a 031, a 034 e a 051 e a pílula "Busca: “1009” ×" (a regra da busca não muda). Quando busca "9999", Então vê "Nenhuma viagem com esses filtros" e o botão grafite "Limpar filtros".
- **CA-13** (endereço) Dado o endereço `/viagens?aba=hoje&problema=atraso` (link do Início), Então a aba Hoje abre só com a 004 e a 007 e a pílula "Atraso acima da tolerância ×". Dado o endereço `/viagens?aba=hoje&turno=ADM&sentido=volta`, Então os filtros Turno e Sentido vêm marcados.
- **CA-14** (excluída) Dado a 003 de D−1 excluída (018b, CA-7), Quando o diretor marca Status "excluída" em "Já aconteceram", Então a 003 de 05/10 aparece com "– excluída" riscado. Sem esse filtro, ela não aparece, e os indicadores não a contam.

**Ordenação**
- **CA-15** Dado a aba Hoje, Quando o diretor clica em "Atraso", Então a 007 (+41 min) vem primeiro, depois a 004 (+14 min), e o título mostra "↓". Quando clica de novo, Então a ordem inverte e mostra "↑".

**Permissões, isolamento e estados**
- **CA-16** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego), Então vê "Nova viagem". Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a lista inteira (indicadores, gráficos e filtros), sem "Nova viagem". Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam `GET /api/viagens?aba=aconteceram`, com e sem o pedido de excluídas, Então recebem 403, e a manutenção não vê o item "Viagens" no menu.
- **CA-17** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma viagem concluída em D, uma excluída em D−1 e uma com trechos, Quando um usuário de B pede a lista de "Já aconteceram", com e sem as excluídas, Então só vêm as viagens de B, com os trechos e os nomes de linha de B.
- **CA-18** (estados) Dado uma resposta lenta, Então aparece o esqueleto. Dado que a API falha ou a conexão cai, Então aparece o erro com "Tentar de novo". Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então "Já aconteceram" mostra "Nenhuma viagem registrada.", os indicadores com 0 e "Pontualidade" "—". _(teste de componente e ponta a ponta)_

**Comparação visual**
- **CA-19** (captura lado a lado, 1440 px) Dado o app e `docs/design/atual/Viagens 1b.dc.html` abertos em 1440 × 900, com o mesmo estado, Quando se tiram as capturas, Então elas ficam iguais em estrutura, ordem, textos, espaçamentos, cantos e sombras, nestes 5 estados:
  1. Já aconteceram, em "Últimos 7 dias", com os filtros fechados;
  2. o mesmo, com os filtros abertos e o menu do chip Cliente aberto;
  3. Já aconteceram, em "Setembro/2026", com a faixa de achado;
  4. Hoje;
  5. Marcadas.

  As capturas ficam anexadas no PR. O design não tem versão de celular, e não há captura em 375 px.

  **Diferenças aceitas:**
  - a fonte (Poppins) e o vermelho da marca (RN-1);
  - a casca (menu lateral e topo, que são da 004, e não desta demanda);
  - os números e os nomes da massa do Movia no lugar dos do protótipo (ex.: "Sr. Lessa", "Mineração Pedra Alta", 282 viagens);
  - a falta, prevista na RN-20, de: "dados de exemplo", "Relógio da demo", "Exportar ▾", "Visões salvas", coluna de seleção e barra de ações em lote, faixa e cor do feriado, e linha e textos da meta de 99%;
  - as linhas de apoio dos indicadores adaptadas na RN-10;
  - os motivos agrupados pelo texto gravado, e não pelas 6 categorias do protótipo.

## Dados de teste
Seed local (`R__viagens_ficticias.sql`, gerado de `docs/design/dados-ficticios.json`), usuários de `R__usuarios_ficticios.sql`.

| Registro | Situação | CAs |
|---|---|---|
| Regulares de D−6 a D−1 (272) e as 10 concluídas de D | concluídas | CA-1, CA-2, CA-5 |
| V-20260930-043 (104 C ida, 26 min) e V-20260930-025 (202 1º volta, 25 min) | atrasos de 30/09 | CA-1, CA-2 |
| As 18 falhas de setembro (13 atrasos e 5 não realizadas); 104 com 3 atrasos (09/09, 24/09 e 30/09) | Já aconteceram | CA-3, CA-4 |
| V-20260908-010 ("Quebra do veículo sem reserva disponível a tempo") | não realizada | CA-4 |
| 007 de D (302, trechos 1009 e 1007, 32/36, 41 min) e 004 de D (102, 14 min) | concluídas acima da tolerância | CA-6, CA-7, CA-11, CA-13, CA-15 |
| 053 de D (extra, 402, van 1016, Paulo Barbosa) | programada; cancelada na 018b | CA-7, CA-8 |
| 031, 034 e 051 de D (ônibus 1009) | — | CA-12 |
| 308 marcadas de D+1 a D+7; 001 de D+1 (202, 04:15) | programadas | CA-9 |
| Viagem criada pela 018d em D+1 sem motorista | programada, "nova" | CA-10 |
| 003 de D−1 | excluída na 018b | CA-14 |
| Usuários `diretor.lessa@`, `julio.ramos@`, `patricia.moura@`, `edson.pires@`, `renata.duarte@`, `equipe.movia@`; empresas A e B e motorista criados no teste | — | CA-16 a CA-18 |

Se uma contagem da massa não bater (ex.: os 272 de D−6 a D−1), o dev confere no seed, corrige o número no teste e anota em "Notas do dev", sem mudar a massa.

## Fora do escopo
- Painel da viagem, painéis "Nova viagem", "Editar" e "Corrigir", modais e avisos de rodapé: **032b**.
- "Exportar ▾" (Excel e PDF), "Visões salvas", seleção de várias viagens e as ações em lote ("Trocar motorista", "Cancelar", "Exportar"): já estavam fora da 018a e da 018b.
- Cadastro de feriados, a faixa "12/10 · Feriado…" e a marca "feriado" na data.
- Meta de pontualidade por contrato e categorias de motivo (029).
- Mudar o cartão "Viagens de hoje" do Início, a Escala, os Relatórios ou as Medições.
- A casca (menu, topo, "Avisar um problema"): 004.

## Perguntas em aberto
- [x] (bloqueante? não) Versão 1a ou 1b? — quem responde: Isabela (coordenação). **Recomendação:** 1b, pelos motivos da seção "Escolha entre as versões". Se for a 1a, mudam só as medidas (indicadores de 30 px, gráficos de 170 px e empilhados, filtros sempre abertos, período inicial "Setembro/2026"), e os CAs trocam "Últimos 7 dias" por "Setembro/2026" no CA-1 e no CA-2.
  - **Resposta (10/10/2026, coordenação, plano-acelerado §9):** 1b, como recomendado.
- [x] (bloqueante? não) Tirar o "⋯" da linha (RN-17) deixa as ações a um clique a mais (abrir o painel). — quem responde: Isabela. **Recomendação:** seguir o design. Se o "⋯" fizer falta no uso, ele volta como item de polimento.
  - **Resposta (10/10/2026, coordenação, plano-acelerado §9):** sim, segue o design; as ações ficam no rodapé do painel.

## Notas do analista
- **Tamanho:** cerca de 3 dias. Pouco backend (RN-23, sem migração) e muito frontend: os indicadores e o gráfico de cada aba, 5 chips novos e a tabela.
- **Se apertar, cortar nesta ordem**, cada corte virando item de `docs/polimento.md`:
  1. a faixa de achado (RN-11);
  2. o filtro "Status: excluída" (RN-9), com o parâmetro da API;
  3. o gráfico "Por que atrasou ou não aconteceu".
- **Testes que mudam junto:** os da 018a, 018b, 018c, 018d e 029 que conferem textos da lista ("Atrasada" vira "atrasada", "41 min" vira "+41 min", o selo "Extra" sai da coluna Status, o "⋯" sai) ou o total de "Já aconteceram" (1.604 vira 1.614 sem período, e a lista passa a abrir em "Últimos 7 dias"). O dev ajusta e lista os testes em "Notas do dev".
- **Regras que não mudam:** quem vê (018a, RN-6), a busca (018a), "Só com problema" e "acima da tolerância" (018a, RN-3), e as ações e as permissões (018b e 018d), que passam ao painel na 032b.
- **Ordem com a 032b:** a 032a pode entrar sozinha, mas ao tirar o "⋯" as ações ficam só no painel. Os botões do painel já existem (018b e 018d) e a 032b só os leva ao rodapé. Por isso, entrar com a 032a antes não tira nenhuma ação do usuário.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend (sem migração):** `ServicoDeViagens.daLista(aba, hoje, comExcluidas)` para a lista da tela: "Já aconteceram" passa a ser `data < D` ou `data = D` com status concluída ou não realizada; cada linha vem num `ViagemDaLista` (o `Resumo` desdobrado no JSON, mais `linhaNome`, `veiculosDosTrechos` e `excluida`). `GET /api/viagens` ganha `excluidas=true`. `doDia`, `doPeriodo` e o `Resumo` público não mudam (Início, Escala, Relatórios e Medições continuam iguais).
- **Frontend:** `lista-de-viagens` refeita pelo design 1b (abas em pílula, faixa com busca, período e "Filtros", 8 chips, pílulas de filtros ativos, indicadores por aba, achado, gráficos de cada aba, tabela em grade com ordenação e paginação). Contas e textos em `contas-da-lista.ts` (funções puras, testadas à parte). A situação na tela (RN-12) é uma função nova, só da lista; o painel continua com a dele até a 032b. O "⋯" sai da linha (RN-17).
- **Compartilhado:** `Paginacao` ganha dois parâmetros opcionais (prefixo "Mostrando" e texto do vazio), com os valores de hoje como padrão: Ônibus, Motoristas e as outras listas não mudam. O seletor de período da 1b fica na própria tela (o `mv-periodo` das outras listas não muda). A lista deixa de importar o SCSS da lista de ônibus (PR #69 mexe nele).
- **Riscos:** os testes da 018a, 018b e 018d que usavam o "⋯" e os textos antigos mudam junto; o ponta a ponta de Viagens também.

## Notas do dev
Branch: `demanda/032a-viagens-fiel-ao-design-lista`. Sem migração e sem ADR novo.

**Como testar manualmente** (seed local, `diretor.lessa@exemplo.com.br`):
1. Menu Viagens: "Já aconteceram" abre em "Últimos 7 dias", com os filtros fechados ("Filtros ▾"), os 5 indicadores (282, 98,6%, 4, 0, 0), os 3 gráficos e "282 viagens · dd/mm a dd/mm". Clique na primeira coluna de "Viagens por dia": o período vira "Personalizado" naquele dia.
2. "Setembro/2026" (o mês anterior): os indicadores do mês, a pontualidade por cliente, os motivos e, quando há, a faixa do achado; "Ver essas viagens →" marca Linha e Status.
3. "Filtros": os 8 chips e "Só com problema"; cada valor vira uma pílula azul, e o número aparece no botão. "Limpar filtros" não mexe no período.
4. Aba Hoje: os 5 indicadores, o gráfico "O dia, das 04h à 01h" (o traço abre a viagem) e a tabela pela saída prevista. "Em andamento" filtra a tabela.
5. Aba Marcadas: "Próximos 7 dias", os 3 indicadores e as 14 colunas (fora do período, esmaecidas).
6. `/viagens?aba=aconteceram&status=excluida` mostra as excluídas, riscadas.

**Testes por critério de aceite**

| CA | Teste |
|---|---|
| CA-1 | `lista-de-viagens-032a.spec.ts` "CA-1"; `ViagensComOSeedTest.c032a_ca1_ca2_...`; e2e "032a CA-1, CA-2 e CA-5" |
| CA-2 | `lista-de-viagens-032a.spec.ts` "CA-2"; `contas-da-lista.spec.ts` (RN-13, viagens por dia); `ViagensComOSeedTest.c032a_ca1_ca2_...`; e2e "032a CA-1, CA-2 e CA-5" |
| CA-3 | `lista-de-viagens-032a.spec.ts` "CA-3"; `contas-da-lista.spec.ts` (achado, pontualidade e motivos); `ViagensComOSeedTest.c032a_ca3_ca4_...` (os números da massa: 1.384, 1.379, 13 e 5, os 5 clientes, "Trânsito intenso" 4 e "Chuva forte" 3, e os 3 atrasos da 104 em horas diferentes) |
| CA-4 | `lista-de-viagens-032a.spec.ts` "CA-4"; `ViagensComOSeedTest.c032a_ca3_ca4_...` (o motivo da V-20260908-010) |
| CA-5 | `ViagensApiTest.c032a_ca5_...`; `ViagensComOSeedTest.c032a_ca5_...` (1.614, sem a 010 e a 015, e Hoje com 53); e2e "032a CA-1, CA-2 e CA-5" |
| CA-6 | `lista-de-viagens-032a.spec.ts` "CA-6"; e2e "032a CA-6 e CA-7" |
| CA-7 | `lista-de-viagens-032a.spec.ts` "CA-7"; `contas-da-lista.spec.ts` (RN-16); e2e "032a CA-6 e CA-7" |
| CA-8 | `lista-de-viagens-032a.spec.ts` "CA-8"; `viagens-018b.spec.ts` "CA-1"; e2e "018b CA-1 e CA-3 e 032a CA-8" |
| CA-9 | `lista-de-viagens-032a.spec.ts` "CA-9"; `ViagensComOSeedTest.c032a_ca9_...`; e2e "032a CA-9" |
| CA-10 | `lista-de-viagens-032a.spec.ts` "CA-10"; `viagens-018d.spec.ts` "CA-2 e CA-5"; e2e "018d CA-2, CA-3 e CA-5 e 032a CA-10" |
| CA-11 | `lista-de-viagens-032a.spec.ts` "CA-11"; e2e "032a CA-11, CA-12, CA-13 e CA-15" |
| CA-12 | `lista-de-viagens-032a.spec.ts` "CA-12"; e2e idem |
| CA-13 | `lista-de-viagens-032a.spec.ts` "CA-13"; e2e idem e "018a CA-7" |
| CA-14 | `lista-de-viagens-032a.spec.ts` "CA-14"; `ViagensApiTest.c032a_ca14_rn9_...` |
| CA-15 | `lista-de-viagens-032a.spec.ts` "CA-15"; `contas-da-lista.spec.ts` (RN-16 e RN-18); e2e "032a CA-11, CA-12, CA-13 e CA-15" |
| CA-16 | `lista-de-viagens-032a.spec.ts` "CA-16"; `ViagensApiTest.c032a_ca16_...` (403 com e sem as excluídas); e2e "032a CA-16" e "018a CA-5" |
| CA-17 | `ViagensApiTest.c032a_ca17_...` (empresas A e B, com e sem as excluídas, com os trechos e os nomes de linha de B) |
| CA-18 | `lista-de-viagens-032a.spec.ts` "CA-18"; e2e "032a CA-18" |
| CA-19 | Capturas em `docs/qa/capturas/032a/` (app e design, 1440 × 900, nos 5 estados), anexadas ao PR |

Também: RN-4 (troca de aba) e RN-19 e RN-21 (paginação e destaque) em `lista-de-viagens-032a.spec.ts`.

**Decisões**
- **A tela sempre pede as excluídas** (`excluidas=true`) e as esconde enquanto o Status não tem "excluída": assim o menu do chip Status mostra quantas há, como no design. A API sem o parâmetro continua como na 018b (RN-9).
- **Status no endereço** pelos nomes da situação: `no_horario`, `atrasada`, `nao_realizada`, `em_andamento`, `programada`, `cancelada` e `excluida`. `status=concluida` (links antigos) vira `no_horario` mais `atrasada` (RN-7). Os links do Início (`em_andamento`, `programada` e `problema=atraso`) continuam valendo.
- **Período no endereço:** `hoje`, `ontem`, `7-dias`, `mes-anterior` e `personalizado` (Já aconteceram); `amanha`, `proximos-7`, `proximos-30` e `personalizado` (Marcadas). Sem período ou com um valor desconhecido (como o antigo `periodo=tudo`), vale o inicial da aba. "Personalizado" começa com o intervalo que estava valendo, como no design; sem datas, vai do 1º dia do mês anterior a hoje (ou de amanhã a D+30).
- **Estados (RN-22):** carregando e erro não mostram indicadores nem gráficos; a aba vazia mostra os indicadores em 0 ("—" na pontualidade) e os gráficos zerados.
- **Situação na tela (RN-12):** só a lista usa os rótulos novos; o painel continua com os dele até a 032b, que leva o painel ao design.
- **Gráfico do dia:** os traços da mesma faixa de 10 minutos empilham de 11 em 11 px, como no design (a RN-14 fala em 15 px; pela ADR-011, vale o design).
- **Dica da coluna do dia:** sem os trechos zerados, inclusive "0 no horário" (RN-13).
- **Ônibus sem prefixo:** o selo "a definir" aparece em toda viagem sem ônibus, como na RN-16 (inclui as falhas antigas de setembro, que a massa grava sem ônibus).
- **Ordenação por Atraso:** a viagem que não terminou conta como sem atraso (abaixo de 0), como no design.
- **Quantidade nos chips:** as viagens da aba no período, sem olhar os outros filtros, como no design; a opção marcada que não aparece fica com 0.
- **Compartilhados:** `Paginacao` ganhou `prefixo` e `textoDoVazio` (com os padrões de hoje, nada muda nas outras listas); o chip mostra a quantidade com separador de milhar ("1.366"). O resto é da própria tela.
- **Destaque (RN-21):** o sinal `AcoesDasViagens.destaque` leva a lista à página da viagem, em verde-claro, até a próxima troca de filtro ou de página. Quem o liga é a 032b, depois de criar.
- **Estilos** em três arquivos (`lista-de-viagens.scss`, `graficos-da-lista.scss` e `tabela-da-lista.scss`), por causa do limite de 12 kB por folha de estilo do build. `viagens.scss` ficou como estava, porque a tela de manutenção o usa.

**Testes que mudaram junto**
- `viagens.spec.ts` (018a): saíram os testes da lista antiga (indicadores em pílula, faixa do Início, período "tudo", os textos "Atrasada" e "41 min" e o selo "Extra"); ficaram os do painel e dos estados, com o endereço novo da API.
- `viagens-018b.spec.ts`: as ações saem pelo painel (o "⋯" saiu da linha, RN-17); indicadores e status nos textos novos; o CA-10 abre em "Setembro/2026", porque a viagem de 29/09 fica fora dos últimos 7 dias.
- `viagens-018d.spec.ts`: o selo "nova" em minúscula, a extra no turno e a linha sem o "⋯".
- `ViagensApiTest`, `ViagensComOSeedTest` e `RelatoriosComOSeedTest`: "Já aconteceram" passou de 1.604 para 1.614 sem período (as contas antigas olham só as de antes de hoje).
- `e2e/viagens.spec.ts`: refeito para o design 1b; os números da massa (282, 53 e 308) não dependem do dia, e as datas são conferidas pelo formato.

**Massa x CA:** a 053 de D está na massa como "ADM · volta" (o CA-7 diz "ida"); o teste confere "ADM · volta · extra", sem mudar a massa.

**Verificação:** `./mvnw verify` verde; `npm run lint`, `npm test` (858 testes) e `npm run build` verdes; ponta a ponta de `viagens.spec.ts` (10 testes), `celular.spec.ts` e `mapa.spec.ts` verdes (numa máquina ocupada, o primeiro teste da rodada estourou o tempo de entrada e passou ao repetir só ele).

**Capturas (CA-19):** `docs/qa/capturas/032a/app-*.png` e `design-*.png`, nos 5 estados, em 1440 × 900. Diferença fora das aceitas: na aba "Já aconteceram", os 3 gráficos cabem numa linha no app, e no design o terceiro desce. A área útil da casca do app tem 4 px a mais que a do design (1.152 contra 1.148), justo o limite da quebra; a casca é da 004, e a lista não mexe nela.

**Débitos**
- O "Setembro/2026" com os números do CA-3 só é conferido no teste com o seed do backend (D fixo em 06/10/2026). No ponta a ponta, o seed entra relativo ao dia de hoje, e o mês anterior muda.
- A pílula de status do painel continua com os textos antigos até a 032b.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
