---
id: 058
titulo: Trocar "Avisar um problema" por "Reportar um problema" e abrir o aviso numa gaveta formatada, sobre a tela de origem
status: concluida
prioridade: MVP
depende_de: [016b, 016c, 041, 042]
telas: ["AvisarProblema.dc.html (modal, 041)", "Viagens 1b.dc.html, linhas 249 a 293 (padrão da gaveta lateral, 032b)", "Topo da casca (038); fichas do ônibus (037b) e do operador (013a)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 058 — "Reportar um problema" e a gaveta do aviso sem tela vazia

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026), sobre Problemas:
- "Trocar o texto 'Avisar um problema' por 'Reportar um problema' em todo o sistema (botões, títulos, toasts, testes)."
- "Bug: ao criar um problema e logo visualizá-lo, o usuário cai numa tela branca com um painel lateral sem formatação. [...] Corrigir: o usuário nunca vai para uma tela vazia (a gaveta abre sobre a tela de origem ou sobre a ficha do ônibus) e a gaveta segue o design das outras gavetas do sistema (cabeçalho, seções, lista de definições, histórico, botões no padrão do revamp)."

Evidência (captura da Isabela, 27/10/2026): fundo cinza sem nada atrás; gaveta à direita com "Problema avisado", "Ônibus 1005 · Outro", rótulos e valores sem estilo, botões "Ver solução sugerida", "Trocar responsável", "Dar como resolvido" e "Cancelar aviso" quebrando linha, e o "×" cortado no canto.

O que o código mostra (27/10/2026):
- o painel do aviso é uma rota própria, `/pendencias/:id`, filha direta da casca: ao abrir, a tela de origem sai e só sobra o véu;
- o "Ver o aviso" da mensagem final (`avisar-um-problema.ts`) e vários links (Alertas, Ocorrências, Mapa, Manutenção, ficha do ônibus e os cartões do Início, que vêm do servidor) levam a esse endereço;
- o painel usa as classes antigas do painel da viagem (`cabecalho-do-painel`, `.fechar`, `dl`), mas o `painel-da-viagem.scss` foi refeito no design 1b (032b) com outros nomes (`.cabecalho`, `.topo`…), então o aviso perdeu a formatação.

## Objetivo
O botão e os textos dizem "Reportar um problema"; abrir um aviso, de qualquer lugar, mostra uma gaveta igual às outras do sistema sobre a tela em que a pessoa estava (ou sobre a ficha do ônibus ou do operador, quando o endereço é aberto direto), e fechar devolve a pessoa a essa tela.

## Histórias
- Como tráfego, quero reportar um problema e logo ver o aviso sem perder a tela em que eu estava.
- Como diretor, quero abrir o aviso que veio no Início e cair na ficha do ônibus com o aviso aberto.

## Regras de negócio
**Texto**
- **RN-1** **"Reportar".** "Avisar um problema" vira **"Reportar um problema"** em toda a interface: o botão do topo, os botões das fichas do ônibus e do operador, o rótulo do modal ("Reportar um problema · passo 1 de 3", "Reportar um problema · cruzado com a escala de hoje às HH:MM"), a solução sugerida (`modal-da-solucao`) e as mensagens da API. Pela mesma regra, o verbo na gaveta e no histórico novo muda: "Problema avisado" → "Problema reportado", "Avisado por" → "Reportado por". O substantivo "aviso" continua ("Ver o aviso", "Cancelar aviso"). Os testes (unitários e ponta a ponta) acompanham. Demandas e relatórios antigos não mudam (são registro da época). _(fonte: pedido da Isabela; [DECISÃO] estender ao verbo da gaveta, para não misturar "avisado" e "reportado" na mesma tela)_

**Onde a gaveta abre**
- **RN-2** **Sobre a tela de origem.** Abrir um aviso a partir de qualquer tela (a mensagem final do "Reportar um problema", Alertas, Ocorrências, Mapa, Manutenção, ficha do ônibus, ficha do operador, Início) abre a gaveta **sobre essa tela**, que continua desenhada atrás do véu, com os filtros, a aba e a rolagem como estavam. Fechar ("×", Esc ou clique no véu) devolve a pessoa a ela, sem recarregar. _(fonte: pedido da Isabela)_
- **RN-3** **Endereço aberto direto** (aba nova, link copiado, `/pendencias/:id` antigo, cartão do Início): a gaveta abre sobre a **ficha do dono** do aviso, na aba "Problemas e consertos" do ônibus ou na ficha do operador; sem dono (aviso geral ou de prazo sem dono), sobre a tela Alertas. Fechar deixa a pessoa nessa tela. O endereço `/pendencias/:id` continua valendo e leva a esse estado. "Aberto direto" é a página carregada do zero (aba nova, link de fora, recarregar); um clique dentro do Movia, mesmo num link com o endereço antigo (como o cartão do Início), segue a RN-2. _(fonte: pedido da Isabela)_
- **RN-4** **Endereço próprio.** Com a gaveta aberta, o endereço identifica o aviso (pode ser copiado e aberto em outra aba, pela RN-3), e "Voltar" do navegador fecha a gaveta antes de sair da tela. _(fonte: 016b RN-9, "o endereço abre direto numa aba nova")_
- **RN-5** **Nunca vazio.** Em nenhum caminho (inclusive carregando, erro, aviso não encontrado e sem permissão) a pessoa fica só com o véu sobre um fundo vazio: os estados aparecem dentro da gaveta formatada, sobre a tela da RN-2 ou da RN-3. Aviso não encontrado aberto direto cai em Alertas com a gaveta mostrando "Aviso não encontrado.". _(fonte: pedido da Isabela)_

**Visual da gaveta**
- **RN-6** **Igual às outras gavetas** (painel da viagem no design 1b, 032b; painel da OS, 024b): largura de até 560 px (tela cheia no celular), sombra e véu do design; **cabeçalho** com o rótulo ("Problema reportado" ou "Prazo"), o título, os selos e o "×" dentro do cabeçalho, inteiro e com área de toque de 40 px; **seções** com título ("O aviso", "Quem cuida", "Histórico"); **lista de definições** em grade, rótulo e valor alinhados como nas outras gavetas; **histórico** como linha do tempo, com quem, quando e o texto; corpo com rolagem própria e cabeçalho fixo. _(fonte: pedido da Isabela; design Viagens 1b)_
- **RN-7** **Botões no padrão do revamp:** canto de 10 px; "Dar como resolvido" é o vermelho (resolve); "Ver solução sugerida", "Trocar responsável", "Assumir" e "Cancelar aviso" são de contorno; ficam numa faixa de ações que quebra em linhas inteiras, sem botão cortado nem sobreposto, de 360 px a 1920 px. _(fonte: padrão de botões do revamp, decisão da Isabela)_
- **RN-8** **Nada muda no comportamento** da gaveta: o mesmo conteúdo, as mesmas ações e regras da 016b, 016c e 017b. _(fonte: 016b; 016c; 017b)_

## Critérios de aceite
- **CA-1** (texto) Dado o Júlio (Tráfego) na HML, Então o topo mostra "Reportar um problema"; as fichas do ônibus 1005 e de um operador mostram "Reportar um problema"; o modal mostra "Reportar um problema · passo 1 de 3". Uma busca por "Avisar um problema" nos arquivos `.ts` e `.html` do frontend e nos `.java` do backend só encontra comentários que citam demandas antigas.
- **CA-2** (o caso da captura) Dado o Júlio na ficha do ônibus 1005, aba Documentos, Quando reporta um problema "Outro" e clica em "Ver o aviso" na mensagem final, Então a gaveta abre sobre a ficha do 1005, que continua visível atrás do véu na aba Documentos; Quando fecha, Então está na ficha do 1005, aba Documentos, sem recarregar a página.
- **CA-3** (pelo topo, em outra tela) Dado o Júlio em Viagens com um filtro ligado, Quando reporta pelo topo e clica em "Ver o aviso", Então a gaveta abre sobre Viagens; ao fechar, o filtro continua ligado.
- **CA-4** (outros lugares) Dado um aviso aberto da massa, Quando o Sr. Lessa clica em "Ver o aviso" em Alertas, numa ocorrência e no painel do ônibus do Mapa, Então em cada caso a gaveta abre sobre a tela de onde veio, e fechar volta a ela.
- **CA-5** (endereço direto) Dado o endereço do aviso criado no CA-2, copiado e aberto numa aba nova, Então aparece a ficha do 1005 na aba "Problemas e consertos" com a gaveta aberta; fechar deixa na ficha. Dado `/pendencias/<id>` antigo, Então acontece o mesmo. Dado um aviso de motorista, Então abre sobre a ficha do operador. Dado um id que não existe, Então abre Alertas com a gaveta "Aviso não encontrado.".
- **CA-6** (Início) Dado o cartão do Início com um aviso, Quando o Sr. Lessa clica, Então a gaveta abre sobre o Início.
- **CA-7** (voltar do navegador) Dado a gaveta aberta sobre Alertas, Quando aperta "Voltar" do navegador, Então a gaveta fecha e Alertas continua.
- **CA-8** (visual) Dado a gaveta aberta numa janela de 1440 px e de 390 px, Então o "×" aparece inteiro dentro do cabeçalho; as seções têm título; rótulos e valores ficam na grade das outras gavetas; "Dar como resolvido" é vermelho e os outros botões de contorno, com canto de 10 px, sem nenhum cortado. A comparação é feita por captura ao lado da gaveta da viagem no PR.
- **CA-9** (estados formatados) Dado a API do aviso lenta ou falhando, Quando a gaveta abre, Então o esqueleto ou o erro com "Tentar de novo" aparecem dentro da gaveta formatada, sobre a tela de origem.
- **CA-10** (sem permissão) Dado o Edson (Manutenção) com o endereço de um aviso de motorista, Então a gaveta mostra "Acesso não autorizado" dentro dela, sobre Alertas, e não sobre um fundo vazio.
- **CA-11** (comportamento igual) Os testes da 016b, 016c, 017b e 041 continuam passando, ajustados só nos textos da RN-1 e nos seletores da gaveta.

## Dados de teste
Massa da HML: ônibus 1005; avisos abertos do seed `R__viagens_ficticias_pendencias.sql` (de ônibus e de motorista); Júlio Ramos (Tráfego), Sr. Lessa (Diretor), Edson Pires (Manutenção).

## Fora do escopo
- Mudar o conteúdo, os passos ou as regras do "Reportar um problema" (041) e da gaveta (016b, 016c, 017b).
- Trocar "aviso" por outro substantivo.
- Reescrever demandas, relatórios de QA e ADRs antigos (a ADR-011 cita o botão antigo; o dev acrescenta só uma nota).

## Perguntas em aberto
- [x] (não bloqueante) "Avisado por" também vira "Reportado por"? — [DECISÃO] sim (RN-1).

## Notas do analista
- **Tamanho:** 2 dias.
- **Arquivos compartilhados:** `casca.html` (texto do botão; a 057 mexe no lateral e no sino, na mesma trilha), `ficha-do-onibus.html` (a 054 também, mesma trilha), `ficha-do-motorista.html` (a 051a, trilha 2: se ela entrar antes, o texto muda na ficha do operador; conflito de uma linha).
- O cartão do Início monta o endereço no servidor (`PendenciasNoInicio`, "/pendencias/<id>"): a RN-3 mantém esse endereço válido, sem precisar mudá-lo.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Texto (RN-1):** "Avisar um problema" → "Reportar um problema" no topo (`casca.html`), nas fichas do ônibus e do operador, no modal (`modal-avisar.html`) e na solução (`modal-da-solucao.ts`); "Problema avisado"/"Avisado por" → "Problema reportado"/"Reportado por" na gaveta, no histórico (`pendencia.ts`) e no fallback da aba Problemas (`problemas-e-consertos.ts`); nota na ADR-011. Testes acompanham.
- **Gaveta sobre a tela (RN-2 a RN-5):** serviço novo `pendencias/gaveta-do-aviso.ts` abre o painel num diálogo do CDK (lateral, até 560 px, véu `mv-veu-painel`) por cima da tela atual, e empilha o endereço `/pendencias/:id` no histórico (`Location.go`); fechar (×, Esc, véu) volta um passo. "Voltar" do navegador e a navegação para outra tela fecham a gaveta. A rota `pendencias/:id` passa a ter só um `canActivate` (`abrirAvisoSobreATela`): dentro do Movia (`router.navigated`) abre a gaveta e cancela a navegação; aberto direto, lê o aviso (até 4 s) e redireciona à ficha do dono (ônibus na aba "Problemas e consertos" ou operador), ou a Alertas sem dono, não encontrado, sem permissão ou com falha, e abre a gaveta lá. Todos os links existentes (`['/pendencias', id]`, inclusive os do servidor) continuam iguais.
- **Visual (RN-6 e RN-7):** `painel-da-pendencia.*` refeito no padrão da gaveta 1b: cabeçalho fixo (rótulo, "×" de 40 px, título, selos), corpo com rolagem e seções com título, `dl.fatos` em grade, histórico em linha do tempo e a faixa de ações no pé (canto de 10 px; "Dar como resolvido" em vermelho, o resto em contorno). Os estados ficam dentro da gaveta.
- **Sem backend e sem migração.**
- **Riscos:** o endereço trocado fora do roteador (`Location`) precisa casar com o cancelamento da navegação; coberto por testes do serviço com `SpyLocation`.
## Notas do dev
**Como testar à mão** (seed local, `julio.ramos@exemplo.com.br`): na ficha do 1005, aba Documentos, "Reportar um problema" → "Outro" → "Sim" → "Ver solução sugerida" → "Só registrar"; na mensagem final, "Ver o aviso": a gaveta abre sobre a ficha (endereço `/pendencias/<id>`); "×", Esc, clique no véu ou "Voltar" do navegador fecham e deixam a ficha na aba Documentos, sem recarregar. Copiar o endereço numa aba nova abre a ficha do 1005 em "Problemas e consertos" com a gaveta. `/pendencias/00000000-0000-0000-0000-000000000000` abre Alertas com "Aviso não encontrado.".

**Testes por CA**
- CA-1: e2e `reportar-058.spec.ts` "CA-1, CA-2 e CA-5 …" (topo, ficha do 1005, modal "passo 1 de 3") e "CA-1, CA-5 e CA-10 …" (ficha do operador); unitários de casca, fichas e modal com o texto novo. Busca: `grep -rn "Avisar um problema"` nos `.ts`/`.html` do frontend e nos `.java` só encontra comentários que citam as demandas 016b/041.
- CA-2: e2e "CA-1, CA-2 e CA-5 …"; unitário `gaveta-do-aviso.spec.ts` "CA-2/RN-2 e RN-4 …" e "CA-2/RN-2: fechar volta …".
- CA-3: e2e "CA-3: pelo topo, em Viagens com um filtro …" (a busca continua e a página não recarrega).
- CA-4: e2e "CA-4, CA-6 e CA-7 …" (Alertas e a OC-0405). Mapa: o "Ver o aviso" do painel do ônibus só aparece para ônibus parado por aviso sem conserto, que a massa não tem; o link é o mesmo `['/pendencias', id]`, coberto pelo guard (unitário "CA-2/RN-2 e RN-4").
- CA-5: e2e "CA-1, CA-2 e CA-5 …" (aba nova, `/pendencias/<id>`, id que não existe) e "CA-1, CA-5 e CA-10 …" (aviso de motorista sobre a ficha do operador); unitários "CA-5/RN-3 …" (3 testes).
- CA-6: e2e "CA-4, CA-6 e CA-7 …" (o primeiro item de "Últimos alertas" com o endereço do aviso, pela interceptação da resposta, porque na massa o aviso do 1009 leva à OS dele).
- CA-7: e2e "CA-4, CA-6 e CA-7 …" (`goBack`); unitário "CA-7/RN-4 …".
- CA-8: e2e "CA-8: a gaveta como as outras …" (1440 px) e "058 CA-8: celular (390 px)", com captura em `test-results`; unitário `painel-058.spec.ts` "CA-8/RN-6 …" e "CA-8/RN-7 …".
- CA-9: e2e "CA-9: com a API lenta …"; unitário "CA-9/RN-5 …".
- CA-10: e2e "CA-1, CA-5 e CA-10 …"; unitários "CA-10/RN-5 …" e "CA-5, CA-10/RN-5 …".
- CA-11: os testes da 016b, 016c, 017b e 041 (unitários e e2e `avisar-041`, `alertas`, `ocorrencias`, `manutencao`, `inicio`, `onibus-037b`, `casca-038`, `entrar`) passam, ajustados só no texto e nos seletores (`.rotulo-da-gaveta`, `.entrada .texto`).

**Decisões**
- [DECISÃO] CA-10: a API responde 404 à manutenção que pede um aviso de motorista (016b RN-15, para não revelar que o aviso existe), e a RN-8 manda não mudar comportamento; por isso a gaveta mostra "Aviso não encontrado." (não "Acesso não autorizado"), dentro dela e sobre Alertas. O 403 de verdade continua mostrando "Acesso não autorizado" (teste unitário). Se a Isabela quiser o texto "Acesso não autorizado" nesse caso, é mudar o 404 da 016b.
- [DECISÃO] A faixa de ações foi para o pé da gaveta, como o rodapé da gaveta da viagem 1b; a ordem dos botões não mudou.
- [DECISÃO] "Aberto direto" é a primeira navegação da página (`router.navigated` falso); a espera pelo dono é de até 4 s, e depois disso a gaveta abre sobre Alertas e mostra o próprio carregamento.
- [DECISÃO] O rótulo da gaveta enquanto carrega é "Aviso".
- Nota na ADR-011 sobre o nome novo do botão.

**Débitos**
- O texto "avisado às 06:42" dos conflitos da Escala e do complemento de Alertas não mudou (fora da RN-1, que trata do botão, do modal e da gaveta).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Lint, testes unitários, build e os e2e das telas tocadas (`reportar-058`, `avisar-041`, `alertas`, `casca-038`, `entrar`, `onibus-037b`, `ocorrencias`, `inicio`, `manutencao`) verdes na branch.
