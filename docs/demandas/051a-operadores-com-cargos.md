---
id: 051a
titulo: Transformar a tela Motoristas em Operadores, com cargos cadastráveis e os padrões Motorista e Mecânico
status: concluida
prioridade: MVP
depende_de: [013a, 013b, 011b]
telas: ["Cadastros-Motoristas.dc.html (lista e ficha), que passa a se chamar Operadores", "Painel Novo/Editar do motorista (013b)", "Sem design: modal 'Cargos' no padrão dos modais da 013b"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-27
---

# 051a — Operadores, com cargos

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026): "Tela Motoristas vira **Operadores**, para incluir Mecânicos ou qualquer cargo que a empresa criar. Lista de cargos cadastrável pelo próprio cliente; padrões **Motorista** e **Mecânico** vêm em todo cliente e não podem ser editados nem excluídos. Telas que assumem 'motorista' (escala, ponto, fadiga, viagens) filtram pelo cargo Motorista."

Hoje o cadastro (013a, 013b) só conhece motoristas: CNH e categoria são obrigatórias (`ServicoDeMotoristas.regras`), e as telas de escala, viagens, linhas, ponto, fadiga, alertas e pendências leem a tabela `motorista` direto, sem distinguir cargo.

A demanda foi quebrada em duas, para caber em ~3 dias cada:
- **051a (esta):** a tela vira Operadores, os cargos e o campo Cargo no cadastro;
- **051b:** as telas que assumem "motorista" passam a considerar só o cargo Motorista.

## Objetivo
O cliente cadastra mecânicos e outros cargos no mesmo cadastro dos motoristas, que passa a se chamar Operadores, com o cargo de cada pessoa e a lista de cargos mantida por ele.

## Histórias
- Como administrador, quero cadastrar os mecânicos no Movia, com documentos e ausências, como faço com os motoristas.
- Como administrador, quero criar o cargo "Manobrista", que não vem pronto.
- Como diretor, quero filtrar a lista por cargo.

## Regras de negócio
- **RN-1** **Nome e endereço.** O item do menu "Motoristas" vira **"Operadores"** (mesmo ícone e posição); a tela fica em `/operadores` e a ficha em `/operadores/:id`. Os endereços antigos `/motoristas` e `/motoristas/:id` levam aos novos com os mesmos parâmetros, sem entrada a mais no "Voltar" (como a 042 RN-4). As rotas da API não mudam. _(fonte: pedido da Isabela; 042)_
- **RN-2** **Textos.** Cabeçalho "Cadastros · Operadores", título "Operadores", botão "Novo operador", estado vazio "Nenhum operador cadastrado ainda.", painel "Novo operador" / "Editar operador", título da página da ficha "Ficha do operador · Movia", modal "Desativar o cadastro de <nome>?". Onde o texto fala do motorista como pessoa que dirige (CNH, "pode dirigir", viagens), continua "motorista". _(fonte: pedido da Isabela; [HIPÓTESE] textos)_
- **RN-3** **Cargos padrão.** Todo cliente, inclusive os criados depois, tem os cargos **Motorista** e **Mecânico**, com o selo "Padrão": não podem ser renomeados nem excluídos. _(fonte: pedido da Isabela)_
- **RN-4** **Cargos do cliente.** No cabeçalho da lista, o botão **"Cargos"** (contorno, só para quem edita operadores) abre o modal "Cargos":
  - a lista: os padrão primeiro, depois os do cliente em ordem alfabética, cada um com quantos operadores ativos o têm;
  - "Novo cargo": nome obrigatório, 2 a 40 caracteres, sem espaços nas pontas, único no cliente sem diferenciar maiúsculas e acentos ("Já existe um cargo com este nome.");
  - "Renomear" e "Excluir" nos cargos do cliente. Excluir pede confirmação e só vale sem nenhum operador (ativo ou desativado) com o cargo; senão, "N operadores têm este cargo. Troque o cargo deles antes de excluir.". O cargo excluído sai da lista e da escolha, e fica no histórico.

  _(fonte: pedido da Isabela; [DECISÃO] cargos no próprio Operadores, e não em Configurações, para não cruzar com o redesign da 056)_
- **RN-5** **Cargo no cadastro.** O painel Novo/Editar ganha o campo obrigatório **"Cargo"** (seletor com os cargos do cliente), logo depois do Nome ("Escolha o cargo"). Um cargo por operador. _(fonte: pedido da Isabela; [DECISÃO] um cargo só)_
- **RN-6** **CNH só para Motorista.** Número e categoria da CNH continuam obrigatórios para o cargo Motorista; para os outros cargos são opcionais, e, se preenchidos, valem as mesmas validações (013b RN-14). Trocar o cargo no painel mostra ou esconde a marca de obrigatório na hora. _(fonte: [DECISÃO]: mecânico não precisa de CNH para o cadastro)_
- **RN-7** **Lista.** Nova coluna **"Cargo"**, depois do Nome; novo chip de filtro **Cargo** (seleção múltipla, com a contagem, como a 005 RN-10); ordenação por Cargo. A ficha mostra o cargo junto do nome. Busca, ordenação, paginação e estados da 013a continuam. _(fonte: pedido da Isabela; 013a)_
- **RN-8** **Quem faz o quê** (com as constantes de autorização do módulo, que a 050a troca por `acessar_operadores` e `editar_operadores`): ver a lista, a ficha e os cargos, quem hoje vê Motoristas; criar e editar operador e mexer nos cargos, quem hoje edita motorista. A manutenção continua sem ver a tela. _(fonte: 013a RN-11; 050a)_
- **RN-9** **Migração.** Todos os motoristas existentes (ativos e desativados) ficam com o cargo Motorista; nada mais muda neles. A importação de planilha (012b) continua cadastrando com o cargo Motorista. _(fonte: pedido da Isabela)_
- **RN-10** **Isolamento.** Os cargos são de cada cliente (tabela de negócio com `empresa_id` e RLS). Um operador só recebe cargo do próprio cliente. _(fonte: regras.md)_
- **RN-11** **Auditoria.** No histórico do operador, "Cargo: Motorista → Mecânico" (013b). Criar, renomear e excluir cargo entram no histórico do cliente (entidade `cargo`), com nome antes → depois e autor. _(fonte: 003; 013b)_

## Critérios de aceite
- **CA-1** (menu e endereço) Dado o Sr. Lessa, Quando abre o menu, Então vê "Operadores" no lugar de "Motoristas"; Quando abre `/motoristas/<id do Ademir Pereira>?aba=documentos`, Então cai em `/operadores/<id>?aba=documentos`, e "Voltar" do navegador não volta para `/motoristas`.
- **CA-2** (lista) Dado a HML, Quando o Sr. Lessa abre Operadores, Então vê a coluna Cargo com "Motorista" em todos os cadastros da massa, e o chip Cargo com "Motorista (N)" e "Mecânico (0)".
- **CA-3** (cargos padrão) Dado a Marcela (Administrador) no modal "Cargos", Então Motorista e Mecânico aparecem com o selo "Padrão", sem "Renomear" nem "Excluir"; pela API, renomear ou excluir um padrão recebe 422.
- **CA-4** (novo cargo) Dado o modal, Quando a Marcela cria "Manobrista", Então ele aparece na lista e no seletor de Cargo do painel. Quando tenta criar "manobrista" ou "MECÂNICO", Então vê "Já existe um cargo com este nome.".
- **CA-5** (novo mecânico) Dado o painel "Novo operador", Quando a Marcela escolhe o cargo Mecânico e salva "Rui Teixeira" com CPF e telefone válidos, sem CNH, Então o cadastro é gravado e aparece na lista como Mecânico. Quando o cargo é Motorista e a CNH está vazia, Então aparece "Informe o número da CNH".
- **CA-6** (excluir cargo) Dado "Manobrista" com um operador, Quando a Marcela tenta excluir, Então vê "1 operador tem este cargo. Troque o cargo deles antes de excluir.". Sem operador, Quando confirma, Então o cargo some da lista e do seletor.
- **CA-7** (filtro) Dado o Rui (Mecânico) e os motoristas da massa, Quando o Sr. Lessa filtra Cargo = Mecânico, Então só o Rui aparece, com "1 operador de N".
- **CA-8** (permissão) Dado o Júlio (Tráfego), Quando abre Operadores, Então vê a lista e o botão "Cargos" não aparece; pela API, criar cargo recebe 403. Dado o Edson (Manutenção), Então "Operadores" não aparece no menu e a API responde 403.
- **CA-9** (isolamento) Dado as empresas A e B, Quando a aplicação lê cargos no contexto de B, Então só vê os de B; gravar um operador de B com um cargo de A recebe 422 "Escolha o cargo", e nada é gravado.
- **CA-10** (migração e cliente novo) Dado o banco do seed, Quando a migração roda, Então todo motorista tem o cargo Motorista; Dado um cliente criado pelo admin Movia, Então ele tem Motorista e Mecânico.
- **CA-11** (auditoria) Dado o Rui mudado de Mecânico para Manobrista, Quando se abre o histórico da ficha, Então aparece "Cargo: Mecânico → Manobrista" com o autor; a criação do "Manobrista" está no histórico do cliente.

## Dados de teste
- Massa da HML: motoristas de `dados-ficticios.json` (ex.: `mot_001` Ademir Pereira, `mot_002` Cícero Valadares); Sr. Lessa, Marcela Bastos, Júlio Ramos, Edson Pires.
- "Rui Teixeira" (Mecânico, CPF fictício válido), cargo "Manobrista" e empresas A e B: criados pelos testes.

## Fora do escopo
- Filtrar escala, viagens, linhas, ponto, fadiga, alertas e "Reportar um problema" pelo cargo Motorista (051b).
- Documentos e alertas próprios de cada cargo.
- Mais de um cargo por operador; cargo com permissão de acesso ao sistema (cargo ≠ perfil).
- Coluna Cargo na planilha de importação.
- Mudar as rotas da API (`/api/motoristas`) e os nomes internos do código.

## Perguntas em aberto
- [x] (não bloqueante) Onde fica a lista de cargos? — [DECISÃO] no próprio Operadores, botão "Cargos" (RN-4).
- [x] (não bloqueante) Mecânico precisa de CNH? — [DECISÃO] não: CNH só obrigatória para Motorista (RN-6).

## Notas do analista
- **Tamanho:** 2,5 a 3 dias.
- **Deploy:** a 051a deixa cadastrar um mecânico que ainda apareceria na escala; a 051b fecha isso. As duas vão juntas para a demonstração.
- **Cargo ≠ perfil:** cargo é o que a pessoa faz na empresa; perfil (050a) é o que o usuário pode fazer no Movia. Não ligar os dois.
- **Arquivos compartilhados:** `menu.ts` (o item muda aqui e os perfis mudam na 050a) e `ficha-do-motorista.html` (texto do botão na 058).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V72** (`operadores_com_cargos`): tabela `movia.cargo` (empresa_id, nome, `padrao` = `motorista` | `mecanico` | nulo, `excluido_em`, versão), com RLS FORCE, índice único do nome sem maiúsculas nem acentos entre os não excluídos e um padrão de cada por empresa; `criar_cargos_padrao(empresa)` para as empresas que já existem e um gatilho depois de inserir empresa (cliente novo pela Plataforma, seed e testes), sem mexer em `criar_empresa`; `motorista.cargo_id` (FK composta com `empresa_id`, então só cargo do próprio cliente), preenchido com Motorista em toda empresa, e um gatilho que põe Motorista quando o insert não traz cargo (seed, importação e testes antigos); CNH (número e categoria) passa a aceitar nulo.
- **Backend `motoristas`:** entidade `Cargo` auditável (`cargo`), `ServicoDeCargos` e `CargosController` em `/api/motoristas/cargos` (ver com `VEEM`, mexer com `SO_ADMINISTRADOR`); `Motorista.cargoId`; `ServicoDeMotoristas` resolve o cargo dentro da transação (com trava compartilhada, para não correr com a exclusão), CNH obrigatória só para Motorista, histórico troca o id do cargo pelo nome ("Cargo: Mecânico → Manobrista"); lista e ficha devolvem o cargo.
- **Frontend `motoristas/*`:** rotas `/operadores` e `/operadores/:id`, `/motoristas…` redireciona; item do menu "Operadores"; textos da RN-2; coluna, chip e ordenação por Cargo; campo Cargo no painel com a marca de obrigatório da CNH; modal "Cargos" (novo, renomear, excluir com confirmação).
- **Riscos:** testes e seed inserem motorista direto no banco (o gatilho cobre); redirecionamento em cadeia `/cadastros/motoristas` → `/motoristas` → `/operadores`; conflito de número de migração com as outras trilhas (renomear antes do push).
## Notas do dev
**Como testar à mão** (perfil local, HML):
1. Entrar como o Sr. Lessa: o menu mostra "Operadores" no lugar de "Motoristas". Abrir `/motoristas/d7f9f5b4-ee31-5708-b20b-6234960768ad?aba=documentos` cai em `/operadores/...?aba=documentos`, e o "Voltar" do navegador não passa por `/motoristas`.
2. Na lista: coluna Cargo ("Motorista" em todos), chip Cargo com "Motorista (31)" e "Mecânico (0)", ordenação por Cargo.
3. Entrar como a Marcela (Administrador): botão "Cargos" (contorno) no cabeçalho. No modal, Motorista e Mecânico com o selo "Padrão" e sem ações; "+ Novo cargo" cria "Manobrista"; "manobrista" ou "MECÂNICO" dão "Já existe um cargo com este nome."; "Renomear" e "Excluir" (com confirmação) nos cargos do cliente.
4. "Novo operador": o Cargo vem logo depois do Nome. Com Mecânico, a CNH fica "(opcional)" e o Rui Teixeira (CPF 529.982.247-25) é salvo sem CNH; com Motorista, a marca vira "*" e a CNH vazia dá "Informe o número da CNH".
5. Com o Rui no Manobrista, excluir o Manobrista dá "1 operador tem este cargo. Troque o cargo deles antes de excluir."; trocar o cargo dele aparece no histórico da ficha como "Cargo: Mecânico → Manobrista".
6. Júlio (Tráfego): vê a lista, sem "Cargos". Edson (Manutenção): sem "Operadores" no menu.

**Testes por CA**
- CA-1: `enderecos-051a.spec.ts` (menu, rotas, redirecionamento com parâmetros, histórico sem `/motoristas`); e2e `motoristas.spec.ts` "051a CA-1".
- CA-2: `lista-de-motoristas-051a.spec.ts` "CA-2"; `MotoristasApiTest.ca5` (cargo na lista); e2e "051a CA-2, CA-3, CA-4 e CA-6".
- CA-3: `OperadoresComCargosTest.ca3_...` (422 da API); `modal-de-cargos.spec.ts` "CA-3".
- CA-4: `OperadoresComCargosTest.ca4_...`; `modal-de-cargos.spec.ts` "CA-4"; e2e.
- CA-5: `OperadoresComCargosTest.ca5_...`; `painel-do-motorista.spec.ts` "051a CA-5/RN-6" e "051a CA-5".
- CA-6: `OperadoresComCargosTest.ca6_...`; `modal-de-cargos.spec.ts` "CA-6"; e2e.
- CA-7: `lista-de-motoristas-051a.spec.ts` "CA-7" (e a ordenação, RN-7).
- CA-8: `OperadoresComCargosTest.ca8_...` (403); `lista-de-motoristas-051a.spec.ts` "CA-8"; e2e "051a CA-8" e "013a CA-2 (051a CA-8)".
- CA-9: `OperadoresComCargosTest.ca9_...` (consulta nativa no contexto de B, 422 "Escolha o cargo" sem gravar, FK composta no banco); `CatalogoRlsTest` (tabela `cargo` com RLS forçado); `painel-do-motorista.spec.ts` "051a CA-9".
- CA-10: `OperadoresComCargosTest.ca10_...` (cliente criado por `criar_empresa` nasce com os dois; motorista gravado sem cargo vira Motorista); `SeedLocalTest` (os 31 da massa com o cargo Motorista).
- CA-11: `OperadoresComCargosTest.ca11_...` (histórico do operador e do cargo); `lista-de-motoristas-051a.spec.ts` "Histórico do operador".

**Decisões**
- [DECISÃO] Cargos padrão como linhas da tabela `cargo` (com `padrao` = `motorista` | `mecanico`), criados para as empresas existentes pela migração e para as novas por um gatilho depois de inserir a empresa. Assim a criação de cliente da Plataforma (trilha 1) não precisa mudar.
- [DECISÃO] Quem grava um operador sem informar o cargo grava um Motorista: um gatilho no banco cobre o seed, a importação da planilha (RN-9) e os testes antigos, e a API aceita o cadastro sem `cargoId` (vale o Motorista). A tela sempre exige a escolha (RN-5). Na edição, `cargoId` ausente mantém o atual.
- [DECISÃO] Excluir cargo só o marca como excluído (`excluido_em`): o nome fica para o histórico dos operadores, e o mesmo nome pode ser usado de novo. O padrão nunca é excluído (restrição no banco).
- [DECISÃO] Nome único sem maiúsculas nem acentos conferido na aplicação e garantido por índice único no banco (com `translate` + `lower`), sem depender da extensão `unaccent`.
- [DECISÃO] Cabeçalho "Cadastros · Operadores", como pede a RN-2 (a 042 tinha tirado o "Cadastros · " de Motoristas; o Ponto já usa "Cadastros · Ponto"). O painel de edição passou a "Editar operador" (RN-2).
- [DECISÃO] Fora do Motorista, a marca da CNH é "(opcional)"; sem cargo escolhido, nenhuma. Clicar de novo na categoria marcada a desmarca quando a CNH é opcional. No editar, operador sem CNH abre o campo vazio, sem "Trocar".
- [DECISÃO] O chip Cargo é o último dos filtros, para não mudar a ordem dos chips de antes.
- Trava compartilhada no cargo ao gravar o operador e exclusiva ao renomear ou excluir, para a exclusão não correr com um cadastro novo naquele cargo.

**Débitos**
- O histórico do cliente (entidade `cargo`) é gravado, mas não há tela que o mostre; fica para quando houver o histórico de Configurações.
- Os links de outras telas (Início, Alertas, Escala, Viagens, avisos) ainda apontam para `/motoristas/...` e funcionam pelo redirecionamento; trocar quando essas telas forem mexidas.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela. Verificado pelo dev: `./mvnw verify` completo, lint, testes e build do front, e os e2e das telas tocadas (motoristas, documentos-motorista, casca-038, entrar, inicio, onibus-042, usuarios e celular) na branch atualizada com a `main`; `onibus-042` e `entrar` 004 CA-13 passaram na repetição (instáveis, como na `main`).
