---
id: 016c
titulo: Ver a solução sugerida para um problema, aplicá-la, dar o problema como resolvido e ligá-lo à ocorrência e ao conserto
status: em_revisao
prioridade: MVP
depende_de: [016b, 015b, 024c, 023, 016a, 014a]
telas: ["prompts-design.md A2 'Solução sugerida' (viagens afetadas, substituto com motivo, opções marcadas, 'Resolver agora' e 'Só registrar', cenários A, B e C)", "PROMPT-DESIGN A1 (quebra OC-0405 com 'Ver OS'), A2 (conflitos), A8 (detalhe da OS: 'vínculo com a ocorrência de origem'), A9 (Alertas), B3 (Ocorrências)", "docs/polimento.md: Início, item da quebra com 'Ver ordem de serviço' (023b)", "Mapa.html (não acessível nesta sessão; conferir no PR, polimento.md linha 11)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 016c — Ver a solução sugerida para um problema, aplicá-la, dar o problema como resolvido e ligá-lo à ocorrência e ao conserto

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 016b cria a Pendência e o "Avisar um problema", mas o aviso ainda só **registra**. O que faz o diretor largar o papel é o sistema **sugerir a solução** (quem cobre, qual ônibus, que mensagem mandar) e **lembrar o histórico** (HANDOFF §1, item 6). No roteiro da demo (HANDOFF §10), depois de "1009 · quebrou · não roda" vem "usar o 1007 nas 3 viagens, com a prévia do WhatsApp para os motoristas e o RH da Ferrovale → enviar", e depois "o conserto com a Oficina".

Também falta fechar o ciclo: hoje um aviso não termina nunca (a 016b só tem Aberta e Em andamento), e a ocorrência OC-0405 não está ligada à OS-0241. Por isso o Início mostra a quebra com "Ver ocorrência", e não com "Ver ordem de serviço" como no design (item "023b" do `docs/polimento.md`, seção "Depende de outra demanda").

Esta é a segunda parte da 016 (ver a divisão e a tabela "Como as telas que já existem passam a ler as pendências" na 016b). Ela entrega:
- a tela **"Solução sugerida"** e o botão **"Resolver agora"**, usando a sugestão de substituto e a troca da **015b**, e a abertura de OS da **024c**;
- **dar como resolvido** e **cancelar** o aviso, com histórico;
- a **ligação pendência ↔ ocorrência ↔ OS**, com o seed do 1009, que cobre o item 023b do polimento;
- a categoria **"Problema"** na tela de Alertas (design A2).

## Objetivo
Depois de avisar um problema, quem está na gestão vê o que ele afeta hoje e a troca sugerida, aplica tudo com um clique ("Resolver agora"), depois dá o problema como resolvido, e a Home, a Escala, Alertas, Ocorrências e Manutenção contam a mesma história, com o conserto ligado à ocorrência.

## Histórias
- Como diretor, depois de avisar que o 1009 quebrou, quero ver "usar o 1007 nas 3 viagens" já pronto, com as mensagens para os motoristas e para o cliente, para resolver em um clique o que hoje me toma meia hora de telefone.
- Como tráfego, quando um motorista falta, quero que o sistema me diga qual folguista pode cobrir e por quê.
- Como diretor, quando o pneu fura de manhã e o ônibus só roda ao meio-dia, quero que o sistema me diga até que horas dá para consertar sem mexer na escala.
- Como manutenção, quero abrir o conserto direto do aviso, para a OS nascer ligada ao problema.
- Como diretor, quero dar o problema como resolvido, dizendo o que foi feito, para ele sair da minha lista e ficar no histórico.
- Como diretor, quero clicar na quebra do Início e cair na ordem de serviço do conserto.

## Regras de negócio

**Solução sugerida**
- **RN-1** **Onde aparece:** a tela "Solução sugerida" substitui o fechamento da 016b (RN-6 da 016b) logo depois do passo 3, com a parte "Quem cuida?" e o prazo embaixo, como no design. Também abre pelo botão **"Ver solução sugerida"** no painel de um aviso aberto (para quem clicou em "Só registrar" antes, e para o aviso do 1009 que vem do seed). _(fonte: prompts-design A2; botão no painel: [HIPÓTESE])_
- **RN-2** **Viagens afetadas hoje:** as viagens de D do ônibus ou do motorista do aviso, **programadas**, com saída prevista depois de agora, em ordem de saída:
  - aviso que **impede rodar**: todas elas;
  - aviso que **roda**, na categoria **Ar-condicionado**: só as viagens cujo contrato exige ar-condicionado (014a, `Exigencias.arCondicionado`), com o aviso "O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado." [fonte: prompts-design A2, cenário C];
  - qualquer outro aviso que roda: nenhuma.

  Viagem **em andamento** do mesmo alvo aparece numa linha à parte, sem troca: "Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto." (HANDOFF §6, regra 4). Sem viagens afetadas: "Nenhuma viagem de hoje é afetada.", e a tela só oferece "Só registrar". _(fonte: prompts-design A2; HANDOFF §6, regras 2 e 4)_
- **RN-3** **Conserto rápido:** nas categorias **Pneu furado** e **Precisa abastecer**, se a primeira viagem afetada sai daqui a **mais de 2 horas**, a tela diz "Nenhuma viagem afetada se resolvido até 12:05" (saída da primeira viagem menos 30 minutos), a opção "Trocar nas viagens afetadas" vem **desmarcada**, e o prazo vem preenchido com esse horário, se estiver vazio. Nas outras categorias, ou com menos de 2 horas, "Trocar" vem marcada. _(fonte: prompts-design A2, cenário B "Nenhuma viagem afetada se o pneu for trocado até 12:15"; 2 horas, 30 minutos e as categorias: [HIPÓTESE], P-1)_
- **RN-4** **Substituto sugerido:** é o da **015b**, com a mesma regra e o mesmo texto de motivo (HANDOFF §6, regra 5: livre no horário, tipo compatível, documentos em dia, idade máxima e ar-condicionado do contrato, pronto). A tela mostra **um substituto para todas as viagens afetadas** quando um só atende todas ("Usar o ônibus 1007 nas 3 viagens"); senão, um por viagem. Sem nenhum que atenda: "Nenhum ônibus livre atende estas viagens. Troque pela Escala." (ou "Nenhum motorista livre…") com o link para `/escala`, e a opção "Trocar" fica indisponível. Esta demanda **não** cria outra regra de sugestão. _(fonte: HANDOFF §6, regra 5; PROMPT-DESIGN A2 e §11 CF-1; prompts-design A2; "um para todas": [HIPÓTESE])_
- **RN-5** **Opções**, cada uma com uma caixa de marcar e o que vai acontecer:
  1. **"Trocar nas viagens afetadas"** (RN-3 diz se vem marcada);
  2. **"Avisar os motoristas pelo WhatsApp"**, marcada quando há troca, com a prévia de cada mensagem: a mesma prévia e o mesmo envio de "Enviar alterações" da **015b**;
  3. **"Avisar o cliente"**, marcada quando há troca, com a prévia para o contato do cliente de cada contrato afetado (014a: nome e telefone do contato), pelo mesmo canal da 015b. Texto [HIPÓTESE, do cenário A]: "Olá, Diego. A viagem das 07:05 da linha 401 sai no horário, com o motorista Adriano Gomes." ou "Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus 1007.";
  4. **"Abrir o conserto na oficina"**, só para aviso de ônibus, marcada na categoria **Quebrou / não liga** [HIPÓTESE] e desmarcada nas outras. Cria uma OS pela abertura da **024c**: corretiva, o ônibus do aviso, "impede rodar" igual ao do aviso, oficina Própria (pode trocar), descrição "<categoria>: <observação>", ligada ao aviso (RN-11). Se o aviso já tem OS ligada, a opção vira o texto "Conserto já aberto: OS-0241 (em diagnóstico)." com o link.

  Cada opção só aparece para quem pode fazer aquilo (RN-16). _(fonte: prompts-design A2; HANDOFF §10, passos 4 e 5)_
- **RN-6** **Botões:** **"Resolver agora"** (principal) faz, **numa transação só**, o que está marcado: as trocas (015b), a OS (024c) e a gravação do aviso com o responsável e o prazo (ou a atualização, quando aberto pelo painel). Se qualquer parte falhar, nada fica gravado. As mensagens saem depois da gravação, pelo envio da 015b. **"Só registrar"** grava o aviso como na 016b, sem trocar, sem mensagem e sem OS. "Resolver agora" **não** dá o aviso como resolvido: o ônibus continua quebrado até alguém dizer que resolveu (RN-8). Ao terminar, a mensagem "Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados, conserto aberto (OS-0242)." [HIPÓTESE no texto], com o link "Ver o aviso". _(fonte: prompts-design A2; tudo ou nada: [HIPÓTESE], no padrão da ADR-026 e da 024b RN-9; P-5)_
- **RN-7** **Escala de hoje mudou enquanto a tela estava aberta** (outra pessoa já trocou uma das viagens): a troca da 015b recusa como ela recusa na Escala, e a tela recalcula a solução com "A escala mudou. A solução foi atualizada." Nada é gravado. _(fonte: [HIPÓTESE], mesmo padrão da edição simultânea da 016b RN-9)_

**Resolver e cancelar**
- **RN-8** **"Dar como resolvido"**, no painel de um aviso aberto: modal com "O que foi feito?", obrigatório, de 3 a 300 caracteres (ex.: "Pneu trocado na garagem às 09:40."). Ao confirmar: status **Resolvida**, com quem e quando; o aviso **deixa de impedir rodar** (a Escala, a ficha e o cartão Frota voltam ao que as outras fontes dizem); o item some da Home e a linha some de Alertas. Se o ônibus tem OS ligada ainda aberta, a mensagem é "Aviso resolvido. O ônibus 1009 continua na oficina até a OS-0241 ser concluída."; senão, "Aviso resolvido.". Sem o texto: 422 "Conte o que foi feito." [HIPÓTESE]. _(fonte: HANDOFF §7 "resolver → histórico"; textos e limites: [HIPÓTESE])_
- **RN-9** **"Cancelar aviso"**, para aviso dado por engano: modal "Cancelar este aviso?" com o texto "O aviso sai das listas e fica no histórico, com o motivo. Nada é apagado." e o motivo obrigatório, de 3 a 300 caracteres. Ao confirmar: status **Cancelada**, com os mesmos efeitos da RN-8. Sem motivo: 422 "Informe o motivo." pelo mecanismo da 003 (`Auditoria.exigirMotivo`). Trocas e OS já feitas pelo "Resolver agora" **não** são desfeitas: o modal avisa "As trocas e o conserto já feitos continuam valendo." quando houver. _(fonte: ADR-010; PROMPT-DESIGN §4.6; [HIPÓTESE] no texto)_
- **RN-10** **Aviso resolvido ou cancelado** não muda mais: o painel mostra "Resolvido por Edson Pires · 06/10/2026, 09:45: Pneu trocado na garagem às 09:40." ou "Cancelado por … · Motivo: …", sem os botões de ação. Resolver ou cancelar de novo, trocar responsável ou assumir respondem 409 "Este aviso já foi resolvido." (ou "…cancelado."). Reabrir fica fora (ver "Fora do escopo"). _(fonte: [HIPÓTESE])_

**Ligação com ocorrência e OS (item 023b do polimento)**
- **RN-11** **Migração** (próxima livre na `main` no momento do PR; a maior hoje é a V33):
  - a pendência ganha a **ocorrência** (opcional; no máximo uma pendência por ocorrência) e a **OS** (opcional);
  - a ocorrência ganha a **OS** por referência, preenchida a partir do texto `os` da V23 pelo número da OS da mesma empresa ("OS-0241" → OS 241). Depois disso, o texto deixa de ser a fonte: a API devolve o número e o id a partir da referência. O dev decide se a coluna de texto sai na mesma migração e registra nas notas;
  - o banco **recusa** ligar registros de empresas diferentes (pendência de B com ocorrência ou OS de A; ocorrência de B com OS de A).

  _(fonte: 023 RN-3 e "Fora do escopo" ("ligar ao usuário e à OS fica para a 023b"); 024 RN-5; HANDOFF §5 "OrdemServico ligada a uma Pendencia")_
- **RN-12** **Seed** (perfil `local`, gerado por script como os anteriores; rodar de novo gera o mesmo arquivo): uma pendência na IML para o **1009**: problema, manual, **Quebrou / não liga**, impede rodar, **Em andamento**, responsável **Tráfego · Júlio Ramos**, avisada por Júlio Ramos em D às 05:29, observação "Pane elétrica: não ligou após a parada no ponto 2 (Av. Babita Camargos, 800).", ligada à **OC-0405** e à **OS-0241**. A OC-0405 fica ligada à OS-0241 pela migração (RN-11). O seed não grava histórico para ela: o painel mostra "Nenhuma mudança registrada no sistema." até a primeira ação. _(fonte: massa OC-0405 (`os_id`, `responsavel`, histórico às 05:29) e OS-0241 (`origem` "ocorrência OC-0405"); autor e hora: [HIPÓTESE], o "registrado por" da massa é "motorista (app)", que não é usuário)_
- **RN-13** **Ocorrências (023)**, para ocorrência ligada a uma pendência:
  - **status** e **responsável** vêm da pendência, na lista, nos filtros, no contador e no detalhe: Aberta → "Aberta"; Em andamento → "Em tratamento"; Resolvida → "Resolvida"; Cancelada → o status gravado na ocorrência [HIPÓTESE]. Responsável no formato da 023: "Júlio Ramos (tráfego)", ou só "Tráfego" sem pessoa;
  - o detalhe ganha "Aviso: Em andamento · Júlio Ramos (tráfego)" com o link para `/pendencias/<id>`, e a **OS vira link** para `/manutencao/os/<id>` ("OS-0241 · em diagnóstico");
  - ocorrência **sem** pendência continua exatamente como na 023 (as outras 5 do seed).

  Com o seed, a lista continua "6 ocorrências · 3 abertas" e a OC-0405 continua "Em tratamento" com "Júlio Ramos (tráfego)" (023, CA-1). _(fonte: ADR-006 "visões da pendência"; 023)_
- **RN-14** **Detalhe da OS (024)**: quando uma ocorrência ou um aviso aponta para a OS, a origem vira link: "Ocorrência OC-0405 (quebra em viagem)" para `/ocorrencias/<id>`, ou "Aviso: quebrou / não liga" para `/pendencias/<id>`. Sem ligação, a origem continua o texto da 024. O **painel do aviso** mostra "Ocorrência OC-0405" e "Conserto OS-0241 · Em diagnóstico", com os links. _(fonte: PROMPT-DESIGN A8 "vínculo com a ocorrência de origem")_
- **RN-15** **Home, item da quebra** (ADR-027; resolve a linha "Início · item da quebra" do `docs/polimento.md`):
  - ocorrência ligada a uma pendência **não gera mais item próprio** (023): o item vem da pendência, e a quebra aparece **uma vez só**;
  - pendência ligada a uma ocorrência usa o rótulo e a frase da ocorrência (023): "Quebra · em tratamento", "Ônibus 1009 quebrou na linha 302 às 05:28.", severidade `CRITICO`;
  - com OS ligada, a frase ganha "Conserto: OS-0241, em diagnóstico." e a ação passa a ser **"Ver ordem de serviço"**, com a rota `/manutencao/os/<id>`; sem OS, a ação é a da 016b ("Ver o aviso");
  - pendência sem ocorrência continua com o item da 016b (RN-14 da 016b), e ganha a mesma frase do conserto quando tem OS.

  _(fonte: PROMPT-DESIGN A1 "a ocorrência de quebra (OC-0405), com o botão 'Ver OS'"; polimento.md; 023 "Cartão na Home")_

**Alertas (016a)**
- **RN-16** **Categoria "Problema"** na tela de Alertas, no sino e no cartão 4 do Início, que usam a mesma contagem (016a):
  - o chip **"Problema"** entra nos filtros de categoria, logo depois de "Documento", e funciona;
  - cada aviso **aberto** que o perfil vê é uma linha: "Quebrou / não liga — ônibus 1009" ou "Motorista faltou — Thiago Santos", o chip "problema", à direita "Em andamento · Júlio Ramos (tráfego)" (ou "Aberta · Oficina") e "avisado às 05:29" (hoje) ou "avisado em 05/10/2026", e o link **"Ver o aviso"**;
  - grupo: aviso que **impede rodar** em **Vencido** (o subtítulo "bloqueia nova viagem" é o que ele faz); aviso que **roda** em **Atenção**. Dentro do grupo, os avisos vêm depois dos documentos, do mais antigo para o mais novo;
  - a manutenção vê só os avisos de ônibus (016b, RN-15).

  Com o seed, o diretor passa a ver **3 · 2 · 3 · 0** e o sino **8**; a manutenção, **2 · 1 · 2 · 0** e o sino **5**. Os testes da 016a com os números do seed mudam de lado. _(fonte: prompts-design A2 "na página de Alertas, como item do tipo 'problema' (adicione 'problema' aos filtros de categoria), com status 'Em andamento · [responsável]'"; grupos: [HIPÓTESE], P-2)_

**Perfis**
- **RN-17** Quem faz o quê (o resto segue a 016b, RN-15):

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver a solução sugerida | sim | sim | sim | sim | só aviso de ônibus |
  | Trocar nas viagens e avisar motoristas e cliente | conforme a 015b | conforme a 015b | não | conforme a 015b | não |
  | Abrir o conserto (OS) | conforme a 024c | conforme a 024c | conforme a 024c | conforme a 024c | conforme a 024c |
  | Dar como resolvido e cancelar | sim | sim | sim | sim | só aviso de ônibus |

  - Quem não pode uma opção não a vê; se sobrar nenhuma, a tela mostra as viagens afetadas, o substituto e só "Só registrar". Pela API, pedir uma opção sem permissão responde 403 em `ProblemDetail` pt-BR, e nada é gravado (nem as outras opções do mesmo pedido).
  - `motorista` e `cliente`: 403 em todas as rotas, como na 016b.

  _(fonte: PROMPT-DESIGN §3 "administrativo: tudo, menos edição de escala e de OS"; "manutenção: sem escala" (015a, RN-8); permissões de troca e de OS: as da 015b e da 024c, sem regra nova aqui)_

**Histórico e formatos**
- **RN-18** **Histórico do aviso** (003; 016b, RN-16), com os novos textos [HIPÓTESE]:

  | Ação | Texto |
  |---|---|
  | Resolver agora | "Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados · cliente avisado · conserto aberto: OS-0242" (só o que foi feito) |
  | Dar como resolvido | "Status: Em andamento → Resolvida", "O que foi feito: Pneu trocado na garagem às 09:40." |
  | Cancelar | "Status: Aberta → Cancelada", "Motivo: avisado no ônibus errado." |

  Cada troca também entra no **histórico da viagem**, como na 015b, e a OS nova tem a entrada de abertura da 024c. _(fonte: HANDOFF §6, regra 13; PROMPT-DESIGN A2 "toda troca entra no histórico da viagem")_
- **RN-19** Formatos pt-BR: dd/mm/aaaa, HH:mm 24 h, fuso `America/Sao_Paulo`, "ônibus 1007", "OS-0241". _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
"D" é o dia de hoje em `America/Sao_Paulo`; nos testes, `movia.dia_da_massa` = 06/10/2026, com o relógio às **06:40**. Usuários do seed da IML. Cada CA parte do seed desta demanda sem alterações (com a pendência do 1009 da RN-12).

**A quebra do 1009 (roteiro da demo, HANDOFF §10)**
- **CA-1** (Início com "Ver ordem de serviço") Dado `diretor.lessa@exemplo.com.br` no Início, Então "Precisa de você agora" tem **um** item da quebra: "Quebra · em tratamento", laranja, "Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico." e "Ver ordem de serviço". Quando clica, Então abre `/manutencao/os/<id da OS-0241>`. O conflito do 1009 na escala continua num item à parte ("Bloqueante · escala"). Dado `edson.pires@exemplo.com.br`, Então vê o mesmo item da quebra e não vê o da escala.
- **CA-2** (solução do 1009) Dado o diretor no painel do aviso do 1009, Quando clica em "Ver solução sugerida", Então vê:
  - as viagens afetadas 031 (14:10), 034 (15:05) e 051 (23:53);
  - "Usar o ônibus 1007 nas 3 viagens" com o motivo da 015b;
  - "Trocar nas viagens afetadas", "Avisar os motoristas pelo WhatsApp" (Bruno Carvalho e Vinícius Lima) e "Avisar o cliente" (Sílvia Rangel, Metalúrgica Ferrovale) marcadas, cada uma com a prévia;
  - "Conserto já aberto: OS-0241 (em diagnóstico)." no lugar da opção de conserto;
  - "Quem cuida?" com "Tráfego · Júlio Ramos".
- **CA-3** (Resolver agora) Dado a tela do CA-2, Quando o diretor clica em "Resolver agora", Então:
  - as viagens 031, 034 e 051 passam para o 1007, cada uma com a entrada da troca no histórico da viagem (015b);
  - as mensagens saem pelo envio da 015b;
  - a Escala perde o CF-1 ("2 bloqueantes"), e o Início perde o item "Bloqueante · escala" do 1009, mas mantém o item da quebra (CA-1);
  - o aviso continua **Em andamento**, e o histórico dele ganha "Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados · cliente avisado";
  - o 1009 continua "Na oficina" pela OS-0241.

  Dois cliques seguidos em "Resolver agora" fazem as trocas uma vez só.

**Cenários do design (A, B e C)**
- **CA-4** (A, motorista faltou) Dado `julio.ramos@exemplo.com.br`, Quando avisa "Motorista faltou" para Thiago Santos, Então a solução mostra 015 (07:05) e 036 (18:05), o substituto da 015b com o motivo (o design sugere o folguista Adriano Gomes; se o desempate da 015b der Anderson Rodrigues, vale a 015b), "Trocar" marcada, a prévia para o substituto e a prévia "Olá, Diego. A viagem das 07:05 da linha 401 sai no horário, com o motorista <substituto>." para Diego Furtado (Atlas Log). Quando clica em "Resolver agora", Então 015 e 036 passam para o substituto, o conflito do Thiago some da Escala, e o aviso fica gravado como **Em andamento** com "Tráfego · Júlio Ramos" (ele marcou "Eu").
- **CA-5** (B, pneu furado, conserto rápido) Dado o diretor, Quando avisa "Pneu furado" no micro 1014, "Não", Então a solução mostra 019 (12:35), 025 (13:25) e 045 (21:45), "Nenhuma viagem afetada se resolvido até 12:05", "Trocar" **desmarcada**, "Abrir o conserto na oficina" desmarcada, e o prazo preenchido com hoje às 12:05. Quando clica em "Só registrar", Então o aviso fica Aberto, com a Oficina e o prazo de 12:05, e nada muda nas viagens. Com o relógio às 10:40 (menos de 2 horas para a 019), Então "Trocar" vem marcada e a frase do conserto rápido não aparece.
- **CA-6** (C, ar-condicionado, roda) Dado o diretor, Quando avisa "Ar-condicionado" no ônibus 1003, "Sim", Então a solução mostra "O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.", as viagens 022 (13:05), 028 (14:05), 042 (21:05) e 048 (22:05), a linha "Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto.", o substituto da 015b (o design sugere o 1010) e "Trocar" marcada. Dado o mesmo aviso no micro 1014 (Laticínios Vertente, sem exigência de ar), Então "Nenhuma viagem de hoje é afetada." e só "Só registrar".
- **CA-7** (sem substituto) Dado um teste em que nenhum ônibus livre atende as viagens do 1014, Quando o diretor vê a solução de "Quebrou / não liga" no 1014, Então aparece "Nenhum ônibus livre atende estas viagens. Troque pela Escala." com o link para `/escala`, e "Trocar" está indisponível.

**Conserto (OS)**
- **CA-8** (abrir o conserto) Dado o diretor, Quando avisa "Quebrou / não liga" no ônibus 1004, "Não", deixa "Abrir o conserto na oficina" marcada e clica em "Resolver agora", Então uma OS nova é criada pela 024c (corretiva, 1004, impede rodar, oficina Própria, descrição "Quebrou / não liga: <observação>"), aparece na coluna Aberta do kanban, e o painel do aviso mostra "Conserto OS-<nº> · Aberta" com o link. O detalhe da OS mostra a origem "Aviso: quebrou / não liga" com o link para o aviso. O cartão Frota conta o 1004 **uma vez** em "na oficina".
- **CA-9** (tudo ou nada) Dado um teste em que a abertura da OS falha depois das trocas, Quando o diretor clica em "Resolver agora" com troca e conserto marcados, Então nenhuma viagem muda, nenhuma OS nem aviso são gravados, nenhuma mensagem sai, e a tela mostra "Não foi possível aplicar a solução agora. Nada foi alterado." com as escolhas mantidas.

**Resolver e cancelar**
- **CA-10** (dar como resolvido, com OS aberta) Dado o painel do aviso do 1009, Quando o Edson clica em "Dar como resolvido", escreve "Ônibus rebocado; o conserto segue na OS-0241." e confirma, Então:
  - aparece "Aviso resolvido. O ônibus 1009 continua na oficina até a OS-0241 ser concluída.";
  - o painel mostra "Resolvido por Edson Pires · 06/10/2026, 06:40: …", sem botões;
  - o histórico ganha "Status: Em andamento → Resolvida" e "O que foi feito: …";
  - a OC-0405 passa a **Resolvida** na lista de Ocorrências ("6 ocorrências · 2 abertas"), e o item da quebra some do Início;
  - Alertas volta a 2 · 2 · 3 · 0 e o sino a 7 (diretor);
  - o 1009 continua "Na oficina" pela OS-0241, e o CF-1 continua na Escala.

  Sem o texto, Então 422 "Conte o que foi feito.", e nada muda. Resolver de novo pela API: 409 "Este aviso já foi resolvido.".
- **CA-11** (resolver libera o ônibus) Dado o aviso do CA-5 (1014, sem OS), Quando o diretor o dá como resolvido, Então o conflito do 1014 some da Escala, a ficha do 1014 volta para "Na frota", e o cartão Frota volta a "15 de 18 aptos" e "2 na oficina".
- **CA-12** (cancelar) Dado o aviso do CA-5, Quando o diretor clica em "Cancelar aviso", escreve "Avisei no ônibus errado." e confirma, Então o status é **Cancelada**, os efeitos são os do CA-11, e o histórico tem "Status: Aberta → Cancelada" e o motivo. Dado o aviso do CA-4 (com trocas feitas), Então o modal de cancelar mostra "As trocas e o conserto já feitos continuam valendo.", e cancelar não desfaz as trocas. Sem motivo ou com "   ": 422 "Informe o motivo.". Cancelar o aviso resolvido do CA-10: 409.

**Ligações e telas que leem a pendência**
- **CA-13** (Ocorrências) Dado o seed, Quando o diretor abre a OC-0405, Então vê "Em tratamento", "Júlio Ramos (tráfego)", "Aviso: Em andamento · Júlio Ramos (tráfego)" com o link e "OS-0241 · em diagnóstico" como link para a OS. Quando o diretor troca o responsável do aviso para "Oficina · Edson Pires", Então a lista mostra "Edson Pires (manutenção)" na OC-0405. A OC-0406 (sem aviso) continua igual à 023. O detalhe da OS-0241 mostra a origem "Ocorrência OC-0405 (quebra em viagem)" como link. Depois da migração, a OC-0405 aponta para a OS-0241 e as outras 5 ocorrências não apontam para nenhuma OS.
- **CA-14** (Alertas) Dado o diretor em Alertas, Então o resumo é **3 · 2 · 3 · 0**, o sino mostra **8**, e o grupo Vencido tem, depois dos dois documentos, "Quebrou / não liga — ônibus 1009" com o chip "problema", "Em andamento · Júlio Ramos (tráfego)", "avisado às 05:29" e "Ver o aviso". Quando clica no chip "Problema", Então só essa linha aparece. Dado o aviso do CA-6 (1003, roda), Então ele aparece em Atenção. Dado o Edson, Então 2 · 1 · 2 · 0, sino 5, e o aviso do Thiago (CA-4) não aparece para ele. Os números de alertas do cartão 4 do Início são os mesmos do resumo.

**Perfis**
- **CA-15** Dado `patricia.moura@exemplo.com.br` (administrativo), Quando abre a solução do 1009, Então vê as viagens afetadas e o substituto, mas não as opções de trocar e avisar; a opção de conserto segue a 024c; e consegue dar como resolvido e cancelar. Dado o Edson (manutenção) num aviso de ônibus, Então não vê "Trocar" nem "Avisar", e a opção de conserto segue a 024c. Pela API, o administrativo pedir "Trocar" responde 403 e nada é gravado, nem o resto do pedido. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então a solução, "Resolver agora", resolver e cancelar respondem 403.

**Isolamento**
- **CA-16** Dado as empresas A e B, criadas no teste, cada uma com um ônibus com viagem hoje, um ônibus livre, uma ocorrência, uma OS e um aviso, Quando o usuário de B:
  - pede a solução, "Resolver agora", resolver ou cancelar com o id do aviso de A → 404, e nada de A muda;
  - vê a solução do próprio aviso → o substituto nunca é o ônibus livre de A;
  - abre Alertas, Ocorrências, a OS e o Início → nada de A aparece nem é contado.

  Uma ligação de um aviso de B com a ocorrência ou a OS de A, e de uma ocorrência de B com a OS de A, é recusada pelo banco. As colunas novas não mudam o `CatalogoRlsTest` (as tabelas já têm RLS), e o teste continua passando.

**Estados e seed**
- **CA-17** (estados) Dado uma resposta lenta da solução, Então aparecem linhas-esqueleto no lugar das viagens e do substituto, e "Só registrar" já funciona. Dado que o cálculo da solução falha, Então aparece "Não foi possível calcular a solução agora." com "Tentar de novo", e "Só registrar" continua disponível. Dado que a rede cai ao clicar em "Resolver agora", Então a tela continua com as escolhas e mostra "Não foi possível aplicar a solução agora. Verifique sua conexão e tente de novo.". Dado a escala mudada por outra pessoa (RN-7), Então aparece "A escala mudou. A solução foi atualizada." e nada é gravado. _(testes de componente, e um de API para a RN-7)_
- **CA-18** (seed) Dado o seed local, Então a IML tem 1 aviso (o do 1009, RN-12), ligado à OC-0405 e à OS-0241, e o painel dele mostra "Nenhuma mudança registrada no sistema.". Rodar o script de novo gera o mesmo arquivo. A Escala continua com 3 bloqueantes, e o cartão Frota com "15 de 18 aptos" e "2 na oficina" (o 1009 conta uma vez).

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2); formato de placa; moeda.

## Dados de teste
Massa `docs/design/dados-ficticios.json`, carregada pelos seeds anteriores, mais o aviso do 1009 desta demanda (RN-12).

| Registro | Situação em D às 06:40 | Usado em |
|---|---|---|
| Aviso do 1009 (seed): quebrou, não roda, Em andamento, Tráfego · Júlio Ramos, 05:29 | ligado à OC-0405 e à OS-0241 | CA-1 a CA-3, CA-10, CA-13, CA-14, CA-18 |
| OC-0405 (quebra, 1009, viagem 007, linha 302, 05:28) | em tratamento; `os_id` OS-0241 na massa | CA-1, CA-10, CA-13 |
| OS-0241 (1009, corretiva, em diagnóstico, impede rodar; origem "ocorrência OC-0405") | prende o 1009 na oficina | CA-1, CA-2, CA-10, CA-13 |
| Ônibus 1009: viagens 031 (14:10, Bruno Carvalho), 034 (15:05, Vinícius Lima), 051 (23:53, Bruno Carvalho); CF-1 | substituto do design: 1007 | CA-2, CA-3 |
| Thiago Santos: 015 (07:05) e 036 (18:05), linha 401, CT-2025-009 (Atlas Log, contato Diego Furtado) | folguistas livres: Adriano Gomes e Anderson Rodrigues | CA-4 (cenário A) |
| Micro 1014: 019 (12:35), 025 (13:25), 045 (21:45), CT-2025-002 (Laticínios Vertente, sem exigência de ar) | pronto | CA-5, CA-6, CA-7, CA-11, CA-12 (cenário B) |
| Ônibus 1003: 012 em andamento (chega às 06:50); 022 (13:05), 028 (14:05), 042 (21:05), 048 (22:05); CT-2024-007 exige ar-condicionado | substituto do design: 1010 | CA-6 (cenário C) |
| Ônibus 1004 (sem OS aberta) | pronto | CA-8 |
| Metalúrgica Ferrovale, contato Sílvia Rangel | cliente da linha 302 | CA-2 |
| Alertas: 2 · 2 · 3 · 0 e sino 7 (016a) | com o seed desta demanda: 3 · 2 · 3 · 0 e 8; manutenção 2 · 1 · 2 · 0 e 5 | CA-10, CA-14 |

Usuários do seed: `diretor.lessa@exemplo.com.br`, `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `patricia.moura@exemplo.com.br` (administrativo), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: um motorista, as empresas A e B.

## Fora do escopo
- **Regra de sugestão de substituto, troca, prévia e envio das mensagens:** são da 015b. Esta demanda só as chama.
- **Abrir OS** (formulário, numeração, permissões): é da 024c. Concluir a OS **não** resolve o aviso sozinho (P-4).
- **Reabrir** aviso resolvido ou cancelado; **desfazer** o "Resolver agora" (o design pede "Desfazer"; fica na demanda futura "Desfazer nos avisos de rotina", HANDOFF §12).
- Registrar ocorrência nova, editar ocorrência, foto e áudio, exportar a lista de Ocorrências: **023b**. Abrir aviso a partir de uma ocorrência nova também é da 023b, pela API pública do `pendencias`.
- "O sistema percebeu" e "3ª pane do 1009 em 60 dias" (HANDOFF §1, item 6): demanda futura, "desejável" (HANDOFF §7).
- Pendências de prazo, "em andamento com responsável" e "adiar lembrete" nos documentos de Alertas, e o agendador: **017**.
- Troca no meio do trajeto (trechos da viagem, como a 007) e "Afastar após a chegada": 015b / 018b.
- "Diário de hoje" e "Resolvido hoje" na Home; aba "Problemas" na ficha do ônibus; lista própria de avisos no menu.
- Mensagem ao responsável do aviso por WhatsApp ou e-mail; resumo diário (020).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) "Se um pneu fura de manhã e o ônibus só tem viagem ao meio-dia, o senhor já põe outro ônibus ou espera o conserto? Até quanto tempo antes da viagem o senhor espera para decidir?" — quem responde: diretor do cliente-piloto. Até a resposta: 2 horas de folga e 30 minutos antes da saída (RN-3), em constantes fáceis de virar configuração por empresa.
- [ ] **P-2** (bloqueante? não) Os avisos aparecem em Alertas nos grupos Vencido (não roda) e Atenção (roda), e entram no sino e no cartão do Início, que passam a dizer "3 vencidos" com uma quebra no meio. Prefere um grupo próprio "Problemas" acima dos outros? — quem responde: Isabela. **Recomendação:** seguir o design A2 (mesma lista, chip "problema"); trocar no polimento se o diretor estranhar.
- [ ] **P-3** (bloqueante? não) "Quando o senhor troca o ônibus ou o motorista de uma viagem, avisa a empresa cliente? Sempre, ou só quando vai atrasar?" — quem responde: diretor do cliente-piloto. Até a resposta, "Avisar o cliente" vem marcada sempre que há troca, como no design.
- [ ] **P-4** (bloqueante? não) Quando a oficina conclui a OS ligada (024b), o aviso deveria ser dado como resolvido sozinho? — quem responde: Isabela. **Recomendação:** não nesta fase; quem cuida dá como resolvido em um toque, e o painel da OS concluída pode sugerir isso depois.
- [ ] **P-5** (bloqueante? não) "Resolver agora" aplica as trocas, mas não fecha o aviso (o ônibus continua quebrado). O nome do botão pode confundir. — quem responde: Isabela. **Recomendação:** manter o texto do design e deixar claro na mensagem final ("Feito: …") que o aviso continua aberto até o conserto.

## Notas do analista
- **Tamanho estimado:** M (3 dias), **desde que a 015b e a 024c já estejam na `main`** com a sugestão de substituto, a troca, o envio e a abertura de OS chamáveis por outro módulo. Se uma delas ainda não estiver, esta demanda espera: reimplementar a sugestão ou a OS aqui criaria duas regras.
- **Cortes, se apertar, nesta ordem:** (1) a categoria "Problema" em Alertas (RN-16, CA-14), que pode ir para a 017 junto das pendências de prazo; (2) "Avisar o cliente" (RN-5, item 3), se a 015b não tiver mensagem para o cliente; (3) a escala mudada durante a tela (RN-7), ficando a recusa da 015b. A ligação com a ocorrência e a OS (RN-11 a RN-15) não se corta: é ela que tira a quebra duplicada do Início e fecha o item 023b do polimento.
- **Item do polimento coberto:** "Início · item da quebra com 'Ver ordem de serviço' e resumo do texto" (RN-15, CA-1). Ao entregar, o dev tira a linha de `docs/polimento.md`.
- **O que não quebra:** as 5 ocorrências sem aviso, os documentos de Alertas, os conflitos de documento e de oficina e o cartão Frota continuam calculados como antes. Mudam de lado, de propósito: os números do seed na 016a (7 → 8, por causa do aviso do 1009), o item da quebra no `InicioComOSeedTest` (023 CA-7: ação e frase), o texto da OS no detalhe da ocorrência (023 CA-3: vira link) e a origem da OS-0241 (024 CA-2: vira link).
- **Para o dev (não é decisão de stack):** a transação única da RN-6 junta três módulos (escala/viagens pela 015b, manutenção pela 024c e pendências). Cada um precisa oferecer a operação para rodar **na transação de quem chama**, como `DocumentosDosDonos.aplicarNoCadastro` (ADR-026), sem dependência circular; o `ApplicationModules.verify()` confere.
- **Ligação:** 016b (base), 015b (sugestão, troca e envio), 024c (abrir OS), 024b (concluir a OS não mexe no aviso), 023b (ocorrência nova abre aviso), 016a (Alertas), 017 (prazos), 019a/ADR-027 (itens do Início).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Onde fica a solução:** o `escala` já depende de `pendencias` e de `manutencao`; o `pendencias` não pode depender do `escala` (ciclo). Por isso a "Solução sugerida" e o "Resolver agora" ficam no `escala` (`escala.internal.SolucaoSugerida` e `SolucaoController`, rotas `/api/solucao`), que chama na **mesma transação**: a API pública nova `pendencias.AvisosDeProblema` (avisar, trocar quem cuida e registrar a solução aplicada), `TrocasNaEscala.trocar` (015b), `manutencao.AberturaDeOs.abrir` (024c) e o envio da 015c (marcar como enviadas as alterações das viagens trocadas). Candidatos e prévias da mensagem pela mesma regra da 015b/015c (`CalculoDosCandidatos`, `CalculoDoEnvio`), sem regra nova.
- **`pendencias`:** resolver e cancelar (RN-8 a RN-10), 409 nas ações em aviso encerrado, ligação com ocorrência e OS no painel; item do Início da RN-15 (rótulo e frase da ocorrência, "Conserto: OS-0241, em diagnóstico." e "Ver ordem de serviço"); a fonte de Alertas "problema" (`ProblemasNosAlertas`, RN-16); e a API pública `AvisosDasOcorrencias` com o status e o responsável derivados para o módulo `ocorrencias` (texto num lugar só).
- **`documentos`:** `FonteDeAlertas` ganha o perfil (a manutenção só vê avisos de ônibus) e a ordem explícita das fontes (`@Order` lido pelo painel): documentos, preventivas, avisos.
- **`ocorrencias`:** status e responsável vindos do aviso ligado (RN-13), detalhe com o aviso e a OS por referência; a ocorrência ligada a aviso não gera item próprio no Início.
- **`manutencao`:** o detalhe da OS ganha a origem ligada (ocorrência ou aviso) com o link (RN-14).
- **Migração V47** (`V47__pendencia_ocorrencia_e_os.sql`): na `pendencia`, `ocorrencia_id` (única) e `os_id`, o encerramento (quem, quando, o texto) e a marca da solução aplicada; na `ocorrencia`, `os_id` preenchido pelo texto `os` da V23 (empresa por empresa, com o RLS) e a coluna de texto removida. Chaves estrangeiras compostas com `empresa_id` (o banco recusa ligar empresas diferentes). Reversível (comentário no fim).
- **Seed:** `scripts/gerar_seed_pendencias.py` gera `R__viagens_ficticias_pendencias.sql` com o aviso do 1009 (RN-12); o seed das ocorrências passa a gravar a OS por referência.
- **Tela:** a solução no fechamento do "Avisar um problema" ("Só registrar" e "Resolver agora") e num modal aberto pelo painel ("Ver solução sugerida"); "Dar como resolvido" e "Cancelar aviso" no painel; chip e linha "problema" em Alertas; links do aviso e da OS na ocorrência; origem com link na OS.
- **Riscos:** números do seed que mudam de lado (016a, 017a, 019a, 023, 024); a transação única entre três módulos; o 016b em testes de componente que usavam o botão "Avisar".
## Notas do dev
Branch: `demanda/016c-solucao-sugerida-resolver-e-ligacao-com-ocorrencia-e-os`. Migração **V47** (`V47__pendencia_ocorrencia_e_os.sql`; a V46 é da 012).

**Como testar manualmente** (perfil local, seed da IML, D = hoje):
1. Entre como `diretor.lessa@exemplo.com.br`. No Início, "Quebra · em tratamento" aparece uma vez só: "Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico." com "Ver ordem de serviço" (abre a OS-0241, cuja origem é o link "Ocorrência OC-0405 (quebra em viagem)"). O "Bloqueante · escala" do 1009 continua à parte.
2. Alertas: o grupo Vencido ganha "Quebrou / não liga — ônibus 1009" com o chip "problema", "Em andamento · Júlio Ramos (tráfego)", "avisado às 05:29" e "Ver o aviso". O chip "problema" (logo depois de "documento") filtra.
3. No painel do aviso (`/pendencias/<id>`): "Ocorrência OC-0405" e "Conserto OS-0241 · Em diagnóstico", histórico vazio. "Ver solução sugerida": 031, 034 e 051, "Usar o ônibus 1007 nas 3 viagens" com o motivo da 015b, as três opções marcadas com as prévias (Bruno, Vinícius e Sílvia) e "Conserto já aberto: OS-0241 (em diagnóstico).". "Resolver agora": "Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados." e um "Abrir no WhatsApp" por mensagem; a Escala fica com 2 bloqueantes e as alterações já marcadas como enviadas; o aviso continua Em andamento.
4. "Avisar um problema" › Pneu furado › micro 1014 › Não: "Nenhuma viagem afetada se resolvido até 12:05", "Trocar" desmarcada e o prazo às 12:05. "Só registrar" grava como na 016b. Com "Quebrou / não liga" no 1004, "Abrir o conserto na oficina" vem marcada e o "Resolver agora" abre a OS (origem "Aviso: quebrou / não liga", com o link).
5. "Dar como resolvido" e "Cancelar aviso" no painel; o resolvido mostra "Resolvido por … · data: …" sem botões. Resolvendo o aviso do 1009, a OC-0405 passa a Resolvida e o item da quebra sai do Início; o 1009 continua na oficina pela OS-0241.

**CAs e testes** (backend em `backend/src/test/java/br/com/movia/`, frontend em `frontend/src/app/`)
| CA | Teste |
|---|---|
| CA-1 | `escala/internal/SolucaoSugeridaComOSeedTest.ca1_*`; `inicio/internal/InicioComOSeedTest.ca1_*` e `ca5_*`; `ocorrencias/internal/OcorrenciasComOSeedTest.ca7_*`; e2e `ocorrencias.spec.ts` (só leitura) |
| CA-2 | `SolucaoSugeridaComOSeedTest.ca2_*`; `pendencias/solucao-016c.spec.ts` "CA-2" |
| CA-3 | `SolucaoSugeridaComOSeedTest.ca3_*` (inclui os dois cliques: 409 e nada a mais); `solucao-016c.spec.ts` "CA-3" (modal e painel) |
| CA-4 | `SolucaoSugeridaComOSeedTest.ca4_*` |
| CA-5 | `SolucaoSugeridaComOSeedTest.ca5_*` (06:40 e 10:40); `solucao-016c.spec.ts` "CA-5" |
| CA-6 | `SolucaoSugeridaComOSeedTest.ca6_*` |
| CA-7 | `SolucaoSugeridaComOSeedTest.ca7_*`; `solucao-016c.spec.ts` "CA-7" |
| CA-8 | `SolucaoSugeridaComOSeedTest.ca8_*`; `solucao-016c.spec.ts` "CA-8"; `pendencias/ligacoes-016c.spec.ts` "CA-8" |
| CA-9 | `escala/internal/SolucaoComFalhaNaOsTest.ca9_*`; `solucao-016c.spec.ts` "CA-9" |
| CA-10 | `SolucaoSugeridaComOSeedTest.ca10_*`; `solucao-016c.spec.ts` "CA-10" (modal e painel) |
| CA-11 | `SolucaoSugeridaComOSeedTest.ca11_*` |
| CA-12 | `SolucaoSugeridaComOSeedTest.ca12_*`; `solucao-016c.spec.ts` "CA-12" (três) |
| CA-13 | `SolucaoSugeridaComOSeedTest.ca13_*`; `OcorrenciasComOSeedTest.ca3_*`; `ligacoes-016c.spec.ts` "CA-13" e "CA-8 e CA-13" |
| CA-14 | `documentos/internal/AlertasComOSeedTest` e `manutencao/internal/PreventivasNosAlertasComOSeedTest` (números novos); `SolucaoSugeridaComOSeedTest.ca14_*`; `documentos/internal/OrdemDasFontesDeAlertasTest`; `ligacoes-016c.spec.ts` "CA-14" |
| CA-15 | `SolucaoSugeridaComOSeedTest.ca15_*`; `solucao-016c.spec.ts` "CA-15" |
| CA-16 | `escala/internal/SolucaoIsolamentoTest.ca16_*` (inclui a recusa do banco nas três ligações); `CatalogoRlsTest` sem mudança |
| CA-17 | `solucao-016c.spec.ts` "CA-17" (quatro); `SolucaoSugeridaComOSeedTest.ca17_rn7_*` (API) |
| CA-18 | `SolucaoSugeridaComOSeedTest.ca18_*`; `SeedDoDiaTest` (o seed novo entra nos seeds do dia); `solucao-016c.spec.ts` "CA-13 e CA-18"; o script gera o mesmo arquivo (conferido rodando duas vezes: mesmo hash) |

**Decisões**
- **Onde fica a solução:** o `escala` já dependia de `pendencias` e de `manutencao`, e o `pendencias` não pode depender do `escala` (ciclo). Por isso a "Solução sugerida" e o "Resolver agora" ficam em `escala.internal.SolucaoSugerida`, com as rotas `/api/solucao` (rascunho do modal), `/api/solucao/avisos/{id}` (painel) e `POST /api/solucao/aplicar`. O `pendencias` ganhou a API pública `AvisosDeProblema` (ler, avisar, trocar quem cuida e registrar a solução, na transação de quem chama) e `AvisosDasOcorrencias` (status e responsável derivados, para o módulo `ocorrencias`, que passa a depender de `pendencias`). O `pendencias` depende agora também de `documentos` (fonte de Alertas). O `ModulosTest` passa.
- **Transação única:** aviso (ou troca de quem cuida) → trocas da 015b (uma ação por substituto, motivo "Aviso: quebrou / não liga" no histórico de cada viagem) → OS da 024c → marcar como enviadas as alterações das viagens trocadas (015c) → entrada "Solução aplicada: …" no aviso. Qualquer recusa ou falha desfaz tudo. Recusa da troca (409 ou 422) vira 409 "A escala mudou. A solução foi atualizada.", e a tela recalcula.
- **"Avisar os motoristas":** marca como enviadas, pelo registro de envio da 015c, só as alterações pendentes das viagens trocadas (a conta da 015c é por viagem e campo); as de outras viagens continuam pendentes. A resposta traz o texto e o link `wa.me` de cada motorista e do contato do cliente, que a tela mostra no fim ("Abrir no WhatsApp"): o Movia não envia sozinho.
- **Prévia antes da troca:** a mesma conta da 015c (`CalculoDoEnvio`), com as trocas propostas entrando como alterações pendentes e a viagem já com o substituto.
- **Sem viagens afetadas (RN-2):** nenhuma opção aparece, nem o conserto, e só "Só registrar" (como no CA-6). O 1004 do CA-8 tem viagens hoje, então o conserto aparece.
- **Substituto por viagem:** quando nenhum atende todas, o primeiro apto de cada viagem que não esteja escolhido para outra viagem no mesmo horário; se alguma viagem fica sem nenhum, "Trocar" fica indisponível para todas.
- **Coluna `ocorrencia.os`:** sai na V47, depois de preencher `os_id` empresa por empresa. O seed das ocorrências grava a OS pelo id.
- **Divergência no CA-13:** a massa liga também a OC-0402 à OS-0235 (`os_id` na massa e origem "ocorrência OC-0402 (avaria…)" na OS). Segui a RN-11 (preencher pelo texto): a OC-0402 aponta para a OS-0235, e 4 ocorrências ficam sem OS, não 5.
- **Números de Alertas:** com as preventivas da 017a, o diretor vai de 4 · 2 · 4 · 0 (sino 10) para **5 · 2 · 4 · 0 (sino 11)** e a manutenção de 3 · 1 · 3 · 0 (sino 7) para **4 · 1 · 3 · 0 (sino 8)**; no grupo, documentos, preventivas e avisos, em ordem explícita (`@Order` com `FonteDeAlertas.ORDEM_PREVENTIVAS` e `ORDEM_PROBLEMAS`, ordenadas pelo painel), não pela injeção.
- **Mensagem ao cliente [HIPÓTESE]:** viagens da mesma linha e do mesmo substituto numa frase só. No CA-4 (015 e 036, ambas da linha 401), sai "Olá, Diego. As viagens de hoje da linha 401 (07:05 e 18:05) saem no horário, com o motorista Adriano Gomes." (o CA traz a frase do design, que só tinha a 015).
- **Status e responsável da ocorrência ligada:** aviso cancelado mantém os gravados na ocorrência; a ocorrência ligada não gera item próprio no Início em nenhum status do aviso.
- **Textos [HIPÓTESE]:** "Use de 3 a 300 caracteres.", "Aviso cancelado.", "Seu perfil não abre OS.", "Conserto já aberto: OS-0241." (409), "Usar o motorista Adriano Gomes nas 2 viagens", "Folguista: pode dirigir e está livre o dia todo.", "Feito: conserto aberto (OS-0242).", origem da OS "aviso: quebrou / não liga", "Abrir a Escala" como link do "Troque pela Escala.".
- **Constantes da RN-3** (2 horas, 30 minutos, pneu furado e abastecer) em `SolucaoSugerida`, prontas para virar configuração por empresa (P-1).
- **Modal do painel:** o botão secundário é "Fechar" (o aviso já está gravado); "Resolver agora" troca quem cuida só se mudou, com a versão que o painel mostrava.

**Débitos técnicos**
- O seed do aviso volta ao estado da massa a cada dia, mas os avisos criados pela tela em dias anteriores continuam (podem deixar ônibus fora da escala no dia seguinte).
- O "Desfazer" do design fica para a demanda futura (fora do escopo). Concluir a OS não resolve o aviso (P-4).
- Sem ponta a ponta que grave: o "Resolver agora" muda a massa compartilhada; o e2e só confere o item da quebra no Início.
- O texto da frase da ocorrência no Início está em dois lugares (`OcorrenciasNoInicio` e `PendenciasNoInicio`), porque o `ocorrencias` depende de `pendencias` e o contrário criaria ciclo.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/016c-solucao-sugerida-resolver-e-ligacao-com-ocorrencia-e-os.md`.
