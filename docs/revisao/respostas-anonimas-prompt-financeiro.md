# Respostas anônimas do conselho: prompt do Financeiro

Contexto: veja `briefing-conselho-prompt-financeiro.md`, nesta mesma pasta.

## Resposta A

**O maior potencial está na mensagem interrompida, não nas seções 1 a 3.** A mensagem pede "vincule contratos e viagens, veja rota, tempo, incidentes". As seções 1 a 3 são o dashboard genérico. O prompt trata o vínculo como detalhe da seção 7; ele deveria ser a espinha do módulo.

**A cadeia que ninguém no mercado de fretamento mostra:** nota → medição → glosa → viagem → evidência.
- O Ronaldo clica na glosa de R$ 150 da Pedra Alta e vê a viagem: ônibus, motorista, atraso, horário previsto e real.
- Hoje ele discute glosa de memória, no WhatsApp. Com a evidência, ele abona ou contesta com prova. Isso muda a negociação e é o motivo para largar o analógico. Gráfico de pizza de despesas não é.

**Um componente reaproveitável:** a "trilha de origem" ("de onde vem este número"). Ele aparece na Home, nos Alertas, na Medição e no Financeiro.

**A telemetria é o gancho comercial.** A empresa já paga R$ 1.620 por mês pelo rastreador e provavelmente não usa a telemetria.
- Deixe um espaço rotulado: "rota e freadas: disponível com a integração do rastreador".
- Isso vira o argumento "você já paga por isso" para a fase 2, sem inventar dado.

**Ideias adjacentes:**
- Hospital (−18,5%) e reajuste da Atlas (01/11) viram a primeira tela de renegociação ("quanto pedir").
- A evidência da viagem vai para o portal do cliente: menos disputa e prova de qualidade na hora de vender.
- As seções 8 e 9 ("sensação de controle") viram a Pendência com preço.

**Cortaria:**
- a seção 2 (filtros como elemento central, centro de custo, forma de pagamento);
- a seção 3 (4 gráficos), que compete com a cadeia.

## Resposta B

**O prompt não roda segunda de manhã.** Pede um ERP genérico, e o editor de design vai entregar um dashboard de contabilidade.

**O que acontece se colar o prompt como está.**
- Não há nenhum número da Irmãos Lessa, então o editor de design vai inventar 12 meses de receitas e despesas, categorias, centro de custo e forma de pagamento. Só existe setembro.
- O Ronaldo vê uma "evolução" falsa e desconfia da demo inteira.
- A seção 10 proíbe o dashboard genérico; as seções 1 a 9 descrevem exatamente um.

**Cortar:**

| Seção | O que sai |
|---|---|
| 2 | 7 períodos; filtros de categoria, tipo de movimentação e forma de pagamento |
| 3 | gráfico de composição de despesas e gráfico de evolução |
| 4 | vínculos com manutenção, veículo e centro de custo |
| 8 | "pagas" e "recebidas" |
| 9 | as 10 perguntas; trocar por uma só: "o que preciso resolver no dinheiro esta semana?" |
| Último parágrafo | evolução futura (é trabalho do Spring, não do Design) |

**Falta:**
- Os dados colados no prompt:
  - saldo de R$ 248.400;
  - nota 1.282 vencida;
  - menor saldo de R$ 26,6 mil entre 09 e 12/10;
  - glosa de R$ 150;
  - margem por cliente.
- A frase "só um mês de dados, não invente histórico".
- Estimativas rotuladas, com premissa editável.
- A Pendência com ação e prévia de WhatsApp.
- O nome da página e a posição no menu.

**Reescrever:** as seções 5 e 7 viram o coração.
- **Seção 5:** margem dos 5 clientes, com o Hospital em destaque.
- **Seção 7:** a nota ou medição abre o caminho cliente → contrato → medição → viagens, no padrão da tabela de Viagens.

**Rota e freada brusca:** não existem. Mostre um espaço "Em breve: rastreador" e só os campos que já existem (horários previsto e real, ônibus, motorista, problemas, km).

**Custo de construir:**
- No escopo proposto: 3 telas e uma consulta de agregação.
- No escopo do prompt atual: 8 telas e 5 entidades novas.

## Resposta C

**Falha fatal: o prompt pede um ERP financeiro para uma empresa que não tem os dados para preenchê-lo, e contradiz a tese do produto.**

1. **Dados inexistentes.** Série histórica, trimestre e ano, categoria, centro de custo, forma de pagamento e "está crescendo?" não têm dados por trás. O Ronaldo sabe o próprio faturamento de cabeça: um gráfico falso e ele descarta o protótipo.
2. **Quem alimenta a seção 6?** Uma lista de movimentações é um livro-caixa que alguém precisa lançar. Sem banco, o Ronaldo não vai lançar diesel e folha. É uma tela que ele nunca manterá.
3. **Nenhum dado real, nenhuma Pendência.** Faltam a nota vencida, o caixa mínimo antes do feriado, o Hospital a −18,5% e a glosa abonável. O prompt ignora a cadeia contrato → medição → nota (Fluxo4) e chama a receita de "recorrente", quando ela é medida mês a mês e tem glosa.
4. **Fluxo de caixa invertido.** Na seção 3 ele é histórico. O projetado, que é o que vale, ficou para a "evolução futura".
5. **Rota, tempo e freada brusca prometem o que o MVP não tem.** O Ronaldo vai perguntar "de onde veio isso?". Use só o vínculo com a viagem que já existe.
6. **Jargão e tom.** "Centro de custo", "conciliação" e "resultado" são vocabulário de contador. "Sofisticado" é o oposto do que um usuário pouco técnico precisa.

**Corte:**
- filtros de categoria, forma de pagamento e centro de custo;
- composição de despesas;
- a seção 9;
- a lista geral de movimentações.

**Reescreva:** abra pelo caixa de 30 dias numa linha só, com "de onde veio" em cada número. Em seguida, as pendências com preço. Inclua os dados reais e rotule as estimativas.

## Resposta D

**A pergunta está errada.** "Este é um bom prompt de módulo financeiro?" leva a polir um dashboard. A pergunta certa é: que decisão o Ronaldo precisa tomar esta semana, e o que o sistema faz a respeito? O prompt descreve o que um diretor financeiro quer ver. O Ronaldo quer saber se paga a folha, quem está devendo e se o Hospital compensa.

**Problemas de raiz:**
- As seções 1, 3, 6 e 9 pedem tempo, crescimento, categorias e forma de pagamento. Esses dados não existem, e o editor de design vai inventá-los.
- A seção 10 proíbe o dashboard genérico, mas as seções 1 a 8 descrevem um.
- O que impressiona de verdade é Pendência, não história de gráfico: a ponte do feriado, a nota vencida, o Hospital.
- Faltam os dados fictícios, os nomes do que já existe (Fluxo4, Pendência) e a regra "estimativa rotulada".

**Contratos e viagens valem como prova de origem.** "R$ 98 mil = 312 viagens − 4 glosas" mostra que o número é verdadeiro. Rota e freada são outro produto (telemetria), só como "futuro".

**Ordem proposta:**
1. Caixa de 30 dias com a ponte do feriado e uma ação (cobrar a Atlas pelo WhatsApp).
2. Rentabilidade por cliente, com premissas editáveis.
3. Movimentações e o caminho até a origem de cada uma.

**Cortar:**
- os filtros complementares (seção 2);
- a composição de despesas (seção 3);
- a evolução futura (seção 10).

## Resposta E

**Lido sem contexto, o prompt descreve um software financeiro genérico, e o Ronaldo não aparece em lugar nenhum.**

1. **Sem dados nem pessoa.** O editor de design vai inventar "Contrato X, Cliente Y". O Ronaldo não vê o dinheiro dele. Nota vencida, saldo de R$ 26,6 mil antes do feriado e Hospital a −18,5% fariam ele largar a planilha, e nada disso é pedido.
2. **Contradição.** A seção 10 pede "sem excesso"; as seções 1 a 9 pedem 7 períodos, 6 filtros, 4 famílias de gráfico, listas, detalhe e 10 perguntas. O resultado vai ser um ERP de 5 abas.
3. **Coisas que não existem viram "reais".** Trimestre e ano, tendência, forma de pagamento, centro de custo, GPS e freada. O Ronaldo vai achar que já existem. Esses itens precisam vir rotulados como "futuro" ou ficar de fora.
4. **Jargão de contador:** "conciliação", "centro de custo", "categoria financeira", "tipo de movimentação".
5. **Falta a pergunta central:** "o que precisa de atenção hoje?" e a Pendência com preço.

**Avaliação por seção:**
- **Manter:** o vínculo contrato → viagens → resultado (seções 4, 5 e 7), a lista "evitar" da seção 10 e o princípio "não precisa reformular depois".
- **Cortar:** a seção 2 (reduzir a período + cliente), a 3 (só fluxo de caixa e rentabilidade) e a 8 (uma lista só).
- **Reescrever:** abrir com "Ronaldo, 18 ônibus, pouco técnico, quer saber se paga a folha", incluir os números e rotular estimado e futuro.
