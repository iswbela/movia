---
id: 008
titulo: Ver quem acessa a empresa e cadastrar um usuário em uma ou mais empresas, com um perfil em cada
status: em_revisao
prioridade: MVP
depende_de: [005, 006, 007]
telas: ["Sem design: Cadastros › Usuários (lista no padrão da lista de ônibus, 005; painel no padrão do painel Novo ônibus, 006)"]
perfis: [administrador]
criada_em: 2026-10-08
---

# 008 — Ver quem acessa a empresa e cadastrar um usuário em uma ou mais empresas, com um perfil em cada

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje os usuários só existem pelo seed local (002, "Fora do escopo"). Sem uma tela de cadastro, a Irmãos Lessa não consegue dar acesso a ninguém novo, e o Movia não pode ser usado de verdade.

Pedido da Isabela, em 08/10/2026: "quero que cada usuário possa ser cadastrado a mais de uma empresa de uma vez, tendo apenas um perfil para cada."

O banco já guarda isso: a identidade é global (nome, e-mail e senha), e o acesso a cada empresa é um vínculo com um perfil, um só por empresa (002 RN-2; ADR-016). Falta a tela.

**Onde fica a tela.** A ADR-009 colocava Usuários em Configurações. Ao responder a P-3 da 007, em 08/10/2026, a Isabela levou o cadastro para **Cadastros**, filtrado pelo acesso de quem olha:

> "No momento pensei em colocar o cadastro dentro de cada um dos clientes, na aba de cadastros, sendo filtrado pelo perfil da pessoa. Exemplo: se eu tenho acesso somente a Irmãos Lessa, verei somente os usuários vinculados a irmãos lessa e não poderei saber se ele tem acesso a mais clientes. Se eu tenho acesso a irmãos lessa e empresa xyz, poderei ver a lista de usuários dos dois clientes mas saber dos vínculos somente a irmãos lessa e xyz. Então nessa tela de cadastro de usuário, os administradores Movia poderão escolher quem tem acesso ao quê, incluindo quem é adm. Precisamos pensar em uma forma melhor de fazer isso, mas no momento foi essa a solução que pensei."

Nesse texto, "clientes" são as empresas que usam o Movia. A resposta muda a ADR-009 neste ponto (CA-23). Como a lista continua sendo de uma empresa por vez (007, RN-7), "ver a lista de usuários dos dois clientes" quer dizer: ao entrar em cada empresa, a pessoa vê os usuários dela (RN-2).

O PROMPT-DESIGN (B8, "Usuários e perfis") previa lista, convite e matriz de permissões, mas o design do sistema ainda **não tem essa tela**. Esta demanda segue os padrões já construídos: a lista da 005 (busca, chip de filtro, tabela ordenável e paginação) e o painel lateral da 006.

O cadastro de usuários foi quebrado em três demandas, para caber em ~3 dias cada:
- **008 (esta):** a lista de quem acessa a empresa e o cadastro de um usuário novo, em uma ou mais empresas, com senha provisória;
- **009:** a troca obrigatória da senha provisória no primeiro acesso, e a geração de nova senha provisória para quem esqueceu;
- **010:** editar perfil e empresas, e desativar ou reativar o acesso com motivo e histórico.

## Objetivo
O administrador abre Cadastros › Usuários, vê quem tem acesso à empresa e com que perfil, e cadastra uma pessoa nova escolhendo uma ou mais empresas, com um perfil em cada, recebendo uma senha provisória para passar a ela. Ele nunca vê os acessos de uma pessoa a empresas que ele próprio não administra.

## Histórias
- Como admin da empresa, quero cadastrar um novo funcionário com o perfil certo, para ele entrar no Movia sem depender do suporte.
- Como admin do sistema, quero cadastrar de uma vez uma pessoa que trabalha para duas empresas, cada uma com o seu perfil, para não repetir o cadastro.
- Como admin da empresa, quero ver quem tem acesso à minha empresa e com que perfil, para saber quem pode fazer o quê.

## Regras de negócio

**Acesso**
- **RN-1** **Onde fica e quem usa:** só o perfil `administrador` da sessão, ou seja, o admin da empresa e o admin do sistema (007, RN-3).
  - O grupo **Cadastros** do menu (004) ganha o subitem **"Usuários"**, depois de "Clientes e linhas", **disponível** para eles. Ele abre a página de usuários da empresa da sessão.
  - Para os demais perfis da gestão, o subitem **não aparece**. O grupo Cadastros continua com Ônibus, Motoristas e Clientes e linhas.
  - **Configurações não muda:** continua no menu, indisponível ("Em breve"), para todos, como na 004.
  - Quem abrir o endereço da página sem ser administrador vê, no lugar do conteúdo da página, o estado "sem permissão" com os textos da 007 (RN-10): o título "Acesso não autorizado", o texto "Seu perfil não tem permissão para acessar esta área." e a orientação "Se você acha que deveria ter acesso, fale com o suporte Movia para revisar suas permissões.", sem o nome de ninguém. As rotas da API respondem 403 em `ProblemDetail` pt-BR.

  _(fonte: resposta da Isabela à P-3 da 007, 08/10/2026, que muda a ADR-009 ("Usuários vai para Configurações"); 004 RN-4; 007 RN-10; posição depois de "Clientes e linhas" e estado no lugar do conteúdo da página: [HIPÓTESE]; perguntas P-5, sobre o diretor, e P-6, sobre quem cadastra)_
- **RN-2** **Uma empresa por vez, e só os acessos que quem olha pode ver:**

  | | Admin da empresa | Admin do sistema |
  |---|---|---|
  | Lista | as pessoas com vínculo na empresa da sessão | as pessoas com vínculo na empresa da sessão |
  | Perfil mostrado de cada pessoa | só o da empresa da sessão | só o da empresa da sessão |
  | Empresas no cadastro | só a empresa da sessão | todas as empresas ativas |
  | Vínculos de uma pessoa com outras empresas | nunca vê: nem quais, nem quantos, nem se existem | pode ver todos; nesta demanda, só aparecem nas mensagens da RN-14 (a edição é da 010) |

  - A lista é sempre de uma empresa por vez (007, RN-7). Quem administra duas empresas vê os usuários de cada uma ao entrar nela.
  - Nenhuma tela, mensagem, entrada de histórico ou resposta da API desta demanda revela o vínculo de uma pessoa com uma empresa que quem olha não administra: nem o nome da empresa, nem a quantidade de empresas, nem um campo do tipo "acessa outra empresa". A única exceção é o aviso de conta existente (RN-14), que deixa saber que a pessoa já usa o Movia, sem dizer onde (pergunta P-7).

  _(fonte: resposta da Isabela à P-3 da 007, 08/10/2026, "verei somente os usuários vinculados a Irmãos Lessa e não poderei saber se ele tem acesso a mais clientes"; 007 RN-7; pergunta P-3 sobre quem é admin em mais de uma empresa)_

**Lista**
- **RN-3** **Cabeçalho:** subtítulo "Cadastros · Usuários", título "Quem acessa o Movia" e o botão "Novo usuário" (grafite). _(fonte: padrão do cabeçalho da 005, "Cadastros · Ônibus"; título: [HIPÓTESE])_
- **RN-4** **Quem aparece:** as pessoas com **vínculo ativo** na empresa da sessão, nunca de outra empresa. O admin do sistema só aparece se tiver vínculo nela (007, RN-14: a equipe Movia não aparece). Vínculos desativados entram na 010. _(fonte: 002 RN-2; 007; isolamento)_
- **RN-5** **Colunas:**

  | Coluna | Conteúdo |
  |---|---|
  | Nome | em negrito |
  | E-mail | em minúsculas |
  | Perfil | rótulo do perfil nesta empresa: Admin da empresa, Diretor, Administrativo, Tráfego, Manutenção, Motorista ou Cliente |

  A linha da própria pessoa logada tem o selo "você" ao lado do nome. _(fonte: [HIPÓTESE]; rótulos: 007 RN-9)_
- **RN-6** **Busca, filtro, ordenação e paginação**, com as peças da 005:
  - busca "Buscar por nome ou e-mail", com as regras da 005 (RN-8): trecho em qualquer posição, sem diferenciar maiúsculas, minúsculas e acentos;
  - um chip de filtro **Perfil**, de seleção múltipla, com a contagem por opção (005, RN-10 e RN-11) e os chips ativos com "Limpar filtros" (005, RN-12);
  - ordenação por qualquer coluna, com padrão Nome crescente; Perfil ordena pelo rótulo;
  - 12 linhas por página, com o rodapé da 005 (RN-16);
  - ao lado do título "Usuários", o total "N usuários" ou "N usuários de T".

  _(fonte: 005; ADR-008)_
- **RN-7** **Estados da lista:**

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | linhas-esqueleto |
  | **Empresa sem nenhum usuário** (só acontece com o admin do sistema) | "Ninguém tem acesso a esta empresa ainda.", com o botão "Novo usuário" |
  | **Busca ou filtro sem resultado** | "Nenhum usuário com esses filtros", com "Limpar filtros" |
  | **Erro ou sem conexão** | "Não foi possível carregar os usuários. Verifique sua conexão e tente de novo.", com "Tentar de novo" |
  | **Sem permissão** | o estado "sem permissão" da RN-1 (textos da 007, RN-10) |

  _(fonte: padrão da 005, RN-18; textos: [HIPÓTESE])_

**Novo usuário**
- **RN-8** **Painel lateral "Novo usuário"**, no padrão do painel da 006. Campos, nesta ordem:
  1. **Nome:** obrigatório, até 120 caracteres, sem espaços nas pontas;
  2. **E-mail:** obrigatório, válido, até 254 caracteres, guardado em minúsculas e sem espaços nas pontas (002, RN-1);
  3. **Acesso às empresas:** uma linha por empresa, com o selo do código, o nome e um seletor de perfil.

  Botões "Cancelar" e "Salvar usuário". Esc equivale a "Cancelar". _(fonte: padrão da 006, RN-16; campos: 002 e ADR-016)_
- **RN-9** **Bloco "Acesso às empresas":**
  - **admin da empresa:** uma linha só, com a empresa da sessão, sempre marcada (sem caixa de seleção). Ele escolhe só o perfil;
  - **admin do sistema:** todas as empresas ativas, em ordem alfabética, cada uma com caixa de seleção, e uma busca "Buscar empresa por nome ou código" (como no modal da 002, RN-21). A empresa da sessão vem marcada e pode ser desmarcada;
  - **cada empresa marcada precisa de um perfil**, e só um (002, RN-2);
  - **pelo menos uma empresa** marcada.

  _(fonte: pedido da Isabela, "a mais de uma empresa de uma vez, tendo apenas um perfil para cada"; 007; empresa da sessão desmarcável: [HIPÓTESE])_
- **RN-10** **Perfis oferecidos:** Admin da empresa, Diretor, Administrativo, Tráfego e Manutenção, sem valor inicial. Escolher "Admin da empresa" é o que a Isabela chamou de "escolher quem é adm". Motorista e Cliente **não** entram nesta demanda, porque dependem dos cadastros de Motoristas (013) e de Clientes (014). A marca de admin do sistema **nunca** aparece na tela: continua sendo dada só pela equipe Movia, direto no banco (007, RN-8). _(fonte: 002 RN-3; 007 RN-8; resposta da Isabela à P-3 da 007; corte: [HIPÓTESE], pergunta P-4)_
- **RN-11** **Mensagens**, sob cada campo, ao sair dele e ao tentar salvar:

  | Caso | Mensagem |
  |---|---|
  | Nome vazio | "Informe o nome" |
  | E-mail vazio | "Informe o e-mail" |
  | E-mail inválido | "Informe um e-mail válido." (o mesmo texto da 002) |
  | Nenhuma empresa marcada | "Escolha pelo menos uma empresa" |
  | Empresa marcada sem perfil | "Escolha o perfil", na linha da empresa |
  | E-mail com acesso a uma empresa marcada | "Este e-mail já tem acesso à Irmãos Lessa.", na linha da empresa (RN-14) |

  Com erro, a área dos botões mostra "Corrija os campos marcados para continuar." e nada é enviado. _(fonte: padrão da 006, RN-20; textos: [HIPÓTESE])_
- **RN-12** **A API valida tudo de novo:**
  - 422 em `ProblemDetail` pt-BR, com o erro de cada campo e as mesmas mensagens;
  - perfil fora da RN-10 (inclusive `motorista`, `cliente` e qualquer valor desconhecido): 422 "Escolha o perfil";
  - admin da empresa que envia outra empresa além da sua: 403 "Você não tem acesso a esta empresa.";
  - empresa inativa ou inexistente: 403 com o mesmo texto;
  - qualquer campo de marca de admin do sistema no corpo é ignorado (007, RN-8).

  Em qualquer recusa, **nada é gravado**. _(fonte: PROMPT-DEV §4; 002 CA-28; 007)_
- **RN-13** **Tudo ou nada:** a conta e todos os vínculos são gravados juntos. Se um vínculo falhar, nenhum fica gravado, nem a conta. Cada vínculo é gravado no contexto da própria empresa, como no seed da 002, **sem desligar nem contornar o RLS**. _(fonte: docs/regras.md "Multiempresa sempre"; 003 RN-5)_
- **RN-14** **E-mail que já tem conta no Movia:**
  - se a conta já tem vínculo (ativo ou não) com alguma das empresas marcadas: recusa, com "Este e-mail já tem acesso à <empresa>." na linha da empresa, e nada é gravado. Para mudar o perfil ou reativar, usa-se a 010;
  - senão: os vínculos são **acrescentados à conta existente**. O nome e a senha da conta não mudam, e nenhuma senha provisória é criada. O nome digitado é ignorado, e a lista mostra o nome da conta. Aparece o aviso "Este e-mail já tinha conta no Movia. O acesso foi adicionado, e a pessoa entra com a senha que já usa.";
  - se a conta está inativa: recusa, com "Este e-mail é de uma conta desativada. Fale com o suporte Movia.", e nada é gravado.

  Nenhuma resposta diz **quais** outras empresas a pessoa acessa, nem quantas (RN-2). As mensagens só citam empresas marcadas no cadastro, que quem cadastra administra. _(fonte: ADR-016, identidade global; 002 RN-1; resposta da Isabela à P-3 da 007; textos e tratamento: [HIPÓTESE], pergunta P-7)_
- **RN-15** **Senha provisória** (só para conta nova):
  - o sistema gera uma senha aleatória de 12 caracteres, com letras e números, sem caracteres que se confundem (0, O, 1, l, I);
  - ela é guardada só como hash (002, RN-12) e marcada como provisória, para a 009 exigir a troca;
  - ela aparece **uma única vez**, no modal da RN-16. Nunca vai para log, histórico ou qualquer outra resposta da API.

  Até a 009, a pessoa entra com a senha provisória como se fosse uma senha comum. _(fonte: [HIPÓTESE], mínimo verdadeiro sem e-mail nem convite; pergunta P-2)_
- **RN-16** **Modal "Usuário cadastrado"** (conta nova):
  - o nome e o e-mail;
  - as empresas, cada uma com o perfil (ex.: "IML · Irmãos Lessa — Tráfego");
  - "Senha provisória", com a senha em fonte monoespaçada e o botão "Copiar" (que mostra "Copiada" por 2 segundos);
  - o texto "Anote ou copie agora: esta senha não aparece de novo. Passe para a pessoa por um canal seguro. No primeiro acesso, ela vai criar a própria senha.";
  - o botão "Fechar". O modal não fecha por clique fora.

  _(fonte: [HIPÓTESE]; o texto do primeiro acesso só fica verdadeiro com a 009, ver "Notas do analista")_
- **RN-17** **Ao salvar:**

  | Situação | O que acontece |
  |---|---|
  | Enquanto espera | o botão mostra "Salvando…", e um segundo clique não gera outra requisição |
  | Conta nova | o painel fecha, a lista é atualizada e abre o modal da RN-16 |
  | Conta existente | o painel fecha, a lista é atualizada e aparece o aviso da RN-14 |
  | Empresa da sessão desmarcada (admin do sistema) | como acima; a pessoa não aparece na lista desta empresa, e o aviso ou o modal lista as empresas cadastradas |
  | Falha ou sem conexão | o painel continua aberto com o que foi digitado e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." |

  _(fonte: padrão da 006, RN-22)_

**Segurança e auditoria**
- **RN-18** **A tabela de usuários continua fechada** para a aplicação (ADR-016). Criar a conta, acrescentar vínculos e montar a lista acontecem por caminho privilegiado restrito, que o dev registra numa ADR. A lista nunca devolve pessoas sem vínculo na empresa da sessão, nem dados dos vínculos delas com outras empresas (RN-2). _(fonte: ADR-016; ADR-015)_
- **RN-19** **Auditoria (003):** cada empresa marcada ganha, no **seu** histórico, a criação do vínculo, com:
  - o autor, da sessão. Quando é um admin do sistema, a entrada guarda a indicação "admin do sistema" (007, RN-12), mas **nenhuma tela a mostra**: as telas mostram o autor só pelo nome, ex.: "Equipe Movia" (007, RN-13);
  - a pessoa (nome e e-mail) e o perfil;
  - a diferença entre "cadastrou o usuário" (conta nova) e "deu acesso a um usuário que já tinha conta" (RN-14).

  A senha nunca entra no histórico, nem como campo sensível. As empresas não marcadas não ganham registro. A tela desse histórico entra na 010. _(fonte: 003 RN-2, RN-6 e RN-8; ADR-010; resposta da Isabela à P-2 da 007)_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 10:00** (fuso `America/Sao_Paulo`). Dados: seed local depois da 006 e da 007 (Marcela Bastos admin da empresa da Irmãos Lessa; equipe Movia admin do sistema, sem vínculos).

**Acesso**
- **CA-1** (menu) Dado `marcela.bastos@exemplo.com.br`, Quando abre o grupo Cadastros, Então vê Ônibus, Motoristas, Clientes e linhas e Usuários, nesta ordem. Quando clica em "Usuários", Então abre a página "Quem acessa o Movia", com o subitem destacado e marcado como página atual e o grupo Cadastros aberto (004, RN-3). Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` ou `edson.pires@exemplo.com.br`, Quando abre o grupo Cadastros, Então vê Ônibus, Motoristas e Clientes e linhas, sem "Usuários". Para todos eles, e também para a Marcela, "Configurações" continua no menu, indisponível, como na 004 (CA-3).
- **CA-2** (sem permissão) Dado o diretor, Quando abre o endereço da página direto, Então vê "Acesso não autorizado", "Seu perfil não tem permissão para acessar esta área." e a orientação para falar com o suporte Movia, sem o nome de ninguém e sem nenhum dado de usuário. Quando chama as rotas de lista e de cadastro da API, Então recebe 403 em `ProblemDetail` pt-BR, e nada é gravado. Dado `renata.duarte@exemplo.com.br` (cliente), Quando chama as mesmas rotas, Então também recebe 403, e na tela continua vendo o estado "sem permissão" da 007 (CA-11), sem a casca.

**Lista**
- **CA-3** (lista inicial) Dado a Marcela na Irmãos Lessa, Quando a página abre, Então mostra "6 usuários", nesta ordem:

  | Nome | E-mail | Perfil |
  |---|---|---|
  | Edson Pires | edson.pires@exemplo.com.br | Manutenção |
  | Júlio Ramos | julio.ramos@exemplo.com.br | Tráfego |
  | Marcela Bastos ("você") | marcela.bastos@exemplo.com.br | Admin da empresa |
  | Patrícia Moura | patricia.moura@exemplo.com.br | Administrativo |
  | Renata Duarte | renata.duarte@exemplo.com.br | Cliente |
  | Sr. Lessa | diretor.lessa@exemplo.com.br | Diretor |

  A equipe Movia não aparece.
- **CA-4** (busca, filtro e ordenação) Dado a lista, Quando a Marcela digita "lessa", Então fica só o Sr. Lessa. Quando digita "PATRICIA", Então fica só a Patrícia Moura. Quando digita "xyz", Então aparece "Nenhum usuário com esses filtros" com "Limpar filtros". Dado o filtro Perfil = Tráfego e Manutenção, Então ficam Edson Pires e Júlio Ramos, com "2 usuários de 6". Quando ordena por Perfil crescente, Então a primeira linha é Marcela Bastos (Admin da empresa).
- **CA-5** (vazio) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Quando abre a página, Então vê "Ninguém tem acesso a esta empresa ainda." com o botão "Novo usuário".
- **CA-6** (carregando e erro) Dado uma resposta lenta, Quando a página abre, Então aparecem as linhas-esqueleto. Dado que a API falha, Então aparece o erro da RN-7 com "Tentar de novo", que repete a carga. _(teste de componente)_

**Cadastro pelo admin da empresa**
- **CA-7** (abrir) Dado a Marcela, Quando clica em "Novo usuário", Então o painel mostra Nome e E-mail vazios e uma linha só, "IML · Irmãos Lessa", sem caixa de seleção e sem perfil escolhido. O seletor de perfil oferece exatamente Admin da empresa, Diretor, Administrativo, Tráfego e Manutenção.
- **CA-8** (cadastrar) Dado o painel aberto pela Marcela, Quando ela preenche o nome "Rafael Toledo", o e-mail " Rafael.Toledo@Exemplo.com.br " e o perfil Tráfego, e clica em "Salvar usuário", Então:
  - abre o modal "Usuário cadastrado" com "Rafael Toledo", "rafael.toledo@exemplo.com.br", "IML · Irmãos Lessa — Tráfego" e uma senha de 12 caracteres, só com letras e números e sem 0, O, 1, l e I;
  - "Copiar" copia a senha;
  - ao fechar o modal, a lista mostra "7 usuários", com Rafael Toledo como Tráfego.

  Quando o Rafael entra com esse e-mail e essa senha, Então cai direto na Irmãos Lessa, com o topo "Rafael Toledo" e "Tráfego".
- **CA-9** (obrigatórios e formatos) Dado o painel vazio, Quando a Marcela clica em "Salvar usuário", Então aparecem "Informe o nome", "Informe o e-mail" e "Escolha o perfil", além de "Corrija os campos marcados para continuar.", e nenhuma requisição é enviada. Com o e-mail "rafael@", Então aparece "Informe um e-mail válido.".
- **CA-10** (outra empresa pela API) Dado a Marcela, Quando chama a API de cadastro com a Irmãos Lessa e a Expresso Vale Sereno, Então recebe 403 "Você não tem acesso a esta empresa.", e nada é gravado: nem a conta, nem o vínculo com a Irmãos Lessa.
- **CA-11** (perfil e marca pela API) Dado a Marcela, Quando chama a API de cadastro com o perfil `motorista`, `cliente` ou "chefe", Então recebe 422 "Escolha o perfil", e nada é gravado. Quando envia um corpo válido com um campo de marca de admin do sistema, Então o usuário é criado sem a marca.

**Cadastro pelo admin do sistema**
- **CA-12** (várias empresas) Dado a equipe Movia na Irmãos Lessa, Quando abre "Novo usuário", Então vê as 7 empresas em ordem alfabética, com a Irmãos Lessa marcada, e a busca "pedra" deixa só "FPC · Fretamentos Pedra Clara". Quando ela preenche "Bruna Quintela", "bruna.quintela@exemplo.com.br" e marca:
  - Irmãos Lessa: Manutenção;
  - Expresso Vale Sereno: Admin da empresa;
  - Viação Ipê Dourado: Tráfego;

  e salva, Então o modal lista as três empresas com os perfis e a senha provisória. Quando a Bruna entra, Então vê o modal de seleção com Expresso Vale Sereno, Irmãos Lessa e Viação Ipê Dourado. Quando escolhe a Expresso Vale Sereno, Então o topo mostra "Admin da empresa".
- **CA-13** (sem empresa e sem perfil) Dado o painel da equipe Movia, Quando ela desmarca a Irmãos Lessa e salva sem outra empresa, Então aparece "Escolha pelo menos uma empresa". Quando marca a Rota Quaresmeira sem perfil, Então aparece "Escolha o perfil" na linha dela.
- **CA-14** (tudo ou nada) Dado uma empresa I inativa, criada no teste, Quando um admin do sistema chama a API de cadastro com a Irmãos Lessa e I, Então recebe 403, e nada é gravado em nenhuma das duas. Dado que a gravação do segundo vínculo falha (teste com falha simulada), Então nem a conta nem o primeiro vínculo ficam gravados.

**E-mail que já tem conta**
- **CA-15** (acrescenta acesso) Dado a equipe Movia na Expresso Vale Sereno, Quando cadastra "Patricia M." com o e-mail "patricia.moura@exemplo.com.br" e o perfil Administrativo na Expresso Vale Sereno, Então:
  - aparece "Este e-mail já tinha conta no Movia. O acesso foi adicionado, e a pessoa entra com a senha que já usa.", sem modal de senha;
  - a lista da Expresso Vale Sereno mostra "Patrícia Moura", e não "Patricia M.";
  - a Patrícia continua entrando com a senha do seed e passa a ver o modal com Expresso Vale Sereno e Irmãos Lessa.
- **CA-16** (já tem acesso) Dado a Marcela, Quando cadastra o e-mail " Julio.Ramos@Exemplo.com.br " com o perfil Diretor, Então vê "Este e-mail já tem acesso à Irmãos Lessa." na linha da empresa, e o Júlio continua com o perfil Tráfego.
- **CA-17** (conta desativada) Dado uma conta inativa criada no teste, Quando um admin cadastra o e-mail dela, Então recebe "Este e-mail é de uma conta desativada. Fale com o suporte Movia.", e nada é gravado.
- **CA-18** (sem revelar outras empresas) Dado a Patrícia com vínculo na Irmãos Lessa e na Expresso Vale Sereno (CA-15), e um admin da empresa da Viação Ipê Dourado criado no teste:
  - Quando ele cadastra o e-mail da Patrícia na Viação Ipê Dourado, Então o acesso é acrescentado, e nem a tela nem a resposta da API mencionam a Irmãos Lessa ou a Expresso Vale Sereno;
  - Quando ele lista os usuários pela API, Então a linha da Patrícia traz só o perfil dela na Viação Ipê Dourado, sem nenhum campo com outras empresas, quantidade de empresas ou indicação de que ela acessa outra empresa;
  - Quando a Marcela abre a lista da Irmãos Lessa, Então a Patrícia aparece só como Administrativo, e nem a tela nem a resposta da API mencionam a Expresso Vale Sereno ou a Viação Ipê Dourado.

**Senha provisória e salvar**
- **CA-19** (uma vez só) Dado o cadastro do CA-8, Quando o modal é fechado, Então nenhuma rota da API devolve a senha de novo. No banco, só há o hash. A senha não aparece no log da aplicação nem no histórico.
- **CA-20** (salvando e falha) Dado o painel preenchido, Quando a Marcela clica em "Salvar usuário" duas vezes seguidas, Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Isolamento**
- **CA-21** Dado as empresas A e B, criadas no teste, cada uma com um admin da empresa e usuários próprios, Quando o admin de B lista os usuários pela API, Então só vêm os de B. Quando a aplicação, no contexto de B, lê os vínculos por repositório e por query nativa, Então só vê os de B.

**Auditoria e registro de decisões**
- **CA-22** (histórico) Dado o cadastro do CA-12, Quando se consulta o histórico da Irmãos Lessa, da Expresso Vale Sereno e da Viação Ipê Dourado pela API da 003, Então cada uma tem uma entrada "cadastrou o usuário" com Equipe Movia como autor, "Bruna Quintela", o e-mail e o perfil daquela empresa, e cada entrada guarda a indicação "admin do sistema" (gravada; nenhuma tela desta demanda a mostra). As outras 4 empresas não ganham entrada. Dado o CA-15, Então a entrada da Expresso Vale Sereno é "deu acesso a um usuário que já tinha conta". Nenhuma entrada contém a senha.
- **CA-23** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então:
  - há uma ADR para o caminho privilegiado de criação de conta e de lista de usuários (RN-18), mostrando como ele respeita a ADR-016;
  - a ADR-009 aponta que Usuários fica em Cadastros, e não em Configurações, pela resposta da Isabela à P-3 da 007 (08/10/2026).

**Não se aplica nesta demanda:** sem conexão no app do motorista; formatos de data, moeda e placa (a lista não tem data).

## Dados de teste
- **Seed local** (002, 006 e 007):

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | admin da empresa, IML | CA-1, CA-3, CA-4, CA-7 a CA-11, CA-16, CA-18, CA-20 |
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | admin do sistema | CA-5, CA-12, CA-13, CA-15, CA-22 |
  | Sr. Lessa, Patrícia Moura, Júlio Ramos, Edson Pires | diretor, administrativo, tráfego, manutenção | CA-1 a CA-4, CA-15, CA-16, CA-18 |
  | Renata Duarte | cliente | CA-2, CA-3 |

- **Empresas:** as 7 do seed. A Expresso Vale Sereno não tem nenhum vínculo depois da 007 (CA-5).
- **Pessoas novas, fictícias, criadas pelos testes:** Rafael Toledo (CA-8) e Bruna Quintela (CA-12). Não estão no seed e não aparecem no `dados-ficticios.json`.
- **Criados pelo próprio teste:** empresa I inativa (CA-14); conta inativa (CA-17); admin da empresa da Viação Ipê Dourado (CA-18); empresas A e B com usuários (CA-21).

## Fora do escopo
- **Editar** perfil, nome e empresas; **desativar e reativar** o acesso; coluna e filtro de situação; tela do histórico do usuário (010).
- **Troca obrigatória da senha provisória** no primeiro acesso e **nova senha provisória** (009).
- **Convite e e-mail** de boas-vindas ou de redefinição de senha.
- **Perfis Motorista e Cliente** no cadastro (RN-10).
- **Marca de admin do sistema** na tela (007).
- **Matriz de permissões por perfil** (PROMPT-DESIGN, B8) e perfis configuráveis.
- **Admin da empresa que é admin em várias empresas** cadastrando nas várias de uma vez, ou vendo os acessos da pessoa nas várias (P-3).
- **Lista com usuários de mais de uma empresa** e **visão de uma pessoa com todas as empresas dela** (007, RN-7; ver "Notas do analista", solução provisória).
- **Mudar Configurações** (004): continua indisponível.
- **Mudar o e-mail** de uma conta.
- **Foto do usuário**, exportar a lista e versão de celular.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Ainda não há desenho da tela de usuários. A proposta é usar o mesmo jeito da lista de ônibus (busca, filtro e tabela) e do painel "Novo ônibus". Prefere desenhar a tela no editor de design antes, ou seguimos assim e ajustamos depois? **Recomendação:** seguir com esses padrões. A tela é simples e fica igual às que você já aprovou. — quem responde: Isabela
- [ ] **P-2** (bloqueante? não) Como o Movia ainda não envia e-mail, o cadastro funciona assim: o sistema cria uma senha temporária, mostra uma única vez ao administrador, e ele passa para a pessoa (por exemplo, pelo WhatsApp). No primeiro acesso, a pessoa troca por uma senha só dela (009). O convite por e-mail fica para quando o Movia enviar e-mails (Resumo diário, 020). De acordo? **Recomendação:** sim. É o jeito mais simples de começar sem depender de envio de e-mail. — quem responde: Isabela
- [ ] **P-3** (bloqueante? não) Se uma pessoa for Admin da empresa em duas empresas (por exemplo, um grupo dono de duas empresas), ela deveria poder cadastrar alguém nas duas de uma vez e ver os acessos da pessoa nas duas? Sua resposta à P-3 da 007 sugere que sim ("se eu tenho acesso a Irmãos Lessa e empresa XYZ, [...] saber dos vínculos somente a Irmãos Lessa e XYZ"). Isso valeria só para as empresas em que ela é Admin da empresa: se for, por exemplo, Tráfego na outra, não vê nada de usuários lá. **Recomendação:** sim, mas numa demanda própria, mais tarde, porque hoje nenhuma empresa está nessa situação. Até lá, ela entra em cada empresa e cadastra em cada uma. — quem responde: Isabela
- [ ] **P-4** (bloqueante? não) Os perfis Motorista e Cliente ficam fora deste cadastro por enquanto. Cada motorista precisa estar ligado à ficha dele no cadastro de Motoristas, e cada cliente à empresa contratante no cadastro de Clientes, e essas telas ainda não existem. Eles entram junto com elas (013 e 014). De acordo? **Recomendação:** sim. Sem essa ligação, o motorista ou o cliente entraria sem ver nada que seja dele. — quem responde: Isabela
- [ ] **P-5** (bloqueante? não) Hoje só os administradores veem Cadastros › Usuários. O diretor deveria pelo menos ver quem tem acesso à empresa e com que perfil, sem poder mudar nada? **Recomendação:** sim, só para consulta, numa demanda curta depois da 010, para não aumentar esta. — quem responde: Isabela
- [x] **P-6** (bloqueante? não) Quem pode cadastrar pessoas e escolher o que cada uma acessa, inclusive quem é Admin da empresa? Na resposta à P-3 da 007, você escreveu "os administradores Movia", e isso pode ser lido de dois jeitos:
  - (a) os dois tipos de administrador: o Admin da empresa, só na própria empresa, e a equipe Movia, em qualquer empresa. É o que esta demanda faz hoje;
  - (b) só a equipe Movia. O Admin da empresa apenas vê a lista.

  **Recomendação:** (a). Assim a empresa dá acesso a um funcionário novo no mesmo dia, sem depender do suporte, e a equipe Movia continua podendo fazer tudo. Nos dois casos, "escolher quem é adm" quer dizer dar o perfil Admin da empresa a alguém. O acesso a todas as empresas (admin do sistema) não aparece nessa tela: continua sendo dado só pela equipe Movia, direto no banco (007). Se for (b), o botão "Novo usuário" some para o Admin da empresa, e a 009 e a 010 mudam do mesmo jeito. — quem responde: Isabela
  - **Resposta (10/10/2026):** (a), como recomendado. A Isabela delegou a decisão ("decida por mim").
- [x] **P-7** (bloqueante? não) Quando o administrador cadastra um e-mail que já é usado em outra empresa, o Movia não cria senha nova e avisa "Este e-mail já tinha conta no Movia. O acesso foi adicionado, e a pessoa entra com a senha que já usa." Sem esse aviso, o administrador ficaria esperando uma senha que não existe. Com isso, ele fica sabendo que a pessoa já usa o Movia em outro lugar, mas não onde. Algo parecido acontece na 009 e na 010: para quem também acessa outra empresa, o Admin da empresa não pode gerar senha nova nem mudar o nome (isso mexeria no acesso da pessoa à outra empresa), e a tela só diz para falar com o suporte Movia, sem dizer o motivo; um administrador atento pode deduzir. Pode ser assim? **Recomendação:** sim. Para esconder de vez, o Admin da empresa nunca poderia dar acesso a quem já tem conta, nem gerar senha ou mudar o nome de ninguém, e tudo isso iria para o suporte. — quem responde: Isabela
  - **Resposta (10/10/2026):** sim, fica assim, como recomendado. A Isabela delegou a decisão.

## Notas do analista
- **Tamanho estimado:** M (3 dias, no limite). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. busca de empresas no painel do admin do sistema (parte do CA-12): as 7 empresas cabem na tela;
  2. chip de filtro Perfil (parte do CA-4): fica só a busca;
  3. e-mail que já tem conta (RN-14, CA-15, CA-17 e CA-18): até lá, recusa com "Este e-mail já tem conta no Movia. Fale com o suporte Movia.".
- **Status:** nenhuma pergunta bloqueia. A P-6 é a mais importante: se a resposta for (b), o trabalho de (a) não se perde, porque (b) só retira do Admin da empresa o botão e a rota de cadastro, e os testes do admin da empresa passam a usar a equipe Movia. O ideal é ter a resposta antes de o dev chegar ao cadastro pelo admin da empresa (CA-7 a CA-11).
- **Solução provisória:** a Isabela disse, na resposta à P-3 da 007, que "precisamos pensar em uma forma melhor de fazer isso, mas no momento foi essa a solução que pensei". A 008, a 009 e a 010 seguem essa solução sem antecipar a próxima. Ideias para a conversa futura, sem decisão: uma tela da equipe Movia para ver todas as empresas de uma pessoa; grupos de empresas com um administrador comum (P-3); tela própria para a marca de admin do sistema (007, P-3).
- **Interpretação de "ver a lista de usuários dos dois clientes":** lida como "ao entrar em cada empresa, vê os usuários dela", para respeitar a 007 (RN-7: nenhuma tela junta dados de duas empresas). Uma lista com as duas empresas juntas exigiria rever essa regra e fica fora (ver "Fora do escopo").
- **Antes do uso real:** a 008 sozinha deixa a senha provisória valer para sempre como senha comum. A 009 precisa estar pronta antes de cadastrar pessoas reais. O bloqueio por tentativas de login (002, P-3) também.
- **Privacidade (RN-2 e RN-14):** quem digita um e-mail que já tem conta descobre que ele tem conta no Movia e vê o nome da conta na lista. Não descobre em que empresas, nem quantas. Isso foi levado à Isabela na P-7.
- **Mudança na 004:** o grupo Cadastros ganha o subitem "Usuários", só para o perfil `administrador`. Configurações não muda e continua indisponível para todos (o CA-3 da 004 continua valendo). Os testes da 004 que conferem os subitens de Cadastros (CA-1 e CA-4) com um administrador passam a ver quatro subitens; com os demais perfis, nada muda.
- **Mudança na ADR-009:** "Usuários vai para Configurações" deixa de valer; Usuários fica em Cadastros (CA-23).
- **Ligação:** a 009 acrescenta o selo "Aguardando primeiro acesso" e o menu "⋯" com "Gerar nova senha provisória"; a 010 acrescenta "Editar", "Desativar acesso", "Reativar acesso", a coluna Situação e o histórico. As duas seguem a RN-2 (nenhum vínculo com empresa que quem olha não administra).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend, módulo novo `usuarios`** (depende de `empresas` e `auditoria`; um módulo próprio evita o ciclo `empresas` ↔ `auditoria`):
  - `Vinculo` e o repositório saem de `empresas.internal` para `usuarios.internal` (o de `empresas` não era usado), com o teste de isolamento junto;
  - `UsuariosController` (`GET /api/usuarios`, `GET /api/usuarios/empresas`, `POST /api/usuarios`), só para `ADMINISTRADOR` (`@PreAuthorize`);
  - `ServicoDeUsuarios`: valida com as mensagens da tela, grava a conta e os vínculos numa transação só e registra o histórico de cada empresa com `RegistroDeHistorico`;
  - `TrocaDeEmpresa` (interna ao módulo): dentro da transação aberta, troca o `app.empresa_id` para a empresa de cada vínculo, só para a empresa da sessão ou, para o admin do sistema, uma empresa ativa. O RLS continua valendo em cada gravação;
  - `SenhaProvisoria`: 12 caracteres, com letras e números, sem 0, O, 1, l e I, sorteados com `SecureRandom`.
- **Migração `V34__cadastro_de_usuarios.sql`:** coluna `usuario.senha_provisoria` e as funções `SECURITY DEFINER` `conta_por_email`, `criar_conta` e `pessoas_da_empresa`. A tabela `usuario` continua fechada. A reversão está descrita no próprio arquivo.
- **Frontend:** pasta `usuarios/` (serviço, lista, painel "Novo usuário", modal "Usuário cadastrado" e ações), rota `/cadastros/usuarios` e o subitem "Usuários" em Cadastros, só para `administrador`. A lista e o painel usam os estilos da lista e do painel do ônibus, como em Motoristas.
- **Docs:** ADR-029 (caminho privilegiado de contas e lista de usuários) e a nota na ADR-009 (Usuários em Cadastros).
- **Riscos:** a troca de empresa dentro da transação é o ponto sensível. Ela é coberta por teste: recusa empresa fora do acesso, e a falha no segundo vínculo desfaz tudo. A P-6 continua em aberto: se a resposta for (b), sai do admin da empresa só o botão e a rota de cadastro.

## Notas do dev
Branch: `demanda/008-usuarios-sobre-a-main`.

**Como testar manualmente** (ambiente local com o seed):
1. Entre como `marcela.bastos@exemplo.com.br`, abra Cadastros › Usuários: 6 pessoas, a Marcela com "você", sem a equipe Movia. Busque "lessa", "PATRICIA" e "xyz"; filtre Perfil = Tráfego e Manutenção ("2 usuários de 6"); ordene por Perfil.
2. "Novo usuário": uma linha só (IML), sem caixa. Salve vazio para ver as mensagens; cadastre "Rafael Toledo", " Rafael.Toledo@Exemplo.com.br " como Tráfego. Copie a senha do modal, feche, saia e entre como o Rafael com ela.
3. Tente " Julio.Ramos@Exemplo.com.br " como Diretor: "Este e-mail já tem acesso à Irmãos Lessa." na linha da empresa.
4. Entre como `equipe.movia@exemplo.com.br`, escolha a Expresso Vale Sereno: "Ninguém tem acesso a esta empresa ainda.". Cadastre `patricia.moura@exemplo.com.br` como Administrativo: aparece o aviso de conta existente, e a lista mostra "Patrícia Moura". Na Irmãos Lessa, cadastre "Bruna Quintela" em três empresas, com a busca "pedra" no painel.
5. Entre como o diretor e abra `/cadastros/usuarios`: "Acesso não autorizado"; Usuários não aparece em Cadastros.

**CAs e testes:**

| CA | Teste |
|---|---|
| CA-1 | `casca.spec.ts` ("008 CA-1"); e2e `usuarios.spec.ts` (CA-1 e CA-3; CA-1 e CA-2) |
| CA-2 | `UsuariosApiTest.ca2_…` (403 em `ProblemDetail` para diretor e cliente, nada gravado); `lista-de-usuarios.spec.ts` (CA-2); e2e (CA-1 e CA-2) |
| CA-3 | `UsuariosApiTest.ca3_ca21_…`; `lista-de-usuarios.spec.ts` (CA-3); e2e (CA-1 e CA-3) |
| CA-4 | `lista-de-usuarios.spec.ts` (CA-4) |
| CA-5 | `UsuariosApiTest.ca5_…`; `lista-de-usuarios.spec.ts` (CA-5) |
| CA-6 | `lista-de-usuarios.spec.ts` (CA-6) |
| CA-7 | `painel-do-usuario.spec.ts` (CA-7); `UsuariosApiTest.ca7_ca8_ca19_…` (só a empresa da sessão) |
| CA-8 | `UsuariosApiTest.ca7_ca8_ca19_…` (entra com a senha, cai na empresa como Tráfego); `SenhaProvisoriaTest`; `painel-do-usuario.spec.ts` (CA-8 e o modal com "Copiar"); e2e (CA-8) |
| CA-9 | `painel-do-usuario.spec.ts` (CA-9); `UsuariosApiTest.ca9_ca11_…` |
| CA-10 | `UsuariosApiTest.ca10_…` |
| CA-11 | `UsuariosApiTest.ca9_ca11_…` (`motorista`, `cliente`, "chefe" e vazio; marca ignorada) |
| CA-12 | `painel-do-usuario.spec.ts` (CA-12); `UsuariosApiTest.ca12_ca22_…` |
| CA-13 | `painel-do-usuario.spec.ts` (CA-13); `UsuariosApiTest.ca13_…` |
| CA-14 | `UsuariosApiTest.ca14_…` (empresa inativa); `CadastroTudoOuNadaTest.ca14_…` (falha simulada no segundo vínculo) |
| CA-15 | `UsuariosApiTest.ca15_ca18_ca22_…`; `acoes-de-usuarios.spec.ts` (CA-15) |
| CA-16 | `UsuariosApiTest.ca16_…`; `painel-do-usuario.spec.ts` (CA-16 e CA-20) |
| CA-17 | `UsuariosApiTest.ca17_…` |
| CA-18 | `UsuariosApiTest.ca15_ca18_ca22_…` (resposta do cadastro, lista do Ipê e lista da Lessa) |
| CA-19 | `UsuariosApiTest.ca7_ca8_ca19_…` (só o hash, marcada como provisória; nada na lista, no histórico nem no log) |
| CA-20 | `painel-do-usuario.spec.ts` (CA-16 e CA-20) |
| CA-21 | `UsuariosApiTest.ca21_…` e `ca3_ca21_…`; `VinculoIsolamentoTest` (repositório e query nativa) |
| CA-22 | `UsuariosApiTest.ca12_ca22_…` e `ca15_ca18_ca22_…` |
| CA-23 | ADR-029 e a nota na ADR-009 em `docs/decisoes.md` |

**Decisões:**
- Módulo novo `usuarios`, e não dentro de `empresas`: o cadastro grava histórico (`auditoria`), e `auditoria` já depende de `empresas`. O `Vinculo` sem uso que estava em `empresas.internal` foi para lá.
- A troca de empresa dentro da transação (`TrocaDeEmpresa`) é interna ao módulo `usuarios` (ADR-029).
- O histórico de cada vínculo usa a entidade `usuario`, com o id da conta, a operação `criacao`, as alterações nome, e-mail e perfil, e o detalhe `evento` ("cadastrou o usuário" ou "deu acesso a um usuário que já tinha conta"), `conta` e `perfil`. A tela é da 010.
- `GET /api/usuarios/empresas` devolve `escolhe` (admin do sistema) junto das empresas: o painel mostra as caixas e a busca por essa marca, e não pela quantidade de empresas.
- O estado "sem permissão" usa o mesmo componente das outras telas (`mv-sem-permissao`), com os textos da 007.
- Conta existente com a empresa da sessão desmarcada (admin do sistema): o aviso da RN-14 ganha a lista das empresas cadastradas (RN-17).
- [HIPÓTESE] Dois cadastros do mesmo e-mail ao mesmo tempo: o segundo recebe "Este e-mail acabou de ser cadastrado. Confira a lista e tente de novo.", e nada dele é gravado.
- A lista também esconde quem tem a conta desativada, mesmo com vínculo ativo.

**Débitos e pendências:**
- Testes do backend com banco não rodaram localmente (Docker parado); rodaram no CI.
- A P-6 segue em aberto: se for (b), o admin da empresa perde o botão e a rota de cadastro.
- Antes do uso real, a 009 (troca da senha provisória) precisa estar pronta.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/008-usuarios-lista-e-cadastro-em-varias-empresas.md`.
