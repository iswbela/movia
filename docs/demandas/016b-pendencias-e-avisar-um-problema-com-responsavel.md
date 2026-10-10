---
id: 016b
titulo: Avisar um problema em poucos toques e ter um responsável por ele (a Pendência)
status: em_revisao
prioridade: MVP
depende_de: [003, 006, 013a, 015a, 019a, 024]
telas: ["prompts-design.md A2 'Avisar um problema' (passos 1 a 3 e o seletor 'Abrir pendência para: Eu / Oficina / Tráfego, com prazo')", "prompts-design.md C (ficha do ônibus: botões Editar · Avisar um problema · ⋯)", "PROMPT-DESIGN A1 (faixa Precisa de você agora), A2 (conflitos da escala), A9 ('marcar como em andamento com responsável')", "Mapa.html (não acessível nesta sessão; conferir no PR, polimento.md linha 11)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 016b — Avisar um problema em poucos toques e ter um responsável por ele (a Pendência)

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A Pendência é o conceito central do Movia (HANDOFF §1, item 5; ADR-006). É um problema ou um prazo, com responsável, status e histórico, e Alertas, Escala e Home são formas diferentes de ver essa mesma coisa. Hoje, quando o motorista liga às 5h dizendo que o ônibus não pega, o diretor resolve por telefone e WhatsApp e não anota nada (HANDOFF §2 e §10; contexto.md: "concorrente real é planilha + WhatsApp"). Sem um "avisar problema" rápido, o sistema nasce vazio (HANDOFF §11, "quem coloca o dado").

As telas de hoje (ondas 1 a 4) só **calculam** situações: documento vencido (011a/011b), conflito da escala (015a), ônibus na oficina pela OS (024). Nenhuma delas tem um problema que alguém **avisou**, nem um responsável. Esta demanda cria a Pendência e a primeira forma de alimentá-la.

**Divisão.** A 016 é G no HANDOFF (§12) e foi dividida:
- **016b (esta):** a tabela da pendência, o "Avisar um problema" (3 passos), o responsável com prazo, o painel da pendência com o histórico, e os efeitos de "não roda" na Escala, na ficha do ônibus e na Home;
- **016c** (`016c-solucao-sugerida-resolver-e-ligacao-com-ocorrencia-e-os.md`): a tela "Solução sugerida", resolver e cancelar com histórico, a ligação pendência ↔ ocorrência ↔ OS (que cobre o item "023b" do `docs/polimento.md`) e a categoria "Problema" em Alertas.

### Como as telas que já existem passam a ler as pendências
A regra é **somar uma fonte, sem trocar as que existem**. O que hoje é calculado na leitura continua calculado do mesmo jeito; a pendência é mais uma origem, consultada pela API pública do módulo `pendencias` (PROMPT-DEV §módulos: "`pendencias` — a Pendência, o 'Avisar um problema', a solução sugerida e o agendador de prazos"). Nenhum dado existente é migrado para a tabela nova nesta demanda.

| Tela | Hoje | Com a 016b | Com a 016c | Depois (017) |
|---|---|---|---|---|
| Home, "Precisa de você agora" (019a, ADR-027) | itens de documento (019a), conflitos (015a), quebra OC-0405 (023) | + um item por pendência aberta (RN-14) | o item da quebra passa a vir da pendência ligada à ocorrência, com "Ver ordem de serviço"; a ocorrência ligada deixa de gerar item próprio | prazos com responsável |
| Escala do dia (015a) | conflitos calculados: documento e oficina | + veículo e motorista com pendência que impede rodar (RN-11, RN-12) | a solução sugerida troca nas viagens (015b) e o conflito some | — |
| Ficha do ônibus e cartão Frota (024) | "Na oficina" pela OS | + "Na oficina" pela pendência que impede rodar (RN-13) | — | — |
| Alertas (016a) | documentos calculados | **sem mudança** | + categoria "Problema" com as pendências abertas | documentos e preventiva ganham pendência de prazo ("em andamento" com responsável) |
| Ocorrências (023) | tabela própria, responsável em texto | **sem mudança** | ocorrência ligada a uma pendência mostra o status e o responsável da pendência; OS vira link | — |

## Objetivo
Quem está na gestão aperta "Avisar um problema", escolhe o que aconteceu, com qual ônibus ou motorista e se dá para rodar, define quem cuida e até quando, e o problema passa a aparecer na Home, na Escala e na ficha do ônibus, com o histórico de quem mudou o quê.

## Histórias
- Como diretor, às 05:30 com o telefone na mão, quero avisar "o 1014 está com pneu furado e não roda" em poucos toques, para não esquecer e para a oficina saber.
- Como tráfego, quero avisar que o Thiago Santos faltou, para a escala me mostrar na hora as viagens dele que ficaram sem motorista.
- Como diretor, quero dizer quem cuida do problema (eu, a oficina ou o tráfego) e até quando, para cobrar a pessoa certa.
- Como manutenção, quero assumir um problema de ônibus, para todos saberem que já estou cuidando.
- Como diretor, quero ver no problema quem avisou, quem é o responsável e o que mudou, para não depender da memória.

## Regras de negócio

**A pendência**
- **RN-1** **Tabela `pendencia`** (migração: próxima livre na `main` no momento do PR; a maior hoje é a V33), com `empresa_id`, RLS forçado com política por `movia.empresa_atual()` e índices começando por `empresa_id`. Campos:
  - **tipo:** `problema` ou `prazo`. Nesta demanda só se cria `problema`; `prazo` fica reservado para a 017;
  - **origem:** `manual`, `regra` ou `conflito` (HANDOFF §5). Nesta demanda só `manual`;
  - **categoria** (RN-3);
  - **alvo:** um veículo **ou** um motorista, pelo id (o banco garante exatamente um dos dois). Viagem, contrato e empresa como alvo (HANDOFF §5) ficam para depois;
  - **impede rodar:** sim ou não;
  - **observação:** opcional, até 500 caracteres;
  - **responsável:** papel (RN-6) e pessoa (opcional);
  - **prazo:** data e hora, opcional;
  - **status:** `aberta`, `em_andamento`, `resolvida` ou `cancelada`. Os quatro valores entram no banco desde já; esta demanda usa os dois primeiros, e a 016c, os outros dois;
  - **avisada por** (o usuário da sessão) e **avisada em** (agora);
  - versão, para a edição simultânea (RN-9).

  _(fonte: HANDOFF §5 `Pendencia`; ADR-006; ADR-001; campos e limites: [HIPÓTESE])_
- **RN-2** **Aberta** quer dizer status `aberta` ou `em_andamento`. Só pendência aberta tem efeito (RN-11 a RN-14). _(fonte: [HIPÓTESE], mesma ideia de "abertas" da 023, RN-2)_

**"Avisar um problema"**
- **RN-3** **Passo 1, "O que aconteceu?"**: botões grandes com ícone e texto, escolhidos com um toque, nesta ordem: **Pneu furado · Quebrou / não liga · Ar-condicionado · Motorista faltou · Acidente · Precisa abastecer · Outro**. Os códigos gravados são `pneu_furado`, `quebrou`, `ar_condicionado`, `motorista_faltou`, `acidente`, `abastecer` e `outro`. _(fonte: prompts-design A2, passo 1)_
- **RN-4** **Passo 2, "Com qual ônibus ou motorista?"**: busca por prefixo ou nome, só entre os **ativos**. Antes de digitar, a lista mostra primeiro quem tem viagem programada ou em andamento hoje (design: "sugerindo os ônibus e motoristas da Escala"), depois os demais, por prefixo e por nome. O que aparece depende da categoria:
  - Pneu furado, Quebrou / não liga, Ar-condicionado e Precisa abastecer: **só ônibus** (com o tipo: "ônibus 1009", "micro 1014", "van 1016");
  - Motorista faltou: **só motoristas**;
  - Acidente e Outro: ônibus e motoristas, separados em dois grupos.

  Busca sem resultado: "Nenhum ônibus ou motorista encontrado." [HIPÓTESE no texto]. _(fonte: prompts-design A2, passo 2; separação por categoria: [HIPÓTESE])_
- **RN-5** **Passo 3, "Dá para rodar?"**:
  - ônibus: **Sim** / **Não** ("Não" = impede rodar);
  - motorista, nas categorias Acidente e Outro: a pergunta vira "Ele pode dirigir hoje?", Sim / Não ("Não" = impede rodar);
  - Motorista faltou: a pergunta não aparece, e a pendência **impede rodar** (ele não dirige);
  - em todos: o campo opcional "Observação".

  Ao responder, abre o fechamento (RN-6). "Voltar" em qualquer passo mantém o que já foi escolhido. _(fonte: prompts-design A2, passo 3; motorista: [HIPÓTESE])_
- **RN-6** **Fechamento, "Quem cuida?"** (a parte "Abrir pendência para: Eu / Oficina / Tráfego, com prazo" do design):
  - resumo de uma linha: "Micro 1014 · Pneu furado · Não roda";
  - **responsável**, com três botões: **Eu** · **Oficina** · **Tráfego**, e o link "Outra pessoa", que abre a escolha de papel (Oficina = `manutencao`, Tráfego = `trafego`, Escritório = `administrativo`, Diretor = `diretor`) e, se quiser, da pessoa: usuários **ativos** da empresa com aquele perfil (a equipe Movia não aparece). "Eu" grava a pessoa da sessão e o papel do perfil dela;
  - responsável já marcado pela categoria [HIPÓTESE]: Pneu furado, Quebrou / não liga, Ar-condicionado e Acidente com ônibus → **Oficina**; Motorista faltou, Precisa abastecer e Acidente com motorista → **Tráfego**; Outro → **Eu**;
  - **prazo**, opcional: dia (hoje por padrão) e hora;
  - botão **"Avisar"**.

  Do botão do topo, são três escolhas e "Avisar"; da ficha do ônibus ou do motorista, o passo 2 é pulado (o alvo já vem escolhido). _(fonte: prompts-design A2; HANDOFF §7 "avisar em 3 toques"; padrões e "Outra pessoa": [HIPÓTESE])_
- **RN-7** **Validações**, na tela e de novo na API (422 em `ProblemDetail` pt-BR, com o erro por campo):
  - categoria, alvo e "dá para rodar" obrigatórios;
  - alvo da categoria certa (RN-4), ativo e da empresa da sessão; de outra empresa ou inexistente: 404;
  - observação acima de 500 caracteres: "Use até 500 caracteres.";
  - prazo no passado: "O prazo precisa ser depois de agora.";
  - pessoa sem vínculo ativo na empresa, ou com perfil diferente do papel escolhido: "Escolha uma pessoa da equipe com esse papel.".

  _(fonte: [HIPÓTESE])_
- **RN-8** **Aviso repetido:** se o mesmo alvo já tem pendência aberta da mesma categoria, o fechamento mostra, acima do botão, "Já existe um aviso aberto: pneu furado no micro 1014, às 06:42, com a Oficina." com o link "Ver o aviso". Não impede: "Avisar" grava um novo. _(fonte: [HIPÓTESE]: duas pessoas recebem a mesma ligação)_

**Responsável, status e edição**
- **RN-9** **Painel da pendência**, com endereço próprio (`/pendencias/:id` [HIPÓTESE]), no padrão de painel lateral da casca (Viagens, 018a):
  - título "Micro 1014 · Pneu furado";
  - status com cor, ícone e texto: **Aberta** (cinza) ou **Em andamento** (azul), e o selo **"Não roda"** (vermelho) ou **"Roda"** (cinza) [HIPÓTESE nas cores, seguindo PROMPT-DESIGN §5];
  - o ônibus ou o motorista com link para a ficha;
  - "Avisado por Sr. Lessa · 06/10/2026, 06:42", observação ("—" sem);
  - responsável ("Oficina", "Tráfego · Júlio Ramos", "Eu" vira o nome da pessoa) e o prazo ("até hoje, 12:15" ou "até 07/10/2026, 09:00"; sem prazo, "sem prazo"). Prazo vencido com a pendência aberta: o prazo em vermelho com "venceu às 12:15";
  - botões **"Trocar responsável"** (abre a escolha da RN-6, com o prazo) e **"Assumir"** (grava a pessoa da sessão e o papel do perfil dela, e passa a **Em andamento**). "Assumir" não aparece para quem já é a pessoa responsável numa pendência em andamento;
  - a seção **"Histórico"** (RN-16).

  Quem muda algo leva a versão que a tela mostrava; se outra pessoa mudou antes, a API responde 409 "Este aviso foi alterado por outra pessoa. Os dados foram atualizados." e a tela recarrega o painel. _(fonte: PROMPT-DESIGN A9 "marcar como em andamento com responsável"; prompts-design A2; edição simultânea no padrão da 006/013b; textos: [HIPÓTESE])_
- **RN-10** **Em andamento só com uma pessoa:** a pendência fica Em andamento quando alguém a **assume** ou quando "Trocar responsável" grava uma **pessoa** (não só o papel). Trocar só o papel volta a pendência para **Aberta**. Nesta demanda não há outra forma de mudar o status. _(fonte: PROMPT-DESIGN A9; [HIPÓTESE] na volta para Aberta)_

**Efeitos de "não roda"**
- **RN-11** **Escala, veículo:** veículo com pendência aberta que impede rodar fica **indisponível** no dia (mesma ideia da 015a, RN-2, e HANDOFF §6, regra 2): as viagens de hoje em que ele está (programadas ou em andamento, 015a RN-1) viram conflito bloqueante, e ele vai para o fim de "Livres", esmaecido, como os indisponíveis da 015a (RN-5). Texto [HIPÓTESE]: "Micro 1014 não roda (pneu furado, avisado às 06:42) e continua escalado em 3 viagens: 019 (12:35), 025 (13:25) e 045 (21:45)." Continua **um conflito por veículo** (015a, RN-3): com mais de um motivo, o texto usa o primeiro desta ordem: parado por documento, na oficina pela OS, problema avisado [HIPÓTESE]. O CF-1 do 1009 não muda. _(fonte: HANDOFF §5 "na_oficina: pendência que impede rodar ou OS em execução"; HANDOFF §6, regra 2)_
- **RN-12** **Escala, motorista:** motorista com pendência aberta que impede rodar fica indisponível do mesmo jeito: conflito bloqueante nas viagens de hoje em que está, e ele sai dos motoristas livres, indo para o fim, esmaecido, com "Não vai dirigir (faltou)". Texto [HIPÓTESE]: "Thiago Santos não vai dirigir (faltou, avisado às 06:42) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05)." Se ele já está com documento vencido, continua um conflito só, com o texto do documento (015a). O selo "Pode dirigir" da ficha do motorista (011b) **não muda**: ele fala dos documentos. _(fonte: HANDOFF §10, "o motorista faltou às 5h"; prompts-design A2, cenário A; [HIPÓTESE] na ficha)_
- **RN-13** **Ficha do ônibus e cartão Frota:** veículo ativo com pendência aberta que impede rodar fica **"Na oficina"** (HANDOFF §5), calculado na leitura, nunca gravado no ônibus. Na ficha (024), o chip é "Na oficina", e o quadro diz "Não roda: pneu furado, avisado em 06/10/2026 às 06:42 por Sr. Lessa. Quem cuida: Oficina. Não pode entrar na escala." com o link "Ver o aviso" [HIPÓTESE no texto]. Se também está na oficina por uma OS, o quadro cita as duas coisas. No cartão Frota da Home, ele conta **uma vez** em "na oficina" (e sai de "aptos"); parado por documento continua tendo prioridade na contagem (024, RN-3). _(fonte: HANDOFF §5; 024 RN-3)_
- **RN-14** **Home, "Precisa de você agora"** (ADR-027): um item por pendência aberta que o perfil vê (RN-15):
  - rótulo "Problema · pneu furado" (o nome da categoria em minúsculas);
  - severidade **`CRITICO`** (laranja) quando impede rodar e **`ATENCAO`** (amarelo) quando roda. O vermelho (`BLOQUEANTE`) continua sendo do conflito da escala, que aparece à parte quando o problema pega viagens de hoje, como no design A1 (conflito do 1009 + quebra OC-0405);
  - texto "Micro 1014 com pneu furado, não roda. Quem cuida: Oficina, até 12:15." ou "Thiago Santos faltou. Quem cuida: Tráfego · Júlio Ramos." [HIPÓTESE];
  - ação "Ver o aviso", rota `/pendencias/<id>`; `desde` = avisada em;
  - sem `assunto` (não se junta a outros itens nesta demanda) [HIPÓTESE; juntar com o conflito do mesmo ônibus fica para o polimento].

  Nenhum bloco novo nos cartões. _(fonte: ADR-007; ADR-027; HANDOFF §10, passo 2)_

**Perfis**
- **RN-15** Quem faz o quê:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver o botão "Avisar um problema" e avisar | sim | sim | sim | sim | só ônibus |
  | Ver pendências (painel, Home, ficha, Escala) | todas | todas | todas | todas | só as de ônibus |
  | Trocar responsável e assumir | sim | sim | sim | sim | só as de ônibus |

  - Para a manutenção, "Motorista faltou" não aparece no passo 1, e motoristas não aparecem no passo 2 (ela não vê nome de motorista, 013a RN-11); pendência de motorista responde 404 para ela.
  - `motorista` e `cliente` não veem o botão, e as rotas respondem 403 em `ProblemDetail` pt-BR. O "avisar problema" do motorista é do app (fase 2).
  - O admin do sistema (007) herda as permissões do `administrador`.
  - A Escala continua 403 para a manutenção (015a, RN-8): ela vê o efeito na ficha e na Home.

  _(fonte: PROMPT-DESIGN §3; 013a RN-11; 015a RN-8; administrativo avisando e trocando responsável: [HIPÓTESE], P-4)_

**Histórico e formatos**
- **RN-16** **Histórico** pelo mecanismo da 003 (ADR-019): cada ação grava autor da sessão, instante e antes → depois. No painel, do mais recente para o mais antigo, cada entrada com "<autor> · dd/mm/aaaa, HH:mm" e [HIPÓTESE nos textos, no padrão da 006/013b/024b]:

  | Ação | Texto |
  |---|---|
  | Avisar | "Problema avisado: pneu furado · não roda · quem cuida: Oficina · prazo: hoje, 12:15" |
  | Trocar responsável | "Responsável: Oficina → Tráfego · Júlio Ramos", "Prazo: hoje, 12:15 → hoje, 11:00" (só o que mudou), "Status: Aberta → Em andamento" quando muda |
  | Assumir | "Responsável: Oficina → Oficina · Edson Pires", "Status: Aberta → Em andamento" |

  Carregando: linhas-esqueleto. Erro só no histórico: "Não foi possível carregar o histórico." com "Tentar de novo", sem derrubar o painel. _(fonte: HANDOFF §6, regra 13 "pendência registra quem, quando e antes → depois"; 003)_
- **RN-17** Formatos pt-BR: dd/mm/aaaa, HH:mm 24 h, fuso `America/Sao_Paulo`; o ônibus pelo tipo e pelo prefixo ("micro 1014"). _(fonte: HANDOFF §6, regra 14)_

**Onde fica o botão**
- **RN-18** "Avisar um problema" aparece:
  - no **topo da casca**, à esquerda do sino (016a), em todas as telas da gestão, para os perfis da RN-15 (o design o põe no cabeçalho da Home, de Alertas e da Escala, "ao lado do sino"; na casca ele fica em todas) [HIPÓTESE];
  - na **ficha do ônibus**, entre "Editar" e "⋯" (prompts-design C), para os perfis da RN-15, mesmo para quem não edita o ônibus;
  - na **ficha do motorista**, no mesmo lugar [HIPÓTESE], fora da manutenção.

  O teste da 004 (CA-14), que confere que o botão não existe, muda de lado. _(fonte: prompts-design A2 e C; 004 CA-14; 006 "Avisar um problema não aparece (016)")_

## Critérios de aceite
"D" é o dia de hoje em `America/Sao_Paulo`; nos testes, `movia.dia_da_massa` = 06/10/2026, com o relógio às **06:40** (como na 015a e na 018a). Usuários do seed da IML. Cada CA parte do seed sem alterações (o seed não tem pendências).

**Avisar**
- **CA-1** (caminho principal, cenário B do design) Dado `diretor.lessa@exemplo.com.br` em qualquer tela, Quando clica em "Avisar um problema", escolhe "Pneu furado", digita "1014", escolhe "micro 1014" e responde "Não" em "Dá para rodar?", Então vê o fechamento com "Micro 1014 · Pneu furado · Não roda", **Oficina** já marcada e o prazo vazio. Quando define o prazo hoje às 12:15 e clica em "Avisar", Então o modal fecha, aparece "Aviso registrado." com o link "Ver o aviso" [HIPÓTESE no texto], e a pendência fica gravada com: problema, manual, `pneu_furado`, o 1014, impede rodar, Oficina sem pessoa, prazo 06/10/2026 12:15, **Aberta**, avisada pelo diretor às 06:40. Dois cliques seguidos em "Avisar" gravam uma pendência só.
- **CA-2** (passos por categoria) Dado o modal aberto pelo diretor, Quando escolhe "Motorista faltou", Então o passo 2 só lista motoristas, com quem tem viagem hoje primeiro; escolhendo Thiago Santos, a pergunta "Dá para rodar?" não aparece, o fechamento mostra "Thiago Santos · Motorista faltou · Não vai dirigir" e **Tráfego** marcado. Quando volta e escolhe "Acidente", Então o passo 2 mostra os grupos "Ônibus" e "Motoristas". Escolhendo "Outro" e um motorista, Então a pergunta é "Ele pode dirigir hoje?" e o responsável marcado é **Eu**. Quando digita "zzz" na busca, Então vê "Nenhum ônibus ou motorista encontrado.".
- **CA-3** (pela ficha) Dado a ficha do micro 1014, Quando o diretor clica em "Avisar um problema", Então o modal pula o passo 2 e já mostra "micro 1014"; o passo 1 não tem "Motorista faltou". Dado a ficha de Thiago Santos, Então o modal só tem as categorias que aceitam motorista (Motorista faltou, Acidente e Outro).
- **CA-4** (validações) Dado chamadas diretas à API: sem categoria, sem alvo ou sem "dá para rodar" → 422 com o erro do campo; "Pneu furado" com um motorista → 422; um ônibus desativado → 422; observação com 501 caracteres → 422 "Use até 500 caracteres."; prazo hoje às 06:00 → 422 "O prazo precisa ser depois de agora."; pessoa `edson.pires` com o papel Tráfego → 422 "Escolha uma pessoa da equipe com esse papel.". Em todos, nada é gravado nem vai para o histórico.
- **CA-5** (aviso repetido) Dado o aviso do CA-1, Quando `julio.ramos@exemplo.com.br` (tráfego) avisa de novo "Pneu furado" no 1014, Então o fechamento mostra "Já existe um aviso aberto: pneu furado no micro 1014, às 06:40, com a Oficina." com "Ver o aviso". Quando clica em "Avisar", Então grava uma segunda pendência. Se a primeira estivesse em outra categoria (ex.: Ar-condicionado), Então o aviso não aparece.

**Responsável e painel**
- **CA-6** (painel) Dado o aviso do CA-1, Quando o diretor abre "Ver o aviso", Então o painel abre em `/pendencias/<id>` com "Micro 1014 · Pneu furado", "Aberta", "Não roda", o link para a ficha do 1014, "Avisado por Sr. Lessa · 06/10/2026, 06:40", "Oficina", "até hoje, 12:15" e o histórico com uma entrada "Problema avisado: pneu furado · não roda · quem cuida: Oficina · prazo: hoje, 12:15". Copiado numa aba nova, o endereço abre o painel direto. Com o relógio às 12:16, o prazo aparece em vermelho com "venceu às 12:15".
- **CA-7** (assumir) Dado o aviso do CA-1, Quando `edson.pires@exemplo.com.br` (manutenção) abre o painel e clica em "Assumir", Então o painel mostra "Em andamento" e "Oficina · Edson Pires", o botão "Assumir" some para ele, e o histórico ganha, no topo, "Edson Pires · 06/10/2026, 06:40" com "Responsável: Oficina → Oficina · Edson Pires" e "Status: Aberta → Em andamento".
- **CA-8** (trocar responsável) Dado o aviso do CA-2 (Thiago Santos, Tráfego, Aberta), Quando o diretor clica em "Trocar responsável", escolhe "Outra pessoa", papel Tráfego, pessoa Júlio Ramos, prazo hoje às 06:55, e confirma, Então o painel mostra "Em andamento", "Tráfego · Júlio Ramos", "até hoje, 06:55", e o histórico ganha "Responsável: Tráfego → Tráfego · Júlio Ramos", "Prazo: sem prazo → hoje, 06:55" e "Status: Aberta → Em andamento". Quando troca de novo só o papel para "Diretor", sem pessoa, Então volta para **Aberta**, com a entrada "Status: Em andamento → Aberta".
- **CA-9** (alterado por outra pessoa) Dado o diretor e o Júlio com o painel do mesmo aviso aberto, Quando o diretor troca o responsável e, depois, o Júlio clica em "Assumir", Então o Júlio recebe "Este aviso foi alterado por outra pessoa. Os dados foram atualizados.", o painel dele recarrega com o responsável do diretor, e o histórico só tem a mudança do diretor.

**Efeitos**
- **CA-10** (Escala, veículo) Dado o aviso do CA-1, Quando o diretor abre a Escala do dia, Então "Alertas de hoje" ganha "Micro 1014 não roda (pneu furado, avisado às 06:40) e continua escalado em 3 viagens: 019 (12:35), 025 (13:25) e 045 (21:45).", os blocos 019, 025 e 045 ficam vermelhos com "!", o chip passa a "4 bloqueantes", e o 1014 aparece em "Livres" por último, esmaecido. Dado um aviso "Ar-condicionado" no 1003 com "Sim" (roda), Então nenhum conflito novo aparece. Dado um aviso "Quebrou / não liga" no 1009 com "Não", Então o CF-1 continua um cartão só, com o texto "está na oficina" da 015a.
- **CA-11** (Escala, motorista; cenário A do design) Dado o aviso do CA-2 (Thiago Santos faltou), Quando o diretor abre a Escala, Então surge "Thiago Santos não vai dirigir (faltou, avisado às 06:40) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).", com os blocos 015 e 036 vermelhos. Dado um aviso "Outro" para Rogério Campos com "Não", Então o CF-2 continua um cartão só, com o texto do documento. A ficha de Thiago continua "Pode dirigir".
- **CA-12** (ficha e cartão Frota) Dado o aviso do CA-1, Então a ficha do 1014 mostra o chip "Na oficina" e o quadro "Não roda: pneu furado, avisado em 06/10/2026 às 06:40 por Sr. Lessa. Quem cuida: Oficina. Não pode entrar na escala." com "Ver o aviso"; o cartão Frota da Home mostra "14 de 18 aptos" e "3 na oficina". Dado também um aviso "Quebrou / não liga" no 1009 (já na oficina pela OS-0241), Então o cartão continua "14 de 18" e "3 na oficina", e o quadro do 1009 cita a OS-0241 e o aviso. Dado um aviso "Não" no 1011 (parado por documento), Então ele continua contado só em "1 parado por documento".
- **CA-13** (Home) Dado os avisos do CA-1 e do CA-2, Quando o diretor abre o Início, Então "Precisa de você agora" tem, além dos itens de antes, "Problema · pneu furado" (laranja) com "Micro 1014 com pneu furado, não roda. Quem cuida: Oficina, até 12:15." e "Problema · motorista faltou" (laranja) com "Thiago Santos faltou. Quem cuida: Tráfego.", cada um com "Ver o aviso", e os conflitos novos da Escala (CA-10 e CA-11) como "Bloqueante · escala". Dado um aviso "Ar-condicionado" no 1003 com "Sim", Então o item sai amarelo, com "roda" no texto.

**Perfis**
- **CA-14** (manutenção) Dado `edson.pires@exemplo.com.br`, Quando abre "Avisar um problema", Então o passo 1 não tem "Motorista faltou" e a busca do passo 2 não acha "Thiago". Dado o aviso do CA-2, Então o item dele não vem no Início do Edson, e o painel e a API respondem 404. Dado o aviso do CA-1, Então o Edson vê o item e o painel, e pode assumir (CA-7).
- **CA-15** (outros perfis) Dado `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Então avisam, trocam responsável e assumem em pendências de ônibus e de motorista. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então não veem o botão, e avisar, ler, trocar responsável, assumir e ler o histórico respondem 403 em `ProblemDetail` pt-BR. Dado um `administrador` da IML criado no teste, Então avisa normalmente.

**Isolamento**
- **CA-16** Dado as empresas A e B, criadas no teste, cada uma com um ônibus, um motorista, uma viagem de hoje do ônibus e um usuário `diretor`, e uma pendência "não roda" no ônibus de A, Quando o diretor de B:
  - avisa um problema usando o id do ônibus ou do motorista de A → 404, e nada é gravado;
  - abre o painel, troca o responsável, assume ou lê o histórico com o id da pendência de A → 404, e a pendência de A não muda;
  - abre a Escala, o Início e a ficha do próprio ônibus → nenhum conflito, item, contagem ou nome vindo de A;
  - escolhe "Outra pessoa" → só aparecem usuários de B.

  A tabela `pendencia` passa no `CatalogoRlsTest` (001), e uma inserção com `empresa_id` de A no contexto de B é recusada pelo banco.

**Histórico e estados**
- **CA-17** (histórico tudo ou nada) Dado um teste em que a gravação do histórico falha, Quando o diretor avisa um problema ou troca o responsável, Então nada é gravado na pendência, e a tela mostra o erro da RN-19. Dado uma pendência sem mudanças além do aviso, Então o histórico tem só a entrada "Problema avisado".
- **CA-18** (estados do modal e do painel) Dado uma resposta lenta da busca do passo 2, Então aparecem linhas-esqueleto. Dado que a rede cai ao clicar em "Avisar", Então o modal continua aberto com as escolhas e mostra "Não foi possível avisar agora. Verifique sua conexão e tente de novo.". Dado um endereço `/pendencias/<id>` que não existe, Então aparece "Aviso não encontrado." [HIPÓTESE]. Dado que o painel falha ao carregar, Então aparece o erro com "Tentar de novo". Dado um perfil sem acesso que abre o endereço, Então aparece a tela "Acesso não autorizado" (007). _(testes de componente)_

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2); formato de placa (a tela mostra o prefixo, não a placa); moeda.

## Dados de teste
Massa `docs/design/dados-ficticios.json`, carregada pelos seeds das demandas anteriores. O seed não ganha pendência nesta demanda (a do 1009 entra na 016c, já ligada à OC-0405 e à OS-0241).

| Registro | Situação em D às 06:40 | Usado em |
|---|---|---|
| micro 1014 (linha 202, Laticínios Vertente) | pronto; programado em 019 (12:35), 025 (13:25) e 045 (21:45) | CA-1, CA-5, CA-6, CA-7, CA-10, CA-12, CA-13 (cenário B do design; o design diz 12:45, a massa diz 12:35, vale a massa) |
| Thiago Santos (linha 401, micro 1012) | pode dirigir; programado em 015 (07:05) e 036 (18:05) | CA-2, CA-3, CA-8, CA-11, CA-13, CA-14 (cenário A do design) |
| ônibus 1003 (linha 103) | em viagem na 012; roda | CA-10, CA-13 (cenário C, "Sim") |
| ônibus 1009 | na oficina pela OS-0241; CF-1 em 031, 034 e 051 | CA-10, CA-12 (um conflito e uma contagem só) |
| ônibus 1011 | parado por documento | CA-12 |
| Rogério Campos | não pode dirigir (toxicológico); CF-2 em 012 e 042 | CA-11 |
| Cartão Frota: "15 de 18 aptos", "2 na oficina", "1 parado por documento" | antes; "14 de 18" e "3 na oficina" depois do CA-1 | CA-12 |
| Escala: 3 bloqueantes (CF-1, CF-2, CF-3) | antes; 4 com o CA-1 | CA-10 |

Usuários do seed: `diretor.lessa@exemplo.com.br` (diretor, nome "Sr. Lessa"), `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `patricia.moura@exemplo.com.br` (administrativo), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: um `administrador` da IML, um motorista, as empresas A e B.

## Fora do escopo
- **Tela "Solução sugerida"**, "Resolver agora", trocar nas viagens afetadas, prévias de WhatsApp para motoristas e cliente, abrir conserto (OS) a partir do aviso, **resolver** e **cancelar** o aviso, ligação com ocorrência e OS, seed da pendência do 1009 e a categoria "Problema" em Alertas: **016c**.
- Pendências de **prazo** (documentos, preventiva, multa) e o agendador que as cria; "em andamento com responsável" e "adiar lembrete" na tela de Alertas: **017**.
- Foto e áudio no aviso ("Adicionar foto" do design): demanda futura, pelo caminho da ADR-024.
- Avisar pelo app ou pelo link do motorista (fase 2) e pelo WhatsApp como entrada (futuro, HANDOFF §7).
- Alvo viagem, contrato ou empresa (HANDOFF §5).
- Lista própria de pendências no menu e aba "Problemas" na ficha do ônibus (HANDOFF §7): demanda futura sem número; nesta fase, os avisos são encontrados pela Home, pela ficha (quadro) e pelo endereço.
- "O sistema percebeu" (3ª pane do 1009 em 60 dias): demanda futura (HANDOFF §7, "desejável").
- Avisar o responsável por WhatsApp ou e-mail; "Diário de hoje" e "Resolvido hoje" na Home.
- Juntar o item do problema com o conflito do mesmo ônibus num cartão só da Home (`assunto`, ADR-027): `docs/polimento.md`.
- "Desfazer" do aviso (demanda futura "Desfazer nos avisos de rotina", HANDOFF §12).
- Configurar as categorias por empresa; versão de celular do modal (a casca de celular é demanda futura).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Ônibus com problema que "não roda" fica **"Na oficina"**, como diz o HANDOFF §5, mesmo quando ainda está na rua (pneu furado no ponto)? A causa aparece no texto. — quem responde: Isabela. **Recomendação:** seguir o HANDOFF, para a Home, a ficha e a Escala contarem igual; criar um status próprio só se o diretor estranhar.
- [ ] **P-2** (bloqueante? não) "Quando um ônibus quebra ou um motorista falta, quem cuida disso hoje: o senhor mesmo, alguém do escritório, a oficina? Tem alguém que fica responsável até resolver?" — quem responde: diretor do cliente-piloto. Até a resposta, os responsáveis padrão são os da RN-6.
- [ ] **P-3** (bloqueante? não) Motorista que faltou fica fora da escala **até alguém dar o aviso como resolvido**, inclusive nos dias seguintes (escala de amanhã, 015b)? — quem responde: Isabela. **Recomendação:** sim; resolver é da 016c e leva um toque.
- [ ] **P-4** (bloqueante? não) O administrativo também avisa problemas e troca o responsável? — quem responde: Isabela. **Recomendação:** sim; avisar não muda escala nem OS, que são as edições que o PROMPT-DESIGN §3 tira do administrativo.

## Notas do analista
- **Tamanho estimado:** M (3 dias). Se apertar, cortar nesta ordem: (1) aviso repetido (RN-8, CA-5); (2) prazo vencido em vermelho (parte do CA-6); (3) ficha do motorista com o botão (RN-18, terceiro item). O efeito na Escala (RN-11 e RN-12) não se corta: sem ele, "não roda" não muda nada.
- **Sem seed nesta demanda, de propósito:** uma pendência do 1009 sem a ligação com a OC-0405 faria a Home mostrar a mesma quebra duas vezes. A 016c cria a ligação e o seed juntos.
- **Severidade na Home:** o problema é laranja (`CRITICO`) e o conflito que ele causa na escala é vermelho (`BLOQUEANTE`), como o design A1 mostra a quebra OC-0405 e o CF-1 em cartões separados. Mantém o rótulo e a cor do item da quebra da 023 quando a 016c ligar os dois.
- **Para o dev (não é decisão de stack):** a Escala hoje recebe as fontes de veículo indisponível por `escala.VeiculosIndisponiveis`; para motorista, só o documento (011b). A RN-12 precisa de uma fonte equivalente para motoristas. O módulo `pendencias` não deve depender de `frota`, `motoristas` nem `escala` em Java (nomes e prefixos por junção no banco, como Viagens, Ocorrências e Manutenção); quem consome a API pública dele são a Escala, a Frota e o Início. O `ApplicationModules.verify()` confere.
- **Gravação e auditoria:** a ADR-019 avisa que alteração fora do Hibernate não é auditada pelo ouvinte. O histórico da RN-16 precisa sair pelo mecanismo da 003 (entidade auditável ou `RegistroDeHistorico`). Escolha do dev.
- **Testes que mudam de lado:** 004 CA-14 (o botão passa a existir), `EscalaComOSeedTest`/`CalculoDosConflitosTest` (fonte nova), `InicioComOSeedTest` (itens novos só quando há aviso; com o seed limpo, nada muda), testes da ficha do ônibus da 024 (quadro com a segunda causa).
- **Ligação:** 015b (a escala de amanhã também respeita a indisponibilidade da RN-11 e da RN-12), 016c (solução, resolver, ligações), 017 (pendências de prazo), 023b (registrar ocorrência; uma ocorrência de quebra pode abrir a pendência pela API pública do `pendencias`), 024c (abrir OS).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Módulo novo `pendencias`** (PROMPT-DEV §5). Depende só de `empresas`, `auditoria` e `inicio` em Java; prefixo, tipo e nome do alvo e as viagens de hoje vêm por junção no banco, como na Manutenção. API pública `pendencias.ProblemasQueImpedemRodar` (pendências abertas que impedem rodar, por veículo e por motorista), no padrão do `manutencao.OnibusNaOficina`.
- **Quem lê as pendências como uma fonte a mais** (sentido das dependências: os consumidores dependem de `pendencias`, nunca o contrário):
  - `escala`: `ProblemaAvisado` (interno) implementa `VeiculosIndisponiveis` (RN-11) e dá os motoristas indisponíveis à `LeituraDoDia` (RN-12). A ordem das fontes vira explícita (`@Order`): documento, oficina, problema avisado. `CalculoDosConflitos` ganha o trecho do motorista ("não vai dirigir (faltou, avisado às 06:40)"), com o "não pode dirigir" do documento como padrão;
  - `frota`: a ficha e a lista recebem o problema (`problema`) ao lado da OS; o cartão Frota conta o ônibus uma vez em "na oficina" (RN-13);
  - `inicio`: `PendenciasNoInicio` (no módulo `pendencias`) implementa `ContribuicaoDoInicio` (RN-14). O `inicio` não muda;
  - `documentos` e Alertas: sem mudança nesta demanda (a categoria "Problema" é da 016c).
- **Migração V45** (`V45__pendencias.sql`): tabela `movia.pendencia` (RN-1) com `empresa_id`, RLS forçado, índices por `empresa_id`, `CHECK` de exatamente um alvo, chaves estrangeiras compostas para veículo e motorista da mesma empresa, `versao`; e a função `movia.equipe_da_empresa()` (pessoas com vínculo ativo, sem a equipe Movia) para "Outra pessoa". Reversível (comentário no fim).
- **Gravação** com SQL e histórico explícito pelo `RegistroDeHistorico` (ADR-019), na mesma transação (CA-17). Edição simultânea pela `versao` (409).
- **API** `/api/pendencias`: avisar, detalhe, assumir, trocar responsável, histórico, alvos do passo 2, equipe e aviso repetido. 403 para motorista e cliente (regra da gestão); manutenção só ônibus (404 nas de motorista).
- **Tela:** botão "Avisar um problema" na casca (à esquerda do sino), na ficha do ônibus e na do motorista; modal em 3 passos com o fechamento "Quem cuida?"; painel `/pendencias/:id` com Assumir, Trocar responsável e histórico; quadro "Não roda" e chip "Na oficina" na ficha.
- **Riscos:** textos que mudam com o "hoje" (prazo, "avisado às"); a ordem das fontes de indisponibilidade da escala; testes antigos que contam conflitos e aptos (sem seed de pendência, a massa não muda os números).

## Notas do dev
Branch: `demanda/016b-pendencias-e-avisar-um-problema-com-responsavel`. Migração **V45** (`V45__pendencias.sql`).

**Como testar manualmente** (perfil local, seed da IML, D = hoje):
1. Entrar como `diretor.lessa@exemplo.com.br`, clicar em "Avisar um problema" (topo, à esquerda do sino), escolher "Pneu furado", digitar "1014", escolher "micro 1014", responder "Não", pôr o prazo às 12:15 e "Avisar". Aparece "Aviso registrado." com "Ver o aviso".
2. "Ver o aviso" abre `/pendencias/<id>`; o endereço numa aba nova abre o painel direto. "Trocar responsável" e "Assumir" (com `edson.pires`) mudam o responsável e o status, e o histórico ganha as entradas.
3. Escala: "Micro 1014 não roda (pneu furado, avisado às HH:MM) e continua escalado em 3 viagens: …", 4 bloqueantes, o 1014 no fim de "Livres". Início: "Problema · pneu furado" (laranja) e o cartão Frota com "14 de 18 aptos" e "3 na oficina". Ficha do 1014: chip "Na oficina", o quadro do aviso e "Ver o aviso".
4. "Motorista faltou" com Thiago Santos: conflito "Thiago Santos não vai dirigir (faltou, avisado às HH:MM) …" e "Não vai dirigir (faltou)" em "Livres".

**CAs e testes**
| CA | Teste |
|---|---|
| CA-1 | `PendenciasComOSeedTest.ca1_*`; `pendencias.spec.ts` "CA-1" (fluxo, Oficina marcada, prazo, dois cliques = um POST) |
| CA-2 | `PendenciasComOSeedTest.ca2_*` (dois); `pendencias.spec.ts` "CA-2" |
| CA-3 | `pendencias.spec.ts` "CA-3"; `ficha-do-onibus-016b.spec.ts` "CA-3 e RN-18" |
| CA-4 | `PendenciasComOSeedTest.ca4_*` (8 casos, nada gravado nem no histórico); `pendencias.spec.ts` "CA-4" |
| CA-5 | `PendenciasComOSeedTest.ca5_*`; `pendencias.spec.ts` "CA-5" |
| CA-6 | `PendenciasComOSeedTest.ca6_*`; `pendencias.spec.ts` "CA-6" (painel e 12:16 "venceu às 12:15") e "Textos" |
| CA-7 | `PendenciasComOSeedTest.ca7_*`; `pendencias.spec.ts` "CA-7" |
| CA-8 | `PendenciasComOSeedTest.ca8_*`; `pendencias.spec.ts` "CA-8" (modal e painel) |
| CA-9 | `PendenciasComOSeedTest.ca9_*`; `pendencias.spec.ts` "CA-9" |
| CA-10 | `PendenciasComOSeedTest.ca10_*` (dois); `CalculoDosConflitosTest.ca10_016b_*` |
| CA-11 | `PendenciasComOSeedTest.ca11_*`; `CalculoDosConflitosTest.ca11_016b_*` |
| CA-12 | `PendenciasComOSeedTest.ca12_*`; `ficha-do-onibus-016b.spec.ts` "CA-12" (dois) |
| CA-13 | `PendenciasComOSeedTest.ca13_*` |
| CA-14 | `PendenciasComOSeedTest.ca14_*`; `pendencias.spec.ts` "CA-14"; `casca.spec.ts` "016b RN-15" |
| CA-15 | `PendenciasComOSeedTest.ca15_*` |
| CA-16 | `PendenciasIsolamentoTest.ca16_*`; `PendenciasComOSeedTest.ca16_*` ("Outra pessoa" sem a equipe Movia); `CatalogoRlsTest` com `pendencia` |
| CA-17 | `AvisoComFalhaNoHistoricoTest.ca17_*`; `PendenciasComOSeedTest.ca6_*` (histórico só com o aviso) |
| CA-18 | `pendencias.spec.ts` "CA-18" (três: esqueleto e falha da busca, rede ao avisar, painel 404/erro/403/histórico) |

**Decisões**
- **Módulos e dependências:** `pendencias` depende só de `empresas`, `auditoria` e `inicio`. A Escala lê pela fonte interna `escala.internal.ProblemaAvisado` (implementa `VeiculosIndisponiveis` e dá os motoristas); a frota lê na ficha, na lista e no cartão Frota. Todos pela API pública `pendencias.ProblemasQueImpedemRodar`, no padrão do `OnibusNaOficina`. O `ModulosTest` continua passando. `documentos` e Alertas não mudam nesta demanda.
- **Ordem das fontes da Escala** agora explícita com `@Order`: documento (1), oficina pela OS (2), problema avisado (3). O primeiro motivo vale (RN-11). Para o motorista, o documento vence o aviso (RN-12): ele não entra no mapa de textos do aviso.
- **Status ao avisar:** com uma pessoa (o "Eu"), a pendência já nasce **Em andamento**; só com o papel, **Aberta** (mesma regra da RN-10).
- **Prazo** chega como dia e hora de São Paulo (`2026-10-06T12:15`). Na troca, o prazo igual ao gravado não é validado de novo (dá para trocar o responsável de um aviso com o prazo vencido).
- **Nomes guardados na pendência:** quem avisou e a pessoa responsável ficam com o nome do momento (como o autor do histórico). "Outra pessoa" vem da função `movia.equipe_da_empresa()` (vínculo e conta ativos, sem a marca de admin do sistema).
- **"Não roda" no motorista:** a tela diz "Não vai dirigir" / "Pode dirigir" no resumo, no selo do painel e no histórico.
- **Lista de ônibus:** o ônibus com aviso que impede rodar também aparece "Na oficina" na lista (o campo `problema` vem junto), para a lista e o cartão Frota contarem igual.
- **Textos [HIPÓTESE]** das categorias no Início: "com pneu furado", "quebrado ou sem ligar", "com problema no ar-condicionado", "precisando abastecer", "envolvido em acidente", "com um problema", "faltou".

**Para a 016c:** a tabela já aceita `resolvida` e `cancelada`; `ProblemasQueImpedemRodar` só considera `aberta` e `em_andamento`; o item do Início sai sem `assunto` (juntar com o conflito é o polimento). A ligação com ocorrência e OS pode entrar como colunas novas da `pendencia` e o "Resolver agora" como mais uma ação do `ServicoDePendencias`, com o histórico pelo mesmo caminho.

**Débitos técnicos**
- O nome guardado da pessoa responsável não acompanha uma troca de nome da conta.
- O instante do histórico usa o relógio do sistema (`RegistroExplicito`), não o relógio injetado; nos testes com relógio fixo, a hora mostrada no histórico é a real.
- Sem teste de ponta a ponta (Playwright): o aviso muda contagens da massa compartilhada pelos outros fluxos; ficou nos testes de API com o seed e nos de componente.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/016b-pendencias-e-avisar-um-problema-com-responsavel.md`.
