# Briefing para o conselho — módulo Financeiro do Movia

## Pergunta da Isabela

"Isso basta? Não quero ser só suficiente. Quero ser ótima."

O conselho deve avaliar a proposta de módulo Financeiro (seção 3) e dizer o que a levaria de "boa" a "excelente", sem perder as restrições (seção 2).

## 1. Contexto do produto

- **Movia:** sistema de gestão para empresas de **fretamento contínuo**, que transportam todos os dias os funcionários de empresas clientes, sob contrato, em linhas fixas e por turno. A meta é ser um SaaS multiempresa com assinatura recorrente.
- **Cliente-piloto:** Irmãos Lessa. O diretor, Ronaldo Lessa, é mais velho e pouco técnico, cuida de tudo sozinho com planilha, papel e WhatsApp, e **ainda não sabe do projeto**. O protótipo existe para abrir a conversa com ele.
- **Filosofia:** assistente operacional, não ERP. A home responde "o que precisa de atenção hoje?". A entidade central é a **Pendência** (problema ou prazo), com responsável e histórico. O sistema **sugere a solução**, **lembra o histórico** e **avisa pelo WhatsApp**. "Rico, mas verdadeiro": telas cheias, mas só com coisas da operação dele.
- **Já desenhado no protótipo (editor de design):**
  - **Home:** pontos de atenção, diário do dia, "O sistema percebeu" e resumo no WhatsApp.
  - **Alertas** (prazos).
  - **Escala:** conflito do ônibus 1009 → sugestão do 1007 → prévia do WhatsApp → enviar.
  - **Viagens:** CRUD com gráficos e as abas Já aconteceram / Hoje / Marcadas.
  - **Cadastros:** Ônibus, com ficha viva e importação de planilha.
  - **Relatórios:** operação do mês, com "enviar relatório ao cliente".
  - **Fluxo4:** medição mensal da Pedra Alta.
- **Dados fictícios coerentes** (setembro/2026; relógio da demo: 06/10/2026, 06:40):
  - 5 clientes: Pedra Alta (fixo por ônibus/mês), Vertente (por viagem), Ferrovale (por km com mínimo), Atlas Log (fixo por tipo de veículo), Hospital Vida Plena (por viagem).
  - 18 ônibus; 1.379 de 1.384 viagens realizadas; pontualidade de 99,1%; R$ 410.535 medidos, com 1 de 5 medições faturada.
  - Medição da Pedra Alta: R$ 233.020, com uma glosa abonável de R$ 150.
  - Hospital: receita de R$ 22.320 contra custo de R$ 26.443 (−18,5%).
  - NF 1.282 da Atlas Log, de R$ 24.200, vencida em 30/09.
  - Saldo hoje de R$ 248.400; a pagar em 30 dias, R$ 303.230.
  - Reajuste da Atlas Log em 01/11.

## 2. Restrições

- Desenvolvedora solo (Java/Spring), com emprego e faculdade.
- No MVP: nada de GPS, IoT, IA complexa, integração contábil ou bancária. Isso só pode aparecer como futuro.
- O financeiro estava planejado para a **fase 2** do software. Agora entra no **protótipo** para mostrar qualidade ao diretor.
- O usuário é pouco técnico: não pode virar ERP contábil.

## 3. Proposta atual (feita pelo assistente)

**Corrente:** contrato → linhas e turnos → viagens (o que rodou de fato) → medição (o mês calculado pelas regras do contrato) → nota fiscal → a receber → recebido. Do outro lado, ônibus + viagens + problemas → custos → **resultado** por contrato, linha, ônibus e viagem.

**Vínculos propostos:**

- contrato ↔ cliente, signatários, versões no tempo e anexos;
- contrato ↔ tabela de preços e regras (tolerância, glosas, reajuste);
- contrato ↔ exigências (idade máxima, ar-condicionado), respeitadas pela Escala;
- linha ↔ contrato;
- viagem ↔ item da medição, com prova;
- viagem ↔ custo (diesel estimado por km × consumo real do ônibus, hora do motorista, km vazio);
- viagem ↔ problema (explica a glosa e permite abono);
- ônibus ↔ custos fixos e variáveis (custo por km);
- problema ↔ custo do conserto;
- medição ↔ nota fiscal ↔ a receber ↔ recebido;
- abastecimento e conserto ↔ contas a pagar;
- multa ↔ motorista e viagem.

O contrato tem versões no tempo: a medição usa a versão vigente na data de cada viagem.

**"Por onde o ônibus andou", sem GPS:** linha planejada + horários reais + pontos com embarque registrado + km inicial e final + problemas. Isso gera a **"prova da viagem"**, anexada à medição quando há contestação. No futuro, a trilha do rastreador que a empresa já paga.

**Telas (Financeiro ▸ Visão geral · Contratos · Medições · Contas · Resultado):**

1. **Visão geral:**
   - medido → faturado → recebido;
   - caixa projetado em 30, 60 e 90 dias, com aviso de saldo baixo;
   - cartão "Dinheiro esquecido";
   - a receber vencendo, em atraso e a pagar na semana.
2. **Ficha do contrato:**
   - quem assinou e quando, com o PDF;
   - linha do tempo de aditivos;
   - "cláusula que vira regra" (trecho da cláusula ao lado da regra que o sistema aplica);
   - resultado de 12 meses;
   - ações: aditivo, aplicar reajuste, relatório ao cliente, renovar.
3. **Medições:**
   - cálculo automático a partir das viagens;
   - cada item abre a viagem com a prova;
   - abono de glosa com justificativa;
   - status até "recebida";
   - contestação item a item.
4. **Contas:**
   - a receber nasce da medição faturada;
   - régua de cobrança com prévia de WhatsApp ou e-mail (D-3, D+1, D+7);
   - a pagar por categoria, vinculado à origem (diesel ← abastecimento, oficina ← conserto, financiamento ← ônibus);
   - conciliação por arquivo OFX;
   - pacote do mês para o contador.
5. **Resultado:**
   - margem por contrato, linha, ônibus e viagem;
   - simulador de preço ("para empatar, o hospital teria que cobrar R$ 214 por viagem; hoje cobra R$ 180");
   - custo por km e "vale manter ou trocar o ônibus?".

**Diferenciais:**

1. **"Dinheiro esquecido":** glosa abonável, reajuste não comunicado, nota fiscal em atraso, contrato com prejuízo, cada item com um botão de ação.
2. **Impacto financeiro na decisão da Escala:** "usar o 1008, sem ar-condicionado, arrisca glosa de R$ 650; usar o 1010 evita".
3. **Custo de um problema:** conserto + diesel do reserva + glosa evitada.
4. **Carta de reajuste pronta,** com o índice informado pelo usuário.
5. **Prova da viagem** na medição.
6. **Preço sugerido para viagem extra.**

**Parte fiscal:** [validar com o contador] fretamento intermunicipal ou interestadual costuma usar CT-e OS (ICMS), e dentro do município, NFS-e (ISS). No MVP, só registrar a nota e anexar; emissão no futuro. Não construir contabilidade nem folha.

**Prioridade:**

- **Na demo:** visão geral com "Dinheiro esquecido", ficha do contrato, medição ligada às viagens, resultado com simulador e uma frase de glosa na Escala.
- **No software:** fase 2. A estrutura de contrato (regras e versões) e os dados de viagem, abastecimento e conserto precisam ser guardados desde o MVP.
