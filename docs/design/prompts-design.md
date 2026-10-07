# Prompts das rodadas de ajuste do protótipo (editor de design)

Aplicar nesta ordem: A1 → A2 → A3 → A4 → A5 → B (Viagens) → C (Cadastros). A2 e A3 dependem da A1. A seção C usa a página de Viagens como referência de estilo.

---

## A1 — Home: conteúdo da operação

```
Na página Home v2, mantenha o layout, o visual e a faixa com a foto do ônibus. Troque só o conteúdo, para que tudo fale da operação de hoje da Irmãos Lessa (terça, 06/10, 06:40), usando os mesmos dados das páginas Escala e Alertas.

1. Faixa: mantenha "Terça-feira, 06 de outubro · 06:40" e "Bom dia, Ronaldo Lessa.". Troque "Que hoje seja mais um dia de grandes conquistas!" por: "3 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos". Deixe "3 pontos precisam de atenção" em negrito, vermelho escuro e clicável: ao clicar, a página rola até o cartão "Precisa de atenção".

2. Os 4 cartões de módulo mantêm o mesmo componente, ícone e seta, mas viram cartões de situação, com um número grande:
- "Precisa de atenção" — 3 — "1009 escalado e na oficina · motorista com exame vencido · viagem extra em conflito" → leva à Escala
- "Viagens de hoje" — "10 de 53 feitas" — "4 em andamento · 2 chegaram atrasadas" → leva à Escala
- "Frota" — "15 de 18 prontos" — "3 parados: 1009 (oficina), 1015 (revisão), 1011 (licença vencida)" → leva à Escala
- "Vencimentos" — "4 vencidos" — "5 vencem em até 15 dias" → leva a Alertas

3. "Resumo do sistema" vira "Agora na operação", com os mesmos 4 blocos coloridos: 4 em viagem · 2 atrasadas hoje · 3 ônibus parados · 2 motoristas de reserva livres.

4. "Últimas movimentações" vira "Diário de hoje" (o "Ver todas →" continua). Mais recente primeiro, cada linha com um selo de status:
- 06:31 — Linha 302 chegou à Ferrovale no reserva 1007, 41 min atrasada · Atraso
- 06:04 — Linha 102 chegou 14 min atrasada (trânsito no Anel Rodoviário) · Atraso
- 05:40 — Conserto do 1009 aberto na oficina · Em andamento
- 05:33 — Reserva 1007 saiu da garagem para socorrer a linha 302 · Resolvido
- 05:28 — Ônibus 1009 não ligou no ponto 2 da linha 302 (Av. Babita Camargos) · Problema
- 04:31 — Passageiro não estava no ponto Bairro Progresso, linha 201 · Registrado

5. "Notificações" com estes itens:
- Exame toxicológico de Rogério Campos venceu ontem, e ele está dirigindo agora (linha 103) · vermelho
- Licença de fretamento do ônibus 1011 venceu há 6 dias · vermelho
- Multa do micro 1013: indicar o condutor em até 3 dias · laranja
- Paulo Barbosa e a van 1016 escalados em duas viagens ao mesmo tempo (17:40 e 18:05) · laranja

6. "Atalhos rápidos" passa a ter: Avisar um problema · Trocar ônibus ou motorista (leva à Escala) · Lançar abastecimento · Mandar a escala no WhatsApp.

7. Remova o cartão "Juntos, seguimos mais longe!". O espaço vai receber outro cartão depois.

8. Navegação e consistência:
- No menu lateral, adicione "Alertas" (leva a Alertas.dc.html) logo abaixo de "Operação", com o contador 18. O sino também leva a Alertas.
- Na Escala, corrija o alerta do Rogério Campos para ficar igual à página de Alertas: título "Vencido · documento", em vermelho, e texto "exame toxicológico venceu ontem (05/10)".
- Não altere o fluxo do ônibus 1009 na Escala.
```

## A2 — "Avisar um problema" com solução sugerida

```
Crie o fluxo "Avisar um problema". Ele fica num botão no cabeçalho das páginas Home v2, Alertas e Escala, ao lado do sino, e também no atalho da Home. Use o mesmo visual dos modais que já existem.

Passo 1 — "O que aconteceu?": ícones grandes, escolhidos com um toque: Pneu furado · Quebrou / não liga · Ar-condicionado · Motorista faltou · Acidente · Precisa abastecer · Outro.
Passo 2 — "Com qual ônibus ou motorista?": busca por prefixo ou nome, sugerindo os ônibus e motoristas da Escala.
Passo 3 — "Dá para rodar?": Sim / Não, um campo opcional "Observação" e o botão "Adicionar foto".

Depois do passo 3, mostre a tela "Solução sugerida". Ela é o ponto principal: o sistema já cruzou o problema com a escala de hoje e propõe o que fazer. Mostre:
- Viagens afetadas hoje (horário e linha), ou "Nenhuma viagem afetada se resolvido até HH:MM".
- Substituto sugerido, com o motivo (ex.: "na garagem, documentos em dia, atende o contrato").
- Estas opções, já marcadas:
  [x] Trocar nas viagens afetadas
  [x] Avisar os motoristas pelo WhatsApp (com prévia da mensagem)
  [x] Avisar o cliente (com prévia da mensagem para o contato do cliente)
  [x] Abrir pendência para: Eu / Oficina / Tráfego (seletor), com prazo
- Botões: "Resolver agora" (grafite, principal) e "Só registrar".

Deixe 3 cenários prontos para a demo:
A) Motorista faltou — Thiago Santos, viagem 015 das 07:05, linha 401 (micro 1012, Atlas Log). Sugestão: o folguista Adriano Gomes (CNH D, documentos em dia, livre o dia todo). Avisar Adriano e Diego Furtado (Atlas Log): "A viagem das 07:05 da linha 401 sai no horário, com o motorista Adriano Gomes."
B) Pneu furado — micro 1014, linha 202 (Laticínios Vertente), "Não dá para rodar". A próxima viagem dele é às 12:45. Resultado: "Nenhuma viagem afetada se o pneu for trocado até 12:15". Abre uma pendência para a Oficina com prazo até 12:15, sem trocar o ônibus.
C) Ar-condicionado — ônibus 1003, linha 103 (Mineração Pedra Alta), "Dá para rodar". Aviso: "O contrato da Pedra Alta exige ar-condicionado." Sugestão: trocar pelo ônibus 1010 (reserva, 2024) a partir da viagem das 13:05 e abrir uma pendência para a Oficina até as 12:00.

Ao clicar em "Resolver agora", mostre uma mensagem de sucesso com "Desfazer". O problema entra:
- no "Diário de hoje" da Home, às 06:41;
- na página de Alertas, como item do tipo "problema" (adicione "problema" aos filtros de categoria), com status "Em andamento · [responsável]".

Guarde o estado da demo num único localStorage ("movia-demo"), compartilhado pelas três páginas. Assim, Home, Escala e Alertas mostram as mesmas mudanças, inclusive a troca 1009 → 1007 que já existe, o contador do sino e o "3 pontos precisam de atenção". Adicione um link discreto "Reiniciar demo" no rodapé do menu lateral, que limpa esse estado.
```

## A3 — "O sistema percebeu" + histórico do ônibus

```
Na Home v2, no espaço do antigo cartão "Juntos, seguimos mais longe!" (coluna da direita, abaixo dos Atalhos), crie o cartão "O sistema percebeu", com ícone de lâmpada. Ele mostra um padrão por vez, com setas para passar. São 3 padrões:
1. "O ônibus 1009 parou 3 vezes em 60 dias por problema elétrico. Já foram R$ 4.300 em oficina." → botão "Ver histórico do 1009"
2. "O consumo do ônibus 1004 caiu 18% em 30 dias (2,13 km/l; o normal é 2,6)." → botão "Ver abastecimentos"
3. "5 dos 13 atrasos de setembro foram na linha 103, todos na saída das 05h." → botão "Ver na escala"
No rodapé do cartão, em cinza: "Calculado a partir do que foi registrado no sistema."

O botão "Ver histórico do 1009" abre um painel lateral, no mesmo estilo dos modais, com:
- Cabeçalho: "Ônibus 1009 · Mercedes-Benz OF-1721 · 2017 · linha 302", com o status "Na oficina desde 05:28".
- 3 números: 3 paradas em 60 dias · R$ 4.300 gastos · 9 h parado (sem contar hoje).
- Linha do tempo, do mais recente para o mais antigo:
  - 06/10, 05:28 — Não ligou no ponto 2 da linha 302. O reserva 1007 cobriu. Oficina suspeita do alternador. (em andamento)
  - 19/09 — Pane elétrica na garagem, antes da saída. Alternador recondicionado e cabo de massa trocado. R$ 2.650 · resolvido em 6 h.
  - 14/08 — Bateria descarregada na volta do 2º turno. Bateria trocada. R$ 1.650 · resolvido em 3 h.
  - Documentos: CRLV, seguro e licença em dia.
- Uma caixa "Sugestão": "Três problemas elétricos em 60 dias. Vale pedir uma revisão elétrica completa antes de trocar mais peças." Com o botão "Abrir pendência para a Oficina".
- Um selo discreto "dados de exemplo".
```

## A4 — Resumo do dia no WhatsApp

```
Na Home v2, ao lado de "Bom dia, Ronaldo Lessa.", adicione um botão discreto com ícone de celular: "Ver como chega no seu WhatsApp". Ele abre um modal com uma moldura de celular mostrando uma conversa de WhatsApp com o contato "Movia · Irmãos Lessa". São 3 mensagens:

05:00
"Bom dia, Ronaldo! Resumo de terça, 06/10:
• 53 viagens hoje, todas com motorista e ônibus
• 2 ônibus parados: 1015 (revisão de freios) e 1011 (licença vencida)
• ⚠️ Rogério Campos está com o exame toxicológico vencido e escalado às 06:05 e às 21:05
• Esta semana: indicar o condutor da multa do micro 1013 até sexta (09/10)
Abrir o painel →"

05:29
"⚠️ O ônibus 1009 não ligou no ponto 2 da linha 302 (Av. Babita Camargos). 3 viagens de hoje ficam sem ônibus. Sugestão: usar o reserva 1007.
Resolver no painel →"

05:34
"✓ O reserva 1007 está a caminho do ponto 2. O motorista e os passageiros da linha 302 foram avisados."

Abaixo da moldura, em texto: "Você recebe o resumo às 05:00 e só é chamado quando algo precisa de uma decisão sua. Horário e assuntos são configuráveis."

Na página Alertas, dentro do modal "Configurar avisos", adicione a linha "Resumo diário no WhatsApp às 05:00", com um interruptor ligado.
```

## A5 — Relatório ao cliente em 1 clique

```
Na página Relatórios, adicione o botão "Enviar relatório ao cliente" em cada contrato. Ao clicar no da Mineração Pedra Alta (CT-2024-007), abra um modal com:

- A prévia de 1 página do PDF (proporção de folha A4), com o logo da Irmãos Lessa no topo e o título "Relatório de operação — setembro/2026 · Mineração Pedra Alta · Contrato CT-2024-007". Conteúdo:
  - Viagens realizadas: 716 de 720 (4 não realizadas) · 3 viagens extras
  - Pontualidade: 99,0% (meta do contrato: 99%), com uma barra
  - Atrasos acima da tolerância de 10 min: 7, numa tabela curta com data, linha, minutos e motivo. 5 deles são na linha 103, na saída das 05h, como a página já mostra.
  - Viagens não realizadas: 4, cada uma com o motivo
  - Rodapé: "Irmãos Lessa Transportes · relatório gerado em 06/10/2026"
- Os dados de envio:
  - Para: "Renata Duarte · Analista de Facilities"
  - Canal: E-mail / WhatsApp
  - Mensagem já preenchida: "Olá, Renata. Segue o relatório de operação de setembro da Pedra Alta. Qualquer dúvida, estou à disposição. — Ronaldo Lessa"
- Os botões "Baixar PDF" e "Enviar" (grafite). Ao enviar, mostre a mensagem de sucesso "Relatório de setembro enviado para Renata Duarte" e coloque no contrato o selo "Relatório enviado em 06/10".

Mantenha os números que a página já mostra para a Pedra Alta: 716/720, 99,0% e 7 atrasos.
```

---

## B — Viagens (módulo próprio, gráficos + CRUD)

```
Crie a página "Viagens" (Viagens.dc.html), com o mesmo visual das páginas Home v2, Alertas e Escala: fonte Manrope, cartões brancos arredondados, botões principais em grafite e texto de no mínimo 14 px. Use os mesmos dados fictícios da Irmãos Lessa e o relógio da demo (terça, 06/10/2026, 06:40). Coloque um selo discreto "dados de exemplo".

1. NAVEGAÇÃO
- Viagens vira um módulo próprio: um item "Viagens" no menu lateral, com ícone de ônibus, logo abaixo de "Operação".
- Remova "Viagens" do submenu de Operação, que fica com "Escala do dia" e "Ocorrências".
- Faça essa mudança no menu de todas as páginas (Home v2, Alertas, Escala, Relatórios e Viagens).
- Na Home, o cartão "Viagens de hoje" leva para esta página, já filtrada em "Hoje".

2. CABEÇALHO DA PÁGINA
- Subtítulo "Viagens" e título "Todas as viagens, feitas e marcadas".
- Seletor em 3 abas: "Já aconteceram" (aberta ao entrar) · "Hoje" · "Marcadas".
- À direita: botão "Nova viagem" (grafite) e "Exportar" (Excel / PDF).

3. FILTROS
- Barra de busca: "Buscar por nº da viagem, linha, motorista ou ônibus".
- Período com atalhos: Hoje · Ontem · Últimos 7 dias · Setembro/2026 · Personalizado. Em "Já aconteceram", começa em "Setembro/2026". Em "Marcadas", os atalhos viram: Amanhã · Próximos 7 dias · Próximos 30 dias.
- Filtros em chips, cada um abrindo um menu com seleção múltipla e busca: Cliente · Linha · Turno · Sentido (ida/volta) · Tipo (regular/extra) · Status · Motorista · Ônibus.
- Interruptor "Só com problema" (atraso, não realizada ou problema registrado).
- Os filtros ativos aparecem como chips removíveis ("Cliente: Pedra Alta ×") e há um "Limpar filtros".
- "Visões salvas": "Atrasos da Pedra Alta", "Viagens extras do mês", "Sem motorista definido". Ao clicar, aplica a visão.
- Tudo é filtrado na hora: os indicadores, os gráficos e a tabela mudam juntos.

4. INDICADORES E GRÁFICOS (respeitam os filtros)

Aba "Já aconteceram", em setembro/2026, sem filtros:
- Indicadores em cartões:
  - Viagens realizadas: 1.379 de 1.384 (99,6%)
  - Pontualidade: 99,1%
  - Atrasos acima da tolerância: 13
  - Não realizadas: 5
  - Extras: 10
- Gráfico 1, "Viagens por dia": barras empilhadas por dia de setembro (no horário / atrasada / não realizada).
- Gráfico 2, "Pontualidade por cliente": barras horizontais, com uma linha marcando a meta de 99%:
  - Pedra Alta 99,0%
  - Vertente 99,0%
  - Ferrovale 98,8%
  - Atlas Log 100%
  - Hospital Vida Plena 99,2%
- Gráfico 3, "Por que atrasou ou não aconteceu": barras com os motivos (trânsito, chuva, quebra de ônibus, motorista faltou, obra na via, outros).
- Um destaque em texto acima dos gráficos: "5 dos 13 atrasos foram na linha 103, todos na saída das 05h" → ao clicar, aplica esse filtro.

Aba "Hoje":
- Indicadores: 53 viagens · 10 concluídas · 4 em andamento · 39 programadas · 2 atrasadas.
- Uma faixa do dia (04h às 01h) com a marca "agora 06:40".

Aba "Marcadas":
- Indicadores: viagens nos próximos 7 dias · extras marcadas · sem motorista ou ônibus definido.
- Gráfico: viagens marcadas por dia (próximos 14 dias), com aviso no dia 12/10: "Feriado (N. Sra. Aparecida) — confirmar com os clientes quais turnos rodam".

5. TABELA (CRUD)
- Colunas: Nº · Data · Saída prevista → real · Cliente / Linha · Turno e sentido · Ônibus · Motorista · Passageiros (embarcados/previstos) · Status · Atraso · ícone de problema.
- Status com cor + ícone + texto:
  - no horário (verde)
  - atrasada (laranja)
  - não realizada (vermelho)
  - em andamento (azul)
  - programada (cinza)
  - cancelada (cinza riscado)
- Ordenação por coluna, 20 linhas por página, seleção múltipla com ações em lote (Exportar, Trocar motorista e Cancelar; as duas últimas só para as marcadas).
- Inclua estas linhas reais entre os exemplos:
  - 06/10, viagem 007, linha 302 (Ferrovale), ida do 1º turno: saiu no 1009, que quebrou às 05:28; terminou no 1007, com 41 min de atraso.
  - 06/10, viagem 004, linha 102 (Pedra Alta): 14 min de atraso (trânsito no Anel Rodoviário).
  - Atrasos de setembro na linha 103, na saída das 05h.
  - Em "Marcadas": as viagens regulares de amanhã (07/10), uma viagem extra da Atlas Log e uma viagem com "Motorista a definir" (selo laranja).
- Estado vazio: "Nenhuma viagem com esses filtros" e o botão "Limpar filtros".

6. VER (painel lateral ao clicar numa linha)
- Cabeçalho com nº, status e atraso.
- Linha do tempo: checklist → saída → pontos de embarque → chegada.
- Ônibus e motorista. Na viagem 007, mostre os dois trechos: 1009 e depois 1007.
- Passageiros embarcados/previstos, km rodado e problemas ligados à viagem.
- "Histórico de alterações": quem, quando, o que mudou, valor anterior → valor novo.
- Botões: Editar · Duplicar · Cancelar/Excluir.

7. CRIAR ("Nova viagem", em painel lateral)
- Campos:
  - Tipo (Extra / Regular avulsa)
  - Cliente
  - Linha, ou "Trajeto livre" com origem e destino
  - Data e horário de saída (a chegada é calculada pela duração da linha)
  - Sentido e turno
  - Passageiros previstos
  - Ônibus e motorista
  - Observação
  - "Repetir": não repete / todo dia útil até [data]
- Ônibus e motorista sugeridos: os livres, compatíveis com o contrato e com documentos em dia. Os indisponíveis aparecem esmaecidos, com o motivo (ex.: "1011 — licença vencida", "Rogério Campos — exame vencido").
- Conflito na hora: se escolher um motorista ou ônibus já ocupado, mostre "Paulo Barbosa já está na volta das 18:05 — escolha outro", com a sugestão ao lado.
- Ao salvar: confirmação com a opção marcada "Avisar motorista e cliente pelo WhatsApp" (prévia da mensagem, no mesmo padrão da Escala). A viagem aparece em "Marcadas" com o selo "nova" e uma mensagem de sucesso com "Desfazer". Se for de hoje, também aparece na Escala.

8. EDITAR
- Viagens marcadas: todos os campos editáveis, com a mesma checagem de conflito e a opção de avisar o motorista e o cliente.
- Viagens que já aconteceram: só correções (horário real, passageiros, ônibus/motorista que realmente fez), com motivo obrigatório. Toda correção entra no histórico.
- Se a viagem for de um mês cuja medição já foi enviada ao cliente, avise: "Isso altera a medição de setembro, já enviada à Pedra Alta".

9. REMOVER
- Viagens marcadas:
  - "Cancelar viagem", com motivo (cliente cancelou, feriado, outro). A linha continua na lista como "Cancelada", com "Desfazer".
  - "Excluir", para viagem criada por engano, com confirmação.
- Viagens que já aconteceram:
  - "Excluir" pede motivo obrigatório e confirmação dupla, e fica registrado no histórico ("excluída por Ronaldo Lessa em 06/10, 06:45 — lançada em duplicidade").
  - O modal oferece como alternativa "Marcar como não realizada", explicando: "Viagens que já aconteceram entram na medição e nos relatórios do cliente."

10. ESTADO
Use o mesmo estado compartilhado da demo (localStorage "movia-demo"), se ele já existir. Assim, viagens criadas, editadas ou canceladas aparecem também na Home ("Viagens de hoje") e na Escala, e o "Reiniciar demo" também restaura esta página.
```

---

## C — Cadastros (Ônibus completo; Motoristas e Clientes e linhas com estado vazio)

```
Crie o módulo "Cadastros" (página Cadastros-Onibus.dc.html, mais duas páginas simples), com o mesmo visual do sistema: fonte Manrope, cartões brancos arredondados, botões principais em grafite, vermelho só para "vencido" ou "parado", texto de no mínimo 14 px. Use os dados fictícios da Irmãos Lessa e o relógio da demo (terça, 06/10/2026, 06:40). Coloque um selo discreto "dados de exemplo". Não use gráficos neste módulo.

1. MENU LATERAL (em todas as páginas: Home v2, Alertas, Escala, Viagens, Relatórios e as novas)
Troque o item "Cadastros" por um grupo que abre e fecha, desenhado como árvore: os subitens recuados, ligados por uma linha vertical fina:
Cadastros
 ├ Ônibus
 ├ Motoristas
 └ Clientes e linhas
Quando uma página de Cadastros está aberta, o grupo fica aberto e o subitem atual fica destacado. Mantenha os outros itens do menu como estão.

2. PÁGINAS "MOTORISTAS" E "CLIENTES E LINHAS" (só uma mensagem por enquanto)
Mesmo cabeçalho e menu, e no centro um cartão de estado vazio, sem parecer quebrado:
- Motoristas: ícone de pessoa, título "Vamos montar esta parte juntos", texto "Aqui vão ficar os motoristas com CNH, exame toxicológico e cursos. É daqui que saem os avisos de documento vencido que aparecem na Escala." e o botão "Ver cadastro de ônibus".
- Clientes e linhas: ícone de mapa, mesmo título, texto "Aqui vão ficar os clientes, os contatos para avisar e as linhas com pontos e horários. É daqui que a escala do dia se monta sozinha." e o mesmo botão.

3. PÁGINA "ÔNIBUS": CABEÇALHO
- Subtítulo "Cadastros · Ônibus" e título "Sua frota".
- Botões à direita: "Importar planilha" (secundário) e "Novo ônibus" (grafite).
- Abaixo, contadores no mesmo estilo dos chips de resumo da Escala (só números, sem gráfico): 18 ônibus · 15 prontos para rodar · 4 em viagem agora · 2 na oficina · 1 parado por documento. Cada contador aplica o filtro correspondente.

4. BUSCA E FILTROS
Copie o mesmo componente de busca e filtros da página Viagens (mesma barra de busca, chips com menu de seleção múltipla, chips de filtros ativos removíveis, "Limpar filtros" e "Visões salvas"), mas SEM o filtro de período/data e com filtros próprios de ônibus:
- Busca: "Buscar por prefixo, placa ou modelo"
- Tipo: Ônibus · Micro · Van
- Situação: Pronto para rodar · Em viagem · Na oficina · Parado (documento)
- Cliente / linha: Pedra Alta (101–104) · Vertente (201–202) · Ferrovale (301–303) · Atlas Log (401–402) · Hospital Vida Plena (501) · Reserva
- Documentos: Em dia · Vence em até 30 dias · Vencido
- Manutenção: Em dia · Preventiva próxima · Preventiva vencida · Conserto aberto
- Idade: Até 5 anos · 6 a 8 anos · Mais de 8 anos
- Ar-condicionado: Com · Sem
- Interruptor "Só com pendência" (documento, manutenção ou problema aberto)
- Visões salvas: "Parados agora" · "Reservas livres" · "Documentos vencendo"
Os filtros só existem nesta página. Tudo é filtrado na hora: contadores e tabela juntos.

5. TABELA
Copie o estilo da tabela da página Viagens (cabeçalho, linhas, chips de status com cor + ícone + texto, ordenação, seleção múltipla, paginação, estado vazio "Nenhum ônibus com esses filtros" e "Limpar filtros").
Colunas: Foto (miniatura) · Prefixo · Placa · Tipo · Modelo / carroceria · Ano (idade) · Lugares · Linha padrão · Km atual · Situação · Próximo vencimento · Próxima preventiva · menu "⋯" (Ver ficha, Editar, Desativar).
Use estes 18 ônibus, coerentes com a Escala e os Alertas:
- 1001 · ORG8H77 · Ônibus · VW 17.230 OD / Marcopolo Torino · 2019 · 44 · Linha 101 · 553.094 km · Em viagem
- 1002 · GDA3D20 · Ônibus · Mercedes O-500 U / Caio Millennium · 2018 · 46 · Linha 102 · 737.013 km · Em viagem · aviso "completa 8 anos — limite da Pedra Alta"
- 1003 · HAC2Q27 · Ônibus · VW 17.230 OD / Marcopolo Torino · 2021 · 44 · Linha 103 · 455.196 km · Em viagem · alinhamento vencido
- 1004 · PBA1X65 · Ônibus · Mercedes OF-1721 / Caio Apache Vip · 2022 · 46 · Linha 104 · 347.247 km · Pronto · aviso "consumo caiu 18%"
- 1005 · PHF5H14 · Ônibus · Mercedes OF-1721 / Caio Apache Vip · 2020 · 46 · Linha 301 · 602.201 km · Pronto · troca de óleo em 420 km
- 1006 · RGD1B62 · Ônibus · VW 17.230 OD / Marcopolo Torino · 2019 · 44 · Linha 303 · 540.181 km · Pronto · cronotacógrafo vence 28/10
- 1007 · QMW1R99 · Ônibus · Mercedes OF-1721 / Caio Apache Vip · 2023 · 46 · Reserva · 264.484 km · Pronto · "cobrindo a linha 302 hoje"
- 1008 · PFT7E80 · Ônibus · VW 17.230 OD / Marcopolo Torino · 2016 · 46 · Reserva · 877.095 km · Pronto
- 1009 · QDQ3Q48 · Ônibus · Mercedes OF-1721 / Caio Apache Vip · 2017 · 46 · Linha 302 · 873.984 km · Na oficina desde 05:28
- 1010 · GYP9T24 · Ônibus · Mercedes O-500 U / Caio Millennium · 2024 · 46 · Reserva · 241.918 km · Pronto
- 1011 · QJD9R84 · Ônibus · Mercedes OF-1721 / Caio Apache Vip · 2018 · 46 · Reserva · 755.361 km · Parado — licença vencida há 6 dias
- 1012 · PAP1M24 · Micro · Volare V8L · 2022 · 32 · Linha 401 · 297.740 km · Pronto
- 1013 · OQH8C62 · Micro · Volare W9 Fly · 2019 · 30 · Linha 201 · 512.295 km · Pronto
- 1014 · OZO1G66 · Micro · Volare V8L · 2020 · 32 · Linha 202 · 414.899 km · Pronto · CRLV vence 31/10
- 1015 · OUQ6D66 · Micro · Volare W9 Fly · 2021 · 30 · Reserva · 376.968 km · Na oficina (revisão de freios)
- 1016 · PES7O55 · Van · Renault Master Executive · 2023 · 16 · Linha 402 · 172.823 km · Pronto
- 1017 · GOB8O13 · Van · Mercedes Sprinter 416 · 2021 · 19 · Linha 501 · 317.858 km · Em viagem · ar-condicionado com conserto aberto
- 1018 · QRH9D77 · Van · Renault Master Executive · 2024 · 16 · Reserva · 146.095 km · Pronto
Ações em lote: Exportar (Excel / PDF).

6. FICHA DO ÔNIBUS (abre ao clicar numa linha; página própria, com o caminho "Cadastros › Ônibus › 1009" e "Voltar")
- Topo: galeria de fotos (frente, lateral, interior) com "Adicionar foto". Ao lado, prefixo grande "1009", placa, modelo e um selo de situação grande: "Na oficina desde 05:28 — 3 viagens de hoje passaram para o 1007". Botões: Editar · Avisar um problema · ⋯ (Desativar).
- Abas:
  - Resumo: tipo, modelo, carroceria, ano (9 anos), lugares, ar-condicionado, acessibilidade, km atual, consumo de referência (2,6 km/l) e dos últimos 30 dias, RENAVAM e chassi mascarados, linha padrão (302 — Ferrovale) e exigências do cliente ("idade máxima 10 anos: atende até 2027").
  - Documentos: CRLV 2026, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo, cada um com validade, situação (cor + texto), arquivo anexado e "Anexar renovado" (mesmo modal da página Alertas).
  - Manutenção: plano preventivo com barras "faltam X km" (troca de óleo, freios, alinhamento, ar-condicionado); consertos abertos (OS-0241, "não liga — suspeita do alternador", Oficina, previsão 07/10 12:00); histórico de consertos; botão "Abrir conserto".
  - Problemas: a mesma linha do tempo do histórico do 1009 que já existe na Home ("O sistema percebeu"): 06/10 não ligou no ponto 2; 19/09 pane elétrica, R$ 2.650; 14/08 bateria, R$ 1.650. No topo, a caixa "3 problemas elétricos em 60 dias — vale uma revisão elétrica completa".
  - Viagens: as últimas e as próximas deste ônibus, na mesma tabela da página Viagens, com o link "Ver todas em Viagens".
  - Custos: só números, sem gráfico — oficina no mês, diesel no mês, acumulado do ano e custo por km.
Nos outros ônibus, preencha a ficha de forma coerente com a tabela (ex.: o 1011 com a licença vencida em vermelho; o 1005 com a troca de óleo em 420 km).

7. NOVO ÔNIBUS (painel lateral em 3 passos, com barra de progresso)
1) Dados: prefixo, placa, tipo, modelo, carroceria, ano, lugares, ar-condicionado, acessibilidade, km atual, linha padrão ou "Reserva".
2) Documentos: CRLV, seguro, licença de fretamento, cronotacógrafo — cada um com validade e anexo (pode pular e completar depois).
3) Fotos: frente, lateral, interior (opcional).
Validação na hora: prefixo ou placa repetidos; ano acima da idade máxima do cliente da linha escolhida ("A Pedra Alta aceita no máximo 8 anos").
Ao salvar: "O 1019 está pronto para entrar na escala", com "Ver ficha" e "Desfazer". O ônibus novo entra na tabela com o selo "novo" e, se for reserva, aparece em "Livres agora" na Escala.

8. IMPORTAR PLANILHA
Modal: arrastar um arquivo Excel → prévia das colunas encontradas (Prefixo, Placa, Modelo, Ano, Lugares, Vencimento CRLV) ligadas aos campos do sistema → resumo "3 ônibus novos · 15 já cadastrados (sem mudança) · 2 sem data de documento — completar depois" → "Importar". Mensagem "Você não precisa digitar tudo: o sistema lê a planilha que você já usa."

9. EDITAR E REMOVER
- Editar usa o mesmo formulário do "Novo ônibus", com os dados preenchidos. Toda alteração entra no histórico do ônibus (quem, quando, valor anterior → novo).
- Ônibus com histórico não é apagado: "Desativar" com motivo (vendido, sucata, devolvido), com confirmação. Ele some da escala, mas a ficha e o histórico continuam disponíveis no filtro "Desativados".
- "Excluir" só aparece para ônibus sem nenhuma viagem ou manutenção (cadastrado por engano), com confirmação.

10. ESTADO
Use o mesmo estado compartilhado da demo (localStorage "movia-demo"), para que ônibus criados, editados ou desativados apareçam também na Escala e nas Viagens, e o "Reiniciar demo" restaure este módulo.
```
