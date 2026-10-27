---
id: 047c
titulo: Ver as infrações da jornada no ponto e nos Alertas
status: em_revisao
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
**Como testar à mão** (perfil local, com o seed e o AFD importado como na 047a):
1. Entre como `patricia.moura@exemplo.com.br`, abra Ponto, setembro, e importe o AFD (`python scripts/gerar_afd_ficticio.py --dia AAAA-MM-DD`, ver a 047a). O script imprime os casos novos: descanso curto (Paulo Barbosa em D-6), intervalo curto e extra acima de 2 h (Márcio Costa e Ronaldo Cavalcante num dia de folga).
2. Na lista: o cartão "Infrações" com a contagem do mês filtra a lista (clicar de novo tira o filtro); o chip "Só com infração" faz o mesmo; a linha mostra o selo vermelho "N infrações", e "Em dia" só aparece sem pendência e sem infração.
3. No espelho do Paulo: o contador "Infrações" na faixa de totais e o selo "Descanso curto" no dia D-6. Na gaveta do dia, o aviso vermelho com a frase (com D = 06/10/2026): "Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de 29/09 às 07:10). Mínimo: 11:00.". No dia incompleto do Caio, o aviso termina com "Complete o dia para checar as infrações."; no dia fora do ponto do Ademir, o aviso diz as horas da viagem e da batida ("A viagem das HH:MM às HH:MM termina depois da saída batida às HH:MM.").
4. Alertas: com D = hoje no gerador, o descanso curto do Paulo cai nos últimos 7 dias e aparece na Atenção, chip "jornada", "Descanso curto em dd/mm — Paulo Barbosa", com "Ver espelho", que abre o espelho com a gaveta do dia. Corrija a saída das 21:20 de D-7 para 18:40 (047b): a infração some do espelho e dos Alertas. `julio.ramos@…` (tráfego) não vê a linha.
5. Configurações (admin), "Jornada dos motoristas": os cinco limites novos, com validação e histórico ("Direção contínua: 04:00 → 03:30"); a mudança vale na próxima leitura do espelho e dos Alertas.

**Decisões tomadas**
- **Descanso (RN-1): o maior descanso das 24 horas antes de cada entrada, a mesma regra da Fadiga (`CalculoDoDescanso`), medida pelas batidas.** Medir só entre jornadas marcaria todo dia quem faz a dupla pegada com a volta à noite e a ida cedo (na massa, 4 motoristas com 7:50 entre 22:00 e 05:50, que descansam 13:10 no meio do dia): a espera entre as pegadas conta como descanso na Fadiga (ADR-036) e na Lei 13.103 (as 11 h em 24 h podem ser fracionadas). O mínimo é o de `LimitesDaFadiga` (o mesmo número que já corta as jornadas na 047a). Vale o pior do dia, uma infração por dia. Não se confere a janela que pega uma jornada incompleta (não se sabe onde ficam os intervalos dela), nem a que começa antes da primeira batida conhecida (sem dados, nada se afirma). A frase mostra de onde a onde foi o maior descanso.
- **Direção contínua (RN-2):** as viagens realizadas (018f, as mesmas do espelho) se encadeiam enquanto a pausa entre uma e outra for menor que a pausa mínima (30 min); o tempo vai da saída da primeira à chegada da última, com as pausas curtas dentro, como no design ("Dirigiu 4:10 … das 04:45 às 08:55" com 5 min de pausa). Mais que o limite (4:00) é infração, no dia da primeira viagem. Vale também no dia incompleto (não depende das batidas).
- **Intervalo curto (RN-3) e extra (RN-4):** "jornada" é o trabalhado do dia (a soma dos pares, como no design); o intervalo é o maior entre dois pares do dia; sem nenhum, a frase diz "nenhum intervalo". Os limites são estritos: 6:00 exatas não pedem intervalo e 2:00 exatas de extra não são infração. A extra é a do dia, útil ou domingo. Com isso, a jornada noturna da massa (Bruno Carvalho, 21:00 às 05:30, sem intervalo) também aparece como "Intervalo curto".
- **Limites [HIPÓTESE]:** cinco campos novos na seção "Jornada dos motoristas" (mesma versão e mesmo histórico): direção contínua, pausa que zera a direção, intervalo mínimo, jornada acima da qual o intervalo é obrigatório (6:00, também configurável) e extra máxima no dia. A tela antiga (sem os campos) não apaga os limites: o que não vem fica como está. O selo do extra segue o limite ("Extra acima de 2 h", "Extra acima de 1:30").
- **Alertas (RN-6):** fonte nova (`ponto.InfracoesNosAlertas`, uma `FonteDeAlertas`), como as preventivas e os avisos: a Fadiga ainda não está nos Alertas (a 045b está em rascunho), então não havia padrão dela para seguir. Categoria "jornada" (o chip já existia como "Em breve", no design com o texto "jornada acima do limite"), grupo **Atenção**, depois dos documentos, das preventivas e dos avisos: não entra no cartão "Vencimentos" do Início (que conta Vencido e Crítico), mas entra no número do sino. Os últimos 7 dias são hoje e os 6 anteriores; do dia mais recente para o mais antigo. Texto "Descanso curto em 30/09 — Paulo Barbosa", prazo "Infração de jornada" e o dia embaixo; sem pendência de prazo nem tratativa; "Ver espelho" leva a `/ponto/<motorista>?mes=AAAA-MM&dia=AAAA-MM-DD`, que abre o espelho com a gaveta do dia. A frase vai no `detalhe` (e no `title` do link).
- **Quem vê:** administrador, administrativo e diretor, como o Ponto. O tráfego e a manutenção não veem as linhas de jornada nos Alertas (a Fadiga não está nos Alertas para o tráfego, então vale a regra do Ponto).
- **Viagem fora do ponto com as horas:** a frase sai do backend (`ViagemNaTela.motivo`): "termina depois da saída batida às …", "começa antes da entrada batida às …", as duas, "passa pelo intervalo das … às …", "fica fora dos horários batidos" e "não tem batida de ponto no dia".
- **AFD fictício:** os casos novos entram sem mudar a numeração (NSR) das marcações da 047a, para o arquivo novo não duplicar batidas num banco que já importou o antigo: as 8 marcações novas vão no fim (NSR 2.778 a 2.785) e a batida do descanso curto troca só a hora (num banco que já tinha o arquivo antigo, ela continua 18:40 e o descanso curto não aparece: recrie o banco ou ajuste a batida pela 047b). Agora são 2.741 batidas reconhecidas (eram 2.733). A direção contínua não está no AFD (sai das viagens, que o AFD não cria); o teste com o seed acrescenta três viagens realizadas encadeadas do Márcio em 12/09.

**Desvios do design:** o selo da lista usa o ícone de "x" no círculo (o design não tem ícone; cor + ícone + texto, PROMPT-DEV §7); o texto do descanso diz "antes da entrada das 07:10", não "antes da volta das 18:05" (o ponto mede pelas batidas, não pelas viagens). Sem "Exportar" nem fechamento (047d).

**Testes por critério**
- CA-1: `CalculoDoPontoTest.ca1_047c_…` (9:50 nas 24 h, selo e frase; sem o caso, nada; a espera da dupla pegada conta como descanso; o mínimo é o da Fadiga; janela com dia incompleto não se confere); `InfracoesDoPontoComOSeedTest.ca01_…` (Paulo, 30/09, com a massa); `infracoes.spec.ts` "CA-1 e RN-7" e "CA-1 a CA-4"; e2e `ponto-047c.spec.ts`.
- CA-2: `CalculoDoPontoTest.ca2_047c_…` (4:35 com pausas de 10 min; pausa de 30 min zera; o caso do design, 4:10, com a viagem fora do ponto); `InfracoesDoPontoComOSeedTest.ca02_…` (viagens encadeadas do Márcio em 12/09); `infracoes.spec.ts` "CA-1 a CA-4" e "RN-7".
- CA-3: `CalculoDoPontoTest.ca3_047c_…` (7:00 com 0:40; sem intervalo; 6:00 não pede); `InfracoesDoPontoComOSeedTest.ca03_…` (Márcio, 07/09); `infracoes.spec.ts`.
- CA-4: `CalculoDoPontoTest.ca4_047c_…` (2:30; 2:00 no limite não é infração); `InfracoesDoPontoComOSeedTest.ca04_…` (Ronaldo, 07/09); `infracoes.spec.ts`.
- RN-5: `CalculoDoPontoTest.rn5_047c_…`; `InfracoesDoPontoComOSeedTest.ca04b_…`; `infracoes.spec.ts` "RN-5".
- RN-7 (viagem fora do ponto com as horas): `CalculoDoPontoTest.rn7_047c_…` e `ca2_047c_rn7_…`; `InfracoesDoPontoComOSeedTest.ca04c_…`; `infracoes.spec.ts` "RN-7".
- CA-5: `InfracoesDoPontoComOSeedTest.ca05_…` (contagem por motorista na lista e no espelho); `infracoes.spec.ts` "CA-5" (cartão que filtra, selo, "Só com infração"); `ponto.spec.ts` (cartões e colunas); e2e.
- CA-6: `InfracoesDoPontoComOSeedTest.ca06_…` (só a infração dos últimos 7 dias, na Atenção, categoria "jornada", com o espelho no dia; o sino conta) e `ca06b_…` (tráfego e manutenção não veem); `alertas.spec.ts` "047c CA-6" (chip, "Ver espelho" com `?mes=&dia=`); `infracoes.spec.ts` "CA-6" (`?dia=` abre a gaveta); e2e.
- CA-7: `InfracoesDoPontoComOSeedTest.ca07_…` (a correção da 047b tira a infração do espelho, da lista e dos Alertas); e2e (desfazer as batidas tira as infrações dos Alertas).
- CA-8: `InfracoesDoPontoComOSeedTest.ca08_…` (a empresa B não vê nada da A, nem nos Alertas; o tráfego recebe 403) e `ca06b_…`; e2e "047c CA-8".
- Limites nas Configurações: `ConfiguracoesApiTest.jornada047c_…` (padrões, validação, histórico, a tela antiga não apaga); `InfracoesDoPontoComOSeedTest.zz_…` (o limite novo muda a infração na próxima leitura); `CalculoDoPontoTest.rn_047c_…`; `configuracoes.spec.ts` "047c".

**Verificação (26/10/2026):** backend compilado (`mvnw test-compile`), `ModulosTest` (fronteiras do Modulith) e os testes sem banco do ponto (`CalculoDoPontoTest`, 24 de 24; `AjustesDoPontoTest`; `LeitorDeAfdTest`) verdes. Frontend: lint e build verdes; testes 1.176 de 1.177 (a falha é `alertas.spec.ts`, 033a CA-4, a da `main`, pela data vencida). **Não rodaram** os testes com banco (Testcontainers: `InfracoesDoPontoComOSeedTest`, `PontoComOSeedTest`, `AjustesDoPontoComOSeedTest`, `ConfiguracoesApiTest`, `AlertasComOSeedTest`) nem o ponta a ponta (`ponto-047c.spec.ts`, `alertas.spec.ts`), porque o Docker Desktop estava parado na máquina; os casos esperados da massa foram conferidos por uma simulação do cálculo sobre o AFD novo (só Paulo 30/09, Márcio 07/09, Ronaldo 07/09 e Bruno 05/09). Rodar `scripts/verificar.sh` antes do merge.

**Débitos técnicos**
- O sino e a tela de Alertas recalculam as infrações dos 7 dias a cada leitura (6 consultas por empresa). Se pesar, dá para guardar em cache por empresa e dia.
- A direção contínua usa só as viagens realizadas; o tempo dirigindo fora de viagem (deslocamento para a garagem) não entra.
- A 047d precisa da contagem de infrações por motorista na planilha: ela já está em `Totais.infracoes`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
