---
id: 018f
titulo: Confirmar as viagens realizadas no fim do dia, uma a uma ou em lote
status: pronta
prioridade: MVP
depende_de: [018a, 018b, 018d, 032a, 032b, 031]
telas: ["docs/design/atual/Viagens 1b.dc.html: padrão da lista (tabela, pílulas de status, chips), painel 'Detalhes da viagem' (rodapé de ações), painel 'Corrigir' (atraso calculado ao digitar), modais e aviso de rodapé. A tela 'Confirmar o dia' não existe no design e segue esses padrões", "docs/design/atual/Escala.dc.html: modal 'Confirmar troca' / 'Aplicar sugestão nas 3 viagens', como padrão de confirmação de várias viagens de uma vez", "docs/design/atual/Home v2.dc.html: cartão 'Precisa de atenção' e 'Notificações' (031), para o lembrete das viagens sem confirmação"]
perfis: [administrador, diretor, trafego, administrativo, manutencao, motorista, cliente]
migracao: V63 (reservada na trilha "operar sem a massa")
criada_em: 2026-10-14
---

# 018f — Confirmar as viagens realizadas no fim do dia, uma a uma ou em lote

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A avaliação da main de 14/10/2026 mostrou que uma empresa real não consegue operar no Movia: as viagens do dia nascem Programadas (018d e, depois, 018e) e **ninguém as marca como realizadas**. A passagem Programada → Em andamento → Concluída ficou para o app do motorista, que é da fase 2 (HANDOFF §7; 018b, "Fora do escopo"). Sem isso:
- a aba Hoje e o cartão "Viagens de hoje" (018a, 031) nunca contam uma concluída de verdade;
- os relatórios de pontualidade (029) só contam viagens terminadas (concluídas ou não realizadas), e ficam vazios;
- a medição do mês (026d, desta trilha) precisa ler as viagens Concluídas e Não realizadas, os atrasos e os passageiros. Sem confirmação, não há o que medir.

Hoje, o que existe é parcial:
- "Marcar como não realizada", com motivo, uma viagem por vez (018b);
- "Corrigir" a viagem **já Concluída** (018d), que não serve para concluir uma Programada.

[HIPÓTESE] Na rotina, quase todas as viagens saem no horário com o ônibus e o motorista da escala, e o trabalho está nas exceções (HANDOFF §2, "Hipóteses de domínio"). Por isso, conferir viagem por viagem, com todos os campos, seria lento demais para o escritório.

## Objetivo
No fim do dia, quem cuida da operação abre "Confirmar o dia", vê as viagens que já deviam ter terminado, mexe só nas exceções (atraso, passageiros, ônibus ou motorista que fez, não realizada com motivo) e confirma todas de uma vez. Também confirma uma viagem sozinha pelo painel dela. Viagem de dia anterior esquecida aparece como aviso no Início.

## Histórias
- Como tráfego, quero confirmar as 40 viagens de hoje de uma vez, marcando só as 3 que atrasaram e a 1 que não saiu, para fechar o dia em poucos minutos.
- Como diretor, quero registrar que a extra das 17:40 foi feita pela van 1018 com o Anderson, e não pela 1016 da escala, para a medição e o histórico contarem quem fez de verdade.
- Como administrativo, quero confirmar a viagem que o motorista me avisou por telefone, sem esperar o fim do dia.
- Como diretor, quero ser avisado quando ficaram viagens de ontem sem confirmação, para a medição do mês não sair furada.

## Regras de negócio

**Quem entra na confirmação**

- **RN-1** **Viagem a confirmar:** status Programada ou Em andamento, não excluída (018b, RN-10), com **chegada prevista até agora** (D, hora em `America/Sao_Paulo`). Para os dias antes de D, todas as Programadas e Em andamento do dia entram. As Concluídas, Não realizadas e Canceladas não entram: já têm desfecho. _(fonte: pedido da coordenação, "lista as viagens programadas que já passaram do horário"; 018a, RN-2; [HIPÓTESE] na fronteira "chegada prevista")_
- **RN-2** **Viagem sem chegada prevista** (a massa antiga não tem) usa a saída prevista na RN-1. Viagem sem nenhum dos dois horários previstos não entra na tela e aparece em "Notas do dev" se existir. _(fonte: 018a, RN-5; [HIPÓTESE])_

**A tela "Confirmar o dia"**

- **RN-3** **Onde fica:**
  - na aba Hoje de Viagens (032a), no cabeçalho, o botão de contorno "Confirmar o dia", com o número de viagens a confirmar entre parênteses ("Confirmar o dia (38)"). Sem nenhuma a confirmar em D nem antes, o botão fica com "Nada a confirmar" e desabilitado;
  - a tela abre em `/viagens/confirmar?data=AAAA-MM-DD` (sem `data`, o dia D), com o título "Confirmar as viagens de ter 06/10/2026" e a linha de apoio "Confira só o que foi diferente do previsto. O resto será confirmado como realizado no horário.";
  - acima da tabela, quando houver viagens a confirmar em dias antes de D, a faixa laranja "Ainda há viagens sem confirmação em outros dias:" com um link por dia ("seg 05/10 (3)", "sex 02/10 (2)"), do mais antigo para o mais novo.

  _(fonte: padrão de lista e de botões do design 1b e do revamp: "contorno navega, vermelho resolve"; [HIPÓTESE] nos textos)_
- **RN-4** **Tabela**, no padrão de lista de Viagens (032a), pela saída prevista, uma linha por viagem a confirmar (RN-1) do dia escolhido, com as colunas:

  | Coluna | Conteúdo | Muda? |
  |---|---|---|
  | (caixa de seleção) | marcada por padrão; desmarcada, a viagem fica como está, para depois | sim |
  | Nº | "037" | não |
  | Linha / Cliente | "402 volta · Atlas Log" | não |
  | Saída | prevista "18:05" e o campo da saída real, preenchido com a prevista | sim |
  | Chegada | prevista "18:30" e o campo da chegada real, preenchido com a prevista | sim |
  | Atraso | calculado ao digitar (RN-8): "—", "+15 min" em laranja ou "+15 min" em vermelho acima da tolerância | não |
  | Passageiros | o campo dos embarcados, preenchido com os previstos, e "/ 20" ao lado | sim |
  | Ônibus | o da viagem, com "trocar" ao lado (RN-10) | sim |
  | Motorista | o da viagem, com "trocar" ao lado (RN-10) | sim |
  | Resultado | pílulas "Realizada" (marcada por padrão) e "Não realizada" | sim |

  A linha que a pessoa mudou ganha fundo amarelo-claro e o selo "alterada". "Não realizada" esconde os campos de horário, passageiros, ônibus e motorista da linha e abre, abaixo dela, o campo "Motivo (obrigatório)" (RN-9). A viagem Em andamento (só na massa) mostra a saída real gravada, que pode ser corrigida. _(fonte: design 1b, tabela e pílulas; HANDOFF §2, "o trabalho está nas exceções"; [HIPÓTESE] no layout, que não existe no design)_
- **RN-5** **Filtros e atalhos:** busca por nº, linha, ônibus ou motorista, e o filtro Cliente, como na 032a, sem mexer nas seleções já feitas. Acima da tabela: "Marcar todas" e "Desmarcar todas" (só as visíveis com o filtro). _(fonte: 032a; [HIPÓTESE])_
- **RN-6** **Rodapé fixo** com o resumo do que vai ser gravado: "38 selecionadas · 35 realizadas no horário · 2 com atraso · 1 não realizada · 2 alteradas", e o botão vermelho "Confirmar 38 viagens" ("Confirmar 1 viagem" no singular). O botão fica desabilitado, com a dica em laranja ao lado, enquanto:
  - nenhuma viagem está selecionada ("Selecione ao menos uma viagem.");
  - uma não realizada está sem motivo ("Falta o motivo da viagem 015.");
  - um horário ou um número está inválido ("Confira a chegada real da viagem 037.");
  - há aviso de medição sem "Estou ciente" (RN-14).

  _(fonte: padrão de rodapé com dica do design 1b, 032b RN-12; [HIPÓTESE] nos textos)_
- **RN-7** **Modal de confirmação**, no padrão dos modais do design 1b (032b, RN-15):
  - título "Confirmar 38 viagens de ter 06/10?";
  - as linhas "35 realizadas no horário previsto.", "2 realizadas com atraso: 037 (+15 min), 041 (+8 min).", "1 não realizada: 015 (Motorista faltou sem aviso).", "Ônibus ou motorista diferente da escala: 053 (van 1018, Anderson Rodrigues)." (só as linhas que têm viagem);
  - "As viagens não selecionadas continuam programadas.";
  - os botões "Voltar" e "Confirmar viagens" (vermelho).

  Depois de gravar, a tela volta para a tabela, que mostra só o que ficou a confirmar (ou "Nenhuma viagem a confirmar neste dia." com o link "Voltar para Viagens"), e aparece o aviso de rodapé "✓ 38 viagens de 06/10 confirmadas · entram na medição do mês". _(fonte: design Escala.dc.html, modal "Confirmar troca"; 032b, RN-20; [HIPÓTESE] nos textos)_

**O que cada desfecho grava**

- **RN-8** **Realizada** = status passa a Concluída, com:
  - saída real e chegada real (as previstas, se ninguém mudou). A chegada antes da saída vai para o dia seguinte (ADR-030, ampliação da 018d);
  - passageiros embarcados (os previstos, se ninguém mudou), inteiro de 0 a 99;
  - atraso = chegada real − chegada prevista, em minutos, nunca menor que 0, a mesma conta da 018d, RN-9. "Atrasada" e "acima da tolerância" seguem a 018a, RN-3;
  - com atraso maior que 0, o campo opcional "Motivo do atraso" (até 300 caracteres), gravado no motivo da viagem, que é o que a 029 agrupa e o painel mostra em "Atraso de 15 min — {motivo}" (032b, RN-6);
  - quem confirmou, quando e se os horários e os passageiros foram **informados** ou **assumidos do previsto** (RN-16).

  Km inicial e final ficam como estão (vazios na viagem nova). Os trechos não mudam. _(fonte: 018d, RN-8 e RN-9; 029; HANDOFF §6, regra 6; [HIPÓTESE] em assumir o previsto)_
- **RN-9** **Não realizada** = a mesma regra da 018b, RN-6: status Não realizada, motivo obrigatório de 3 a 300 caracteres, atraso 0 e os dados reais vazios. A tela oferece, como atalho que preenche o texto, as pílulas "Motorista faltou", "Ônibus quebrou" e "Cliente não liberou" [HIPÓTESE nos atalhos], e o texto pode ser editado. _(fonte: 018b, RN-6; ADR-010)_
- **RN-10** **Ônibus e motorista que fizeram:** "trocar" abre a lista de escolha dos ônibus e motoristas **ativos** da empresa, como no "Corrigir" da 018d (RN-8), **sem checar disponibilidade**, porque a viagem já aconteceu. A troca:
  - grava o novo ônibus ou motorista na viagem;
  - **não** entra em `escala_alteracao` nem em "Enviar alterações" (015c), como a correção da 018d (ADR-030), porque registra o que aconteceu e não é uma ordem para o motorista;
  - não cria trecho: troca no meio da viagem continua fora (ver "Fora do escopo").

  _(fonte: 018d, RN-8; ADR-030, ampliação da 018d)_
- **RN-11** **Validações**, iguais na tela e na API (422 com o nº da viagem, o campo e a frase):
  - saída real e chegada real em HH:mm, obrigatórias na realizada;
  - a chegada real não pode ser depois de agora ("A chegada real da viagem 037 é depois de agora.");
  - passageiros embarcados de 0 a 99;
  - ônibus e motorista ativos e da empresa;
  - motivo da não realizada de 3 a 300 caracteres ("Informe o motivo da viagem 015.").

  _(fonte: 018d, RN-1 e RN-8; [HIPÓTESE] na chegada até agora)_

**Lote: tudo ou nada**

- **RN-12** **Uma confirmação, uma transação.** As viagens selecionadas são gravadas juntas pelo caminho de gravação das viagens (ADR-030, `GravacaoDeViagens`), cada uma com a sua entrada no histórico. Se qualquer uma for recusada (validação, situação ou versão), **nenhuma muda**, e a resposta diz quais e por quê. _(fonte: ADR-030, ampliação da 015b: "várias viagens numa confirmação rodam numa transação só")_
- **RN-13** **Outra pessoa mudou antes.** A tela envia a versão de cada viagem (ADR-030, V43). Se alguma mudou desde que a tela abriu (cancelada, confirmada por outra pessoa, ônibus trocado na escala), a API recusa o lote com 409 e a mensagem "A viagem 037 mudou enquanto você conferia (agora: Concluída). Nada foi gravado.", uma linha por viagem. A tela recarrega a lista, **mantém o que a pessoa preencheu** nas viagens que não mudaram e tira as que já não estão a confirmar. _(fonte: 018b, RN-14; 018d, RN-14; [HIPÓTESE] em manter o preenchido)_
- **RN-14** **Aviso de medição já enviada.** Se o dia escolhido é de um mês cuja medição de algum dos contratos das viagens selecionadas já saiu para o cliente (018b, RN-15: enviada, aprovada, faturada ou contestada), a tela mostra, acima do rodapé, a faixa laranja com o texto da API ("Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.") e a caixa "Estou ciente". A API recusa o lote sem a ciência (409), e a ciência fica no histórico de cada viagem afetada. A medição gravada não muda: a geração é da 026d. _(fonte: 018b, RN-15; 018d, RN-13)_
- **RN-15** **Tamanho do lote:** até 200 viagens por confirmação; acima disso, a API responde 422 "Confirme no máximo 200 viagens de uma vez.". _(fonte: [HIPÓTESE]; a massa tem 53 viagens por dia)_

**Rastro**

- **RN-16** **A viagem guarda a confirmação** (migração V63): quem confirmou, quando e se os horários reais e os passageiros foram informados pela pessoa ou assumidos do previsto. A 026d e os relatórios podem, assim, distinguir "confirmada no previsto" de "horário anotado". Na tela, o painel da viagem mostra, nos fatos (032b, RN-5), "Confirmada por Júlio Ramos em 06/10/2026, 19:12 · horários do previsto" ou "· horários informados". As viagens da massa já Concluídas não têm confirmação e não mostram o fato. _(fonte: ADR-010; HANDOFF §6, regra 13; pedido da coordenação: a 026d lê o que esta demanda grava; [HIPÓTESE] no texto)_
- **RN-17** **Histórico** (ADR-019, ADR-030), uma entrada por viagem, na mesma transação, com `detalhe.acao = confirmacao` e, no lote, o identificador e o tamanho do lote:

  | Desfecho | Frase no histórico | Linhas "antes → depois" |
  |---|---|---|
  | Realizada no previsto | "Confirmou a viagem como realizada (no horário previsto)" | Status: Programada → Concluída; Saída real: — → 18:05; Chegada real: — → 18:30; Embarcados: — → 20 |
  | Realizada com mudança | "Confirmou a viagem como realizada" | as mesmas, mais Atraso: 0 → 15, Motivo, Ônibus: 1016 → 1018, Motorista: Paulo Barbosa → Anderson Rodrigues, quando mudam |
  | Não realizada | "Marcou como não realizada (Motorista faltou sem aviso)" (a frase da 018b) | Status: Programada → Não realizada; Motivo: — → "Motorista faltou sem aviso" |

  Quando veio de um lote, a entrada mostra abaixo, em cinza, "Confirmada junto com outras 37 viagens de 06/10". A ciência do aviso de medição vai em `detalhe.medicao` (ADR-030). _(fonte: 018b, RN-11 e RN-12; 018d, RN-12; ADR-030)_

**Uma a uma, pelo painel**

- **RN-18** No painel da viagem (032b), para a viagem a confirmar (RN-1) e para quem pode (RN-21), o rodapé ganha **"Confirmar viagem"** como primeira ação (vermelho). Ele abre o modal "Confirmar a viagem 037 de 06/10?" com os mesmos campos de uma linha da tabela (RN-4: saída e chegada reais, atraso calculado, motivo do atraso, embarcados, ônibus e motorista, e "Realizada" / "Não realizada"), já preenchidos com o previsto, o aviso de medição quando houver e os botões "Voltar" e "Confirmar". A gravação é a mesma do lote, com uma viagem só, e o aviso de rodapé é "✓ Viagem 037 confirmada como realizada" ou "Viagem 015 marcada como não realizada · continua na medição como falta" (032b, RN-19). "Marcar como não realizada" continua no rodapé, como na 032b. _(fonte: pedido da coordenação; 032b, RN-8; [HIPÓTESE] nos textos)_
- **RN-19** A viagem Programada de D com chegada prevista ainda no futuro **não** tem "Confirmar viagem", e a API recusa com 409 "A viagem 037 ainda não chegou pelo horário previsto (18:30).". Viagem de data futura também é recusada. _(fonte: RN-1; [HIPÓTESE])_

**Em andamento**

- **RN-20** **O escritório não passa por Em andamento.** A confirmação leva a viagem direto de Programada a Concluída (ou Não realizada). Em andamento continua existindo como status gravado, para o app do motorista (fase 2) e para a massa:
  - a viagem Em andamento da massa também pode ser confirmada (Em andamento → Concluída), com a saída real que já tem; ela **não** pode virar Não realizada pela confirmação, porque já saiu (018b, RN-2), e a pílula "Não realizada" fica desabilitada, com a dica "Esta viagem já saiu.";
  - nada passa a Em andamento sozinho com o relógio (018a, RN-8). Por isso, numa empresa real sem o app, o indicador "em andamento" da aba Hoje e o quadro "em viagem" do Início (031, RN-11) mostram 0. Isso é esperado nesta demanda (ver P-2).

  _(fonte: pedido da coordenação, recomendação "o escritório não precisa passar por Em andamento"; HANDOFF §6, regra 6; 018a, RN-8)_

**Perfis**

- **RN-21** Quem confirma:

  | Ação | administrador | diretor | trafego | administrativo | manutencao, motorista, cliente |
  |---|---|---|---|---|---|
  | Ver "Confirmar o dia" e confirmar (realizada e não realizada, no lote e no painel) | sim | sim | sim | sim | não (403) |
  | Receber o lembrete do Início (RN-23) | sim | sim | sim | sim | não |

  O administrativo confirma porque registrar o que aconteceu é trabalho de escritório; as outras ações da 018b e da 018d (cancelar, excluir, criar, editar, corrigir) continuam como estão. Para quem não pode, o botão "Confirmar o dia" e o "Confirmar viagem" não aparecem, e a API responde 403 sem mudar nada. A admin do sistema entra como `administrador` (007) e aparece no histórico como "Equipe Movia". _(fonte: pedido da coordenação, "quem confirma é o escritório (tráfego/administrativo/diretor/administrador)"; 018a, RN-6)_

**Efeitos nas outras telas** (sem mudar as regras delas)

- **RN-22** A viagem confirmada passa a contar, pelas regras que já existem:
  - aba Hoje e cartão "Viagens de hoje" (018a, 031): concluídas, atrasadas e não realizadas; a barra da linha do tempo fica verde ou vermelha;
  - Escala (015a): a viagem Concluída ou Não realizada deixa de entrar nos conflitos e nos livres, porque a escala só considera Programada e Em andamento;
  - aba Já aconteceram (032a, CA-5): as concluídas de hoje já entram nela;
  - Relatórios (029): realizadas, não realizadas, atrasos e motivos;
  - Medição (026d): lê as Concluídas e Não realizadas, os atrasos, os passageiros e a marca da RN-16.

  _(fonte: 018a; 015a, RN-4; 029; 032a; trilha "operar sem a massa")_

**Viagens esquecidas**

- **RN-23** **Lembrete no Início.** Quando há viagens a confirmar (RN-1) com data **antes de D**, o módulo de viagens contribui com um item em "Precisa de você agora" (ADR-027), que aparece no cartão "Precisa de atenção" e nas "Notificações" do Início (031, RN-5, RN-6 e RN-10):
  - texto: "5 viagens de ontem sem confirmação." quando todas são de D−1; "1 viagem de ontem sem confirmação."; com mais de um dia, "12 viagens de dias anteriores sem confirmação (a mais antiga de sex 02/10).";
  - resumo (031, RN-6): "5 viagens sem confirmação" ("1 viagem sem confirmação");
  - severidade **atenção** (amarela); passa a **crítico** (laranja) quando a mais antiga tem 3 dias ou mais [HIPÓTESE];
  - `desde`: a data da viagem mais antiga;
  - ação "Confirmar", que leva a `/viagens/confirmar?data=<dia mais antigo>`.

  As viagens de hoje sem confirmação **não** geram lembrete: o dia ainda não acabou. O item some sozinho quando não sobra nenhuma viagem a confirmar antes de D. Não é uma pendência gravada (016b): é calculado na leitura, como os itens da escala. _(fonte: pedido da coordenação, recomendação de aviso em "Precisa de você agora"; ADR-027; 031)_
- **RN-24** **Alertas** (`/alertas`, 033a) **não** recebe o lembrete: lá ficam os prazos de documentos e da preventiva. O sino do topo segue as Notificações do Início, como já é. _(fonte: 033a; decidido pela coordenação, ver P-1)_

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026 (terça), D−1 = 05/10, D−4 = 02/10 (sexta), D−7 = 29/09. Relógio dos testes às **20:00 de D**, salvo indicação. Usuário `julio.ramos@exemplo.com.br` ("Júlio Ramos", tráfego), salvo indicação. "N" é o número de viagens Programadas e Em andamento de D com chegada prevista até 20:00 no seed, que o dev confere e anota em "Notas do dev".

**Tela e lote**
- **CA-1** (abrir o dia) Dado a aba Hoje de Viagens, Então o cabeçalho tem "Confirmar o dia (N)". Quando Júlio clica, Então abre `/viagens/confirmar` com "Confirmar as viagens de ter 06/10/2026", N linhas pela saída prevista, todas selecionadas e com "Realizada", saída e chegada reais iguais às previstas, embarcados iguais aos previstos, e o rodapé "N selecionadas · N realizadas no horário · 0 com atraso · 0 não realizada · 0 alteradas" com "Confirmar N viagens". A 037 (chegada 18:30) está na lista; uma Programada de D com chegada prevista depois das 20:00 não está.
- **CA-2** (só as exceções) Dado a tela do CA-1, Quando Júlio:
  - muda a chegada real da 037 para 18:45 e escreve "Trânsito na BR-040" no motivo do atraso;
  - marca a 015 como "Não realizada" com "Motorista faltou sem aviso";
  - troca, na 053, o ônibus para a van 1018 e o motorista para Anderson Rodrigues;
  - desmarca uma viagem qualquer (X);

  Então a 037 mostra "+15 min" (laranja ou vermelho pela tolerância do contrato da Atlas Log), as três linhas ficam com "alterada", e o rodapé passa a "N−1 selecionadas · N−3 realizadas no horário · 1 com atraso · 1 não realizada · 3 alteradas". Quando clica em "Confirmar N−1 viagens", Então o modal mostra "Confirmar N−1 viagens de ter 06/10?", "1 realizada com atraso: 037 (+15 min).", "1 não realizada: 015 (Motorista faltou sem aviso).", "Ônibus ou motorista diferente da escala: 053 (van 1018, Anderson Rodrigues)." e "As viagens não selecionadas continuam programadas.".
- **CA-3** (gravar) Dado o modal do CA-2, Quando Júlio confirma, Então:
  - aparece "✓ N−1 viagens de 06/10 confirmadas · entram na medição do mês", e a tabela mostra só a X;
  - a 037 está Concluída, com chegada real 18:45, atraso 15 e motivo "Trânsito na BR-040"; a 015 está Não realizada com o motivo; a 053 está Concluída, com a van 1018 e Anderson Rodrigues; a X continua Programada;
  - o histórico da 037 tem "Júlio Ramos · 06/10/2026, 20:00 — Confirmou a viagem como realizada", com "Status: Programada → Concluída", "Chegada real: — → 18:45" e "Atraso: 0 → 15", e "Confirmada junto com outras N−2 viagens de 06/10";
  - o histórico de uma das que não foram mexidas tem "Confirmou a viagem como realizada (no horário previsto)";
  - o painel da 037 mostra "Confirmada por Júlio Ramos em 06/10/2026, 20:00 · horários informados", e o de uma não mexida, "· horários do previsto";
  - a aba Hoje e o cartão "Viagens de hoje" do Início contam as novas concluídas, "1 não realizada" e as atrasadas acima da tolerância, e a Escala não tem mais conflito com a 053 nem com a 037;
  - nenhuma linha nova em `escala_alteracao` pela troca da 053.
- **CA-4** (validações) Dado a tela do CA-1, Quando Júlio marca a 015 como "Não realizada" sem motivo, Então o botão fica desabilitado com "Falta o motivo da viagem 015.". Quando põe a chegada real da 037 em 20:30, Então a dica é "Confira a chegada real da viagem 037.". Dado chamadas diretas à API com chegada real depois de agora, embarcados 120, motivo da não realizada com 2 caracteres ou 201 viagens, Então ela responde 422 com o nº da viagem, o campo e a frase da RN-11 ou da RN-15, e **nenhuma** viagem do lote muda.
- **CA-5** (tudo ou nada e outra pessoa) Dado Júlio com a tela do CA-1 aberta e o diretor que, antes, cancela a X pelo painel (018b), Quando Júlio confirma o lote com a X selecionada, Então recebe 409 com "A viagem X mudou enquanto você conferia (agora: Cancelada). Nada foi gravado.", nenhuma viagem do lote muda, nenhum histórico é gravado, e a tela recarrega sem a X e com as mudanças que Júlio fez nas outras (a 037 com 18:45, a 015 não realizada com o motivo).
- **CA-6** (situações que não entram) Dado chamadas diretas à API de confirmação, Então respondem 409, sem mudar nada:
  - a 004 de D (Concluída) e a V-20260908-010 (Não realizada);
  - a 053 cancelada (018b) e a 001 de D+1 excluída;
  - uma Programada de D com chegada prevista depois de agora ("ainda não chegou pelo horário previsto");
  - a 001 de D+1 (data futura);
  - a 010 de D (Em andamento) como Não realizada.

  Dado a 010 de D na tela, Então a pílula "Não realizada" está desabilitada com "Esta viagem já saiu.". Quando Júlio a confirma como realizada, Então ela fica Concluída com a saída real que já tinha.

**Uma a uma**
- **CA-7** (pelo painel) Dado `patricia.moura@exemplo.com.br` (administrativo), com relógio às 18:40, Quando abre o painel da 037 de D, Então o rodapé tem "Confirmar viagem" e não tem "Editar", "Cancelar viagem" nem "Excluir". Quando confirma com os valores do previsto, Então aparece "✓ Viagem 037 confirmada como realizada", o painel mostra "✓ no horário" e o histórico tem "Patrícia Moura · 06/10/2026, 18:40 — Confirmou a viagem como realizada (no horário previsto)", sem a linha do lote. Dado o painel da 037 de D+1, Então não há "Confirmar viagem".

**Aviso de medição**
- **CA-8** (mês com medição enviada) Dado uma viagem Programada de D−7 (29/09) da linha 202 (Laticínios Vertente, medição "Enviada ao cliente") criada no teste, Quando o diretor abre `/viagens/confirmar?data=2026-09-29`, Então vê a faixa "Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente." e "Estou ciente", e "Confirmar 1 viagem" só habilita com a caixa marcada. Quando confirma, Então o histórico da viagem guarda a ciência e a medição do CT-2025-002 continua igual. Dado a API sem a ciência, Então ela responde 409 com o texto do aviso, e nada muda.

**Esquecidas**
- **CA-9** (lembrete de ontem) Dado 3 viagens Programadas em D−1, criadas no teste, Quando o diretor abre o Início, Então "Precisa de atenção" conta mais 1 com o resumo "3 viagens sem confirmação", e as Notificações têm a linha amarela "3 viagens sem confirmação" / "3 viagens de ontem sem confirmação." que leva a `/viagens/confirmar?data=2026-10-05`. Quando o diretor confirma as 3, Então o item some do Início.
- **CA-10** (vários dias) Dado também 2 Programadas em D−4 (02/10), Então o item é laranja (crítico), com "5 viagens de dias anteriores sem confirmação (a mais antiga de sex 02/10).", e leva a `?data=2026-10-02`. A tela de 06/10 mostra a faixa "Ainda há viagens sem confirmação em outros dias:" com "sex 02/10 (2)" e "seg 05/10 (3)". Dado só Programadas de D com chegada passada, Então não há item no Início. Dado `edson.pires@exemplo.com.br` (manutenção), Então não recebe o item.

**Permissões e isolamento**
- **CA-11** (perfis) Dado `diretor.lessa@`, `marcela.bastos@` (admin da empresa), `julio.ramos@` e `patricia.moura@`, Então todos veem "Confirmar o dia" e confirmam. Dado `equipe.movia@` na IML, Então confirma, e o histórico mostra "Equipe Movia". Dado `edson.pires@` (manutenção), `renata.duarte@` (cliente) e um motorista criado no teste, Quando chamam as rotas da tela, do lote e da confirmação de uma viagem, Então recebem 403, e nada muda.
- **CA-12** (empresas A e B) Dado as empresas A e B, criadas no teste, cada uma com 2 viagens Programadas em D−1, e um `diretor` de B:
  - Quando ele abre a tela de D−1, Então vê só as 2 de B, e o lembrete do Início de B conta 2;
  - Quando manda um lote com uma viagem de B e uma de A, ou confirma pelo id uma viagem de A, Então recebe 404 (ou 422 sem revelar a viagem de A), nada muda em A nem em B, e nenhuma das duas ganha histórico;
  - Quando troca o ônibus de uma viagem de B por um ônibus de A, Então recebe 422, e nada muda.

**Estados**
- **CA-13** (estados) Dado a tela "Confirmar o dia":
  - com a resposta lenta, Então aparecem as linhas-esqueleto e o botão de confirmar desabilitado;
  - com erro ao carregar, Então "Não foi possível carregar as viagens do dia." com "Tentar de novo";
  - sem viagens a confirmar no dia, Então "Nenhuma viagem a confirmar neste dia." com "Voltar para Viagens";
  - com a gravação falhando ou sem conexão, Então o modal fecha, a tabela fica com tudo o que foi preenchido e aparece "Não foi possível salvar. Nada foi alterado. Tente de novo.";
  - para quem não pode, o endereço `/viagens/confirmar` mostra "Acesso não autorizado" (007).

  _(teste de componente)_
- **CA-14** (formatos) Dado a tela, Então as datas aparecem em "dd/mm/aaaa" ou "ter 06/10", os horários em "HH:mm" (24 h), e o campo de horário não aceita "25:00" nem "18:7".

## Dados de teste
Seed local da IML (`R__viagens_ficticias.sql`), D = 06/10/2026, e usuários do `R__usuarios_ficticios.sql`.

| Registro | Situação | CAs |
|---|---|---|
| 037 de D (402 volta, 18:05–18:30, van 1016, Paulo Barbosa, Atlas Log) | Programada | CA-1 a CA-3, CA-5, CA-7 |
| 015 de D (401, 07:05, micro 1012, Thiago Santos) | Programada | CA-2 a CA-4 |
| 053 de D (extra, 17:40–18:20, van 1016, Paulo Barbosa) | Programada, conflito CF-3 com a 037 (015a) | CA-2, CA-3, CA-6 (cancelada pela 018b) |
| Van 1018 e Anderson Rodrigues | reserva e folguista | CA-2, CA-3 |
| 010 de D | Em andamento | CA-6 |
| 004 de D; V-20260908-010 | Concluída; Não realizada | CA-6 |
| 001 de D+1 e 037 de D+1 | Programadas futuras | CA-6, CA-7 |
| Programadas de D−1, D−4 e D−7 (linha 202, Vertente) | **criadas no teste**: a massa não tem Programada antes de D (018b, RN-2) | CA-8 a CA-10, CA-12 |
| Medição CT-2025-002 (setembro, "Enviada ao cliente") | seed da 026 | CA-8 |
| `diretor.lessa@`, `julio.ramos@`, `patricia.moura@`, `marcela.bastos@`, `equipe.movia@`, `edson.pires@`, `renata.duarte@`; empresas A e B e um motorista | seed; criados no teste | CA-7, CA-11, CA-12 |

Se algum registro não estiver no seed como descrito, o dev escolhe outro com a mesma situação e anota em "Notas do dev". A tolerância do contrato da Atlas Log decide se o "+15 min" do CA-2 é laranja ou vermelho: o dev confere e ajusta o texto do teste.

## Fora do escopo
- **Gerar as viagens do dia** a partir da escala padrão: **018e**. Esta demanda confirma as que existem, venham da massa, da 018d ou da 018e.
- **Gerar ou recalcular a medição** e as glosas: **026d**. Aqui só se grava o que ela vai ler.
- **Desfazer a confirmação** e **voltar uma Não realizada para Concluída** (o design 1b permite isso no "Corrigir"). A Concluída errada se corrige pelo "Corrigir" da 018d; a Não realizada errada fica para a demanda própria proposta em "Notas do analista".
- Troca de ônibus **no meio** da viagem (trechos), km inicial e final, lista de passageiros por nome (022), checklist e eventos do app do motorista (fase 2).
- Passar viagens a Em andamento pelo relógio ou pelo escritório, e "em andamento" calculado na leitura (P-2).
- Lembrete no Alertas, no resumo diário por e-mail (020) ou por WhatsApp.
- Cancelar viagem pela tela de confirmação: continua pelo painel (018b), que só cancela a de hoje em diante.
- Exportar o dia, ações em lote fora da confirmação (trocar motorista, cancelar várias) e lançar no passado uma viagem que não existe no sistema (018d, P-1).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Onde aparece o lembrete das viagens esquecidas? — quem responde: Isabela. **Recomendação:** no Início ("Precisa de você agora", que vira o cartão "Precisa de atenção" e as Notificações), com link para a tela do dia; não no Alertas, que é dos prazos.
  - **Decidido pela coordenação em 14/10/2026:** segue a recomendação (RN-23 e RN-24).
- [x] **P-2** (bloqueante? não) Sem o app do motorista, nada fica Em andamento, e o "em viagem agora" do Início mostra 0. Vale calcular "em andamento" pelo relógio (Programada entre a saída e a chegada prevista)? — quem responde: Isabela. **Recomendação:** não nesta demanda. O escritório vai direto de Programada a Concluída; mostrar "em viagem" sem ninguém ter dito que a viagem saiu seria dado inventado. Se a demonstração precisar, vira uma demanda de leitura, sem gravar status.
  - **Decidido pela coordenação em 14/10/2026:** segue a recomendação (RN-20).
- [x] **P-3** (bloqueante? não) Quem confirma? — quem responde: Isabela. **Recomendação:** administrador, diretor, tráfego e administrativo, inclusive "não realizada" dentro da confirmação; as outras ações das 018b e 018d não mudam.
  - **Decidido pela coordenação em 14/10/2026:** segue a recomendação (RN-21).
- [x] **P-4** (bloqueante? não) Na confirmação, os passageiros embarcados vêm preenchidos com os previstos, ou vazios? — quem responde: Isabela. **Recomendação:** preenchidos com os previstos, para o padrão ser "deu tudo certo", e a viagem guarda que o número foi assumido (RN-16), para a 026d não tratar como contagem real.
  - **Decidido pela coordenação em 14/10/2026:** segue a recomendação (RN-4, RN-8 e RN-16).
- [x] **P-5** (bloqueante? não) Lote com uma viagem recusada: grava as outras ou nenhuma? — quem responde: Isabela. **Recomendação:** nenhuma, como a troca em lote da escala (ADR-030), mantendo na tela o que foi preenchido.
  - **Decidido pela coordenação em 14/10/2026:** segue a recomendação (RN-12 e RN-13).
- [ ] **P-6** (bloqueante? não, para a conversa com o diretor) No fim do dia, o senhor (ou alguém do escritório) sabe quais viagens atrasaram ou não saíram? Como fica sabendo: o motorista liga, manda mensagem, entrega uma folha? O senhor anota quantas pessoas embarcaram em cada viagem, ou o cliente não pede isso? — quem responde: diretor do cliente-piloto.

## Notas do analista
- **Tamanho estimado:** M (cerca de 3 dias): uma rota de leitura do dia, uma de gravação em lote (que a confirmação de uma viagem reaproveita), a contribuição do Início, a migração pequena da RN-16, a tela nova e o modal no painel. Se apertar, cortar nesta ordem, cada corte virando item de `docs/polimento.md` ou demanda própria:
  1. "trocar" ônibus e motorista na tela (RN-10): fica o "Corrigir" da 018d depois de confirmar;
  2. "Confirmar viagem" no painel (RN-18): a pessoa usa a tela do dia, que também confirma uma só;
  3. a faixa dos outros dias na tela (RN-3): o caminho fica pelo lembrete do Início;
  4. a severidade crítica com 3 dias (RN-23): tudo amarelo.
- **Demanda seguinte proposta (sem número):** "Corrigir a viagem não realizada" (voltar a Concluída com horários e motivo, como o `fixModel` do design 1b). Sem ela, uma não realizada marcada por engano no lote só pode ser excluída (018b), o que é pior para a medição. Recomendo que entre logo depois desta.
- **Tela sem design.** "Confirmar o dia" não existe no design atual. A demanda segue os padrões de lista, pílulas, rodapé com dica, modal e aviso do design 1b e o padrão de botões do revamp (canto de 10 px; vermelho resolve, contorno navega). O dev registra divergências em `docs/polimento.md`; quando houver design, uma demanda de fidelidade ajusta.
- **Ligação com a trilha "operar sem a massa":**
  - 018e gera as viagens Programadas que esta demanda confirma; as duas não dependem uma da outra para os testes (a massa e as viagens criadas no teste bastam);
  - 026d lê as Concluídas e Não realizadas, o atraso, os embarcados e a marca "assumido do previsto" (RN-16). O nome e a forma das colunas da V63 vão para `docs/decisoes.md` (ampliação da ADR-030), para a 026d ler sem adivinhar;
  - 014c e 014d (cadastros) e 027b (contas) não se cruzam com esta.
- **Caminho de gravação.** Tudo passa por `GravacaoDeViagens` (ADR-030): trava, confere situação e versão, grava só o que mudou e registra o histórico na mesma transação. O lote é uma lista de `alterar` numa transação só, como a troca em lote da 015b.
- **Massa.** A massa não tem Programada antes de D, então os CAs das esquecidas criam as suas. Na virada do dia, o reinício da demonstração (018b, RN-20; 018d, RN-16) desfaz as confirmações feitas nas viagens da massa, como desfaz os cancelamentos: é o comportamento esperado no perfil local.
- **Risco:** a tela de confirmação concentra muitos campos editáveis numa tabela; acessibilidade (rótulos dos campos por linha, ordem do Tab) precisa de cuidado, e entra no teste de componente.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Branch: `demanda/018f-confirmar-viagens-realizadas-no-fim-do-dia`. Migração: V63.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
