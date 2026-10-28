---
id: 053
titulo: Dar respiro ao botão "Ver vídeo e mapa" e usar a largura toda nas telas de Fadiga
status: concluida
prioridade: MVP
depende_de: [045c]
telas: ["Fadiga.dc.html (lista, cartões 'Para tratar')", "Fadiga-freada.dc.html e Fadiga-cochilo.dc.html (evento)", "Fadiga-descanso.dc.html (descanso curto)"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-27
---

# 053 — Fadiga: respiro do botão e largura total

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026), sobre a Fadiga:
- "Botão 'Ver vídeo e mapa': texto colado nas bordas, aumentar o padding."
- "Edição de fadiga: corrigir o espaço sobrando à direita."

O botão fica nos cartões "Para tratar" da lista (`lista-da-fadiga.html`), ao lado de "Tratar". A "edição" é a página do evento (`/fadiga/:id`), onde se trata o evento (045c); a do descanso curto (`/fadiga/descanso/...`) usa o mesmo layout. As telas de Fadiga têm largura máxima de 1.400 px (`fadiga.scss`), e uma coluna do detalhe tem largura máxima de 400 px (`fadiga-detalhe.scss`).

## Objetivo
O botão "Ver vídeo e mapa" tem o mesmo respiro dos outros botões, e as telas de Fadiga ocupam a largura toda, sem faixa vazia à direita.

## Histórias
- Como tráfego, quero botões legíveis e a tela do evento usando o monitor inteiro, para ver vídeo, mapa e decisão sem rolar à toa.

## Regras de negócio
- **RN-1** **Botões dos cartões "Para tratar"** ("Ver vídeo e mapa", "Ver vídeo", "Ver evidência" e "Tratar") seguem o padrão de botão do revamp: canto de 10 px, a mesma altura entre si, pelo menos 16 px de espaço interno de cada lado do texto, texto numa linha só. "Tratar" é o vermelho (resolve); o de ver é de contorno (navega). _(fonte: pedido da Isabela; padrão de botões do revamp, decisão da Isabela)_
- **RN-2** **Largura.** A lista, a página do evento e a do descanso curto ocupam a largura toda da área de conteúdo, com as mesmas margens da lista de Ônibus. No evento, as colunas lado a lado crescem para ocupar o espaço, alinhadas no topo e na base; vídeo e mapa mantêm a proporção. Abaixo de 1.080 px, o layout de uma coluna da 045c continua. _(fonte: pedido da Isabela; padrão de alinhamento dos cartões, decisão da Isabela)_

## Critérios de aceite
- **CA-1** (botão) Dado a lista de Fadiga da HML com um evento de freada no "Para tratar", Quando a tela tem 1280 px, Então "Ver vídeo e mapa" mostra o texto numa linha, com pelo menos 16 px entre o texto e cada borda, a mesma altura de "Tratar" e canto de 10 px (conferido no estilo calculado, teste de componente ou ponta a ponta).
- **CA-2** (lista larga) Dado uma janela de 1920 × 1080, Quando o Sr. Lessa abre Fadiga, Então a borda direita do conteúdo fica à mesma distância da borda da janela que na lista de Ônibus.
- **CA-3** (evento largo) Dado a mesma janela, Quando o Júlio abre um evento de freada e um de cochilo, Então as colunas ocupam a largura toda, sem faixa vazia à direita, alinhadas no topo e na base, e o vídeo e o mapa não se deformam.
- **CA-4** (descanso) Dado a mesma janela, Quando abre um descanso curto, Então vale o mesmo do CA-2.
- **CA-5** (sem regressão) Dado 1024 px e 390 px, Quando abre a lista e o evento, Então nada se sobrepõe nem sai da tela, como na 045c.

## Dados de teste
Massa de fadiga da HML (045): os eventos de freada e de cochilo e um descanso curto do seed `R__viagens_ficticias_fadiga.sql`.

## Fora do escopo
- Mudar o conteúdo, a ordem ou os textos das telas de Fadiga.
- Outras telas com largura limitada (o Ponto é da 052).

## Perguntas em aberto
Nenhuma.

## Notas do analista
- **Tamanho:** meio dia a 1 dia.
- **Arquivos:** `fadiga.scss`, `fadiga-detalhe.scss`, `fadiga-descanso.scss`, `lista-da-fadiga.html`. A 050a mexe só nos `pode*` de `fadiga-api.ts`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Só estilos, em `fadiga/fadiga.scss`** (a lista, o evento e o descanso curto usam a mesma `.pagina`): a página sem largura máxima e sem margem própria, com as margens da casca, como a lista de Ônibus; no cartão "Para tratar", os botões lado a lado com 16 px de cada lado do texto, a mesma altura e o canto de 10 px do revamp (`--mv-raio`), sem a grade fixa de 280 px que apertava "Ver vídeo e mapa".
- O detalhe já tem o player que cresce e a lateral de até 400 px, alinhados no topo e na base (`align-items: stretch`); vídeo e mapa já mantêm a proporção (`aspect-ratio`). Abaixo de 1.080 px, a coluna única da 045c continua.
- **Testes:** ponta a ponta (`e2e/fadiga-053.spec.ts`), com os estilos calculados e as medidas na tela em 1280, 1920, 1024 e 390 px.
## Notas do dev
**Como testar à mão** (perfil local, HML): Fadiga em 1280 px: nos cartões "Para tratar", "Ver vídeo e mapa" e "Tratar" lado a lado, numa linha, com a mesma altura e o respiro de 16 px. Em 1920 px, a lista, a freada do Paulo Barbosa, o cochilo do Reginaldo Tavares e o descanso curto vão até a mesma margem da lista de Ônibus; o player cresce e a lateral fica alinhada no topo e na base. Em 1024 e 390 px, nada rola de lado.

**Testes por CA** (todos em `e2e/fadiga-053.spec.ts`, com os estilos calculados e as medidas na tela)
- CA-1: "053 CA-1" (padding ≥ 16 px dos dois lados, canto de 10 px, uma linha, altura igual à de "Tratar").
- CA-2, CA-3 e CA-4: "053 CA-2, CA-3 e CA-4" (borda direita igual à da lista de Ônibus na lista, nos dois eventos e no descanso; player e lateral alinhados no topo e na base; vídeo em 16:9).
- CA-5: "053 CA-5" (1024 e 390 px sem rolagem lateral na lista e no evento, e a lateral embaixo do player); `e2e/fadiga.spec.ts` e `e2e/celular.spec.ts` continuam verdes.

**Decisões**
- [DECISÃO] A largura: a `.pagina` da Fadiga ficou sem largura máxima e sem margem própria (as margens são as da casca, como na lista de Ônibus). A lateral do evento continua com até 400 px e o player cresce: é o que ocupa a largura toda sem deformar vídeo e mapa.
- [DECISÃO] Os botões do cartão saíram da grade fixa de 280 px (que apertava "Ver vídeo e mapa") e ficaram lado a lado no tamanho do texto, com 16 px de cada lado; no celular, dividem a largura.
- Correção achada no teste do CA-5: em 1.024 px, os textos só para leitor de tela das linhas da grade "Todos os eventos" (posição absoluta) escapavam da área que rola de lado e alargavam a página; a `.rolagem` agora os contém (`position: relative`).

**Débitos**
- Nenhum.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela. Verificado pelo dev: lint, testes e build do front e os e2e da Fadiga e do celular na branch atualizada com a `main`.
