---
id: 050d
titulo: Filtrar os clientes do Movia e inativar ou reativar um cliente, sem excluir
status: pronta
prioridade: MVP
depende_de: [046, 050a]
telas: ["Plataforma › Clientes (046): lista com busca, filtros e paginação; cadastro do cliente com 'Inativar cliente' e 'Reativar cliente'"]
perfis: [admin Movia]
criada_em: 2026-10-27
---

# 050d — Clientes do Movia: filtros, inativar e reativar

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026), sobre "Clientes do Movia":
- "Tela visível e acessível somente ao admin Movia (menu escondido, rota e API bloqueadas para os demais)."
- "CRUD com filtros (nome, CNPJ se existir, plano, situação)."
- "Não há exclusão: o cliente é só inativado. Cliente inativo some das listas de escolha e os usuários dele perdem o acesso a ele."
- "Ao criar um cliente, criar automaticamente o perfil Administrador, com todas as permissões do plano. Esse perfil não pode ser editado nem removido."

A 046 entregou a lista (sem busca nem filtro) e o cadastro (nome, sigla, telefone, logo e usuários), mas "desativar e reativar um cliente pela tela" ficou de fora (046, Fora do escopo). O cliente do Movia não tem CNPJ no cadastro. "Cliente", aqui, é a empresa que usa o Movia (o tenant), e não o cliente do contrato (014a).

## Objetivo
O admin Movia encontra um cliente pela busca e pelos filtros, inativa um cliente com motivo (os usuários dele perdem o acesso na hora) e o reativa depois, sem nunca apagar nada.

## Histórias
- Como admin Movia, quero buscar e filtrar os clientes, para achar um deles rápido quando a lista crescer.
- Como admin Movia, quero inativar um cliente que deixou de usar o Movia, para que ninguém dele entre mais, sem perder os dados.
- Como admin Movia, quero reativar um cliente que voltou, com tudo como estava.

## Regras de negócio
- **RN-1** **Só o admin Movia** vê o item "Clientes" do grupo Plataforma e usa a tela e as rotas `/api/plataforma/clientes/**`; os outros perfis, inclusive o Administrador do cliente, veem "Acesso não autorizado" e recebem 403. Não há rota de exclusão. _(fonte: pedido da Isabela; 046 RN-1)_
- **RN-2** **Lista:** busca "Buscar por nome ou sigla" (trecho em qualquer posição, sem diferenciar maiúsculas, minúsculas e acentos, como a 005 RN-8); chip **Situação** (Ativo, Inativo; seleção múltipla, com a contagem); total "N clientes" ou "N clientes de T"; ordenação por Nome (padrão), Sigla e Situação; 12 por página com o rodapé da 005. O chip **Plano** entra na 050e. Colunas da 046, mais "Inativo desde dd/mm/aaaa" na situação do inativo. _(fonte: pedido da Isabela; 005)_
- **RN-3** **Estados:** carregando (esqueleto); sem resultado ("Nenhum cliente com esses filtros", com "Limpar filtros"); erro com "Tentar de novo". _(fonte: 005 RN-18)_
- **RN-4** **Inativar cliente:** no cadastro de um cliente ativo, o botão "Inativar cliente" (contorno) abre o modal "Inativar <nome>?", com o texto "Ninguém deste cliente vai conseguir entrar até ele ser reativado. Os dados ficam guardados.", o motivo obrigatório (texto livre, até 200 caracteres) e os botões "Cancelar" e "Inativar" (vermelho, desabilitado até o motivo). _(fonte: pedido da Isabela; padrão de modal com motivo, 010 RN-13)_
- **RN-5** **Não se inativa:** o cliente em que o próprio admin Movia está ("Entre em outro cliente para inativar este."); o último cliente ativo ("O Movia precisa de pelo menos um cliente ativo."). Nos dois casos o botão fica desabilitado com a dica, e a API responde 422. _(fonte: [DECISÃO]: a casca exige um cliente para abrir a Plataforma, ADR-037)_
- **RN-6** **Efeitos da inativação**, na hora:
  - o cliente some da escolha de cliente do login e da troca (050f) para todos, inclusive para o admin Movia;
  - todas as sessões abertas naquele cliente terminam; quem estava nele vê "Sua sessão terminou" e volta ao login;
  - quem só tinha acesso a ele recebe, ao entrar, a recusa que já existe para quem não tem empresa: "Sua conta não tem acesso a nenhuma empresa." e "Fale com o suporte Movia." (002; `ErroDeAcesso.semEmpresa`);
  - os vínculos, perfis e dados do cliente **não mudam** (nada é desativado nem apagado);
  - as tarefas automáticas não rodam para ele (conferência de prazos, resumo diário, geração das viagens do dia), e a API de integração da fadiga recusa a chave dele com 401.

  _(fonte: pedido da Isabela; [DECISÃO] tarefas e integração param, porque ninguém do cliente vê o resultado)_
- **RN-7** **Cliente inativo no cadastro:** o admin Movia continua abrindo o cadastro, só para ver; os campos e a seção de usuários ficam só leitura, com o aviso "Cliente inativo desde dd/mm/aaaa, por <autor>: <motivo>." e o botão "Reativar cliente". _(fonte: [HIPÓTESE])_
- **RN-8** **Reativar cliente:** pede confirmação simples ("Reativar <nome>? As pessoas com acesso voltam a entrar."), sem motivo. Os vínculos voltam a valer como estavam, com os mesmos perfis. _(fonte: pedido da Isabela; padrão da 010 RN-15)_
- **RN-9** **Cliente novo:** nasce ativo, com os perfis padrão e o Administrador travado (050a RN-4 e RN-6). A partir da 050e, também com o plano. _(fonte: pedido da Isabela)_
- **RN-10** **Auditoria:** inativar e reativar entram no histórico do próprio cliente (entidade `empresa`, como o cadastro na ADR-037), com autor, instante, situação antes → depois e o motivo; também os acessos encerrados pela inativação (evento de sessão expirada, 003). _(fonte: 003; ADR-037)_

## Critérios de aceite
- **CA-1** (acesso) Dado a Marcela (Administrador da HML), Quando abre `/plataforma/clientes` ou chama as rotas da plataforma, Então vê "Acesso não autorizado" e recebe 403. Dado qualquer usuário, Quando chama `DELETE /api/plataforma/clientes/{id}`, Então recebe 405 ou 404, e nada muda.
- **CA-2** (busca e filtro) Dado a Equipe Movia na HML, com os 8 clientes do seed, Quando busca "ipe", Então fica "Viação Ipê Dourado"; Quando busca "IML", Então fica "Irmãos Lessa". Dado a Translago Fretamento inativada no teste, Quando filtra Situação = Inativo, Então só ela aparece, com "1 cliente de 8".
- **CA-3** (inativar) Dado a Equipe Movia na HML e a Patrícia com sessão aberta na Expresso Vale Sereno (vínculo montado no teste), Quando inativa a EVS com o motivo "Contrato encerrado", Então a próxima ação da Patrícia na EVS recebe 401 e a tela mostra "Sua sessão terminou"; ao entrar de novo, a EVS não aparece na escolha; a lista mostra a EVS como "Inativo desde <hoje>".
- **CA-4** (sem acesso a nenhum) Dado uma pessoa de teste com vínculo só na EVS inativa, Quando entra, Então vê "Sua conta não tem acesso a nenhuma empresa." e "Fale com o suporte Movia.".
- **CA-5** (recusas) Dado a Equipe Movia na HML, Quando abre o cadastro da HML, Então "Inativar cliente" está desabilitado com "Entre em outro cliente para inativar este."; pela API, recebe 422. Dado só um cliente ativo (teste), Então a mensagem é "O Movia precisa de pelo menos um cliente ativo.".
- **CA-6** (motivo) Dado o modal, Quando o motivo está vazio, Então "Inativar" fica desabilitado; pela API, sem motivo, 422 "Informe o motivo.".
- **CA-7** (nada se apaga) Dado a EVS inativada e reativada, Então os vínculos, perfis, ônibus e demais dados dela são os mesmos de antes; a Patrícia volta a ver a EVS na escolha com o mesmo perfil.
- **CA-8** (só leitura) Dado a EVS inativa, Quando a Equipe Movia abre o cadastro, Então vê o aviso da RN-7, os campos sem edição e "Reativar cliente"; pela API, editar recebe 422 "Reative o cliente para editar.".
- **CA-9** (tarefas paradas) Dado a EVS inativa, Quando a conferência de prazos e o resumo diário do dia rodam, Então nada é gerado nem enviado para ela; Quando a integração da fadiga manda um evento com a chave dela, Então recebe 401.
- **CA-10** (cliente novo) Dado a Equipe Movia, Quando cadastra "Viação Serra Azul", Então ela aparece como Ativo e, em Plataforma › Perfis (050b), o Administrador é travado para ela também.
- **CA-11** (auditoria) Dado o CA-3 e o CA-7, Quando se consulta o histórico da EVS, Então há "Inativou o cliente" com o autor "Equipe Movia" e o motivo, e "Reativou o cliente".

## Dados de teste
- Seed local: Equipe Movia; os 8 clientes (HML, IML, VIP, EVS, RQT, FPC, TLG, CNV); Marcela Bastos e Patrícia Moura (HML).
- Vínculo da Patrícia na EVS, pessoa só da EVS, chave de integração da fadiga da EVS e "Viação Serra Azul": criados pelos testes.

## Fora do escopo
- CNPJ do cliente do Movia (o cadastro não tem; ver perguntas).
- Plano do cliente e filtro por plano (050e).
- Excluir cliente.
- Inativar com data marcada; aviso por e-mail aos usuários.

## Perguntas em aberto
- [x] (não bloqueante) O cliente do Movia ganha CNPJ para o filtro? — [DECISÃO] não nesta demanda: o pedido diz "CNPJ se existir", e o cadastro não tem. A busca cobre nome e sigla. Fica para quando o plano Grupo (vários CNPJs) sair do papel.
- [x] (não bloqueante) O admin Movia pode inativar o cliente em que está? — [DECISÃO] não (RN-5), para não derrubar a própria sessão no meio da ação.

## Notas do analista
- **Tamanho:** 2 a 2,5 dias.
- **Risco:** as tarefas automáticas e a integração da fadiga leem as empresas de jeitos diferentes; o dev confere cada uma (CA-9).
- **Ligação:** 050e acrescenta o chip Plano e o plano no cadastro; 050f usa "some da escolha".

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
