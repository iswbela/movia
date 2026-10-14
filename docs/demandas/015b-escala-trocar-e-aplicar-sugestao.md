---
id: 015b
titulo: Trocar motorista ou veículo na escala do dia e aplicar a sugestão do sistema
status: concluida
prioridade: MVP
depende_de: [015a, 024, 011a, 011b, 014a]
telas: ["PROMPT-DESIGN A2 Escala do dia (ações 'Trocar' e 'Aplicar sugestão'; regras)", "PROMPT-DESIGN §10, fluxos 1 e 2", "docs/design/prototipo/Escala.dc.html (Viagem selecionada, cartão do CF-1, modal 'Trocar o 1009 pelo 1007', Livres agora)", "docs/design/prototipo/Fluxo2.dc.html (viagens 012 e 042, 'Afastar após a chegada', 'Trocar motorista', 'Quem pode substituir às 21:05')"]
perfis: [administrador, diretor, trafego, administrativo]
criada_em: 2026-10-10
---

# 015b — Trocar motorista ou veículo na escala do dia e aplicar a sugestão do sistema

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 015a mostra a escala de hoje e calcula os conflitos (1009 na oficina, Rogério Campos sem poder dirigir, Paulo Barbosa e a van 1016 em duas viagens ao mesmo tempo), mas não deixa resolver nada. Hoje o diretor resolve por telefone e WhatsApp, e a escala do papel fica desatualizada (HANDOFF §2, [HIPÓTESE] "o trabalho de verdade está nas exceções"). O HANDOFF (§1, item 6) diz que o que faz largar o papel é **o sistema sugerir a solução**: quem cobre, qual ônibus. Esta demanda entrega a troca e a sugestão. O aviso aos motoristas (prévia da mensagem e "Enviar alterações") fica na **015c**.

## Objetivo
O tráfego e o diretor resolvem os conflitos da escala de hoje sem sair da tela: trocam o motorista ou o veículo de uma viagem programada, aplicam a sugestão do sistema com um clique (com o motivo à vista) e afastam após a chegada o motorista que não pode dirigir e já está em viagem. Cada troca entra no histórico da viagem e fica marcada como "alterado, não enviado".

## Histórias
- Como tráfego, quero aplicar a sugestão "trocar o 1009 pelo 1007 nas 3 viagens" com um clique, para resolver a quebra em segundos (fluxo 1).
- Como diretor, quero trocar o motorista de uma viagem vendo quem pode substituir e por quê, para não escalar alguém com documento vencido ou já ocupado.
- Como tráfego, quero afastar após a chegada o motorista que não pode dirigir e já está no trajeto, porque não se troca motorista no meio da viagem (fluxo 2).
- Como administrativo, quero ver a escala e as sugestões sem poder alterá-las, porque a edição da escala não é minha (PROMPT-DESIGN §3).

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, `movia.dia_da_massa` = 06/10/2026, às 06:40, como na 015a).

- **RN-1 O que pode ser trocado.** Só viagem **de D** com status **programada**. Viagem em andamento não troca motorista nem veículo (a troca de veículo no meio do trajeto é um trecho, assunto da quebra, 016); concluída, cancelada e não realizada não trocam. A API recusa com 409 "Esta viagem não pode mais ser trocada: está <status>." _(fonte: HANDOFF §6, regra 4; [HIPÓTESE] só hoje: a escala de amanhã é outra demanda)_
- **RN-2 Indisponível não entra em nova viagem.** Não pode ser escolhido, e a API recusa com 422 e o motivo:
  - veículo desativado, "Parado (documento)" (011a) ou "Na oficina" (024), pela mesma `escala.VeiculosIndisponiveis` da 015a;
  - motorista desativado, que "Não pode dirigir" em D (011b) ou com folga ou férias em D (ausência da 015a, RN-7).
  _(fonte: HANDOFF §6, regra 2; A2 "cursor de proibido e tooltip com o motivo")_
- **RN-3 Livre no horário.** O escolhido não pode ter outra viagem de D, programada ou em andamento, cujo intervalo [saída prevista, chegada prevista) cruze o da viagem; encostar não conta (mesma regra da 015a, RN-4). Se cruzar, ele não pode ser escolhido: "Ocupado: viagem 037 (18:05–18:30)." Na troca de várias viagens de uma vez (RN-7), vale para todas e também entre elas. _(fonte: HANDOFF §6, regra 3; 015a RN-4)_
- **RN-4 Exigências do contrato da viagem** (014a, `Exigencias`), só para veículo:
  - **tipo:** o tipo do veículo tem de constar na exigência do contrato ("onibus", "micro", "micro ou van"); sem exigência, qualquer tipo serve [HIPÓTESE na leitura do texto];
  - **idade:** ano de D − ano do veículo ≤ idade máxima do contrato [HIPÓTESE no cálculo]; sem idade máxima, não se verifica;
  - **ar-condicionado:** se o contrato exige, o veículo precisa ter;
  - **capacidade:** lugares ≥ passageiros previstos da viagem; sem previstos, não se verifica [HIPÓTESE].

  Quem não atende a uma exigência **pode ser escolhido**, mas aparece como "Não atende: <motivo>", depois dos aptos, e a confirmação repete o aviso em destaque. A RN-2 e a RN-3 bloqueiam; a RN-4 só avisa [HIPÓTESE: no caso de não ter outro veículo, o dono decide; ver P-1]. _(fonte: HANDOFF §6, regra 5; contratos da massa)_
- **RN-5 Lista de quem pode substituir.** Ao clicar em "Trocar veículo" ou "Trocar motorista", a tela mostra todos os veículos (ou motoristas) ativos da empresa, menos o atual, em três grupos, cada um com o motivo em texto:
  1. **aptos**: "46 lugares · 2023 · livre o dia todo" ou "… · livre das 14:10 às 14:50";
  2. **não atende ao contrato** (RN-4): selecionáveis, com o motivo;
  3. **não pode** (RN-2 e RN-3): esmaecidos, não selecionáveis, com o motivo ("Na oficina", "Parado (documento)", "Não pode dirigir", "Folga", "Férias até 20/10/2026", "Ocupado: viagem …").

  Ordem dentro dos aptos e dos que não atendem [HIPÓTESE]:
  - veículo: primeiro o sem nenhuma viagem programada ou em andamento em D ("reserva"), depois o do mesmo tipo do atual, depois o de menos lugares, depois o prefixo;
  - motorista: primeiro o sem nenhuma viagem programada ou em andamento em D ("folguista"), depois o nome. O primeiro apto leva o selo "Sugerido". _(fonte: A2 "já indicando quem pode substituir quem"; Fluxo2 "Quem pode substituir às 21:05")_
- **RN-6 Sugestão por conflito.** Cada cartão de "Alertas de hoje" ganha uma sugestão com o motivo e o botão "Aplicar sugestão" (ou "Aplicar sugestão nas N viagens"). A sugestão é o primeiro apto da RN-5, com estas regras [HIPÓTESE, para reproduzir o design]:
  - **veículo indisponível** (CF-1): troca o veículo em todas as viagens programadas do conflito por um veículo apto em todas elas. Texto: "Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.";
  - **motorista não pode dirigir** (CF-2): troca o motorista nas viagens **programadas** do conflito. Texto: "Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo." Se o motorista está numa viagem em andamento, o cartão também mostra "Afastar após a chegada" (RN-8);
  - **sobreposição** (CF-3): troca na viagem **extra**; se as duas forem regulares, na que sai depois. Troca o que as duas têm em comum (veículo, motorista ou os dois). Texto: "Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.";
  - os conflitos são atendidos na ordem da saída da primeira viagem, e **um veículo ou motorista sugerido num conflito não é sugerido em outro** ao mesmo tempo;
  - sem candidato apto: "Nenhum veículo (ou motorista) atende a todas as regras. Use 'Trocar' para escolher." e sem botão de aplicar.
  _(fonte: HANDOFF §6, regra 5 "mostrar sempre o motivo"; §11 do PROMPT-DESIGN, sugestões do CF-1 a CF-3)_
- **RN-7 Confirmação curta.** Toda troca (manual ou pela sugestão) pede confirmação com o resumo: "Trocar o 1009 pelo 1007 nas 3 viagens?" e as viagens com horário e motorista ("031 (14:10, Bruno Carvalho)…"), mais "Os motoristas ainda não foram avisados. A troca entra no histórico de cada viagem." A troca de várias viagens é **tudo ou nada**: se uma não puder (RN-1 a RN-3), nenhuma muda. _(fonte: A2 "Toda troca pede uma confirmação curta"; Escala.dc.html, modal)_
- **RN-8 Afastar após a chegada.** Só para o motorista que **não pode dirigir** e está numa viagem **em andamento** de D. Confirmação: "Afastar Rogério Campos após a chegada?" com "A viagem 012 segue até o destino (chegada prevista 06:50). Depois disso ele não entra em nenhuma viagem até regularizar a documentação." Ao confirmar:
  - a viagem em andamento **não muda** (motorista e veículo continuam);
  - o afastamento fica registrado (motorista, viagem, quem, quando) e a viagem em andamento sai do conflito, que passa a citar só as viagens programadas ("… escalado em 1 viagem: 042 (21:05).");
  - as viagens seguintes **não** são trocadas sozinhas: o cartão continua com a sugestão para elas.
  _(fonte: HANDOFF §6, regra 4; Fluxo2.dc.html. O texto não cita o tipo do documento: o exame toxicológico é dado sensível, HANDOFF §6, regra 12 [HIPÓTESE])_
- **RN-9 Alteração não enviada.** Cada troca confirmada e cada afastamento ficam registrados como **alteração de hoje, ainda não enviada aos motoristas** (viagem, o que mudou, antes → depois, quem, quando). As viagens trocadas numa mesma confirmação ficam juntas, como uma ação só (a 015c desfaz por ação: "1009 → 1007 nas viagens 031, 034 e 051"). O bloco da viagem fica com a borda tracejada verde e "↻" ("alterado, não enviado", legenda do design), e o cabeçalho mostra "N alterações ainda não enviadas aos motoristas". Enviar, desfazer e a prévia da mensagem são da 015c. _(fonte: Escala.dc.html; A2 "Estados: alterações não enviadas")_
- **RN-10 Histórico.** A troca grava no histórico da **viagem** (ADR-019): quem, quando, campo (`veiculo` ou `motorista`), antes → depois (prefixo ou nome, não o id) e o motivo, que na sugestão é o rótulo do conflito ("Escala: veículo indisponível") e na troca manual é opcional [HIPÓTESE: a viagem programada não pede motivo, HANDOFF §6, regra 7]. O afastamento grava no histórico do **motorista** ("Afastado após a chegada da viagem 012"). A alteração da viagem e o histórico vão na mesma transação. _(fonte: HANDOFF §6, regra 13; A2)_
- **RN-11 Concorrência.** O pedido de troca leva o veículo (ou motorista) que a tela mostrava. Se a viagem já tiver mudado, a API recusa com 409 "A escala mudou enquanto você decidia. Atualize e tente de novo." e nada é gravado. _([HIPÓTESE]; tráfego e diretor podem estar na mesma tela)_
- **RN-12 Livres agora** (item do `docs/polimento.md`). O painel "Livres" da 015a vira "Livres agora": veículos e motoristas ativos **sem viagem em andamento agora** [HIPÓTESE, para bater com os "11 livres agora" do design]:
  - cada um com "livre o dia todo", "próxima viagem às HH:MM" ou "sem mais viagens hoje";
  - primeiro os "livres o dia todo"; os outros ficam recolhidos em "Ver os N entre viagens";
  - os que não podem (RN-2) vão por último, esmaecidos, com o motivo, e não entram na contagem;
  - quem é sugerido num conflito leva o selo "Sugerido: substitui o 1009" (ou "… a extra 053");
  - "Fora hoje" continua como na 015a. Cabeçalho: "11 veículos · N motoristas".
  _(fonte: Escala.dc.html, "Livres agora · 11 veículos"; PROMPT-DESIGN §11, "11 livres agora")_
- **RN-13 Perfis.** Trocam, aplicam e afastam: administrador, diretor e tráfego. O administrativo vê a escala, as sugestões e "Livres agora", mas **sem os botões**, e a API recusa com 403. Manutenção, motorista e cliente continuam com 403 em tudo (015a, RN-8). Na Home, o item do conflito passa a dizer "Resolver na escala" para quem pode trocar e continua "Ver na escala" para o administrativo. _(fonte: PROMPT-DESIGN §3 "Administrativo: tudo, menos edição de escala"; §12 "o que um perfil não pode fazer não aparece"; A1 "Resolver na escala")_
- **RN-14 Conflito resolvido some.** Os conflitos continuam calculados na leitura (015a, RN-1): depois da troca, o conflito resolvido some de "Alertas de hoje", do chip "N bloqueantes" e de "Precisa de você agora" na Home, sem nada a mais. _(fonte: A2 "Ao resolver um conflito, ele some da faixa do painel")_

## Critérios de aceite
- **CA-1** (aplicar sugestão, fluxo 1) Dado `julio.ramos@exemplo.com.br` (tráfego) e o seed em D, Quando abre a escala, Então o cartão do 1009 mostra "Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários." e "Aplicar sugestão nas 3 viagens". Quando clica e confirma no diálogo "Trocar o 1009 pelo 1007 nas 3 viagens?" (que lista 031 14:10 Bruno Carvalho, 034 15:05 Vinícius Lima e 051 23:53 Bruno Carvalho), Então as viagens 031, 034 e 051 passam a ter o 1007, os três blocos ficam tracejados com "↻", o conflito do 1009 some, o chip passa de "3 bloqueantes" para "2 bloqueantes" e o cabeçalho mostra "3 alterações ainda não enviadas aos motoristas".
- **CA-2** (sugestões da massa) Dado o diretor e o seed em D, Então as sugestões são exatamente: CF-2 → Adriano Gomes na 042 (e "Afastar após a chegada" para a 012); CF-1 → 1007 em 031, 034 e 051; CF-3 → van 1018 e Anderson Rodrigues na extra 053. Dado um teste que torna o Adriano indisponível (folga em D), Então a sugestão do CF-2 passa a ser Anderson Rodrigues, e a do CF-3 deixa de ser ele (passa ao próximo apto pela ordem da RN-5). Dado um teste em que nenhum veículo é apto nas 3 viagens do 1009, Então o cartão mostra "Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher." e não tem botão de aplicar. _(teste unitário do cálculo + teste com o seed)_
- **CA-3** (afastar, fluxo 2) Dado o tráfego, Quando clica em "Afastar após a chegada" no cartão de Rogério Campos e confirma, Então a viagem 012 continua com Rogério Campos e o 1003, em andamento; o conflito passa a citar só "042 (21:05)"; o histórico do motorista tem "Afastado após a chegada da viagem 012" com o autor e a hora; e há 1 alteração não enviada. Quando aplica a sugestão da 042 e confirma "Trocar Rogério Campos por Adriano Gomes?", Então o conflito de Rogério some e ficam o CF-1 e o CF-3.
- **CA-4** (troca manual com a lista) Dado o diretor, Quando clica na viagem 042 e em "Trocar motorista", Então vê Adriano Gomes e Anderson Rodrigues primeiro, com "Sugerido" no Adriano; Marcos Nogueira em "não pode" com "Ocupado: viagem … (21:20–21:50)"; Luiz Batista ("Folga"), Rafael Freitas ("Férias até 20/10/2026") e Rogério Campos ("Não pode dirigir") esmaecidos e não selecionáveis. Quando clica na viagem 015 (Atlas, 25 previstos) e em "Trocar veículo", Então não há apto: o 1013 e o 1014 aparecem em "não atende ao contrato" com "sem ar-condicionado (exigido pelo contrato)", o 1018 com "16 lugares para 25 previstos" e os ônibus com "tipo não atende (micro ou van)"; o 1016 e o 1017 aparecem como "Ocupado"; o 1015 como "Na oficina" e o 1011 como "Parado (documento)". Quando escolhe o 1013, Então a confirmação mostra o aviso "Não atende: sem ar-condicionado (exigido pelo contrato)" em destaque e, ao confirmar, a 015 passa a ter o 1013.
- **CA-5** (regras na API) Dado chamadas diretas à API de troca com o tráfego, Então: trocar a 012 (em andamento) ou a 007 (concluída) dá 409 com o texto da RN-1; pôr o 1011 ou o 1015 em qualquer viagem dá 422 "Parado (documento)" / "Na oficina"; pôr Rogério Campos na 015 dá 422 "Não pode dirigir"; pôr Luiz Batista dá 422 "Folga"; pôr o 1016 na 015 dá 422 "Ocupado: viagem … (07:25–07:50)"; trocar 031, 034 e 051 de uma vez para um veículo ocupado em uma delas não muda nenhuma das três (tudo ou nada); e um pedido que informa como atual um veículo que a viagem já não tem dá 409 (RN-11). Em todos esses casos, nenhuma linha nova no histórico nem nas alterações.
- **CA-6** (histórico) Dado a troca do CA-1, Então o histórico de cada viagem (031, 034 e 051) tem uma linha com o autor Júlio Ramos, a hora, `veiculo` "1009" → "1007" e o motivo "Escala: veículo indisponível". Dado a troca manual do CA-4, Então a 015 tem `veiculo` "1012" → "1013" sem motivo. Dado uma falha forçada ao gravar o histórico, Então a viagem não muda.
- **CA-7** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê as sugestões e "Livres agora", mas não vê "Trocar motorista", "Trocar veículo", "Aplicar sugestão" nem "Afastar após a chegada", e a API de troca e de afastamento responde 403; na Home, o item do conflito diz "Ver na escala". Dado o diretor e o tráfego, Então o item diz "Resolver na escala". Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então a API de troca e de afastamento responde 403.
- **CA-8** (isolamento) Dado as empresas A e B criadas no teste, Quando um tráfego de B tenta trocar uma viagem de A, pôr um veículo ou motorista de A numa viagem de B, ou afastar um motorista de A, Então recebe 404 e nada muda em A; e a lista de candidatos, as sugestões, as alterações não enviadas e "Livres agora" de B não mostram nenhum veículo, motorista ou alteração de A. `CatalogoRlsTest` cobre a tabela nova das alterações.
- **CA-9** (Livres agora) Dado o diretor no seed em D, Então o cabeçalho diz "11 veículos"; aparecem primeiro, "livres o dia todo", 1007 (com "Sugerido: substitui o 1009"), 1008, 1010 e 1018 (com "Sugerido: … a extra 053"); "Ver os 7 entre viagens" abre 1004, 1005, 1006, 1012, 1013, 1014 e 1016, cada um com "próxima viagem às HH:MM"; por último, esmaecidos, 1009 e 1015 ("Na oficina") e 1011 ("Parado (documento)"). Os motoristas começam por Adriano Gomes e Anderson Rodrigues ("livre o dia todo"). Os veículos em viagem agora (1001, 1002, 1003 e 1017) não aparecem.
- **CA-10** (estados) Dado a lista de candidatos demorando, Então aparece o esqueleto da lista; dado que a API falha ou está sem conexão, Então aparece o erro com "Tentar de novo"; dado que a confirmação falha (409 ou 422), Então o diálogo continua aberto com a mensagem da API e a escala é recarregada; dado a tela a 390 px, Quando toca numa viagem, Então "Trocar motorista", "Trocar veículo", a lista e a confirmação cabem na tela e funcionam. _(teste de componente)_

## Dados de teste
Massa `docs/design/dados-ficticios.json` (seed do perfil local, D = 06/10/2026 06:40):
- **CA-1, CA-6:** viagens 031, 034 e 051 (linha 302, Ferrovale, 1009 na oficina pela 024, 40/36/40 previstos); 1007 (ônibus, 46 lugares, 2023, sem viagem programada; a 007 dele está concluída). Contrato da Ferrovale: ônibus, 10 anos, sem exigência de ar.
- **CA-2, CA-3:** Rogério Campos (toxicológico vencido, 011b) nas viagens 012 (em andamento, chegada prevista 06:50) e 042 (21:05–21:50); Adriano Gomes e Anderson Rodrigues (folguistas, sem viagem); viagens 053 (extra, 17:40–18:20) e 037 (18:05–18:30), Paulo Barbosa e van 1016; 1018 (van, 16 lugares, 2024); contrato da Atlas: "micro ou van", 6 anos, ar exigido.
- **CA-4, CA-5:** viagem 015 (linha 401, Atlas, 07:05–07:50, 25 previstos, 1012, Thiago Santos); 1013 e 1014 (micros sem ar); 1016 (viagem às 07:25–07:50) e 1017 (viagem às 07:05–07:40); 1011 (Parado (documento)); 1015 (Na oficina, 024); Marcos Nogueira (ida C da 104 às 21:20); Luiz Batista (folga), Rafael Freitas (férias até 20/10/2026).
- **CA-7:** `julio.ramos@exemplo.com.br` (tráfego), `patricia.moura@exemplo.com.br` (administrativo), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente), `diretor.lessa@exemplo.com.br`.
- **CA-8:** empresas A e B criadas no próprio teste, cada uma com um veículo, um motorista e uma viagem programada.
- **CA-9:** veículos em viagem agora 1001, 1002, 1003 e 1017 (viagens 010, 011, 012 e 014).

## Fora do escopo
- "Enviar alterações", prévia da mensagem, copiar, abrir no WhatsApp, "Desfazer", o cartão "✓ Resolvido" e o estado "tudo enviado": **015c**.
- Arrastar veículo ou motorista para a viagem (desktop): fica a ação "Trocar" [HIPÓTESE: o arrastar vira polimento depois da conversa com o diretor].
- Escala de amanhã, "Copiar para amanhã" e "Publicar escala de amanhã".
- Cadastrar folga, férias e afastamento como ausência (a 015a deixou o cadastro de ausências para a 015b; aqui ele fica para uma demanda própria, ver Notas).
- Trocar veículo de viagem em andamento (trecho, quebra: 016); criar, cancelar ou marcar viagem como não realizada (018b).
- Conflitos de idade do veículo, jornada e ausência (015a, RN-6); jornada semanal como critério da sugestão (não há dado).
- "Pronto" como "na garagem, abastecido" (HANDOFF §6, regra 5): não há dado de abastecimento nem de posição na garagem; aqui "pronto" é não estar parado nem na oficina.
- Mensagem ao cliente (RH da Ferrovale, roteiro do HANDOFF §10): fica com "Avisar um problema" (016).
- Mostrar o histórico na tela da viagem (018b).

## Perguntas em aberto
- [ ] (bloqueante? não) Quando nenhum ônibus atende a tudo o que o contrato pede (idade, ar-condicionado, lugares), o senhor prefere que o sistema deixe colocar mesmo assim, com um aviso, ou que não deixe? — quem responde: diretor do cliente-piloto. **Recomendação:** deixar, com aviso (RN-4), porque o dia não para.
- [ ] (bloqueante? não) Quando o senhor tira um motorista de uma viagem e põe outro, o senhor avisa também quem saiu? — quem responde: diretor do cliente-piloto. Afeta a 015c; aqui só se registra quem saiu.
- [ ] (bloqueante? não) A sugestão de motorista prefere o folguista sem viagem no dia (RN-5). Seria melhor preferir quem já está perto, na mesma linha ou no mesmo turno? — quem responde: diretor do cliente-piloto.

## Notas do analista
- **Divisão:** o pedido (trocar, sugestão, enviar e prévia) passa de 3 dias. Ficou 015b (trocar, sugestão, afastar, Livres agora) e **015c** (enviar alterações com a prévia, desfazer e "tudo enviado"), que depende desta. A 015b sozinha já é usável: o conflito se resolve na tela, e o aviso aos motoristas continua como hoje, por telefone, até a 015c.
- **Viagem sem escrita hoje:** o módulo `viagens` é só leitura (018a), e a auditoria automática pede alteração pela JPA (ADR-019, "contras"). A troca precisa de um caminho de escrita da viagem com histórico na mesma transação. Se a 018b (editar viagem) entrar antes, a 015b usa o caminho dela; se não, a 015b abre o mínimo (trocar veículo e motorista) e a 018b o amplia. Combinar a ordem com a Isabela.
- **Sugestão reproduz o design por regra, não por nome:** com a ordem dos conflitos pela saída da primeira viagem (CF-2 às 06:05, CF-1 às 14:10, CF-3 às 17:40) e "quem foi sugerido num conflito não é sugerido em outro", o Adriano fica com a 042 e o Anderson com a extra 053, como no design. O 1007 vence o 1008 e o 1010 pelo prefixo (mesmo tipo e mesmos lugares).
- **Divergências com o design** [HIPÓTESE]: o "Saída da garagem às 20:30" do Fluxo2 não tem dado e fica fora; o design conta "4 motoristas" livres, e a RN-12 conta todos os sem viagem em andamento (os entre viagens ficam recolhidos); o modal do design diz "Os motoristas serão avisados quando você clicar em 'Enviar alterações'", e a 015b diz "Os motoristas ainda não foram avisados" porque o envio é da 015c.
- **Ausências:** a 015a apontou o cadastro de folga e férias para a 015b. Ele não faz parte de resolver conflito e ficaria grande junto; proponho uma demanda própria (ex.: "Motoristas: folgas, férias e afastamentos"), que também pode transformar o afastamento da RN-8 numa ausência com início e fim. Registrar no HANDOFF §12.
- **Migração:** a tabela das alterações da escala (com `empresa_id`, RLS forçado e índice começando por `empresa_id`) usa a próxima livre na `main` no momento do PR (a maior hoje é a V33).
- **Risco:** a lista de candidatos calcula sobreposição para todos os veículos e motoristas a cada abertura; com 18 e 31 é trivial, mas convém um cálculo puro, testado sem banco, como o `CalculoDosConflitos`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V39** (`V39__alteracoes_da_escala.sql`; a V37 é da 009 e a V38 da 024c): tabela `escala_alteracao` (dia, ação que agrupa as viagens trocadas juntas, tipo `veiculo`/`motorista`/`afastamento`, viagem, antes → depois com o id e o rótulo, motivo, autor, quando e `enviada_em` nulo = não enviada, para a 015c), com `empresa_id`, RLS forçado, índice começando por `empresa_id`, um afastamento por viagem e sem `DELETE` para a aplicação. Reversível pelo comentário no fim.
- **Caminho de gravação da 018b** (`viagens.GravacaoDeViagens`): `Campo` ganha `VEICULO` e `MOTORISTA`; a `Gravada` ganha o veículo e o motorista atuais como `Referencia(id, rotulo)`; o caminho compara pelo id, grava o id e põe no histórico o rótulo (prefixo ou nome). A 018d acrescenta os horários do mesmo jeito.
- **Módulo `escala`:**
  - cálculo puro `CalculoDosCandidatos` (sem banco, com teste unitário): RN-2 a RN-5 (grupos, motivos e ordem), RN-6 (sugestão por conflito, sem repetir o sugerido) e RN-12 (Livres agora);
  - API pública `escala.TrocasNaEscala` (candidatos e trocar, tudo ou nada, na transação de quem chama ou numa nova), para a 016c; a troca confere RN-1, RN-11, RN-2 e RN-3 antes de gravar, e de novo RN-1 e RN-11 com a viagem travada, e grava cada viagem pelo `alterar` da 018b e a linha de cada viagem em `escala_alteracao`;
  - afastar após a chegada (RN-8): grava em `escala_alteracao` e no histórico do motorista pelo `RegistroDeHistorico`; o cálculo dos conflitos tira a viagem do afastamento do conflito do motorista;
  - `GET /api/escala` ganha a sugestão e o afastar em cada conflito, os ids do veículo e do motorista e a marca "alterado, não enviado" em cada bloco, o número de alterações não enviadas e "Livres agora"; rotas novas `GET /api/escala/candidatos`, `POST /api/escala/trocas` e `POST /api/escala/afastamentos` (administrador, diretor e tráfego);
  - Início: "Resolver na escala" para quem troca e "Ver na escala" para o administrativo.
- **Front** (`frontend/src/app/escala/`): botões "Trocar motorista" e "Trocar veículo" na viagem selecionada, modal com a lista de candidatos em três grupos e a confirmação, sugestão e "Aplicar sugestão" nos cartões, "Afastar após a chegada", tracejado com "↻", "N alterações ainda não enviadas aos motoristas" e "Livres agora". Histórico da viagem com Veículo e Motorista; histórico do motorista com o afastamento.
- **Riscos:** a troca valida a disponibilidade antes de travar as viagens (duas trocas simultâneas para o mesmo veículo em viagens diferentes podem passar juntas); a ordem dos conflitos muda com o afastamento (mitigado: o conflito do motorista continua ordenado pela primeira viagem, inclusive a do afastamento); testes com banco dependem do Docker (CI).
## Notas do dev
Branch: `demanda/015b-escala-trocar-e-aplicar-sugestao`. Migração: V39 (`V39__alteracoes_da_escala.sql`).

**Como testar manualmente** (perfil local, D = hoje):
1. Entre como `julio.ramos@exemplo.com.br`. No Início, os itens da escala dizem "Resolver na escala". Abra a Escala: o cartão do 1009 tem "Sugestão — Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários." e "Aplicar sugestão nas 3 viagens". Clique e confirme "Trocar o 1009 pelo 1007 nas 3 viagens?": as viagens 031, 034 e 051 ficam com o 1007, tracejadas com "↻", o chip vai a "2 bloqueantes" e o cabeçalho mostra "3 alterações ainda não enviadas aos motoristas". Abra `/viagens/<id da 031>`: o histórico tem "Trocou na escala (Escala: veículo indisponível)" e "Veículo: 1009 → 1007".
2. No cartão de Rogério Campos, "Afastar após a chegada" e confirme: a 012 continua com ele e o 1003, o conflito passa a citar só "042 (21:05)", e a ficha do motorista tem "Afastado após a chegada da viagem 012". Aplique a sugestão da 042 ("Trocar Rogério Campos por Adriano Gomes?"): ficam o CF-3 e mais nada do Rogério.
3. Como `diretor.lessa@exemplo.com.br`, clique na 042 › "Trocar motorista": Adriano Gomes (Sugerido) e Anderson Rodrigues primeiro; Marcos Nogueira, Luiz Batista e Rafael Freitas esmaecidos, com o motivo. Clique na 015 › "Trocar veículo": nenhum apto; escolha o 1013, veja o aviso "Não atende: sem ar-condicionado (exigido pelo contrato)" e confirme.
4. "Livres agora": 11 veículos, 1007 com "Sugerido: substitui o 1009", 1018 com "Sugerido: faz a extra 053", "Ver os 7 entre viagens", e por último 1009, 1015 (Na oficina) e 1011 (Parado (documento)).
5. Como `patricia.moura@exemplo.com.br`: a escala, as sugestões e "Livres agora", sem nenhum botão de troca; no Início, "Ver na escala".
6. A troca fica gravada até a virada do dia (ADR-030); para recomeçar no mesmo dia, as alterações estão em `movia.escala_alteracao`.

**CAs e testes:**
- CA-1: `TrocasNaEscalaComOSeedTest.ca1_ca6_julioAplicaASugestaoDo1009NasTresViagens`; `escala-015b.spec.ts` ("CA-1: o tráfego aplica a sugestão do 1009…" e os textos da confirmação); e2e `escala.spec.ts` (015b CA-1 e CA-4, sem confirmar).
- CA-2: `CalculoDosCandidatosTest` (`ca2_asSugestoesDaMassa…`, `ca2_comOAdrianoDeFolga…`, `ca2_semVeiculoAptoNasTresViagens…`, `rn6_oSugeridoNumConflitoNaoESugeridoEmOutro`); `TrocasNaEscalaComOSeedTest.ca2_asSugestoesDaMassa`; `escala-015b.spec.ts` (CA-2, com e sem candidato).
- CA-3: `TrocasNaEscalaComOSeedTest.ca3_afastarRogerioAposAChegada_eDepoisAplicarASugestaoDa042`; `CalculoDosCandidatosTest.rn8_…`; `escala-015b.spec.ts` (CA-3 e a linha do histórico do motorista).
- CA-4: `TrocasNaEscalaComOSeedTest.ca4_ca6_…`; `CalculoDosCandidatosTest.ca4_…` (042 e 015) e `rn5_…`/`rn4_…`; `escala-015b.spec.ts` (CA-4, a lista e o 1013).
- CA-5: `TrocasNaEscalaComOSeedTest.ca5_regrasNaApi_nadaGravadoNasRecusas` (409 da 012 e da 007, 422 do 1011, 1015, Rogério, Luiz e 1016, tudo ou nada, RN-11; sem histórico nem alteração).
- CA-6: `TrocasNaEscalaComOSeedTest.ca1_ca6_…` e `ca4_ca6_…`; `TrocaComFalhaNoHistoricoTest.ca6_falhaAoGravarOHistoricoDesfazATroca`; `escala-015b.spec.ts` (histórico).
- CA-7: `TrocasNaEscalaComOSeedTest.ca7_…` (Patrícia, Edson e Renata; Início "Ver na escala" e "Resolver na escala"); `TrocasNaEscalaApiTest.ca7_…` (motorista criado no teste, manutenção, cliente e administrativo); `escala-015b.spec.ts` (CA-7); e2e `escala.spec.ts` (015b CA-7). `EscalaComOSeedTest.ca7` e `InicioComOSeedTest.ca1` passaram a "Resolver na escala".
- CA-8: `TrocasNaEscalaApiTest.ca8_trafegoDeBNaoTrocaNemAfastaEmA_eNaoVeNadaDeA`; `CatalogoRlsTest` inclui `escala_alteracao`.
- CA-9: `TrocasNaEscalaComOSeedTest.ca9_…`; `CalculoDosCandidatosTest.ca9_…`; `escala-015b.spec.ts` (CA-9). `EscalaComOSeedTest.ca4` e o `escala.spec.ts` da 015a ajustados a "Livres agora".
- CA-10: `escala-015b.spec.ts` (esqueleto da lista, erro com "Tentar de novo", 409 com o modal aberto e a escala recarregada, sem conexão, e a 390 px).

**Decisões:**
- **Caminho da 018b:** `GravacaoDeViagens.Campo` ganhou `VEICULO` e `MOTORISTA`, e a `Gravada` ganhou o veículo e o motorista como `Referencia(id, rotulo)`. O caminho compara e grava o id e põe no histórico o rótulo (prefixo ou nome). A 018d acrescenta os horários no mesmo enum (registrado na ADR-030).
- **API pública do módulo `escala`** (`TrocasNaEscala`, para a 016c): `candidatos(campo, viagens)` (a lista da RN-5, com o "Sugerido") e `trocar(Troca)` (tudo ou nada, na transação de quem chama ou numa nova). O afastamento fica interno.
- **Alterações não enviadas** (para a 015c): tabela `escala_alteracao`, uma linha por viagem e campo (ou por afastamento), com `acao_id` comum às viagens da mesma confirmação, antes → depois com o id e o rótulo, motivo, autor e `enviada_em` nulo. A aplicação não tem `DELETE`. Um afastamento por viagem (índice único).
- **Contagem e tracejado (RN-9):** "N alterações" = viagens trocadas e não enviadas + afastamentos. O tracejado fica só nas viagens trocadas: a viagem do afastamento não muda.
- **RN-11 duas vezes:** a troca confere RN-1 e RN-11 no estado lido e de novo com a linha travada; RN-2 e RN-3 são conferidas antes de gravar.
- **Afastamento e a ordem das sugestões:** com o afastamento, o conflito do motorista cita só as viagens programadas, mas continua ordenado pela primeira viagem dele (a 012, 06:05). Sem isso, o CF-3 passaria na frente e levaria o Adriano, contra o CA-3.
- **Divergência no CA-4:** o CA lista Rogério Campos ("Não pode dirigir") na lista da 042, mas ele é o motorista atual da 042, e a RN-5 tira o atual da lista. Segui a RN-5.
- **Motivo da troca manual:** campo "Motivo (opcional)" na confirmação; na sugestão, o motivo é o rótulo do conflito, enviado pelo tipo do conflito (o servidor monta o texto).
- **Lista de candidatos** também para o administrativo (só leitura); a troca e o afastamento dão 403 a ele.
- [HIPÓTESE] Textos sem definição na demanda: os motivos "tipo não atende (micro ou van)", "N anos de uso (o contrato aceita até N)" e a ordem tipo, ar, lugares e idade quando há mais de um; "livre das X às Y", "livre até as Y", "livre a partir das X" e "livre nos N horários"; os selos "Sugerido: faz a extra 053" e "Sugerido: substitui Rogério Campos"; o título da lista "Quem pode substituir o 1012 na viagem 015"; os avisos do rodapé ("1009 → 1007 nas viagens 031, 034 e 051.", "Rogério Campos afastado após a chegada da viagem 012."); "sem mais viagens hoje" quando só sobrou viagem programada com a hora já passada; os que não podem em "Livres agora" pelo motivo e pelo prefixo (1009 e 1015 "Na oficina", depois o 1011).
- **Perguntas não bloqueantes:** P-1 seguiu a recomendação (deixa escolher com aviso); P-2 registra quem saiu (antes → depois); P-3 mantém o folguista primeiro.
- **Migração V39:** a V37 é da 009; a 024c entrou sem migração, então a V38 ficou vaga.

**Débitos técnicos:**
- A disponibilidade do escolhido (RN-2 e RN-3) é conferida antes de travar as viagens: duas trocas simultâneas que ponham o mesmo veículo em viagens diferentes no mesmo horário podem passar juntas. Travar o veículo ou o motorista exigiria escrever em tabelas da frota e dos motoristas.
- Reaplicar o seed das viagens no mesmo dia não apaga as alterações da escala (na virada do dia elas saem da tela, porque a escala só lê as de D).
- Os testes com banco rodaram só no CI (Docker fora do ar na máquina), e a tela não foi aberta no navegador com o backend; a cobertura da tela é dos testes de componente.
- O e2e não confirma trocas: a troca fica até a virada do dia e mudaria os outros testes.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
