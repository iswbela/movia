---
id: 038
titulo: Deixar a casca do sistema (menu lateral e topo) igual ao design atual
status: concluida
prioridade: MVP
depende_de: [004, 016b]
telas: ["docs/design/atual/Cadastros-Onibus.dc.html (aside e header: logo, menu, grupo Cadastros em árvore, rodapé do menu; topo com busca, Avisar um problema, sino e usuário)", "docs/design/atual/Home v2.dc.html (mesma casca: grupo Cadastros fechado, seta do usuário)", "docs/design/atual/Alertas.dc.html (sino na própria tela de Alertas)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 038 — Deixar a casca do sistema (menu lateral e topo) igual ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A casca (004) foi feita a partir das exportações antigas e foi ganhando peças de outras demandas: "Avisar um problema" (016b), o sino (016a), os grupos Operação e Financeiro, os itens Manutenção e Usuários, e a versão de celular (barra inferior e "Mais"). Todas as telas do design atual (`docs/design/atual/`, ADR-011) usam a mesma casca, e a de hoje se afastou dela em alguns pontos: o "Avisar um problema" é grafite (no design, vermelho-claro), o sino é vermelho-claro em todas as telas (no design, cinza fora de Alertas), o cabeçalho do grupo Cadastros fica sempre em negrito, o usuário não tem o desenho do design, e o espaço entre os itens do topo é outro.

Como a casca vale para todas as telas, a fidelidade dela fica nesta demanda, e não nas demandas de cada tela (037a, 036, 033a, 030a citam esta).

**O que é de outras demandas e não muda aqui:**
- o **número ao lado de "Alertas"** no menu e o **selo do sino** (033a RN-12 e RN-13);
- o **Financeiro** como item único, sem submenu (030a RN-1);
- o **logo da empresa** e o item "Configurações" (035);
- o componente de **avisos** no rodapé (toast), que já segue o design (pílula grafite, centro embaixo, "×").

## O que muda (comparação com a tela de hoje)
| Parte | Hoje | Design atual (passa a valer) |
|---|---|---|
| Alto do menu, com logo da empresa (035) | Logo e nome ao lado (035 RN-5) | Só o logo, com 36 px de altura |
| Cabeçalho de grupo | Sempre 600 e escuro | Fechado ou sem a página atual: como os outros itens (400, `#4b4a48`); aberto com a página atual dentro: 600, `#24221f` |
| Topo | Itens à direita, espaço de 12 px | Itens à direita, espaço de 16 px |
| "Avisar um problema" | Pílula grafite | Pílula vermelho-clara com o ícone de alerta |
| Sino | Vermelho-claro em todas as telas | Cinza `#f5f6f8` com o ícone escuro; vermelho-claro só na tela de Alertas |
| Usuário | Avatar, nome, perfil e seta | Avatar grafite de 40 px, nome em negrito, perfil abaixo (mantido) e a seta cinza |

## Objetivo
Em qualquer tela da gestão, o menu lateral e o topo ficam iguais ao design em 1440 px, sem mudar o que cada item faz nem quem vê cada item.

## Histórias
- Como diretor, quero que o sistema tenha a mesma cara do design aprovado em todas as telas, para não estranhar ao trocar de tela.
- Como tráfego, quero que o botão "Avisar um problema" se destaque do resto do topo sem parecer o botão principal da tela, para achar rápido quando algo acontece.

## Regras de negócio

**Menu lateral**
- **RN-1** **Alto do menu:** com o logo da empresa (035), aparece **só o logo**, com 36 px de altura, largura proporcional, alinhado à esquerda, margem `0 8px 28px`, com o texto alternativo igual ao nome da empresa. Sem logo, continua o selo com o código e o nome (004 RN-5). Isto substitui o "com o nome ao lado" da 035 RN-5. Se a 035 ainda não estiver na `main`, vale só o caso sem logo, e o caso com logo passa a valer quando ela entrar. _(fonte: design, `<img … style="height:36px">`; ADR-012 autoriza o logo da Irmãos Lessa)_
- **RN-2** **Itens e grupos:** a casca mantém os itens que o produto tem e o design não mostra (o grupo Operação com Escala do dia e Ocorrências; Manutenção e Usuários em Cadastros), porque são telas que existem e não têm outro lugar. As regras de quem vê cada item não mudam (004 RN-4 e as demandas de cada módulo). _(fonte: design, menu; decisão do analista, D-1)_
- **RN-3** **Desenho dos itens** (como o design):
  - item: 15 px, `padding 12px 14px`, cantos de 12 px, ícone de 20 px, espaço de 12 px, texto `#4b4a48`, fundo `#f5f6f8` no hover;
  - item atual: fundo vermelho-claro e texto vermelho da marca (#E11D2E), 600, como hoje;
  - **cabeçalho de grupo:** fechado, ou aberto sem a página atual dentro, igual a um item comum (400, `#4b4a48`); aberto **com** a página atual dentro, 600 e `#24221f`. A seta (16 px, `#8a8986`) gira 90° quando aberto;
  - subitens: árvore com linhas de 1 px `#dcdee2` (a do último subitem vai só até o meio), recuo de 24 px, texto 14 px em `padding 8px 12px`, cantos de 10 px;
  - separador antes de Relatórios: 1 px `#ebedf0`, margem `14px 10px`.

  _(fonte: design, `<summary>` aberto com `font-weight:600; color:#24221f` na tela de Ônibus e fechado com `color:#4b4a48` no Início)_
- **RN-4** **Rodapé do menu:** continua a marca Movia discreta (004 RN-6). O bloco "Precisa de ajuda? Fale com o suporte" do design **não entra**: ainda não há canal de suporte (004 RN-10; pergunta P-1). "Reiniciar demo" nunca entra. _(fonte: 004 RN-6 e RN-10)_

**Topo**
- **RN-5** **Barra do topo:** branca, borda inferior `#ebedf0`, `padding 16px 32px`, itens à direita, com **16 px** entre eles, nesta ordem: "Avisar um problema", sino, usuário. A **busca "Buscar no sistema…" não entra**: o sistema não tem busca geral, e no protótipo ela também não funciona (pergunta P-2). _(fonte: design, `<header>`; `docs/revisao/briefing-conselho-prototipo.md`: "campo 'Buscar no sistema…', que não funciona")_
- **RN-6** **"Avisar um problema"** (para os perfis da 016b, como hoje): pílula de 44 px de altura, `padding 11px 16px`, fundo vermelho-claro (o mesmo do item atual do menu), texto e ícone de alerta (18 px) no vermelho do item atual do menu, 14 px, **700**; fundo um tom mais escuro no hover (o `#fbdcd7` do design). O clique abre o "Avisar um problema" da 016b, sem mudança. O mesmo desenho vale para o botão da ficha do ônibus (037b) e do motorista. _(fonte: design, botão `openAvisar`, `background:#fdecea; color:#b3261a`, com o vermelho da marca no lugar do vermelho do design)_
- **RN-7** **Sino:** círculo de 44 px com fundo `#f5f6f8` e o ícone do sino em `#24221f` (20 px, traço 1,8). **Na tela de Alertas** (`/alertas`), o fundo é vermelho-claro, como no `Alertas.dc.html`. O selo, o número e o nome acessível são os da 033a (RN-12), sem mudança. _(fonte: design, sino em todas as telas com `background:#f5f6f8`; em Alertas, `background:#fdecea`. Ajusta a 033a RN-12, que descreve só a tela de Alertas)_
- **RN-8** **Usuário:** avatar redondo de 40 px, fundo `#24221f`, iniciais brancas em 14 px, 700; o nome em 14 px, 700; abaixo, o rótulo do perfil (14 px, cinza), **mantido** porque a 007 o exige ("Admin da empresa", "Admin do sistema"; 007 CA-10); a seta para baixo de 16 px em `#8a8986`. Clicar abre o menu com a empresa e "Sair", como hoje (004 RN-7). _(fonte: design, bloco do usuário em `Home v2.dc.html`, com a seta; perfil: 007)_

**Área de conteúdo, celular e visual**
- **RN-9** **Conteúdo:** fundo `#f5f6f8`, `padding 20px 32px 48px`, largura máxima de 1560 px (como hoje). _(fonte: design, `<main>`)_
- **RN-10** **Celular** (até 768 px): o design não tem versão de celular da casca. A barra inferior, o "Mais" e o topo do celular continuam como hoje; só o "Avisar um problema" (só o ícone) e o sino ganham as cores da RN-6 e da RN-7. _(fonte: [HIPÓTESE])_
- **RN-11** O design manda (ADR-011): medidas, cantos e cores do arquivo, com a fonte Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar dos vermelhos do design. As cores novas viram tokens CSS (004 RN-11). Nunca entram "Reiniciar demo", "Relógio da demo" nem "dados de exemplo".

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40**. Usuários do seed local da IML.

- **CA-1** (Avisar um problema) Dado `diretor.lessa@exemplo.com.br` no Início, Então o topo mostra, da esquerda para a direita, "Avisar um problema" (pílula vermelho-clara, texto e ícone vermelhos, 700), o sino e o bloco do usuário, com 16 px entre eles, e não mostra "Buscar no sistema…". Quando clica em "Avisar um problema", Então abre o "Avisar um problema" da 016b, como antes.
- **CA-2** (sino) Dado o diretor no Início e em Cadastros › Ônibus, Então o sino tem fundo `#f5f6f8` e o ícone escuro. Quando ele abre Alertas, Então o sino fica com o fundo vermelho-claro. Em todas, o selo e o número são os da 033a.
- **CA-3** (grupo com a página atual) Dado o diretor em Cadastros › Ônibus, Então o grupo Cadastros está aberto, com o cabeçalho em 600 e `#24221f`, e "Ônibus" destacado (`aria-current="page"`). Quando ele vai para o Início, Então o grupo Cadastros aparece fechado, com o cabeçalho igual aos outros itens (400, `#4b4a48`). Quando ele abre o grupo pelo teclado, Então o cabeçalho continua em 400, porque a página atual não está dentro.
- **CA-4** (usuário) Dado o diretor, Então o topo mostra o avatar grafite "SL", "Sr. Lessa" em negrito, "Diretor" abaixo e a seta cinza. Dado `marcela.bastos@exemplo.com.br`, Então mostra "MB", "Marcela Bastos" e "Admin da empresa". Clicar no bloco abre o menu com "IML · Irmãos Lessa" e "Sair", e "Sair" volta ao login (004 CA-7).
- **CA-5** (alto do menu) Dado a IML sem logo, Então o alto do menu mostra o selo "IML" e "Irmãos Lessa". Dado o logo da IML enviado pela 035 (quando ela estiver na `main`), Então o alto do menu mostra só a imagem, com 36 px de altura e o texto alternativo "Irmãos Lessa", sem o selo e sem o nome escrito.
- **CA-6** (perfis não mudam) Dado `julio.ramos@exemplo.com.br` (tráfego) e `edson.pires@exemplo.com.br` (manutenção), Então os itens do menu são os mesmos de antes desta demanda (sem Financeiro e Usuários para os dois; para a manutenção, também sem Escala do dia, Viagens, Mapa, Motoristas, Clientes e linhas e Relatórios). Dado `renata.duarte@exemplo.com.br` (cliente), Então continua a tela "Acesso não autorizado", sem a casca.
- **CA-7** (sem demonstração) Dado qualquer tela da gestão, Então não aparecem "Reiniciar demo", "Relógio da demo", "dados de exemplo", "Precisa de ajuda?" nem "Buscar no sistema…".
- **CA-8** (largura e teclado) Dado 1280×800, Então não há rolagem horizontal na página e o menu fica fixo ao rolar (004 CA-12). Dado só o teclado, Então a ordem do Tab continua a da 004 (menu, depois "Avisar um problema", sino e usuário), com o foco sempre visível.
- **CA-9** (celular) Dado 375×812, Então a barra inferior e o "Mais" funcionam como hoje, e o "Avisar um problema" (só o ícone) e o sino têm as cores da RN-6 e da RN-7.
- **CA-10** (comparação visual) Dado o diretor em 1440×900 no Início e em Cadastros › Ônibus, Quando as capturas do app são postas ao lado das capturas do `Home v2.dc.html` e do `Cadastros-Onibus.dc.html` (só a casca), Então menu, itens, grupo em árvore, separador, topo, "Avisar um problema", sino e usuário seguem o design. **Diferenças aceitas:**
  - Poppins e vermelho da marca #E11D2E;
  - sem a busca "Buscar no sistema…";
  - marca Movia no rodapé do menu no lugar de "Precisa de ajuda? Fale com o suporte";
  - sem logo (035 fora da `main`): selo e nome da empresa no alto do menu;
  - itens que o design não tem (grupo Operação, Manutenção e Usuários em Cadastros) e o Financeiro conforme a 030a;
  - rótulo do perfil abaixo do nome.

**Não se aplica nesta demanda:** isolamento (a casca não lê dado novo; o logo é da 035); auditoria (nada é gravado); estados de vazio, carregando e erro (os do sino são da 033a); formatos pt-BR (não há data, hora, moeda nem placa).

## Dados de teste
Usuários do seed local (004, 006, 007): Sr. Lessa (diretor), Marcela Bastos (administrador), Júlio Ramos (tráfego), Edson Pires (manutenção), Renata Duarte (cliente). Logo da IML: o do CA-4 da 035, gerado pelo teste (nenhum logo real no repositório, 035).

## Fora do escopo
- **Busca geral** do topo (pergunta P-2).
- **Canal de suporte** e o bloco "Precisa de ajuda?" (pergunta P-1).
- Número de Alertas no menu e selo do sino (033a); Financeiro em item único (030a); envio do logo (035).
- Versão de celular desenhada (o design não tem).
- Recolher o menu.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) O design tem, no pé do menu, "Precisa de ajuda? Fale com o suporte". Quando houver um canal de suporte (e-mail ou WhatsApp da equipe Movia), trocamos a marca Movia por esse bloco, com o link? — quem responde: Isabela.
- [ ] **P-2** (bloqueante? não) O topo do design tem "Buscar no sistema…", que no protótipo não funciona. Abrimos uma demanda de busca geral (ônibus por prefixo ou placa, motoristas, linhas e viagens pelo número)? Até lá, o campo não aparece, para não mostrar algo que não funciona. — quem responde: Isabela.

## Notas do analista
- **D-1** Itens que o design não tem ficam (RN-2). A alternativa seria "Operação" levar direto à Escala, como no design, e Ocorrências virar uma aba da Escala; isso muda a navegação de uma tela que já existe e não é fidelidade visual. Se a Isabela preferir, vira uma demanda própria.
- **D-2** O rótulo do perfil fica abaixo do nome (RN-8), mesmo o design mostrando só o nome, porque a 007 tem um critério e uma história para ele.
- **D-3** A 033a (RN-12) descreve o sino com fundo vermelho-claro, como ele aparece na tela de Alertas. Nas outras telas do design o fundo é cinza; a RN-7 desta demanda registra os dois casos. A coordenação deve conferir a 033a com esta.
- **Tamanho estimado:** P, cerca de 1 dia, só frontend.
- **Testes que mudam:** `casca.spec.ts` (estilo do grupo e do botão "Avisar um problema"), `barra-inferior.spec.ts` (cores no celular), a comparação visual da 004.
- **Ligação:** 033a, 030a, 035, 036 (D-2 e D-12 citam esta demanda), 037a, 037b e 037c.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
Só frontend, sem migração e sem mudança de API.

- `frontend/src/styles.scss`: o vermelho do item atual do menu (`--mv-menu-ativo-texto`) passa a ser o da marca (#E11D2E, ADR-011 e RN-3); tokens novos para o topo: `--mv-avisar-fundo-hover` (#fbdcd7), `--mv-topo-botao-fundo` (#f5f6f8) e `--mv-topo-botao-icone` (#24221f).
- `frontend/src/app/casca/casca.ts` e `casca.html`: a URL atual vira um sinal; o cabeçalho de grupo só fica em 600 e `#24221f` quando está aberto e contém a página atual (classe `com-atual`); ao navegar, ficam abertos só o grupo da página atual (CA-3: no Início, Cadastros aparece fechado); o sino ganha a classe `na-tela` em `/alertas`.
- `frontend/src/app/casca/casca.scss`: espaço de 16 px no topo; "Avisar um problema" vermelho-claro, 700, `padding 11px 16px`; sino cinza com ícone escuro (vermelho-claro em Alertas); usuário com avatar 700, nome 700, seta `#8a8986` e `padding-left 8px`, sem fundo no hover.
- `casca-celular.scss`: nada muda além do que vem das regras de cima (as cores valem também no celular, RN-10).
- Testes: `casca.spec.ts` e `barra-inferior.spec.ts` ganham os testes da 038 (classes e estilos calculados).
- Riscos: o token do item atual também é usado na Escala e na lista de ônibus (passam ao vermelho da marca, como as demandas 036 e 037a pedem); o botão da ficha do ônibus e do motorista fica com a 037b, que mexe no mesmo arquivo de estilo.
## Notas do dev
Branch: `demanda/038-casca-fiel-ao-design`. Só frontend; sem migração e sem mudança de API.

**Como testar à mão:** entre como `diretor.lessa@exemplo.com.br` em 1440 px. No Início: topo com "Avisar um problema" (pílula vermelho-clara), sino cinza e "SL · Sr. Lessa · Diretor" com a seta cinza; Cadastros fechado, em 400. Abra Cadastros › Ônibus: o grupo fica aberto, em 600 e grafite, e "Ônibus" destacado. Abra Alertas: o sino fica vermelho-claro. Volte ao Início: Cadastros fecha. Em 375 px: barra inferior e "Mais" como antes, com as mesmas cores no ícone de "Avisar um problema" e no sino.

**Testes por critério:**
| CA | Unitário (`frontend/src/app/casca/casca.spec.ts`, bloco "038") | Ponta a ponta (`frontend/e2e/casca-038.spec.ts`) |
|---|---|---|
| CA-1 | "CA-1: o topo tem…" e "CA-1: clicar em…" | "CA-1, CA-2, CA-3, CA-4 e CA-7…" (cores, 700, 44 px, 16 px entre os itens, abre o modal) |
| CA-2 | "CA-2: o sino fica cinza…" | mesmo teste (cores em Início, Ônibus e Alertas) |
| CA-3 | "CA-3: em Cadastros › Ônibus…" | mesmo teste (400/600, cor, Enter no cabeçalho) |
| CA-4 | "CA-4: o diretor…" e "CA-4: a administradora…" | "CA-4: a administradora…" (com "Sair") e o teste do diretor |
| CA-5 | "CA-5: sem logo…" | — |
| CA-6 | "CA-6: os itens do tráfego…" e "CA-6: o cliente…" | "038 CA-6: tráfego e manutenção…" |
| CA-7 | "CA-7: nada de demonstração…" | teste do diretor |
| CA-8 | "CA-8: na ordem do documento…" | "038 CA-8: 1280×800 e teclado" |
| CA-9 | — | "038 CA-9: celular" |
| CA-10 | — | capturas em `docs/qa/capturas/038/` |

Os 5 testes de ponta a ponta passaram localmente, com banco descartável e backend no perfil local. Frontend: lint ok, 743 testes ok e build ok. O aviso de orçamento do `escala.scss` já existia.

**Decisões:**
- **Logo (RN-1 e CA-5):** a 035 ainda não está na `main` e `assets/lessa.png` não está no repositório. Por isso o alto do menu continua com o selo "IML" e "Irmãos Lessa" (diferença aceita no CA-10). O caso "só o logo, 36 px" fica para quando a 035 entrar, e é ela quem leva o campo do logo para a sessão.
- **Vermelho do item atual e contraste (ajuste da coordenação, 11/10/2026):** o texto vermelho sobre o vermelho-claro #fdecea (o item atual do menu, os subitens e a Escala, que usam `--mv-menu-ativo-texto`, e o texto e o ícone de "Avisar um problema", em `--mv-avisar-texto`) usa **#C8152A**, o tom de hover da marca, com contraste de 5,1:1 (WCAG AA). O #E11D2E daria 4,2:1 e fica só nos fundos com texto branco. Por isso, o selo do botão Filtros da lista de ônibus, que usava o token do menu como fundo, passou a `--mv-cor-marca`: é uma linha em `frota/lista-de-onibus.scss`, arquivo da 037a. A nota foi registrada na ADR-011 (`docs/decisoes.md`).
- **Grupos ao navegar (CA-3):** ao abrir uma página, fica aberto só o grupo que a contém. Antes, um grupo aberto à mão continuava aberto nas outras páginas. Os testes de ponta a ponta que abrem Cadastros a partir do Início não mudam.
- **Altura das linhas do menu:** a altura de linha passou a 1,5, como no design: os itens vão de 47,5 px a 50,5 px de passo, e os subitens de 38 px a 41 px. Isso deixa Início, Operação e Cadastros na mesma altura das capturas do design.
- **Usuário:** sem fundo no hover, como no design; foco visível pelo contorno vermelho, como antes. O perfil fica abaixo do nome, em `#6b6966`.
- Tokens novos em `styles.scss`: `--mv-avisar-fundo`, `--mv-avisar-texto`, `--mv-avisar-fundo-hover` (#fbdcd7), `--mv-topo-botao-fundo` (#f5f6f8) e `--mv-topo-botao-icone` (#24221f).

**Diferenças que sobraram em relação ao design (todas aceitas no CA-10):** Poppins e o vermelho da marca; sem "Buscar no sistema…"; marca Movia no pé do menu; selo e nome da empresa no lugar do logo; Operação e Financeiro como grupos com seta, além de Manutenção e Usuários em Cadastros; perfil abaixo do nome. O número ao lado de "Alertas" no menu é da 033a e não entra aqui.

**Pendências e débitos:**
- O botão "Avisar um problema" da ficha do ônibus e da ficha do motorista (RN-6) **não mudou** nesta entrega. Os dois usam `frota/ficha-do-onibus.scss`, que é da 037b, em paralelo. A 037b pode usar os tokens `--mv-avisar-*` e copiar o desenho de `.avisar` em `casca.scss`.
- Quando a 035 entrar, ela deve mostrar no alto do menu só a imagem do logo, com 36 px de altura e `alt` igual ao nome da empresa, e cobrir o segundo caso do CA-5.
- A 030a, que transforma o Financeiro em item único, não conflita com esta demanda: o teste de CA-6 só cobre tráfego e manutenção, que não veem o Financeiro.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
