---
id: 025
titulo: Mapa das linhas, dos pontos e dos veículos em viagem
status: em_desenvolvimento
trilha: rapida
depende_de: [014b, 018a, 019a]
telas: ["PROMPT-DESIGN A1, item 3 (mapa com os veículos em viagem)", "Painel v2.dc.html, cartão Em viagem agora", "Mapa.html (item Mapa do menu, ADR-013)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: nenhuma
criada_em: 2026-10-09
---

# 025 — Mapa das linhas, dos pontos e dos veículos em viagem

## Objetivo
O escritório abre "Mapa" e vê as 12 linhas com os pontos de embarque e os veículos em viagem agora, na posição **estimada** pelo horário e pelos pontos, porque não há rastreador (ADR-013). A Home acende o cartão "Em viagem agora".

## O que a tela mostra
"D" e o relógio como na 018a. Nos testes, o relógio é 06/10/2026, 06:40, e os números abaixo valem para esse instante.
- **Rota `/mapa`**, pelo item "Mapa" do menu, que deixa de ser "Em breve".
- **Mapa** com Leaflet e o fundo do OpenStreetMap, com a atribuição "© OpenStreetMap" [HIPÓTESE: nem o plano nem o PROMPT-DEV escolhem a biblioteca; o dev registra a escolha num ADR].
- **Linhas:**
  - as 12 linhas como traços retos entre os pontos, na ordem (sem traçado de ruas [HIPÓTESE]), com uma cor por contrato;
  - os 50 pontos como marcadores, com o nome e "N min antes da chegada" ao passar o mouse; o ponto de chegada (portaria) tem marcador próprio;
  - tudo vem da `LinhasDaEmpresa` (latitude e longitude da V19).
- **Filtro:** Cliente e Linha, com chips e o filtro no endereço (`/mapa?linha=101`). Com a linha escolhida, o mapa se ajusta a ela e as outras ficam apagadas.
- **Veículos em viagem:** um marcador azul com o prefixo para cada viagem de hoje com status "Em andamento". São 4 no seed:

  | Viagem | Veículo | Linha | Motorista | Saída real | % | Chegada estimada |
  |---|---|---|---|---|---|---|
  | 010 | 1001 | 101 · C · volta | Fernando Martins | 06:08 | 43% | 07:23 |
  | 011 | 1002 | 102 · C · volta | Elaine Fonseca | 06:06 | 52% | 07:11 |
  | 012 | 1003 | 103 · C · volta | Rogério Campos | 06:05 | 78% | 06:50 |
  | 014 | 1017 | 501 · Diurno · ida | Hélio Correia | 06:16 | 69% | 06:51 |

- **Lista lateral "Em viagem agora (4)"**, com uma linha por veículo: prefixo, linha, barra do percentual e "chega às HH:MM". Clicar centraliza o veículo e abre o painel dele, com:
  - viagem (link para `/viagens/:id`), motorista, sentido, saída real e chegada estimada;
  - próximo ponto e hora estimada;
  - o aviso "Posição estimada pelo horário, sem rastreador".
- **Aviso fixo** no canto do mapa: "Posição estimada às HH:MM — sem rastreador".
- **Ligações:** a ficha da linha (014b) e o painel da viagem (018a) ganham "Ver no mapa" (`/mapa?linha=<código>`). No painel da viagem, isso substitui o "Em breve" do mapa.
- **Estados:**
  - carregando: esqueleto;
  - erro ou sem conexão: "Tentar de novo";
  - fundo do mapa que não carrega: linhas e pontos continuam, sobre fundo liso, com "Mapa de fundo indisponível" [HIPÓTESE];
  - nenhuma viagem em andamento: "Nenhum veículo em viagem agora." [HIPÓTESE];
  - sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Contribuição para `GET /api/inicio`, lugar `EM_VIAGEM_AGORA`, bloco `BLOCO_EM_VIAGEM`:
- principal "4 em viagem";
- lista, uma linha por veículo: "Linha 101 · 1001" e "43% · chega 07:23";
- mini mapa com os 4 prefixos;
- legenda "posição estimada às 06:40", no lugar do "posição do rastreador às 06:39" do design.

Clicar no cartão abre `/mapa`. O mini mapa não cabe no `Bloco`: o dev amplia o contrato (como a 018a fez com a linha do tempo) ou faz o componente `inicio/cartoes/mapa.ts` pedir a `/api/mapa`, e registra a escolha no ADR-027. Nenhum item em "Precisa de você agora".

## Regras
- **RN-1** **Sem tabela nova.** Linhas e pontos vêm da `LinhasDaEmpresa`, e as viagens da `ViagensDaEmpresa`. Se faltar a chegada prevista no `Resumo`, o dev amplia a API pública. _(fonte: 014b, RN-4; 018a, RN-7)_
- **RN-2** **Em viagem** = viagem de hoje com status gravado "Em andamento". O status não muda com o relógio (018a, RN-8). Na viagem com trechos, o veículo é o do último trecho [HIPÓTESE].
- **RN-3** **Posição estimada** [HIPÓTESE em toda a regra]:
  - início = saída real (ou a prevista, se não houver real); duração = chegada prevista − saída prevista da viagem;
  - percentual = (agora − início) ÷ duração, arredondado e limitado entre 0% e 100%; chegada estimada = início + duração;
  - **ida:** sai do ponto 1 e passa no ponto k no minuto (minutos do ponto 1 − minutos do ponto k);
  - **volta:** sai da portaria e passa no ponto k no minuto (minutos do ponto k), na ordem inversa;
  - entre dois pontos, a posição anda em linha reta, proporcional ao tempo. Pontos sem coordenada são pulados;
  - a 100%, o veículo fica no último ponto do sentido.
- **RN-4** **Não usar** o campo `posicao` das `viagens_hoje` da massa: ele simula um rastreador, que não existe (ADR-013). O dev atualiza o ADR-013: as posições deixam de ser "fictícias" e passam a ser "estimadas".
- **RN-5** **Perfis:**
  - `administrador`, `diretor`, `administrativo` e `trafego` veem a tela;
  - `manutencao` recebe 403 e não vê o item do menu, porque as linhas são dados de contrato (014b, RN-3). No Início, ela vê o cartão com os números e os prefixos, sem link [HIPÓTESE, como 018a, RN-6];
  - `motorista` e `cliente` recebem 403.

## Critérios de aceite
Dados: seed local da IML, relógio 06/10/2026, 06:40 (`America/Sao_Paulo`).
- **CA-1** (mapa) Dado `diretor.lessa@exemplo.com.br`, Quando abre "Mapa", Então vê 12 linhas, 50 pontos e 4 veículos (1001, 1002, 1003 e 1017), o aviso "Posição estimada às 06:40 — sem rastreador" e a lista "Em viagem agora (4)" com os números da tabela acima.
- **CA-2** (posição) Dado o mesmo relógio, Então a API devolve o 1001 entre "Portaria — Mineração Pedra Alta" e "Posto da BR-040 (km 530)", em (−20,126; −43,900), com tolerância de 0,001, e o próximo ponto "Posto da BR-040 (km 530)" às 06:53. Dado o relógio às 07:30, Então o 1001 está a 100%, na "Praça do Eldorado". _(teste de unidade da estimativa)_
- **CA-3** (filtro e painel) Quando filtra Linha "101", Então o endereço fica `/mapa?linha=101`, o mapa se ajusta à 101 e o chip "Linha: 101 ×" aparece. Quando clica no 1001, Então o painel mostra a viagem 010 (link), Fernando Martins, "volta", 06:08 → 07:23 e "Posição estimada pelo horário, sem rastreador". "Ver no mapa" na ficha da linha 101 abre o mesmo endereço.
- **CA-4** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem o mapa. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam `/api/mapa`, Então recebem 403, e a manutenção não vê "Mapa" no menu.
- **CA-5** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma linha com pontos e uma viagem em andamento hoje, Quando um usuário de B abre o mapa, Então vê só a linha e o veículo de B, e o cartão do Início de B mostra "1 em viagem".
- **CA-6** (cartão na Home) Dado o diretor no Início, Então "Em viagem agora" deixa de ser "Em breve" e mostra "4 em viagem", as 4 linhas com o percentual e a chegada da tabela, o mini mapa e "posição estimada às 06:40". Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então o cartão mostra "0 em viagem" e nenhum veículo.
- **CA-7** (estados) Dado uma resposta lenta, Então aparece o esqueleto. Dado que a API falha, Então aparece o erro com "Tentar de novo". Dado que o fundo do mapa não carrega, Então as linhas e os pontos continuam, com "Mapa de fundo indisponível". _(teste de componente)_

## Fora do escopo
- Rastreador, GPS e posição real; atualização automática da posição sem recarregar.
- Traçado pelas ruas, cálculo de rota e distância (PostGIS); editar pontos no mapa (014c).
- Link do passageiro "Onde está meu fretado" (B6); mapa da frota parada na garagem.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- A estimativa dá 43%, 52%, 78% e 69%, e o design (rastreador) mostra 44%, 53%, 78% e 71%. A diferença é esperada e mostra que a posição é estimada.
- O relógio real move os veículos: numa demonstração às 15h, os 4 estarão a 100%, no fim do trajeto, porque o status vem do seed (018a, RN-8). Se a Isabela preferir, a estimativa pode usar a hora da massa (06:40) até haver status vivo. Isso não bloqueia.
- Os tiles do OpenStreetMap exigem internet e seguem a política de uso do OSM, aceitável para a demonstração. Para produção, avaliar um provedor de tiles (ADR do dev). A política de segurança de conteúdo (CSP) da casca precisa liberar o servidor de tiles.

## Plano técnico
- **Backend, módulo novo `mapa`** (sem tabela, sem migração), que só lê as APIs públicas `LinhasDaEmpresa` (linhas e pontos com latitude e longitude) e `ViagensDaEmpresa` (viagens de hoje e, para a viagem em andamento com trechos, o veículo do último trecho):
  - `mapa/internal/EstimativaDaPosicao`: a conta da RN-3, pura, com teste de unidade (CA-2);
  - `mapa/internal/ServicoDoMapa` e `MapaController` (`GET /api/mapa`, só administrador, diretor, administrativo e tráfego);
  - `mapa/internal/MapaNoInicio`: acende o bloco `BLOCO_EM_VIAGEM` do lugar `EM_VIAGEM_AGORA`.
- **Contrato do Início (ADR-027):** o `Bloco` ganha o campo opcional `mapa` (`MiniMapa`: legenda e marcadores com prefixo, latitude, longitude e percentual), no molde da `linhaDoTempo` da 018a. A Home continua com uma chamada só, e a manutenção vê o mini mapa sem chamar `/api/mapa` (que é 403 para ela). O `Numero` não muda (a 026 mexe nele).
- **Frontend:**
  - Leaflet 1.9.4 (BSD-2-Clause), com versão exata no `package.json`, e o CSS do Leaflet nos estilos globais; tiles do OpenStreetMap com a atribuição "© OpenStreetMap";
  - `mapa/mapa.ts` (rota `/mapa`), com filtro Cliente e Linha no endereço, lista "Em viagem agora", painel do veículo e os estados;
  - `inicio/cartoes/mapa.ts`: mini mapa do cartão, desenhado sem tiles (marcadores posicionados pela caixa das coordenadas);
  - item "Mapa" do menu com rota e perfis; "Ver no mapa" na ficha da linha e no painel da viagem.
- **Documentação:** ADR-028 (Leaflet e OpenStreetMap), ADR-013 atualizado (posições estimadas) e ADR-027 ampliado (campo `mapa` do `Bloco`).
- **Riscos:** os tiles do OSM exigem internet e seguem a política de uso do OSM (só para a demonstração); a posição depende do relógio real (às 15h, os 4 veículos estão a 100%).

## Notas do dev
<!-- DEV: Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->
