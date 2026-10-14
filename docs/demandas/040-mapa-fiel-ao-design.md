---
id: 040
titulo: Deixar o Mapa igual ao design atual — onde está cada ônibus
status: concluida
prioridade: MVP
depende_de: [025, 024, 011a, 016b, 005]
telas: ["docs/design/atual/Mapa.html (tela inteira, inclusive o script do fim)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: próxima livre na main no momento do PR (local da garagem)
criada_em: 2026-10-10
---

# 040 — Deixar o Mapa igual ao design atual: onde está cada ônibus

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 025 fez o Mapa a partir do PROMPT-DESIGN e de exportações antigas: as 12 linhas desenhadas o tempo todo, filtro por Cliente e Linha e só os 4 veículos em viagem. O design atual (`docs/design/atual/Mapa.html`, ADR-011) responde a outra pergunta, **"Onde está cada ônibus"**: a frota inteira, cada ônibus com uma situação, uma lista lateral com busca, os ônibus parados agrupados por local e um painel do ônibus com o trajeto, o motorista e as próximas viagens. A rodada de polimento (PR #37) mexeu na aparência, mas não na estrutura.

Esta demanda leva a tela ao design. A posição estimada da 025 (RN-3, ADR-013) e as permissões (025, RN-5) não mudam.

### O que existe hoje e o que muda

| Design | Hoje (025) | Com a 040 |
|---|---|---|
| Título "Onde está cada ônibus" com "Ao vivo · 06:40" e "dados de exemplo" | "Linhas, pontos e veículos em viagem" e o aviso no canto do mapa | título do design; no lugar de "Ao vivo" e "dados de exemplo", "Posição estimada às 06:40 — sem rastreador" (RN-10) |
| Chips por situação: "18 ônibus", "4 em viagem", "6 aguardando no destino"… | chips Cliente e Linha | chips por situação, que filtram a lista e o mapa |
| Lista lateral com busca, agrupada por situação | "Em viagem agora (4)" | lista da frota inteira, com busca por prefixo, placa, linha ou motorista |
| Todos os ônibus no mapa, agrupados por local quando parados | só os 4 em viagem; 12 linhas e 50 pontos sempre desenhados | todos os ônibus; as linhas só aparecem no trajeto do ônibus aberto, em "Trajetos em andamento" ou com `?linha=` |
| Painel flutuante do ônibus (trajeto, motorista, itinerário, próximas viagens) e painel do local | painel simples do veículo em viagem | painéis do design |
| Botões "Trajetos em andamento" e "Ver toda a frota"; zoom embaixo à esquerda; fundo em tons de cinza | não existem | como no design |

## Objetivo
O tráfego abre o Mapa e vê, num relance, onde está cada ônibus da frota: em viagem, aguardando no cliente, na garagem, na oficina ou parado por documento. Com um clique, vê o que ele está fazendo e o que vem depois.

## Histórias
- Como tráfego, quero ver onde está cada um dos 18 ônibus agora, para saber quem posso mandar quando um quebra.
- Como diretor, quero abrir um ônibus no mapa e ver o motorista, a chegada estimada e as próximas viagens, sem abrir três telas.
- Como tráfego, quero achar um ônibus pelo prefixo, pela placa ou pelo motorista, para responder rápido ao telefone.

## Regras de negócio
- **RN-1** **Situação de cada ônibus ativo**, calculada na leitura, na primeira que valer desta ordem [HIPÓTESE na ordem e nas regras de "aguardando" e "garagem"]:
  1. **Em viagem**: tem viagem de hoje com status "Em andamento" (025, RN-2; na viagem com trechos, o veículo do último trecho);
  2. **Parado por documento**: parado pela 011a;
  3. **Na oficina**: "na oficina" pela 024 (RN-3) ou pelo aviso que impede rodar (016b, RN-13);
  4. **Aguardando no destino**: a última viagem de hoje dele está concluída (como veículo do último trecho, se houver trechos) e nenhuma está em andamento;
  5. **Na garagem**: os demais.

  _(fonte: design, `ST` e `ORDER`; 025; 024; 011a; 016b)_
- **RN-2** **Onde cada ônibus aparece no mapa** [HIPÓTESE]:
  - em viagem: a posição estimada da 025 (RN-3), sem mudança;
  - aguardando no destino: o último ponto do sentido da última viagem concluída. Na ida, é a portaria do cliente. Na volta, é o primeiro ponto da linha;
  - na garagem, na oficina e parado por documento: o local da garagem da empresa (RN-3). Sem garagem cadastrada, o ônibus fica só na lista, e o mapa mostra "Local da garagem não cadastrado" [HIPÓTESE].

  _(fonte: design, `SITES` e `build()`; o design põe oficina e documento na garagem)_
- **RN-3** **Local da garagem (dado novo):** cada empresa pode ter um local da garagem, com nome, descrição, latitude e longitude. Migração na próxima versão livre, com `empresa_id` e RLS forçado. A tabela da 035 ou uma tabela própria fica a critério do dev. Seed da IML: "Garagem Irmãos Lessa", "Contagem · pátio e oficina própria", latitude −19,9300 e longitude −44,0700 (fictícias, do design). A tela para cadastrar ou editar a garagem fica fora (ver "Fora do escopo"). _(fonte: design, `SITES.garagem`)_
- **RN-4** **Chips** no alto, à direita do título:
  - "**18** ônibus" (todos) e um chip por situação com a bolinha da cor e o número: "**4** em viagem", "**6** aguardando no destino", "**5** na garagem", "**2** na oficina", "**1** parado por documento";
  - situação sem nenhum ônibus some, menos "em viagem", que aparece mesmo com 0;
  - um chip marcado por vez, com contorno escuro; clicar filtra a lista e o mapa e ajusta o mapa aos ônibus filtrados.

  Cores: em viagem azul (#2f6fd6), aguardando verde (#2a9d4f), garagem cinza (#6b6966), oficina laranja (#e0702a), documento no vermelho da marca (#E11D2E). _(fonte: design, `drawChips`)_
- **RN-5** **Lista lateral** (316 px):
  - busca "Prefixo, placa, linha ou motorista", que filtra enquanto digita, sem diferenciar maiúsculas, minúsculas e acentos. Procura no prefixo, na placa, no código da linha, no motorista da viagem atual ou da próxima e no cliente;
  - grupos na ordem da RN-1, com o título em maiúsculas e a contagem à direita ("EM VIAGEM 4");
  - cada linha tem a bolinha da cor, o prefixo em negrito com "placa · tipo" em cinza e o resumo:
    - em viagem: "Linha 101 · volta · chega 07:23";
    - aguardando: "<nome do local> · desde HH:MM", com a chegada real da última viagem;
    - na oficina: "OS-0241 · desde 05:40" ou, sem OS, "Aviso: <categoria> · desde HH:MM". Desde outro dia: "desde ontem, 08:00" ou "desde DD/MM";
    - parado por documento: "<documento> vencida" ("Licença de fretamento vencida");
    - na garagem: "Sai 07:05 · linha 401", com a próxima viagem de hoje, ou "Reserva livre";
  - linha marcada em fundo escuro; ao abrir um ônibus pelo mapa, a lista rola até ele;
  - sem resultado: "Nenhum ônibus com esse filtro." e o botão "Limpar busca e filtro".

  _(fonte: design, `drawList` e `summary`; textos da oficina sem OS e do documento: [HIPÓTESE])_
- **RN-6** **Marcadores e agrupamento:**
  - marcador do ônibus é uma pílula branca com o prefixo, o anel da cor da situação e um círculo com seta (em viagem, apontando para o próximo ponto, com pulso) ou com um ponto (parado). Selecionado, a pílula fica escura;
  - abaixo do zoom 14, os ônibus parados no mesmo local viram uma pílula só, com o número, o nome do local (cortado com reticências se for longo) e as bolinhas das situações. Pílulas que se encostam na tela (84 × 38 px) se juntam numa bolha só com o número. Clicar na pílula de um local abre o painel do local; clicar na bolha aproxima o mapa até separar;
  - a partir do zoom 14, os ônibus do mesmo local se espalham em grade ao redor do ponto;
  - ao abrir, o mapa se ajusta a todos os ônibus.

  _(fonte: design, `drawMarkers`, `CLUSTER_Z = 14`)_
- **RN-7** **Controles do mapa:**
  - no alto, à esquerda, "Trajetos em andamento", um interruptor que desenha o trajeto tracejado de todos os ônibus em viagem (desligado ao abrir), e "Ver toda a frota", que ajusta o mapa aos ônibus visíveis;
  - zoom embaixo, à esquerda; atribuição "© OpenStreetMap contributors";
  - fundo em tons de cinza (o filtro do design nos tiles);
  - clicar no mapa vazio ou apertar Esc fecha o painel.

  _(fonte: design)_
- **RN-8** **Painel do ônibus** (flutuante à direita, 408 px, cantos de 20 px, com os botões no rodapé):
  - **topo:** "ÔNIBUS · LINHA 101" (ou "MICRO", "VAN"; sem linha hoje, "· RESERVA"), o prefixo grande com a placa num selo contornado, a ficha em uma linha ("modelo · carroceria · ano · N lugares · com ar/sem ar · acessível", do cadastro da 005) e o selo da situação;
  - **em viagem:**
    - cartão com o nome da linha no sentido (na volta, o nome invertido nos dois lados do "→"), "<cliente> · volta do turno C", "Previsão de chegada 07:23 em 43 min", a barra do percentual, "Saiu 06:08" e "43% do trajeto";
    - três quadros: "Viagem 010" (link para a viagem, como na 025), "Faltam ~N km" (soma das distâncias em linha reta até o fim, sem fator de correção) e "Posição: estimada". Velocidade e "GPS há N s" do design não entram (não há rastreador);
    - "OPERADOR": iniciais, nome, "Motorista · (31) 90000-1009" e os botões "Ligar" (`tel:`) e "Mandar no WhatsApp" (link do WhatsApp com o número). Sem telefone, os botões somem;
    - "ITINERÁRIO · PRÓXIMO PONTO ÀS 06:53": os pontos do sentido com a hora estimada de passagem (025, RN-3), os já passados em cinza e a marca "1001 está aqui" antes do próximo ponto;
  - **aguardando no destino:** cartão com o nome do local, o cliente e "Parado desde 05:50. Chegou da linha 301 (ida das 05:10)." Se ele cobriu a viagem no lugar de outro (trechos), o texto é "Cobriu a linha 302 no lugar do 1009", com "— chegou com 41 min de atraso" quando o atraso passa da tolerância. Depois vem "OPERADOR", com "Motorista · aguardando";
  - **na garagem:** cartão com o nome e a descrição da garagem e "Próxima saída 07:05 em 25 min" ou "Pronto para rodar, sem viagem marcada.". Com próxima saída, "MOTORISTA DA PRÓXIMA SAÍDA";
  - **na oficina:** cartão laranja "Na oficina desde 05:40", a descrição da OS (024) com o link "OS-0241", ou o aviso (016b) com "Ver o aviso", e o local;
  - **parado por documento:** cartão vermelho "Parado na garagem", "Licença de fretamento vencida desde 30/09/2026. Não pode entrar na escala até renovar." e o local;
  - **"PRÓXIMAS VIAGENS DE HOJE"**, até 4: hora em negrito, "Linha 302 · ida · turno 2º" e, embaixo, o nome da linha no sentido e o motorista. Na oficina ou parado com viagem marcada, vem antes o aviso vermelho "Estas viagens ainda estão com o 1009. Escolha um reserva na Escala." (link para `/escala`). Ônibus livre sem viagem: "Nenhuma viagem marcada hoje. Pode cobrir qualquer linha que precise de um reserva.". Na oficina ou parado sem viagem, a seção não aparece;
  - **rodapé:** "Abrir ficha do ônibus" (escuro) e "Ver na escala".

  _(fonte: design, `busPanel` e `tripsBlock`; "Faltam" e "Posição: estimada": [HIPÓTESE], no lugar dos dados de rastreador)_
- **RN-9** **Painel do local:** "LOCAL", o nome grande, a descrição (garagem) ou o cliente (portaria e ponto), e "N ônibus aqui agora" com um botão por ônibus (bolinha, prefixo, "placa · tipo", "<situação> · <resumo>" e seta) que abre o painel dele. _(fonte: design, `sitePanel`)_
- **RN-10** **Posição estimada, à vista.** No lugar do "Ao vivo · 06:40" e de "dados de exemplo", o cabeçalho mostra a bolinha verde parada e "Posição estimada às 06:40 — sem rastreador". O aviso do canto do mapa da 025 sai, para o texto aparecer uma vez só. Nada na tela diz "ao vivo". _(fonte: ADR-013; 025 RN-4; brief: "dados de exemplo" não entra)_
- **RN-11** **Endereços:**
  - `/mapa?onibus=1009` abre o painel do 1009. É o `#onibus-1009` do design, no padrão de endereço do produto;
  - `/mapa?linha=101`, usado por "Ver no mapa" na ficha da linha e no painel da viagem (025), continua valendo. Desenha a linha 101 (traço e pontos, com a dica "N min antes da chegada" da 025), ajusta o mapa a ela e mostra o chip "Linha: 101 ×" junto dos controles do mapa, que apaga a linha ao ser fechado;
  - filtro de situação e busca não vão para o endereço [HIPÓTESE].

  _(fonte: design; 025 CA-3)_
- **RN-12** **Celular e telas estreitas**, pelas regras do próprio design: até 1100 px, a lista tem 260 px e "Ver toda a frota" vira só o ícone; até 860 px, a lista some e o painel ocupa a largura do mapa menos 32 px. A casca de celular é a da 004. _(fonte: design, `@media`)_
- **RN-13** **Perfis**, sem mudança (025, RN-5): `administrador`, `diretor`, `administrativo` e `trafego` veem; `manutencao`, `motorista` e `cliente` recebem 403, e a manutenção não vê o item no menu. O telefone do motorista aparece completo para esses perfis, como na ficha do motorista (013a, P-2). _(fonte: 025; 013a)_
- **RN-14** **Estilo:** cores, cantos, sombras e tamanhos do design (título com 26 px, cartão do mapa com cantos de 20 px, pílulas com 999 px), com Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar da Manrope e dos vermelhos do design. _(fonte: ADR-011)_

## Critérios de aceite
Dados: seed local da IML (com 024, 011a e 016c), relógio 06/10/2026 às 06:40 (`America/Sao_Paulo`), como na 025.

- **CA-1** (frota e chips) Dado `diretor.lessa@exemplo.com.br`, Quando abre "Mapa", Então:
  - vê "Onde está cada ônibus", "Posição estimada às 06:40 — sem rastreador" e os chips "18 ônibus", "4 em viagem", "6 aguardando no destino", "5 na garagem", "2 na oficina" e "1 parado por documento";
  - a lista mostra os grupos nesta ordem: Em viagem (1001, 1002, 1003, 1017), Aguardando no destino (1004, 1005, 1006, 1007, 1013, 1014), Na garagem (1008, 1010, 1012, 1016, 1018), Na oficina (1009, 1015) e Parado por documento (1011);
  - não aparecem "Ao vivo", "dados de exemplo" nem as 12 linhas desenhadas.
- **CA-2** (resumos da lista) Então a lista mostra:
  - 1001: "Linha 101 · volta · chega 07:23";
  - 1014: "Portaria — Laticínios Vertente · desde 04:50";
  - 1004: "Rodoviária de Itabirito · desde HH:MM", com a chegada real da volta das 06:05;
  - 1009: "OS-0241 · desde 05:40";
  - 1015: "OS-0238 · desde ontem, 08:00";
  - 1011: "Licença de fretamento vencida";
  - 1012: "Sai 07:05 · linha 401";
  - 1016: "Sai 07:25 · linha 402";
  - 1008, 1010 e 1018: "Reserva livre".
- **CA-3** (filtro e busca) Quando clica em "2 na oficina", Então a lista e o mapa só têm o 1009 e o 1015, o chip fica com contorno, e o mapa se ajusta a eles. Quando volta a "18 ônibus" e digita "thiago", Então só o 1012 aparece (próxima viagem com Thiago Santos). Digitando "QDQ", Então aparece o 1009 pela placa. Digitando "zzz", Então aparece "Nenhum ônibus com esse filtro." com "Limpar busca e filtro", que limpa os dois.
- **CA-4** (posições) Dado a resposta de `/api/mapa`, Então:
  - os 4 em viagem estão nas posições da 025 (CA-2 da 025: 1001 em (−20,126; −43,900), com tolerância de 0,001);
  - 1005, 1006 e 1007 estão nas coordenadas da "Portaria — Metalúrgica Ferrovale", e 1013 e 1014 nas da "Portaria — Laticínios Vertente";
  - 1004 está na "Rodoviária de Itabirito";
  - 1008, 1009, 1010, 1011, 1012, 1015, 1016 e 1018 estão na garagem (−19,9300; −44,0700).

  No zoom inicial, a Ferrovale aparece como uma pílula "3" com o nome do local, e a garagem como uma pílula "8".
- **CA-5** (painel em viagem) Quando clica no 1001, Então o painel mostra:
  - "ÔNIBUS · LINHA 101", "1001" com a placa e a ficha do cadastro;
  - o selo "Em viagem" e o nome da linha 101 no sentido da volta;
  - "Mineração Pedra Alta · volta do turno C", "Previsão de chegada 07:23 em 43 min", a barra em 43%, "Saiu 06:08" e "43% do trajeto";
  - "Viagem 010" como link, "Faltam ~N km" e "Posição: estimada";
  - "OPERADOR" com Fernando Martins, o telefone dele e os botões "Ligar" e "Mandar no WhatsApp";
  - "ITINERÁRIO · PRÓXIMO PONTO ÀS 06:53", com os pontos já passados em cinza e "1001 está aqui" antes de "Posto da BR-040 (km 530)";
  - "PRÓXIMAS VIAGENS DE HOJE" com 12:35, 14:05 e 20:35 da linha 101;
  - "Abrir ficha do ônibus" e "Ver na escala".

  O trajeto do 1001 aparece no mapa: a parte feita em cinza e a que falta em azul tracejado. Esc fecha o painel.
- **CA-6** (painéis parados) Então:
  - o painel do 1009 mostra o selo "Na oficina", o cartão laranja "Na oficina desde 05:40" com a descrição da OS-0241 e o link, o aviso "Estas viagens ainda estão com o 1009. Escolha um reserva na Escala." e as viagens 14:10, 15:05 e 23:53 da linha 302;
  - o painel do 1011 mostra "Parado na garagem" e "Licença de fretamento vencida desde 30/09/2026. Não pode entrar na escala até renovar.", sem "Próximas viagens de hoje";
  - o painel do 1007 mostra "Cobriu a linha 302 no lugar do 1009 — chegou com 41 min de atraso." e "Motorista · aguardando" com Vinícius Lima;
  - o painel do 1010 mostra a "Garagem Irmãos Lessa", "Pronto para rodar, sem viagem marcada." e "Nenhuma viagem marcada hoje. Pode cobrir qualquer linha que precise de um reserva.";
  - o painel do 1012 mostra "Próxima saída 07:05 em 25 min" e "MOTORISTA DA PRÓXIMA SAÍDA" com Thiago Santos.

  Quando clica na pílula da Ferrovale, Então o painel do local mostra "LOCAL", "Portaria — Metalúrgica Ferrovale", "Metalúrgica Ferrovale" e "3 ônibus aqui agora" (1005, 1006, 1007). Clicar num deles abre o painel dele.
- **CA-7** (controles e endereços) Quando liga "Trajetos em andamento", Então os 4 trajetos dos ônibus em viagem aparecem tracejados, e desligando somem. "Ver toda a frota" ajusta o mapa aos ônibus visíveis. `/mapa?onibus=1009` abre com o painel do 1009. "Ver no mapa" da ficha da linha 101 abre `/mapa?linha=101`, com a linha desenhada, o mapa ajustado e o chip "Linha: 101 ×". Fechar o chip apaga a linha.
- **CA-8** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem a tela com os telefones. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam `/api/mapa`, Então recebem 403, e a manutenção não vê "Mapa" no menu (025, CA-4).
- **CA-9** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um ônibus em viagem, um ônibus parado com viagem concluída e uma garagem com coordenadas diferentes, Quando um usuário de B abre o mapa, Então vê "2 ônibus", só os ônibus, os locais e a garagem de B, e a busca pelo prefixo de A não acha nada. A tabela da garagem passa no `CatalogoRlsTest`, e gravar uma garagem com `empresa_id` de A no contexto de B é recusado pelo banco.
- **CA-10** (estados) _(testes de componente)_
  - Dado a API lenta, Então aparecem o esqueleto da lista e o do mapa.
  - Dado que a API falha, Então aparece o erro da 025 com "Tentar de novo".
  - Dado que o fundo não carrega, Então os ônibus continuam sobre o fundo liso, com "Mapa de fundo indisponível" (025).
  - Dado uma empresa criada no teste sem garagem e com um ônibus sem viagem, Então o ônibus fica só na lista ("Na garagem"), e o mapa mostra "Local da garagem não cadastrado".
  - Dado nenhum ônibus em viagem, Então o chip é "0 em viagem", e o grupo "Em viagem" não aparece na lista.
- **CA-11** (comparação visual) Dado o app em 1440 × 900 com o diretor às 06:40 e o `Mapa.html` aberto no navegador na mesma largura, Quando as duas capturas são postas lado a lado (anexadas ao PR), sem painel e com o painel do 1001 aberto, Então o cabeçalho, os chips, a lista com busca e grupos, o cartão do mapa, os controles, as pílulas e o painel batem em estrutura, textos, espaçamentos, cantos e sombras. A mesma comparação em 375 px mostra a lista escondida e o painel na largura do mapa. As diferenças aceitas são só estas:
  - Poppins e #E11D2E no lugar da Manrope e dos vermelhos do design;
  - "Posição estimada às 06:40 — sem rastreador" no lugar de "Ao vivo" e "dados de exemplo";
  - sem velocidade, "GPS há N s" e a nota amarela do ônibus ("Consumo caiu 18%…"); no lugar, "Viagem", "Faltam" e "Posição";
  - posições, horários, modelos e placas da massa, e não os do protótipo (ex.: 43% e 07:23, e não 44%);
  - sem "Reiniciar demo"; a casca (menu, topo e "Avisar um problema") é a da 004 e da 016b;
  - o chip "Linha: 101 ×" só quando o endereço tem `?linha=`.
- **CA-12** (nada quebra) A estimativa da 025 (`EstimativaDaPosicaoTest`) e o mini mapa do Início (025, CA-6) não mudam. Os testes da 025 que contam as 12 linhas e os 50 pontos sempre desenhados, a lista "Em viagem agora (4)" e o filtro Cliente e Linha mudam para os CAs desta demanda. Cada mudança fica listada nas notas do dev.

**Não se aplica:** auditoria (tela só de leitura, e a garagem só entra pelo seed nesta demanda); moeda.

## Dados de teste
| Registro (seed, 06/10 às 06:40) | Situação | Usado em |
|---|---|---|
| 1001, 1002, 1003 (volta das 06:05) e 1017 (501 ida das 06:15) | em viagem: 43%, 52%, 78%, 69% (025) | CA-1, CA-4, CA-5 |
| 1005 (301), 1006 (303), 1007 (302, último trecho no lugar do 1009, 41 min) | aguardando na portaria da Ferrovale | CA-1, CA-4, CA-6 |
| 1013 (201) e 1014 (202), chegada real 04:50 | aguardando na portaria da Vertente | CA-2, CA-4 |
| 1004 (104 volta das 06:05) | aguardando na Rodoviária de Itabirito | CA-2, CA-4 |
| 1012 (401 às 07:05, Thiago Santos) e 1016 (402 às 07:25) | na garagem, com próxima saída | CA-2, CA-3, CA-6 |
| 1008, 1010, 1018 | na garagem, sem viagem | CA-2, CA-6 |
| 1009 (OS-0241, aberta às 05:40; viagens 031, 034 e 051) e 1015 (OS-0238, aberta em 05/10 às 08:00) | na oficina | CA-2, CA-3, CA-6 |
| 1011 (licença de fretamento vencida em 30/09/2026) | parado por documento | CA-2, CA-6 |
| Garagem da IML (seed novo) | −19,9300; −44,0700 | CA-4, CA-6 |
| Empresa criada no teste, sem garagem | ônibus sem viagem | CA-10 |

## Fora do escopo
- Tela para cadastrar ou editar o local da garagem (fica para Configurações, demanda futura); mais de uma garagem por empresa.
- Rastreador, velocidade, GPS e atualização automática da posição (ADR-013); voltar o ônibus para a garagem depois da última viagem do dia (ver Perguntas).
- A nota do ônibus no painel ("Completa 8 anos", "Consumo caiu 18%", "3 problemas elétricos em 60 dias"): precisa de regras de alerta que não existem nesta tela.
- Ligar de verdade pelo sistema e mandar mensagem pelo sistema: "Ligar" e "WhatsApp" só abrem o telefone e o WhatsApp do aparelho.
- Traçado pelas ruas; editar pontos (014c); mini mapa do Início (sem mudança).
- "Avisar um problema" no topo: é da casca (016b) e da 041.

## Perguntas em aberto
- [ ] (bloqueante? não) Depois da última viagem do dia, o ônibus continua "aguardando no destino" até o dia seguinte (RN-1). Na prática, ele volta para a garagem? — quem responde: diretor do cliente-piloto. Pergunta: "Quando o ônibus termina a última viagem do dia, ele dorme na garagem, na casa do motorista ou no cliente?" Até a resposta, vale a RN-1. **Decidido pelo dev (14/10/2026), pela recomendação:** vale a RN-1; o ônibus continua "aguardando no destino" até a resposta do diretor.

## Notas do analista
- **Tamanho:** no limite de 3 dias. O backend amplia `/api/mapa` com a frota (situação, local, desde, motivo, última viagem, próximas viagens de hoje e o telefone do motorista) e os locais, lendo as APIs públicas da frota, da manutenção (`OnibusNaOficina`), das pendências (`ProblemasQueImpedemRodar`), dos documentos (parado) e dos motoristas, mais a migração da garagem. O frontend reescreve a página (lista, chips, pílulas, agrupamento e os dois painéis). Se apertar, corte nesta ordem: (1) a junção das pílulas que se encostam (fica só o agrupamento por local); (2) "Trajetos em andamento"; (3) "Faltam ~N km". Esses cortes viram uma 040b.
- **Uma versão só do design.** Os números do protótipo (1007 "cobrindo a 302", "Elétrica · desde 05:28") viram regra sobre a massa (RN-5 e RN-8), sem texto fixo.
- **Conferido na massa:** às 06:40, as situações dão 4 · 6 · 5 · 2 · 1, as mesmas contagens do design.
- **ADR-013:** o dev acrescenta que o Mapa mostra a frota inteira, com os parados no último ponto da viagem ou na garagem cadastrada, sempre como posição estimada.
- **Polimento:** ao entregar, o dev atualiza a linha 11 do `docs/polimento.md` para dizer que o Mapa foi conferido.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V58** (`V58__local_da_garagem.sql`): tabela própria `movia.garagem` (uma por empresa, `UNIQUE (empresa_id)`), com `empresa_id`, RLS forçado e política por `empresa_atual()`. Não usa a tabela da 035 (ainda sem merge). Seed `R__garagem_ficticia.sql` com a garagem da IML.
- **Backend (módulo `mapa`)**: `/api/mapa` passa a devolver `onibus` (a frota ativa, com situação, resumo, posição, local, viagem atual com itinerário, motorista com telefone, última viagem, oficina, documento e próximas viagens) e `locais` (garagem e pontos com ônibus parados), além das `linhas`. Sai `veiculos` (só o Início usava a lista em viagem, e ele lê o serviço, sem mudança). Lê `OnibusNaOficina`, `ProblemasQueImpedemRodar`, `DocumentosDosDonos`, `ViagensDaEmpresa` e `LinhasDaEmpresa`; a ficha, os trechos, a chegada real, os telefones, a OS e a garagem por consulta de leitura (`LeituraDaFrota`), como a Escala já faz. `EstimativaDaPosicao` ganha só o itinerário (horário de passagem de cada ponto), sem mudar a estimativa.
- **Frontend (`app/mapa`)**: a página reescrita como no design (cabeçalho, chips por situação, lista com busca e grupos, cartão do mapa com controles, pílulas, agrupamento por local, painel do ônibus e do local); o desenho com Leaflet (`desenho-do-mapa.ts`) passa a receber a cena (ônibus, locais, trajetos, linha do endereço) e agrupa as pílulas por zoom e por pixels.
- **Riscos**: o agrupamento por pixels só se testa de ponta a ponta (a lógica fica numa função pura com teste de unidade); a mudança do contrato da API quebra os testes da 025 que contam linhas e veículos, que são reescritos para os CAs desta demanda.
## Notas do dev
Branch: `demanda/040-mapa-fiel-ao-design`.

**Como testar manualmente**
1. Suba o ambiente local (README) e entre como `diretor.lessa@exemplo.com.br`. Abra "Mapa".
2. Confira o cabeçalho ("Onde está cada ônibus" e "Posição estimada às HH:MM — sem rastreador"), os chips (18 · 4 · 6 · 5 · 2 · 1) e os grupos da lista.
3. Clique em "2 na oficina", volte a "18 ônibus", busque "thiago", "HDP" (placa do 1009 na massa) e "zzz", e use "Limpar busca e filtro".
4. Abra o 1001 pela lista (trajeto no mapa, painel com itinerário e próximas viagens) e feche com Esc. Abra 1009, 1011, 1007, 1010 e 1012.
5. Aproxime o mapa até a pílula "3 Portaria — Metalúrgica Ferrovale" e clique nela; clique num ônibus do painel do local.
6. Ligue e desligue "Trajetos em andamento"; use "Ver toda a frota"; abra `/mapa?onibus=1009`; na ficha da linha 101, "Ver no mapa" e feche o chip "Linha: 101 ×".
7. Entre como `edson.pires@exemplo.com.br` (sem "Mapa" no menu e 403 na API).

**CAs e testes**
| CA | Testes |
|---|---|
| CA-1 | `MapaComOSeedTest.ca1_040_aFrotaInteiraPorSituacaoNaOrdemDaLista`; `mapa.spec.ts` "CA-1: título, posição estimada, chips e os grupos…"; e2e `mapa.spec.ts` "025 CA-6 e 040 CA-1 a CA-3" |
| CA-2 | `MapaComOSeedTest.ca2_040_osResumosDaLista`; `mapa.spec.ts` "CA-2: os resumos da lista"; e2e "040 CA-1 a CA-3" |
| CA-3 | `MapaComOSeedTest.ca3_040_aBuscaDoThiagoEDaPlacaTemOQueProcurar`; `mapa.spec.ts` "CA-3: o chip filtra…" e "RN-5: a busca ignora maiúsculas e acentos…"; e2e "040 CA-1 a CA-3" |
| CA-4 | `MapaComOSeedTest.ca4_040_osEmViagemNaPosicaoDa025EOsParadosNoLocal`; `desenho-do-mapa.spec.ts` (agrupamento, junção e grade); e2e "040 CA-4 a CA-6" (pílula "3" da Ferrovale e "8" da garagem) |
| CA-5 | `MapaComOSeedTest.ca5_040_oPainelDo1001EmViagem`; `mapa.spec.ts` "CA-5: o painel do 1001…"; e2e "040 CA-4 a CA-6" |
| CA-6 | `MapaComOSeedTest.ca6_040_osPaineisDosParados`; `mapa.spec.ts` "CA-6: os painéis…" e "CA-6: o painel do ônibus aberto pelo mapa…"; e2e "040 CA-4 a CA-6" |
| CA-7 | `mapa.spec.ts` "CA-7: Trajetos em andamento…", "CA-7: /mapa?onibus=1009…", "CA-7: /mapa?linha=101…"; e2e "040 CA-7" |
| CA-8 | `MapaComOSeedTest.ca8_040_trafegoEAdministrativoVeemOsTelefones…`; `MapaApiTest.ca4_040ca8_gestaoSemManutencaoVe_manutencaoClienteEMotoristaRecebem403` (motorista criado no teste); `mapa.spec.ts` "CA-8: …"; e2e "040 CA-8"; casca: `casca.spec.ts` (025 CA-4, sem mudança) |
| CA-9 | `MapaApiTest.ca9_040_empresaBVe2OnibusOsLocaisEAGaragemDeB_eNaoGravaGaragemComOIdDeA` (inclui a gravação recusada pelo RLS); `CatalogoRlsTest` com `garagem` na lista |
| CA-10 | `mapa.spec.ts` "CA-10: esqueleto…", "CA-10: fundo que não carrega…", "CA-10: sem garagem…", "CA-10: nenhum ônibus em viagem…"; `MapaApiTest.ca10_040_semGaragemOOnibusSemViagemFicaSoNaListaNaGaragem` |
| CA-11 | Capturas lado a lado em `docs/qa/capturas/040/` (`design*.png` e `app*.png`, 1440 × 900 e 375 px, sem painel e com o painel do 1001); e2e `celular.spec.ts` confere a lista escondida e o painel na largura do mapa menos 32 px |
| CA-12 | `EstimativaDaPosicaoTest` sem mudança; `MapaComOSeedTest.ca6_cartaoEmViagemAgora…` e `ca6_evsMostra0EmViagem…` (Início, 025) sem mudança; `inicio/cartoes/mapa.spec.ts` sem mudança |

**Testes da 025 que mudaram (CA-12)**
- `MapaComOSeedTest.ca1_12Linhas50PontosE4VeiculosComOsNumerosDaTabela` e `ca2_aApiDevolveO1001…` viraram `ca1_040…` e `ca4_040…` (a API não tem mais `veiculos`; as 12 linhas e os 50 pontos continuam na resposta, mas a tela não os desenha). Os números da 025 (43%, 07:23, 06:53, a posição do 1001) continuam conferidos em `ca4_040` e `ca5_040`.
- `MapaComOSeedTest.ca4_trafegoEAdministrativoVeem…` virou `ca8_040…`.
- `MapaApiTest`: os dois testes da 025 leem `onibus` no lugar de `veiculos`.
- `mapa.spec.ts` e `desenho-do-mapa.spec.ts` (frontend) foram reescritos: saíram as 12 linhas e os 50 pontos desenhados, as portarias por cliente, as cores por contrato, a lista "Em viagem agora (N)", o filtro Cliente e Linha e a gaveta do celular.
- e2e `mapa.spec.ts` reescrito; em `celular.spec.ts`, o trecho da gaveta "Em viagem agora" virou a conferência da RN-12.

**Decisões**
- Pergunta em aberto (ônibus depois da última viagem do dia): segue a RN-1, como recomenda o analista; continua "aguardando no destino" até a resposta do diretor.
- Garagem em tabela própria (`movia.garagem`, uma por empresa), e não na tabela da 035, que ainda não está na `main`.
- A API calcula a situação, o resumo da lista, a frase do "Chegou da linha…"/"Cobriu a linha…" e o itinerário; a tela só monta os painéis. As consultas que as APIs públicas não trazem (ficha, trechos, chegada real, telefone, OS e garagem) são leituras SQL no módulo `mapa`, como a Escala já faz.
- "Próximas viagens de hoje": as viagens "programada" do ônibus no dia, pela saída prevista, até 4 (RN-8). Na massa, o 1001 tem também a volta das 22:05, além das 12:35, 14:05 e 20:35 que o CA-5 cita; a tela mostra as 4.
- "Aguardando no destino": a última viagem concluída hoje, pela chegada real (sem ela, a prevista). O "desde" é a chegada real.
- Na oficina: com OS, "OS-0241 · desde 05:40" (abertura da OS) e o link para `/manutencao/os/<id>`; só com o aviso, "Aviso: <categoria> · desde HH:MM" e "Ver o aviso" (`/pendencias/<id>`). O 1009 tem os dois; vale a OS.
- Placa: a busca do CA-3 usa a placa da massa ("HDP", do HDP0R23), não a do protótipo ("QDQ").
- CA-4, pílulas no zoom inicial: no próprio `Mapa.html` em 1440 × 900 (zoom 9), a Ferrovale e a garagem ficam a menos de 84 × 38 px e viram a bolha "13" (conferido no navegador; ver `docs/qa/capturas/040/design.png`). Como vale o design, a tela faz o mesmo; o e2e aproxima o mapa até aparecerem a pílula "3" da Ferrovale e a "8" da garagem.
- A pílula do local mostra o nome do local cortado com reticências (RN-6), e não o apelido curto do protótipo ("Ferrovale").
- Os ônibus em viagem também entram na junção das pílulas que se encostam, como no `drawMarkers` do design (antes de sair, os três da Pedra Alta ficam na portaria e viram uma bolha).
- Rumo da seta: do ponto estimado ao próximo ponto ainda não passado; antes de sair, aponta para o ponto seguinte.
- Abrir um ônibus põe `?onibus=<prefixo>` no endereço (e fechar tira), para o endereço da RN-11 valer também ao copiar o link; filtro e busca ficam fora.
- "Nenhuma viagem marcada hoje…" aparece para qualquer ônibus fora da oficina e do documento sem viagem marcada, como no `tripsBlock` do design.
- Frota vazia: a lista diz "Nenhum ônibus ativo na frota." [HIPÓTESE de texto].
- Os tokens das cores por contrato (`--mv-mapa-contrato-*`) e as classes globais dos marcadores da 025 saíram de `styles.scss`; entraram os tokens por situação (`--mv-mapa-em-viagem`, `-fundo`, `-texto`…). O vermelho do documento é o da marca.

**Débitos técnicos**
- O agrupamento por pixels só se confere de ponta a ponta; a lógica (`juntarEncostadas`, `posicaoNaGrade`) tem teste de unidade.
- As capturas do CA-11 foram tiradas no ambiente local com o relógio real (madrugada), então horários, percentuais e o lugar dos ônibus em viagem diferem dos das 06:40.
- Tela para cadastrar e editar a garagem: fora do escopo (Configurações, demanda futura).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
