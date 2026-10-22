---
id: 045c
titulo: Deixar a Fadiga igual ao design novo, com o que pede ação no topo e as câmeras, o mapa e a velocidade num só player
status: em_revisao
prioridade: MVP
depende_de: [045]
telas: ["docs/design/atual/Fadiga.dc.html: lista (cabeçalho, resumo pela situação, 'Para tratar agora', descanso curto, 'Todos os eventos' por dia)", "docs/design/atual/Fadiga-freada.dc.html e Fadiga-cochilo.dc.html: detalhe de câmera e telemetria (frase em destaque, player, linha do tempo no gráfico, lateral)", "docs/design/atual/Fadiga-descanso.dc.html: detalhe do descanso curto (régua das 24 horas, 'Como resolver')", "docs/design/atual/Fadiga-celular.dc.html e Fadiga-celular-freada.dc.html: celular"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-21
---

# 045c — Deixar a Fadiga igual ao design novo, com o que pede ação no topo e as câmeras, o mapa e a velocidade num só player

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A Fadiga (045) funciona, mas o visual ficou genérico:
- **na lista**, os contadores são por tipo (cochilo 2, freada 3…) e não dizem o que precisa de ação; um cochilo grave ainda "Novo" tem o mesmo peso de uma freada já tratada;
- **no detalhe**, os painéis vêm empilhados (mapa, gráfico, câmeras) e a linha do tempo fica solta no fim da coluna, longe do que ela move.

Em 21/10/2026 a Isabela pediu um design melhor para a tela e aprovou o resultado no editor de design ("Gostei. Pode abrir a demanda"). As telas estão em `docs/design/atual/Fadiga*.dc.html` (ver `LEIA-ME.md`). Esta demanda leva esse design para o produto. As regras de negócio da 045 (tipos, gravidades, situações, descanso curto, API de integração, permissões e isolamento) **não mudam**.

## Objetivo
O tráfego e o diretor abrem Fadiga e veem primeiro o que precisa ser tratado, do mais grave para o mais leve; ao abrir um evento, leem a frase em destaque e assistem às câmeras, ao mapa e à velocidade num só player, comandado pelo próprio gráfico.

## Histórias
- Como tráfego, quero ver no topo só os eventos novos, do mais grave para o mais leve, para saber para quem ligar primeiro.
- Como diretor, quero arrastar o gráfico de velocidade e ver as câmeras e o mapa acompanharem, para entender a freada em segundos.
- Como tráfego, quero ver os outros sinais do mesmo motorista e ir para o próximo evento a tratar sem voltar à lista.

## Regras de negócio

**Lista (substitui a RN-6 da 045 no que for visual)**
- **RN-1 Cabeçalho.** Subtítulo "Operação · Fadiga", título "Sinais de cansaço e direção arriscada" (28 px, 600) e, à direita, o seletor de período em segmentos (Hoje, 7 dias, 30 dias; ativo grafite, texto branco). O período continua no endereço (`?periodo=7`). _(fonte: design `Fadiga.dc.html`; 045 RN-6)_
- **RN-2 Resumo pela situação.** Os contadores por tipo saem. No lugar, quatro cartões, nesta ordem, no estilo dos cartões de Alertas (033a):

  | Cartão | Conta | Texto de apoio |
  |---|---|---|
  | Para tratar | eventos Novo | "N graves entre eles", "1 grave entre eles" ou "Nenhum grave" |
  | Em análise | Em análise | "Alguém já está olhando" |
  | Tratados | Tratado e Falso alarme | "Com tratativa ou falso alarme" |
  | Descanso curto | descansos curtos | "Resolve-se trocando o motorista na escala" |

  Clicar num cartão filtra "Todos os eventos" pela situação e clicar de novo tira o filtro; o filtro vai para o endereço (`&situacao=novo`) e aparece como um chip grafite com "×" ao lado do título da seção. _(fonte: design; decisão da Isabela em 21/10/2026)_
- **RN-3 "Para tratar agora".** Cartão com os eventos **Novo** de câmera e telemetria, ordenados por gravidade (grave, média, leve) e, na mesma gravidade, do mais recente para o mais antigo. Cada linha tem:
  - o ícone do tipo num quadrado na cor clara da gravidade;
  - "Tipo · Motorista" e o selo da gravidade;
  - a **frase curta** (RN-6);
  - "Hoje, 04:31 · ônibus 1014 · volta 001 · local";
  - à direita, num bloco de largura fixa, "Ver vídeo" (ou "Ver vídeo e mapa" na freada), de contorno, e **"Tratar"**, vermelho. Os dois abrem o detalhe.

  Sem nenhum novo: "Nada novo para tratar no período.", com o visto verde. _(fonte: design; padrão de botões do revamp)_
- **RN-4 Agrupar na mesma viagem.** Novos do **mesmo motorista na mesma viagem** viram uma linha só, a do mais grave (empate: o mais recente). Os outros aparecem nela numa faixa amarela: "É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36." Com três ou mais, os tipos vão separados por vírgula, na ordem da hora. Em "Todos os eventos" cada evento continua na sua linha. _(fonte: design; [HIPÓTESE] no texto com três ou mais)_
- **RN-5 Descanso curto na lista.** Cada descanso curto do período vira um cartão próprio, abaixo de "Para tratar agora": ícone de relógio, "Descanso curto · Motorista", selo "Na escala de hoje" (ou "Na escala de dd/mm" em outro dia), a frase curta e "Não tem tratativa: troque o motorista da volta 037 na Escala do dia." Botões: "Ver as viagens" (contorno, abre o detalhe) e **"Abrir a escala"** (vermelho, abre a Escala do dia daquela data). _(fonte: design; 045 RN-4)_
- **RN-6 Frase curta.** A lista passa a trazer, em cada item, uma frase curta montada no servidor:
  - cochilo: "Olhos fechados por 2,4 segundos a 61 km/h."
  - celular: "Celular na mão por 6,0 segundos a 44 km/h."
  - bocejo: "Bocejos repetidos em 4,0 segundos a 64 km/h."
  - freada: "O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g)."
  - descanso: "Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00."

  Sem velocidade ou duração, a parte que falta sai da frase ("Olhos fechados por 2,4 segundos."). _(fonte: 045 RN-8, encurtada)_
- **RN-7 "Todos os eventos".** Cartão com o título, "N eventos" e, à direita, os chips de tipo com a quantidade ("Todos 8", "Cochilo 2"…), que filtram como hoje (`&tipo=freada`). A lista vem **agrupada por dia** ("Hoje · terça, 06/10", "Ontem · segunda, 05/10", "Sábado, 03/10") e cada linha tem as colunas Hora, Evento (ícone, tipo e local), Motorista, Ônibus · viagem, Gravidade, Evidência (ícones com nome acessível) e Situação, mais a seta. Linhas Tratado e Falso alarme ficam com o texto e o ícone em cinza. A linha inteira é um link para o detalhe. Abaixo de 1.000 px de largura a tabela rola de lado dentro do cartão. O rodapé da 045 continua embaixo. _(fonte: design)_
- **RN-8 Selos.** Gravidade na cor clara da severidade de Alertas: Grave (vermelho), Média (laranja), Leve (amarelo). Situação: Novo grafite com texto branco, Em análise azul, Tratado verde, Falso alarme cinza, Na escala azul-acinzentado (`--mv-ausencia-*`). Cores novas viram tokens em `styles.scss`. _(fonte: design)_

**Detalhe de câmera e telemetria (substitui a RN-7 da 045 no que for visual)**
- **RN-9 Topo.** "‹ Todos os eventos" à esquerda e, à direita, **"Próximo para tratar: <tipo> de <primeiro nome>"** (contorno), que abre o próximo da ordem da RN-3 (o seguinte ao atual; se o atual não for novo, o primeiro). Sem outro novo no período de 7 dias, o botão não aparece. Embaixo, o ícone do tipo (56 px), a linha "Fadiga · Câmera da cabine" ou "Fadiga · Telemetria do ônibus", o título "Tipo · Motorista" e os selos de gravidade e situação. _(fonte: design)_
- **RN-10 "O que houve" em destaque.** Cartão com o rótulo "O que houve" e a frase da 045 RN-8 em 24 px, com os números em negrito (velocidades, segundos e g; o g e os olhos fechados em vermelho). As frases extras da 045 RN-8 ("É o 2º alerta…", "descansou só…") vão numa faixa amarela embaixo. À direita:
  - **freada:** "Onde 0,70 g fica", uma régua de 0 a 1,0 g dividida em Leve, Média e "Grave a partir de 0,60 g", com um marcador no valor (acima de 1,0 g, o marcador fica no fim);
  - **cochilo:** "De olhos fechados, o ônibus andou **41 metros**" e "2,4 s a 61 km/h. Cochilo é sempre grave." Metros = velocidade ÷ 3,6 × duração, arredondado;
  - **celular e bocejo:** nada à direita; a frase ocupa a largura.

  Embaixo, numa grade: Quando ("Ontem, 22:52:40"), Ônibus (link para a ficha), Viagem ("Volta 046 · linha 101 B"), Local e Velocidade ("58 → 6 km/h" na freada). _(fonte: design; 045 RN-1 nos cortes de g)_
- **RN-11 Player.** Um cartão só, com a parte de cima escura:
  - **freada:** câmera frontal grande à esquerda (2/3) e, à direita, a câmera da cabine em cima e o mapa embaixo, preenchendo a altura;
  - **cochilo, celular e bocejo:** câmera da cabine grande à esquerda e, à direita, o quadro **"Nesta viagem · volta 047"** com os eventos de câmera e telemetria do mesmo motorista na mesma viagem, em linha do tempo vertical (hora, tipo, gravidade; o atual marcado "este evento"), e embaixo "Cochilo vem só da câmera da cabine: este evento não tem mapa nem câmera frontal." (com o nome do tipo).

  Cada vídeo leva a hora do trecho sobreposta e o selo "Vídeo de exemplo" quando for da massa (045 RN-9). Na freada, durante a faixa do evento aparece a etiqueta vermelha "Freada" no canto do vídeo frontal. _(fonte: design)_
- **RN-12 A linha do tempo é o gráfico.** Embaixo do player:
  - uma linha com Reproduzir/Pausar (redondo, grafite, 44 px), a hora do trecho e "00:07,0 de 00:20,0", a velocidade naquele instante e o botão de contorno **"Ir para a freada"** ("Ir para o cochilo"…), que leva a agulha a 0,5 s antes do início do evento;
  - o **gráfico de velocidade** com a faixa do evento em vermelho claro e o rótulo ("Freada · 2,1 s", "Olhos fechados · 2,4 s"), área clara sob a linha, a agulha com a alça embaixo;
  - **arrastar ou clicar no gráfico** move a agulha, os vídeos e o ponto no mapa (o controle é um `input type="range"` sobre o gráfico, com `aria-valuetext`, e responde às setas do teclado);
  - a dica embaixo: "Arraste no gráfico: as duas câmeras e o ponto no mapa andam juntos." (com uma câmera: "Arraste no gráfico para mover o vídeo.").

  O detalhe continua abrindo 3 segundos antes do evento (045 RN-7). O mapa pinta de azul o trecho já percorrido e de vermelho o trecho do evento. _(fonte: design)_
- **RN-13 Vídeo de exemplo.** O desenho da massa ganha os dois detalhes do design: na frontal, o veículo à frente que se aproxima até a freada; na cabine, a caixa em volta do rosto, verde com "Rosto detectado" e vermelha com "Olhos fechados" (cochilo) ou "Celular" (celular) durante a faixa do evento. O resto do desenho atual continua. _(fonte: design)_
- **RN-14 Lateral.** Coluna de 340 a 400 px, que alinha topo e base com o player (o Histórico cresce para fechar a base):
  - **Tratativa:** o texto registrado (se houver) num bloco cinza, o rótulo "O que foi feito com o motorista" (ou "Motivo para reabrir"), o campo e os botões: **"Marcar como tratado"** vermelho na largura toda e, embaixo, lado a lado, "Colocar em análise" (só em Novo) e "Falso alarme", de contorno; em Tratado e Falso alarme, só "Voltar para análise". As regras e mensagens da 045 RN-3 e CA-4 continuam. O administrativo vê a tratativa e o histórico, sem campo nem botões;
  - **Histórico:** do mais novo para o mais antigo, com uma bolinha na cor da situação de destino, "Novo → Tratado" em negrito, "data · autor" e o texto entre aspas. A primeira entrada é "Evento registrado", com o autor "Telemetria do ônibus 1001" ou "Câmera da cabine do 1002";
  - **"Outros sinais de <primeiro nome>":** até 3 outros eventos e descansos curtos do mesmo motorista nos últimos 7 dias, do mais recente para o mais antigo, cada um com ícone, "Tipo · Situação" (ou "Tipo hoje" no descanso) e a hora e a viagem; abre o detalhe. Sem nenhum, o cartão não aparece. _(fonte: design)_

**Detalhe do descanso curto**
- **RN-15 Descanso.** Mesmo topo (sem "Próximo para tratar"), com "Fadiga · Calculado pela escala" e os selos "Média" e "Na escala de hoje". Depois:
  - **"O que houve"** com a frase da 045 RN-8 e, à direita, **"Faltou 1:10 de descanso"**, com duas barras numa escala de 0 a 12 horas: "Descansou 9:50" (laranja) e "Mínimo 11:00" (tracejada). A grade embaixo traz Quando ("Hoje, saída às 18:05"), Viagem afetada, Janela olhada ("Ontem 18:05 → hoje 18:05") e Regra ("11:00 em 24 horas", com o mínimo da empresa);
  - **"As 24 horas antes da volta 037"**: a régua de horas da 045, com marcas a cada 2 horas, as viagens em grafite-azulado, o maior descanso em laranja claro com contorno e a etiqueta "9:50 de descanso · faltou 1:10", "Ontem" e "Hoje" marcados na meia-noite, e o fim da régua em vermelho com a hora da saída. Embaixo, a lista das viagens da régua (dia, "Volta 046 · linha 101 B", turno ou tipo, horário), com a linha do maior descanso destacada em laranja e a viagem afetada em vermelho;
  - **lateral:** "Como resolver" ("O descanso curto não tem tratativa. Troque o motorista da volta 037 na escala do dia: o alerta sai da lista quando outro motorista assume.") com o botão vermelho **"Abrir a escala do dia"**; "Como o Movia calcula", com as quatro regras da 045 RN-4 em linguagem simples; e "Outros sinais de <primeiro nome>" (RN-14). _(fonte: design; 045 RN-4)_

**Celular**
- **RN-16** Abaixo de 768 px:
  - **lista:** período em três segmentos na largura toda, resumo em grade 2 × 2 (sem filtro ao tocar), "Para tratar agora" e descanso em cartões com os dois botões lado a lado (44 px), "Todos os eventos" com os chips rolando de lado e linhas compactas (ícone, tipo, "hora · motorista", selo da situação);
  - **detalhe:** tudo numa coluna, nesta ordem: topo, "O que houve", player (vídeo grande em cima, os outros dois lado a lado), gráfico, Tratativa, Histórico e Outros sinais. Botões com no mínimo 44 px. _(fonte: design `Fadiga-celular*.dc.html`)_

**Nada muda em**
- **RN-17** Tipos, gravidades, situações e suas transições, permissões (045 RN-5 e CA-7), isolamento (CA-8), API de integração (RN-10 a RN-12 da 045), cálculo do descanso e o endereço do vídeo do fornecedor. A única mudança no servidor é a frase curta (RN-6) na lista.

## Critérios de aceite
Massa local, como na 045: D = dia da massa, relógio às 06:40; os eventos da tabela "Dados de teste" da 045.
- **CA-1** (resumo) Dado o diretor, Quando abre Fadiga em 7 dias, Então os cartões mostram Para tratar 4 ("2 graves entre eles"), Em análise 1, Tratados 2 e Descanso curto 1. Quando clica em "Tratados", Então "Todos os eventos" mostra só a freada de Sabrina e o cochilo de Caio, o endereço ganha `situacao=tratado` e o chip "Só tratados" aparece; clicar no chip volta a lista inteira.
- **CA-2** (para tratar) Em 7 dias, "Para tratar agora" tem 3 linhas, nesta ordem: freada grave de Paulo Barbosa (22:52), cochilo grave de Reginaldo Tavares (22:41) e freada leve de Robson Bittencourt (04:31). A linha de Reginaldo traz "Olhos fechados por 2,4 segundos a 61 km/h." e "É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36." A de Paulo traz "O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g)." Em Hoje, só a de Robson.
- **CA-3** (descanso na lista) Aparece o cartão "Descanso curto · Paulo Barbosa" com "Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00." e o botão "Abrir a escala", que leva à Escala do dia.
- **CA-4** (todos) Em 7 dias, "Todos os eventos" tem 8 linhas em três dias (Hoje, Ontem e o dia D−3), com os chips "Todos 8", "Cochilo 2", "Celular 1", "Bocejo 1", "Freada 3", "Descanso 1". O chip "Freada" deixa 3 linhas e põe `tipo=freada` no endereço.
- **CA-5** (freada) Quando abre a freada de Paulo, Então: a frase está em destaque com "0,70 g" em vermelho; a régua de g tem o marcador em 70%; o player tem câmera frontal, câmera da cabine e mapa com o selo "Vídeo de exemplo"; a agulha abre em 7,0 s; "Ir para a freada" leva a 9,5 s; mover o controle do gráfico para 11 s mostra "Freada" no vídeo frontal, muda a velocidade exibida e move o ponto no mapa. "Próximo para tratar: cochilo de Reginaldo" abre o cochilo. "Outros sinais de Paulo" mostra o descanso curto de hoje.
- **CA-6** (cochilo) Quando abre o cochilo de Reginaldo, Então: aparece "De olhos fechados, o ônibus andou 41 metros"; não há mapa nem câmera frontal; o quadro "Nesta viagem · volta 047" lista os bocejos (22:36) e o cochilo (22:41, "este evento"); dentro da faixa do evento a caixa do rosto fica vermelha com "Olhos fechados".
- **CA-7** (tratativa) Dado o tráfego no cochilo, Quando clica em "Marcar como tratado" sem texto, Então aparece "Escreva o que foi feito com o motorista." e o campo fica marcado como inválido. Com texto, o selo vira Tratado, o histórico ganha "Novo → Tratado" com o autor e o texto, e só sobra "Voltar para análise". Dado o administrativo, Então não há campo nem botões.
- **CA-8** (descanso) O detalhe do descanso de Paulo mostra "Faltou 1:10 de descanso", a régua de ontem 18:05 a hoje 18:05 com o intervalo das 07:50 às 17:40 destacado, a lista das viagens da régua e o botão "Abrir a escala do dia". Não há tratativa nem "Próximo para tratar".
- **CA-9** (celular) Em 390 px de largura, a lista e o detalhe da freada não rolam de lado (fora a tabela dentro do seu cartão e os chips), os botões têm ao menos 44 px e a ordem do detalhe é a da RN-16.
- **CA-10** (acessibilidade) O controle da linha do tempo tem nome ("Momento do trecho") e `aria-valuetext`, anda com as setas do teclado; os ícones de evidência têm nome; o botão de reproduzir troca o nome entre "Reproduzir" e "Pausar"; os textos cinza passam 4,5:1 no fundo branco.
- **CA-11** (sem regressão) Os testes da 045 de permissão (manutenção sem acesso), isolamento, integração e cálculo continuam verdes; os specs da tela e o ponta a ponta `e2e/fadiga.spec.ts` são atualizados para a nova estrutura.

## Dados de teste
Os da 045 (`scripts/gerar_seed_fadiga.py` e o descanso de Paulo Barbosa), sem mudança na massa.

## Fora do escopo
- O número de novos ao lado de "Fadiga" no menu (o design mostra "4") e o alerta no Início e em Alertas: **045b**.
- O menu lateral com Operação aberta em subitens, como aparece no design: é da casca (038), não desta tela.
- Excesso de velocidade e outros tipos novos; tela das chaves de integração e dos limites (045b).
- Trocar o motorista direto do detalhe do descanso: o botão leva à Escala do dia, onde a troca já existe.

## Perguntas em aberto
- [ ] (bloqueante? não) Com três ou mais alertas na mesma viagem, a faixa amarela lista todos os tipos ou só conta ("É o 3º alerta dele nesta viagem")? **Decisão provisória:** lista os tipos na ordem da hora (RN-4).
- [ ] (bloqueante? não) "Outros sinais" olha 7 dias ou o período escolhido na lista? **Decisão provisória:** sempre 7 dias, para o detalhe não depender de onde se veio.

## Notas do analista
- **Divergências do design para o produto, decididas aqui:**
  - a lateral do design da freada tem a frase "Antes da volta 046 de ontem ele descansou 12:55"; ela **não entra**, porque a 045 (CA-2) só mostra o descanso quando é curto, e a API não traz esse valor;
  - na régua do descanso, o design tem marcadores ("[Viagem da manhã]", "[saída]") onde o protótipo não sabia as viagens; no produto vêm as viagens reais da régua (`DescansoDaFadiga.viagens`);
  - o cabeçalho do design mostra usuários e o menu da casca só para compor a tela.
- **Servidor:** só o campo `resumo` no item da lista (`ServicoDeEventos.Item` e `ItemDaFadiga`), montado com os mesmos dados da frase do detalhe. Sem migração. "Próximo para tratar", "Outros sinais" e "Nesta viagem" saem da lista de 7 dias que o detalhe busca junto (`GET /api/fadiga/eventos?periodo=7`), sem endpoint novo.
- **Tamanho:** cerca de 3 dias, quase tudo no frontend (`frontend/src/app/fadiga/`). Se apertar, o corte natural é a RN-13 (os dois detalhes novos do vídeo de exemplo), que pode virar `045d`.
- O padrão segue o revamp: botões com canto de 10 px, vermelho resolve e contorno navega, colunas alinhadas no topo e na base (Alertas 033a, Início).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Servidor:** o campo `resumo` no item da lista (`ServicoDeEventos.resumo` e `CalculoDoDescanso.resumo`), com velocidade, duração e g lidos na mesma consulta da lista. Sem migração.
- **Frontend (`frontend/src/app/fadiga/`):**
  - `fadiga-api.ts`: as contas da tela nova (`paraTratar`, `textoDosOutros`, `rotuloDoDia`, `pedacosDaFrase`, `metrosNoEvento`, `posicaoNaReguaDeG`, `areaDoGrafico`) e o gráfico de 800 × 200;
  - lista, detalhe do evento e detalhe do descanso reescritos no padrão do design; o detalhe pede também a lista de 7 dias;
  - `mapa-do-trecho.ts`: o trecho do evento em vermelho e o já percorrido em azul;
  - `icone-da-evidencia.ts` novo; `video-de-exemplo.ts` com "Rosto detectado", "Olhos fechados" e "Celular" na caixa.

## Notas do dev
Branch: `demanda/045c-fadiga-fiel-ao-design`.

- **Como testar manualmente:** entre como `diretor.lessa@exemplo.com.br`, abra Operação → Fadiga e escolha 7 dias. Clique nos cartões do resumo e nos chips; abra a freada do Paulo por "Tratar", arraste o gráfico e use "Ir para a freada" e "Próximo para tratar".
- **Decisões:**
  - a lista de todos os eventos é uma lista de links por dia, com o cabeçalho das colunas só visual, para cada linha ser um link de verdade (teclado e leitor de tela);
  - o controle da linha do tempo é um `input type="range"` transparente sobre a área do gráfico, com o contorno de foco no gráfico;
  - "Abrir a escala" leva a `/escala`, que abre no dia de hoje: a Escala ainda não recebe a data pelo endereço;
  - no celular, a câmera da cabine e o mapa ficam um embaixo do outro, e não lado a lado como no design: lado a lado, a atribuição do OpenStreetMap (obrigatória) cobria quase todo o mapa;
  - o selo "Vídeo de exemplo" fica no canto de baixo à esquerda, porque o canto de cima já tem a hora e a velocidade desenhadas no vídeo.
- **Testes:** `FadigaComOSeedTest` confere a frase curta de quatro itens da massa; `fadiga.spec.ts` foi reescrito (14 specs); o ponta a ponta `e2e/fadiga.spec.ts` cobre a lista, a freada no player e o descanso.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
