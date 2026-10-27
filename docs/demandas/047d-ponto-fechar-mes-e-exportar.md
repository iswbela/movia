---
id: 047d
titulo: Fechar o mês do ponto, reabrir com motivo e exportar a planilha para a folha
status: em_revisao
prioridade: MVP
depende_de: [047a, 047b, 047c]
telas: ["Ponto: barra do mês (Fechar, Reabrir, Exportar)"]
perfis: [administrador, administrativo, diretor]
criada_em: 2026-10-23
---

# 047d — Fechar o mês e exportar

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Conferido o ponto, o RH manda os números para a contabilidade fazer a folha. Depois disso, o mês não pode mudar sem rastro.

## Objetivo
O RH fecha o mês, o que trava os ajustes, e baixa uma planilha com os totais por motorista; reabrir pede motivo.

## Regras de negócio
- **RN-1** Fechar: administrador e administrativo. Só fecha se não houver dia incompleto no mês; senão: "Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar." Infrações não impedem (aviso na confirmação).
- **RN-2** Mês fechado: sem importar nem ajustar; o selo "Fechado em 05/10 por Ana" fica no topo. Batidas novas de um AFD nesse período são recusadas e contadas como "em mês fechado".
- **RN-3** Reabrir: só administrador, motivo obrigatório. Fechar e reabrir vão para o histórico.
- **RN-4** Exportar (.xlsx), aberto ou fechado (aberto leva "PRÉVIA" no nome do arquivo): uma linha por motorista com nome, CPF mascarado, matrícula se houver, dias trabalhados, horas trabalhadas, extras 50%, extras 100%, noturnas (reduzidas), dias incompletos e infrações. Horas em `HH:MM`. Segunda aba com o espelho dia a dia. _[HIPÓTESE: o layout da contabilidade é desconhecido]_
- **RN-5** O diretor exporta, mas não fecha nem reabre.

## Critérios de aceite
- **CA-1** Com dias incompletos, "Fechar mês" mostra a mensagem da RN-1 com o número.
- **CA-2** Sem pendências, Quando fecho, Então os botões de ajuste somem e aparece o selo.
- **CA-3** Importar um AFD com batidas do mês fechado conta "N em mês fechado" e não muda nada.
- **CA-4** Reabrir sem motivo fica bloqueado; com motivo, volta a aceitar ajustes.
- **CA-5** A planilha bate com os totais da tela e o nome do arquivo é `ponto-2026-09.xlsx` (ou `ponto-2026-09-PREVIA.xlsx`).
- **CA-6** (permissão) Diretor: só exportar. Administrativo: fechar, não reabrir.
- **CA-7** (isolamento) A planilha só tem motoristas da própria empresa.
- **CA-8** (auditoria) Fechar, reabrir e exportar aparecem no histórico.

## Fora do escopo
Integração direta com sistema de folha, layout específico da contabilidade, assinatura do espelho pelo motorista.

## Perguntas em aberto
- [ ] (não) Qual planilha a contabilidade espera? — diretor. **Provisório:** RN-4.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V68__ponto_fechamento_do_mes.sql:** tabela `ponto_fechamento` (empresa, mês — o dia 1 —, ação `fechamento`/`reabertura`, motivo, quem e quando, e uma `sequencia` que dá a ordem). Cada fechar e cada reabrir é um registro novo e imutável (sem UPDATE/DELETE para a aplicação); a situação do mês é a do último registro, e sem registro o mês está aberto. CHECK: reabrir pede motivo, fechar não tem. `empresa_id`, RLS forçado, política pela empresa do contexto e índice começando por `empresa_id`. `ponto_importacao` ganha `em_mes_fechado` (as batidas novas recusadas). Reversível ("Para desfazer").
- **Backend (`ponto`):** `TravaDoMes`, o ponto de extensão da 047b, passa a ler `ponto_fechamento` (situação do mês, com quem e quando fechou) e ganha a trava da empresa (`pg_advisory_xact_lock`): importar e ajustar pegam a compartilhada, fechar e reabrir a exclusiva, então um fechamento espera quem está gravando e quem chega depois já vê o mês fechado. `FechamentoDoPonto` fecha (RN-1: recusa com o número de dias incompletos, calculado na leitura como na lista; infrações não impedem), reabre (RN-3, motivo obrigatório) e exporta (RN-4). `ServicoDoPonto.calcular` é a mesma conta da lista, usada pela lista, pelo fechamento e pela planilha (CA-5). A importação separa as batidas novas de mês fechado ("em mês fechado", RN-2) e não as grava; o ajuste em mês fechado já era recusado (409, 047b). Rotas: `POST /api/ponto/meses/{mes}/fechamento` (administrador e administrativo), `POST /api/ponto/meses/{mes}/reabertura` (só administrador) e `GET /api/ponto/meses/{mes}/planilha` (os três). A lista e o espelho levam a `situacao` do mês.
- **Planilha:** `PlanilhaDoPonto`, com o FastExcel (`org.dhatim:fastexcel` 0.20.2, o par de escrita do `fastexcel-reader` que o backend já usa, ADR-031). Aba "Resumo do mês" (uma linha por motorista, os totais da lista) e "Espelho dia a dia".
- **Frontend:** na lista do ponto, o selo "Aberto para ajustes" ou "Fechado em 05/10 por …" na barra do mês, os botões "Exportar planilha", "Fechar o mês" e "Reabrir mês" conforme o perfil e a situação, e "Importar" desligado no mês fechado; o modal `ModalDoMes` (fechar, com a mensagem da RN-1 ou a confirmação; reabrir, com motivo; exportar, com o nome do arquivo); o modal de importação ganha o quadro "em mês fechado"; o espelho mostra o selo do mês fechado. A gaveta do dia já trocava os botões pelo aviso quando `podeAjustar` é falso (047b).
- **Riscos:** a batida da madrugada de 01/10 de uma jornada que começou em 30/09 é de outubro para a trava (o mês da batida é o do dia dela) — ver débitos.

## Notas do dev
Branch: `demanda/047d-ponto-fechar-mes-e-exportar`.

**Como testar à mão** (perfil local, com o seed e o AFD de setembro importado como na 047a):
1. Entre como `patricia.moura@exemplo.com.br` (administrativo), abra Ponto e volte para setembro. A barra do mês mostra "Aberto para ajustes". Clique em "Fechar o mês": com o dia incompleto do Caio Barros (05/09), o modal diz "Ainda há 1 dia incompleto. Complete ou desconsidere antes de fechar." e nada é gravado.
2. No espelho do Caio, abra o dia 05/09 e desconsidere a batida que sobra ("Batida duplicada"). De volta à lista, "Fechar o mês" pede a confirmação, com o aviso das infrações do mês ("Elas vão para a planilha"). Fechado: o selo vira "Fechado em dd/mm por Patrícia Moura", "Importar" fica desligado, "Fechar o mês" some e a administrativa não vê "Reabrir mês". Na gaveta do dia, os botões dão lugar a "O mês está fechado. Para ajustar, o administrador precisa reabrir."
3. "Exportar planilha" baixa `ponto-2026-09.xlsx` (no mês aberto, `ponto-2026-09-PREVIA.xlsx`, com o aviso de prévia). Os números da aba "Resumo do mês" são os da lista.
4. Importe um AFD de outro relógio com batidas de setembro: a prévia e o resumo contam "N em mês fechado", e a lista de setembro não muda.
5. Entre como `marcela.bastos@exemplo.com.br` (administrador): "Reabrir mês" só libera o botão com motivo (até 200 caracteres). Reaberto, o selo volta a "Aberto para ajustes" e os ajustes voltam. Desfaça a desconsideração do passo 2 para voltar ao estado da massa.
6. `diretor.lessa@exemplo.com.br` vê o selo e "Exportar planilha", sem fechar, reabrir nem importar.

**Decisões tomadas**
- **Modelo do fechamento:** um registro por ação, imutável (como os ajustes da 047b): nada se apaga e o histórico de fechar e reabrir fica completo. A ordem vem da `sequencia`, não da hora, porque a hora da transação pode vir antes da de outra que pegou a trava primeiro.
- **Biblioteca da planilha:** o backend já tinha o FastExcel para ler planilhas (`fastexcel-reader` 0.20.2, ADR-031), e não o Apache POI. Para escrever, entrou o `org.dhatim:fastexcel` 0.20.2, o par de escrita do mesmo projeto (Apache 2.0, escrita em fluxo, sem montar a planilha na memória), na mesma versão. O POI ficou de fora pelo mesmo motivo da ADR-031 (pesado e todo na memória).
- **Layout da planilha [HIPÓTESE, RN-4]:** aba "Resumo do mês" com Motorista, CPF (mascarado, `***.***.*89-00`), Matrícula, Dias trabalhados, Horas trabalhadas, Extras 50%, Extras 100% (os percentuais vêm das regras da empresa), Noturnas (reduzidas), Dias incompletos e Infrações, os mesmos números da lista; aba "Espelho dia a dia" com uma linha por motorista e dia com batida, viagem ou infração: data, dia da semana, batidas válidas ("07:10 · 11:30"), trabalhado, extras, noturno, situação ("Incompleto", "Sem batida", "Viagem fora do ponto") e os selos das infrações. As horas são números com o formato `[hh]:mm` (a planilha mostra "08:30" e "176:30", e a contabilidade consegue somar); o dia incompleto fica sem total. Cabeçalho em negrito e congelado.
- **Matrícula [HIPÓTESE]:** o cadastro de motoristas não tem matrícula, então a coluna existe e vai vazia ("se houver").
- **Nome do arquivo:** `ponto-2026-09.xlsx` e, no mês aberto, `ponto-2026-09-PREVIA.xlsx`, sem acento (CA-5), no `Content-Disposition`.
- **Mês da batida (RN-2):** o do dia dela no horário de Brasília. Já gravada conta como "repetida" (não é nova); só as novas de mês fechado contam "em mês fechado". O resto do arquivo (de mês aberto) entra normalmente.
- **Mensagens:** RN-1 com singular e plural ("1 dia incompleto", "3 dias incompletos"); fechar o já fechado e reabrir o já aberto: 409; reabrir sem motivo: 422 "Informe o motivo para reabrir o mês."
- **Botões:** "Exportar planilha", "Fechar o mês" e "Reabrir mês" só aparecem no mês com batidas (o mês vazio continua com o estado vazio da 047a). Administrador e administrativo fecham; só o administrador reabre (a administrativa não vê o botão no mês fechado); o diretor só exporta (RN-5). A API confere as mesmas permissões (403).
- **Histórico (CA-8):** fechar e reabrir entram na auditoria como `ponto_fechamento` (situação aberto → fechado, com o mês e, no reabrir, o motivo); cada planilha baixada entra como `ponto_exportacao` (mês, arquivo, prévia ou não, quantos motoristas), com o autor. Não há tela com a lista desses eventos, como na importação da 047a.
- **Autor:** o nome do usuário; o admin do sistema aparece como "Equipe Movia", como na importação e nos ajustes.

**Desvios do design:** o espelho não tem "Exportar espelho" (a RN-4 só pede a planilha do mês); no espelho, o selo só aparece no mês fechado; a mensagem do fechamento segue a RN-1 ("Complete ou desconsidere antes de fechar."), não o texto do protótipo; sem o botão "Simular sem pendências" do protótipo.

**Testes por critério**

| CA | Testes |
|---|---|
| CA-1 | `FechamentoDoPontoComOSeedTest.ca01_…` (422 com "Ainda há 1 dia incompleto…", nada gravado, plural); `fechamento.spec.ts` "CA-1" (mensagem sem chamar a API; a recusa da API); e2e `ponto-047d.spec.ts` |
| CA-2 | `FechamentoDoPontoComOSeedTest.ca02_…` (fecha sem pendência com infrações no mês, selo na lista e no espelho, `podeAjustar` falso, ajuste e desfazer recusados com 409, fechar de novo 409); `fechamento.spec.ts` "CA-2" e "RN-2"; e2e |
| CA-3 | `FechamentoDoPontoComOSeedTest.ca03_…` (o mesmo AFD: tudo repetido; outro relógio: as de setembro "em mês fechado", só as de outubro entram, a lista de setembro igual, contagem gravada na importação); `fechamento.spec.ts` "CA-3" (quadro e resumo do modal) |
| CA-4 | `FechamentoDoPontoComOSeedTest.ca04_…` (sem motivo, em branco ou acima de 200: 422; com motivo reabre; volta a aceitar o ajuste); `fechamento.spec.ts` "CA-4"; e2e |
| CA-5 | `FechamentoDoPontoComOSeedTest.ca02b_…` e `ca05_…` (nome com e sem PREVIA, abas, cabeçalho, cada linha igual à lista, formato `[hh]:mm`, segunda aba com o dia incompleto e a jornada noturna); `fechamento.spec.ts` "CA-5"; e2e (download `ponto-2026-09.xlsx`) |
| CA-6 | `FechamentoDoPontoComOSeedTest.ca06_…` (diretor 403 em fechar e reabrir e 200 na planilha; administrativo 403 em reabrir; tráfego 403); `fechamento.spec.ts` "CA-2", "CA-5 e CA-6" e as contas de permissão; e2e |
| CA-7 | `FechamentoDoPontoComOSeedTest.ca07_…` (a planilha da empresa B não tem motorista da A; o fechamento da B não fecha o da A; no banco, a B não lê nem grava fechamento da A e a aplicação não apaga registro); `CatalogoRlsTest` com `ponto_fechamento` |
| CA-8 | `FechamentoDoPontoComOSeedTest.ca08_…` (fechar e reabrir com autor, mês e motivo; exportações com autor, arquivo e prévia) |

**Débitos técnicos**
- A batida da madrugada do dia 1 de uma jornada que começou no último dia do mês fechado é do mês seguinte para a trava; importada depois do fechamento, ela entra e pode mudar o total do último dia do mês fechado. Raro (precisa de uma batida nova dessa madrugada depois do fechamento); a correção é conferir o mês pela jornada, não pelo dia da batida.
- Fechar e exportar recalculam o mês inteiro na leitura (como a lista); não há cópia congelada dos números do mês fechado — o mês fechado não muda porque nada entra nele.
- Sem tela de histórico do mês (os eventos estão na auditoria).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
