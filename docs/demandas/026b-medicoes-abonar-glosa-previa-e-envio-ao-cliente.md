---
id: 026b
titulo: Abonar glosa com justificativa, recalcular o total e enviar a medição ao cliente (com prévia do PDF)
status: em_revisao
prioridade: MVP
depende_de: [026]
telas: ["PROMPT-DESIGN A10 Medições (detalhe, ações)", "PROMPT-DESIGN §10, fluxo 4 (do abono ao envio)", "Fluxo4.dc.html (detalhe A10, coluna Próximo passo, modais Abonar, PDF e Enviar)", "PROMPT-DESIGN §11, Medição de setembro/2026", "PROMPT-DESIGN §12, Confirmações e Histórico"]
perfis: [administrador, diretor, administrativo]
criada_em: 2026-10-10
---

# 026b — Abonar glosa, recalcular o total e enviar a medição ao cliente

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 026 entregou Medições só para ver: a lista de setembro/2026, o detalhe com os itens do cálculo e as viagens com falha, e o selo "pode ser abonada" sem botão. Fechar o mês "hoje leva dias de planilha e é onde se perde dinheiro (extra não cobrada, glosa errada)" (PROMPT-DESIGN A10, hipótese do design). O fluxo 4 (§10) é um dos três fluxos essenciais do protótipo: abrir a glosa que pode ser abonada, ver a viagem e voltar, abonar com justificativa, ver o total recalculado, gerar o PDF, enviar ao cliente, aprovar, registrar a NF 1.285 e chegar a "Faturada".

O fluxo inteiro passa de 3 dias. Ele foi dividido em duas demandas:
- **026b (esta):** o lado da conferência, até "Enviada ao cliente". Inclui iniciar a conferência, abonar a glosa com recálculo e versão, a prévia do PDF e o envio como prévia.
- **026c:** o lado da resposta do cliente, de "Enviada ao cliente" a "Faturada". Inclui registrar a aprovação ou a contestação do cliente (ação interna, porque o portal B5 é Fase 2), registrar a NF e lançar a conta a receber.

## Objetivo
Na medição em conferência, o financeiro abona a glosa marcada como "pode ser abonada", com justificativa obrigatória, e vê o total recalculado na hora. Depois confere a prévia do que vai para o cliente e marca a medição como enviada, com a mensagem pronta para copiar. Tudo fica no histórico.

## Histórias
- Como administrativo, quero abonar a glosa do atraso que o cliente autorizou, com a justificativa, para não descontar um valor que não é devido.
- Como administrativo, quero ver o total a faturar recalculado assim que abono, para conferir o valor antes de mandar ao cliente.
- Como administrativo, quero ver a prévia do que o cliente vai receber e uma mensagem pronta, para enviar a medição pelo meu e-mail ou WhatsApp sem redigitar números.
- Como diretor, quero saber quem abonou, quando, por quê e quanto mudou, para confiar no valor faturado.

## Regras de negócio

### Decisão: a medição continua gravada da massa
- **RN-1** **A medição continua com os totais e os itens gravados, como na 026 (RN-2 da 026), e não é gerada a partir das viagens do mês nesta demanda.** O recálculo desta demanda parte dos itens gravados e muda só o que o abono afeta (RN-6). _(fonte: decisão do analista, pedida no escopo)_ Motivos:
  - o seed das viagens (018c) tem setembro só a partir de 06/09 e não tem viagens extras, então uma medição gerada das viagens daria números diferentes da massa e do design (720 previstas, 3 extras, R$ 233.020,00). O fluxo 4 e os CAs de 026, 028 e Início deixariam de bater;
  - gerar a medição exige calcular os três modelos de cobrança dos contratos da massa (fixo mensal por veículo, por viagem e por km), as extras e as falhas. Só isso já é uma demanda de vários dias;
  - abonar, conferir e enviar funcionam do mesmo jeito sobre uma medição gravada ou gerada. A geração pode entrar depois sem refazer esta demanda.

  A geração fica para uma **demanda futura** ("gerar a medição a partir das viagens do mês"). Ela entra junto com a regra do A10 "alterar uma viagem depois de Enviada exige confirmação e gera uma nova versão".
- **RN-2** **A frase "a medição nasce sozinha das viagens do mês"** (legenda do ciclo no `Fluxo4.dc.html`; item da 026b em `docs/polimento.md`) **não entra na tela**, porque ainda não é verdade. O mesmo vale para o aviso "Alterar uma viagem de setembro depois de enviada pede confirmação e gera a versão N" (coluna Próximo passo do Fluxo4). O dev muda a origem da linha no `docs/polimento.md` de "026b" para "demanda futura: gerar a medição a partir das viagens". _(fonte: decisão do analista, pela RN-1)_

### Ciclo de status (parte desta demanda)
- **RN-3** **Transições desta demanda:** _(fonte: A10 "Status"; Fluxo4, histórico e coluna Próximo passo)_
  - Rascunho → Em conferência: ação "Iniciar conferência";
  - Em conferência → Enviada ao cliente: ação "Enviar ao cliente" (RN-10), só depois de conferida a prévia da versão atual (RN-9).

  As demais (aprovar, contestar, retomar a conferência, faturar) são da 026c. Qualquer ação fora do status em que vale é recusada com 409 "Esta ação não vale para uma medição <status>.", e nada muda.
- **RN-4** **Abono só em conferência.** O botão "Abonar" aparece só com a medição Em conferência e só na falha marcada como "pode ser abonada", com glosa maior que zero e ainda não abonada. Em qualquer outro caso, o botão não aparece, e a API recusa com 409. _(fonte: A10 "o abono é feito nesta lista… só nas glosas marcadas"; Fluxo4: `podeAbonar` exige status em conferência)_

### Abono e recálculo
- **RN-5** **Justificativa obrigatória.** O modal de confirmação mostra:
  - título "Abonar glosa de R$ 150,00?";
  - a viagem: "30/09/2026 — V-20260930-043 — linha 104, turno C, ida — atraso de 26 min.";
  - o impacto: "o total da medição passa de R$ 233.020,00 para R$ 233.170,00. Fica registrado quem abonou e por quê.";
  - o campo "Justificativa (obrigatória)", com o exemplo "Ex.: bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)";
  - os botões "Cancelar" e "Abonar e recalcular". O segundo fica desabilitado enquanto a justificativa está vazia ou só tem espaços.

  A API recusa justificativa vazia com 422 "Informe a justificativa." Não há tamanho mínimo [HIPÓTESE]. _(fonte: Fluxo4, modal Abonar; PROMPT-DESIGN §2 Glosa; §12 Confirmações)_
- **RN-6** **Recálculo:** _(fonte: §11 "o total passa de R$ 233.020,00 para R$ 233.170,00"; Fluxo4)_
  - a falha fica **abonada**: guarda a justificativa, quem abonou e quando;
  - o item de glosa do mesmo tipo da falha (não realizada ou atraso) fica com o valor anterior + a glosa da falha, e a contagem do texto cai 1. Exemplo: "Glosa — 7 atrasos acima da tolerância × R$ 150,00", − R$ 1.050,00, passa a "Glosa — 6 atrasos acima da tolerância × R$ 150,00 · 1 abonado", − R$ 900,00;
  - para não realizada, o texto é "Glosa — N viagens não realizadas × R$ 650,00 · 1 abonada" [HIPÓTESE no texto]. Com mais de um abono: "· 2 abonados" ou "· 2 abonadas";
  - o **total a faturar** é a soma dos itens;
  - a **versão** sobe 1 (1 → 2). _(fonte: Fluxo4, "(versão 2)" no histórico do abono)_

  Para isso, cada item de glosa precisa saber a que tipo de falha se refere (hoje o item é só texto e valor). O seed da 026 marca os dois itens de glosa do CT-2024-007.
- **RN-7** **O que o abono não muda** [HIPÓTESE, do design]:
  - os números Previstas, Realizadas, Não realizadas, Extras e Atrasos. O atraso aconteceu: só não é cobrado;
  - a pontualidade (RN-3 da 026), que continua 99,0% no CT-2024-007 (o PDF do Fluxo4 mostra 99,0% depois do abono).

  No detalhe, o número de Atrasos mostra "6 de 7" quando há atraso abonado (cobrados de total, como no Fluxo4). Sem abono, continua como na 026. Na lista, a coluna Atrasos continua 7.
- **RN-8** **Abono não se desfaz nesta demanda** [HIPÓTESE]. Um abono errado só pode ser corrigido por uma demanda futura, com motivo e histórico (ver Perguntas). A linha abonada mostra "✓ abonada" e a glosa riscada, sem o selo "pode ser abonada" e sem o botão. _(fonte: Fluxo4, coluna de ação e `text-decoration` da glosa)_

### Prévia do PDF e envio (como prévia)
- **RN-9** **Prévia do PDF.** "Gerar PDF para o cliente" abre o modal "Prévia da medição — setembro/2026". É **só a prévia em tela**: o arquivo PDF não é gerado nesta demanda. _(fonte: A10 "Ações"; Fluxo4, modal PDF; pedido do escopo "PDF como prévia")_
  - **Conteúdo:**
    - no topo, o nome da empresa ("Irmãos Lessa"), "Medição de serviços — setembro/2026" e "Contrato CT-2024-007 · Mineração Pedra Alta";
    - 4 números: previstas, realizadas, extras e pontualidade;
    - os itens do cálculo e o Total;
    - a tabela das viagens com falha (Data · Viagem · Linha / turno / sentido · Falha · Motivo · Glosa), com "abonada" na linha abonada.

    O logo da empresa fica de fora: o sistema ainda não guarda logo por empresa [HIPÓTESE]. A pontualidade por linha e a "assinatura digital Movia" do design também ficam de fora.
  - **Aviso no modal:** "Prévia: o arquivo PDF ainda não é gerado pelo Movia."
  - **Botões:** "Fechar" e "Confirmar prévia". O design diz "Salvar PDF", mas o nome mudaria o sentido, porque nenhum arquivo é salvo. "Confirmar prévia" registra que a prévia **daquela versão** foi conferida (histórico: "conferiu a prévia da medição (versão 2)"). Fechar não registra nada.
  - **Depois de confirmar,** o botão passa a "Ver prévia" e "Enviar ao cliente" fica habilitado.
  - **A prévia vale para uma versão.** Se um abono criar outra versão depois da prévia, "Enviar ao cliente" volta a ficar desabilitado, com a dica "Confira a prévia da versão atual antes de enviar."
- **RN-10** **Envio ao cliente (como prévia).** O Movia ainda não envia e-mail nem WhatsApp (envio de verdade: Fase 2, junto com o portal). _(fonte: A10 "Enviar ao cliente (e-mail/WhatsApp)"; Fluxo4, modal Enviar; PROMPT-DESIGN §4.5 "no protótipo: modal com a prévia da mensagem")_
  - **Modal "Enviar medição ao cliente?":**
    - "Para": o contato do cliente do cadastro (014a): nome, cargo, e-mail e telefone. Ex.: Renata Duarte, Analista de Facilities;
    - o aviso "O Movia ainda não envia e-mail nem WhatsApp. Copie a mensagem e envie pelo seu e-mail ou WhatsApp.";
    - a mensagem pronta, com o primeiro nome do contato, a competência, o contrato, o total, as viagens, as extras, a pontualidade e o nome do usuário:
      ```
      Olá, Renata. Segue a medição de *setembro/2026* do contrato CT-2024-007: *R$ 233.170,00* (716 de 720 viagens, 3 extras, pontualidade 99,0%).
      Irmãos Lessa — Patrícia Moura
      ```
      Ficam de fora as linhas "PDF em anexo" e o link do portal do design, porque nenhum dos dois existe ainda. Contato sem nome: "Olá." [HIPÓTESE];
    - os botões "Voltar", "Copiar mensagem" (copia o texto e mostra "Mensagem copiada.") e "Marcar como enviada".
  - **"Marcar como enviada":**
    - leva o status a "Enviada ao cliente";
    - guarda quando e para quem;
    - registra no histórico "marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)".
  - **Na coluna Próximo passo** aparece "▶ Enviada em 06/10/2026 às 06:43 para Renata Duarte. Aguardando a resposta do cliente." As ações seguintes são da 026c.
  - **Cliente sem e-mail e sem telefone:** o envio continua possível, porque o usuário pode mandar por outro meio [HIPÓTESE].

### Tela, histórico, perfis e isolamento
- **RN-11** **Coluna "Próximo passo"** à direita do detalhe, como no Fluxo4, com o Histórico abaixo. O conteúdo depende do status:

  | Status | Próximo passo |
  |---|---|
  | Rascunho | "Iniciar conferência" (sem modal: não muda dinheiro [HIPÓTESE]) |
  | Em conferência, sem prévia da versão atual | "Gerar PDF para o cliente" (principal) e "Enviar ao cliente" desabilitado, com a dica da RN-9 |
  | Em conferência, com prévia da versão atual | "Ver prévia" e "Enviar ao cliente" (principal) |
  | Enviada ao cliente | o quadro da RN-10 |
  | Aprovada, Contestada, Faturada | só o status, como na 026 (ações na 026c) |

  _(fonte: Fluxo4, `stepConf`, `stepPdf` e `stepEnviada`)_
- **RN-12** **Histórico da medição:** cada ação desta demanda gera uma linha com quando (dd/mm/aaaa hh:mm), quem (só o nome, como na 007) e o que mudou, com antes → depois do total, do status e da versão quando mudam. A linha mais recente fica no topo. A mesma alteração vai para a auditoria (ADR-019): entidade medição, campos antes → depois e, no abono, a justificativa como motivo. Os registros são imutáveis e gravados na mesma transação da ação: se um falhar, nada muda. Os textos seguem o Fluxo4:
  - "iniciou a conferência (Rascunho → Em conferência)";
  - "abonou a glosa de 30/09 (V-20260930-043): "<justificativa>" · total R$ 233.020,00 → R$ 233.170,00 (versão 2)";
  - "conferiu a prévia da medição (versão 2)";
  - "marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)".

  _(fonte: HANDOFF §6.13; PROMPT-DESIGN §12 Histórico; ADR-010 e ADR-019)_
- **RN-13** **Mudança simultânea.** Cada ação leva a versão e o status que o usuário viu. Se a medição mudou nesse meio-tempo (outro usuário abonou ou enviou), a API recusa com 409 "A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.", e nada muda. Um clique duplo não gera dois abonos nem dois envios. [HIPÓTESE no texto]
- **RN-14** **Perfis:** `administrador`, `diretor` e `administrativo` fazem todas as ações desta demanda. `trafego`, `manutencao`, `motorista` e `cliente` recebem 403 em todas, como já recebem na leitura (RN-6 da 026). O cliente aprovar pelo portal é Fase 2 (B5). _(fonte: PROMPT-DESIGN §3, Administrativo "Medição, faturamento"; Diretor "Tudo")_
- **RN-15** **Isolamento:** toda ação vale só para a medição da empresa do contexto. A falha precisa pertencer à medição informada. Medição ou falha de outra empresa, ou falha de outra medição, respondem 404, e nada muda em nenhuma das duas empresas. _(fonte: regras.md, Multiempresa)_
- **RN-16** **Reflexos** (já ligados por leitura, sem cópia de valor): o total da lista e o cartão "Setembro" do Início (026), e a receita e a margem da Rentabilidade (028, RN-2), mudam com o abono. _(fonte: 026 RN-7; 028 RN-2)_

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026, relógio do teste em 06/10/2026 06:41.

- **CA-1** (fluxo do abono) Dado `patricia.moura@exemplo.com.br` (administrativo) no detalhe do CT-2024-007 (Em conferência, versão 1), Então só a linha de 30/09/2026 (V-20260930-043) tem o botão "Abonar".
  - Quando clica em "V-20260930-043", Então abre a viagem em Viagens. Quando volta (botão voltar do navegador), Então está de novo no detalhe do CT-2024-007.
  - Quando clica em "Abonar", Então vê o modal da RN-5, e "Abonar e recalcular" fica desabilitado com a justificativa vazia e com só espaços.
  - Quando escreve "Bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)" e confirma, Então, sem recarregar a página:
    - o item mostra "Glosa — 6 atrasos acima da tolerância × R$ 150,00 · 1 abonado" com − R$ 900,00;
    - "Total a faturar" mostra R$ 233.170,00, e o cabeçalho, "versão 2";
    - a linha de 30/09 mostra "✓ abonada", a glosa riscada, sem o selo e sem o botão;
    - Atrasos mostra "6 de 7", e Não realizadas continua 4;
    - o Histórico mostra no topo "Patrícia Moura — abonou a glosa de 30/09 (V-20260930-043): "Bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)" · total R$ 233.020,00 → R$ 233.170,00 (versão 2)", com "06/10/2026 06:41".

  Quando recarrega a página, Então tudo continua igual.
- **CA-2** (reflexos) Dado o abono do CA-1:
  - Quando abre a lista de Setembro/2026, Então o CT-2024-007 mostra R$ 233.170,00, Atrasos 7 e Pontualidade 99,0%, e a linha de total mostra R$ 410.685,00 e 99,1%;
  - Quando abre o Início, Então o cartão "Setembro" mostra "R$ 410.685,00 valor medido" e "99,1% pontualidade";
  - Quando abre a Rentabilidade, Então o CT-2024-007 mostra receita R$ 233.170,00, margem R$ 20.533,02 e 8,8%.
- **CA-3** (abono recusado, pela API) Nos casos abaixo, a API recusa e nada muda: total, versão, falhas e histórico continuam iguais, e a auditoria não ganha linha.
  - no CT-2024-007, abonar a V-20260929-048 (não abonável) → 409;
  - abonar de novo a V-20260930-043 já abonada → 409;
  - abonar com justificativa vazia ou só com espaços → 422 "Informe a justificativa.";
  - abonar uma falha do CT-2025-002 (Enviada ao cliente) → 409 "Esta ação não vale para uma medição enviada ao cliente.";
  - abonar uma falha do CT-2026-001 (Rascunho) → 409;
  - abonar levando a versão 1 depois que a medição já está na versão 2 → 409 com a mensagem da RN-13.
- **CA-4** (abono de não realizada, dado criado no teste) Dado uma medição Em conferência com o item "Glosa — 3 viagens não realizadas × R$ 650,00" (− R$ 1.950,00), total R$ 10.000,00, e uma falha não realizada abonável de R$ 650,00, Quando a administrativa abona com justificativa, Então o item passa a "Glosa — 2 viagens não realizadas × R$ 650,00 · 1 abonada" (− R$ 1.300,00), o total passa a R$ 10.650,00, a versão passa a 2, e o número Não realizadas continua 3.
- **CA-5** (iniciar conferência) Dado o diretor no CT-2026-001 (Rascunho), Então o Próximo passo mostra só "Iniciar conferência". Quando clica, Então:
  - o status passa a "Em conferência", na tela e na lista;
  - a versão continua 1;
  - o Histórico mostra no topo "Sr. Lessa — iniciou a conferência (Rascunho → Em conferência)".

  Dado o CT-2025-009 (Faturada), Então o botão não aparece, e a chamada à API responde 409.
- **CA-6** (prévia do PDF) Dado o CT-2024-007 depois do abono do CA-1, Então "Enviar ao cliente" está desabilitado, com a dica "Confira a prévia da versão atual antes de enviar."
  - Quando clica em "Gerar PDF para o cliente", Então vê o modal "Prévia da medição — setembro/2026" com:
    - "Irmãos Lessa", "Medição de serviços — setembro/2026" e "Contrato CT-2024-007 · Mineração Pedra Alta";
    - 720 previstas · 716 realizadas · 3 extras · 99,0% pontualidade;
    - os 4 itens, com o de atrasos com "1 abonado", e Total R$ 233.170,00;
    - as 11 viagens com falha, com a de 30/09 "abonada";
    - o aviso "Prévia: o arquivo PDF ainda não é gerado pelo Movia."
  - Quando clica em "Fechar", Então nada vai para o histórico, e "Enviar ao cliente" continua desabilitado.
  - Quando abre de novo e clica em "Confirmar prévia", Então o Histórico mostra "conferiu a prévia da medição (versão 2)", o botão vira "Ver prévia", e "Enviar ao cliente" fica habilitado.
- **CA-7** (prévia vale por versão, dado criado no teste) Dado uma medição Em conferência com prévia confirmada na versão 1 e uma falha abonável, Quando a falha é abonada (versão 2), Então "Enviar ao cliente" volta a ficar desabilitado, com a dica, e a API recusa o envio com 409 até que a prévia da versão 2 seja confirmada.
- **CA-8** (envio como prévia) Dado o CT-2024-007 com a prévia da versão 2 confirmada, Quando a administrativa clica em "Enviar ao cliente", Então vê:
  - "Para: Renata Duarte (Analista de Facilities)", com o e-mail e o telefone do cadastro;
  - o aviso da RN-10;
  - exatamente a mensagem da RN-10, com "R$ 233.170,00".

  Quando clica em "Copiar mensagem", Então a mensagem vai para a área de transferência e aparece "Mensagem copiada.", e o status não muda.

  Quando clica em "Marcar como enviada", Então:
  - o status passa a "Enviada ao cliente" (▶, azul, com texto), no detalhe e na lista;
  - o Próximo passo mostra "▶ Enviada em 06/10/2026 às 06:41 para Renata Duarte. Aguardando a resposta do cliente.";
  - o Histórico mostra no topo "Patrícia Moura — marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)";
  - nenhuma linha tem mais "Abonar".

  Pela API, enviar uma medição Em conferência sem prévia da versão atual responde 409.
- **CA-9** (perfis) Dado `marcela.bastos@exemplo.com.br` (administradora) e `diretor.lessa@exemplo.com.br`, Então os dois conseguem iniciar a conferência, abonar, confirmar a prévia e marcar como enviada (testes de API com dados criados no teste). Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam cada uma das 4 ações, Então recebem 403, e nada muda.
- **CA-10** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma medição Em conferência e uma falha abonável:
  - Quando um usuário de B chama cada uma das 4 ações com o id da medição de A, Então recebe 404, e a medição de A continua igual (total, versão, status, falhas e histórico);
  - Quando chama o abono com o id da medição de B e o id de uma falha de A, Então recebe 404;
  - nenhuma linha de auditoria é criada em A nem em B;
  - `CatalogoRlsTest` cobre qualquer tabela nova.
- **CA-11** (auditoria) Dado o abono do CA-1, Então a auditoria (ADR-019) tem uma linha da medição com autor Patrícia Moura, 06/10/2026 06:41, motivo igual à justificativa e as alterações valor total 233020,00 → 233170,00 e versão 1 → 2, e a falha registra abonada não → sim. Dado o envio do CA-8, Então há uma linha com status em_conferencia → enviada_ao_cliente. Dado que a gravação do histórico falha (teste que força o erro), Então o abono não fica gravado.
- **CA-12** (estados, teste de componente) Durante a chamada, o botão de confirmação fica desabilitado, com "Abonando…" ou "Enviando…", e um segundo clique não faz nova chamada. Se a API falha ou não há conexão, Então o modal continua aberto com a justificativa digitada e a mensagem "Não foi possível concluir. Tente de novo.", e a tela não muda o total, a versão nem o status. Se a resposta é 409 da RN-13, Então aparece a mensagem da RN-13 com o botão "Abrir de novo", que recarrega o detalhe.

## Dados de teste
Do `docs/design/dados-ficticios.json` (`medicoes`, já no seed da 026):

| Registro | Uso |
|---|---|
| `MED-CT-2024-007-2026-09`, Em conferência, versão 1, falha `V-20260930-043` (`abonavel: true`, R$ 150,00) | CA-1, CA-2, CA-6, CA-8, CA-11 |
| Mesma medição, falha `V-20260929-048` (`abonavel: false`) | CA-3 (não abonável) |
| `MED-CT-2025-002-2026-09`, Enviada ao cliente, falhas com glosa 0 | CA-3 (status errado) |
| `MED-CT-2026-001-2026-09`, Rascunho | CA-3, CA-5 |
| `MED-CT-2025-009-2026-09`, Faturada · NF 1.284 | CA-5 (botão ausente, 409) |
| Contato do cliente `cli_pedra_alta`: Renata Duarte, Analista de Facilities (014a) | CA-8 |
| Usuários: `patricia.moura@exemplo.com.br`, `diretor.lessa@exemplo.com.br` (Sr. Lessa), `marcela.bastos@exemplo.com.br`, `julio.ramos@exemplo.com.br`, `edson.pires@exemplo.com.br`, `renata.duarte@exemplo.com.br` | CA-1, CA-5, CA-9 |
| Rentabilidade do `ctr_001` (receita 233.020,00, margem 20.383,02) | CA-2 (margem 20.533,02 e 8,8%) |
| Empresas A e B e medições do CA-4 e do CA-7 criadas no teste | CA-4, CA-7, CA-10 |

## Fora do escopo
- **026c:** registrar a aprovação ou a contestação do cliente, retomar a conferência, registrar a nota fiscal, marcar como Faturada e lançar a conta a receber.
- **Gerar a medição a partir das viagens do mês** (RN-1), incluindo a frase da legenda do ciclo e a regra "alterar viagem depois de Enviada gera nova versão" (demanda futura).
- Gerar e baixar o **arquivo PDF**, e o logo da empresa no documento.
- **Enviar de verdade** por e-mail ou WhatsApp, e o link do portal na mensagem.
- Portal do cliente (B5).
- Desfazer ou corrigir um abono (RN-8).
- Abonar parte de uma glosa, criar falha ou glosa manualmente, editar itens do cálculo, e voltar uma medição enviada para conferência sem contestação do cliente.
- Exportar Excel e PDF da lista; aba "Medições" na ficha do contrato.

## Perguntas em aberto
- [x] (bloqueante? não) Basta o envio como prévia (o usuário copia a mensagem e manda pelo próprio e-mail ou WhatsApp), ou o piloto precisa do arquivo PDF de verdade já no MVP? — quem responde: Isabela. Recomendação: seguir com a prévia agora e abrir uma demanda curta "gerar o PDF da medição" antes do piloto usar o fechamento de verdade. **Resposta (dev, pela recomendação):** seguiu com a prévia em tela; a demanda "gerar o PDF da medição" fica para antes do piloto fechar o mês de verdade.
- [x] (bloqueante? não) Quando alguém abona uma glosa por engano, como corrigem hoje? Precisam desfazer o abono no sistema? — quem responde: diretor do cliente-piloto. Recomendação: nesta demanda o abono não se desfaz (RN-8). Se precisar, uma demanda curta de "desfazer abono com motivo". **Resposta (dev, pela recomendação):** o abono não se desfaz nesta demanda, e a API recusa abonar de novo (409). Falta confirmar com o diretor do piloto se precisa de "desfazer abono com motivo".
- [x] (bloqueante? não) Quem pode abonar uma glosa: qualquer pessoa do financeiro, ou só o diretor? — quem responde: diretor do cliente-piloto. Hoje: administrador, diretor e administrativo (RN-14). **Resposta (dev, pela recomendação):** administrador, diretor e administrativo, como na RN-14.
- [x] (bloqueante? não) Confirmar a hipótese de que um abono não muda a pontualidade mostrada ao cliente (o atraso aconteceu, só não é cobrado) — quem responde: diretor do cliente-piloto. **Resposta (dev, pela recomendação):** o abono não muda a pontualidade nem os números do mês (RN-7). Falta a confirmação do diretor do piloto.

## Notas do analista
- **Corte:** o fluxo 4 inteiro (abono, prévia, envio, aprovação, NF e conta a receber) passa de 3 dias com os testes de perfis, isolamento e auditoria de cada ação. Por isso foi dividido: esta 026b vai até "Enviada ao cliente" (~2,5 dias), e a 026c vai de "Enviada" a "Faturada". O fluxo 4 só fica clicável de ponta a ponta com as duas.
- **Decisão da geração (RN-1):** a medição continua gravada. A tela não promete o que não faz (RN-2). Quando a geração vier, ela cria a versão 1 a partir das viagens, e o abono desta demanda continua valendo.
- **Versão:** segue o Fluxo4, em que o abono em conferência já leva à versão 2. Assim, a versão sobe sempre que o total muda.
- **Demonstração:** o abono e o envio mudam o seed local. Para repetir o fluxo 4, basta reaplicar o seed (o script da 026 é determinístico).
- **Ligação:** a 028 lê a receita da medição (CA-2). O cartão "Setembro" do Início muda de valor, mas o texto "Só 1 de 5 medições foi faturada" só muda na 026c.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V41** (`V41__acoes_da_medicao.sql`), só colunas novas, sem tabela nova:
  - `medicao`: `previa_versao` (a versão cuja prévia foi conferida), `enviada_em` e `enviada_para`;
  - `medicao_item`: `tipo_glosa` (`nao_realizada` ou `atraso`, nulo fora das glosas) e `abonados`;
  - `medicao_falha`: `abonada_em`, `abonada_por`, `abonada_por_id` e `abono_justificativa`, com checagem de consistência;
  - `medicao_evento`: `sequencia` (identidade), para a ordem do histórico quando duas ações caem no mesmo instante.
- **Seed** (`scripts/gerar_seed_medicoes.py`): marca o tipo dos dois itens de glosa do CT-2024-007. Ao ser reaplicado, devolve as medições ao estado da massa: versão 1, sem abono, prévia nem envio, e o histórico só com os eventos da massa.
- **Backend** (`medicoes`):
  - `AcoesNaMedicao`: iniciar a conferência, abonar, confirmar a prévia e marcar como enviada. Cada ação roda numa transação, com a medição travada (`for update`) e a versão e o status que a tela viu conferidos (RN-13);
  - o histórico da medição (`medicao_evento`) e a auditoria (`RegistroDeHistorico`, na variante com motivo no abono) gravam na mesma transação;
  - `ProblemaDaMedicao` e `ErrosDasMedicoes`: 404, 409 e 422 em `ProblemDetail` pt-BR, com `codigo: "mudou"` na recusa da RN-13;
  - `ServicoDeMedicoes` passa a devolver o id e o abono das falhas, o texto do abono no item, a prévia conferida, o envio e o contato do cliente. O histórico vem do mais recente para o mais antigo.
- **Frontend** (`medicoes`): coluna "Próximo passo" com o histórico à direita do detalhe, botão "Abonar" na falha e os modais de abono, prévia e envio (`modais-da-medicao.ts`).
- **Riscos:** a ordem do histórico mudou para o mais recente no topo (só o detalhe usa). O e2e da 026 passou a esperar o botão "Abonar".

## Notas do dev
Branch: `demanda/026b-medicoes-abonar-glosa-previa-e-envio-ao-cliente`.

**Como testar manualmente** (perfil local, seed da IML):
1. Entre como `patricia.moura@exemplo.com.br` e abra Financeiro › Medições › CT-2024-007. Só a linha de 30/09 tem "Abonar".
2. Abone com a justificativa do CA-1. O item passa a "6 atrasos … · 1 abonado", o total a R$ 233.170,00 e a versão a 2. Atrasos mostra "6 de 7", e o histórico ganha a linha no topo.
3. "Enviar ao cliente" está desabilitado. Clique em "Gerar PDF para o cliente", confira a prévia e clique em "Confirmar prévia". O botão vira "Ver prévia".
4. Clique em "Enviar ao cliente", depois em "Copiar mensagem" e em "Marcar como enviada". O Próximo passo mostra "▶ Enviada em … para Renata Duarte".
5. Na lista, no Início e na Rentabilidade, confira R$ 410.685,00, 99,1% e a margem de R$ 20.533,02 (8,8%).
6. Para repetir, reaplique o seed das medições. Ele é reaplicado sozinho quando o dia ou o conteúdo do script muda.

**Decisões:**
- O aviso "mês com medição enviada" das viagens (018b) já lia `enviada_ao_cliente`. O envio desta demanda acende o aviso, e há teste disso.
- Textos das recusas [HIPÓTESE nos que a demanda não dá]:
  - status errado: 409 "Esta ação não vale para uma medição <status>." (rascunho vira "em rascunho"; aprovada e contestada viram "aprovada pelo cliente" e "contestada pelo cliente");
  - falha não abonável: 409 "Esta glosa não pode ser abonada.";
  - falha já abonada: 409 "Esta glosa já foi abonada.";
  - falha de outra medição ou empresa: 404 "Viagem com falha não encontrada nesta medição.".
- Confirmar de novo a prévia da mesma versão não grava outra linha (clique duplo). O segundo "Marcar como enviada" recebe 409 pelo status.
- O item de glosa traz a contagem na descrição. O abono desconta 1 desse número ("7 atrasos" → "6 atrasos", "2 viagens não realizadas" → "1 viagem não realizada") e guarda os abonados à parte. A tela mostra "· 1 abonado" ou "· 1 abonada" em verde.
- Auditoria:
  - entidade `medicao`: valorTotal e versão no abono, com a justificativa como motivo; previaVersao na prévia; status no início da conferência e no envio;
  - entidade `medicao_falha`: abonada false → true (a tela de histórico mostra não → sim).
- Qualquer 409 mostra a mensagem com "Abrir de novo" no modal. Erro de rede ou de servidor mostra "Não foi possível concluir. Tente de novo." e mantém o modal e a justificativa.
- O envio sem contato no cadastro continua possível. O modal diz "Para: o cliente não tem contato no cadastro.", e a mensagem começa por "Olá." [HIPÓTESE].
- Não há e2e que abone ou envie: ele mudaria o seed que os outros e2e (Início, Rentabilidade) também usam. O fluxo fica coberto pelos testes de API com o seed e pelos testes de componente.

**Débitos técnicos:**
- A hora da auditoria vem de `Instant.now()` no `RegistroExplicito`, como nas outras demandas, e não do relógio da aplicação. O histórico da medição usa o relógio.
- O Docker não estava disponível na máquina do dev: os testes com banco (`AcoesNaMedicaoComOSeedTest` e `AcoesNaMedicaoApiTest`) rodaram só no CI.

**CAs e testes:**

| CA | Teste |
|---|---|
| CA-1 | `AcoesNaMedicaoComOSeedTest.ca1_…`; `acoes-da-medicao.spec.ts` "CA-1" |
| CA-2 | `AcoesNaMedicaoComOSeedTest.ca2_…` |
| CA-3 | `AcoesNaMedicaoComOSeedTest.ca3_…` |
| CA-4 | `AcoesNaMedicaoApiTest.ca4_…`; `TextosDaMedicaoTest` |
| CA-5 | `AcoesNaMedicaoComOSeedTest.ca5_…`; `acoes-da-medicao.spec.ts` "CA-5" (2 testes) |
| CA-6 | `AcoesNaMedicaoComOSeedTest.ca6_…`; `acoes-da-medicao.spec.ts` "CA-6" |
| CA-7 | `AcoesNaMedicaoApiTest.ca7_…`; `acoes-da-medicao.spec.ts` "CA-7" |
| CA-8 | `AcoesNaMedicaoComOSeedTest.ca8_…`; `acoes-da-medicao.spec.ts` "CA-8" e "Mensagem ao cliente" |
| CA-9 | `AcoesNaMedicaoApiTest.ca9_…` (2 testes) |
| CA-10 | `AcoesNaMedicaoApiTest.ca10_…`; `CatalogoRlsTest` (sem tabela nova) |
| CA-11 | `AcoesNaMedicaoComOSeedTest.ca11_…` (2 testes, um com a falha forçada no histórico) |
| CA-12 | `acoes-da-medicao.spec.ts` "CA-12" (2 testes) |

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/026b-medicoes-abonar-glosa-previa-e-envio-ao-cliente.md`.
