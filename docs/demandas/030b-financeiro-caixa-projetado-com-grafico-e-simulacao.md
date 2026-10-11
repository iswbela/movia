---
id: 030b
titulo: Ver o caixa projetado dos próximos 30 dias, com o gráfico diário, o menor saldo e a simulação de um recebimento
status: em_revisao
prioridade: MVP
depende_de: [030a]
telas: ["Financeiro.dc.html, seção \"Caixa projetado\" (#fin-caixa) e o item de atenção \"O caixa fica no mínimo de …\""]
perfis: [administrador, diretor, administrativo]
migracao: nenhuma
criada_em: 2026-10-10
---

# 030b — Caixa projetado dos próximos 30 dias

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 030a deixou o cartão "Caixa projetado" como "Em breve". No design, ele fica ao lado de "O que precisa de atenção" e responde à pergunta que o diretor faz toda semana: "vai faltar dinheiro antes de entrar o da Pedra Alta?". Com a massa, o caixa cai a R$ 26.580 entre 09 e 12/10, porque a NF 1.279 vence num sábado e o dia 12/10 é feriado (`docs/revisao/briefing-conselho-prompt-financeiro.md`: "Menor saldo projetado: R$ 26,6 mil, entre 09 e 12/10").

Esta demanda também tira do produto a tela antiga de Contas (027): o saldo de hoje e o saldo previsto passam a estar aqui.

## Objetivo
O diretor vê, dia a dia, o saldo projetado dos próximos 30 dias, o dia do menor saldo e o que entra e sai em cada dia, e simula a Atlas pagando a nota vencida.

## Histórias
- Como diretor, quero ver o menor saldo dos próximos 30 dias e quando ele acontece, para não ser pego sem dinheiro para a folha e o diesel.
- Como diretor, quero clicar num dia e ver o que entra e sai nele, para saber de onde vem cada número.
- Como diretor, quero simular a Atlas pagando a nota vencida, para saber se isso resolve o aperto.

## Regras de negócio
- **RN-1** **Janela:** 31 dias, de D a D + 30 ("próximos 30 dias · 06/10 a 05/11"). Não depende do período nem dos filtros da 030a. _(fonte: design, `proj`)_
- **RN-2** **Saldo de partida:** o último saldo bancário informado até D (027, RN-3): "Hoje, nos bancos" R$ 248.400. _(fonte: design; 027)_
- **RN-3** **O que entra na projeção:** só as contas **em aberto** (não quitadas e não vencidas). As vencidas ficam de fora: "A NF 1.282, vencida, só entra se você simular." _(fonte: design, `proj` e `cx.regra`)_
- **RN-4** **Dia útil.** Vencimento em fim de semana ou feriado: a conta a receber entra no **próximo dia útil**; a conta a pagar sai no **dia útil anterior**. _(fonte: design, `nextBiz`/`prevBiz` com `diaUtil` ligado)_
  - Feriados: os **nacionais**, numa lista do produto, com o nome mostrado na tela: "Feriado de N. Sra. Aparecida" (12/10), "Feriado de Finados" (02/11) e os outros nacionais (01/01, Sexta-feira Santa, 21/04, 01/05, 07/09, 15/11, 20/11 e 25/12), no formato "Feriado de <nome>" [HIPÓTESE: sem feriados estaduais, municipais nem os dias sem expediente bancário, P-1].
- **RN-5** **Saldo do dia:** saldo do dia anterior + entradas − saídas do dia. O primeiro dia parte do saldo de hoje. Valores em reais sem centavos. _(fonte: design)_
- **RN-6** **Os três números** no alto: "Hoje, nos bancos"; "Menor saldo · <quando>", em laranja, com "09 a 12/10" quando o mínimo se repete em dias seguidos, ou "09/10" quando é um dia só; e "Em 05/11", o saldo do último dia. _(fonte: design, `cx`)_
- **RN-7** **Gráfico**, como no design: _(fonte: design, `daysV`, `yTicks`)_
  - uma coluna por dia com o saldo do fim do dia (cinza #c9ccd2), o menor saldo em laranja (#e0702a) e o dia escolhido em escuro;
  - escala de R$ 0 até o saldo máximo arredondado para cima na centena de milhar, com as linhas "R$ 0", "100 mil", "200 mil"…;
  - embaixo, as entradas (verde, para cima) e as saídas (cinza escuro, para baixo) de cada dia, proporcionais ao maior movimento da janela, com os rótulos "entra" e "sai";
  - a data a cada 7 dias (06/10, 13/10, 20/10, 27/10, 03/11);
  - fim de semana com fundo cinza claro; feriado com fundo #fff0e3 e a palavra "feriado" no alto da coluna;
  - a legenda: saldo no fim do dia · menor saldo · entradas · saídas · feriado;
  - cada coluna tem o texto de ajuda (e o rótulo para leitor de tela) "qua 07/10 · saldo R$ 90.800 · sai R$ 157.600" (com "· entra …" e "· <feriado>" quando há).
- **RN-8** **Dia escolhido.** Passar o mouse ou clicar numa coluna escolhe o dia. Ao abrir, vale o primeiro dia do menor saldo. Embaixo do gráfico, a caixa do dia: _(fonte: design, `sel`)_
  - "<dia da semana>, dd/mm", com " · <nome do feriado>" ou " · fim de semana"; "saldo projetado no fim do dia" e o saldo (laranja se é o menor);
  - uma linha por conta: "+R$ 233.730" (verde) ou "−R$ 1.620", e a descrição. Conta a receber: "NF 1.279 · Mineração Pedra Alta" (descrição até o " — " e o nome da 030a, RN-4). Conta a pagar: a descrição inteira;
  - conta deslocada pela RN-4: " · vence sáb 10/10, entra no próximo dia útil" ou " · vence sáb 10/10, pago no dia útil anterior";
  - dia sem conta: "Nenhum vencimento neste dia.".
- **RN-9** **Simulação.** Interruptor (papel de "switch", com o estado para leitor de tela): "Simular: a Atlas Log paga a NF 1.282 (R$ 24.200, vencida) na quinta, 08/10". _(fonte: design, `toggleCenario`)_
  - A conta simulada é a conta a receber vencida de **maior valor** [HIPÓTESE: o design tem uma só]. Ela entra no **segundo dia útil depois de D** [HIPÓTESE: o design usa quinta, 08/10]. Sem conta vencida, o interruptor não aparece.
  - Ligado, a conta entra no dia, com a nota " · simulação, não é pagamento confirmado", e os números, o gráfico e o texto da regra se recalculam.
  - Nada é gravado. A simulação volta a desligada ao recarregar a página.
- **RN-10** **Texto da regra**, embaixo: "Começa no saldo de hoje e soma só as contas já lançadas: entram R$ 410.618, saem R$ 303.230. Vencimento em fim de semana ou feriado: recebimento no próximo dia útil, pagamento no dia útil anterior. A NF 1.282, vencida, só entra se você simular." (sem conta vencida, a última frase some). _(fonte: design, `cx.regra`)_
- **RN-11** **Item de atenção do caixa**, o terceiro da lista, depois dos pagamentos, com o selo azul "projeção" e o ponto laranja: _(fonte: design, `attn`; regra de geração [HIPÓTESE])_
  - aparece quando o menor saldo da janela é menor que o saldo de hoje; usa a projeção **sem** a simulação [HIPÓTESE: a simulação não é fato];
  - "O caixa fica no mínimo de 09 a 12/10" · "A NF 1.279 da Mineração Pedra Alta (R$ 233.730) vence no sábado, 10/10; com o feriado de 12/10, deve entrar só em 13/10." · "R$ 26.580" · "em 3 dias" (laranja) · "Ver no gráfico";
  - o contexto cita a conta a receber de maior valor que foi deslocada para o dia seguinte ao fim do mínimo. Sem feriado no meio: "…vence no sábado, 10/10; deve entrar só em segunda, 12/10.". Sem conta deslocada: "O menor saldo dos próximos 30 dias, só com as contas já lançadas.";
  - "em 3 dias" conta de D ao primeiro dia do mínimo ("hoje", "amanhã", "em N dias");
  - "Ver no gráfico" escolhe o primeiro dia do mínimo e rola até o Caixa projetado.
- **RN-12** **Sem saldo informado:** o cartão mostra o título, o selo "projeção" e "O saldo dos bancos não foi informado. O caixa projetado começa nele." [HIPÓTESE no texto], sem números nem gráfico; o item de atenção do caixa não aparece.
- **RN-13** **A tela antiga de Contas sai.** O item já saiu do menu na 030a. Agora `/financeiro/contas` redireciona para `/financeiro`, levando o que der: `aba` vira a aba; `situacao=em_atraso` vira Status Vencida, `a_vencer` vira Em aberto e `quitada` vira Paga ou recebida, sempre com o período Este ano; `categoria` vira o filtro de categoria. A tela, o gráfico do saldo e os testes dela saem. O cartão do Início (027) continua igual. _(fonte: 030a, P-1)_
- **RN-14** **Cores** (ADR-011): as do design para o gráfico (cinza, laranja, verde, cinza escuro, fundo do feriado) e o azul do selo "projeção" (#2456a8 sobre #e8eefb); Poppins.
- **RN-15** **Perfis e isolamento:** os mesmos da 030a (RN-17). Só leitura: nada é gravado e não há auditoria.

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026 (terça), diretor, salvo indicação.

- **CA-1** (números) Então o cartão mostra "Caixa projetado", o selo "projeção", "próximos 30 dias · 06/10 a 05/11", "Hoje, nos bancos" "R$ 248.400", "Menor saldo · 09 a 12/10" "R$ 26.580" (laranja) e "Em 05/11" "R$ 355.788". "Em 05/11" é igual ao "saldo previsto" do cartão "Próximos 30 dias" do Início.
- **CA-2** (saldo dia a dia) Então o saldo do fim de cada dia é: 06/10 R$ 248.400 · 07/10 R$ 90.800 · 08/10 R$ 31.000 · 09/10 a 12/10 R$ 26.580 · 13/10 R$ 282.990 · 15/10 R$ 357.168 · 20/10 R$ 347.848 · 23/10 R$ 345.008 · 30/10 R$ 331.208 · 03/11 a 05/11 R$ 355.788 (os dias não citados repetem o anterior). A escala vai até "400 mil". _(teste da conta, sem tela)_
- **CA-3** (dia útil e feriado) Então:
  - a NF 1.279 (vence sáb 10/10) e a NF 1.283 (vence seg 12/10, feriado) entram em 13/10;
  - a NF 1.284 (vence sáb 31/10) entra em 03/11, por causa de Finados em 02/11;
  - o rastreamento e a contabilidade (vencem sáb 10/10) saem em sex 09/10;
  - a Oficina Diesel Forte (vence dom 25/10) sai em sex 23/10;
  - as colunas de 12/10 e 02/11 têm o fundo de feriado e a palavra "feriado"; as de sábado e domingo, o fundo cinza.
- **CA-4** (caixa do dia) Ao abrir, Então o dia escolhido é "sex, 09/10", com "R$ 26.580" em laranja e as linhas "−R$ 1.620 Rastreamento — mensalidade 18 veículos · vence sáb 10/10, pago no dia útil anterior" e "−R$ 2.800 Escritório de contabilidade · vence sáb 10/10, pago no dia útil anterior".
  - Quando clica em 13/10, Então vê "ter, 13/10", "R$ 282.990", "+R$ 233.730 NF 1.279 · Mineração Pedra Alta · vence sáb 10/10, entra no próximo dia útil" e "+R$ 22.680 NF 1.283 · Hospital Vida Plena · vence seg 12/10, entra no próximo dia útil".
  - Quando clica em 12/10, Então vê "seg, 12/10 · Feriado de N. Sra. Aparecida" e "Nenhum vencimento neste dia."; em 10/10, "sáb, 10/10 · fim de semana".
- **CA-5** (simulação) Então o interruptor diz "Simular: a Atlas Log paga a NF 1.282 (R$ 24.200, vencida) na quinta, 08/10", desligado. Quando o liga, Então:
  - "Menor saldo · 09 a 12/10" passa a "R$ 50.780" e "Em 05/11" a "R$ 379.988";
  - o dia 08/10 mostra "+R$ 24.200 NF 1.282 · Atlas Log · simulação, não é pagamento confirmado";
  - o texto da regra diz "entram R$ 434.818".
  
  Quando o desliga, ou recarrega a página, Então tudo volta ao CA-1. Nenhuma chamada grava nada.
- **CA-6** (texto da regra) Então o texto embaixo é exatamente o da RN-10.
- **CA-7** (item de atenção) Então "O que precisa de atenção" mostra "4", e o terceiro item é "O caixa fica no mínimo de 09 a 12/10", com o selo "projeção", o contexto da RN-11, "R$ 26.580" e "em 3 dias". Com a simulação ligada, o item não muda. Quando clica em "Ver no gráfico" depois de escolher outro dia, Então o dia volta a ser "sex, 09/10" e a tela rola até o Caixa projetado.
- **CA-8** (sem saldo) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno (sem saldo informado), Então o cartão mostra o texto da RN-12, sem números nem gráfico, e a atenção não tem o item do caixa.
- **CA-9** (tela antiga de Contas) Quando abre `/financeiro/contas?aba=receber&situacao=em_atraso`, Então vai para `/financeiro`, aba A receber, período Este ano, Status Vencida, só com a NF 1.282. `/financeiro/contas` sem parâmetros abre `/financeiro` em Este mês.
- **CA-10** (perfis e isolamento) Dado o tráfego, a manutenção, o cliente e um motorista criado no teste, Então a projeção não é entregue (403). Dado as empresas A e B, criadas no teste, cada uma com um saldo e uma conta a pagar em aberto, Então o caixa de B parte do saldo de B e só tira a conta de B.
- **CA-11** (estados, teste de componente) Dado uma resposta lenta, Então o cartão mostra o esqueleto. Dado que a parte do caixa falha, Então o cartão mostra o erro com "Tentar de novo", e o resto da tela continua [HIPÓTESE: falha de uma seção não derruba a tela].
- **CA-12** (comparação visual) Como o CA-13 da 030a, em 1440 px, com a caixa do dia em 09/10 e a simulação desligada: o Caixa projetado tem a mesma disposição, textos e números do design (3 números, colunas, entradas e saídas, datas a cada 7 dias, legenda, caixa do dia, interruptor e regra), salvo as diferenças aceitas da 030a e estas:
  - "Atlas Log" no lugar de "Atlas" no interruptor; "Mineração Pedra Alta" no contexto do item de atenção;
  - o design mostra a caixa do dia e o item do caixa com o texto escrito à mão; o produto, com as regras RN-8 e RN-11.

## Dados de teste
| Registro (`dados-ficticios.json`, seed da 027) | Uso |
|---|---|
| `saldo_bancario` R$ 248.400 em D | CA-1, CA-2 |
| CR-1279 (sáb 10/10), CR-1283 (12/10, feriado), CR-1284 (sáb 31/10, véspera de Finados), CR-1280, CR-1281 | CA-2, CA-3, CA-4 |
| CR-1282 (vencida, R$ 24.200) | CA-5, CA-6 |
| CP-0904 e CP-0905 (sáb 10/10), CP-0909 (dom 25/10), CP-0901 a CP-0910 | CA-2, CA-3, CA-4 |
| Expresso Vale Sereno (sem saldo) | CA-8 |
| Empresas A e B criadas no teste | CA-10 |

## Fora do escopo
- Informar ou editar o saldo dos bancos, contas bancárias e conciliação (bloco "Ainda não existe").
- Cenários além do da nota vencida (atrasar um pagamento, antecipar um recebimento), escolher a data da simulação.
- Projeção além de 30 dias, recorrências e parcelas futuras ainda não lançadas.
- Feriados estaduais e municipais e o calendário bancário (P-1).
- Os itens de atenção do prejuízo e da cobrança (030c e 030d).

## Perguntas em aberto
- [x] (bloqueante? não) **P-1** Quais feriados contam para "dia útil" no caixa? Os bancos também param no Carnaval, e Contagem tem feriados municipais. — quem responde: diretor do cliente-piloto. **Resposta (coordenação, 10/10/2026, pela recomendação):** por enquanto, só os nacionais, numa lista do produto. Feriados da cidade e dias sem banco viram configuração da empresa quando o diretor confirmar quais usa.
- [x] (bloqueante? não) **P-2** A simulação deve deixar escolher a conta e o dia? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação):** não nesta demanda. Vale a do design: a maior conta vencida, no segundo dia útil. Escolher conta e dia fica para depois, se o diretor usar.

## Notas do analista
- **Estimativa:** ~2 dias (a projeção com dia útil e feriados, o gráfico e o redirecionamento da tela antiga).
- **Datas relativas:** os números valem com D = 06/10/2026. Os feriados são fixos no calendário, mas o seed desloca as contas pelo D. Em outro dia, a "ponte do feriado" pode sumir da demonstração local. Isso é aceito (plano §4). Os testes usam D = 06/10/2026 (ADR-030).
- **Coerência com o Início:** com o seed, "Em 05/11" bate com o "saldo previsto" do cartão da 027. Em outros dados podem diferir: o cartão conta pelo vencimento, e o caixa, pelo dia útil (uma conta que vence em D + 30 num sábado sai da janela do caixa). Isso é aceito; se incomodar, o cartão passa a usar a mesma conta.
- Esta demanda pode andar em paralelo com a 030c.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend, módulo `financeiro`:** `GET /api/financeiro/caixa`, só leitura, com os mesmos perfis da 030a (403 para os outros). Entrega o saldo de partida (o último até D), os 31 dias (data, feriado, fim de semana, entradas, saídas, saldo e as contas de cada dia, com o vencimento e se foi deslocada) e a conta da simulação (a receber vencida de maior valor, no segundo dia útil depois de D). A conta fica numa classe pura (`CaixaProjetado`), com os feriados nacionais numa lista do produto (`Feriados`, com a Sexta-feira Santa pela Páscoa). Chamada separada da `/api/financeiro` para a falha do caixa não derrubar a tela (CA-11).
- **API pública nova, só leitura:** `ContasDaEmpresa.saldoAte(LocalDate)` (último saldo informado). O RLS isola as empresas; **sem migração**.
- **Início:** os links "saldo hoje" e "saldo previsto" passam a abrir `/financeiro?ver=caixa`, que rola até o Caixa projetado.
- **Frontend:** `app/financeiro/caixa.ts` (modelo e contas puras: simulação, números, colunas, escala, caixa do dia, regra e item de atenção), componente `caixa-projetado.*` com a folha de estilo própria (limite por folha) e tokens novos `--mv-caixa-*`. A tela carrega o caixa à parte, põe o item do caixa em terceiro na atenção e "Ver no gráfico" escolhe o dia e rola. A simulação é só estado da tela.
- **Tela antiga de Contas sai:** `app/contas/`, o e2e dela e a rota viram um redirecionamento de `/financeiro/contas` para `/financeiro` (RN-13). O endpoint `/api/contas` fica (o cartão do Início e testes da 026c usam o serviço).
- **Riscos:** textos que dependem do dia (testes com D = 06/10/2026); conflito com a 030c no `tela-do-financeiro.*` (só mexo no bloco da atenção e no cartão do caixa).

## Notas do dev
Branch: `demanda/030b-financeiro-caixa-projetado` (feita a partir da 030a, PR #66). Sem migração.

**Como testar manualmente:** subir o ambiente local com o seed (D = hoje), entrar como `diretor.lessa@exemplo.com.br` e abrir "Financeiro". Ao lado de "O que precisa de atenção", o Caixa projetado mostra os três números, o gráfico (passar o mouse ou clicar numa coluna troca a caixa do dia), a legenda, o interruptor da simulação e a regra. Ligar o interruptor muda o menor saldo, o "Em 05/11" e a regra; recarregar a página volta tudo. Na atenção, o terceiro item é o do caixa: "Ver no gráfico" volta ao primeiro dia do mínimo e rola até o cartão. No Início, "saldo hoje" e "saldo previsto" abrem `/financeiro?ver=caixa`. `/financeiro/contas?aba=receber&situacao=em_atraso` abre o Financeiro em A receber, Este ano, Vencida. Com `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, o cartão mostra só o texto de "saldo não informado".

**Testes por CA:**
- CA-1: `FinanceiroComOSeedTest.caixa_ca1_ca2_…` ("Em 05/11" igual ao saldo previsto do Início); `caixa.spec.ts` "CA-1: título, selo, janela e os três números" e "CA-1 e RN-6…".
- CA-2: `FinanceiroComOSeedTest.caixa_ca1_ca2_…` (os 31 dias e o mínimo de 09 a 12/10); `CaixaProjetadoTest.ca2_ca3_…`; `caixa.spec.ts` "CA-2: o saldo do fim de cada dia… 400 mil".
- CA-3: `FinanceiroComOSeedTest.caixa_ca3_ca4_diaUtilEFeriado`; `CaixaProjetadoTest.rn4_…` (feriados, Sexta-feira Santa, dia útil); `caixa.spec.ts` "CA-3" (função e tela).
- CA-4: `caixa.spec.ts` "CA-4: ao abrir, sex 09/10; clicar em 13/10, 12/10 e 10/10…"; `FinanceiroComOSeedTest.caixa_ca3_ca4_…` (cliente, vencimento e deslocamento vindos da API).
- CA-5: `caixa.spec.ts` "CA-5: ligada, a simulação recalcula…" e "CA-5 e CA-6: a simulação liga e desliga sem chamar a API" (o `http.verify()` garante que nada mais é chamado); `CaixaProjetadoTest.ca5_…`; `FinanceiroComOSeedTest.caixa_ca5_ca6_…`.
- CA-6: `caixa.spec.ts` "CA-5 e CA-6…" (texto exato); `FinanceiroComOSeedTest.caixa_ca5_ca6_…` (entram R$ 410.618, saem R$ 303.230).
- CA-7: `caixa.spec.ts` "CA-7: "4" na atenção…" e "RN-11: sem feriado no meio…"; a atenção sem a simulação está no "CA-5 e CA-6".
- CA-8: `FinanceiroComOSeedTest.caixa_ca8_valeSerenoSemSaldo_…`; `CaixaProjetadoTest.rn12_…`; `caixa.spec.ts` "CA-8".
- CA-9: `caixa.spec.ts` "CA-9: /financeiro/contas?aba=receber&situacao=em_atraso…", "CA-9: /financeiro/contas sem parâmetros…" (usam a rota de verdade do `app.routes.ts`) e "CA-9 e RN-13: o endereço antigo…".
- CA-10: `FinanceiroApiTest.caixa_ca10_motoristaTrafegoManutencaoEClienteRecebem403` e `caixa_ca10_oCaixaDeBParteDoSaldoDeBESoTiraAContaDeB`; `FinanceiroComOSeedTest.caixa_ca10_…`.
- CA-11: `caixa.spec.ts` "CA-11: esqueleto… erro com "Tentar de novo" sem derrubar a tela".
- CA-12: capturas em `docs/qa/capturas/030b/design.png` e `app.png` (1440 px, a camada "Atenção + Caixa"; a do app com respostas falsas da API iguais à massa).
- `?ver=caixa` do Início: `caixa.spec.ts` "Início: ?ver=caixa rola…"; `FinanceiroComOSeedTest.ca8_…` (links).

**Decisões:**
- `GET /api/financeiro/caixa` à parte da `/api/financeiro` (CA-11). A projeção (dia útil, feriados, saldo do dia) é calculada no backend (`CaixaProjetado`, `Feriados`); a tela só liga a simulação, somando a conta vencida no dia dela e recalculando os saldos. A API entrega o saldo de cada dia sem a simulação, e a tela recalcula em centavos a partir do saldo de hoje.
- Feriados nacionais numa lista do produto: 01/01, Sexta-feira Santa (pela Páscoa), 21/04, 01/05, 07/09, 12/10, 02/11, 15/11, 20/11 e 25/12 (P-1).
- Conta que entra (RN-4) depois de D + 30 fica fora da janela; conta a pagar que venceria hoje num fim de semana (o dia útil anterior seria antes de hoje) sai hoje [HIPÓTESE].
- Simulação: a vencida de maior valor; no empate, a mais antiga. Sem cliente: "Simular: o cliente paga a …" [HIPÓTESE].
- Menor saldo: a primeira sequência de dias seguidos com o mínimo; em meses diferentes, "30/10 a 02/11". Item de atenção com um dia só: "O caixa fica no mínimo em 09/10" [HIPÓTESE: "de 09/10" lia mal].
- O feriado citado no item de atenção é o primeiro entre o vencimento e o dia em que a conta entra.
- Links do Início: "saldo hoje" e "saldo previsto" abrem `/financeiro?ver=caixa`; a tela rola até o cartão quando carrega.
- `/financeiro/contas` é um `redirectTo` com função (`contas-antigas.ts`), fora do pacote do Financeiro para não pesar a carga inicial.
- O cartão é um componente próprio (`cartao-do-caixa.*`) com a sua folha de estilo, por causa do limite por folha; tokens novos `--mv-caixa-*`. As massas de teste do Financeiro foram para `financeiro-de-teste.ts` (030a e 030b usam).
- A tela antiga saiu: `app/contas/` e `e2e/contas.spec.ts`; em `e2e/celular.spec.ts`, `/financeiro/contas` virou `/financeiro`. O endpoint `/api/contas` (027) ficou: os testes da 026c ainda o leem, e o serviço dele alimenta o cartão do Início.

**Diferenças em relação ao design que sobraram:**
- Aceitas: "Atlas Log" no interruptor (o texto quebra em duas linhas); "Mineração Pedra Alta" no item de atenção; caixa do dia e item do caixa pelas regras; atenção com 4 itens (sem o do prejuízo, 030c) e as diferenças da 030a ("Ver as contas", "Folha de pagamento", nomes completos).
- **Fora da lista:** a massa escreve "Escritório de contabilidade (fictício)" (dado do seed, como na 030a).
- **Fora da lista:** com Poppins, o item "feriado" da legenda desce para uma segunda linha em 1440 px, e a regra quebra em pontos diferentes.

**Débitos:** os e2e de Playwright não foram rodados. O endpoint `/api/contas` e o `ServicoDeContas` ficaram só para o cartão do Início e os testes da 026c; podem sair quando o cartão passar a usar a mesma conta do caixa (nota do analista).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/030b-financeiro-caixa-projetado-com-grafico-e-simulacao.md`.
