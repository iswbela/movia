---
id: 050c
titulo: Gerenciar os admins Movia na tela Usuários e deixar o admin Movia ver os usuários de todos os clientes
status: concluida
prioridade: MVP
depende_de: [050a, 050b]
telas: ["Usuários (008, 010): lista e painéis, com a visão do admin Movia", "Plataforma: sai o item 'Admins do sistema' (046)"]
perfis: [admin Movia, administrador]
criada_em: 2026-10-27
---

# 050c — Usuários de todos os clientes e admins Movia na tela Usuários

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026):
- "O cadastro de admins do sistema sai de 'Clientes Movia/Plataforma' e vai para a tela Usuários."
- "A tela Usuários aparece só para o admin Movia e para o admin do cliente."
- "Lista só os usuários que quem está logado pode gerenciar: admin Movia vê todos; admin do cliente vê os do próprio cliente. Admin do cliente não cria nem vê admins Movia."
- "Um usuário pode estar vinculado a mais de um cliente, com perfis próprios em cada um."

Hoje a lista de Usuários é sempre da empresa da sessão, para todos (008 RN-2), e os admins do sistema ficam em Plataforma › Admins do sistema (046 RN-6). O admin Movia, para ver quem acessa outro cliente, precisa sair e entrar nele.

## Objetivo
O admin Movia abre Usuários e vê, numa lista só, quem acessa cada cliente e quem é admin Movia, filtra por cliente, e dá ou retira a marca de admin Movia ali mesmo; o Administrador do cliente continua vendo só o próprio cliente.

## Histórias
- Como admin Movia, quero ver numa lista só quem acessa cada cliente, para dar suporte sem entrar em cada um.
- Como admin Movia, quero cadastrar outro admin Movia na tela Usuários, junto com os demais usuários.
- Como Administrador do cliente, quero continuar vendo só as pessoas do meu cliente.

## Regras de negócio
- **RN-1** **Quem vê a tela:** o admin Movia e quem tem o perfil Administrador no cliente da sessão (050a RN-3). Os outros não veem o item no menu e recebem "Acesso não autorizado" na tela e 403 na API. _(fonte: pedido da Isabela)_
- **RN-2** **Termo.** Na interface, "admin do sistema" passa a ser **"Admin Movia"**: selo na lista, opção no painel, rótulo do topo abaixo do nome. O histórico continua mostrando o autor como "Equipe Movia" (007 RN-13). _(fonte: pedido da Isabela; [DECISÃO] usar o termo do pedido)_
- **RN-3** **Uma linha por acesso.** A lista mostra uma linha por pessoa **e cliente** (cada vínculo, ativo ou desativado), para que editar, desativar, reativar e gerar senha continuem valendo por cliente, como na 010. Colunas:

  | Coluna | Admin Movia | Administrador do cliente |
  |---|---|---|
  | Nome (com "você" na própria linha) | sim | sim |
  | E-mail | sim | sim |
  | Cliente (selo da sigla e nome) | sim | não (é sempre o dele) |
  | Perfis (050b RN-12) | sim | sim |
  | Situação (010) | sim | sim |

  _(fonte: pedido da Isabela; 008 RN-5; 010)_
- **RN-4** **O que cada um vê:**

  | | Admin Movia | Administrador do cliente |
  |---|---|---|
  | Linhas de acesso | de todos os clientes, ativos e inativos | só do cliente da sessão |
  | Linhas de admin Movia | sim, uma por admin, com Cliente "Todos os clientes" e Perfis "Admin Movia" | nunca |
  | Vínculos da pessoa com outros clientes | sim | nunca: nem quais, nem quantos (008 RN-2) |

  _(fonte: pedido da Isabela; 008 RN-2; 007 RN-14)_
- **RN-5** **Filtros e busca:** busca por nome ou e-mail (008 RN-6); chips **Cliente** (só para o admin Movia, seleção múltipla, com a contagem), **Perfis** e **Situação**; um chip rápido "Admins Movia" (só para o admin Movia) que deixa só as linhas de admin Movia. Total ao lado do título: "N acessos" ou "N acessos de T". 12 linhas por página, ordenação por qualquer coluna, padrão Nome e depois Cliente. _(fonte: 008 RN-6; [HIPÓTESE] textos)_
- **RN-6** **Novo usuário pelo admin Movia:** o painel da 008/050b ganha, no alto, a caixa **"Admin Movia (acesso a todos os clientes)"**, só para o admin Movia. Marcada, a seção de clientes e perfis fica desabilitada com a dica "O admin Movia acessa todos os clientes, sem vínculo." Conta nova recebe senha provisória (modal da 008); e-mail de conta desativada é recusado; e-mail de conta existente só ganha a marca (046 RN-6). _(fonte: pedido da Isabela; 046 RN-6)_
- **RN-7** **Dar e retirar a marca de quem já tem conta:** no "⋯" de qualquer linha da pessoa, o admin Movia vê "Tornar admin Movia" (conta ativa sem a marca) ou, na linha de admin Movia, "Retirar admin Movia". As duas pedem confirmação; "Retirar" não aparece na própria linha. Dar ou retirar encerra as sessões abertas da pessoa (046 RN-6; ADR-037). Os vínculos que a pessoa tinha continuam como estavam. _(fonte: 046 RN-6)_
- **RN-8** **Ações por linha de acesso** (editar perfis, desativar e reativar acesso, gerar nova senha provisória) seguem a 010, a 009 e a 050b, valendo no cliente da linha. O admin Movia age em qualquer cliente sem precisar entrar nele; cada gravação roda no contexto da empresa daquele cliente (ADR-029, `TrocaDeEmpresa`). O Administrador do cliente continua com as restrições da 009 e da 010 (nome e senha de quem acessa outro cliente só pelo suporte). _(fonte: 009; 010; ADR-029)_
- **RN-9** **Plataforma › "Admins do sistema" sai do menu.** O endereço `/plataforma/admins` leva a `/usuarios` com o chip "Admins Movia" ligado. As rotas de admins da 046 podem continuar existindo por trás da tela nova, só para o admin Movia. _(fonte: pedido da Isabela)_
- **RN-10** **Estados:** carregando (esqueleto), vazio ("Ninguém tem acesso a este cliente ainda.", quando o filtro de cliente traz um cliente sem ninguém), filtro sem resultado ("Nenhum acesso com esses filtros", com "Limpar filtros"), erro com "Tentar de novo", sem permissão (RN-1). _(fonte: 008 RN-7)_
- **RN-11** **Auditoria:** dar e retirar a marca continuam em `admin_do_sistema_registro` (quem, quando; ADR-037). As ações de acesso continuam no histórico do cliente da linha (008 RN-19; 010). _(fonte: ADR-037; 003)_

## Critérios de aceite
- **CA-1** (quem vê) Dado o Sr. Lessa (Diretor), Quando abre `/usuarios` ou chama `GET /api/usuarios`, Então vê "Acesso não autorizado" e recebe 403; "Usuários" não aparece no menu. Dado a Marcela (Administrador da HML), Então vê o item e a tela.
- **CA-2** (Administrador do cliente) Dado a Marcela na HML, Quando abre Usuários, Então vê só as 6 pessoas da HML, sem coluna Cliente, sem linha de admin Movia e sem o chip "Admins Movia"; a resposta da API não traz nenhum campo de outro cliente.
- **CA-3** (admin Movia vê todos) Dado a Patrícia Moura com acesso também à Expresso Vale Sereno (montado no teste), Quando a Equipe Movia abre Usuários estando na IML, Então vê as linhas da HML, a linha da Patrícia na Expresso Vale Sereno e a própria linha "Equipe Movia · Todos os clientes · Admin Movia"; o filtro Cliente = EVS deixa só a Patrícia.
- **CA-4** (chip Admins Movia) Dado a Equipe Movia, Quando liga "Admins Movia", Então só ficam as linhas de admin Movia. Quando abre `/plataforma/admins`, Então cai em `/usuarios` com o chip ligado, e o grupo Plataforma não tem mais "Admins do sistema".
- **CA-5** (novo admin Movia) Dado a Equipe Movia, Quando cadastra "Bruno Teles", `bruno.teles@exemplo.com.br`, com "Admin Movia" marcado, Então a seção de clientes fica desabilitada, aparece o modal com a senha provisória, e o Bruno entra e escolhe entre todos os clientes ativos.
- **CA-6** (tornar e retirar) Dado o Júlio (Tráfego na HML), Quando a Equipe Movia usa "Tornar admin Movia" e confirma, Então as sessões do Júlio terminam, ele passa a ter a linha de admin Movia e continua com o vínculo da HML. Quando usa "Retirar admin Movia" na linha dele, Então as sessões terminam e a linha de admin some. Na própria linha da Equipe Movia não há "Retirar admin Movia"; pela API, retirar a própria marca recebe 422.
- **CA-7** (Administrador não cria admin Movia) Dado a Marcela, Quando abre "Novo usuário", Então não vê a caixa "Admin Movia". Quando envia o campo da marca pela API, Então ele é ignorado (007 RN-8), e a conta nasce sem a marca.
- **CA-8** (ação em outro cliente) Dado a Equipe Movia na IML, Quando desativa, com motivo, o acesso da Patrícia na Expresso Vale Sereno pela lista, Então a linha da EVS fica "Desativado", a da HML continua ativa, e o histórico da EVS registra a desativação com o autor "Equipe Movia".
- **CA-9** (termo) Dado a Equipe Movia, Quando entra, Então o topo mostra "Admin Movia" abaixo do nome.
- **CA-10** (estados) Dado o filtro Cliente = Caminhos do Norte Viagens (sem ninguém no seed), Então aparece "Ninguém tem acesso a este cliente ainda.". Dado a API fora do ar, Então aparece o erro com "Tentar de novo".
- **CA-11** (isolamento) Dado as empresas A e B com Administradores próprios, Quando o Administrador de B lista pela API, Então só vêm as linhas de B. Quando chama editar ou desativar o vínculo de uma pessoa de A, Então recebe 404 ou 403, e nada muda.
- **CA-12** (auditoria) Dado o CA-6, Então `admin_do_sistema_registro` tem as duas entradas (dar e retirar), com o autor e o instante.

## Dados de teste
- Seed local: Equipe Movia (admin do sistema), Marcela Bastos (Administrador HML), Sr. Lessa, Patrícia Moura, Júlio Ramos, Edson Pires, Renata Duarte (HML).
- Clientes do seed: Expresso Vale Sereno (EVS), Caminhos do Norte Viagens (CNV, sem usuários).
- Vínculo da Patrícia na EVS, "Bruno Teles" e as empresas A e B: criados pelos testes.

## Fora do escopo
- Uma linha por pessoa com todos os clientes dela (a lista é por acesso).
- Editar o e-mail da conta; convite por e-mail.
- Mudanças na seção "Usuários" do cadastro do cliente (046 RN-5): continua como está.
- Dar a marca a uma conta desativada; reativar conta.

## Perguntas em aberto
- [x] (não bloqueante) Uma linha por pessoa ou por acesso? — [DECISÃO] por acesso (RN-3): as ações da 009 e da 010 já valem por cliente, e a lista do Administrador do cliente fica igual à de hoje.

## Notas do analista
- **Tamanho:** 2,5 a 3 dias.
- **Privacidade:** o ponto sensível é o Administrador do cliente nunca receber vínculos de outros clientes nem linhas de admin Movia (CA-2, CA-11). A lista do admin Movia lê os vínculos de cada cliente no contexto dele (ADR-029), sem função que leia todos os clientes de uma vez sem RLS.
- **Ligação:** 046 (Admins do sistema saem da Plataforma); 050d mexe na lista de clientes; 050f usa o mesmo termo "Admin Movia".

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Sem migração.** A lista do admin Movia lê os vínculos de cada cliente no contexto dele, pela `TrocaDeEmpresa` (ADR-029): uma leitura nova (`lerNa`) aceita também cliente inativo, só para o admin Movia; gravar continua só em cliente ativo. As linhas de admin Movia vêm de `movia.admins_do_sistema()` (V64).
- **Backend `usuarios`:** `GET /api/usuarios` devolve, para o admin Movia, uma linha por acesso de todos os clientes (com o cliente da linha) e uma por admin Movia; para o Administrador, o mesmo de antes, só do cliente da sessão, sem nada de outro cliente e sem as ações de marca. As rotas por pessoa (painel, editar, desativar, reativar, histórico, nova senha) aceitam `?empresa=` (o cliente da linha): fora do cliente da sessão, só o admin Movia, cada gravação no contexto daquele cliente (403 para os outros). `POST /api/usuarios` aceita `adminMovia` só do admin Movia (ignorado para os outros, 007 RN-8). `POST /api/plataforma/admins/{id}/tornar` é novo; retirar a própria marca passa a 422.
- **Backend `empresas`:** o rótulo do topo passa a "Admin Movia".
- **Frontend `usuarios`:** coluna e chip Cliente, chip rápido "Admins Movia", total "N acessos", ações no cliente da linha, "Tornar admin Movia" e "Retirar admin Movia" com confirmação, caixa "Admin Movia" no "Novo usuário". **`plataforma`:** sai a tela Admins do sistema; `/plataforma/admins` leva a `/usuarios?filtro=admins-movia`. **`casca/menu.ts`:** sai o item.
- **Riscos:** o Administrador receber dado de outro cliente (CA-2, CA-11): a lista e as rotas do Administrador continuam presas ao cliente da sessão, e o `?empresa=` de outro cliente é recusado pela `TrocaDeEmpresa`.

## Notas do dev
Sem QA, por decisão da Isabela.

**Como testar à mão (seed local):**
1. Entre como Equipe Movia na IML e abra Usuários: o topo diz "Admin Movia"; a lista tem a coluna Cliente, as pessoas da HML e a linha "Equipe Movia · Todos os clientes · Admin Movia", sem "⋯".
2. Em Filtros › Cliente, marque Caminhos do Norte Viagens: "Ninguém tem acesso a este cliente ainda.". Ligue o chip "Admins Movia": só as linhas de admin Movia.
3. Abra `/plataforma/admins`: cai em `/usuarios?filtro=admins-movia` com o chip ligado; o grupo Plataforma tem só Clientes e Perfis.
4. No "⋯" do Júlio, "Tornar admin Movia" e confirme: aparece a linha de admin Movia dele, e a da HML continua. Na linha de admin dele, "Retirar admin Movia".
5. "Novo usuário" com a caixa "Admin Movia (acesso a todos os clientes)": a seção de clientes fica desabilitada com a dica, e o modal mostra a senha provisória.
6. Dê à Patrícia acesso à Expresso Vale Sereno (Editar › marque a EVS) e, na linha da EVS, "Desativar acesso" com motivo: só a linha da EVS fica "Desativado".
7. Entre como Marcela: a lista é a de antes (só a HML, sem coluna Cliente, sem "Admins Movia" e sem a caixa no "Novo usuário").

**Testes por CA:**
- CA-1: `UsuariosDeTodosOsClientesComOSeedTest.ca1_…` (403 para o Sr. Lessa e o Júlio, 200 para a Marcela e a Equipe Movia) e `usuarios-050c.spec.ts` ("CA-1": menu e "Acesso não autorizado").
- CA-2: `UsuariosDeTodosOsClientesComOSeedTest.ca2_…` (6 pessoas, só a HML, nada da EVS nem de admin Movia, mesmo com a Patrícia na EVS) e `usuarios-050c.spec.ts` ("CA-2").
- CA-3: `UsuariosDeTodosOsClientesComOSeedTest.ca3_…` e `usuarios-050c.spec.ts` ("CA-3": coluna Cliente, ordem Nome e Cliente, filtro EVS).
- CA-4: `usuarios-050c.spec.ts` (chip, `?filtro=admins-movia` e o redirecionamento de `/plataforma/admins`), `casca.spec.ts` ("046 e 050c CA-4": o grupo Plataforma sem "Admins do sistema"), `menu-050a.spec.ts` e o e2e `plataforma.spec.ts` ("050c CA-4").
- CA-5: `UsuariosDeTodosOsClientesComOSeedTest.ca5_…` (conta nova com a marca, sem vínculo, senha provisória e entrada com todos os clientes ativos) e `usuarios-050c.spec.ts` ("CA-5": caixa, seção desabilitada e o pedido).
- CA-6: `UsuariosDeTodosOsClientesComOSeedTest.ca6_ca12_…` e `ca6_soOAdminMoviaTornaERetira`, e `usuarios-050c.spec.ts` ("CA-6": tornar, retirar e a própria linha sem "⋯"); `AdminsEUsuariosDoClienteTest` (retirar a própria marca: 422).
- CA-7: `UsuariosDeTodosOsClientesComOSeedTest.ca7_…` e `usuarios-050c.spec.ts` ("CA-7").
- CA-8: `UsuariosDeTodosOsClientesComOSeedTest.ca8_rn8_…` (desativar, histórico da EVS com "Equipe Movia", reativar e editar no cliente da linha) e `ca8_marcelaNaoAgeEmOutroCliente`, e `usuarios-050c.spec.ts` ("CA-8": `?empresa=` da EVS e o nome dela no modal).
- CA-9: `UsuariosDeTodosOsClientesComOSeedTest.ca9_…`, `AdminDoSistemaTest`, `PermissoesComOSeedTest` e o e2e `entrar.spec.ts`.
- CA-10: `usuarios-050c.spec.ts` ("CA-10": cliente sem ninguém, filtro sem resultado e erro com "Tentar de novo"); `ca3_…` confere que a CNV não tem linhas.
- CA-11: `UsuariosEntreClientesIsolamentoTest.ca11_…` (lista só de B; painel, histórico, editar, desativar, reativar e nova senha de quem é de A, com e sem `?empresa=`, recebem 403 ou 404, e nada muda).
- CA-12: `UsuariosDeTodosOsClientesComOSeedTest.ca6_ca12_…` (as duas entradas em `admin_do_sistema_registro`, com o autor e o instante).
- A matriz do `MatrizDeAcessoTest` ganhou `POST /api/plataforma/admins/{id}/tornar`, só para o admin Movia.

**Decisões:**
- [DECISÃO] As rotas por pessoa de Usuários aceitam `?empresa=` (o cliente da linha). Sem ele, ou com o da sessão, tudo é como antes; com outro cliente, só o admin Movia, e só num cliente ativo (`TrocaDeEmpresa`), com o histórico e o fim das sessões naquele cliente. O Administrador recebe 403.
- [DECISÃO] "Ativos e inativos" da RN-4 são os clientes: o admin Movia vê também os acessos de um cliente inativo (lidos no contexto dele, só leitura), com a nota "Cliente inativo" e sem as ações de acesso; "Tornar admin Movia" continua, porque é da conta.
- [DECISÃO] Contas desativadas ficam fora da lista, também nas linhas de admin Movia, como na 008.
- [DECISÃO] A linha de admin Movia só tem "Retirar admin Movia" (não na própria). Editar, desativar e gerar senha continuam nas linhas de acesso da pessoa.
- [DECISÃO] "Tornar admin Movia" usa a rota nova `POST /api/plataforma/admins/{id}/tornar`; "Novo usuário" com a caixa usa `POST /api/usuarios` com `adminMovia: true` (o mesmo serviço da 046). As rotas antigas da 046 continuam, só para o admin Movia.
- [DECISÃO] O total passa a "N acessos" também para o Administrador, e o chip "Perfil" passa a "Perfis" (RN-5).
- [HIPÓTESE] Textos da confirmação ("Tornar Júlio Ramos admin Movia?", "Retirar Bruno Teles de admin Movia?") e o aviso da conta existente que ganha a marca.
- A tela Plataforma › Admins do sistema foi removida; o endereço leva a Usuários.

**Débitos técnicos:**
- Os débitos da 050a e da 050b sobre a ficha do cliente (um perfil só) e o botão "Importar planilha" não caem nesta demanda (a seção de usuários do cadastro do cliente está fora do escopo) e continuam.
- A lista do admin Movia lê cliente a cliente (uma consulta por cliente). Com muitos clientes, vale paginar no servidor.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela. Subida para a main a pedido dela em 28/10/2026, antes da rodada final de e2e do dev; validação completa pendente.
