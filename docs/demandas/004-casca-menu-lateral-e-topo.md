---
id: 004
titulo: Navegar pelo Movia com o menu lateral e o topo do sistema
status: concluida
prioridade: MVP
depende_de: [002, 003]
telas: ["Sistema: menu lateral e topo (Cadastros-Onibus.dc.html)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-07
---

# 004 — Navegar pelo Movia com o menu lateral e o topo do sistema

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Depois do login (002), o usuário cai numa página Início provisória, com uma barra própria (logo, empresa, usuário e "Sair") e sem menu. Todas as telas do design do sistema (ADR-011) usam a mesma casca: o **menu lateral** à esquerda e o **topo** com o usuário. O cadastro de ônibus (005 e 006) é a primeira tela que precisa dela.

O antigo item "004 Cadastro de ônibus" do HANDOFF §12 passava de 3 dias e foi dividido em três demandas:
- **004 (esta):** a casca do sistema, com o menu lateral e o topo;
- **005:** a lista de ônibus com busca, filtros e ordenação;
- **006:** a ficha do ônibus, com novo, editar, desativar, reativar e histórico.

A referência visual é o menu lateral e o topo de `Cadastros-Onibus.dc.html`, no projeto do sistema do editor de design. A fonte é **Poppins**, e não a Manrope do arquivo (ADR-011).

## Objetivo
Depois de entrar, o usuário vê o menu lateral e o topo do Movia, sabe em que empresa está e com que perfil, chega ao Início pelo menu e sai pelo topo. Os módulos que ainda não existem aparecem como "em breve", sem levar a telas quebradas.

## Histórias
- Como diretor, quero ver todos os módulos do sistema num menu fixo, para saber onde cada coisa vai ficar e voltar ao Início de qualquer tela.
- Como membro da equipe Movia, quero ver sempre em que empresa estou, para não confundir os dados de um cliente com os de outro.
- Como usuário de tráfego, quero que o menu não me mostre o que eu não posso usar, para não me perder.

## Regras de negócio
- **RN-1** **Itens do menu lateral**, nesta ordem, com os ícones do design:
  1. Início;
  2. Operação;
  3. Viagens;
  4. Mapa;
  5. Alertas;
  6. Cadastros, um grupo que abre e fecha, desenhado como árvore (subitens recuados e ligados por uma linha vertical fina): Ônibus, Motoristas, Clientes e linhas;
  7. Financeiro;
  8. um separador;
  9. Relatórios;
  10. Configurações.

  _(fonte: design Cadastros-Onibus, menu lateral; ADR-008; ADR-009)_
- **RN-2** **Item sem tela:** fica visível, mas **indisponível**:
  - com a mesma aparência do item "Configurações" do design (opacidade reduzida e cursor padrão);
  - não navega;
  - mostra a dica "Em breve" ao passar o mouse ou receber foco;
  - é anunciado como indisponível por leitores de tela.

  Nesta demanda, só o **Início** está disponível. Cada demanda seguinte libera o seu item (a 005 libera Cadastros › Ônibus). _(fonte: design, item Configurações com `aria-disabled` e opacidade 0,5; texto "Em breve": [HIPÓTESE])_
- **RN-3** **Item atual:** o item da página aberta fica destacado como "Ônibus" no design (fundo vermelho-claro, texto vermelho e negrito) e é marcado como página atual para leitores de tela. O grupo Cadastros abre sozinho quando a página atual é um dos subitens. Nos outros casos, começa fechado e o usuário o abre e fecha com clique ou teclado. _(fonte: prompts-design.md §C.1; grupo fechado por padrão: [HIPÓTESE])_
- **RN-4** **Menu por perfil:** o que um perfil não pode usar não aparece (PROMPT-DESIGN §12). A casca permite definir, item por item, os perfis que o veem. Regras desta demanda:
  - **Financeiro** não aparece para `trafego` e `manutencao` (PROMPT-DESIGN §3: "Sem financeiro");
  - os demais itens aparecem para `administrador`, `diretor`, `administrativo`, `trafego` e `manutencao`;
  - `motorista` e `cliente` não chegam à casca: continuam vendo o estado "sem permissão" da 002 (RN-4 e RN-25).

  Cada demanda de módulo revê a regra do seu item. _(fonte: PROMPT-DESIGN §3 e §12; 002 RN-4)_
- **RN-5** **Empresa no menu:** no alto do menu, onde o design mostra o logo da Irmãos Lessa, aparece o **selo com o código** da empresa da sessão (como no modal 3a da 002) e o **nome** dela, por exemplo "IML · Irmãos Lessa". O logo por empresa depende de upload em Configurações e fica fora desta demanda. Não há logo fixo da Irmãos Lessa no código (piloto, não molde). _(fonte: PROMPT-DESIGN §3 "nome e logo do cliente-piloto no topo"; ADR-002; substituição do logo: [HIPÓTESE], pergunta P-1)_
- **RN-6** **Marca Movia:** o logo Movia aparece discreto no pé do menu lateral, no lugar do bloco "Precisa de ajuda?" do design. _(fonte: PROMPT-DESIGN §3 "a marca Movia discreta"; posição: [HIPÓTESE])_
- **RN-7** **Topo:** à direita, mostra:
  - o círculo com as iniciais do usuário (ex.: "SL" para Sr. Lessa; "EM" para Equipe Movia);
  - o nome do usuário e, abaixo, o rótulo do perfil (Diretor, Administrativo, Tráfego, Manutenção, Administrador).

  Ao clicar nesse bloco, abre um menu com a empresa da sessão e o botão **"Sair"**. "Sair" funciona como na 002 (CA-22): encerra a sessão no servidor e volta ao login. A busca global, o botão "Avisar um problema" e o sino **não aparecem** nesta demanda, porque cada um entra com a sua demanda. _(fonte: design, topo; PROMPT-DESIGN §6 "nome do usuário e perfil"; menu com "Sair": [HIPÓTESE], porque o design não mostra onde fica o "Sair")_
- **RN-8** **Página Início** passa a ficar dentro da casca e perde a barra própria da 002: o corpo continua só com "Início", sem número nem dado inventado, até a Home (015). _(fonte: 002 RN-24; HANDOFF §3 "rico, mas verdadeiro")_
- **RN-9** **Somente desktop nesta demanda:** a casca funciona a partir de 1280 px de largura. O menu fica fixo na altura da tela e o conteúdo rola sozinho. A versão de celular (barra inferior, PROMPT-DESIGN §6) e o menu recolhível ficam fora. _(fonte: design só tem a versão desktop; corte de escopo, pergunta P-2)_
- **RN-10** **Elementos só de demonstração** do design **não** entram no produto: "Reiniciar demo", "Relógio da demo" e "Precisa de ajuda? Fale com o suporte" (ainda não há canal de suporte definido). _(fonte: prompts-design.md, estado da demo; HANDOFF §3)_
- **RN-11** **Visual:** o design manda (ADR-011). Valores do design, aplicados com a fonte Poppins e os tokens da 002:
  - menu de 224 px, fundo branco e borda direita fina;
  - itens com 20 px de ícone, cantos arredondados e fundo cinza-claro ao passar o mouse;
  - topo branco com borda inferior;
  - fundo da área de conteúdo cinza-claro;
  - texto de no mínimo 14 px.

  Cores novas do design viram tokens CSS. _(fonte: design Cadastros-Onibus; ADR-011; ADR-018)_

## Critérios de aceite
- **CA-1** (layout) Dado o diretor `diretor.lessa@exemplo.com.br` logado, Quando a página Início é aberta em 1440×900 e comparada lado a lado com o menu e o topo do design Cadastros-Onibus, Então:
  - os itens, a ordem, os ícones, o separador e o grupo Cadastros em árvore seguem a RN-1;
  - as medidas e cores seguem a RN-11, com a fonte Poppins.

  _(verificação manual com checklist; tokens conferidos no código)_
- **CA-2** (item disponível) Dado a casca aberta, Quando o usuário clica em "Início", Então vai para a página Início, e o item "Início" fica destacado e marcado como página atual (`aria-current="page"`).
- **CA-3** (itens indisponíveis) Dado a casca aberta, Quando o usuário clica em "Operação", "Viagens", "Mapa", "Alertas", "Financeiro", "Relatórios", "Configurações" ou num subitem de Cadastros, Então:
  - nada acontece: a página e o endereço não mudam;
  - ao passar o mouse ou dar foco, aparece "Em breve";
  - o item tem `aria-disabled="true"`.
- **CA-4** (grupo Cadastros) Dado o grupo Cadastros fechado, Quando o usuário clica nele ou aperta Enter com o foco nele, Então ele abre e mostra Ônibus, Motoristas e Clientes e linhas ligados pela linha da árvore. Quando repete a ação, Então ele fecha. O estado aberto ou fechado é anunciado (`aria-expanded`).
- **CA-5** (empresa e usuário) Dado o diretor logado na Irmãos Lessa, Quando a casca aparece, Então:
  - o alto do menu mostra o selo "IML" e "Irmãos Lessa";
  - o topo mostra "SL", "Sr. Lessa" e "Diretor".
- **CA-6** (equipe Movia) Dado `equipe.movia@exemplo.com.br`, Quando escolhe a Expresso Vale Sereno, Então o menu mostra "EVS · Expresso Vale Sereno" e o topo mostra "Equipe Movia" e "Administrador". Nada da Irmãos Lessa aparece.
- **CA-7** (sair) Dado o diretor logado, Quando ele abre o menu do topo e clica em "Sair", Então:
  - volta ao login;
  - uma chamada à API com a credencial antiga recebe 401;
  - o histórico da Irmãos Lessa ganha a entrada "saída" (003, CA-11).
- **CA-8** (permissão: tráfego e manutenção) Dado `julio.ramos@exemplo.com.br` (tráfego), Quando a casca aparece, Então o item "Financeiro" **não** está no menu, e os demais itens da RN-1 estão. O mesmo vale para `edson.pires@exemplo.com.br` (manutenção).
- **CA-9** (permissão: diretor e administrativo) Dado `diretor.lessa@exemplo.com.br` ou `patricia.moura@exemplo.com.br`, Quando a casca aparece, Então "Financeiro" está no menu, indisponível (CA-3).
- **CA-10** (sem permissão) Dado `renata.duarte@exemplo.com.br` (cliente), Quando ela entra, Então continua vendo o estado "sem permissão" da 002 (CA-33), **sem** o menu lateral.
- **CA-11** (sessão expirada) Dado uma sessão expirada, Quando o usuário clica em "Início" no menu, Então vai para o login com o aviso "Sua sessão terminou. Entre novamente." (002, CA-24).
- **CA-12** (largura) Dado a casca em 1280×800, Quando a página é aberta, Então não há rolagem horizontal na página, e o menu continua visível inteiro ao rolar o conteúdo.
- **CA-13** (teclado) Dado a casca aberta, Quando o usuário navega só com o teclado (Tab, Shift+Tab e Enter), Então alcança os itens do menu na ordem da RN-1 (inclusive o grupo Cadastros) e, depois, o bloco do usuário no topo; abre o menu do topo e aciona "Sair". O foco é sempre visível.
- **CA-14** (sem demonstração) Dado a casca aberta, Quando se procura na tela por "Reiniciar demo", "Relógio da demo", "Precisa de ajuda?", "Buscar no sistema", "Avisar um problema" ou o sino, Então nenhum deles aparece.

**Não se aplica nesta demanda:**
- isolamento: não há tabela nova, e a empresa exibida vem da sessão (002);
- auditoria: não há alteração de dado; o "Sair" continua gerando o evento da 003 (CA-7);
- estados de vazio, carregando e erro: a casca não carrega dados próprios além da sessão, que já tem os estados da 002 (carregamento 2a);
- formatos pt-BR: não há data, hora, moeda nem placa.

## Dados de teste
Usuários do seed local da 002 (senha em `MOVIA_SEED_SENHA`):

| Usuário | Perfil | Usado em |
|---|---|---|
| `diretor.lessa@exemplo.com.br` (Sr. Lessa, IML) | diretor | CA-1 a CA-5, CA-7, CA-9, CA-11 a CA-14 |
| `patricia.moura@exemplo.com.br` (IML) | administrativo | CA-9 |
| `julio.ramos@exemplo.com.br` (IML) | trafego | CA-8 |
| `edson.pires@exemplo.com.br` (IML) | manutencao | CA-8 |
| `renata.duarte@exemplo.com.br` (IML) | cliente | CA-10 |
| `equipe.movia@exemplo.com.br` (EVS) | administrador | CA-6 |

## Fora do escopo
- Qualquer tela de módulo (Ônibus entra na 005).
- Logo por empresa e upload de logo (Configurações). Logo fixo da Irmãos Lessa no código.
- Versão de celular (barra inferior), menu recolhível e layout abaixo de 1280 px.
- Busca global, botão "Avisar um problema", sino e contador de alertas no menu.
- Páginas "Motoristas" e "Clientes e linhas" com o estado vazio "Vamos montar esta parte juntos" (prompts-design.md §C.2). Os itens ficam indisponíveis até as suas demandas.
- Troca de empresa sem sair (continua como na 002, RN-11).
- Selo "dados de exemplo".

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) No design, o alto do menu mostra o logo da Irmãos Lessa. Como o logo tem de ser por empresa, propus o selo com o código e o nome até existir o upload de logo em Configurações. Quer o upload antes da conversa com o diretor, para a demo ficar com o logo dele? — quem responde: Isabela
- [ ] **P-2** (bloqueante? não) O design do sistema só tem a versão desktop. O diretor usa celular (PROMPT-DESIGN §3). Quando entra a casca de celular (barra inferior: Painel · Escala · Alertas · Viagens · Mais)? — quem responde: Isabela

## Notas do analista
- **Tamanho estimado:** P (1 dia). Se apertar, o corte é o CA-13 (teclado completo): ficam Tab e Enter nos itens disponíveis.
- **Ligação:** a 005 libera Cadastros › Ônibus e é a primeira página dentro da casca além do Início. A Home real (015) substitui o corpo da página Início.
- **Demandas futuras sem número, registradas aqui:** casca de celular (P-2); upload de logo por empresa (P-1).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Só frontend:** não há tabela nem rota nova no backend.
- **`casca/`:**
  - `Casca` (menu lateral, topo e `router-outlet`);
  - `menu.ts` (itens, perfis e iniciais);
  - `IconeDoMenu` (ícones do design);
  - `SemPermissao` (estado da 002, agora fora da casca).
- **Rotas:** as telas da gestão viram filhas da casca (`/inicio` por enquanto), protegidas pelo guarda `exigeEmpresa`.
- **Menu do usuário:** Angular CDK Menu, que dá teclado e foco (ADR-018). Os estilos de overlay do CDK foram incluídos no build.
- **Tokens novos em `styles.scss`:** cores e medidas da casca do design.

## Notas do dev
Branch: `demanda/004-casca-menu-lateral-e-topo`. Ela parte da 003, ainda não mergeada.

**CA → teste**

| CA | Teste |
|---|---|
| CA-1 | `casca.spec` (itens, ordem e separador) + comparação por captura em 1440×900 com o design |
| CA-2 | `casca.spec` (`aria-current="page"` e destaque) |
| CA-3 | `casca.spec` (`aria-disabled`, sem `href`, "Em breve", a URL não muda) |
| CA-4 | `casca.spec` (`aria-expanded`, subitens indisponíveis) |
| CA-5 | `casca.spec` + e2e `CA-36a` |
| CA-6 | e2e `CA-36b` (EVS, Equipe Movia, Administrador, nada da Irmãos Lessa) |
| CA-7 | `casca.spec` + e2e (menu do usuário → "Sair"). A saída no histórico continua coberta pelo `AcessosNoHistoricoTest` da 003 |
| CA-8, CA-9 | `casca.spec` (Financeiro por perfil) |
| CA-10 | `casca.spec` (cliente sem menu, com "sem permissão") |
| CA-11 | Clicar num item disponível confere a sessão (`/api/inicio`). Um 401 leva ao login com o aviso (interceptor da 002, `sessao-expirada.spec`) |
| CA-12 | e2e `004 CA-12` (1280 px, sem rolagem lateral, menu fixo) |
| CA-13 | e2e `004 CA-13` (Tab na ordem da RN-1, usuário no topo, Enter abre o menu e aciona "Sair") |
| CA-14 | `casca.spec` |

**Como testar manualmente**
1. Subir o backend no perfil local e o frontend (README).
2. Entrar com `diretor.lessa@exemplo.com.br`: menu lateral com "IML · Irmãos Lessa", topo com "SL · Sr. Lessa · Diretor".
3. Passar o mouse num item apagado: aparece "Em breve" e ele não navega.
4. Abrir e fechar Cadastros.
5. Clicar no próprio nome no topo e depois em "Sair".
6. Entrar com `julio.ramos@exemplo.com.br` (tráfego): sem "Financeiro".

**Decisões**
- **Dica "Em breve":** aparece logo abaixo do item, porque o menu tem rolagem e cortaria uma dica ao lado. A opacidade de 0,5 do design vale para o conteúdo do item, não para a dica.
- **Iniciais:** primeira letra da primeira e da última palavra ("Sr. Lessa" → "SL").
- **Grupo Cadastros:** começa fechado e abre sozinho quando a página atual é um dos subitens (vale a partir da 005).
- **Marca Movia:** logo discreto no pé do menu (RN-6).
- **Playwright:** o servidor do frontend sobe sem o pré-empacotamento do Vite (`--prebundle=false`). Sem isso, a primeira visita a uma tela nova recarrega a página e quebra o fluxo do teste.

**Débitos**
- Casca de celular e logo por empresa continuam como perguntas em aberto (P-1 e P-2).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
