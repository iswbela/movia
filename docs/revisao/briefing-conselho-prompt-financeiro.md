# Briefing: conselho sobre o prompt do módulo Financeiro (escrito pela Isabela)

## Pergunta

A Isabela escreveu o prompt abaixo para o editor de design gerar o módulo Financeiro do protótipo do Movia. Ela quer saber se o prompt é bom e o que mudar.

Avalie:

- o que manter;
- o que cortar;
- o que falta;
- o que reescrever.

Avalie também se o prompt vai produzir um design ótimo para este produto e este usuário, e não só um dashboard financeiro bonito.

## Intenção extra da Isabela

Ela escreveu isto numa mensagem interrompida, antes de pedir o conselho: "Vincule a ele contratos e viagens. Deixe o usuário ver todos os dados daquela viagem, incluindo rota, tempo, incidentes (freada brusca)".

## Contexto do produto

**O produto e o usuário**

- **Movia:** SaaS multiempresa para empresas de **fretamento contínuo** (transporte diário de funcionários de empresas clientes, sob contrato, em linhas e turnos).
  - Cadeia do negócio: contrato → linhas → viagens → medição mensal (calculada pelas regras do contrato, com glosas por atraso ou viagem não realizada) → nota fiscal → a receber.
- **Cliente-piloto:** Irmãos Lessa, 18 ônibus, 5 clientes.
- **Usuário principal:** Ronaldo Lessa, diretor, padrasto da Isabela. Mais velho, pouco técnico, cuida de tudo sozinho com planilha, papel e WhatsApp. **Ainda não sabe do projeto.**
- **Para que serve o protótipo:** é a abertura da conversa com ele ("fiz algo assim, me diga o que você realmente precisa"). A Isabela quer impressionar, não entregar algo "seco": "quero entregar uma razão para que ele abandone o analógico".
- **Filosofia definida antes:** assistente operacional, não ERP. A home responde "o que precisa de atenção hoje?". A Pendência (problema ou prazo) é a entidade central. O sistema sugere a solução, lembra o histórico e avisa pelo WhatsApp. "Rico, mas verdadeiro."

**Restrições**

- Desenvolvedora solo (Java/Spring), com emprego e faculdade.
- No MVP: nada de GPS, IoT, IA complexa ou integração bancária e contábil. Esses itens só aparecem como futuro.
- A empresa já paga um **rastreador** (R$ 1.620 por mês, 18 veículos); integrar a telemetria é futuro.
- O financeiro estava previsto para a fase 2 do software, mas entra agora no protótipo.

**Protótipo existente no editor de design** (páginas `.dc.html`):

- Home ("Bom dia, Ronaldo", "3 pontos precisam de atenção").
- Alertas.
- Escala (conflito → sugestão → prévia do WhatsApp).
- Viagens: módulo com gráficos, CRUD e abas Já aconteceram / Hoje / Marcadas. O componente de busca, filtros e tabela de Viagens é o padrão visual.
- Cadastros (Ônibus).
- Relatórios.
- Fluxo4: medição mensal da Pedra Alta, com glosas, abono, portal do cliente e registro de nota.

**Visual:** Manrope, cartões brancos, botões em grafite, vermelho só para vencido, texto de no mínimo 14 px.

## Dados fictícios disponíveis (coerentes entre si)

**Clientes, medição e notas**

- **Clientes e formas de cobrança:**
  - Pedra Alta: fixo por ônibus.
  - Vertente: por viagem.
  - Ferrovale: por km, com mínimo.
  - Atlas Log: fixo por tipo de veículo.
  - Hospital: por viagem.
- **Medição de setembro:** R$ 410.535 medidos; 1 de 5 medições com nota.
- **Glosa abonável:** R$ 150 na Pedra Alta.
- **Saldo hoje:** R$ 248.400, informado manualmente, sem banco.
- **A pagar em 30 dias:** R$ 303.230 (folha R$ 143.900, diesel, INSS, financiamento, seguro, oficina, pneus).
- **A receber:** 6 notas. A nota 1.282 da Atlas (R$ 24.200) está vencida desde 30/09.
- **Menor saldo projetado:** R$ 26,6 mil, entre 09 e 12/10. Feriado em 12/10; o dinheiro só entra em 13/10.

**Rentabilidade (custos rateados e estimados)**

| Cliente | Margem |
|---|---|
| Pedra Alta | +8,7% |
| Vertente | +11,2% |
| Ferrovale | +7,3% |
| Atlas | +11,2% |
| Hospital | −18,5% (custo dominado por 4 motoristas, que podem ser divididos com outras linhas: premissa a confirmar) |

**Outros dados**

- Reajuste da Atlas em 01/11.
- Há **só um mês de dados** (setembro de 2026). Não existem histórico de receitas e despesas de vários meses, categorias contábeis, centro de custo nem formas de pagamento.
- **Viagens registradas hoje:** linha, horários previsto e real, ônibus, motorista, problemas registrados e km. Não há trilha de GPS nem eventos de telemetria (freada brusca).

## Conclusões do conselho anterior sobre o Financeiro (mesmo projeto, dias atrás)

- O "ótimo" vem de profundidade e verdade, não de largura. Evitar um ERP de 5 abas.
- O financeiro vira "Pendência com preço": cobrar a nota vencida, enviar a medição parada, pedir abono, carta de reajuste.
- Caixa de 30 dias numa linha só, com feriados e "de onde veio" em cada número.
- Toda estimativa rotulada, com premissas editáveis ("esse custo está certo?").
- Cortar da demo: OFX, contador, régua de cobrança, 60/90 dias, margem por viagem e por ônibus, parte fiscal.
- A Isabela pediu um prompt com base nisso. Achou o nome da página proposta ("Dinheiro") péssimo. Depois escreveu o próprio prompt abaixo, mais clássico e "empresarial moderno e sofisticado".

## O prompt da Isabela (literal)

```
Crie o design completo do módulo Financeiro, mantendo integralmente a identidade visual, linguagem de interface, componentes, espaçamentos, tipografia e padrões já estabelecidos no sistema.
O objetivo é criar uma tela financeira moderna, clara e realmente útil para gestão, evitando excesso de cards, informações jogadas ou uma aparência de dashboard genérico.

1. Visão geral financeira
A tela inicial do módulo deve apresentar uma visão consolidada do período selecionado, permitindo entender rapidamente a situação financeira da empresa.
Priorizar: Receitas; Despesas; Resultado / saldo; Valores a receber; Valores a pagar; Fluxo de caixa; Evolução financeira ao longo do tempo.
Não transformar cada informação em um card gigante. Criar uma hierarquia visual clara, destacando apenas os indicadores mais importantes.

2. Filtro de período
O período deve ser um elemento central da tela.
Permitir selecionar: Hoje; Esta semana; Este mês; Mês anterior; Este trimestre; Este ano; Período personalizado.
Quando o período for alterado, todos os indicadores, gráficos e listagens relacionadas devem refletir o novo intervalo.
Também considerar filtros complementares quando fizer sentido, como: Contrato; Cliente; Categoria financeira; Tipo de movimentação; Status; Forma de pagamento.
Os filtros devem ser fáceis de encontrar e não ocupar espaço excessivo.

3. Gráficos financeiros
Criar visualizações que ajudem o gestor a interpretar os dados, e não apenas decorar a tela.
Considerar:
- Evolução de receitas e despesas: gráfico temporal; comparação entre receitas e despesas; possibilidade de identificar períodos de maior ou menor movimentação.
- Composição das receitas: mostrar de onde vem o faturamento; permitir agrupamento por contrato, cliente ou categoria.
- Despesas: distribuição das despesas por categoria; destacar as categorias que mais impactam o resultado.
- Fluxo de caixa: entradas; saídas; saldo acumulado.
Os gráficos devem possuir tooltips e permitir interação quando fizer sentido.

4. Integração com contratos
O financeiro deve ser pensado como parte de um sistema integrado, e não como um módulo isolado.
Uma movimentação financeira pode estar vinculada a um: Contrato; Cliente; Viagem; Manutenção; Veículo; Categoria; Centro de custo.
Por exemplo: um contrato de fretamento pode gerar uma receita recorrente. Esse contrato pode estar relacionado a diversas viagens realizadas e, indiretamente, a custos de manutenção e operação.
O design deve permitir visualizar essas relações sem deixar a tela confusa.
Ao visualizar uma receita relacionada a um contrato, por exemplo, deve ser possível acessar o contrato e entender sua origem.

5. Contratos e rentabilidade
Criar uma área ou visão que permita analisar o desempenho financeiro dos contratos.
Para cada contrato, considerar: Receita gerada; Custos associados; Despesas relacionadas; Resultado; Margem; Valores recebidos; Valores pendentes.
A ideia é permitir que o gestor responda facilmente: "Esse contrato está dando lucro?"
Se possível, utilizar indicadores visuais simples para facilitar essa interpretação.

6. Lista de movimentações
Criar uma área para visualizar as movimentações financeiras do período.
Cada registro deve apresentar: Data; Descrição; Tipo (receita ou despesa); Categoria; Valor; Status; Contrato relacionado, quando existir; Cliente relacionado, quando existir.
Permitir busca, filtros e ordenação.
A listagem deve permitir acessar os detalhes de uma movimentação.

7. Detalhamento financeiro
Ao abrir uma movimentação, apresentar seus detalhes e principalmente suas relações dentro do sistema.
Exemplo: Receita → Contrato X → Cliente Y → Viagens relacionadas → Período do contrato → Valores previstos → Valores recebidos → Valores pendentes.
O mesmo conceito deve funcionar para despesas relacionadas a manutenção, veículos, viagens ou outros custos operacionais.

8. Contas a receber e contas a pagar
Criar visões específicas para acompanhamento financeiro.
- Contas a receber: vencidas; vencendo; recebidas; valor total pendente.
- Contas a pagar: vencidas; próximas do vencimento; pagas; valor total pendente.
Utilizar status visuais claros, mas sem exagerar nas cores.

9. Visão gerencial
O módulo deve transmitir uma sensação de controle financeiro, não apenas de registro de transações.
O gestor deve conseguir entrar na tela e responder rapidamente:
- Quanto a empresa faturou?
- Quanto gastou?
- Qual foi o resultado?
- O faturamento está crescendo ou diminuindo?
- Quais contratos geram mais receita?
- Quais contratos são mais rentáveis?
- Quanto tenho para receber?
- Quanto tenho para pagar?
- Quais despesas estão impactando mais o resultado?
- Como está o fluxo de caixa?

10. Experiência e hierarquia
Evitar: excesso de cards; dezenas de números competindo pela atenção; gráficos desnecessários; tabelas gigantes logo no início; informações sem relação entre si; aparência de sistema contábil antigo; visual excessivamente colorido.
Priorizar: hierarquia visual; espaço em branco; informação contextual; gráficos simples e elegantes; filtros intuitivos; navegação entre entidades relacionadas; ações claras; consistência com o restante do sistema.
O resultado deve parecer um software empresarial moderno e sofisticado, capaz de atender tanto uma consulta rápida quanto uma análise financeira mais aprofundada.
Crie a tela pensando em uma evolução futura do módulo, permitindo posteriormente adicionar recursos como contas bancárias, conciliação bancária, centro de custos, fluxo de caixa projetado, parcelas, recorrências e relatórios financeiros sem precisar reformular toda a arquitetura visual.
```

## Formato da resposta

Português do Brasil, de 150 a 300 palavras, direto, sem preâmbulo. Cite seções do prompt pelo número quando útil.
