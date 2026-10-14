---
id: 015a
titulo: Escala do dia só para ver, com os conflitos calculados
status: concluida
trilha: rapida
depende_de: [018a, 014b, 011a, 011b, 019a]
telas: ["PROMPT-DESIGN A2 Escala do dia e §11 Conflitos da escala de hoje", "docs/design/prototipo/Escala.dc.html (quadro, Alertas de hoje, Livres agora)", "Painel v2.dc.html, faixa Precisa de você agora (A1)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V29 (era V22; a V23 entrou antes e V24 a V28 estão reservadas)
criada_em: 2026-10-09
---

# 015a — Escala do dia só para ver, com os conflitos calculados

## Objetivo
O tráfego e o diretor abrem a "Escala do dia" e veem quem dirige o quê hoje, num quadro por linha e horário, com os conflitos que o sistema calcula na hora e quem está livre. Os conflitos bloqueantes sobem para "Precisa de você agora" na Home. Nada é alterado.

## O que a tela mostra
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, `movia.dia_da_massa` = 06/10/2026, às 06:40, como na 018a).
- **Rota** `/escala` [HIPÓTESE]. No menu, "Operação" vira grupo com "Escala do dia" e "Ocorrências" (023), como no `prompts-design.md`; quem entrar primeiro cria o grupo.
- **Cabeçalho:** "Operação · Escala do dia", título "Quem dirige o quê hoje" e "Hoje · ter 06/10". Chips: "53 viagens · 10 concluídas · 4 em andamento · 39 programadas · N bloqueantes". Sem "Amanhã", "Copiar para amanhã", "Publicar amanhã", "Enviar alterações" e "publicada ontem por…".
- **Quadro** (Escala.dc.html): grupos por cliente, com os turnos do contrato; uma fileira por linha (código, nome e veículo padrão da 014b); colunas de 04h a 01h e a marca "agora · HH:MM". Cada viagem de D (`ViagensDaEmpresa.doDia`) é um bloco da saída à chegada prevista, com o veículo, "sentido turno", "E" na extra e "+N min" no atraso. Cores do A2: verde concluída, azul em andamento, cinza programada, **vermelho com "!"** quando está num conflito bloqueante.
- **Clicar num bloco** abre "Viagem selecionada": nº, linha, horário, motorista, veículo, os conflitos daquela viagem e "Ver viagem" (`/viagens/:id`). Sem "Trocar motorista" e sem "Trocar veículo".
- **Alertas de hoje:** um cartão por conflito, com o rótulo, o texto da RN-3 e as viagens. Sem sugestão e sem "Aplicar sugestão".
- **Livres** (RN-5): veículos com tipo, lugares, ano e situação; motoristas com "Pode dirigir"; abaixo, "Fora hoje" com folga e férias.
- **Massa em D:** 2 conflitos bloqueantes:
  - **CF-2:** Rogério Campos, viagens 012 (em andamento) e 042;
  - **CF-3:** Paulo Barbosa e a van 1016, viagens 053 e 037.

  O CF-1 (1009) só aparece com a 024 (RN-2). O CF-4 não é calculado (RN-6).
- **Livres em D:**
  - veículos 1007, 1008, 1010, 1015 e 1018 aptos, e o 1011 "Parado (documento)";
  - motoristas Adriano Gomes e Anderson Rodrigues;
  - fora hoje: Luiz Batista e Sérgio Quintino (folga) e Rafael Freitas (férias até 20/10/2026).
- **Estados:** carregando (esqueleto do quadro); erro ou sem conexão com "Tentar de novo"; dia sem viagens: "Nenhuma viagem hoje." [HIPÓTESE no texto]; sem conflitos: "Nenhum conflito na escala de hoje." [HIPÓTESE]; sem permissão: tela "Acesso não autorizado" (007).

## Cartão na Home
Itens de "Precisa de você agora" (lugar `PRECISA_DE_VOCE`, ADR-027), um por conflito bloqueante, para administrador, diretor, administrativo e tráfego:
- rótulo "Bloqueante · escala" (veículo ou motorista) ou "Bloqueante · horário" (sobreposição), severidade `BLOQUEANTE`, texto da RN-3, ação "Ver na escala" [HIPÓTESE: o design diz "Resolver na escala", que é da 015b], rota `/escala`, `desde` = saída prevista da primeira viagem do conflito.
- Nenhum bloco novo. "Escalados, reserva, folga e férias" do cartão Motoristas continuam fora (RN-7).

## Regras
- **RN-1** Conflitos são **calculados na leitura** a partir das viagens de D com status programada ou em andamento. Viagem concluída, cancelada ou não realizada não entra (o trecho do 1009 na 007 não gera conflito). Nada é gravado. _(fonte: plano §7; HANDOFF §6, regra 2; [HIPÓTESE] nos status)_
- **RN-2** **Veículo indisponível:** o veículo da viagem está "Parado (documento)" (011a) ou "Na oficina" (024, RN-3, pela consulta pública dela). Se a 015a entrar antes da 024, "Na oficina" fica de fora, e a 024 o liga ao entrar. Com as duas, o seed gera o CF-1: 1009 em 031, 034 e 051. _(fonte: HANDOFF §5 e §6, regra 2; 024)_
- **RN-3** Um conflito por veículo, por motorista e por par de viagens sobrepostas. Textos [HIPÓTESE]:
  - "Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53)." Parado: "está parado (documento vencido)";
  - "Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).";
  - "Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30)." Com só um em comum, cita só ele.
- **RN-4** **Motorista "Não pode dirigir"** (011b). **Sobreposição:** mesmo veículo ou mesmo motorista em duas viagens cujos intervalos [saída prevista, chegada prevista) se cruzam; encostar (chegada = saída) não conta [HIPÓTESE]. A chegada pode passar da meia-noite. Na massa, só o par 053/037 se cruza (conferido nas 53 viagens). Se o `Resumo` da 018a não tiver a chegada prevista, o dev o amplia.
- **RN-5** **Livres:** veículos e motoristas **ativos** sem viagem programada ou em andamento em D [HIPÓTESE: o design diz "Livres agora" e conta 11 veículos, que inclui quem está entre duas viagens]. O veículo mostra a situação da frota; indisponíveis vão por último, esmaecidos. Motorista com ausência em D vai para "Fora hoje".
- **RN-6** **Fora do cálculo nesta demanda** [HIPÓTESE]: idade do veículo (CF-4, "regra a confirmar no contrato"), jornada acima do limite (a massa não tem a jornada no banco) e motorista de folga ou férias escalado. A tela não mostra o chip "aviso".
- **RN-7** **V22: ausência do motorista**: tipo folga ou férias, início, fim e observação, com `empresa_id`, RLS forçado e índice começando por `empresa_id`. Seed `scripts/gerar_seed_escala.py`, datas relativas a D como na 018a:
  - Luiz Batista e Sérgio Quintino: folga em D;
  - Rafael Freitas: férias de D−15 a D+14, que dá 21/09 a 20/10/2026.

  Fonte: `motoristas[].status` e `observacao` da massa. Só leitura; o cadastro das ausências fica para a 015b.
- **RN-8** Perfis: administrador, diretor, administrativo e tráfego veem a tela. Manutenção, motorista e cliente recebem 403, e o item não aparece para eles. _(fonte: PROMPT-DESIGN §3)_

## Critérios de aceite
- **CA-1** (quadro) Dado `diretor.lessa@exemplo.com.br` e o seed em D, Quando abre "Escala do dia", Então vê 5 grupos de cliente, 12 fileiras, 53 blocos e os chips "53 · 10 · 4 · 39 · 2 bloqueantes". O bloco da 007 mostra 1007, verde, com "+41 min", e o da 053 tem "E". Clicar na 012 mostra Rogério Campos, 1003, o conflito e "Ver viagem".
- **CA-2** (conflitos da massa) Dado o mesmo diretor, Então "Alertas de hoje" tem exatamente CF-2 (012 e 042) e CF-3 (053 e 037), com os textos da RN-3. Os blocos 012, 042, 053 e 037 estão vermelhos; 031, 034 e 051 não estão (sem a 024). Não há CF-4. Nenhuma linha é gravada em tabela nenhuma.
- **CA-3** (calculado pelas regras) Dado um teste que põe o 1011 na viagem 015, Então surge "Ônibus 1011 está parado (documento vencido) e continua escalado em 1 viagem: 015 (07:05).". Dado a 012 marcada como concluída, Então o CF-2 cita só a 042. Dado `dia_da_massa` = 16/10/2026 (seguro do 1003 vencido), Então surge o conflito do 1003 em 012, 022, 028, 042 e 048. Dado a 024 na `main`, Então surge o CF-1 com 031, 034 e 051.
- **CA-4** (livres) Dado o diretor, Então "Livres" mostra os veículos 1007, 1008, 1010, 1015, 1018 e, por último, o 1011 "Parado (documento)"; os motoristas Adriano Gomes e Anderson Rodrigues; e "Fora hoje" com Luiz Batista (folga), Sérgio Quintino (folga) e Rafael Freitas ("Férias até 20/10/2026").
- **CA-5** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem a tela e não há botão de ação. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API da escala, Então recebem 403, e o item "Escala do dia" não aparece no menu deles.
- **CA-6** (isolamento) Dado as empresas A e B criadas no teste, A com duas viagens sobrepostas do mesmo motorista e uma ausência, Quando um usuário de B abre a escala e o Início, Então não vê conflito, viagem, ausência nem nome de A. `CatalogoRlsTest` cobre a tabela nova.
- **CA-7** (cartão na Home) Dado o diretor no Início, Então "Precisa de você agora" ganha "Bloqueante · escala" (Rogério Campos) e "Bloqueante · horário" (Paulo Barbosa e 1016), com "Ver na escala" levando a `/escala`, além dos itens de documento da 019a. Dado a manutenção, Então esses dois itens não vêm na resposta. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então não há item da escala.
- **CA-8** (seed e estados) Dado o seed local, Então há 3 ausências na IML, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo"; dado um dia sem viagens, Então aparece "Nenhuma viagem hoje.". _(teste de componente)_

## Fora do escopo
- Trocar motorista ou veículo, arrastar, "Aplicar sugestão", sugestão de substituto, "Afastar após a chegada", "Enviar alterações", escala de amanhã, copiar e publicar, e cadastrar ausências: **015b**.
- Conflitos de idade do veículo, jornada e ausência (RN-6); barras vermelhas por conflito na linha do tempo da Home (cartão da 018a).
- Números "escalados, reserva, folga e férias" no cartão Motoristas; versão de celular (lista de conflitos no topo); acabamento: `docs/polimento.md`.

## Notas do analista
- **Diferença com a massa** [HIPÓTESE]: o design tem 4 conflitos (3 bloqueantes e 1 aviso), e o cálculo desta demanda dá 2 bloqueantes. O CF-1 depende da 024, e o CF-4 e a jornada ficam para depois. Com a 024, o cálculo chega a 3 bloqueantes, como no design. O 1011 parado não gera conflito porque não está em viagem de hoje.
- **Item repetido na Home** [HIPÓTESE]: Rogério Campos aparece duas vezes, uma no item de documento da 019a ("Ver documentos") e outra no conflito ("Ver na escala"). O design junta os dois num cartão só. Juntar exige combinar os dois módulos, por isso fica em `docs/polimento.md`.
- O design pinta o conflito de laranja ("alerta"), e o A2 pede vermelho para bloqueante. Esta demanda segue o A2, e a divergência vai para o polimento.

## Plano técnico
- **Módulo novo `escala`** (só leitura, sem entidade JPA): `ServicoDaEscala` monta a escala do dia com `ViagensDaEmpresa.doDia`, `LinhasDaEmpresa` (fileiras e veículo padrão), `ContratosDaEmpresa` (turnos do grupo) e `DocumentosDosDonos.situacoes` (Parado e Pode dirigir na data). Veículos e motoristas ativos para "Livres" vêm por SQL de leitura nas tabelas `veiculo` e `motorista`, como as junções de Viagens e Ocorrências.
- **Cálculo puro** `CalculoDosConflitos` (sem banco, com teste unitário): RN-1 a RN-4, um conflito por veículo, por motorista e por par sobreposto; textos da RN-3.
- **Veículo indisponível (RN-2):** interface pública `escala.VeiculosIndisponiveis` (motivo por veículo numa data), com duas implementações internas: `ParadoPorDocumento` (011a) e `NaOficina`, que chama a API pública `manutencao.OnibusNaOficina` (024, já na `main`).
- **`ViagensDaEmpresa.Resumo`** ganha `chegadaPrevista` (RN-4).
- **`GET /api/escala`** (administrador, diretor, administrativo, tráfego; os outros 403) e **`EscalaNoInicio`** (itens de "Precisa de você", ADR-027).
- **Migração V29** `ausencia_motorista` (folga e férias, início, fim, observação), com `empresa_id`, RLS forçado e índice por `empresa_id`. Seed `scripts/gerar_seed_escala.py` → `R__motoristas_ficticios_ausencias.sql`, datas relativas a D.
- **Frontend:** `frontend/src/app/escala/` (quadro, viagem selecionada, alertas de hoje, livres, estados), rota `/escala`, item "Escala do dia" no grupo Operação.
- **Riscos:** muitas consultas por abertura (uma por linha para o veículo padrão); o número da migração muda se outra demanda tomar a V29.

## Notas do dev

**Como testar manualmente** (perfil `local`, com o seed):
1. Entre como `diretor.lessa@exemplo.com.br`. Em "Precisa de você agora" aparecem "Bloqueante · escala" (Rogério Campos e o 1009 na oficina) e "Bloqueante · horário" (Paulo Barbosa e a van 1016), com "Ver na escala".
2. Clique em "Ver na escala" (ou Operação → Escala do dia, `/escala`): 5 clientes, 12 linhas, 53 blocos, os chips "53 viagens · 10 concluídas · 4 em andamento · 39 programadas · 3 bloqueantes" e a marca "agora · HH:MM".
3. Os blocos 012, 042, 031, 034, 051, 053 e 037 estão vermelhos com "!" (a 007, concluída, não); clique na 012: painel com Rogério Campos, 1003, o conflito e "Ver viagem" (`/viagens/:id`).
4. "Alertas de hoje" com os 3 cartões (CF-2, CF-1 e CF-3); "Livres" com 1007, 1008, 1010, 1018 e, esmaecidos, o 1011 "Parado (documento)" e o 1015 "Na oficina"; Adriano Gomes e Anderson Rodrigues; "Fora hoje" com Luiz Batista, Sérgio Quintino (folga) e Rafael Freitas ("Férias até …", D+14).
5. Como `edson.pires@exemplo.com.br` (manutenção): o grupo Operação só tem Ocorrências; `/escala` mostra "Acesso não autorizado"; `GET /api/escala` dá 403.

**Testes por critério:**
- CA-1: `EscalaComOSeedTest.ca1_…`; `escala.spec.ts` "CA-1: 5 grupos…" e "CA-1: clicar na 012…"; e2e `escala.spec.ts` (015a CA-7, CA-1, CA-2 e CA-4).
- CA-2: `EscalaComOSeedTest.ca2_…` (CF-2, CF-1 e CF-3 com os textos, blocos e "nada gravado" pela fotografia das tabelas antes e depois); `CalculoDosConflitosTest.ca2_…`; `escala.spec.ts` "CA-2".
- CA-3: `EscalaComOSeedTest.ca3_…` (1011 na 015, 012 concluída, 16/10 com o 1003 em 012/022/028/042/048 e o CF-1 com a oficina da 024, numa transação desfeita); `CalculoDosConflitosTest` (oficina, parado, van no feminino, concluída/cancelada fora, encostar não conta, meia-noite).
- CA-4: `EscalaComOSeedTest.ca4_…`; `escala.spec.ts` "CA-4".
- CA-5: `EscalaComOSeedTest.ca5_…` (Júlio e Patrícia 200; Edson e Renata 403); `EscalaApiTest.ca5_…` (motorista, manutenção e cliente criados no teste: 403); `escala.spec.ts` "CA-5" (sem botão de ação; menu e "Acesso não autorizado"); e2e da manutenção.
- CA-6: `EscalaApiTest.ca6_…` (A com sobreposição e folga; B sem conflito, viagem, ausência nem nome de A, na escala e no Início); `CatalogoRlsTest` inclui `ausencia_motorista`.
- CA-7: `EscalaComOSeedTest.ca7_…`; `InicioComOSeedTest.ca1_…` atualizado com os 3 itens novos entre os de documento e a quebra.
- CA-8: `EscalaComOSeedTest.ca8_…` (3 ausências na IML); o script `scripts/gerar_seed_escala.py` gera o mesmo arquivo de novo (conferido pelo md5); `escala.spec.ts` "CA-8" (esqueleto, erro com "Tentar de novo", "Nenhuma viagem hoje." e "Nenhum conflito na escala de hoje.").

**Decisões:**
- **Migração V29** (era V22): a V23 já estava na `main` e V24 a V28 estão reservadas (024 a 028; a 022 usa a V28). Uma V22 depois da V23 ficaria fora de ordem no Flyway. O plano foi atualizado.
- **CF-1 com a 024:** a 024 entrou na `main` durante a 015a. O cálculo recebe todas as implementações de `br.com.movia.escala.VeiculosIndisponiveis` (veículo → motivo, com o texto no masculino e no feminino): `ParadoPorDocumento` e `NaOficina`, um adaptador interno que usa a API pública `manutencao.OnibusNaOficina`. A oficina é a de agora (a 024 não sabe quando o ônibus sai), e vale para o dia da escala. Com isso, a massa dá 3 bloqueantes, como no design.
- **Diferença com o CA-4 por causa da 024** [HIPÓTESE]: o 1015 está na oficina na massa da 024; pela RN-5 ele aparece em "Livres" por último, esmaecido, como "Na oficina" (depois do 1011), e não como apto. O CA-4 foi escrito antes da 024.
- **Módulo novo `escala`**, só leitura, sem entidade JPA. A consulta roda numa transação somente leitura. Veículos e motoristas ativos (para "Livres") e as ausências vêm por SQL de leitura, como as junções de Viagens e Ocorrências; frota e motoristas não têm API pública para isso.
- **`ViagensDaEmpresa.Resumo` ganhou `chegadaPrevista`** (RN-4). Horário antes das 04h conta no dia seguinte, como na linha do tempo da 018a.
- **Rótulos dos cartões** [HIPÓTESE]: "Bloqueante · veículo indisponível", "Bloqueante · motorista não pode dirigir" e "Bloqueante · sobreposição de horário" na Escala; no Início, "Bloqueante · escala" e "Bloqueante · horário", como na demanda. Sobreposição com só o veículo em comum: "O ônibus 1017 está em duas viagens…"; viagem em andamento leva ", em andamento" também na sobreposição.
- **"Fora hoje"** lista os motoristas ativos com ausência em D, mesmo que tenham viagem (o conflito de ausência fica fora, RN-6). Folga de um dia: "Folga"; mais longa: "Folga até dd/mm/aaaa".
- O `desde` dos itens no Início é o dia D: o contrato `Item` só tem data.

**Débitos técnicos:**
- Montar a escala faz uma consulta por linha (veículo padrão pela `LinhasDaEmpresa.buscar`) e uma por contrato (turnos). Se pesar, ampliar o `Resumo` da linha com o veículo padrão.
- O Início calcula os conflitos a cada abertura (`/api/inicio` também confere a sessão; ver ADR-027).
- E2E local: no Windows, o primeiro login depois de o servidor de desenvolvimento compilar passa de 10 s; no CI, o primeiro teste é o de Alertas e há uma nova tentativa.

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
