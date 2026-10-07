# Respostas anônimas do conselho: módulo Financeiro

Contexto: veja `docs/revisao/briefing-conselho-financeiro.md`.

## Resposta A

**Tese:** a proposta basta. Fica ótima quando o dinheiro vira "pendência com solução" dentro da home. O fosso competitivo é a "cláusula que vira regra": um ERP genérico não entende "fixo por ônibus", "km com mínimo" ou "glosa por ar-condicionado".

1. **Caixa que propõe a saída.**
   - Saldo de R$ 248.400 contra R$ 303.230 a pagar em 30 dias deixa um buraco de R$ 54.830.
   - O aviso deve dizer: "cobrar a NF 1.282 da Atlas (R$ 24.200) cobre 44% do buraco", com o botão de cobrança ao lado.
2. **"Dinheiro esquecido" como placar.**
   - Um número no topo: R$ 24.200 + R$ 150 + R$ 4.123/mês do Hospital = R$ 28.473, fora o reajuste da Atlas.
   - Cada ação resolvida zera uma linha.
   - Argumento comercial: "a mensalidade se paga no primeiro item".
3. **Aprovação da medição pelo cliente, por link sem login, item a item, com a prova da viagem.** O gargalo é o ciclo medir → aprovar → faturar (só 1 de 5 medições está faturada).
4. **Renovação como dossiê.**
   - A carta de reajuste já sai com 99,1% de pontualidade como argumento.
   - Aviso 60 dias antes do vencimento, com a margem de 12 meses ao lado.
5. **Simulador vira proposta comercial para novos clientes,** com margem-alvo.

**Momento uau:** o WhatsApp das 06:40 diz "tem R$ 28.473 para recuperar". Em seguida, a Escala mostra "usar o 1008 arrisca glosa de R$ 650".

**Semente de SaaS:** guardar o custo por km normalizado permite, no futuro, um benchmark anônimo entre empresas.

**Prioridade na demo:** itens 1, 2 e 3.

## Resposta B

**Falha fatal:** é um ERP financeiro com verniz de assistente. São 5 telas, 12 vínculos, 6 diferenciais, OFX, régua de cobrança, pacote do contador e versionamento de contrato. Isso contradiz as próprias restrições. Ótimo é menos coisa, verdadeira.

1. **A prova da viagem depende de dados que ninguém registra hoje** (km, embarque por ponto). A demo promete o que o MVP não entrega.
2. **Precisão falsa.**
   - O −18,5% do Hospital e os "R$ 214 para empatar" saem de estimativas.
   - Se estiver 10% errado, perde-se a credibilidade de tudo.
   - Cada número estimado precisa de premissa visível e editável.
3. **O "Dinheiro esquecido" abre com troco** (R$ 150 é 0,06% da medição). O que ele não vê é o caixa:
   - buraco de cerca de R$ 54,8 mil em 30 dias;
   - 4 de 5 medições sem faturar (R$ 410.535 medidos).

   A visão geral deveria abrir por isso.
4. **Incoerências.**
   - "Sem integração bancária", mas com conciliação OFX.
   - Parte fiscal "a validar", mas presente.
   - A margem é mostrada sem definir qual perfil pode ver.
5. **O motor de regras é subestimado:** 5 formas de cobrança e versões no tempo.

**Para chegar ao ótimo:**

- 3 telas: Visão geral, Medição e Contas.
- Um laço impecável: Pedra Alta, medição → nota → cobrança → recebido.
- 3 achados de valor alto: caixa, reajuste e medições não faturadas.
- Rotular estimativas.
- Testar um mês real dele no papel antes da demo.

## Resposta C

**Veredito:** é boa demais para uma demo, não de menos.

**Ótimo por pouco:**

- "Dinheiro esquecido" (4 linhas com botões);
- medição do Fluxo4 com clique no item → viagem → prova estática, e abono;
- simulador do Hospital com um controle deslizante (confira: 26.443 ÷ 124 = R$ 213,25, arredondado para R$ 214);
- carta de reajuste com modelo de texto e índice digitado;
- frase de glosa na Escala.

**Caro demais para o valor (cortar ou deixar como futuro):**

- conciliação OFX e pacote do contador;
- régua de cobrança completa (mostrar só a prévia D+1 da NF 1.282);
- caixa de 60/90 dias (dados inventados);
- margem em 4 dimensões, "trocar o ônibus?", multas, preço de viagem extra e parte fiscal;
- a aba Contas inteira.

**Ordem no protótipo (5 rodadas):**

1. Visão geral com "Dinheiro esquecido".
2. Medição da Pedra Alta com prova e abono.
3. Resultado só do Hospital, com simulador.
4. Ficha da Atlas: cláusula que vira regra + carta de reajuste.
5. Frase de glosa na Escala.

**Software:**

- **MVP:** só guardar os dados (contrato com regras e vigência, km, abastecimento, conserto, problema ↔ viagem).
- **Fase 2, nesta ordem:**
  1. motor de medição com 3 estratégias configuráveis;
  2. "Dinheiro esquecido";
  3. resultado por contrato;
  4. régua de cobrança e contas.

**Atalho da demo:** abrir em "Dinheiro esquecido" → abonar os R$ 150 → mostrar a mesma glosa como frase na Escala. Dinheiro achado em 3 cliques.

## Resposta D

**Para ele, ótimo é menos tela e mais frase:** ele quer saber se vai sobrar dinheiro.

**O que ele entende de cara:**

- a NF vencida;
- a glosa abonável;
- "o 1008 arrisca glosa de R$ 650";
- a carta de reajuste com a data chegando;
- o simulador do Hospital ("isso eu quero": é a conta que ele faz no caderno e nunca fecha).

**O que confunde:**

- os termos régua D-3/D+1/D+7, OFX, pacote do contador, CT-e OS/ICMS/NFS-e e "versões no tempo";
- "medido → faturado → recebido" (três palavras parecidas);
- "1 de 5 medições faturada" sem explicação;
- 5 abas, que parecem ERP;
- margem por viagem e custo por km, que são termos de consultor.

**O que gera desconfiança:**

- O saldo de R$ 248.400: "de onde saiu?". Sem banco integrado, alguém digitou.
- O −18,5% depende de estimativa: cada número precisa de "como cheguei nisso".
- O "a pagar" não cita **salário de motoristas nem impostos**, que são o maior gasto.
- "Prova da viagem" sem GPS: "o cliente aceita?".

**Para chegar ao ótimo:**

1. Uma frase no topo: "Esta semana entram R$ X e saem R$ Y; falta cobrar a Atlas".
2. Cada número com "de onde veio".
3. Nomes na língua dele: "Dinheiro esquecido", "Quanto cada contrato deixa".
4. O jargão de cobrança vira "avisar o cliente que atrasou" (mensagem de WhatsApp pronta).
5. Na demo, só o que ele reconhece.

## Resposta E

**A pergunta está errada:** "basta?" mede cobertura. Ótimo é ele ler uma frase verdadeira sobre o próprio dinheiro que ele não sabia.

**O trabalho real do dinheiro:**

1. Chegar vivo até sexta (caixa).
2. Garantir que o que rodou vira o que ele recebe (vazamento).

Margem por viagem e "trocar o ônibus?" são perguntas de analista.

**O número que a proposta enterra:**

- Buraco de R$ 54.830 em 30 dias.
- R$ 410.535 medidos e só 1 de 5 medições faturada; a Pedra Alta é 57% disso.
- O "dinheiro esquecido" de verdade é tempo: medição parada vira caixa atrasado.

**Reorganizar a partir desse princípio:**

1. **O financeiro vira Pendência com preço,** não um módulo de 5 abas: faturar medição, cobrar NF, abonar glosa, enviar carta de reajuste.
2. **Caixa de 30 dias em uma linha na Home.** 60/90 dias ficam para depois.
3. **Uma única tela de profundidade: a Ficha do contrato,** com a "cláusula que vira regra", o momento "o sistema leu meu contrato".
4. **Cortar da demo:** OFX, pacote do contador, margem por viagem e por ônibus, preço de extra e régua de cobrança.
5. **Honestidade antes de brilho:** rotular o −18,5% como estimativa e perguntar "esse custo está certo?". Um número que ele corrige na sua frente abre a conversa.

**Teste do ótimo:** em 5 minutos, ele reconhece um dinheiro parado, e tudo é real ou está rotulado como estimativa.
