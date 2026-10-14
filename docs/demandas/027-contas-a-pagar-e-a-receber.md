---
id: 027
titulo: Contas a pagar e a receber só para ver
status: concluida
trilha: rapida
depende_de: [014a, 019a]
telas: ["PROMPT-DESIGN B2 Contas a pagar e a receber", "PROMPT-DESIGN §11, Contas", "Painel v2.dc.html, cartão Próximos 30 dias (A1)"]
perfis: [administrador, diretor, administrativo]
migracao: V31
criada_em: 2026-10-09
---

# 027 — Contas a pagar e a receber só para ver

## Objetivo
O financeiro abre "Contas" e vê o que tem a receber e a pagar nos próximos 30 dias, separando o que está em atraso do que está a vencer, com o saldo de hoje e o saldo previsto. A Home acende o cartão "Próximos 30 dias". Nada é alterado.

## O que a tela mostra
"D" como na 018a (nos testes, 06/10/2026).
- **Seed** (`scripts/gerar_seed_contas.py`, ids `uuid5`, empresa IML), com vencimentos e datas de quitação relativos a D (plano §4). O arquivo roda depois do seed dos contratos, porque a conta a receber aponta para o cliente:
  - 7 contas a receber (`contas_receber`), cada uma ligada ao cliente da 014a;
  - 11 contas a pagar (`contas_pagar`), com fornecedor e categoria em texto;
  - o saldo de hoje (`saldo_bancario`): R$ 248.400,00 em D, com a observação "Saldo consolidado das contas (fictício)".
- **Menu:** "Financeiro" ganha o subitem **Contas** (`/financeiro/contas`), depois de Medições.
- **Resumo** no alto, como no cartão do A1:
  - A receber: R$ 410.618,00, com "+ R$ 24.200,00 em atraso" em vermelho;
  - A pagar: R$ 303.230,00;
  - Saldo hoje: R$ 248.400,00;
  - Saldo previsto: R$ 355.788,00, "se tudo for pago e recebido".
- **Abas** "A receber" e "A pagar", com endereço próprio (`?aba=receber`), cada uma em três grupos:
  - **Em atraso** (vermelho, no topo): a NF 1.282 da Atlas Log, R$ 24.200,00, "vencida há 6 dias";
  - **A vencer em até 30 dias**, do vencimento mais próximo para o mais distante, com "vence em N dias" ("vence amanhã", "vence hoje");
  - **Recebidas / Pagas nos últimos 30 dias**, recolhido: a NF 1.276 (recebida em D−26) e o diesel CP-0895 (pago em D−13) [HIPÓTESE no grupo].
- **Colunas:**
  - A receber: Vencimento · Cliente · Descrição · Valor · Situação;
  - A pagar: Vencimento · Descrição (fornecedor) · Categoria · Valor · Situação.
- **Filtro** por Situação (Em atraso, A vencer, Quitada) e, em A pagar, por Categoria. Chips e filtros no endereço.
- **Estados:**
  - carregando: esqueleto;
  - erro ou sem conexão: "Tentar de novo";
  - aba vazia: "Nenhuma conta a receber nos próximos 30 dias." e "Nenhuma conta a pagar nos próximos 30 dias." [HIPÓTESE];
  - empresa sem saldo informado: "Saldo não informado", e o saldo previsto não aparece [HIPÓTESE];
  - sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Contribuição para `GET /api/inicio`, lugar `PROXIMOS_30_DIAS`, bloco `BLOCO_CONTAS`, perfis `FINANCEIRO`. Os números são os do resumo:
- "R$ 410.618,00 a receber", com "+ R$ 24.200,00 em atraso" (vermelho);
- "R$ 303.230,00 a pagar";
- "R$ 248.400,00 saldo hoje";
- "R$ 355.788,00 saldo previsto" (verde).

Os links levam a `/financeiro/contas?aba=receber`, `?aba=receber&situacao=em_atraso` e `?aba=pagar`. Para os valores em reais, ver a nota sobre o `Numero.valor` na 026 (quem entrar primeiro amplia o ADR-027). Nenhum item em "Precisa de você agora" [HIPÓTESE: o design não põe a NF em atraso na faixa].

## Regras
- **RN-1** **V31:** tabelas `conta_receber`, `conta_pagar` e `saldo_bancario`, com `empresa_id`, RLS forçado e índice começando por `empresa_id`.
  - A conta a receber tem cliente, descrição, valor, vencimento e data de recebimento.
  - A conta a pagar tem descrição (fornecedor), categoria, valor, vencimento e data de pagamento.
  - O saldo tem data, valor e observação, um por dia.

  O número (CR-1279, CP-0901) é único por empresa. _(fonte: plano §2; massa)_
- **RN-2** **Situação calculada na leitura, não gravada** [HIPÓTESE]:
  - quitada: tem data de recebimento ou de pagamento;
  - em atraso: vencimento antes de hoje e não quitada;
  - a vencer: o resto.

  Com a massa, o resultado confere com o `status` gravado ("atrasado" só na CR-1282).
- **RN-3** **Janela de 30 dias:** "a vencer" vai de hoje a hoje + 30 dias. O em atraso entra sempre, qualquer que seja a idade. O saldo de hoje é o último saldo informado até hoje. **Saldo previsto** = saldo + a receber a vencer − a pagar a vencer; não conta o que está em atraso [HIPÓTESE, do design: 248.400 + 410.618 − 303.230 = 355.788].
- **RN-4** **Fornecedor e categoria em texto:** não há cadastro de fornecedores (PROMPT-DESIGN §13). Categorias da massa: Pessoal, Encargos, Combustível, Frota, Administrativo e Manutenção.
- **RN-5** **Perfis:**
  - `administrador`, `diretor` e `administrativo` veem;
  - `trafego`, `manutencao`, `motorista` e `cliente` recebem 403.

  _(fonte: PROMPT-DESIGN §3)_

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026.
- **CA-1** (resumo e A receber) Dado `diretor.lessa@exemplo.com.br`, Quando abre Financeiro › Contas, Então vê o resumo 410.618,00 · 24.200,00 em atraso · 303.230,00 · 248.400,00 · 355.788,00 e a aba A receber com três grupos:
  - Em atraso: NF 1.282, Atlas Log, 30/09/2026, "vencida há 6 dias";
  - A vencer, nesta ordem: NF 1.279 (10/10), 1.283 (12/10), 1.280 (15/10), 1.281 (20/10) e 1.284 (31/10);
  - Recebidas: NF 1.276, recebida em 10/09/2026.
- **CA-2** (A pagar) Quando clica em A pagar, Então vê 10 contas a vencer, da folha de setembro (R$ 143.900,00, 07/10/2026, "vence amanhã") aos pneus (R$ 13.800,00, 30/10/2026), nenhuma em atraso e o diesel CP-0895 em Pagas. Quando filtra Categoria "Frota", Então vê 3 contas (rastreamento, financiamento do 1010 e seguro), somando R$ 23.790,00, e o chip "Categoria: Frota ×".
- **CA-3** (datas relativas) Dado o seed aplicado com D = 07/10/2026, Então a NF 1.282 aparece "vencida há 6 dias" e a folha aparece "vence amanhã". Os totais do resumo não mudam.
- **CA-4** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a tela. Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API, Então recebem 403.
- **CA-5** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma conta a receber, uma a pagar e um saldo, Quando um usuário de B abre Contas, Então vê só as de B, e o resumo e o cartão do Início de B só somam as de B. `CatalogoRlsTest` cobre as 3 tabelas.
- **CA-6** (cartão na Home) Dado o diretor no Início, Então "Próximos 30 dias" deixa de ser "Em breve" e mostra os 4 valores do resumo, com "+ R$ 24.200,00 em atraso". Clicar em "em atraso" abre a aba A receber filtrada, só com a NF 1.282. Dado o tráfego, Então o cartão não vem na resposta.
- **CA-7** (seed e estados) Dado o seed local, Então há 7 contas a receber, 11 a pagar e 1 saldo na IML, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo". _(teste de componente)_

## Fora do escopo
- **027b (onda 5):** lançar, editar, baixar (receber ou pagar) e cancelar conta; informar o saldo; anexar boleto ou NF; a medição faturada virando conta a receber (026b).
- Gráfico do saldo previsto dia a dia (B2): vai para `docs/polimento.md` ou para a 027b.
- Cadastro de fornecedores, conciliação e integração bancária, contas além de 30 dias, exportar.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- A medição faturada do CT-2025-009 (NF 1.284) e a CR-1284 são a mesma nota, mas aqui ficam sem ligação. Ligar a conta à medição fica para a 026b ou a 027b.
- A folha de setembro aparece só em Contas. A Rentabilidade (028) usa o custo de motorista estimado da massa, e não a folha.

## Plano técnico
- **Módulo novo `contas`** (`br.com.movia.contas`): `ServicoDeContas` (JdbcClient na transação com a empresa do contexto, como a 026), `ContasController` (`GET /api/contas`, só administrador, diretor e administrativo) e `ContasNoInicio` (lugar `PROXIMOS_30_DIAS`, bloco `BLOCO_CONTAS`). Depende só da API pública `ContratosDaEmpresa` (nome do cliente) e do contrato do `inicio`. Sem API pública nova: ninguém consome as contas ainda.
- **V31** (`V31__contas.sql`): `conta_receber` (cliente obrigatório), `conta_pagar` (descrição e categoria em texto, RN-4) e `saldo_bancario` (um por dia), com `empresa_id`, número único por empresa, índice começando por `empresa_id`, RLS com FORCE e política por `movia.empresa_atual()`. Sem coluna de status: a situação é calculada na leitura (RN-2). Reversão comentada no fim.
- **Seed:** `scripts/gerar_seed_contas.py` gera `db/seed-local/R__empresas_ficticias_contratos_contas.sql` (o nome o faz rodar depois do seed dos contratos), ids `uuid5`, datas como D + (data da massa − 06/10/2026).
- **Uma chamada só** traz o resumo e as duas abas (a janela de 30 dias é pequena); abas, grupos e filtros ficam na tela, no endereço.
- **Frontend:** `financeiro/contas` (resumo, abas, chips Situação e Categoria, três grupos com as quitadas recolhidas); menu Financeiro › Contas.
- **Riscos:** conflito no menu e nos testes do Início com a 025 (Mapa); o nome do cliente vem dos contratos (cliente sem contrato sai "—").

## Notas do dev

**Como testar manualmente** (perfil `local`, com o seed): entre como `diretor.lessa@exemplo.com.br`; no Início, "Próximos 30 dias" mostra "R$ 410.618,00 a receber", "+ R$ 24.200,00 em atraso" (vermelho), "R$ 303.230,00 a pagar", "R$ 248.400,00 saldo hoje" e "R$ 355.788,00 saldo previsto" (verde). Clique em "em atraso": abre A receber só com a NF 1.282, "vencida há 6 dias". Limpe os filtros: Em atraso, A vencer (1.279, 1.283, 1.280, 1.281, 1.284) e Recebidas (recolhido, NF 1.276). Na aba A pagar: 10 a vencer, a folha "vence amanhã", o diesel CP-0895 em Pagas; Categoria "Frota" deixa 3 contas, R$ 23.790,00, com o chip "Categoria: Frota ×". Entre como `julio.ramos@exemplo.com.br`: sem "Financeiro" no menu e `/financeiro/contas` mostra "Acesso não autorizado". O seed é regerado com `python scripts/gerar_seed_contas.py` (rodado duas vezes: mesmo hash).

**CAs e testes**

| CA | Backend | Frontend |
|---|---|---|
| CA-1 | `ContasComOSeedTest.ca1_resumoEAReceberComEmAtrasoAVencerNaOrdemERecebida` | `contas.spec.ts` "CA-1"; e2e `contas.spec.ts` |
| CA-2 | `ContasComOSeedTest.ca2_aPagarCom10AVencerNenhumaEmAtrasoODieselPago_eFrotaSoma23790` | `contas.spec.ts` "CA-2" (aba, filtro Frota, chip e total); e2e `contas.spec.ts` |
| CA-3 | `ContasComOSeedNoDia7Test.ca3_comDNoDia7ANf1282ContinuaVencidaHa6DiasAFolhaVenceAmanhaEOsTotaisNaoMudam` (seed aplicado com D = 07/10/2026) | `contas.spec.ts` "Situação das contas (RN-2 e CA-3)" |
| CA-4 | `ContasComOSeedTest.ca4_administrativoVe_trafegoManutencaoEClienteRecebem403`; `ContasApiTest.ca4_motoristaTrafegoManutencaoEClienteRecebem403_administradorDiretorEAdministrativoVeem` | `contas.spec.ts` "CA-4" (2 testes); `casca.spec.ts` "026 CA-4 e 027"; e2e "027 CA-4" |
| CA-5 | `ContasApiTest.ca5_empresaBVeSoAsSuasContas_eOResumoEOCartaoDoInicioSoSomamAsDeB`; `CatalogoRlsTest` com as 3 tabelas | — |
| CA-6 | `ContasComOSeedTest.ca6_cartaoProximos30DiasComOsQuatroValoresEOEmAtraso_trafegoNaoRecebe_evsSemSaldo`; `InicioComOSeedTest` (ca2 e ca4 mudaram de lado) | `inicio.spec.ts` "027 CA-6"; `contas.spec.ts` "CA-6"; e2e `contas.spec.ts` e `inicio.spec.ts` |
| CA-7 | `ContasComOSeedTest.ca7_seedCom7ContasAReceber11APagarE1SaldoNaIml`; script conferido rodando duas vezes (mesmo hash) | `contas.spec.ts` "CA-7" (esqueleto, erro e "Tentar de novo") |

RN-2 e RN-3 também têm o teste de unidade `ContasApiTest.rn2_situacaoCalculada_rn3_saldoPrevistoSemOEmAtraso`.

**Decisões**
- **Janela (RN-3):** a vencer = não quitada com vencimento de hoje a hoje + 30; em atraso = não quitada com vencimento antes de hoje, de qualquer idade; quitadas = recebidas ou pagas nos últimos 30 dias. Saldo previsto = saldo + a receber a vencer − a pagar a vencer.
- **Cartão:** "R$ 410.618,00 a receber" é o principal (link para A receber); "+ R$ 24.200,00 em atraso" (`BLOQUEANTE`, vermelho, só quando há), "a pagar", "saldo hoje" e "saldo previsto" (`POSITIVO`, verde; vermelho se negativo [HIPÓTESE]) vão como chips. Sem saldo: chip "Saldo não informado", sem o previsto [HIPÓTESE]. Sem item em "Precisa de você agora".
- **Ordem:** em atraso e a vencer pelo vencimento e, no mesmo dia, pelo número (a folha CP-0901 antes do FGTS CP-0902); quitadas da mais recente para a mais antiga.
- **Grupos:** grupo vazio não aparece (A pagar sem "Em atraso"); o de quitadas vem recolhido (`details`), e abre com o filtro "Quitada".
- **Categoria:** opções tiradas das contas da aba (texto livre, RN-4); trocar de aba limpa a categoria e mantém a situação.
- **`BancoComOSeed.registrar`** ganhou uma sobrecarga com o "D", para o CA-3 aplicar o seed com 07/10/2026.

**Débitos técnicos**
- O cartão do Início lê as duas listas da janela para tirar o resumo (sem buscar o nome dos clientes); com volume, uma consulta só de somas.
- O nome do cliente vem de `ContratosDaEmpresa.listar()`; cliente sem contrato sai "—". Se precisar, uma consulta pública de clientes.
- Ponta a ponta não rodado nesta máquina (memória e portas); fica com o CI.

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
