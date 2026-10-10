---
id: 009
titulo: Criar a própria senha no primeiro acesso e receber uma nova senha provisória quando esquecer
status: em_revisao
prioridade: MVP
depende_de: [008]
telas: ["Movia Login 1a (Login), adaptada para \"Crie sua senha\" (sem design próprio)", "Cadastros › Usuários (008), menu ⋯ e modais"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 009 — Criar a própria senha no primeiro acesso e receber uma nova senha provisória quando esquecer

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 008 cadastra a pessoa com uma **senha provisória**, que o administrador vê uma vez e passa adiante (por WhatsApp, por exemplo). Sem esta demanda, essa senha vale para sempre como senha comum: quem a viu no caminho continua podendo entrar.

Além disso, o link "Esqueci minha senha" do login diz "fale com o responsável pela sua empresa ou com o suporte Movia" (002, RN-23), mas o responsável não tem como ajudar.

Esta é a segunda de três demandas de usuários (ver 008, "Contexto"). Não há design para a tela de criar senha: ela usa o layout do login (1a), do projeto "Movia Login".

## Objetivo
Quem entra com uma senha provisória cria a própria senha antes de usar o sistema, e o administrador gera uma nova senha provisória para quem esqueceu a sua, sem e-mail.

## Histórias
- Como pessoa recém-cadastrada, quero criar uma senha só minha no primeiro acesso, para ninguém mais saber a minha senha.
- Como admin da empresa, quero gerar uma nova senha provisória para um funcionário que esqueceu a dele, para ele voltar a trabalhar sem chamar o suporte.
- Como admin da empresa, quero ver quem ainda não fez o primeiro acesso, para cobrar a pessoa.

## Regras de negócio

**Primeiro acesso**
- **RN-1** **Quando aparece:** depois de e-mail e senha corretos, se a senha da conta é **provisória** (008, RN-15), aparece a tela "Crie sua senha", **antes** da seleção de empresa ou da entrada direta (002, RN-9). _(fonte: 008 RN-15; [HIPÓTESE] para a posição no fluxo)_
- **RN-2** **Tela "Crie sua senha"**, no layout da tela 1a da 002 (painel da foto e formulário de 440 px):
  - título "Crie sua senha";
  - texto "Você entrou com uma senha provisória. Para continuar, crie uma senha só sua.";
  - campos "Nova senha" e "Repita a nova senha", cada um com o controle de mostrar e ocultar da 002 (CA-4);
  - abaixo dos campos, a regra "Pelo menos 8 caracteres, com letras e números.";
  - botão "Salvar e entrar";
  - link "Sair", que encerra a sessão e volta ao login.

  Em telas estreitas (390 px), segue a regra da 002 (RN-26). _(fonte: design 1a; textos: [HIPÓTESE])_
- **RN-3** **Regras da nova senha:**

  | Caso | Mensagem |
  |---|---|
  | Vazia | "Informe a nova senha" |
  | Menos de 8 caracteres, ou sem letra, ou sem número | "Use pelo menos 8 caracteres, com letras e números." |
  | Mais de 128 caracteres | "Use no máximo 128 caracteres." |
  | Igual à provisória | "A nova senha precisa ser diferente da provisória." |
  | Repetição diferente | "As senhas não são iguais." |

  A API valida tudo de novo e recusa com 422 em `ProblemDetail` pt-BR. _(fonte: [HIPÓTESE], regra mínima; não há exigência legal conhecida; pergunta P-2)_
- **RN-4** **Sessão restrita:** enquanto a senha não é trocada, a sessão só pode trocar a senha e sair. Qualquer outra rota recebe 403 em `ProblemDetail` com "Crie sua senha para continuar.", e a sessão não tem empresa. _(fonte: [HIPÓTESE], por segurança)_
- **RN-5** **Ao salvar:**
  - a senha nova é guardada só como hash (002, RN-12), e a marca de provisória sai;
  - o identificador da sessão é renovado (002, RN-13), e o "Lembrar de mim" escolhido no login vale;
  - o fluxo segue como na 002: uma empresa, entra direto; várias, modal de seleção;
  - enquanto espera, o botão mostra "Salvando…"; com falha ou sem conexão, "Não foi possível salvar agora. Verifique sua conexão e tente de novo.", com os campos mantidos.

  _(fonte: 002 RN-9, RN-12 e RN-13; textos de falha: padrão da 006)_
- **RN-6** **Selo na lista (008):** enquanto a senha da pessoa é provisória, a linha dela mostra, ao lado do nome, o selo "Aguardando primeiro acesso". _(fonte: [HIPÓTESE])_

**Nova senha provisória**
- **RN-7** **Menu "⋯"** em cada linha da lista (008), para o administrador, com o item **"Gerar nova senha provisória"**. Não aparece na linha da própria pessoa logada. _(fonte: padrão do menu "⋯" da 006; [HIPÓTESE])_
- **RN-8** **Conta de mais de uma empresa:** o admin da empresa só gera nova senha para quem **não tem vínculo ativo em outra empresa**. Para quem tem, o item aparece **desabilitado**, com a dica "Peça a nova senha desta pessoa ao suporte Movia.", e a API responde 403 com o mesmo texto. A dica e a resposta **não dizem o motivo** nem citam outra empresa, e a lista não traz nenhum campo que diga que a pessoa acessa outra empresa, só se o item está liberado (008, RN-2). O admin do sistema gera para qualquer pessoa. _(fonte: [HIPÓTESE], por segurança: o admin de uma empresa não pode tomar a conta que alguém usa em outra empresa; texto sem o motivo: resposta da Isabela à P-3 da 007, "não poderei saber se ele tem acesso a mais clientes"; a dedução que ainda é possível está na pergunta P-7 da 008; dica no item desabilitado: padrão da 004, RN-2)_
- **RN-9** **Confirmação:** modal "Gerar nova senha provisória para Edson Pires?", com o texto "A senha atual deixa de valer agora, e a pessoa sai do Movia em todos os aparelhos. No próximo acesso, ela cria uma senha nova.", e os botões "Gerar senha" (grafite) e "Cancelar". _(fonte: PROMPT-DESIGN §12, confirmação com o resumo do impacto; textos: [HIPÓTESE])_
- **RN-10** **Ao confirmar:**
  - a senha anterior deixa de valer na hora;
  - **todas as sessões abertas** da pessoa, em qualquer empresa, são encerradas; a próxima ação dela leva ao login com "Sua sessão terminou. Entre novamente." (002, RN-15);
  - a senha nova é provisória (RN-1);
  - abre o modal "Nova senha provisória", igual ao da 008 (RN-16), com o nome, a senha, "Copiar", o mesmo aviso de que ela não aparece de novo e "Fechar";
  - a linha ganha o selo "Aguardando primeiro acesso".

  _(fonte: 008 RN-15 e RN-16; ADR-017, "Sair" e expirar valem no servidor na hora)_
- **RN-11** **"Esqueci minha senha"** continua com a mensagem da 002 (RN-23), que agora é verdadeira: o responsável pela empresa consegue gerar uma nova senha. _(fonte: 002 RN-23)_

**Auditoria**
- **RN-12** **Histórico (003):**
  - **troca no primeiro acesso:** entrada "criou a própria senha" no histórico de cada empresa em que a pessoa tem vínculo ativo, com a pessoa como autor;
  - **nova senha provisória:** entrada "gerou nova senha provisória" no histórico da empresa da sessão, com o administrador como autor. Quando é um admin do sistema, a entrada guarda a indicação "admin do sistema" (007, RN-12), que nenhuma tela mostra: as telas mostram o autor só pelo nome (007, RN-13).

  Nenhuma das duas guarda a senha, nem como campo sensível. A senha também nunca vai para o log. _(fonte: 003 RN-2, RN-7 e RN-8; 007 RN-12 e RN-13; [HIPÓTESE] para as empresas que recebem o registro)_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 11:00** (fuso `America/Sao_Paulo`). Dados: seed local depois da 008. "Rafael Toledo" é uma pessoa cadastrada pelo teste, como no CA-8 da 008, com perfil Tráfego na Irmãos Lessa.

**Primeiro acesso**
- **CA-1** (aparece) Dado o Rafael com a senha provisória, Quando entra, Então vê "Crie sua senha", e não a página Início. Quando chama a rota de lista de ônibus da API, Então recebe 403 "Crie sua senha para continuar.".
- **CA-2** (regras) Dado a tela "Crie sua senha", Quando o Rafael tenta salvar com cada valor abaixo, Então vê a mensagem da RN-3, e nada é enviado:

  | Nova senha | Repetição | Mensagem |
  |---|---|---|
  | (vazia) | (vazia) | "Informe a nova senha" |
  | "abc123" | "abc123" | "Use pelo menos 8 caracteres, com letras e números." |
  | "abcdefgh" | "abcdefgh" | "Use pelo menos 8 caracteres, com letras e números." |
  | "frota2026" | "frota2025" | "As senhas não são iguais." |

  Dado uma chamada direta à API com a própria senha provisória como nova, Então recebe 422 "A nova senha precisa ser diferente da provisória.".
- **CA-3** (sucesso) Dado a tela "Crie sua senha", Quando o Rafael salva "frota2026" nos dois campos, Então entra direto na Irmãos Lessa, com o topo "Rafael Toledo" e "Tráfego". Quando sai e entra de novo com "frota2026", Então não vê mais a tela. Quando tenta entrar com a senha provisória, Então recebe "E-mail ou senha incorretos. Verifique seus dados e tente novamente." (002, CA-6).
- **CA-4** (várias empresas) Dado a Bruna Quintela, cadastrada pelo teste em três empresas (008, CA-12), Quando cria a senha, Então vê o modal de seleção com as três empresas.
- **CA-5** (sair) Dado a tela "Crie sua senha", Quando o Rafael clica em "Sair", Então volta ao login, e uma chamada à API com a credencial antiga recebe 401.
- **CA-6** (falha) Dado a tela "Crie sua senha" preenchida, Quando a rede cai ao salvar, Então os campos continuam preenchidos e aparece "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".
- **CA-7** (celular) Dado a tela "Crie sua senha" em 390 px de largura, Quando ela é aberta, Então o painel da foto não aparece e não há rolagem horizontal.
- **CA-8** (selo) Dado a Marcela na lista, Quando o Rafael ainda não criou a senha, Então a linha dele mostra "Aguardando primeiro acesso". Depois do CA-3, Então o selo some.

**Nova senha provisória**
- **CA-9** (gerar) Dado a Marcela e o Edson Pires com uma sessão aberta, Quando a Marcela abre o "⋯" da linha do Edson, clica em "Gerar nova senha provisória" e confirma, Então:
  - abre o modal "Nova senha provisória" com uma senha de 12 caracteres;
  - a linha do Edson mostra "Aguardando primeiro acesso";
  - a próxima ação do Edson na sessão aberta leva ao login com "Sua sessão terminou. Entre novamente.";
  - a senha antiga do Edson não entra mais, e a nova leva à tela "Crie sua senha".
- **CA-10** (cancelar) Dado o modal de confirmação aberto, Quando a Marcela clica em "Cancelar", Então nada muda, e o Edson continua com a mesma senha e a mesma sessão.
- **CA-11** (conta de mais de uma empresa) Dado a Patrícia Moura com vínculo ativo na Irmãos Lessa e na Expresso Vale Sereno (como no CA-15 da 008), Quando a Marcela abre o "⋯" da linha da Patrícia, Então "Gerar nova senha provisória" está desabilitado, com a dica "Peça a nova senha desta pessoa ao suporte Movia.". Pela API, ela recebe 403 com o mesmo texto, e a senha da Patrícia não muda. Nem a tela, nem a lista pela API, nem a resposta 403 mencionam a Expresso Vale Sereno ou dizem que a Patrícia acessa outra empresa. Dado a equipe Movia na Irmãos Lessa, Quando gera a nova senha da Patrícia, Então funciona.
- **CA-12** (própria linha) Dado a Marcela, Quando abre a lista, Então a linha dela não tem "Gerar nova senha provisória".
- **CA-13** (permissão) Dado o diretor `diretor.lessa@exemplo.com.br`, Quando chama a API de nova senha provisória para o Edson, Então recebe 403, e nada muda.

**Isolamento e auditoria**
- **CA-14** (isolamento) Dado as empresas A e B, criadas no teste, e uma pessoa só de A, Quando o admin da empresa de B chama a API de nova senha provisória com o id dessa pessoa, Então recebe 404, e a senha e as sessões da pessoa não mudam.
- **CA-15** (histórico) Dado o CA-3, Quando se consulta o histórico da Irmãos Lessa pela API da 003, Então há "criou a própria senha" com Rafael Toledo como autor. Dado o CA-9, Então há "gerou nova senha provisória" com Marcela Bastos como autora. Dado a nova senha gerada pela equipe Movia no CA-11, Então a entrada tem Equipe Movia como autor e guarda a indicação "admin do sistema". Nenhuma entrada e nenhuma linha de log contém a senha provisória nem a nova.

**Não se aplica nesta demanda:** formatos de data, moeda e placa; sem conexão no app do motorista.

## Dados de teste
- **Seed local** (002, 006 e 007): Marcela Bastos (admin da empresa, CA-8 a CA-12), Edson Pires (CA-9, CA-10, CA-13), Patrícia Moura (CA-11), Sr. Lessa (CA-13) e Equipe Movia (admin do sistema, CA-11).
- **Criados pelo próprio teste:** Rafael Toledo, só na Irmãos Lessa, com perfil Tráfego (CA-1 a CA-8, CA-15); Bruna Quintela, em três empresas (CA-4); o vínculo da Patrícia na Expresso Vale Sereno (CA-11); empresas A e B (CA-14). As senhas "frota2026" e "frota2025" são só de teste.

## Fora do escopo
- **E-mail de redefinição** e "Esqueci minha senha" sem ajuda do administrador.
- **"Alterar minha senha"** dentro do sistema, para quem já tem senha própria.
- **Prazo de validade** da senha provisória (pergunta P-1).
- **Bloqueio por tentativas** erradas (002, P-3).
- **Regras de senha configuráveis** por empresa e verificação contra senhas vazadas.
- **Autenticação de dois fatores.**
- **Editar, desativar e reativar** o acesso (010).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) A senha provisória não expira nesta demanda: ela vale até o primeiro acesso ou até alguém gerar outra. Quer um prazo (por exemplo, 7 dias), depois do qual o administrador precisa gerar outra? — quem responde: Isabela
- [ ] **P-2** (bloqueante? não) A regra mínima da senha é "pelo menos 8 caracteres, com letras e números". Serve, ou prefere outra? — quem responde: Isabela
- [ ] **P-3** (bloqueante? não) Abrimos depois uma demanda de "Alterar minha senha" no menu do topo, para quem quer trocar a senha sem esquecer? — quem responde: Isabela

## Notas do analista
- **Tamanho estimado:** P a M (2 dias). Se apertar, o corte é o selo "Aguardando primeiro acesso" (RN-6, CA-8).
- **Ordem:** a 008 e a 009 juntas são o mínimo para cadastrar pessoas reais. A 009 deve vir logo depois da 008.
- **Segurança (RN-8):** sem essa regra, o admin de uma empresa poderia gerar nova senha para alguém que também é admin em outra empresa e entrar nela com essa conta. A 010 aplica a mesma regra à mudança de nome.
- **Privacidade (RN-8), revista em 08/10/2026:** pela resposta da Isabela à P-3 da 007, o admin da empresa não pode saber se uma pessoa acessa outras empresas (008, RN-2). Por isso, a dica deixou de dizer "Esta pessoa também acessa outra empresa". O item desabilitado ainda permite deduzir isso, sem dizer qual empresa; a pergunta está na P-7 da 008.
- **Onde fica a tela:** a lista de usuários passou de Configurações para Cadastros › Usuários (008, RN-1).
- **Se a resposta à P-6 da 008 for "só a equipe Movia cadastra"**, gerar nova senha provisória também passa a ser só do admin do sistema.
- **Ligação:** a 010 acrescenta "Editar", "Desativar acesso" e "Reativar acesso" ao mesmo menu "⋯".

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V37** (`V37__primeiro_acesso_e_nova_senha_provisoria.sql`, reversível pelo comentário do topo): `credencial_por_email` passa a devolver `senha_provisoria`; `pessoas_da_empresa` passa a devolver `senha_provisoria` e `so_pelo_suporte` (vínculo ativo em outra empresa ou marca de admin do sistema), sem dizer qual empresa; funções novas `SECURITY DEFINER`: `hash_da_senha_provisoria(usuario)`, `criar_senha_propria(usuario, hash_provisoria, hash_nova)` (só troca se a senha ainda é a mesma provisória), `definir_senha_provisoria(usuario, hash)` (só para quem tem vínculo ativo na empresa do contexto) e `empresas_com_vinculo_ativo(usuario)`.
- **Módulo `empresas`:** o login com senha provisória cria uma sessão restrita (papel `SENHA_PROVISORIA`, sem empresa e sem `AUTENTICADO`); `POST /api/sessao/senha` valida a RN-3, grava o hash, renova o identificador da sessão e segue o fluxo da 002 (entrada direta ou seleção). Qualquer outra rota da sessão restrita recebe 403 "Crie sua senha para continuar." (`RespostasDeSeguranca`). API pública nova `AcessoDasContas` (encerrar todas as sessões de uma conta e encerrar o bloqueio de login) e o evento `SenhaPropriaCriada`.
- **Hash das senhas:** o bcrypt recusa senhas de mais de 72 bytes, e a RN-3 aceita até 128 caracteres. As senhas novas passam a usar PBKDF2 (já no Spring Security, sem dependência nova); os hashes bcrypt existentes continuam valendo.
- **Módulo `usuarios`:** a lista ganha `aguardandoPrimeiroAcesso` e `podeGerarSenha`; `POST /api/usuarios/{id}/senha-provisoria` gera a senha (`SenhaProvisoria`), encerra as sessões da pessoa e o bloqueio de login (021-b, RN-13) e grava "gerou nova senha provisória" no histórico da empresa da sessão; ouvinte de `SenhaPropriaCriada` grava "criou a própria senha" em cada empresa com vínculo ativo, no contexto de cada uma (`TrocaDeEmpresa`). Quem pode gerar fica numa regra só (`QuemGeraSenhaProvisoria`), para a opção (b) da P-6 da 008 ser trocar uma linha.
- **Frontend:** etapa "Crie sua senha" no componente de login (mesmo layout 1a e regra de 390 px); `SessaoService` entende a sessão restrita; na lista de usuários, selo "Aguardando primeiro acesso", menu "⋯" com o item (desabilitado com dica quando só o suporte gera), modal de confirmação e modal "Nova senha provisória".
- **Testes:** integração (Testcontainers) por CA no backend, unidade/componente no Angular e ponta a ponta para o fluxo do primeiro acesso e da nova senha.
- **Riscos:** a sessão restrita não pode vazar para rotas da gestão (teste de rotas); as senhas não podem ir para histórico nem log (teste com captura da saída); a troca concorrente com uma nova senha provisória (a troca só vale para a mesma senha provisória lida).

## Notas do dev
Branch: `demanda/009-usuarios-primeiro-acesso-e-nova-senha-provisoria`. Migração **V37** (`V37__primeiro_acesso_e_nova_senha_provisoria.sql`). ADR-029 revista (e a lista de funções da ADR-016).

**Como testar manualmente** (seed local, `MOVIA_SEED_SENHA`):
1. Entre como `marcela.bastos@exemplo.com.br`, abra Cadastros › Usuários e cadastre "Rafael Toledo" (Tráfego). A linha dele mostra "Aguardando primeiro acesso" (CA-8).
2. Saia e entre com o e-mail do Rafael e a senha provisória: aparece "Crie sua senha" (CA-1). Pelo endereço `/inicio`, a tela volta para "Crie sua senha". Pela API, `GET /api/onibus` com esse cookie recebe 403 "Crie sua senha para continuar.".
3. Tente "abc123", "abcdefgh" e "frota2026"/"frota2025": as mensagens da RN-3 aparecem e nada é enviado (CA-2). Salve "frota2026": entra direto na Irmãos Lessa como "Rafael Toledo" e "Tráfego" (CA-3). Saia e entre de novo com "frota2026": sem a tela. A provisória dá "E-mail ou senha incorretos.".
4. Com 390 px de largura, a tela "Crie sua senha" fica sem a foto e sem rolagem de lado (CA-7). "Sair" volta ao login (CA-5). Com a rede cortada (DevTools › Offline), "Salvar e entrar" mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." e mantém os campos (CA-6).
5. Como Marcela, abra o "⋯" de uma pessoa só da Irmãos Lessa › "Gerar nova senha provisória": "Cancelar" não muda nada (CA-10); "Gerar senha" mostra a senha de 12 caracteres, uma vez, e a linha ganha o selo. A sessão aberta da pessoa, em outro navegador, vai para o login com "Sua sessão terminou. Entre novamente." na próxima ação (CA-9). A linha da Marcela não tem "⋯" (CA-12).
6. Para quem também acessa outra empresa (cadastre pela equipe Movia em duas empresas), o item aparece desabilitado com "Peça a nova senha desta pessoa ao suporte Movia." (CA-11). A equipe Movia, na Irmãos Lessa, gera normalmente.
7. Histórico: `historico` da Irmãos Lessa, `entidade = 'usuario'`, `detalhe->>'evento'` "criou a própria senha" e "gerou nova senha provisória" (CA-15).

**Decisões**
- **Sessão restrita** (RN-4): o login com a senha provisória cria uma sessão sem empresa, com o papel único `SENHA_PROVISORIA`. Só `POST /api/sessao/senha` e "Sair" passam; todo o resto, inclusive `GET /api/sessao` e a escolha de empresa, recebe 403 "Crie sua senha para continuar." com `criarSenha: true`. A tela usa essa marca para voltar à "Crie sua senha" depois de recarregar a página.
- **"Crie sua senha" é uma etapa do componente de login**, não uma rota nova: usa o mesmo layout (1a) e a mesma regra de 390 px, sem duplicar estilos. Os textos são os da RN-2.
- **Ordem das regras** (iguais na tela e na API): vazia, mais de 128, menos de 8 ou sem letra ou sem número, repetição diferente; a igual à provisória só a API confere (CA-2). "Letra" e "número" seguem o Unicode (aceita "ônibus 2026").
- **PBKDF2 para as senhas novas:** o bcrypt recusa senhas com mais de 72 bytes, e a RN-3 aceita até 128 caracteres. O `PasswordEncoder` passou a gravar `{pbkdf2@SpringSecurity_v5_8}` (já no Spring Security); os hashes `{bcrypt}` do seed e das contas antigas continuam valendo.
- **Troca protegida contra corrida:** `criar_senha_propria` só troca se a senha ainda é a mesma provisória lida antes. Se o admin gerou outra no meio, a troca não acontece, a sessão restrita é encerrada e a tela volta ao login com "Sua sessão terminou. Entre novamente.".
- **Nova senha provisória** (`POST /api/usuarios/{id}/senha-provisoria`, só administrador): a pessoa precisa ter vínculo ativo na empresa da sessão (senão 404 "Usuário não encontrado.", CA-14); a função do banco confere de novo. Na mesma transação: grava o hash, apaga todas as sessões da conta (as de qualquer empresa e a restrita), encerra o bloqueio de login do e-mail (021-b, RN-13, que pedia esta chamada à 009) e grava o histórico.
- **Quem gera** (P-6 da 008, respondida em 10/10/2026 com a opção (a)): admin da empresa e equipe Movia. A regra fica só em `QuemGeraSenhaProvisoria`; a opção (b) é trocar `ADMIN_DA_EMPRESA_GERA` para `false`, e a lista e a API passam a recusar o admin da empresa juntas.
- **"Só pelo suporte"** (RN-8) vale para quem tem vínculo ativo em outra empresa (ativa ou não) **e para quem tem a marca de admin do sistema**: sem isso, o admin de uma empresa poderia tomar a conta da equipe Movia se ela tivesse vínculo na empresa. A lista só diz `gerarSenha: "suporte"`, sem o motivo.
- **Própria conta:** o "⋯" não aparece na linha de quem está logado (por enquanto é o único item; a 010 traz outros), e a API recusa com 403.
- **Dica do item desabilitado:** aparece como texto dentro do próprio item do menu (e no `title`), em vez de só ao passar o mouse, para funcionar no toque e no leitor de tela.
- **Histórico:** "criou a própria senha" e "gerou nova senha provisória" são entradas `alteracao` da entidade `usuario`, com o evento no `detalhe` e sem alterações (nada de senha, nem como campo sensível). A troca é registrada pelo evento `SenhaPropriaCriada` (módulo `empresas`), ouvido pelo módulo `usuarios` na mesma transação, em cada empresa com vínculo ativo da própria conta.
- **021-b, "a troca da senha provisória contar falhas no mesmo contador":** a tela de troca não pede senha (a pessoa já entrou com a provisória, que contou como acerto no login), então não há tentativa para contar.

**Débitos técnicos**
- O tempo de conferência do PBKDF2 e do bcrypt é parecido, mas não igual: com contas dos dois tipos, o tempo de resposta do login pode indicar o tipo de hash da conta. Some quando as contas antigas trocarem de senha.
- O e2e não muda a senha das pessoas do seed (Edson, Patrícia): cria as próprias pessoas a cada execução. Os CAs com o seed ficam cobertos pelos testes de integração, com as mesmas pessoas criadas no banco do teste.
- Encerrar as sessões ao gerar a nova senha não grava "sessão expirada" no histórico de acessos; fica só a entrada "gerou nova senha provisória".
- `SenhaProvisoria` gera com `SecureRandom` sem relógio; o relógio dos CAs (08/10/2026, 11:00) não influi nesta demanda.

**Testes por CA**
- CA-1: `PrimeiroAcessoENovaSenhaTest.ca1_…`; `crie-sua-senha.spec.ts` (CA-1, recarregar); e2e `usuarios-009.spec.ts` (CA-1 a CA-3).
- CA-2: `PrimeiroAcessoENovaSenhaTest.ca2_…`; `RegrasDaSenhaTest`; `crie-sua-senha.spec.ts` (CA-2 da tela e da API); e2e.
- CA-3: `PrimeiroAcessoENovaSenhaTest.ca3_ca5_…`; `crie-sua-senha.spec.ts` (CA-3); e2e.
- CA-4: `PrimeiroAcessoENovaSenhaTest.ca4_…`; `crie-sua-senha.spec.ts` (CA-4).
- CA-5: `PrimeiroAcessoENovaSenhaTest.ca3_ca5_…`; `crie-sua-senha.spec.ts` (CA-5); e2e (CA-5 e CA-7).
- CA-6: `crie-sua-senha.spec.ts` (CA-6).
- CA-7: e2e (CA-5 e CA-7, 390 px).
- CA-8: `PrimeiroAcessoENovaSenhaTest.ca8_…`; `lista-de-usuarios.spec.ts` (CA-8); e2e.
- CA-9: `PrimeiroAcessoENovaSenhaTest.ca9_ca15_…` (inclui o bloqueio encerrado); `nova-senha-provisoria.spec.ts`; `lista-de-usuarios.spec.ts` (CA-9); e2e (CA-9, CA-10 e CA-12).
- CA-10: `nova-senha-provisoria.spec.ts` (CA-10); `lista-de-usuarios.spec.ts` (CA-10); e2e.
- CA-11: `PrimeiroAcessoENovaSenhaTest.ca11_…`; `QuemGeraSenhaProvisoriaTest`; `lista-de-usuarios.spec.ts` (CA-11); `nova-senha-provisoria.spec.ts` (CA-11); e2e (CA-11).
- CA-12: `PrimeiroAcessoENovaSenhaTest.ca12_…`; `QuemGeraSenhaProvisoriaTest`; `lista-de-usuarios.spec.ts` (CA-12); e2e.
- CA-13: `PrimeiroAcessoENovaSenhaTest.ca13_…`.
- CA-14: `PrimeiroAcessoENovaSenhaTest.ca14_…`.
- CA-15: `PrimeiroAcessoENovaSenhaTest.ca9_ca15_…`, `ca11_…`, `ca15_…` e `ca4_…`.
- Além dos CAs: `novaSenhaGeradaDuranteOPrimeiroAcessoVenceATrocaEmAndamento` e `sessaoNormalNaoUsaATrocaDoPrimeiroAcesso`. Os testes da 008 (`UsuariosApiTest`, e2e `usuarios.spec.ts`) passaram a criar a senha antes de entrar.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/009-usuarios-primeiro-acesso-e-nova-senha-provisoria.md`.
