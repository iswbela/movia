---
id: 051b
titulo: Fazer escala, viagens, linhas, ponto, fadiga, alertas e avisos considerarem só os operadores com cargo Motorista
status: concluida
prioridade: MVP
depende_de: [051a]
telas: ["Escala do dia (036)", "Viagens: painel de criar e editar (018d)", "Linhas: escala padrão (014d)", "Ponto (047a)", "Alertas (033a)", "Reportar um problema (041)", "Ficha do operador (013a, 011b)"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-27
---

# 051b — Telas de motorista só com o cargo Motorista

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Continuação da 051a. Pedido da Isabela (27/10/2026): "Telas que assumem 'motorista' (escala, ponto, fadiga, viagens) filtram pelo cargo Motorista."

Hoje 15 classes de 8 módulos leem a tabela de motoristas direto (escala, viagens, linhas, ocorrências, mapa, pendências, ponto, fadiga). Com a 051a, um mecânico entraria nessas listas como se pudesse dirigir.

## Objetivo
Um operador que não é Motorista nunca aparece onde o Movia escolhe, sugere, conta ou cobra documentos de quem dirige; e ninguém deixa de ser Motorista enquanto estiver escalado.

## Histórias
- Como tráfego, quero que só motoristas apareçam na troca da escala, para não escalar um mecânico por engano.
- Como RH, quero que o ponto dos motoristas não misture outros cargos.

## Regras de negócio
- **RN-1** **Onde só entra o cargo Motorista** (ativos, como hoje):

  | Lugar | O que muda |
  |---|---|
  | Escala do dia (015a, 015b, 036) | livres, sugestões e a lista da troca |
  | Viagens (018d) | o campo Motorista de criar e editar; o filtro por motorista |
  | Linhas (014d) | o motorista padrão de cada horário |
  | Ponto (047a a 047d) | a lista do mês, o espelho e a importação do relógio |
  | Fadiga (045) | o descanso curto e a ligação do evento ao motorista |
  | Alertas e documentos (016a, 011b, 033a) | alertas de documento do motorista e "pode dirigir" |
  | Reportar um problema (016b, 041) | a escolha do motorista |
  | Início e Mapa (019a, 040) | números e listas de motoristas |
  | Resumo diário (020) | o que vem do Início |

  _(fonte: pedido da Isabela; levantamento do código em 27/10/2026)_
- **RN-2** **O que já aconteceu não muda.** Viagens, ocorrências, avisos, eventos de fadiga e batidas antigas de alguém que deixou de ser Motorista continuam mostrando o nome dele. _(fonte: ADR-010)_
- **RN-3** **Documentos de outros cargos.** A aba Documentos continua na ficha de qualquer operador, mas, fora do cargo Motorista, não gera alerta de documento (nem "sem data — completar") e não mostra o quadro "pode dirigir". _(fonte: [DECISÃO]: os tipos de documento de hoje são de quem dirige)_
- **RN-4** **Ausências** (034) continuam para qualquer cargo; só as de Motorista contam na escala. _(fonte: [DECISÃO])_
- **RN-5** **Ponto: CPF de outro cargo.** Na importação do relógio, as batidas de um CPF que é de um operador com outro cargo não são gravadas e entram como não reconhecidas, com o texto "O arquivo trouxe N batidas do CPF <mascarado>, que não é de um motorista do cadastro. Elas não foram gravadas." _(fonte: pedido da Isabela; 047a)_
- **RN-6** **Deixar de ser Motorista.** Mudar o cargo de um operador de Motorista para outro é recusado (422) enquanto ele estiver:
  - em viagem programada ou em andamento de hoje em diante: "<nome> está em N viagens a partir de hoje. Tire-o dessas viagens antes de mudar o cargo.";
  - como motorista padrão de horário de linha vigente: "<nome> é o motorista padrão de N horários de linha. Troque nas linhas antes de mudar o cargo.".

  _(fonte: [DECISÃO], para a escala não ficar com quem não dirige)_
- **RN-7** **Passar a ser Motorista** exige a CNH (051a RN-6) e, a partir daí, o operador entra em todas as listas da RN-1. _(fonte: 051a)_
- **RN-8** **A API também filtra:** escolher pela API um operador que não é Motorista para viagem, troca na escala ou motorista padrão é recusado com 422 "Escolha um motorista." _(fonte: PROMPT-DEV §4)_

## Critérios de aceite
Dados: massa da HML, mais o mecânico "Rui Teixeira" (051a) criado no teste.
- **CA-1** (escala) Dado o Rui Mecânico e ativo, Quando o Júlio abre a Escala do dia e a troca de motorista de uma viagem, Então o Rui não aparece nos livres, nas sugestões nem na lista da troca. Pela API, trocar para o Rui recebe 422 "Escolha um motorista.".
- **CA-2** (viagens e linhas) Dado o painel de criar viagem e o de horário da linha, Quando o Júlio busca "Rui", Então nada aparece.
- **CA-3** (ponto) Dado um AFD de teste com batidas do CPF do Rui e de dois motoristas da massa, Quando a Patrícia importa, Então só as batidas dos motoristas são gravadas, e o resumo mostra o CPF do Rui como não reconhecido, com o texto da RN-5; a lista do mês não mostra o Rui.
- **CA-4** (alertas e pode dirigir) Dado o Rui sem nenhum documento, Quando o Sr. Lessa abre Alertas, Então não há linha "sem data — completar" do Rui; a ficha do Rui não mostra o quadro "pode dirigir", e a aba Documentos aceita anexar.
- **CA-5** (reportar) Dado o modal de aviso de problema aberto pelo topo, sem alvo ("Avisar um problema", que vira "Reportar um problema" na 058), Quando a pessoa escolhe "motorista" e busca "Rui", Então nada aparece.
- **CA-6** (Início e Mapa) Dado o Rui ativo, Então o número de motoristas do Início e as listas do Mapa são os mesmos de antes do cadastro dele.
- **CA-7** (deixar de ser Motorista) Dado o Ademir Pereira com viagens programadas a partir de hoje, Quando a Marcela muda o cargo dele para Mecânico, Então vê "Ademir Pereira está em N viagens a partir de hoje. Tire-o dessas viagens antes de mudar o cargo.", e nada muda. Dado um motorista padrão de horário de linha, Então vê a mensagem das linhas.
- **CA-8** (passado preservado) Dado um motorista sem viagens futuras nem horário padrão, com viagens concluídas na semana passada, Quando a Marcela muda o cargo para Mecânico, Então as viagens concluídas continuam mostrando o nome dele, e ele some da troca na Escala.
- **CA-9** (isolamento) Dado as empresas A e B, Quando a escala de B monta os livres, Então só lê operadores de B (teste por query nativa no contexto de B).

## Dados de teste
- Massa da HML: Ademir Pereira (`mot_001`) e os demais motoristas com viagens no dia; AFD fictício de setembro da 047a (`backend/src/test/resources/ponto/AFD-ficticio-setembro.txt`), acrescido no teste das batidas do Rui.
- "Rui Teixeira" (Mecânico) e empresas A e B: criados pelos testes.

## Fora do escopo
- Ponto, escala ou documentos próprios de mecânicos e outros cargos.
- Mudar quem pode ver ou editar operadores (050a).

## Perguntas em aberto
- [x] (não bloqueante) Mecânico bate ponto no Movia? — [DECISÃO] não nesta versão: o pedido manda filtrar o ponto pelo cargo Motorista. Pode virar demanda se o RH pedir.

## Notas do analista
- **Tamanho:** 2,5 a 3 dias, quase tudo em consultas.
- **Arquivos:** `LeituraDoDia`, `ServicoDeEdicao`, `GravacaoNoBanco`, `ServicoDeViagens`, `ComplementoDoDetalhe`, `EdicaoDeLinhas`, `ServicoDeLinhas`, `ServicoDeOcorrencias`, `LeituraDaFrota`, `AlvosDoAviso`, `ServicoDoPonto`, `PrazosDasPendencias`, `ServicoDePendencias`, `ServicoDeEventos`, mais os alertas de documento. Vale um ponto único de "motoristas que dirigem" para os outros módulos, a critério do dev.
- **Ligação:** a 052 (lançar ponto) usa a mesma lista de motoristas.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V73:** função `movia.dirige(cargo_id)` (verdadeiro só para o cargo padrão Motorista), com o RLS de quem chama: o ponto único de "motoristas que dirigem" para as consultas dos vários módulos, sem criar dependência Java entre eles.
- **Backend:** `escala` (`LeituraDoDia`: livres, sugestões, troca e "fora hoje"; a troca para outro cargo é 422), `viagens` (`ServicoDeEdicao`: escolha e correção), `linhas` (`EdicaoDeLinhas`: opções e motorista padrão), `ponto` (`ServicoDoPonto`: importação, lista do mês e espelho), `pendencias` (`AlvosDoAviso` e o aviso), `fadiga` (descanso curto e ligação do evento), `motoristas` (`MotoristasNoInicio`: Início e alertas de documento; `ServicoDeMotoristas`: RN-6 ao deixar de ser Motorista).
- **Frontend:** ficha sem "pode dirigir" nem "Avisar um problema" fora do Motorista; lista com "Ativo" e a opção "Ativos de outros cargos" na Situação; Início contando só Motorista; aviso próprio do Ponto para o CPF de outro cargo.
- **Riscos:** o passado não pode sumir (RN-2): as leituras de viagens, ocorrências, avisos e eventos continuam pelos `left join`, sem filtro; o Ponto mantém quem já tem batida ou ajuste gravado.
## Notas do dev
**Como testar à mão** (perfil local, HML): cadastrar o "Rui Teixeira" como Mecânico (051a).
1. Júlio, Escala do dia: o Rui não está nos livres, nas sugestões nem na troca de motorista de nenhuma viagem.
2. Nova viagem e horário da linha: buscar "Rui" no campo Motorista não acha nada.
3. Patrícia, Ponto: importar um AFD com batidas do CPF 529.982.247-25 junto com as de motoristas: as do Rui não são gravadas e o aviso diz "que não é de um motorista do cadastro".
4. Sr. Lessa, Alertas: nenhuma linha do Rui; a ficha dele mostra "Ativo" (sem o quadro "pode dirigir" e sem "Avisar um problema"), e a aba Documentos aceita anexar.
5. "Avisar um problema" pelo topo, alvo motorista, busca "Rui": nada.
6. Marcela muda o cargo do Ademir Pereira para Mecânico: recusado com "Ademir Pereira está em N viagens a partir de hoje...". Um motorista padrão de horário: "... é o motorista padrão de N horários de linha...".

**Testes por CA**
- CA-1: `OperadoresQueNaoDirigemComOSeedTest.ca1_...` (livres, "fora hoje", candidatos e a troca pela API com 422 "Escolha um motorista.").
- CA-2: `OperadoresQueNaoDirigemComOSeedTest.ca2_...` (sugestões da viagem e opções das linhas); `EdicaoDeLinhasApiTest.ca2_051b_...` (opções e 422 no motorista padrão).
- CA-3: `OperadoresQueNaoDirigemComOSeedTest.ca3_...` (AFD com o CPF do Rui e de dois motoristas da massa; espelho do Rui 404); `PontoComOSeedTest.ca01` (campo novo); `ponto.spec.ts` "051b RN-5".
- CA-4: `OperadoresQueNaoDirigemComOSeedTest.ca4_...` (Alertas); `ficha-do-motorista-051b.spec.ts` (sem o quadro, "Ativo", Documentos); `lista-de-motoristas-051a.spec.ts` "051b RN-3".
- CA-5: `OperadoresQueNaoDirigemComOSeedTest.ca5_...` (alvos e 422 no aviso pela API).
- CA-6: `OperadoresQueNaoDirigemComOSeedTest.ca6_...` (Início sem o Rui); `lista-de-motoristas-051a.spec.ts` "Início sem os outros cargos".
- CA-7: `EdicaoDeLinhasApiTest.ca7_051b_...` (3 viagens, depois 4 horários de linha, e a linha desativada que não conta).
- CA-8: `EdicaoDeLinhasApiTest.ca8_051b_...` (o cargo muda, a viagem concluída continua com o nome, e ele some das opções).
- CA-9: `SoMotoristasNaEscalaIsolamentoTest.ca9_...` (`LeituraDoDia` no contexto de B, consulta nativa e `movia.dirige` com o cargo de A).

**Decisões**
- [DECISÃO] Um ponto único no banco, `movia.dirige(cargo_id)`, em vez de uma API Java do módulo `motoristas`: evita ciclos entre módulos (o Início depende da escala, que depende dos motoristas) e vale com o RLS de quem chama.
- [DECISÃO] Escolher pela API um operador de outro cargo dá 422 "Escolha um motorista." (escala, viagens, linhas e aviso de problema); o id que não existe continua com a mensagem de antes ("Motorista não encontrado.").
- [DECISÃO] Ponto: a lista do mês e o espelho mostram quem tem o cargo Motorista e também quem já tem batida ou ajuste gravado, para o passado não sumir (RN-2). A importação só grava batidas de quem tem o cargo Motorista; o resumo marca o CPF de outro cargo (`outroCargo`) e a tela usa o texto da RN-5.
- [DECISÃO] Fadiga: o descanso curto só olha as viagens de quem tem hoje o cargo Motorista; o evento recebido só se liga ao motorista da viagem se ele tiver o cargo Motorista. Os eventos já gravados não mudam.
- [DECISÃO] Lista de operadores: fora do Motorista, a situação é "Ativo" (neutro) e a Situação ganhou a opção "Ativos de outros cargos", que entra na lista sem filtro (sem ela, os mecânicos sumiriam da lista padrão). O contador "não pode dirigir" só conta Motoristas.
- [DECISÃO] A ficha de quem não é Motorista não mostra "Avisar um problema", porque o aviso só aceita motoristas.
- [DECISÃO] RN-6: o motorista padrão conta os horários da linha vigente (ativa e com "vale até" de hoje em diante); a escala padrão de um turno sem horário cadastrado conta como um.
- Sem e2e novo: criar um mecânico no banco do ponta a ponta mudaria as contagens de outras telas; os CAs estão cobertos pelos testes de integração com a massa da HML.

**Débitos**
- A Escala de um dia passado lê os motoristas pelo cargo de hoje: alguém que deixou de ser Motorista some dos livres desse dia (as viagens continuam com o nome).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela. Verificado pelo dev: `./mvnw verify` completo, lint, testes e build do front e os e2e das telas tocadas na branch atualizada com a `main`.
