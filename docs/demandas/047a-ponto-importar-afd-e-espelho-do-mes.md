---
id: 047a
titulo: Importar o arquivo do relógio de ponto e ver o espelho do mês de cada motorista, com horas trabalhadas, extras e noturnas
status: concluida
prioridade: MVP
depende_de: [013a, 018f, 035, 045]
telas: ["Ponto (nova, grupo Motoristas): lista do mês e espelho do motorista — design da etapa 2 da 047"]
perfis: [administrador, administrativo, diretor]
criada_em: 2026-10-23
---

# 047a — Importar o arquivo do relógio e ver o espelho do mês

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela em 23/10/2026: uma tela de ponto dos motoristas para o administrativo/RH. A jornada e o descanso do motorista estão na lista do que a empresa precisa controlar (Lei 13.103/2015, `docs/contexto.md`, Motoristas). A 034 deixou "banco de horas e controle de jornada" para depois; esta família de demandas (047a–d) é essa peça.

Decisões do levantamento (Isabela, 23/10/2026):
- O Movia é **controle e conferência** da jornada, não o ponto oficial (não é REP-P; a Portaria 671/2021 não se aplica). O ponto oficial continua onde está.
- As batidas vêm do **arquivo AFD** do relógio (layout da Portaria 671). Sem relógio, o RH lança batidas à mão (047b).
- Não sabemos como a Irmãos Lessa controla o ponto hoje (pergunta em aberto).

## Objetivo
O RH importa o AFD do mês e vê, por motorista, cada dia com as batidas, os intervalos, o total trabalhado, as extras e as noturnas, ao lado das viagens realizadas.

## Histórias
- Como administrativo, quero importar o arquivo do relógio, para não digitar batida por batida.
- Como administrativo, quero ver o espelho do mês de um motorista com as viagens ao lado, para conferir se o ponto bate com o que ele dirigiu.
- Como diretor, quero ver as horas extras do mês por motorista, para acompanhar o custo.

## Regras de negócio
- **RN-1** Batida, importação e regra de jornada são tabelas de negócio com `empresa_id`, RLS forçado e índice começando por `empresa_id`.
- **RN-2 Importação.** Lê os registros de marcação do AFD (tipo 7, Portaria 671; aceitar também o tipo 3 do layout antigo). O motorista é achado pelo **CPF** do registro. CPF fora do cadastro vai para "Não reconhecidos" (com CPF mascarado `***.***.*89-00`), sem gravar batida. Reimportar o mesmo arquivo, ou um que se sobrepõe, **não duplica**: a chave é (empresa, nº de série do relógio, NSR). O registro da importação guarda arquivo, quem, quando e contagens (lidas, novas, repetidas, não reconhecidas).
- **RN-3 Dia de trabalho.** As batidas do motorista se agrupam por jornada: a jornada começa na primeira batida e acaba na última antes de um descanso de 11 h ou mais. Uma jornada que passa da meia-noite pertence ao dia em que começou. Batidas em pares: entrada/saída, entrada/saída… Número ímpar → dia **incompleto** (sem total).
- **RN-4 Intervalo.** O tempo entre uma saída e a entrada seguinte, dentro da jornada, é intervalo e não conta como trabalhado. Na dupla pegada do fretamento, a espera entre a ida e a volta é intervalo, como na Fadiga (ADR-036). _[HIPÓTESE]_
- **RN-5 Regras de jornada por empresa** (Configurações 035, seção nova "Jornada dos motoristas", com versão e histórico). Padrões _[HIPÓTESE]_: jornada diária 08:00, semanal 44:00; extra 50% em dia útil e sábado, 100% no domingo; noturno das 22:00 às 05:00, hora reduzida de 52:30, adicional de 20%.
- **RN-6 Cálculos**, na leitura, nunca gravados:
  - trabalhado = soma dos pares;
  - extra do dia = trabalhado − jornada diária (quando positivo), separada em 50% e 100% pelo dia da semana;
  - noturno = parte trabalhada entre 22:00 e 05:00, convertida em hora reduzida;
  - o mês soma os dias; dia incompleto não entra na soma e é contado à parte.
- **RN-7 Viagens ao lado.** O espelho mostra as viagens realizadas do motorista no dia (saída e chegada reais, 018f). Viagem com algum trecho fora dos pares de batida → marca **"Viagem fora do ponto"** no dia.
- **RN-8 Permissão.** Ver: administrador, administrativo, diretor. Importar: administrador e administrativo. Tráfego não vê.
- **RN-9 LGPD.** CPF sempre mascarado; o arquivo AFD importado não é guardado, só as batidas dos motoristas reconhecidos.

## Critérios de aceite
- **CA-1** Dado o AFD fictício de setembro, Quando o administrativo importa, Então vê o resumo "N batidas novas · 0 repetidas · 1 não reconhecida" e a lista do mês preenchida.
- **CA-2** Dado o mesmo arquivo, Quando importa de novo, Então todas as batidas são "repetidas" e nada muda na lista.
- **CA-3** Dada a lista de setembro, Então cada motorista mostra trabalhado, extras (50% e 100%), noturnas, dias incompletos e dias com viagem fora do ponto; busca por nome e filtro "Só com pendência".
- **CA-4** Dado o espelho de um motorista com dupla pegada, Então o dia mostra dois pares, o intervalo do meio e o total sem o intervalo, e as viagens numa régua de horas.
- **CA-5** Dado um dia com 3 batidas, Então aparece "Incompleto" e o total fica vazio.
- **CA-6** Dada uma jornada de 21:00 a 05:30, Então ela fica no dia em que começou e mostra o noturno em hora reduzida.
- **CA-7** (isolamento) Dado um usuário da empresa B, Quando importa um AFD com CPFs de motoristas da empresa A, Então todos vão para "Não reconhecidos", e ele não vê as batidas da A.
- **CA-8** (permissão) O diretor vê sem o botão "Importar"; o tráfego não vê o item no menu, e a API responde 403.
- **CA-9** (estados) Carregando, erro com "Tentar de novo", mês vazio ("Nenhuma batida em setembro. Importe o arquivo do relógio.") e arquivo inválido ("Este arquivo não parece um AFD.").
- **CA-10** (auditoria) A importação aparece no histórico com quem, quando e as contagens.

## Dados de teste
AFD fictício gerado a partir das viagens de setembro da massa (`scripts/`), com: um motorista em dupla pegada, uma jornada noturna, um dia com batida faltando, uma viagem fora do ponto e um CPF desconhecido.

## Fora do escopo
Ajustar batidas (047b), infrações (047c), fechamento e exportação (047d), feriados, tempo de espera indenizado, banco de horas, app do motorista.

## Perguntas em aberto
- [ ] (não) Como a Lessa controla o ponto hoje? Relógio, papeleta ou sistema? — diretor do cliente-piloto.
- [ ] (não) A convenção coletiva muda jornada e percentuais? E o tempo de espera? — diretor. **Provisório:** RN-5.

## Notas do analista
Família 047: a (importar e ver), b (ajustar), c (infrações), d (fechar e exportar). O design da tela cobre as quatro.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V65__ponto.sql:** `ponto_regra` (regras de jornada por empresa, com versão), `ponto_importacao` (arquivo, nº de série do relógio, quem, quando, período e contagens; os não reconhecidos só com o CPF mascarado) e `ponto_batida` (motorista, instante, série, NSR; chave única empresa + série + NSR). As três com `empresa_id`, RLS forçado e índice começando por `empresa_id`. Batida e importação sem UPDATE/DELETE para a aplicação (a 047b ajusta com registros novos). A chave estrangeira batida → importação é diferida, para o registro da importação já nascer com as contagens finais.
- **Módulo novo `ponto`** (backend): `RegrasDaJornada` (API pública, lida e gravada pelas Configurações), `LeitorDeAfd` (cabeçalho tipo 1 e marcações tipo 7 e 3, nos layouts da 671 e da 1510), `CalculoDoPonto` (jornadas, pares, intervalo, extras, noturno reduzido e viagem fora do ponto, na leitura), `ServicoDoPonto` e `PontoController` (`GET /api/ponto?mes=`, `GET /api/ponto/motoristas/{id}?mes=`, `POST /api/ponto/importacoes/previa` e `POST /api/ponto/importacoes`). Usa o mínimo de descanso da Fadiga (`LimitesDaFadiga`) para separar as jornadas. Motoristas e viagens são lidos por SQL, como na Fadiga.
- **Configurações (035):** seção "Jornada dos motoristas" (`PUT /api/configuracoes/jornada`), com versão e histórico.
- **Frontend:** tela `/ponto` (lista do mês, barra do mês, modal Importar, não reconhecidos) e `/ponto/:motorista` (espelho com a régua de 24 h e as viagens); item "Ponto" no menu logo abaixo de Motoristas (só administrador, administrativo e diretor); seção nova nas Configurações.
- **Dados de teste:** `scripts/gerar_afd_ficticio.py` gera o AFD fictício de setembro das viagens do seed (`backend/src/test/resources/ponto/AFD-ficticio-setembro.txt`).
- **Riscos:** a regra de corte da jornada só por descanso de 11 h junta dois dias quando o descanso foi curto (o caso da 047c); as datas do seed local andam com o dia de hoje, então o AFD dos testes (D = 06/10/2026) não casa com as viagens do ambiente local sem gerar de novo com `--dia`.
## Notas do dev
**Como testar à mão** (perfil local, com o seed):
1. Gere o AFD do calendário do seed de hoje: `python scripts/gerar_afd_ficticio.py --dia AAAA-MM-DD --saida <pasta>/AFD.txt` (D = hoje; sem `--dia`, D = 06/10/2026, o dos testes, e o arquivo vai para `backend/src/test/resources/ponto/AFD-ficticio-setembro.txt`). O script imprime os casos: dupla pegada, viagem fora do ponto, batida faltando e jornada noturna, com o motorista e o dia.
2. Entre como `patricia.moura@exemplo.com.br` (administrativo), abra **Ponto** no menu (logo abaixo de Motoristas), volte para setembro com ‹ e use "Importar arquivo do relógio". A prévia mostra novas, repetidas e o CPF não reconhecido (`***.***.*89-00`) sem gravar; "Importar N batidas" grava e mostra o resumo. Importar de novo: tudo repetido.
3. Na lista: cartões (pendências, extras, noturnas), busca por nome, "Só com pendência", a barra do mês com a última importação e o link dos CPFs não reconhecidos. Clique num motorista para o espelho: régua de 24 h com trabalhado, intervalo, faixa noturna e as viagens (a fora do ponto, hachurada).
4. `diretor.lessa@...` vê sem o botão; `julio.ramos@...` (tráfego) não tem o item e cai em "Acesso não autorizado". Em Configurações (admin), a seção "Jornada dos motoristas" muda as regras e entra no histórico.

**Decisões tomadas**
- **Corte da jornada [HIPÓTESE]:** além do descanso de 11 h (o mínimo da Fadiga, `LimitesDaFadiga`, para não ter dois números), uma jornada com os pares fechados termina quando a próxima batida cai em outro dia depois de 4 h sem batida. Sem isso, o descanso curto entre dois dias (9:50 do Paulo, o caso da 047c) juntaria os dois dias numa jornada só. A espera longa da dupla pegada no mesmo dia continua no mesmo dia (mesmo passando de 11 h, as jornadas do mesmo dia somam). Constante `CalculoDoPonto.VIRADA`.
- **Viagem fora do ponto:** viagem concluída com saída e chegada reais (018f), sem as excluídas, que não cabe inteira num par de batidas; vale também para a viagem num dia sem batida. No dia incompleto não se confere (não há pares). A viagem vai para o dia da jornada que a cobre; sem jornada, para o dia da saída.
- **Lista do mês:** entram os motoristas com batida ou viagem realizada no mês (o que dirigiu sem bater ponto também aparece, com a pendência). Mês sem nenhuma batida: estado vazio.
- **Trabalhado** é a soma dos pares (RN-6), sem converter a hora noturna; o noturno sai à parte, em hora reduzida (`segundos ÷ hora noturna`), arredondado por dia.
- **Importação em dois passos:** prévia (`/importacoes/previa`, nada gravado) e importação. As batidas entram com `on conflict do nothing` na chave (empresa, série, NSR); as contagens finais vêm do que o banco gravou. Registro da importação imutável, com a chave estrangeira das batidas diferida para ele já nascer com as contagens. "Não reconhecidas" conta batidas; a tela fala em CPFs ("1 CPF não reconhecido (44 batidas)").
- **AFD:** cabeçalho tipo 1 obrigatório (dele sai o nº de série); marcações tipo 7 e tipo 3 da 671 (data com fuso e CPF) e tipo 3 da 1510 (data local; o campo de 12 dígitos é comparado como CPF, os 11 finais). Outros tipos e a linha de assinatura são ignorados. Marcação fora do layout recusa o arquivo inteiro ("Este arquivo não parece um AFD."). Até 10 MB.
- **CPF** no ponto sempre no formato do design, `***.***.*89-00` (também o do motorista no espelho).
- **Mês padrão** sem `?mes=`: o de hoje.
- **Regras de jornada:** oito campos na seção nova das Configurações (só administrador, como as outras seções), com versão e histórico ("Jornada diária: 08:00 → 07:20"). A jornada semanal e o adicional noturno ficam gravados, mas a 047a ainda não os usa nos cálculos (RN-6 não pede).
- **Menu:** desde a 042 não existe mais o grupo "Cadastros"; "Ponto" ficou no primeiro nível, logo abaixo de Motoristas, com ícone de relógio. O olho do título diz "Cadastros · Ponto", como no design.

**Desvios do design (ficam para 047b–d):** sem gaveta do dia, sem "Fechar o mês"/"Reabrir"/selo "Aberto para ajustes", sem "Exportar", sem cartão e filtro de infrações, sem selos de infração e de ajuste; no modal, sem o quadro "em mês fechado". A linha do motorista mostra o CPF mascarado no lugar de "Linha · turno" (não há linha fixa por motorista no cadastro).

**Testes por critério**
- CA-1: `PontoComOSeedTest.ca01_…` (prévia sem gravar, importação com 2.733 novas, 0 repetidas e o CPF `***.***.*89-00` com 44 batidas); `ponto.spec.ts` "CA-1: o administrativo importa o AFD…"; e2e `ponto-047a.spec.ts`.
- CA-2: `PontoComOSeedTest.ca02_…` (tudo repetido, lista igual); `ponto.spec.ts` "CA-2".
- CA-3: `PontoComOSeedTest.ca03_…`; `ponto.spec.ts` "CA-3: cada motorista com trabalhado…" (busca e "Só com pendência").
- CA-4: `CalculoDoPontoTest.ca4_…` (dois pares, intervalo fora do total); `PontoComOSeedTest.ca04_…`; `ponto.spec.ts` régua e espelho.
- CA-5: `CalculoDoPontoTest.ca5_…`; `PontoComOSeedTest.ca05_…`; `ponto.spec.ts`; e2e.
- CA-6: `CalculoDoPontoTest.ca6_…` (21:00–05:30 = 8:30, noturno 8:00 reduzido, no dia em que começou); `PontoComOSeedTest.ca06_…`; e2e.
- RN-7 (viagem fora do ponto): `CalculoDoPontoTest.rn7_…`; `PontoComOSeedTest.ca06b_…`.
- CA-7: `PontoComOSeedTest.ca07_…` (a empresa B importa o AFD da A: tudo não reconhecido; não vê as batidas nem o espelho da A, 404); `CatalogoRlsTest` com as três tabelas novas (RLS forçado, política e índice).
- CA-8: `PontoComOSeedTest.ca08_…` (diretor 200 na leitura e 403 na importação; tráfego 403); `ponto.spec.ts` "CA-8" (menu e botão); e2e.
- CA-9: `LeitorDeAfdTest.ca9_…`; `PontoComOSeedTest.ca09_…` (422 "Este arquivo não parece um AFD.", mês vazio); `ponto.spec.ts` (carregando, erro com "Tentar de novo", vazio, arquivo inválido).
- CA-10: `PontoComOSeedTest.ca10_…` (histórico com autor, quando e contagens).
- RN-5 (Configurações): `ConfiguracoesApiTest.jornada047a_…`; `configuracoes.spec.ts` "047a (RN-5)"; `CalculoDoPontoTest.rn5_…`.

**Verificação (23/10/2026, `scripts/verificar.sh`):** backend `./mvnw verify` verde; frontend lint e build verdes, testes 95 de 96 arquivos (a falha é `alertas.spec.ts`, 033a CA-4, por data, abaixo); ponta a ponta 100 passaram, 2 instáveis (um era o `ponto-047a`, que passou de novo e ganhou tempo maior na importação) e 17 falharam, todos fora desta demanda (dados que andam com a data: contadores de ônibus e motoristas, sugestão da escala, mapa, viagens de hoje; seletores ambíguos em `motoristas.spec.ts` e `plataforma.spec.ts`; cor do item ativo em `casca-038`). Rodados de novo depois do ajuste: `ponto-047a.spec.ts` e `configuracoes.spec.ts`, 6 de 6.

**Débitos técnicos**
- O AFD dos testes segue o calendário do dia da massa (D = 06/10/2026). No ambiente local o seed usa D = hoje: gere outro com `--dia` para as viagens baterem com as batidas.
- `VIRADA` (4 h) é constante; se a empresa precisar, vira regra de jornada.
- O histórico das importações está na auditoria (entidade `ponto_importacao`, com quem, quando e contagens) e a barra mostra a última; não há tela com a lista de todas as importações.
- `alertas.spec.ts` (033a, CA-4) falha a partir de 21/10/2026 porque digita a validade fixa 20/10/2026, que já passou; não é desta demanda.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Validação local em 23/10/2026: `mvnw verify` verde; frontend com lint e build verdes, e a única falha unitária é a de Alertas 033a CA-4, da `main`, pela data real; ponta a ponta do ponto e das Configurações verde (6/6), e o completo com 17 falhas de outras telas, sem comparação com a `main`. Merge pedido pela Isabela em 26/10/2026 (#101).
