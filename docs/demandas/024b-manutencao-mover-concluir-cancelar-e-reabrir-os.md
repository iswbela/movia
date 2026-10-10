---
id: 024b
titulo: Mover a OS entre os status, concluir com custos e km, cancelar e reabrir como retrabalho
status: em_revisao
prioridade: MVP
depende_de: [003, 024]
telas: ["PROMPT-DESIGN A8 Manutenção (kanban, transições permitidas, mensagens de bloqueio, detalhe da OS, plano preventivo)", "PROMPT-DESIGN §10, fluxo 5 (Manutenção)", "Mapa.html: Manutenção (não acessível nesta sessão; conferir no PR, polimento.md linha 11)"]
perfis: [administrador, diretor, manutencao, administrativo, trafego]
criada_em: 2026-10-10
---

# 024b — Mover a OS entre os status, concluir com custos e km, cancelar e reabrir como retrabalho

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 024 mostra as 9 OS da massa num kanban, o detalhe de cada uma e o plano preventivo, mas **ninguém consegue mexer em nada**: o 1015 continua "Na oficina" depois que a revisão de freios terminou, o plano continua "vencida há 150 km" e a Home continua "15 de 18 aptos". Hoje o diretor resolve isso de cabeça ou no papel (contexto.md: "cuida de tudo sozinho"; HANDOFF §2).

Esta demanda entrega as **ações sobre a OS que já existe** (fluxo 5 do PROMPT-DESIGN §10):
- mover a OS entre os status, arrastando no kanban ou pelos botões do detalhe, com o bloqueio das transições inválidas (HANDOFF §6, regra 8; massa `transicoes_os`);
- concluir exigindo custo de peças, mão de obra e km (massa `regras_os.concluir_exige`), o que tira o ônibus da oficina e recalcula o plano preventivo (HANDOFF §6, regra 9);
- cancelar com motivo e reabrir marcando **retrabalho**;
- o histórico da OS (HANDOFF §6, regra 13: OS registra quem, quando e antes → depois).

**Divisão.** O pedido original ("abrir OS, mover entre status e concluir com custos e km") passa de 3 dias. **Abrir uma OS nova** (botão "Nova OS", "Gerar OS" pelo plano) e **editar os dados de uma OS** ficam na **024c** (`024c-manutencao-abrir-e-editar-os.md`). Esta 024b trabalha só com as OS que já existem (as 9 do seed, ou as criadas pela 024c depois).

## Objetivo
Quem cuida da manutenção move a OS no kanban até "Concluída", informando custos e km, e o sistema tira o ônibus da oficina, atualiza a Home e recalcula o próximo km da preventiva; um conserto que voltou é reaberto como retrabalho, e tudo fica no histórico da OS.

## Histórias
- Como manutenção (Edson Pires), quero arrastar a OS para "Em execução" quando começo o serviço, para todos saberem que o ônibus está parado comigo.
- Como manutenção, quero concluir a OS com o custo de peças, de mão de obra e o km do ônibus, para o ônibus voltar à frota e a próxima preventiva ser calculada a partir do serviço feito.
- Como diretor, quero que o sistema impeça concluir uma OS que nem começou, ou sem os custos, para os números de custo e de disponibilidade serem confiáveis.
- Como diretor, quero reabrir um conserto que voltou com defeito e ver o selo "RETRABALHO", para saber quais serviços estão sendo refeitos.
- Como diretor, quero ver no detalhe da OS quem mudou o status, quando e por quê.

## Regras de negócio

**Transições**
- **RN-1** **Transições permitidas**, e só elas:

  | De | Para |
  |---|---|
  | Aberta | Em diagnóstico · Em execução · Cancelada |
  | Em diagnóstico | Aguardando peça · Em execução · Cancelada |
  | Aguardando peça | Em execução · Cancelada |
  | Em execução | Aguardando peça · Concluída |
  | Concluída | Em diagnóstico (reabrir, RN-12) |
  | Cancelada | nenhuma |

  A API valida a transição pelo status gravado, não pelo que a tela mandou. _(fonte: HANDOFF §6, regra 8; massa `transicoes_os`; PROMPT-DESIGN A8)_
- **RN-2** **Arrastar no kanban:** o cartão pode ser arrastado para qualquer coluna. Ao soltar:
  - **transição permitida, sem dados a pedir** (ex.: Aberta → Em diagnóstico): a OS muda na hora, o cartão fica na coluna nova, as contagens das colunas e o "N OS abertas" se atualizam, e aparece o aviso "OS-0240 movida para Em diagnóstico.";
  - **transição permitida que pede dados** (Concluída, Cancelada, reabrir): abre o modal da RN-7, RN-10 ou RN-12; se o usuário fechar o modal, o cartão volta ao lugar e nada muda;
  - **transição não permitida:** o cartão **volta ao lugar** e aparece a mensagem da RN-3; nada é enviado à API.

  Durante a gravação, o cartão fica esmaecido e não pode ser arrastado de novo. _(fonte: PROMPT-DESIGN A8 "validar ao arrastar"; fluxo 5)_
- **RN-3** **Mensagens de transição não permitida** (aviso no alto do kanban, tom de erro, some em 10 segundos ou no "×"):

  | Caso | Mensagem |
  |---|---|
  | Para Concluída, vindo de Aberta, Em diagnóstico ou Aguardando peça | "Antes de concluir, a OS precisa passar por Em execução." |
  | Para Aberta, vindo de qualquer status | "Uma OS não volta para Aberta." |
  | Concluída para qualquer coluna que não seja Em diagnóstico | "Para reabrir, mova a OS para Em diagnóstico." |
  | Cancelada para qualquer coluna (com "Mostrar canceladas") | "OS cancelada não muda de status." |
  | Em execução para Cancelada | "OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua." |
  | Qualquer outro caso | "De <status de origem>, a OS só pode ir para <lista da RN-1, separada por vírgula e "ou">." (ex.: "De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.") |

  A API responde a mesma mensagem com 409 em `ProblemDetail` pt-BR. _(fonte: primeira linha: massa `regras_os.mensagem_transicao_invalida`; demais: PROMPT-DESIGN A8 "ou o equivalente para cada caso", textos [HIPÓTESE])_
- **RN-4** **Botões no detalhe da OS** (painel lateral da 024), para quem pode mover (RN-15): uma seção "Mudar status" com um botão para cada transição permitida a partir do status atual, e só elas (ex.: OS em diagnóstico: "Aguardando peça", "Em execução", "Cancelar OS"; OS concluída: "Reabrir"). OS cancelada não tem a seção. Os botões fazem o mesmo que arrastar (RN-2), e são o caminho pelo teclado e no celular. _(fonte: [HIPÓTESE], acessibilidade e celular; o kanban não é usável no toque)_
- **RN-5** **Status mudou enquanto a tela estava aberta:** a requisição leva o status que a tela conhece. Se o gravado for outro (outra pessoa moveu), a API recusa com 409 "Esta OS mudou de status enquanto você olhava (agora: Em execução). O quadro foi atualizado." e a tela recarrega o kanban. Nada é gravado. _(fonte: [HIPÓTESE], mesmo padrão da edição simultânea da 006/013b)_
- **RN-6** **Efeitos de cada transição**, todos calculados na leitura pela regra "Na oficina" da 024 (RN-3), sem nada gravado no ônibus:
  - OS que passa a **Em execução** deixa o ônibus "Na oficina", mesmo sem "impede rodar" (ex.: OS-0240 do 1005);
  - OS com "impede rodar" continua prendendo o ônibus em qualquer status aberto;
  - OS **concluída** ou **cancelada** deixa de prender o ônibus.

  Com isso, mudam sozinhos: o chip e o quadro da ficha do ônibus (024), o cartão Frota da Home (019a/024: "N de 18 aptos" e "N na oficina"), o conflito "Na oficina" da Escala (015a, `escala/internal/NaOficina`) e o "parado há" do cartão. Nada disso é reimplementado aqui. _(fonte: 024 RN-3; massa `regras_os.veiculo_indisponivel_quando`; PROMPT-DESIGN fluxo 5 "o 1015 volta a Disponível (frota: 16 de 18 aptos)")_

**Concluir**
- **RN-7** **Modal "Concluir a OS-0238"**, aberto ao arrastar para Concluída (de Em execução) ou pelo botão "Concluir":
  - Custo de peças (R$, obrigatório), pré-preenchido com o valor já gravado na OS, se houver (OS-0238: R$ 1.840,00);
  - Custo de mão de obra (R$, obrigatório), pré-preenchido do mesmo jeito;
  - Km do ônibus na conclusão (obrigatório, **nunca pré-preenchido**), com a dica "Km atual no sistema: 333.629 km." (ou "Sem km atual no sistema." se o ônibus não tiver);
  - Observação (opcional, até 500 caracteres; vai para o campo `observacao` da OS, que a 024 já mostra);
  - para OS **preventiva**, a lista "Itens do plano que serão atualizados" (RN-9), só para leitura; sem itens ligados, "Esta OS não está ligada a nenhum item do plano preventivo.";
  - botões "Cancelar" e "Concluir OS".

  Valores em reais com vírgula e ponto de milhar ao digitar ("1.840,00"); km com ponto de milhar ("333.629"). _(fonte: massa `regras_os.concluir_exige`; PROMPT-DESIGN A8 e fluxo 5; campos do modal: [HIPÓTESE])_
- **RN-8** **Validações da conclusão** (na tela e de novo na API, que responde 422 em `ProblemDetail` pt-BR com o erro de cada campo):
  - qualquer um dos três obrigatórios vazio: a mensagem geral **"Para concluir, informe custo de peças, mão de obra e o km do veículo."** no alto do modal, e o campo vazio marcado; nada é enviado;
  - custo negativo ou acima de R$ 999.999,99: "Informe um valor entre R$ 0,00 e R$ 999.999,99". **R$ 0,00 é aceito** (ex.: garantia, mão de obra da própria oficina) [HIPÓTESE];
  - km negativo, não inteiro ou acima de 9.999.999: "Km entre 0 e 9.999.999" (mesmo limite do cadastro do ônibus, 006);
  - km **menor que o km atual** do ônibus: "O km não pode ser menor que o km atual do ônibus (333.629 km)." [HIPÓTESE: o odômetro não volta; correção de km errado é pelo cadastro do ônibus, 006].
  - a OS não está Em execução: 409 com a mensagem da RN-3.

  _(fonte: mensagem geral: massa `regras_os.mensagem_campos_faltando`; demais: [HIPÓTESE])_
- **RN-9** **Ao concluir**, numa transação só (ou grava tudo, ou nada):
  1. a OS fica Concluída, com conclusão = agora, custo de peças, mão de obra, km na conclusão e a observação, se houver;
  2. se o km informado é **maior** que o km atual do ônibus, o km atual do ônibus passa a ser o informado, com entrada no histórico do ônibus (006) "Km atual: 333.629 → 333.700", motivo "Conclusão da OS-0238" [HIPÓTESE: o km vem "do abastecimento ou da atualização manual" (HANDOFF §6, regra 9), e a conclusão da OS é uma atualização manual];
  3. para OS **preventiva**, cada item do plano ligado à OS passa a ter **último km = km informado** (se o item tem intervalo em km) e **última data = dia da conclusão** (se o item tem intervalo em dias). Próximo, faltam e situação continuam calculados na leitura (024, RN-2), então o plano, a coluna "Próxima preventiva" da lista de ônibus e a aba Manutenção da ficha mostram o novo valor na hora. OS **corretiva** não mexe no plano.

  Aviso: "OS-0238 concluída. O 1015 voltou para a frota." quando a OS prendia o ônibus e nenhuma outra o prende; senão "OS-0238 concluída.". Quando atualizou o plano, a frase "Próxima revisão de freios em 363.629 km." (um item) ou "2 itens do plano preventivo atualizados." (mais de um) é acrescentada. _(fonte: HANDOFF §6, regra 9; PROMPT-DESIGN fluxo 5 "o plano preventivo recalcula o próximo km"; textos e item 2: [HIPÓTESE])_
- **RN-10** **Ligação entre OS e itens do plano:** uma OS preventiva pode estar ligada a um ou mais itens do plano **do mesmo ônibus**. Nesta demanda, a ligação só vem do seed (RN-18); criar e mudar a ligação é da 024c. _(fonte: [HIPÓTESE]; a 024 guarda a origem só como texto, RN-5 da 024)_

**Cancelar**
- **RN-11** **Modal "Cancelar a OS-0240?"**, aberto ao arrastar para a coluna Cancelada (com "Mostrar canceladas") ou pelo botão "Cancelar OS", só de Aberta, Em diagnóstico ou Aguardando peça:
  - texto "A OS sai do quadro e fica em “Mostrar canceladas”, com o motivo. OS não é apagada.";
  - motivo obrigatório, texto livre de 3 a 300 caracteres, com o exemplo "Ex.: duplicada, feita junto com a OS-0228.";
  - botões "Voltar" e "Cancelar OS".

  Ao confirmar: status Cancelada, motivo gravado em `motivo_cancelamento` (a 024 já o mostra no detalhe), aviso "OS-0240 cancelada.". Sem motivo, ou só com espaços: 422 "Informe o motivo." pelo mecanismo da 003 (`Auditoria.exigirMotivo`). _(fonte: PROMPT-DESIGN §4.6 "só canceladas com motivo"; massa OS-0230 `motivo_cancelamento`; ADR-010; limites: [HIPÓTESE])_

**Reabrir**
- **RN-12** **Modal "Reabrir a OS-0235 como retrabalho?"**, aberto ao arrastar de Concluída para Em diagnóstico ou pelo botão "Reabrir":
  - texto "O serviço volta para Em diagnóstico e a OS fica marcada como RETRABALHO. Os custos já informados ficam guardados.";
  - motivo obrigatório, texto livre de 3 a 300 caracteres, com o exemplo "Ex.: freio voltou a chiar 2 dias depois.";
  - botões "Voltar" e "Reabrir".

  Ao confirmar: status Em diagnóstico, **retrabalho = sim** (fica sim para sempre, mesmo depois de concluir de novo), a data de conclusão é apagada (a OS deixa de estar concluída) e a data da reabertura é gravada; custos e km da conclusão anterior ficam na OS e pré-preenchem os custos na próxima conclusão (RN-7); o plano preventivo **não volta** ao valor anterior [HIPÓTESE: o serviço foi feito; a próxima conclusão atualiza de novo]. O cartão ganha o selo "RETRABALHO" (024). Aviso "OS-0235 reaberta como retrabalho.". Sem motivo: 422 "Informe o motivo.". _(fonte: HANDOFF §6, regra 8 "reabrir marca retrabalho"; PROMPT-DESIGN A8 "Uma OS reaberta volta para Em diagnóstico com o selo RETRABALHO"; motivo e demais efeitos: [HIPÓTESE])_
- **RN-13** **"Parado há" de OS reaberta** conta da reabertura, e não da abertura original (senão o OS-0235, aberta em 03/10, mostraria dias parada sem estar). _(fonte: [HIPÓTESE], ajuste da 024 RN-4)_

**Detalhe da OS (mudanças sobre a 024)**
- **RN-14** O painel ganha:
  - **Custos:** "Peças R$ 1.840,00 · Mão de obra — · Total R$ 1.840,00" (traço quando não informado; sem nenhum, a linha "Custos ainda não informados."); "Km na conclusão: 333.629 km" quando houver (as OS concluídas do seed não têm: "—");
  - **Itens do plano** (só preventiva): os itens ligados, com o mesmo texto da aba Plano ("Revisão de freios · vencida há 150 km");
  - **Reaberta em** dd/mm/aaaa HH:MM, quando houver;
  - a seção **"Mudar status"** (RN-4);
  - a seção **"Histórico"** (RN-16).

  _(fonte: PROMPT-DESIGN A8 "Detalhe da OS: … peças, custos, … histórico"; disposição: [HIPÓTESE], o `Mapa.html` vale sobre esta lista)_

**Permissões**
- **RN-15** Quem faz o quê:

  | Ação | administrador | diretor | manutencao | administrativo | trafego |
  |---|---|---|---|---|---|
  | Ver kanban, detalhe, plano e histórico (024) | sim | sim | sim | sim | sim |
  | Mover, concluir, cancelar e reabrir | sim | sim | sim | não | não |

  - Para quem só vê: os cartões **não arrastam** (sem cursor de arrastar), e o detalhe não tem a seção "Mudar status". Pela API, 403 em `ProblemDetail` pt-BR, e nada muda.
  - `motorista` e `cliente` continuam sem acesso (024, CA-6).
  - O admin do sistema (007) herda as permissões do `administrador`.

  _(fonte: PROMPT-DESIGN §3: administrativo vê "tudo, menos edição de escala e de OS"; tráfego vê "frota (leitura)"; manutenção cuida de "OS, plano preventivo"; diretor "faz tudo", HANDOFF §2. Diretor e administrador com escrita: [HIPÓTESE], não bloqueante, P-1)_

**Auditoria**
- **RN-16** **Histórico da OS** (003): cada ação grava uma entrada com autor da sessão, instante, antes → depois e motivo, quando houver. No detalhe, do mais recente para o mais antigo, cada entrada com "<autor> · dd/mm/aaaa, HH:mm" e:

  | Ação | Texto |
  |---|---|
  | Mover | "Status: Aberta → Em diagnóstico" |
  | Concluir | "Status: Em execução → Concluída", "Peças: R$ 1.840,00 → R$ 1.840,00" só se mudou, "Mão de obra: — → R$ 600,00", "Km na conclusão: — → 333.629 km" |
  | Cancelar | "Status: Aberta → Cancelada", "Motivo: duplicada, feita junto com a OS-0228." |
  | Reabrir | "Status: Concluída → Em diagnóstico", "Retrabalho: não → sim", "Motivo: …" |

  OS sem nenhuma entrada (as 9 do seed): "Nenhuma mudança registrada no sistema.". Carregando: linhas-esqueleto. Erro: "Não foi possível carregar o histórico." com "Tentar de novo", sem derrubar o resto do painel. A rota do histórico segue as permissões de leitura da RN-15 e responde 404 para OS de outra empresa. _(fonte: HANDOFF §6, regra 13; 003 RN-2, RN-3 e RN-11; textos: [HIPÓTESE], no padrão da 006/013b)_
- **RN-17** A atualização do **item do plano** (RN-9, item 3) e do **km do ônibus** (RN-9, item 2) também vão para o histórico, com o motivo "Conclusão da OS-0238" ("Último km: 303.479 → 333.629"; nos itens com intervalo em dias, também "Última data: <antes> → <hoje>"). O histórico do item do plano fica gravado, sem tela nesta demanda; o do ônibus aparece no histórico da ficha (006). _(fonte: HANDOFF §5 "nada se perde"; [HIPÓTESE] para o item do plano, que a regra 13 não lista)_

**Seed e formatos**
- **RN-18** O seed da 024 (`scripts/gerar_seed_manutencao.py`) passa a gravar, da massa:
  - `custo_pecas` e `custo_mao_obra` das OS (OS-0238: peças R$ 1.840,00; OS-0236: peças R$ 1.290,00; OS-0235, OS-0233 e OS-0231 com os dois);
  - a ligação OS ↔ item do plano [HIPÓTESE, a massa só tem a origem em texto]: OS-0238 → 1015 "Revisão de freios" e 1015 "Lubrificação geral" (a descrição é "Revisão de freios + lubrificação geral"); OS-0240 → 1005 "Troca de óleo do motor e filtros"; OS-0230 → 1012 "Lubrificação geral".

  As OS concluídas do seed ficam sem km na conclusão (a massa não tem). Rodar o script de novo gera o mesmo arquivo, e o JSON não muda. _(fonte: massa `ordens_servico`)_
- **RN-19** Formatos pt-BR: R$ 1.234,56; km com ponto de milhar; dd/mm/aaaa HH:MM; fuso `America/Sao_Paulo`. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
"Hoje" é o dia em que o seed rodou, com o relógio às 06:40 (como na 024). Usuários do seed da IML. Cada CA parte do seed sem alterações.

**Transições**
- **CA-1** (arrastar, transição inválida; fluxo 5) Dado `edson.pires@exemplo.com.br` (manutenção) no kanban, Quando arrasta a OS-0240 de Aberta para Concluída, Então o cartão volta para Aberta, aparece "Antes de concluir, a OS precisa passar por Em execução.", nenhuma requisição é enviada e as contagens continuam 2 · 1 · 1 · 1 · 3. Dado uma chamada direta à API levando a OS-0240 para Concluída, Então recebe 409 com a mesma mensagem, e nada muda.
- **CA-2** (outras mensagens) Dado o kanban, Quando o Edson arrasta: a OS-0236 de Aguardando peça para Em diagnóstico; a OS-0241 de Em diagnóstico para Aberta; a OS-0233 de Concluída para Em execução; e, com "Mostrar canceladas", a OS-0230 para Aberta, Então vê, nessa ordem: "De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.", "Uma OS não volta para Aberta.", "Para reabrir, mova a OS para Em diagnóstico." e "OS cancelada não muda de status.", e nenhum cartão muda de coluna. Pela API, todas as 30 combinações (6 status × 5 destinos) respondem conforme a RN-1: as permitidas mudam o status (cada uma num teste com o seed limpo), e as demais respondem 409 com a mensagem da RN-3 _(teste de unidade da regra + um teste de API por mensagem)_.
- **CA-3** (mover e o ônibus entra na oficina) Dado o kanban, Quando o Edson arrasta a OS-0240 (1005, sem "impede rodar") de Aberta para Em execução, Então:
  - o cartão fica em Em execução, as contagens passam a 1 · 1 · 1 · 2 · 3, "5 OS abertas" continua, e aparece "OS-0240 movida para Em execução.";
  - o cartão ganha "parado há 0 h";
  - a ficha do 1005 mostra o chip "Na oficina" pela OS-0240;
  - a Home do diretor mostra "14 de 18 aptos" e "3 na oficina".
- **CA-4** (botões do detalhe) Dado o detalhe da OS-0241 (em diagnóstico), Então a seção "Mudar status" tem só "Aguardando peça", "Em execução" e "Cancelar OS". Quando o Edson clica em "Aguardando peça", Então a OS vai para Aguardando peça, o 1009 continua "Na oficina" (impede rodar) e o kanban, ao fechar o painel, mostra a OS-0241 em Aguardando peça. Dado o detalhe da OS-0230 (cancelada), Então não há a seção "Mudar status".
- **CA-5** (status mudou por outra pessoa) Dado o diretor e o Edson com o kanban aberto, Quando o diretor move a OS-0241 para Em execução e, depois, o Edson arrasta a mesma OS (que ele ainda vê em Em diagnóstico) para Aguardando peça, Então o Edson recebe "Esta OS mudou de status enquanto você olhava (agora: Em execução). O quadro foi atualizado.", o kanban dele recarrega com a OS-0241 em Em execução, e o histórico tem só a mudança do diretor.

**Concluir (fluxo 5)**
- **CA-6** (concluir sem custos) Dado o kanban, Quando o Edson arrasta a OS-0238 (1015, em execução) para Concluída, Então abre o modal "Concluir a OS-0238" com Peças "1.840,00", Mão de obra vazia, Km vazio com a dica "Km atual no sistema: 333.629 km.", e "Itens do plano que serão atualizados" com "Revisão de freios" e "Lubrificação geral". Quando clica em "Concluir OS" assim, Então aparece "Para concluir, informe custo de peças, mão de obra e o km do veículo.", Mão de obra e Km ficam marcados e nenhuma requisição é enviada. Quando fecha o modal com "Cancelar", Então o cartão volta para Em execução e nada muda. Dado uma chamada direta à API de conclusão sem mão de obra, Então 422 com a mesma mensagem, e nada muda.
- **CA-7** (concluir e o ônibus volta) Dado o modal do CA-6, Quando o Edson informa Mão de obra "600,00" e Km "333.629" e clica em "Concluir OS", Então:
  - aparece "OS-0238 concluída. O 1015 voltou para a frota. 2 itens do plano preventivo atualizados.";
  - o cartão está em Concluída (contagens 2 · 1 · 1 · 0 · 4) e "4 OS abertas";
  - o detalhe mostra "Peças R$ 1.840,00 · Mão de obra R$ 600,00 · Total R$ 2.440,00", "Km na conclusão: 333.629 km" e a conclusão de hoje às 06:40;
  - a ficha do 1015 mostra o chip "Na frota" e o texto neutro da 024;
  - a Home do diretor mostra "16 de 18 aptos" e "1 na oficina".
- **CA-8** (plano recalculado) Dado a conclusão do CA-7, Quando o Edson abre a aba Plano preventivo, Então o 1015 "Revisão de freios" mostra último 333.629 km, próximo 363.629 km, "faltam 30.000 km", em dia; o 1015 "Lubrificação geral" mostra próximo 343.629 km, "faltam 10.000 km"; e a tabela tem 1 vencida (1003 alinhamento), 1 próxima (1005 óleo) e 86 em dia. O filtro "Vencida" deixa 1 linha.
- **CA-9** (km maior atualiza o ônibus) Dado o modal do CA-6 com Mão de obra "600,00", Quando o Edson informa Km "333.700" e conclui, Então a ficha do 1015 mostra km atual 333.700 km, o histórico do ônibus ganha "Km atual: 333.629 → 333.700" com o motivo "Conclusão da OS-0238", e o plano mostra "Revisão de freios" com próximo 363.700 km e "faltam 30.000 km".
- **CA-10** (validações do km e dos valores) Dado o modal do CA-6 com Mão de obra "600,00", Quando o Edson informa Km "333.000", Então vê "O km não pode ser menor que o km atual do ônibus (333.629 km)." e nada é gravado. Com Peças "-1,00", Então "Informe um valor entre R$ 0,00 e R$ 999.999,99". Com Mão de obra "0,00" e Km "333.629", Então conclui normalmente. As mesmas recusas valem pela API (422, erro por campo).
- **CA-11** (conclusão é tudo ou nada) Dado um teste em que a gravação do item do plano falha depois de gravar a OS, Quando a conclusão da OS-0238 é pedida, Então a OS continua Em execução, o km do 1015 e o plano não mudam, e o histórico não ganha entrada.
- **CA-12** (corretiva não mexe no plano) Dado a OS-0241 (1009, corretiva) levada para Em execução, Quando o Edson conclui com Peças "350,00", Mão de obra "200,00" e Km igual ao km atual do 1009, Então o modal não tinha a lista de itens, o aviso é "OS-0241 concluída. O 1009 voltou para a frota.", e nenhum item do plano do 1009 muda.

**Cancelar e reabrir**
- **CA-13** (cancelar) Dado o detalhe da OS-0239 (1017, aberta), Quando o Edson clica em "Cancelar OS", Então abre o modal da RN-11 com "Cancelar OS" desabilitado até haver motivo. Quando escreve "Cliente trocou o ônibus da linha, o ar será revisto na preventiva." e confirma, Então aparece "OS-0239 cancelada.", a coluna Aberta passa a 1, "4 OS abertas", e com "Mostrar canceladas" a OS-0239 aparece com o motivo no detalhe. Pela API, cancelar sem motivo ou com "   " responde 422 "Informe o motivo."; cancelar a OS-0238 (em execução) responde 409 "OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua.".
- **CA-14** (reabrir como retrabalho) Dado o kanban, Quando o Edson arrasta a OS-0235 (1006, concluída) para Em diagnóstico, Então abre o modal "Reabrir a OS-0235 como retrabalho?". Quando escreve "Retrovisor novo soltou no primeiro dia." e confirma, Então:
  - aparece "OS-0235 reaberta como retrabalho.";
  - o cartão está em Em diagnóstico com o selo "RETRABALHO" (contagens 2 · 2 · 1 · 1 · 2) e "6 OS abertas";
  - o detalhe mostra "Reaberta em" hoje às 06:40, sem data de conclusão, e os custos "Peças R$ 680,00 · Mão de obra R$ 120,00";
  - o 1006 **não** fica "Na oficina" (a OS não impede rodar e não está em execução);
  - ao levar a OS-0235 para Em execução, o cartão mostra "parado há 0 h" (conta da reabertura, RN-13), e o modal de conclusão vem com "680,00" e "120,00".

  Quando a OS-0235 é concluída de novo, Então continua com "RETRABALHO".

**Histórico**
- **CA-15** (histórico da OS) Dado a sequência do CA-6 e do CA-7, Quando o diretor abre o detalhe da OS-0238, Então a seção "Histórico" mostra, no topo, "Edson Pires · <hoje>, 06:40" com "Status: Em execução → Concluída", "Mão de obra: — → R$ 600,00" e "Km na conclusão: — → 333.629 km" (sem linha de Peças, que não mudou). Dado a OS-0240 sem nenhuma ação, Então "Nenhuma mudança registrada no sistema.". Dado o cancelamento do CA-13 e a reabertura do CA-14, Então as entradas trazem o motivo, e a entrada da 003 guarda o motivo no campo próprio.
- **CA-16** (histórico do plano e do ônibus) Dado a conclusão do CA-7, Então o histórico da empresa (consulta da 003) tem entradas dos itens "Revisão de freios" e "Lubrificação geral" do 1015 com "Último km" antes → depois e o motivo "Conclusão da OS-0238". Com o CA-9, a ficha do 1015 mostra a entrada do km no "Histórico de alterações".
- **CA-17** (erro só no histórico) Dado que a rota do histórico da OS falha e a do detalhe não, Quando o painel abre, Então os dados aparecem, e a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo".

**Estados**
- **CA-18** (falha ao mover) Dado o kanban, Quando a rede cai ao soltar a OS-0240 em Em diagnóstico, Então o cartão volta para Aberta e aparece "Não foi possível mudar o status agora. Verifique sua conexão e tente de novo.". Dado o modal de conclusão, Quando a rede cai ao clicar em "Concluir OS", Então o modal continua aberto com os valores digitados e a mesma mensagem. Dois cliques seguidos em "Concluir OS" enviam uma requisição só, com o botão em "Concluindo…".

**Permissões**
- **CA-19** (só consulta) Dado `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Quando abrem o kanban e o detalhe da OS-0241, Então os cartões não arrastam, não há a seção "Mudar status", e o histórico aparece. Pela API, mover, concluir, cancelar e reabrir respondem 403 em `ProblemDetail` pt-BR para os dois, e nada muda. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então as mesmas rotas e a do histórico respondem 403.
- **CA-20** (quem move) Dado `diretor.lessa@exemplo.com.br` (diretor) e um `administrador` da IML criado no teste, Quando cada um move a OS-0240 para Em diagnóstico (seed limpo em cada teste), Então a mudança é aceita, com o autor de cada um no histórico.

**Isolamento**
- **CA-21** Dado as empresas A e B, criadas no teste, cada uma com um ônibus, uma OS preventiva em execução ligada a um item do plano, e um usuário `manutencao`, Quando o usuário de B chama mover, concluir, cancelar, reabrir e histórico com o id da OS de A, Então todas respondem 404, a OS, o plano e o km do ônibus de A não mudam, e o histórico de A não ganha entrada. Quando B conclui a própria OS, Então só o plano e o ônibus de B mudam. A tabela nova de ligação OS ↔ plano passa no teste de catálogo do RLS (001), e uma ligação com OS de B e item do plano de A é recusada pelo banco.

**Seed**
- **CA-22** Dado o seed local, Então a OS-0238 tem peças R$ 1.840,00 e mão de obra vazia, a OS-0231 tem R$ 950,00 e R$ 600,00, e as ligações da RN-18 existem. O script rodado duas vezes gera o mesmo arquivo.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2); formato de placa (a tela não mostra placa nova).

## Dados de teste
Massa `docs/design/dados-ficticios.json` (`ordens_servico`, `transicoes_os`, `regras_os`, `planos_preventiva`), carregada pelo seed da 024.

| Registro | Situação no seed | Usado em |
|---|---|---|
| OS-0240 · 1005 · preventiva · aberta · sem impede rodar · ligada a "Troca de óleo" | transição inválida (fluxo 5) e entrada na oficina por Em execução | CA-1, CA-3, CA-15, CA-18, CA-20 |
| OS-0238 · 1015 · preventiva · em execução · impede rodar · peças R$ 1.840,00 · ligada a "Revisão de freios" (vencida há 150 km) e "Lubrificação geral" | concluir sem custos, concluir, plano recalculado, km | CA-6 a CA-11, CA-15, CA-16 |
| 1015 · km atual 333.629 (último km dos freios 303.479 + 30.000 + 150) | km do modal | CA-6 a CA-10 |
| OS-0241 · 1009 · corretiva · em diagnóstico · impede rodar | botões do detalhe, corrida, corretiva | CA-2, CA-4, CA-5, CA-12, CA-19 |
| OS-0236 · 1008 · aguardando peça | mensagem genérica | CA-2 |
| OS-0239 · 1017 · aberta | cancelar | CA-13 |
| OS-0235 · 1006 · concluída · peças R$ 680,00 · mão de obra R$ 120,00 · sem impede rodar | reabrir como retrabalho | CA-14 |
| OS-0233 · 1003 · concluída | mensagem de reabrir | CA-2 |
| OS-0230 · 1012 · cancelada | cancelada não muda; sem "Mudar status" | CA-2, CA-4 |
| OS-0231 · 1008 · concluída · RETRABALHO | conferência do seed | CA-22 |
| Home: "15 de 18 aptos", "2 na oficina", "1 parado por documento" (1011) | antes; depois "16 de 18" (CA-7) ou "14 de 18" (CA-3) | CA-3, CA-7 |

Usuários do seed: `edson.pires@exemplo.com.br` (manutenção), `diretor.lessa@exemplo.com.br` (diretor), `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: um `administrador` da IML (CA-20), um motorista (CA-19), as empresas A e B (CA-21).

## Fora do escopo
- **Abrir OS nova** ("Nova OS", "Gerar OS" pelo plano), **editar** descrição, oficina, responsável, previsão, "impede rodar" e itens do plano, e **corrigir custos** de OS concluída: **024c**.
- Peças como lista (item, quantidade, valor unitário) e fotos da OS: só o total de peças nesta fase.
- Responsável ligado a usuário e origem ligada à ocorrência (023b).
- Indicadores do mês (MKBF, MTTR, disponibilidade, retrabalho, custo/km): continuam "Em breve" (024; polimento.md).
- Custos da OS nas Contas a pagar (027) e na rentabilidade (028).
- Configuração por empresa dos limites de "próxima" (1.000 km / 15 dias), citada na 024 (RN-2) como da 024b: fica como demanda futura sem número; os limites continuam constantes.
- Alerta de preventiva gerado pelo agendador (017) e itens de manutenção em "Precisa de você agora".
- Arrastar no celular (no celular, os botões do detalhe, RN-4); versão de celular do modal; desfazer.
- Excluir OS (não existe: cancela-se com motivo).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Além do perfil manutenção, o diretor e o admin da empresa também podem mover e concluir OS; administrativo e tráfego só olham. Está certo? — quem responde: Isabela. **Recomendação:** manter assim (o diretor "faz tudo" e o PROMPT-DESIGN §3 tira a edição de OS do administrativo).
- [ ] **P-2** (bloqueante? não) "Quando a oficina termina um serviço, vocês anotam o km em que o ônibus estava? E o valor das peças e da mão de obra fica anotado em algum lugar, ou só vem na nota da oficina?" — quem responde: diretor do cliente-piloto. Até a resposta, os três campos são obrigatórios, como no design.
- [ ] **P-3** (bloqueante? não) "Quando um conserto volta com o mesmo defeito poucos dias depois, vocês tratam como o mesmo serviço refeito, ou como um conserto novo?" — quem responde: diretor do cliente-piloto. Até a resposta: reabrir a mesma OS marca retrabalho (design).
- [ ] **P-4** (bloqueante? não) Concluir com custo zero (garantia, oficina própria) é aceito. Prefere exigir valor maior que zero na mão de obra de oficina terceirizada? — quem responde: Isabela. **Recomendação:** aceitar zero por enquanto.

## Notas do analista
- **Tamanho estimado:** M (3 dias). Cortes, se apertar, nesta ordem: (1) corrida de status (RN-5, CA-5), deixando a API recusar só a transição inválida; (2) histórico do item do plano (RN-17), mantendo o da OS; (3) arrastar (RN-2), ficando só os botões do detalhe (RN-4) — o design pede o arrastar, então este é o último corte.
- **Divisão:** a 024c (abrir e editar OS) depende desta para a tabela de ligação OS ↔ plano e para o histórico da OS. As duas juntas fecham a "manutenção (plano preventivo e OS)" do HANDOFF §12.
- **Atenção para o dev (não é decisão de stack):** hoje a frota depende da manutenção (`OnibusNaOficina`). Atualizar o km do ônibus a partir da manutenção (RN-9, item 2) não pode criar uma dependência de volta; o caminho fica no "Plano técnico", com a verificação de módulos (`ApplicationModules.verify()`).
- **Gravação das OS fora da JPA:** a 024 lê com SQL direto. A ADR-019 avisa que alteração fora do Hibernate não é auditada pelo ouvinte; o histórico da RN-16 precisa sair pelo mecanismo da 003 (entidade auditável ou registro explícito `RegistroDeHistorico`). Escolha do dev.
- **Números da Home** são calculados (024, RN-3): CA-3 e CA-7 conferem que nada foi gravado no ônibus para isso.
- **Migração:** próxima livre na `main` no momento do PR (a maior hoje é a V33): colunas de custos, km na conclusão e reabertura na OS, e a tabela de ligação OS ↔ item do plano com `empresa_id`, RLS forçado e índice começando por `empresa_id`.
- **Ligação:** 024 (tela, regras de "Na oficina" e do plano), 019a (cartão Frota), 015a (conflito "Na oficina"), 006 (histórico do ônibus), 003 (auditoria), 024c (abrir e editar), 023b (origem ligada à ocorrência), 027/028 (custos).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V36** (`V36__acoes_da_os.sql`): na `ordem_servico`, `custo_pecas` e `custo_mao_obra` (`numeric(14,2)`, 0 a 999.999,99), `km_conclusao`, `reaberta_em`, `parado_desde` (início do "parado há", RN-13 e CA-3) e `versao` (para a edição da 024c). Tabela `ordem_servico_plano` (ligação OS ↔ item do plano) com `empresa_id`, RLS forçado, índice começando por `empresa_id` e chaves estrangeiras compostas `(empresa_id, veiculo_id, id)` para a OS e para o item: o banco recusa ligar OS e item de empresas ou ônibus diferentes. Reversível (DROP no comentário).
- **Módulo `manutencao`** (backend): `RegrasDaOs` (transições da RN-1 e mensagens da RN-3, sem Spring, testada nas 30 combinações); `AcoesNaOs` (mover, concluir, cancelar, reabrir e histórico) com `JdbcClient` na transação da empresa, a OS travada com `select … for update`, conferência do status conhecido (RN-5), validações (RN-8) e o histórico gravado explicitamente pelo `RegistroDeHistorico` (ADR-019: SQL direto não passa pelo ouvinte). Rotas `POST /api/manutencao/os/{id}/mover|concluir|cancelar|reabrir` (administrador, diretor e manutenção) e `GET /os/{id}/historico` (os 5 perfis). Erros em `ProblemDetail` pt-BR (409, 422 com o erro de cada campo, 404).
- **Km do ônibus sem dependência de volta:** a manutenção publica o evento público `manutencao.KmInformadoNaConclusao`; a frota (que já depende da manutenção) o ouve com `@EventListener` síncrono, na mesma transação, e grava o km pela entidade `Veiculo`, com o motivo "Conclusão da OS-0238" no histórico do ônibus. O `ModulosTest` continua valendo.
- **Auditoria:** `RegistroDeHistorico` ganha a variante com motivo (a de hoje continua, sem motivo).
- **Home, ficha e Escala:** nada muda no código; "Na oficina" já é calculado na leitura (`OnibusNaOficina`, usado por `FrotaNoInicio`).
- **Seed:** `scripts/gerar_seed_manutencao.py` passa a gravar custos e as ligações da RN-18.
- **Frontend** (`manutencao/`): arrastar com o CDK (`cdk/drag-drop`), validado na tela antes de enviar; `AcoesDaOs` (serviço reaproveitável pela 024c e pela 016c) com os modais "Concluir", "Cancelar" e "Reabrir"; o painel ganha custos, itens do plano, "Reaberta em", "Mudar status" e "Histórico"; recusa no alto do kanban (some em 10 s). A ficha do ônibus passa a mostrar o motivo nas entradas de alteração.
- **Riscos:** Docker fora do ar nesta máquina (os testes com banco rodam só no CI); a contagem do "parado há" do CA-3 (0 h ao entrar em execução) diverge da RN-4 da 024 (desde a abertura) e passa a contar de quando a OS começou a prender o ônibus.
## Notas do dev
Branch: `demanda/024b-manutencao-mover-concluir-cancelar-e-reabrir-os`. Migração **V36** (`V36__acoes_da_os.sql`).

**Como testar manualmente** (perfil `local`, com o seed; o seed da manutenção é reaplicado a cada subida e desfaz as ações):
1. Entre como `edson.pires@exemplo.com.br` e abra Manutenção. Arraste a OS-0240 de Aberta para Concluída: o cartão volta e aparece "Antes de concluir, a OS precisa passar por Em execução." no alto do quadro (some em 10 s ou no "×").
2. Arraste a OS-0240 para Em execução: muda na hora, "OS-0240 movida para Em execução.", "parado há 0 h". A ficha do 1005 fica "Na oficina" e o Início do diretor mostra "14 de 18 aptos" e "3 na oficina".
3. Arraste a OS-0238 para Concluída: abre "Concluir a OS-0238" com Peças 1.840,00, a dica "Km atual no sistema: 333.629 km." e os dois itens do plano. "Concluir OS" vazio mostra a mensagem geral. Informe 600,00 e 333.629: "OS-0238 concluída. O 1015 voltou para a frota. 2 itens do plano preventivo atualizados."; o plano mostra freios com próximo 363.629 km; o Início, "16 de 18 aptos". Com km 333.700, a ficha do 1015 ganha "Km atual: 333.629 → 333.700" e "Motivo: Conclusão da OS-0238" no histórico.
4. Abra a OS-0239 e use "Cancelar OS" (motivo obrigatório); arraste a OS-0235 para Em diagnóstico (modal de reabrir; selo RETRABALHO). O detalhe mostra custos, "Reaberta em", "Mudar status" e o histórico.
5. Entre como `patricia.moura@exemplo.com.br`: os cartões não arrastam e o detalhe não tem "Mudar status", mas tem o histórico.

**CAs e testes** (backend em `backend/src/test/java/br/com/movia/manutencao/internal/`; frontend em `frontend/src/app/manutencao/`)
- CA-1: `AcoesNaOsComOSeedTest.ca1_…` (409 e nada muda), `acoes-da-os.spec.ts` "CA-1" (cartão volta, nenhum POST), `e2e/manutencao.spec.ts` "024b CA-1…".
- CA-2: `RegrasDaOsTest.ca2_…` (30 combinações), `AcoesNaOsComOSeedTest.ca2_umTesteDeApiPorMensagemDaRn3` (uma por mensagem) e `ca2_cadaTransicaoPermitidaMudaOStatus_comOSeedLimpo` (as 11 permitidas, seed limpo em cada uma), `acoes-da-os.spec.ts` "CA-2" (regras e arrastar).
- CA-3: `AcoesNaOsComOSeedTest.ca3_…` (0 h, ficha do 1005, Início 14 e 3), `acoes-da-os.spec.ts` "CA-3".
- CA-4: `AcoesNaOsComOSeedTest.ca4_…`, `acoes-da-os.spec.ts` "CA-4" (botões, mudança e kanban ao fechar; cancelada sem a seção), e2e.
- CA-5: `AcoesNaOsComOSeedTest.ca5_…`, `RegrasDaOsTest.ca5_…`, `acoes-da-os.spec.ts` "CA-5", `modal-da-os.spec.ts` "CA-5".
- CA-6: `AcoesNaOsComOSeedTest.ca6_…` (detalhe e 422), `modal-da-os.spec.ts` "CA-6", `acoes-da-os.spec.ts` "CA-6" (fechar o modal devolve o cartão).
- CA-7: `AcoesNaOsComOSeedTest.ca7_ca15_ca16_…` (OS, contagens, ficha, Início 16 e 1), `modal-da-os.spec.ts` "CA-7", `acoes-da-os.spec.ts` "CA-7".
- CA-8: `AcoesNaOsComOSeedTest.ca8_…` (1 vencida, 1 próxima, 86 em dia).
- CA-9: `AcoesNaOsComOSeedTest.ca9_ca16_…`, `frota/onibus.spec.ts` "024b CA-9 e CA-16" (motivo na ficha).
- CA-10: `AcoesNaOsComOSeedTest.ca10_…`, `modal-da-os.spec.ts` "CA-10" (tela e 422 por campo).
- CA-11: `AcoesNaOsApiTest.ca11_…` (gatilho que falha ao gravar o item do plano: OS, km, plano e histórico intactos).
- CA-12: `AcoesNaOsComOSeedTest.ca12_…`, `modal-da-os.spec.ts` "CA-12", `acoes-da-os.spec.ts` "CA-7 e CA-12" (aviso).
- CA-13: `AcoesNaOsComOSeedTest.ca13_…`, `modal-da-os.spec.ts` "CA-13", `acoes-da-os.spec.ts` "CA-13".
- CA-14: `AcoesNaOsComOSeedTest.ca14_ca15_…`, `modal-da-os.spec.ts` "CA-14", `acoes-da-os.spec.ts` "CA-14" e "CA-14 e RN-14".
- CA-15: `AcoesNaOsComOSeedTest.ca7_ca15_ca16_…`, `ca13_…` e `ca14_ca15_…` (motivo no campo da 003), `ManutencaoComOSeedTest.ca22_…` (OS-0240 sem histórico), `acoes-da-os.spec.ts` "CA-15".
- CA-16: `AcoesNaOsComOSeedTest.ca7_ca15_ca16_…` (entradas dos itens do plano na tabela da 003) e `ca9_ca16_…` (ficha).
- CA-17: `acoes-da-os.spec.ts` "CA-17".
- CA-18: `modal-da-os.spec.ts` "CA-18" (modal aberto, valores mantidos, uma requisição, "Concluindo…"), `acoes-da-os.spec.ts` "CA-18" (cartão volta).
- CA-19: `AcoesNaOsComOSeedTest.ca19_…` (administrativo e tráfego 403 nas ações e 200 no histórico; cliente e motorista criado no teste 403 em tudo), `acoes-da-os.spec.ts` "CA-19", e2e "024b CA-19".
- CA-20: `AcoesNaOsComOSeedTest.ca20_…` (diretor e administrador criado no teste, autor no histórico).
- CA-21: `AcoesNaOsApiTest.ca21_…` (404 nas 5 rotas, A intacta, B só muda B, ligação entre empresas recusada pelo banco) e `CatalogoRlsTest` (tabela `ordem_servico_plano`).
- CA-22: `ManutencaoComOSeedTest.ca22_…` (custos e ligações). O script rodado duas vezes gerou o mesmo arquivo (mesmo md5) e o JSON não mudou; não há teste automático do script (o CI não roda Python).

**Decisões**
- **Km do ônibus sem dependência de volta:** a manutenção publica `manutencao.KmInformadoNaConclusao`; a frota o ouve com `@EventListener` síncrono (`frota/internal/KmPelaManutencao`), na transação da conclusão, e grava pela entidade `Veiculo` com `Auditoria.comMotivo`. Se algo falhar depois, tudo volta (CA-11). O `ModulosTest` continua passando.
- **Histórico explícito:** as OS e o plano são gravados com SQL; as entradas saem pelo `RegistroDeHistorico`, que ganhou a variante com motivo (a anterior continua igual). Entidades `ordem_servico` e `plano_preventivo`; valores sem formatação ("1840.00", "333629"), formatados na tela.
- **"Parado há":** a RN-4 da 024 contava da abertura, mas o CA-3 pede "0 h" ao levar a OS-0240 para Em execução. Passou a contar de quando a OS começou a prender o ônibus (coluna `parado_desde`): a abertura, a reabertura (RN-13) ou a entrada em execução de OS sem "impede rodar".
- **Status conhecido (RN-5):** o campo `de` das requisições é opcional na API; a tela sempre manda. A tela recebe `statusAtual` no 409 para recarregar o quadro.
- **Rota de mover:** levar para Concluída, Cancelada ou reabrir pela rota de mover responde 422 pedindo os dados (os modais usam as rotas próprias).
- **Mensagens novas [HIPÓTESE]:** "Só uma OS concluída pode ser reaberta como retrabalho." (reabrir OS que não está concluída) e "Escreva o motivo com 3 a 300 caracteres.". Concluída para Aberta mostra "Uma OS não volta para Aberta.".
- **Observação vazia** na conclusão mantém a que a OS já tinha. Custos com mais de 2 casas são arredondados.
- **Itens do plano** vêm só no detalhe da OS (nulos nas listas); o modal de conclusão aberto pelo arrastar busca o detalhe antes de abrir.
- **Para a 024c e a 016c:** coluna `versao` na OS (incrementada a cada ação), `AcoesDaOs` (frontend) com os modais e o sinal `mudou`, `RegrasDaOs`/`TRANSICOES` e `podeMexerNaOs` (mesmos perfis da RN-15).
- **Seed:** reaplicado a cada subida, agora também zera km na conclusão, reabertura e "parado desde"; as ligações entram com `ON CONFLICT DO NOTHING`.
- A ficha do ônibus passou a mostrar "Motivo: …" nas entradas de alteração (o km atualizado pela OS).

**Débitos**
- Valores em reais e km ganham o ponto de milhar ao sair do campo, não a cada tecla.
- Os testes de ponta a ponta não concluem nem cancelam OS (o seed é compartilhado pelos outros testes); essas ações estão cobertas pela API com o seed limpo em cada teste e pelos testes da tela.
- Os testes do backend com banco não rodaram nesta máquina (Docker fora do ar); rodaram no CI.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/024b-manutencao-mover-concluir-cancelar-e-reabrir-os.md`.
