---
id: 018b
titulo: Cancelar, marcar como não realizada e excluir viagens, com histórico na viagem
status: concluida
prioridade: MVP
depende_de: [018a, 018c, 015a, 026]
telas: ["PROMPT-DESIGN A3 Viagens (lista): ações cancelar, não realizada e regras de exclusão", "PROMPT-DESIGN A4 Viagem (detalhe): histórico de alterações", "prompts-design.md, bloco B (Viagens.dc.html), itens 5, 6 e 9 (tabela, painel Ver e Remover)", "docs/polimento.md: menu ⋯ por linha em Viagens", "Cadastros-Onibus.dc.html: padrão do menu ⋯, do modal e do Histórico de alterações (como na 006 e na 013b)"]
perfis: [administrador, diretor, trafego, administrativo, manutencao, motorista, cliente]
migracao: próxima livre na main no momento do PR (a maior hoje é a V33)
criada_em: 2026-10-10
---

# 018b — Cancelar, marcar como não realizada e excluir viagens, com histórico na viagem

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A tela Viagens (018a e 018c) só mostra dados. Quando o cliente cancela uma viagem extra, quando uma viagem não sai porque o motorista faltou ou quando alguém lança uma viagem em duplicidade, o escritório não tem como registrar isso no sistema. A Escala continua acusando conflito de uma viagem que não vai acontecer, e os números da Home ficam errados.

O produto tem uma regra firme: **nada se apaga em silêncio**. A viagem que já aconteceu só é corrigida ou excluída com motivo e rastro, e o sistema sugere "Marcar como não realizada" no lugar de excluir (HANDOFF §3 e §6, regras 6, 7 e 13; ADR-010; `docs/regras.md`).

Há também um débito técnico (018a e 018c, "Débitos técnicos"). O seed local das viagens é reaplicado a cada subida do backend (`${flyway:timestamp}` e upsert). Com ações que gravam, qualquer cancelamento ou exclusão feito no ambiente local seria desfeito no próximo reinício. Esta demanda resolve isso (RN-17 a RN-19).

O pedido original (Viagens: criar, editar, cancelar, marcar como não realizada e excluir) passa de 3 dias e foi dividido em duas demandas:
- **018b (esta):** ações de status (cancelar, desfazer o cancelamento, marcar como não realizada), excluir, menu "⋯" por linha, histórico da viagem, aviso de medição já enviada e a correção do seed;
- **018d:** nova viagem, editar a marcada e corrigir a que já aconteceu. Ela reaproveita o menu, o histórico e o aviso de medição desta demanda.

## Objetivo
Quem programa a operação cancela uma viagem marcada, marca como não realizada a que não aconteceu e exclui a que foi lançada por engano. Cada ação pede motivo quando a regra exige, fica no histórico da viagem com quem, quando e antes → depois, e já reflete na lista, na Escala e na Home.

## Histórias
- Como tráfego, quero cancelar a viagem extra que o cliente desmarcou, para a Escala parar de acusar o conflito dela.
- Como diretor, quero marcar como não realizada a viagem que não saiu, com o motivo, para a medição e os relatórios do cliente contarem a verdade.
- Como diretor, quero excluir uma viagem lançada em duplicidade sem perder o registro de quem excluiu e por quê.
- Como qualquer pessoa que vê viagens, quero ver na viagem o histórico do que mudou, para saber quem cancelou, quando e por quê.
- Como Isabela, quero que o que eu altero no ambiente local continue lá depois de reiniciar o backend no mesmo dia.

## Regras de negócio

**Situação da viagem e ações possíveis**

- **RN-1** Para as ações, a viagem é:
  - **marcada:** status Programada e data a partir de hoje (D, em `America/Sao_Paulo`);
  - **já aconteceu:** status Em andamento, Concluída ou Não realizada, ou data antes de D;
  - **cancelada:** status Cancelada.

  Não depende da aba: a viagem programada de hoje está na aba Hoje e é marcada. _(fonte: HANDOFF §6, regra 7; prompts-design B9; [HIPÓTESE] na fronteira "data a partir de hoje")_
- **RN-2** Ações por situação. O que não está na tabela não aparece na tela, e a API recusa com 409 (RN-14).

  | Situação | Cancelar | Marcar como não realizada | Excluir |
  |---|---|---|---|
  | Programada, data depois de D | sim | não | sim, como "criada por engano" (RN-8) |
  | Programada, data = D | sim | sim | sim, como "criada por engano" (RN-8) |
  | Programada, data antes de D (não há na massa) | não | sim | sim, com confirmação dupla (RN-9) |
  | Em andamento | não | não | não |
  | Concluída | não | sim, como correção (RN-6) | sim, com confirmação dupla (RN-9) |
  | Não realizada | não | não | sim, com confirmação dupla (RN-9) |
  | Cancelada | não (só "Desfazer", RN-5) | não | não |

  _(fonte: HANDOFF §6, regras 4, 6 e 7; ADR-010; A3 "Viagem programada só pode ser excluída se foi criada por engano"; prompts-design B9; [HIPÓTESE] em "em andamento sem ação", porque não se troca nada no meio do trajeto, e em "cancelada sem ação")_
- **RN-3** Sobre a divergência das fontes: o A3 diz que viagem iniciada ou concluída "nunca é excluída", mas o ADR-010, o HANDOFF §6 (regra 7) e o bloco B9 permitem excluir a que já aconteceu, com motivo, confirmação dupla e rastro. Vale o ADR-010, que é decisão registrada. _(fonte: ADR-010)_

**Cancelar**

- **RN-4** "Cancelar viagem" abre um modal com:
  - título "Cancelar a viagem 053?";
  - resumo da viagem: data, saída prevista, cliente / linha, turno e sentido, ônibus e motorista;
  - motivo obrigatório, com as opções "Cliente cancelou", "Feriado" e "Outro". Em "Outro", um texto de até 300 caracteres é obrigatório;
  - o texto "A viagem continua na lista como Cancelada e não conta como realizada.";
  - os botões "Cancelar viagem" (destrutivo) e "Voltar".

  Ao confirmar, o status passa a Cancelada e o motivo é gravado no campo de motivo da viagem. A lista mostra "Cancelada" em cinza riscado, com ícone e texto. _(fonte: prompts-design B5 e B9; PROMPT-DESIGN §12, "Confirmações"; textos [HIPÓTESE])_
- **RN-5** Depois de cancelar, aparece o aviso "Viagem 053 cancelada." com "Desfazer" por 10 segundos. "Desfazer" volta a viagem para Programada, limpa o motivo do cancelamento e registra no histórico "Desfez o cancelamento". Na API, desfazer só vale para viagem Cancelada com data a partir de D, para os mesmos perfis que cancelam; a tela só oferece o botão no aviso. _(fonte: prompts-design B9 "com Desfazer"; PROMPT-DESIGN §12; [HIPÓTESE] na regra da API)_

**Marcar como não realizada**

- **RN-6** "Marcar como não realizada" abre um modal com:
  - título "Marcar a viagem 015 como não realizada?";
  - o resumo da viagem e o motivo obrigatório, em texto livre de 3 a 300 caracteres (ex.: "Motorista faltou sem aviso");
  - o texto "Viagens não realizadas entram na medição do mês e nos relatórios do cliente, e podem gerar glosa se o contrato prevê.";
  - na viagem **Concluída**, também o texto "Os dados reais desta viagem (saída e chegada reais, passageiros embarcados, km inicial e final, e atraso) serão apagados da viagem e ficam guardados no histórico.";
  - os botões "Marcar como não realizada" e "Voltar".

  Ao confirmar, o status passa a Não realizada e o motivo é gravado. Na viagem Concluída, saída e chegada reais, passageiros embarcados, km inicial e final ficam vazios, e o atraso vai a 0. Os trechos, se houver, não mudam. Os valores anteriores ficam no histórico (RN-11). _(fonte: HANDOFF §6, regra 6; prompts-design B9; [HIPÓTESE] na limpeza dos dados reais e nos textos)_
- **RN-7** Esta demanda **não gera nem recalcula glosa**. A medição de setembro continua com os totais gravados (026, RN-2). A geração da medição a partir das viagens é da 026b. _(fonte: 026, RN-2 e "Fora do escopo")_

**Excluir**

- **RN-8** **Excluir a marcada** (criada por engano):
  - modal "Excluir a viagem 001 de 07/10/2026?" com o resumo da viagem e o texto "Use só para viagem criada por engano. Se a viagem não vai acontecer, use Cancelar.";
  - botões "Excluir viagem" (destrutivo) e "Voltar";
  - confirmação simples, sem campo de motivo. O histórico grava o motivo "Criada por engano".

  _(fonte: HANDOFF §6, regra 7; prompts-design B9; [HIPÓTESE] no motivo fixo e nos textos)_
- **RN-9** **Excluir a que já aconteceu**, com confirmação dupla:
  - **Passo 1:** modal "Excluir a viagem 003 de 05/10/2026?", com:
    - o resumo da viagem;
    - o texto "Viagens que já aconteceram entram na medição e nos relatórios do cliente.";
    - quando a RN-2 permite, o botão "Marcar como não realizada", que fecha este modal e abre o da RN-6;
    - o motivo obrigatório: "Lançada em duplicidade" ou "Outro", e em "Outro" um texto de 3 a 300 caracteres;
    - os botões "Continuar" e "Voltar".
  - **Passo 2:** "Tem certeza? A viagem 003 de 05/10/2026 sai das listas, da Escala, da medição e dos relatórios. O registro fica no histórico com o seu nome e o motivo.", com os botões "Excluir de vez" (destrutivo) e "Voltar".
  - Depois de excluir, aparece o aviso "Viagem 003 de 05/10/2026 excluída.", sem "Desfazer".

  _(fonte: HANDOFF §6, regra 7; ADR-010; prompts-design B9; textos [HIPÓTESE])_
- **RN-10** **Exclusão guarda o registro:**
  - a viagem excluída sai das três abas, dos indicadores, das consultas públicas do dia e do período (`ViagensDaEmpresa.doDia` e `doPeriodo`) e, portanto, da Escala (015a), do Mapa (025), dos Relatórios (029) e do cartão da Home;
  - os dados dela continuam gravados com quem excluiu, quando e o motivo, e o nº dela continua ocupado naquele dia;
  - pelo endereço `/viagens/:id` (link das falhas da medição, 026), o painel abre com a faixa "Excluída por Sr. Lessa em 06/10/2026, 06:45 — Lançada em duplicidade.", os dados da viagem, o histórico e nenhuma ação;
  - a falha da medição que aponta para ela continua na medição gravada (026).

  _(fonte: ADR-010 "rastro"; `docs/regras.md` "Nada se apaga em silêncio"; FK de `medicao_falha` e `ocorrencia` para `viagem`; [HIPÓTESE] na faixa e no comportamento do link)_

**Histórico da viagem**

- **RN-11** Toda ação desta demanda grava no histórico da 003, na mesma transação da mudança: autor da sessão, instante, viagem, operação, motivo e os campos que mudaram (antes → depois).

  | Ação | Operação | O que entra |
  |---|---|---|
  | Cancelar | cancelamento | Status: Programada → Cancelada; Motivo: — → "Cliente cancelou" |
  | Desfazer o cancelamento | alteração | Status: Cancelada → Programada; Motivo: "Cliente cancelou" → — |
  | Marcar como não realizada | alteração | Status → Não realizada; Motivo; e, na concluída, saída real, chegada real, passageiros embarcados, km inicial, km final e atraso (valor anterior → —/0) |
  | Excluir | exclusão | o motivo ("Criada por engano", "Lançada em duplicidade" ou o texto de "Outro") |

  Quando a ação aconteceu com o aviso de medição (RN-15), a entrada guarda também "medição de setembro/2026 já enviada". Erro em qualquer lado desfaz os dois. _(fonte: HANDOFF §6, regra 13; ADR-019; 003)_
- **RN-12** No painel da viagem, a seção **"Histórico de alterações"** substitui o "Em breve", no padrão da 006 e da 013b:
  - da entrada mais recente para a mais antiga, todas de uma vez [HIPÓTESE: uma viagem tem poucas entradas];
  - cada entrada mostra "Sr. Lessa · 06/10/2026, 06:45", a frase da ação ("Cancelou a viagem (Cliente cancelou)", "Desfez o cancelamento", "Marcou como não realizada (Motorista faltou sem aviso)" ou "Excluiu a viagem (Lançada em duplicidade)") e as linhas "Campo: antes → depois", com horários em HH:mm e status pelo nome da tela;
  - a admin do sistema aparece como "Equipe Movia" (007, P-2);
  - sem entradas: "Nenhuma alteração registrada.";
  - carregando: linhas-esqueleto;
  - erro: "Não foi possível carregar o histórico." com "Tentar de novo", sem derrubar o resto do painel.

  Quem vê a viagem vê o histórico dela, pela rota de histórico da viagem. _(fonte: A4 "histórico de alterações"; prompts-design B6; 006 e 013b, RN-8 a RN-11; [HIPÓTESE] na paginação e nos textos)_

**Menu "⋯" e painel**

- **RN-13** Cada linha da lista ganha o menu **"⋯"** (último item de `docs/polimento.md` para Viagens). O menu tem "Ver viagem" e as ações que a RN-2 e a RN-16 permitem para aquela viagem e aquele perfil, nesta ordem: "Cancelar viagem", "Marcar como não realizada" e "Excluir". As ações não permitidas não aparecem. O painel da viagem mostra as mesmas ações como botões no cabeçalho. "Editar" e "Duplicar" não aparecem nesta demanda (018d). _(fonte: `docs/polimento.md`; prompts-design B6 "Botões: Editar · Duplicar · Cancelar/Excluir"; padrão do "⋯" da 006)_

**Concorrência, aviso de medição e efeitos**

- **RN-14** A ação vale sobre o estado atual da viagem no servidor. Se outra pessoa mudou a viagem enquanto o modal estava aberto e a ação deixou de valer pela RN-2, a API recusa com 409 e a mensagem "Esta viagem mudou enquanto você decidia (agora: Cancelada). Feche e abra de novo para ver a situação atual.". Nada é gravado. Viagem já excluída recebe 409 "Esta viagem já foi excluída.". _(fonte: 013b, RN-18, adaptada; [HIPÓTESE] nos textos)_
- **RN-15** **Aviso de medição já enviada.** Quando a viagem é de um mês cuja medição **do mesmo contrato** já saiu para o cliente, o modal mostra, em tom de atenção: "Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.", e o botão de confirmar só habilita depois de marcar "Estou ciente". Isso vale para marcar como não realizada e excluir.
  - "Já saiu para o cliente" = status Enviada ao cliente, Aprovada pelo cliente, Faturada ou Contestada pelo cliente.
  - Na massa de setembro: Vertente (enviada), Ferrovale (aprovada) e Atlas Log (faturada) avisam; Pedra Alta (em conferência) e Vida Plena (rascunho) não avisam.
  - A API recusa sem a confirmação do aviso, com 409 e o texto do aviso, e grava a ciência no histórico (RN-11).
  - O aviso não muda a medição: nova versão e recálculo são da 026b.

  _(fonte: HANDOFF §6, regra 7; A3; prompts-design B8; A10 "Alterar uma viagem depois de Enviada exige confirmação"; [HIPÓTESE] na lista de status e no "Estou ciente")_
- **RN-16** **Perfis:**

  | Ação | administrador | diretor | trafego | administrativo | manutencao, motorista, cliente |
  |---|---|---|---|---|---|
  | Ver lista, painel e histórico | sim | sim | sim | sim | não (403, 018a RN-6) |
  | Cancelar, desfazer, marcar como não realizada, excluir a marcada | sim | sim | sim | não | não |
  | Excluir a que já aconteceu | sim | sim | não | não | não |

  Para quem não pode, as ações não aparecem (o "⋯" mostra só "Ver viagem"), e a API responde 403 sem mudar nada. A admin do sistema entra como `administrador` (007). _(fonte: PROMPT-DESIGN §3: tráfego ajusta a escala, administrativo vê tudo "menos edição de escala"; [HIPÓTESE] na tabela; ver P-1)_
- **RN-17** **Efeitos nas outras telas**, sem mudar as demandas delas além disto:
  - **aba Hoje e cartão "Viagens de hoje"** (018a):
    - o total continua contando todas as viagens do dia que não foram excluídas;
    - aparecem os números "N cancelada(s)" (neutro) e "N não realizada(s)" (vermelho) só quando N > 0, para a soma bater com o total;
    - a viagem cancelada não tem barra na linha do tempo, e a não realizada continua vermelha;
  - **Escala** (015a): a cancelada e a não realizada já não entram nos conflitos nem ocupam veículo e motorista nos "livres", porque a 015a só considera Programada e Em andamento. A excluída some do quadro. Esta demanda só confere isso com teste;
  - **Relatórios** (029): a não realizada conta como falha, a cancelada não conta, e a excluída some, pelas regras que a 029 já tem.

  _(fonte: 018a RN-2 e cartão; 015a RN-4; 029; [HIPÓTESE] nos números novos do cartão e na barra da cancelada)_

**Seed local (débito da 018a e da 018c)**

- **RN-18** **Reaplicar só quando o dia ou a massa mudar.** Os seeds locais com datas relativas a D deixam de ser reaplicados a cada subida. Passam a ser reaplicados só quando o conteúdo do arquivo muda ou quando D muda, isto é, na primeira subida de um dia novo. São eles:
  - `R__viagens_ficticias.sql`;
  - `R__viagens_ficticias_medicoes.sql`, `_ocorrencias.sql` e `_rentabilidade.sql`;
  - `R__empresas_ficticias_contratos_contas.sql`;
  - `R__motoristas_ficticios_ausencias.sql`;
  - `R__veiculos_ficticios_manutencao.sql`.

  Todos usam o mesmo D, para continuarem casando entre si. Um caminho possível é trocar o `${flyway:timestamp}` por um valor que seja o próprio D. O dev escolhe e registra em `docs/decisoes.md`. Nos testes, D continua fixo em 06/10/2026 (`movia.dia_da_massa`). _(fonte: 018a e 018c, "Débitos técnicos"; pedido da Isabela)_
- **RN-19** **No mesmo dia, nada se perde.** Reiniciar o backend no mesmo D não reaplica nenhum desses seeds. Cancelamentos, não realizadas e exclusões feitos na tela continuam como estavam. _(fonte: pedido da Isabela)_
- **RN-20** **Na virada do dia, a demonstração recomeça,** como o "Reiniciar demo" do protótipo:
  - as viagens da massa voltam ao original nas novas datas: status, campos e exclusão desfeita;
  - as entradas de histórico dessas viagens (entidade viagem, só os ids da massa, só na IML, só no perfil local) são apagadas pelo seed, que roda com o papel dono do banco. Sem isso, a 053 de hoje mostraria o cancelamento da 053 de ontem, porque o id da massa é ligado ao deslocamento em relação a D (018c, RN-6), e não à data;
  - nada fora disso é apagado: o papel da aplicação continua só com INSERT e SELECT no histórico (ADR-019), e o histórico das outras entidades e das outras empresas não muda.

  _(fonte: prompts-design B10 "Reiniciar demo"; [HIPÓTESE] na limpeza do histórico da massa; ver P-2)_

## Critérios de aceite
Dados: seed local da IML com D = 06/10/2026 (terça). D−1 = 05/10, D−7 = 29/09, D−28 = 08/09 e D+1 = 07/10. Quando não se diz o contrário, o usuário é `diretor.lessa@exemplo.com.br` ("Sr. Lessa").

**Cancelar**
- **CA-1** (cancelar a extra e o conflito some) Dado a 053 de D (extra, Atlas Log, van 1016, Paulo Barbosa, Programada), em conflito com a 037 (CF-3 da 015a):
  - Quando o diretor abre o "⋯" da 053 na aba Hoje, Então vê "Ver viagem", "Cancelar viagem", "Marcar como não realizada" e "Excluir".
  - Quando cancela com o motivo "Cliente cancelou", Então:
    - a linha mostra "Cancelada" (cinza riscado, com ícone e texto);
    - aparece "Viagem 053 cancelada." com "Desfazer";
    - os indicadores da aba Hoje passam a "53 viagens · 10 concluídas · 4 em andamento · 38 programadas · 1 cancelada · 2 atrasadas";
    - o histórico da 053 tem "Sr. Lessa · 06/10/2026, HH:MM — Cancelou a viagem (Cliente cancelou)" com "Status: Programada → Cancelada".
  - Quando abre a Escala, Então "Alertas de hoje" não tem mais o CF-3, e a 037 não está vermelha.
  - Quando abre o Início, Então "Precisa de você agora" não tem mais "Bloqueante · horário", e o cartão "Viagens de hoje" mostra "38 programadas", "1 cancelada" e 52 barras na linha do tempo.
- **CA-2** (motivo obrigatório) Dado o modal de cancelar a 053, Quando o diretor escolhe "Outro" e deixa o texto vazio, Então "Cancelar viagem" fica desabilitado. Dado uma chamada direta à API sem motivo, Então ela responde 422 "Informe o motivo.", e a 053 continua Programada, sem entrada no histórico.
- **CA-3** (desfazer) Dado a 053 recém-cancelada, Quando o diretor clica em "Desfazer" dentro de 10 segundos, Então ela volta a Programada sem motivo, o CF-3 volta à Escala, e o histórico ganha, no topo, "Desfez o cancelamento" com "Status: Cancelada → Programada". Passados 10 segundos, o aviso some com o botão.

**Marcar como não realizada**
- **CA-4** (programada de hoje) Dado a 015 de D (401, micro 1012, Thiago Santos, Programada), Quando o diretor a marca como não realizada com "Motorista faltou sem aviso", Então:
  - a linha mostra "Não realizada" (vermelho) com o motivo;
  - os indicadores da aba Hoje ganham "1 não realizada" e "38 programadas";
  - o cartão do Início mostra a barra da 015 em vermelho;
  - com "Só com problema" ligado, a 015 aparece.
- **CA-5** (concluída, como correção) Dado a 007 de D−1 (302 "1º · ida", Concluída, com saída e chegada reais, passageiros e km), Quando o diretor abre "Marcar como não realizada", Então o modal mostra o texto sobre os dados reais (RN-6). Quando confirma com "Ônibus não saiu da garagem", Então:
  - a 007 de D−1 fica "Não realizada", com "—" em saída real, embarcados e km rodado, e atraso 0;
  - o histórico mostra o status, o motivo e os valores anteriores de saída real, chegada real, embarcados, km inicial, km final e atraso, cada um "antes → —" (ou "→ 0" no atraso).

**Excluir**
- **CA-6** (marcada, criada por engano) Dado a 001 de D+1 (Programada), Quando o diretor escolhe "Excluir" e confirma "Excluir viagem", Então:
  - a 001 de D+1 some de Marcadas, e o total da aba diminui 1;
  - o endereço `/viagens/<id>` abre o painel com a faixa "Excluída por Sr. Lessa em 06/10/2026, HH:MM — Criada por engano.", sem ações;
  - o histórico tem "Excluiu a viagem (Criada por engano)".
- **CA-7** (já aconteceu, confirmação dupla) Dado a 003 de D−1 (Concluída, Pedra Alta), Quando o diretor escolhe "Excluir", Então o passo 1 mostra o texto da RN-9, o botão "Marcar como não realizada" e o motivo.
  - Quando escolhe "Lançada em duplicidade" e "Continuar", Então vê o passo 2.
  - Quando clica em "Voltar" no passo 2, Então nada muda.
  - Quando repete e clica em "Excluir de vez", Então a 003 de D−1 some de Já aconteceram (o total diminui 1), aparece "Viagem 003 de 05/10/2026 excluída.", e o histórico tem "Excluiu a viagem (Lançada em duplicidade)".
- **CA-8** (alternativa no lugar de excluir) Dado o passo 1 da exclusão da 003 de D−1, Quando o diretor clica em "Marcar como não realizada", Então o modal da RN-6 abre para a mesma viagem, e a exclusão não acontece.
- **CA-9** (excluída com falha de medição) Dado a V-20260908-010 (Não realizada, falha da medição do CT-2024-007, em conferência, sem aviso), Quando o diretor a exclui com "Outro" e o texto "Lançada na linha errada", Então:
  - ela some de Já aconteceram;
  - a medição do CT-2024-007 continua com as 11 falhas e o mesmo total;
  - o link "V-20260908-010" no detalhe da medição abre o painel com a faixa de excluída, o motivo e o histórico.

**Aviso de medição**
- **CA-10** (mês com medição enviada) Dado a 001 de D−7 (29/09/2026, linha 202, Laticínios Vertente, Concluída), Quando o diretor abre "Marcar como não realizada", Então o modal mostra "Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente." e o botão só habilita depois de "Estou ciente". Quando confirma, Então a entrada do histórico guarda a ciência ("medição de setembro/2026 já enviada"), e a medição do CT-2025-002 continua igual. Dado uma chamada direta à API sem a confirmação do aviso, Então ela responde 409 com o texto do aviso, e nada muda.
- **CA-11** (sem aviso) Dado a 003 de D−7 (29/09/2026, Mineração Pedra Alta, medição em conferência), Quando o diretor abre "Excluir", Então o modal não mostra o aviso de medição.

**Regras de situação e concorrência**
- **CA-12** (ações por situação) Dado a aba Hoje:
  - a 010 (Em andamento) tem no "⋯" só "Ver viagem";
  - a 007 de D (Concluída) tem "Ver viagem", "Marcar como não realizada" e "Excluir", sem "Cancelar viagem".

  Dado chamadas diretas à API, Então cancelar a 007 de D, marcar como não realizada a 001 de D+1 e qualquer ação na 010 respondem 409, e nada muda.
- **CA-13** (outra pessoa mudou antes) Dado o diretor e `julio.ramos@exemplo.com.br` com o modal de cancelar a 053 aberto, Quando Júlio cancela primeiro e o diretor confirma depois, Então o diretor vê a mensagem da RN-14 ("agora: Cancelada"). O histórico tem só a entrada do Júlio. Dado a 001 de D+1 já excluída, Quando outra chamada tenta excluí-la, Então recebe 409 "Esta viagem já foi excluída.".

**Permissões**
- **CA-14** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego):
  - Então cancela a 053 e exclui a 001 de D+1;
  - Então no "⋯" da 003 de D−1 não aparece "Excluir", e a API dessa exclusão responde 403.

  Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê o painel e o histórico, mas o "⋯" só tem "Ver viagem", e as APIs das ações respondem 403. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam as APIs das ações e do histórico, Então recebem 403, e nada muda. Dado `marcela.bastos@exemplo.com.br` (admin da empresa), Então exclui a 003 de D−1. Dado `equipe.movia@exemplo.com.br` na IML, Então exclui a 003 de D−1, e o histórico mostra "Equipe Movia".

**Isolamento**
- **CA-15** (empresas A e B) Dado as empresas A e B, criadas no teste, cada uma com uma viagem Programada em D e uma Concluída em D−1, e um `diretor` de B, Quando ele chama, com os ids das viagens de A, as rotas de cancelar, desfazer, marcar como não realizada, excluir e histórico, Então todas respondem 404. As viagens de A não mudam, e nem A nem B ganham entrada no histórico. Dado a consulta do histórico de uma viagem de B, Então só vêm entradas de B.

**Estados**
- **CA-16** (estados) Dado o painel de uma viagem:
  - com a resposta do histórico lenta, Então aparecem as linhas-esqueleto;
  - com o histórico falhando e o detalhe não, Então os dados aparecem e a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo";
  - numa viagem da massa sem alteração, Então aparece "Nenhuma alteração registrada.".

  Dado que a API de uma ação falha ou a conexão cai, Então o modal continua aberto com o que foi preenchido e mostra "Não foi possível salvar. Nada foi alterado. Tente de novo.". _(teste de componente)_

**Seed local**
- **CA-17** (mesmo dia) Dado o seed aplicado com D = 06/10/2026, a 053 cancelada e a 001 de D+1 excluída, Quando o backend reinicia com o mesmo D, Então nenhum dos seeds da RN-18 é reaplicado (o histórico do Flyway não ganha linha nova para eles), a 053 continua Cancelada, a 001 de D+1 continua excluída, e os históricos delas continuam lá.
- **CA-18** (dia novo) Dado o mesmo estado, Quando o backend sobe com D = 07/10/2026, Então os seeds da RN-18 são reaplicados:
  - a 053 (agora de 07/10) volta Programada;
  - a 001 do novo D+1 existe e não está excluída;
  - o histórico das viagens da massa da IML está vazio;
  - o histórico de outras entidades (ex.: um ônibus alterado no teste) e o de outra empresa continuam iguais;
  - as medições, ocorrências e contas continuam casando com as viagens (ex.: as 18 falhas da medição continuam com viagem).
- **CA-19** (massa nova) Dado o mesmo D, Quando o conteúdo de `R__viagens_ficticias.sql` muda (script regerado com outra massa), Então ele é reaplicado na subida seguinte, sem erro de nº repetido.

## Dados de teste
Seed local (`R__viagens_ficticias.sql`, gerado de `docs/design/dados-ficticios.json` por `scripts/gerar_seed_viagens.py`) e usuários de `R__usuarios_ficticios.sql`.

| Registro | Situação na massa | CAs |
|---|---|---|
| 053 de D (extra, Atlas Log, van 1016, Paulo Barbosa, 17:40–18:20) e 037 de D (18:05–18:30) | Programadas, conflito CF-3 da 015a | CA-1, CA-2, CA-3, CA-13, CA-14, CA-17, CA-18 |
| 015 de D (401, micro 1012, Thiago Santos, 07:05) | Programada | CA-4 |
| 010 de D | Em andamento | CA-12 |
| 007 de D (com os 2 trechos) | Concluída, atrasada | CA-12 |
| 007 de D−1 (302, 1009, Vinícius Lima) | Concluída, regular da 018c | CA-5 |
| 003 de D−1 (Pedra Alta) | Concluída | CA-7, CA-8, CA-14 |
| 001 de D+1 (202 "1º · ida", 04:15) | Programada | CA-6, CA-12, CA-13, CA-14, CA-17, CA-18 |
| V-20260908-010 (Pedra Alta, "Quebra do veículo sem reserva disponível a tempo") | Não realizada; falha da medição CT-2024-007 (em conferência) | CA-9 |
| 001 de D−7 (29/09, 202, Laticínios Vertente) | Concluída; medição CT-2025-002 "Enviada ao cliente" | CA-10 |
| 003 de D−7 (29/09, Pedra Alta) | Concluída; medição em conferência | CA-11 |
| `diretor.lessa@` (Sr. Lessa), `julio.ramos@` (tráfego), `patricia.moura@` (administrativo), `edson.pires@` (manutenção), `renata.duarte@` (cliente), `marcela.bastos@` (administrador), `equipe.movia@` (admin do sistema) | — | CA-14 |
| Empresas A e B e um motorista com acesso | criados no teste | CA-14, CA-15 |

Se algum registro não estiver no seed como descrito (ex.: a 001 ou a 003 de D−7), o dev escolhe outro com a mesma situação e o mesmo contrato e anota em "Notas do dev".

## Fora do escopo
- Nova viagem, editar a marcada, corrigir a que já aconteceu (horários reais, passageiros, ônibus e motorista que fizeram), duplicar e "Repetir": **018d**.
- Ações em lote (trocar motorista, cancelar várias), exportar Excel e PDF, visões salvas e ordenação por coluna.
- Gerar ou recalcular glosa, nova versão da medição e o histórico da medição: **026b**. O aviso da RN-15 não muda a medição.
- Avisar o motorista e o cliente por WhatsApp ao cancelar (prévia da mensagem) e "Enviar alterações" da Escala: **015b** ou demanda própria.
- Iniciar ou concluir viagem (status Em andamento e Concluída), que é do app do motorista (fase 2), e "Afastar após a chegada" (015b).
- Reabrir a viagem cancelada depois dos 10 segundos do "Desfazer", e "restaurar" a excluída.
- Mudanças na lista e no detalhe além do "⋯", dos botões, da faixa de excluída, do histórico e dos números de cancelada e não realizada.
- Limpar o histórico de outras entidades da massa na virada do dia (RN-20 é só para as viagens). As demandas "b" de cada módulo (015b, 023b, 024b, 026b) avaliam o mesmo problema para as suas tabelas.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Quem pode mexer nas viagens? Proposta (RN-16):
  - diretor, tráfego e admin da empresa cancelam, marcam como não realizada e excluem a marcada;
  - excluir a que já aconteceu fica só com diretor e admin;
  - o administrativo só vê.

  No cadastro de ônibus e de motoristas, só o admin altera (006, P-2). Viagem é operação do dia, e por isso a proposta inclui o diretor e o tráfego. — quem responde: Isabela. **Recomendação:** seguir a proposta. Trocar depois é só ajustar a tabela de perfis.
- [ ] **P-2** (bloqueante? não) Na virada do dia, o ambiente local "reinicia a demonstração": as viagens da massa voltam ao original e o histórico delas é apagado (RN-20). A alternativa é congelar as datas da massa no dia em que ela foi aplicada, com um comando manual para trazê-la para hoje. Nesse caso, a aba Hoje fica vazia a partir do dia seguinte, até o comando ser rodado. — quem responde: Isabela. **Recomendação:** reiniciar na virada do dia, que mantém a demonstração sempre em "hoje" sem passo manual.
- [ ] **P-3** (bloqueante? não) O aviso de "medição já enviada" vale a partir de "Enviada ao cliente" (também para aprovada, faturada e contestada), e não para rascunho e em conferência? — quem responde: Isabela. **Recomendação:** sim, porque em conferência a medição ainda está com a empresa.
- [ ] **P-4** (bloqueante? não, para a conversa com o diretor) Quando uma viagem é cancelada, o senhor costuma avisar o cliente e o motorista? Por onde? E quando uma viagem não sai, o cliente desconta do pagamento (glosa) sempre ou só às vezes? — quem responde: diretor do cliente-piloto.

## Notas do analista
- **Divisão.** O pedido inteiro (criar, editar, cancelar, não realizada e excluir) passa de 3 dias: o formulário de nova viagem com a checagem de disponibilidade já é uma demanda M sozinho. Esta 018b leva as ações de status, a exclusão, o histórico, o aviso de medição e o seed, que são a base. A 018d (criar, editar e corrigir) depende dela.
- **Tamanho estimado:** M (cerca de 3 dias). Se apertar, cortar nesta ordem, cada corte virando item da 018d ou do polimento:
  1. "Desfazer" do cancelamento (RN-5, CA-3);
  2. a faixa de excluída no painel (RN-10): o link da medição para a excluída mostra "Viagem excluída" com o motivo, sem o restante;
  3. os números de cancelada e não realizada no cartão do Início (RN-17), que ficam só na aba Hoje.
- **Exclusão sem apagar a linha.** A RN-10 pede que a viagem excluída continue gravada. Há chaves estrangeiras de `medicao_falha` e `ocorrencia` para `viagem`, e a falha da medição precisa continuar abrindo a viagem. Como gravar a marca de excluída é escolha do dev, desde que todas as consultas públicas (`doDia`, `doPeriodo`) a deixem de fora e o `buscar` a devolva com a marca.
- **Módulos sem ciclo.** O aviso de medição (RN-15) precisa saber o status da medição do contrato no mês, mas `medicoes` já depende de `viagens` (026). O dev resolve sem ciclo (por exemplo, uma interface no módulo `viagens` que o módulo `medicoes` implementa) e registra a escolha.
- **Auditoria fora do Hibernate.** O módulo `viagens` grava com `JdbcClient`, e o ADR-019 avisa que mudanças fora da JPA não são auditadas sozinhas. Existe o `RegistroDeHistorico` (registro explícito, na transação de quem chama), que atende à RN-11.
- **Seed (RN-18 a RN-20).** A troca vale para os 7 seeds com datas relativas, e não só para o das viagens, porque eles se referem uns aos outros (falhas da medição, ocorrências da 007, ausências de hoje). Se só o seed das viagens deixasse de andar, os outros apontariam para datas erradas no dia seguinte.
- **Ligação com outras demandas:**
  - 018a: o "Histórico de alterações · Em breve" do painel sai, e a lista ganha o "⋯";
  - 015a: os conflitos e os livres já ignoram a cancelada; esta demanda só cobre com teste (CA-1);
  - 026: a falha que aponta para uma excluída continua na medição gravada (CA-9). A 026b decide o que fazer com isso ao recalcular;
  - 029: usa `doPeriodo`, então a excluída sai sozinha dos relatórios;
  - `docs/polimento.md`: o item "Viagens — Menu ⋯ por linha (018b)" sai da tabela "Depende de outra demanda" quando esta demanda entrar.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V35** (`V35__viagem_exclusao.sql`; a V34 é da 008): `viagem` ganha `excluida_em`, `excluida_por` e `motivo_exclusao` (exclusão sem apagar a linha, RN-10), com um índice parcial das não excluídas. Reversível pelo comentário no fim.
- **Caminho de gravação, API pública do módulo `viagens`** (`GravacaoDeViagens`): cancelar, desfazer o cancelamento, marcar como não realizada e excluir, cada um com a linha travada (`for update`), a situação conferida no servidor (RN-1, RN-2, RN-14), o perfil (RN-16), o motivo e o aviso de medição (RN-15), e o histórico explícito pelo `RegistroDeHistorico` na mesma transação (RN-11). O bloco reaproveitável é o `GravadorDeViagens` interno (campos que mudam → antes/depois → histórico), para a 015b e a 018d.
- **`RegistroDeHistorico`** ganha a sobrecarga com o motivo (a coluna `historico.motivo` já existe).
- **Consultas:** `doDia`, `doPeriodo` e as abas deixam a excluída de fora; `buscar` a devolve com a marca (`Viagem.exclusao`). Rotas novas em `ViagensController`: `POST /{id}/cancelar`, `/desfazer-cancelamento`, `/nao-realizada`, `/excluir`, `GET /{id}/historico` e `GET /{id}/aviso-de-medicao`.
- **Aviso de medição sem ciclo:** interface `MedicoesDasViagens` no módulo `viagens`, implementada por `medicoes` (que já depende de `viagens`); `viagens` a recebe como opcional.
- **Início:** "N cancelada(s)" e "N não realizada(s)" só com N > 0; a cancelada sai da linha do tempo.
- **Seed (RN-18 a RN-20):** placeholder `${diaDaMassa}` (o próprio D) no lugar do `${flyway:timestamp}` e do `current_setting('movia.dia_da_massa')` nos 7 seeds e nos scripts que os geram; o valor vem de um `FlywayConfigurationCustomizer` (hoje em São Paulo, ou o `spring.flyway.placeholders.diaDaMassa` dos testes). O seed das viagens desfaz a exclusão e apaga o histórico das viagens da massa da IML.
- **Front:** menu "⋯" por linha, botões no painel, modais (cancelar, não realizada, excluir em 1 ou 2 passos, com "Estou ciente"), aviso com "Desfazer", faixa de excluída e "Histórico de alterações" no painel; indicadores da aba Hoje com cancelada e não realizada.
- **Riscos:** os 7 seeds são tocados (conflito provável com a 024b no seed da manutenção, só no cabeçalho e no D); o `AvisosService` ganha ação com função (Desfazer); testes com banco dependem do Docker (CI).
## Notas do dev
Branch: `demanda/018b-viagens-cancelar-nao-realizada-excluir-e-historico`. Migração: V35.

**Como testar manualmente** (perfil local, `diretor.lessa@exemplo.com.br`):
1. Viagens › Hoje › "⋯" da 053 › Cancelar viagem › "Cliente cancelou". A linha fica "Cancelada", os indicadores ganham "1 cancelada", o aviso tem "Desfazer" por 10 segundos. Abra a Escala (o CF-3 some) e o Início ("1 cancelada", 52 barras). Volte e use "Desfazer".
2. "⋯" da 015 › Marcar como não realizada, com "Motorista faltou sem aviso". Abra a 007 de ontem (Já aconteceram) e marque como não realizada: o modal avisa dos dados reais, e o histórico guarda os valores anteriores.
3. Já aconteceram › 003 de ontem › Excluir: passo 1 (motivo e o atalho "Marcar como não realizada"), passo 2 ("Excluir de vez"). Marcadas › 001 de amanhã › Excluir (criada por engano). Abra `/viagens/<id>` da excluída: faixa "Excluída por…", sem ações, com o histórico.
4. 001 de 29/09 (Vertente): o aviso de medição enviada e o "Estou ciente". 003 de 29/09 (Pedra Alta): sem aviso.
5. Reinicie o backend no mesmo dia: nada volta. No dia seguinte, a demonstração recomeça.
6. Entre como `julio.ramos@` (sem "Excluir" na 003 de ontem) e `patricia.moura@` (só "Ver viagem").

**CAs e testes:**
- CA-1, CA-3: `AcoesNasViagensComOSeedTest.ca1_ca3_…` (lista, histórico, Escala sem CF-3, Início com "38 programadas", "1 cancelada" e 52 barras; desfazer); tela em `viagens-018b.spec.ts` (CA-1, e CA-3 com o aviso que some em 10 s); ponta a ponta em `e2e/viagens.spec.ts` (018b CA-1 e CA-3).
- CA-2: `AcoesNasViagensComOSeedTest.ca2_…` (422 sem motivo, nada gravado), `SituacaoDaViagemTest.ca2_…`, `viagens-018b.spec.ts` (CA-2).
- CA-4: `AcoesNasViagensComOSeedTest.ca4_…`, `viagens-018b.spec.ts` (CA-4).
- CA-5: `AcoesNasViagensComOSeedTest.ca5_…`, `GravacaoDeViagensApiTest.rn6_rn10_…`, `viagens-018b.spec.ts` (CA-5).
- CA-6: `AcoesNasViagensComOSeedTest.ca6_…`, `viagens-018b.spec.ts` (CA-6 e a faixa no painel).
- CA-7, CA-8: `AcoesNasViagensComOSeedTest.ca7_ca8_…`, `viagens-018b.spec.ts` (CA-7 e CA-8).
- CA-9: `AcoesNasViagensComOSeedTest.ca9_…` (11 falhas, o mesmo total, a faixa pelo link).
- CA-10, CA-11: `AcoesNasViagensComOSeedTest.ca10_…` e `ca11_…`, `viagens-018b.spec.ts` (CA-10 e CA-11).
- CA-12: `AcoesNasViagensComOSeedTest.ca12_…`, `SituacaoDaViagemTest`, `viagens-018b.spec.ts` (CA-12 e RN-2).
- CA-13: `AcoesNasViagensComOSeedTest.ca13_…`, `viagens-018b.spec.ts` (CA-13 e CA-16, a mensagem no modal).
- CA-14: `AcoesNasViagensComOSeedTest.ca14_…` (tráfego, administrativo, manutenção e cliente, admin da empresa, Equipe Movia), `GravacaoDeViagensApiTest.ca14_…` (motorista criado no teste), `viagens-018b.spec.ts` (menus por perfil).
- CA-15: `GravacaoDeViagensApiTest.ca15_…` (404 em todas as rotas, nada muda, histórico só de B).
- CA-16: `viagens-018b.spec.ts` (esqueleto, erro com "Tentar de novo", vazio; falha da API com o modal aberto), `AcoesNasViagensComOSeedTest.ca16_…`.
- CA-17, CA-18, CA-19: `SeedDoDiaTest` (o Flyway roda como na subida, com o papel dono e o RLS ligado).

**Decisões** (registradas na ADR-030):
- Caminho de gravação público `GravacaoDeViagens`, com `alterar(id, operacao, decidir)` para a 015b e a 018d; o histórico vai pelo `RegistroDeHistorico`, que ganhou a sobrecarga com o motivo.
- Exclusão com as colunas `excluida_em`, `excluida_por` e `motivo_exclusao`; a faixa do painel vem delas.
- `MedicoesDasViagens` no módulo `viagens`, implementada por `medicoes`: sem ciclo.
- Seed: placeholder `${diaDaMassa}` (o próprio D) nos 7 seeds e nos scripts que os geram; nos testes, `spring.flyway.placeholders.diaDaMassa` (antes `movia.dia_da_massa`). O seed das viagens desfaz a exclusão e apaga o histórico das viagens da massa da IML ao ser reaplicado.
- Perfis (P-1): segui a proposta da RN-16. Aviso de medição (P-3): enviada, aprovada, faturada e contestada. Virada do dia (P-2): a demonstração recomeça.
- [HIPÓTESE] Avisos de rodapé sem texto na demanda: "Viagem 015 marcada como não realizada." e, na marcada, "Viagem 001 de 07/10/2026 excluída." (o mesmo da RN-9). "Voltar" no passo 2 da exclusão volta ao passo 1, com o motivo escolhido.
- O `AvisosService` aceita uma ação que executa algo (o "Desfazer"), além da rota.
- Testes da 018a ajustados: o painel agora pede o histórico, a linha ganhou o "⋯" e "Histórico de alterações" saiu do "Em breve".
- Testes de outras demandas ajustados ao placeholder: `SeedLocalTest` (informa o `diaDaMassa` ao Flyway) e `AcoesNaOsComOSeedTest` da 024b (troca o placeholder ao reaplicar o seed da manutenção). Com a 024b na main (V36), a V35 continua livre para esta demanda.

**Débitos técnicos:**
- A lista de ocorrências (023) lê `movia.viagem` com SQL direto e continua mostrando o nº da viagem excluída.
- O "Desfazer" não mostra confirmação própria; se falhar, aparece um aviso de erro.
- Os testes com banco rodaram só no CI (Docker fora do ar na máquina).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
