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

- Faixa "**Precisa de você agora**": os 3 conflitos bloqueantes e a quebra (OC-0405), cada um com o botão da ação.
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
  - **CF-2** Rogério Campos com toxicológico vencido. Na viagem em curso, a ação é "Afastar após a chegada"; na das 21:05, trocar por Adriano Gomes;
  - **CF-3** viagem extra sobreposta. Trocar pela van 1018 com Anderson Rodrigues;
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

O personagem é **Thiago Santos**: linha 401, viagem das 07:05, micro 1012.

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
2. **Documento vencido:** alerta do toxicológico (tela 3) → escala → "Afastar após a chegada" na viagem em curso → trocar a das 21:05 por Adriano Gomes → "Enviar alterações".
3. **Fechamento do mês:** Medições → CT-2024-007 → abonar a glosa permitida → total recalculado (valor na seção 6) → PDF → enviar → portal do cliente aprova → registrar a NF 1.285 → "Faturada".

## 6. Dados (use exatamente estes)

### Relógio da demonstração

Terça-feira, **06/10/2026, 06:40**. Todas as telas refletem esse momento.

### Painel do dia — rótulos e números exatos

- **Viagens hoje:** 53 — 10 concluídas · 4 em andamento · 39 programadas · 2 com atraso acima da tolerância
- **Escala:** 4 conflitos (3 bloqueantes, 1 aviso)
- **Frota:** 15 de 18 aptos (4 em viagem, 11 livres agora) · 2 em manutenção · 1 parado por documento
- **Motoristas:** 31 — 26 escalados · 2 reserva · 2 folga · 1 férias
- **Ocorrências abertas:** 3
- **Alertas:** 4 vencidos · 5 críticos · 6 atenção · 3 avisos
- **Setembro/2026:** valor medido R$ 410.535,00 (1 de 5 medições faturada) · pontualidade 99,1%
- **Próximos 30 dias:** a receber R$ 410.618,00 (+ R$ 24.200,00 em atraso) · a pagar R$ 303.230,00 · saldo hoje R$ 248.400,00

### Linhas

| Linha | Nome | Contrato | km | Duração | Veículo padrão | Pontos (+ portaria) | Motorista por turno |
|---|---|---|---|---|---|---|---|
| 101 | Contagem (Eldorado) → Mina Pedra Alta | CT-2024-007 | 62 | 75 min | 1001 | 4 | A: Ademir Pereira; B: Cícero Valadares; C: Fernando Martins |
| 102 | BH (Barreiro) → Mina Pedra Alta | CT-2024-007 | 48 | 65 min | 1002 | 4 | A: Gustavo Araújo; B: Reginaldo Tavares; C: Elaine Fonseca |
| 103 | Nova Lima (Centro) → Mina Pedra Alta | CT-2024-007 | 31 | 45 min | 1003 | 3 | A: José Rezende; B: Joaquim Nascimento; C: Rogério Campos |
| 104 | Itabirito (Centro) → Mina Pedra Alta | CT-2024-007 | 14 | 30 min | 1004 | 3 | A: Ricardo Vieira; B: Rodrigo Pinto; C: Marcos Nogueira |
| 201 | Sete Lagoas (Centro) → Fábrica Vertente | CT-2025-002 | 12 | 30 min | 1013 | 3 | 1º: Kátia Dias; 2º: Caio Barros |
| 202 | Prudente de Morais → Fábrica Vertente | CT-2025-002 | 22 | 35 min | 1014 | 3 | 1º: Robson Bittencourt; 2º: Leandro Fernandes |
| 301 | Betim (Centro) → Ferrovale | CT-2023-011 | 28 | 40 min | 1005 | 3 | 1º: Márcio Costa; 2º: Sabrina Silva |
| 302 | Contagem (Cidade Industrial) → Ferrovale | CT-2023-011 | 22 | 40 min | 1009 | 4 | 1º: Vinícius Lima; 2º: Bruno Carvalho |
| 303 | Igarapé → Ferrovale | CT-2023-011 | 25 | 40 min | 1006 | 3 | 1º: Ronaldo Cavalcante; 2º: Valdir Machado |
| 401 | BH (Estação Vilarinho) → CD Atlas | CT-2025-009 | 24 | 45 min | 1012 | 3 | ADM: Thiago Santos |
| 402 | Contagem (Centro) → CD Atlas | CT-2025-009 | 11 | 25 min | 1016 | 2 | ADM: Paulo Barbosa |
| 501 | BH (Estação Central) → Hospital Vida Plena | CT-2026-001 | 10 | 35 min | 1017 | 3 | Diurno: Hélio Correia; Noturno: Wellington Teixeira |

### Frota (18 veículos)

| Prefixo | Placa | Tipo | Modelo | Ano | Lugares | km atual | Consumo 30d (km/l) | Status agora | Linha padrão |
|---|---|---|---|---|---|---|---|---|---|
| 1001 | GWK4R35 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2019 | 44 | 664.567 | 2,6 | Em viagem | 101 |
| 1002 | RSZ0D11 | onibus | Mercedes-Benz O-500 U / Caio Millennium | 2018 | 46 | 652.086 | 2,65 | Em viagem | 102 |
| 1003 | QOM3A20 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2021 | 44 | 420.046 | 2,54 | Em viagem | 103 |
| 1004 | RVP0A95 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2022 | 46 | 340.578 | 2,13 | Disponível | 104 |
| 1005 | GNQ3F55 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2020 | 44 | 501.869 | 2,68 | Disponível | 301 |
| 1006 | RWH3D25 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2019 | 46 | 689.096 | 2,6 | Disponível | 303 |
| 1007 | GOX9M96 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2023 | 46 | 270.377 | 2,67 | Disponível | reserva |
| 1008 | GKK7F82 | onibus | Mercedes-Benz O-500 U / Caio Millennium | 2016 | 46 | 858.833 | 2,61 | Disponível | reserva |
| 1009 | HDP0R23 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2017 | 46 | 778.310 | 2,6 | Em manutenção | 302 |
| 1010 | QCC1Y66 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2024 | 46 | 241.086 | 2,66 | Disponível | reserva |
| 1011 | PFG9J23 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2018 | 46 | 721.312 | 2,62 | Parado — documento vencido | reserva |
| 1012 | PXF0N11 | micro | Volare W9 Fly | 2022 | 30 | 279.491 | 4,07 | Disponível | 401 |
| 1013 | ROF5Q39 | micro | Volare W9 Fly | 2019 | 30 | 466.762 | 4,17 | Disponível | 201 |
| 1014 | RVM0Z47 | micro | Volare V8L | 2020 | 32 | 428.390 | 4,1 | Disponível | 202 |
| 1015 | QSR9C94 | micro | Volare W9 Fly | 2021 | 30 | 333.629 | 4,23 | Em manutenção | reserva |
| 1016 | PDP2Q11 | van | Renault Master Executive | 2023 | 16 | 218.195 | 7,47 | Disponível | 402 |
| 1017 | PMX1X30 | van | Renault Master Executive | 2021 | 16 | 287.853 | 7,74 | Em viagem | 501 |
| 1018 | GJK8Y81 | van | Renault Master Executive | 2024 | 16 | 143.263 | 7,35 | Disponível | reserva |

### Motoristas fora da escala de hoje

- Luiz Batista — folga (Equipe 12x36 do Hospital Vida Plena — folga hoje)
- Sérgio Quintino — folga (Equipe 12x36 do Hospital Vida Plena — folga hoje)
- Adriano Gomes — ativo (Folguista / reserva — sem escala fixa)
- Anderson Rodrigues — ativo (Folguista / reserva — sem escala fixa)
- Rafael Freitas — ferias (Férias de 21/09 a 20/10/2026)

Personagens: **Thiago Santos** é o motorista do app (linha 401, viagem 015 às 07:05, micro 1012; curso de transporte coletivo vence em 03/11/2026). **Paulo Barbosa** está com 47 h na semana (limite 44 h).

### Viagens de hoje que já começaram ou têm problema

| Viagem | Linha | Turno | Sentido | Saída prev. | Chegada prev. | Real | Veículo | Motorista | Status | Pass. | Observação |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 001 | 202 | 1º | ida | 04:15 | 04:50 | 04:18→04:50 | 1014 | Robson Bittencourt | Concluída | 25/28 |  |
| 002 | 201 | 1º | ida | 04:20 | 04:50 | 04:21→04:50 | 1013 | Kátia Dias | Concluída | 26/27 |  |
| 003 | 101 | A | ida | 04:35 | 05:50 | 04:33→05:50 | 1001 | Ademir Pereira | Concluída | 32/35 |  |
| 004 | 102 | A | ida | 04:45 | 05:50 | 04:45→06:04 | 1002 | Gustavo Araújo | Concluída | 32/35 | atraso 14 min |
| 005 | 103 | A | ida | 05:05 | 05:50 | 05:07→05:47 | 1003 | José Rezende | Concluída | 34/37 |  |
| 006 | 301 | 1º | ida | 05:10 | 05:50 | 05:10→05:52 | 1005 | Márcio Costa | Concluída | 37/39 |  |
| 007 | 302 | 1º | ida | 05:10 | 05:50 | 05:10→06:31 | 1007 | Vinícius Lima | Concluída | 32/36 | atraso 41 min; começou no 1009, terminou no 1007 |
| 008 | 303 | 1º | ida | 05:10 | 05:50 | 05:11→05:54 | 1006 | Ronaldo Cavalcante | Concluída | 34/34 |  |
| 009 | 104 | A | ida | 05:20 | 05:50 | 05:21→05:47 | 1004 | Ricardo Vieira | Concluída | 33/33 |  |
| 010 | 101 | C | volta | 06:05 | 07:20 | 06:08→— | 1001 | Fernando Martins | Em andamento | 34/35 | 44% do trajeto, chega às 07:24 |
| 011 | 102 | C | volta | 06:05 | 07:10 | 06:06→— | 1002 | Elaine Fonseca | Em andamento | 37/40 | 53% do trajeto, chega às 07:14 |
| 012 | 103 | C | volta | 06:05 | 06:50 | 06:05→— | 1003 | Rogério Campos | Em andamento | 37/38 | conflito CF-2; 78% do trajeto, chega às 06:52 |
| 013 | 104 | C | volta | 06:05 | 06:35 | 06:03→06:39 | 1004 | Marcos Nogueira | Concluída | 35/35 |  |
| 014 | 501 | Diurno | ida | 06:15 | 06:50 | 06:16→— | 1017 | Hélio Correia | Em andamento | 10/12 | 71% do trajeto, chega às 06:54 |
| 015 | 401 | ADM | ida | 07:05 | 07:50 | — | 1012 | Thiago Santos | Programada | —/25 | viagem do app do motorista |
| 031 | 302 | 2º | ida | 14:10 | 14:50 | — | 1009 | Bruno Carvalho | Programada | —/40 | conflito CF-1 |
| 034 | 302 | 1º | volta | 15:05 | 15:45 | — | 1009 | Vinícius Lima | Programada | —/36 | conflito CF-1 |
| 037 | 402 | ADM | volta | 18:05 | 18:30 | — | 1016 | Paulo Barbosa | Programada | —/13 | conflito CF-3 |
| 042 | 103 | C | ida | 21:05 | 21:50 | — | 1003 | Rogério Campos | Programada | —/38 | conflito CF-2 |
| 051 | 302 | 2º | volta | 23:53 | 00:33 | — | 1009 | Bruno Carvalho | Programada | —/40 | conflito CF-1 |
| 053 | 402 | ADM | volta | 17:40 | 18:20 | — | 1016 | Paulo Barbosa | Programada | —/12 | conflito CF-3; EXTRA |

As demais 32 viagens de hoje estão programadas e sem problema (lista completa no JSON).

Viagem 007 em dois trechos: 1009 de 05:10 a 05:28 (7 km, quebrou no ponto 2); 1007 de 06:05 a 06:31 (16 km). Aparece no histórico dos dois veículos.

### Conflitos da escala de hoje

- **CF-1 — veiculo_indisponivel (bloqueante)**: Ônibus 1009 está em manutenção (OS-0241) e continua escalado em 3 viagens da linha 302. Sugestão do sistema: Trocar para o ônibus 1007 (reserva, 46 lugares, 2023 — atende a idade máxima de 10 anos do contrato).
- **CF-2 — documento_vencido (bloqueante)**: Rogério Campos está com o exame toxicológico vencido desde 05/10/2026, está dirigindo agora (volta do turno C, linha 103, chegada prevista às 06:52) e está escalado hoje às 21:05. Sugestão do sistema: Viagem em curso: não dá para trocar no meio do trajeto — confirmar a chegada e afastar até o exame. Viagem das 21:05: escalar o folguista Adriano Gomes.
- **CF-3 — sobreposicao (bloqueante)**: Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: a extra das 17:40–18:20 e a volta regular das 18:05. Sugestão do sistema: Fazer a extra com a van 1018 (reserva) e o folguista Anderson Rodrigues.
- **CF-4 — idade_veiculo (aviso)**: Ônibus 1002 (2018) completa 8 anos — limite do contrato CT-2024-007 (Mineração Pedra Alta). Planejar substituição até 31/12/2026 (regra a confirmar no contrato). Sugestão do sistema: Avaliar o 1010 (2024) para a linha 102.

### Ocorrências

| Nº | Quando | Tipo | Gravidade | Veículo | Status | Descrição |
|---|---|---|---|---|---|---|
| OC-0406 | 06/10 06:04 | atraso | media | 1002 | aberta | Trânsito intenso no Anel Rodoviário (acidente na pista). Chegada 14 min após o previsto — acima da tolerância do contrato (10 min). |
| OC-0405 | 06/10 05:28 | quebra | alta | 1009 | em_tratamento | Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 (Av. Babita Camargos, 800). 21 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados nos pontos 3 e 4. Guincho acionado. |
| OC-0404 | 06/10 04:31 | passageiro | baixa | 1013 | aberta | Passageiro da lista não estava no ponto Bairro Progresso. Motorista aguardou 3 min e seguiu. |
| OC-0403 | 05/10 22:41 | objeto_esquecido | baixa | 1003 | resolvida | Mochila preta esquecida no ônibus 1003 (linha 103). Guardada na garagem. |
| OC-0402 | 03/10 14:12 | avaria | media | 1006 | resolvida | Retrovisor direito quebrado em manobra no pátio do cliente (Ferrovale). |
| OC-0401 | 01/10 06:18 | atraso | media | 1001 | resolvida | Chuva forte na BR-040, atraso de 22 min (linha 101). |

### Alertas (central de vencimentos)

| Severidade | Alerta | Vence em | Dias |
|---|---|---|---|
| Vencido | Licença/vistoria de fretamento (órgão estadual — a confirmar) — Veículo 1011 | 30/09/2026 | -6 |
| Vencido | Exame toxicológico — Rogério Campos | 05/10/2026 | -1 |
| Vencido | Alinhamento e balanceamento — veículo 1003 (vencida há 1.200 km) | — | — |
| Vencido | Revisão de freios — veículo 1015 (vencida há 150 km) | — | — |
| Crítico (≤15 dias) | Indicar condutor da multa MUL-030 (veículo 1013) | 09/10/2026 | 3 |
| Crítico (≤15 dias) | Seguro APP/RC — Veículo 1003 | 15/10/2026 | 9 |
| Crítico (≤15 dias) | Certidão de regularidade do FGTS (CRF) — Empresa | 18/10/2026 | 12 |
| Crítico (≤15 dias) | CNH — Sabrina Silva | 20/10/2026 | 14 |
| Crítico (≤15 dias) | Indicar condutor da multa MUL-031 (veículo 1004) | 20/10/2026 | 14 |
| Atenção (≤30 dias) | Aferição do cronotacógrafo — Veículo 1006 | 28/10/2026 | 22 |
| Atenção (≤30 dias) | CRLV (licenciamento 2026) — Veículo 1014 | 31/10/2026 | 25 |
| Atenção (≤30 dias) | Reajuste anual (IPCA) do contrato CT-2025-009 — Atlas Log | 01/11/2026 | 26 |
| Atenção (≤30 dias) | Curso de transporte coletivo de passageiros — Thiago Santos | 03/11/2026 | 28 |
| Atenção (≤30 dias) | Troca de óleo do motor e filtros — veículo 1005 (faltam 420 km) | — | — |
| Atenção (≤30 dias) | Jornada de Paulo Barbosa: 47 h na semana (limite 44 h) e intervalo curto entre jornadas | — | — |
| Aviso (planejamento) | Contrato CT-2025-002 — Laticínios Vertente vence: iniciar renovação | 31/12/2026 | 86 |
| Aviso (planejamento) | Ônibus 1002 atinge a idade máxima do contrato CT-2024-007 (8 anos) | 31/12/2026 | 86 |
| Aviso (planejamento) | Consumo do ônibus 1004 caiu 18% nos últimos 30 dias (2,13 km/l; referência 2,6) | — | — |

### Medição de setembro/2026

| Contrato | Cliente | Previstas | Realizadas | Não realiz. | Extras | Atrasos | Pontualidade | Valor | Status |
|---|---|---|---|---|---|---|---|---|---|
| CT-2024-007 | Mineração Pedra Alta | 720 | 716 | 4 | 3 | 7 | 99,0% | R$ 233.020,00 | Em conferência |
| CT-2025-002 | Laticínios Vertente | 208 | 207 | 1 | 2 | 2 | 99,0% | R$ 44.935,00 | Enviada ao cliente |
| CT-2023-011 | Metalúrgica Ferrovale | 252 | 252 | 0 | 0 | 3 | 98,8% | R$ 85.680,00 | Aprovada pelo cliente |
| CT-2025-009 | Atlas Log — Centro de Distribuição | 84 | 84 | 0 | 1 | 0 | 100,0% | R$ 24.580,00 | Faturada (NF 1.284) |
| CT-2026-001 | Hospital Vida Plena | 120 | 120 | 0 | 4 | 1 | 99,2% | R$ 22.320,00 | Rascunho |

Detalhe da medição CT-2024-007 (em conferência):

- Valor mensal — 4 veículos × R$ 58.500,00: R$ 234.000,00
- Viagens extras — 3 × R$ 890,00: R$ 2.670,00
- Glosa — 4 viagens não realizadas × R$ 650,00: -R$ 2.600,00
- Glosa — 7 atrasos acima da tolerância × R$ 150,00: -R$ 1.050,00
- **Total: R$ 233.020,00**

Viagens que geraram glosa (clicáveis no detalhe):

- 02/09/2026 — V-20260902-028 — linha 103, turno A, volta — não realizada — Via interditada pela polícia (manifestação) — glosa R$ 650,00
- 05/09/2026 — V-20260905-006 — linha 104, turno A, ida — não realizada — Pneu furado na saída da garagem — glosa R$ 650,00
- 08/09/2026 — V-20260908-010 — linha 101, turno C, volta — não realizada — Quebra do veículo sem reserva disponível a tempo — glosa R$ 650,00
- 09/09/2026 — V-20260909-023 — linha 104, turno B, ida — atraso de 39 min — Chuva forte — glosa R$ 150,00
- 12/09/2026 — V-20260912-029 — linha 103, turno C, ida — atraso de 23 min — Saída atrasada da garagem — glosa R$ 150,00
- 17/09/2026 — V-20260917-009 — linha 104, turno A, ida — não realizada — Motorista faltou sem aviso — glosa R$ 650,00
- 18/09/2026 — V-20260918-040 — linha 101, turno C, ida — atraso de 22 min — Desvio por obra — glosa R$ 150,00
- 20/09/2026 — V-20260920-005 — linha 101, turno C, volta — atraso de 29 min — Trânsito intenso — glosa R$ 150,00
- 24/09/2026 — V-20260924-013 — linha 104, turno C, volta — atraso de 38 min — Acidente na via — glosa R$ 150,00
- 29/09/2026 — V-20260929-048 — linha 103, turno B, volta — atraso de 23 min — Passageiro passou mal no trajeto — glosa R$ 150,00
- 30/09/2026 — V-20260930-043 — linha 104, turno C, ida — atraso de 26 min — Bloqueio na via (obra) autorizado pelo cliente — glosa R$ 150,00 — **pode ser abonada**

No fluxo 4, abone a glosa de 30/09/2026: o total passa de R$ 233.020,00 para **R$ 233.170,00**. A próxima nota fiscal é a **NF 1.285**.


## 7. Entregar

- As 8 telas, nas resoluções indicadas.
- Os 3 fluxos clicáveis.
- Componentes básicos com nomes consistentes: selo de status, cartão de alerta, bloco de viagem, modal de confirmação com motivo e banner sem conexão.
- Anotações com regras e hipóteses.
- Uma lista curta de dúvidas.

## FIM DO PROMPT
