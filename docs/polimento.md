# Polimento

Detalhes visuais, textos finos e casos de borda deixados para depois pela trilha rápida (`docs/plano-acelerado.md`, seção 8).

| Tela | O que falta | Origem |
|---|---|---|
| Início | Conferir a tela contra o `Mapa.html` do editor de design (a 019a usou a exportação local `Painel v2.dc.html`, porque o conector não estava disponível) | 019a |
| Início | Nomes em negrito nas frases de "Precisa de você" ("Ônibus **1011**", "**Rogério Campos**") e botão vermelho no primeiro item, como no design | 019a |
| Início | Grade de 4 colunas fixas em "Precisa de você" (hoje se ajusta à largura) | 019a |
| Início | Para a manutenção, sem o cartão Motoristas, sobra um espaço na linha de Frota e Alertas | 019a |
| Início | Links "ver todos" (Alertas, com a 016a), "medições" e "contas" no título dos cartões; "atualiza sozinho" e a atualização periódica | 019a |
| Início | Versão de celular fiel ao design | 019a |
| Início | "Bom dia" vale de 00:00 a 11:59 pela regra da demanda; na madrugada talvez "Boa noite" | 019a |
| Início | Ao entrar, `GET /api/inicio` é chamado duas vezes (carregamento e tela); aproveitar a primeira resposta | 019a |
| Alertas | Conferir o layout lado a lado com `Alertas.dc.html` (pesos de fonte, espaçamentos, fundo da linha); dica "Em breve" dos chips de categoria só no passar do mouse | 016a |
| Alertas | Versão de celular e a barra inferior com "Alertas" (004, P-2) | 016a |
| Alertas | O sino consulta `GET /api/alertas/total` a cada página aberta; se pesar, juntar com a conferência da sessão | 016a |
| Alertas | Quadro "Como funciona": o texto do Vencido sem "as já escaladas viram alerta na escala" até a escala existir (015a) | 016a |
| Viagens | Conferir a lista e o painel contra o `Mapa.html` do editor de design (a 018a usou o bloco B de `prompts-design.md` e o `Painel v2.dc.html`, sem o conector) | 018a |
| Viagens | Atalhos de período (Hoje, Ontem, Últimos 7 dias, Setembro/2026; Amanhã, Próximos 7/30 dias) no lugar dos dois campos de data, e o período começando em "Setembro/2026" | 018a |
| Viagens | Indicadores e faixa do dia (04h às 01h, com "agora") também na aba Hoje da lista, como no design; hoje só o Início tem a linha do tempo | 018a |
| Viagens | Seta de ordenação nas colunas e menu "⋯" por linha (ações vêm na 018b) | 018a |
| Viagens | Painel: mostrar o horário previsto de cada ponto (a massa traz `pontos_previstos`) e destacar o ponto da quebra na 007 | 018a |
| Viagens | Ao mudar um filtro com o painel aberto, o painel fecha (o filtro navega para `/viagens`) | 018a |
| Início | Linha do tempo: barras do mesmo horário empilhadas por deslocamento de 6 px; conferir com o design e mostrar o nº da viagem ao passar o mouse com um balão próprio | 018a |
| Ocorrências | Conferir a lista e o painel contra o `Mapa.html` do editor de design (não há tela de Ocorrências exportada; a 023 usou o B3 do PROMPT-DESIGN, a massa e o padrão de Viagens) | 023 |
| Ocorrências | Busca livre, filtro de período, exportar Excel e PDF, e seta de ordenação nas colunas | 023 |
| Ocorrências | Ao mudar um filtro com o painel aberto, o painel fecha (o filtro navega para `/ocorrencias`), como em Viagens | 023 |
| Início | Item da quebra: o design diz "Ver ordem de serviço" e traz um resumo do texto livre; hoje é "Ver ocorrência" e uma frase calculada ("Ônibus 1009 quebrou na linha 302 às 05:28.") até a 024 | 023 |
| Viagens | Painel da viagem: as ocorrências só com nº, tipo e status; talvez hora e gravidade, como no design | 023 |
| Manutenção | Conferir o kanban, o painel da OS e o plano contra o `Mapa.html` do editor de design (a 024 seguiu o PROMPT-DESIGN A8 e o padrão das Viagens, sem o conector); posição do item no menu (hoje em Cadastros, abaixo de Ônibus) | 024 |
| Manutenção | Indicadores do mês como frases ("1 quebra a cada 18.400 km rodados"...) quando existirem; hoje só "Em breve" | 024 |
| Manutenção | "Parado há" acima de 48 h em dias ("parado há 2 dias"); hoje sempre em horas | 024 |
| Manutenção | OS aberta pela ficha do ônibus abre o painel sobre o kanban; abrir sobre a ficha e voltar a ela ao fechar | 024 |
| Manutenção | Chip, contador e filtro "Na oficina" e coluna "Próxima preventiva" na lista de ônibus | 024 |
| Escala | Conferir o quadro, os cartões e "Livres" contra o `Mapa.html` do editor de design (a 015a usou a exportação local `Escala.dc.html`) | 015a |
| Escala | Cor do conflito: o design pinta de laranja ("alerta"); a 015a segue o A2 (vermelho para bloqueante) | 015a |
| Escala | O bloco vai da saída à chegada prevista; o design também soma o atraso à largura. Blocos curtos cortam o texto ("ida AD…"); o texto completo fica no balão do navegador | 015a |
| Escala | "Livres agora" do design conta quem está entre duas viagens (11 veículos); a 015a mostra quem não tem viagem programada ou em andamento no dia (RN-5) | 015a |
| Escala | Clicar no número da viagem num cartão de "Alertas de hoje" poderia selecionar o bloco no quadro | 015a |
| Escala | Versão de celular (lista de conflitos no topo) | 015a |
| Início | Rogério Campos aparece duas vezes em "Precisa de você" (documento, 019a, e escala, 015a); o design junta os dois num cartão só | 015a |
| Início | O `desde` dos itens da escala é o dia (o contrato do item só tem data), não a hora da saída da primeira viagem | 015a |
| Medições | Conferir a lista e o detalhe contra o `Mapa.html` do editor de design (a 026 seguiu o `Fluxo4.dc.html`); faltam o resumo "Total medido · 1 de 5 faturada" acima da tabela, o "Abrir →" por linha, a legenda do ciclo de status, o número "Atrasos > 10 min" com a tolerância do contrato e a ordem das linhas do design (hoje por número do contrato) | 026 |
| Início | Cartão "Setembro": valor medido e pontualidade como dois números grandes lado a lado, a faixa de 5 segmentos (1 verde por medição faturada) e o link "medições" no título, como no design; hoje a pontualidade e as faturadas vão como chips | 026 |
| Mapa | Conferir a tela contra o `Mapa.html` do editor de design (a 025 seguiu o PROMPT-DESIGN A1, item 3, o cartão do `Painel v2.dc.html` e o padrão das listas, sem o conector) | 025 |
| Mapa | Cores por contrato fixas no código (o Leaflet desenha com atributos SVG, que não leem variáveis CSS); trazer para os tokens do design | 025 |
| Mapa | Os 12 marcadores das portarias se sobrepõem quando as linhas chegam ao mesmo cliente; juntar num marcador só, com o nome do cliente | 025 |
| Mapa | Veículos muito próximos sobrepõem os prefixos (1001 e 1002 no começo da volta); afastar ou agrupar | 025 |
| Mapa | Versão de celular: o mapa ocupa a tela e a lista "Em viagem agora" vira uma gaveta | 025 |
| Início | Cartão "Em viagem agora": no design, o mini mapa fica à esquerda e as linhas com a barra do percentual à direita, e a legenda fica ao lado do título; hoje a lista genérica vem antes e o mini mapa embaixo, sem fundo de mapa | 025 |
| Contas | Conferir o resumo, as abas e os grupos contra o `Mapa.html` do editor de design (a 027 seguiu o PROMPT-DESIGN B2 e §11 e o padrão das Viagens); gráfico do saldo previsto dia a dia (B2); cartão "Próximos 30 dias" com os 4 valores grandes, como no A1 (hoje o a receber é o principal e os outros vão como chips); "Saldo não informado" e a aba vazia são [HIPÓTESE] | 027 |
| Rentabilidade | Conferir a tela contra o `Mapa.html` do editor de design (a 028 seguiu o B1 e a §11 do PROMPT-DESIGN, sem tela exportada); o `Relatorios.dc.html` mostra outras margens (24,3%, 25,3%…), com custos diretos sem os veículos: vale a §11, que bate com a massa | 028 |
| Rentabilidade | Ordem das linhas: a tela ordena pelo número do contrato, como Medições; a §11 lista na ordem da massa (CT-2024-007 primeiro) | 028 |
| Rentabilidade | A nota "Custo de motorista usado: R$ 5.300,00/mês… 30 dos 31 motoristas" é texto fixo da massa da IML; virar dado (custo por motorista e motoristas no rateio) com as regras de rateio | 028 |
| Rentabilidade | Texto e ícone da margem negativa ("▼ prejuízo") são [HIPÓTESE]; conferir com o design. Linha do contrato no prejuízo com fundo vermelho claro | 028 |
| Rentabilidade | Km estimado vem na API e não aparece na tela (o B1 não tem a coluna); custo por km fica para depois | 028 |
| Relatórios | Conferir contra o `Relatorios.dc.html`: hoje a pontualidade é uma coluna com a barra dentro da tabela por cliente (o design tem o cartão "Pontualidade por contrato" separado, com o eixo 97–100% embaixo); quadro por motivo sem o "> 10 min" da legenda (a tolerância varia por contrato); motivo vazio das viagens de hoje aparece como "Sem motivo registrado" [HIPÓTESE]; seletor com o mês atual e os 11 anteriores [HIPÓTESE]; versão de celular | 029 |
