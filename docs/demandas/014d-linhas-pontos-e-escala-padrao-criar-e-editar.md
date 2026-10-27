---
id: 014d
titulo: Criar e editar linhas, pontos, horários e escala padrão, e desativar linha
status: em_revisao
prioridade: MVP
depende_de: [014b]
telas: ["PROMPT-DESIGN A5 Contrato (detalhe): aba Linhas e pontos (lista ordenada de pontos, editar a ordem arrastando) e ação 'adicionar linha'", "Cadastros-Clientes.dc.html (só o aviso 'Vamos montar esta parte juntos': sem desenho da lista nem da ficha)", "Cadastros-Onibus.dc.html: padrão do painel lateral Novo / Editar e do Desativar com motivo (como na 006 e na 013b)", "lista e ficha de linhas da 014b"]
perfis: [administrador, diretor, trafego, administrativo, manutencao, motorista, cliente]
migracao: V61
criada_em: 2026-10-14
---

# 014d — Criar e editar linhas, pontos, horários e escala padrão, e desativar linha

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A avaliação da main em 14/10/2026 mostrou que uma empresa real não consegue operar no Movia: linhas, pontos e escala padrão só existem porque vieram do seed, e a tela da 014b é só para ver. A escala padrão foi deduzida das viagens da massa (014b, RN-5 [HIPÓTESE]) e não guarda os horários de cada viagem; os horários só existem dentro das viagens já criadas pelo seed (018c).

Esta demanda faz parte da trilha "operar sem a massa" (014c, 014d, 018e, 018f, 026d, 027b). A 018e vai gerar as viagens do dia a partir do que esta demanda grava. Por isso, além da tela, a 014d define e grava o **molde da viagem**: em que dias, em que horário, com qual ônibus e qual motorista cada linha roda.

Fato do negócio (contexto.md e HANDOFF §2): cliente → contrato → linhas (pontos de embarque em ordem) → turnos → viagens; a ida leva quem entra no turno, a volta traz quem sai. O resto dos detalhes abaixo é [HIPÓTESE], marcado em cada regra.

## Objetivo
O diretor ou o tráfego cadastra uma linha de um contrato, monta os pontos de embarque em ordem, define os horários de ida e volta de cada turno e os dias em que rodam, escolhe o ônibus e o motorista padrão de cada turno e desativa a linha que deixou de rodar, tudo com histórico. O que fica gravado é o molde que a 018e usa para gerar as viagens.

## Histórias
- Como tráfego, quero cadastrar a linha nova que o cliente pediu, com os pontos e os horários, para que as viagens dela passem a ser geradas sem eu montar cada uma.
- Como tráfego, quero trocar o motorista padrão do turno B da linha 101, para que as próximas escalas já saiam com ele.
- Como diretor, quero mudar a ordem dos pontos e incluir um ponto novo, para o motorista seguir o percurso certo.
- Como diretor, quero desativar a linha que o cliente cancelou, com o motivo, sem perder o que já rodou.

## Regras de negócio

**Linha**

- **RN-1** **Nova linha.** O botão **"Nova linha"** (grafite) fica no cabeçalho da lista de linhas (`/cadastros/linhas`), no estado vazio "Nenhuma linha cadastrada ainda." e na aba "Linhas e pontos" da ficha do contrato (já com o contrato escolhido). Ele abre o painel lateral no padrão de Ônibus, com os campos:

  | Campo | Regra |
  |---|---|
  | Contrato | obrigatório; só contratos vigentes ou a iniciar (014a, RN-2), mostrados como "CT-2024-007 — Mineração Pedra Alta". Não muda depois de criada |
  | Código | obrigatório, até 10 caracteres, único na empresa (014b, RN-1). Repetido: "Já existe a linha 101 nesta empresa." |
  | Nome | obrigatório, até 120 caracteres (ex.: "Contagem (Eldorado) → Mina Pedra Alta") |
  | Km por viagem | obrigatório, de 0,1 a 9.999,9, com vírgula decimal |
  | Duração | obrigatória, em minutos, de 1 a 600 |
  | Vale de | obrigatória, dd/mm/aaaa; padrão: hoje ou o início do contrato, o que for maior |
  | Vale até | opcional, dd/mm/aaaa. Vazio = até o fim do contrato |

  _(fonte: 014b, RN-1 e colunas da V19; design A5 "adicionar linha"; [HIPÓTESE] nos limites, no contrato fixo e na vigência da linha)_
- **RN-2** **Vigência da linha** ("Vale de" e "Vale até") é a vigência da escala padrão da linha: só nesses dias a linha gera viagens. Precisa ficar dentro da vigência do contrato, e "Vale até" não pode ser antes de "Vale de". Fora disso, 422 "A linha precisa valer dentro da vigência do contrato (01/03/2024 a 28/02/2027)." Se o contrato for prorrogado (014c), a linha com "Vale até" vazio acompanha. _(fonte: pedido da coordenação; [HIPÓTESE])_
- **RN-3** **Editar a linha.** Na ficha da linha, "Editar" abre o mesmo painel com código, nome, km, duração e vigência. O contrato aparece, mas não muda. Sem motivo. _(fonte: padrão da 006 e da 013b; [HIPÓTESE])_

**Pontos de embarque**

- **RN-4** **Editar os pontos.** Na seção "Pontos de embarque" da ficha, "Editar pontos" põe a lista em modo de edição:
  - cada ponto tem nome (obrigatório, até 120 caracteres), "minutos antes da chegada" (inteiro de 0 a 600) e latitude e longitude (opcionais, aceitam vírgula ou ponto decimal; latitude de −90 a 90, longitude de −180 a 180; ou as duas, ou nenhuma);
  - "Adicionar ponto" acrescenta um ponto antes do destino;
  - a ordem muda arrastando (design A5) ou pelos botões "Subir" e "Descer" de cada ponto, que funcionam pelo teclado;
  - "Remover" tira o ponto da lista;
  - "Salvar pontos" grava a lista inteira de uma vez; "Cancelar" volta ao que estava.

  _(fonte: design A5 "lista ordenada de pontos… editar a ordem arrastando"; colunas da V19; [HIPÓTESE] nos limites)_
- **RN-5** **Coerência dos pontos**, conferida na tela e na API (422 com a frase):
  - pelo menos 2 pontos: a origem e o destino ("A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.");
  - o último ponto é o destino, com 0 minutos; a tela mostra "chegada" no lugar do número (como na 014b);
  - os minutos não aumentam de um ponto para o seguinte ("O ponto 3 não pode ter mais minutos que o ponto 2.");
  - nenhum ponto tem mais minutos que a duração da linha ("O ponto 1 tem 80 min, mais que a duração da linha (75 min).");
  - nomes repetidos na mesma linha são recusados.

  _(fonte: massa (o destino tem 0 min e os minutos descem); [HIPÓTESE] nas recusas)_
- **RN-6** **Ponto com passageiros não sai.** Remover um ponto que tem passageiros ativos (022) é recusado com 422 "O ponto Trevo do Riacho tem 28 passageiros. Ele só sai da linha quando não houver passageiros nele.", com o número lido do banco. Renomear, mudar os minutos, as coordenadas e a ordem é permitido. _(fonte: V33, passageiro aponta para o ponto; 022 não edita passageiros; [HIPÓTESE])_
- **RN-7** **Ponto removido não some.** O ponto removido deixa de aparecer na linha, mas fica gravado, marcado como removido, com quem e quando, e entra no histórico da linha. A ordem dos pontos que ficam é renumerada de 1 em diante. _(fonte: ADR-010; [HIPÓTESE] na forma)_

**Turnos, horários e escala padrão (o molde)**

- **RN-8** **Turnos da linha.** A seção "Turnos e escala padrão" da ficha mostra uma linha por turno que a linha atende, com o código e o horário do turno (do contrato, 014a), o ônibus padrão, o motorista padrão e os horários de ida e de volta. "Adicionar turno" oferece só os turnos do contrato que a linha ainda não atende. Se o contrato não tem turnos, aparece "Este contrato não tem turnos. Cadastre os turnos no contrato antes." e o botão fica desabilitado. Os turnos do contrato não são criados nem editados aqui (014c). _(fonte: 014b, RN-1 "uma escala padrão por turno do contrato"; [HIPÓTESE])_
- **RN-9** **Escala padrão por turno.** Cada turno da linha tem:
  - **ônibus padrão** (prefixo) e **motorista padrão**, cada um opcional. Sem um deles, a ficha mostra "Sem ônibus definido" ou "Sem motorista definido" (como a 014b já faz);
  - só entram ônibus e motoristas ativos da empresa (desativados não aparecem na lista e a API recusa com 422 "Escolha um ônibus ativo." ou "Escolha um motorista ativo.");
  - documentos vencidos, oficina, "pode dirigir" e ausências **não** bloqueiam aqui: o padrão vale por meses, e esses impedimentos são tratados no dia, pela Escala do dia (015a, 015b) e pelas sugestões da 018d. A lista mostra o impedimento de hoje como aviso ao lado do nome (ex.: "1009 — na oficina hoje"), sem impedir a escolha.

  _(fonte: 014b, RN-2; 015a; [HIPÓTESE] em não bloquear)_
- **RN-10** **Horários (as viagens padrão).** Cada turno da linha tem no máximo um horário de **ida** e um de **volta**. Cada horário tem:
  - **saída prevista** em HH:mm (24 h);
  - **chegada prevista** calculada: saída + duração da linha, mostrada e não editável; se passar da meia-noite, aparece com "(+1)" (ex.: "23:30 → 00:45 (+1)");
  - **dias da semana** em que roda (segunda a domingo, pelo menos um marcado), que valem para a **data de saída** daquele horário. Exemplo: a volta do turno C da 101 sai às 06:05 do dia seguinte ao começo do turno, então os dias dela são os da manhã em que ela sai.
  - Ao incluir um horário, os dias vêm marcados pelos dias de operação do contrato quando são "todos os dias", "segunda a sábado" ou "segunda a sexta"; com outro texto, nenhum vem marcado.
  - Turno sem nenhum horário aparece com o selo laranja "Sem horários: não gera viagens".

  _(fonte: massa (cada linha e turno tem uma ida e uma volta, com chegada = saída + duração; 018c, CA-3 "nenhum par repete dia, linha, turno e sentido"); 018d, RN-1 (chegada = saída + duração); [HIPÓTESE] nos dias por horário)_
- **RN-11** **Editar o turno.** "Editar" num turno abre o painel lateral com ônibus padrão, motorista padrão e os dois horários (saída e dias). "Remover turno" tira o turno da linha (com os horários dele), com confirmação; turno com passageiros ativos (022) não sai: 422 "O turno A desta linha tem 35 passageiros. Ele só sai da linha quando não houver passageiros nele.". _(fonte: V33, passageiro aponta para linha e turno; [HIPÓTESE])_
- **RN-12** **O molde que fica gravado, e que a 018e usa.** Para cada linha, o molde de viagem é:
  - a linha (código, contrato, km por viagem e duração) e a vigência dela (RN-2);
  - para cada turno da linha: o ônibus padrão e o motorista padrão (ou "a definir");
  - para cada horário do turno: o sentido (ida ou volta), a saída prevista (HH:mm), os dias da semana e a chegada prevista (saída + duração).

  Num dia X, valem os horários das linhas **ativas**, com X dentro da vigência da linha e da vigência do contrato, e com o dia da semana de X marcado no horário. Cada um vira uma viagem regular com: data X, linha, contrato, turno, sentido, saída e chegada previstas (no dia X, ou no dia seguinte quando passar da meia-noite), km previsto = km por viagem, ônibus e motorista padrão do turno. Feriados, passageiros previstos e o nº da viagem ficam com a 018e. A demanda entrega esse molde numa consulta pública do módulo de linhas ("molde do dia X"), para a 018e não ler as tabelas diretamente. _(fonte: pedido da coordenação; 014b, RN-4; [HIPÓTESE])_
- **RN-13** **Mudar o molde não mexe em viagem já gerada.** Mudar a linha, os pontos, os turnos, os horários, a escala padrão ou a vigência, e desativar a linha, só valem para os dias que ainda não têm viagem gerada. Nenhuma viagem existente muda, qualquer que seja a situação dela. Viagens já geradas (de hoje, de amanhã ou marcadas) mudam pela Escala do dia (015b) ou por Viagens (018d e 018b). Depois de salvar uma mudança de horário, escala padrão, vigência ou desativação, a ficha avisa: "As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam. Para mudá-las, use a Escala do dia ou Viagens.", contando as viagens Programadas da linha de hoje em diante. Sem viagens marcadas, não há aviso. _(fonte: recomendação da coordenação; decidido em 14/10/2026)_

**Desativar e reativar**

- **RN-14** **Desativar linha.** Na ficha, "Desativar linha" (contorno) abre a confirmação com o motivo obrigatório (3 a 300 caracteres) e a data "Última viagem em" (padrão: hoje; não pode ser antes de hoje). A partir do dia seguinte, a linha não gera viagens. A confirmação mostra quantas viagens marcadas a linha tem depois dessa data: "Esta linha tem 8 viagens marcadas depois de 14/10/2026. Elas continuam; cancele em Viagens as que não vão rodar." Nada é cancelado ou apagado automaticamente. _(fonte: ADR-010; padrão do Desativar de Ônibus (006); [HIPÓTESE] na data)_
- **RN-15** **Linha desativada:**
  - aparece na lista só com o filtro "Mostrar desativadas", com o selo cinza "Desativada";
  - a ficha continua aberta, com os pontos, turnos, horários e histórico, e o aviso "Desativada em 14/10/2026: <motivo>";
  - não se edita: "Editar", "Editar pontos" e a edição dos turnos somem, e a API recusa com 409 "Linha desativada não pode ser editada. Reative antes.";
  - não aparece para escolher em "Nova viagem" e "Editar" de Viagens (018d); as viagens que já existem continuam mostrando a linha normalmente;
  - os passageiros dela (022) continuam como estão.

  _(fonte: 006, RN-27 (desativado não se edita); [HIPÓTESE])_
- **RN-16** **Reativar.** "Reativar linha" pede confirmação, sem motivo obrigatório. A linha volta a gerar viagens nos dias ainda não gerados, se a vigência permitir. _(fonte: padrão da 006; [HIPÓTESE])_

**Lista e ficha**

- **RN-17** **Lista de linhas** (014b) ganha a coluna **Situação**: "Ativa", "Sem horários" (selo laranja, quando nenhum turno tem horário) ou "Desativada" (selo cinza, só com o filtro). O contador conta as que estão na tela ("12 linhas"). _(fonte: [HIPÓTESE])_
- **RN-18** **Ficha da linha** ganha a seção (ou aba) **Histórico**, com quem, quando e o antes → depois de cada mudança, no mesmo componente do histórico de Ônibus e Motoristas. _(fonte: ADR-019; design de Cadastros-Onibus)_

**Permissões, histórico e concorrência**

- **RN-19** **Perfis.** Ver continua como na 014b (`administrador`, `diretor`, `administrativo` e `trafego`). Criar, editar, mexer nos pontos, turnos, horários e escala padrão, desativar e reativar ficam com `administrador` (inclui o admin do sistema, ADR-021), `diretor` e `trafego`. O `administrativo` só vê: os botões não aparecem e a API responde 403. `manutencao`, `motorista` e `cliente` recebem 403 em tudo, como na 014b. _(fonte: 014b, RN-3; 018d, RN-15 (quem mexe na operação); decidido pela coordenação em 14/10/2026)_
- **RN-20** **Histórico** (ADR-019), na mesma transação da gravação, na entidade `linha` e com o id da linha, para tudo o que esta demanda grava:
  - criação: os campos preenchidos;
  - edição: só os campos que mudaram, com antes → depois (datas em dd/mm/aaaa, km com vírgula, horários em HH:mm);
  - pontos: incluído (nome e posição), removido (nome), renomeado, minutos, coordenadas e nova ordem (ex.: "Ordem dos pontos: Praça do Eldorado, Av. João César…, Trevo do Riacho → Praça do Eldorado, Trevo do Riacho, Av. João César…");
  - turnos: incluído, removido, ônibus padrão e motorista padrão pelo **rótulo** (prefixo e nome), nunca pelo id, como na ADR-030; "a definir" quando vazio;
  - horários: saída e dias (ex.: "Turno A, ida — saída: 04:35 → 04:40"; "dias: seg a sex → seg a sáb");
  - desativação: com o motivo e a data da última viagem; reativação.

  Salvar sem mudança não grava nada nem registra entrada. _(fonte: ADR-019 e ADR-010)_
- **RN-21** **Edição simultânea.** A linha tem uma versão, que sobe a cada gravação (dados, pontos, turnos, horários, desativar, reativar). Cada gravação manda a versão que a tela abriu; diferente, 409 "Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual." e nada é gravado. _(fonte: padrão da 018d (versão da viagem) e da 010)_
- **RN-22** **Multiempresa.** As tabelas e colunas novas têm `empresa_id`, RLS forçado e índice começando por `empresa_id`. Ônibus, motorista, contrato e turno escolhidos precisam ser da empresa da sessão; de outra empresa, a API responde como se não existissem (422 na escolha, 404 na linha). _(fonte: regras.md; 001)_

**Seed**

- **RN-23** **Seed local da IML** passa a ter o molde completo, gerado pelo script do seed de linhas, sem mudar ids nem os dados que a 014b já tinha:
  - os horários vêm das 52 viagens regulares de hoje da massa (a 053 é extra e não entra): sentido e saída de cada linha e turno (ex.: 101 A ida 04:35, A volta 14:05, B ida 12:35, B volta 22:05, C ida 20:35, C volta 06:05);
  - os dias de cada horário vêm dos dias de operação do contrato (Pedra Alta e Vida Plena todos os dias; Vertente segunda a sábado; Ferrovale e Atlas segunda a sexta), como na 018c, RN-1;
  - "Vale de" = início do contrato e "Vale até" vazio; todas ativas.

  Assim, a 014b, RN-5 [HIPÓTESE], deixa de ser dedução: a escala padrão passa a ser dado gravado. _(fonte: massa; 018c; [HIPÓTESE] nos dias por contrato)_

## Critérios de aceite
Dados: seed local da IML; nos testes, D = 06/10/2026 (terça). Usuários: `diretor.lessa@exemplo.com.br` e os demais perfis do seed; empresas A e B criadas no teste para o isolamento.

- **CA-1** (criar) Dado o tráfego, Quando abre Linhas e clica em "Nova linha", preenche contrato CT-2025-009 (Atlas), código "403", nome "Betim (Centro) → CD Atlas", km "38,5", duração "50" e "Vale de" 15/10/2026, e salva, Então a ficha da 403 abre com esses dados ("38,5 km", "50 min", "Vale de 15/10/2026 até o fim do contrato"), a lista mostra 13 linhas e a 403 com o selo "Sem horários", e o histórico da linha tem a criação com o autor e os campos.
- **CA-2** (validações da linha) Dado o painel de nova linha, Quando o código é "101", Então aparece "Já existe a linha 101 nesta empresa." e nada é gravado; Quando "Vale de" é 01/01/2024 no CT-2024-007, Então 422 com "A linha precisa valer dentro da vigência do contrato (01/03/2024 a 28/02/2027)."; Quando km, duração, nome ou contrato estão vazios, Então o botão salvar recusa com a mensagem no campo, e a API responde 422 com a mesma frase. Contratos encerrados não aparecem na lista de contratos.
- **CA-3** (pontos: incluir, reordenar e remover) Dado a ficha da 101 em "Editar pontos", Quando o diretor adiciona "Rodoviária de Contagem" com 70 min depois da Praça do Eldorado, move "Posto da BR-040 (km 530)" para cima com "Subir", e salva, Então a lista mostra 6 pontos na nova ordem, com a portaria da mina por último como "chegada", e o histórico registra a inclusão e a nova ordem. Quando remove esse ponto novo e salva, Então ele some da lista, os demais ficam numerados de 1 a 5, e o histórico registra a remoção com o nome; o ponto continua gravado como removido no banco.
- **CA-4** (pontos: coerência e passageiros) Dado a 101 em "Editar pontos", Quando o diretor:
  - remove "Trevo do Riacho" e salva, Então recebe "O ponto Trevo do Riacho tem N passageiros. Ele só sai da linha quando não houver passageiros nele." (N lido do banco) e nada muda;
  - põe 80 min no primeiro ponto (duração 75), Então recebe "O ponto 1 tem 80 min, mais que a duração da linha (75 min).";
  - põe no ponto 3 mais minutos que no ponto 2, Então recebe "O ponto 3 não pode ter mais minutos que o ponto 2.";
  - preenche só a latitude de um ponto, ou latitude 95, Então recebe a recusa no campo;
  - deixa só um ponto, Então recebe "A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.".

  Em todos os casos, a API recusa com 422 e a mesma frase quando chamada direto.
- **CA-5** (escala padrão) Dado a 101, turno B, Quando o tráfego troca o motorista padrão para Cícero Valadares e o ônibus padrão para 1009 (que aparece com "na oficina hoje", sem bloquear), e salva, Então a ficha mostra o turno B com 1009 e Cícero Valadares, o histórico registra "ônibus padrão: 1001 → 1009" e o motorista pelo nome (antes → depois), e a ficha avisa "As N viagens já marcadas desta linha (até dd/mm/aaaa) não mudam. Para mudá-las, use a Escala do dia ou Viagens.". Quando a API recebe um ônibus desativado (criado no teste), Então responde 422 "Escolha um ônibus ativo.".
- **CA-6** (viagens já geradas não mudam) Dado as viagens Programadas da 101 de D+1 a D+7 do seed (018c), Quando o diretor muda o ônibus padrão do turno A, a saída da ida do turno A para 04:40 e os dias desse horário, Então nenhuma viagem existente muda (veículo, motorista, horários e situação iguais, conferidos no banco antes e depois), nem a de hoje.
- **CA-7** (horários) Dado a 403 do CA-1 com o turno ADM adicionado, Quando o tráfego inclui a ida às 07:10 e a volta às 17:20 e não mexe nos dias, Então os dias vêm marcados de segunda a sexta (dias do CT-2025-009), a chegada aparece como 08:00 e 18:10, e o selo "Sem horários" some. Dado a 101 (75 min), Quando o painel do turno C muda a saída da ida para 23:30, Então a chegada aparece "00:45 (+1)" antes de salvar. Quando tenta um segundo horário de ida no mesmo turno, ou um horário sem nenhum dia marcado, Então é recusado com a mensagem no campo e 422 na API. Quando o contrato não tem turnos (contrato criado no teste), Então aparece "Este contrato não tem turnos. Cadastre os turnos no contrato antes." e "Adicionar turno" fica desabilitado.
- **CA-8** (remover turno) Dado a 101, Quando o diretor remove o turno A, que tem passageiros, Então recebe "O turno A desta linha tem N passageiros. Ele só sai da linha quando não houver passageiros nele." e nada muda. Dado a 403 do CA-7, Quando remove o turno ADM (sem passageiros) e confirma, Então o turno e os dois horários somem, o selo "Sem horários" volta e o histórico registra a remoção com os horários que ele tinha.
- **CA-9** (molde do dia, para a 018e) Dado o seed, Quando a consulta pública do molde é chamada para 07/10/2026 (quarta), Então devolve 52 viagens; para 10/10/2026 (sábado), 36; para 11/10/2026 (domingo), 28, os mesmos números da 018c, CA-3. Cada item traz linha, contrato, turno, sentido, saída e chegada previstas (a chegada no dia seguinte quando passa da meia-noite), km previsto e ônibus e motorista padrão, e a 101 A ida de 07/10/2026 sai às 04:35, chega às 05:50, com o 1001 e Ademir Pereira. Uma linha desativada com última viagem em 08/10/2026 entra no molde de 08/10 e não entra no de 09/10. Uma linha com "Vale de" 15/10/2026 não entra no molde de 14/10/2026.
- **CA-10** (desativar e reativar) Dado a 104, Quando o diretor clica em "Desativar linha", Então a confirmação mostra quantas viagens marcadas ela tem depois da data escolhida e pede o motivo; sem motivo, ou com menos de 3 caracteres, não confirma (a API responde 422 "Informe o motivo."). Quando confirma com "Cliente encerrou a rota de Itabirito" e última viagem hoje, Então:
  - a 104 some da lista e volta com "Mostrar desativadas", com o selo "Desativada";
  - a ficha mostra "Desativada em dd/mm/aaaa: Cliente encerrou a rota de Itabirito" e não tem "Editar", "Editar pontos" nem edição de turnos; a API de edição responde 409 "Linha desativada não pode ser editada. Reative antes.";
  - as viagens marcadas da 104 continuam Programadas, e a 104 não aparece na escolha de linha de "Nova viagem" (018d);
  - o histórico tem a desativação com o motivo e a data.

  Quando o diretor reativa, Então a 104 volta à lista como "Ativa", editável, e o histórico registra a reativação.
- **CA-11** (edição simultânea) Dado o diretor e o tráfego com a ficha da 101 aberta, Quando o tráfego salva uma mudança e depois o diretor salva outra a partir da tela antiga, Então o diretor recebe 409 "Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual." e nada do diretor é gravado.
- **CA-12** (permissão) Dado o `administrativo`, Quando abre Linhas e a ficha da 101, Então vê tudo, mas não vê "Nova linha", "Editar", "Editar pontos", "Adicionar turno", "Desativar linha" nem "Reativar linha", e cada rota de gravação responde 403. Dado `manutencao`, `motorista` e `cliente`, Quando chamam as rotas de leitura e de gravação, Então recebem 403. Dado o admin do sistema na IML, Quando cria uma linha, Então consegue, e o histórico mostra o nome dele.
- **CA-13** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um contrato, uma linha, um ônibus e um motorista, Quando um usuário de B:
  - edita, desativa, mexe nos pontos ou nos turnos da linha de A, Então recebe 404 e nada muda em A;
  - cria uma linha em B apontando para o contrato de A, ou põe o ônibus ou o motorista de A como padrão na linha de B, Então recebe 422 e nada é gravado;
  - pede o molde do dia, Então só recebe as viagens de B.

  O `CatalogoRlsTest` cobre as tabelas novas.
- **CA-14** (estados) Dado a lista e a ficha:
  - carregando: esqueleto, como na 014b;
  - erro ao carregar: "Tentar de novo", como na 014b;
  - vazio: "Nenhuma linha cadastrada ainda." com o botão "Nova linha" para quem pode criar, e sem o botão para o `administrativo`;
  - ficha de linha sem pontos: "Nenhum ponto cadastrado ainda." com "Editar pontos";
  - ficha de linha sem turnos: "Nenhum turno nesta linha ainda. Sem turnos, a linha não gera viagens." com "Adicionar turno";
  - erro ao salvar (falha de rede ou 500): o painel ou o modo de edição continua aberto com o que foi digitado, com "Não foi possível salvar. Tente de novo.", e nada parcial fica gravado (a lista de pontos é gravada inteira ou nada).
- **CA-15** (seed) Dado o seed local, Então a IML tem 12 linhas ativas, 50 pontos, 26 turnos com escala padrão e 52 horários, com os dias da RN-23 e "Vale de" igual ao início do contrato; a ficha da 101 mostra os turnos A, B e C com os horários do exemplo da RN-23; e o script do seed gera o mesmo arquivo de novo. Os testes da 014b continuam passando.

## Dados de teste
Do `docs/design/dados-ficticios.json` (via seed local da IML):
- **Linha 101** (`lin_101`, CT-2024-007, 62 km, 75 min, pontos `pto_101_1` a `pto_101_dest`): CA-3, CA-4, CA-5, CA-6, CA-8, CA-9, CA-11 e CA-15. "Trevo do Riacho" (`pto_101_3`) tem passageiros (CA-4); o turno A tem passageiros (CA-8, ex.: `pas_0001`).
- **Viagens da 101 de hoje** (V-20261006-003 A ida 04:35, -026 A volta 14:05, -018 B ida 12:35, -046 B volta 22:05, -040 C ida 20:35, -010 C volta 06:05): horários do seed (RN-23, CA-9, CA-15).
- **Marcadas da 101 de D+1 a D+7** (018c): CA-5 e CA-6.
- **CT-2024-007** (vigência 01/03/2024 a 28/02/2027): CA-2.
- **CT-2025-009 Atlas** (`ctr_004`, turno ADM, segunda a sexta; linhas 401 e 402): CA-1 e CA-7.
- **Linha 104** (`lin_104`, Itabirito): CA-10.
- **Ônibus 1001 e 1009; motoristas Ademir Pereira (`mot_001`) e Cícero Valadares (`mot_002`)**: CA-5 e CA-9.
- **Criados no teste:** empresas A e B (CA-13), ônibus desativado (CA-5), contrato sem turnos (CA-7).

## Fora do escopo
- Criar e editar clientes, contratos e os turnos do contrato (014c).
- Gerar as viagens a partir do molde, feriados, passageiros previstos e nº da viagem gerada (018e).
- Mudar viagens já geradas a partir do molde (RN-13): isso é Escala do dia (015b) e Viagens (018d).
- Mais de um horário de ida ou de volta no mesmo turno da linha, ou mais de um ônibus no mesmo turno.
- Ônibus ou motorista padrão diferente por horário (ida e volta do mesmo turno usam o mesmo padrão).
- Mudança agendada do molde ("a partir de dd/mm/aaaa vale outro horário"): toda mudança vale para os dias ainda não gerados.
- Aviso de conflito entre linhas no molde (o mesmo ônibus ou motorista padrão em dois horários que se cruzam): a Escala do dia já acusa no dia (015a).
- Duplicar linha (design A5), mapa da linha, escolher o ponto clicando no mapa e endereço com busca (025, 040).
- Trocar o contrato de uma linha.
- Cadastrar, editar ou mover passageiros entre pontos (022 e importação).
- Importar linhas por planilha.

## Perguntas em aberto
- [x] (bloqueante? não) Quem edita linhas e escala padrão? — **Decidido pela coordenação em 14/10/2026:** administrador, diretor e tráfego; o administrativo só vê, como em Viagens (RN-19).
- [x] (bloqueante? não) O que acontece com as viagens já geradas quando a escala padrão muda? — **Decidido pela coordenação em 14/10/2026:** nada; a mudança vale para os dias ainda não gerados, e as já geradas mudam pela Escala do dia ou por Viagens (RN-13).
- [x] (bloqueante? não) Os dias em que roda ficam na linha, no turno ou em cada horário? — **Decidido pela coordenação em 14/10/2026:** em cada horário, pela data de saída, para a volta do turno da noite (que sai na manhã seguinte) não ficar errada (RN-10).
- [x] (bloqueante? não) Ônibus com documento vencido ou na oficina pode ser o padrão? — **Decidido pela coordenação em 14/10/2026:** pode, com aviso; o impedimento é tratado no dia (RN-9).
- [x] (bloqueante? não) Ponto ou turno com passageiros pode sair da linha? — **Decidido pela coordenação em 14/10/2026:** não, enquanto houver passageiros ativos nele (RN-6 e RN-11).
- [ ] (bloqueante? não) Para o diretor do cliente-piloto: "Acontece de uma linha ter dois ônibus saindo no mesmo turno, no mesmo sentido (por exemplo, dois ônibus para levar o pessoal do turno A)? E o ônibus da ida costuma ser o mesmo da volta?" — quem responde: diretor do cliente-piloto. Hoje a demanda assume um horário de ida e um de volta por turno, com o mesmo ônibus; se a resposta for sim, vira demanda nova.
- [ ] (bloqueante? não) Para o diretor do cliente-piloto: "Quando uma linha muda de horário, vocês combinam com o cliente uma data para começar a valer, ou muda no dia seguinte?" — quem responde: diretor do cliente-piloto. Hoje a mudança vale para os dias ainda não gerados; se houver data combinada, vira a mudança agendada (fora do escopo).

## Notas do analista
- **Tamanho.** A demanda fica no limite de ~3 dias: painel da linha, edição da lista de pontos, painel do turno (escala padrão e horários), desativar e reativar, histórico, consulta do molde, migração V61 e o seed. Para caber, ficaram de fora: mais de um horário por turno e sentido, padrão por horário, mudança agendada, conflito entre linhas, duplicar linha e mapa. Se apertar, o primeiro corte é a reativação (RN-16), que pode virar demanda pequena, e depois o "Subir/Descer" ficando só o arrastar (não recomendado, por acessibilidade).
- **Migração V61** (reservada para esta trilha): acrescenta à linha a vigência, a situação (com quem, quando e motivo da desativação) e a versão; ao ponto, a marca de removido (a unicidade da ordem passa a valer só para os pontos não removidos); e cria os horários da linha (turno, sentido, saída e dias). A forma é do dev.
- **Ligação com a trilha:**
  - **014c:** cria os contratos e os turnos que esta demanda usa. Não é dependência dura: o seed já tem os 5 contratos e os 10 turnos. Se a 014c deixar remover um turno do contrato, precisa recusar quando alguma linha ativa o atende.
  - **018e:** deve usar a consulta do molde (RN-12, CA-9) e não ler as tabelas. A 018e decide feriados, passageiros previstos, o nº das viagens e como sabe que um dia "já foi gerado" (RN-13 só garante que esta demanda não toca em viagem nenhuma).
  - **018d:** muda pouco: a escolha de linha passa a deixar de fora as desativadas (CA-10).
  - **026d:** a medição continua vindo das viagens realizadas; o km previsto do molde é o km por viagem da linha.
- **Risco:** com os dias por horário, alguém pode marcar a volta do turno da noite nos mesmos dias da ida e gerar uma volta a mais no sábado de um contrato de segunda a sexta. A ficha mostra os dias de cada horário lado a lado para facilitar a conferência; uma ajuda automática pode entrar no polimento.
- A 014b, RN-5 [HIPÓTESE] deixa de valer depois desta demanda: a escala padrão passa a ser dado gravado (RN-23).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V71** (a V61 da demanda foi usada por outra demanda na `main`; a coordenação reservou a V71):
  - `linha` ganha `vale_de`, `vale_ate`, `ativa`, `desativada_em`, `desativada_por`, `motivo_desativacao`, `ultima_viagem_em` e `versao`, com CHECK da vigência e da desativação. `vale_de` vazio vale o início do contrato (as linhas de antes e as dos testes que inserem direto no banco continuam valendo); a API sempre grava a data.
  - `ponto_embarque` ganha `removido_em` e `removido_por`; a unicidade da ordem passa a ser um índice parcial só dos pontos não removidos.
  - Tabela nova `linha_horario` (turno, sentido, saída e dias em 7 bits; no máximo uma ida e uma volta por turno), com `empresa_id`, RLS forçado, política e índice começando por `empresa_id` (coberta pelo `CatalogoRlsTest`).
- **Backend, módulo `linhas`:**
  - `EdicaoDeLinhas` (interno): criar, editar, salvar a lista de pontos, incluir/editar e remover turno, desativar, reativar, contar as marcadas e o histórico. Cada gravação trava a linha (`for update`), confere a versão, grava tudo ou nada e registra só o que mudou no histórico da entidade `linha` (`RegistroDeHistorico`).
  - Rotas novas em `/api/linhas`: `GET opcoes`, `POST`, `PUT {id}`, `PUT {id}/pontos`, `PUT {id}/turnos/{turno}`, `POST {id}/turnos/{turno}/remover`, `GET {id}/programadas-depois` (sem "marca" no caminho: o `AdminDoSistemaTest` recusa rotas com "admin", "marca" ou "sistema" fora de `/api/plataforma/admins`), `POST {id}/desativar`, `POST {id}/reativar` e `GET {id}/historico`. Gravações só para administrador, diretor e tráfego (`@PreAuthorize` e conferência no serviço).
  - `LinhasDaEmpresa` ganha `moldeDoDia(dia)` (RN-12, para a 018e); a ficha passa a trazer a vigência, a situação, a versão, os turnos do contrato e os horários; o resumo da lista traz `ativa` e `situacao`.
  - Sem ciclo entre módulos: `linhas` define `ViagensMarcadasDasLinhas` (implementada em `viagens`) e `AvisosDaEscalaPadrao` (implementada em `escala`, com a regra de quem está livre da 018d). Os passageiros do ponto e do turno vêm da API pública `PassageirosDaEmpresa`.
- **Viagens (018d):** a opção de linha da "Nova viagem" leva `ativa`; o painel esconde as desativadas, menos a da própria viagem na edição.
- **Seed:** `scripts/gerar_seed_linhas.py` grava "Vale de" = início do contrato e os 52 horários das viagens regulares de hoje da massa, com os dias pelos dias de operação do contrato.
- **Frontend (`frontend/src/app/linhas`):** painel da linha, painel do turno, modal de desativar, modal de confirmação, edição dos pontos na própria ficha (arrastar com o CDK e "Subir"/"Descer"), seções "Turnos e escala padrão" e "Histórico" e as faixas de aviso; na lista, "Nova linha", a coluna Situação e "Mostrar desativadas".

## Notas do dev
Branch: `demanda/014d-linhas-pontos-e-escala-padrao-criar-e-editar`, a partir da `main` de 26/10/2026.

**Como testar manualmente:** com o seed local, entre como `julio.ramos@exemplo.com.br` (tráfego), abra Clientes e linhas › Linhas, clique em "Nova linha", crie a 403 no CT-2025-009, adicione o turno ADM com ida 07:10 e volta 17:20 e confira a chegada 08:00 e 18:10. Na 101, use "Editar pontos" e "Editar" no turno B (o 1009 aparece "na oficina hoje"). Como `diretor.lessa@exemplo.com.br`, desative a 104 e reative. Como `patricia.moura@exemplo.com.br` (administrativo), confira que não há botões de edição.

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | `EdicaoDeLinhasApiTest.ca1_...`; `linhas-014d.spec.ts` "Painel da linha" e "Lista" (Nova linha); e2e `zz-linhas-014d.spec.ts` |
| CA-2 | `ca2_codigoRepetido_vigenciaForaDoContrato_...`; `linhas-014d.spec.ts` "Painel da linha" |
| CA-3 | `ca3_incluiReordenaERemoveOPonto_...`; `linhas-014d.spec.ts` "CA-3" |
| CA-4 | `ca4_pontoComPassageiros_...`; `LinhasComOSeedTest.ca4_...` (N lido do banco); `linhas-014d.spec.ts` "CA-4" (2) |
| CA-5 | `ca5_trocaOnibusEMotoristaPadraoDoTurnoB_...`; `LinhasComOSeedTest.ca5_...` ("na oficina hoje"); `linhas-014d.spec.ts` "CA-5" (2) |
| CA-6 | `ca6_mudarOMoldeNaoMexeEmNenhumaViagemJaGerada`; `LinhasComOSeedTest.ultimo_ca6_...` (marcadas de D+1 a D+7 do seed) |
| CA-7 | `ca7_horariosComChegadaCalculada_...`; `linhas-014d.spec.ts` "Painel do turno" (2) e "CA-7 e CA-14"; e2e |
| CA-8 | `ca8_turnoComPassageirosNaoSai_...` |
| CA-9 | `LinhasComOSeedTest.ca9_...` (52/36/28 e a 101 A ida); `ca9_moldeDoDia_...` (desativada com a última viagem e "Vale de" no futuro) |
| CA-10 | `ca10_desativaComMotivoEData_...`; `linhas-014d.spec.ts` "CA-10" (ficha e modal); e2e |
| CA-11 | `ca11_quemSalvaDepoisAPartirDaTelaAntigaRecebe409...`; `linhas-014d.spec.ts` "RN-3" (409 no painel) |
| CA-12 | `ca12_administrativoSoVe_...` (inclui o admin do sistema); `linhas-014d.spec.ts` "CA-12" e "CA-14 e CA-12" |
| CA-13 | `ca13_usuarioDeBNaoMexeNaLinhaDeA_...`; `CatalogoRlsTest` (com `linha_horario`) |
| CA-14 | `linhas-014d.spec.ts` "CA-14" (vazio com e sem botão, linha sem pontos e sem turnos, falha de rede no painel e nos pontos); a lista de pontos é gravada numa transação só (`ca4` confere que nada muda) |
| CA-15 | `SeedLocalTest` (52 horários, dias, "Vale de", a 101 com os horários da RN-23); `LinhasComOSeedTest.ca15_...`; o script gera o mesmo arquivo de novo |

**Decisões**
- **Rotas (042):** a demanda fala de `/cadastros/linhas`; na `main` as linhas estão em `/linhas`. Segui a `main`. Nenhuma rota nova no `app.routes.ts`: os painéis abrem como diálogo.
- **Migração:** V71 (reservada), e não a V61 da demanda.
- [HIPÓTESE] **Turnos da linha = os da escala padrão.** Antes, a ficha e a lista mostravam todos os turnos do contrato; agora mostram só os que a linha atende, para "Adicionar turno" e "Remover turno" fazerem sentido (RN-8). No seed nada muda (as 26 escalas cobrem todos os turnos). Os testes da 014b foram ajustados de propósito: `LinhasApiTest` passa a gravar a escala do turno B, e o `linhas.spec.ts` usa o administrativo na CA-2, ganha a coluna Situação e atende o pedido do histórico.
- [HIPÓTESE] **"Vale de" vazio no banco** vale o início do contrato (linhas de antes da V71); a ficha mostra a data do contrato.
- [HIPÓTESE] **Turno removido e horário tirado são apagados** de `escala_padrao` e `linha_horario`, com a entrada no histórico dizendo o que o turno tinha (RN-11 e RN-20). Ponto removido não se apaga (RN-7).
- [HIPÓTESE] **O ônibus ou motorista que já estava no turno** pode continuar mesmo desativado depois; só a troca exige ativo (RN-9).
- [HIPÓTESE] **O aviso das marcadas (RN-13)** sai depois de mudar a vigência, um turno (escala padrão ou horários), remover turno ou desativar; não sai na mudança só de pontos, código, nome, km ou duração. Com uma viagem: "A viagem já marcada desta linha (em dd/mm/aaaa) não muda...".
- [HIPÓTESE] **O aviso "na oficina hoje"** usa a regra de quem está livre da 018d (documento vencido, oficina, problema que impede rodar, "pode dirigir", ausência), com um horário vazio para não contar a ocupação do dia.
- [HIPÓTESE] A duração menor que os minutos de um ponto é recusada na edição da linha; o último ponto precisa ter 0 min; nomes de ponto repetidos são recusados sem diferença de maiúsculas.
- **Um horário de ida por turno:** a tela tem um espaço de ida e um de volta, então o segundo horário de ida não aparece na tela; a API recusa com 422 "Este turno já tem um horário de ida." (CA-7).
- **Contrato da linha lido por SQL** na empresa do contexto, como as consultas da 014b, e não pela API pública de `contratos`: a 014c (em paralelo) pode fazer `contratos` depender de `linhas` (recusar remover turno atendido), e as duas dependências juntas fariam um ciclo.

**Cortes e débitos**
- **"Nova linha" na aba "Linhas e pontos" da ficha do contrato (RN-1)** não entrou: a ficha do contrato está sendo mexida pela 014c em paralelo. Fica para depois do merge da 014c (um botão que chama `AcoesDaLinha.nova()`; o painel precisa aceitar o contrato pré-escolhido).
- O serviço continua lendo contrato, turno, ônibus e motorista por SQL (débito da 014b); trocar pelas consultas públicas quando existirem por id.
- O molde do dia não tem rota HTTP: é a consulta pública `LinhasDaEmpresa.moldeDoDia`, para a 018e.
- O arrastar dos pontos (CDK) não tem teste automatizado; os testes usam "Subir"/"Descer".

**Testes rodados:** ver o PR (seção "Testes").

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/014d-linhas-pontos-e-escala-padrao-criar-e-editar.md`.
