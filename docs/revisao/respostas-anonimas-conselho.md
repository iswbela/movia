# Respostas anônimas do conselho (para a revisão por pares)

Contexto: veja `docs/revisao/briefing-conselho-prototipo.md`.

---

## Resposta A

**A. MANTER**
- O fluxo do 1009 na Escala: "Aplicar sugestão nas 3 viagens" → modal → blocos com borda verde tracejada → "Enviar alterações (3)" → prévia do WhatsApp → "Enviar agora". É a única demo que já funciona de ponta a ponta. Não mexa nele, só ligue ele ao resto.
- Anexar/Adiar/Desfazer em Alertas e os quatro cartões de gravidade como filtro.
- Logo, foto e linguagem de frota (prefixos, linhas, turnos).

**B. MELHORAR (uma rodada de prompt, tudo junto)**
1. Home: apagar a viagem #3782 SP→BH, o caminhão VW, a ABC Transportes, a Auto Peças, "Novos cadastros: 8" e o slogan.
2. Unificar os números: 12 vs 4 viagens em andamento; toxicológico "venceu ontem" nos dois lugares.
3. Sino calculado a partir do estado, não fixo em 18.
4. Menu: renomear Alertas para "Pendências", com contador. Esconder Cadastros, Financeiro e a busca. Cada `#` constrange numa demo ao vivo.
5. Reduzir a faixa de 260 px para uns 80 px. O 1009 precisa aparecer na primeira dobra.

**C. CONSTRUIR AGORA (ordem de execução)**
1. **Estado compartilhado** (localStorage, uma chave) e um botão "Reiniciar demo". Sem isso, "Voltar ao início" continua mentindo. É um prompt, mas o mais arriscado, então vem primeiro.
2. **"Registrar problema"** no topo de toda página. Modal com 4 campos: veículo/motorista, o que houve (chips: pneu, ar-condicionado, motorista faltou, abastecer, outro), urgência e quem resolve (Júlio/Edson/Ronaldo). Cria um item em "Pendências", que é a página de Alertas renomeada com uma coluna "tipo". Não crie módulo novo.
3. **A ocorrência do 1009 gera a OS-0241 e o alerta da Escala.** A quebra passa a ter origem.
4. **Home "Precisa da sua atenção hoje"**: de 3 a 5 cartões vindos do estado, cada um com um botão ("Ver 3 viagens afetadas"), e só uma linha de resumo.
5. **Responsável e "Cobrar"** na pendência (seletor de pessoa e aviso "lembrete enviado").

Esperam: histórico, página de veículo/motorista, arrastar, "Amanhã" e versão de celular.

**D. HISTÓRIA DA DEMO (5 min)**
Home às 06:40: "3 coisas precisam de você". Ele clica em "Registrar problema": 1009, pneu furado, não roda hoje, responsável Edson. A pendência aparece, a OS nasce e a Escala acende as 3 viagens. Ele aplica a sugestão (1007), vê a prévia do WhatsApp e envia. A Home volta com 1 resolvido e o sino em 17. Fecha com o Rogério, anexando o toxicológico. Depois, só uma pergunta: "o que está errado aqui?".

**E. DIREÇÃO**
O núcleo do produto é a entidade Ocorrência (tipo, veículo/motorista, prazo, responsável, status). Vencimento é uma ocorrência com data, e a Escala é a visão dela por horário. Se a conversa for bem, o primeiro entregável real é a Escala do dia com o motorista avisado por WhatsApp. Desafio: não monte versão de celular antes de saber se ele usa o computador ou o telefone.

---

## Resposta B

**A. MANTER**
- O fluxo do 1009. É o único momento em que um leigo entende sozinho que o sistema achou o problema e sugeriu a solução. Preserve a caixa de sugestão e a prévia do WhatsApp. É a cena que vende.
- A linguagem dos Alertas ("venceu ontem", "faltam 420 km") e o Desfazer, que dá segurança a quem tem medo de errar.
- Logo e foto reais: ele se reconhece em um segundo.

**B. MELHORAR**
1. A Home traz dados de outro negócio (SP→BH, caminhão VW, Cliente ABC). Em 5 segundos ele pensa "isso não é a minha empresa" e deixa de confiar no resto.
2. Números que se contradizem (12 vs 4 viagens; toxicológico vencido ontem vs vence hoje). Ele sabe esses números de cabeça.
3. A Home não diz o que fazer: "grandes conquistas" e quatro cartões de módulo, e o 1009 quebrado nem aparece. Ele pergunta: "e daí?".
4. Botões mortos (sino, busca, "Trocar motorista", arrastar) parecem defeito. Esconda-os ou desative de forma visível.
5. A Escala é ilegível na primeira vez: 1.700 px, blocos de 11 px com "✓ 1001 / ida A", e "OS-0241" e "folguista" sem explicação. Mostre primeiro só as exceções.
6. O vermelho da marca também é o vermelho de perigo; o botão "Aplicar sugestão" parece "apagar".
7. Alertas fora do menu, e itens mortos (Cadastros, Financeiro) que prometem o que não existe.

**C. CONSTRUIR AGORA**
1. **Home "Precisa de você agora"**: de 3 a 5 frases com um botão cada ("Ônibus 1009 parado, com 3 viagens escaladas → Resolver").
2. **Botão "Aconteceu um problema"** em 3 toques (qual ônibus, o que houve, observação). Entra na demo.
3. **Ocorrência única**, com responsável, status (aberta / em andamento / resolvida) e "resolvido hoje". Os vencimentos viram o mesmo objeto.
4. **Ligação entre as telas**: depois de enviar, a Home mostra "Resolvido: 1009 → 1007" e o sino fica certo.
5. **A mensagem de WhatsApp dentro de uma moldura de celular.** Não construa app; o celular dele já é o WhatsApp.

**D. HISTÓRIA DA DEMO**
Às 06:40 ele vê "3 coisas precisam de você", toca no 1009 e vê o motivo ("quebrou, OS-0241"). O sistema sugere o 1007; ele confirma, vê a mensagem e envia. A Home mostra "Resolvido", e restam o Rogério e o 1011. Depois ele mesmo registra um problema novo ("pneu furado no 1014") e vê o item aparecer.

**E. DIREÇÃO**
Ele não quer um sistema; quer parar de ser o único que sabe de tudo. O produto é um caderno de ocorrências que avisa a pessoa certa, mais uma escala que se corrige e fala por WhatsApp. Financeiro e Cadastros só se ele pedir. Desafio: quanto mais real parece, mais ele julga cada dado errado em vez de comentar a ideia. Menos telas, todas corretas.

---

## Resposta C

**A. MANTER**
- O fluxo do 1009. É o único momento em que ele pensa "isso me poupa uma hora de telefone".
- "Vencido: bloqueia nova viagem" e a linguagem simples dos alertas.

**B. MELHORAR (o que vai falhar)**
1. **Falha fatal: a Home mostra outro negócio** (SP→BH, caminhão VW, Cliente ABC). Você pede "me mostra o que não faz sentido" e já entrega, na primeira tela, algo que não faz. A faixa de 260 px com "grandes conquistas" gasta a primeira dobra.
2. **Contradições que ele pega em 5 minutos:** 12 vs 4; toxicológico "venceu ontem" vs "vence hoje". E o Rogério dirige com exame vencido, violando a regra que o próprio sistema anuncia.
3. **Quadro de 1.700 px com bloco de 11 px.** Um diretor pouco técnico não lê isso. É a tela do tráfego, não a dele. Os alertas vêm antes do quadro.
4. **Promessas quebradas:** "Arraste", "Trocar motorista", "Copiar para amanhã", busca, sino e os quatro cartões. Cada `#` ensina que o resto é de mentira.
5. O vermelho é marca, perigo e botão principal ao mesmo tempo. Ele vai aprender a ignorar o vermelho.
6. **Você inventou o Júlio (tráfego) e o Edson (manutenção)** para um homem que cuida de tudo sozinho. Pergunte quem faz o quê antes de desenhar papéis.

**C. CONSTRUIR AGORA**
1. **Estado único compartilhado** entre as três páginas. Sem isso, "Voltar ao início" mente.
2. **Home reescrita**: "Precisa de você hoje (3)", com os alertas reais, cada um levando à tela certa.
3. **"Registrar problema"** em 3 toques. Se o veículo está escalado, abre o conflito na Escala.
4. **Fechar o ciclo**: depois de enviar, a Home mostra "Resolvido hoje: 1009 → 1007" e "Bruno confirmou? não".
5. **Lista de exceções da Escala, sem o quadro**, se sobrar tempo.

Esperam: responsável que não seja o Ronaldo, histórico completo, páginas de veículo e motorista, Financeiro e Relatórios.

**D. HISTÓRIA DA DEMO**
O motorista liga às 06:40: "o 1009 não pega". Ele abre a Home e registra o problema (1009, motor, parado). O sistema mostra as 3 viagens e sugere o 1007. Ele aplica, vê a prévia e envia. A Home vai de 3 para 2 e mostra "Resolvido hoje". Depois vem o Rogério. Fecha com: "o que eu errei? quem mais faz isso hoje?".

**E. DIREÇÃO**
É a ligação das 6h resolvida: o canal é o WhatsApp, e o sistema é o cérebro por trás. Desafio: você presume que a dor dele é prazo e escala, mas não sabe. Polido demais gera "ficou bonito". Escute mais do que mostra e só generalize para vender depois do segundo cliente.

---

## Resposta D

**A. MANTER**
- O fluxo do 1009. "Trocar pelo 1007 (atende a idade máxima do contrato, livre nos três horários)" é o produto inteiro em miniatura: regra de contrato + decisão assistida + aviso.
- A prévia da mensagem de WhatsApp. O Movia entra por cima do que ele já faz, sem substituir.
- "Vencido — bloqueia nova viagem" e "Quem recebe os avisos" (Júlio, Edson). Isso já é uma equipe, e não um usuário só.

**B. MELHORAR**
1. A Home vira a fila do dia, com os 4 alertas da Escala e os vencidos.
2. Apagar o conteúdo de outro negócio.
3. Uma única fonte para os números.
4. Alertas no menu, e o sino levando a ela.
5. Separar o vermelho da marca do vermelho de perigo.

**C. CONSTRUIR AGORA**
1. **Ocorrência unificada com Alertas**: botão global "Registrar problema" (veículo, tipo, foto), que cai na mesma lista com origem "ocorrência". Assim o 1009 passa a ter um porquê.
2. **A ocorrência dispara o motor de sugestão**: quebra gera "veículo indisponível" na Escala; "motorista faltou" sugere o Adriano. Reaproveita o fluxo que já existe.
3. **Responsável e status** ("Atribuir ao Júlio"). Ele deixa de fazer tudo sozinho, e isso é o que vende.
4. **Ficha do veículo** ("Ver veículo 1009": documentos, OS, ocorrências, linha do tempo). Responde o "por quê?".
5. **Tela de celular só para o motorista registrar um problema**, por um link no WhatsApp e sem login. O app completo espera.

**D. HISTÓRIA DA DEMO**
Às 06:40, "3 coisas precisam de você". O motorista do 1009 registrou "pneu furado" pelo celular, e o problema já está na fila. A Escala mostra os conflitos; ele aplica o 1007 e confere a prévia. A Home mostra "1 resolvido" e o histórico. Ele atribui o toxicológico do Rogério ao Júlio e fecha com: "o que falta aqui pra você?".

**E. DIREÇÃO**
Um motor de exceções do fretamento contínuo: regras de contrato como dado, sugestão, comunicação e histórico. Depois vêm medição e glosa por contrato (o ouro financeiro), um portal para o RH do cliente e um resumo diário por WhatsApp. Com as regras como configuração, cada nova "Lessa" vira cliente. GPS é futuro: o valor está na decisão, não no mapa.

---

## Resposta E

**A pergunta está errada.** "O que construir antes da conversa?" supõe que mais protótipo gera mais valor. O que precisa ser descoberto é o que o Ronaldo perde de manhã e como ele fica sabendo hoje. Cada tela a mais é uma hipótese a mais para defender. Desafio também o login como "Ronaldo": ele é o comprador, mas quem opera a escala talvez seja o Júlio.

**A. MANTER**
- O fluxo da Escala (conflito → sugestão justificada → aplicar → prévia do WhatsApp → enviar). É o único trecho que prova a tese de decidir e avisar.
- O vocabulário de fretamento, "vencido bloqueia nova viagem", o Desfazer, o logo e a foto.

**B. MELHORAR**
1. Home: apagar quase tudo (cartões, resumo, movimentações, slogan, faixa de 260 px). Contradiz "o que precisa da minha atenção hoje?".
2. Uma fonte de verdade para os números e textos.
3. Botões mortos: remover ou esconder.
4. Botão principal em grafite ou azul, não em vermelho.
5. Ligar as telas (Alertas no menu, Home → Escala) e aumentar o texto do quadro.

**C. CONSTRUIR AGORA**
1. **Home como fila de pendências do dia** (3 a 5 linhas), cada uma abrindo a ação que já existe.
2. **Pendência como entidade única**, com origem (prazo ou ocorrência), gravidade, responsável e status. Alertas e Escala viram visões dela.
3. **"Registrar ocorrência" em 3 toques** ("1009 · pneu furou"), que cria a pendência e alimenta a Escala.
4. **Responsável e histórico mínimos** ("resolvido às 06:52 por Ronaldo"), sem permissões.
5. Repetir o padrão sugestão → aplicar → avisar no alerta do Rogério, se der tempo.

Fica para depois: versão de celular (a mensagem de WhatsApp já é o "celular" dele), financeiro e cadastros.

**D. HISTÓRIA DA DEMO**
Às 06:35 o Júlio registra "1009 pneu furou". Às 06:40 o Ronaldo vê "3 coisas precisam de você", toca no 1009, aplica o 1007, vê a prévia e envia. A Home volta com 2 pendências e "resolvido 06:52". Pergunta final: "hoje, como você ficaria sabendo disso?".

**E. DIREÇÃO**
Não é ERP: é um motor de exceções sobre a escala, que detecta o que quebrou, sugere a troca e avisa as pessoas. "O fim do grupo de WhatsApp da manhã" é o que se compra. Só depois da conversa decida o que vem em seguida.
