---
id: 018c
titulo: Massa de viagens regulares (passadas e marcadas)
status: concluida
trilha: rapida
depende_de: [014b, 018a]
telas: ["PROMPT-DESIGN A3 Viagens (lista), abas Já aconteceram e Marcadas", "PROMPT-DESIGN A4 Viagem (detalhe)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: nenhuma
criada_em: 2026-10-09
---

# 018c — Massa de viagens regulares (passadas e marcadas)

## Objetivo
As abas "Já aconteceram" e "Marcadas" de Viagens ficam cheias para a demonstração: o seed local passa a ter as viagens regulares dos 30 dias anteriores (concluídas, no horário) e dos 7 dias seguintes (programadas), tiradas da escala padrão. Sem tela nova e sem migração; a lista ganha paginação (CA-8).

## O que muda na massa
"D" é o dia de hoje em `America/Sao_Paulo`; nos testes, `movia.dia_da_massa` = 06/10/2026 (terça), como na 018a.
- **Script:** `scripts/gerar_seed_viagens.py` passa a gerar também as regulares, no mesmo `R__viagens_ficticias.sql` (datas como deslocamento de D, `${flyway:timestamp}`, upsert pelo id, restrição do nº adiada durante o seed).
- **Modelo do dia:** as 52 viagens regulares de hoje (a 053 é extra e não entra). Por contrato: Pedra Alta 24, Vertente 8, Ferrovale 12, Atlas 4 e Vida Plena 4.
- **Passadas (D−1 a D−30):** status "concluida", atraso 0, horários reais iguais aos previstos, veículo e motorista da escala padrão, passageiros e km preenchidos (RN-4 e RN-5).
- **Marcadas (D+1 a D+7):** status "programada", veículo e motorista da escala padrão, passageiros previstos e km previsto; sem horário real, embarcados nem km inicial/final.
- **Intactas:** as 53 de hoje (com os 2 trechos da 007) e as 18 de setembro saem exatamente como hoje (mesmos ids e campos).
- **Números com D = 06/10/2026:** 1.344 passadas e 308 marcadas novas; total na IML de **1.723 viagens** (53 hoje, 1.362 em Já aconteceram e 308 em Marcadas) e 2 trechos.
- **Tamanho:** cerca de 1.650 linhas novas no `VALUES` (perto de 0,7 MB). O seed inteiro deve ficar abaixo de 1 MB e a subida local não pode ficar mais de ~2 s mais lenta [HIPÓTESE no limite]. Se passar disso, o dev gera as regulares no próprio SQL a partir do modelo do dia e registra a escolha.

## Cartão na Home
Nenhum. O cartão "Viagens de hoje" continua com 53 · 10 · 4 · 39 · 2.

## Regras
- **RN-1** Dias de operação pelo calendário da massa (D = terça-feira), e não pelo dia da semana real de hoje: o deslocamento −1 é sempre segunda, −2 domingo, e assim por diante. Assim os números não mudam com o dia da subida, e as passadas batem com as medições de setembro. _(fonte: contratos da massa, `dias_operacao`; [HIPÓTESE] no calendário fixo)_
  - Pedra Alta e Vida Plena: todos os dias.
  - Vertente: segunda a sábado.
  - Ferrovale e Atlas: segunda a sexta.
- **RN-2** Feriados nacionais da janela, 07/09 (D−29) e 12/10 (D+6): Ferrovale e Atlas não rodam; Vertente, Pedra Alta e Vida Plena rodam. _(fonte: medições de setembro, 21 dias de operação para Ferrovale e Atlas e 26 para Vertente; [HIPÓTESE] em 12/10)_
- **RN-3** Sem colisão: em dia que tem viagem de setembro com a mesma linha, turno e sentido, a regular não é gerada (16 casos na janela; as de 02/09 e 05/09 ficam fora dela). _(fonte: pedido da Isabela)_
- **RN-4** Nº da regular = nº da viagem modelo. Se o dia já tem uma viagem de setembro com esse nº, a regular fica com o nº do modelo que essa viagem substituiu. São 4 casos: [HIPÓTESE]
  - 07/09: a 501 Diurno ida fica com 019;
  - 12/09: a 104 A volta fica com 042;
  - 19/09: a 202 1º volta fica com 038;
  - 20/09: a 103 A ida fica com 010.
- **RN-5** Valores das regulares [HIPÓTESE em todos]:
  - horários previstos e passageiros previstos: os da viagem modelo;
  - veículo: o padrão da linha; motorista: o padrão da linha e turno (escala padrão da 014b);
  - passageiros embarcados: previstos menos 0 a 3;
  - km previsto: o do modelo; km rodado: km previsto mais 0 a 2;
  - hodômetro: encadeado para trás por veículo, a partir do menor km inicial do veículo hoje (viagem ou trecho), ou do km do cadastro; o km final de uma viagem nunca passa do km inicial da seguinte do mesmo veículo.
- **RN-6** Determinismo: mesma entrada, mesmo arquivo. Variações por semente fixa; ids `uuid5` do id do modelo com o deslocamento (ex.: `V-20261006-007:-1`), que ficam iguais de uma subida para outra.

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026.
- **CA-1** (Já aconteceram) Dado o diretor `diretor.lessa@exemplo.com.br`, Quando abre Viagens, Então a aba Já aconteceram mostra 1.362 viagens, de D−1 a D−34. Delas:
  - 5 "Não realizada" com motivo;
  - 13 "Atrasada";
  - 1.344 "No horário", com atraso 0.

  Com "Só com problema", continuam as 18 de setembro, com "—" onde a massa não tem dado.
- **CA-2** (Marcadas) Quando clica em Marcadas, Então vê 308 viagens "Programada", de D+1 a D+7, sem saída real. A primeira é a 001 de D+1, 202 "1º · ida", às 04:15.
- **CA-3** (dias da semana) Dado o seed, Então a quantidade de viagens por dia fica assim:
  - D−1 (segunda), D+1, D+2, D+3 e D+7: 52;
  - D−3 e D+4 (sábados): 36;
  - D−2 e D+5 (domingos): 28;
  - D−29 (07/09): 36, das quais 35 regulares e a V-20260907-014;
  - D+6 (12/10): 36, sem Ferrovale e Atlas.

  Nenhum par de viagens repete dia, linha, turno e sentido.
- **CA-4** (detalhe de uma regular) Quando abre a 007 de D−1, Então o painel mostra:
  - 302 "1º · ida", "05:10 → 05:10", "Concluída" e "No horário";
  - ônibus 1009 e Vinícius Lima;
  - passageiros de 33/36 a 36/36;
  - km previsto 22 e km rodado de 22 a 24, com km final até 778.303.

  Na aba Já aconteceram, a viagem 042 de D−24 é a 104 "A · volta", e a 029 do mesmo dia é a falha de setembro.
- **CA-5** (seed estável) Dado o script, Quando roda duas vezes, Então gera o mesmo arquivo. A diferença para o arquivo da 018a só acrescenta linhas: as 71 viagens e os 2 trechos ficam com o mesmo conteúdo. Quando o seed é reaplicado com outro D (ex.: 07/10/2026), Então a IML continua com 1.723 viagens, sem duplicar e sem erro de nº repetido.
- **CA-6** (isolamento) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Quando abre as três abas, Então não vê nenhuma viagem. As 1.652 novas são todas da IML.
- **CA-7** (testes da 018a) Os testes da 018a passam com estes números:
  - `ca2_…` vira 1.362 em Já aconteceram (primeira em D−1 e última em 02/09; 5 não realizadas; 13 acima da tolerância; as de setembro sem veículo nem motorista) e 308 em Marcadas;
  - `ca8_…` vira 1.723 viagens e 2 trechos, 53 em D;
  - o ponta a ponta "018a CA-1, CA-2 e CA-4" espera "1.362 viagens" e, em Marcadas, "308 viagens" no lugar de "Nenhuma viagem marcada.". [HIPÓTESE: separador de milhar no total]

  CA-1, CA-3, CA-4 e CA-7 da 018a não mudam.

- **CA-8** (paginação, decisão do coordenador do plano) Dado as 1.362 viagens de Já aconteceram e as 308 de Marcadas, Quando o diretor abre cada aba, Então a lista vem paginada com a mesma paginação de Ônibus e Motoristas (`compartilhado/lista/paginacao.ts`), o total mostra o número completo, e os filtros e a busca valem sobre todas as viagens, não só sobre a página. A API pode paginar no servidor ou a tela pode paginar no cliente; o dev escolhe e registra a escolha.

## Efeito nas outras demandas
- **026 Medições e 029 Relatórios:** passam a ter base real para a pontualidade (regulares no horário mais as 18 falhas). Setembro fica parcial: de 01/09 a 05/09 só existem as 2 falhas desses dias.
- **015a Escala:** usa só D e não muda. **023 Ocorrências** e **025 Mapa** também usam só D.
- **018b:** com edição de viagens, rever o seed reaplicado a cada subida, que sobrescreve as alterações locais (débito já registrado na 018a).

## Fora do escopo
- Tela nova, migração e outras mudanças na tela ou na API além da paginação (CA-8).
- Viagens extras, canceladas, atrasos e não realizadas além das 18 de setembro; trechos novos; ocorrências e checklist das regulares.
- Viagens antes de D−30 (fora as 18 de setembro) e depois de D+7.
- Outras empresas.

## Notas do analista
- A 018c substitui a frase da 018a, RN-5, "O seed não cria viagens marcadas".
- **Calendário fixo (RN-1).** A alternativa seria filtrar pelo dia da semana real. Ela tem três problemas:
  - os totais mudariam conforme o dia (e o ponta a ponta roda com a data real);
  - as falhas de setembro poderiam cair em dia sem operação;
  - o seed precisaria apagar as linhas que deixassem de valer.

  O custo do calendário fixo: numa demonstração fora de terça, um contrato de segunda a sexta pode aparecer numa data que é sábado no calendário real.
- **Paginação incluída (CA-8).** Com 1.362 linhas, a lista sem paginação ficaria pesada; ela entra nesta demanda.
- **Opção para a 026 (decisão da Isabela, não bloqueia).** Gerar até D−35 (01/09) fecha setembro inteiro e faz as passadas baterem com as medições (720, 208, 252, 84 e 120 viagens previstas). Custa mais 242 viagens.

## Plano técnico
- **Script** `scripts/gerar_seed_viagens.py`: depois das 53 de hoje e das 18 de setembro (geradas como antes, mesmas linhas), acrescenta as regulares de D−30 a D−1 e de D+1 a D+7 a partir das 52 regulares de hoje. Calendário fixo (dia da semana da data da massa), `dias_operacao` do contrato, feriados 07/09 e 12/10 só para os contratos de segunda a sexta, sem colisão com setembro (mesmo dia, linha, turno e sentido) e troca de nº quando setembro já usa o nº no dia. Veículo e motorista da escala padrão (mesma regra do `gerar_seed_linhas.py`). Variações com `random.Random` semeado pelo id da regular; hodômetro encadeado para trás por veículo.
- **Tamanho:** as linhas novas saem sem os `::tipo` (o tipo da coluna vem das linhas já tipadas do mesmo `VALUES`), para o seed ficar bem abaixo de 1 MB; as 71 linhas da 018a ficam idênticas.
- **CA-8 (paginação):** a lista já paginava no cliente com `paginar` e `mv-paginacao` (20 por página) sobre a lista filtrada; fica no cliente (a API devolve a aba inteira). O total e o rodapé passam a usar separador de milhar (`1.362`).
- **Testes:** `ViagensComOSeedTest` (CA-1 a CA-7 no backend; o CA-5 reaplica o seed com outro D numa transação desfeita), `viagens.spec.ts` (CA-8: paginação, filtro e busca sobre todas, milhar) e `e2e/viagens.spec.ts` (CA-7).
- **Migração:** nenhuma. **Riscos:** tempo da subida local com 1.723 upserts; numeração repetida ao reaplicar com outro D (coberta pela restrição adiada).

## Notas do dev

**Como testar manualmente**
1. Suba o ambiente local (perfil `local`, com o seed) e entre como `diretor.lessa@exemplo.com.br`.
2. Viagens: Já aconteceram mostra "1.362 viagens", 20 por página ("Mostrando 1–20 de 1.362", "Página 1 de 69"); ligue "Só com problema": ficam as 18 de setembro, com "—" em ônibus, motorista e passageiros.
3. Marcadas: "308 viagens", a primeira é a 001 de amanhã, 202 "1º · ida", às 04:15, "Programada", sem saída real.
4. Abra a 007 de ontem: 302 "1º · ida", 05:10 → 05:10, Concluída, No horário, ônibus 1009 e Vinícius Lima, 34/36, km previsto 22 e km rodado 23 (778.206 → 778.229).
5. Entre como `equipe.movia@exemplo.com.br` na Expresso Vale Sereno: as três abas vazias.
6. Para regerar o seed: `python scripts/gerar_seed_viagens.py` (roda duas vezes e o arquivo não muda).

**Números do seed (D = 06/10/2026)**: 1.723 viagens (53 de hoje, 18 de setembro, 1.344 regulares passadas e 308 marcadas) e 2 trechos; o arquivo tem 696 KB (antes 43 KB). Nos testes, o seed inteiro aplicou em cerca de 0,7 s.

**Decisões**
- **Paginação no cliente (CA-8).** A lista da 018a já paginava no cliente (`paginar` e `mv-paginacao`, 20 por página) sobre a lista filtrada; a API continua devolvendo a aba inteira, e os filtros, a busca e os contadores dos chips valem sobre todas as viagens. Com 1.362 linhas o JSON fica pequeno; paginar no servidor exigiria levar filtros, busca e contagens para a API.
- **Separador de milhar.** `plural` (viagens) e o rodapé compartilhado (`paginacao.ts`) passam a formatar em pt-BR: "1.362 viagens", "18 viagens de 1.362", "Mostrando 1–20 de 1.362". Ônibus e Motoristas não mudam (menos de mil itens).
- **Linhas sem `::tipo`.** As 1.652 linhas novas saem sem os casts: o PostgreSQL tira o tipo de cada coluna das 71 linhas tipadas do mesmo `VALUES`. Assim o arquivo fica com 0,7 MB em vez de cerca de 1 MB, e as 71 linhas e os 2 trechos da 018a ficam idênticos (o diff só troca o fim da última linha, que ganha a vírgula).
- **Feriados (RN-2).** Regra no script: em 07/09 e 12/10 não rodam os contratos "segunda a sexta" (Ferrovale e Atlas).
- **Variações (RN-5).** `random.Random` semeado pelo id da regular (`V-20261006-007:-1`): embarcados = previstos − 0 a 3; km rodado = previsto + 0 a 2; entre duas viagens do mesmo veículo, 0 a 3 km "vazios" [HIPÓTESE]. O hodômetro desce a partir do menor km inicial de hoje do veículo (viagem ou trecho) ou do cadastro.
- **CA-3 "nenhum par repete dia, linha, turno e sentido"**: vale para as regulares. A 053 (extra) repete a linha, turno e sentido da 037 no mesmo dia, como na massa da 018a.

**Débitos técnicos**
- O seed é reaplicado a cada subida (upsert de 1.723 linhas); com a 018b (edição), rever, como já registrado na 018a.
- Não há teste automatizado do script Python no CI; o CA-5 (mesmo arquivo em duas execuções) foi conferido à mão, e o arquivo gerado é coberto pelos testes do backend.

<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
