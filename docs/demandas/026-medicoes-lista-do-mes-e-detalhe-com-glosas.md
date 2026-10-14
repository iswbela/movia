---
id: 026
titulo: Medições só para ver (lista do mês e detalhe com glosas)
status: concluida
trilha: rapida
depende_de: [014a, 018a, 018c, 019a]
telas: ["PROMPT-DESIGN A10 Medições (lista do mês e detalhe)", "Fluxo4.dc.html (lista e detalhe A10)", "PROMPT-DESIGN §11, Medição de setembro/2026", "Painel v2.dc.html, cartão Setembro (A1)"]
perfis: [administrador, diretor, administrativo]
migracao: V30
criada_em: 2026-10-09
---

# 026 — Medições só para ver

## Objetivo
O financeiro abre "Medições" e vê o fechamento do mês anterior por contrato (previstas, realizadas, falhas, valor e status) e, no detalhe, os itens do cálculo e as viagens com falha, cada uma ligada à viagem. A Home acende o cartão "Setembro". Nada é alterado.

## O que a tela mostra
- **Seed** (`scripts/gerar_seed_medicoes.py`, ids `uuid5`, empresa IML):
  - as 5 `medicoes` da massa, com os totais gravados, os itens, os 18 registros de falha e 1 evento de histórico cada;
  - a competência é o mês anterior ao de D (com D = 06/10/2026, setembro/2026), e o evento do histórico fica em D−5 às 08:00;
  - cada falha aponta para a viagem da 018a com o mesmo id da massa (ex.: `V-20260902-028`). As 18 existem no seed.
  - O arquivo precisa rodar depois do seed das viagens (ex.: `R__viagens_ficticias_medicoes.sql`, como fez a 022).
- **Menu:** "Financeiro" ganha o subitem **Medições** (`/financeiro/medicoes`), na ordem do PROMPT-DESIGN §6: Medições · Contas · Rentabilidade.
- **Lista**, no padrão de lista da casca:
  - título "Medições" e seletor de competência, com o mês anterior aberto e só os meses que têm medição;
  - colunas do A10: Contrato · Cliente · Previstas · Realizadas · Não realizadas · Extras · Atrasos · Pontualidade · Valor · Status;
  - filtro por Status, com chip e o filtro no endereço;
  - linha de total.

  | Contrato | Cliente | Prev. | Real. | Não real. | Extras | Atrasos | Pont. | Valor | Status |
  |---|---|---|---|---|---|---|---|---|---|
  | CT-2024-007 | Mineração Pedra Alta | 720 | 716 | 4 | 3 | 7 | 99,0% | R$ 233.020,00 | Em conferência |
  | CT-2025-002 | Laticínios Vertente | 208 | 207 | 1 | 2 | 2 | 99,0% | R$ 44.935,00 | Enviada ao cliente |
  | CT-2023-011 | Metalúrgica Ferrovale | 252 | 252 | 0 | 0 | 3 | 98,8% | R$ 85.680,00 | Aprovada pelo cliente |
  | CT-2025-009 | Atlas Log — Centro de Distribuição | 84 | 84 | 0 | 1 | 0 | 100,0% | R$ 24.580,00 | Faturada · NF 1.284 |
  | CT-2026-001 | Hospital Vida Plena | 120 | 120 | 0 | 4 | 1 | 99,2% | R$ 22.320,00 | Rascunho |
  | **Total** | | **1.384** | **1.379** | **5** | **10** | **13** | **99,1%** | **R$ 410.535,00** | |

- **Detalhe** em página (`/financeiro/medicoes/:id`), como no `Fluxo4.dc.html`:
  - trilha "Medições › Setembro/2026 › CT-2024-007", título "Mineração Pedra Alta — setembro/2026", status e "versão 1";
  - resumo do contrato: modelo de cobrança, tolerância, glosas, dias de operação e km em linha (ex.: "30 dias de operação · 27.861 km em linha");
  - os 5 números: Previstas · Realizadas · Não realizadas · Extras · Atrasos;
  - **Itens do cálculo** da massa, com as glosas em vermelho e "Total a faturar". Ex.: CT-2024-007, R$ 234.000,00 + R$ 2.670,00 − R$ 2.600,00 − R$ 1.050,00 = R$ 233.020,00;
  - **Viagens com falha:**
    - colunas Data · Viagem (link para `/viagens/:id`) · Linha / turno / sentido · Falha ("Não realizada" ou "Atraso de 39 min") · Motivo · Glosa;
    - na glosa do 30/09, o selo "pode ser abonada", **sem** o botão "Abonar";
    - glosa zero aparece como "sem glosa no contrato" [HIPÓTESE];
    - medição sem falha mostra "Nenhuma viagem com falha neste mês.";
  - **Histórico:** "sistema — Medição gerada a partir das viagens do mês", com a data.
- **Estados:**
  - carregando: esqueleto;
  - erro ou sem conexão: "Tentar de novo";
  - mês sem medição: "Nenhuma medição neste mês." [HIPÓTESE];
  - sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Contribuição para `GET /api/inicio`, lugar `MES_ANTERIOR` (título "Setembro"), bloco `BLOCO_MEDICOES`, perfis `FINANCEIRO`:
- principal "R$ 410.535,00 valor medido";
- detalhes "99,1% pontualidade" e "Só 1 de 5 medições foi faturada" (severidade de atenção, laranja como no design);
- a faixa de 5 segmentos, 1 verde, do design, se o contrato permitir (senão vai para `docs/polimento.md`);
- links para `/financeiro/medicoes` e `/financeiro/medicoes?status=faturada`.

O `Numero.valor` do ADR-027 é inteiro: para reais e percentual, o dev amplia o contrato (por exemplo, com um texto já formatado) e registra no ADR-027. A 027 precisa da mesma coisa: quem entrar primeiro amplia, e a outra reaproveita. Nenhum item em "Precisa de você agora".

## Regras
- **RN-1** **V30:** tabelas `medicao`, `medicao_item`, `medicao_falha` e `medicao_evento`, com `empresa_id`, RLS forçado e índice começando por `empresa_id`. A medição é única por empresa, contrato e competência. _(fonte: plano §2; massa)_
- **RN-2** **Decisão (pedido do coordenador):** os totais são **gravados**, como na massa, e não recalculados a partir das viagens do seed. As falhas ficam ligadas às viagens que existem (as 18). Motivo: o seed da 018c tem setembro só a partir de 06/09 e não tem viagens extras, então a conta sairia diferente da massa. A medição gerada das viagens fica para a 026b.
- **RN-3** **Pontualidade** = (realizadas − atrasos acima da tolerância) ÷ realizadas, com uma casa decimal. É calculada na leitura, por medição e no total, e confere com a massa (CT-2024-007: 709 ÷ 716 = 99,0%; total: 1.366 ÷ 1.379 = 99,1%). Extras não entram. _(fonte: conta conferida nos 5 contratos da massa)_
- **RN-4** **Status:** rascunho, em conferência, enviada ao cliente, aprovada pelo cliente, faturada (com o nº da NF) e contestada pelo cliente. Sempre com cor, ícone e texto. _(fonte: A10; Fluxo4)_
- **RN-5** **Falha:** guarda a viagem, o tipo (não realizada ou atraso), o atraso em minutos, o motivo, o valor da glosa e "pode ser abonada", como na massa. Data, linha, turno e sentido saem da viagem, pela `ViagensDaEmpresa` [HIPÓTESE]. O código mostrado é o da viagem.
- **RN-6** **Perfis:**
  - `administrador`, `diretor` e `administrativo` veem;
  - `trafego`, `manutencao`, `motorista` e `cliente` recebem 403 e não veem "Financeiro" no menu (004, RN-1).

  _(fonte: PROMPT-DESIGN §3, "Sem financeiro")_
- **RN-7** O módulo `medicoes` expõe uma consulta pública (`MedicoesDaEmpresa`) com as medições de uma competência e o valor de cada contrato, para a Rentabilidade (028).

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026.
- **CA-1** (lista) Dado `diretor.lessa@exemplo.com.br`, Quando abre Financeiro › Medições, Então vê "Setembro/2026" e as 5 linhas e o total da tabela acima, com os valores em R$ e o status com ícone e texto.
- **CA-2** (detalhe com glosas) Quando clica no CT-2024-007, Então vê:
  - "Em conferência", "versão 1" e os números 720 · 716 · 4 · 3 · 7;
  - os 4 itens do cálculo e o total R$ 233.020,00;
  - 11 viagens com falha (4 não realizadas e 7 atrasos), da de 02/09/2026 à de 30/09/2026, só a última com "pode ser abonada" e nenhum botão de ação.

  Quando clica em "V-20260908-010", Então abre o painel dessa viagem em Viagens, "Não realizada" com o motivo "Quebra do veículo sem reserva disponível a tempo".
- **CA-3** (outros contratos) Quando abre o CT-2025-009, Então vê "Faturada · NF 1.284", os 3 itens e "Nenhuma viagem com falha neste mês.". Quando abre o CT-2025-002, Então vê 3 falhas com "sem glosa no contrato". Quando filtra Status "Faturada" na lista, Então vê só o CT-2025-009.
- **CA-4** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a lista e o detalhe. Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API da lista e do detalhe, Então recebem 403. O tráfego não vê "Financeiro" no menu.
- **CA-5** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma medição, Quando um usuário de B pede o detalhe da de A, Então recebe 404. A lista e o cartão do Início de B só contam a de B. `CatalogoRlsTest` cobre as 4 tabelas.
- **CA-6** (cartão na Home) Dado o diretor no Início, Então o cartão "Setembro" deixa de ser "Em breve" e mostra "R$ 410.535,00", "99,1%" e "Só 1 de 5 medições foi faturada". Clicar no valor abre a lista. Dado o tráfego, Então o cartão não vem na resposta. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então o cartão mostra R$ 0,00 e "Nenhuma medição no mês" [HIPÓTESE no texto].
- **CA-7** (seed e estados) Dado o seed local, Então há 5 medições, 12 itens, 18 falhas e 5 eventos na IML, todas as falhas com viagem, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo". _(teste de componente)_

## Fora do escopo
- **026b (onda 5):** abonar glosa com justificativa e recálculo, gerar a medição a partir das viagens, versões, gerar PDF, enviar ao cliente, marcar como aprovada, registrar NF e lançar em Contas a receber.
- Portal do cliente (B5); aba "Medições" na ficha do contrato (fica "Em breve"); exportar Excel e PDF.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- **Datas relativas.** Com D diferente de 06/10/2026, as viagens das falhas mudam de data, e algumas podem sair do mês da competência. A medição continua com os totais da massa. Isso é aceito, como os números dos alertas no plano (§4).
- Se a 029 estender o seed das viagens até 01/09 (ver a 029), as viagens passam a bater com estes totais. Mesmo assim, a 026 continua com os totais gravados.

## Plano técnico
- **Módulo novo `medicoes`** (`br.com.movia.medicoes`): API pública `MedicoesDaEmpresa` (RN-7), `ServicoDeMedicoes` (JdbcClient na transação com a empresa do contexto, como a 023), `MedicoesController` (`GET /api/medicoes?competencia=AAAA-MM` e `GET /api/medicoes/{id}`, só administrador, diretor e administrativo) e `MedicoesNoInicio` (lugar `MES_ANTERIOR`, bloco `BLOCO_MEDICOES`). Depende só das APIs públicas `ContratosDaEmpresa` (número, cliente, cobrança e tolerância) e `ViagensDaEmpresa` (data, código, linha, turno e sentido de cada falha, RN-5).
- **V30** (`V30__medicoes.sql`): `medicao` (única por empresa, contrato e competência; totais gravados, RN-2), `medicao_item`, `medicao_falha` (viagem obrigatória) e `medicao_evento`, todas com `empresa_id`, índice começando por `empresa_id`, RLS com FORCE e política por `movia.empresa_atual()`. Reversão comentada no fim.
- **Seed:** `scripts/gerar_seed_medicoes.py` gera `db/seed-local/R__viagens_ficticias_medicoes.sql` (roda depois das viagens), ids `uuid5`, competência = mês anterior a D e evento em D−5 às 08:00.
- **Pontualidade** (RN-3) calculada na leitura, com meia para cima numa casa.
- **ADR-027:** `Numero` ganha `valorFormatado` opcional (texto pronto: "R$ 410.535,00", "99,1%"); um construtor com os 4 campos de antes mantém as contribuições existentes. A tela do Início mostra o texto quando vem.
- **Frontend:** `financeiro/medicoes` (lista com seletor de competência, filtro Status no endereço e linha de total) e `financeiro/medicoes/:id` (página do detalhe); menu Financeiro com Medições · Contas · Rentabilidade (as duas últimas "Em breve").
- **Riscos:** conflito de merge no menu, no `CatalogoRlsTest` e no ADR-027 com a 027; a falha cuja viagem sai do mês com outro D (aceito na demanda).

## Notas do dev

**Como testar manualmente** (perfil `local`, com o seed): entre como `diretor.lessa@exemplo.com.br`; no Início, o cartão "Setembro" mostra "R$ 410.535,00 valor medido", "99,1% pontualidade" e "Só 1 de 5 medições foi faturada". Clique no valor (abre Financeiro › Medições) ou abra o menu Financeiro › Medições: "Setembro/2026", 5 linhas e o total. Filtre Status "Faturada" (só o CT-2025-009). Abra o CT-2024-007: 4 itens, total R$ 233.020,00, 11 viagens com falha, o selo "pode ser abonada" só na última; clique na viagem da quebra do dia 08 para abrir o painel em Viagens. Entre como `julio.ramos@exemplo.com.br`: sem "Financeiro" no menu e `/financeiro/medicoes` mostra "Acesso não autorizado". O seed é regerado com `python scripts/gerar_seed_medicoes.py` (rodado duas vezes: mesmo hash).

**CAs e testes**

| CA | Backend | Frontend |
|---|---|---|
| CA-1 | `MedicoesComOSeedTest.ca1_setembroCom5MedicoesComOsNumerosDaMassa_eAPontualidadeCalculada` | `medicoes.spec.ts` "CA-1" e "Totais das medições (RN-3)"; e2e `medicoes.spec.ts` |
| CA-2 | `MedicoesComOSeedTest.ca2_detalheDoCT2024007ComItensFalhasEmOrdemSoAUltimaAbonavelEHistorico` (inclui o painel da V-20260908-010 em Viagens) | `medicoes.spec.ts` "CA-2"; e2e `medicoes.spec.ts` |
| CA-3 | `MedicoesComOSeedTest.ca3_ct2025009FaturadaComTresItensESemFalha_ct2025002ComTresFalhasSemGlosa` | `medicoes.spec.ts` "CA-3" (2 testes: filtro e detalhes) |
| CA-4 | `MedicoesComOSeedTest.ca4_administrativoVe_trafegoManutencaoEClienteRecebem403`; `MedicoesApiTest.ca4_motoristaTrafegoManutencaoEClienteRecebem403NaListaENoDetalhe_administrativoVe` | `medicoes.spec.ts` "CA-4" (2 testes); `casca.spec.ts` "026 CA-4"; e2e "026 CA-4" |
| CA-5 | `MedicoesApiTest.ca5_empresaBNaoVeAMedicaoDeA_naListaNoDetalheNemNoCartaoDoInicio`; `CatalogoRlsTest` com as 4 tabelas; `InicioIsolamentoTest` continua zerado para B | — |
| CA-6 | `MedicoesComOSeedTest.ca6_cartaoSetembroComValorPontualidadeEFaturadas_trafegoNaoRecebe_evsZerado`; `InicioComOSeedTest` (ca2 e ca4 mudaram de lado) | `inicio.spec.ts` "026 CA-6"; e2e `medicoes.spec.ts` |
| CA-7 | `MedicoesComOSeedTest.ca7_seedCom5Medicoes12Itens18FalhasCadaUmaComViagemE5Eventos`; script conferido rodando duas vezes (mesmo hash) | `medicoes.spec.ts` "CA-7" (esqueleto, erro e "Tentar de novo" na lista e no detalhe) |

**Decisões**
- **ADR-027 ampliado:** `Numero` ganhou `valorFormatado` (texto pronto); construtor de 4 campos mantém as contribuições existentes. A tela do Início mostra o texto quando vem. A 027 reaproveita.
- **Cartão:** "Só 1 de 5" vai em `valorFormatado` e "medições foi faturada" no rótulo, com severidade `CRITICO` (laranja #a3470a, como no design; o `ATENCAO` do contrato é amarelo). Pontualidade como chip, com link para a lista. Textos fora da massa [HIPÓTESE]: "Nenhuma de N medições foi faturada", "Só N de M medições foram faturadas" e "N de N medições faturadas" (verde). Sem medição: "R$ 0,00 valor medido" e "Nenhuma medição no mês". A faixa de 5 segmentos foi para `docs/polimento.md`.
- **API:** `GET /api/medicoes?competencia=AAAA-MM` devolve a competência, as competências que têm medição e as medições; sem o parâmetro, o mês anterior ao de hoje. `GET /api/medicoes/{id}` traz as regras do contrato (modelo, tolerância, glosas, da `ContratosDaEmpresa`), itens, falhas (data, código, linha, turno e sentido da `ViagensDaEmpresa`, RN-5) e histórico.
- **Ordem da lista:** pelo número do contrato (a tabela da demanda segue a ordem da massa); fica no polimento.
- **Linha de total:** somada na tela sobre as linhas filtradas (com o filtro "Faturada", o total é o do CT-2025-009); a pontualidade do total segue a RN-3 sobre as somas, como no cartão.
- **Seletor de competência:** um `select` com os meses que têm medição (e o mês aberto, se não tiver), na URL como `?competencia=`.
- **Status:** valores da massa (`aprovada`, sem "pelo cliente" no código); `contestada` já existe no CHECK e no selo.
- **Menu:** Financeiro virou grupo com Medições · Contas · Rentabilidade; as duas últimas "Em breve" até a 027 e a 028.

**Débitos técnicos**
- O detalhe chama `ViagensDaEmpresa.buscar` uma vez por falha (até 11 no CT-2024-007, cada uma com trechos e pontos). Se pesar, uma consulta pública de várias viagens por id.
- A pontualidade do total está nos dois lados (backend, para o cartão; tela, para a linha de total filtrada).
- Ponta a ponta não rodado nesta máquina (portas e memória); fica com o CI.

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
