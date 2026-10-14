---
id: 027b
titulo: Lançar, editar, baixar e cancelar contas a pagar e a receber, estornar a baixa e informar o saldo dos bancos
status: pronta
prioridade: MVP
depende_de: [027, 026c, 030a, 030b, 030d]
telas: ["Financeiro.dc.html (tela única \"Como está o dinheiro\"): Movimentações, gaveta da conta (dw.isMov) e Caixa projetado (#fin-caixa)", "PROMPT-DESIGN B2 Contas a pagar e a receber", "Fluxo4.dc.html (\"Entrou em Contas a receber\")"]
perfis: [administrador, diretor, administrativo]
migracao: V65
criada_em: 2026-10-14
---

# 027b — Lançar, editar, baixar e cancelar contas, estornar a baixa e informar o saldo

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Faz parte da trilha "operar sem a massa" (14/10/2026). Uma avaliação da `main` mostrou que uma empresa de verdade ainda não consegue operar o Financeiro. A tela "Como está o dinheiro" (030a a 030d) só lê as contas do seed. A única conta que nasce pelo sistema é a conta a receber da medição faturada (026c). Não dá para lançar a folha, o diesel ou o financiamento, registrar que uma conta foi paga ou recebida, desfazer um engano nem informar o saldo dos bancos, de onde o caixa projetado (030b) parte. Uma empresa nova, criada pela 014c, abre o Financeiro e vê "Saldo não informado", sem nenhum jeito de sair disso.

A 027 deixou para esta demanda: lançar, editar, baixar (receber ou pagar), cancelar e informar o saldo (027, Fora do escopo). A ligação da medição faturada com a conta a receber já foi feita pela 026c (API pública `contas.ContasAReceber`, coluna `medicao_id` com índice único). Aqui ela só é conferida de ponta a ponta e passa a conviver com as contas lançadas à mão.

O design atual (`docs/design/atual/Financeiro.dc.html`) não tem botões nem modais para lançar, baixar ou cancelar: o protótipo só lê. Por isso, a posição dos botões e os textos dos modais são [HIPÓTESE], seguindo os padrões que já existem no produto: botões com canto de 10 px, o vermelho para a ação que resolve e o contorno para a que navega; o `ModalDeAcao` da 026b; a gaveta da conta da 030d.

Hoje, fora do Movia, o diretor controla isso em planilha e caderno (contexto.md, "Ferramentas atuais"). Qualquer passo mais trabalhoso que a planilha vai ser abandonado (contexto.md, "Concorrente real é planilha + WhatsApp").

## Objetivo
O financeiro lança as contas a pagar e a receber da empresa e corrige ou cancela as que estão em aberto. Quando o dinheiro sai ou entra, registra a baixa (com a data e o valor pago) e pode estorná-la se errou. Também informa o saldo dos bancos. Tudo fica no histórico, e a tela "Como está o dinheiro", o caixa projetado e o Início passam a refletir essas ações.

## Histórias
- Como administrativo, quero lançar a folha, o diesel e as parcelas que a empresa tem a pagar, para o caixa projetado mostrar a realidade, e não só o que veio do seed.
- Como administrativo, quero lançar uma nota a receber emitida antes do Movia, para cobrar e acompanhar essa nota no mesmo lugar das outras.
- Como administrativo, quero registrar que paguei ou recebi uma conta, com a data e o valor que de fato saiu ou entrou, para ela sair do "em aberto" e do caixa projetado.
- Como diretor, quero estornar uma baixa feita por engano e cancelar uma conta lançada errada, com o motivo, para corrigir sem apagar nada.
- Como diretor, quero informar o saldo dos bancos, e ser avisado quando ele ficou velho depois de pagamentos e recebimentos, para o caixa projetado partir de um número verdadeiro.

## Regras de negócio
"D" é o dia de `America/Sao_Paulo` (030a, RN-3). Nos testes, D = 06/10/2026, uma terça-feira. Valores em reais **com centavos** nos modais e na gaveta, e sem centavos no resto da tela (030a, Notas do analista).

- **RN-1** **Situação da conta.** Acrescenta "cancelada" à regra da 027 (RN-2) e da 030a (RN-3), que continua calculada na leitura: _(fonte: 027 RN-2; ADR-010; [HIPÓTESE] na cancelada)_
  - **cancelada**: tem cancelamento. Vale sobre todas as outras;
  - **quitada** (paga ou recebida): tem baixa;
  - **vencida**: vencimento antes de D e sem baixa;
  - **em aberto**: o resto.

  "Em aberto ou vencida" é o que esta demanda chama de **conta pendente**.
- **RN-2** **Conta cancelada fica fora de todas as somas e listas**, salvo quando se pede por ela: _(fonte: ADR-010, nada some em silêncio; [HIPÓTESE] no lugar onde ela aparece)_
  - nada que é somado ou contado a inclui: a Visão do período, as abas, "O que precisa de atenção", "Contas a receber e a pagar" (posição de hoje), o Caixa projetado e a simulação (030b), a cobrança (030d), as notas da gaveta do contrato (030c), o "dados desde" (030a, RN-6) e o cartão "Próximos 30 dias" do Início (027);
  - o filtro **Status** das Movimentações (030a, RN-8) ganha a opção **"Cancelada"**. Só com ela as canceladas aparecem na lista, com o Status "Cancelada" em cinza e o valor riscado. A busca também só as encontra com esse filtro;
  - a conta cancelada abre a gaveta normalmente (RN-12), com o cancelamento e o histórico, sem ações.
- **RN-3** **Lançar conta.** O botão **"Lançar conta"** (vermelho, canto de 10 px) fica no cabeçalho das Movimentações, à direita da busca. Ele abre o modal já no tipo da aba aberta: "A pagar" na aba A pagar, "A receber" na aba A receber e "A pagar" na aba Todas. O tipo troca no próprio modal (dois botões, "A pagar" e "A receber"). _(fonte: [HIPÓTESE], o design não tem o botão; padrão de botões do revamp)_
  - **Conta a pagar** ("Lançar conta a pagar"):
    - **Descrição (fornecedor)**, obrigatória, até 200 caracteres. Exemplo: "Ex.: Distribuidora de diesel — carga da semana";
    - **Categoria**, obrigatória. A lista mostra, nesta ordem, Pessoal, Encargos, Impostos, Combustível, Frota, Manutenção e Administrativo [HIPÓTESE: as 6 da massa (027, RN-4) mais "Impostos", que o conselho apontou como gasto grande que faltava], depois as outras categorias que a empresa já usou e, por fim, "Outra…". "Outra…" abre um campo de texto de até 40 caracteres;
    - **Valor**, obrigatório, maior que zero, em R$ 1.234,56;
    - **Vencimento**, obrigatório, dd/mm/aaaa. Pode estar no passado: a conta já nasce vencida, o que serve para quem passa as contas da planilha para o Movia.
  - **Conta a receber** ("Lançar conta a receber"):
    - **Cliente**, obrigatório, entre os clientes da empresa. Os clientes encerrados ficam de fora, se a 014c já tiver criado o encerramento;
    - **Categoria**: "Medição" (escolhida ao abrir) ou "Outra receita" [HIPÓTESE];
    - **Nº da NF**, opcional, aceita "1290" ou "1.290" (como na 026c, RN-4);
    - **Descrição**, obrigatória, até 200 caracteres. Com NF, vem sugerida como "NF 1.290" e pode ser completada ("NF 1.290 — medição jul/2026");
    - **Valor** e **Vencimento**, como na conta a pagar.
  - Botões "Cancelar" e "Lançar conta". Ao lançar, o modal fecha, a tela recarrega e aparece o aviso "✓ CP-0911 lançada." (ou "✓ CR-1290 lançada."), que some sozinho.
- **RN-4** **Número da conta**, gerado pelo sistema, nunca digitado, único por empresa (027, RN-1): _(fonte: padrão da massa e da 026c, RN-6; [HIPÓTESE] na conta sem NF)_
  - **a pagar**: "CP-" mais o maior número CP da empresa + 1, com 4 dígitos. No seed, a próxima é a CP-0911. Numa empresa sem conta, a primeira é a CP-0001;
  - **a receber com NF**: "CR-" mais o número da NF sem ponto (CR-1290), o mesmo padrão da medição faturada (026c, RN-6);
  - **a receber sem NF**: "CR-A" mais a sequência própria das avulsas da empresa, com 4 dígitos (CR-A0001). Assim, o número nunca ocupa o de uma NF futura.

  Dois lançamentos ao mesmo tempo não podem gerar o mesmo número.
- **RN-5** **NF única por empresa, também nas contas lançadas à mão.** _(fonte: 026c RN-5, RN-6)_
  - Ao lançar uma conta a receber com uma NF que já tem conta (CR-1284): 409 "Já existe a conta a receber CR-1284.", o texto da 026c.
  - NF registrada numa medição: 409 "A NF 1.284 já está registrada na medição do CT-2025-009.".
  - O contrário já vale pela 026c: registrar na medição uma NF que já tem conta lançada à mão responde 409 "Já existe a conta a receber CR-1290.".
  - Para isso não virar armadilha, a **sugestão da próxima NF** da 026c (RN-4, o maior número de NF + 1) passa a considerar também as NF das contas a receber da empresa, e não só as das medições.
- **RN-6** **Validação do lançamento e da edição**, pela API (422, com a mensagem junto ao campo) e na tela, que não envia com campo obrigatório vazio: _(fonte: [HIPÓTESE] nos textos, no padrão da 026c e da 024b)_
  - descrição vazia ou só com espaços: "Informe a descrição.";
  - categoria vazia, ou "Outra…" sem texto: "Informe a categoria.";
  - cliente vazio, ou que não é da empresa: "Escolha o cliente.";
  - valor vazio, zero, negativo ou acima de R$ 999.999.999,99: "Informe um valor maior que zero.";
  - vencimento vazio ou inválido ("31/02/2026"): "Informe o vencimento.".
- **RN-7** **Editar conta pendente.** Na gaveta, o botão "Editar" (contorno) abre o mesmo modal do lançamento, com o título "Editar CP-0906", os campos preenchidos e o campo opcional **"Motivo da alteração"**. Botões "Cancelar" e "Salvar". _(fonte: [HIPÓTESE]; ADR-019)_
  - O tipo, o número e a NF não mudam. Para trocar a NF, cancela-se a conta e lança-se de novo.
  - **Conta lançada pela medição** (026c): só o **vencimento** muda. Os outros campos aparecem só para leitura, com o texto "Esta conta veio da medição do CT-2025-009. Valor, cliente e descrição seguem a medição.". Mudar outro campo pela API: 422 "Esta conta veio da medição: só o vencimento muda aqui.".
  - Conta quitada ou cancelada não se edita, e "Editar" não aparece. Pela API: 409 "Só uma conta em aberto ou vencida pode ser editada.".
  - Salvar sem mudar nada não grava nem gera linha no histórico (ADR-019, RN-2).
- **RN-8** **Baixa total** (registrar o pagamento ou o recebimento). Na gaveta da conta pendente, o botão vermelho **"Registrar pagamento"** (a pagar) ou **"Registrar recebimento"** (a receber) abre o modal "Registrar o pagamento da CP-0905?" ou "Registrar o recebimento da NF 1.282?". O modal mostra "Escritório de contabilidade (fictício) · R$ 2.800,00 · vence sáb, 10/10/2026" e tem: _(fonte: briefing do conselho, "medição → nota fiscal → a receber → recebido"; decisão P-1)_
  - **"Pago em"** ou **"Recebido em"**, obrigatório, dd/mm/aaaa, preenchido com D. Não pode ser depois de D: 422 "A data não pode ser depois de hoje.";
  - **"Valor pago"** ou **"Valor recebido"**, obrigatório, maior que zero, preenchido com o valor da conta. Vazio ou zero: 422 "Informe o valor pago." ou "Informe o valor recebido.";
  - embaixo do valor, a diferença, calculada enquanto se digita:
    - valor maior que o da conta: "R$ 300,00 a mais que o valor da conta (juros ou multa).";
    - menor: "R$ 140,00 a menos que o valor da conta (desconto).";
    - igual: nada;
  - botões "Cancelar" e "Registrar pagamento" (ou "Registrar recebimento").

  **A baixa é sempre total.** Qualquer valor pago quita a conta, e a diferença fica registrada como juros e multa ou desconto. Não existe baixa parcial nem saldo restante. Quem recebeu só uma parte e espera o resto lança uma conta nova com o que falta. Depois da baixa, o aviso "✓ Pagamento da CP-0905 registrado." (ou "✓ Recebimento da NF 1.282 registrado.") e o lembrete da RN-11 aparecem.

  Recusas: conta já quitada, 409 "Esta conta já está paga." ou "Esta conta já foi recebida."; conta cancelada, 409 "Esta conta está cancelada.".
- **RN-9** **Valor que conta nas somas.**
  - Na conta **quitada**, conta o **valor pago**, que é o dinheiro que de fato saiu ou entrou: no "recebido" e no "pago" da Visão do período, nas Recebidas e Pagas da posição de hoje e na coluna Valor das Movimentações.
  - Na conta **pendente**, conta o valor da conta.
  - As contas quitadas da massa (CR-1276 e CP-0895) passam a ter o valor pago igual ao valor delas.

  _(fonte: [HIPÓTESE]; 030a RN-9, RN-12)_
- **RN-10** **Estornar a baixa.** Na gaveta da conta quitada, o botão "Estornar baixa" (contorno) abre o modal "Estornar o pagamento da CP-0905?" (ou "Estornar o recebimento da NF 1.282?"). O modal tem: _(fonte: ADR-010; [HIPÓTESE] nos textos)_
  - o texto "A conta volta a ficar em aberto (ou vencida). A baixa de R$ 2.660,00 em 06/10/2026 continua no histórico.";
  - o campo obrigatório **"Motivo do estorno"**;
  - os botões "Voltar" e "Estornar baixa".

  O estorno apaga a baixa da conta, mas a baixa e o estorno ficam no histórico, com o motivo. Recusas:
  - motivo vazio: 422 "Informe o motivo.", o texto da ADR-019;
  - conta não quitada: 409 "Esta conta não tem baixa para estornar.".

  Depois do estorno, a conta pode ser baixada de novo.
- **RN-11** **Saldo dos bancos.** _(fonte: 027 RN-1 e RN-3; 030b RN-2 e RN-12; briefing, resposta D, "O saldo de R$ 248.400: de onde saiu?"; [HIPÓTESE] nos textos)_
  - No Caixa projetado, embaixo de "Hoje, nos bancos", aparecem "informado em 06/10/2026" e o link **"Informar saldo"**. No estado sem saldo (030b, RN-12), o cartão ganha o botão vermelho "Informar saldo".
  - O modal "Saldo dos bancos" mostra o texto "Some o que está em todas as contas bancárias da empresa. O caixa projetado começa nele." e tem três campos:
    - **Data**, obrigatória, preenchida com D. Não pode ser depois de D: 422 "A data não pode ser depois de hoje.";
    - **Valor**, obrigatório, que **pode ser negativo** (conta no vermelho). Vazio: 422 "Informe o saldo.";
    - **Observação**, opcional, até 200 caracteres.

    Botões "Cancelar" e "Salvar saldo".
  - Continua um saldo por dia (027, RN-1). Informar de novo na mesma data **altera** aquele saldo, e o histórico guarda antes → depois. "Hoje, nos bancos" é o último saldo com data até D (027, RN-3).
  - **A baixa não mexe no saldo sozinha.** O Movia não fala com o banco: o saldo é o que alguém informou. Para o caixa não ficar enganado sem ninguém saber:
    - quando há baixas, sem estorno, registradas **depois** do momento em que o último saldo foi informado ou alterado, o Caixa projetado mostra, embaixo dos três números, a faixa laranja "1 baixa registrada depois do último saldo (−R$ 143.900). Atualize o saldo para o caixa projetado ficar certo." e o link "Informar saldo";
    - o valor da faixa é a soma das recebidas menos a soma das pagas, pelo valor pago;
    - a faixa some quando um saldo é informado ou alterado depois dessas baixas;
    - o aviso de sucesso da baixa (RN-8) termina com "Atualize o saldo dos bancos quando o dinheiro sair." (ou "…entrar.").
- **RN-12** **Gaveta da conta** (030d), o que muda: _(fonte: 030d RN-2; [HIPÓTESE] na disposição, abaixo do "De onde vem")_
  - **Ações**, abaixo do cabeçalho e no lugar do "Cobrar o Diego", que continua onde a 030d o pôs:
    - conta pendente: "Registrar pagamento" ou "Registrar recebimento" (vermelho), "Editar" e "Cancelar conta" (contorno);
    - conta quitada: "Estornar baixa" (contorno);
    - conta cancelada: nenhuma.
  - **Baixa**, na conta quitada: "Paga em 06/10/2026 · R$ 2.660,00 (desconto de R$ 140,00) · registrada por Patrícia Moura". Na recebida, "Recebida em …" e "(juros ou multa de R$ 300,00)". Para as quitadas da massa, que não têm quem registrou, só "Paga em 23/09/2026 · R$ 61.950,00".
  - **Cancelamento**, na cancelada: a faixa cinza "Cancelada em 06/10/2026 por Sr. Lessa: "Compra desistida; o fornecedor não entregou."".
  - **Histórico**, no fim da gaveta, do mais recente para o mais antigo. Cada linha traz a data, a hora e quem fez. Exemplos:
    - "06/10/2026 07:12 · Patrícia Moura — registrou o pagamento: R$ 2.660,00 em 06/10/2026 (desconto de R$ 140,00)";
    - "estornou a baixa: "Pago na conta errada"";
    - "alterou: Vencimento 15/10/2026 → 19/10/2026";
    - "cancelou: "<motivo>"";
    - "lançou a conta" (a da medição: "lançada pela medição do CT-2023-011").

    Conta sem nenhuma ação: "Nenhuma alteração registrada.".
  - Depois de uma ação, a gaveta e a tela recarregam e a gaveta continua aberta na mesma conta.
- **RN-13** **Cancelar conta.** "Cancelar conta" abre o modal "Cancelar a CP-0910?", com: _(fonte: ADR-010; regras.md, "Nada se apaga em silêncio")_
  - o texto "A conta sai das somas e do caixa projetado, mas continua no histórico e aparece no filtro Status "Cancelada".";
  - o campo obrigatório **"Motivo do cancelamento"**;
  - os botões "Voltar" e "Cancelar conta".

  A conta nunca é apagada: nem pela tela nem pela API, e o banco não deixa a aplicação apagar uma conta. Recusas:
  - motivo vazio: 422 "Informe o motivo.";
  - conta quitada: 409 "Estorne a baixa antes de cancelar.";
  - conta já cancelada: 409 "Esta conta já está cancelada.";
  - **conta lançada pela medição**: 409 "Esta conta veio da medição do CT-2025-009 e não se cancela por aqui.". Na gaveta, "Cancelar conta" não aparece. Desfazer um faturamento fica fora (026c, Fora do escopo).
- **RN-14** **A medição faturada vira conta a receber, sem duplicar.** O caminho é o da 026c (RN-6) e não muda. Esta demanda garante: _(fonte: 026c RN-6; 027 Fora do escopo)_
  - a conta da medição é uma conta como as outras: aparece no Financeiro, pode ser baixada e estornada e tem o vencimento editável (RN-7);
  - **uma medição, uma conta**: o índice único de `medicao_id` (V44) continua. Repetir o faturamento (clique duplo, nova chamada à API, corrida) não cria uma segunda conta: a 026c já recusa com 409, porque a medição está "Faturada";
  - a medição gerada pela 026d percorre o mesmo fluxo da 026b e da 026c, sem caminho novo;
  - a baixa da conta **não** muda o status da medição: ela continua "Faturada" [HIPÓTESE, P-4].
- **RN-15** **Mudança simultânea e clique duplo.** _(fonte: 026b RN-13; ADR-030, versão)_
  - Toda ação sobre uma conta (editar, baixar, estornar, cancelar) leva a versão que a gaveta mostrou. Se a conta mudou, a resposta é 409 "Esta conta mudou desde que você a abriu. Abra de novo.", com o botão "Abrir de novo", como na 026b, e nada é gravado.
  - Durante a chamada, o botão de confirmação fica desabilitado, com "Salvando…".
  - Um segundo clique não faz nova chamada. Duas chamadas iguais ao mesmo tempo gravam uma só: a segunda recebe 409.
- **RN-16** **Histórico e auditoria** (ADR-019, registro explícito `RegistroDeHistorico`, como a 026c faz em `conta_receber`). Cada ação gera uma linha na mesma transação. Se uma das gravações falha, nada muda. _(fonte: ADR-010, ADR-019; HANDOFF §6, regra 13)_

  | Ação | Entidade | Operação | O que vai na linha |
  |---|---|---|---|
  | lançar | `conta_pagar` ou `conta_receber` | criação | número, descrição, categoria, cliente (pelo nome), NF, valor e vencimento |
  | editar | idem | alteração | só os campos que mudaram (antes → depois) e o motivo, se houver |
  | baixar | idem | alteração, com `detalhe.acao = baixa` | data e valor pago (vazio → valor) e a diferença |
  | estornar | idem | alteração, com `detalhe.acao = estorno_da_baixa` | data e valor pago (valor → vazio) e o motivo |
  | cancelar | idem | cancelamento | o motivo |
  | informar saldo | `saldo_bancario` | criação ou alteração | data, valor (antes → depois) e observação |

  O autor vem da sessão. Valores sem formatação ("2660.00", datas ISO), formatados na tela.
- **RN-17** **Perfis.** _(fonte: 027 RN-5; 030a RN-17; PROMPT-DESIGN §3)_
  - `administrador`, `diretor` e `administrativo` fazem todas as ações. O admin do sistema entra como administrador (ADR-021).
  - `trafego`, `manutencao`, `motorista` e `cliente` recebem 403 em todas as rotas novas e não veem nenhum botão, porque já não abrem o Financeiro.
- **RN-18** **Isolamento.** _(fonte: regras.md, Multiempresa; ADR-001, ADR-015)_
  - Qualquer ação sobre uma conta de outra empresa responde 404, e nada muda nas duas empresas.
  - Lançar uma conta a receber com o cliente de outra empresa: 422 "Escolha o cliente.".
  - Cada empresa tem a sua sequência de números (CP-0001 numa e CP-0001 na outra) e o seu saldo.
  - Toda tabela ou coluna nova segue com `empresa_id` e RLS forçado e entra no `CatalogoRlsTest`.
- **RN-19** **Seed (só no perfil local)**, como a ADR-030 e a 030d (RN-14). Reaplicar o seed das contas:
  - apaga as contas da IML lançadas pela tela, com o histórico delas;
  - devolve as contas da massa ao estado da massa: sem baixa nova, sem estorno, sem cancelamento e com os campos originais. Some também o histórico dessas ações;
  - devolve o saldo de R$ 248.400,00 em D e apaga os outros saldos informados na IML.

  Só na IML, só com o papel dono. O papel da aplicação continua sem `DELETE` nas contas (RN-13).

## Critérios de aceite
Dados: seed local da IML (026, 026c, 027, 030a a 030d), D = 06/10/2026 (terça), relógio do teste em 06/10/2026 07:10, `patricia.moura@exemplo.com.br` (administrativo), salvo indicação. Os valores da tela seguem a 030a (sem centavos); os do modal e da gaveta, com centavos.

- **CA-1** (lançar conta a pagar) Na aba A pagar, Quando a administrativa clica em "Lançar conta", Então o modal abre como "Lançar conta a pagar", com a categoria vazia e as 7 opções da RN-3 seguidas de "Outra…".
  - Quando preenche "Posto Avenida (fictício) — diesel da semana", Combustível, "18.500,00" e 16/10/2026 e clica em "Lançar conta", Então:
    - aparece "✓ CP-0911 lançada.";
    - em Este mês, a aba mostra "A pagar · 11" e a linha de 16/10 "sex": "Posto Avenida (fictício) — diesel da semana", "CP-0911", Despesa, Combustível, "sem contrato", "A pagar" (cinza, porque vence depois de 7 dias; 030a, RN-13), "−R$ 18.500";
    - Despesas passa a "R$ 321.730", e Combustível a "R$ 78.300" nas despesas por categoria;
    - no Caixa projetado, "Em 05/11" passa a "R$ 337.288", e o menor saldo continua "R$ 26.580" (09 a 12/10);
    - no Início, "Próximos 30 dias" mostra "R$ 321.730,00 a pagar".
  - Quando escolhe "Outra…" e escreve "Pedágio", Então a conta é lançada com a categoria "Pedágio", que passa a aparecer na lista do próximo lançamento, antes de "Outra…".
- **CA-2** (lançar conta a receber) Quando abre "Lançar conta a receber", escolhe Hospital Vida Plena e informa a NF "1290", Então a descrição vem "NF 1.290".
  - Quando a completa para "NF 1.290 — medição jul/2026" e informa R$ 22.680,00 com vencimento 20/10/2026, Então nasce a CR-1290, Receita, categoria Medição, que aparece em A receber.
  - Quando lança, sem NF, Laticínios Vertente, "Outra receita", "Viagem extra — evento de 10/10", R$ 1.850,00, vencimento 26/10/2026, Então nasce a CR-A0001, e o filtro Categoria das Movimentações passa a ter "Outra receita (receita)".
  - Dado o CT-2023-011 (Aprovada pelo cliente no seed), Quando a administrativa abre "Registrar nota fiscal" (026c), Então o número sugerido é "1.291", e não "1.285" (RN-5).
- **CA-3** (validação e NF repetida) Pela API e pela tela, cada caso abaixo recusa com a mensagem exata da RN-6 ou da RN-5, e nada é gravado (nem conta nem histórico):
  - descrição vazia;
  - "Outra…" sem texto;
  - valor "0,00";
  - vencimento "31/02/2026";
  - conta a receber sem cliente;
  - NF 1.284, que já tem a CR-1284: 409 "Já existe a conta a receber CR-1284.".

  Dado a CR-1290 do CA-2, Quando a administrativa registra a NF 1.290 na medição do CT-2023-011, Então recebe 409 "Já existe a conta a receber CR-1290." (026c).
- **CA-4** (baixa total de conta a pagar com desconto) Quando abre a CP-0905 (Escritório de contabilidade) e clica em "Registrar pagamento", Então vê "Registrar o pagamento da CP-0905?", "Pago em" 06/10/2026 e "Valor pago" R$ 2.800,00.
  - Quando muda o valor para "2.660,00", Então aparece "R$ 140,00 a menos que o valor da conta (desconto).".
  - Quando confirma, Então:
    - a gaveta mostra "Paga", "Paga em 06/10/2026 · R$ 2.660,00 (desconto de R$ 140,00) · registrada por Patrícia Moura" e "Estornar baixa", sem "Registrar pagamento", "Editar" nem "Cancelar conta";
    - a CP-0905 sai do Caixa projetado (09/10 passa a R$ 29.380);
    - em Esta semana, Despesas passa a "R$ 221.680" · "R$ 2.660 pago · R$ 219.020 em aberto";
    - aparece "✓ Pagamento da CP-0905 registrado. Atualize o saldo dos bancos quando o dinheiro sair.".
  - Pagar em 07/10/2026 (amanhã): 422 "A data não pode ser depois de hoje.". Valor vazio: 422 "Informe o valor pago.".
- **CA-5** (recebimento da nota vencida, com juros) Quando abre a NF 1.282 (Atlas Log, vencida) e registra o recebimento em 06/10/2026 de R$ 24.500,00, Então:
  - o modal mostrou "R$ 300,00 a mais que o valor da conta (juros ou multa).";
  - a gaveta mostra "Recebida em 06/10/2026 · R$ 24.500,00 (juros ou multa de R$ 300,00) · registrada por Patrícia Moura", e o "Cobrar o Diego" some. A cobrança anterior, se houver, continua no histórico da 030d;
  - "O que precisa de atenção" deixa de ter "NF 1.282 da Atlas Log está vencida";
  - a posição de hoje de "A receber" mostra Vencidas "nenhuma" · "em dia" e Recebidas "R$ 260.960" · "2 contas nos últimos 30 dias";
  - em Este mês, Receitas passa a "R$ 435.118" · "R$ 24.500 recebido · R$ 410.618 em aberto"; em Mês anterior, a "R$ 236.460" · "R$ 236.460 recebido";
  - o interruptor "Simular: a Atlas Log paga a NF 1.282…" do Caixa projetado some, porque não há mais conta vencida (030b, RN-9);
  - no Início, o "+ R$ 24.200,00 em atraso" some.
- **CA-6** (estornar a baixa) Dado o recebimento do CA-5, Quando clica em "Estornar baixa", Então vê o texto da RN-10 com "R$ 24.500,00 em 06/10/2026", e "Estornar baixa" fica desabilitado com o motivo vazio.
  - Quando escreve "Valor caiu na conta de outro cliente" e confirma, Então a NF 1.282 volta a "Vencida", e o item de atenção, o "Cobrar o Diego" e o interruptor da simulação voltam.
  - O histórico da gaveta mostra, no topo, "estornou a baixa: "Valor caiu na conta de outro cliente"" e, embaixo, "registrou o recebimento: R$ 24.500,00 em 06/10/2026 (juros ou multa de R$ 300,00)".
  - Estornar a CP-0901, que está em aberto: 409 "Esta conta não tem baixa para estornar.". Baixar duas vezes a CP-0905 do CA-4: 409 "Esta conta já está paga.".
- **CA-7** (editar) Quando abre a CP-0906 (Financiamento ônibus 1010, vence 15/10/2026), clica em "Editar", muda o vencimento para 19/10/2026, escreve o motivo "Banco prorrogou a parcela" e salva, Então:
  - a linha das Movimentações mostra 19/10 "seg";
  - no Caixa projetado, a saída de R$ 9.870 passa de 15/10 para 19/10;
  - o histórico mostra "alterou: Vencimento 15/10/2026 → 19/10/2026 · "Banco prorrogou a parcela"".

  Salvar de novo sem mudar nada não cria linha no histórico. Dado a CR-1284, lançada pela medição do CT-2025-009, Quando clica em "Editar", Então só o vencimento está aberto, com o texto da RN-7. Pela API, mudar o valor dela responde 422 "Esta conta veio da medição: só o vencimento muda aqui.". Editar a CP-0905 paga: 409 "Só uma conta em aberto ou vencida pode ser editada.".
- **CA-8** (cancelar) Quando abre a CP-0910 (Pneus, R$ 13.800,00), clica em "Cancelar conta", escreve "Compra desistida; o fornecedor não entregou." e confirma, Então:
  - a CP-0910 some das Movimentações de Este mês ("14 movimentações", "A pagar · 9");
  - a posição de hoje de "A pagar" passa a "R$ 289.430" pendente;
  - "Em 05/11" do Caixa passa a "R$ 369.588";
  - no Início, o cartão mostra "R$ 289.430,00 a pagar".

  Quando filtra Status "Cancelada", Então vê só a CP-0910, com "Cancelada" e o valor riscado, e a gaveta mostra a faixa "Cancelada em 06/10/2026 por Patrícia Moura: "Compra desistida; o fornecedor não entregou."", sem ações. Recusas pela API:
  - cancelar sem motivo: 422 "Informe o motivo.";
  - cancelar a CP-0905 paga do CA-4: 409 "Estorne a baixa antes de cancelar.";
  - cancelar de novo a CP-0910: 409 "Esta conta já está cancelada.";
  - cancelar a CR-1284: 409 "Esta conta veio da medição do CT-2025-009 e não se cancela por aqui.". Na gaveta dela, "Cancelar conta" não aparece.

  Nenhuma rota apaga a conta. Pelo papel da aplicação, um `DELETE` direto em `conta_pagar` é recusado pelo banco.
- **CA-9** (saldo e aviso de saldo velho) Quando a administrativa registra o pagamento da CP-0901 (folha, R$ 143.900,00) em 06/10/2026, Então:
  - o Caixa projetado mostra a faixa "1 baixa registrada depois do último saldo (−R$ 143.900). Atualize o saldo para o caixa projetado ficar certo.";
  - "Hoje, nos bancos" continua "R$ 248.400", com "informado em 06/10/2026";
  - o menor saldo passa a "R$ 170.480" (09 a 12/10).

  Quando clica em "Informar saldo" e salva R$ 104.500,00 em 06/10/2026, Então:
  - "Hoje, nos bancos" passa a "R$ 104.500", o menor saldo volta a "R$ 26.580" e "Em 05/11", a "R$ 355.788";
  - a faixa some;
  - o histórico da empresa tem a alteração do saldo de 06/10/2026, R$ 248.400,00 → R$ 104.500,00.

  Saldo com data 07/10/2026: 422 "A data não pode ser depois de hoje.". Saldo de "−3.000,00" é aceito e aparece como "−R$ 3.000".
- **CA-10** (empresa sem saldo e sem contas) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno (sem saldo, 030b CA-8), Então o Caixa projetado mostra o texto da 030b (RN-12) e o botão "Informar saldo". Quando salva R$ 50.000,00 em 06/10/2026, Então o cartão mostra "Hoje, nos bancos" "R$ 50.000" e o gráfico. Quando lança a primeira conta a pagar da empresa, Então ela é a CP-0001.
- **CA-11** (medição faturada vira conta, sem duplicar) Dado o CT-2023-011 (Aprovada pelo cliente), Quando a administrativa registra a NF 1.285 com vencimento 15/10/2026 (026c), Então:
  - a CR-1285 aparece em A receber, com a gaveta mostrando "lançada pela medição do CT-2023-011" no histórico;
  - "Registrar recebimento" funciona como no CA-5, e a medição continua "Faturada · NF 1.285".

  Quando a mesma chamada de faturamento é repetida pela API, e também com duas chamadas ao mesmo tempo, Então a segunda recebe 409, e existe uma só conta a receber com essa medição.
- **CA-12** (mudança simultânea e clique duplo) Dado a CP-0906 aberta em duas sessões, Quando uma edita o vencimento e a outra tenta registrar o pagamento com a versão antiga, Então a segunda recebe 409 "Esta conta mudou desde que você a abriu. Abra de novo.", com "Abrir de novo", e nada é gravado. Clique duplo em "Registrar pagamento" faz uma chamada só. Duas chamadas de baixa ao mesmo tempo gravam uma baixa só (teste de API).
- **CA-13** (perfis) Dado `diretor.lessa@exemplo.com.br` e `marcela.bastos@exemplo.com.br`, Então fazem todas as ações (testes de API com dados criados no teste). Dado `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam cada rota nova (lançar, editar, baixar, estornar, cancelar, informar saldo e o histórico da conta), Então recebem 403, e nada muda.
- **CA-14** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um cliente, uma conta a pagar, uma conta a receber e um saldo:
  - Quando um usuário de B chama editar, baixar, estornar, cancelar e o histórico com o id de uma conta de A, Então recebe 404, e nada muda em A nem em B;
  - Quando B lança uma conta a receber com o cliente de A, Então recebe 422 "Escolha o cliente.";
  - Quando A e B lançam a primeira conta a pagar, Então as duas são a CP-0001, cada uma na sua empresa;
  - o saldo informado por B não aparece no caixa de A;
  - `CatalogoRlsTest` cobre qualquer tabela nova.
- **CA-15** (auditoria e transação) Dado os CA-1, CA-4, CA-6, CA-7, CA-8 e CA-9, Então o histórico da empresa tem uma linha por ação, com a autora Patrícia Moura, a entidade, a operação e os campos da RN-16. O estorno e o cancelamento levam o motivo; a baixa da CP-0905 leva "valor pago: vazio → 2660.00" e a diferença. Dado que a gravação do histórico falha (teste que força o erro), Então a baixa não fica gravada, e a conta continua em aberto.
- **CA-16** (estados, teste de componente)
  - Durante a chamada, o botão de confirmação mostra "Salvando…" e fica desabilitado.
  - Se a API falha ou não há conexão, Então o modal continua aberto com o que foi digitado e a mensagem "Não foi possível concluir. Tente de novo.".
  - Um 422 aparece junto ao campo; um 409 de NF repetida, junto ao "Nº da NF".
  - Esc e "Cancelar" ou "Voltar" fecham o modal sem gravar.
  - O histórico da gaveta mostra o esqueleto enquanto carrega, "Nenhuma alteração registrada." quando vazio e o erro com "Tentar de novo" se falha, sem derrubar a gaveta.
- **CA-17** (formatos pt-BR) Os campos de valor aceitam "1.850,00", "1850" e "1850,5" e mostram "R$ 1.850,50". As datas são digitadas e mostradas em dd/mm/aaaa. Na API, "1.850,00" e "1850.00" (aaaa-mm-dd para datas) são o mesmo valor. Nenhum texto novo usa ponto decimal.
- **CA-18** (seed) Dado as ações dos CA-1 a CA-9 na IML, Quando o seed das contas é reaplicado, Então:
  - a IML volta a 7 contas a receber, 11 a pagar e o saldo de R$ 248.400,00 em D;
  - a CP-0905 volta a pagar, a CP-0910 deixa de estar cancelada e a CP-0906 volta a vencer em 15/10;
  - não sobra linha do histórico dessas ações;
  - o script gera o mesmo arquivo quando roda duas vezes.

## Dados de teste
Do `docs/design/dados-ficticios.json`, já no seed da 026, da 026c, da 027 e da 030d (datas relativas a D):

| Registro | Uso |
|---|---|
| `contas_pagar` CP-0901 (folha, R$ 143.900,00, 07/10) | CA-6, CA-9 |
| CP-0905 (contabilidade, R$ 2.800,00, sáb 10/10) | CA-4, CA-6, CA-8, CA-15 |
| CP-0906 (financiamento 1010, R$ 9.870,00, 15/10) | CA-7, CA-12 |
| CP-0910 (pneus, R$ 13.800,00, 30/10), a maior CP da massa | CA-1 (próxima CP-0911), CA-8 |
| CP-0895 (paga em 23/09, sem valor pago na massa) | RN-9, RN-12 (paga sem quem registrou) |
| `contas_receber` CR-1282 (Atlas Log, vencida, R$ 24.200,00) e `clientes` cli_atlas (Diego Furtado) | CA-5, CA-6 |
| CR-1284 (ligada à medição do CT-2025-009) | CA-3, CA-7, CA-8 |
| CR-1276 (recebida em 10/09) | CA-5 (Recebidas), RN-9 |
| `clientes` cli_vida_plena e cli_vertente | CA-2 |
| `medicoes` CT-2023-011 (Aprovada pelo cliente, R$ 85.680,00) | CA-2 (sugestão 1.291), CA-3, CA-11 |
| `saldo_bancario` R$ 248.400,00 em D | CA-9, CA-18 |
| Expresso Vale Sereno (sem saldo) e `equipe.movia@exemplo.com.br` | CA-10 |
| Usuários `patricia.moura`, `diretor.lessa`, `marcela.bastos`, `julio.ramos`, `edson.pires` e `renata.duarte` (@exemplo.com.br) | CA-13 |
| Empresas A e B criadas no teste | CA-14 |

## Fora do escopo
- **Baixa parcial**, saldo restante e várias baixas por conta (P-1).
- **Recorrência** (lançar a folha ou o aluguel todo mês sozinho) e **parcelamento** (gerar as 48 parcelas de um financiamento) (P-2). Continuam no bloco "Ainda não existe no Movia" (030a, RN-15: "Parcelas e recorrências").
- **Várias contas bancárias**, saldo por banco, **conciliação bancária** e importação de extrato (OFX): continuam em "Ainda não existe" ("Contas bancárias e conciliação").
- **Centro de custos** e rateio da despesa por contrato, linha ou ônibus.
- **Boleto, PIX**, código de barras, anexar boleto, comprovante ou NF à conta. O armazenamento da ADR-024 pode servir depois.
- **Integração contábil**, pacote para o contador, emissão de nota fiscal.
- Cadastro de **fornecedores**: a descrição continua em texto (027, RN-4).
- Lançar a conta a pagar sozinha a partir do **custo da OS** concluída (024b, 024c), do abastecimento ou da folha.
- **Cancelar ou estornar o faturamento** da medição, trocar a NF registrada e mudar o status da medição para "Recebida" quando a conta é baixada (026c; P-4).
- Juros e multa calculados pelo sistema, e régua de cobrança automática (030d cobra só a vencida, com prévia).
- Ajuste automático do saldo pelas baixas (RN-11, P-3).
- Exportar, imprimir e lançar em lote.
- Excluir conta: não existe (RN-13).

## Perguntas em aberto
- [x] (bloqueante? não) **P-1** A baixa pode ser parcial (o cliente pagou metade agora e metade depois)? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026, pela recomendação:** não. A baixa é total, com a data e o valor pago. A diferença fica registrada como juros e multa (a mais) ou desconto (a menos). Quem recebeu só uma parte e ainda espera o resto lança uma conta nova com o que falta. Baixa parcial vira demanda própria se o diretor pedir.
- [x] (bloqueante? não) **P-2** Entra lançar conta recorrente (a folha, o aluguel, todo mês)? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026, pela recomendação:** não nesta demanda. O lançamento é de uma conta por vez. A recorrência e as parcelas continuam em "Ainda não existe no Movia" e viram demanda própria depois desta.
- [x] (bloqueante? não) **P-3** A baixa deve mexer no saldo dos bancos sozinha? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não. Sem conciliação, uma conta automática confunde quando alguém registra uma baixa com data passada que o banco já tinha refletido. O saldo é sempre o informado, com a data em que foi informado, e o caixa avisa quando há baixas depois dele (RN-11). Se o diretor preferir o ajuste automático, vira demanda.
- [x] (bloqueante? não) **P-4** Quando a conta da medição é recebida, a medição muda para "Recebida"? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não nesta demanda. A medição continua "Faturada", e o recebimento aparece na conta. É uma mudança no ciclo da medição (026), fora da trilha.
- [x] (bloqueante? não) **P-5** Como numerar a conta a receber lançada à mão, sem NF? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** "CR-A" mais uma sequência própria (CR-A0001), para nunca ocupar o número de uma NF futura (RN-4). Com NF, vale o padrão da 026c ("CR-" + NF), e esta demanda responde a P-3 da 026c: o número é sempre "CR-" + NF quando há NF.
- [x] (bloqueante? não) **P-6** A lista de categorias das contas a pagar é fixa? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** é a lista da RN-3 (as 6 da massa mais "Impostos"), mais as que a empresa já usou, mais "Outra…" em texto. Cadastro de categorias fica para depois.
- [ ] (bloqueante? não) **P-7** Hoje, quem marca na planilha que uma conta foi paga, e com que frequência confere o saldo do banco (todo dia, toda semana)? Os bancos cobram juros ou dão desconto com frequência? — quem responde: diretor do cliente-piloto. A resposta ajusta o texto da faixa "Atualize o saldo" e diz se vale guardar o juro separado do desconto num relatório. Até lá, vale a RN-8 e a RN-11.
- [ ] (bloqueante? não) **P-8** Que contas a pagar todo mês a empresa tem (folha, INSS, FGTS, diesel, financiamentos, seguro, impostos)? — quem responde: diretor do cliente-piloto. A resposta confirma a lista de categorias (P-6) e dimensiona a demanda de recorrência (P-2).

## Notas do analista
- **Estimativa:** ~3 dias, no limite:
  - migração, regras e rotas, com histórico e testes: ~1,3 dia;
  - modal de lançar e editar (um só para os dois tipos), modais de baixa, estorno, cancelamento e saldo, ações e histórico na gaveta, filtro "Cancelada" e faixa do saldo: ~1,4 dia;
  - ajustes nas somas da 027 e da 030a/b/c/d e no seed: ~0,3 dia.
- **Cortes, se apertar, nesta ordem** (cada um vira demanda pequena):
  1. o histórico dentro da gaveta (RN-12, CA-16): a auditoria continua gravada, só não aparece na gaveta;
  2. a faixa "Atualize o saldo" (RN-11): fica só o lembrete no aviso da baixa;
  3. a conta a receber sem NF (CR-A…) e a categoria "Outra receita": a conta a receber lançada à mão passa a exigir a NF.

  Lançar, baixar, estornar, cancelar e informar o saldo não se cortam: sem eles, a empresa não opera.
- **O que muda nas demandas anteriores** (o dev confere os testes delas):
  - 027: o cartão do Início e `/api/contas` ignoram a cancelada e usam o valor pago na quitada;
  - 030a: categoria da conta a receber vinda do dado (RN-3 da 030a era hipótese) e o Status "Cancelada";
  - 030b: a faixa do saldo e o "informado em";
  - 030c: as notas da gaveta do contrato sem as canceladas;
  - 030d: as ações e o histórico na gaveta; não cobra conta cancelada nem quitada;
  - 026c: sugestão da NF (RN-5).
- **Coordenação com a trilha:**
  - os clientes criados pela 014c aparecem no "Cliente" do lançamento;
  - a medição gerada pela 026d chega à conta a receber pelo fluxo da 026c, sem nada novo aqui (RN-14);
  - a 018f (realizada ou não) não toca nas contas.
- **Migração V65** (reservada para esta demanda): colunas novas nas três tabelas da V31 (baixa, cancelamento, versão, a categoria da conta a receber e quem informou o saldo e quando), ou tabelas de apoio, à escolha do dev, com `empresa_id`, RLS forçado e o `REVOKE DELETE` das contas para o papel da aplicação. As quitadas da massa ganham o valor pago (RN-9). A reversão fica comentada no fim. Se precisar de uma segunda migração, usar a próxima livre.
- **ADR:** a escolha do caminho de gravação das contas (registro explícito, versão e trava do número) pode virar uma ampliação curta de ADR em `docs/decisoes.md`, a critério do dev, como a ADR-030 fez com as viagens.
- **Risco:** a tela do Financeiro já é grande (030a a 030d). Os modais novos devem ficar em componentes e folhas de estilo próprios, por causa do limite de 8 kB por folha (030a, Notas do dev).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/027b-contas-lancar-editar-baixar-e-cancelar`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/027b-contas-lancar-editar-baixar-e-cancelar.md`.
