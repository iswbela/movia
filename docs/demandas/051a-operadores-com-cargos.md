---
id: 051a
titulo: Transformar a tela Motoristas em Operadores, com cargos cadastráveis e os padrões Motorista e Mecânico
status: pronta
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
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
