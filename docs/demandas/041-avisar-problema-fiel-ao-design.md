---
id: 041
titulo: Deixar o "Avisar um problema" igual ao design atual (3 passos e solução sugerida)
status: concluida
prioridade: MVP
depende_de: [016b, 016c, 015b, 015c, 024c]
telas: ["docs/design/atual/AvisarProblema.dc.html (modal dos 3 passos, Solução sugerida e mensagem final, inclusive o script do fim)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 041 — Deixar o "Avisar um problema" igual ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O "Avisar um problema" foi especificado pelo `prompts-design.md` (A2), sem o desenho atual. A 016b entregou os 3 passos e o fechamento "Quem cuida?", com botões de texto, ícones em caractere, a observação antes do "Sim/Não" e uma lista de alvos só com o rótulo. A 016c, **em desenvolvimento agora**, troca o fechamento pela "Solução sugerida" e traz o "Resolver agora". O design atual (`docs/design/atual/AvisarProblema.dc.html`, ADR-011) mostra o fluxo completo num modal com outra apresentação: barra de progresso, cartões grandes com ícone, uma lista de alvos que já diz a linha e a próxima saída, a solução em cartões com caixas de marcar e prévias, e a mensagem final.

Esta demanda é **só de apresentação e interação**. As regras, os dados, as permissões, a auditoria e as gravações continuam as da 016b e da 016c.

### O que entra por onde

| Parte do design | 016b (entregue) | 016c (em desenvolvimento) | 041 (esta) |
|---|---|---|---|
| Botão "Avisar um problema" no topo, na ficha do ônibus e na do motorista | sim | — | — |
| Passo 1: as 7 categorias, quais aparecem por perfil e por alvo fixo | sim | — | cartões, ícones e cores do design, avanço com um toque, cabeçalho "passo N de 3" e barra |
| Passo 2: busca entre ativos, alvo por categoria, quem tem viagem hoje primeiro | sim | — | lista do design (linha, cliente, "próx. 12:35", situação), ordem por horário, títulos e texto de vazio; a API dos alvos ganha esses campos |
| Passo 3: "Dá para rodar?", "Ele pode dirigir hoje?", observação | sim | — | botões grandes "Sim / dá para rodar" e "Não / precisa parar", "Mais algum detalhe?" no "Motorista faltou", ordem do design |
| Responsável Eu / Oficina / Tráfego, "Outra pessoa", prazo, aviso repetido | sim | — | controle segmentado "Para", "Prazo · hoje até" e o nome de quem cuida, dentro da linha "Abrir pendência" |
| Solução sugerida: viagens afetadas, conserto rápido, substituto, opções, prévias, conserto (OS) | — | sim (regras e dados) | cartões, cores, caixas de marcar, prévias abertas, "Ou usar…", avisos e notas |
| "Resolver agora", "Só registrar", tudo ou nada | — | sim | rodapé do design e a mensagem final "✓ Pronto — …" |
| Resolver, cancelar, painel do aviso, Alertas, Ocorrências, OS | 016b (painel) | sim | — (sem mudança) |
| Cenários da demo, "Adicionar foto", "Desfazer" | — | — | não entram (RN-12) |

## Objetivo
Quem avisa um problema passa pelos 3 passos e pela solução sugerida exatamente como no design, com o fluxo e os efeitos que a 016b e a 016c já garantem.

## Histórias
- Como diretor, às 05:30 com o telefone na mão, quero tocar em cartões grandes e ver na lista "micro 1014 · linha 202 · próx. 12:35", para avisar sem pensar.
- Como tráfego, quero ver numa tela só o que o problema afeta, quem cobre e o que vai ser enviado, para apertar "Resolver agora" com segurança.

## Regras de negócio
- **RN-1** **Moldura do modal** (passos 1 a 3):
  - largura de até 640 px, cantos de 22 px, fundo escurecido;
  - topo com "Avisar um problema · passo N de 3", o "×" redondo e a barra de 3 segmentos (os feitos em escuro);
  - rodapé com "Cancelar" (passo 1) ou "Voltar", e o botão principal escuro: "Continuar" nos passos 1 e 2 e "Ver solução sugerida" no passo 3. O botão fica apagado e não responde até a escolha. Depois do clique, mostra "Cruzando com a escala…" enquanto a solução carrega;
  - Esc e "×" fecham, como hoje;
  - aberto pela ficha (alvo fixo, 016b RN-6), o passo 2 é pulado e o topo vai de "passo 1 de 3" para "passo 3 de 3" [HIPÓTESE].

  _(fonte: design; 016b)_
- **RN-2** **Passo 1, "O que aconteceu?"**:
  - subtítulo "Toque numa opção. O sistema cruza com a escala de hoje e sugere o que fazer.";
  - grade de cartões (mínimo 128 px, altura mínima 126 px, cantos de 16 px), cada um com o ícone do design num quadrado de 52 px e o nome embaixo;
  - cores do quadrado: Pneu furado laranja, Quebrou / não liga e Acidente no vermelho da marca, Ar-condicionado azul, Motorista faltou roxo, Precisa abastecer verde e Outro cinza;
  - **um toque escolhe e avança** para o passo 2 (ou para o 3, com alvo fixo). O cartão escolhido fica com o contorno escuro quando o usuário volta;
  - quais categorias aparecem continua pela 016b (RN-15 e alvo fixo).

  _(fonte: design, passo 1 e `tp`)_
- **RN-3** **Passo 2, "Com qual ônibus ou motorista?"**:
  - no topo, o chip com a categoria, que volta para o passo 1;
  - busca com ícone, foco automático e "Prefixo do ônibus ou nome do motorista";
  - título da lista, em maiúsculas pequenas: "Ônibus da escala de hoje · por horário", "Motoristas da escala de hoje · por horário" ou "Da escala de hoje · por horário" (Acidente e Outro). Com texto na busca, "Resultados na escala de hoje";
  - cada linha tem um círculo com o ícone de ônibus ou de pessoa, o nome em negrito ("Micro 1014", "Thiago Santos"), a descrição embaixo e, à direita, a próxima saída:
    - com viagem programada depois de agora: "linha 202 · Laticínios Vertente" e "próx. 12:35";
    - com viagem hoje, mas nenhuma depois de agora: "linha 103 · sem mais viagens hoje" (ônibus) ou "sem mais viagens" à direita (motorista);
    - ônibus sem viagem hoje: a situação, "na oficina (OS-0238)", "parado — licença de fretamento vencida" ou "reserva · na garagem";
    - motorista sem viagem hoje: "sem viagem hoje · CNH D" e "livre" à direita;
  - ordem pela próxima saída e, no empate, pelo prefixo ou pelo nome. Quem não tem saída depois de agora vem no fim. Em Acidente e Outro, ônibus e motoristas ficam numa lista só, com o ícone separando, como no design. Os grupos "Ônibus" e "Motoristas" da 016b saem;
  - sem busca, até 8 linhas; com busca, até 10;
  - **um toque escolhe e avança** para o passo 3. Ao voltar, a linha escolhida mostra "✓ selecionado" em verde;
  - sem resultado: "Nada encontrado na escala de hoje. Confira o prefixo ou o nome.";
  - a API dos alvos (016b) passa a devolver, para cada alvo, a próxima saída de hoje, o código da linha, o cliente e a situação. Sem tabela nova.

  _(fonte: design, `sugList`; textos de situação: [HIPÓTESE], tirados do `RES` do design e das telas 011a e 024; categorias e perfis: 016b RN-4 e RN-15)_
- **RN-4** **Passo 3:**
  - no topo, os chips da categoria e do alvo, que voltam ao passo 1 e ao 2;
  - ônibus: "Dá para rodar?" com dois botões grandes (altura mínima de 72 px), "**Sim** · dá para rodar" com bolinha verde e "**Não** · precisa parar" com bolinha vermelha;
  - motorista em Acidente ou Outro: "Ele pode dirigir hoje?" (016b), com "**Sim** · pode dirigir" e "**Não** · não vai dirigir" [HIPÓTESE nos textos de apoio];
  - Motorista faltou: "Mais algum detalhe?" e o quadro cinza "Sem motorista a viagem não sai. Na próxima tela o sistema sugere um substituto livre.";
  - depois, "Observação (opcional)", com "Onde está, o que já foi feito, quem avisou…" (até 500 caracteres, 016b RN-7);
  - "Adicionar foto" não entra (RN-12).

  _(fonte: design, passo 3)_
- **RN-5** **Solução sugerida, moldura:**
  - modal de até 780 px;
  - topo com "Avisar um problema · cruzado com a escala de hoje às HH:MM" (a hora do cálculo da 016c), o título "Solução sugerida" e a linha "**Pneu furado** · Micro 1014 · linha 202 · Laticínios Vertente". A linha e o cliente são os da primeira viagem afetada ou da próxima. Sem viagem hoje: "sem viagem hoje";
  - aviso laranja com ícone, quando a 016c manda (ar-condicionado exigido pelo contrato: "O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.");
  - rodapé: "← Voltar" à esquerda (volta ao passo 3; não aparece quando a solução é aberta pelo painel do aviso), "Só registrar" (cinza) e "Resolver agora" (escuro). Enquanto grava, os dois botões ficam desabilitados.

  _(fonte: design; 016c RN-1, RN-2 e RN-6)_
- **RN-6** **Cartões do topo da solução** (lado a lado, a partir de 280 px cada):
  - **"Viagens afetadas hoje"** (cinza): uma linha por viagem, com a hora grande e "**Linha 302** · viagem 031 · ida", e embaixo "Bruno Carvalho · Ônibus 1009 · <nome da linha>";
  - **conserto rápido** (016c RN-3), enquanto "Trocar" está desmarcada: no lugar da lista, o círculo verde com ✓, "Nenhuma viagem afetada se o pneu for trocado até 12:05" (ou "se for abastecido até…") e "Próxima viagem do micro 1014: 12:35, linha 202 (<motorista>)." Marcando "Trocar", o cartão mostra a lista [HIPÓTESE];
  - **sem viagem afetada**: "Nenhuma viagem de hoje é afetada." (016c), no mesmo formato do ✓ verde;
  - **notas** embaixo, em cinza: a viagem em andamento da 016c ("Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto.") e, para cada viagem afetada cujo motorista não pode dirigir pelos documentos (011b), "A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico vencido." [fonte: design, `notes`];
  - **substituto** (verde): "Veículo substituto sugerido" ou "Motorista substituto sugerido", o nome grande e o motivo da 015b. Com mais de um apto, o link sublinhado "Ou usar <próximo apto>", que troca o substituto e o título para "Substituto escolhido". No último, "Voltar para <sugestão> (sugestão)". Os aptos e a ordem são os da 015b (RN-5 da 015b), até 3. Quando a 016c sugere um por viagem, o cartão lista "031 → 1007" por linha, sem "Ou usar".

  _(fonte: design, `sol`; 016c RN-2 a RN-4)_
- **RN-7** **"O que fazer"**: linhas com uma caixa de marcar própria (22 px, cantos de 7 px, escura com ✓ quando marcada, apagada e sem clique quando não se aplica), o título em negrito e uma linha de apoio:
  1. **"Trocar nas viagens afetadas"**. A linha de apoio lista as viagens na troca de motorista ou com uma viagem só ("Thiago Santos → <substituto> nas viagens 015 (07:05) e 036 (18:05)", "… na viagem 015 (07:05)"). Na troca de veículo com mais de uma viagem, resume ("1009 → 1007 nas 3 viagens, a partir das 14:10"). Sem viagem: "Nada a trocar — nenhuma viagem afetada". Sem substituto: "Sem substituto livre agora — o tráfego precisa escalar alguém", com o link "Abrir a Escala";
  2. **"Avisar os motoristas pelo WhatsApp"**, com "Para Bruno Carvalho e Vinícius Lima" ou "Nenhum motorista para avisar". Marcada, abre "Prévia da mensagem" em quadro cinza, com o texto da 015c;
  3. **"Avisar o cliente"**, com "Para Sílvia Rangel · Metalúrgica Ferrovale" ou "Nenhum cliente afetado". Marcada, abre a prévia da 016c;
  4. **"Abrir o conserto na oficina"** (016c, não está no design), com "Corretiva · oficina Própria". Com OS ligada, a linha vira o texto "Conserto já aberto: OS-0241 (em diagnóstico)." com o link;
  5. **"Abrir pendência"**, sempre marcada e sem clique, porque o aviso sempre fica registrado com quem cuida (016b). Tem a frase da tarefa (RN-8) e, embaixo:
     - "Para", controle segmentado **Eu · Oficina · Tráfego**, mais o link "Outra pessoa" da 016b;
     - "Prazo · hoje até", campo de hora, com o link "Outro dia" para escolher a data [HIPÓTESE];
     - à direita, quem cuida: "Sr. Lessa (você)", "Júlio Ramos, tráfego" ou, só com o papel, "qualquer pessoa da Oficina" [HIPÓTESE];
     - o aviso repetido da 016b (RN-8), quando houver, logo abaixo.

  Quais linhas aparecem e quais vêm marcadas continua pela 016c (RN-3, RN-5 e RN-17). _(fonte: design, "O que fazer"; 016c)_
- **RN-8** **Frase da tarefa** na linha "Abrir pendência". É só texto da tela e não é gravado [HIPÓTESE]:
  - Pneu furado: "Trocar o pneu do micro 1014";
  - Quebrou / não liga: "Consertar o ônibus 1009 (não liga)" quando não roda, e "Verificar o defeito do ônibus 1009" quando roda;
  - Ar-condicionado: "Consertar o ar-condicionado do ônibus 1003";
  - Precisa abastecer: "Abastecer o micro 1014";
  - Acidente: "Registrar o acidente do ônibus 1004: boletim, seguro e fotos";
  - Outro: "Verificar o problema do ônibus 1004";
  - Motorista faltou: "Registrar a falta de Thiago Santos e falar com ele";
  - Acidente ou Outro com motorista: "Falar com <nome> sobre o acidente" ou "Verificar o problema com <nome>".

  _(fonte: design, `PEND`; frases com motorista: [HIPÓTESE])_
- **RN-9** **Responsável marcado de início:** o da 016b (RN-6), menos **Acidente**, que passa a vir com **Eu**, para ônibus e para motorista, como no design (`solve()`: acidente e outro → "Eu"). O prazo começa vazio, menos no conserto rápido (016c RN-3). O design começa com uma hora (12:00 ou 18:00), mas esse prazo não teria origem. _(fonte: design; 016b RN-6; 016c RN-3)_
- **RN-10** **Mensagem final** (pílula escura embaixo, no centro, por 12 segundos, com "Ver o aviso" e "×"):
  - "Resolver agora": "✓ Pronto — " e, separadas por " · ", só as partes que aconteceram:
    - a troca: "Ônibus 1007 assume a linha 302" ou "<substituto> assume a viagem 015 (07:05)";
    - as mensagens: "N mensagens enviadas", com motoristas mais o cliente, ou "1 mensagem enviada";
    - o conserto: "conserto aberto (OS-0242)";
    - quem cuida: "pendência: Tráfego até 15:00" ou, sem prazo, "pendência: Tráfego";
  - "Só registrar": "Problema registrado. Fica nos alertas até alguém decidir.".

  Esses textos substituem o "Aviso registrado." da 016b e o "Feito: …" da 016c. "Desfazer" não entra (RN-12). _(fonte: design, `resolve()`; 016c P-5: a parte "pendência: …" deixa claro que o aviso continua aberto)_
- **RN-11** **Estilo:** Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar da Manrope e dos vermelhos do design. Botões principais escuros (#24221f) como no design. O resto (cantos, sombras, espaçamentos, tamanhos de 13 a 24 px) vem do design. _(fonte: ADR-011)_
- **RN-12** **Não entram:**
  - os chips "Cenários da demo" (A, B, C);
  - "Adicionar foto": foto é demanda futura (016b, fora do escopo; ADR-024);
  - "Desfazer" na mensagem final (016c, fora do escopo);
  - a mensagem aos motoristas e ao cliente **sem troca** ("o pneu será trocado até…; viagens mantidas"), que precisaria de um texto novo da 015c.

  _(fonte: brief de fidelidade; 016b; 016c)_
- **RN-13** **Regras que não mudam:** categorias por perfil, alvos ativos da empresa, validações e textos de erro (016b RN-7), aviso repetido (016b RN-8), viagens afetadas, conserto rápido, substituto, opções, tudo ou nada e escala mudada (016c RN-2 a RN-7), permissões (016b RN-15; 016c RN-17), histórico (016b RN-16; 016c RN-18) e isolamento. _(fonte: 016b; 016c)_

## Critérios de aceite
Dados: seed local da IML com a 016c, D = 06/10/2026, relógio às 06:40. Os cenários A, B e C são os da 016c (CA-4 a CA-6).

- **CA-1** (passo 1) Dado `diretor.lessa@exemplo.com.br`, Quando clica em "Avisar um problema", Então vê:
  - "Avisar um problema · passo 1 de 3", a barra com 1 de 3 segmentos escuro e "O que aconteceu?";
  - o subtítulo "Toque numa opção. O sistema cruza com a escala de hoje e sugere o que fazer.";
  - os 7 cartões com os ícones do design, nas cores da RN-2;
  - "Cancelar" e "Continuar" apagado, sem "Cenários da demo".

  Quando toca em "Pneu furado", Então vai direto ao passo 2, sem clicar em "Continuar". Dado `edson.pires@exemplo.com.br`, Então são 6 cartões, sem "Motorista faltou" (016b CA-14).
- **CA-2** (passo 2) Então o topo mostra "passo 2 de 3", o chip "Pneu furado", "Com qual ônibus ou motorista?", a busca com "Prefixo do ônibus ou nome do motorista" e "Ônibus da escala de hoje · por horário", com 8 linhas nesta ordem: 1012 (próx. 07:05), 1017 (próx. 07:05), 1016 (próx. 07:25), 1001 (próx. 12:35), 1014 (próx. 12:35), 1013 (próx. 12:40), 1002 (próx. 12:45) e 1003 (próx. 13:05). A linha do 1014 é "Micro 1014", "linha 202 · Laticínios Vertente" e "próx. 12:35". Quando digita:
  - "1010", Então vê "Resultados na escala de hoje" e "reserva · na garagem";
  - "1011", Então vê "parado — licença de fretamento vencida";
  - "1015", Então vê "na oficina (OS-0238)";
  - "zzz", Então vê "Nada encontrado na escala de hoje. Confira o prefixo ou o nome.".

  Quando toca no 1014, Então vai ao passo 3. Voltando, a linha mostra "✓ selecionado".
- **CA-3** (passo 3) Então o topo mostra "passo 3 de 3", os chips "Pneu furado" e "Micro 1014", "Dá para rodar?" com "Sim · dá para rodar" e "Não · precisa parar", e depois "Observação (opcional)" com "Onde está, o que já foi feito, quem avisou…". Não há "Adicionar foto". "Ver solução sugerida" fica apagado até a resposta. Quando escolhe "Não" e clica, Então o botão mostra "Cruzando com a escala…" e abre a solução. Clicar no chip "Micro 1014" volta ao passo 2. Com "Motorista faltou" e Thiago Santos, Então aparece "Mais algum detalhe?" com o quadro "Sem motorista a viagem não sai. Na próxima tela o sistema sugere um substituto livre.", e o botão já está ativo. Com "Outro" e um motorista, Então a pergunta é "Ele pode dirigir hoje?".
- **CA-4** (solução, cenário B) Dado o 1014, "Pneu furado", "Não", Então a solução mostra:
  - "Avisar um problema · cruzado com a escala de hoje às 06:40", "Solução sugerida" e "**Pneu furado** · Micro 1014 · linha 202 · Laticínios Vertente";
  - o cartão com ✓ verde: "Nenhuma viagem afetada se o pneu for trocado até 12:05" e "Próxima viagem do micro 1014: 12:35, linha 202 (<motorista da 019>).";
  - "Trocar nas viagens afetadas" desmarcada, com "1014 → <substituto da 015b> nas 3 viagens, a partir das 12:35". Marcando, o cartão passa a listar 019 (12:35), 025 (13:25) e 045 (21:45);
  - "Abrir o conserto na oficina" desmarcada;
  - "Abrir pendência" marcada e sem clique, com "Trocar o pneu do micro 1014", "Oficina" marcada no controle "Para", "Prazo · hoje até" com 12:05 e "qualquer pessoa da Oficina".

  Quando clica em "Só registrar", Então aparece "Problema registrado. Fica nos alertas até alguém decidir." com "Ver o aviso", e o resultado gravado é o do CA-5 da 016c.
- **CA-5** (solução do 1009, pelo painel) Dado o painel do aviso do 1009 (seed da 016c), Quando o diretor clica em "Ver solução sugerida", Então a solução abre sem os passos e sem "← Voltar", e mostra:
  - "**Quebrou / não liga** · Ônibus 1009 · linha 302 · Metalúrgica Ferrovale";
  - em "Viagens afetadas hoje", 14:10 "Linha 302 · viagem 031 · ida" com "Bruno Carvalho · Ônibus 1009 · …", 15:05 (034) e 23:53 (051);
  - o cartão verde "Veículo substituto sugerido", "Ônibus 1007" e o motivo da 015b;
  - "Trocar nas viagens afetadas" marcada, com "1009 → 1007 nas 3 viagens, a partir das 14:10";
  - "Avisar os motoristas pelo WhatsApp" marcada, com "Para Bruno Carvalho e Vinícius Lima" e a prévia aberta;
  - "Avisar o cliente" marcada, com "Para Sílvia Rangel · Metalúrgica Ferrovale" e a prévia aberta;
  - "Conserto já aberto: OS-0241 (em diagnóstico)." com o link;
  - "Abrir pendência" com "Consertar o ônibus 1009 (não liga)", "Tráfego" marcado e "Júlio Ramos, tráfego".

  Com mais de um apto, Quando clica em "Ou usar <2º apto>", Então o título vira "Substituto escolhido" e a linha de "Trocar" muda junto. Quando volta à sugestão e clica em "Resolver agora", Então aparece "✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego" com "Ver o aviso", e o resultado gravado é o do CA-3 da 016c.
- **CA-6** (cenário C) Dado o 1003, "Ar-condicionado", "Sim", Então aparecem:
  - o aviso laranja "O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.";
  - as viagens 022 (13:05), 028 (14:05), 042 (21:05) e 048 (22:05);
  - as notas "Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto." e "A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico vencido.";
  - "Abrir pendência" com "Consertar o ar-condicionado do ônibus 1003".
- **CA-7** (cenário A) Dado `julio.ramos@exemplo.com.br`, "Motorista faltou" e Thiago Santos, Então a solução mostra:
  - "**Motorista faltou** · Thiago Santos · linha 401 · Atlas Log — Centro de Distribuição";
  - as viagens 015 (07:05) e 036 (18:05);
  - o cartão "Motorista substituto sugerido" com o substituto da 015b;
  - "Trocar" com "Thiago Santos → <substituto> nas viagens 015 (07:05) e 036 (18:05)";
  - "Abrir pendência" com "Registrar a falta de Thiago Santos e falar com ele" e "Tráfego" marcado.

  Quando escolhe "Eu" e clica em "Resolver agora", Então a mensagem começa com "✓ Pronto — <substituto> assume as viagens 015 (07:05) e 036 (18:05)" e termina com "pendência: Eu".
- **CA-8** (responsável de início) Dado "Acidente" no ônibus 1004, Então "Eu" vem marcado, com "Sr. Lessa (você)", e a tarefa é "Registrar o acidente do ônibus 1004: boletim, seguro e fotos". Dado "Precisa abastecer" no 1014, Então "Tráfego" vem marcado (016b).
- **CA-9** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo) na solução do 1009, Então as linhas "Trocar" e "Avisar" não aparecem, e o resto segue o CA-5 (016c CA-15). Dado `renata.duarte@exemplo.com.br` (cliente), Então o botão não existe, como na 016b.
- **CA-10** (isolamento) Dado as empresas A e B da 016b (CA-16), Quando o diretor de B abre o passo 2, Então a lista, as próximas saídas, as linhas, os clientes e as situações vêm só de B. Buscar o prefixo de A não acha nada.
- **CA-11** (estados) _(testes de componente)_
  - Dado a busca do passo 2 lenta, Então aparecem linhas-esqueleto no formato da lista (círculo e duas linhas). Dado que a busca falha, Então aparece o erro da 016b com "Tentar de novo".
  - Dado a solução lenta, Então os cartões e "O que fazer" mostram esqueleto, e "Só registrar" já funciona (016c CA-17).
  - Dado que o cálculo falha, Então o cartão das viagens mostra "Não foi possível calcular a solução agora." com "Tentar de novo".
  - Dado que a rede cai ao clicar em "Resolver agora", Então a mensagem da 016c aparece em vermelho acima do rodapé, e as escolhas ficam.
  - Dado a escala mudada por outra pessoa, Então "A escala mudou. A solução foi atualizada." aparece no lugar do aviso laranja.
- **CA-12** (comparação visual) Dado o app em 1440 × 900 e o `AvisarProblema.dc.html` aberto no navegador na mesma largura, nos mesmos estados (passo 1 vazio; passo 2 com "Pneu furado"; passo 3 do 1014 com "Não"; solução do cenário B com "Trocar" marcada; solução do 1009; mensagem final), Quando as capturas são postas lado a lado (anexadas ao PR), Então a moldura, os cartões, a lista, os botões, as caixas de marcar, as prévias e o rodapé batem em estrutura, textos, espaçamentos, cantos e sombras. As diferenças aceitas são só estas:
  - Poppins e #E11D2E no lugar da Manrope e dos vermelhos do design;
  - sem "Cenários da demo", "Adicionar foto" e "Desfazer";
  - "Abrir pendência" sempre marcada e o link "Outra pessoa";
  - a linha "Abrir o conserto na oficina" (016c);
  - prazo vazio quando não há conserto rápido;
  - textos das prévias da 015c e da 016c;
  - nomes completos dos clientes ("Laticínios Vertente", e não o nome curto do protótipo);
  - horários, viagens e substitutos da massa e da 015b (12:35 e não 12:45; o substituto da 015b).

  O design não tem versão de celular: não há comparação em 375 px.
- **CA-13** (nada quebra) Os testes de API da 016b e da 016c continuam passando sem mudança: gravação, validações, histórico, permissões e isolamento. Nos testes de componente, mudam só os textos e a estrutura listados nas notas do dev:
  - "Nenhum ônibus ou motorista encontrado." vira "Nada encontrado na escala de hoje. Confira o prefixo ou o nome.";
  - os grupos "Ônibus" e "Motoristas" viram uma lista só;
  - "Aviso registrado." e "Feito: …" viram as mensagens da RN-10;
  - "Nenhum ônibus livre atende estas viagens. Troque pela Escala." vira a linha de apoio da RN-7;
  - Acidente com ônibus passa a vir com "Eu" (RN-9).

**Não se aplica:** sem conexão do app do motorista (fase 2); moeda; placa (o modal mostra o prefixo). A auditoria não muda: é a da 016b e a da 016c.

## Dados de teste
| Registro | Usado em |
|---|---|
| Micro 1014: 019 (12:35), 025 (13:25), 045 (21:45), linha 202, Laticínios Vertente (cenário B) | CA-2, CA-3, CA-4, CA-8 |
| Aviso do 1009 (seed da 016c), OS-0241, viagens 031, 034, 051, Bruno Carvalho, Vinícius Lima, Sílvia Rangel | CA-5, CA-9 |
| Ônibus 1003: 012 em andamento, 022, 028, 042, 048; CT-2024-007 exige ar; Rogério Campos com toxicológico vencido (CF-2) | CA-6 |
| Thiago Santos: 015 (07:05) e 036 (18:05), linha 401, Atlas Log (cenário A) | CA-3, CA-7 |
| 1010 (reserva), 1011 (licença vencida), 1015 (OS-0238); próximas saídas de hoje às 06:40 (1012 e 1017 às 07:05, 1016 às 07:25…) | CA-2 |
| Ônibus 1004 (sem OS) | CA-8 |
| `diretor.lessa`, `julio.ramos`, `edson.pires`, `patricia.moura`, `renata.duarte`; empresas A e B da 016b | CA-1, CA-7, CA-9, CA-10 |

## Fora do escopo
- Qualquer regra nova de solução, substituto, troca, mensagem ou OS: são da 016c, da 015b, da 015c e da 024c.
- Foto e áudio no aviso; "Desfazer" o "Resolver agora"; cenários da demo.
- Mensagem aos motoristas e ao cliente quando não há troca (RN-12).
- Painel do aviso, "Dar como resolvido" e "Cancelar aviso" (016b e 016c), sem mudança visual nesta demanda.
- Versão de celular do modal (casca de celular é demanda futura, como na 016b).

## Perguntas em aberto
- [x] (bloqueante? não) No design, desmarcar "Abrir pendência" e clicar em "Resolver agora" dá o problema como resolvido na hora. No Movia, o aviso sempre fica aberto com quem cuida até alguém dar como resolvido (016c RN-8), por isso a caixa fica marcada e sem clique (RN-7). Quer que desmarcar signifique "já resolvido"? — quem responde: Isabela. **Recomendação:** não por enquanto; "Dar como resolvido" fica a um toque no painel.
  - **Decidido pela recomendação** (perguntas não bloqueantes desta rodada): a caixa fica marcada e sem clique.

## Notas do analista
- **Ordem com a 016c:** esta demanda só começa depois do merge da 016c, que está em desenvolvimento. Se a 016c ainda não tiver saído, o dev da 016c pode usar esta demanda como guia visual, sem mudar as regras. Tudo o que é regra ficou referenciado na 016c, e o que fica aqui é apresentação.
- **Tamanho:** cerca de 2 a 3 dias, quase tudo no frontend (modal, lista, cartões e caixas de marcar). O backend só amplia a resposta da busca de alvos (próxima saída, linha, cliente e situação) e devolve na solução os aptos da 015b em ordem (até 3) e o alerta de documento do motorista de cada viagem afetada. Sem migração.
- **Por que a lista do passo 2 muda de forma:** o design ordena por horário e mostra a linha e a próxima saída. É isso que responde "qual é o ônibus da linha 202?" sem o diretor lembrar o prefixo. A regra da 016b ("quem tem viagem hoje primeiro") continua valendo: a ordem por horário é um refinamento dela.
- **Textos do protótipo que viram regra:** "Falar com Thiago Santos e definir quem faz a volta das 18:05" e a nota "A volta das 18:05 continua com Thiago…" são do roteiro da demonstração (`curated`) e não entram. A frase genérica da RN-8 vale para todos.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Sem migração.** Só leitura nova e campos novos nas respostas; nada muda no que é gravado.
- **Backend, `pendencias` (`GET /api/pendencias/alvos`)**: cada alvo ganha `prefixo`, `proximaSaida` (a próxima saída programada depois de agora), `linha` e `cliente` (da próxima viagem ou, sem ela, da primeira de hoje) e `situacao` (sem viagem hoje: "na oficina (OS-0238)" pela `OnibusNaOficina` da Manutenção, "parado — licença de fretamento vencida" pela `DocumentosDosDonos`, "reserva · na garagem"; motorista: "sem viagem hoje · CNH D"). A ordem do JSON não muda (a tela ordena por horário). As duas dependências novas (`manutencao` e `documentos`) não criam ciclo.
- **Backend, `escala` (`SolucaoSugerida`)**: a solução ganha `calculadaAs` ("06:40"), `referencia` (linha e cliente da primeira afetada ou da próxima viagem), `sentido` e `nomeDaLinha` em cada viagem afetada, `alertas` (motorista de viagem afetada que não pode dirigir pelos documentos, 011b) e `aptos` (até 3 aptos da 015b em ordem, cada um com o motivo e as prévias da 015c e da 016c, para o "Ou usar"). O que já existia não muda (CA-13).
- **Frontend, `pendencias`**: `modal-avisar` reescrito com a moldura do design (passo N de 3, barra, rodapé), cartões com os ícones SVG do design, lista do passo 2 por horário, botões grandes do passo 3; `solucao-sugerida` vira cartões + "O que fazer" com caixas de marcar próprias; novo `para-e-prazo` (controle segmentado "Para", "Prazo · hoje até", "Outro dia", quem cuida); `modal-da-solucao` (painel) com a mesma moldura e sem "← Voltar"; mensagem final pelo `AvisosService` (campo opcional de duração, 12 s). `escolha-do-responsavel` fica para o "Trocar responsável" (016b), sem mudança.
- **Testes**: seed da IML às 06:40 (`AvisarFielAoDesignComOSeedTest`), isolamento A/B dos alvos (`AlvosIsolamentoTest`), testes de componente do modal e da solução (`avisar-041.spec.ts`) e ponta a ponta (`e2e/avisar-041.spec.ts`).
- **Riscos**: os testes de componente da 016b e da 016c olham a estrutura antiga (ajustados só no que a CA-13 lista); casca e `compartilhado` intocados, salvo o campo opcional de duração do aviso.

## Notas do dev
Branch: `demanda/041-avisar-problema-fiel-ao-design`. Sem migração.

**Como testar à mão** (perfil local, `diretor.lessa@exemplo.com.br`):
1. Topo → "Avisar um problema": passo 1 com os 7 cartões coloridos; um toque em "Pneu furado" já vai ao passo 2.
2. Passo 2: a lista por horário (até 8), a busca em foco; "1010", "1011" e "1015" mostram a situação; "zzz" mostra "Nada encontrado…". Tocar no "Micro 1014" vai ao passo 3; "Voltar" mostra "✓ selecionado".
3. Passo 3: "Não · precisa parar" e "Ver solução sugerida" ("Cruzando com a escala…" enquanto calcula).
4. Solução: antes das 10:35 (duas horas antes da 019) aparece o conserto rápido com o ✓ verde; marcar "Trocar" mostra as 3 viagens e o substituto. "Só registrar" fecha com "Problema registrado. Fica nos alertas até alguém decidir." e "Ver o aviso".
5. Pendência do 1009 (Alertas ou `/pendencias/3bc341af-d265-5fcb-b141-cbcc0ff6ce11`) → "Ver solução sugerida": sem "← Voltar", "Ou usar Ônibus 1008" troca o substituto e as prévias; "Resolver agora" mostra os links do WhatsApp e, ao fechar, "✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego".

**O que mudou no backend** (só campos novos; os testes de API da 016b e da 016c passam sem mudança):
- `GET /api/pendencias/alvos`: `prefixo`, `proximaSaida`, `linha`, `cliente` e `situacao` (classe nova `AlvosDoAviso`, que tirou o `alvos()` do `ServicoDePendencias`). A ordem do JSON continua a da 016b; a tela ordena por horário.
- `GET /api/solucao` e `/api/solucao/avisos/{id}`: `calculadaAs`, `referencia`, `alertas`, `aptos` e, em cada viagem afetada, `sentido`, `nomeDaLinha` e `nomeDoVeiculo`.

**Decisões**
- **Situação do ônibus sem viagem hoje** [HIPÓTESE]: oficina ("na oficina (OS-0238)", pela `OnibusNaOficina`) vence documento ("parado — licença de fretamento vencida"; van "parada"), que vence "reserva · na garagem". Motorista sem viagem: "sem viagem hoje · CNH D" e "livre". O gênero do documento ("vencida"/"vencido", "o exame"/"a CNH") sai do nome do tipo, que é configurável: termina em "a" ou "ão", ou é a CNH, é feminino.
- **"Ou usar"**: a API devolve até 3 aptos da 015b, cada um com as suas prévias (da 015c e da 016c), para a troca de substituto não precisar de outra chamada. O "Resolver agora" manda o apto escolhido em todas as viagens; a 015b confere de novo na gravação.
- **Notas de documento** só na troca de veículo: na troca de motorista, o motorista com documento vencido é justamente quem sai.
- **Linhas "Trocar" e "Avisar"** aparecem, apagadas, para quem troca a escala (administrador, diretor e tráfego) quando não se aplicam ("Nada a trocar — nenhuma viagem afetada"); para os outros perfis continuam escondidas (016c RN-17, CA-9).
- **"Resolver agora"** continua como na 016c: só aparece com alguma opção que o perfil pode marcar e fica apagado sem "Trocar" ou "Abrir o conserto" marcado (o design deixa sempre ativo, mas aí ele faria o mesmo que "Só registrar").
- **Links do WhatsApp**: quando o "Resolver agora" prepara mensagens, a tela "Solução aplicada" da 016c continua (agora com o texto "✓ Pronto — …"), porque é por ela que as mensagens saem (015c, `wa.me`); ao fechar, a pílula escura aparece. Sem mensagens, o modal fecha direto na pílula, como no design.
- **"Só registrar" pelo painel** deixa o aviso como está; se "Para" ou o prazo mudaram, grava pelo "Trocar responsável" da 016b. Fecha com "Problema registrado. Fica nos alertas até alguém decidir."
- **"Cruzando com a escala…"**: o botão espera a solução até 0,8 s; depois abre a solução com os esqueletos e "Só registrar" já funciona (CA-11).
- **"Outro dia"** abre o campo de data ao lado da hora; o rótulo vira "Prazo · dia e hora".
- **Da ficha** (alvo fixo), o alvo aparece como chip sem clique no passo 1 e no 3.
- **Mensagem final** pelo `AvisosService` da casca, com o campo opcional `duracao` (12 s); nada mais mudou em `compartilhado`.
- Cores das categorias como variáveis do componente (`moldura-do-aviso.scss`/`passos-do-aviso.scss`), apontando para os tokens que já existem; azul e roxo do design não tinham token.

**Testes de componente da 016b e da 016c ajustados (CA-13)**: além dos itens da CA-13, a solução abre por "Ver solução sugerida" (inclusive no "Motorista faltou", que agora tem o passo 3 "Mais algum detalhe?"); o resumo "Micro 1014 · Pneu furado · Não roda" deu lugar à linha do topo do design; "Quem cuida?" virou o controle "Para" (o dia aparece por "Outro dia"); as prévias viraram um quadro por destinatário; "Fechar" do painel virou "Só registrar"; a escala mudada aparece no lugar do aviso laranja; o texto do conserto rápido segue a RN-6.

**Capturas da CA-12** em `docs/qa/capturas/041/` (1440 × 900, `design-*` e `app-*`): passo 1, passo 2 com "Pneu furado", passo 3 do 1014 com "Não", solução do cenário B com "Trocar" marcada, solução do 1009 e mensagem final (`app-6a` é a tela dos links do WhatsApp). O app roda às 04:2x do relógio real, por isso os horários e o substituto do cenário B diferem da massa às 06:40.

**Débitos**
- A comparação visual é por captura; não há teste automático de pixel.
- `escala.scss` já passava do orçamento de 8 kB antes desta demanda (aviso do build, não erro).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
