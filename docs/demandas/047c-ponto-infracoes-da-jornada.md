---
id: 047c
titulo: Ver as infrações da jornada no ponto e nos Alertas
status: em_desenvolvimento
prioridade: MVP
depende_de: [047a, 033a, 045]
telas: ["Ponto: selos de infração na lista e no espelho", "Alertas (033a)"]
perfis: [administrador, administrativo, diretor]
criada_em: 2026-10-23
---

# 047c — Infrações da jornada

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A Lei 13.103/2015 (CLT 235-C e CTB 67-C) limita a jornada e a direção do motorista. Uma infração vira passivo trabalhista e risco de acidente. A 047a já calcula o dia; falta dizer o que passou do limite.

## Objetivo
O RH vê, em cada dia e no resumo do mês, as infrações da jornada, e as do mês corrente aparecem nos Alertas.

## Regras de negócio
Calculadas na leitura sobre as batidas válidas (047a/b) e as viagens realizadas. Limites por empresa em "Jornada dos motoristas" (Configurações), padrões _[HIPÓTESE]_:
- **RN-1 Descanso entre jornadas** menor que o mínimo da Fadiga (`fadiga.LimitesDaFadiga`, 11:00). Usa o mesmo número, não um segundo.
- **RN-2 Direção contínua:** mais de 04:00 dirigindo sem pausa de 30 min, contando as viagens realizadas encadeadas (pausas menores que 30 min não zeram a conta).
- **RN-3 Intervalo curto:** jornada acima de 06:00 sem nenhum intervalo de 01:00 ou mais.
- **RN-4 Extra acima do limite:** mais de 02:00 de extra no dia.
- **RN-5** Dia incompleto não gera RN-3 nem RN-4 (não há total); mostra "Complete o dia para checar as infrações".
- **RN-6 Alertas:** cada infração dos últimos 7 dias vira um item nos Alertas ("Infração de jornada"), sem tratativa: abre o espelho no dia. Some quando um ajuste (047b) a desfaz.
- **RN-7** Cada infração tem uma frase com os números, ex.: "Dirigiu 4:35 sem pausa de 30 min (das 05:10 às 09:45). Limite: 4:00."

## Critérios de aceite
- **CA-1** Dado o motorista da massa com 9:50 de descanso, Então o dia mostra o selo "Descanso curto" com a frase da RN-7.
- **CA-2** Dado um dia com 4:35 de direção sem pausa, Então aparece "Direção contínua".
- **CA-3** Dado um dia de 7:00 com intervalo de 0:40, Então aparece "Intervalo curto".
- **CA-4** Dado um dia com 2:30 de extra, Então aparece "Extra acima de 2 h".
- **CA-5** A lista do mês mostra a contagem de infrações por motorista e o filtro "Só com infração".
- **CA-6** Nos Alertas aparece a infração dos últimos 7 dias, e o clique abre o espelho no dia.
- **CA-7** Quando um ajuste desfaz a infração, ela some do espelho e dos Alertas.
- **CA-8** (isolamento e permissão) como na 047a.

## Fora do escopo
Bloquear a escala por jornada (a 045b já bloqueia pelo descanso), tempo de espera, multa da infração.

## Perguntas em aberto
- [ ] (não) A convenção muda os 4 h de direção ou os 2 h de extra? — diretor.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V67__ponto_limites_da_jornada.sql:** `ponto_regra` ganha cinco colunas com padrão e CHECK de faixa: direção contínua (240 min), pausa que zera a direção (30), intervalo mínimo (60), jornada que pede o intervalo (360) e extra máxima no dia (120). A tabela já tem `empresa_id`, RLS forçado e versão; os limites entram na mesma seção "Jornada dos motoristas" das Configurações, com a mesma versão e o mesmo histórico. Reversível (comentário "Para desfazer").
- **Backend (`ponto`):** `RegrasDaJornada.Regras` ganha os cinco limites. `CalculoDoPonto` passa a devolver as infrações de cada dia, na leitura, sem gravar nada:
  - RN-1 descanso: o maior descanso medido pelas batidas válidas nas 24 h antes de cada entrada do dia (a mesma regra da Fadiga, com o mesmo mínimo de `LimitesDaFadiga`);
  - RN-2 direção contínua: as viagens realizadas encadeadas, com as pausas menores que a pausa mínima sem zerar a conta;
  - RN-3 intervalo curto e RN-4 extra acima do limite, só no dia completo (RN-5).
  Cada infração leva o selo e a frase com os números (RN-7). A lista do mês e o espelho somam as infrações por motorista; a gaveta do dia traz as frases, e o aviso "Viagem fora do ponto" ganha as horas da viagem e da batida.
- **Alertas (RN-6):** `InfracoesNosAlertas`, uma `documentos.FonteDeAlertas` do módulo `ponto` (como as preventivas e os avisos), categoria "jornada", grupo Atenção, com as infrações dos últimos 7 dias e o link para o espelho no dia. Sem pendência de prazo. Só administrador, administrativo e diretor; o tráfego e a manutenção não veem.
- **Configurações:** cinco campos novos na seção "Jornada dos motoristas" (validação, histórico "Direção contínua: 04:00 → 03:30").
- **Frontend:** cartão "Infrações" que filtra, chip "Só com infração" e selo "N infrações" na lista; selos vermelhos por dia e o contador "Infrações" no espelho; avisos vermelhos na gaveta; o espelho abre a gaveta do dia com `?dia=`; nos Alertas, a categoria "jornada" deixa de ser "Em breve" e a linha leva a "Ver espelho".
- **Dados de teste:** `scripts/gerar_afd_ficticio.py` ganha os casos de descanso curto (9:50, Paulo Barbosa, 30/09), intervalo curto (7:00 com 0:40) e extra de 2:30; a direção contínua sai das viagens, que o AFD não cria: o teste com o seed acrescenta as viagens encadeadas.
- **Riscos:** o cálculo dos Alertas lê as batidas e as viagens dos últimos dias a cada abertura do sino; o descanso perto de um dia incompleto não é conferido (não se sabe onde ficam os intervalos).
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
