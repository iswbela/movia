---
id: 033c
titulo: Marcar um alerta como "Em andamento" com um toque em Alertas e encerrar o prazo na hora ao renovar o documento
status: pronta
prioridade: MVP
depende_de: [016b, 017b, 033a]
telas: ["docs/design/atual/Alertas.dc.html (versão 1a): botão 'Em andamento' / 'Em andamento ✓' (title 'Marcar como em andamento'), chip 'em andamento · <pessoa>' e fundo #fbfbfc da linha em andamento (`marcar`, `and`)", "PROMPT-DESIGN A9 ('marcar como em andamento com responsável')"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 033c — Marcar um alerta como "Em andamento" com um toque em Alertas e encerrar o prazo na hora ao renovar o documento

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
No design de Alertas (1a, adotada na 033a), cada linha tem **"Em andamento"**. Um toque marca o alerta como em andamento por quem tocou: a linha ganha o chip azul "em andamento · Ronaldo Lessa", fica com fundo levemente cinza, e o botão vira **"Em andamento ✓"**; outro toque desmarca (script: `marcar`).

A **017b** (`pronta`, sem código) cria, para cada linha de documento ou preventiva fora de Planejamento, uma **pendência de prazo** com responsável, e põe na linha o chip "aberta · Escritório" ou "em andamento · <pessoa>", que abre o painel da pendência. Assumir e trocar o responsável já existem nas pendências da 016b (`POST /api/pendencias/{id}/assumir` e `/responsavel`). A 017b deixou para uma demanda futura o botão de um toque na linha e o **encerramento na hora** quando o documento é renovado (017b, "Fora do escopo" e "Notas do analista"). Esta é essa demanda, na série 033 (ver a divisão na 033a).

## Objetivo
Quem está na gestão marca, com um toque na linha de Alertas, que está cuidando de um prazo, e desmarca com outro toque; e, quando o documento é renovado (em Alertas ou na ficha), a pendência de prazo dele é encerrada na hora, sem esperar a conferência do dia seguinte.

## Histórias
- Como administrativo, quero tocar em "Em andamento" no seguro do 1003, para todos saberem que eu estou cuidando, sem abrir o painel.
- Como administrativo, quero desfazer a marcação se toquei por engano.
- Como diretor, quero que, ao renovar o seguro, o prazo saia da lista de pendências na hora, e não só no dia seguinte.

## Regras de negócio
- **RN-1** **Onde aparece:** "Em andamento" fica nas linhas de documento e de preventiva que têm **pendência de prazo aberta** (017b RN-12), entre o atalho principal e "Anexar", como no design. Linha **sem** pendência (Planejamento, ou item que entrou na janela depois da última conferência, 017b CA-6) **não** tem o botão. Linha de problema (016c) não tem. _(fonte: design 1a; 017b RN-6 e RN-12; linha sem pendência: [HIPÓTESE], P-1)_
- **RN-2** **Um toque = "Assumir"** da 016b (RN-9 e RN-10 dela): grava a pessoa da sessão e o papel do perfil dela, e a pendência passa a **Em andamento**. Na linha, sem recarregar: o chip vira "em andamento · <nome>" (o azul da 017b RN-12), o fundo da linha fica #fbfbfc, e o botão vira **"Em andamento ✓"**. Os números do resumo, do sino e do menu **não mudam** (017b RN-12). _(fonte: design `marcar` e `and`; 016b RN-9 e RN-10)_
- **RN-3** **Quem vê "Em andamento ✓":** só quem **é** a pessoa responsável. Se outra pessoa está cuidando, o chip mostra o nome dela, e o botão continua "Em andamento"; tocar nele **assume** a pendência no lugar dela, como o "Assumir" do painel (016b), com o histórico de lá. _(fonte: 016b RN-9 ("Assumir" não aparece para quem já é o responsável); [HIPÓTESE] no assumir sem confirmação)_
- **RN-4** **Desmarcar ("Em andamento ✓"):** é o "Trocar responsável" da 016b só com o **papel** que a pendência tinha, sem pessoa: ela volta para **Aberta** (016b RN-10), e o chip volta a "aberta · <papel>" (ex.: "aberta · Escritório"). O papel é o que estava gravado, e não o padrão da 017b. Sem API nova. _(fonte: design (o botão alterna); 016b RN-10 "trocar só o papel volta para Aberta")_
- **RN-5** **Concorrência:** cada toque leva a versão que a tela mostrava (016b RN-9). Se outra pessoa mudou a pendência antes, a API responde 409 com a mensagem da 016b, a linha recarrega com o estado atual, e aparece o toast "Este alerta foi alterado por outra pessoa. A linha foi atualizada." [HIPÓTESE]. Dois toques seguidos fazem uma mudança só. _(fonte: 016b RN-9)_
- **RN-6** **Encerramento na hora ao renovar:** quando um documento é **renovado** ou **informado** (pela ficha, 011a/011b, ou pelo "Anexar" da 033a) e a pendência de prazo **aberta** do documento anterior existe, ela é encerrada **na mesma transação** da renovação, com o status e o texto da 017b RN-9 ("Documento renovado: nova validade 15/10/2027." → Resolvida). Se a nova validade ainda cai na janela de aviso, a pendência do documento anterior é encerrada do mesmo jeito, e o documento novo ganha a sua na próxima conferência (017b RN-7). O histórico da pendência leva o autor da sessão (quem renovou), com o texto de encerramento da 017b RN-19. A conferência seguinte não muda nada (idempotente, 017b RN-4). _(fonte: 017b "Fora do escopo" (encerramento na hora) e RN-9; autor da sessão: [HIPÓTESE])_
- **RN-7** **Concluir a OS da preventiva** continua encerrando a pendência só na próxima conferência (017b RN-9). _(fonte: corte desta demanda; ver "Fora do escopo")_
- **RN-8** **Quem faz:** os mesmos de "Assumir" e "Trocar responsável" nas pendências de prazo (017b RN-20): administrador, diretor, administrativo e tráfego em todas; manutenção só nas de ônibus (a de motorista responde 404). `motorista` e `cliente`: 403 em `ProblemDetail` pt-BR. _(fonte: 017b RN-20; 016b RN-15)_
- **RN-9** **Histórico:** os textos da 016b para assumir e trocar responsável, no histórico da pendência, com o autor da sessão; e o encerramento da RN-6 com o texto da 017b. Nada novo no histórico do ônibus ou do motorista além da renovação (011a RN-29). _(fonte: 016b RN-16; 017b RN-19)_

## Critérios de aceite
Relógio: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed local da IML, com a 017b e a 033a na `main` e a conferência de prazos rodada às 04:30 (017b CA-1: 10 pendências de prazo abertas, documentos com "Escritório" e preventivas com "Oficina").

- **CA-1** (marcar) Dado `patricia.moura@exemplo.com.br` em Alertas, Então as 10 linhas têm "Em andamento" e o chip "aberta · Escritório" ou "aberta · Oficina". Quando toca em "Em andamento" na linha "Seguro APP/RC — ônibus 1003", Então, sem recarregar, o chip vira "em andamento · Patrícia Moura", a linha fica com fundo #fbfbfc, o botão vira "Em andamento ✓", o resumo continua **4 · 2 · 4 · 0** e o sino e o menu continuam **10**. O painel da pendência mostra "Em andamento" com "Escritório · Patrícia Moura", e o histórico dela tem a entrada de "Assumir" da 016b.
- **CA-2** (desmarcar) Dado o CA-1, Quando a Patrícia toca em "Em andamento ✓", Então o chip volta a "aberta · Escritório", o fundo volta ao branco, o botão volta a "Em andamento", e o histórico da pendência ganha as linhas de "Trocar responsável" da 016b (status Em andamento → Aberta). Os números não mudam.
- **CA-3** (outra pessoa cuidando) Dado o CA-1, Quando `julio.ramos@exemplo.com.br` abre Alertas, Então vê "em andamento · Patrícia Moura" e o botão "Em andamento" (sem ✓). Quando toca nele, Então a linha passa a "em andamento · Júlio Ramos" com "Em andamento ✓" para ele, e a Patrícia, ao recarregar, vê "em andamento · Júlio Ramos" e "Em andamento" sem ✓.
- **CA-4** (sem pendência) Dado um documento da IML informado às 09:00 já vencido (017b CA-6, sem pendência até a próxima conferência), Então a linha dele em Vencido **não** tem "Em andamento" nem chip. Dado uma empresa criada no teste com um documento "sem data — completar", Então a linha de Planejamento não tem "Em andamento".
- **CA-5** (concorrência) Dado a Patrícia e o Júlio com Alertas aberta, Quando o Júlio assume o seguro do 1003 e, depois, a Patrícia toca em "Em andamento" na mesma linha sem recarregar, Então a Patrícia vê "Este alerta foi alterado por outra pessoa. A linha foi atualizada.", a linha mostra "em andamento · Júlio Ramos", e nada da Patrícia é gravado. Dois toques seguidos fazem uma mudança só.
- **CA-6** (encerramento na hora) Dado `marcela.bastos@exemplo.com.br`, Quando renova o seguro do 1003 pelo "Anexar" de Alertas (033a CA-3) com 15/10/2027, Então, na mesma hora, a pendência do seguro fica **Resolvida** com "Documento renovado: nova validade 15/10/2027.", o painel dela mostra o encerramento com Marcela Bastos e a hora, e o histórico da pendência tem "Status: Aberta → Resolvida". Quando a conferência seguinte roda, Então o registro dela não conta essa pendência como encerrada de novo, e nada muda. Dado a licença do 1011 renovada pela **ficha** com 30/09/2027, Então a pendência dela também fica Resolvida na hora. Dado que a gravação da pendência falha durante a renovação (teste), Então a renovação também não é gravada (mesma transação), e a Marcela vê a mensagem de falha do modal.
- **CA-7** (renovação ainda na janela) Dado a Marcela, Quando renova o seguro do 1003 com 20/10/2026, Então a pendência do documento anterior fica Resolvida com "Documento renovado: nova validade 20/10/2026.", a linha continua em Crítico **sem** chip e **sem** "Em andamento", e, na próxima conferência, o documento novo ganha a sua pendência ("aberta · Escritório").
- **CA-8** (perfis) Dado `edson.pires@exemplo.com.br`, Então vê "Em andamento" nas 7 linhas de ônibus e consegue marcar "Alinhamento e balanceamento — ônibus 1003" ("em andamento · Edson Pires"). Pela API, assumir a pendência do exame de Rogério Campos responde 404. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então assumir e trocar responsável respondem 403 em `ProblemDetail` pt-BR.
- **CA-9** (isolamento) Dado as empresas A e B criadas no teste, cada uma com uma pendência de prazo aberta, Quando um usuário de B toca em "Em andamento" na sua linha, Então só a pendência de B muda. Quando ele chama assumir ou trocar responsável com o id da pendência de A, Então recebe 404 e nada de A muda. Quando a administradora de B renova um documento de B, Então só a pendência de B é encerrada.
- **CA-10** (estados) Dado que o toque falha ou a rede cai, Então o botão e o chip voltam ao que eram, e aparece "Não foi possível marcar agora. Tente de novo." [HIPÓTESE]. Enquanto o pedido não volta, o botão fica desabilitado. _(testes de componente)_
- **CA-11** (comparação visual) Dado a tela em 1440 px com uma linha em andamento, Quando se compara com `Alertas.dc.html` (tocar em "Em andamento" numa linha do protótipo), Então o botão "Em andamento ✓", o chip azul "em andamento · <pessoa>" e o fundo da linha batem com o design, com estas diferenças aceitas: Poppins e o vermelho da marca; o chip "aberta · <papel>" nas linhas que não estão em andamento (017b RN-12; o design não mostra chip); o chip abre o painel da pendência; sem "Em andamento" nas linhas sem pendência; as diferenças já aceitas na 033a.

**Não se aplica:** sem conexão no app do motorista (fase 2); moeda; placa.

## Dados de teste
Seed local da IML com a primeira conferência da 017b (06/10/2026, 04:30):

| Registro | Pendência | Usado em |
|---|---|---|
| Seguro APP/RC do 1003 (15/10/2026) | aberta · Escritório | CA-1 a CA-3, CA-5 a CA-7 |
| Licença de fretamento do 1011 (30/09/2026) | aberta · Escritório | CA-6 |
| Alinhamento e balanceamento do 1003 | aberta · Oficina | CA-8 |
| Exame toxicológico de Rogério Campos | aberta · Escritório; a manutenção não vê | CA-8 |

Usuários do seed: `patricia.moura@`, `julio.ramos@`, `marcela.bastos@`, `edson.pires@`, `renata.duarte@exemplo.com.br`. Criados no teste: as empresas A e B, um motorista, o documento informado às 09:00 e o documento sem data.

## Fora do escopo
- Encerramento na hora ao **concluir a OS** da preventiva (continua na próxima conferência, 017b RN-9).
- Escolher outra pessoa ou outro prazo pela linha: continua no painel da pendência (016b).
- Criar a pendência na hora para uma linha sem pendência (P-1).
- O responsável no texto dos itens de documento do Início (019a).
- "Adiar": **033b**.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Uma linha sem pendência de prazo (documento que entrou na lista depois da conferência da madrugada) deveria ganhar a pendência na hora, quando alguém toca em "Em andamento"? — quem responde: Isabela. **Recomendação:** não nesta demanda; a repetição de hora em hora da 017b cobre a maior parte do dia, e criar na hora mistura a conferência com a tela.
- [x] **P-2** (bloqueante? não) Tocar em "Em andamento" quando outra pessoa já está cuidando assume no lugar dela, sem perguntar? — quem responde: coordenação. **Recomendação adotada:** sim, como o "Assumir" do painel da 016b; o histórico registra a troca.

## Notas do analista
- **Tamanho estimado:** P (1 dia): o botão e o chip na linha usando as rotas da 016b, e o encerramento na transação da renovação.
- **Para o dev (não é decisão de stack):** o encerramento na hora (RN-6) acontece dentro da renovação, que é do módulo `documentos` (chamado por `frota` e `motoristas`), e a pendência é do módulo `pendencias`. Seguir a receita da 017b para não criar dependência circular (interface pública que o outro módulo implementa, ADR-027), e rodar na transação de quem chama, como `DocumentosDosDonos.aplicarNoCadastro` (ADR-026). O `ApplicationModules.verify()` confere.
- **Ligação:** 016b (assumir e trocar responsável), 017b (pendência de prazo, chip e textos de encerramento), 033a (linha e "Anexar"), 011a/011b (renovação), 033b.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/033c-alertas-em-andamento-com-um-toque`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/033c-alertas-em-andamento-com-um-toque.md`.
