---
id: 044
titulo: Afastar o motorista com documento vencido direto do alerta, trocando as viagens de hoje dele
status: em_revisao
prioridade: MVP
depende_de: [015b, 015c, 016c, 033a, 034]
telas: ["Afastar-alertas.dc.html (canvas do revamp, aprovado pela Isabela): linha 'Exame toxicológico — Rogério Campos' em Alertas com o contexto 'Dirigindo agora na linha 103, chega às 06:52 · escalado de novo às 21:05' e a ação 'Afastar'; modal 'Afastar Rogério Campos'; aviso do rodapé com 'Desfazer'; selo 'Afastado após a chegada'"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: nenhuma prevista
criada_em: 2026-10-15
---

# 044 — Afastar o motorista com documento vencido direto do alerta, trocando as viagens de hoje dele

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Quando o exame toxicológico de um motorista vence, ele não pode dirigir (011b; HANDOFF §6, regras 2 e 3). Se ele está dirigindo agora, não se troca o motorista no meio do trajeto: a ação é "Afastar após a chegada" e trocar as viagens seguintes (HANDOFF §6, regra 4). Isso já existe, mas espalhado:
- **Alertas** (033a) mostra "Exame toxicológico — Rogério Campos · venceu ontem", só com "Ver motorista" e, para o administrador, "Anexar";
- **Escala** (015b) tem "Afastar após a chegada" no cartão do conflito e, à parte, "Aplicar sugestão" para a viagem das 21:05;
- as mensagens aos motoristas saem pela Escala, em "Enviar alterações" (015c).

Quem vê o alerta precisa saber que ele está na rua e ir até a Escala para resolver em dois passos. O design aprovado (`Afastar-alertas.dc.html`) resolve na própria linha do alerta: mostra que ele está dirigindo, oferece "Afastar" e, num modal, afasta depois da chegada e troca as viagens dele de uma vez.

**O que já existe e é reaproveitado, sem regra nova de cálculo:**
- o afastamento após a chegada (015b RN-8: `ServicoDeTrocas.afastar`, registro em `escala_alteracao` e no histórico do motorista);
- a troca de motorista com confirmação, tudo ou nada e histórico da viagem (015b RN-7 e RN-10, `TrocasNaEscala.trocar`);
- o substituto sugerido (015b RN-5 e RN-6, `CalculoDosCandidatos`) e as viagens afetadas, a viagem em andamento e as prévias das mensagens como na solução sugerida (016c e 041, `SolucaoSugerida`);
- as mensagens aos motoristas e o desfazer antes do envio (015c, `CalculoDoEnvio`: o texto do afastado já existe: "após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório.").

## Objetivo
Na tela de Alertas, quem monta a escala vê que o motorista com documento vencido está dirigindo ou escalado hoje e, com "Afastar", tira ele da escala depois da chegada e passa as viagens de hoje para o substituto sugerido, numa confirmação só, com "Desfazer".

## Histórias
- Como tráfego, às 06:40, quero ver no alerta do Rogério que ele está dirigindo agora e chega às 06:50, para não deixar ele sair de novo às 21:05.
- Como tráfego, quero afastar e trocar as viagens dele num lugar só, sem ir à Escala.
- Como diretor, quero desfazer na hora se afastei a pessoa errada.

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo`. "Viagens de hoje" são as da escala do dia (015a); a escala de amanhã não existe no sistema (015a, 036 D-3).

**Quando a linha muda**
- **RN-1** **Linha que ganha "Afastar":** linha de **documento** de **motorista ativo**, no grupo **Vencido**, de um tipo **obrigatório** (o que tira o "pode dirigir", 011b), quando o motorista tem em D:
  - (a) uma viagem **em andamento** da qual ainda não foi afastado após a chegada (015b RN-8); ou
  - (b) uma ou mais viagens **programadas** com saída depois de agora.

  Nas demais linhas nada muda. Com mais de um documento vencido do mesmo motorista, só a primeira linha dele (na ordem da tela) ganha "Afastar" e o contexto [HIPÓTESE]. _(fonte: design; 015b RN-8; HANDOFF §6, regra 4)_
- **RN-2** **Contexto** (13 px, cinza, ao lado do chip da categoria), para todos os perfis que veem a linha:
  - (a) em viagem: "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05"; com mais viagens: "… · escalado de novo às 14:10 e 21:05"; com mais de 3: "… · escalado em mais 4 viagens hoje, a próxima às 14:10"; sem outra viagem: só "Dirigindo agora na linha 103, chega às 06:50";
  - (b) só programadas: "Escalado hoje às 21:05" (e as mesmas variações);
  - depois do afastamento (RN-9): "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes" ("3 viagens passaram para Adriano Gomes e Anderson Rodrigues"); sem trocas: "Sai da escala às 06:50";
  - depois só das trocas, sem viagem em andamento: "1 viagem de hoje passou para Adriano Gomes".

  A chegada é a prevista da viagem. As viagens "passaram para" são as trocas de motorista de D que saíram dele e não foram desfeitas. _(fonte: design; textos do caso (b) e das variações: [HIPÓTESE])_
- **RN-3** **Ação principal "Afastar"** (vermelho da marca, cantos de 10 px, 40 px de altura) no lugar de "Anexar", para administrador, diretor e tráfego (quem troca a escala, 015b RN-13). "Ver motorista" continua. O administrador, enquanto a linha mostra "Afastar", renova pelo "Anexar" da ficha do motorista; depois do afastamento, a linha volta a ter "Anexar" para ele (RN-9). Administrativo: vê o contexto, sem "Afastar" (015b RN-13). _(fonte: design, `primario: 'Afastar'`; perfis: 015b)_

**Modal "Afastar Rogério Campos"** (cartão de 640 px, cantos de 20 px, véu do sistema; fecha com "×", "Cancelar" e Esc, e o foco volta ao "Afastar")
- **RN-4** **Cabeçalho:** ícone de pessoa com "×" em quadrado vermelho-claro; título "Afastar Rogério Campos" (20 px, 600); abaixo, "O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado." (o nome do tipo com o artigo, como na 041, `comArtigo`; dois ou mais vencidos: "Os documentos exame toxicológico e CNH venceram. …"). O texto não usa "ele" nem "ela" (013b RN-9). _(fonte: design; [HIPÓTESE] em tirar o gênero)_
- **RN-5** **Caso (a), em viagem:** faixa laranja (`#fff5ea` / `#7a3a08`, ícone de relógio): "**Rogério Campos está dirigindo agora** na viagem 012 da linha 103, com chegada às 06:50. O afastamento vale **depois da chegada**, sem interromper a viagem." No caso (b), a faixa não aparece. _(fonte: design; 015b RN-8)_
- **RN-6** **"Viagens de hoje · N"** (15 px, 600): as viagens programadas dele em D com saída depois de agora, pela saída, numa lista com borda (cantos de 14 px), uma linha por viagem (`110px 1fr auto`): "Hoje 21:05" (600); "Linha 103 · volta · turno B" (cinza; sentido e turno da viagem); e, à direita, o substituto numa pílula verde (`#eaf6ee` / `#1f6b3a`). O substituto é o da 015b, calculado como na solução sugerida da 016c: um só para todas, se houver um apto em todas; senão, um por viagem. Sem apto para alguma: a pílula cinza "Sem substituto", e o texto "Nenhum motorista livre atende estas viagens. Troque pela Escala." com o link "Abrir a Escala" (016c). Abaixo da lista, em cinza 13 px: "Sugestão da escala: quem pode dirigir e está livre no horário. Dá para trocar depois na Escala." e "Viagens de amanhã em diante não entram: enquanto o documento estiver vencido, a escala de cada dia mostra as viagens dele como conflito.". Sem viagem programada (só a em andamento): "Nenhuma outra viagem hoje.". _(fonte: design; 015b RN-5 e RN-6; 016c; "só hoje": a escala só existe para D, [HIPÓTESE] na frase)_
- **RN-7** **"Mensagens prontas"** (15 px, 600): a prévia da mensagem ao motorista afastado, na caixa verde do design (`#eef7ec` / `#1f3a24`), "**Para Rogério Campos:**" e o texto da 015c para ele (o afastamento após a chegada e as viagens que ele não faz mais), como ficaria depois da confirmação. Abaixo, em cinza: "Adriano Gomes recebe a viagem nova na mensagem da Escala. As mensagens saem em 'Enviar alterações', como numa troca." (nomes de todos os substitutos). O texto das mensagens é o da 015c, e não o do design: ele não cita o tipo do documento (dado sensível, 015b RN-8). Nada é enviado nem gravado pelo modal além do que a RN-8 diz. _(fonte: design; 015c; 015b RN-8)_
- **RN-8** **Botões:** "Cancelar" (contorno) e o principal (vermelho): "Afastar e trocar a viagem" (1), "Afastar e trocar as 3 viagens" (N), "Afastar após a chegada" (caso (a) sem viagem programada) ou, no caso (b), "Trocar a viagem" / "Trocar as N viagens". Desabilitado com alguma viagem "Sem substituto" e enquanto grava (dois cliques gravam uma vez). Ao confirmar, **numa transação só**:
  1. caso (a): o afastamento após a chegada da 015b (RN-8 de lá): a viagem em andamento não muda; registro em `escala_alteracao` e "Afastado após a chegada da viagem 012" no histórico do motorista;
  2. as trocas de motorista da 015b nas viagens da lista, com o motivo **"Alerta: documento vencido"** no histórico de cada viagem e "alterado, não enviado" na Escala (015b RN-9).

  Se qualquer parte recusa (a viagem já começou, outra pessoa trocou, o substituto ficou ocupado, o motorista renovou o documento), nada é gravado, a API responde 409, e o modal recalcula as viagens e os substitutos e mostra "A escala mudou enquanto você decidia. As trocas foram atualizadas." (015b RN-11). _(fonte: design; 015b RN-7, RN-8, RN-10 e RN-11; motivo: [HIPÓTESE], sem citar o tipo do documento)_

**Depois de afastar**
- **RN-9** **Aviso do rodapé** (grafite, centro embaixo, `role="status"`): "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala." (N: "3 viagens foram trocadas, e as mensagens estão prontas…"; caso (b): "1 viagem de Rogério Campos foi trocada…"), com o botão **"Desfazer"**, por 10 segundos ou até fechar [HIPÓTESE no tempo]. A linha do alerta, sem recarregar a página:
  - ganha o selo **"Afastado após a chegada"** (pílula grafite `#24221f`, texto branco, 600) no caso (a);
  - troca o contexto (RN-2) e volta ao "Anexar" (administrador) ou só ao "Ver motorista" (diretor e tráfego).

  O selo aparece enquanto houver afastamento de D não desfeito para o motorista e o documento continuar vencido. A Escala e o Início seguem a 015b (RN-14): o conflito do motorista some, e a Escala mostra as alterações não enviadas. _(fonte: design; 015b)_
- **RN-10** **"Desfazer"** volta tudo o que a confirmação fez, numa transação só, pelo desfazer da 015c (só antes do envio e só se cada ação ainda é a última do campo na viagem): as viagens voltam ao Rogério, o afastamento é desfeito, e o histórico ganha as entradas de desfazer da 015c, com o motivo "Desfeito em Alertas antes do envio". Se alguma parte não puder voltar (já enviada pela Escala, ou trocada de novo por outra pessoa), nada volta e aparece "Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala." com o link "Abrir a Escala". _(fonte: design; 015c; texto da recusa: [HIPÓTESE])_

**Relação com as ausências da 034 (decisão)**
- **RN-11** **O afastamento não vira uma ausência da 034.** Ele continua o registro da 015b (o afastamento do dia em `escala_alteracao` e a linha no histórico do motorista), e quem tira o motorista da escala até a renovação continua sendo **o próprio documento vencido**, calculado na leitura (ADR-025): ao anexar o documento renovado, ele volta a poder dirigir e a ser sugerido, sem nenhuma ação a mais. Motivos:
  - a ausência da 034 exige data de fim (RN-2 de lá), e a renovação não tem data conhecida; um fim aberto mudaria a 034 e todas as leituras dela;
  - a ausência proíbe sobreposição (034 RN-3): um afastamento aberto bateria com férias já marcadas;
  - terminar a ausência sozinha ao anexar o documento criaria uma segunda fonte da mesma verdade, que pode divergir do documento;
  - a 034 já tratou o motorista ausente que também não pode dirigir como um conflito só, o do documento (034, Notas do dev), e deixou a união das duas coisas para depois da conversa com o diretor (034, Notas do analista).

  Consequência: a aba "Ausências" da ficha do motorista não mostra esse afastamento; ele aparece no "Histórico de alterações" da ficha ("Afastado após a chegada da viagem 012"). _(fonte: pedido da Isabela, "decida e registre"; 034; ADR-025)_

**Perfis, histórico e formatos**
- **RN-12** **Perfis:** "Afastar", o modal, confirmar e desfazer: administrador, diretor e tráfego. Administrativo: vê a linha com o contexto e o selo, sem "Afastar"; as rotas novas respondem 403. Manutenção: não vê linhas de motorista em Alertas (033a CA-5). Motorista e cliente: 403. _(fonte: 015b RN-13; 033a)_
- **RN-13** **Histórico** (ADR-019, mesma transação da gravação): no motorista, "Afastado após a chegada da viagem 012" (015b) e, ao desfazer, a entrada de desfazer da 015c; em cada viagem trocada, `motorista` "Rogério Campos" → "Adriano Gomes" com o motivo "Alerta: documento vencido" e o autor da sessão; ao desfazer, a volta. Nenhuma entrada cita o tipo do documento. _(fonte: 015b RN-10; 015c; ADR-020)_
- **RN-14** Formatos pt-BR: horas "HH:MM" de 24 h no horário de Brasília, datas dd/mm/aaaa no modal, o motorista pelo nome.

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed local da IML. Rogério Campos está com o exame toxicológico vencido em 05/10/2026, dirigindo a viagem **012** (linha 103, ônibus 1003, em andamento, chegada prevista 06:50) e escalado na **042** (21:05, linha 103). "O tráfego" é `julio.ramos@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`.

**Linha**
- **CA-1** (contexto e ação) Dado o tráfego em Alertas, Então a linha "Exame toxicológico — Rogério Campos" do grupo Vencido mostra "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05" e o botão vermelho "Afastar", além de "Ver motorista". As outras linhas não mudam. Dado a admin, Então essa linha tem "Afastar" no lugar de "Anexar", e as outras linhas de documento continuam com "Anexar". Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê o contexto e não vê "Afastar".

**Modal**
- **CA-2** (conteúdo) Dado o tráfego, Quando clica em "Afastar", Então o modal mostra:
  - "Afastar Rogério Campos" e "O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado.";
  - a faixa laranja "Rogério Campos está dirigindo agora na viagem 012 da linha 103, com chegada às 06:50. O afastamento vale depois da chegada, sem interromper a viagem.";
  - "Viagens de hoje · 1" com "Hoje 21:05", a linha 103 com o sentido e o turno da 042, e a pílula verde "Adriano Gomes", e as duas notas da RN-6;
  - "Mensagens prontas" com "Para Rogério Campos:" e o texto da 015c com "após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório." e "você não faz mais a viagem 042 (21:05), linha 103.", e a nota com "Adriano Gomes";
  - "Cancelar" e "Afastar e trocar a viagem".

  Quando aperta Esc, Então o modal fecha sem gravar, e o foco volta ao "Afastar".
- **CA-3** (confirmar) Dado o modal do CA-2, Quando o tráfego confirma, Então:
  - a viagem 012 continua com Rogério Campos e o 1003, em andamento;
  - a 042 passa a Adriano Gomes, com o histórico "motorista: Rogério Campos → Adriano Gomes", o autor Júlio Ramos, a hora e o motivo "Alerta: documento vencido";
  - o histórico de Rogério Campos tem "Afastado após a chegada da viagem 012";
  - o aviso do rodapé diz "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala." com "Desfazer";
  - a linha mostra o selo "Afastado após a chegada", o contexto "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes" e só "Ver motorista" (para a admin: "Anexar");
  - na Escala, o conflito de Rogério Campos sumiu, a 042 está tracejada com "↻" e o cabeçalho diz "2 alterações ainda não enviadas aos motoristas" (o afastamento e a troca, 015c);
  - em "Enviar alterações" da Escala, a prévia tem a mensagem do Rogério do CA-2 e a do Adriano com a viagem 042.
- **CA-4** (desfazer) Dado a confirmação do CA-3, Quando o tráfego clica em "Desfazer" no aviso, Então a 042 volta a Rogério Campos, o afastamento é desfeito, o histórico da 042 e o do motorista ganham as entradas de desfazer com "Desfeito em Alertas antes do envio", a Escala volta a ter o conflito e nenhuma alteração não enviada, e a linha volta ao contexto do CA-1 com "Afastar". Dado a confirmação do CA-3 seguida de "Marcar como enviadas" na Escala, Quando alguém tenta desfazer pela rota, Então recebe "Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala." e nada muda.
- **CA-5** (fim pela renovação) Dado a confirmação do CA-3, Quando a admin clica em "Anexar" na linha e renova o exame com validade 05/10/2027, Então a linha sai de Alertas, e Rogério Campos volta a aparecer como apto em "Trocar motorista" da Escala para uma viagem de hoje em que esteja livre. Nenhuma ausência aparece na aba "Ausências" da ficha dele.

**Outros casos**
- **CA-6** (caso b, sem estar dirigindo) Dado a viagem 012 gravada como concluída no teste, Então a linha mostra "Escalado hoje às 21:05" e "Afastar"; o modal não tem a faixa laranja e o botão é "Trocar a viagem". Quando confirma, Então a 042 passa a Adriano Gomes, nenhum afastamento é registrado, a linha não tem selo, mostra "1 viagem de hoje passou para Adriano Gomes" e volta a "Ver motorista".
- **CA-7** (só a viagem em andamento) Dado a 042 trocada para Adriano Gomes pela Escala antes de abrir Alertas, Então a linha mostra "Dirigindo agora na linha 103, chega às 06:50" e "Afastar"; o modal diz "Nenhuma outra viagem hoje." e o botão é "Afastar após a chegada". Ao confirmar, Então a linha ganha o selo "Afastado após a chegada" e o contexto "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes".
- **CA-8** (sem substituto) Dado Adriano Gomes e Anderson Rodrigues com folga em D (034) e nenhum outro motorista apto às 21:05, criados no teste, Então a 042 aparece com "Sem substituto", o texto "Nenhum motorista livre atende estas viagens. Troque pela Escala." com "Abrir a Escala", e o botão principal fica desabilitado.
- **CA-9** (escala mudou e tudo ou nada) Dado o modal aberto pelo tráfego, Quando o diretor troca a 042 para Anderson Rodrigues na Escala e depois o tráfego confirma, Então o tráfego vê "A escala mudou enquanto você decidia. As trocas foram atualizadas.", nada foi gravado pelo pedido dele (nem o afastamento), e o modal mostra o caso da CA-7. Dado uma falha forçada ao gravar o histórico do motorista, Então nem o afastamento nem a troca ficam gravados.
- **CA-10** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então as rotas de prévia, confirmar e desfazer respondem 403. Dado `edson.pires@exemplo.com.br` (manutenção), Então não vê a linha do Rogério em Alertas e as rotas respondem 403. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então 403. Dado o diretor e a admin, Então afastam como o tráfego.
- **CA-11** (isolamento) Dado as empresas A e B criadas no teste, A com um motorista de documento vencido em viagem, Quando o tráfego de B pede a prévia, confirma ou desfaz com o id do motorista, da viagem ou da ação de A, Então recebe 404 e nada muda em A; Alertas de B não mostra contexto, selo nem "Afastar" de A.
- **CA-12** (estados) Dado a prévia demorando, Então o modal mostra linhas-esqueleto; dado que ela falha, Então "Não foi possível calcular as trocas. Verifique sua conexão e tente de novo." com "Tentar de novo"; dado que a rede cai ao confirmar, Então o modal continua aberto, com "Não foi possível afastar agora. Verifique sua conexão e tente de novo.", e nada muda na linha; dado dois cliques seguidos no botão principal, Então uma confirmação só é gravada. A 390 px, o modal ocupa a largura toda com 16 px de margem e os botões descem um embaixo do outro. _(teste de componente)_
- **CA-13** (comparação visual) Dado o tráfego a 1440 px, Quando as capturas da linha antes e depois, do modal e do aviso do rodapé são postas ao lado de `Afastar-alertas.dc.html`, Então seguem o design. **Diferenças aceitas:** chegada às 06:50 (seed) e não 06:52; uma viagem na lista (só as de hoje: sem "Amanhã 05:10" e "Amanhã 14:20"), com Adriano Gomes; o texto das mensagens da 015c, sem o tipo do documento e sem "fale com o Júlio"; textos sem "ele"; o layout da linha de Alertas que estiver na `main` (033a ou o revamp de Alertas), com "Afastar" no lugar do principal; Poppins e o vermelho da marca.

## Dados de teste
| Registro | Usado em |
|---|---|
| Rogério Campos: exame toxicológico vencido em 05/10/2026; viagem 012 (linha 103, 1003, em andamento, chega 06:50) e 042 (21:05) | CA-1 a CA-9, CA-13 |
| Adriano Gomes e Anderson Rodrigues (folguistas, sem viagem em D; Adriano é o sugerido do CF-2, 015b CA-2) | CA-2, CA-3, CA-8, CA-9 |
| Folgas de Adriano e Anderson, 012 concluída, empresas A e B, motorista: criados no teste | CA-6, CA-8, CA-10, CA-11 |

Usuários do seed: `julio.ramos@`, `marcela.bastos@`, `diretor.lessa@`, `patricia.moura@`, `edson.pires@`, `renata.duarte@exemplo.com.br`.

## Fora do escopo
- Trocar viagens de amanhã em diante (a escala de amanhã não existe; 015a, 036).
- Transformar o afastamento numa ausência da 034, ou mudar a 034 (RN-11).
- Enviar as mensagens pelo modal ou o texto de mensagem do design ("seu exame toxicológico venceu…", "fale com o Júlio"): as mensagens continuam as da 015c, enviadas pela Escala.
- "Afastar" para documento de ônibus (o ônibus parado já é tratado pela Escala e pela solução sugerida da 016c), para motorista com problema avisado (016b) ou ausente (034).
- O item "Rogério Campos com exame toxicológico vencido" de "Precisa de você" no Início (ação "Escalar Adriano"): continua como está.
- Redesenho do resto da tela de Alertas (o revamp de Alertas é outro trabalho).

## Perguntas em aberto
Nenhuma bloqueante. Decididas pela recomendação (autorização da Isabela para perguntas não bloqueantes):
- [x] **P-1** (bloqueante? não) O afastamento vira uma ausência da 034, que termina ao anexar o documento? — quem responde: Isabela. **Decidido:** não (RN-11); o documento vencido já tira o motorista da escala até a renovação, e a ausência exigiria mudar a 034.
- [x] **P-2** (bloqueante? não) O modal troca também as viagens de amanhã, como no design? — quem responde: Isabela. **Decidido:** não; só as de hoje, porque a escala de amanhã não existe no sistema (RN-6).
- [x] **P-3** (bloqueante? não) Mensagem ao motorista com o texto do design ou o da 015c? — quem responde: Isabela. **Decidido:** o da 015c, que não cita o tipo do documento e sai pelo mesmo envio da Escala (RN-7).

## Notas do analista
- **Tamanho estimado:** cerca de 2,5 dias: contexto e ação na linha com a leitura do dia da escala (0,5), prévia do modal reaproveitando o cálculo da 016c para motorista com documento vencido (0,5), confirmar numa transação com afastar e trocar (0,5), desfazer de várias ações numa transação (0,5), tela e testes (0,5). **Corte, se apertar:** o "Desfazer" (RN-10, CA-4) fica para depois; a Escala já desfaz cada ação antes do envio (015c).
- **Onde fica (para o dev decidir e registrar):** a leitura do contexto precisa da escala do dia; o módulo `documentos` (dono de Alertas) não deve depender de `escala`. Um caminho é a `escala` oferecer uma API pública com a situação de hoje de uma lista de motoristas (em viagem, chegada, próximas viagens, afastado, trocas de hoje), e a tela de Alertas pedir isso numa segunda chamada só para as linhas de motorista vencido; outro é a `escala` contribuir para o alerta, como os módulos contribuem para o Início (ADR-027). A prévia e a confirmação ficam na `escala`, junto do `ServicoDeTrocas` e da `SolucaoSugerida`.
- **Sem migração prevista:** o afastamento e as trocas já gravam em `escala_alteracao`; o desfazer usa as colunas da 015c (V42). Se o desfazer de várias ações precisar ligar as ações da mesma confirmação, o dev pode usar o mesmo `acao_id` para todas ou guardar a ligação; se precisar de coluna nova, a migração entra na próxima livre e é registrada aqui.
- **Testes de outras demandas que mudam, de propósito:** 033a CA-3 e CA-5 (com o seed, a linha do Rogério tem "Afastar" no lugar de "Anexar" enquanto ele está escalado: a admin vê 6 linhas com "Anexar", e não 7; o "Anexar" do Rogério no CA-4 da 033a passa a ser feito pela ficha ou depois do afastamento); `alertas.spec.ts` (botões da linha do Rogério).
- **Rotas das fichas:** "Ver motorista" e "Abrir a Escala" usam as rotas novas da 042 se ela já estiver na `main` (`/motoristas/<id>`).
- **Ligação:** 015b (afastar e trocar), 015c (mensagens e desfazer), 016c/041 (cálculo das viagens afetadas e do substituto), 033a (linha e "Anexar"), 034 (decisão da RN-11), 042 (rotas).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Onde fica (decisão pedida nas Notas do analista):** tudo no módulo `escala`, e o `documentos` (dono de Alertas) continua sem depender dela. A tela de Alertas pede a situação de hoje dos motoristas das linhas de documento vencido numa **segunda chamada**, à API nova da Escala, e só para essas linhas. Contribuir para o alerta (como no Início, ADR-027) exigiria uma interface nova no `documentos` e o cálculo da escala do dia a cada abertura do sino e do Início; a segunda chamada só roda na tela de Alertas, e a linha aparece normalmente se ela demorar ou falhar. O `ModulosTest` continua verde.
- **Sem migração.** O afastamento e as trocas gravam em `escala_alteracao` (015b), o desfazer usa as colunas da 015c (V42). Cada parte da confirmação é uma ação da 015b (uma por substituto e uma do afastamento): a confirmação devolve os ids, e o "Desfazer" manda todos de volta. Nenhuma coluna nova (V69 não foi usada).
- **Backend (`escala.internal`):**
  - `AfastarPeloAlerta` (serviço) e `AfastarPeloAlertaController` em `/api/escala/afastar-pelo-alerta`:
    - `GET ?motoristas=…` (administrador, diretor, administrativo, tráfego): a situação de hoje de cada motorista com documento obrigatório vencido (`DocumentosDosDonos.situacoes`), pela leitura do dia (`LeituraDoDia`): o contexto da RN-2, `afastar` (RN-1 e o perfil, RN-3) e `afastado` (o selo, RN-9). Os outros ficam de fora.
    - `GET /{motorista}` (administrador, diretor, tráfego): o modal. As viagens programadas depois de agora, o substituto pela conta da 016c (`SolucaoSugerida.substitutos`, extraída do cálculo da solução sem mudar o resultado dela), o texto do documento com o artigo da 041 (`comArtigo`), a faixa da viagem em andamento e a mensagem da 015c para o afastado (`CalculoDoEnvio` com o afastamento e as trocas simulados como pendentes, como na prévia da 016c).
    - `POST /{motorista}` (idem): numa transação, confere que o modal mostrava o estado atual (a mesma viagem em andamento, as mesmas viagens programadas e o documento ainda vencido), faz as trocas da 015b (`TrocasNaEscala.trocar`, motivo "Alerta: documento vencido") e o afastamento após a chegada (`ServicoDeTrocas.afastar`, que passa a devolver o id da ação). Qualquer recusa de 409/422 vira 409 "A escala mudou enquanto você decidia. As trocas foram atualizadas."; nada é gravado.
    - `POST /{motorista}/desfazer` (idem): numa transação, só ações do motorista (o afastamento dele e as trocas que tiraram as viagens dele), da mais nova para a mais antiga, pelo desfazer da 015c (`EnvioDasAlteracoes.desfazer(acao, motivo)`, novo, com o motivo "Desfeito em Alertas antes do envio"). Qualquer recusa 409 vira "Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala."; nada volta.
  - Isolamento: tudo na empresa do contexto (RLS); motorista, viagem, substituto ou ação de outra empresa = 404.
- **Frontend (`alertas`):** `afastar-api.ts` (tipos, serviço e as regras da linha), `ModalDoAfastamento` (CDK Dialog, como o "Anexar" da 033a), a linha com o contexto, o selo e "Afastar" no lugar de "Anexar", e o aviso do rodapé com "Desfazer" (`AvisosService`). Tokens novos `--mv-afastar-*` em `styles.scss`.
- **Riscos:** a situação é calculada na leitura (a escala do dia inteira) a cada abertura da tela de Alertas com motorista vencido; o e2e usa o relógio de verdade (a 042 das 21:05 só entra antes das 21:05).

## Notas do dev
Branch: `demanda/044-afastar-a-partir-do-alerta`.

**Como testar à mão** (perfil local com o seed, antes das 21:05):
1. Entre como `julio.ramos@exemplo.com.br` e abra Alertas. Em Vencido, a linha "Exame toxicológico — Rogério Campos" mostra "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05", "Ver motorista" e o botão vermelho "Afastar".
2. "Afastar" abre o modal: o texto do documento, a faixa laranja, "Viagens de hoje · 1" com "Hoje 21:05", "Linha 103 · ida · turno C" e a pílula "Adriano Gomes", a mensagem para o Rogério e "Afastar e trocar a viagem". Esc fecha sem gravar.
3. Confirme: o aviso do rodapé "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, …" com "Desfazer"; a linha ganha o selo "Afastado após a chegada" e "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes". Na Escala, o conflito do Rogério some e há 2 alterações não enviadas.
4. Volte a Alertas e confirme de novo, depois clique em "Desfazer" no aviso (10 s): tudo volta. Com "Marcar como enviadas" na Escala antes, o desfazer pela rota recusa.
5. `patricia.moura@…` (administrativo) vê o contexto sem "Afastar"; `marcela.bastos@…` (admin) tem "Afastar" no lugar de "Anexar" na linha do Rogério e volta a ter "Anexar" depois de afastar.

**Decisões tomadas**
- **Módulo e segunda chamada:** ver o Plano técnico. A Escala decide se a linha tem "Afastar" (motorista ativo, documento obrigatório vencido de verdade, viagem em andamento sem afastamento ou programada depois de agora); a tela decide qual linha (RN-1: documento obrigatório de motorista, no grupo Vencido, a primeira dele na ordem da tela) e esconde "Anexar" quando a linha tem "Afastar" (RN-3).
- **RN-11 (afastamento não vira ausência):** mantido como a demanda decidiu: nada muda na 034; o teste do CA-5 confere que a aba "Ausências" do Rogério fica vazia depois de afastar e renovar.
- **Ordem na transação:** as trocas primeiro e o afastamento depois (a ordem não muda nada para quem vê; assim a falha forçada no histórico do motorista do CA-9 também prova que a troca, já feita na mesma transação, é desfeita).
- **Conferência do que o modal mostrava:** a confirmação manda a viagem em andamento da faixa e, de cada viagem, o veículo e o motorista que o modal mostrava e o substituto. Se o servidor vê outra coisa (outra viagem em andamento, viagens programadas diferentes, documento renovado) ou se a troca da 015b recusa (409/422: já começou, outra pessoa trocou, o substituto ficou ocupado), responde 409 e o modal recalcula (RN-8, CA-9). Dois cliques: o botão fica desabilitado enquanto grava, e um segundo pedido igual recebe 409 (as viagens já não são dele).
- **Desfazer:** só ações do motorista (outra ação recebe 422); da mais nova para a mais antiga; tudo ou nada pela transação de quem chama (o `TransactionTemplate` da 015c participa da transação aberta).
- **[HIPÓTESE] textos que a demanda deixou abertos:** com dois ou mais documentos vencidos, "Os documentos exame toxicológico e CNH venceram. Volta para a escala quando os documentos novos forem anexados." (o fim no plural); no caso (b) com mais de 3 viagens, "Escalado em 4 viagens hoje, a próxima às 14:10"; o aviso só com o afastamento (CA-7), "Rogério Campos sai da escala às 06:50, e a mensagem está pronta para enviar na Escala."; sem chegada prevista, "sai da escala após a chegada da viagem 012"; o aviso do desfazer, "Desfeito." por 3 s (como na 032b); na falha de rede do desfazer, "Não foi possível desfazer agora. Verifique sua conexão e tente de novo." com "Tentar de novo"; a nota das mensagens com mais de um substituto, "X e Y recebem as viagens novas na mensagem da Escala."; sem substituto, o modal não mostra "Mensagens prontas" (não há o que confirmar).
- **"Passaram para":** as trocas de motorista de hoje que saíram dele e não foram desfeitas, com o nome de quem está na viagem agora (se outra pessoa trocou de novo, vale o atual).
- **Cinza do contexto:** `--mv-lista-apoio` (#6b6966) em vez do cinza mais claro do design de Alertas, para o texto de 13 px ter contraste AA.

**Testes que mudaram de propósito (033a):**
- `alertas.spec.ts` (componente): "CA-1 e CA-7" passa a esperar também a segunda chamada; "CA-3" e "CA-4" do exame do Rogério recebem a situação dele (sem escala: 7 "Anexar"; depois do afastamento, "Anexar" de volta); novos "CA-3 (mudado pela 044)" (6 "Anexar", "Afastar" no Rogério) e "CA-5 (mudado pela 044)" (o tráfego vê "Afastar").
- `e2e/alertas.spec.ts`, "033a CA-3 e CA-4": o número de "Anexar" passa a ser o de linhas de documento menos as que têm "Afastar" (com o seed, o Rogério está dirigindo a 012).

**Testes por critério**

| CA | Testes |
|---|---|
| CA-1 | `AfastarPeloAlertaComOSeedTest.ca1_…` (contexto e `afastar` para tráfego, admin e diretor; administrativo sem; só quem está vencido); `alertas-afastar.spec.ts` "CA-1" (4 testes: linha do tráfego, admin sem "Anexar", administrativo, falha da situação); e2e `alertas-044.spec.ts` (os dois testes) |
| CA-2 | `AfastarPeloAlertaComOSeedTest.ca2_…`; `alertas-afastar.spec.ts` "CA-2" (conteúdo; Esc e foco; "×" e "Cancelar"); e2e `alertas-044.spec.ts` |
| CA-3 | `AfastarPeloAlertaComOSeedTest.ca3_…` (012 sem mudar, 042 com Adriano, históricos com autor e motivo, Escala sem o conflito e com 2 não enviadas, prévia do envio com as duas mensagens, segunda confirmação 409); `alertas-afastar.spec.ts` "CA-3" (2 testes); e2e |
| CA-4 | `AfastarPeloAlertaComOSeedTest.ca4_…` (desfazer volta tudo com "Desfeito em Alertas antes do envio"; depois de "Marcar como enviadas", 409 com a mensagem e nada muda); `alertas-afastar.spec.ts` "CA-4" (2 testes); e2e |
| CA-5 | `AfastarPeloAlertaComOSeedTest.ca5_…` (a admin afasta e renova pela API da 011b: a linha sai, Rogério volta a ser apto para a 042, nenhuma ausência) |
| CA-6 | `AfastarPeloAlertaComOSeedTest.ca6_…`; `alertas-afastar.spec.ts` "CA-6" |
| CA-7 | `AfastarPeloAlertaComOSeedTest.ca7_…` (feito pelo diretor); `alertas-afastar.spec.ts` "CA-7" |
| CA-8 | `AfastarPeloAlertaComOSeedTest.ca8_…`; `alertas-afastar.spec.ts` "CA-8" |
| CA-9 | `AfastarPeloAlertaComOSeedTest.ca9_…` (o diretor troca a 042 com o modal aberto: 409, nada gravado, a prévia nova é a da CA-7); `AfastarComFalhaNoHistoricoTest` (falha forçada no histórico do motorista: nem a troca nem o afastamento ficam); `alertas-afastar.spec.ts` "CA-9" |
| CA-10 | `AfastarPeloAlertaComOSeedTest.ca10_…` (administrativo, manutenção e cliente: 403 na prévia, na confirmação e no desfazer; manutenção e cliente 403 também na situação; a manutenção não vê a linha); diretor no `ca7_…` e admin no `ca5_…` afastam; e2e "044 CA-1 e CA-10" |
| CA-11 | `AfastarPeloAlertaApiTest.ca11_…` (empresas A e B criadas no teste: situação vazia, prévia, confirmação com motorista, viagem ou substituto de A e desfazer com as ações de A recebem 404; nada muda em A; Alertas de B sem A) |
| CA-12 | `alertas-afastar.spec.ts` "CA-12" (esqueleto e "Tentar de novo"; rede caindo ao confirmar; dois cliques, uma confirmação); a 390 px no e2e `alertas-044.spec.ts` |
| CA-13 | **Não feito:** o arquivo `Afastar-alertas.dc.html` não está no repositório (nem em `docs/design/`), então não houve comparação lado a lado. As medidas e cores seguem o texto da demanda (cartão de 640 px e cantos de 20 px, botão de 40 px com cantos de 10 px, faixa `#fff5ea`/`#7a3a08`, pílula `#eaf6ee`/`#1f6b3a`, mensagem `#eef7ec`/`#1f3a24`, selo `#24221f`). Fica para o QA com o arquivo do design. |

**Verificação:** ver o PR (resultado exato de cada comando).

**Débitos técnicos**
- CA-13 (comparação visual) depende do arquivo do design, que não está no repositório.
- A situação lê a escala do dia inteira a cada abertura de Alertas com motorista vencido; se pesar, dá para filtrar as viagens pelos motoristas pedidos.
- O "Desfazer" só existe no aviso do rodapé (10 s); depois disso, cada ação ainda se desfaz pela Escala (015c), uma a uma, com o motivo da Escala.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
