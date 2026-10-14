---
id: 034
titulo: Registrar folgas, férias e afastamentos na ficha do motorista e vê-los na escala do dia
status: concluida
prioridade: MVP
depende_de: [013b, 015a, 015b]
telas: ["PROMPT-DESIGN A7 Motoristas (status 'escalado hoje, reserva, folga, férias')", "PROMPT-DESIGN A2 Escala do dia (painel de livres, 'quem pode substituir quem'; conflitos bloqueantes) e §11 'Motoristas fora da escala de hoje'", "docs/design/prototipo/Escala.dc.html (Livres agora, 'Fora hoje')", "ficha do motorista da 013a/011b (abas Resumo e Documentos, 'Histórico de alterações')"]
perfis: [administrador, diretor, trafego, administrativo]
criada_em: 2026-10-10
---

# 034 — Registrar folgas, férias e afastamentos na ficha do motorista e vê-los na escala do dia

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A escala só funciona se o sistema sabe quem **não** vem trabalhar. A 015a criou a tabela `ausencia_motorista` (V29: folga ou férias, início, fim e observação) só para o "Fora hoje" da escala, com 3 registros da massa (Luiz Batista e Sérgio Quintino de folga, Rafael Freitas de férias de 21/09 a 20/10/2026). Não há tela para registrar uma ausência: hoje só o seed escreve nela. A 015a deixou o cadastro para a 015b, e a 015b o tirou do escopo e pediu uma demanda própria (015b, "Fora do escopo" e "Notas do analista": "Motoristas: folgas, férias e afastamentos").

Sem isso, quando um motorista avisa que vai faltar amanhã ou entra de férias, o tráfego continua anotando no papel, a escala não sabe, e a sugestão de substituto (015b) pode indicar alguém que está de férias, se ele não estiver na massa. O design trata folga e férias como situação do motorista (A7 "status: escalado hoje, reserva, folga, férias"; §11 "Motoristas fora da escala de hoje").

## Objetivo
O tráfego e o diretor registram, na ficha do motorista, uma folga, férias ou afastamento com o período e o motivo, corrigem ou cancelam com histórico. A escala do dia passa a tratar o motorista ausente: ele sai de "quem pode substituir", aparece em "Fora hoje" e, se estiver escalado, vira conflito bloqueante com a sugestão de quem cobre.

## Histórias
- Como tráfego, quero registrar a folga que o motorista pediu, para a escala do dia saber que ele não vem.
- Como diretor, quero registrar as férias de um motorista com início e fim, para ninguém escalá-lo nesse período.
- Como tráfego, quero que a escala me avise quando um motorista ausente está escalado e me sugira quem cobre, para resolver antes da saída.
- Como diretor, quero ver quem registrou, mudou ou cancelou cada ausência e por quê.
- Como administrativo, quero consultar as ausências de um motorista sem poder alterá-las.

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, 06/10/2026, às 06:40, como na 015a). Datas em dd/mm/aaaa.

**A ausência**
- **RN-1 Tipos.** Três tipos, com estes rótulos: **Folga**, **Férias** e **Afastamento** (o novo; cobre atestado, licença e afastamento pelo INSS). Todos tiram o motorista da escala do período, do mesmo jeito. _(fonte: V29 e 015a RN-7 para folga e férias; afastamento: pedido da Isabela; efeito igual para os três: [HIPÓTESE])_
- **RN-2 Campos.** Tipo, início, fim e "Motivo ou observação":
  - início e fim obrigatórios, fim ≥ início; uma folga de um dia tem início = fim (o painel já preenche o fim com o início);
  - o período tem no máximo 366 dias [HIPÓTESE];
  - o início pode ser no passado até 30 dias antes de D, para registrar o que já aconteceu [HIPÓTESE];
  - "Motivo ou observação": até 200 caracteres; **obrigatório no afastamento** (mínimo 3 caracteres), opcional na folga e nas férias. Abaixo do campo, a dica fixa "Não escreva diagnóstico nem informação de saúde." (LGPD, HANDOFF §6, regra 12).

  Mensagens: "Informe o início.", "Informe o fim.", "O fim não pode ser antes do início.", "O período pode ter no máximo 366 dias.", "O início pode ser no máximo 30 dias antes de hoje.", "Informe o motivo do afastamento.". _(fonte: V29; textos e limites: [HIPÓTESE])_
- **RN-3 Sem sobreposição.** O mesmo motorista não pode ter duas ausências **não canceladas** com períodos que se cruzam (o mesmo dia conta). A API recusa com 422: "Já existe uma ausência nesse período: férias de 21/09/2026 a 20/10/2026." _([HIPÓTESE]: duas ausências no mesmo dia confundem a escala)_
- **RN-4 Motorista desativado** (013b) não recebe ausência nova: 422 "Este motorista está desativado.". As ausências que ele já tinha continuam na ficha. _(fonte: 013b)_
- **RN-5 Situação de cada ausência**, calculada na leitura: **Em curso** (início ≤ D ≤ fim), **Marcada** (início > D, com "começa em dd/mm/aaaa"), **Encerrada** (fim < D) e **Cancelada**. _([HIPÓTESE] nos nomes)_

**Corrigir e cancelar (nada se apaga)**
- **RN-6 Editar.** Só ausência não cancelada e não encerrada:
  - **marcada:** muda tipo, início, fim e motivo/observação;
  - **em curso:** muda só o fim e o motivo/observação; o fim pode ir para D ("voltou hoje"), nunca antes de D ("O fim não pode ser antes de hoje.").

  Editar não pede motivo próprio: o histórico guarda o antes → depois (RN-12). Ausência encerrada ou cancelada não tem "Editar", e a API responde 409 "Esta ausência já foi encerrada e não pode mais ser alterada." (ou "…foi cancelada…"). _(fonte: HANDOFF §6, regra 7, por analogia com a viagem marcada; [HIPÓTESE])_
- **RN-7 Cancelar.** Só ausência marcada ou em curso. Pede confirmação "Cancelar a folga de Thiago Santos em 06/10/2026?" com o campo "Motivo do cancelamento" obrigatório (3 a 200 caracteres; vazio: "Informe o motivo.", como a auditoria, ADR-019 RN-3) e os botões "Cancelar ausência" (grafite) e "Voltar". A ausência **não é apagada**: fica na lista com o chip "Cancelada", riscada, e a nota "Cancelada por Júlio Ramos em 06/10/2026: <motivo>". Cancelada não conta em nenhuma regra (RN-9 a RN-11). Não há "excluir". _(fonte: regras.md "nada se apaga em silêncio"; ADR-010; textos: [HIPÓTESE])_
- **RN-8 Concorrência.** Editar e cancelar levam a versão que a tela mostrava. Se outra pessoa mudou a ausência depois, a API responde 409 "Esta ausência foi alterada por outra pessoa. Atualize e tente de novo." e nada muda. _(fonte: 006 e 013b, mesmo padrão)_

**Efeito na escala do dia** (015a e 015b)
- **RN-9 Fora hoje e quem pode substituir.** Toda leitura de ausência ignora as **canceladas** e passa a considerar o **afastamento**:
  - "Fora hoje" (015a, RN-5) lista também o afastamento: "Afastamento até 20/10/2026" (um dia só: "Afastamento");
  - na lista de quem pode substituir e em "Livres agora" (015b, RN-2, RN-5 e RN-12), o motorista com ausência em D fica em "não pode", esmaecido, com "Folga", "Férias até dd/mm/aaaa" ou "Afastamento até dd/mm/aaaa", e a API de troca recusa com 422 e o mesmo texto;
  - a sugestão de substituto nunca indica um motorista ausente.

  _(fonte: HANDOFF §6, regra 5 "livre no horário"; 015b, RN-2)_
- **RN-10 Novo conflito: motorista ausente escalado.** Motorista com ausência em D e escalado em viagem **programada** de D gera um conflito **bloqueante** (a 015a deixou este conflito de fora, RN-6). Um conflito por motorista, com as viagens programadas dele em D, na ordem da saída. Textos [HIPÓTESE], sem gênero (013b, RN-9):
  - "Thiago Santos está de folga e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).";
  - férias: "está de férias"; afastamento: "está em afastamento".

  Viagem em andamento, concluída, cancelada ou não realizada não entra (se ele está dirigindo, veio trabalhar). O conflito é calculado na leitura, como os outros (015a, RN-1): some quando a ausência é cancelada, quando o fim é antecipado para antes de D ou quando o motorista é trocado nas viagens. Rótulo na escala: "Bloqueante · motorista ausente"; no Início, "Bloqueante · escala", com "Resolver na escala" (ou "Ver na escala" para o administrativo, 015b RN-13), juntando-se ao item do mesmo motorista pelo `assunto` (ADR-027, ampliação do polimento). _(fonte: HANDOFF §6, regras 2 e 3; bloqueante: [HIPÓTESE], ver P-2)_
- **RN-11 Sugestão para o novo conflito.** Segue a regra da 015b para o motorista que não pode dirigir (RN-6, CF-2): troca o motorista em **todas** as viagens programadas do conflito por um motorista apto em todas elas, com o motivo à vista, e entra na mesma ordem dos conflitos (pela saída da primeira viagem) e na regra "quem foi sugerido num conflito não é sugerido em outro". Texto: "Nas viagens 015 (07:05) e 036 (18:05), escalar Anderson Rodrigues: pode dirigir e está livre nos 2 horários." (uma viagem: "Às 07:05, escalar …: pode dirigir e está livre o dia todo."). "Aplicar sugestão" usa a troca da 015b (confirmação, tudo ou nada, histórico da viagem, "alterado, não enviado"); o motivo gravado na viagem é "Escala: motorista ausente". Sem candidato: o texto da 015b ("Nenhum motorista atende a todas as regras. Use 'Trocar' para escolher."). _(fonte: 015b, RN-6, RN-7, RN-9 e RN-10)_

**Aviso ao registrar**
- **RN-12 Viagens no período.** Ao salvar uma ausência nova ou mudar o período, se o motorista está escalado em viagens **programadas** dentro do período (qualquer data, não só D), o painel mostra antes de gravar: "Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05). Depois de salvar, troque o motorista na escala do dia." (até 5 viagens; depois, "e mais N"). O botão continua "Salvar". Gravar **não** troca nenhuma viagem sozinho. _([HIPÓTESE]: o sistema avisa, quem decide é o tráfego; HANDOFF §3 "o sistema avisa antes de virar problema")_

**Tela, perfis e histórico**
- **RN-13 Aba "Ausências"** na ficha do motorista, depois de Documentos, com endereço próprio (`?aba=ausencias`, como a 011b):
  - botão "Registrar ausência" (grafite), para quem pode (RN-15);
  - grupo **"Em curso e marcadas"**, da mais próxima para a mais distante; grupo **"Anteriores"** (encerradas e canceladas), recolhido em "Ver anteriores (N)", 10 por vez;
  - cada linha: chip do tipo, período ("21/09/2026 a 20/10/2026 · 30 dias"; um dia só: "06/10/2026"), situação (RN-5), motivo/observação, "Registrada por <nome> em dd/mm/aaaa" e as ações "Editar" e "Cancelar" (RN-6, RN-7, RN-15);
  - vazio: "Nenhuma folga, férias ou afastamento registrado." [HIPÓTESE].

  O painel "Registrar ausência" / "Editar ausência" tem o tipo em três botões, início, fim, "Motivo ou observação" com a dica (RN-2) e o aviso da RN-12. _(fonte: ficha da 013a e abas da 011b; layout: padrão de painel lateral da casca)_
- **RN-14 Situação na ficha e na lista.** Com ausência em D, o alto da ficha ganha, ao lado do estado documental, o chip "Folga hoje", "Férias até 20/10/2026" ou "Afastamento até dd/mm/aaaa" (cinza-azulado, com ícone e texto). A lista de motoristas não muda nesta demanda (Fora do escopo). _([HIPÓTESE]; A7 mostra folga e férias como status)_
- **RN-15 Perfis.**

  | Ação | administrador | diretor | trafego | administrativo | manutencao |
  |---|---|---|---|---|---|
  | Ver a aba Ausências | sim | sim | sim | sim | não (já não vê motoristas, 013a RN-11) |
  | Registrar, editar e cancelar | sim | sim | sim | não | não |

  Motorista e cliente: 403 em tudo. O que o perfil não pode fazer não aparece (PROMPT-DESIGN §12), e a API responde 403. _(fonte: PROMPT-DESIGN §3 "Tráfego: montar e ajustar a escala"; "Administrativo: tudo, menos edição de escala"; ver P-1)_
- **RN-16 Histórico.** Registrar, editar e cancelar gravam no histórico do **motorista** (`RegistroDeHistorico`, ADR-025; mesma transação da gravação), que aparece em "Histórico de alterações" da ficha (013b, RN-8). Textos [HIPÓTESE], sem gênero:

  | Operação | Texto |
  |---|---|
  | Registrar | "Registrou férias: 21/09/2026 a 20/10/2026" (folga de um dia: "Registrou folga: 06/10/2026") |
  | Editar | "Alterou a folga de 06/10/2026" e uma linha por campo: "Tipo: Folga → Afastamento", "Fim: 06/10/2026 → 07/10/2026", "Motivo ou observação: — → atestado" |
  | Cancelar | "Cancelou a folga de 06/10/2026", com o motivo |

  Se a gravação do histórico falhar, a ausência não muda. _(fonte: HANDOFF §6, regra 13; ADR-019; 013b, RN-9)_

## Critérios de aceite
Relógio: 06/10/2026, 06:40 (`America/Sao_Paulo`), seed do perfil local da IML.

- **CA-1** (aba com a massa) Dado `diretor.lessa@exemplo.com.br`, Quando abre a ficha de Rafael Freitas na aba Ausências, Então vê "Férias · 21/09/2026 a 20/10/2026 · 30 dias · Em curso" em "Em curso e marcadas", e o chip "Férias até 20/10/2026" no alto da ficha. A ficha de Luiz Batista mostra "Folga · 06/10/2026 · Em curso" e o chip "Folga hoje". A ficha de Thiago Santos mostra "Nenhuma folga, férias ou afastamento registrado.". O endereço `?aba=ausencias` abre direto numa aba nova.
- **CA-2** (registrar folga com viagens) Dado `julio.ramos@exemplo.com.br` (tráfego) na ficha de Thiago Santos, Quando registra uma folga em 06/10/2026, Então, antes de gravar, o painel mostra "Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05)…". Quando salva, Então a folga aparece em curso, as viagens 015 e 036 continuam com Thiago Santos, e o histórico do motorista tem Júlio Ramos, a hora e "Registrou folga: 06/10/2026".
- **CA-3** (conflito e sugestão) Dado a folga do CA-2, Quando o tráfego abre a escala, Então há um conflito a mais, "Thiago Santos está de folga e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).", com os blocos 015 e 036 em vermelho, o chip de bloqueantes aumentado em 1 e o item "Bloqueante · escala" de Thiago Santos em "Precisa de você agora" no Início. A sugestão é um motorista apto nas duas viagens que não foi sugerido em conflito anterior (com a massa: "Nas viagens 015 (07:05) e 036 (18:05), escalar Anderson Rodrigues: pode dirigir e está livre nos 2 horários.", porque Adriano Gomes já está no conflito de Rogério Campos, às 06:05). Quando aplica e confirma, Então as duas viagens passam a ter o novo motorista, o histórico de cada uma tem o motivo "Escala: motorista ausente", e o conflito some.
- **CA-4** (quem pode substituir) Dado o diretor, Quando abre "Trocar motorista" na viagem 042, Então Luiz Batista ("Folga"), Sérgio Quintino ("Folga") e Rafael Freitas ("Férias até 20/10/2026") estão esmaecidos e não selecionáveis. Dado um afastamento de Adriano Gomes de 06/10 a 08/10/2026, Então ele aparece como "Afastamento até 08/10/2026", não é sugerido em nenhum conflito, vai para "Fora hoje", e a API de troca que tenta pô-lo na 042 responde 422 "Afastamento até 08/10/2026".
- **CA-5** (seed não muda a escala) Dado o seed sem nenhuma ausência nova, Então os conflitos, os chips e as sugestões da escala são os mesmos da 015b (os três motoristas ausentes da massa não têm viagem em D).
- **CA-6** (editar e cancelar) Dado as férias de Rafael Freitas (em curso), Quando o diretor edita, Então só o fim e o motivo/observação podem mudar; mudar o fim para 15/10/2026 grava "Fim: 20/10/2026 → 15/10/2026" no histórico; tentar o fim em 05/10/2026 dá "O fim não pode ser antes de hoje." [HIPÓTESE no texto]. Dado a folga do CA-2, Quando o tráfego a cancela com o motivo "Trocou com Luiz Batista", Então ela continua na lista, riscada, com "Cancelada por Júlio Ramos em 06/10/2026: Trocou com Luiz Batista", o conflito de Thiago Santos some da escala e do Início, e o histórico tem "Cancelou a folga de 06/10/2026" com o motivo. Cancelar sem motivo dá 422 "Informe o motivo.". Dado uma ausência encerrada (criada no teste com fim em 01/10/2026), Então não tem "Editar" nem "Cancelar", e a API responde 409.
- **CA-7** (validações) Dado o tráfego, Então: fim antes do início, início 31 dias antes de D, período de 367 dias e afastamento sem motivo são recusados com as mensagens da RN-2; uma folga de Rafael Freitas em 10/10/2026 é recusada com "Já existe uma ausência nesse período: férias de 21/09/2026 a 20/10/2026." (RN-3); depois de cancelar uma ausência, outra no mesmo período é aceita; um motorista desativado criado no teste recusa com "Este motorista está desativado.". Em todas as recusas, nada é gravado nem entra no histórico.
- **CA-8** (concorrência) Dado o diretor e o tráfego com o painel de edição da mesma ausência aberto, Quando o tráfego salva primeiro e depois o diretor salva, Então o diretor recebe "Esta ausência foi alterada por outra pessoa. Atualize e tente de novo." e só a mudança do tráfego fica.
- **CA-9** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê a aba Ausências sem "Registrar ausência", "Editar" e "Cancelar", e as rotas de gravação respondem 403. Dado `marcela.bastos@exemplo.com.br` (administrador) e o diretor, Então registram, editam e cancelam. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então todas as rotas de ausência respondem 403.
- **CA-10** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um motorista, Quando um tráfego de B lista, registra, edita ou cancela ausências do motorista de A (pelo id) ou edita uma ausência de A pelo id dela, Então recebe 404 e nada muda em A; a escala e o Início de B não mostram ausência nem conflito de A. A tabela continua no `CatalogoRlsTest`.
- **CA-11** (estados) Dado a aba demorando, Então aparece o esqueleto; dado que a API falha ou está sem conexão, Então "Não foi possível carregar as ausências." com "Tentar de novo", sem derrubar o resto da ficha; dado que salvar falha, Então o painel continua aberto com a mensagem; dado a tela a 390 px, Então a aba, o painel e a confirmação cabem e funcionam. _(teste de componente)_

## Dados de teste
Massa `docs/design/dados-ficticios.json` (seeds do perfil local, D = 06/10/2026):
- **CA-1, CA-4, CA-5, CA-6, CA-7:** ausências da massa (015a, RN-7): Luiz Batista e Sérgio Quintino (folga em D), Rafael Freitas (férias de 21/09 a 20/10/2026).
- **CA-2, CA-3, CA-6, CA-8:** Thiago Santos (`mot_023`), escalado na linha 401, turno ADM: viagens 015 (07:05–07:50) e 036 (18:05–18:50), micro 1012. Folguistas Adriano Gomes e Anderson Rodrigues (sem viagem em D). Rogério Campos (CF-2, viagens 012 às 06:05 e 042 às 21:05), que leva Adriano Gomes na sugestão.
- **CA-4:** viagem 042 (linha 103, 21:05).
- **CA-9:** `diretor.lessa@`, `marcela.bastos@`, `julio.ramos@`, `patricia.moura@`, `edson.pires@`, `renata.duarte@exemplo.com.br`.
- **CA-7, CA-10:** motorista desativado, ausência encerrada e empresas A e B criados no próprio teste.

## Fora do escopo
- Coluna ou chip de folga e férias na **lista** de motoristas, e os números "escalados, reserva, folga e férias" no cartão Motoristas do Início (`docs/polimento.md`, linha da 019a): ficam para o polimento, agora que o dado existe.
- Escala semanal ou mensal, escala 12x36 gerada sozinha, banco de horas e controle de jornada (HANDOFF §6, regra 3; fase 2).
- Pedido de folga pelo próprio motorista (app do motorista, fase 2) e aprovação de pedido.
- Transformar o "Afastar após a chegada" da 015b (RN-8) numa ausência com início e fim: continua como está.
- Trocar sozinho o motorista das viagens ao registrar a ausência (RN-12 só avisa); conflito de ausência nas viagens marcadas de outros dias fora da escala de hoje (a escala só mostra D).
- Anexar atestado ou documento à ausência (dado de saúde).
- Importar férias de planilha ou de sistema de folha.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Quem registra a folga e as férias dos motoristas: o senhor, quem monta a escala, ou o escritório? — quem responde: diretor do cliente-piloto. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** administrador, diretor e tráfego registram; o administrativo só consulta (RN-15), porque a ausência muda a escala, e o administrativo não edita a escala (PROMPT-DESIGN §3).
- [x] **P-2** (bloqueante? não) Se um motorista de folga está na escala de hoje, o sistema deve tratar como erro que precisa ser resolvido (como documento vencido) ou só como um aviso? — quem responde: diretor do cliente-piloto. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** bloqueante (RN-10), porque o motorista não vai aparecer e a viagem fica sem ninguém. Revisar na conversa com o diretor.
- [x] **P-3** (bloqueante? não) Afastamento por saúde pode ter o motivo escrito no sistema? — quem responde: Isabela (LGPD). **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** o campo é obrigatório no afastamento, com a dica "Não escreva diagnóstico nem informação de saúde." (RN-2); nada de anexo de atestado.

## Notas do analista
- **Tamanho:** cerca de 2 dias: a migração (tipo novo e colunas de cancelamento, autor e versão), a aba com o painel, a confirmação e as regras, o histórico, e o novo conflito com a sugestão, reaproveitando o cálculo puro da 015b (`CalculoDosCandidatos`) e o caminho de troca (`TrocasNaEscala`). Se apertar, o primeiro corte é o chip na ficha (RN-14).
- **Quem é dono da tabela:** a V29 foi criada pela 015a para o módulo `escala`, que hoje a lê por SQL. Com o cadastro, o dono natural passa a ser o módulo `motoristas` (a ficha), com uma API pública de leitura das ausências numa data, que a `escala` usa no lugar do SQL direto. O dev decide e registra; o importante é que **toda** leitura ignore as canceladas (RN-9).
- **Migração:** alteração da `ausencia_motorista` (tipo `afastamento` no `CHECK`, cancelamento com quem, quando e motivo, autor do registro, versão e o limite de 200 caracteres no motivo/observação), na próxima livre na `main` no momento do PR (a maior hoje é a V39). As 3 linhas do seed continuam válidas (sem autor: "Sistema").
- **Sugestão reproduzível:** com a ordem dos conflitos da 015b (pela saída da primeira viagem), a folga de Thiago Santos (07:05) vem depois do CF-2 (06:05), que leva Adriano Gomes; por isso o CA-3 espera Anderson Rodrigues. Como consequência, nesse cenário o CF-3 passa a sugerir outro motorista: os testes da 015b com o seed não mudam, porque não registram ausência nova.
- **"Afastar após a chegada" (015b, RN-8)** continua separado: ele vale para a viagem em andamento e não tem fim. Unir os dois fica para depois da conversa com o diretor.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Dono da tabela:** o módulo `motoristas` passa a ser o dono da `ausencia_motorista` (cadastro, regras e histórico) e abre a API pública `motoristas.AusenciasDosMotoristas` (as ausências não canceladas numa data, com o texto da escala). A `escala` troca o SQL direto da `LeituraDoDia` por essa API: toda leitura ignora as canceladas e conhece o afastamento (RN-9). `motoristas` passa a depender de `viagens` (`ViagensDaEmpresa.doPeriodo`, para o aviso da RN-12); não há ciclo (`viagens` não conhece `motoristas` nem `escala`).
- **Migração V48** (`ausencia_motorista`): `tipo` com `afastamento` (varchar 12), limite de 200 caracteres na observação, autor do registro (id e nome; nulo = "Sistema"), `versao`, cancelamento (quando, quem e motivo, com `CHECK` de coerência) e `REVOKE DELETE` do papel da aplicação. Reversível (comentário no fim).
- **Backend `motoristas`:** `ServicoDeAusencias` (JdbcClient, na transação com o RLS) e `AusenciasController` em `/api/motoristas/{id}/ausencias`: listar (com a situação calculada na leitura, RN-5), aviso das viagens no período (RN-12), registrar, editar e cancelar (RN-2 a RN-8), com trava por motorista (`pg_advisory_xact_lock`) contra sobreposição em corrida e `select … for update` + versão na edição e no cancelamento. Histórico pelo `RegistroDeHistorico` na entidade `motorista`, na mesma transação (RN-16). A ficha ganha `ausenciaHoje` para o chip (RN-14). Perfis pela RN-15 (`@PreAuthorize`).
- **Backend `escala`:** novo conflito `MOTORISTA_AUSENTE` em `CalculoDosConflitos` (só viagens programadas; um por motorista; quando o motorista também não pode dirigir, vale o conflito de 015a/016b, que já cita as mesmas viagens), sugestão própria em `CalculoDosCandidatos` (mesma ordem e a regra de não repetir sugerido), motivo "Escala: motorista ausente" no `TrocasNaEscala` e no `EscalaController`, assunto `motorista-<id>` no Início, "em afastamento" na disponibilidade da 018d.
- **Seed:** o gerador `scripts/gerar_seed_escala.py` passa a recomeçar a demonstração na virada do dia (ADR-030): apaga na IML as ausências registradas pela tela e as entradas delas no histórico dos motoristas, e volta as da massa ao original (sem cancelamento, versão 0).
- **Frontend:** aba "Ausências" na ficha (`?aba=ausencias`), com os grupos, os estados e as ações por perfil; painel lateral "Registrar ausência" / "Editar ausência" com o aviso da RN-12; confirmação "Cancelar …" com motivo; chip no alto da ficha; histórico com as entradas das ausências; tipos da Escala com o conflito e o afastamento novos.
- **Riscos:** os testes da 015a/015b com a massa não podem mudar (CA-5): os cenários novos rodam num banco próprio, com a massa reposta antes de cada teste. A sugestão do CA-3 depende da ordem dos conflitos (CF-2 às 06:05 leva Adriano Gomes).

## Notas do dev
Branch: `demanda/034-motoristas-folgas-ferias-e-afastamentos`. Migração **V48** (`V48__ausencias_registrar_editar_cancelar.sql`).

**Como testar à mão** (perfil local, seed da IML):
1. `diretor.lessa@exemplo.com.br` › Cadastros › Motoristas › Rafael Freitas: chip "Férias até 20/10/2026" no alto; aba **Ausências** (ou `?aba=ausencias`) com "Férias · 21/09/2026 a 20/10/2026 · 30 dias · Em curso".
2. `julio.ramos@exemplo.com.br` › Thiago Santos › Ausências › "Registrar ausência" › Folga, início hoje (o fim se preenche): aparece o aviso das viagens 015 e 036. Salvar. A escala ganha o conflito "Thiago Santos está de folga…" com a sugestão de Anderson Rodrigues; "Aplicar sugestão nas 2 viagens" troca as duas com o motivo "Escala: motorista ausente".
3. Na ficha, "Cancelar" pede o motivo; a folga fica riscada em "Ver anteriores" e o conflito some. O "Histórico de alterações" (aba Resumo) mostra "Registrou folga: …", "Alterou…" com uma linha por campo e "Cancelou…" com o motivo.
4. `patricia.moura@exemplo.com.br` vê a aba sem botões; `edson.pires@` não abre motoristas.

**Testes por CA:**
- CA-1: `AusenciasComOSeedTest.ca1_…`; `ficha-do-motorista-034.spec.ts` (chip, `?aba=ausencias`, endereço); `aba-ausencias.spec.ts` (CA-1).
- CA-2: `AusenciasComOSeedTest.ca2_…`; `painel-da-ausencia.spec.ts` (aviso e "Salvar"); `TextosDasAusenciasTest.rn12_…`; histórico em `ficha-do-motorista-034.spec.ts`.
- CA-3: `AusenciasComOSeedTest.ca3_…`; `CalculoDosConflitosTest.ca3_034_…`, `rn10_034_…`; `CalculoDosCandidatosTest.ca3_034_…`, `rn11_034_…`.
- CA-4: `AusenciasComOSeedTest.ca4_…`; `CalculoDosCandidatosTest.ca4_034_…`.
- CA-5: `AusenciasComOSeedTest.ca5_…` e os testes da 015a/015b com a massa sem mudança (`EscalaComOSeedTest`, `TrocasNaEscalaComOSeedTest`).
- CA-6: `AusenciasComOSeedTest.ca6_…` (3 testes); `painel-da-ausencia.spec.ts` (em curso); `modal-cancelar-ausencia.spec.ts`; `aba-ausencias.spec.ts` (anteriores sem ações).
- CA-7: `AusenciasComOSeedTest.ca7_…`; `AusenciasApiTest.ca7_…` (desativado); `painel-da-ausencia.spec.ts` (mensagens na tela).
- CA-8: `AusenciasComOSeedTest.ca8_…`; `painel-da-ausencia.spec.ts` (409 com o painel aberto).
- CA-9: `AusenciasComOSeedTest.ca9_…`; `AusenciasApiTest.ca9_…` (perfil motorista); `aba-ausencias.spec.ts` e `ficha-do-motorista-034.spec.ts` (sem botões).
- CA-10: `AusenciasApiTest.ca10_…`; `CatalogoRlsTest` (a tabela continua no catálogo).
- CA-11: `aba-ausencias.spec.ts` (esqueleto, erro, sem conexão, "Tentar de novo"); `ficha-do-motorista-034.spec.ts` (o erro não derruba a ficha); `painel-da-ausencia.spec.ts` (falha ao salvar).
- RN-16 (histórico na mesma transação): `AusenciaComFalhaNoHistoricoTest`.

**Decisões:**
- O módulo `motoristas` é o dono da `ausencia_motorista` e abre `motoristas.AusenciasDosMotoristas` (só as não canceladas). A `escala` deixou de ler a tabela por SQL. O aviso da RN-12 usa `ViagensDaEmpresa.doPeriodo` (`motoristas` → `viagens`, sem ciclo).
- Motorista ausente que também não pode dirigir (documento ou problema avisado) fica com um conflito só, o da 015a/016b, que já cita as mesmas viagens. O conflito do ausente usa o id `motorista-<id>`, que também é o `assunto` no Início.
- Textos [HIPÓTESE] não dados na demanda: "Escolha o tipo.", "Use até 200 caracteres.", "Informe uma data válida (dd/mm/aaaa).", "O motivo precisa ter pelo menos 3 caracteres." (motivo do cancelamento com 1 ou 2 letras), "Com a ausência em curso, só o fim e o motivo ou observação podem mudar.", "Ausência não encontrada." e, na sobreposição de um dia só, "folga em 06/10/2026".
- O histórico grava a frase pronta em `detalhe.resumo` e os campos já formatados ("Folga", "20/10/2026"), para a ficha só montar as linhas. Registrar e editar são `alteracao`; cancelar é `cancelamento`, com o motivo.
- Editar e cancelar uma ausência de motorista desativado continua permitido (RN-4 só fala de ausência nova).
- Seed: na virada do dia, o seed das ausências apaga, só na IML, as registradas pela tela e as entradas delas no histórico dos motoristas, e volta as da massa ao original (como o seed das viagens, ADR-030). O gerador `scripts/gerar_seed_escala.py` foi atualizado.
- Chip "cinza-azulado" com tokens novos (`--mv-ausencia-fundo` e `--mv-ausencia-texto`).

**Débitos e limites:**
- O CA-11 a 390 px foi coberto pela largura do painel (`min(620px, 100vw)`), da confirmação (`calc(100vw - 32px)`) e pelas regras de `max-width: 600px`. O teste de componente roda em jsdom, sem layout, então não mede a largura. Falta conferir num navegador (ponta a ponta ou à mão).
- A V47 está reservada para a 016c: se ela entrar depois desta, o Flyway precisa aceitar a fora de ordem ou a 016c renumera.
- O aviso da RN-12 lê as viagens do período inteiro da empresa (até 366 dias) e filtra pelo motorista. Serve para a massa; com muito volume, vale uma consulta por motorista na API das viagens.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
