---
id: 017b
titulo: Conferir os prazos todo dia e abrir uma pendência com responsável para cada documento e preventiva que vence, com a falha à vista
status: concluida
prioridade: MVP
depende_de: [001, 003, 016a, 016b, 017a, 019a, 024b]
telas: ["Alertas.dc.html (chip 'em andamento · <pessoa>' na linha do alerta; quadro 'Como funciona')", "PROMPT-DESIGN A9 ('marcar como em andamento com responsável')", "PROMPT-DESIGN A1 (faixa Precisa de você agora)", "Painel da pendência da 016b (/pendencias/:id)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 017b — Conferir os prazos todo dia e abrir uma pendência com responsável para cada documento e preventiva que vence, com a falha à vista

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje os alertas de documento (016a) e de preventiva (017a) são **calculados na hora**: a tela mostra certo o que vence, mas ninguém fica **responsável** por nada. O seguro do 1003 aparece como "vence em 9 dias" para todo mundo, e não se sabe se alguém já está cuidando. O HANDOFF põe os "prazos automáticos" no núcleo do MVP: "agendador diário gera pendências a partir das validades e do plano preventivo" (§7). A Pendência, com o tipo **prazo** e a origem **regra**, é a mesma entidade do "Avisar um problema" (§5; ADR-006; 016b RN-1, que já reservou `prazo` para cá).

O HANDOFF §11 registra o risco: "um alerta que falha pode gerar multa ou ônibus parado. Backups, monitoramento do agendador e suporte precisam de plano." A ADR-025 já tinha recusado gravar a situação do documento justamente porque isso "exigiria uma tarefa agendada que pode falhar".

### A decisão central: o que o agendador muda, e o que não muda
- **Os alertas continuam calculados na leitura**, como hoje. É o cálculo que decide **o que aparece** em Alertas, no sino e no cartão 4 do Início, e **em que grupo** (vencido, crítico, atenção). Se o agendador falhar ou não rodar, **nenhum alerta deixa de aparecer**.
- **O agendador materializa uma pendência de prazo** para cada linha de Alertas de documento ou de preventiva fora de Planejamento. A pendência guarda o que o cálculo não tem: **quem cuida**, o **status** (aberta, em andamento, encerrada) e o **histórico**. Ela não guarda a severidade, que continua calculada.
- Se o agendador falhar, perde-se só o responsável dos itens novos e o encerramento dos resolvidos desde a última conferência. A falha fica **à vista** (RN-14 a RN-18), e a próxima tentativa corrige sozinha.

**O que muda na tela de Alertas** (resumo; detalhes na RN-12):
| Antes (016a + 017a) | Com a 017b |
|---|---|
| Linha mostra o texto, o chip da categoria, o prazo e o atalho | + o chip do estado da pendência ("aberta · Escritório" ou "em andamento · Patrícia Moura"), que abre o painel da pendência |
| Números do resumo, do sino e do cartão 4 | **iguais**: a pendência não conta de novo |
| Quadro "Como funciona" | + a linha da última conferência ("Prazos conferidos hoje às 04:30.") |
| — | aviso no alto quando a conferência de hoje falhou ou está atrasada, com "Conferir agora" para o administrador e o diretor |

**Divisão.** Esta é a segunda parte da 017 (ver a 017a, "Contexto e problema"). A 017a pôs as preventivas em Alertas. Esta cria a conferência e as pendências de prazo. Os botões rápidos das linhas ("Em andamento", "Anexar", "Adiar lembrete") ficam numa demanda futura (ver "Notas do analista").

## Objetivo
Todo dia, de madrugada, o Movia confere os prazos de cada empresa e abre uma pendência com um responsável para cada documento ou preventiva que entrou na janela de aviso, encerrando as que foram resolvidas. Quem está na gestão vê em Alertas quem cuida de cada item, assume ou troca o responsável, e fica sabendo quando a conferência falhou.

## Histórias
- Como diretor, quero que cada documento perto de vencer já tenha alguém cuidando, para não depender da minha memória.
- Como administrativo, quero ver em Alertas os prazos que estão comigo e assumir os que ainda não têm pessoa, para todos saberem que estou cuidando.
- Como manutenção, quero que a preventiva vencida do 1003 caia para a Oficina, para eu saber que é minha.
- Como diretor, quero ser avisado na tela quando a conferência dos prazos não rodou, para não confiar numa lista desatualizada.
- Como equipe Movia, quero saber, sem entrar em cada empresa, se a conferência de alguma empresa falhou, para agir antes do cliente.

## Regras de negócio

**A conferência**
- **RN-1** **O que é:** uma tarefa, a "Conferência de prazos", que roda **empresa por empresa**, nas empresas **ativas**, cada uma na sua transação e com o seu contexto de empresa (RLS), pelo executor de jobs da 001 (RN-9). A falha numa empresa não impede as outras. _(fonte: 001 RN-6, RN-7 e RN-9; PROMPT-DEV §6 "jobs percorrem as empresas")_
- **RN-2** **Quando roda** (horários em `America/Sao_Paulo`):
  - **todo dia às 04:30**, antes do resumo diário das 05:00 (020);
  - **de hora em hora**, das 05:30 às 23:30, **só nas empresas sem conferência concluída no dia**. Isso cobre a falha e a aplicação fora do ar às 04:30, inclusive no dia da subida;
  - **pedida na tela**, com "Conferir agora" (RN-17).

  Os horários ficam em configuração, sem código fixo. _(fonte: HANDOFF §7 "agendador diário"; §11 "monitoramento do agendador"; 04:30 e a repetição de hora em hora: [HIPÓTESE], P-2)_
- **RN-3** **Tudo ou nada por empresa:** numa empresa, a conferência grava todas as pendências novas, os encerramentos e o histórico juntos. Se qualquer parte falhar, nada daquela empresa muda, e o registro de execução diz "falhou" (RN-14). _(fonte: ADR-019 RN-5 (histórico na mesma transação); [HIPÓTESE] no "tudo ou nada")_
- **RN-4** **Idempotente:** rodar a conferência de novo, no mesmo dia ou em seguida, com os mesmos dados, **não cria nem encerra nada** e não grava histórico. A conferência compara o que existe com o que deveria existir: ela não "gera as pendências do dia". Duas conferências ao mesmo tempo na mesma empresa (a das 04:30 e um "Conferir agora") não duplicam nada: o **banco** garante no máximo uma pendência de prazo aberta por fonte (RN-8). _(fonte: pedido da coordenação; [HIPÓTESE] na forma)_
- **RN-5** **Sem mensagem:** a conferência **não envia** WhatsApp, e-mail nem notificação, e não prepara mensagem. O resumo diário é da 020, que pode ler as pendências e o registro de execução. _(fonte: pedido da coordenação; HANDOFF §7, "Resumo diário: e-mail às 05:00")_

**Quando abre e quando encerra**
- **RN-6** **Abre** uma pendência de prazo para cada **linha de Alertas** de documento (016a) ou de preventiva (017a) que esteja em **Vencido, Crítico ou Atenção**, pelo **mesmo cálculo** da tela, no dia da conferência:
  - documento: o documento **atual**, de tipo **ativo**, de ônibus ou motorista **ativo**, inclusive o de tipo não obrigatório ("(opcional)", 016a RN-4);
  - preventiva: o item do plano de ônibus ativo, vencido ou próximo (017a RN-1).

  **Não abre** para Planejamento: documento sem data, ou acima da faixa de atenção. Sem data é falta de cadastro, não prazo. _(fonte: HANDOFF §7 "a partir das validades e do plano preventivo"; 011b RN-10 e 013b (desativados não geram pendência, "aplicado pela 017"); Planejamento fora: [HIPÓTESE], P-3)_
- **RN-7** **Uma pendência por ciclo:** a fonte é o **documento** (pelo id) ou o **item do plano** (pelo id). Enquanto a fonte continuar na janela, a pendência é a mesma, mesmo quando muda de grupo (atenção → crítico → vencido). Ela não é reaberta nem recriada, e o responsável não muda. A renovação cria um documento novo (ADR-025), então um vencimento futuro do documento novo abre outra pendência. Uma preventiva feita que volta a ficar próxima também abre outra. _(fonte: ADR-025 (renovação cria documento novo); [HIPÓTESE])_
- **RN-8** **No máximo uma pendência de prazo aberta** (aberta ou em andamento) por documento e por item do plano, **garantido pelo banco**. _(fonte: RN-4)_
- **RN-9** **Encerra sozinha**, na conferência, a pendência de prazo aberta cuja fonte saiu da janela:

  | Caso | Status | Texto do encerramento [HIPÓTESE] |
  |---|---|---|
  | documento renovado (deixou de ser o atual) | Resolvida | "Documento renovado: nova validade 30/09/2027." (sem data: "nova validade sem data") |
  | documento continua o atual, mas ficou em dia (validade corrigida ou faixas da empresa mudadas) | Resolvida | "O documento está em dia: validade 30/11/2026." |
  | preventiva voltou a ficar em dia (OS concluída, 024b) | Resolvida | "A preventiva está em dia: próxima em 363.629 km." (ou a data) |
  | ônibus ou motorista desativado | Cancelada | "Ônibus 1011 desativado." / "Motorista Rogério Campos desativado." |
  | tipo de documento desativado | Cancelada | "Tipo de documento desativado." |

  O texto fica gravado com a pendência e vai para o histórico (RN-19). Até a próxima conferência, uma pendência aberta cuja fonte já saiu da janela continua aberta. A linha já sumiu de Alertas pelo cálculo, e o painel avisa (RN-13). _(fonte: HANDOFF §7 "resolver → histórico"; textos e Resolvida/Cancelada: [HIPÓTESE])_

**A pendência de prazo**
- **RN-10** **Campos** (sobre a tabela `pendencia` da 016b; migração: próxima livre na `main` no momento do PR):
  - **tipo** `prazo`; **origem** `regra`;
  - **categoria** `documento` ou `preventiva` (códigos novos, só para o tipo prazo);
  - **alvo:** o dono do documento (ônibus ou motorista) ou o ônibus do item do plano;
  - **fonte:** o documento **ou** o item do plano, pelo id. O banco garante: prazo tem exatamente uma fonte; problema não tem nenhuma; a fonte, o alvo e a pendência são da **mesma empresa** (recusa ligar registros de empresas diferentes);
  - **impede rodar:** sempre **não**, garantido pelo banco. Quem tira o ônibus ou o motorista da escala é o documento vencido, como hoje (011a, 011b, 015a);
  - **avisada por:** vazio (o sistema); **avisada em:** o instante da conferência;
  - **responsável:** o papel padrão (RN-11), sem pessoa; **prazo** do responsável: vazio;
  - **status:** `aberta` na criação; `resolvida` ou `cancelada` no encerramento (RN-9), com o texto e o instante do encerramento.

  _(fonte: HANDOFF §5 `Pendencia`; 016b RN-1; ADR-006)_
- **RN-11** **Responsável padrão:**
  - documento (de ônibus ou de motorista): **Escritório** (`administrativo`);
  - preventiva: **Oficina** (`manutencao`).

  Depois, qualquer um troca ou assume pelo painel (016b RN-9 e RN-10). A conferência **nunca** muda o responsável de uma pendência que já existe. _(fonte: [HIPÓTESE], P-4 para o diretor)_
- **RN-12** **Alertas:**
  - cada linha de documento ou preventiva com pendência de prazo **aberta** ganha, ao lado do chip da categoria, o chip do estado: **"aberta · Escritório"** (cinza) ou **"em andamento · Patrícia Moura"** (azul, o do design "em andamento · Ronaldo Lessa"). Clicar no chip abre o painel da pendência (`/pendencias/<id>`);
  - linha **sem** pendência (Planejamento, ou item que entrou na janela depois da última conferência): sem chip, e nada mais muda;
  - os **números** do resumo, do sino e do cartão 4 **não mudam**: continuam contando linhas, uma por item (016a RN-8 / 017a RN-8);
  - a categoria "Problema" da 016c, se existir, continua só com as pendências do tipo **problema**.

  _(fonte: design Alertas (chip "em andamento · <pessoa>"); PROMPT-DESIGN A9 "marcar como em andamento com responsável"; cor e texto de "aberta": [HIPÓTESE])_
- **RN-13** **Painel da pendência de prazo:** é o painel da 016b (RN-9 dela), com estas diferenças:
  - título: o texto da linha de Alertas ("Seguro APP/RC — ônibus 1003", "Alinhamento e balanceamento — ônibus 1003");
  - selo **"Prazo"** no lugar de "Roda" ou "Não roda";
  - "Aberto pelo sistema · 06/10/2026, 04:30", no lugar de "Avisado por";
  - **situação agora**, calculada na hora pela fonte, com o texto e a cor de Alertas: "vence em 9 dias · 15/10/2026", "vencida há 1.200 km". Se a fonte já saiu da janela e a pendência ainda está aberta: "Em dia agora. Este prazo será encerrado na próxima conferência." [HIPÓTESE];
  - atalho para a fonte: "Ver veículo" ou "Ver motorista" (aba Documentos, 016a) ou o atalho da preventiva (017a RN-5);
  - **"Trocar responsável"** e **"Assumir"** funcionam como na 016b, com o histórico dela;
  - **sem** "Ver solução sugerida", "Dar como resolvido" e "Cancelar aviso" (016c). Se a 016c estiver na main, a API desses três responde **409** "Este prazo se encerra sozinho quando o documento é renovado ou a preventiva é feita." [HIPÓTESE];
  - pendência encerrada: "Encerrado pelo sistema · 07/10/2026, 04:30: Documento renovado: nova validade 30/09/2027.", sem botões.

  _(fonte: 016b RN-9 e RN-10; encerrar só pela fonte: [HIPÓTESE], P-5)_

**Registro de execução e falha à vista**
- **RN-14** **Registro de execução:** cada conferência de cada empresa grava uma linha numa tabela nova, com `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`:
  - dia de referência, início e fim;
  - como começou: `agendada` (04:30), `repeticao` (de hora em hora) ou `pedida` (com o usuário que pediu);
  - resultado: `concluida` ou `falhou`;
  - números: pendências **abertas**, **encerradas** e **mantidas**;
  - na falha, uma mensagem curta e técnica, **sem dado pessoal** e sem conteúdo de documento. O detalhe do erro vai só para o log.

  A falha é gravada **fora** da transação que foi desfeita: a conferência falha, mas o registro da falha fica. _(fonte: HANDOFF §11 "monitoramento do agendador"; campos: [HIPÓTESE])_
- **RN-15** **Situação da conferência de hoje**, calculada a partir do registro, no dia em `America/Sao_Paulo`:
  - **em dia:** há conferência concluída hoje;
  - **falhou:** a última tentativa de hoje falhou, e nenhuma concluiu depois;
  - **atrasada:** nenhuma conferência hoje e já passou das **06:00** [HIPÓTESE: 1 h 30 de folga depois das 04:30];
  - **aguardando:** nenhuma hoje, antes das 06:00. É normal e não mostra aviso.
- **RN-16** **Onde a falha aparece:**
  - **Alertas**, para os 5 perfis da gestão: com **falhou** ou **atrasada**, um aviso amarelo no alto: "A conferência de prazos de hoje não terminou. Os alertas desta tela continuam certos, porque são calculados na hora. Podem faltar os responsáveis dos itens novos e o encerramento dos já resolvidos. Última conferência concluída: 05/10/2026, 04:30." (ou "Nenhuma conferência concluída ainda."). Para o administrador e o diretor, o aviso tem "Conferir agora" (RN-17). Com **em dia**, o quadro "Como funciona" ganha, no fim, "Prazos conferidos hoje às 04:30.";
  - **Início**, "Precisa de você agora", só para o **administrador** e o **diretor**: com **falhou** ou **atrasada**, um item com o rótulo "Sistema · prazos", a severidade `ATENCAO`, o texto "A conferência de prazos de hoje não terminou. Os responsáveis podem estar desatualizados.", a ação "Ver alertas" (`/alertas`) e `desde` = a última tentativa (ou as 06:00). O item some quando uma conferência conclui.

  _(fonte: HANDOFF §11; ADR-027 (item de "Precisa de você"); textos, cor e perfis: [HIPÓTESE], P-7)_
- **RN-17** **"Conferir agora"**, para o **administrador** e o **diretor**, no aviso da RN-16:
  - roda a conferência **só da empresa da sessão**, na hora, com o registro `pedida` e o nome de quem pediu;
  - enquanto roda, "Conferindo…", desabilitado. Dois cliques fazem uma conferência só;
  - no fim, "Prazos conferidos: 2 abertos, 1 encerrado." (ou "Prazos conferidos. Nada mudou."), e a tela de Alertas recarrega;
  - na falha: "Não foi possível conferir agora. Tente de novo em alguns minutos.", e o registro diz "falhou";
  - os outros perfis não veem o botão. Pela API, 403 em `ProblemDetail` pt-BR.

  _(fonte: [HIPÓTESE]: caminho de recuperação para a falha da RN-16 sem depender da equipe Movia)_
- **RN-18** **Monitoramento para a equipe Movia**, sem entrar em cada empresa:
  - cada falha vai para o log de erro com um texto fixo, fácil de procurar ("Conferência de prazos falhou"), o id e o código da empresa (o executor da 001 já faz parte disso);
  - às 06:00, se alguma empresa ativa estiver **atrasada** ou **falhou**, uma linha de erro no log com a quantidade e os códigos das empresas;
  - um indicador de saúde consultável pela equipe Movia mostra quantas empresas ativas estão sem conferência concluída hoje. Ele **não** mostra nomes nem dados de negócio e **não** derruba a aplicação;
  - o procedimento (onde olhar, como rodar de novo uma empresa) entra em `docs/suporte.md`.

  O dev escolhe o mecanismo e o registra nas notas e numa ADR curta. _(fonte: HANDOFF §11; 001 RN-9; [HIPÓTESE] na forma)_

**Perfis, histórico e formatos**
- **RN-19** **Histórico** (003; ADR-019), no histórico da pendência, com o autor **"Sistema"** e a tarefa "Conferência de prazos", inclusive quando a conferência foi pedida na tela (quem pediu fica no registro de execução, RN-14):

  | Ação | Texto [HIPÓTESE, no padrão da 016b RN-16] |
  |---|---|
  | Abrir | "Prazo aberto pelo sistema: seguro APP/RC vence em 15/10/2026 · quem cuida: Escritório" / "Prazo aberto pelo sistema: alinhamento e balanceamento vencido há 1.200 km · quem cuida: Oficina" |
  | Encerrar | "Status: Aberta → Resolvida" e "Encerramento: Documento renovado: nova validade 30/09/2027." |

  Trocar responsável e assumir gravam os textos da 016b, com o autor da sessão. A conferência sem mudança não grava nada (RN-4). _(fonte: HANDOFF §6, regra 13; 003 RN-7 ("Sistema" e o nome do job))_
- **RN-20** **Quem faz o quê:**

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver o chip e abrir o painel de prazo | todos | todos | todos | todos | só os de ônibus |
  | Trocar responsável e assumir | sim | sim | sim | sim | só os de ônibus |
  | Ver o aviso de falha em Alertas | sim | sim | sim | sim | sim |
  | Item de falha no Início e "Conferir agora" | sim | sim | não | não | não |

  - Para a manutenção, a pendência de prazo de motorista responde 404 e não tem chip (ela nem vê a linha, 016a RN-5).
  - `motorista` e `cliente`: 403 em todas as rotas novas, em `ProblemDetail` pt-BR.
  - O admin do sistema (007) entra como `administrador`.

  _(fonte: 016b RN-15; 016a RN-5; PROMPT-DESIGN §3; "Conferir agora" só para quem responde pela empresa: [HIPÓTESE])_
- **RN-21** Formatos pt-BR: dd/mm/aaaa, HH:mm 24 h, `America/Sao_Paulo`, km com ponto de milhar, o veículo pelo tipo e pelo prefixo. _(fonte: HANDOFF §6, regra 14)_

**O que a pendência de prazo NÃO faz** (para não contar duas vezes)
- **RN-22** A pendência de prazo não vira item em "Precisa de você agora": a RN-14 da 016b passa a valer só para o tipo **problema**, e os itens de documento vencido da 019a continuam os mesmos. Ela também não vira conflito na Escala, não põe o ônibus "Na oficina", não entra no "aviso repetido" (016b RN-8) e não muda o cartão Frota. _(fonte: 016b RN-11 a RN-14 (efeitos só de "impede rodar" e de problema); [HIPÓTESE], P-6)_

## Critérios de aceite
O relógio dos testes é injetável. Salvo quando o critério disser outro, a conferência roda às **06/10/2026, 04:30** e as telas são vistas às **06:40**. Seed local da IML, **sem** pendência de prazo (a tabela da 016b começa vazia de prazos). Os números de Alertas são os da 017a, sem o aviso da 016c.

**A conferência**
- **CA-1** (primeira conferência) Dado o seed, Quando a conferência roda, Então a IML ganha **10 pendências de prazo**, todas abertas, sem pessoa e sem prazo, com "impede rodar" não e o autor "Sistema · Conferência de prazos" no histórico:

  | Fonte | Alvo | Categoria | Quem cuida |
  |---|---|---|---|
  | Licença de fretamento (30/09/2026) | ônibus 1011 | documento | Escritório |
  | Exame toxicológico (05/10/2026) | Rogério Campos | documento | Escritório |
  | Seguro APP/RC (15/10/2026) | ônibus 1003 | documento | Escritório |
  | CNH (20/10/2026) | Sabrina Silva | documento | Escritório |
  | Aferição do cronotacógrafo (28/10/2026) | ônibus 1006 | documento | Escritório |
  | CRLV (31/10/2026) | micro 1014 | documento | Escritório |
  | Curso de transporte coletivo (03/11/2026) | Thiago Santos | documento | Escritório |
  | Alinhamento e balanceamento (vencida há 1.200 km) | ônibus 1003 | preventiva | Oficina |
  | Revisão de freios (vencida há 150 km) | micro 1015 | preventiva | Oficina |
  | Troca de óleo do motor e filtros (faltam 420 km) | ônibus 1005 | preventiva | Oficina |

  O registro de execução da IML diz `agendada`, `concluida`, 10 abertas, 0 encerradas, 0 mantidas. Nenhum documento em dia ou sem data e nenhum dos outros 85 itens do plano ganha pendência.
- **CA-2** (idempotente) Dado o CA-1, Quando a conferência roda de novo às 05:30, Então continuam as mesmas 10 pendências (mesmos ids e responsáveis), sem entrada nova no histórico, e o registro diz 0 abertas, 0 encerradas e 10 mantidas. Quando roda em 16/10/2026, às 04:30, com o seguro do 1003 já vencido, Então a pendência do seguro é a mesma (mesmo id e responsável), sem entrada nova, e cada linha de Alertas fora de Planejamento nesse dia tem exatamente uma pendência aberta (documentos da massa que entram na janela até lá ganham a sua). Dado duas conferências da IML iniciadas ao mesmo tempo, Então continuam 10, e uma inserção direta de uma segunda pendência aberta para o mesmo documento é recusada pelo banco.
- **CA-3** (entra e sai da janela, empresa do teste) Dado a empresa B, criada no teste, com as faixas 15/30 e um ônibus com o seguro em 05/11/2026 (30 dias), um CRLV em 06/11/2026 (31 dias) e um documento sem data, Quando a conferência roda em 06/10/2026, Então só o seguro ganha pendência. Quando o seguro é renovado pela ficha (011a) com validade em 05/11/2027 e a conferência roda de novo, Então a pendência fica **Resolvida**, com "Documento renovado: nova validade 05/11/2027.", no painel e no histórico. Quando as faixas de B passam para 15/31 (direto no banco, 011a RN-6), Então a próxima conferência abre a pendência do CRLV. Quando o ônibus é desativado (006), Então a próxima conferência deixa essa pendência **Cancelada**, com "Ônibus <prefixo> desativado.".
- **CA-4** (preventiva feita) Dado o CA-1, Quando o Edson conclui a OS-0238 pela 024b (km 333.629) e a conferência roda, Então a pendência da revisão de freios do 1015 fica **Resolvida**, com "A preventiva está em dia: próxima em 363.629 km.", e o registro diz 1 encerrada e 9 mantidas. Antes da conferência, a linha já tinha sumido de Alertas (017a CA-4), e o painel da pendência mostrava "Em dia agora. Este prazo será encerrado na próxima conferência.".
- **CA-5** (sem mensagem e sem efeito de problema) Dado o CA-1, Então nenhuma mensagem foi enviada nem preparada, a Escala continua com 3 bloqueantes, o cartão Frota continua "15 de 18 aptos" e "2 na oficina", "Precisa de você agora" não ganhou nenhum item de prazo, e a categoria "Problema" (016c, se existir) não mostra pendência de prazo. Avisar um problema no 1003 (016b) não mostra "Já existe um aviso aberto" por causa do prazo do seguro.

**Alertas e painel**
- **CA-6** (chip em Alertas) Dado o CA-1, Quando o diretor abre Alertas, Então o resumo continua **4 · 2 · 4 · 0** e o sino **10**. As 7 linhas de documento têm "aberta · Escritório", e as 3 de preventiva, "aberta · Oficina". Quando `patricia.moura@exemplo.com.br` assume o seguro do 1003 pelo painel, Então a linha mostra "em andamento · Patrícia Moura" e os números não mudam. Dado um documento informado às 09:00 já vencido, Então a linha aparece em Vencido **sem** chip até a próxima conferência.
- **CA-7** (painel de prazo) Dado o CA-1, Quando o diretor clica no chip do seguro do 1003, Então o painel abre em `/pendencias/<id>` com "Seguro APP/RC — ônibus 1003", o selo "Prazo", "Aberta", "Aberto pelo sistema · 06/10/2026, 04:30", "vence em 9 dias · 15/10/2026" em laranja, "Ver veículo", "Escritório", "sem prazo", os botões "Trocar responsável" e "Assumir", e o histórico com "Prazo aberto pelo sistema: seguro APP/RC vence em 15/10/2026 · quem cuida: Escritório". Não há "Ver solução sugerida", "Dar como resolvido" nem "Cancelar aviso". Com a 016c na main, Então resolver, cancelar e pedir a solução pela API respondem 409 "Este prazo se encerra sozinho quando o documento é renovado ou a preventiva é feita.", e nada muda. Quando o diretor troca o responsável para "Oficina · Edson Pires", Então o histórico ganha as linhas da 016b, e a próxima conferência **não** volta o responsável para Escritório.

**Falha e monitoramento**
- **CA-8** (falha numa empresa) Dado as empresas A e B, criadas no teste, e um teste em que a conferência de A falha depois de criar a primeira pendência, Quando a conferência das 04:30 roda, Então A não ganha nenhuma pendência nem histórico, o registro de A diz `falhou` com a mensagem curta, o log tem "Conferência de prazos falhou" com o id e o código de A, e B conclui normalmente. Às 06:40, o diretor de A vê o aviso amarelo em Alertas, com "Última conferência concluída" e "Conferir agora", e o item "Sistema · prazos" no Início. O diretor de B não vê nenhum dos dois. Quando a repetição das 07:30 conclui em A, Então o aviso e o item somem, e o registro diz `repeticao`, `concluida`.
- **CA-9** (atrasada) Dado a aplicação fora do ar das 04:00 às 05:50, sem conferência no dia, Quando chega 05:00 (relógio do teste), Então não há aviso nem item ("aguardando"). Às 06:00, o log tem uma linha de erro com a quantidade e os códigos das empresas sem conferência. Quando o diretor abre Alertas às 06:10, Então vê o aviso de atrasada, e o Início tem o item "Sistema · prazos". Na repetição das 06:30, a conferência roda, e o aviso e o item somem.
- **CA-10** ("Conferir agora") Dado o aviso do CA-8, Quando o diretor de A clica em "Conferir agora", Então vê "Conferindo…", e a conferência roda **só em A**. O registro diz `pedida` com "Sr. Lessa" (ou o diretor do teste). O histórico das pendências diz "Sistema · Conferência de prazos". Aparece "Prazos conferidos: N abertos, 0 encerrados.", e a tela recarrega. Dois cliques seguidos fazem uma conferência só. Dado `julio.ramos@exemplo.com.br`, `patricia.moura@exemplo.com.br` e `edson.pires@exemplo.com.br`, Então veem o aviso sem o botão, e a API responde 403. Dado que a conferência pedida falha, Então aparece "Não foi possível conferir agora. Tente de novo em alguns minutos.".
- **CA-11** (equipe Movia) Dado A em `falhou` e B em dia, Quando a equipe Movia consulta o indicador de saúde, Então ele informa 1 empresa ativa sem conferência concluída hoje, sem nome de empresa nem dado de negócio, e a aplicação continua respondendo normalmente. `docs/suporte.md` tem o procedimento para conferir e rodar de novo uma empresa.

**Perfis e isolamento**
- **CA-12** (perfis) Dado o CA-1 e `edson.pires@exemplo.com.br`, Então ele vê os chips das 7 linhas de ônibus (4 documentos e 3 preventivas), assume a do alinhamento do 1003, e a pendência do exame de Rogério Campos responde 404 para ele. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então o painel de prazo, a situação da conferência e "Conferir agora" respondem 403 em `ProblemDetail` pt-BR.
- **CA-13** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um documento vencido e um item do plano vencido, Quando a conferência roda, Então cada empresa ganha só as suas 2 pendências, e cada pendência aponta para fonte e alvo da própria empresa. Quando o diretor de B pede "Conferir agora", Então só B é conferida. Quando o diretor de B lê a situação da conferência, Então vê só o registro de B. Quando abre o painel com o id de uma pendência de A, Então recebe 404. Uma pendência de B com o documento ou o item do plano de A é recusada pelo banco. A tabela do registro de execução passa no `CatalogoRlsTest` (001).

**Histórico e estados**
- **CA-14** (histórico tudo ou nada) Dado um teste em que a gravação do histórico falha na conferência da IML, Quando ela roda, Então nenhuma pendência é criada, e o registro diz `falhou` (RN-3). Dado o CA-1, Então cada pendência tem exatamente uma entrada de abertura, e a do CA-3 tem a de encerramento com "Status: Aberta → Resolvida".
- **CA-15** (estados) Dado uma resposta lenta da situação da conferência, Então Alertas mostra as linhas normalmente e o aviso só aparece quando a situação chega. Se a consulta da situação falhar, Então a tela não mostra aviso nem linha de conferência, e o resto não quebra. Dado o painel de uma pendência de prazo cuja fonte não carrega, Então o painel mostra "Situação indisponível agora." no lugar da situação, e os botões continuam funcionando. Dado a rede caindo em "Conferir agora", Então aparece "Não foi possível conferir agora. Tente de novo em alguns minutos.". _(testes de componente)_

**Não se aplica:** sem conexão no app do motorista (fase 2); moeda; placa (a tela usa o prefixo).

## Dados de teste
Massa `docs/design/dados-ficticios.json`, pelos seeds da 011a, 011b, 024 e 024b. Esta demanda **não** cria seed: no perfil local, a primeira conferência roda sozinha na repetição de hora em hora depois da subida (RN-2).

| Registro | Situação em 06/10/2026 | Usado em |
|---|---|---|
| 7 documentos da 016a (1011, Rogério Campos, 1003, Sabrina Silva, 1006, 1014, Thiago Santos) | vencido, crítico, atenção | CA-1, CA-2, CA-6, CA-7, CA-12 |
| Seguro APP/RC do 1003 (15/10/2026) | crítico; vencido em 16/10/2026 | CA-2, CA-6, CA-7 |
| 1003 alinhamento, 1015 freios (OS-0238), 1005 óleo (OS-0240) | preventivas da 017a | CA-1, CA-4, CA-12 |
| OS-0238 concluída pela 024b (km 333.629) | encerra a pendência do 1015 | CA-4 |
| Escala com 3 bloqueantes; Frota "15 de 18 aptos" | não mudam | CA-5 |

Usuários do seed: `diretor.lessa@exemplo.com.br` ("Sr. Lessa"), `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: as empresas A e B, com faixas, documentos, ônibus, itens do plano e um diretor cada; um motorista.

## Fora do escopo
- **Botões rápidos nas linhas de Alertas:** "Em andamento" (um toque), "Anexar" o documento renovado pela tela de Alertas e "Adiar lembrete" com "Desfazer" (design A9). Também o **encerramento na hora** quando o documento é renovado ou a OS é concluída: aqui, ele espera a próxima conferência ou o "Conferir agora". Tudo isso vai para uma demanda futura (ver "Notas do analista").
- Responsável no texto dos itens de documento vencido do Início (019a).
- "Configurar avisos" (faixas e canais pela tela) e "Quem recebe os avisos".
- **Qualquer envio de mensagem** (WhatsApp, e-mail, notificação): o resumo diário é a **020**.
- Pendências de prazo de contrato (reajuste, renovação, idade máxima), jornada, multa, consumo e documentos da empresa: dependem de dados que ainda não existem (016a, "Fora do escopo").
- Gerar OS automaticamente pela preventiva vencida (024c, "Fora do escopo").
- Tela com o histórico das execuções: só a situação de hoje aparece. O registro completo fica no banco para o suporte.
- Lista própria de pendências no menu.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Os alertas continuam calculados na leitura, e o agendador só acrescenta a pendência com o responsável, em vez de passar a ser a fonte dos alertas? — quem responde: coordenação (plano acelerado §9). **Resposta adotada (10/10/2026):** sim, pela recomendação. Com isso, a falha do agendador nunca esconde um vencimento, a ADR-025 continua valendo, e a tela não conta nada duas vezes.
- [x] **P-2** (bloqueante? não) A conferência roda às 04:30, com repetição de hora em hora nas empresas sem conferência concluída no dia? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim, em configuração. As 04:30 deixam meia hora antes do resumo das 05:00 (020).
- [x] **P-3** (bloqueante? não) Documento "sem data" e itens em Planejamento ficam sem pendência? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim. Sem data é falta de cadastro e já aparece em Planejamento. Se o diretor quiser cobrança, vira uma pendência de "completar cadastro" depois.
- [ ] **P-4** (bloqueante? não) "Quem cuida hoje de renovar os documentos dos ônibus (CRLV, seguro, licença) e dos motoristas (CNH, exame, curso)? E quem marca a revisão dos ônibus?" — quem responde: diretor do cliente-piloto. **Até a resposta:** documentos com o Escritório e preventiva com a Oficina (RN-11). A troca é de configuração simples, e pode virar uma escolha por tipo de documento.
- [x] **P-5** (bloqueante? não) O prazo se encerra só pela fonte (renovar o documento, concluir a OS), sem "Dar como resolvido" manual? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim. Um prazo "resolvido" à mão com o documento ainda vencido deixaria a tela e a pendência em desacordo.
- [x] **P-6** (bloqueante? não) A pendência de prazo fica fora de "Precisa de você agora", da Escala e do "aviso repetido", para não duplicar os itens de documento da 019a e os conflitos da 015a? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim (RN-22).
- [x] **P-7** (bloqueante? não) O aviso de falha aparece em Alertas para toda a gestão, mas o item no Início e o "Conferir agora" só para o administrador e o diretor? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim. Quem não pode agir não recebe um item na fila.

## Notas do analista
- **Tamanho estimado:** M (3 dias). Se apertar, cortar nesta ordem: (1) "Conferir agora" (RN-17, CA-10), deixando a recuperação para a repetição de hora em hora; (2) o item de falha no Início (RN-16, segundo item), mantendo o aviso em Alertas; (3) a linha "Prazos conferidos hoje às 04:30." no quadro. **Não se cortam:** a idempotência garantida pelo banco (RN-4, RN-8), o tudo ou nada por empresa (RN-3), o registro da falha (RN-14) e o aviso em Alertas. Sem eles, o risco do HANDOFF §11 fica descoberto.
- **Próxima demanda proposta (sem número, a numerar pela coordenação):** "Alertas: em andamento, anexar e adiar". Ela traz os botões das linhas do design A9 ("Em andamento" com um toque, que assume a pendência de prazo; "Anexar" com o modal da 011a; "Adiar lembrete" por 7 dias, com "Desfazer"), o encerramento **na hora** ao renovar o documento ou concluir a OS, e o responsável no texto dos itens de documento do Início. Para "Adiar", a pendência precisa de um campo "adiada até", e é preciso decidir o que "adiar" esconde: o chip, a linha ou o item do resumo diário. Isso é pergunta para essa demanda.
- **Dependências reais:** a 016b (tabela `pendencia`, painel, trocar responsável e assumir) e a 017a (linhas de preventiva e o cálculo único). A 016c não é necessária. Se ela já estiver na main, valem a RN-13 (409) e a RN-12 (a categoria "Problema" fica só com problemas).
- **Testes que mudam de lado:** nenhum número de Alertas ou do Início muda com o seed (a tabela começa sem prazos). Os testes da 016b que conferem "um item por pendência aberta" no Início passam a filtrar o tipo problema. Para os testes não dependerem da hora em que rodam, o agendamento automático deve poder ser desligado nos testes, que chamam a conferência com o relógio injetado.
- **Para o dev (não é decisão de stack):**
  - a conferência precisa das linhas de Alertas (documentos e preventivas) e do id da fonte de cada uma; o cálculo único da 016a/017a precisa devolver esse id;
  - o módulo `pendencias` não deve criar dependência circular com `documentos` e `manutencao`: Alertas (que lê o estado das pendências) e a conferência (que lê as fontes) puxam em sentidos opostos. A receita da ADR-027 (uma interface pública que os módulos implementam) é um caminho. O `ApplicationModules.verify()` confere;
  - a garantia da RN-8 tem de estar no banco (índice único parcial), não só no código, por causa das conferências simultâneas e de mais de uma instância da aplicação;
  - a gravação da falha (RN-14) precisa de uma transação própria, separada da que foi desfeita;
  - histórico: as pendências são gravadas pelo caminho da 016b. Com SQL direto, as entradas saem pelo `RegistroDeHistorico` (ADR-019, "Contras");
  - a ADR curta deve registrar: alertas calculados na leitura + pendência só para o responsável (P-1), horários, idempotência pelo banco e o monitoramento escolhido (RN-18).
- **Ligação:** 001 (executor por empresa), 003 (histórico com "Sistema"), 011a/011b (documentos, faixas, renovação), 013b e 006 (desativar), 016a e 017a (Alertas), 016b (pendência e painel), 016c (resolver e cancelar recusam o prazo), 019a/ADR-027 (item do Início), 024b (concluir a OS atualiza o plano), 020 (o resumo diário lê as pendências e a situação da conferência).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V59** (era V55; a V58 entrou na `main` antes, e uma V55 depois dela ficaria fora de ordem no Flyway): `pendencia` ganha as categorias `documento` e `preventiva` (só no tipo prazo), a fonte (`documento_id` ou `plano_preventivo_id`, exatamente uma no prazo e nenhuma no problema), "impede rodar" sempre falso no prazo, "avisada por" vazia só no prazo, chaves estrangeiras compostas com o `empresa_id` (fonte e alvo da mesma empresa) e dois índices únicos parciais (no máximo uma pendência de prazo aberta por documento e por item do plano, RN-8). Tabela nova `conferencia_de_prazos` (registro de execução, RN-14), com RLS forçado, política por `movia.empresa_atual()`, índice começando por `empresa_id` e só `INSERT`/`SELECT` para a aplicação.
- **Sem ciclo entre módulos:** o `documentos` ganha a API pública `PrazosDosAlertas` (as linhas de Alertas fora de Planejamento com o id da fonte, a situação agora de uma fonte e o motivo da saída da janela) e a interface `AcompanhamentoDosPrazos` (o chip de cada fonte), que as `pendencias` implementam. A `FonteDeAlertas` ganha o id da fonte e a saída da janela, que a manutenção implementa para as preventivas. Direção: `pendencias` → `documentos` ← `manutencao`, como hoje.
- **Conferência** (`pendencias/internal/ConferenciaDePrazos`): por empresa ativa, numa transação com a empresa no contexto e a tarefa "Conferência de prazos" (autor "Sistema" no histórico, pelo `ExecutorPorEmpresa`, que ganha a execução numa empresa só), com trava `pg_advisory_xact_lock` por empresa. Compara as linhas de Alertas com as pendências de prazo abertas: abre as que faltam, encerra as que saíram da janela, conta as mantidas; histórico pelo `RegistroDeHistorico` na mesma transação. A falha desfaz tudo, vai para o log ("Conferência de prazos falhou") e é registrada numa transação própria. "Conferir agora" roda numa thread própria (sem a sessão, para o autor ser "Sistema"), e dois pedidos simultâneos da mesma empresa usam a mesma execução.
- **Agenda** (`AgendaDaConferencia`): `@Scheduled` com os horários em configuração (`movia.prazos.*`): 04:30, de hora em hora das 05:30 às 23:30 só nas empresas sem conferência concluída no dia, e o alarme das 06:00 no log. Nos testes, desligada (`-`).
- **Leitura:** `GET /api/prazos/conferencia` (situação de hoje, RN-15), `POST /api/prazos/conferencia` (administrador e diretor, RN-17), `GET /api/pendencias/{id}/situacao` (situação agora da fonte, RN-13). `GET /api/alertas` ganha o `acompanhamento` de cada linha. Pendências de prazo ficam fora de "Precisa de você", dos avisos em Alertas, do aviso repetido e das ações da 016c (409).
- **Início:** `ConferenciaNoInicio` (item "Sistema · prazos" para administrador e diretor). **Saúde:** indicador `conferenciaDePrazos` no grupo `/actuator/health/prazos`, sempre UP/UNKNOWN.
- **Front:** Alertas (chip, aviso com "Conferir agora", linha no "Como funciona"), painel da pendência no modo prazo, histórico com o autor "Sistema · Conferência de prazos".
- **Riscos:** conflito com a 033a (Alertas fiel ao design) no `alertas.html`; a ordem das migrações se outra branch passar da V54.

## Notas do dev
Branch: `demanda/017b-agendador-de-prazos`. Migração **V59** (`V59__prazos_e_conferencia.sql`, com o "para desfazer" no fim). ADR-034 em `docs/decisoes.md`; procedimento em `docs/suporte.md` ("Conferência de prazos").

**Como testar manualmente** (perfil local, com o seed):
1. Suba o backend e entre como `diretor.lessa@exemplo.com.br`. Depois das 06:00, sem conferência no dia, Alertas mostra o aviso amarelo com "Conferir agora", e o Início tem o item "Sistema · prazos". Antes das 06:00 não há aviso ("aguardando"); na próxima meia hora (xx:30) a repetição roda sozinha.
2. Clique em "Conferir agora": "Conferindo…", depois "Prazos conferidos: N abertos, 0 encerrados.", o aviso some e o quadro "Como funciona" ganha "Prazos conferidos hoje às HH:MM.".
3. As linhas de documento ganham "aberta · Escritório" e as de preventiva "aberta · Oficina". Clique no chip do seguro do 1003: painel com o selo "Prazo", "Aberto pelo sistema", a situação agora, "Ver veículo", "Trocar responsável" e "Assumir", sem "Dar como resolvido" e "Cancelar aviso".
4. Entre como `patricia.moura@exemplo.com.br` e assuma: a linha passa a "em andamento · Patrícia Moura", e os números de Alertas não mudam.
5. Renove o seguro do 1003 pela ficha e confira de novo: o prazo fica "Resolvida" com "Documento renovado: nova validade dd/mm/aaaa.".
6. Saúde: `GET /actuator/health/prazos` mostra `empresasAtivasSemConferenciaConcluidaHoje`.

**Decisões:**
- **Faixas e limites da 035:** a conferência lê as linhas pelo mesmo cálculo de Alertas, então as faixas dos prazos (`faixa_severidade`) e os limites da preventiva (`preventiva_limite`) gravados em Configurações valem na próxima conferência, sem código próprio. Há teste disso pela API da 035 (`ca3_asFaixasEOsLimitesDeConfiguracoes035ValemNaProximaConferencia`).
- **P-4** (não bloqueante, sem resposta do diretor): mantida a recomendação, documentos com o Escritório e preventiva com a Oficina, em configuração (`movia.prazos.responsavel.*`).
- **Item da preventiva que saiu do plano:** a pendência fica Cancelada com "O item saiu do plano preventivo." (caso não listado na RN-9, mesmo padrão do tipo desativado).
- **Monitoramento (RN-18):** log com texto fixo, alarme às 06:00 e o indicador `/actuator/health/prazos`, sempre UP (ou UNKNOWN), guardado por um minuto; ADR-034.
- **"Conferir agora"** roda numa thread própria, sem a sessão, para o autor do histórico ser "Sistema · Conferência de prazos"; quem pediu fica no registro de execução. Dois pedidos simultâneos da mesma empresa compartilham a mesma execução, e a trava `pg_advisory_xact_lock` por empresa impede duas conferências ao mesmo tempo em instâncias diferentes.
- **Rodar de novo uma empresa** pela equipe Movia: sem rota nova; pela repetição de hora em hora ou pelo "Conferir agora" (o admin do sistema entra como administrador). Está em `docs/suporte.md`.
- O selo "Prazo" do painel usa a classe `do-prazo`, para não se confundir com o prazo do responsável (`.prazo`).
- Ponta a ponta: novo teste em `e2e/alertas.spec.ts`. Como o relógio do ponta a ponta é o de verdade, ele confere agora quando a situação é "atrasada" e só registra uma anotação antes das 06:00.

**Débitos técnicos:**
- O encerramento na hora (ao renovar o documento ou concluir a OS) e os botões rápidos de Alertas ficam para a demanda proposta pelo analista.
- Não há tela com o histórico das execuções; o registro fica no banco (consulta em `docs/suporte.md`).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
