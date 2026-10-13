---
id: 036
titulo: Deixar a Escala do dia igual ao design atual
status: concluida
prioridade: MVP
depende_de: [015a, 015b, 015c]
telas: ["docs/design/atual/Escala.dc.html (página inteira, inclusive o <script>: renderVals, mkTrip, livres, probCards, modais e aviso)"]
perfis: [administrador, diretor, trafego, administrativo]
migracao: nenhuma
criada_em: 2026-10-10
---

# 036 — Deixar a Escala do dia igual ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A Escala do dia foi feita (015a, 015b e 015c, mais o polimento de celular) a partir das exportações antigas de `docs/design/prototipo/`. O design atual está em `docs/design/atual/Escala.dc.html` (LEIA-ME, baixado em 10/10/2026) e a tela se afastou dele: tamanhos de letra, altura das fileiras, conteúdo dos blocos, rótulos e formato dos cartões de "Alertas de hoje", a lista "Livres agora", os textos do cabeçalho, a legenda e os diálogos. Pela ADR-011, o design manda na apresentação. As regras, as permissões, a auditoria e as APIs de troca, afastamento, envio e desfazer **não mudam**.

## Objetivo
Quem abre a Escala do dia vê a mesma tela do `Escala.dc.html` em 1440 px, com os dados reais da massa, e as ações que já existem (trocar, aplicar a sugestão, afastar, enviar, desfazer) continuam funcionando como antes.

## Histórias
- Como diretor, quero que a escala tenha a cara do design aprovado, para reconhecer o que vi na apresentação e achar cada coisa no mesmo lugar.
- Como tráfego, quero que o cartão do alerta mostre a sugestão em destaque e o botão de aplicar logo abaixo, como no design, para resolver em um clique.

## O que muda (comparação com a tela de hoje)
| Parte | Hoje (015a/b/c) | Design atual (o que passa a valer) |
|---|---|---|
| Cabeçalho | "Hoje · ter 06/10" solto, grafite | Pílula grafite dentro de uma cápsula branca (padding 4px, sombra leve), sem "Amanhã" |
| Situação do envio | "↻ 3 alterações…" e "✓ 3 alterações enviadas às 06:43 · tudo enviado", verde, 14px | Sem ícone, 13px cinza (#8a8986): "3 alterações ainda não enviadas aos motoristas" e "3 alterações enviadas hoje · tudo enviado" |
| Chips | "N bloqueantes", cinza quando 0 | "N alertas", sempre laranja |
| Quadro | Fileira de 54px, bloco de 40px, letra de 14px, "agora · 06:40" | Fileira de 50px, bloco de 32px a 9px do topo, letra de 11px, cabeçalho e horas em 12px, "agora 06:40" |
| Bloco | Atraso na 2ª linha ("+41 min · ida 1º"), extra "E · ida EXTRA" | Atraso no lugar do ícone ("+41min 1007"), extra "E · ida"; cancelada e não realizada riscadas |
| Balão do bloco | Frase única com vírgulas | Quatro linhas, como o `tip` do design |
| Legenda | "conflito bloqueante" | "alerta", e "clique numa viagem para ver detalhes e trocar" |
| Viagem selecionada | Conflitos, "Alterada, não enviada" e "Ver viagem" | Título 17px/800, três linhas de dados e os botões em pílula; sem os conflitos e sem "Alterada, não enviada" |
| Alertas de hoje | Todos os cartões cinza, "Bloqueante · …", linha "Viagens 031 · 034 · 051", botões | Cartão laranja com a sugestão numa caixa branca e o botão vermelho; cartão cinza com a sugestão no rodapé; rótulos "Alerta · …" e "Vencido · documento"; nomes e números em negrito |
| Livres agora | Duas listas (veículos e motoristas), selos "✓ Apto", contagem num selo cinza | Uma lista só, linha com nome, descrição e selo colorido; contagem em texto cinza à direita do título |
| Diálogos | Textos da 015b e da 015c | Medidas do design; texto da confirmação e do rodapé do envio do design |

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, `movia.dia_da_massa` = 06/10/2026, às 06:40).

- **RN-1 Exceções fixas.** Fonte Poppins; vermelho da marca #E11D2E (hover #C8152A) no lugar dos vermelhos do design (#e23a2b, #c6281a, #ae1800), usando os tokens que já existem; nome Movia; "Reiniciar demo" e "dados de exemplo" não entram. _(fonte: brief; ADR-011)_
- **RN-2 Tamanhos de letra do design.** A tela usa os tamanhos do design, inclusive abaixo de 14px (11px no bloco, 12px nos rótulos em maiúsculas, nas horas, no nome da linha e nos selos, 13px nos rodapés). A ADR-011 diz que o design vale sobre o HANDOFF §8 ("texto de no mínimo 14 px"). O encurtamento do texto do bloco (`rotuloDoBloco`) é recalibrado para a letra nova. _(fonte: design; ADR-011)_
- **RN-3 Cabeçalho.** Subtítulo "Operação · Escala do dia" (13px, 600, #8a8986); título "Quem dirige o quê hoje" (28px, 800, letter-spacing −0,02em). À direita:
  - a cápsula branca com a pílula grafite "Hoje · ter 06/10" (14px, 600);
  - "Enviar alterações (N)" (015c, RN-1), em pílula com padding 11px 20px e 14px/700: com N > 0, fundo vermelho da marca e texto branco; com N = 0, fundo #f0f1f3, texto #b0afad, cursor de proibido e a dica "Nenhuma alteração para enviar". O botão continua oculto para o administrativo (015c, RN-9).
  _(fonte: design, linhas 55–64)_
- **RN-4 Chips e situação.** Chips de 14px/600, padding 8px 14px, pílula, com ponto de 8px:
  - "53 viagens": branco com sombra, sem ponto;
  - "N concluídas": fundo #eaf6ef, texto #1b6b33, ponto #2a9d4f;
  - "N em andamento": fundo #e8eefb, texto #2456a8, ponto #2f6fd6;
  - "N programadas": fundo #f0f1f3, texto #6b6966, ponto #b0afad;
  - "N alertas" (era "N bloqueantes"; singular "1 alerta"): fundo #fff5ea, texto #a3470a, ponto #e0702a, também com 0.

  À direita (margin-left auto, 13px, #8a8986, sem ícone):
  - com pendentes: "N alterações ainda não enviadas aos motoristas" (015c, RN-2);
  - tudo enviado: "N alterações enviadas hoje · tudo enviado", com N = **soma** das alterações marcadas como enviadas em D (no design, `enviadas` soma todas as do dia). Singular: "1 alteração enviada hoje · tudo enviado";
  - nenhuma alteração em D: nada.
  _(fonte: design, linhas 67–75 e `escalaState`)_
- **RN-5 Total de viagens.** O chip "N viagens" **não conta as canceladas**. As não realizadas entram no total, mas em nenhum status. É a conta do `mkTrip` do design (`if (!canc) { cnt.total++; if (!nr) cnt[status]++; }`). Na massa em D não há cancelada, e o total continua 53. _(fonte: design, `<script>`)_
- **RN-6 Quadro.** Cartão branco, cantos de 20px, sombra `0 1px 2px rgba(20,24,40,.04)`. Grade com colunas de 200px e 1700px:
  - **cabeçalho**: padding 24px 0 10px; "LINHA · VEÍCULO" em 12px/700, maiúsculas, espaçamento 0,04em; horas de 04h a 01h em 12px, 80px por hora; marca "agora 06:40" (sem o ponto médio) em 11px/700 sobre fundo #fdecea, a 20px acima da faixa;
  - **grupo**: "Mineração Pedra Alta · A 06–14 · B 14–22 · C 22–06" em 13px/700, com os turnos em 500 cinza, fixo à esquerda;
  - **fileira** de 50px: código em 14px/700, " · 1001" cinza e o nome da linha em 12px cinza com reticências; linhas de hora #f0f1f3; linha do agora com 2px vermelhos a 45%.
  _(fonte: design, linhas 80–104)_
- **RN-7 Bloco da viagem.** Botão a 9px do topo, com 32px de altura e largura mínima de 72px (da saída à chegada prevista mais o atraso), cantos de 8px, padding 3px 6px, 11px/700, line-height 1,15:
  - **1ª linha**: "<ícone> <veículo>". Ícone: "✓" concluída, "▶" em andamento, nada na programada. Com atraso, o ícone vira "+41min" (sem espaço). No alerta, "!". Alterada e não enviada: "↻";
  - **2ª linha** (500, opacidade 0,85): "<sentido> <turno>", com "Diurno" → "Diu." (015a). Na extra, "E · <sentido>", sem o turno;
  - **cores**, nesta ordem de precedência:
    - concluída: #eaf6ef / #1b6b33 / borda 1px #bfe3cc;
    - em andamento: #e8eefb / #2456a8 / 1px #c3d3f3;
    - programada: #f0f1f3 / #4b4a48 / 1px #dcdee2;
    - em alerta: #fff5ea / #a3470a / 1,5px #e0702a;
    - alterada e não enviada: fundo branco / #1b6b33 / 1,5px tracejada #2a9d4f;
    - cancelada ou não realizada: #f5f6f8 / #6b6966 / 1px tracejada #c9ccd1, ícone "⊘" (cancelada) ou "×" (não realizada) e o texto riscado;
  - **selecionado**: sombra `0 0 0 2px #24221f`.
  _(fonte: design, `mkTrip`)_
- **RN-8 Balão do bloco** (atributo `title`), em linhas, como o `tip` do design:
  1. "Viagem 012 · linha 103 · volta C";
  2. "06:05–06:50", com " · atraso 41 min" quando há atraso;
  3. "Rogério Campos · 1003" (motorista · veículo; "—" quando falta);
  4. uma linha por conflito, com o rótulo da RN-11 em minúsculas ("vencido · documento"), e as linhas "alterado, não enviado", "cancelada" ou "não realizada" quando for o caso.

  A descrição para leitor de tela (`aria-label`) continua a de hoje. _(fonte: design, `tip`)_
- **RN-9 Legenda** (12px, #6b6966, padding 14px 24px, amostras de 12px com cantos de 4px): "concluída", "em andamento", "programada", "alerta", "alterado, não enviado". À direita: "E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes e trocar". Para o administrativo, que não troca: "… clique numa viagem para ver detalhes" [HIPÓTESE]. _(fonte: design, linhas 105–113)_
- **RN-10 Viagem selecionada.** Cartão com cantos de 20px e padding 22px 24px:
  - "VIAGEM SELECIONADA" (12px/700, maiúsculas) e "×" (18px);
  - título "Viagem 012 · volta · turno C" (17px/800), com " · extra" na extra e " · cancelada" na cancelada;
  - três linhas em 14px/#6b6966, line-height 1,55: "Linha 103 — Nova Lima (Centro) → Mina", "06:05 → 06:50" (com " · atraso de 41 min" quando há atraso) e "Motorista **Rogério Campos** · Veículo **1003**";
  - botões em pílula #f0f1f3 (14px/600, padding 10px 16px, hover #e6e8ec): "Trocar motorista" e "Trocar veículo", só na viagem programada e para quem troca (015b, RN-1 e RN-13), e "Ver viagem" sempre (diferença aceita D-6).
  - Saem do painel o texto dos conflitos e "Alterada, não enviada": o balão (RN-8) e o tracejado do bloco já mostram os dois.
  _(fonte: design, linhas 119–126)_
- **RN-11 Rótulo e cor de cada alerta.** O rótulo vem da API:
  - veículo indisponível (oficina, parado ou problema avisado): "Alerta · veículo indisponível", laranja (ponto #e0702a, texto #a3470a);
  - motorista que não pode dirigir pelo **documento** (011b): "Vencido · documento", vermelho (ponto e texto no vermelho da marca);
  - motorista indisponível por **problema avisado** (016b, "não vai dirigir (faltou…)"): "Alerta · motorista indisponível", laranja [HIPÓTESE no texto: o design só tem o caso do documento];
  - sobreposição: "Alerta · sobreposição de horário", laranja.

  Os itens do Início ("Bloqueante · escala", "Bloqueante · horário") não mudam aqui. _(fonte: design, linhas 141, 152 e 157)_
- **RN-12 Cartão do alerta.** O texto do conflito continua o calculado (015a RN-3, 016b), em 15px no cartão laranja e 14px no cinza. Os **destaques** que a API já calcula para o Início (veículo, motorista, "3 viagens") e os **números das viagens** citadas aparecem em negrito. Cada número continua clicável e leva ao bloco no quadro (comportamento da 015a). A linha separada "Viagens 031 · 034 · 051" sai. Há dois formatos:
  - **Com ação** (quem troca, quando a sugestão tem botão): fundo #fff5ea, cantos de 16px, padding 16px 18px.
    - Abaixo do texto, uma caixa branca (cantos de 12px, padding 12px 14px, 14px) com "**Sugestão** — <texto da sugestão>", em que "Sugestão" vai em verde #1b6b33, 700.
    - Depois, o botão de largura total no vermelho da marca, com cantos de 12px, padding 13px 18px e 15px/700, com o texto da API ("Aplicar sugestão nas 3 viagens").
    - Quando há afastamento (015b RN-8), "Afastar após a chegada" vem abaixo, de largura total, fundo #f0f1f3, cantos de 12px e 15px/600 [HIPÓTESE no estilo: o design não desenha esse botão].
  - **Sem ação** (administrativo, ou sugestão sem candidato): fundo #f5f6f8, padding 14px 18px. O rodapé, em 13px #6b6966, traz o texto da sugestão sem "Sugestão —" ("Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher." quando não há candidato).
  - **Resolvido** (015c RN-7): fundo #eaf6ef, cantos de 16px, padding 14px 18px, 14px #1b6b33: "**✓ Resolvido** — 1009 → 1007 nas viagens 031, 034 e 051." e o "Desfazer" sublinhado em 700, sem cara de botão, só para quem troca.
  - **Cabeçalho do cartão**: ícone laranja de 40px com cantos de 12px; "Alertas de hoje" em 18px/800; contagem em pílula #f0f1f3, 13px/700. Vazio: "Nenhum conflito na escala de hoje." (015a).
  _(fonte: design, linhas 128–166)_
- **RN-13 Livres agora.** Título "Livres agora" (18px/800), ícone verde de 40px e, à direita, o texto "11 veículos · N motoristas" (13px, #8a8986), sem o selo cinza. **Uma lista só**, na ordem do design: veículos que podem, motoristas que podem, veículos que não podem, motoristas que não podem. Cada linha tem padding 11px 0 e borda inferior #f0f1f3, com:
  - o nome em negrito (largura mínima de 62px);
  - a descrição, flexível, em 13px/#6b6966:
    - veículo: "ônibus · 46 lug. · 2023", mais " · reserva" quando está livre o dia todo;
    - motorista: "folguista" quando está livre o dia todo e "motorista" nos outros casos [HIPÓTESE: não há linha nem jornada na API];
  - o selo de 12px/700 (padding 3px 9px, pílula), com o primeiro que valer:
    - sugerido, em verde (#eaf6ef/#1b6b33), com o texto da 015b sem o prefixo "Sugerido: " ("substitui o 1009", "faz a extra 053");
    - livre o dia todo: "livre o dia todo", verde;
    - entre viagens: "próxima viagem às 07:25" ou "sem mais viagens hoje", em #f0f1f3/#6b6966;
    - não pode, com o motivo da API: "Na oficina" em laranja (#fff5ea/#a3470a); "Parado (documento)" e "Não pode dirigir" em vermelho (#fdecea e texto no vermelho da marca).

  Quem não pode fica com opacidade 0,6, cursor de proibido e a dica "Não pode entrar em nova viagem: <motivo>". "Ver os N entre viagens" (015b RN-12) continua recolhendo os de entre viagens, como link de 13px, antes dos que não podem. "Fora hoje" continua abaixo, no mesmo formato de linha, com o selo em #f0f1f3 (diferença aceita D-7). _(fonte: design, linhas 168–176 e `livres`)_
- **RN-14 Diálogos.** Véu `rgba(36,34,31,.45)`; caixa branca com cantos de 22px, padding 28px 30px e sombra `0 24px 64px rgba(20,24,40,.2)`; título de 22px/800; corpo de 15px #4b4a48, line-height 1,55; botões em pílula: o secundário #f0f1f3 (15px/600, padding 12px 20px) e o principal no vermelho da marca (15px/700, padding 12px 22px).
  - **Confirmação da troca** (520px): o segundo parágrafo passa a ser o do design, "Os motoristas serão avisados quando você clicar em "Enviar alterações". A troca entra no histórico de cada viagem." (substitui "Os motoristas ainda não foram avisados…", porque o envio já existe pela 015c). O resto do texto e os botões ("Cancelar", "Confirmar troca") continuam.
  - **Enviar alterações** (580px): prévia em caixa #f5f6f8, cantos de 14px, padding 16px 18px, 14px, line-height 1,6, quebrando linha. O rodapé de 13px #8a8986 segue o texto do design:
    - "Os outros 2 alertas continuam pendentes — não impedem este envio.";
    - "O outro alerta continua pendente — não impede este envio.";
    - "Não há outros alertas pendentes." quando não há nenhum (antes, nada).

    O subtítulo, "Copiar mensagem", a lista com "Abrir no WhatsApp", a frase "O Movia não envia sozinho…" e "Marcar como enviadas" continuam como na 015c (D-9).
  - Os diálogos da lista de candidatos e do afastamento seguem a mesma caixa, título e botões.
  _(fonte: design, linhas 182–204)_
- **RN-15 Página.** Conteúdo com padding 24px 32px 40px, espaço de 20px entre os blocos e largura máxima de 1400px. A coluna da direita fica entre 300px e 400px, com 16px entre os cartões, e todos os cartões têm cantos de 20px e a sombra da RN-6. _(fonte: design, linhas 52 e 117)_
- **RN-16 Celular.** O design não tem versão de celular. A tela continua com o layout de celular da A2 e do polimento (alertas no topo, viagens por horário, "Livres agora" no fim). Os cartões de alerta, "Livres agora", a viagem selecionada e os diálogos passam a usar o formato desta demanda. A 375px não pode haver rolagem lateral da página. _(fonte: polimento.md, linha "Celular"; brief)_
- **RN-17 Nada de regra nova.** Trocar, aplicar, afastar, enviar e desfazer mantêm as regras, as recusas (403, 404, 409, 422), o histórico e o isolamento da 015b e da 015c. Esta demanda só muda a apresentação e quatro campos de leitura da API (Plano técnico sugerido nas Notas). _(fonte: brief)_

## Critérios de aceite
- **CA-1** (cabeçalho e chips) Dado `diretor.lessa@exemplo.com.br` e o seed em D, Quando abre a Escala do dia, Então vê:
  - "Operação · Escala do dia" e "Quem dirige o quê hoje";
  - a cápsula com "Hoje · ter 06/10";
  - "Enviar alterações", com fundo #f0f1f3, texto #b0afad e a dica "Nenhuma alteração para enviar";
  - os chips "53 viagens", "10 concluídas", "4 em andamento", "39 programadas" e "3 alertas" (laranja);
  - nenhum texto à direita dos chips.

  Não aparecem "Amanhã", "Copiar para amanhã", "Publicar amanhã", "1 aviso" nem "bloqueantes".
- **CA-2** (quadro e blocos) Dado o diretor, Então o quadro tem:
  - 5 grupos, 12 fileiras de 50px e 53 blocos de 32px;
  - "LINHA · VEÍCULO" e as horas "04h" a "01h" em 12px;
  - a marca "agora 06:40".

  Os blocos da massa ficam assim:
  - 007: verde, 1ª linha "+41min 1007", 2ª linha "ida 1º";
  - 012: laranja, "! 1003" e "volta C";
  - 053: laranja, "! 1016" e "E · ida";
  - um bloco da linha 501 com "Diu.".

  O balão da 012 tem as quatro linhas "Viagem 012 · linha 103 · volta C", "06:05–06:50", "Rogério Campos · 1003" e "vencido · documento". A legenda diz "concluída · em andamento · programada · alerta · alterado, não enviado" e termina com "clique numa viagem para ver detalhes e trocar".
- **CA-3** (cancelada e não realizada) Dado um teste que cancela a viagem 040 e marca a 045 como não realizada (018b), Quando o diretor abre a escala, Então:
  - a 040 fica riscada, com "⊘", fundo #f5f6f8 e borda tracejada, e o balão termina em "cancelada";
  - a 045 fica riscada, com "×", e o balão termina em "não realizada";
  - o chip mostra "52 viagens" e "37 programadas" (a 040 sai do total e de programadas; a 045 fica no total e sai de programadas);
  - clicar na 040 mostra o título "Viagem 040 · … · cancelada", sem "Trocar".
- **CA-4** (viagem selecionada) Dado o tráfego `julio.ramos@exemplo.com.br`, Quando clica na viagem 042, Então o painel mostra:
  - "VIAGEM SELECIONADA" e "Viagem 042 · ida · turno C";
  - "Linha 103 — Nova Lima (Centro) → Mina", "21:05 → 21:50" e "Motorista **Rogério Campos** · Veículo **1003**";
  - as pílulas "Trocar motorista", "Trocar veículo" e "Ver viagem";
  - nenhum texto de conflito.

  Quando clica na 012 (em andamento), Então só aparece "Ver viagem". "Trocar motorista" abre a mesma lista da 015b (CA-4 dela).
- **CA-5** (alertas para quem troca) Dado o tráfego e o seed em D, Então "Alertas de hoje" tem a contagem "3" e três cartões laranja, na ordem do cálculo:
  - **"Vencido · documento"** (ponto vermelho): o texto em 15px com **Rogério Campos**, **2 viagens**, **012** e **042** em negrito; a caixa branca "**Sugestão** — Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo."; o botão vermelho de largura total com o texto da API; e "Afastar após a chegada" abaixo, em #f0f1f3;
  - **"Alerta · veículo indisponível"**: com **1009**, **3 viagens**, **031**, **034** e **051** em negrito; "**Sugestão** — Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários."; e "Aplicar sugestão nas 3 viagens";
  - **"Alerta · sobreposição de horário"**: com **Paulo Barbosa**, **1016**, **053** e **037** em negrito, e a sugestão da extra 053.

  Não há a linha "Viagens 031 · 034 · 051". Clicar em **034** seleciona o bloco 034 e rola o quadro até ele.
- **CA-6** (alertas sem ação) Dado `patricia.moura@exemplo.com.br` (administrativo), Então os três cartões são cinza (#f5f6f8). O rodapé de 13px traz o texto da sugestão sem "Sugestão —", e não há botão nem "Desfazer". Dado um teste em que nenhum veículo é apto nas 3 viagens do 1009 (015b, CA-2), Quando o tráfego abre a escala, Então o cartão do 1009 é cinza, com o rodapé "Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher." e sem botão.
- **CA-7** (motorista por problema avisado) Dado o aviso "Thiago Santos faltou" da 016b (CA-2 dela), Então o cartão dele tem o rótulo "Alerta · motorista indisponível" em laranja, e o texto continua "Thiago Santos não vai dirigir (faltou, avisado às HH:MM) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).".
- **CA-8** (aplicar, situação e envio, fluxo 1) Dado o tráfego, Quando aplica a sugestão do 1009 e confirma, Então:
  - o diálogo mostrou "Os motoristas serão avisados quando você clicar em "Enviar alterações". A troca entra no histórico de cada viagem.";
  - os blocos 031, 034 e 051 ficam brancos, com borda tracejada verde, "↻ 1007" e o balão com "alterado, não enviado";
  - o topo de "Alertas de hoje" mostra o cartão verde "✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer";
  - os chips mostram "2 alertas" e, à direita, "3 alterações ainda não enviadas aos motoristas", sem ícone;
  - o botão fica vermelho, com "Enviar alterações (3)".

  Quando abre o envio, Então o rodapé do diálogo diz "Os outros 2 alertas continuam pendentes — não impedem este envio.". Quando marca como enviadas, Então a situação passa a "3 alterações enviadas hoje · tudo enviado". Dado mais uma troca enviada depois, no mesmo dia, Então passa a "4 alterações enviadas hoje · tudo enviado".
- **CA-9** (Livres agora) Dado o diretor no seed em D, Então "Livres agora" mostra "11 veículos · N motoristas" em texto cinza (o mesmo N de hoje) e uma lista só, nesta ordem:
  1. "1007", "ônibus · 46 lug. · 2023 · reserva", com o selo verde "substitui o 1009";
  2. 1008 e 1010, com "livre o dia todo";
  3. "1018", "van · 16 lug. · 2024 · reserva", com "faz a extra 053";
  4. Adriano Gomes e Anderson Rodrigues ("folguista");
  5. "Ver os 7 entre viagens";
  6. esmaecidos: 1009 e 1015 com o selo laranja "Na oficina" e 1011 com o selo vermelho "Parado (documento)", cada um com a dica "Não pode entrar em nova viagem: <motivo>";
  7. "Fora hoje": Luiz Batista, Sérgio Quintino e Rafael Freitas.

  Não há "✓ Apto" nem "Pode dirigir" como selo.
- **CA-10** (perfis e isolamento, sem regressão) Dado a administrativa, Então ela não vê "Enviar alterações", "Trocar", "Aplicar", "Afastar" nem "Desfazer", e a legenda termina com "clique numa viagem para ver detalhes". Dado `edson.pires@exemplo.com.br` (manutenção), Então `/escala` mostra "Acesso não autorizado" e a API responde 403. Os testes de perfil e de isolamento da 015a (CA-5, CA-6), da 015b (CA-7, CA-8) e da 015c (CA-7, CA-8) continuam passando; só mudam as asserções de texto listadas nesta demanda.
- **CA-11** (estados) Dado uma resposta lenta, Então aparece o esqueleto (chips e fileiras); dado que a API falha, Então aparece "Não foi possível carregar a escala do dia. Verifique sua conexão e tente de novo." com "Tentar de novo"; dado um dia sem viagens, Então aparece "Nenhuma viagem hoje." e o chip "0 alertas" continua laranja. _(teste de componente)_
- **CA-12** (celular, 375px) Dado o tráfego numa tela de 375px, Então a página não rola para o lado. Os alertas vêm no topo, no formato da RN-12 (laranja com a caixa branca e o botão de largura total), as viagens vêm por horário e "Livres agora" vem no formato da RN-13. Tocar na 042 abre o painel da RN-10. A confirmação e o envio cabem na largura e funcionam. _(teste de componente + conferência manual)_
- **CA-13** (comparação visual, 1440px) Dado o seed em D e o `Escala.dc.html` aberto no navegador a partir de `docs/design/atual/`, Quando se captura a área principal (sem a casca) do app e do design em 1440px, nos estados (a) inicial e (b) com a viagem 012 selecionada, e as capturas são postas lado a lado no PR, Então cabeçalho, chips, quadro, legenda, viagem selecionada, "Alertas de hoje" e "Livres agora" têm a mesma estrutura, ordem, medidas, cantos, sombras, cores e textos. As únicas diferenças são as listadas em "Diferenças aceitas". Em 375px, a captura do app vai no PR só como registro, porque o design não tem versão de celular.

## Diferenças aceitas (para o CA-13)
- **D-1** Poppins e o vermelho da marca no lugar da Manrope e dos vermelhos do design (RN-1).
- **D-2** Casca (menu lateral, busca, "Avisar um problema", sino, usuário, logo, "Reiniciar demo"): não é desta demanda.
- **D-3** Sem "Amanhã · qua 07/10", "Copiar para amanhã" e "Publicar amanhã": a escala de amanhã não existe (fora do escopo desde a 015a).
- **D-4** Sem o chip "1 aviso", o item "aviso" da legenda, o cartão "Aviso · idade do veículo" e o contorno cinza-azulado da linha 102: a idade do veículo (CF-4) não é calculada (015a, RN-6).
- **D-5** Textos dos alertas e das sugestões continuam os calculados pelas regras (015a, 015b, 016b). Ficam fora dos textos:
  - o número da OS e "da linha 302", no veículo;
  - o tipo do documento, "venceu ontem" e "chega 06:52", no motorista: o exame toxicológico é dado sensível (HANDOFF §6, regra 12; 015c P-3);
  - "jornada", na sobreposição.

  Os três cartões de quem troca são laranja com botão, porque a 015b oferece a sugestão nos três; no design, só o do 1009 tem botão.
- **D-6** "Ver viagem" na viagem selecionada (015a), para chegar ao histórico da viagem.
- **D-7** "Livres agora":
  - "Ver os N entre viagens" e "Fora hoje" (015a e 015b);
  - os motoristas que não podem continuam fora da contagem;
  - sem "CNH D", "docs em dia", "47 h na semana" e "não serve p/ Atlas" (não há dado);
  - sem a frase "Arraste um veículo ou motorista para uma viagem no quadro." e sem arrastar (fora do escopo).
- **D-8** Sem os cartões "Problema · …" do "Avisar um problema" em "Alertas de hoje": o problema que impede rodar já aparece como alerta da escala (016b). Os cartões de problema ficam no Início e em Alertas.
- **D-9** Diálogo de envio e aviso final:
  - "N motoristas afetados. Prévia da mensagem:" no lugar de "… recebem aviso no sistema e por WhatsApp";
  - "Marcar como enviadas" no lugar de "Enviar agora";
  - a cópia da mensagem, os links do WhatsApp e "O Movia não envia sozinho…";
  - o aviso "✓ 3 alterações marcadas como enviadas a …".

  O Movia não envia sozinho (015c, RN-5 e RN-6). O rodapé "Dúvidas: …" da mensagem é da 035.
- **D-10** O cartão "✓ Resolvido" fica no topo de "Alertas de hoje" (015c, RN-7). No design, ele fica no lugar do alerta resolvido, que na massa é o mesmo lugar.
- **D-11** Sem a situação "publicada ontem às 18:12 por Júlio Ramos · tudo enviado": não há publicação da escala.
- **D-12** O aviso de envio usa o componente de avisos compartilhado da casca. Se o formato dele diferir da pílula escura do design, a diferença fica para a demanda da casca.

## Dados de teste
Massa `docs/design/dados-ficticios.json`, seed do perfil local, D = 06/10/2026 às 06:40:
- **CA-1, CA-2, CA-13:** 53 viagens (10 concluídas, 4 em andamento, 39 programadas); conflitos CF-1 (1009 em 031, 034 e 051), CF-2 (Rogério Campos em 012 e 042) e CF-3 (Paulo Barbosa e van 1016 em 053 e 037); viagem 007 (1007, +41 min, concluída); 053 (extra); linha 501 (turno Diurno).
- **CA-3:** viagens 040 e 045, alteradas no próprio teste pelo caminho da 018b. Se alguma delas não estiver programada às 06:40 da massa, use outras duas programadas: os números do CA (52 e 37) valem para duas programadas.
- **CA-4:** viagem 042 (linha 103, ida C, 21:05–21:50, 1003, Rogério Campos) e 012 (em andamento).
- **CA-5, CA-6, CA-8:** as sugestões da 015b (CA-2 dela): Adriano Gomes na 042, 1007 em 031/034/051, van 1018 e Anderson Rodrigues na 053; Bruno Carvalho e Vinícius Lima no envio.
- **CA-7:** aviso de falta de Thiago Santos (016b, CA-2), viagens 015 e 036.
- **CA-9:** veículos 1007, 1008, 1010, 1018 (livres o dia todo), 1004, 1005, 1006, 1012, 1013, 1014 e 1016 (entre viagens), 1009 e 1015 (Na oficina), 1011 (Parado (documento)); motoristas Adriano Gomes e Anderson Rodrigues; Luiz Batista, Sérgio Quintino (folga) e Rafael Freitas (férias).
- **CA-10:** `julio.ramos@exemplo.com.br` (tráfego), `patricia.moura@exemplo.com.br` (administrativo), `edson.pires@exemplo.com.br` (manutenção), `diretor.lessa@exemplo.com.br`; empresas A e B dos testes de isolamento existentes.

## Fora do escopo
- Escala de amanhã, "Copiar para amanhã" e "Publicar amanhã".
- Arrastar veículo ou motorista de "Livres agora" para um bloco. Se a coordenação quiser, vira uma demanda própria: ela reaproveita a confirmação da 015b.
- Calcular o aviso de idade do veículo (CF-4) e a jornada semanal.
- Cartões de problema ("Problema · …", "Ver solução sugerida") dentro da Escala.
- Mudar os textos calculados dos alertas e das sugestões, e os itens da escala no Início ("Bloqueante · escala").
- A casca (menu, topo, busca, sino) e o componente de avisos compartilhado.
- Qualquer mudança nas regras de troca, afastamento, envio e desfazer, e qualquer migração.

## Perguntas em aberto
- [x] (bloqueante? não) Os tamanhos do design ficam abaixo de 14px (11px no bloco, 12px e 13px em rótulos e rodapés), e o HANDOFF pedia no mínimo 14px. Seguimos o design, como diz a ADR-011? — quem responde: Isabela. **Recomendação:** seguir o design (RN-2). Se a leitura no quadro ficar ruim no teste com o diretor, sobe só o bloco para 12px.
  - **Resposta (decidido pela recomendação, por orientação da Isabela para perguntas não bloqueantes):** seguimos o design, com 11px no bloco e 12px e 13px nos rótulos e rodapés. Se a leitura ficar ruim no teste com o diretor, sobe só o bloco para 12px.

## Notas do analista
- **Decisões tomadas** (a coordenação decide pela recomendação):
  1. Tamanhos do design abaixo de 14px (RN-2, pela ADR-011).
  2. Dois formatos de cartão de alerta, laranja com ação e cinza sem ação (RN-12). O design usa os dois: o do 1009 é o interativo e os outros são informativos. A regra "tem botão → laranja" reproduz o design e mantém o botão da 015b nos três.
  3. "Vencido · documento" em vermelho só para o documento; o problema avisado ganha "Alerta · motorista indisponível" [HIPÓTESE].
  4. "N alterações enviadas hoje", com a soma do dia, como no design (antes: o último envio, com a hora).
  5. Canceladas fora do total, como no design.
  6. O texto da confirmação da troca do design, agora verdadeiro com a 015c.
  7. Fora: "Amanhã", "Copiar", "Publicar", aviso de idade e arrastar.
- **Backend novo (pequeno, sem migração), sugestão para o dev:** no `GET /api/escala`:
  - (a) cada conflito expõe os `destaques` que o `CalculoDosConflitos` já calcula para o Início, e o rótulo passa a ser o da RN-11, com um campo de cor ou nível (vencido/alerta). Para isso, o cálculo precisa saber se o motorista caiu pelo documento ou pelo aviso, o que ele já sabe pelo mapa de trechos;
  - (b) `resumo.viagens` sem as canceladas (RN-5);
  - (c) a soma das alterações enviadas em D, ao lado do `ultimoEnvio`, a partir de `escala_envio` (RN-4).

  `EscalaComOSeedTest`, `CalculoDosConflitosTest` e as specs `escala*.spec.ts` mudam nos rótulos ("Bloqueante · …" → "Alerta · …"/"Vencido · documento"), no "agora 06:40", no "N alertas", no texto da confirmação e na situação "enviadas hoje". `EscalaNoInicio` continua com os rótulos dele.
- **Tamanho:** cerca de 3 dias (2 de tela e estilos, meio de API e testes, meio de capturas e ajustes). Se apertar, corte nesta ordem: (1) cancelada e não realizada riscadas (RN-7, último item, e CA-3), que hoje não acontecem na massa; (2) o balão em linhas (RN-8).
- **Riscos:** com a Poppins a 11px, o texto do bloco cabe menos que na Manrope; o encurtamento da 015a tem de ser recalibrado (RN-2). Os testes de componente que procuram "Bloqueante ·" e "agora ·" vão quebrar de propósito.
- **Ligação:** 035 (rodapé "Dúvidas: …" da mensagem), demanda de fidelidade da casca (D-2, D-12), demanda de fidelidade do Início (os itens da escala lá).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend (sem migração, só leitura do `GET /api/escala`):**
  - `ServicoDaEscala`: cada conflito ganha `nivel` (`vencido` ou `alerta`) e `destaques` (os que o `CalculoDosConflitos` já calcula para o Início). O rótulo da RN-11 é montado na Escala (`RotuloNaEscala`), a partir do tipo e de o motorista ter caído pelo problema avisado (`trechosDosMotoristas`) ou pelo documento. O `CalculoDosConflitos` e os rótulos do Início ("Bloqueante · escala/horário") não mudam.
  - `resumo.viagens` sem as canceladas (RN-5).
  - `enviadasHoje`: a soma de `escala_envio.quantidade` em D (RN-4), num método novo da `LeituraDoDia`, sem mexer no `Lido`.
- **Frontend (`escala/`):** cabeçalho com a cápsula, chips "N alertas", situação sem ícone; quadro com fileira de 50px, bloco de 32px/11px, ícone no lugar do atraso, cancelada e não realizada riscadas, balão em linhas; legenda; painel da viagem selecionada; cartões de alerta (laranja com ação, cinza sem ação, resolvido) com negrito nos destaques e nos números; "Livres agora" em uma lista; diálogos com as medidas do design e o texto novo da confirmação e do rodapé do envio. A tela deixa de importar `frota/lista-de-onibus.scss` (que a 037a está mudando): os estilos de página que ela usava passam para `escala.scss`, com os valores do design.
- **Testes:** `EscalaComOSeedTest` (CA-1, CA-3, CA-5, CA-7, CA-9), `EnvioDasAlteracoesComOSeedTest` (CA-8, soma do dia), `RotuloNaEscalaTest`; specs de componente `escala.spec.ts`, `escala-015b.spec.ts`, `escala-015c.spec.ts` e um `escala-036.spec.ts`; e2e `escala.spec.ts`.
- **Riscos:** conflito de merge com a 031/031b no `ServicoDaEscala` (mudanças em trechos diferentes); a Poppins a 11px cabe menos que a Manrope (recalibrar `rotuloDoBloco`).

## Notas do dev
Branch: `demanda/036-escala-fiel-ao-design`. Sem migração.

**Como testar à mão** (perfil local com o seed, em 1440px e em 375px):
1. Entrar como `diretor.lessa@exemplo.com.br` e abrir a Escala do dia: cabeçalho com a cápsula "Hoje · …", "Enviar alterações" cinza com a dica, chips "53 viagens … 3 alertas" (laranja) e nada à direita dos chips; fileiras de 50px, blocos de 32px com 11px, "agora HH:MM"; a 007 com "+41min 1007" e "ida 1º"; a 053 com "! 1016" e "E · volta" (a extra da massa é de volta); passar o mouse na 012 mostra o balão em quatro linhas.
2. Como `julio.ramos@exemplo.com.br`: três cartões laranja ("Vencido · documento" com o rótulo vermelho, "Alerta · veículo indisponível", "Alerta · sobreposição de horário"), com os nomes e números em negrito, a caixa branca da sugestão, o botão vermelho e, no de Rogério, "Afastar após a chegada". Clicar em **034** seleciona o bloco. Clicar na 042 mostra as três pílulas; na 012, só "Ver viagem".
3. Aplicar a sugestão do 1009: a confirmação diz "Os motoristas serão avisados quando você clicar em "Enviar alterações"…"; os blocos 031, 034 e 051 ficam brancos e tracejados com "↻ 1007"; o cartão verde "✓ Resolvido … Desfazer" fica no topo; os chips mostram "2 alertas" e "3 alterações ainda não enviadas aos motoristas"; o botão fica vermelho. No envio, o rodapé diz "Os outros 2 alertas continuam pendentes — não impedem este envio."; depois de marcar, "3 alterações enviadas hoje · tudo enviado".
4. Como `patricia.moura@exemplo.com.br`: cartões cinza com a sugestão no rodapé, sem botões, e a legenda termina em "ver detalhes".
5. Em 375px (tráfego): alertas no topo no formato novo, viagens por horário, "Livres agora" no fim, sem rolagem lateral.

**Decisões tomadas**
- O rótulo da RN-11 é montado só na Escala (`RotuloNaEscala`); o `CalculoDosConflitos` continua com "Bloqueante · …", que o Início e o histórico não usam na tela. Assim o Início (031/031b) não muda e o conflito de merge fica menor.
- **Motorista ausente (034)**, que a RN-11 não cita: "Alerta · motorista ausente", laranja.
- **"Ver os N entre viagens":** a massa tem veículos (7) **e** motoristas entre viagens. Para manter o "Ver os 7 entre viagens" do CA-9 e não misturar as contagens, há um link para os veículos, logo depois dos veículos livres o dia todo (antes de Adriano e Anderson, e não depois deles como no item 5 do CA-9), e outro para os motoristas, depois dos motoristas livres o dia todo. Os dois têm `aria-label` próprio ("Ver os 7 veículos entre viagens").
- Motorista que não pode, no "Livres agora": "Não pode dirigir" (documento) em vermelho; o problema avisado ("Não vai dirigir (faltou)") em laranja, como o rótulo do alerta. Veículo: "Parado (documento)" em vermelho e os outros motivos ("Na oficina", "Não roda (…)") em laranja.
- "Fora hoje": mesma linha, com a descrição "motorista" e o selo cinza.
- **053 na massa é de volta:** o seed grava a extra 053 com o sentido "volta", então o bloco mostra "E · volta" (o CA-2 cita "E · ida", que é o do design). A regra "E · <sentido>" é a da RN-7; os testes conferem "E · volta" no seed e "E · ida" na função.
- Balão da extra: "Viagem 053 · linha 402 · volta extra" (o design mostra "ida EXTRA", que é o turno da extra na massa dele).
- O texto do alerta é montado em pedaços (`trechosDoAlerta`): os destaques da API e os números das viagens citadas em negrito; o número só casa inteiro (o "009" não casa dentro de "1009").
- A tela deixou de importar `frota/lista-de-onibus.scss` (a 037a está mudando esse arquivo): os estilos de página foram para `escala-cabecalho.scss`, com os valores do design. As cores do design sem token global (verde, azul e cinzas do quadro) ficam como variáveis `--mv-escala-*` no `:host` da Escala; o vermelho é o da marca (`--mv-cor-marca`).
- Página: largura máxima de 1400px e 20px entre os blocos. O espaçamento externo (20px 32px 48px) é o da casca, fora do escopo (D-2); o design usa 24px 32px 40px.

**CAs e testes**
- CA-1: `EscalaComOSeedTest.d036_ca1_ca5_…`; `escala.spec.ts` ("015a CA-1 e 036 CA-1/CA-2"); `escala-036.spec.ts` (CA-1); e2e "036 CA-1, CA-2, CA-5 e CA-9".
- CA-2: `escala.spec.ts` ("036 CA-2: o balão da 012…" e "036 RN-7"); e2e "036 CA-1, CA-2, CA-5 e CA-9".
- CA-3: `EscalaComOSeedTest.d036_ca3_…`; `escala-036.spec.ts` (CA-3 e as funções RN-7/RN-8).
- CA-4: `escala-015b.spec.ts` ("RN-1 e 036 CA-4"); `escala.spec.ts` ("036 CA-4"); e2e (042 com as três pílulas).
- CA-5: `EscalaComOSeedTest.d036_ca1_ca5_…`; `RotuloNaEscalaTest`; `escala-015b.spec.ts` ("015b CA-2 e 036 CA-5"); `escala.spec.ts` ("036 CA-5"); e2e.
- CA-6: `escala-015b.spec.ts` ("015b CA-2 e 036 CA-6" e "015b CA-7 e 036 CA-6/CA-10"); e2e "015b CA-7".
- CA-7: `SolucaoSugeridaComOSeedTest.d036_ca7_…`; `RotuloNaEscalaTest.rn11_ca7_…`; `escala-036.spec.ts` (CA-7).
- CA-8: `EnvioDasAlteracoesComOSeedTest.d036_ca8_…` (3 e depois 4); `escala-015b.spec.ts` ("015b CA-1 e 036 CA-8"); `escala-015c.spec.ts` ("015c CA-1, CA-4 e CA-5 e 036 CA-8" e "036 RN-4/CA-8").
- CA-9: `escala-015b.spec.ts` ("036 CA-9"); `escala.spec.ts` ("036 CA-9"); e2e.
- CA-10: `escala-015b.spec.ts` ("015b CA-7 e 036 CA-6/CA-10"); e2e "036 CA-10" e "015a CA-5"; os testes de perfil e isolamento da 015a/b/c continuam passando.
- CA-11: `escala.spec.ts` ("015a CA-8 e 036 CA-11").
- CA-12: `escala-036.spec.ts` ("no celular (CA-12)"); e2e "036 CA-12" e `celular.spec.ts`.
- CA-13: comparação visual a fazer na revisão (ver Débitos).

**Verificação:** backend (`RotuloNaEscalaTest`, `EscalaComOSeedTest`, `EnvioDasAlteracoesComOSeedTest`, `SolucaoSugeridaComOSeedTest`, `EscalaApiTest`, `TrocasNaEscalaComOSeedTest`, `CalculoDosConflitosTest`) verde; frontend `npm run lint`, `npm test` (847 testes) e `npm run build` verdes. Ponta a ponta (`escala.spec.ts` e `celular.spec.ts`, portas próprias): tudo verde exceto a asserção "E · ida" da 053, corrigida para "E · volta" (a massa); a segunda rodada foi interrompida (o Docker parou) e não foi repetida.

**Débitos técnicos**
- CA-13: as capturas lado a lado (app × `Escala.dc.html`, 1440px, inicial e com a 012) não foram anexadas ao PR.
- `ultimoEnvio` continua na resposta do `GET /api/escala`, mas a tela não usa mais (a situação usa `enviadasHoje`).
- O encurtamento da 2ª linha do bloco estima a largura do texto em 11px por classe de caractere; com outra fonte, recalibrar `larguraDoTexto`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
