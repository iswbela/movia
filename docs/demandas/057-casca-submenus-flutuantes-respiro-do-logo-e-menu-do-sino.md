---
id: 057
titulo: Abrir os submenus como painel flutuante animado, dar respiro ao logo do Movia e abrir as notificações no sino
status: concluida
prioridade: MVP
depende_de: [038, 033a]
telas: ["Casca: menu lateral e topo (038; design do sistema, ADR-011)", "Sem design: painel flutuante do grupo e menu do sino, no padrão do menu do nome (038)"]
perfis: [admin Movia, administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 057 — Casca: submenus flutuantes, respiro do logo e menu do sino

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026), sobre a casca:
- "Submenus (Operação, Plataforma etc.) abrem como painel flutuante à direita da sidebar, não expandindo dentro dela, com animação de abertura."
- "Aumentar o espaço vertical entre o último item do menu e o logo do Movia."
- "O ícone de alerta (sino) na topnav não abre a tela direto: abre um menu flutuante com as últimas notificações e um botão 'Acessar notificações' sempre fixo no rodapé do menu (rolagem só na lista)."

Hoje o grupo abre os filhos dentro do menu lateral, empurrando os itens de baixo (`casca.html`, `.filhos`). O logo do Movia fica no pé do menu com `margin-top: auto`: quando o menu é comprido (admin Movia, com Plataforma), ele encosta no último item. O sino é um link para `/alertas` com o número de alertas (033a RN-13).

"Notificação", aqui, é cada linha que o sino conta: os alertas e avisos da tela Alertas (016a, 017a, 016c, 047c). Não existe notificação "lida" ou "não lida" no Movia.

## Objetivo
Os grupos do menu abrem num painel ao lado, sem mexer no menu; o logo do Movia nunca encosta nos itens; e o sino mostra as notificações mais urgentes num menu, com um atalho fixo para a tela de Alertas.

## Histórias
- Como usuário, quero abrir Operação sem o menu inteiro descer, para não perder a posição dos outros itens.
- Como diretor, quero ver as notificações mais urgentes pelo sino, sem sair da tela em que estou.

## Regras de negócio
**Submenus flutuantes (computador, acima de 768 px)**
- **RN-1** **Abrir.** Clicar (ou Enter/Espaço) num grupo com filhos (hoje Operação e Plataforma) abre um **painel flutuante à direita do menu lateral**, com o topo alinhado ao item do grupo (sobe se não couber na altura da janela), o nome do grupo como título e os subitens como links. O menu lateral não muda de altura nem de posição. Abre por clique, não por passar o mouse. _(fonte: pedido da Isabela; [DECISÃO] clique, que funciona igual no toque e no teclado)_
- **RN-2** **Animação.** Ao abrir, o painel aparece com opacidade e um deslize curto da esquerda para a direita (até 8 px), em 150 a 200 ms; ao fechar, o inverso, em até 150 ms. Com "reduzir movimento" ligado no sistema (`prefers-reduced-motion`), não há deslize. _(fonte: pedido da Isabela; acessibilidade)_
- **RN-3** **Fechar:** ao escolher um subitem (e navegar), clicar fora, apertar Esc (o foco volta ao grupo), clicar de novo no grupo ou abrir outro grupo. Só um painel aberto por vez. _(fonte: [HIPÓTESE], padrão de menus flutuantes)_
- **RN-4** **Teclado e leitores de tela:** o grupo tem `aria-expanded` e `aria-controls`; ao abrir pelo teclado, o foco vai ao primeiro subitem; setas para cima e para baixo andam entre os subitens; Tab sai do painel e o fecha. _(fonte: 038; acessibilidade)_
- **RN-5** **Página atual:** o grupo continua destacado quando a página aberta é de um subitem dele (038), e o subitem aparece marcado no painel. A seta do grupo aponta para a direita. Subitem indisponível continua com "Em breve". _(fonte: 038)_
- **RN-6** **Celular** (até 768 px): sem mudança; os grupos continuam na gaveta "Mais" (004). _(fonte: 004)_

**Respiro do logo**
- **RN-7** Entre o último item do menu e o logo do Movia há **pelo menos 32 px**, também quando os itens passam da altura da janela (o menu rola e o logo vem depois do espaço). Na janela alta, o logo continua no pé do menu. _(fonte: pedido da Isabela; [HIPÓTESE] 32 px)_

**Menu do sino**
- **RN-8** **Abrir.** Clicar no sino abre um menu flutuante sob ele, alinhado à direita, com largura de até 380 px (no celular, a largura da tela menos 16 px), e não navega. O número do sino continua o mesmo (033a RN-13). _(fonte: pedido da Isabela)_
- **RN-9** **Conteúdo**, de cima para baixo:
  1. cabeçalho fixo "Notificações" com o total;
  2. a lista das notificações mais urgentes, até 10, na ordem da tela Alertas (vencido, crítico, atenção, planejamento; dentro de cada grupo, a mesma ordem da tela). Cada linha: a cor e o ícone da severidade, o texto (ex.: "Licença de fretamento — ônibus 1011") e o prazo no selo do revamp ("Venceu há 6 dias", "Vence em 9 dias") ou, nos avisos, a situação ("Em andamento · Júlio Ramos");
  3. rodapé **fixo** com o botão **"Acessar notificações"**, que abre `/alertas`.

  Só a lista rola; o cabeçalho e o rodapé ficam sempre à vista. A altura do menu cabe na janela. _(fonte: pedido da Isabela; padrão de prazo em selo, decisão da Isabela; [DECISÃO] "últimas" = as mais urgentes, porque os alertas são calculados e não têm hora de chegada)_
- **RN-10** **Clicar numa linha** leva ao mesmo destino da linha na tela Alertas (a ficha e a aba do dono, o aviso ou o espelho do ponto) e fecha o menu. _(fonte: 033a)_
- **RN-11** **Estados:** carregando (3 linhas-esqueleto); vazio ("Nenhuma notificação agora.", com o rodapé); erro ("Não foi possível carregar as notificações." com "Tentar de novo", e o rodapé). O menu busca de novo cada vez que abre. _(fonte: padrão da 005 RN-18)_
- **RN-12** **Fechar e teclado:** Esc (o foco volta ao sino), clique fora, "Acessar notificações" ou uma linha. O sino tem `aria-haspopup` e `aria-expanded`; setas andam entre as linhas. _(fonte: acessibilidade, como o menu do nome da 038)_
- **RN-13** **Permissão:** o menu mostra só o que a pessoa vê na tela Alertas (a mesma consulta, filtrada no servidor). _(fonte: 016a; 050a)_

## Critérios de aceite
- **CA-1** (grupo flutuante) Dado o Sr. Lessa numa janela de 1440 × 900, Quando clica em "Operação", Então abre o painel à direita do menu com "Operação" no título e Escala do dia, Fadiga e Ocorrências; a posição de "Viagens" no menu lateral não muda (mesmo `top` antes e depois).
- **CA-2** (animação) Dado o painel abrindo, Então a transição dura entre 150 e 200 ms (conferida no estilo calculado); com `prefers-reduced-motion: reduce` emulado, não há deslocamento.
- **CA-3** (fechar) Dado o painel aberto, Quando o Sr. Lessa clica em "Escala do dia", Então vai para a Escala e o painel fecha; Quando abre de novo e aperta Esc, Então o painel fecha e o foco está em "Operação"; Quando clica fora, Então fecha.
- **CA-4** (um por vez) Dado a Equipe Movia com "Operação" aberto, Quando clica em "Plataforma", Então "Operação" fecha e "Plataforma" abre.
- **CA-5** (teclado) Dado o foco em "Operação", Quando aperta Enter, Então o foco vai para "Escala do dia"; seta para baixo vai para "Fadiga"; Tab fecha o painel.
- **CA-6** (página atual) Dado a página `/fadiga`, Então "Operação" fica destacado e, aberto o painel, "Fadiga" aparece marcado.
- **CA-7** (celular) Dado 390 px, Então o menu lateral não aparece e "Mais" continua listando os grupos como antes.
- **CA-8** (respiro) Dado a Equipe Movia numa janela de 1440 × 700 (menu mais alto que a janela), Quando rola o menu até o fim, Então há pelo menos 32 px entre o último item e o logo do Movia. Numa janela de 1440 × 1200, o logo fica no pé do menu.
- **CA-9** (menu do sino) Dado o Sr. Lessa na HML, com a massa de alertas, Quando clica no sino, Então continua na mesma tela, e abre o menu com "Notificações", o total igual ao número do sino, até 10 linhas começando pelos vencidos, e o botão "Acessar notificações" no rodapé.
- **CA-10** (rolagem só na lista) Dado uma janela de 1440 × 600, Quando o menu do sino abre com 10 linhas, Então só a lista rola; o cabeçalho e "Acessar notificações" continuam visíveis no alto e no pé do menu.
- **CA-11** (destinos) Dado o menu aberto, Quando o Sr. Lessa clica numa linha de documento vencido de ônibus, Então abre a ficha desse ônibus na aba Documentos e o menu fecha; Quando clica em "Acessar notificações", Então abre `/alertas`.
- **CA-12** (estados) Dado a API de alertas falhando, Quando abre o sino, Então vê "Não foi possível carregar as notificações." com "Tentar de novo" e o rodapé. Dado uma empresa de teste sem alertas, Então vê "Nenhuma notificação agora.".
- **CA-13** (permissão) Dado o Edson (Manutenção), Quando abre o sino, Então não há linha de documento de motorista.
- **CA-14** (teclado do sino) Dado o foco no sino, Quando aperta Enter, Então o menu abre; Esc fecha e devolve o foco ao sino.

## Dados de teste
Massa da HML (alertas de documento, preventiva e avisos do seed); Sr. Lessa (Diretor), Edson Pires (Manutenção), Equipe Movia (com o grupo Plataforma). Empresa sem alertas: criada no teste.

## Fora do escopo
- Notificação lida ou não lida, notificação por push ou por e-mail.
- Passar o mouse para abrir o grupo; menu lateral recolhido.
- Mudar a tela Alertas.

## Perguntas em aberto
- [x] (não bloqueante) O que são as "últimas notificações"? — [DECISÃO] as mais urgentes da tela Alertas, na ordem dela (RN-9). Se a Isabela quiser uma caixa de notificações com hora de chegada e "lida", vira demanda própria.

## Notas do analista
- **Tamanho:** 2,5 dias.
- **Arquivos compartilhados:** `casca.html`, `casca.ts`, `casca.scss` também mudam na 050a (menu por permissão), na 050f (menu do nome) e na 058 (texto "Reportar um problema"). Esta demanda mexe no menu lateral e no sino; não mexer no menu do nome.
- O componente de painel flutuante do grupo pode ser reaproveitado pelo menu do sino (mesmo comportamento de fechar e de foco).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Frontend, só a casca** (`casca/casca.html`, `casca.ts`, `casca.scss`, `casca-celular.scss`); o menu do nome não muda.
- **Painel do grupo:** um painel só, `position: fixed`, irmão do menu lateral (fora da rolagem dele), com o topo no `getBoundingClientRect()` do grupo e corrigido para caber na janela. Fica sempre no DOM e abre e fecha por classe (opacidade + `translateX(-8px → 0)`, 180 ms ao abrir e 120 ms ao fechar, `visibility` no fim), para a animação valer nos dois sentidos. Com `prefers-reduced-motion`, sem deslocamento. Fecha ao navegar, no clique fora, no Esc (foco volta ao grupo), no clique no grupo e ao abrir outro. Teclado: Enter/Espaço (clique com `detail === 0`) leva o foco ao primeiro subitem; setas andam; Tab fecha e segue para o próximo item do menu (Shift+Tab volta ao grupo). O grupo fica destacado sempre que a página é de um subitem dele.
- **Respiro do logo:** `margin-bottom: 32px` no `nav`, com o logo em `margin-top: auto`.
- **Menu do sino:** componente novo `casca/menu-do-sino.ts` (botão + `cdkMenu`, como o menu do nome, que já resolve foco, setas, Esc e clique fora). Busca `GET /api/alertas` a cada abertura; ordena pela severidade, como a tela Alertas, e mostra até 10; o total do cabeçalho atualiza o número do sino. Destino de cada linha igual ao link da linha na tela Alertas. Selo do prazo traduzido do texto do servidor ("venceu há 6 dias" → "Venceu há 6 dias", "9 dias" → "Vence em 9 dias").
- **Sem backend e sem migração:** a permissão (RN-13) é a mesma consulta de Alertas, filtrada no servidor.
- **Testes:** unitários na casca e no menu do sino (cada CA citado) e e2e `casca-057.spec.ts` (CA-1 a CA-14 com o seed); ajuste dos testes que esperavam o grupo dentro do menu e o sino como link.
- **Riscos:** conflito em `casca.*` com a trilha 1 (só mexo no menu lateral e no sino); e2e de outras telas que clicavam em `a.sino` ou `aside a.subitem`.
## Notas do dev
**Como testar à mão** (seed local, 1440 px): entrar como `diretor.lessa@exemplo.com.br` e clicar em "Operação": o painel abre à direita, com "Operação" no título; "Viagens" não sai do lugar. Esc fecha e devolve o foco; clicar fora fecha; Enter no grupo leva o foco ao primeiro subitem, setas andam, Tab fecha. Em `/fadiga`, "Operação" fica em destaque e o painel marca "Fadiga". Como `equipe.movia@exemplo.com.br` (HML), "Operação" e "Plataforma" se alternam; numa janela baixa, o logo fica a 32 px do último item. O sino abre "Notificações" sem sair da tela; a linha e "Acessar notificações" levam ao destino e fecham o menu.

**Testes por CA**
- CA-1: `casca-057.spec.ts` (unitário) "CA-1/RN-1 …" (2 testes); e2e `casca-057.spec.ts` "CA-1, CA-2, CA-3, CA-5 e CA-6 …".
- CA-2: e2e "CA-1, CA-2, …" (duração entre 150 e 200 ms no estilo calculado) e "CA-2: com reduzir movimento …".
- CA-3: unitários "CA-3/RN-3 …" (3 testes); e2e "CA-1, CA-2, CA-3, …".
- CA-4: unitário "CA-4/RN-3 …"; e2e "CA-4: com Operação aberto, Plataforma …".
- CA-5: unitários "CA-5/RN-4 …" (2 testes); e2e "CA-1, …, CA-5 …".
- CA-6: unitário "CA-6/RN-5 …"; e2e "CA-1, …, CA-6".
- CA-7: e2e "057 CA-7: celular (390 px)"; `barra-inferior.spec.ts` continua passando.
- CA-8: e2e "057 CA-8: respiro do logo".
- CA-9: `menu-do-sino.spec.ts` "CA-9/RN-8 …" e "CA-9: com mais de 10 …"; e2e "CA-9, CA-11 e CA-14 …".
- CA-10: unitário "CA-10/RN-9 …"; e2e "CA-10: numa janela de 600 px …".
- CA-11: unitários "CA-11/RN-10 …" e "CA-11: Acessar notificações …"; e2e "CA-9, CA-11 e CA-14 …".
- CA-12: unitários "CA-12/RN-11 …" (2 testes); e2e "CA-12: com a API falhando …".
- CA-13: unitário "CA-13/RN-13 …" (a mesma consulta `GET /api/alertas`); e2e "CA-13: a manutenção não vê linha de documento de motorista".
- CA-14: unitários "CA-14/RN-12 …" e "CA-14: Esc com o foco ainda no sino …"; e2e "CA-9, CA-11 e CA-14 …".

**Decisões**
- [DECISÃO] O painel do grupo é branco, no padrão do menu do nome (038), como diz a linha "Sem design" da demanda; o subitem atual fica em vermelho-claro.
- [DECISÃO] O painel fica no DOM o tempo todo e abre e fecha por classe (180 ms ao abrir, 120 ms ao fechar), para a animação valer nos dois sentidos; fechado, fica `inert` e `aria-hidden`.
- [DECISÃO] O grupo fica em destaque sempre que a página é de um subitem dele (com o painel fechado), e não só "aberto com a página dentro" (038 RN-3), porque o painel agora fecha ao navegar.
- [DECISÃO] Tab no painel fecha e vai ao item do menu depois do grupo; Shift+Tab volta ao grupo. Home e End vão ao primeiro e ao último subitem.
- [DECISÃO] O selo do prazo no menu do sino é traduzido do texto da tela Alertas ("venceu há 6 dias" → "Venceu há 6 dias", "9 dias" → "Vence em 9 dias", "faltam 420 km" → "Vence em 420 km", "sem data — completar" → "Sem data"); no aviso, a situação como vem.
- [DECISÃO] O total do cabeçalho do menu é o tamanho da lista lida ao abrir, e atualiza o número do sino, para os dois baterem (CA-9).
- [DECISÃO] Na linha de preventiva sem OS, o destino é o plano na ficha do ônibus ("Ver plano" da tela Alertas), porque "Gerar OS" é uma ação, não um destino.
- [DECISÃO] O e2e do CA-12 simula a empresa sem alertas com a resposta vazia da API (a mesma que o servidor dá a uma empresa sem alertas); o estado vazio também tem teste unitário.
- O sino virou componente próprio (`casca/menu-do-sino.*`), para não mexer no menu do nome, que a trilha 1 muda na 050f.

**Débitos**
- Nenhum.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Lint, testes unitários (1.270), build e os e2e das telas tocadas (`casca-057`, `casca-038`, `alertas`, `escala`, `plataforma`, `entrar`, `fadiga`) verdes na branch.
