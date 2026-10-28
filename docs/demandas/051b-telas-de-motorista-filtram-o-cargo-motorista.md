---
id: 051b
titulo: Fazer escala, viagens, linhas, ponto, fadiga, alertas e avisos considerarem só os operadores com cargo Motorista
status: pronta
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
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
