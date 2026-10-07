# Briefing: conselho sobre 4 módulos propostos para o Movia

## Pergunta da Isabela

"O que acha desses módulos para o projeto?"

1. **Contas bancárias e conciliação**
2. **Centro de custos**
3. **Parcelas e recorrências**
4. **Dados do rastreador (fase 2)**

Para cada um, o conselho deve dizer:

- se vale a pena;
- quando entra (protótipo/demo, MVP do software, fase 2 ou futuro);
- de que forma: módulo próprio ou recurso dentro de outro módulo;
- qual o risco ou o custo.

E responder: em que ordem?

## Contexto do produto

- **Movia:** SaaS **multiempresa** de gestão para empresas de **fretamento contínuo**, que transportam todos os dias funcionários de empresas clientes, sob contrato, em linhas e turnos. A meta é receita recorrente (assinatura) com várias empresas.
- **Cadeia do negócio:** contrato → linhas → viagens → medição mensal (regras do contrato, glosas por atraso ou viagem não realizada) → nota fiscal → a receber.
- **Cliente-piloto:** Irmãos Lessa, com 18 ônibus e 5 clientes. Cada cliente cobra de um jeito:
  - fixo por ônibus;
  - por viagem;
  - por km com mínimo;
  - fixo por tipo de veículo.
- **Usuário principal:** Ronaldo Lessa, diretor, mais velho e pouco técnico. Usa planilha, papel e WhatsApp e ainda não conhece o projeto. Há também perfis de administrativo/financeiro, tráfego/escala e oficina.
- **Desenvolvedora:** a Isabela, sozinha, em Java/Spring, com emprego e faculdade.
- **Fase atual:** protótipo no editor de design para abrir a conversa com o Ronaldo. Ainda não há código.
- **Restrições definidas por ela para o MVP:**
  - nada de GPS ou IoT;
  - nada de IA complexa;
  - nada de integração bancária ou contábil.

  Esses itens podem aparecer como "futuro". O Financeiro estava previsto para a fase 2 do software.
- **Direção mais recente da Isabela:** ela quer um módulo Financeiro com ar de "software empresarial moderno e sofisticado". Escreveu um prompt que, no último parágrafo, pede que o design já preveja a evolução para contas bancárias, conciliação, centro de custos, fluxo de caixa projetado, parcelas, recorrências e relatórios. Os 4 itens acima saíram dessa lista.

## Fatos dos dados fictícios relevantes para os 4 itens

**Banco**

- Saldo de hoje: R$ 248.400, "saldo consolidado das contas", informado à mão. Não há banco ligado.

**A pagar em 30 dias:** R$ 303.230.

| Categoria | O que entra |
|---|---|
| Pessoal | folha de R$ 143.900 (31 motoristas + 7 do escritório e da oficina) |
| Encargos | FGTS e INSS |
| Combustível | diesel de R$ 59.800 |
| Frota | rastreamento de R$ 1.620/mês; financiamento do ônibus 1010 (parcela 14/48); seguro da frota (parcela 7/12) |
| Manutenção | oficina (OS-0231 e OS-0236) e pneus |
| Administrativo | contador |

**A receber**

- Notas que nascem da medição mensal. A receita é por contrato, mas varia mês a mês por causa das glosas e das viagens extras.
- Há uma nota vencida.

**Rentabilidade e rateio**

- Rentabilidade estimada por contrato em setembro: de +7% a +11%, e o Hospital a −18,5%.
- Os custos são rateados: diesel por km, motoristas alocados, manutenção e veículo.
- A regra de rateio está "a confirmar".

**Rastreador**

- A empresa já paga um rastreador para os 18 veículos (R$ 1.620/mês). Cada veículo tem um código, como RAS-489807.
- Não se sabe o fornecedor, nem se ele tem API ou exportação, nem quais dados ele dá (posição, velocidade, freada brusca, ignição, odômetro).
- A Isabela quer que, no futuro, o usuário veja tudo de uma viagem: rota, tempo e incidentes, como freada brusca.

**Viagens**

- Hoje registram linha, horários previsto e real, ônibus, motorista, problemas e km.
- Há só um mês de dados (setembro/2026).

## Formato da resposta

Português do Brasil, de 150 a 300 palavras, direto, sem preâmbulo. Trate os 4 itens pelo número.
