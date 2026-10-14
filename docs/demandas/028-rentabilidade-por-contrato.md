---
id: 028
titulo: Rentabilidade por contrato só para ver
status: concluida
trilha: rapida
depende_de: [014a, 026]
telas: ["PROMPT-DESIGN B1 Rentabilidade por contrato", "PROMPT-DESIGN §11, Rentabilidade por contrato — setembro/2026"]
perfis: [administrador, diretor, administrativo]
migracao: V32
criada_em: 2026-10-09
---

# 028 — Rentabilidade por contrato só para ver

## Objetivo
O diretor abre "Rentabilidade" e vê, por contrato e no mês anterior, a receita (o valor da medição), os custos estimados por categoria e a margem. O destaque é o Hospital Vida Plena, com margem negativa, e o aviso "Custos estimados — regras de rateio a confirmar" fica bem visível.

## O que a tela mostra
- **Seed** (`scripts/gerar_seed_rentabilidade.py`, ids `uuid5`, empresa IML): os 5 registros de `rentabilidade` da massa, só com os **custos** (combustível, motoristas, manutenção, veículos com seguro e depreciação), os motoristas alocados e o km estimado. A competência é o mês anterior ao de D, como na 026.
- **Menu:** "Financeiro" ganha o subitem **Rentabilidade** (`/financeiro/rentabilidade`), depois de Contas.
- **Tela:**
  - título "Rentabilidade por contrato" e seletor de competência (mês anterior aberto);
  - o aviso, em faixa amarela no topo, nunca recolhido: "Custos estimados — regras de rateio a confirmar";
  - a tabela do B1, uma linha por contrato e a linha de total:

  | Contrato | Receita | Combustível | Motoristas | Manutenção | Veículos | Margem | Margem % |
  |---|---|---|---|---|---|---|---|
  | CT-2024-007 — Mineração Pedra Alta | R$ 233.020,00 | R$ 86.229,79 | R$ 74.200,00 (14 mot.) | R$ 21.007,19 | R$ 31.200,00 | R$ 20.383,02 | 8,7% |
  | CT-2025-002 — Laticínios Vertente | R$ 44.935,00 | R$ 6.807,38 | R$ 21.200,00 (4 mot.) | R$ 2.078,51 | R$ 9.800,00 | R$ 5.049,11 | 11,2% |
  | CT-2023-011 — Metalúrgica Ferrovale | R$ 85.680,00 | R$ 19.498,50 | R$ 31.800,00 (6 mot.) | R$ 4.750,20 | R$ 23.400,00 | R$ 6.231,30 | 7,3% |
  | CT-2025-009 — Atlas Log — Centro de Distribuição | R$ 24.580,00 | R$ 2.223,73 | R$ 10.600,00 (2 mot.) | R$ 802,78 | R$ 8.200,00 | R$ 2.753,49 | 11,2% |
  | CT-2026-001 — Hospital Vida Plena | R$ 22.320,00 | R$ 1.330,44 | R$ 21.200,00 (4 mot.) | R$ 612,56 | R$ 3.300,00 | −R$ 4.123,00 | −18,5% |
  | **Total** | **R$ 410.535,00** | **R$ 116.089,84** | **R$ 159.000,00 (30 mot.)** | **R$ 29.251,24** | **R$ 75.900,00** | **R$ 30.293,92** | **7,4%** |

  - margem negativa em vermelho, com ícone e o texto "prejuízo" [HIPÓTESE no texto]; as outras, neutras;
  - a receita leva à medição do contrato (`/financeiro/medicoes/:id`);
  - a nota da massa embaixo: "Custo de motorista usado: R$ 5.300,00/mês com encargos. A rentabilidade rateia 30 dos 31 motoristas; o motorista de férias fica no custo geral.".
- **Estados:**
  - carregando: esqueleto;
  - erro ou sem conexão: "Tentar de novo";
  - mês sem custos: "Nenhum custo estimado neste mês." [HIPÓTESE];
  - contrato com custo e sem medição: receita "—" e margem "—" [HIPÓTESE];
  - sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Nenhum.

## Regras
- **RN-1** **V32:** tabela `rentabilidade_custo`, uma linha por empresa, contrato e competência, com os 4 custos, os motoristas alocados e o km estimado. Tem `empresa_id`, RLS forçado e índice começando por `empresa_id`. _(fonte: plano §2; massa)_
- **RN-2** **Receita** = valor total da medição do contrato na competência, lido na hora pela `MedicoesDaEmpresa` (026, RN-7). Não é copiada. Quando a 026b abonar uma glosa, a margem muda junto. _(fonte: a massa tem receita igual ao valor da medição nos 5 contratos)_
- **RN-3** **Contas da tela:**
  - custo total = soma dos 4 custos;
  - margem = receita − custo total;
  - margem % = margem ÷ receita, com uma casa decimal.

  Tudo é calculado na leitura e confere com a massa (Vida Plena: −4.123,00 ÷ 22.320,00 = −18,5%). _(fonte: massa)_
- **RN-4** **Custos gravados como estimativa:** não saem das contas a pagar (027) nem da manutenção (024). Por isso a 028 **não depende da 027**, ao contrário do plano. A regra de rateio é desconhecida e não é inventada aqui. _(fonte: B1, "regras de rateio a confirmar")_
- **RN-5** **Perfis:**
  - `administrador`, `diretor` e `administrativo` veem;
  - `trafego`, `manutencao`, `motorista` e `cliente` recebem 403.

## Critérios de aceite
Dados: seed local da IML (com a 026), D = 06/10/2026.
- **CA-1** (tabela) Dado `diretor.lessa@exemplo.com.br`, Quando abre Financeiro › Rentabilidade, Então vê "Setembro/2026", o aviso "Custos estimados — regras de rateio a confirmar" e as 5 linhas e o total da tabela acima, em R$ pt-BR.
- **CA-2** (destaque) Então a linha do Hospital Vida Plena mostra "−R$ 4.123,00" e "−18,5%" em vermelho, com ícone e texto, e é a única assim. Quando clica na receita do CT-2024-007, Então abre o detalhe da medição dele.
- **CA-3** (receita vem da medição) Dado um teste que muda o valor total da medição do CT-2026-001 para R$ 26.443,00, Quando a tela é aberta, Então a margem do contrato fica R$ 0,00 e 0,0%, sem mexer na tabela de custos.
- **CA-4** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a tela. Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API, Então recebem 403.
- **CA-5** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um contrato, uma medição e um custo, Quando um usuário de B abre Rentabilidade, Então vê só o contrato de B, e o total só soma B. `CatalogoRlsTest` cobre `rentabilidade_custo`.
- **CA-6** (seed e estados) Dado o seed local, Então há 5 registros de custo na IML, um por contrato, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo". _(teste de componente)_

## Fora do escopo
- Regras de rateio, custo calculado a partir de abastecimento, folha e OS, e lançar ou editar custos: demanda futura, depois da conversa com o diretor.
- Gráficos, comparação com meses anteriores, custo por km e por viagem, exportar.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- O `Relatorios.dc.html` mostra outras margens (24,3%, 25,3%…), com custos diretos sem os veículos. A fonte usada é o B1 e a §11 do PROMPT-DESIGN, que batem com a massa. O dev registra a divergência em `docs/polimento.md`.
- O total de manutenção (R$ 29.251,24) é o mesmo custo de manutenção de setembro da §11, o que confirma a massa.

## Plano técnico
- **V32** (`V32__rentabilidade.sql`): tabela `movia.rentabilidade_custo` (empresa, contrato, competência no dia 1, combustível, motoristas, manutenção, veículos, motoristas alocados, km estimado), única por empresa + contrato + competência, índice `(empresa_id, competencia)`, RLS com ENABLE + FORCE. Reversível (comentário com o DROP).
- **Seed:** `scripts/gerar_seed_rentabilidade.py` gera `db/seed-local/R__viagens_ficticias_rentabilidade.sql` (uuid5, IML, competência = mês anterior a D, reaplicado a cada subida), só com os custos (RN-4).
- **Backend:** módulo novo `rentabilidade` (`internal/ServicoDeRentabilidade` e `RentabilidadeController`, `GET /api/rentabilidade?competencia=AAAA-MM`, só administrador, diretor e administrativo). A receita vem da `MedicoesDaEmpresa` na leitura (RN-2); número e cliente do contrato sem medição vêm da `ContratosDaEmpresa`. Custo total, margem e margem % calculados na leitura (RN-3), por linha e no total.
- **Frontend:** `frontend/src/app/rentabilidade/` (tela, serviço e funções de formatação), rota `/financeiro/rentabilidade`, subitem do menu Financeiro ativado. Estados: esqueleto, erro com "Tentar de novo", mês sem custos, sem permissão.
- **Testes:** API com Postgres real (perfis, isolamento A/B, receita lida da medição), teste com o seed da IML (números da tabela), `CatalogoRlsTest` com a tabela nova, testes de componente (tabela, destaque, estados) e do menu.
- **Riscos:** a ordem das linhas (a tabela da demanda segue a massa; a tela ordena pelo número do contrato, como Medições) e o total quando um contrato não tem medição ([HIPÓTESE]: a margem do total soma só os contratos com receita).

## Notas do dev
**Como testar manualmente**
1. Suba o banco e o backend no perfil `local` (com `MOVIA_LOGIN_SEGREDO` definido) e o frontend.
2. Entre como `diretor.lessa@exemplo.com.br` e abra Financeiro › Rentabilidade (`/financeiro/rentabilidade`): competência "Setembro/2026", o aviso amarelo no topo, as 5 linhas e o total da tabela da demanda; o Hospital Vida Plena com "▼ −R$ 4.123,00 prejuízo" e "−18,5%" em vermelho.
3. Clique na receita do CT-2024-007: abre o detalhe da medição dele.
4. Entre como `julio.ramos@exemplo.com.br` (tráfego): o Financeiro some do menu e `/financeiro/rentabilidade` mostra "Acesso não autorizado"; `GET /api/rentabilidade` dá 403.
5. `python scripts/gerar_seed_rentabilidade.py` duas vezes gera o mesmo arquivo (`git diff` vazio).

**CAs e testes**
- CA-1: `RentabilidadeComOSeedTest.ca1_setembroCom5ContratosEOTotalDaMassa_eCa2SoOVidaPlenaNegativo` (API com o seed) e `rentabilidade.spec.ts` "CA-1" (tela, R$ pt-BR); ponta a ponta em `e2e/rentabilidade.spec.ts`.
- CA-2: `RentabilidadeComOSeedTest.ca2_aReceitaDoCT2024007LevaAMedicaoDele` e `rentabilidade.spec.ts` "CA-2" (vermelho, ícone, "prejuízo", único; link da receita); ponta a ponta.
- CA-3: `RentabilidadeComOSeedTest.ca3_aMedicaoDoCT2026001Em26443ZeraAMargem_semMexerNosCustos` (muda a medição numa transação desfeita e confere que `rentabilidade_custo` não mudou) e `rentabilidade.spec.ts` "CA-3 (tela)".
- CA-4: `RentabilidadeComOSeedTest.ca4_administrativoVe_trafegoManutencaoEClienteRecebem403`, `RentabilidadeApiTest.ca4_...` (com motorista criado no teste) e `rentabilidade.spec.ts` "CA-4"; menu em `casca.spec.ts` "026 CA-4 e 028".
- CA-5: `RentabilidadeApiTest.ca5_empresaBVeSoOContratoDeB_eOTotalSoSomaB` e `CatalogoRlsTest` (com `rentabilidade_custo`).
- CA-6: `RentabilidadeComOSeedTest.ca6_seedCom5CustosNaImlUmPorContratoEmSetembro`; a regeração idêntica foi conferida à mão (md5 igual); esqueleto e erro em `rentabilidade.spec.ts` "CA-6".

**Decisões**
- Módulo novo `rentabilidade` (não `financeiro`), como `medicoes`: lê a receita pela `MedicoesDaEmpresa` e o número e o cliente do contrato pela `ContratosDaEmpresa`. Nenhum ADR novo.
- A tabela só lista contratos **com custo** na competência; medição sem custo não aparece [HIPÓTESE]. Contrato com custo e sem medição: receita, margem e margem % nulas ("—").
- Total: os custos somam todos os contratos; receita, margem e margem % somam só os contratos com medição [HIPÓTESE].
- Margem % com uma casa, meia para cima (−18,47 vira −18,5); receita zero dá margem % nula.
- O seletor de competência lista os meses que têm custo; o mês aberto entra mesmo sem custo, como em Medições.
- Ordem das linhas pelo número do contrato (como Medições); a tabela da demanda segue a ordem da massa (registrado em `docs/polimento.md`).
- O aviso fica fora do `@switch` de estados: aparece também no esqueleto, no erro e no mês vazio.
- Seed em `R__viagens_ficticias_rentabilidade.sql`, para o Flyway rodá-lo depois dos contratos e das medições.

**Débitos**
- A nota "Custo de motorista usado: R$ 5.300,00/mês… 30 dos 31 motoristas" é texto fixo da massa; deve virar dado junto com as regras de rateio (polimento).
- O km estimado é gravado e devolvido pela API, mas não aparece na tela (o B1 não tem a coluna).
- O ponta a ponta não rodou nesta máquina (memória); passou no CI do PR #31.
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
