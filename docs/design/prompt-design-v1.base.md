# Prompt de design v1 — Movia (só as telas principais)

> **Como usar:** copie a partir de "INÍCIO DO PROMPT" e anexe o `dados-ficticios-design.json`. As demais telas ficam para a v2 (`PROMPT-DESIGN.md`, versão completa).

---

## INÍCIO DO PROMPT

## 1. Objetivo

Você é designer de produto sênior, com experiência em sistemas de gestão B2B para usuários não técnicos.

Desenhe o **protótipo navegável do Movia**: um SaaS multiempresa para empresas de **fretamento contínuo** (transporte diário de funcionários de empresas clientes, sob contrato). O protótipo será mostrado ao diretor da **Irmãos Lessa**, o cliente-piloto. Ele cuida de tudo sozinho, usa planilha, papel e WhatsApp, não é técnico e vive no celular.

O objetivo é **descoberta**: ele deve reconhecer a própria rotina nas telas. Por isso:

- desenhe **só as 8 telas listadas**, em alta fidelidade;
- não crie outras telas; menus para módulos futuros podem aparecer, mas desabilitados;
- a hipótese de cada tela vai só nas anotações, nunca visível na tela;
- a seção 6 prevalece sobre o JSON anexo; onde faltar dado, invente algo coerente e marque "ilustrativo" na anotação.

## 2. Glossário (use estes termos na interface)

- **Linha**: trajeto fixo de um bairro até o cliente, com pontos de embarque.
- **Turno**: horário de trabalho dos funcionários do cliente.
- **Viagem**: **ida** (leva quem entra no turno) ou **volta** (traz quem sai); pode ser regular ou **extra**.
- **Escala**: quem dirige e qual veículo faz cada viagem.
- **Prefixo**: número interno do ônibus (ex.: 1009), usado no lugar da placa.
- **Medição**: fechamento mensal por contrato (viagens realizadas, extras, atrasos) que gera o valor a faturar.
- **Glosa**: desconto por viagem não realizada ou atraso; pode ser **abonada** com justificativa.

## 3. Princípios e visual

- **Mais fácil que planilha + WhatsApp**: no máximo 3 toques do painel até qualquer ação.
- **Linguagem do dono**: "Ônibus 1009 quebrou na linha 302", nunca jargão de sistema.
- **Status sempre com cor + ícone + texto.** Cores:
  - verde: ok;
  - azul: em andamento;
  - cinza: programada;
  - cinza-azulado: aviso;
  - amarelo: ≤30 dias;
  - laranja: ≤15 dias;
  - vermelho: vencido ou bloqueante.
- **Formatos pt-BR:** dd/mm/aaaa, 24h, R$ 1.234,56.
- Visual sóbrio e utilitário, com alto contraste. Marca **Movia** discreta e logo do cliente no topo.
- **App do motorista:** tema escuro entre 18h e 6h e botões de pelo menos 48 px.

## 4. As 8 telas

### 1. Painel do dia (celular 390 e desktop 1440)

- Faixa "**Precisa de você agora**": os 3 conflitos bloqueantes e a quebra ({{OC_QUEBRA}}), cada um com o botão da ação.
- Viagens de hoje, com linha do tempo do dia e a marca do "agora" (06:40).
- Mapa com os 4 veículos em viagem.
- Frota, motoristas, alertas e setembro. No resultado de setembro, deixe claro que só 1 de 5 medições foi faturada.
- Use exatamente os rótulos e números do bloco "Painel do dia" da seção 6.
- Tocar num número abre a lista filtrada.
- **Hipótese:** ele abre isto todo dia antes das 6h.

### 2. Escala do dia (desktop 1440 e celular 390)

- **Desktop:** quadro com uma linha por linha de ônibus e colunas por horário (04h–01h), cada viagem num bloco, e painel lateral com veículos e motoristas livres.
- **Celular:** conflitos no topo e viagens por horário.
- **Conflitos** (texto na seção 6):
  - **CF-1** ônibus 1009 em manutenção, ainda escalado;
  - **CF-2** {{MOT_TOXICO}} com toxicológico vencido. Na viagem em curso, a ação é "Afastar após a chegada"; na das {{HORA_NOITE_TOX}}, trocar por {{FOLGUISTA1}};
  - **CF-3** viagem extra sobreposta. Trocar pela van 1018 com {{FOLGUISTA2}};
  - **CF-4** aviso de idade do 1002.
- **Ações:** "Aplicar sugestão" (1 clique), trocar motorista ou veículo, e "Enviar alterações" com prévia da mensagem de WhatsApp aos motoristas afetados.
- **Regras:**
  - bloco com conflito fica vermelho;
  - motorista ou veículo com documento vencido não entra em nova viagem;
  - resolver um conflito tira o alerta do painel.
- **Hipótese:** a escala hoje é feita no papel ou numa planilha e mandada por WhatsApp.

### 3. Vencimentos e alertas (desktop 1440 e celular 390)

- Os alertas da seção 6, agrupados por severidade (vencido, crítico, atenção, aviso) e filtráveis por categoria.
- **Ações:** marcar "em andamento" com responsável e anexar o documento renovado, o que tira o alerta.
- **Hipótese:** hoje os vencimentos ficam na cabeça do diretor.

### 4. Medições do mês, lista e detalhe (desktop 1440)

- **Lista de setembro:** 5 contratos com status Rascunho → Em conferência → Enviada → Aprovada → Faturada.
- **Detalhe do CT-2024-007:**
  - itens do cálculo;
  - lista das viagens que geraram glosa, com "Abonar" (justificativa obrigatória) só na marcada "pode ser abonada";
  - total recalculado na hora.
- **Ações:** "Gerar PDF para o cliente" (com prévia), "Enviar ao cliente" e "Registrar nota fiscal".
- **Hipótese:** fechar o mês leva dias de planilha e é onde se perde dinheiro.

### 5. Portal do cliente, só o trecho "Aprovar medição" (desktop)

Renata Duarte (Mineração Pedra Alta) vê o resumo da medição e clica em "Aprovar" ou "Contestar com comentário".

### 6 a 8. App do motorista (celular 390)

O personagem é **{{MOT_APP}}**: linha 401, viagem das {{HORA_APP}}, micro 1012.

- **6. Hoje:** cartões grandes com as viagens do dia e o aviso "Seu curso de transporte coletivo vence em 03/11".
- **7. Checklist e início:**
  - itens com OK/Problema, e foto quando há problema;
  - itens graves (pneus, freios, luzes, portas, extintor) bloqueiam "Iniciar viagem";
  - depois, km inicial e o botão **Iniciar viagem**.
- **8. Viagem em andamento** (duas variações):
  - **ida:** pontos em ordem e embarque por QR do crachá ou pela lista;
  - **volta:** conferência única na portaria;
  - banner "Sem internet — 3 registros aguardando envio";
  - com o veículo em movimento, só 4 botões grandes de ocorrência rápida (Atraso, Quebra, Acidente, Passageiro).

## 5. Fluxos clicáveis

1. **Diretor no celular:** Painel → CF-1 → escala → "Aplicar sugestão" (1007) → "Enviar alterações" → volta ao painel com 2 conflitos.
2. **Documento vencido:** alerta do toxicológico (tela 3) → escala → "Afastar após a chegada" na viagem em curso → trocar a das {{HORA_NOITE_TOX}} por {{FOLGUISTA1}} → "Enviar alterações".
3. **Fechamento do mês:** Medições → CT-2024-007 → abonar a glosa permitida → total recalculado (valor na seção 6) → PDF → enviar → portal do cliente aprova → registrar a NF 1.285 → "Faturada".

## 6. Dados (use exatamente estes)

{{DADOS}}

## 7. Entregar

- As 8 telas, nas resoluções indicadas.
- Os 3 fluxos clicáveis.
- Componentes básicos com nomes consistentes: selo de status, cartão de alerta, bloco de viagem, modal de confirmação com motivo e banner sem conexão.
- Anotações com regras e hipóteses.
- Uma lista curta de dúvidas.

## FIM DO PROMPT
