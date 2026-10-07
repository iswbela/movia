# Briefing para o conselho — revisão do protótipo do Movia (Home v2, Alertas, Escala)

> Este briefing descreve, tela a tela, o que existe hoje no protótipo. São **fatos observados no código das páginas**, sem recomendação. A análise é trabalho do conselho.
> Arquivos originais, se precisar conferir algum detalhe: `/mnt/user-data/uploads/Protótipo e respostas JSON/Home v2.dc.html`, `Alertas.dc.html`, `Escala.dc.html`.

---

## 1. Contexto e filosofia do produto (palavras da Isabela, resumidas)

- **Quem constrói:** Isabela, desenvolvedora fullstack (Java/Spring), sozinha, com emprego em tempo integral e faculdade. Quer consolidar backend e, se der certo, **vender** o produto.
- **Para quem:** a empresa do padrasto, **Irmãos Lessa**, de fretamento contínuo. Ela leva todos os dias, sob contrato, os funcionários de empresas clientes até o trabalho e de volta, em linhas fixas, por turno. O padrasto é o diretor, **mais velho e pouco técnico**, cuida de tudo sozinho e hoje usa planilha, papel e WhatsApp.
- **Ele ainda não sabe do projeto.** O protótipo é para puxar a conversa: *"Fiz um protótipo do que acho que pode ajudar. Não sei exatamente como você trabalha; me mostra o que não faz sentido e o que você precisa de verdade."* Ela não quer fingir que já conhece os requisitos dele.
- **Assistente operacional, não ERP.** A home deve responder **"O que precisa da minha atenção hoje?"**, e não "qual módulo você quer abrir?". Os módulos servem a essa experiência; não devem dominá-la.
- **Unificar em vez de criar módulos.** Ela prefere um fluxo forte de **Ocorrências/Pendências** que cubra "ônibus furou o pneu", "ar-condicionado com problema", "motorista faltou", "veículo precisa abastecer" e "documento vencendo", em vez de uma dúzia de módulos pequenos.
- **Esconder a complexidade.** O caminho deve ser "Veículo 23 precisa de atenção → por quê? → troca de óleo vencida → agendar", e não "Manutenção → Preventiva → Veículo → OS → Status".
- **Filtro comercial:** cada funcionalidade deve fazer um dono de empresa de transporte pensar *"isso me economiza tempo e dor de cabeça"*.
- **Fora do protótipo:** GPS, IoT, telemetria, integração contábil, IA complexa, rastreamento automático e APIs de frota. Só podem aparecer como futuro.
- **O protótipo deve ser:** polido o bastante para parecer real, simples o bastante para entender na hora, concreto o bastante para mostrar valor e flexível o bastante para mudar depois da conversa.

## 2. Sobre o protótipo

- Feito no **editor de design**. São páginas HTML com estado simulado: botões e modais funcionam onde foram programados, e o resto é estático.
- **Dados fictícios**, com o relógio da demo fixo em **terça-feira, 06/10/2026, 06:40**. A operação simulada tem 5 clientes (Mineração Pedra Alta, Laticínios Vertente, Metalúrgica Ferrovale, Atlas Log, Hospital Vida Plena), 12 linhas, 53 viagens no dia e 18 veículos identificados por **prefixo** (1001–1018).
- Usa o **logo real da Irmãos Lessa** e uma **foto real de um ônibus da empresa** (rodoviário Marcopolo, vermelho e prata, na estrada ao amanhecer). O usuário logado se chama **"Ronaldo Lessa"**, que é o padrasto.
- **Só desktop.** As páginas se reorganizam com flex-wrap, mas não existe versão pensada para celular.

## 3. Estrutura comum às três páginas

- **Menu lateral fixo** (224 px, branco):
  - logo no topo;
  - itens **Início · Operação · Cadastros · Financeiro**, um divisor e depois **Relatórios · Configurações**;
  - no rodapé, "Precisa de ajuda? Fale com o suporte".
  - **Não existe item "Alertas" no menu.** "Operação" leva à Escala, que tem os subitens Escala do dia · Viagens · Ocorrências; só o primeiro funciona.
- **Cabeçalho:**
  - campo "Buscar no sistema…", que não funciona;
  - sino com contador vermelho: **18**, fixo na Home e na Escala, e calculado na página de Alertas;
  - avatar "RL" e o nome "Ronaldo Lessa", sem menu.
- **Links que funcionam:**
  - **na Home**, só **Relatórios**. Ela não tem link para Alertas nem para a Escala;
  - **em Alertas e na Escala**, funcionam Início, Operação (a Escala) e Relatórios;
  - Cadastros, Financeiro, Configurações, busca, sino e avatar são `#`, ou seja, não levam a lugar nenhum.
- **Visual:**
  - fonte Manrope, fundo cinza-claro, cartões brancos com cantos de 18–20 px e sombra leve, texto-base de 15 px;
  - selos em tons pastel (vermelho, laranja, verde, azul, roxo);
  - o **vermelho da marca** (#e23a2b) é usado para o item ativo do menu, os botões principais e os contadores. O **mesmo vermelho** marca "vencido" nos alertas;
  - linguagem visual consistente entre as três páginas.

## 4. Home v2: o que aparece, de cima para baixo

**Página totalmente estática:** nenhum estado e nenhum clique com efeito. Todos os cartões e links internos são `#`, exceto "Gerar relatório" e o item Relatórios do menu.

1. **Faixa de abertura** (largura total, cerca de 260 px de altura):
   - a foto do ônibus da Lessa ocupa a faixa, com um degradê branco à esquerda;
   - texto: "Terça-feira, 06 de outubro · 06:40" / **"Bom dia, Ronaldo Lessa."** (36 px, negrito) / "Que hoje seja mais um dia de grandes conquistas!".
   - É a primeira coisa que se vê e ocupa quase toda a primeira dobra da tela.
2. **Quatro cartões de módulo** (grade): **Agenda do dia** ("Veja seus compromissos e pendências"), **Viagens** ("Acompanhe viagens, roteiros e status"), **Manutenção** ("Ordens de serviço e manutenções") e **Financeiro** ("Contas, pagamentos e movimentações"). Cada um tem um ícone colorido e uma seta "→". Nenhum leva a lugar algum.
3. **"Resumo do sistema"**, com 4 blocos de números:
   - **12** Viagens em andamento (na Escala são **4**);
   - **5** Manutenções pendentes;
   - **3** Contas a vencer;
   - **8** Novos cadastros.
4. **"Últimas movimentações"** (+ "Ver todas →"), com 5 linhas no formato ícone, texto, selo e horário:
   - "**Viagem #3782** — São Paulo/SP → Belo Horizonte/MG" · Em andamento · Hoje, 06:12 *(viagem rodoviária intermunicipal, não é fretamento contínuo; nenhuma outra tela tem viagem com esse número)*;
   - "**Manutenção** — Caminhão VW 24.280" · Em aberto · Hoje, 05:48 *(a frota simulada não tem caminhão)*;
   - "**Pagamento** — Fornecedor Auto Peças" · Pendente · Hoje, 03:17;
   - "**Cadastro de motorista** — Lucas Ferreira" · Concluído · Ontem, 16:32;
   - "**Recebimento** — Cliente ABC Transportes" · Confirmado · Ontem, 13:20 *(cliente que não existe nas outras telas)*.
5. **Coluna da direita:**
   - **"Notificações"**, com 4 itens que repetem o feed: viagem #3782 atualizada, manutenção pendente do caminhão VW, pagamento em atraso da Auto Peças, novo motorista Lucas Ferreira;
   - **"Atalhos rápidos"**: Cadastrar viagem · Nova manutenção · Lançar despesa · Gerar relatório;
   - um cartão rosa com slogan: **"Juntos, seguimos mais longe!** Tecnologia e pessoas movendo o que importa."

**O que a Home não mostra:**

- nenhum dos problemas do dia que aparecem nas outras telas: o ônibus 1009 em manutenção ainda escalado, o motorista com exame toxicológico vencido dirigindo agora, a viagem extra em conflito, os 18 alertas;
- a disponibilidade da frota e a situação dos motoristas;
- os próximos vencimentos;
- qualquer forma de registrar um problema.

## 5. Alertas: o que aparece e o que funciona

**Título:** "Vencimentos e alertas" / **"O que vence e o que precisa de atenção"**. Botões **Configurar avisos**, que funciona, e **Exportar**, que não faz nada.

1. **Quatro cartões de gravidade**, que funcionam como filtro ao clicar:
   - **Vencido 4** ("bloqueia nova viagem");
   - **Crítico 5** ("até 15 dias");
   - **Atenção 6** ("até 30 dias");
   - **Planejamento 3** ("mais de 30 dias ou sem data").

   Cada um tem um ponto de cor: vermelho, laranja, amarelo e cinza-azulado.
2. **Filtros de categoria** (chips): Todas · documento · preventiva · jornada · contrato · frota · consumo · multa. Os nomes aparecem em minúsculas, com o nome técnico da categoria.
3. **Lista agrupada por gravidade**, com 18 itens em linguagem simples. Cada linha tem o texto, a categoria, o prazo em destaque ("venceu ontem", "9 dias", "faltam 420 km") e a data.
   - **Vencido:**
     - licença/vistoria de fretamento do ônibus 1011 (venceu há 6 dias);
     - **exame toxicológico de Rogério Campos (venceu ontem, 05/10)**;
     - alinhamento do ônibus 1003 (vencido há 1.200 km);
     - revisão de freios do micro 1015 (vencida há 150 km).
   - **Crítico:**
     - indicar o condutor da multa MUL-030 (3 dias);
     - seguro APP/RC do 1003 (9 dias);
     - certidão de regularidade do FGTS da empresa (12 dias);
     - CNH de Sabrina Silva (14 dias);
     - multa MUL-031 (14 dias).
   - **Atenção:**
     - aferição do cronotacógrafo do 1006;
     - CRLV do 1014;
     - reajuste por IPCA do contrato da Atlas Log;
     - curso de transporte coletivo de Thiago Santos;
     - troca de óleo do 1005 (faltam 420 km);
     - jornada de Paulo Barbosa (47 h na semana, limite 44 h).
   - **Planejamento:**
     - renovação do contrato da Laticínios Vertente;
     - ônibus 1002 atingindo a idade máxima do contrato;
     - consumo do 1004 caiu 18%.
4. **Ações em cada linha:**
   - **ação principal contextual** (botão grafite): "Ver veículo", "Ver motorista", "Gerar OS", "Ver OS-0238", "Indicar", "Ver contrato" ou "Ver escala". **Só "Ver escala" funciona**; as outras são `#`. Metade dos itens não tem ação principal;
   - **"Em andamento"**: liga e desliga um selo azul **"em andamento · Ronaldo Lessa"**. O responsável é **sempre** Ronaldo; não dá para escolher outra pessoa;
   - **"Anexar"** (funciona): abre um modal "Anexar documento renovado", com área de arrastar arquivo (simulada) e o campo "Nova validade". **"Salvar e encerrar alerta"** remove o item, mostra a mensagem "✓ Documento anexado e validade atualizada. Alerta encerrado." e oferece **Desfazer**;
   - **"Adiar"** (funciona): esconde o item por 7 dias, com mensagem e Desfazer. Não pergunta por quanto tempo.
5. **Coluna da direita:**
   - **"Como funciona"**: a regra de cada gravidade, por exemplo "Vencido — veículo ou motorista não entra em nova viagem; as já escaladas viram alerta na escala". Diz também que "anexar o documento renovado atualiza a validade e encerra o alerta" e que os prazos são configuráveis;
   - **"Quem recebe os avisos"**: Ronaldo Lessa (sistema · e-mail · WhatsApp), Júlio Ramos do tráfego (sistema), Edson Pires da manutenção (sistema · só frota).
6. **Modal "Configurar avisos":** campos "Crítico a partir de 15 dias" e "Atenção a partir de 30 dias", só para leitura, e os canais Sistema · E-mail · WhatsApp. Salvar só fecha o modal.
7. O contador do sino desta página diminui conforme os alertas são encerrados ou adiados. Na Home e na Escala ele fica em 18.

**O que a página de Alertas não tem:**

- problemas operacionais (quebra, pneu, ar-condicionado, motorista faltou, atraso, acidente). Ela trata só de **prazos e vencimentos**;
- uma forma de criar um alerta ou um problema;
- um responsável que não seja o próprio Ronaldo;
- histórico do que foi resolvido;
- páginas de veículo ou de motorista para onde os links levem.

## 6. Escala: o que aparece e o que funciona

**Título:** "Operação · Escala do dia" / **"Quem dirige o quê hoje"**.

- **Botões no topo:**
  - alternância "Hoje · ter 06/10" (marcado) e "Amanhã · qua 07/10", que não faz nada;
  - **"Copiar para amanhã"**, que não faz nada;
  - **"Publicar amanhã"**, desabilitado, com a dica "só pode ser publicada sem alertas pendentes";
  - **"Enviar alterações"**: cinza enquanto não há mudanças; fica vermelho e com contador quando há.
- **Chips de resumo:** 53 viagens · 10 concluídas · 4 em andamento · 39 programadas · **3 alertas** · 1 aviso. À direita, um texto de estado: "publicada ontem às 18:12 por Júlio Ramos · tudo enviado".

### 6.1 Quadro (ocupa a maior parte da tela)

- **Formato:** uma linha do tempo das **04h às 01h**, com **1.700 px de largura** e **rolagem horizontal**. A noite só aparece rolando.
- **Linhas:** agrupadas por cliente, cada grupo com os turnos ao lado (ex.: "Mineração Pedra Alta · A 06–14 · B 14–22 · C 22–06"). São 12 linhas de ônibus, com o rótulo fixo à esquerda: código da linha, prefixo do veículo e nome do trajeto (ex.: "101 · 1001 / Contagem (Eldorado) → Mina").
- **Viagens:** cada uma é um **bloco** de 32 px de altura, posicionado pelo horário, com **texto de 11 px**. O bloco mostra um ícone, o prefixo e o sentido/turno (ex.: "✓ 1001 / ida A").
- **Cores:**
  - concluída: verde;
  - em andamento: azul;
  - programada: cinza;
  - **com alerta: laranja**, com borda laranja e "!";
  - aviso: só a borda cinza-azulada;
  - alterada e ainda não enviada: borda verde tracejada e "↻";
  - atraso: o ícone vira "+14min".
- **"Agora 06:40":** uma linha vertical vermelha atravessa o quadro.
- **Interação:** passar o mouse mostra os detalhes da viagem. **Clicar** abre, à direita, o cartão **"Viagem selecionada"** (número, linha, horário, motorista, veículo) com os botões **Trocar motorista** e **Trocar veículo**, que não fazem nada.
- **Legenda** embaixo, com a observação "E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes e trocar".

### 6.2 Coluna da direita: "Alertas de hoje" (contador 4)

1. **Alerta · veículo indisponível**, o único que tem ação:
   - texto: "Ônibus **1009** está em manutenção (OS-0241) e continua escalado nas viagens **031** (14:10), **034** (15:05) e **051** (23:53) da linha 302.";
   - caixa **"Sugestão — trocar pelo ônibus 1007**: reserva, 46 lugares, 2023. Atende a idade máxima do contrato e está livre nos três horários.";
   - botão vermelho grande **"Aplicar sugestão nas 3 viagens"**.
2. **"Próximo de vencer · documento"** (laranja, só texto): "**Rogério Campos** — exame toxicológico **vence hoje**. Dirige agora (103, chega 06:52) e está escalado às 21:05. / Afastar após a chegada · às 21:05 escalar Adriano Gomes". *(Na página de Alertas, o mesmo exame aparece como **vencido ontem**, em vermelho, e "vencido" bloqueia viagem.)*
3. **"Alerta · sobreposição de horário"** (só texto): Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo, a extra das 17:40–18:20 e a volta das 18:05. Sugestão: fazer a extra com a van 1018 e o folguista Anderson Rodrigues.
4. **"Aviso · idade do veículo"** (cinza-azulado, só texto): o ônibus 1002 completa 8 anos, que é o limite do contrato. Sugestão: avaliar o 1010 para a linha 102.

### 6.3 "Livres agora" (11 veículos · 4 motoristas)

- 9 itens com um selo de adequação:
  - 1007 "substitui o 1009";
  - 1010 "docs em dia";
  - 1018 "serve p/ extra 17:40";
  - 1008 "não serve p/ Atlas";
  - Adriano Gomes e Anderson Rodrigues "livre o dia todo";
  - Paulo Barbosa "acima de 44 h";
  - 1011 e Rogério Campos em vermelho e esmaecidos: "parado — licença vencida" e "toxicológico vencido".
- A instrução diz "Arraste um veículo ou motorista para uma viagem no quadro". **O arrastar não funciona.**

### 6.4 O fluxo que funciona de ponta a ponta (o único)

1. "Aplicar sugestão nas 3 viagens" abre o modal **"Trocar o 1009 pelo 1007 nas 3 viagens?"**: "Linha 302 — viagens 031 (14:10, Bruno Carvalho), 034 (15:05, Vinícius Lima) e 051 (23:53, Bruno Carvalho). Os motoristas serão avisados quando você clicar em 'Enviar alterações'. A troca entra no histórico de cada viagem." → **Confirmar troca**.
2. O alerta vira "✓ **Resolvido** — 1009 → 1007 nas viagens 031, 034 e 051", com **Desfazer**. Os três blocos ficam com borda verde tracejada, o botão passa a **"Enviar alterações (3)"** em vermelho e o estado mostra "3 alterações ainda não enviadas aos motoristas".
3. "Enviar alterações" abre o modal **"Enviar alterações aos motoristas"**: "2 motoristas afetados recebem aviso no sistema e por WhatsApp. Prévia da mensagem:"

   > *Irmãos Lessa — escala de hoje (06/10) alterada*
   > Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).
   > Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).
   > Dúvidas: tráfego (31) 90000-0001.

   Abaixo: "Os outros 2 alertas continuam pendentes — não impedem este envio." → **Enviar agora**.
4. Aparece a mensagem "✓ 3 alterações enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas." com o link **"Voltar ao início →"**, que abre a Home v2. **A Home não reflete nada do que aconteceu.**

**O que a Escala não tem:**

- registrar **por que** o 1009 está em manutenção. A quebra não aparece como problema em lugar nenhum; só existe "OS-0241";
- ações para os alertas 2, 3 e 4;
- trocar manualmente o motorista ou o veículo;
- uma visão só das exceções, sem o quadro inteiro;
- uma versão para celular.

## 7. Observações que cruzam as três páginas (fatos)

- **Números e textos que não batem:**
  - viagens em andamento: 12 na Home, 4 na Escala;
  - exame toxicológico: "venceu ontem" (vermelho) em Alertas, "vence hoje / próximo de vencer" (laranja) na Escala;
  - conflitos bloqueantes: laranja na Escala; o equivalente em Alertas é vermelho;
  - contador do sino: fixo em 18 em duas páginas, dinâmico na terceira.
- **Conteúdo de outro negócio, só na Home:** viagem São Paulo → BH, caminhão VW, Cliente ABC Transportes, Fornecedor Auto Peças. As páginas de Alertas e Escala usam o vocabulário do fretamento (prefixos, linhas, turnos, clientes).
- **Caminho de demo que funciona hoje:** abrir Alertas pelo endereço direto (não há link) → filtrar → Anexar um documento e ver o alerta sumir. Ou: abrir a Escala pelo menu "Operação" → resolver o conflito do 1009 → prévia do WhatsApp → enviar → "Voltar ao início" leva a uma Home que não sabe de nada disso.
- **Não existe em nenhuma das três:**
  - registrar um problema operacional;
  - atribuir um responsável que não seja o Ronaldo;
  - acompanhar ou cobrar quem está resolvendo;
  - histórico do que foi resolvido;
  - página de veículo ou de motorista;
  - versão para celular.
- **Vermelho da marca e vermelho de perigo são a mesma cor.** O botão principal "Aplicar sugestão" usa o vermelho que, na página de Alertas, significa "vencido".

## 8. O que a Isabela pede ao conselho (revisar, não redesenhar)

1. **O que está bom**, do ponto de vista de UX, visual, produto e comercial/demo. O que preservar.
2. **O que pode melhorar:** problemas de UX, inconsistências visuais, interações que faltam, hierarquia ruim de informação, coisas artificiais ou desnecessárias, o que dá cara de painel genérico e não de software para transporte, e o que deixa o protótipo menos convincente para o padrasto. Com especificidade e prioridade.
3. **O que construir agora (o mais importante):** de 3 a 7 itens, em ordem, para construir **antes** da conversa. O objetivo é demonstrar *"isso pode facilitar o seu trabalho"*, não o produto inteiro. Avaliar o que unificar (Ocorrências/Pendências) e o que esperar. Para cada item:
   - o que faz;
   - por que importa;
   - que problema resolve;
   - como aparece na interface;
   - se entra no MVP/demo ou espera.

Formato final desejado:

- **A. MANTER**
- **B. MELHORAR** (as prioridades mais altas nas páginas existentes)
- **C. CONSTRUIR AGORA** (de 3 a 7, em ordem)
- **D. HISTÓRIA DA DEMO** (um cenário realista e coerente, não páginas soltas)
- **E. DIREÇÃO DO PRODUTO** (o que o produto deve virar se a conversa for bem)

Ela pede que o conselho seja opinativo e prático e que desafie as suposições dela onde for preciso.
