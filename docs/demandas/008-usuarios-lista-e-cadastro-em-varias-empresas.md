---
id: 008
titulo: Ver quem acessa a empresa e cadastrar um usuário em uma ou mais empresas, com um perfil em cada
status: pronta
prioridade: MVP
depende_de: [005, 006, 007]
telas: ["Sem design: Configurações › Usuários e perfis (lista no padrão da lista de ônibus, 005; painel no padrão do painel Novo ônibus, 006)"]
perfis: [administrador]
criada_em: 2026-10-08
---

# 008 — Ver quem acessa a empresa e cadastrar um usuário em uma ou mais empresas, com um perfil em cada

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje os usuários só existem pelo seed local (002, "Fora do escopo"). Sem uma tela de cadastro, a Irmãos Lessa não consegue dar acesso a ninguém novo, e o Movia não pode ser usado de verdade.

Pedido da Isabela, em 08/10/2026: "quero que cada usuário possa ser cadastrado a mais de uma empresa de uma vez, tendo apenas um perfil para cada."

O banco já guarda isso: a identidade é global (nome, e-mail e senha), e o acesso a cada empresa é um vínculo com um perfil, um só por empresa (002 RN-2; ADR-016). Falta a tela.

Pela ADR-009, Usuários fica em **Configurações**. O PROMPT-DESIGN (B8, "Usuários e perfis") previa lista, convite e matriz de permissões, mas o design do sistema ainda **não tem essa tela**. Esta demanda segue os padrões já construídos: a lista da 005 (busca, chip de filtro, tabela ordenável e paginação) e o painel lateral da 006.

O cadastro de usuários foi quebrado em três demandas, para caber em ~3 dias cada:
- **008 (esta):** a lista de quem acessa a empresa e o cadastro de um usuário novo, em uma ou mais empresas, com senha provisória;
- **009:** a troca obrigatória da senha provisória no primeiro acesso, e a geração de nova senha provisória para quem esqueceu;
- **010:** editar perfil e empresas, e desativar ou reativar o acesso com motivo e histórico.

## Objetivo
O administrador abre Configurações › Usuários e perfis, vê quem tem acesso à empresa e com que perfil, e cadastra uma pessoa nova escolhendo uma ou mais empresas, com um perfil em cada, recebendo uma senha provisória para passar a ela.

## Histórias
- Como admin da empresa, quero cadastrar um novo funcionário com o perfil certo, para ele entrar no Movia sem depender do suporte.
- Como admin do sistema, quero cadastrar de uma vez uma pessoa que trabalha para duas empresas, cada uma com o seu perfil, para não repetir o cadastro.
- Como admin da empresa, quero ver quem tem acesso à minha empresa e com que perfil, para saber quem pode fazer o quê.

## Regras de negócio

**Acesso**
- **RN-1** **Quem usa a tela:** só o perfil `administrador` da sessão, ou seja, o admin da empresa e o admin do sistema (007, RN-3).
  - O item **"Configurações"** do menu (004) fica **disponível** para eles e abre a página Usuários e perfis. Nesta fase, Configurações não tem subitens.
  - Para os demais perfis da gestão, o item **não aparece**. Isso muda a regra da 004 (RN-4), que mostrava Configurações indisponível para todos.
  - Quem abrir o endereço da página sem ser administrador vê o estado "sem permissão" (002, RN-25), e as rotas da API respondem 403 em `ProblemDetail` pt-BR.

  _(fonte: pedido da Isabela, 08/10/2026; ADR-009; PROMPT-DESIGN §12; pergunta P-5 sobre o diretor)_
- **RN-2** **Admin da empresa × admin do sistema:**

  | | Admin da empresa | Admin do sistema |
  |---|---|---|
  | Lista | usuários com vínculo na empresa da sessão | usuários com vínculo na empresa da sessão |
  | Empresas no cadastro | só a empresa da sessão | todas as empresas ativas |

  A lista é sempre de uma empresa por vez (007, RN-7). _(fonte: Isabela, 08/10/2026, ao pedir esta demanda; 007; pergunta P-3 sobre quem é admin em mais de uma empresa)_

**Lista**
- **RN-3** **Cabeçalho:** subtítulo "Configurações · Usuários e perfis", título "Quem acessa o Movia" e o botão "Novo usuário" (grafite). _(fonte: padrão do cabeçalho da 005; textos: [HIPÓTESE])_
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
  | **Sem permissão** | o estado da 002 |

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
- **RN-10** **Perfis oferecidos:** Admin da empresa, Diretor, Administrativo, Tráfego e Manutenção, sem valor inicial. Motorista e Cliente **não** entram nesta demanda, porque dependem dos cadastros de Motoristas (013) e de Clientes (014). A marca de admin do sistema **nunca** aparece na tela (007, RN-8). _(fonte: 002 RN-3; 007 RN-8; corte: [HIPÓTESE], pergunta P-4)_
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

  Nenhuma resposta diz **quais** outras empresas a pessoa acessa. _(fonte: ADR-016, identidade global; 002 RN-1; textos e tratamento: [HIPÓTESE])_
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
- **RN-18** **A tabela de usuários continua fechada** para a aplicação (ADR-016). Criar a conta, acrescentar vínculos e montar a lista acontecem por caminho privilegiado restrito, que o dev registra numa ADR. A lista nunca devolve pessoas sem vínculo na empresa da sessão. _(fonte: ADR-016; ADR-015)_
- **RN-19** **Auditoria (003):** cada empresa marcada ganha, no **seu** histórico, a criação do vínculo, com:
  - o autor, da sessão, com a indicação "admin do sistema" quando for o caso (007, RN-12);
  - a pessoa (nome e e-mail) e o perfil;
  - a diferença entre "cadastrou o usuário" (conta nova) e "deu acesso a um usuário que já tinha conta" (RN-14).

  A senha nunca entra no histórico, nem como campo sensível. As empresas não marcadas não ganham registro. A tela desse histórico entra na 010. _(fonte: 003 RN-2, RN-6 e RN-8; ADR-010)_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 10:00** (fuso `America/Sao_Paulo`). Dados: seed local depois da 006 e da 007 (Marcela Bastos admin da empresa da Irmãos Lessa; equipe Movia admin do sistema, sem vínculos).

**Acesso**
- **CA-1** (menu) Dado `marcela.bastos@exemplo.com.br`, Quando clica em "Configurações" no menu, Então abre a página "Quem acessa o Movia", e o item fica destacado e marcado como página atual. Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` ou `edson.pires@exemplo.com.br`, Quando a casca aparece, Então "Configurações" não está no menu.
- **CA-2** (sem permissão) Dado o diretor, Quando abre o endereço da página direto, Então vê o estado "sem permissão" da 002. Quando chama as rotas de lista e de cadastro da API, Então recebe 403 em `ProblemDetail` pt-BR, e nada é gravado. O mesmo vale para `renata.duarte@exemplo.com.br` (cliente).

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
- **CA-18** (sem revelar outras empresas) Dado a Patrícia com vínculo na Irmãos Lessa e na Expresso Vale Sereno (CA-15), e um admin da empresa da Viação Ipê Dourado criado no teste, Quando ele cadastra o e-mail da Patrícia na Viação Ipê Dourado, Então o acesso é acrescentado, e nem a tela nem a resposta da API mencionam a Irmãos Lessa ou a Expresso Vale Sereno.

**Senha provisória e salvar**
- **CA-19** (uma vez só) Dado o cadastro do CA-8, Quando o modal é fechado, Então nenhuma rota da API devolve a senha de novo. No banco, só há o hash. A senha não aparece no log da aplicação nem no histórico.
- **CA-20** (salvando e falha) Dado o painel preenchido, Quando a Marcela clica em "Salvar usuário" duas vezes seguidas, Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Isolamento**
- **CA-21** Dado as empresas A e B, criadas no teste, cada uma com um admin da empresa e usuários próprios, Quando o admin de B lista os usuários pela API, Então só vêm os de B. Quando a aplicação, no contexto de B, lê os vínculos por repositório e por query nativa, Então só vê os de B.

**Auditoria e registro de decisões**
- **CA-22** (histórico) Dado o cadastro do CA-12, Quando se consulta o histórico da Irmãos Lessa, da Expresso Vale Sereno e da Viação Ipê Dourado pela API da 003, Então cada uma tem uma entrada "cadastrou o usuário" com Equipe Movia como autor, a indicação "admin do sistema", "Bruna Quintela", o e-mail e o perfil daquela empresa. As outras 4 empresas não ganham entrada. Dado o CA-15, Então a entrada da Expresso Vale Sereno é "deu acesso a um usuário que já tinha conta". Nenhuma entrada contém a senha.
- **CA-23** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então há uma ADR para o caminho privilegiado de criação de conta e de lista de usuários (RN-18), mostrando como ele respeita a ADR-016.

**Não se aplica nesta demanda:** sem conexão no app do motorista; formatos de data, moeda e placa (a lista não tem data).

## Dados de teste
- **Seed local** (002, 006 e 007):

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | admin da empresa, IML | CA-1, CA-3, CA-4, CA-7 a CA-11, CA-16, CA-20 |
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
- **Admin da empresa que é admin em várias empresas** cadastrando nas várias de uma vez (P-3).
- **Mudar o e-mail** de uma conta.
- **Foto do usuário**, exportar a lista e versão de celular.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) O design do sistema não tem a tela de usuários. Esta demanda segue a lista de ônibus e o painel "Novo ônibus". Quer desenhar a tela no editor de design antes do desenvolvimento, ou seguimos com os padrões e ajustamos depois? — quem responde: Isabela
- [ ] **P-2** (bloqueante? não) Sem e-mail no Movia ainda, propus o mínimo: o sistema cria uma senha provisória, mostra uma vez para o administrador passar à pessoa, e a pessoa cria a própria senha no primeiro acesso (009). O convite por e-mail fica para quando houver envio de e-mail (Resumo diário, 020). De acordo? — quem responde: Isabela
- [ ] **P-3** (bloqueante? não) Uma pessoa que é admin da empresa em duas empresas (ex.: um grupo com duas empresas) deve poder cadastrar um usuário nas duas de uma vez? Até a resposta, o admin da empresa só cadastra na empresa em que está. — quem responde: Isabela
- [ ] **P-4** (bloqueante? não) Os perfis Motorista e Cliente ficam fora do cadastro até existirem os cadastros de Motoristas (013) e de Clientes (014), porque cada conta precisa estar ligada a um motorista ou a um cliente. De acordo? — quem responde: Isabela
- [ ] **P-5** (bloqueante? não) O diretor não vê Configurações. Ele deveria pelo menos ver quem tem acesso à empresa, sem poder mudar? — quem responde: Isabela

## Notas do analista
- **Tamanho estimado:** M (3 dias, no limite). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. busca de empresas no painel do admin do sistema (parte do CA-12): as 7 empresas cabem na tela;
  2. chip de filtro Perfil (parte do CA-4): fica só a busca;
  3. e-mail que já tem conta (RN-14, CA-15, CA-17 e CA-18): até lá, recusa com "Este e-mail já tem conta no Movia. Fale com o suporte Movia.".
- **Antes do uso real:** a 008 sozinha deixa a senha provisória valer para sempre como senha comum. A 009 precisa estar pronta antes de cadastrar pessoas reais. O bloqueio por tentativas de login (002, P-3) também.
- **Privacidade (RN-14):** quem digita um e-mail que já tem conta descobre que ele tem conta no Movia e vê o nome da conta na lista. Não descobre em que empresas. Considerei aceitável, porque o administrador já conhece a pessoa e o e-mail dela.
- **Mudança na 004:** Configurações deixa de aparecer para os perfis que não são administradores. O CA-3 da 004 (itens indisponíveis) precisa ser ajustado: Configurações sai da lista de itens indisponíveis.
- **Ligação:** a 009 acrescenta o selo "Aguardando primeiro acesso" e o menu "⋯" com "Gerar nova senha provisória"; a 010 acrescenta "Editar", "Desativar acesso", "Reativar acesso", a coluna Situação e o histórico.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/008-usuarios-lista-e-cadastro-em-varias-empresas`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/008-usuarios-lista-e-cadastro-em-varias-empresas.md`.
