---
id: 030d
titulo: Abrir uma conta para ver de onde ela vem e cobrar a nota vencida pelo WhatsApp, com prévia e registro do envio
status: em_revisao
prioridade: MVP
depende_de: [030a, 030b, 030c]
telas: ["Financeiro.dc.html, gaveta da conta (dw.isMov, \"De onde vem\")", "Financeiro.dc.html, modal \"Cobrar a NF 1.282 do Diego?\" e o aviso", "Financeiro.dc.html, item de atenção da NF vencida (antes e depois da cobrança)"]
perfis: [administrador, diretor, administrativo]
migracao: próxima livre na main no momento do PR (a maior hoje é a V46)
criada_em: 2026-10-10
---

# 030d — Gaveta da conta e cobrança pelo WhatsApp

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
É a última parte da tela "Como está o dinheiro". No design, cada movimentação abre uma gaveta que mostra **de onde vem** a conta: o cliente, o contrato, a medição e a operação. A nota vencida da Atlas Log tem a ação principal da tela, "Cobrar o Diego". Ela mostra a mensagem pronta, com dois tons, e pede aprovação antes de enviar. Depois, a nota fica marcada como cobrada.

O Movia não tem API de WhatsApp (PROMPT-DEV: "prévia + link `wa.me` (sem API)"; 015c e 020). Então "enviar" é abrir a conversa no WhatsApp com o texto pronto, e o sistema registra que a cobrança foi aprovada e enviada por quem e quando.

## Objetivo
O financeiro clica numa conta, entende de onde ela vem e, se é uma nota vencida, cobra o contato do cliente pelo WhatsApp com uma mensagem pronta, e a cobrança fica registrada na nota.

## Histórias
- Como administrativo, quero clicar numa conta e ver o cliente, o contrato e a medição que a originaram, para responder ao cliente sem procurar em outras telas.
- Como diretor, quero cobrar uma nota vencida com uma mensagem pronta, escolhendo o tom, para não perder tempo escrevendo e não esquecer de cobrar.
- Como diretor, quero ver que a nota já foi cobrada, quando e por quem, para não cobrar duas vezes no mesmo dia.

## Regras de negócio
- **RN-1** **Onde a gaveta da conta abre:** clicando numa linha das Movimentações (030a), numa nota da gaveta do contrato (030c) e em "Ver a nota" do item de atenção. O rodapé da lista ganha "· clique numa linha para ver de onde vem". Aberta a partir de outra gaveta, ela mostra "‹ Voltar", que volta à gaveta anterior. Fecha com "×", Esc ou clique fora. Esc fecha primeiro o modal, se houver. _(fonte: design, `openDrawer`, `stack`, `_k`)_
- **RN-2** **Cabeçalho da gaveta:** _(fonte: design, `dw` de `mov`)_
  - o selo "Receita" (verde) ou "Despesa" (cinza) e a descrição como título;
  - embaixo, "CR-1282 · Medição · Atlas Log — Centro de Distribuição" (na despesa, "CP-0906 · Frota");
  - o valor **com centavos** ("R$ 24.200,00"), o status da 030a (RN-13) e "vence qua, 30/09/2026", "recebida em 10/09/2026" ou "paga em 23/09/2026".
  - Conta em aberto que o caixa projetado (030b) desloca: a faixa azul "No caixa projetado entra em ter, 13/10 — fim de semana e feriado." ("sai em …" na despesa). O motivo diz o que foi pulado: "fim de semana", "feriado" ou "fim de semana e feriado".
- **RN-3** **"De onde vem" da conta a receber**, em linha do tempo (o primeiro ponto escuro, os outros cinza): _(fonte: design, `chain`)_
  1. "Cliente": o nome completo e "Contato: Diego Furtado, Gerente Administrativo" (sem contato, "Contato não cadastrado" [HIPÓTESE]).
  2. "Contrato" (o da 030a, RN-5): "CT-2025-009 · fixo por veículo" e "<objeto> · vigência 01/11/2025 a 31/10/2027", com "Abrir o contrato →", que abre a gaveta do contrato (030c) com "‹ Voltar". Sem contrato identificado, o passo some.
  3. A medição do mês da conta (030a, RN-11):
     - com a medição no sistema: "Medição de setembro/2026 → operação" · "84 de 84 viagens · 100,0% no horário" · "1.488 km em linha · 1 extra · status: faturada. As viagens estão no contrato." · "Ver as viagens →" (abre a gaveta do contrato);
     - sem ela: "Medição de agosto/2026 → operação" · "Viagens deste mês não estão no sistema" · "Os registros de viagens começam em setembro/2026. A nota existe, mas a medição que a originou foi feita antes do Movia.";
     - sem mês identificado, o passo some.
  4. "Valores do contrato":
     - "Em aberto R$ 48.780", com " · recebido R$ 236.460 em setembro" quando o cliente teve recebimento nos últimos 30 dias (regra do mês da 030a, RN-12);
     - embaixo, "Setembro medido: R$ 24.580" (a medição do mês anterior), com " (ainda sem nota)" quando ela não está faturada.
- **RN-4** **"De onde vem" da conta a pagar:** "Categoria" · a categoria · "Despesa da empresa, sem contrato direto.". Em seguida, o aviso tracejado "A ligação desta conta com veículo, ordem de serviço ou folha ainda não existe no Movia." [o design mostra ligações escritas à mão para cada conta (ônibus 1010, OS-0231…); esse dado não existe]. _(fonte: design; plano §2, nada inventado)_
- **RN-5** **Quem pode ser cobrado.** "Cobrar o <primeiro nome>" aparece para conta a receber **vencida** cujo cliente tem contato com telefone. Primeiro nome: a primeira palavra do contato que não termina em ponto ("Enf. Cláudia Reis" → "Cláudia"). Sem telefone, o botão não aparece, e o item de atenção diz "· sem telefone do contato" no fim do contexto [HIPÓTESE]. _(fonte: design, `canCobrar`)_
- **RN-6** **Modal "Cobrar a NF 1.282 do Diego?":** _(fonte: design, modal COBRANÇA e `msgs`)_
  - texto: "Atlas Log · R$ 24.200,00 · venceu em 30/09. Para Diego Furtado, Gerente Administrativo, pelo WhatsApp (31) 90000-0404.";
  - "Tom", com Cordial (escolhido ao abrir) e Direto;
  - a prévia no balão verde do design, só leitura. **Cordial:**
    ```
    Bom dia, Diego! Tudo bem?
    A NF 1.282, da medição de agosto (R$ 24.200,00), venceu em 30/09 e ainda não consta como paga aqui. Consegue me passar a previsão de pagamento? Se já foi paga, me envie o comprovante, por favor.
    Obrigado!
    Sr. Lessa — Irmãos Lessa
    ```
    **Direto:**
    ```
    Diego, bom dia.
    A NF 1.282 (medição de agosto, R$ 24.200,00) está vencida desde 30/09. Preciso da data de pagamento até amanhã, 07/10.
    Obrigado.
    Sr. Lessa — Irmãos Lessa
    ```
    A saudação segue a hora: "Bom dia" até 11:59, "Boa tarde" até 17:59, "Boa noite" depois (no direto, "bom dia", "boa tarde", "boa noite") [HIPÓTESE]. "Amanhã" é D + 1. A assinatura é "<nome de quem está logado> — <nome da empresa>". Sem o mês da medição, o trecho "da medição de agosto" (ou "medição de agosto, ") some;
  - embaixo do balão, no lugar do anexo do design: "PDF" em cinza e "A nota em PDF ainda não existe no Movia. Anexe pelo WhatsApp, se precisar." [o Movia não guarda o PDF da nota, e o link `wa.me` não leva anexo];
  - "Nada é enviado sem a sua aprovação. O envio fica registrado na nota.";
  - botões "Voltar" e "Aprovar e enviar".
- **RN-7** **"Aprovar e enviar":** _(fonte: design, `enviarCobranca`; PROMPT-DEV, `wa.me` sem API; 015c RN-5)_
  1. registra a cobrança (RN-8);
  2. só depois de registrada, abre numa aba nova `https://wa.me/55<telefone só com números>?text=<mensagem do tom escolhido, codificada para endereço>` (com o seed, `https://wa.me/5531900000404?text=…`);
  3. fecha o modal e mostra o aviso "✓ Cobrança enviada ao Diego pelo WhatsApp · registrada na NF 1.282", que some sozinho.

  O sistema não sabe se a mensagem saiu do WhatsApp: "enviada" quer dizer "aprovada e aberta no WhatsApp" [HIPÓTESE, P-1]. Clique duplo gera um registro só. Se o registro falha, o modal continua aberto, com "Não foi possível registrar a cobrança. Tente de novo.", e o WhatsApp não abre.
- **RN-8** **Registro da cobrança** (dado novo, migração): conta a receber, contato, telefone, tom, texto da mensagem, quem e quando. Tabela com `empresa_id`, RLS forçado, índice começando por `empresa_id`. A aplicação só insere e lê: a cobrança não se edita nem se apaga (ADR-010). Recusas: _(fonte: design "O envio fica registrado na nota"; ADR-019)_
  - a conta não está mais vencida (foi recebida no meio): 409 "Esta nota não está mais vencida.", e nada é gravado [HIPÓTESE no texto];
  - já há cobrança da conta hoje: 409 "Esta nota já foi cobrada hoje." [HIPÓTESE].
- **RN-9** **Histórico (auditoria):** cada cobrança gera uma linha no histórico da empresa (ADR-019, registro explícito): quem, quando, a conta, o contato e o tom, **sem o texto da mensagem**. O texto fica só no registro da cobrança, como no envio da escala (015c, RN-8). _(fonte: 015c; ADR-019)_
- **RN-10** **Depois da cobrança:** _(fonte: design, `attn` com `cobrado`, `dw.cobrado`)_
  - o item de atenção passa a "NF 1.282 da Atlas Log segue vencida" · "Cobrança enviada ao Diego hoje às 06:41 pelo WhatsApp (tom cordial) · aguardando resposta" · "Ver a nota" (botão claro), que abre a gaveta da conta;
  - na gaveta, "Cobrar o Diego" dá lugar a "✓ Cobrança enviada ao Diego hoje às 06:41 · aguardando resposta" (verde);
  - em outro dia, o item volta a "… está vencida" e "Cobrar o Diego", com " · última cobrança em 06/10" no fim do contexto. A gaveta mostra "✓ Última cobrança: 06/10 às 06:41, por Sr. Lessa (tom cordial)" e o botão [HIPÓTESE: dá para cobrar de novo, uma vez por dia].
- **RN-11** **Item de atenção antes da cobrança:** o botão "Ver as contas" da 030a passa a "Cobrar o Diego" (escuro), que abre o modal direto. _(fonte: design)_
- **RN-12** **Perfis:** `administrador`, `diretor` e `administrativo` abrem a gaveta e cobram. `trafego`, `manutencao`, `motorista` e `cliente` recebem 403 na gaveta e na cobrança. _(fonte: 030a RN-17)_
- **RN-13** **Isolamento:** a gaveta e a cobrança de uma conta de outra empresa respondem 404, e nada é gravado. _(fonte: regras.md)_
- **RN-14** **Seed:** reaplicar o seed das contas apaga as cobranças das contas da massa, para a demonstração recomeçar (só no perfil local, como a ADR-030 faz com as viagens). _(fonte: ADR-030)_
- **RN-15** **Cores e fonte** (ADR-011): o balão e o fundo do WhatsApp (#dcf3e1 sobre #efeae2), a faixa azul da nota, o verde do "✓" e o botão escuro do design; o "PDF" fica cinza (no design, vermelho); Poppins.

## Critérios de aceite
Dados: seed local da IML (com 030a, 030b e 030c), D = 06/10/2026, relógio do teste 06/10/2026 06:41, `diretor.lessa@exemplo.com.br` (nome "Sr. Lessa"), salvo indicação.

- **CA-1** (gaveta da nota vencida) Quando clica na NF 1.282 (Este ano), Então a gaveta mostra:
  - "Receita", "NF 1.282 — medição ago/2026", "CR-1282 · Medição · Atlas Log — Centro de Distribuição", "R$ 24.200,00", "Vencida", "vence qua, 30/09/2026" e "Cobrar o Diego";
  - De onde vem:
    - "Cliente" · "Atlas Log — Centro de Distribuição" · "Contato: Diego Furtado, Gerente Administrativo";
    - "Contrato" · "CT-2025-009 · fixo por veículo" · "Transporte do turno administrativo — segunda a sexta · vigência 01/11/2025 a 31/10/2027" · "Abrir o contrato →";
    - "Medição de agosto/2026 → operação" · "Viagens deste mês não estão no sistema";
    - "Valores do contrato" · "Em aberto R$ 48.780" · "Setembro medido: R$ 24.580".

  Quando clica em "Abrir o contrato →", Então abre a gaveta do CT-2025-009 com "‹ Voltar". "‹ Voltar" volta à gaveta da NF 1.282.
- **CA-2** (outras contas)
  - NF 1.279: "No caixa projetado entra em ter, 13/10 — fim de semana e feriado.", sem "Cobrar".
  - NF 1.284: o passo "Medição de setembro/2026 → operação" · "84 de 84 viagens · 100,0% no horário" · "1.488 km em linha · 1 extra · status: faturada. As viagens estão no contrato."; "Ver as viagens →" abre a gaveta do contrato.
  - NF 1.276: "Recebida", "recebida em 10/09/2026", "Medição de julho/2026 → operação" e "Viagens deste mês não estão no sistema"; nos valores, "Em aberto R$ 233.730 · recebido R$ 236.460 em setembro" e "Setembro medido: R$ 233.020 (ainda sem nota)".
  - CP-0906: "Despesa", "Financiamento ônibus 1010 — parcela 14/48", "CP-0906 · Frota", "R$ 9.870,00", "A pagar", "vence qui, 15/10/2026", "Categoria" · "Frota" · "Despesa da empresa, sem contrato direto." e o aviso da RN-4.
  - CP-0904: "No caixa projetado sai em sex, 09/10 — fim de semana.".
  - Na gaveta do contrato (030c), clicar na NF 1.283 do Hospital Vida Plena abre a gaveta dela, com "‹ Voltar".
- **CA-3** (modal) Quando clica em "Cobrar o Diego" (no item de atenção ou na gaveta), Então abre "Cobrar a NF 1.282 do Diego?" com o texto da RN-6, "Cordial" escolhido e a prévia cordial exata da RN-6. Quando escolhe "Direto", Então a prévia passa à direta exata. Esc ou "Voltar" fecham sem gravar nada.
- **CA-4** (aprovar e enviar) Quando escolhe "Cordial" e clica em "Aprovar e enviar", Então:
  - abre uma aba nova com `https://wa.me/5531900000404?text=` seguido da mensagem cordial codificada (decodificada, é igual à prévia);
  - o modal fecha, e aparece "✓ Cobrança enviada ao Diego pelo WhatsApp · registrada na NF 1.282";
  - o item de atenção passa a "NF 1.282 da Atlas Log segue vencida" · "Cobrança enviada ao Diego hoje às 06:41 pelo WhatsApp (tom cordial) · aguardando resposta" · "Ver a nota";
  - a gaveta mostra "✓ Cobrança enviada ao Diego hoje às 06:41 · aguardando resposta", sem o botão;
  - o registro tem a conta CR-1282, "Diego Furtado", "(31) 90000-0404", "cordial", o texto, Sr. Lessa e 06/10/2026 06:41.
  
  Recarregar a página mantém tudo isso.
- **CA-5** (recusas e falhas, API e componente) Então:
  - uma segunda cobrança da CR-1282 no mesmo dia responde 409 "Esta nota já foi cobrada hoje.";
  - a cobrança da CR-1279 (não vencida) responde 409 "Esta nota não está mais vencida.";
  - em nenhum dos dois casos há registro nem linha no histórico;
  - clique duplo em "Aprovar e enviar" gera uma chamada só, com o botão desabilitado durante ela;
  - se a API falha ou não há conexão, o modal continua aberto com "Não foi possível registrar a cobrança. Tente de novo.", e nenhuma aba é aberta.
- **CA-6** (outro dia) Dado a cobrança do CA-4 e o relógio em 07/10/2026 08:00, Então o item volta a "NF 1.282 da Atlas Log está vencida", com "· última cobrança em 06/10" e "Cobrar o Diego". A gaveta mostra "✓ Última cobrança: 06/10 às 06:41, por Sr. Lessa (tom cordial)". A prévia direta diz "até amanhã, 08/10".
- **CA-7** (auditoria) Dado o CA-4, Então o histórico da empresa tem uma linha: Sr. Lessa, 06/10/2026 06:41, cobrança da CR-1282 para Diego Furtado, tom cordial, **sem** o texto da mensagem.
- **CA-8** (perfis) Dado `patricia.moura@exemplo.com.br` e `marcela.bastos@exemplo.com.br`, Então abrem a gaveta e cobram (teste de API com dados criados no teste). A assinatura da prévia é "Patrícia Moura — Irmãos Lessa". Dado o tráfego, a manutenção, o cliente e um motorista criado no teste, Então a gaveta e a cobrança respondem 403, e nada é gravado.
- **CA-9** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma conta a receber vencida de um cliente com telefone, Quando um usuário de B pede a gaveta ou a cobrança da conta de A, Então recebe 404, e nada é gravado em A nem em B. A cobrança de B fica só em B. `CatalogoRlsTest` cobre a tabela nova.
- **CA-10** (sem telefone e seed) Dado um cliente sem telefone, criado no teste, com uma conta vencida, Então o item de atenção termina com "· sem telefone do contato" e não tem "Cobrar". Dado o seed reaplicado depois do CA-4, Então a CR-1282 volta a "Cobrar o Diego", sem cobrança.
- **CA-11** (comparação visual) Como o CA-13 da 030a, em 1440 px, com três capturas: a tela inteira (agora com todas as seções), a gaveta da NF 1.282 e o modal com o tom cordial. Então tudo tem a mesma disposição, textos e números do design, salvo as diferenças aceitas da 030a, 030b e 030c e estas:
  - a assinatura com o nome de quem está logado ("Sr. Lessa" no lugar de "Ronaldo");
  - o anexo "PDF" em cinza, com o aviso da RN-6, no lugar de "NF-1282-AtlasLog.pdf";
  - na despesa, o aviso da RN-4 no lugar das ligações escritas à mão;
  - "(ainda sem nota)" também na Pedra Alta (no design, só nos clientes sem nota);
  - "Ver as viagens →" e "Abrir o contrato →" com a seta, como os outros botões da linha do tempo.

## Dados de teste
| Registro (`dados-ficticios.json`) | Uso |
|---|---|
| `contas_receber` CR-1282 (vencida, Atlas Log) e `clientes` cli_atlas (Diego Furtado, Gerente Administrativo, (31) 90000-0404) | CA-1, CA-3 a CA-7 |
| CR-1279 (sáb 10/10), CR-1276 (recebida), CR-1284 (ligada à medição do CT-2025-009), CR-1283 (Vida Plena) | CA-2, CA-5 |
| `contas_pagar` CP-0906 e CP-0904 | CA-2 |
| `medicoes` de setembro do CT-2025-009 (84 de 84, 1.488 km, 1 extra, faturada) e do CT-2024-007 (R$ 233.020, em conferência) | CA-2 |
| Usuários `diretor.lessa` (Sr. Lessa), `patricia.moura`, `marcela.bastos`, `julio.ramos`, `edson.pires`, `renata.duarte` | CA-4, CA-8 |
| Empresas A e B e um cliente sem telefone, criados no teste | CA-9, CA-10 |

## Fora do escopo
- Envio automático pelo WhatsApp (API), por e-mail ou por SMS; saber se a mensagem foi lida ou respondida.
- Editar o texto da mensagem antes de enviar, mais tons, mensagem com o link da nota.
- Guardar ou gerar o PDF da nota fiscal (a emissão de NF é Futuro, 026c).
- Registrar a resposta do cliente, a promessa de pagamento ou a baixa da conta (027b).
- Ligar a conta a pagar a veículo, OS ou folha (RN-4).
- Cobrança de outras contas que não as vencidas, e cobrança em lote.

## Perguntas em aberto
- [x] (bloqueante? não) **P-1** O botão diz "Aprovar e enviar", mas o Movia não envia sozinho: só abre o WhatsApp com o texto. Mantém o texto do design? — quem responde: Isabela. **Resposta (coordenação, 10/10/2026, pela recomendação):** mantém "Aprovar e enviar" e o aviso do design, porque a aprovação e a abertura acontecem no mesmo clique, e o registro guarda que a pessoa aprovou e abriu a conversa. A frase "Nada é enviado sem a sua aprovação" continua verdadeira. Na 015c, o botão é separado ("Marcar como enviadas") porque lá a pessoa pode copiar o texto para um grupo.
- [x] (bloqueante? não) **P-2** Dá para cobrar a mesma nota mais de uma vez? — quem responde: diretor do cliente-piloto. **Resposta (coordenação, 10/10/2026, pela recomendação):** sim, uma vez por dia, mostrando a última cobrança (RN-10). Se o diretor quiser um intervalo maior, vira configuração.
- [ ] (bloqueante? não) **P-3** Hoje, quem cobra o cliente da nota vencida, e por onde (WhatsApp, e-mail, telefone)? O tom "Direto", com prazo de um dia, serve para os clientes de vocês? — quem responde: diretor do cliente-piloto. Fica em aberto: os dois tons do design valem até a resposta.

## Notas do analista
- **Estimativa:** ~2,5 dias (gaveta da conta e as ligações; o modal; o registro com a migração, a auditoria e as recusas; o item de atenção).
- **Ordem do registro e da aba:** a RN-7 pede que o WhatsApp só abra depois do registro. O navegador pode bloquear uma aba aberta depois de uma chamada. O dev escolhe como evitar isso (por exemplo, abrir a aba no clique e só então navegar), e registra a escolha nas Notas do dev.
- **Ao fim da 030d**, a tela "Como está o dinheiro" está completa. A captura final do CA-11 é a comparação da tela inteira com o design.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V53** (`V53__cobranca_da_conta.sql`): `movia.conta_cobranca` (conta a receber, dia, quando, quem, contato, telefone, tom, texto), com `empresa_id`, RLS forçado, política por `movia.empresa_atual()`, índice começando por `empresa_id` e um índice único (empresa, conta, dia) que garante uma cobrança por dia mesmo com clique duplo. A aplicação só insere e lê (`REVOKE UPDATE, DELETE`). Entra no `CatalogoRlsTest`. Reversível (comentário "Para desfazer").
- **Backend, módulo `financeiro`:** `GET /api/financeiro` ganha o telefone do contato (cliente) e a última cobrança de cada conta a receber. `GET /api/financeiro/contas/{id}` devolve o "De onde vem" (contrato com objeto, modelo e vigência; a medição do mês da conta, ou o primeiro dia com viagens no sistema; a medição do mês anterior). `POST /api/financeiro/contas/{id}/cobrancas` (tom e texto) registra a cobrança e a linha no histórico (sem o texto), com as recusas da RN-8 (409) e 404 para conta de outra empresa. Perfis: os da 030a (403 para os outros).
- **API pública nova, só leitura:** `ViagensDaEmpresa.primeiroDia()` (o contrato vem do `ContratosDaEmpresa.buscar`, que já existe).
- **Seed:** `scripts/gerar_seed_contas.py` passa a apagar as cobranças (e as linhas delas no histórico) da IML ao reaplicar (RN-14).
- **Frontend:** `cobranca.ts` (primeiro nome, mensagens dos dois tons, link `wa.me`, textos da última cobrança), `gaveta-da-conta.*` e `modal-de-cobranca.*`; a tela guarda uma pilha de gavetas ("‹ Voltar") e trata o Esc (modal primeiro); a gaveta do contrato ganha o "‹ Voltar" e as notas clicáveis; o item de atenção da vencida passa a "Cobrar o <nome>"; a linha das Movimentações abre a gaveta. Tokens novos `--mv-whatsapp-*` e `--mv-nota-*`.
- **Aba do WhatsApp:** aberta em branco no clique (para o navegador não bloquear) e só levada ao `wa.me` depois do registro; se o registro falha, a aba se fecha.
- **Riscos:** bloqueio de pop-up; conflito com a 030c na tela do Financeiro (a branch sai dela).
## Notas do dev
Branch: `demanda/030d-financeiro-gaveta-e-cobranca` (feita a partir da 030c, PR #70, já na `main`; a `origin/main` foi mesclada). Migração **V53** (`V53__cobranca_da_conta.sql`).

**Como testar manualmente:** subir o ambiente local com o seed (D = hoje), entrar como `diretor.lessa@exemplo.com.br` e abrir "Financeiro". O primeiro item da atenção é "NF 1.282 da Atlas Log está vencida", com o botão escuro "Cobrar o Diego". Ele abre o modal: o tom (Cordial ou Direto) troca a prévia; Esc e "Voltar" fecham sem gravar. "Aprovar e enviar" registra a cobrança, abre o WhatsApp numa aba nova com a mensagem e mostra o aviso "✓ Cobrança enviada…". O item passa a "segue vencida", com "Ver a nota". Em "Este ano", clicar numa linha das Movimentações abre a gaveta da conta ("De onde vem"). "Abrir o contrato →" abre a gaveta do contrato com "‹ Voltar". Na gaveta do contrato, as notas abrem a gaveta da conta. Com `julio.ramos@exemplo.com.br` (tráfego), a tela mostra "Acesso não autorizado" e a API responde 403.

**Testes por CA:**
- CA-1: `cobranca.spec.ts` "CA-1: o cabeçalho e o "De onde vem" da NF 1.282" (regras) e "CA-1: a gaveta da NF 1.282 (Este ano), "Abrir o contrato →" com "‹ Voltar"…" (tela); `CobrancaComOSeedTest.ca1_aGavetaDaNf1282_…`.
- CA-2: `cobranca.spec.ts` "CA-2: a NF 1.279 deslocada, a NF 1.284 com a medição…" (regras) e "CA-2: a NF 1.279 com a faixa azul…; a NF 1.283 pela gaveta do contrato" (tela); `CobrancaComOSeedTest.ca2_nf1284ComAMedicaoDeSetembro_nf1276DeJulho_eACp0906SemContrato`.
- CA-3: `cobranca.spec.ts` "CA-3 e RN-6: o título, o texto e as duas mensagens exatas", "RN-6: a saudação segue a hora…" e "CA-3: "Cobrar o Diego" abre o modal…; Esc e "Voltar" fecham sem gravar" (o `http.verify()` falha com qualquer chamada além das esperadas).
- CA-4: `cobranca.spec.ts` "CA-4: "Aprovar e enviar" registra, abre o WhatsApp…", "CA-4: recarregar a página mantém…", "CA-4 e RN-7: o link do WhatsApp…" e "CA-4 e RN-10: cobrada hoje…"; `CobrancaComOSeedTest.ca4_ca7_aCobrancaCordialFicaRegistradaNaNota_eNoHistoricoSemOTexto`.
- CA-5: `CobrancaComOSeedTest.ca5_segundaCobrancaNoMesmoDia_eANf1279NaoVencida_respondem409_semRegistroNemHistorico`; `CobrancaDaContaApiTest.ca5_cliqueDuplo_duasChamadasJuntasGravamUmaCobrancaSo` e `ca5_naoVencida_tomInvalido_eTextoVazio_saoRecusados_semGravar`; `cobranca.spec.ts` "CA-5: clique duplo faz uma chamada só…; falha mantém o modal…".
- CA-6: `cobranca.spec.ts` "CA-6: no outro dia, a prévia direta diz…", "CA-6: no outro dia, o item volta a…" e "CA-6: no outro dia, o item e a gaveta mostram a última cobrança…"; `CobrancaComOSeedTest.ca6_noOutroDia_aUltimaCobrancaContinua_eDaParaCobrarDeNovo`.
- CA-7: `CobrancaComOSeedTest.ca4_ca7_…` (uma linha no histórico, Sr. Lessa, CR-1282, Diego Furtado, cordial, sem o texto).
- CA-8: `CobrancaDaContaApiTest.ca8_administradorDiretorEAdministrativoAbremAGavetaECobram` e `ca8_motoristaTrafegoManutencaoEClienteRecebem403NaGavetaENaCobranca_eNadaEGravado`; `CobrancaComOSeedTest.ca8_…` (Patrícia e Marcela abrem a gaveta; Júlio, Edson e Renata recebem 403); `cobranca.spec.ts` "CA-8: a assinatura…" ("Patrícia Moura — Irmãos Lessa").
- CA-9: `CobrancaDaContaApiTest.ca9_aGavetaEACobrancaDeUmaContaDeOutraEmpresaRespondem404_eACobrancaDeBFicaSoEmB`; `CatalogoRlsTest` com `conta_cobranca`.
- CA-10: `CobrancaDaContaApiTest.ca10_clienteSemTelefone_aCobrancaERecusada_eNadaEGravado`; `cobranca.spec.ts` "CA-10: cliente sem telefone…"; `CobrancaComOSeedTest.ca10_oSeedReaplicadoApagaACobrancaEALinhaDoHistorico`.
- CA-11: `docs/qa/capturas/030d/`, em 1440 px: `design.png` e `app.png` (a tela inteira), `design-gaveta.png` e `app-gaveta.png` (a gaveta da NF 1.282), `design-modal.png` e `app-modal.png` (o modal no tom cordial). O app foi capturado com respostas falsas iguais à massa.
- Estados da gaveta (esqueleto, erro e "Tentar de novo"): `cobranca.spec.ts` "Estados: …".

**Decisões:**
- **Aba do WhatsApp (nota do analista):** a aba é aberta em branco no clique de "Aprovar e enviar", para o navegador não bloquear. Só depois do registro ela vai para o `wa.me`. Se o registro falha, a aba se fecha e o modal mostra o erro. Se o navegador não devolve a aba, o link abre depois do registro (`noopener`).
- **Texto da mensagem:** a tela monta a prévia e envia o tom e o texto. O registro guarda exatamente o texto aberto no WhatsApp. O servidor valida o tom (cordial ou direto) e o texto (1 a 2.000 caracteres), e pega o contato e o telefone do cadastro, não da tela.
- **Saudação e "amanhã":** usam o dia e a hora da leitura do painel (o relógio do servidor, em São Paulo).
- **Uma cobrança por dia:** o índice único (empresa, conta, dia) garante isso também no clique duplo. A chamada perdedora responde 409 "Esta nota já foi cobrada hoje.".
- **Sem telefone:** a API responde 409 "O contato deste cliente não tem telefone." [HIPÓTESE no texto]. No item de atenção, o botão fica "Ver a nota", que abre a gaveta [HIPÓTESE].
- **Histórico:** a entidade é `conta_cobranca` e o detalhe guarda a ação, a conta, o contato e o tom. A hora da linha do histórico é a do servidor (003), como nas outras ações. A hora da cobrança vem do relógio da aplicação.
- **"De onde vem":**
  - vem de `GET /api/financeiro/contas/{id}`;
  - o cabeçalho e "Valores do contrato" (em aberto e recebido do cliente, pela regra dos 30 dias da 030a) são montados na tela, a partir do painel;
  - "Os registros de viagens começam em …" usa o dia da viagem mais antiga (`ViagensDaEmpresa.primeiroDia()`, API nova, só leitura);
  - sem viagem nenhuma, ou com viagens no mês mas sem medição, os textos são [HIPÓTESE];
  - sem medição no mês anterior: "<Mês>: sem medição no Movia" [HIPÓTESE];
  - "2 extras" no plural [HIPÓTESE].
- **Faixa azul:** sai do caixa projetado (030b): o dia em que a conta entra ou sai, e o motivo pelos dias pulados. Se o caixa falhou, a faixa não aparece.
- **"Abrir o contrato →" e "Ver as viagens →":** só aparecem se a rentabilidade (030c) carregou aquele contrato, porque a gaveta do contrato depende dela.
- **Esc:** passou da gaveta do contrato para a tela, que fecha primeiro o modal e depois as gavetas.
- **Seed (RN-14):** `scripts/gerar_seed_contas.py` apaga todas as cobranças da IML, e as linhas delas no histórico, ao reaplicar.
- **Tokens novos:** `--mv-whatsapp-*`, `--mv-nota-faixa-*`, `--mv-modal-veu`, `--mv-gaveta-linha-do-tempo`, `--mv-gaveta-ponto`, `--mv-gaveta-botao-hover`, `--mv-botao-escuro-hover` e `--mv-aviso-sombra`.

**Diferenças em relação ao design que sobraram:**
- Aceitas pela demanda e pelas anteriores:
  - assinatura "Sr. Lessa" (no design, "Ronaldo");
  - "PDF" em cinza, com o aviso, no lugar de "NF-1282-AtlasLog.pdf";
  - o aviso da RN-4 na despesa;
  - "Movia" no lugar de "Trajeto";
  - os nomes completos dos clientes e "(fictício)" nas descrições (030a);
  - a casca (038).
- **Fora da lista (Poppins):** o texto do modal e a vigência na gaveta quebram em pontos diferentes, porque a fonte é mais larga. A disposição, os textos e os números são os mesmos.

**Débitos:**
- Os e2e de Playwright não foram rodados (como pedido) e nenhum novo foi escrito para a cobrança.
- O sumiço do aviso depois de 4,2 s não tem teste automatizado.
- Se só o seed das medições for reaplicado (sem o das contas), ele tenta apagar uma conta lançada por medição que tenha cobrança e falha na chave estrangeira. Hoje os dois seeds mudam juntos, com o D.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/030d-financeiro-gaveta-da-conta-e-cobranca-pelo-whatsapp.md`.
