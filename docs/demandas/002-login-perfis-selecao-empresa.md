---
id: 002
titulo: Entrar no Movia com e-mail e senha e acessar a empresa certa, com o perfil certo
status: em_revisao
prioridade: MVP
depende_de: [001]
telas: ["Movia Login 1a (Login)", "Movia Login 3a (Seleção de empresa)", "Movia Login 2a (Carregamento)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
criada_em: 2026-10-07
---

# 002 — Entrar no Movia com e-mail e senha e acessar a empresa certa, com o perfil certo

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 001 entrega o banco com isolamento por empresa, mas ninguém entra no sistema ainda. Esta é a primeira fatia de ponta a ponta: tela de login, identificação do usuário, escolha da empresa (só para quem tem acesso a mais de uma), definição do contexto de isolamento (RLS) da sessão e do perfil, e uma página inicial provisória. Todas as demandas seguintes dependem dela.

O design de referência é o projeto **"Movia Login"** (ADR-011), com três telas: **1a Login**, **3a Seleção de empresa** e **2a Carregamento**. A regra de quando a seleção aparece está na ADR-012. Os perfis estão no PROMPT-DESIGN §3.

## Objetivo
Um usuário entra com e-mail e senha; se tem acesso a uma empresa, cai direto nela; se tem acesso a mais de uma, escolhe a empresa num modal; em seguida vê a página inicial da empresa com o seu nome e perfil, e tudo o que fizer roda isolado naquela empresa.

## Histórias
- Como diretor da Irmãos Lessa, quero entrar com meu e-mail e senha e cair direto na minha empresa, para não ter passo a mais.
- Como membro da equipe Movia, quero escolher qual empresa acessar depois de entrar, para dar suporte a cada uma sem misturar dados.
- Como usuário, quero mensagens claras quando erro o e-mail ou a senha, para saber o que corrigir.
- Como dona do produto, quero que um perfil sem acesso à área de gestão veja uma mensagem de "sem permissão" com o nome de quem procurar, para não deixar ninguém perdido.

## Regras de negócio

**Identidade, vínculo e perfil**
- **RN-1** O usuário é identificado pelo **e-mail**, que é único no Movia, sem diferenciar maiúsculas de minúsculas e ignorando espaços nas pontas. _(fonte: design 1a; normalização: [HIPÓTESE])_
- **RN-2** Um usuário pode ter acesso a uma ou mais empresas. Cada acesso é um **vínculo** (usuário + empresa + perfil + ativo). O **perfil vale por empresa**: o mesmo usuário pode ter perfis diferentes em empresas diferentes. _(fonte: ADR-012; perfil por vínculo: [HIPÓTESE])_
- **RN-3** Perfis possíveis num vínculo: `diretor`, `administrativo`, `trafego`, `manutencao`, `motorista`, `cliente`. O passageiro não tem conta (usa link sem login). Rótulos na interface: Diretor, Administrativo, Tráfego, Manutenção, Motorista, Cliente. _(fonte: PROMPT-DESIGN §3; HANDOFF §5)_
- **RN-4** Nesta demanda, entram na área de gestão os perfis **diretor, administrativo, trafego e manutencao**. Os perfis **motorista** e **cliente** (app e portal da fase 2) autenticam, mas veem o estado "sem permissão" e não acessam nenhum recurso da gestão. _(fonte: PROMPT-DESIGN §3 e §12; HANDOFF §7 fase 2; bloqueio provisório: [HIPÓTESE])_
- **RN-5** O que cada perfil vê dentro da gestão (PROMPT-DESIGN §3) é aplicado **em cada demanda de funcionalidade**. Esta demanda entrega o mecanismo de autorização por perfil (no backend e nas rotas do front) e o estado "sem permissão". _(fonte: PROMPT-DESIGN §3 e §12)_
- **RN-6** A tabela de vínculos é tabela de negócio: tem `empresa_id` e RLS, conforme a RN-3 da 001. A identidade (nome, e-mail, hash da senha, ativo) é global, porque um usuário atravessa empresas. Ela não guarda dado de negócio e só é lida pelo caminho de autenticação. Essa exceção fica registrada numa ADR. _(fonte: PROMPT-DEV §6; exceção: decisão de modelagem desta demanda)_

**Entrada e escolha da empresa**
- **RN-7** E-mail inexistente, senha errada e usuário inativo recebem **a mesma resposta** ("E-mail ou senha incorretos…"), para não revelar quais e-mails existem. _(fonte: design 1a; mesma resposta para os três casos: boa prática de segurança)_
- **RN-8** A lista de empresas de um usuário traz só as empresas **ativas** em que ele tem **vínculo ativo**, com código e nome, em ordem alfabética pelo nome. Ela é obtida pelo caminho privilegiado da 001 (RN-7), filtrado pelo usuário autenticado: nunca lista todas as empresas. _(fonte: ADR-012; PROMPT-DEV §6; ordem: [HIPÓTESE])_
- **RN-9** Com **uma** empresa, o usuário entra direto nela, sem modal. Com **mais de uma**, o modal de seleção (3a) é obrigatório antes de qualquer outra tela. Com **nenhuma**, a entrada é recusada com a mensagem "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia." _(fonte: ADR-012; caso "nenhuma": [HIPÓTESE], texto proposto)_
- **RN-10** A empresa escolhida define o contexto de isolamento (RLS) de **todas** as requisições da sessão. O backend confere se o usuário tem vínculo ativo com a empresa pedida antes de aceitar a escolha. Depois disso, o id da empresa vem **só da sessão**: qualquer id de empresa enviado em parâmetro, corpo ou cabeçalho por outras rotas é ignorado. _(fonte: ADR-012; PROMPT-DEV §6)_
- **RN-11** Trocar de empresa sem sair não faz parte desta demanda: para mudar, o usuário sai e entra de novo. _(fonte: design não tem seletor de troca; corte de escopo)_

**Sessão e segurança**
- **RN-12** A senha é guardada só como hash, com algoritmo adaptativo próprio para senhas. Nunca em texto puro, nunca em log, nunca em resposta da API. _(fonte: PROMPT-DEV §7.6)_
- **RN-13** O mecanismo de sessão (cookie HttpOnly ou token) é proposto pelo dev e registrado numa ADR (PROMPT-DEV §7.6). Qualquer que seja a escolha, ele precisa garantir:
  - "Sair" encerra a sessão no servidor: a credencial antiga deixa de valer;
  - o identificador da sessão é renovado ao entrar e ao escolher a empresa;
  - proteção contra CSRF, se a credencial for enviada automaticamente pelo navegador;
  - CORS liberado só para a origem do front, configurada por variável de ambiente.

  _(fonte: PROMPT-DEV §7.6)_
- **RN-14** "Lembrar de mim":
  - **desmarcado:** a sessão termina ao fechar o navegador ou após **10 horas** sem uso (P-4, Isabela em 07/10/2026);
  - **marcado:** a sessão sobrevive ao fechamento do navegador por até **30 dias**.

  Os dois prazos são configuráveis por variável de ambiente. _(fonte: design 1a; prazos: [HIPÓTESE])_
- **RN-15** Sessão terminada (expirou ou foi encerrada): a próxima ação leva ao login com o aviso "Sua sessão terminou. Entre novamente." _(fonte: [HIPÓTESE], texto proposto)_
- **RN-16** Erros da API seguem o padrão `ProblemDetail`, com mensagens em pt-BR: 401 para não autenticado e 403 para sem permissão ou empresa sem vínculo. _(fonte: PROMPT-DEV §4)_

**Interface (design "Movia Login")**
- **RN-17** O design manda no visual (ADR-011). Os valores viram tokens CSS:
  - fonte **Poppins**;
  - vermelho da marca **#E11D2E** (hover **#C8152A**);
  - escuro **#1F2937**;
  - texto **#1A202B**;
  - cinza **#E5E7EB**;
  - branco **#FFFFFF**.

  Os demais valores (bordas, estados, sombras) saem do design. _(fonte: ADR-011; decisão da Isabela em 07/10/2026)_
- **RN-18** A biblioteca de componentes do Angular (Angular Material/CDK com tema próprio ou PrimeNG) é proposta pelo dev nesta demanda e registrada numa ADR. O critério é a fidelidade ao design e a tabela com filtros no padrão da tela Viagens. _(fonte: PROMPT-DEV §4)_
- **RN-19** Textos da tela 1a, exatamente assim:
  - "Bem-vindo(a) ao Movia";
  - "Entre na sua conta para continuar.";
  - rótulos "E-mail" e "Senha";
  - "Lembrar de mim";
  - "Esqueci minha senha";
  - botão "Entrar";
  - rodapé "© 2026 Movia. Todos os direitos reservados.", com o ano corrente;
  - no painel da foto: faixa "GESTÃO PARA TRANSPORTE DE PASSAGEIROS", título "Gestão inteligente para empresas em movimento." e linha "Frota · Viagens · Manutenção · Financeiro · Operação".

  _(fonte: design 1a; ADR-012)_
- **RN-20** Textos do modal 3a. O design diz "Selecione o cliente", mas no glossário do Movia **cliente** é a empresa que contrata o transporte (ex.: Ferrovale), não a empresa que usa o Movia. Para evitar confusão, os textos são:
  - título "Selecione a empresa";
  - subtítulo "Escolha a empresa que deseja acessar.";
  - busca "Buscar empresa por nome ou código";
  - lista vazia "Nenhuma empresa encontrada.";
  - botões "Sair" e "Acessar".

  _(fonte: design 3a, com textos ajustados pelo analista; pergunta P-1, não bloqueante)_
- **RN-21** A busca do modal filtra pelo nome ou pelo código enquanto o usuário digita, sem diferenciar maiúsculas, minúsculas e acentos ("ipe" encontra "Viação Ipê Dourado"; "vip" também). _(fonte: design 3a; ignorar acentos: [HIPÓTESE])_
- **RN-22** O modal não fecha por clique fora nem pela tecla Esc. Só sai dele por "Acessar", por duplo clique num item ou por "Sair", que encerra a sessão e volta ao login. _(fonte: design 3a; Esc e clique fora: [HIPÓTESE])_
- **RN-23** "Esqueci minha senha" não tem tela no design. Até ela existir, o link mostra, no lugar do alerta do formulário, a mensagem informativa "Para redefinir sua senha, fale com o responsável pela sua empresa ou com o suporte Movia." _(fonte: [HIPÓTESE], texto proposto; pergunta P-2)_
- **RN-24** Depois de entrar, a página **Início provisória** mostra:
  - no topo: logo Movia, código e nome da empresa, nome e perfil do usuário e o botão "Sair";
  - no corpo: só "Início", sem nenhum número nem dado inventado.

  Ela será substituída pela Home da demanda 013. _(fonte: PROMPT-DESIGN §6, topo com nome do usuário e perfil; HANDOFF §3 "rico, mas verdadeiro")_
- **RN-25** O estado "sem permissão" segue o design da biblioteca de estados do sistema e diz "Seu perfil não tem acesso a esta área. Fale com <nome do diretor da empresa>.". Se houver mais de um diretor, mostra o primeiro em ordem alfabética; se não houver nenhum, "Fale com o suporte Movia.". A tela tem o botão "Sair". _(fonte: PROMPT-DESIGN §12 "com o nome de quem procurar"; texto e regra de desempate: [HIPÓTESE])_
- **RN-26** Em telas estreitas (celular, 390 px), o painel da foto some e o formulário ocupa a largura, sem rolagem horizontal; o modal ocupa a largura com margem. _(fonte: [HIPÓTESE]; o design só tem 1920×1080; pergunta P-5)_
- **RN-27** Animações (ícone pulsando, barra de progresso, spinner) respeitam a preferência do sistema por movimento reduzido. Todo campo tem rótulo acessível, e mensagens de erro e alertas são anunciadas a leitores de tela. _(fonte: PROMPT-DESIGN §4, acessibilidade; [HIPÓTESE] para o detalhe)_

## Critérios de aceite

**Login (1a): layout e estados**
- **CA-1** Dado a tela de login aberta em 1920×1080, Quando ela é comparada lado a lado com o design 1a, Então:
  - a grade é 55/45, com a foto do ônibus com degradês escuros, o logo branco no topo, a faixa com traço vermelho, o título em 64 px e a linha de módulos com pontos vermelhos;
  - o formulário tem 440 px de largura;
  - todos os textos da RN-19 aparecem exatamente como escritos;
  - fonte e cores vêm dos tokens da RN-17.

  _(verificação manual com checklist; tokens conferidos no código)_
- **CA-2** (foco) Dado o campo E-mail ou Senha, Quando ele recebe foco, Então a borda fica vermelha #E11D2E com halo de 4 px a 12% de opacidade.
- **CA-3** (validação) Dado o formulário vazio, Quando o usuário clica em "Entrar", Então aparecem "Informe seu e-mail." sob o E-mail e "Informe sua senha." sob a Senha, e nenhuma requisição é enviada. Dado o e-mail "diretor.lessa@" e a senha preenchida, Quando clica em "Entrar", Então aparece "Informe um e-mail válido.". Em ambos os casos, Quando o usuário corrige o campo, Então a mensagem daquele campo some sem precisar enviar de novo.
- **CA-4** (mostrar/ocultar) Dado a senha digitada, Quando o usuário aciona o controle de mostrar, Então a senha fica visível e o controle passa a "ocultar". O controle tem rótulo acessível ("Mostrar senha" / "Ocultar senha").
- **CA-5** (carregando) Dado e-mail e senha válidos no formato, Quando o usuário clica em "Entrar", Então, até a resposta chegar, o botão mostra "Entrando…" com spinner, os campos e o botão ficam bloqueados, e um segundo clique ou Enter não gera outra requisição.
- **CA-6** (senha incorreta) Dado o e-mail `diretor.lessa@exemplo.com.br` com senha errada, Quando o usuário clica em "Entrar", Então aparece no topo do formulário o alerta "E-mail ou senha incorretos. Verifique seus dados e tente novamente.", a borda da Senha fica vermelha, o e-mail digitado é mantido e a API responde 401 em `ProblemDetail` pt-BR.
- **CA-7** (sem revelar e-mail) Dado o e-mail `naoexiste@exemplo.com.br`, ou um usuário inativo com a senha certa, Quando o usuário tenta entrar, Então a mensagem, o código HTTP e o corpo da resposta são os mesmos do CA-6.
- **CA-8** (erro de servidor ou sem conexão) Dado que o backend está fora do ar ou a rede caiu, Quando o usuário clica em "Entrar", Então aparece no topo o alerta "Não foi possível entrar agora. Verifique sua conexão e tente novamente.", os campos são liberados e o que foi digitado é mantido.
- **CA-9** (e-mail normalizado) Dado o usuário `diretor.lessa@exemplo.com.br`, Quando ele digita " Diretor.Lessa@Exemplo.com.br " com a senha certa, Então entra normalmente.
- **CA-10** (esqueci minha senha) Dado a tela de login, Quando o usuário clica em "Esqueci minha senha", Então aparece a mensagem informativa da RN-23 e nenhuma requisição é enviada.
- **CA-11** (celular) Dado a tela de login em 390 px de largura, Quando ela é aberta, Então o painel da foto não aparece, o formulário cabe na largura sem rolagem horizontal e todos os textos têm pelo menos 14 px.

**Entrada direta (uma empresa)**
- **CA-12** Dado o diretor `diretor.lessa@exemplo.com.br`, com vínculo só com a Irmãos Lessa, Quando ele entra com a senha certa, Então **não** vê o modal: vê a tela de carregamento (2a) com "Carregando Irmãos Lessa…" e, em seguida, a página Início com "IML · Irmãos Lessa", "Sr. Lessa" e "Diretor".
- **CA-13** Dado um usuário cujo único vínculo está inativo, ou cuja única empresa está inativa, Quando ele entra com a senha certa, Então vê o alerta "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia." e continua na tela de login, sem sessão aberta.

**Seleção de empresa (3a)**
- **CA-14** Dado o usuário `equipe.movia@exemplo.com.br`, com vínculo com as 7 empresas, Quando ele entra, Então vê o modal de 560 px sobre a tela de login desfocada, com:
  - ícone, título, subtítulo e busca da RN-20;
  - as 7 empresas em ordem alfabética, cada uma com selo do código de 3 letras, nome e botão de rádio;
  - o botão "Acessar" desabilitado.
- **CA-15** Dado o modal aberto, Quando o usuário digita "ipe" na busca, Então só "VIP · Viação Ipê Dourado" fica na lista. Quando digita "cnv", Então só "CNV · Caminhos do Norte Viagens" aparece. Quando digita "xyz", Então aparece "Nenhuma empresa encontrada.".
- **CA-16** Dado o modal aberto, Quando o usuário marca "Expresso Vale Sereno", Então "Acessar" é habilitado. Quando clica em "Acessar", Então vê "Carregando Expresso Vale Sereno…" e, em seguida, a página Início com "EVS · Expresso Vale Sereno".
- **CA-17** Dado o modal aberto, Quando o usuário dá duplo clique em "Irmãos Lessa", Então entra direto na Irmãos Lessa, sem precisar clicar em "Acessar".
- **CA-18** Dado o modal aberto, Quando o usuário clica em "Sair", Então a sessão é encerrada no servidor e ele volta ao login com os campos vazios. Quando aperta Esc ou clica fora do modal, Então o modal continua aberto.
- **CA-19** (teclado) Dado o modal aberto, Quando o usuário usa só o teclado (Tab, setas, Espaço e Enter), Então consegue buscar, escolher uma empresa e acessar. O foco não sai do modal enquanto ele está aberto.

**Carregamento (2a)**
- **CA-20** Dado a empresa escolhida (ou a única), Quando os dados iniciais da sessão estão carregando, Então aparece a tela de espera branca translúcida com ícone pulsando, barra de progresso vermelha e "Carregando <nome da empresa>…", sem atraso artificial.
- **CA-21** (erro) Dado que a carga dos dados iniciais falha, Quando a tela de carregamento recebe o erro, Então mostra "Não foi possível carregar <nome da empresa>." com os botões "Tentar de novo" e "Sair". "Tentar de novo" repete a carga; "Sair" encerra a sessão.

**Sessão**
- **CA-22** Dado um usuário na página Início, Quando ele clica em "Sair" e depois tenta reutilizar a credencial antiga (cookie ou token) numa chamada à API, Então recebe 401.
- **CA-23** Dado um usuário que entrou **sem** marcar "Lembrar de mim", Quando se inspeciona a credencial de sessão, Então ela não é persistente e expira após o tempo de inatividade configurado (padrão 10 h). Dado que entrou **com** "Lembrar de mim", Então ela é persistente, com validade configurada (padrão 30 dias). _(teste automatizado com tempos reduzidos por configuração)_
- **CA-24** Dado uma sessão expirada, Quando o usuário faz qualquer ação na página Início, Então vai para o login com o aviso "Sua sessão terminou. Entre novamente.".
- **CA-25** Dado um usuário já autenticado e com empresa escolhida, Quando ele abre o endereço do login, Então é levado à página Início. Dado um visitante não autenticado, Quando abre o endereço da página Início, Então é levado ao login; e uma chamada à API sem sessão recebe 401 em `ProblemDetail` pt-BR.
- **CA-26** Dado o mecanismo escolhido na ADR (RN-13), Quando os testes de segurança rodam, Então provam que:
  - o identificador de sessão muda ao entrar e ao escolher a empresa;
  - uma requisição que altera estado sem a proteção contra CSRF é recusada, se a credencial for enviada automaticamente pelo navegador;
  - uma origem diferente da configurada é recusada pelo CORS.
- **CA-27** Dado o banco depois do seed, Quando se consultam as credenciais, Então nenhuma senha está em texto puro. E nos logs de uma tentativa de login (certa ou errada) não aparece a senha.

**Isolamento**
- **CA-28** Dado as empresas A e B (criadas no teste) e um usuário com vínculo só com B, Quando ele tenta escolher a empresa A pela API, Então recebe 403 "Você não tem acesso a esta empresa." e a sessão continua sem empresa (ou na empresa anterior).
- **CA-29** Dado um usuário autenticado em B, Quando ele chama qualquer rota enviando o id da empresa A em parâmetro, corpo ou cabeçalho, Então o id enviado é ignorado e a resposta só contém dados de B.
- **CA-30** Dado vínculos em A e em B, Quando a aplicação, no contexto de B, lista os vínculos por repositório e por query nativa, Então só vê os de B. A tabela de vínculos passa no teste de catálogo da 001 (CA-5) e entra no teste A/B.
- **CA-31** Dado o usuário com vínculo só com B, Quando a lista de empresas dele é pedida, Então vem só B; as demais empresas, inclusive as ativas, não aparecem.

**Permissões por perfil**
- **CA-32** Dado os usuários do seed com perfil diretor, administrativo, tráfego e manutenção da Irmãos Lessa, Quando cada um entra, Então chega à página Início com o próprio nome e o rótulo do perfil (Diretor, Administrativo, Tráfego, Manutenção).
- **CA-33** Dado `renata.duarte@exemplo.com.br`, perfil cliente na Irmãos Lessa, Quando ela entra, Então vê o estado "sem permissão" com "Seu perfil não tem acesso a esta área. Fale com Sr. Lessa." e o botão "Sair". E as rotas de gestão da API respondem 403 para ela. _(o perfil motorista segue a mesma regra e é coberto por teste automatizado com um usuário criado no teste)_
- **CA-34** Dado uma empresa de teste sem nenhum usuário com perfil diretor, Quando um usuário com perfil cliente dessa empresa entra, Então a mensagem termina com "Fale com o suporte Movia.".

**Registro de decisões e testes de ponta a ponta**
- **CA-35** Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então há ADRs novas para: o mecanismo de sessão (RN-13), a biblioteca de componentes (RN-18) e a exceção da identidade global sem RLS (RN-6).
- **CA-36** Dado o CI, Quando ele roda, Então executa os testes de ponta a ponta (Playwright) de dois fluxos: (a) diretor entra direto na Irmãos Lessa; (b) equipe Movia busca, escolhe a Expresso Vale Sereno e chega à página Início.

## Dados de teste
- **Seed local** (só no ambiente local, como na 001). As pessoas da Irmãos Lessa vêm de `docs/design/dados-ficticios.json` (`usuarios`), com os e-mails trocados para o domínio `exemplo.com.br` (ADR-012). O JSON ainda usa `@lessa.exemplo`; não é preciso alterar o JSON nesta demanda. A senha de todos os usuários do seed vem de uma variável de ambiente, nunca do código.

| Usuário (JSON) | Nome | E-mail no seed | Empresa(s) | Perfil | Usado em |
|---|---|---|---|---|---|
| `usr_dir` | Sr. Lessa | diretor.lessa@exemplo.com.br | IML | diretor | CA-6, CA-9, CA-12, CA-32, CA-33 (nome a procurar), CA-36a |
| `usr_adm` | Patrícia Moura | patricia.moura@exemplo.com.br | IML | administrativo | CA-32 |
| `usr_tra` | Júlio Ramos | julio.ramos@exemplo.com.br | IML | trafego | CA-32 |
| `usr_man` | Edson Pires | edson.pires@exemplo.com.br | IML | manutencao | CA-32 |
| `usr_cli` | Renata Duarte | renata.duarte@exemplo.com.br | IML | cliente | CA-33 |
| (novo) | Equipe Movia | equipe.movia@exemplo.com.br | as 7 empresas | administrador em cada uma (P-6) | CA-14 a CA-19, CA-36b |

- **Empresas:** as 7 do seed da 001 (IML, VIP, EVS, RQT, FPC, TLG, CNV). Busca "ipe" → VIP; "cnv" → CNV; "xyz" → vazio (CA-15).
- **Testes automatizados** (CA-7, CA-13, CA-28 a CA-31, CA-34 e o perfil motorista do CA-33): empresas A e B, usuários inativos, vínculos inativos e usuários com perfil motorista são criados pelo próprio teste, sem depender do seed.
- `naoexiste@exemplo.com.br`: e-mail sem cadastro (CA-7).

## Fora do escopo
- Fluxo de "Esqueci minha senha" (tela, e-mail de redefinição, token): só a mensagem provisória da RN-23.
- Bloqueio de conta, limite de tentativas, captcha e a mensagem de conta bloqueada (o design não tem essas telas).
- Cadastro, convite, edição e desativação de usuários e vínculos ("Configurações > Usuários e perfis", ADR-009).
- Troca de empresa sem sair (RN-11) e lembrar a última empresa escolhida.
- Autenticação de dois fatores, login social e SSO.
- Registro de entradas, saídas e tentativas na auditoria (demanda 003).
- Menu lateral, busca global, sino e a Home real (demanda 013). A página Início é provisória.
- App do motorista e portal do cliente (fase 2).
- Telas e regras de cada perfil dentro dos módulos (cada demanda de funcionalidade aplica as suas).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) O design do modal diz "Selecione o cliente" e "Nenhum cliente encontrado.". Como "cliente" no Movia é quem contrata o transporte (ex.: Ferrovale), propus "Selecione a empresa", "Buscar empresa por nome ou código" e "Nenhuma empresa encontrada." Ajustamos o design para esses textos? — quem responde: Isabela. **Resposta (07/10):** sim, "Selecione a empresa".
- [x] **P-2** (bloqueante? não) "Esqueci minha senha": até existir a tela, o link mostra "Para redefinir sua senha, fale com o responsável pela sua empresa ou com o suporte Movia." Podemos seguir assim e abrir uma demanda própria (tela + e-mail de redefinição) depois? — quem responde: Isabela. **Seguiu com a proposta** (sem objeção em 07/10).
- [x] **P-3** (bloqueante? não) Bloqueio por tentativas erradas e mensagem de conta bloqueada não têm design. Proponho uma demanda própria, obrigatória **antes do uso real** pela Irmãos Lessa. De acordo? — quem responde: Isabela. **Seguiu com a proposta** (sem objeção em 07/10); a demanda ainda precisa ser aberta.
- [x] **P-4** (bloqueante? não) "Lembrar de mim": os prazos de 8 horas sem uso (desmarcado) e 30 dias (marcado) estão bons? — quem responde: Isabela. **Resposta (07/10):** 10 horas sem uso; 30 dias mantido.
- [x] **P-5** (bloqueante? não) O design do login só tem a versão 1920×1080. Propus esconder a foto no celular (RN-26). Haverá versão de celular no design? — quem responde: Isabela. **Seguiu com a proposta** (sem objeção em 07/10).
- [x] **P-6** (bloqueante? não) A equipe Movia entra nas empresas com perfil "diretor" (vê tudo). Prefere um perfil próprio de suporte, por exemplo só leitura? — quem responde: Isabela. **Resposta (07/10):** perfil Administrador, com todos os acessos; a regra será revista.
- [x] **P-7** (bloqueante? não) A foto do ônibus do design 1a pode ser usada no produto (origem e licença)? Se não, entra uma imagem provisória com os mesmos degradês. — quem responde: Isabela. **Resposta (07/10):** pode usar nesta fase de teste.
- [x] **P-8** (bloqueante? não) Os textos propostos para erro de conexão (CA-8), sessão terminada (RN-15), conta sem empresa (RN-9), falha no carregamento (CA-21) e sem permissão (RN-25) não estão no design. Podem ficar assim? — quem responde: Isabela. **Seguiu com a proposta** (sem objeção em 07/10).

## Notas do analista
- **Tamanho estimado:** M, no limite de 3 dias (backend de autenticação e vínculos, três telas, página Início provisória e e2e). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. layout de celular (RN-26, CA-11);
  2. "Lembrar de mim" com sessão persistente (a caixa fica, mas a sessão sempre expira ao fechar o navegador);
  3. teclado completo no modal (CA-19), mantendo pelo menos Tab e Enter.
- **Risco de segurança:** sem a demanda da P-3 (bloqueio por tentativas), o login não deve ser exposto na internet com dados reais.
- **Ligação com outras demandas:** usa o caminho privilegiado e o contexto por transação da 001. A 003 registra entradas, saídas e escolhas de empresa na auditoria. A 013 (Home) substitui a página Início provisória. A gestão de usuários (Configurações) ainda não tem número: até lá, os usuários vêm só do seed local.
- **Referência e imagens:** o arquivo de referência é `Movia Login.dc.html`, do projeto "Movia Login" no editor de design (ver ADR-011). O logo Movia (versões branca e colorida, `assets/movia-*.png`), o ícone do modal e a foto saem desse projeto.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (módulo `empresas`):**
  - `V2__usuarios_e_vinculos`: `usuario` global fechada para a aplicação (ADR-016), `vinculo` com RLS e as funções `credencial_por_email`, `empresas_do_usuario` e `contato_da_empresa`;
  - `V3__sessoes`: tabelas do Spring Session;
  - seed local `R__usuarios_ficticios`, com a senha de `MOVIA_SEED_SENHA` gravada como bcrypt pelo `pgcrypto`.
- **Backend:**
  - Spring Security com sessão no servidor e cookie HttpOnly (ADR-017);
  - `POST /api/sessao/entrar`, `POST /api/sessao/empresa`, `GET /api/sessao`, `POST /api/sessao/sair` e `GET /api/inicio`;
  - um filtro liga a empresa da sessão ao `EmpresaContexto` de cada requisição;
  - erros em `ProblemDetail` pt-BR.
- **Frontend:**
  - rotas `/entrar` e `/inicio`, com lazy loading;
  - `SessaoService` com signals e Reactive Forms tipados;
  - Angular CDK para o foco no modal (ADR-018);
  - tokens CSS em `styles.scss` e Poppins local (`@fontsource`);
  - proxy `/api` para a porta 8090.
- **Riscos tratados:**
  - tempo de resposta igual para e-mail inexistente e senha errada (hash de comparação);
  - o "Lembrar de mim" se mantém quando o id da sessão muda ao escolher a empresa;
  - a coluna `principal_name` guarda só o id do usuário.

## Notas do dev
Branch: `demanda/002-login-perfis-selecao-empresa`.

**CA → teste**

| CA | Cobertura |
|---|---|
| CA-1 | `entrar.spec` (textos da RN-19) e tokens em `styles.scss`. Visual comparado por captura em 1920×1080 com o design 1a |
| CA-2 | Estilo de foco do design (`entrar.scss`); conferido na captura, sem teste automático |
| CA-3, CA-4, CA-5, CA-8, CA-10 | `entrar.spec` |
| CA-6 | `SessaoApiTest.ca6` + `entrar.spec` |
| CA-7, CA-9 | `SessaoApiTest` |
| CA-11 | e2e `CA-11` (390 px: sem foto, sem rolagem lateral, fonte ≥ 14 px) |
| CA-12 | `SessaoApiTest.ca12` + `entrar.spec` + e2e `CA-36a` |
| CA-13 | `SessaoApiTest.ca13` + `entrar.spec` |
| CA-14 | `SessaoApiTest.ca14_ca31` + `selecao-de-empresa.spec` + e2e `CA-36b` |
| CA-15, CA-17 | `selecao-de-empresa.spec` |
| CA-16 | `SessaoApiTest.ca16` + `selecao-de-empresa.spec` + e2e `CA-36b` |
| CA-18 | `selecao-de-empresa.spec` (Esc) + `entrar.spec` ("Sair" limpa os campos) |
| CA-19 | `selecao-de-empresa.spec` (Enter). Rádios nativos dão setas e Espaço; o foco fica preso pelo `cdkTrapFocus` |
| CA-20, CA-21 | `entrar.spec` |
| CA-22, CA-25, CA-26, CA-27, CA-28, CA-29, CA-33, CA-34 | `SessaoApiTest` (e `inicio.spec` para CA-33 e CA-34) |
| CA-23 | `PrazosDaSessaoTest` (prazos reduzidos por configuração) |
| CA-24 | `sessao-expirada.spec` + `entrar.spec` |
| CA-30 | `VinculoIsolamentoTest` + `CatalogoRlsTest` (o vínculo entrou no catálogo) |
| CA-31 | `SessaoApiTest.ca14_ca31` |
| CA-32 | `inicio.spec` + `SessaoApiTest` (rótulos Diretor e Administrador) |
| CA-35 | ADR-016, ADR-017 e ADR-018 |
| CA-36 | `frontend/e2e/entrar.spec.ts` e job "Ponta a ponta" no CI |

**Como testar manualmente**
1. `docker compose up -d`. Se o banco já existia antes desta demanda, rode uma vez `docker compose exec postgres psql -U postgres -d movia -c "create extension if not exists pgcrypto"` (o script de inicialização só roda em banco novo).
2. `cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=local`.
3. `cd frontend && npm start` e abrir `http://localhost:4200`.
4. Entrar com `diretor.lessa@exemplo.com.br` (direto na Irmãos Lessa), `equipe.movia@exemplo.com.br` (modal com 7 empresas) ou `renata.duarte@exemplo.com.br` (sem permissão). A senha é o valor de `MOVIA_SEED_SENHA` no `.env`.
5. Ponta a ponta: com o backend no ar, `cd frontend && MOVIA_SEED_SENHA=<senha> npm run e2e`.

**Decisões**
- Sessão em cookie HttpOnly com Spring Session JDBC (ADR-017), Angular CDK com componentes próprios (ADR-018) e identidade global sem RLS (ADR-016).
- "Lembrar de mim" vem marcado, como no design.
- A equipe Movia tem o perfil `administrador`, que entra na gestão (P-6).
- `/api/inicio` lê a empresa pelo RLS. Ele prova, de ponta a ponta, que cada requisição roda na empresa da sessão.
- Na tela Início, ao voltar para a aba, a sessão é conferida. Se tiver terminado, o usuário vai para o login com o aviso.
- O ícone do modal foi recortado do logo, porque a versão separada do design não pôde ser baixada.

**Débitos e avisos**
- **Foto do ônibus:** o arquivo do design passa do limite de leitura do conector de design (256 KB) e veio cortado. O painel usa o fundo escuro com os degradês do design. Para pôr a foto, basta salvar `frontend/public/imagens/onibus-login.jpg` e definir `--mv-foto-login: url('/imagens/onibus-login.jpg')` em `styles.scss`.
- **Bloqueio por tentativas (P-3):** ainda não existe. O login não deve ser exposto na internet com dados reais antes dessa demanda.
- **Playwright local:** a rede da máquina de desenvolvimento bloqueia o download do Chromium, então os testes locais usam o Chrome instalado (`channel: 'chrome'`). O CI baixa o Chromium normalmente.
- **Orçamento de CSS por componente:** subiu de 4 kB para 8 kB, porque o login tem 5,8 kB para seguir o design.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/002-login-perfis-selecao-empresa.md`.
