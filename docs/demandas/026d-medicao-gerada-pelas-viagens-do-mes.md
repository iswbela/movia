---
id: 026d
titulo: Gerar a medição do mês a partir das viagens realizadas
status: pronta
prioridade: MVP
depende_de: [026c, 014c, 018f]
telas: ["PROMPT-DESIGN A10 Medições (lista do mês e detalhe)", "Fluxo4.dc.html (detalhe A10, coluna Próximo passo, legenda do ciclo)", "Financeiro.dc.html (\"as medições de outubro fecham em 01/11\")", "PROMPT-DESIGN §11, Medição de setembro/2026"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
migracao: V64
criada_em: 2026-10-14
---

# 026d — Gerar a medição do mês a partir das viagens realizadas

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A medição mensal gerada das viagens é a razão de ser do produto: "evita perda de receita no fechamento" (`docs/contexto.md`, item 3). Hoje, porém, toda medição do Movia vem do seed: a 026 decidiu gravar os totais da massa e não recalcular (026, RN-2), e a 026b e a 026c mantiveram essa decisão (026b, RN-1), deixando a geração para "uma demanda futura". A avaliação da main em 14/10/2026 confirmou: uma empresa real não consegue fechar o mês no Movia.

Esta demanda é a 5ª da trilha "operar sem a massa":
- **014c:** criar, editar e encerrar clientes e contratos, com a forma de cobrança, a tolerância e as glosas;
- **014d:** linhas, pontos e escala padrão;
- **018e:** gerar as viagens do dia a partir da escala padrão;
- **018f:** o escritório marca a viagem como realizada (horários reais, passageiros) ou não realizada (com motivo);
- **026d (esta):** gerar a medição do mês a partir dessas viagens;
- **027b:** contas a pagar e a receber.

Com as cinco anteriores, o ciclo fecha: o contrato diz como cobrar, as viagens dizem o que aconteceu, e a medição nasce sozinha. Depois disso, o fluxo já existente continua igual: conferência, abono, prévia, envio, aprovação e NF (026b e 026c).

**A forma de cobrança real nunca foi confirmada com o diretor do cliente-piloto.** As três formas da massa (fixo mensal por veículo, por viagem e por km com mínimo) são `[HIPÓTESE]` do HANDOFF §2. Por isso, o cálculo fica separado por forma de cobrança e isolado do resto (RN-6).

## Objetivo
No dia 1 de cada mês, o Movia gera sozinho, para cada contrato, a medição do mês que terminou a partir das viagens: previstas, realizadas, não realizadas, extras, atrasos, km, valor pela forma de cobrança do contrato e glosas automáticas. Enquanto a medição está em rascunho, ela é recalculada sozinha todo dia e sob demanda, e só entra em conferência quando não houver viagem sem confirmação.

## Histórias
- Como administrativo, quero que a medição de outubro já esteja pronta no dia 1º de novembro, calculada das viagens, para não montar o fechamento na planilha.
- Como administrativo, quero que as glosas de viagem não realizada e de atraso acima da tolerância entrem sozinhas, para não esquecer nenhuma nem cobrar a mais.
- Como administrativo, quero acompanhar o mês em andamento numa medição parcial, para ver o valor que está se formando antes do fechamento.
- Como administrativo, quero ser impedido de iniciar a conferência enquanto houver viagem sem confirmação, para não mandar ao cliente um número que ainda vai mudar.
- Como diretor, quero que cada contrato seja calculado pela sua forma de cobrança, para que a mesma tela sirva a contratos fixos, por viagem e por km.

## Regras de negócio

### Quando a medição nasce e quando é recalculada
- **RN-1** **Rotina diária.** Todo dia, às 03:00 (`America/Sao_Paulo`), e também quando o backend sobe, uma rotina roda em cada empresa ativa, uma de cada vez, cada uma no seu contexto. A falha numa empresa não impede as outras. A rotina:
  1. **cria** a medição do **mês anterior** e a do **mês em andamento** para cada contrato da empresa cuja vigência pega pelo menos um dia daquele mês e que ainda não tem medição naquela competência;
  2. **recalcula** as medições dessas duas competências que estão em **Rascunho** e vieram das viagens (RN-3).

  A rotina não toca em nenhuma outra medição.

  _(fonte: Financeiro.dc.html, "as medições de outubro fecham em 01/11"; legenda do ciclo no Fluxo4, "a medição nasce sozinha das viagens do mês"; **decidido pela coordenação em 14/10/2026:** rotina diária, e não "ao abrir a tela", porque assim o número já está pronto quando o financeiro chega e a tela de leitura não grava nada)_
- **RN-2** **Mês em andamento (parcial).** A medição do mês em andamento é um rascunho **parcial**:
  - conta as viagens até ontem;
  - mostra o selo "Parcial · mês em andamento", na lista e no detalhe;
  - não pode entrar em conferência antes do fim do mês (RN-13).

  No dia 1, a mesma medição passa a ser a do mês anterior, sem o selo, e continua a ser recalculada enquanto estiver em Rascunho. _(**decidido pela coordenação em 14/10/2026**: deixa o financeiro acompanhar o mês e permite ver a geração funcionando sem esperar o mês virar)_
- **RN-3** **Medições do seed continuam valendo.** Toda medição tem uma **origem**: "gravada" (seed das demandas 026 a 026c) ou "viagens" (gerada por esta demanda).
  - As 5 medições de setembro do seed são "gravadas" e continuam exatamente como estão: valores, itens, falhas, status, versão e histórico.
  - Nunca são recalculadas, nem a CT-2026-001, que está em Rascunho.
  - A rotina não cria outra medição onde já existe uma, porque a medição é única por empresa, contrato e competência (026, RN-1).
  - Abono, prévia, envio, aprovação e NF (026b e 026c) valem igual para as duas origens.

  _(fonte: 026, RN-2; pedido da coordenação)_
- **RN-4** **"Recalcular agora".** No detalhe de uma medição em Rascunho com origem "viagens", a coluna Próximo passo mostra "Recalcular agora" acima de "Iniciar conferência" (026b, RN-11).
  - O recálculo refaz números, itens e falhas com o mesmo cálculo da rotina e atualiza a tela sem recarregar.
  - Em medição "gravada" ou fora de Rascunho, o botão não aparece. A API recusa:
    - 409 "Esta medição tem os valores gravados e não é recalculada.";
    - ou 409 "Esta ação não vale para uma medição <status>." (texto da 026b).
- **RN-5** **O que o recálculo refaz e o que preserva:**
  - **refaz:** os números (previstas, realizadas, não realizadas, extras, atrasos, dias de operação, km em linha), os itens, as falhas, o total, a contagem de viagens sem confirmação, os parâmetros faltando (RN-12) e o instante "Calculada em";
  - **preserva:** id, competência, status, versão (continua 1 em Rascunho) e histórico. Em Rascunho não existe abono, então nada se perde.

  A medição mostra "Calculada a partir das viagens em 01/11/2026 às 03:00", abaixo do título. [HIPÓTESE no texto]

### Cálculo
- **RN-6** **Cálculo isolado por forma de cobrança.**
  - O cálculo recebe o contrato com os parâmetros de cobrança e os números do mês (RN-7) e devolve os itens. Não lê banco nem tela.
  - Há uma regra de cálculo por forma de cobrança configurada no contrato: `fixo_mensal_por_veiculo`, `por_viagem` e `por_km` (os valores que a 014a já guarda).
  - Trocar uma regra, ou acrescentar uma forma nova quando o diretor confirmar como cobra, não pode exigir mudança na rotina, no recálculo, na tela nem nas ações da 026b e da 026c.
  - O cálculo é coberto por teste de unidade, sem banco.

  _(fonte: regras.md, "a Irmãos Lessa é piloto, não molde"; HANDOFF §2 [HIPÓTESE]; pedido da coordenação)_
- **RN-7** **Os números do mês** saem das viagens do contrato com **data** na competência (a data da viagem, mesmo que a viagem noturna termine no dia seguinte). As viagens excluídas (018b) ficam sempre de fora. _(fonte: 026, RN-3 e massa; 018b, RN-10; [HIPÓTESE] nos itens marcados)_
  - **Previstas:** viagens regulares não canceladas. Cancelada não conta como prevista nem como falha [HIPÓTESE; ver pergunta P-5].
  - **Realizadas:** regulares Concluídas.
  - **Não realizadas:** regulares Não realizadas.
  - **Extras:** viagens extras Concluídas.
  - **Atrasos acima da tolerância:** regulares Concluídas com atraso **maior** que a tolerância do contrato. Atraso igual à tolerância não conta. O atraso é o que a viagem tem gravado (018f). As extras não entram, como na pontualidade (026, RN-3) [HIPÓTESE].
  - **Sem confirmação:** viagens, regulares ou extras, com data já passada (antes de hoje) e status Programada ou Em andamento. Contam como previstas, mas não como realizadas nem como falhas.
  - **Km em linha:** a soma do km das viagens Concluídas, regulares e extras. O km de cada viagem é o km previsto da viagem; sem ele, o km por viagem da linha; sem os dois, 0, com o aviso da RN-12 [HIPÓTESE: o km real depende do hodômetro, que só vem com o app do motorista].
  - **Dias de operação:** quantidade de dias distintos com pelo menos uma viagem Concluída [HIPÓTESE].
- **RN-8** **Itens por forma de cobrança.** Os itens seguem os textos da massa e vêm nesta ordem: valor base, complemento do mínimo, extras, glosa de não realizada e glosa de atraso. Os valores ficam em reais, com centavos, e o total é a soma dos itens (026b, RN-6). Item com quantidade 0 não aparece. _(fonte: `medicoes` do `dados-ficticios.json`; HANDOFF §2 [HIPÓTESE])_

  | Forma | Valor base | Extras |
  |---|---|---|
  | Fixo mensal por veículo, valor único | "Valor mensal — 4 veículos × R$ 58.500,00" (quantidade de veículos contratados × valor) | "Viagens extras — 3 × R$ 890,00" |
  | Fixo mensal por veículo, valor por tipo | um item por tipo: "Valor mensal — 1 micro × R$ 13.800,00", "Valor mensal — 1 van × R$ 10.400,00" [HIPÓTESE no texto; a massa detalha por veículo e linha] | "Viagens extras — 1 × R$ 380,00" |
  | Por viagem | "Viagens realizadas — 207 × R$ 215,00" | "Viagens extras — 2 × R$ 215,00" |
  | Por km, com mínimo | "Km rodados em linha — 6.300 km × R$ 13,60" e, se o valor ficar abaixo do mínimo, "Complemento do mínimo mensal de R$ 80.000,00" com a diferença | não há item: o km das extras já entra no km em linha [HIPÓTESE; ver P-3] |

  - A medição de um contrato com início ou fim de vigência no meio do mês cobra o valor fixo inteiro e o mínimo inteiro [HIPÓTESE; ver P-2].
  - O total não tem piso [HIPÓTESE].
- **RN-9** **Glosa automática.**
  - **Viagem não realizada:** cada regular Não realizada vira uma falha do tipo "não realizada", com o motivo gravado na viagem e a glosa = "glosa por viagem não realizada" do contrato.
  - **Atraso:** cada atraso acima da tolerância (RN-7) vira uma falha do tipo "atraso", com os minutos, o motivo da viagem ("Sem motivo registrado" quando não houver) e a glosa = "glosa por atraso" do contrato.
  - **Contrato sem o valor da glosa** (vazio ou zero): a falha entra com glosa R$ 0,00, aparece como "sem glosa no contrato" (026) e não gera item de glosa.
  - **Itens de glosa:** "Glosa — 4 viagens não realizadas × R$ 650,00" e "Glosa — 7 atrasos acima da tolerância × R$ 150,00", negativos, cada um marcado com o tipo de falha (026b, RN-6). Assim, o abono da 026b funciona sem mudança.
  - **"Pode ser abonada":** toda falha com glosa maior que zero [HIPÓTESE: quem decide o abono é o financeiro, na conferência (026b, RN-4)].

  _(fonte: HANDOFF §6, regra 6 "gera glosa se o contrato prevê"; massa CT-2024-007 e CT-2025-002)_
- **RN-10** **Quantidade de veículos contratados.** O fixo mensal por veículo precisa saber quantos veículos o contrato tem, e a V18 não guarda isso. O contrato passa a ter a quantidade de veículos contratados: uma quantidade única quando o valor é único, ou uma por tipo (micro, van) quando o valor é por tipo.
  - **Decidido na revisão da trilha (14/10/2026):** a 014c cria esse parâmetro na V60, como linhas de veículos contratados (tipo, quantidade e valor mensal; 014c RN-18 e RN-27), e é ela quem o edita. Esta demanda só o lê e não cria colunas para isso na V64.
  - O seed dos contratos passa a ter 4 veículos no CT-2024-007 e 1 micro e 1 van no CT-2025-009, os números da massa.

  _(fonte: massa, "4 veículos × R$ 58.500,00" e os dois veículos da Atlas Log; [HIPÓTESE] de que a quantidade é do contrato, e não da escala padrão)_
- **RN-11** **Arredondamento.** Cada item é arredondado em centavos, com meia para cima, antes da soma. O km é somado com a casa decimal e arredondado para km inteiro só no texto do item e no "km em linha" [HIPÓTESE].

### Viagens sem confirmação e parâmetros faltando
- **RN-12** **Avisos no detalhe** (rascunho com origem "viagens"), em tom de atenção, acima dos números [HIPÓTESE nos textos]:
  - **viagens sem confirmação:** "12 viagens de outubro/2026 ainda sem confirmação (realizada ou não realizada). A medição muda quando forem confirmadas." e o link "Confirmar nas Viagens". O link abre Viagens › Já aconteceram (018a); se a 018f tiver um filtro de viagens a confirmar, o link usa esse filtro;
  - **parâmetro de cobrança faltando:** "O contrato CT-2025-014 não tem <parâmetro>. Complete o contrato e recalcule." e o link "Abrir contrato" (`/cadastros/clientes/<id>`). Os casos:
    - quantidade de veículos contratados vazia no fixo mensal;
    - valor mensal, valor por viagem ou valor por km vazio na forma do contrato;
    - valor da viagem extra vazio quando há extras fora do "por km";
    - viagem Concluída sem km (RN-7) num contrato por km.

    O item correspondente entra com R$ 0,00 e o texto "valor não definido no contrato", por exemplo "Viagens extras — 2 × valor não definido no contrato".

  Na lista, a medição com qualquer um desses avisos mostra, ao lado do status, "a confirmar: 12" ou "contrato incompleto" [HIPÓTESE no texto].
- **RN-13** **"Iniciar conferência" exige um mês fechado e confirmado.** Para uma medição com origem "viagens", a ação da 026b (Rascunho → Em conferência):
  1. **recalcula** a medição na mesma transação (RN-5), para entrar em conferência com os números de agora;
  2. **recusa** com 409, sem mudar nada, se:
     - o mês ainda não terminou: "A conferência de outubro/2026 começa em 01/11/2026.";
     - restam viagens sem confirmação: "Ainda há 12 viagens de outubro/2026 sem confirmação.";
     - falta parâmetro de cobrança: "O contrato não tem <parâmetro>. Complete o contrato e recalcule.".

  Na tela, o botão fica desabilitado com a mesma frase como dica. A medição "gravada" segue a 026b sem mudança. _(**decidido pela coordenação em 14/10/2026:** impedir, e não só avisar, porque uma medição enviada com número errado custa mais que confirmar as viagens; a 018f permite confirmar em lote no fim do dia)_
- **RN-14** **Depois da conferência, a medição não se recalcula.** Em conferência, enviada, aprovada, contestada ou faturada, a rotina e o botão não mexem nela. Uma viagem corrigida depois disso (018b, 018d, 018f) não muda a medição. O aviso de "medição já enviada" da 018b (RN-15) continua como está. A versão nova quando uma viagem muda depois do envio fica para a **026e** (Fora do escopo). _(**decidido pela coordenação em 14/10/2026**)_

### Histórico, auditoria, perfis e isolamento
- **RN-15** **Histórico e auditoria.** _(fonte: ADR-019, autor "Sistema" + tarefa; 026b, RN-12; [HIPÓTESE] na escolha de não registrar o recálculo automático)_
  - **Criação pela rotina:**
    - histórico da medição: "sistema — Medição gerada a partir das viagens do mês", o mesmo texto do seed da 026;
    - auditoria: entidade medição, operação criação, autor Sistema com a tarefa "Gerar medições do mês" e o total.
  - **Recálculo automático:** não gera linha no histórico nem na auditoria. O rascunho é um cálculo de trabalho, e cada viagem já tem o seu histórico (018b). A tela mostra "Calculada em…" (RN-5).
  - **"Recalcular agora" que mudou alguma coisa:**
    - histórico: "Patrícia Moura — recalculou a partir das viagens · total R$ 19.700,00 → R$ 20.200,00", ou "· total sem mudança" quando só os números mudaram;
    - auditoria: autor do usuário e os campos que mudaram, antes → depois (total e os números de viagens).
  - **"Recalcular agora" sem mudança:** nada é gravado, e a tela mostra o aviso "Nada mudou desde o último cálculo.".
  - Tudo é gravado na mesma transação: se um lado falhar, nada muda.
- **RN-16** **Mudança simultânea.** A rotina, o "Recalcular agora" e o "Iniciar conferência" travam a medição enquanto gravam. Se a rotina recalcula enquanto o usuário está na tela, as ações da 026b continuam valendo, porque a versão e o status não mudaram. Um clique duplo em "Recalcular agora" não grava dois eventos. _(fonte: 026b, RN-13)_
- **RN-17** **Perfis.** Ver a medição: como na 026 (RN-6). "Recalcular agora": `administrador`, `diretor` e `administrativo`. `trafego`, `manutencao`, `motorista` e `cliente` recebem 403, e nada muda. A rotina não depende de perfil. _(fonte: PROMPT-DESIGN §3, "Administrativo: medição, faturamento")_
- **RN-18** **Isolamento.** A rotina roda empresa por empresa, cada uma no seu contexto, com RLS. Uma medição só conta viagens e contratos da própria empresa. "Recalcular agora" com o id de uma medição de outra empresa responde 404. Toda coluna ou tabela nova tem `empresa_id`, RLS forçado e entra no `CatalogoRlsTest`. _(fonte: regras.md, Multiempresa; ADR-001)_
- **RN-19** **Reflexos**, por leitura e sem mudar outras demandas:
  - a lista de Medições mostra as competências novas no seletor (026). O mês aberto continua sendo o anterior;
  - o cartão do Início (026), a atenção do Financeiro (030a) e a Rentabilidade (028 e 030c) continuam lendo o que já leem. Com o seed, nenhum número deles muda (CA-12).

## Critérios de aceite
Dados criados no teste (empresa A, "Transportes Teste"), com relógio em **01/11/2026 03:00** e a rotina chamada pelo teste, salvo quando se diz outra coisa. Usuário: `patricia.moura@exemplo.com.br` (administrativo) com acesso à empresa do teste, ou um administrativo criado no teste.

Contratos do teste, todos vigentes em outubro e novembro de 2026:
- **C1 (fixo mensal):** 2 veículos × R$ 10.000,00, extra R$ 500,00, glosa por não realizada R$ 300,00, glosa por atraso R$ 100,00, tolerância de 10 min;
- **C2 (por viagem):** R$ 200,00 por viagem, extra R$ 200,00, sem glosas, tolerância de 15 min;
- **C3 (por km):** R$ 10,00 por km, mínimo de R$ 5.000,00, sem glosas, tolerância de 10 min. Linha com 30 km por viagem.

**Cálculo**
- **CA-1** (fixo mensal, com glosas) Dado o C1 com estas viagens em outubro/2026:
  - 42 regulares: 38 Concluídas (uma com atraso de 15 min, uma de 25 min e uma de exatos 10 min), 2 Não realizadas ("Motorista faltou sem aviso" e "Pneu furado"), 1 Cancelada e 1 excluída;
  - 1 extra Concluída;
  - 1 viagem de outro contrato.

  Quando a rotina roda, Então existe a medição do C1 de outubro/2026: Rascunho, versão 1, origem "viagens", com:
  - Previstas 40 · Realizadas 38 · Não realizadas 2 · Extras 1 · Atrasos 2 e pontualidade 94,7%;
  - os itens, nesta ordem: "Valor mensal — 2 veículos × R$ 10.000,00" R$ 20.000,00; "Viagens extras — 1 × R$ 500,00" R$ 500,00; "Glosa — 2 viagens não realizadas × R$ 300,00" − R$ 600,00; "Glosa — 2 atrasos acima da tolerância × R$ 100,00" − R$ 200,00;
  - Total a faturar R$ 19.700,00;
  - 4 viagens com falha, cada uma ligada à sua viagem, todas com "pode ser abonada". O atraso de 10 min não aparece.
- **CA-2** (por viagem, sem glosa no contrato) Dado o C2 com 20 regulares em outubro (19 Concluídas, uma com atraso de 20 min, e 1 Não realizada) e 2 extras Concluídas, Quando a rotina roda, Então:
  - os itens são "Viagens realizadas — 19 × R$ 200,00" R$ 3.800,00 e "Viagens extras — 2 × R$ 200,00" R$ 400,00, e o total é R$ 4.200,00;
  - as 2 falhas aparecem com "sem glosa no contrato", sem "pode ser abonada";
  - não há item de glosa.
- **CA-3** (por km com mínimo e recálculo) Dado o C3 com 10 regulares Concluídas em outubro (uma sem km previsto, que usa os 30 km da linha) e 1 extra Concluída de 20 km, Quando a rotina roda, Então:
  - "Km em linha" mostra 320 km;
  - os itens são "Km rodados em linha — 320 km × R$ 10,00" R$ 3.200,00 e "Complemento do mínimo mensal de R$ 5.000,00" R$ 1.800,00;
  - o total é R$ 5.000,00.

  Quando mais 10 regulares Concluídas de outubro são gravadas e a administrativa clica em "Recalcular agora", Então, sem recarregar a página:
  - o item passa a "Km rodados em linha — 620 km × R$ 10,00" R$ 6.200,00, sem complemento, e o total a R$ 6.200,00;
  - a versão continua 1;
  - o Histórico mostra no topo "Patrícia Moura — recalculou a partir das viagens · total R$ 5.000,00 → R$ 6.200,00".
- **CA-4** (cálculo isolado, teste de unidade sem banco) Dado o cálculo com os parâmetros dos 5 contratos da massa e os números de setembro da massa (por exemplo, CT-2024-007: 4 veículos, 3 extras, 4 não realizadas, 7 atrasos; CT-2023-011: 6.300 km), Então os itens e os totais batem com a massa: R$ 233.020,00 · R$ 44.935,00 · R$ 85.680,00 · R$ 24.580,00 · R$ 22.320,00. Dado o CT-2023-011 com 5.000 km, Então entra o complemento de R$ 12.000,00 e o total é R$ 80.000,00. Dado um contrato com uma forma que o cálculo não conhece, Então a rotina não cria itens para ele, registra o erro no log e segue com os outros contratos.

**Rotina, parcial e convivência com o seed**
- **CA-5** (quando nasce) Dado os contratos do teste, mais um com vigência a partir de 15/11/2026 e outro encerrado em 30/09/2026, Quando a rotina roda em 01/11/2026 às 03:00, Então:
  - C1, C2 e C3 têm medição de outubro/2026 (sem selo "Parcial") e de novembro/2026 ("Parcial · mês em andamento", sem viagens contadas);
  - o contrato que começa em 15/11 só tem a de novembro;
  - o encerrado não tem nenhuma;
  - o histórico de cada medição nova tem "sistema — Medição gerada a partir das viagens do mês";
  - a auditoria tem uma linha de criação por medição, com autor Sistema e a tarefa "Gerar medições do mês".

  Quando a rotina roda de novo no mesmo dia, sem viagem nova, Então nenhuma medição nova é criada, e nem o histórico nem a auditoria ganham linha.
- **CA-6** (parcial no mês em andamento) Dado o relógio em 20/10/2026, o C1 com viagens de 01/10 a 19/10 e uma viagem de hoje Concluída, Quando a rotina roda, Então a medição de outubro/2026 é "Parcial · mês em andamento" e conta só as viagens até 19/10. No detalhe, "Iniciar conferência" fica desabilitado com a dica "A conferência de outubro/2026 começa em 01/11/2026.", e a API responde 409 com o mesmo texto.
- **CA-7** (seed continua valendo) Dado o seed local da IML com D = 06/10/2026, Quando o backend sobe (a rotina roda), Então:
  - as 5 medições de setembro/2026 continuam com origem "gravada" e com os mesmos valores, itens, falhas, status, versão e histórico da 026. A CT-2026-001 continua Rascunho com R$ 22.320,00, sem "Recalcular agora", e a API de recálculo responde 409 "Esta medição tem os valores gravados e não é recalculada.";
  - existem 5 medições de outubro/2026, origem "viagens", "Parcial · mês em andamento", calculadas com as viagens do seed de 01/10 a 05/10. O CT-2024-007 tem o item "Valor mensal — 4 veículos × R$ 58.500,00", e o CT-2025-009 tem um item para 1 micro e outro para 1 van;
  - a lista de Medições abre em Setembro/2026 com as 5 linhas e o total da 026 (R$ 410.535,00), e o seletor oferece também Outubro/2026.

**Conferência e recálculo**
- **CA-8** (viagem sem confirmação impede a conferência) Dado o C1 do CA-1 e mais uma regular de 31/10/2026 ainda Programada, Quando a rotina roda em 01/11, Então:
  - Previstas mostra 41 e Realizadas 38;
  - o detalhe mostra "1 viagem de outubro/2026 ainda sem confirmação (realizada ou não realizada). A medição muda quando for confirmada." com o link "Confirmar nas Viagens";
  - a lista mostra "a confirmar: 1" ao lado de "Rascunho";
  - "Iniciar conferência" está desabilitado, e a API responde 409 "Ainda há 1 viagem de outubro/2026 sem confirmação.", sem mudar status, versão, histórico ou auditoria.

  Quando a viagem é marcada como Concluída (018f, ou direto no teste) e a administrativa clica em "Iniciar conferência", Então a medição é recalculada na mesma ação (Realizadas 39, total igual, R$ 19.700,00), o aviso some, e o status passa a "Em conferência", com o histórico da 026b.
- **CA-9** (contrato incompleto) Dado um contrato de fixo mensal sem a quantidade de veículos e com 2 extras Concluídas sem valor de extra, Quando a rotina roda, Então:
  - a medição tem os itens "Valor mensal — quantidade de veículos não definida no contrato" e "Viagens extras — 2 × valor não definido no contrato", ambos R$ 0,00;
  - o detalhe mostra o aviso de parâmetro faltando com "Abrir contrato", e a lista mostra "contrato incompleto";
  - "Iniciar conferência" responde 409 "O contrato não tem a quantidade de veículos contratados. Complete o contrato e recalcule.".

  Quando o contrato ganha a quantidade 2 e o valor da extra de R$ 500,00 e a administrativa clica em "Recalcular agora", Então os itens passam a valer R$ 20.000,00 e R$ 1.000,00, e o aviso some.
- **CA-10** (não recalcula depois da conferência; abono funciona) Dado a medição do C1 do CA-1 levada a "Em conferência", Quando uma viagem Concluída de outubro é marcada como Não realizada e a rotina roda de novo, Então a medição continua com Realizadas 38, os mesmos itens e o total R$ 19.700,00, e o "Recalcular agora" não aparece (API: 409). Quando a administrativa abona a falha de atraso de 25 min com justificativa (026b), Então o item passa a "Glosa — 1 atraso acima da tolerância × R$ 100,00 · 1 abonado" − R$ 100,00, o total a R$ 19.800,00 e a versão a 2.
- **CA-11** ("Recalcular agora" sem mudança e estados, teste de componente)
  - Clicar em "Recalcular agora" numa medição em que nada mudou mostra "Nada mudou desde o último cálculo." e não grava histórico nem auditoria (teste de API).
  - Durante a chamada, o botão fica desabilitado com "Recalculando…", e um segundo clique não faz nova chamada.
  - Se a API falha ou a conexão cai, aparece "Não foi possível recalcular. Tente de novo.", e a tela mantém os números anteriores.
  - Se a resposta é 409, aparece a mensagem da API com "Abrir de novo", como na 026b.

**Reflexos, perfis, isolamento e auditoria**
- **CA-12** (reflexos com o seed) Dado o seed local depois do CA-7, Então:
  - o cartão "Setembro" do Início continua com "R$ 410.535,00 valor medido" e "Só 1 de 5 medições foi faturada";
  - a atenção do Financeiro (030a) continua com "2 medições de setembro ainda não foram enviadas";
  - a Rentabilidade continua em Setembro/2026 com os valores da 028/030c.
- **CA-13** (perfis) Dado `marcela.bastos@exemplo.com.br` (administradora) e `diretor.lessa@exemplo.com.br`, Então conseguem usar "Recalcular agora" (teste de API com dados do teste). Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam o recálculo, Então recebem 403, e nada muda.
- **CA-14** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um contrato e viagens de outubro, e uma viagem de A com a mesma data e o mesmo nº de uma de B, Quando a rotina roda, Então:
  - a medição de A conta só as viagens de A, e a de B só as de B;
  - se a rotina falha em A (erro forçado no teste), B ganha a medição dela mesmo assim, e A não fica com medição pela metade;
  - um usuário de B que chama o recálculo ou o detalhe com o id da medição de A recebe 404, e a medição de A não muda;
  - nenhuma linha de histórico ou auditoria de A aparece em B;
  - `CatalogoRlsTest` cobre qualquer tabela nova.
- **CA-15** (auditoria e transação) Dado o "Recalcular agora" do CA-3, Então a auditoria tem uma linha da medição com autor Patrícia Moura e as alterações valor total 5000,00 → 6200,00 e realizadas 10 → 20. Dado que a gravação do histórico falha no recálculo (teste que força o erro), Então itens, falhas e total continuam os de antes.

## Dados de teste
| Registro | Uso |
|---|---|
| Contratos C1, C2 e C3, as viagens de outubro e novembro de 2026, o contrato que começa em 15/11/2026, o encerrado em 30/09/2026 e o contrato incompleto, todos criados no teste (empresa A) | CA-1 a CA-3, CA-5, CA-6, CA-8 a CA-11, CA-15 |
| Empresas A e B, criadas no teste, com viagens do mesmo dia e nº | CA-14 |
| Contratos da massa (`contratos` do `docs/design/dados-ficticios.json`: CT-2024-007, CT-2025-002, CT-2023-011, CT-2025-009, CT-2026-001) e os números de setembro de `medicoes` | CA-4 (teste de unidade) |
| As 5 medições de setembro/2026 do seed (`MED-CT-…-2026-09`), com a CT-2026-001 em Rascunho | CA-7, CA-12 |
| Viagens do seed de 01/10 a 05/10 (018c), para as medições parciais de outubro | CA-7 |
| Cartão "Setembro" (026), atenção do Financeiro (030a) e Rentabilidade (028/030c) | CA-12 |
| Usuários `patricia.moura`, `diretor.lessa`, `marcela.bastos`, `julio.ramos`, `edson.pires` e `renata.duarte` (@exemplo.com.br), e um motorista criado no teste | CA-3, CA-13 |

## Fora do escopo
- **026e (proposta):** versão nova quando uma viagem muda depois do envio (A10, "alterar uma viagem depois de Enviada exige confirmação e gera uma nova versão"), recálculo em conferência e o aviso "gera a versão N" da coluna Próximo passo.
- Converter as medições do seed em medições geradas, ou recalcular a CT-2026-001 do seed.
- Gerar medição de meses antes do mês anterior (por exemplo, um contrato cadastrado hoje com vigência desde janeiro).
- Proporcional ao período (pro rata) de contrato que começa ou termina no meio do mês, reajuste do contrato no meio da competência e feriados.
- Editar os parâmetros de cobrança e a quantidade de veículos contratados (014c), gerar as viagens (018e) e confirmar as viagens (018f).
- Criar falha ou item manualmente, editar itens, excluir medição gerada.
- Gerar o arquivo PDF, enviar de verdade e o portal do cliente (026b e 026c, Fora do escopo).
- Lançar a conta a receber da medição faturada (026c e 027b).
- Custos e premissas da Rentabilidade para as competências novas (028 e 030c).
- Glosa por outro motivo que não seja viagem não realizada e atraso (por exemplo, veículo fora da exigência do contrato).

## Perguntas em aberto
- [x] (bloqueante? não) Quando a medição nasce: rotina no dia 1 ou ao abrir a tela? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** rotina diária às 03:00 e na subida do backend, com o mês anterior e o mês em andamento (RN-1 e RN-2).
- [x] (bloqueante? não) Viagem sem confirmação impede a conferência ou só avisa? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** impede (RN-13), com o aviso e o link para confirmar.
- [x] (bloqueante? não) O recálculo automático do rascunho vai para o histórico? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não; só a criação e o "Recalcular agora" que muda algo (RN-15).
- [x] (bloqueante? não) Versão nova quando uma viagem muda depois do envio entra agora? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não; fica para a 026e (RN-14).
- [ ] **P-1** (bloqueante? não) Como o senhor cobra cada cliente hoje? Um valor fixo por mês para cada ônibus, um valor por viagem feita, um valor por quilômetro com um mínimo por mês, ou de outro jeito? Algum cliente mistura dois desses? — quem responde: diretor do cliente-piloto. Enquanto não responder, valem as três formas da massa (RN-6, RN-8). Uma forma nova entra como uma regra de cálculo a mais.
- [ ] **P-2** (bloqueante? não) Quando um contrato começa ou termina no meio do mês, o senhor cobra o mês inteiro ou só os dias em que rodou? — quem responde: diretor do cliente-piloto. Hoje: o mês inteiro (RN-8).
- [ ] **P-3** (bloqueante? não) No cliente que paga por quilômetro, a viagem extra entra na conta dos quilômetros ou é cobrada à parte? — quem responde: diretor do cliente-piloto. Hoje: entra nos quilômetros (RN-8).
- [ ] **P-4** (bloqueante? não) O quilômetro cobrado é o da rota combinada ou o que o hodômetro marcou? — quem responde: diretor do cliente-piloto. Hoje: o da rota (RN-7).
- [ ] **P-5** (bloqueante? não) Quando o cliente cancela uma viagem, o senhor cobra essa viagem? E o desconto por atraso vale também para viagem extra? — quem responde: diretor do cliente-piloto. Hoje: a cancelada não é cobrada nem descontada, e a extra atrasada não tem desconto (RN-7).

## Notas do analista
- **Tamanho:** ~3 dias, no limite. O que pesa:
  - o cálculo com as três formas e os testes de unidade (~1 dia);
  - a rotina, o recálculo e o "Iniciar conferência" com as recusas (~1 dia);
  - a tela (avisos, selo, botão) e os testes de API de perfil, isolamento e auditoria (~1 dia).
- **Corte, se apertar, nesta ordem:**
  1. A medição parcial do mês em andamento (RN-2): a rotina passa a gerar só o mês anterior. Custo: com o seed, nada é gerado até 01/11, e a demonstração depende de dados do teste.
  2. A forma "por km com mínimo": o contrato por km ganha a medição com o aviso "forma de cobrança ainda não calculada pelo Movia", R$ 0,00, e a conferência bloqueada. Volta como demanda curta.

  **A forma mínima do MVP** é o fixo mensal por veículo mais o por viagem, que cobrem 4 dos 5 contratos da massa e o maior valor (Pedra Alta).
- **Dependências.**
  - A 026c precisa estar na main, porque o fluxo depois do rascunho é o dela.
  - A 018f dá sentido ao "sem confirmação", mas o cálculo funciona com as viagens do seed e com as dos testes, então o dev pode começar antes. O CA-8 marca a viagem direto no teste se a 018f não estiver pronta.
  - A 014c entra antes, porque cria a quantidade de veículos contratados e os parâmetros de cobrança que o cálculo lê (RN-10). Os contratos dos testes podem ser criados direto no banco, sem a tela dela.
  - A 018e não bloqueia: as viagens dos testes são criadas direto no banco.
- **Rotina no código.** Já existe um executor de tarefa por empresa, com o autor "Sistema" + tarefa no histórico (ADR-019, RN-7). A 018e também terá uma rotina diária: vale alinhar o horário e a configuração entre as duas.
- **Testes com seed.** Com a rotina rodando na subida, a IML passa a ter medições de outubro. Os testes da 026 a 026c que contam medições da IML sem filtrar a competência precisam filtrar setembro, ou a rotina não roda na subida no perfil de teste e é chamada pelo teste. Escolha do dev, registrada.
- **`docs/polimento.md`.**
  - A frase "a medição nasce sozinha das viagens do mês" passa a ser verdade para as medições geradas: a origem da linha muda para "026d". A frase entra na legenda do ciclo quando a tela tiver a legenda.
  - O aviso "alterar uma viagem depois de enviada gera a versão N" muda para "026e".
- **Rentabilidade.** Quando a primeira competência gerada fechar, a receita dela existe, mas os custos estimados não (028 e 030c). A 030c usa "o último mês com custos", então não quebra. A estimativa de custo para os meses novos é outra demanda.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/026d-medicao-gerada-pelas-viagens-do-mes`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/026d-medicao-gerada-pelas-viagens-do-mes.md`.
