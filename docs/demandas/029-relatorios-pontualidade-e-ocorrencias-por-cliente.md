---
id: 029
titulo: Relatório do mês por cliente (pontualidade e ocorrências) só para ver
status: concluida
trilha: rapida
depende_de: [014a, 018a, 018c, 023]
telas: ["Relatorios.dc.html: Pontualidade por contrato e Atrasos e viagens perdidas", "PROMPT-DESIGN B5 (relatório do mês do cliente: viagens, pontualidade e ocorrências)", "PROMPT-DESIGN B3 (ocorrências)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: nenhuma
criada_em: 2026-10-09
---

# 029 — Relatório do mês por cliente

## Objetivo
O escritório abre "Relatórios" e vê, para um mês, a pontualidade e as falhas de cada cliente, calculadas a partir das viagens, e as ocorrências registradas nas viagens dele. É a base do relatório que um dia vai para o cliente (B5). Para os números baterem com as medições, o seed das viagens passa a cobrir setembro inteiro.

## O que a tela mostra
"D" como na 018a (nos testes, 06/10/2026).
- **Seed das viagens** (`scripts/gerar_seed_viagens.py`, regras da 018c sem mudança): as regulares passam a ir de **D−35** (01/09) a D−1. Hoje elas vão até D−30.
  - São 242 viagens novas: 244 regulares de 01/09 a 05/09, menos 2 que colidem com as falhas de 02/09 e 05/09 (018c, RN-3).
  - Com isso, a IML fica com 1.965 viagens, e "Já aconteceram" com 1.604.
  - Setembro fica com 720, 208, 252, 84 e 120 viagens por contrato, como as medições.
  - Os testes da 018a e da 018c que contam viagens mudam junto (ver a 018c, CA-7).
- **Menu:** o item "Relatórios" deixa de ser "Em breve" e abre `/relatorios`.
- **Cabeçalho:** "Relatórios" e "Como foi a operação em setembro". Seletor de mês, com o mês anterior aberto [HIPÓTESE]; o mês atual aparece como "outubro (até hoje)". O mês fica no endereço (`?mes=2026-09`).
- **Resumo:** viagens realizadas sobre as previstas ("1.379 / 1.384"), não realizadas (5), atrasos acima da tolerância (13) e pontualidade (99,1%).
- **Por cliente**, uma linha por cliente, da maior pontualidade para a menor:
  - colunas: Cliente · Contrato · Viagens (realizadas/previstas) · Não realizadas · Atrasos · Pontualidade · Ocorrências;
  - barra de pontualidade como no design, sem a linha de "meta" [HIPÓTESE: os contratos não têm meta];
  - a ordem usa o valor sem arredondar (Vertente 99,03% antes de Pedra Alta 99,02%);
  - setembro:

  | Cliente | Contrato | Viagens | Não real. | Atrasos | Pontualidade | Ocorrências |
  |---|---|---|---|---|---|---|
  | Atlas Log — Centro de Distribuição | CT-2025-009 | 84 / 84 | 0 | 0 | 100,0% | 0 |
  | Hospital Vida Plena | CT-2026-001 | 120 / 120 | 0 | 1 | 99,2% | 0 |
  | Laticínios Vertente | CT-2025-002 | 207 / 208 | 1 | 2 | 99,0% | 0 |
  | Mineração Pedra Alta | CT-2024-007 | 716 / 720 | 4 | 7 | 99,0% | 0 |
  | Metalúrgica Ferrovale | CT-2023-011 | 252 / 252 | 0 | 3 | 98,8% | 0 |

- **Atrasos e viagens perdidas por motivo** (o quadro do design): os motivos das viagens, agrupados pelo texto, sem categorias inventadas, com a quantidade e a divisão entre atraso e não realizada. Em setembro são 18:
  - "Trânsito intenso" 4; "Chuva forte" 3;
  - "Acidente na via" 2; "Quebra do veículo sem reserva disponível a tempo" 2;
  - outros 7 motivos com 1 cada.
- **Detalhe do cliente** (painel lateral, `?cliente=<id>`):
  - as viagens com falha no mês: Data · Viagem (link) · Linha / turno / sentido · Falha · Motivo;
  - as ocorrências registradas nas viagens do cliente: nº (link para `/ocorrencias/:id`), quando, tipo e status. Sem nenhuma: "Nenhuma ocorrência registrada neste mês.".
- **Outubro (até hoje):** só contam as viagens já terminadas (concluídas ou não realizadas). As programadas e as em andamento ficam fora. Ocorrências sem viagem aparecem numa linha à parte, "Sem cliente (garagem ou sem viagem)".
- **Estados:**
  - carregando: esqueleto;
  - erro ou sem conexão: "Tentar de novo";
  - mês sem viagens: "Nenhuma viagem neste mês." [HIPÓTESE];
  - sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Nenhum.

## Regras
- **RN-1** **Sem tabela nova.** Tudo é calculado na leitura a partir da `ViagensDaEmpresa`, da `ContratosDaEmpresa` e da consulta pública das ocorrências (023, RN-5). Se faltar uma consulta por período, o dev amplia as APIs públicas e registra a escolha. _(fonte: plano §5)_
- **RN-2** **Contas do relatório:**
  - previstas = viagens regulares do mês, menos as canceladas;
  - realizadas = concluídas;
  - atrasos = concluídas com atraso acima da tolerância (018a, RN-3);
  - pontualidade = (realizadas − atrasos) ÷ realizadas, com uma casa decimal, a mesma regra da 026 (RN-3).

  Extras ficam fora [HIPÓTESE: o seed não tem extras em setembro, e a medição conta 10]. _(fonte: conta conferida com a massa)_
- **RN-3** **Ocorrências por cliente:** cada ocorrência vai para o cliente pelo contrato da viagem (OC → viagem → contrato → cliente). Ocorrência sem viagem não tem cliente [HIPÓTESE]. O mês é o da data da ocorrência.
- **RN-4** **Perfis** [HIPÓTESE: o relatório não mostra valores, então é operação, e não financeiro]:
  - `administrador`, `diretor`, `administrativo` e `trafego` veem;
  - `manutencao` recebe 403, porque o relatório é por cliente e contrato (014a, RN-3);
  - `motorista` e `cliente` recebem 403. O portal do cliente é a B5.

## Critérios de aceite
Dados: seed local da IML com a extensão acima, D = 06/10/2026.
- **CA-1** (setembro) Dado `diretor.lessa@exemplo.com.br`, Quando abre "Relatórios", Então vê "setembro" aberto, o resumo "1.379 / 1.384", 5, 13 e 99,1%, e as 5 linhas da tabela acima, na ordem. Os números batem com a lista de Medições (026).
- **CA-2** (motivos e detalhe) Então o quadro por motivo soma 18, com "Trânsito intenso" 4 e "Chuva forte" 3. Quando clica em Metalúrgica Ferrovale, Então o painel lista 3 atrasos (16/09, 18/09 e 28/09) com o link da viagem e "Nenhuma ocorrência registrada neste mês.".
- **CA-3** (outubro) Quando escolhe "outubro (até hoje)", Então:
  - Mineração Pedra Alta: 125 viagens, 1 atraso e 99,2%, com a OC-0406;
  - Metalúrgica Ferrovale: 39 viagens, 1 atraso e 97,4%, com a OC-0405;
  - Laticínios Vertente: 100,0%, com a OC-0404;
  - "Sem cliente": 3 ocorrências (OC-0403, OC-0402 e OC-0401);
  - o resumo mostra "228 / 230 · 99,1%" [HIPÓTESE: o denominador é o de realizadas], e as viagens programadas e em andamento de hoje não entram.
- **CA-4** (seed estendido) Dado o seed local, Então a IML tem 1.965 viagens, 1.604 em "Já aconteceram" (de 01/09 a D−1), e setembro tem 1.384 viagens regulares. O script gera o mesmo arquivo de novo, e as viagens que já existiam não mudam.
- **CA-5** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem o relatório. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam `/api/relatorios`, Então recebem 403, e a manutenção não vê "Relatórios" no menu.
- **CA-6** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um contrato, uma viagem concluída com atraso e uma ocorrência nessa viagem, Quando um usuário de B abre o relatório do mês, Então vê só o cliente de B, com 1 atraso e 1 ocorrência.
- **CA-7** (estados) Dado uma resposta lenta, Então aparece o esqueleto. Dado que a API falha, Então aparece o erro com "Tentar de novo". Dado um mês sem viagens, Então aparece "Nenhuma viagem neste mês.". _(teste de componente)_

## Fora do escopo
- Faturamento, margem, frota e evolução em 12 meses do `Relatorios.dc.html` (a 026 e a 028 já mostram o dinheiro).
- Ocupação por linha, "Leitura do mês", comparar com o mês anterior, exportar PDF, enviar ao cliente e portal do cliente (B5).
- Categorias de motivo; meta de pontualidade por contrato.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- **Decisão sobre o seed (não bloqueia):** sem a extensão, o relatório de setembro daria, por exemplo, 98,8% na Pedra Alta, e a medição dá 99,0%. Seriam dois números diferentes para a mesma coisa em duas telas (HANDOFF §3). A extensão é a opção que a 018c deixou para a Isabela e custa 242 viagens. Se ela preferir não estender, o relatório mostra "setembro com viagens a partir de 06/09", e os números da tabela mudam.
- Com D diferente de 06/10/2026, as viagens mudam de data e os totais por mês mudam um pouco, como já aceito no plano (§4). Os testes usam `movia.dia_da_massa`.
- Os motivos do design ("Pane mecânica", "Cancelada pelo cliente") não existem na massa. Aqui valem os textos da massa.

## Plano técnico
- **Seed:** `scripts/gerar_seed_viagens.py` com as passadas de D−35 a D−1 (`PASSADAS = range(-35, 0)`); o arquivo só ganha 242 linhas (as que já existiam não mudam: o hodômetro desce para trás, e as novas ficam no fim da cadeia). Testes da 018a e 018c (`ViagensComOSeedTest` e `e2e/viagens.spec.ts`) passam a 1.604 e 1.965.
- **APIs públicas ampliadas (RN-1):** `ViagensDaEmpresa.doPeriodo(inicio, fim)` e `OcorrenciasDaEmpresa.doPeriodo(inicio, fim)` (pelo dia no horário de Brasília). Sem tabela nova e sem migração.
- **Módulo novo `relatorios`** (backend): `GET /api/relatorios?mes=AAAA-MM` (sem o mês, o anterior ao de hoje), só administrador, diretor, administrativo e tráfego. Conta só regulares terminadas (concluídas ou não realizadas), atrasos pelo `acimaDaTolerancia` da viagem, pontualidade com a regra da 026 (meia para cima, uma casa) e ordem pelo valor sem arredondar. Ocorrências pelo cliente da viagem (a viagem fora do mês vem pelo `buscar`); sem viagem, "Sem cliente". Motivos agrupados pelo texto.
- **Frontend:** `relatorios/` com a tela `/relatorios` (mês e cliente no endereço), resumo, tabela por cliente com a barra, quadro por motivo e o painel do cliente; estados carregando, erro, vazio e sem permissão. Menu "Relatórios" ligado, sem a manutenção.
- **Testes:** `RelatoriosComOSeedTest` (CA-1 a CA-4), `RelatoriosApiTest` (CA-5 e CA-6), `relatorios.spec.ts` (CA-7) e `e2e/relatorios.spec.ts`.
- **Riscos:** leitura do mês inteiro a cada abertura (cerca de 1.400 viagens): aceitável nesta fase.

## Notas do dev

**Como testar manualmente**
1. Regerar o seed (opcional, o arquivo já está no commit): `python scripts/gerar_seed_viagens.py` (duas vezes: o arquivo não muda).
2. Suba o ambiente local (perfil `local`) e entre como `diretor.lessa@exemplo.com.br`. Menu "Relatórios": abre o mês anterior; com D = 06/10/2026, "1.379 / 1.384", 5, 13 e 99,1%, e as 5 linhas na ordem da tabela da demanda.
3. Clique em "Metalúrgica Ferrovale": painel com os 3 atrasos (16/09, 18/09 e 28/09), link para a viagem e "Nenhuma ocorrência registrada neste mês."; Esc, "×" ou clique fora fecham.
4. No seletor, "outubro (até hoje)": Pedra Alta 125 e 99,2% (OC-0406), Ferrovale 39 e 97,4% (OC-0405), Vertente 100,0% (OC-0404) e a linha "Sem cliente (garagem ou sem viagem)" com 3; clicar nela lista OC-0403, OC-0402 e OC-0401.
5. `edson.pires@exemplo.com.br` (manutenção): sem "Relatórios" no menu; `/relatorios` mostra "Acesso não autorizado" e a API dá 403.

**Números da massa (D = 06/10/2026)**: 1.965 viagens na IML (53 de hoje, 18 de setembro, 1.586 regulares passadas e 308 marcadas), 1.604 em "Já aconteceram" (de 01/09 a 05/10) e 1.384 regulares em setembro (720, 208, 252, 84 e 120 por contrato). O diff do seed só acrescenta 242 linhas; as que já existiam não mudam (conferido com `diff`). O arquivo passou de 696 KB para 774 KB.

**Decisões**
- **APIs públicas ampliadas (RN-1):** `ViagensDaEmpresa.doPeriodo(inicio, fim)` e `OcorrenciasDaEmpresa.doPeriodo(inicio, fim)` (pelo dia no horário de Brasília). O módulo novo `relatorios` não tem tabela nem migração e só usa essas APIs (`ModulosTest` verde).
- **Previstas = regulares terminadas** (concluídas ou não realizadas): tira as canceladas (RN-2) e, no mês atual, as programadas e as em andamento. Em meses passados dá o mesmo que "regulares menos canceladas".
- **Ordem** pelo valor sem arredondar; empate (os 100,0% de outubro) pelo nome do cliente; sem viagem realizada, no fim.
- **Ocorrência → cliente** pela viagem; se a viagem é de outro mês, ela vem pelo `buscar`. A linha "Sem cliente" só aparece quando há ocorrência sem viagem no mês, e abre o painel com `?cliente=sem-cliente`.
- **Painel** com os dados da própria resposta (sem outra chamada); link da viagem para `/viagens/:id` e da OC para `/ocorrencias/:id`.
- **Menu:** "Relatórios" ligado para administrador, diretor, administrativo e tráfego. Para a manutenção o item some, e o separador que ficava antes dele passa para "Configurações" (`menuDoPerfil`).
- **Motivo vazio** (as falhas de hoje não têm motivo na massa) vira "Sem motivo registrado" no quadro [HIPÓTESE].
- **Seletor de mês:** o mês atual ("outubro (até hoje)") e os 11 anteriores ("setembro de 2026") [HIPÓTESE].

**Desvio do CA-3**
- O CA-3 pede o resumo de outubro como "228 / 230 · 99,1%". Pela regra do próprio resumo (realizadas / previstas, como "1.379 / 1.384" em setembro), outubro dá **230 / 230**: 220 viagens de 01/10 a 05/10 e as 10 concluídas de hoje, todas realizadas, com 2 atrasos (004 e 007). O "228" é o número de viagens no horário (230 − 2). A pontualidade, 99,1%, bate. A tela mostra "230 / 230", para o resumo ter o mesmo sentido nos dois meses. Se a Isabela quiser "no horário / realizadas", é só trocar o texto do indicador.

**Testes**
- `RelatoriosComOSeedTest` (seed, D = 06/10/2026): CA-1 (resumo, 5 linhas na ordem e comparação com `/api/medicoes`), CA-2 (18 falhas por motivo e as 3 da Ferrovale), CA-3 (outubro), CA-4 (1.604, 1.965 e 1.384) e CA-5 (tráfego e administrativo veem; manutenção e cliente, 403).
- `RelatoriosApiTest`: CA-5 (os 4 perfis veem; manutenção, motorista e cliente criados no teste, 403; mês inválido, 400) e CA-6 (empresas A e B: B vê só o seu cliente, com 1 atraso e 1 ocorrência).
- `ViagensComOSeedTest` e `e2e/viagens.spec.ts` com 1.604 e 1.965 (018c, CA-7).
- `relatorios.spec.ts`: CA-1, CA-2, CA-3 (outubro, "Sem cliente" e troca de mês), CA-5 (sem permissão) e CA-7 (esqueleto, erro com "Tentar de novo" e "Nenhuma viagem neste mês."); `casca.spec.ts`: item ligado e escondido para a manutenção.
- `e2e/relatorios.spec.ts`: menu → relatório → painel da Ferrovale → mês atual; a manutenção sem o item. Os números ficam fora, porque mudam com a data real (notas do analista).
- Rodados aqui: os testes de backend focados (relatórios, viagens, medições, ocorrências, início, escala e módulos), os do frontend de relatórios e da casca, lint e build. O ponta a ponta não rodou nesta máquina (fica com o CI).

**Débitos técnicos**
- O relatório lê o mês inteiro a cada abertura (cerca de 1.400 viagens) e chama o `buscar` para cada ocorrência cuja viagem é de outro mês: suficiente nesta fase.
- A conta da pontualidade está duplicada entre `medicoes` e `relatorios` (mesma regra, RN-3 da 026); unificar quando a 026b gerar a medição a partir das viagens.
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
