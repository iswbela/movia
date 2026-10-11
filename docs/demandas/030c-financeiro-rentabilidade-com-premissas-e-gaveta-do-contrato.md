---
id: 030c
titulo: Ver se os contratos parecem rentáveis, simular as premissas de custo e abrir a gaveta do contrato
status: em_revisao
prioridade: MVP
depende_de: [030a, 028, 026]
telas: ["Financeiro.dc.html, seção \"Os contratos parecem rentáveis?\" (#fin-rent) com Premissas", "Financeiro.dc.html, gaveta do contrato (dw.isCtr)", "Financeiro.dc.html, item de atenção \"… parece dar prejuízo\""]
perfis: [administrador, diretor, administrativo]
migracao: V52
criada_em: 2026-10-10
---

# 030c — Rentabilidade com premissas e a gaveta do contrato

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 030a deixou "Os contratos parecem rentáveis?" como "Em breve", com um link para a tela antiga da 028. No design, a seção mostra, por contrato, a receita real (medição) contra o custo **estimado**, com uma leitura em palavras ("parece rentável", "margem apertada", "parece dar prejuízo") e as **premissas** que geram a estimativa, que o diretor pode mudar para ver o efeito. Clicar num contrato abre a gaveta com a cobrança, a operação do mês, a conta "Quanto deixa em setembro", as notas e as viagens com desconto ou atraso.

Hoje a 028 guarda os 4 custos de cada contrato, os motoristas alocados e o km total, mas **não** guarda a frota de cada contrato por tipo (quantos ônibus, micros e vans e quantos km cada tipo rodou) nem as premissas de setembro (preço do diesel, consumo, custo do motorista…). Sem isso, a tela não consegue refazer a conta quando uma premissa muda.

## Objetivo
O diretor vê, para o último mês medido, se cada contrato parece dar lucro, muda uma premissa (por exemplo, o custo do motorista) e vê a estimativa mudar na hora, sem gravar nada, e abre um contrato para entender de onde vem o número.

## Histórias
- Como diretor, quero ver em palavras se cada contrato parece rentável, para saber onde olhar primeiro.
- Como diretor, quero mudar o custo do motorista ou o preço do diesel e ver as margens mudarem, para testar "e se" antes de renegociar.
- Como diretor, quero abrir um contrato e ver a conta do custo, a operação do mês e as falhas, para conversar com o cliente com números.

## Regras de negócio
- **RN-1** **Dados novos (migração):** _(fonte: design, `CTR.fleet`, `CTR.mot` e `P0`; massa `rentabilidade`; 028)_
  - **Frota estimada de cada contrato na competência**, por tipo de veículo (ônibus, micro, van): quantidade e km. Seed: CT-2024-007 4 ônibus, 36.219 km · CT-2025-002 2 micros, 4.619 km · CT-2023-011 3 ônibus, 8.190 km · CT-2025-009 1 micro, 967 km, e 1 van, 967 km · CT-2026-001 1 van, 1.612 km. A soma dos km bate com o `km_estimado` da 028.
  - **Premissas de referência da competência**, por empresa: diesel R$ 6,19/L; consumo ônibus 2,6, micro 4,2 e van 7,5 km/L; motorista R$ 5.300/mês; manutenção ônibus R$ 0,58, micro R$ 0,45 e van R$ 0,38 por km; seguro e desgaste ônibus R$ 7.800, micro R$ 4.900 e van R$ 3.300 por veículo/mês.
  - Tudo com `empresa_id`, RLS forçado, índice começando por `empresa_id`, e no `CatalogoRlsTest`. Estrutura (tabelas novas ou colunas): escolha do dev. O seed é o da 028 (`scripts/gerar_seed_rentabilidade.py`), na competência do mês anterior a D.
- **RN-2** **Competência:** o último mês com custos. Subtítulo: "Setembro/2026, o único mês medido. A receita é real (medição); os custos são estimados a partir das premissas. Não é resultado contábil." Com mais de um mês com custos: "o último mês medido" [HIPÓTESE]. Sem competência com custos: "Nenhum custo estimado ainda." [HIPÓTESE], sem tabela nem premissas. _(fonte: design)_
- **RN-3** **Conta da estimativa.** Para cada contrato e cada custo, a base com as premissas P é: _(fonte: design, `comp` e `estimate`)_
  - diesel = Σ por tipo (km ÷ consumo do tipo) × preço do litro;
  - motoristas = motoristas alocados × custo por motorista;
  - manutenção = Σ por tipo km × custo por km do tipo;
  - seguro e desgaste = Σ por tipo quantidade × valor por veículo do tipo.

  **Custo estimado** = custo gravado (028) × base com as premissas da tela ÷ base com as premissas de referência. Com as premissas de referência, o custo é exatamente o gravado. Custo total = soma dos 4; resultado = receita − custo total; margem = resultado ÷ receita. A receita é o valor da medição (028, RN-2).
- **RN-4** **Leitura** _(fonte: design, `verdict`; o limite de 10% é [HIPÓTESE] do design)_:
  - margem ≥ 10%: "parece rentável" (verde);
  - de 0% a 10%: "margem apertada" (cinza);
  - negativa: "parece dar prejuízo" (laranja).
- **RN-5** **Tabela** "Rentabilidade por contrato", com o selo roxo "estimado" no título e a legenda "R$ 233.020 dado real · ≈ R$ 212.637 estimativa" (receita e custo da primeira linha). _(fonte: design, `rent`, `rentTot`)_
  - Colunas: Contrato (cliente em negrito, com o nome da 030a, RN-4; embaixo, "CT-2024-007 · fixo por veículo") · Receita · Custo · Resultado · Margem (barra a partir do meio, até ±20%, e o número) · Leitura.
  - Os números estimados levam "≈", ficam em roxo (#5b3fa0) com o sublinhado pontilhado do design. A receita fica em preto, sem "≈". Reais sem centavos; margem com uma casa e "−" para negativo.
  - Modelo de cobrança: "fixo por veículo", "por viagem", "por km".
  - Ordem: da maior receita para a menor [HIPÓTESE; o design segue a ordem da massa].
  - Última linha "Todos os contratos" · "faturado em setembro", com as somas e a margem total. Com premissas mudadas, a coluna Leitura dessa linha mostra "com as premissas de setembro: ≈ 7,4%".
  - Clicar numa linha abre a gaveta do contrato.
- **RN-6** **Premissas.** Painel ao lado da tabela, **aberto ao entrar**. O botão do título alterna entre "Esconder premissas" (roxo) e "Premissas". _(fonte: design, `premGroups`)_
  - Título "Premissas" · "mude e veja a estimativa mudar".
  - 5 grupos, com os textos do design:
    - Diesel ("Combustível = km do mês ÷ consumo × preço do litro"): Preço do litro R$/L;
    - Consumo ("km por litro, por tipo de veículo"): Ônibus, Micro, Van km/L;
    - Motoristas ("Custo mensal de cada motorista alocado (salário + encargos)"): Por motorista R$/mês;
    - Manutenção ("Por km rodado"): Ônibus, Micro, Van R$/km;
    - Seguro e desgaste ("Por veículo, por mês"): Ônibus, Micro, Van R$.
  - Os campos vêm com as premissas de referência, em pt-BR ("6,19", "5.300", "0,58").
  - Aceitam "6,5", "6.5", "5.300" e "5300".
  - Valor vazio, zero, negativo ou que não é número: borda vermelha, e aquele campo usa o valor de referência na conta.
  - Valor diferente da referência: borda roxa.
  - A estimativa muda **ao mudar o campo**, sem botão de aplicar.
  - Nota embaixo: "Valores deduzidos dos custos estimados de setembro. As regras de rateio ainda precisam ser confirmadas."
  - Com alguma premissa mudada: "Voltar às premissas de setembro", que volta todos os campos.
- **RN-7** **Simulação, não gravação.** As premissas mudadas valem só na tela: nada é gravado, nada vai para outra pessoa, e recarregar a página volta às de referência. Não há auditoria. _(fonte: decisão desta demanda, P-1)_
- **RN-8** **Item de atenção do prejuízo** (o último da lista, ponto cinza, selo roxo "estimativa"): um por contrato com margem estimada negativa, com as premissas da tela. _(fonte: design, `attn`; texto gerado [HIPÓTESE])_
  - "Hospital Vida Plena parece dar prejuízo" · "Recebeu R$ 22.320 em setembro; o custo estimado é ≈ R$ 26.443 (4 motoristas para 1 van)" · "≈ −R$ 4.123" · "margem ≈ −18,5%" (roxo) · "Ver o contrato", que abre a gaveta do contrato.
  - A frota sai da RN-1: "1 van", "4 ônibus", "1 micro e 1 van".
- **RN-9** **Gaveta do contrato.** Painel à direita (até 600 px), sobre um fundo escuro. Fecha com "×", Esc ou clique fora. _(fonte: design, gaveta `dw.isCtr`)_
  - **Cabeçalho:**
    - selo "Contrato" e o nome completo do cliente;
    - embaixo, "CT-2026-001 · <objeto do contrato>";
    - o valor "R$ 22.320 em setembro" e o selo da leitura com "(estimativa)": "parece dar prejuízo (estimativa)".
  - **Fatos** (duas colunas):
    - Como cobra (RN-10);
    - Vigência ("01/02/2026 a 31/01/2027");
    - Reajuste ("IPCA em 01/02 (próximo: 01/02/2027)");
    - Contato ("Enf. Cláudia Reis, Gestão de Pessoas").
  - **Operação de setembro:**
    - o status da medição em minúsculas: "medição · rascunho", "medição · faturada · NF 1.284";
    - o link "Abrir medição →" para `/financeiro/medicoes/:id`;
    - 6 quadros: Previstas · Realizadas · Não realizadas (laranja se maior que 0) · Extras · No horário · Km em linha.
  - **Quanto deixa em setembro** (selo "estimativa"):
    - "Recebe (medição, real)";
    - os 4 custos com a conta embaixo, em roxo com "≈":
      - Diesel: "1.612 km ÷ 7,5 km/L × R$ 6,19";
      - Motoristas: "4 alocados × R$ 5.300";
      - Manutenção: "1.612 km de van × custo por km";
      - Seguro e desgaste: "1 van × valor por veículo";
    - "Deixa" "≈ −R$ 4.123 (−18,5%)".

    Tudo segue as premissas da tela.
  - **Notas fiscais do cliente:** as contas a receber do cliente, com a descrição, "vence dd/mm/aaaa", o status da 030a (RN-13) e o valor. Nesta demanda, não são clicáveis: a 030d liga cada uma à gaveta da conta.
  - **Viagens que geraram desconto ou atraso** ("só o que foi registrado"): as falhas da medição (026), da mais antiga à mais nova.
    - Linha recolhida: "02/09" · "V-20260902-028" e "Linha 103 · turno A · volta" · "não realizada" (escuro) ou "atraso 39 min" (laranja) · ▸.
    - Clicar abre (▾) os fatos:
      - Linha ("103 · <nome da linha>");
      - Turno e sentido ("Turno A, volta");
      - O que houve ("Viagem não realizada" / "Atraso de 39 min");
      - Motivo registrado;
      - Desconto na medição ("R$ 650", ou "sem desconto neste contrato" com glosa zero).
    - Embaixo: "Horários, ônibus, motorista e km desta viagem estão no registro completo, na página Viagens.", com "página Viagens" como link para `/viagens/:id` [o link é acréscimo do produto].
    - Uma aberta por vez.
    - Sem falha: "Nenhuma falha em setembro: 84 de 84 viagens, 100,0% no horário.".
  - **Com o rastreador (fase 2)** · "ainda não disponível": o bloco listrado do design, com os 4 itens e "Nenhum desses dados existe hoje no sistema.".
- **RN-10** **"Como cobra"**, montado a partir da cobrança do contrato (014a), em reais sem centavos, salvo valor com centavos: _(fonte: design, `cob`; regra de montagem [HIPÓTESE])_
  - fixo por veículo, valor único: "4 ônibus × R$ 58.500/mês · extra R$ 890 · desconto de R$ 650 por viagem não realizada e R$ 150 por atraso acima de 10 min". A quantidade e o tipo vêm da RN-1; a tolerância, do contrato. Sem glosa, o trecho do desconto some;
  - fixo por veículo, valor por tipo: "Micro R$ 13.800 + van R$ 10.400 por mês · extra R$ 380";
  - por viagem: "R$ 215 por viagem (extra também R$ 215)", ou "R$ 215 por viagem · extra R$ 250" quando o extra é diferente;
  - por km: "R$ 13,60 por km em linha · mínimo de R$ 80.000/mês".
- **RN-11** **A tela antiga de Rentabilidade sai:** `/financeiro/rentabilidade` redireciona para `/financeiro`, rolando até a seção. A tela antiga e os testes dela saem, e o link "Ver a rentabilidade de setembro →" da 030a também. O destino da API da 028 fica com o dev. _(fonte: 030a, P-1)_
- **RN-12** **Cores e fonte** (ADR-011): o roxo da estimativa (#5b3fa0, fundo #f1ecfa, painel #f9f8fc com borda #ebe5f6), o verde, o cinza e o laranja das leituras, como no design; Poppins.
- **RN-13** **Perfis e isolamento:** os da 030a (RN-17). O contrato, a medição, os custos, a frota e as premissas vêm sempre da empresa da sessão (RLS); contrato de outra empresa responde 404.

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026, diretor, salvo indicação.

- **CA-1** (tabela) Então a seção mostra "Os contratos parecem rentáveis?", o selo "estimado", "Esconder premissas", o subtítulo da RN-2, a legenda "R$ 233.020 dado real · ≈ R$ 212.637 estimativa" e, nesta ordem:

  | Contrato | Receita | Custo | Resultado | Margem | Leitura |
  |---|---|---|---|---|---|
  | Mineração Pedra Alta · CT-2024-007 · fixo por veículo | R$ 233.020 | ≈ R$ 212.637 | ≈ +R$ 20.383 | ≈ 8,7% | margem apertada |
  | Metalúrgica Ferrovale · CT-2023-011 · por km | R$ 85.680 | ≈ R$ 79.449 | ≈ +R$ 6.231 | ≈ 7,3% | margem apertada |
  | Laticínios Vertente · CT-2025-002 · por viagem | R$ 44.935 | ≈ R$ 39.886 | ≈ +R$ 5.049 | ≈ 11,2% | parece rentável |
  | Atlas Log · CT-2025-009 · fixo por veículo | R$ 24.580 | ≈ R$ 21.827 | ≈ +R$ 2.753 | ≈ 11,2% | parece rentável |
  | Hospital Vida Plena · CT-2026-001 · por viagem | R$ 22.320 | ≈ R$ 26.443 | ≈ −R$ 4.123 | ≈ −18,5% | parece dar prejuízo |
  | Todos os contratos · faturado em setembro | R$ 410.535 | ≈ R$ 380.241 | ≈ +R$ 30.294 | ≈ 7,4% | |

- **CA-2** (premissas) Então o painel "Premissas" mostra os 5 grupos e os 11 campos com os valores da RN-1 ("6,19", "2,6", "4,2", "7,5", "5.300", "0,58", "0,45", "0,38", "7.800", "4.900", "3.300") e não mostra "Voltar às premissas de setembro". Quando muda "Por motorista" para "6.000", Então, sem outro clique:
  - o campo fica com a borda roxa;
  - Pedra Alta ≈ R$ 222.437, ≈ +R$ 10.583, ≈ 4,5%;
  - Ferrovale ≈ R$ 83.649, ≈ +R$ 2.031, ≈ 2,4%;
  - Vertente ≈ R$ 42.686, ≈ +R$ 2.249, ≈ 5,0%, "margem apertada";
  - Atlas Log ≈ R$ 23.227, ≈ +R$ 1.353, ≈ 5,5%, "margem apertada";
  - Vida Plena ≈ R$ 29.243, ≈ −R$ 6.923, ≈ −31,0%;
  - o total ≈ R$ 401.241, ≈ +R$ 9.294, ≈ 2,3% e "com as premissas de setembro: ≈ 7,4%";
  - aparece "Voltar às premissas de setembro".

  Quando clica nele, Então tudo volta ao CA-1. Quando recarrega a página com a premissa mudada, Então tudo volta ao CA-1.
- **CA-3** (valor inválido) Quando escreve "abc", "0" ou deixa vazio o "Preço do litro", Então o campo fica com a borda vermelha, e os números continuam os do CA-1. "Esconder premissas" fecha o painel, e o botão passa a "Premissas".
- **CA-4** (nada gravado) Dado o CA-2, Então nenhuma chamada grava, a auditoria não tem linha nova, e outra pessoa que abre o Financeiro vê as premissas de referência.
- **CA-5** (item de atenção) Então o selo da atenção sobe 1 (5 com a 030b; 4 sem ela) e o último item "Hospital Vida Plena parece dar prejuízo", com o selo "estimativa", o contexto da RN-8, "≈ −R$ 4.123" e "margem ≈ −18,5%". Com "Por motorista" em 6.000, Então o item mostra "≈ R$ 29.243", "≈ −R$ 6.923" e "margem ≈ −31,0%". Quando clica em "Ver o contrato", Então abre a gaveta do CT-2026-001.
- **CA-6** (gaveta do Hospital Vida Plena) Quando clica na linha do CT-2026-001, Então a gaveta mostra:
  - "Contrato", "Hospital Vida Plena", "CT-2026-001 · Transporte de plantonistas — 12x36, todos os dias", "R$ 22.320 em setembro", "parece dar prejuízo (estimativa)";
  - Como cobra "R$ 180 por viagem (extra também R$ 180)", Vigência "01/02/2026 a 31/01/2027", Reajuste "IPCA em 01/02 (próximo: 01/02/2027)", Contato "Enf. Cláudia Reis, Gestão de Pessoas";
  - "medição · rascunho", "Abrir medição →" e 120 · 120 · 0 · 4 · 99,2% · 1.240;
  - Quanto deixa: R$ 22.320; Diesel "1.612 km ÷ 7,5 km/L × R$ 6,19" ≈ R$ 1.330; Motoristas "4 alocados × R$ 5.300" ≈ R$ 21.200; Manutenção "1.612 km de van × custo por km" ≈ R$ 613; Seguro e desgaste "1 van × valor por veículo" ≈ R$ 3.300; Deixa "≈ −R$ 4.123 (−18,5%)";
  - Notas: "NF 1.283 — medição ago/2026", "vence 12/10/2026", "Vence em 6 dias", "R$ 22.680";
  - 1 viagem: "19/09", "V-20260919-025", "Linha 501 · turno Noturno · ida", "atraso 35 min". Aberta: "Turno Noturno, ida", "Atraso de 35 min", "Trânsito intenso", "sem desconto neste contrato";
  - o bloco "Com o rastreador (fase 2)".

  Esc fecha a gaveta.
- **CA-7** (gaveta da Pedra Alta e da Atlas Log) Quando abre o CT-2024-007, Então:
  - "Como cobra" é exatamente "4 ônibus × R$ 58.500/mês · extra R$ 890 · desconto de R$ 650 por viagem não realizada e R$ 150 por atraso acima de 10 min";
  - a operação é "medição · em conferência", 720 · 716 · 4 (laranja) · 3 · 99,0% · 27.861;
  - o diesel é "36.219 km ÷ 2,6 km/L × R$ 6,19" ≈ R$ 86.230, e "Deixa" é "≈ +R$ 20.383 (8,7%)";
  - há 11 viagens, de 02/09 a 30/09. A de 30/09 aberta mostra "R$ 150" de desconto e o link para `/viagens/<id>`. "Abrir medição →" abre o detalhe da medição dele.

  Quando abre o CT-2025-009, Então:
  - "Como cobra" é "Micro R$ 13.800 + van R$ 10.400 por mês · extra R$ 380";
  - a operação é "medição · faturada · NF 1.284";
  - o diesel é "967 km ÷ 4,2 km/L + 967 km ÷ 7,5 km/L × R$ 6,19";
  - as notas são a NF 1.282 (Vencida) e a NF 1.284;
  - aparece "Nenhuma falha em setembro: 84 de 84 viagens, 100,0% no horário.".
- **CA-8** (tela antiga) Quando abre `/financeiro/rentabilidade`, Então vai para `/financeiro`, na seção da rentabilidade. O link "Ver a rentabilidade de setembro →" não existe mais.
- **CA-9** (perfis) Dado o tráfego, a manutenção, o cliente e um motorista criado no teste, Então a rentabilidade, as premissas e a gaveta do contrato respondem 403.
- **CA-10** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um contrato, uma medição, os custos, a frota e as premissas, Então B vê só o contrato dela, com as premissas dela. A gaveta de um contrato de A, pedida por B, responde 404. `CatalogoRlsTest` cobre o que for novo.
- **CA-11** (seed e estados) Dado o seed local, Então a IML tem a frota da RN-1 nos 5 contratos e as 11 premissas de setembro, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então a seção e a gaveta mostram o esqueleto. Dado que a API falha, Então mostram o erro com "Tentar de novo", e o resto da tela continua. Dado uma empresa sem custos, Então a seção mostra "Nenhum custo estimado ainda.".
- **CA-12** (comparação visual) Como o CA-13 da 030a, em 1440 px, com o painel de premissas aberto e, numa segunda captura, a gaveta do CT-2024-007 aberta. Então a seção e a gaveta têm a mesma disposição, textos e números do design, salvo as diferenças aceitas da 030a e estas:
  - a ordem das linhas (Ferrovale antes de Vertente, RN-5) e "−" nos percentuais negativos;
  - "Abrir medição →" em todos os contratos com medição (no design, só na Pedra Alta);
  - na Atlas Log, "faturada · NF 1.284" no lugar de "com nota · NF 1.284" e o "Como cobra" sem os prefixos 1012 e 1016 (o contrato não guarda os veículos);
  - na Ferrovale, a vigência sem "(aditivo nº 2)" (o contrato não guarda o aditivo);
  - "100,0%" no lugar de "100%";
  - as viagens com os mesmos fatos para todas (o design mostra horários, ônibus e km só na V-20260930-043), com o link para Viagens;
  - no item de atenção, sem "escala 12x36".

## Dados de teste
| Registro (`dados-ficticios.json`) | Uso |
|---|---|
| `rentabilidade` ctr_001 a ctr_005 (custos, `motoristas_alocados`, `km_total_estimado`) | CA-1, CA-2, CA-11 |
| Frota e premissas da RN-1 (do design, `CTR.fleet` e `P0`, coerentes com a massa) | CA-1, CA-2, CA-6, CA-7 |
| `medicoes` de setembro (status, números, km em linha) e as 18 falhas (V-20260919-025 do CT-2026-001; 11 do CT-2024-007) | CA-6, CA-7 |
| `contratos` ctr_001, ctr_004 e ctr_005 (cobrança, vigência, reajuste) e `clientes` (contatos) | CA-6, CA-7 |
| `contas_receber` CR-1282, CR-1283 e CR-1284 | CA-6, CA-7 |
| Empresas A e B criadas no teste | CA-10, CA-11 |

## Fora do escopo
- Gravar as premissas por empresa, histórico de premissas, premissas por contrato (P-1).
- Calcular o custo real a partir das contas a pagar, da folha, dos abastecimentos ou das OS (regras de rateio a confirmar, 028 RN-4).
- Escolher a competência, comparar meses, custo por km ou por viagem, exportar.
- Clicar nas notas da gaveta e a gaveta da conta (030d).
- Editar o contrato pela gaveta.

## Perguntas em aberto
- [x] (bloqueante? não) **P-1** As premissas mudadas são guardadas para a empresa ou valem só na tela? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação; plano-acelerado §9):** só na tela, como simulação, com "Voltar às premissas de setembro". Guardar fica para quando as regras de rateio forem confirmadas com o diretor; aí as premissas viram configuração da empresa, com histórico. O design guarda no navegador, mas isso faria duas pessoas verem números diferentes sem saber por quê.
- [x] (bloqueante? não) **P-2** Os limites da leitura (10% para "parece rentável") valem para o cliente-piloto? — quem responde: diretor do cliente-piloto. **Resposta (coordenação, 10/10/2026, pela recomendação):** usar os do design por enquanto. Se o diretor tiver outra régua, vira configuração da empresa.
- [ ] (bloqueante? não) **P-3** De onde vêm, na vida real, a frota de cada contrato por tipo e as premissas (diesel, consumo, custo do motorista)? — quem responde: diretor do cliente-piloto. Fica em aberto: depende da conversa sobre o rateio. Até lá, valem os números do seed.

## Notas do analista
- **Estimativa:** ~3 dias (migração e seed, a conta das premissas, a tabela, o painel e a gaveta). Se apertar, o corte é o bloco "Viagens que geraram desconto ou atraso" ir para a 030d.
- **Por que a frota e as premissas viram dado:** sem elas, a conta da RN-3 não existe, e a tela teria números escritos à mão (proibido pelo plano §2). Com a conta pela razão (custo gravado × nova base ÷ base de referência), as premissas de referência reproduzem exatamente os custos da 028, mesmo onde a massa tem centavos de diferença (ex.: manutenção da Pedra Alta, 36.219 × 0,58 = 21.007,02 contra 21.007,19 gravados).
- **Onde a conta roda** (tela ou servidor): escolha do dev, desde que a mudança apareça sem clicar em aplicar e que a conta tenha teste com os números do CA-2.
- **Ligação com outras demandas:** a 030d liga as notas da gaveta à gaveta da conta, e a gaveta da conta abre esta gaveta ("Abrir o contrato", com "‹ Voltar").

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V52** (`V52__rentabilidade_frota_e_premissas.sql`): `movia.rentabilidade_frota` (contrato, competência, tipo `onibus`/`micro`/`van`, quantidade e km; uma linha por tipo) e `movia.rentabilidade_premissa` (uma linha por empresa e competência, com as 11 premissas de referência). As duas com `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`; entram no `CatalogoRlsTest`. Reversível (comentário "Para desfazer").
- **Seed:** `scripts/gerar_seed_rentabilidade.py` passa a gerar também a frota da RN-1 (do design, `CTR.fleet`, conferida contra o `km_total_estimado` da massa) e as premissas de setembro (`P0`), no mesmo `R__viagens_ficticias_rentabilidade.sql`, na competência do mês anterior a D.
- **Backend, módulo `rentabilidade`:** a API da 028 muda para a 030c. `GET /api/rentabilidade` devolve a última competência com custos, quantos meses têm custo, as premissas de referência e, por contrato (da maior receita para a menor), o cliente, o modelo de cobrança, a medição e a receita, os 4 custos gravados, os motoristas alocados e a frota por tipo. `GET /api/rentabilidade/contratos/{id}` devolve a gaveta: contrato (objeto, vigência, reajuste, cobrança, tolerância, contato) e a operação da competência (medição, números, km em linha e as falhas com a linha e o turno). 404 para contrato de outra empresa. Mesmos perfis da 030a (403 para os outros). Nada é gravado.
- **API pública nova, só leitura:** `MedicoesDaEmpresa.doContrato(contrato, competência)` com o km em linha e as falhas (código, data, linha e nome, turno, sentido, tipo, atraso, motivo, glosa).
- **Frontend:** `financeiro/rentabilidade.ts` (a conta da RN-3 pela razão, leitura, formatação, leitura das premissas digitadas, "Como cobra", item de atenção), componentes `secao-de-rentabilidade.*` (tabela e premissas) e `gaveta-do-contrato.*`, com folhas de estilo próprias e tokens `--mv-estimativa-*`. As premissas digitadas ficam num sinal da tela (só na tela, RN-7); o item de prejuízo entra no fim da atenção. A chamada da rentabilidade é à parte: se falhar, o resto da tela continua.
- **Tela antiga sai:** `app/rentabilidade/` e o e2e dela; `/financeiro/rentabilidade` redireciona para `/financeiro?ver=rentabilidade`, que rola até a seção.
- **Riscos:** arredondamento dos números do CA-2 (conta em ponto flutuante, arredondada só na exibição, como o design); conflito com a 030d na tela do Financeiro.
## Notas do dev
Branch: `demanda/030c-financeiro-rentabilidade` (feita a partir da 030b, PR #67, que depende do #66). Migração **V52** (`V52__rentabilidade_frota_e_premissas.sql`).

**Como testar manualmente:** subir o ambiente local com o seed (D = hoje), entrar como `diretor.lessa@exemplo.com.br` e abrir "Financeiro". A seção "Os contratos parecem rentáveis?" mostra as 5 linhas, da maior receita para a menor, o total e o painel de premissas aberto. Mudar "Por motorista" para 6.000 muda a tabela, o total ("com as premissas de setembro: ≈ 7,4%") e o item "Hospital Vida Plena parece dar prejuízo" da atenção, sem clicar em nada; "Voltar às premissas de setembro" e recarregar a página voltam tudo. "abc", "0" ou vazio deixam a borda vermelha e não mudam a conta. Clicar numa linha (ou em "Ver o contrato" na atenção) abre a gaveta: cobrança, operação de setembro com "Abrir medição →", "Quanto deixa", notas do cliente e as viagens com falha (uma aberta por vez, com o link para a página Viagens); Esc, "×" ou clique fora fecham. `/financeiro/rentabilidade` abre `/financeiro?ver=rentabilidade`, rolando até a seção. Com `julio.ramos@exemplo.com.br` (tráfego), "Acesso não autorizado".

**Testes por CA:**
- CA-1: `rentabilidade.spec.ts` "CA-1 e RN-3: com as premissas de referência…" (conta) e "CA-1: título, selo, botão, subtítulo, legenda, as 5 linhas na ordem e o total" (tela); `RentabilidadeComOSeedTest.ca1_setembroOUnicoMesComOs5ContratosDaMaiorReceitaParaAMenor`.
- CA-2: `rentabilidade.spec.ts` "CA-2: "Por motorista" em 6.000 refaz todos os contratos…" (conta) e "CA-2: o painel aberto com os 11 campos…" (borda roxa, tabela, total, "Voltar" e recarregar).
- CA-3: `rentabilidade.spec.ts` "CA-3 e RN-6: "abc", "0", vazio…" (conta e leitura dos números) e "CA-3: "abc", "0" e vazio no preço do litro…" (borda vermelha, números do CA-1, "Esconder premissas").
- CA-4: `rentabilidade.spec.ts` (o `http.verify()` de cada teste falha com qualquer chamada além das leituras; nenhuma grava); `RentabilidadeComOSeedTest.ca4_lerARentabilidadeEAGavetaNaoGravaNada` (histórico e tabelas sem linha nova). A API não tem rota que grave; o "CA-2… recarregar" mostra as de referência de novo.
- CA-5: `rentabilidade.spec.ts` "CA-5 e RN-8: um item por contrato com margem negativa…" e "CA-5: a atenção sobe para 5…" (selo 5, texto, 6.000 e "Ver o contrato" abrindo a gaveta do CT-2026-001).
- CA-6: `rentabilidade.spec.ts` "CA-6: a gaveta do Hospital Vida Plena…" e "CA-6: o "×" e o clique fora também fecham"; `RentabilidadeComOSeedTest.ca6_gavetaDoHospitalVidaPlena`.
- CA-7: `rentabilidade.spec.ts` "CA-7: a gaveta da Pedra Alta…" e "CA-7: a gaveta da Atlas Log…", e "RN-10, CA-6 e CA-7: "Como cobra" por modelo"; `RentabilidadeComOSeedTest.ca7_gavetasDaPedraAltaEDaAtlasLog` (inclui o detalhe da medição e a viagem pelo link).
- CA-8: `rentabilidade.spec.ts` "CA-8: /financeiro/rentabilidade abre /financeiro na seção…" (com a rota de verdade do `app.routes.ts`); `financeiro.spec.ts` "CA-9: o Caixa projetado (030b) e a Rentabilidade (030c) no lugar do "Em breve"…".
- CA-9: `RentabilidadeApiTest.ca9_motoristaTrafegoManutencaoEClienteRecebem403NaRentabilidadeENaGaveta_osOutrosVeem`; `RentabilidadeComOSeedTest.ca9_administrativoVe_trafegoManutencaoEClienteRecebem403`; `rentabilidade.spec.ts` "CA-9: tráfego, manutenção e cliente veem "Acesso não autorizado"…".
- CA-10: `RentabilidadeApiTest.ca10_bVeSoOContratoDeBComAsPremissasDeB_eAGavetaDeUmContratoDeAResponde404` e `ca10_frotaEPremissasDeOutraEmpresaNaoSeGravamNemSeLeem`; `CatalogoRlsTest` com `rentabilidade_frota` e `rentabilidade_premissa`.
- CA-11: `RentabilidadeComOSeedTest.ca11_seedComAFrotaDaRn1NosCincoContratosEAsOnzePremissasDeSetembro`; `RentabilidadeApiTest.ca11_empresaSemCustos_…`; `rentabilidade.spec.ts` "CA-11: esqueleto… erro… "Nenhum custo estimado ainda."" e "CA-11: a gaveta mostra o esqueleto e o erro…". O script gera o mesmo arquivo de novo (conferido com md5 em duas rodadas).
- CA-12: `docs/qa/capturas/030c/design.png` e `app.png` (seção com as premissas abertas) e `design-gaveta.png` e `app-gaveta.png` (gaveta do CT-2024-007), em 1440 px; o app com respostas falsas iguais à massa e a faixa do período sem o "fixo" para não cobrir a seção.
- E2E (não rodado, como pedido): `e2e/rentabilidade.spec.ts` foi reescrito para a 030c; em `e2e/celular.spec.ts`, `/financeiro/rentabilidade` saiu da lista.

**Decisões:**
- Estrutura (RN-1): duas tabelas novas. `rentabilidade_frota` (uma linha por contrato, competência e tipo de veículo) e `rentabilidade_premissa` (uma linha por empresa e competência, com as 11 premissas em colunas). A frota e as premissas vêm do design (`CTR.fleet` e `P0`), escritas no `scripts/gerar_seed_rentabilidade.py`, que confere a soma dos km com o `km_total_estimado` da massa e para se não bater.
- A API da 028 muda para a 030c: `GET /api/rentabilidade` (sem o parâmetro `competencia`: a última com custos, RN-2) entrega as premissas de referência e, por contrato, os 4 custos gravados, os motoristas alocados e a frota; `GET /api/rentabilidade/contratos/{id}` entrega a gaveta. A conta da RN-3 roda na tela (`rentabilidade.ts`), em ponto flutuante e arredondada só na exibição, como no design. Sem base de referência para um custo (sem frota ou sem motorista), fica o custo gravado.
- API pública nova, só leitura: `MedicoesDaEmpresa.doContrato(contrato, competência)`, com o km em linha e as falhas (com o nome da linha e se a glosa foi abonada).
- As premissas digitadas ficam num sinal da tela do Financeiro: a seção e o item de atenção usam as mesmas. Nada vai para o servidor nem para o navegador (RN-7).
- Total "Todos os contratos": soma só os contratos com medição [HIPÓTESE]; contrato com custo e sem medição aparece com "—" e "sem medição" [HIPÓTESE]. Sem premissas de referência gravadas, a tabela mostra os custos gravados e o painel não aparece [HIPÓTESE].
- "Como cobra" (RN-10): o trecho do desconto entra em qualquer modelo com glosa maior que zero; com valor por tipo, "Ônibus" entra antes de micro e van quando o contrato tem os três [HIPÓTESE].
- Notas do cliente: as em aberto pelo vencimento e depois as quitadas, da mais recente (fica igual ao design na Pedra Alta e na Atlas Log). Sem nota: "Nenhuma nota deste cliente." [HIPÓTESE].
- Falha abonada mostra o desconto com "· abonado" (a medição já guarda o abono, 026b).
- Sem medição na competência, a operação mostra "sem medição neste mês" e as viagens, "Sem medição em setembro." [HIPÓTESE].
- Plural no texto da frota: "2 micros", "2 vans" (o design escreve "2 micro").
- Cores: tokens novos `--mv-estimativa-*` (roxo #5b3fa0, fundo #f1ecfa, painel #f9f8fc, borda #ebe5f6, sublinhado #a993d6) e `--mv-gaveta-*`; a borda vermelha do campo inválido usa o vermelho da marca (ADR-011). Estilos em arquivos próprios (`secao-de-rentabilidade.scss`, `gaveta-do-contrato.scss`).
- A massa de teste da 030c ficou em `rentabilidade-de-teste.ts`, ao lado da `financeiro-de-teste.ts` (clientes e contas).

**Diferenças em relação ao design que sobraram:**
- Aceitas pela demanda: ordem das linhas (Ferrovale antes de Vertente) e "−" nos negativos; "Abrir medição →" em todos os contratos com medição; Atlas Log com "faturada · NF 1.284" e sem os prefixos dos veículos; Ferrovale sem "(aditivo nº 2)"; "100,0%"; viagens com os mesmos fatos para todas, com o link para Viagens; item de atenção sem "escala 12x36"; nomes da 030a ("Mineração Pedra Alta", "Hospital Vida Plena").
- **Fora da lista (Poppins):** na gaveta, o selo da leitura ("margem apertada (estimativa)") desce para a linha de baixo do valor, porque o texto em Poppins é mais largo que os 548 px disponíveis; e "Como cobra" quebra em pontos diferentes.

**Débitos:** os e2e de Playwright não foram rodados. A branch ainda não tem a `origin/main` (o merge fica para depois do #66 e do #67, como combinado); hoje o merge daria conflito só em `frontend/src/app/casca/casca.spec.ts` (030a contra 038), que é resolvido no #66. A frota e as premissas reais dependem da P-3.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/030c-financeiro-rentabilidade-com-premissas-e-gaveta-do-contrato.md`.
