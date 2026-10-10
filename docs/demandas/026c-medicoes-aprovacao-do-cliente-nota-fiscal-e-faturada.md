---
id: 026c
titulo: Registrar a resposta do cliente, a nota fiscal e levar a medição a "Faturada", com a conta a receber
status: em_revisao
prioridade: MVP
depende_de: [026b, 027]
telas: ["PROMPT-DESIGN A10 Medições (ações Marcar como aprovada e Registrar nota fiscal)", "PROMPT-DESIGN §10, fluxo 4 (da aprovação à NF 1.285)", "Fluxo4.dc.html (coluna Próximo passo: stepEnviada, stepAprovada, stepFaturada; modal NF)", "PROMPT-DESIGN §11, Medição de setembro/2026 e Contas", "PROMPT-DESIGN B2 Contas a receber"]
perfis: [administrador, diretor, administrativo]
criada_em: 2026-10-10
---

# 026c — Resposta do cliente, nota fiscal e "Faturada"

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Segunda metade do fluxo 4 (PROMPT-DESIGN §10). A 026b leva a medição até "Enviada ao cliente". Falta registrar o que o cliente respondeu, aprovando ou contestando, e, depois da aprovação, registrar a nota fiscal. Aí a medição fica "Faturada" e o valor entra em Contas a receber ("✓ Faturada — NF 1.285 … Entrou em Contas a receber", Fluxo4).

O portal do cliente (B5), em que a Renata Duarte aprova pela própria tela, é **Fase 2** (HANDOFF §7). Por isso, aqui a aprovação e a contestação são **ações internas**: o financeiro registra o que o cliente respondeu por e-mail ou WhatsApp. O próprio Fluxo4 já prevê isso ("Marcar como aprovada" → "marcou como aprovada (confirmação do cliente por e-mail)").

## Objetivo
O financeiro registra a aprovação ou a contestação do cliente e, com a medição aprovada, informa a NF e o vencimento. A medição fica "Faturada · NF 1.285", e a conta a receber correspondente aparece em Contas.

## Histórias
- Como administrativo, quero registrar que o cliente aprovou a medição e como ele aprovou, para poder emitir a nota com segurança.
- Como administrativo, quero registrar que o cliente contestou e o que ele contestou, para voltar a medição à conferência e corrigir.
- Como administrativo, quero registrar o número da NF e o vencimento, para a medição ficar faturada e a cobrança entrar em Contas a receber sem redigitar.
- Como diretor, quero ver no Início quantas medições já foram faturadas, para saber o que ainda falta cobrar.

## Regras de negócio
- **RN-1** **Transições desta demanda:** _(fonte: A10 "Status… Contestada pelo cliente volta para Em conferência"; Fluxo4)_
  - Enviada ao cliente → Aprovada pelo cliente: "Registrar aprovação do cliente";
  - Enviada ao cliente → Contestada pelo cliente: "Registrar contestação do cliente";
  - Contestada pelo cliente → Em conferência: "Retomar conferência";
  - Aprovada pelo cliente → Faturada: "Registrar nota fiscal".

  A medição continua gravada, sem geração a partir das viagens (026b, RN-1). Fora destes casos, a API recusa com 409 "Esta ação não vale para uma medição <status>." (texto da 026b), e nada muda. Faturada não tem ações.
- **RN-2** **Aprovação registrada internamente.** O modal "Registrar a aprovação do cliente?" mostra:
  - "Valor: R$ 233.170,00.";
  - o campo obrigatório "Como o cliente aprovou", com o exemplo "Ex.: e-mail da Renata Duarte em 06/10";
  - os botões "Cancelar" e "Registrar aprovação".

  Campo vazio ou só com espaços: o botão fica desabilitado, e a API responde 422 "Conte como o cliente aprovou." [HIPÓTESE: o design não pede o campo. Ele entra porque a aprovação autoriza a nota e, sem o portal, é a única prova.]

  Depois de registrar:
  - status "Aprovada pelo cliente" (✓, verde);
  - na coluna Próximo passo, "✓ Aprovação do cliente registrada por Patrícia Moura em 06/10/2026: "e-mail da Renata Duarte em 06/10"" e o botão "Registrar nota fiscal";
  - no histórico, "registrou a aprovação do cliente: "<texto>" · Enviada ao cliente → Aprovada pelo cliente".

  _(fonte: Fluxo4, `aprovarInterno` e `stepAprovada`; PROMPT-DESIGN B5 fica para a Fase 2)_
- **RN-3** **Contestação.** O modal "Registrar a contestação do cliente?" tem o campo obrigatório "O que o cliente contestou" e os botões "Cancelar" e "Registrar contestação". Campo vazio: 422 "Conte o que o cliente contestou." [HIPÓTESE no texto].

  Depois de registrar:
  - status "Contestada pelo cliente";
  - no Próximo passo, "Contestada pelo cliente em 06/10/2026: "<texto>"" e o botão "Retomar conferência";
  - no histórico, "registrou a contestação do cliente: "<texto>" · Enviada ao cliente → Contestada pelo cliente".

  "Retomar conferência" (sem modal) volta o status para Em conferência e não muda a versão. No histórico: "retomou a conferência · Contestada pelo cliente → Em conferência". Daí valem de novo o abono, a prévia e o envio da 026b. A prévia continua valendo se a versão não mudou (026b, RN-9). _(fonte: A10; B5 "Contestar com comentário"; Fluxo4 "Uma contestação devolve a medição para conferência")_
- **RN-4** **Registrar nota fiscal.** O modal "Registrar nota fiscal" mostra "Medição aprovada de R$ 233.170,00." e três campos: _(fonte: Fluxo4, modal NF; §11 "A próxima nota fiscal é a NF 1.285")_
  - **Número da NF**, obrigatório:
    - vem sugerido com o maior número de NF já registrado nas medições da empresa + 1. Com o seed, "1.285" [HIPÓTESE: o design mostra o campo só de leitura; aqui ele é editável, porque a nota é emitida fora do Movia, e a emissão de NF é Futuro];
    - sem NF anterior, o campo vem vazio;
    - aceita "1285" ou "1.285" e é mostrado como "NF 1.285";
  - **Vencimento**, obrigatório, dd/mm/aaaa, sem sugestão [HIPÓTESE: o contrato não tem prazo de pagamento na massa; o design usa 10/11/2026];
  - **Valor**, só leitura, igual ao total da medição.

  O botão "Registrar e marcar como faturada":
  - leva o status a "Faturada · NF 1.285";
  - mostra no Próximo passo "✓ Faturada — NF 1.285 de R$ 233.170,00, vencimento 10/11/2026. Entrou em Contas a receber (CR-1285)." e "Voltar à lista →";
  - registra no histórico "registrou a NF 1.285 — R$ 233.170,00, vencimento 10/11/2026 · Aprovada pelo cliente → Faturada".

  O texto "(CR-1285)" leva a Contas a receber.
- **RN-5** **NF única por empresa.** _(fonte: 027 RN-1, número da conta único por empresa; [HIPÓTESE] para a NF)_
  - NF já registrada em outra medição da empresa: 409 "A NF 1.284 já está registrada na medição do CT-2025-009.";
  - já existe conta a receber com o número correspondente (ex.: CR-1276, de julho, sem medição): 409 "Já existe a conta a receber CR-1276.";
  - número vazio: 422 "Informe o número da NF.";
  - vencimento vazio ou inválido: 422 "Informe o vencimento.".

  Outra empresa pode usar o mesmo número.
- **RN-6** **Conta a receber.** Na mesma transação do faturamento, a medição lança uma conta a receber pela API pública do módulo `contas`, ligada à medição: _(fonte: Fluxo4 "Entrou em Contas a receber"; 027 "a medição faturada virando conta a receber (026b)", passada para esta 026c; padrão da massa `CR-1284`, "NF 1.284 — medição set/2026")_
  - número "CR-" + o número da NF sem ponto (CR-1285) [HIPÓTESE, padrão da massa];
  - o cliente do contrato;
  - a descrição "NF 1.285 — medição set/2026";
  - o valor igual ao total da medição;
  - o vencimento informado, sem data de recebimento.

  Se o lançamento falhar, nada muda na medição. O seed liga a CR-1284 que já existe à medição do CT-2025-009, para o detalhe dela mostrar "Entrou em Contas a receber (CR-1284)".
- **RN-7** **Janela de Contas.** A tela Contas mostra "a vencer" só até hoje + 30 dias (027, RN-3). Com D = 06/10/2026 e vencimento 10/11/2026, a CR-1285 existe, mas só aparece na tela a partir de 11/10/2026. Isso é o comportamento da 027, e esta demanda não o muda. _(fonte: 027 RN-3)_
- **RN-8** **Histórico, auditoria e mudança simultânea:**
  - cada ação gera uma linha no histórico da medição, a mais recente no topo, e uma linha na auditoria (ADR-019), com status antes → depois e, quando há, a NF, o vencimento e o texto do cliente como motivo;
  - tudo é gravado na mesma transação: se um falhar, nada muda;
  - cada ação leva a versão e o status vistos: se a medição mudou, 409 com a mensagem da 026b (RN-13);
  - clique duplo não gera duas ações.

  _(fonte: HANDOFF §6.13; ADR-010 e ADR-019; 026b RN-12 e RN-13)_
- **RN-9** **Perfis:** `administrador`, `diretor` e `administrativo` fazem todas as ações. `trafego`, `manutencao`, `motorista` e `cliente` recebem 403. A Renata Duarte (cliente) não aprova pelo sistema nesta fase. _(fonte: PROMPT-DESIGN §3; B5 é Fase 2)_
- **RN-10** **Isolamento:** ação na medição de outra empresa responde 404, e nada muda nas duas empresas. A conta a receber é lançada na empresa da medição. _(fonte: regras.md, Multiempresa)_
- **RN-11** **Reflexos:** o cartão "Setembro" do Início conta as faturadas na leitura (026). Com uma a mais, mostra "Só 2 de 5 medições foram faturadas", texto já previsto nas notas do dev da 026. O cartão "Próximos 30 dias" de Contas (027) soma a conta nova só se o vencimento cair na janela. _(fonte: 026 Notas do dev; 027 RN-3)_

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026, relógio do teste em 06/10/2026 06:45.

- **CA-1** (aprovação) Dado `patricia.moura@exemplo.com.br` no detalhe do CT-2025-002 (Enviada ao cliente), Então o Próximo passo mostra "Registrar aprovação do cliente" e "Registrar contestação do cliente".
  - Quando clica em "Registrar aprovação do cliente", Então vê "Valor: R$ 44.935,00.", e "Registrar aprovação" fica desabilitado com o campo vazio.
  - Quando escreve "e-mail da Renata Duarte em 06/10" e confirma, Então:
    - o status passa a "Aprovada pelo cliente", no detalhe e na lista;
    - o Próximo passo mostra "✓ Aprovação do cliente registrada por Patrícia Moura em 06/10/2026: "e-mail da Renata Duarte em 06/10"" e "Registrar nota fiscal";
    - o Histórico mostra no topo "Patrícia Moura — registrou a aprovação do cliente: "e-mail da Renata Duarte em 06/10" · Enviada ao cliente → Aprovada pelo cliente".
- **CA-2** (contestação e retomada) Dado o CT-2025-002 (Enviada ao cliente), Quando a administrativa registra a contestação "Cliente diz que a viagem de 07/09 foi feita por outro veículo", Então:
  - o status passa a "Contestada pelo cliente";
  - o Próximo passo mostra o texto e "Retomar conferência";
  - o Histórico registra a contestação.

  Quando clica em "Retomar conferência", Então:
  - o status passa a "Em conferência", e a versão continua 1;
  - o Histórico mostra "retomou a conferência · Contestada pelo cliente → Em conferência";
  - o Próximo passo volta ao da 026b: "Gerar PDF para o cliente", e "Enviar ao cliente" desabilitado, porque o seed não tem prévia dessa medição.
- **CA-3** (fluxo 4 de ponta a ponta, e2e) Dado o CT-2024-007 levado pela 026b até "Enviada ao cliente" (abono de 30/09, prévia da versão 2 confirmada, enviada), Quando a administrativa:
  - registra a aprovação ("e-mail da Renata Duarte em 06/10");
  - clica em "Registrar nota fiscal", Então vê "Medição aprovada de R$ 233.170,00.", Número da NF "1.285" e Valor "R$ 233.170,00" só leitura;
  - informa o vencimento 10/11/2026 e confirma,

  Então:
  - o status passa a "Faturada · NF 1.285", com ✓ e texto, no detalhe e na lista;
  - o Próximo passo mostra "✓ Faturada — NF 1.285 de R$ 233.170,00, vencimento 10/11/2026. Entrou em Contas a receber (CR-1285)." e "Voltar à lista →", sem outras ações;
  - o Histórico mostra no topo "Patrícia Moura — registrou a NF 1.285 — R$ 233.170,00, vencimento 10/11/2026 · Aprovada pelo cliente → Faturada";
  - no Início, o cartão "Setembro" mostra "Só 2 de 5 medições foram faturadas" e "R$ 410.685,00 valor medido".
- **CA-4** (conta a receber) Dado o faturamento do CA-3, Então existe a conta CR-1285: cliente Mineração Pedra Alta, "NF 1.285 — medição set/2026", R$ 233.170,00, vencimento 10/11/2026, sem recebimento, ligada à medição. Ela ainda não aparece na aba A receber de Contas (RN-7).
  - Dado o mesmo fluxo com vencimento 31/10/2026 (teste de API), Então a NF 1.285 aparece em A receber › A vencer, com o mesmo vencimento da NF 1.284. O resumo de Contas passa a "a receber" R$ 643.788,00 e "saldo previsto" R$ 588.958,00.
  - Dado o detalhe do CT-2025-009 (Faturada no seed), Então o Próximo passo mostra "Entrou em Contas a receber (CR-1284)".
- **CA-5** (NF a partir da aprovada do seed) Dado o CT-2023-011 (Aprovada pelo cliente no seed), Então "Registrar nota fiscal" sugere "1.285". Quando registra a NF 1.285 com vencimento 15/11/2026, Então a medição fica "Faturada · NF 1.285" de R$ 85.680,00, e a CR-1285 é da Metalúrgica Ferrovale.
- **CA-6** (recusas, pela API) Nos casos abaixo, a API recusa, e nada muda: status, NF, contas a receber, histórico e auditoria continuam iguais.
  - NF 1.284 no CT-2023-011 → 409 "A NF 1.284 já está registrada na medição do CT-2025-009.";
  - NF 1.276 → 409 "Já existe a conta a receber CR-1276.";
  - NF vazia → 422 "Informe o número da NF.";
  - vencimento vazio ou "31/02/2026" → 422 "Informe o vencimento.";
  - aprovação ou contestação com texto vazio → 422;
  - aprovar ou contestar o CT-2024-007 Em conferência → 409;
  - registrar NF no CT-2025-002 Enviada → 409;
  - retomar a conferência no CT-2023-011 Aprovada → 409;
  - qualquer ação no CT-2025-009 Faturada → 409;
  - qualquer ação levando uma versão ou um status desatualizados → 409 com a mensagem da 026b, RN-13.
- **CA-7** (perfis) Dado `marcela.bastos@exemplo.com.br` e `diretor.lessa@exemplo.com.br`, Então conseguem fazer as 4 ações (testes de API com dados criados no teste). Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam cada uma das 4 ações, Então recebem 403, e nada muda.
- **CA-8** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma medição Aprovada pelo cliente:
  - Quando um usuário de B chama cada uma das 4 ações com o id da medição de A, Então recebe 404, a medição de A continua igual, e nenhuma conta a receber é criada em A nem em B;
  - Quando A registra a NF 1.285 e B registra a NF 1.285 na sua medição, Então as duas são aceitas, e cada conta CR-1285 fica na sua empresa;
  - a lista de Contas de B não mostra a conta de A;
  - `CatalogoRlsTest` cobre qualquer tabela nova.
- **CA-9** (auditoria e transação) Dado o faturamento do CA-3, Então a auditoria tem uma linha da medição (autor Patrícia Moura, 06/10/2026 06:45, status aprovada → faturada, nota fiscal vazia → NF 1.285) e o lançamento da CR-1285. Dado que o lançamento da conta falha (teste que força o erro), Então a medição continua "Aprovada pelo cliente", sem NF, e sem linha nova no histórico.
- **CA-10** (estados, teste de componente) Durante a chamada, o botão de confirmação fica desabilitado ("Registrando…"), e um segundo clique não faz nova chamada. Se a API falha ou não há conexão, Então o modal continua aberto com o que foi digitado e a mensagem "Não foi possível concluir. Tente de novo." Se a resposta é 409 de NF repetida, Então a mensagem aparece junto ao campo Número da NF. Se é 409 de mudança simultânea, Então aparece "Abrir de novo", como na 026b.

## Dados de teste
Do `docs/design/dados-ficticios.json` (`medicoes` e `contas_receber`, já no seed da 026 e da 027):

| Registro | Uso |
|---|---|
| `MED-CT-2025-002-2026-09`, Enviada ao cliente, R$ 44.935,00 | CA-1, CA-2 |
| `MED-CT-2024-007-2026-09`, depois da 026b (R$ 233.170,00, versão 2, enviada) | CA-3, CA-4, CA-9 |
| `MED-CT-2023-011-2026-09`, Aprovada pelo cliente, R$ 85.680,00 | CA-5, CA-6 |
| `MED-CT-2025-009-2026-09`, Faturada · NF 1.284, e `CR-1284` | CA-4 (ligação no seed), CA-6 |
| `CR-1276` (NF 1.276, jul/2026, sem medição) | CA-6 |
| Resumo de Contas da 027 (a receber R$ 410.618,00, saldo previsto R$ 355.788,00) | CA-4 |
| Usuários `patricia.moura`, `diretor.lessa`, `marcela.bastos`, `julio.ramos`, `edson.pires` e `renata.duarte` (@exemplo.com.br) | CA-1, CA-7 |
| Empresas A e B criadas no teste | CA-7, CA-8 |

## Fora do escopo
- Portal do cliente (B5): a cliente aprovar ou contestar pela própria tela, o link na mensagem e o "Baixar PDF da medição".
- Emitir a nota fiscal, integração com prefeitura ou contabilidade (Futuro).
- Cancelar ou estornar um faturamento, trocar a NF registrada, receber (dar baixa) na conta. A baixa é da 027b.
- Sugerir o vencimento a partir do contrato (o contrato não tem prazo de pagamento).
- Gerar a medição a partir das viagens (026b, RN-1).
- Avisar alguém por e-mail ou WhatsApp quando a medição é aprovada ou faturada.

## Perguntas em aberto
- [ ] (bloqueante? não) Quando o cliente aprova a medição, como ele avisa hoje (e-mail, WhatsApp, assinatura no papel)? Precisa guardar o comprovante (anexo)? — quem responde: diretor do cliente-piloto. Recomendação: nesta demanda, só o texto "Como o cliente aprovou". O anexo pode usar depois o armazenamento de arquivos da ADR-024.
- [ ] (bloqueante? não) O vencimento da nota segue uma regra fixa por cliente (por exemplo, "todo dia 10")? — quem responde: diretor do cliente-piloto. Se seguir, vira configuração do contrato e sugestão no campo.
- [ ] (bloqueante? não) O número da conta a receber é sempre "CR-" + o número da NF? — quem responde: Isabela (padrão da massa). Recomendação: sim, até a 027b decidir outro padrão.

## Notas do analista
- **Divisão:** esta é a segunda metade do fluxo 4 (ver as Notas da 026b). Junta, as duas cobrem o fluxo inteiro, com a aprovação interna no lugar do portal. Estimativa: ~2 dias.
- **Coordenação com a 027b:** esta demanda precisa de uma API pública do módulo `contas` para lançar uma conta a receber ligada a uma medição. Se a 027b ("lançar conta") entrar antes, esta reaproveita. Se entrar depois, a 027b reaproveita a desta. Quem entrar primeiro cria; a outra registra a decisão.
- **Portal (Fase 2):** quando o B5 vier, a aprovação pelo portal leva à mesma transição Enviada → Aprovada, com quem = a usuária cliente. A aprovação interna continua existindo para quem responde por e-mail.
- **Demonstração:** depois do fluxo 4, reaplicar o seed volta o CT-2024-007 para "Em conferência" e remove a CR-1285.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V44** (`V44__resposta_do_cliente_e_nota_fiscal.sql`), só colunas novas, sem tabela nova:
  - `medicao`: a aprovação (`aprovada_em`, `aprovada_por`, `aprovacao`), a contestação (`contestada_em`, `contestada_por`, `contestacao`) e a nota (`nf_numero`, `nf_vencimento`), com índice único `(empresa_id, nf_numero)` (RN-5);
  - `conta_receber`: `medicao_id`, único, ligando a conta à medição que a lançou (RN-6).
- **Módulo `contas`**: API pública nova `ContasAReceber` (lançar a conta de uma medição, saber se um número existe e qual conta é de uma medição). O lançamento entra na transação de quem chama e grava a sua linha na auditoria (`conta_receber`, criação). Dependência `medicoes` → `contas`, sem ciclo.
- **Módulo `medicoes`**: `AcoesNaMedicao` ganha aprovar, contestar, retomar a conferência e registrar a NF, com a mesma trava, versão e status da 026b; `ProblemaDaMedicao` ganha os textos da RN-5. O detalhe passa a trazer a aprovação, a contestação, o faturamento (NF, vencimento e a conta a receber) e a sugestão da próxima NF.
- **Seed** (`scripts/gerar_seed_medicoes.py`): ao ser reaplicado, limpa a aprovação, a contestação e a NF das medições, devolve a NF 1.284 ao CT-2025-009 (com o vencimento da CR-1284), apaga as contas a receber lançadas pelas medições do seed e liga a CR-1284 à medição do CT-2025-009.
- **Frontend**: o Próximo passo de Enviada, Aprovada, Contestada e Faturada; os modais de aprovação, contestação e nota fiscal sobre o `ModalDeAcao` da 026b; o 409 de NF repetida junto ao campo.
- **Riscos:** o resumo de Contas do seed não muda (a CR-1285 só aparece com vencimento na janela). O seed das medições passa a mexer em `conta_receber` (só nas contas ligadas às medições do seed).

## Notas do dev
Branch: `demanda/026c-medicoes-aprovacao-do-cliente-nota-fiscal-e-faturada`.

**Como testar manualmente** (perfil local, seed da IML):
1. Entre como `patricia.moura@exemplo.com.br` e abra Financeiro › Medições › CT-2025-002 (Enviada). O Próximo passo mostra "Registrar aprovação do cliente" e "Registrar contestação do cliente".
2. Registre a contestação e depois "Retomar conferência": volta para Em conferência, versão 1, com "Gerar PDF para o cliente".
3. No CT-2024-007, faça o fluxo da 026b (abono, prévia e envio), registre a aprovação e clique em "Registrar nota fiscal". O número vem "1.285". Informe o vencimento 10/11/2026 e confirme. O Próximo passo mostra a NF, o vencimento e "(CR-1285)", que leva a Contas › A receber.
4. No Início, o cartão "Setembro" mostra "Só 2 de 5 medições foram faturadas". Em Contas, a CR-1285 só aparece com o vencimento na janela de 30 dias (RN-7).
5. Para repetir, reaplique o seed das medições: as medições voltam ao estado da massa e a CR-1285 sai.

**Decisões:**
- Rotas: `POST /api/medicoes/{id}/aprovacao`, `/contestacao`, `/retomar-conferencia` e `/nota-fiscal`. Todas levam a versão e o status vistos, como na 026b.
- O número da NF fica em `nf_numero` (inteiro, único na empresa), e `nota_fiscal` continua com o texto "NF 1.285" que a lista já mostrava. A API aceita "1285" ou "1.285" e o vencimento em "aaaa-mm-dd" ou "dd/mm/aaaa". A tela manda "aaaa-mm-dd".
- A sugestão da NF (`proximaNotaFiscal`) vem no detalhe, só na aprovada.
- Ordem das recusas da NF: primeiro o status (409), depois o número e o vencimento (422), depois a NF em outra medição e a conta já existente (409, com `codigo: "nota_fiscal"`, que a tela mostra junto ao campo do número).
- A aprovada da massa (CT-2023-011) não tem o registro de quem aprovou. O Próximo passo mostra "✓ Aprovada pelo cliente." [HIPÓTESE]. Pelo mesmo motivo, a contestada sem registro mostra só "Contestada pelo cliente.".
- O exemplo do campo da contestação é "Ex.: a viagem de 07/09 foi feita por outro veículo" [HIPÓTESE]. No da aprovação, o nome vem do contato do cliente e a data é a de hoje.
- O vencimento da NF 1.284 do seed é o da CR-1284 (D + 25). O seed das medições liga a CR-1284 à medição e, ao ser reaplicado, apaga só as contas a receber lançadas pelas medições do seed.
- Auditoria (ADR-019):
  - `medicao`: status com o texto do cliente como motivo, na aprovação e na contestação; status, notaFiscal e vencimento na NF;
  - `conta_receber`: criação com número, descrição, valor e vencimento, gravada pelo módulo `contas`.
- A 027b reaproveita `ContasAReceber` para lançar contas (ver as Notas do analista).
- e2e: `e2e/zz-fluxo-4-faturamento.spec.ts` faz o CA-3 inteiro. Ele muda o seed (valor medido, faturadas, Rentabilidade), por isso o nome o faz rodar por último. Para rodar de novo localmente, reaplique o seed.

**Débitos técnicos:**
- A hora da auditoria continua vindo de `Instant.now()` no `RegistroExplicito`, como na 026b. Por isso o CA-9 confere o autor e as alterações na auditoria, e a hora (06:45) no histórico da medição, que usa o relógio da aplicação.
- O e2e do fluxo 4 não é repetível no mesmo banco sem reaplicar o seed. Num retry do CI depois de uma falha no meio do fluxo, ele falha de novo.

**Verificação local:** `./mvnw verify` (563 testes, com Docker), `npm run lint`, `npm test` (647 testes), `npm run build` e os e2e de Medições, Contas e do fluxo 4, contra um backend e um banco próprios nas portas 8097 e 5446.

**CAs e testes:**

| CA | Teste |
|---|---|
| CA-1 | `RespostaDoClienteENotaFiscalComOSeedTest.ca1_…`; `resposta-e-nota-fiscal.spec.ts` "CA-1" |
| CA-2 | `RespostaDoClienteENotaFiscalComOSeedTest.ca2_…`; `resposta-e-nota-fiscal.spec.ts` "CA-2" |
| CA-3 | `e2e/zz-fluxo-4-faturamento.spec.ts`; `RespostaDoClienteENotaFiscalComOSeedTest.ca3_ca4_…`; `resposta-e-nota-fiscal.spec.ts` "CA-3" |
| CA-4 | `RespostaDoClienteENotaFiscalComOSeedTest.ca3_ca4_…`, `ca4_comVencimento31_10…` e `ca4_oCT2025009…`; `resposta-e-nota-fiscal.spec.ts` "CA-4" |
| CA-5 | `RespostaDoClienteENotaFiscalComOSeedTest.ca5_…`; `resposta-e-nota-fiscal.spec.ts` "CA-5" |
| CA-6 | `RespostaDoClienteENotaFiscalComOSeedTest.ca6_…`; `TextosDaMedicaoTest.rn4_026c_…` |
| CA-7 | `RespostaDoClienteENotaFiscalApiTest.ca7_…` (2 testes) |
| CA-8 | `RespostaDoClienteENotaFiscalApiTest.ca8_…`; `CatalogoRlsTest` (sem tabela nova) |
| CA-9 | `RespostaDoClienteENotaFiscalComOSeedTest.ca9_…` (2 testes, um com a falha forçada no lançamento da conta) |
| CA-10 | `resposta-e-nota-fiscal.spec.ts` "CA-10" (3 testes) |

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/026c-medicoes-aprovacao-do-cliente-nota-fiscal-e-faturada.md`.
