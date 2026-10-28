---
id: 050b
titulo: Montar os perfis e as permissões pela tela (só o admin Movia) e dar vários perfis a cada usuário
status: concluida
prioridade: MVP
depende_de: [050a]
telas: ["Sem design: Plataforma › Perfis (lista no padrão de Plataforma › Clientes, 046; painel lateral no padrão do painel do usuário, 008)", "Usuários: painel 'Novo usuário' e 'Editar' (008, 010) com vários perfis por cliente"]
perfis: [admin Movia, administrador]
criada_em: 2026-10-27
---

# 050b — Perfis pela tela e vários perfis por usuário

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 050a trocou os perfis fixos por permissões e deixou cada cliente com os perfis padrão, mas ninguém ainda monta um perfil nem dá dois perfis a uma pessoa. Pedido da Isabela (27/10/2026):
- "Só o admin Movia cria e edita perfis e permissões. O admin do cliente apenas atribui perfis aos usuários do cliente."
- "Todo usuário tem pelo menos um perfil por cliente, podendo ter vários."
- "Com o perfil Administrador marcado, desabilitar a seleção dos demais (já tem acesso completo)."
- "Primeira versão: um único conjunto padrão de permissões e perfis, montado em homologação (HML) e replicado para o cliente Irmãos Lessa (IML). Personalização por cliente fica para depois."

## Objetivo
O admin Movia cria, edita e exclui perfis do conjunto padrão, escolhendo as permissões do catálogo, e a mudança vale em todos os clientes; o Administrador do cliente e o admin Movia dão a cada pessoa um ou mais perfis em cada cliente.

## Histórias
- Como admin Movia, quero criar o perfil "Encarregado de garagem" com as permissões certas, para não dar ao encarregado o acesso inteiro do Tráfego.
- Como Administrador do cliente, quero dar à mesma pessoa os perfis Tráfego e Manutenção, para ela trabalhar nas duas frentes.

## Regras de negócio
**Perfis (só o admin Movia)**
- **RN-1** **Onde fica.** Grupo "Plataforma" do menu, item **"Perfis"**, depois de "Clientes". Só o admin Movia vê o item e usa a tela e as rotas; os outros recebem "Acesso não autorizado" e 403 (046, RN-1). _(fonte: pedido da Isabela)_
- **RN-2** **Conjunto padrão.** Nesta versão há um único conjunto de perfis, igual em todos os clientes. A tela edita esse conjunto; ao salvar, a mudança é aplicada a **todos os clientes** (ativos e inativos) na mesma operação, tudo ou nada, cada um no contexto da própria empresa (o RLS continua valendo). Cliente criado depois nasce com o conjunto vigente. _(fonte: pedido da Isabela, "montado em HML e replicado para IML"; [DECISÃO] "replicar" = aplicar o conjunto a todos os clientes, porque a personalização por cliente fica para depois)_
- **RN-3** **Lista "Perfis".** Cabeçalho "Plataforma · Perfis", título "Perfis e permissões", botão "Novo perfil". Colunas: Nome; Permissões ("Todas" no Administrador; senão "N de T"); Usuários (quantos vínculos ativos têm o perfil, somando todos os clientes); Tipo ("Padrão" ou "Criado pela equipe Movia"). Ordem: Administrador primeiro, depois os padrão na ordem da 050a, depois os criados em ordem alfabética. Motorista e Cliente (fase 2) não aparecem. Estados: carregando (esqueleto), erro com "Tentar de novo". _(fonte: [HIPÓTESE] no padrão da 046)_
- **RN-4** **Painel do perfil** (novo ou editar), no padrão do painel lateral do usuário (008):
  - **Nome:** obrigatório, 2 a 40 caracteres, sem espaços nas pontas, único no conjunto sem diferenciar maiúsculas nem acentos ("Já existe um perfil com este nome.");
  - **Descrição:** opcional, até 200 caracteres;
  - **Permissões:** o catálogo da 050a agrupado por funcionalidade, cada grupo com o nome da funcionalidade, "Marcar todas" e as permissões com rótulo e descrição; pelo menos uma marcada ("Escolha pelo menos uma permissão.");
  - botões "Cancelar" e "Salvar perfil". Esc equivale a "Cancelar".

  _(fonte: pedido da Isabela; [HIPÓTESE] limites)_
- **RN-5** **Dependência simples entre permissões:** marcar uma permissão de ação (ex.: `gerar_os`) marca a de acesso da mesma funcionalidade (`acessar_manutencao`); desmarcar a de acesso desmarca as de ação dela. A API recusa um perfil com ação sem o acesso (422 "Marque também o acesso a <funcionalidade>."). _(fonte: [DECISÃO], para não haver botão numa tela que a pessoa não abre)_
- **RN-6** **O que muda em cada tipo:**

  | Perfil | Nome | Permissões | Excluir |
  |---|---|---|---|
  | Administrador | não | não (mostra "Tem todas as permissões do plano do cliente.") | não |
  | Diretor, Administrativo, Tráfego, Manutenção (padrão) | não | sim | não |
  | Criado pela equipe Movia | sim | sim | só sem nenhum vínculo (ativo ou desativado) em nenhum cliente |

  Excluir pede confirmação ("Excluir o perfil Encarregado de garagem? Ele sai de todos os clientes.") e, com vínculo, é recusado: "N usuários têm este perfil. Troque o perfil deles antes de excluir.". O perfil excluído sai das listas, mas fica no histórico. _(fonte: pedido da Isabela, "Administrador não pode ser editado nem removido"; [DECISÃO] padrões sem renomear nem excluir, porque o "Para" dos avisos usa Tráfego e Manutenção, 050a RN-4)_
- **RN-7** **Quando a mudança vale.** Tirar ou dar uma permissão a um perfil vale na próxima requisição de quem usa o perfil: a API passa a recusar ou a aceitar, e o menu e os botões acompanham na próxima navegação, sem precisar sair e entrar. _(fonte: [DECISÃO], para que tirar um acesso tenha efeito logo)_
- **RN-8** **Versão.** Duas pessoas editando o mesmo perfil: quem salva por último com a versão velha recebe 409 "Este perfil mudou enquanto você editava. Abra de novo para ver a versão atual.", e nada é gravado. Sem mudança, nada é gravado. _(fonte: padrão da 010 e da 035)_

**Vários perfis por usuário**
- **RN-9** **Painéis de Usuários** ("Novo usuário" da 008 e "Editar" da 010): em cada linha de cliente, o seletor de um perfil vira uma lista de caixas com os perfis do cliente (sem Motorista e Cliente), na ordem da RN-3. Cada cliente marcado precisa de **pelo menos um** perfil ("Escolha pelo menos um perfil", na linha). _(fonte: pedido da Isabela)_
- **RN-10** **Administrador marcado** desabilita e desmarca os outros perfis daquele cliente, com a dica "O Administrador já tem acesso a tudo." Desmarcar o Administrador reabilita os outros, vazios. A API grava só o Administrador se vierem outros junto. _(fonte: pedido da Isabela)_
- **RN-11** **Quem atribui:** o Administrador do cliente, só no próprio cliente (inclusive o perfil Administrador); o admin Movia, em qualquer cliente ativo. Os outros perfis não atribuem (008 RN-1; 008 P-6 resposta (a)). O Administrador não tira o próprio Administrador nem desativa a si mesmo (010 RN-9). _(fonte: pedido da Isabela; 008; 010)_
- **RN-12** **Lista de Usuários:** a coluna "Perfil" vira "Perfis", com os rótulos separados por " · " (ex.: "Tráfego · Manutenção"); o chip de filtro Perfil continua, e a pessoa aparece em cada perfil que tem; ordenar por Perfis ordena pelo primeiro rótulo. _(fonte: 008 RN-5 e RN-6)_
- **RN-13** **Sessão.** Mudar os perfis de uma pessoa encerra as sessões dela naquele cliente (010). _(fonte: ADR-029, revista na 010)_

**Auditoria**
- **RN-14** No histórico de **cada cliente**: criar, editar e excluir perfil (entidade `perfil`, com nome e permissões antes → depois, autor "Equipe Movia"); no vínculo, "Perfis: Tráfego → Tráfego · Manutenção". A tela de histórico do usuário (010) mostra a nova linha. _(fonte: 003; 010 RN-17)_

## Critérios de aceite
- **CA-1** (acesso) Dado a Marcela (Administrador da HML) ou o Sr. Lessa, Quando abrem `/plataforma/perfis` ou chamam as rotas de perfis, Então veem "Acesso não autorizado" e recebem 403. Dado a Equipe Movia, Então vê "Perfis" no grupo Plataforma, depois de "Clientes".
- **CA-2** (lista) Dado a Equipe Movia na HML, Quando abre Perfis, Então vê Administrador ("Todas"), Diretor, Administrativo, Tráfego e Manutenção, nesta ordem, com o tipo "Padrão" e a coluna Usuários somando os vínculos ativos de todos os clientes (na HML do seed, 1 em cada).
- **CA-3** (criar e replicar) Dado a Equipe Movia, Quando cria "Encarregado de garagem" com `acessar_onibus`, `acessar_manutencao` e `gerar_os`, Então o perfil aparece na lista e, em cada um dos 8 clientes do seed, é oferecido nos painéis de Usuários. Quando vincula um usuário de teste à IML só com esse perfil, Então ele entra e vê Ônibus e Manutenção, abre OS, e não vê Escala nem Viagens; a API de Escala responde 403.
- **CA-4** (validações) Dado o painel, Quando salva sem nome, com o nome "tráfego" ou sem nenhuma permissão, Então aparecem "Informe o nome", "Já existe um perfil com este nome." ou "Escolha pelo menos uma permissão.", e nada é gravado. Quando marca `gerar_os`, Então `acessar_manutencao` fica marcada; Quando desmarca `acessar_manutencao`, Então `gerar_os` é desmarcada. Pela API, um perfil com `gerar_os` sem `acessar_manutencao` recebe 422.
- **CA-5** (padrões e Administrador) Dado o Administrador, Quando a Equipe Movia o abre, Então não há campo editável nem "Excluir", e aparece "Tem todas as permissões do plano do cliente.". Dado o Tráfego, Então o nome não é editável, as permissões são, e não há "Excluir". Pela API, editar o Administrador ou excluir um padrão recebe 422.
- **CA-6** (mudança vale logo) Dado o Júlio (Tráfego) com a sessão aberta na Escala, Quando a Equipe Movia tira `alterar_escala` do Tráfego, Então a próxima troca do Júlio recebe 403, e ao abrir outra tela os botões de troca somem, sem ele sair e entrar.
- **CA-7** (excluir) Dado o "Encarregado de garagem" com um vínculo, Quando a Equipe Movia exclui, Então vê "1 usuário tem este perfil. Troque o perfil deles antes de excluir.", e nada muda. Sem vínculo, Quando confirma, Então o perfil sai da lista e dos painéis de todos os clientes.
- **CA-8** (vários perfis) Dado a Marcela, Quando edita o Júlio e marca Tráfego e Manutenção, Então a lista mostra "Tráfego · Manutenção", as sessões do Júlio na HML terminam, e ao entrar de novo o topo mostra "Tráfego · Manutenção".
- **CA-9** (Administrador trava os outros) Dado o painel do Júlio, Quando a Marcela marca Administrador, Então os outros perfis ficam desmarcados e desabilitados com a dica "O Administrador já tem acesso a tudo."; Quando desmarca, Então eles voltam habilitados e vazios. Pela API, Administrador + Tráfego grava só Administrador.
- **CA-10** (pelo menos um) Dado o painel de "Novo usuário", Quando a Marcela salva sem perfil marcado, Então aparece "Escolha pelo menos um perfil" na linha da HML, e nenhuma requisição sai. Pela API, vínculo sem perfil recebe 422.
- **CA-11** (quem atribui) Dado o Sr. Lessa, Quando chama a API de editar usuário, Então recebe 403. Dado a Marcela, Quando tenta tirar o próprio Administrador pela API, Então recebe 422, e nada muda.
- **CA-12** (filtro) Dado o Júlio com Tráfego e Manutenção, Quando a Marcela filtra Perfil = Manutenção, Então aparecem Edson Pires e Júlio Ramos.
- **CA-13** (edição simultânea) Dado duas abas com o Tráfego aberto, Quando a primeira salva e a segunda salva depois, Então a segunda recebe a mensagem da RN-8, e nada dela é gravado.
- **CA-14** (isolamento e tudo ou nada) Dado a criação de um perfil com falha simulada na gravação do quinto cliente, Então nenhum cliente fica com o perfil. Dado as empresas A e B, Quando a aplicação lê os perfis no contexto de B, Então só vê os de B.
- **CA-15** (auditoria) Dado o CA-3 e o CA-8, Quando se consulta o histórico da IML e da HML, Então há a criação do perfil com as permissões e o autor "Equipe Movia" em cada cliente, e no vínculo do Júlio "Perfis: Tráfego → Tráfego · Manutenção".

## Dados de teste
- Seed local: Equipe Movia (admin do sistema), Marcela Bastos (Administrador da HML), Sr. Lessa (Diretor), Júlio Ramos (Tráfego), Edson Pires (Manutenção).
- Os 8 clientes do seed (HML, IML e as 6 fictícias).
- Perfil "Encarregado de garagem", usuário de teste na IML e empresas A e B: criados pelos testes.

## Fora do escopo
- Perfis diferentes por cliente (personalização), copiar perfis de um cliente para outro.
- Criar ou editar permissões e funcionalidades do catálogo (são do sistema, 050a RN-1); o plano (050e).
- Perfis Motorista e Cliente na tela (fase 2).
- Usuários de todos os clientes numa lista e admins Movia em Usuários (050c).

## Perguntas em aberto
- [x] (não bloqueante) O conjunto padrão é editado em cada cliente ou num lugar só? — [DECISÃO] num lugar só, aplicado a todos os clientes (RN-2). Quando vier a personalização, cada cliente passa a ter o seu.
- [x] (não bloqueante) Os perfis padrão podem ser renomeados ou excluídos? — [DECISÃO] não; só as permissões deles mudam (RN-6).

## Notas do analista
- **Tamanho:** 3 dias (tela de perfis ~2, vários perfis nos painéis ~1).
- **Risco:** a RN-7 pede que a permissão seja conferida com o estado atual do perfil, não com o retrato do login. O dev escolhe como (consulta por requisição, cache curto invalidado na gravação etc.) e registra na ADR da 050a.
- **Ligação:** a 050c usa os mesmos painéis; a 050e soma o plano à conta das permissões (plano ∩ perfis).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (migração nova):** `movia.uso_dos_perfis()` (quantos vínculos ativos e no total têm cada perfil, somando os clientes, só os números) e o gatilho do cliente novo passa a copiar o conjunto vigente de um cliente que já tem perfis (RN-2).
- **Backend `empresas`:** `PerfisDaEmpresa` (ler, criar, alterar, excluir os perfis na empresa do contexto) e, em `Permissao`, a dependência da ação ao acesso da funcionalidade (RN-5).
- **Backend `plataforma`:** `PerfisController` (`/api/plataforma/perfis`, só admin Movia) e `ServicoDePerfis`, que grava em todos os clientes numa transação só, cada um no próprio contexto, com o histórico de cada um.
- **Backend `usuarios`:** o vínculo aceita vários perfis (`perfis` no corpo; `perfil` continua aceito); o Administrador fica sozinho; a lista, os painéis e `GET /api/usuarios/perfis` trazem os perfis do conjunto.
- **Frontend:** Plataforma › Perfis (lista e painel lateral), item no menu depois de Clientes; nos painéis de Usuários, caixas de perfis no lugar do seletor; na lista, a coluna "Perfis".
- **Riscos:** o conjunto precisa ficar igual em todos os clientes; a gravação é tudo ou nada (CA-14).

## Notas do dev
**Como testar à mão (seed local):**
1. Entre como Equipe Movia na HML e abra Plataforma › Perfis: Administrador ("Todas"), Diretor, Administrativo, Tráfego e Manutenção, "Padrão", 1 usuário cada.
2. "Novo perfil": marque "Gerar OS" (o acesso à Manutenção é marcado junto), dê o nome e salve; o perfil aparece em todos os clientes e nos painéis de Usuários.
3. Abra o Tráfego, tire "Alterar escala" e salve: o Júlio, já logado, recebe 403 na próxima troca e os botões somem na próxima tela.
4. Como Marcela, em Usuários › Editar do Júlio, marque Tráfego e Manutenção: a lista mostra "Tráfego · Manutenção" e as sessões dele na HML terminam. Marcar Administrador desmarca e desabilita os outros, com a dica.

**Testes por CA:**
- CA-1: `PerfisPelaTelaComOSeedTest.ca1_soOAdminMoviaUsaPerfis`, `perfis-050b.spec.ts` ("CA-1") e o e2e `perfis-050b.spec.ts` ("050b CA-1"); a matriz do `MatrizDeAcessoTest` ganhou as rotas novas, só para o admin Movia.
- CA-2: `PerfisPelaTelaComOSeedTest.ca2_…`, `perfis-050b.spec.ts` ("CA-2 e CA-5") e o e2e.
- CA-3: `PerfisPelaTelaComOSeedTest.ca3_ca15_…` (8 clientes, oferecido nos painéis, quem só tem ele vê Ônibus e Manutenção e recebe 403 na Escala e em Viagens) e o e2e.
- CA-4: `PerfisPelaTelaComOSeedTest.ca4_validacoes`, `perfis-050b.spec.ts` ("RN-5 e CA-4") e o e2e.
- CA-5: `PerfisPelaTelaComOSeedTest.ca5_…` e `perfis-050b.spec.ts` ("CA-2 e CA-5").
- CA-6: `PerfisPelaTelaComOSeedTest.ca6_ca13_…`.
- CA-7: `PerfisPelaTelaComOSeedTest.ca3_ca15_…` (com vínculo: "1 usuário tem este perfil…"; sem vínculo: sai de todos) e o e2e.
- CA-8: `PerfisPelaTelaComOSeedTest.ca8_ca9_ca11_…` e `perfis-050b.spec.ts` ("CA-8 e RN-12").
- CA-9: `PerfisPelaTelaComOSeedTest.ca8_ca9_ca11_…` e `perfis-050b.spec.ts` ("CA-9 e RN-10").
- CA-10: `PerfisPelaTelaComOSeedTest.ca10_…` e `painel-do-usuario.spec.ts` (mensagem "Escolha pelo menos um perfil").
- CA-11: `PerfisPelaTelaComOSeedTest.ca8_ca9_ca11_…`.
- CA-12: `lista-de-usuarios.spec.ts` (filtro e ordenação pelos perfis) e `PerfisPelaTelaComOSeedTest.ca8_…` (`perfis` na lista).
- CA-13: `PerfisPelaTelaComOSeedTest.ca6_ca13_…`.
- CA-14: `PerfisPelaTelaComOSeedTest.ca14_…` (falha simulada num cliente) e `PerfisIsolamentoTest` (050a).
- CA-15: `PerfisPelaTelaComOSeedTest.ca3_ca15_…` (8 entradas "Equipe Movia") e `ca8_…` (vínculo "trafego" → "trafego,manutencao").

**Decisões:**
- [DECISÃO] O conjunto é lido no cliente da sessão do admin Movia (é igual em todos) e gravado em todos os clientes, ativos e inativos, numa transação só, trocando o contexto da transação cliente a cliente, como a `TrocaDeEmpresa` da 008.
- [DECISÃO] Cliente novo copia o conjunto vigente de um cliente que já tem perfis (gatilho da criação da empresa); sem nenhum, os padrão da 050a.
- [DECISÃO] Código do perfil criado: o nome sem acento, em `snake_case`, com número se repetir; os perfis criados ficam depois dos padrão, por nome.
- [DECISÃO] No histórico do vínculo, o campo continua "perfil", com os códigos separados por vírgula; a tela mostra "Perfis: Tráfego → Tráfego · Manutenção" quando um dos lados tem mais de um.
- [DECISÃO] A API de usuários aceita `perfis` (lista) e continua aceitando `perfil` (um só), para a ficha do cliente da Plataforma (046), que segue com um perfil.
- [DECISÃO] A RN-7 já vinha da 050a: as permissões são lidas do banco a cada requisição.

**Débitos técnicos:**
- A ficha do cliente na Plataforma (046, seção Usuários) continua com um perfil só no seletor.
- O painel de Perfis não tem design próprio (a demanda pede o padrão da 046 e do painel do usuário); vale revisar com o editor de design.


<!-- ===== Seções do QA ===== -->

**Verificação (28/10/2026):** `scripts/verificar.sh` completo: backend `./mvnw verify` e frontend (lint, 1.348 testes e build) verdes; ponta a ponta com 156 de 157, e a única falha (`reportar-058` CA-8, cor de fundo de um botão da gaveta, da trilha 3) passou ao rodar de novo junto com os e2e das telas tocadas depois de trazer a `main` (32 de 32: Perfis, Usuários, Plataforma, casca, 058 e 052). A migração foi renumerada para V77 (a V75 é da 052 e a V76, da 054).

## Resultado do QA

Sem QA, por decisão da Isabela.
