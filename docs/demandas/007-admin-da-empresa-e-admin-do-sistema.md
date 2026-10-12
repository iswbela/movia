---
id: 007
titulo: Dar acesso total a uma empresa (admin da empresa) ou a todas as empresas (admin do sistema)
status: concluida
prioridade: MVP
depende_de: [002, 003, 004, 006]
telas: ["Movia Login 3a (Seleção de empresa)", "Sistema: topo (Cadastros-Onibus.dc.html)", "Cadastros-Onibus.dc.html (Histórico de alterações da ficha)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, cliente]
criada_em: 2026-10-08
---

# 007 — Dar acesso total a uma empresa (admin da empresa) ou a todas as empresas (admin do sistema)

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje a equipe Movia entra em cada empresa porque o seed criou um vínculo `administrador` em cada uma das 7 (002, P-6; ADR-012, "provisório: a regra será revista"). Isso tem dois problemas:
- a cada empresa nova no Movia, alguém precisa criar mais um vínculo para o suporte entrar;
- o perfil `administrador` mistura duas coisas diferentes: quem administra **uma** empresa e quem administra **o Movia inteiro**.

Pedido da Isabela, em 08/10/2026: "Gostaria que existisse uma permissão para ser admin daquela empresa e admin do sistema, que seria um admin geral, para todas as empresas." Na mesma data, ela definiu que só os administradores cadastram, editam, desativam e reativam ônibus (006, P-2).

A identidade do usuário é global, e o acesso a cada empresa é o vínculo, com um perfil (ADR-016). O admin da empresa já existe: é o perfil por vínculo `administrador`. Falta o admin do sistema.

## Objetivo
Um usuário marcado como admin do sistema entra em qualquer empresa ativa do Movia, sem precisar de vínculo em cada uma, com acesso total àquela empresa, uma empresa por vez, e tudo o que ele faz fica no histórico da empresa acessada, identificado como admin do sistema.

## Histórias
- Como membro da equipe Movia, quero entrar em qualquer empresa ativa sem que alguém crie um acesso para mim em cada uma, para dar suporte a uma empresa nova no mesmo dia.
- Como admin da empresa, quero ver no topo que sou "Admin da empresa", para saber que tenho acesso total só a ela.
- Como diretor, quero saber quando uma alteração na minha empresa foi feita pela equipe Movia, para confiar no histórico.

## Regras de negócio

**Os dois administradores**
- **RN-1** **Admin da empresa** é o perfil por vínculo `administrador` (002). Ele tem acesso total àquela empresa: tudo o que uma demanda libera para o perfil `administrador` vale para ele. Nada muda no banco nem nas permissões. _(fonte: pedido da Isabela, 08/10/2026; 002 RN-2)_
- **RN-2** **Admin do sistema** é uma **marca global no usuário**, e não um perfil de vínculo, porque não pertence a nenhuma empresa (ADR-016). Ela dá acesso a **todas as empresas ativas**, sem vínculo em cada uma. _(fonte: pedido da Isabela, 08/10/2026; ADR-016)_
- **RN-3** **Na empresa escolhida, o admin do sistema entra com o perfil `administrador`.** Ele tem exatamente as permissões do admin da empresa, e nenhuma demanda de funcionalidade precisa de regra própria para ele (ex.: a RN-24 da 006 vale sem mudança). A marca só é consultada para:
  - montar a lista de empresas (RN-5) e aceitar a escolha (RN-6);
  - o rótulo do topo (RN-9);
  - o registro no histórico (RN-11 e RN-12);
  - a escolha de empresas no cadastro de usuários (008).

  _(fonte: pedido da Isabela; decisão de modelagem, para não espalhar "se for admin do sistema" pelo código)_
- **RN-4** **Marca vale mais que vínculo:** se um admin do sistema também tiver vínculo numa empresa, com qualquer perfil, ativo ou não, ele entra nela como `administrador`. _(fonte: [HIPÓTESE], para a mesma pessoa não ter dois níveis de acesso conforme a empresa)_

**Entrada e escolha da empresa (002)**
- **RN-5** **Lista de empresas do admin do sistema:** todas as empresas **ativas**, com código e nome, em ordem alfabética pelo nome. Ela vem pelo caminho privilegiado que já lista as empresas (ADR-015). As regras da 002 (RN-9) continuam:
  - com uma empresa ativa, entra direto;
  - com mais de uma, o modal "Selecione a empresa" é obrigatório;
  - sem nenhuma, "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia.".

  Empresa inativa não aparece. Para quem não tem a marca, a lista continua sendo a das empresas em que tem vínculo ativo (002, RN-8). _(fonte: 002 RN-8 e RN-9; ADR-015)_
- **RN-6** **Escolha da empresa:** o backend aceita, para o admin do sistema, qualquer empresa ativa. Empresa inativa ou inexistente recebe 403 "Você não tem acesso a esta empresa." (a mesma resposta da 002, CA-28), e a sessão continua sem empresa. _(fonte: 002 RN-10)_
- **RN-7** **Isolamento igual:**
  - uma empresa por vez;
  - a empresa vem só da sessão, e o RLS não muda;
  - nenhuma tela nem rota junta dados de duas empresas: a única lista com várias empresas é a do modal de seleção;
  - para trocar de empresa, o admin do sistema sai e entra de novo (002, RN-11).

  _(fonte: docs/regras.md "Multiempresa sempre"; ADR-012; 002 RN-10 e RN-11)_
- **RN-8** **Quem recebe a marca:** a marca só é dada ou retirada **fora da aplicação**, pela equipe Movia, direto no banco, com um procedimento documentado pelo dev (ADR e README). Regras:
  - nenhuma rota da API dá, retira ou devolve a marca para o navegador, além do que a sessão precisa para o rótulo do topo;
  - qualquer campo de marca enviado no corpo de uma requisição é ignorado;
  - a marca é lida só pelo caminho privilegiado, porque a tabela de usuários continua fechada para a aplicação (ADR-016).

  _(fonte: [HIPÓTESE], por segurança: quem pode dar acesso a todas as empresas não deve ser um botão; pergunta P-3)_

**Rótulos**
- **RN-9** **Rótulos na interface:**

  | Quem | Rótulo |
  |---|---|
  | Perfil `administrador` por vínculo | "Admin da empresa" (substitui "Administrador" em toda a interface: topo e, a partir da 008, a lista de usuários) |
  | Sessão de admin do sistema | "Admin do sistema", no topo |
  | Demais perfis | sem mudança (Diretor, Administrativo, Tráfego, Manutenção, Motorista, Cliente) |

  _(fonte: pedido da Isabela, 08/10/2026; textos: [HIPÓTESE], pergunta P-1)_
- **RN-10** **"Sem permissão" (002, RN-25):** a tela não indica mais nenhuma pessoa da empresa. Ela mostra o título "Acesso não autorizado", o texto "Seu perfil não tem permissão para acessar esta área." e a orientação "Se você acha que deveria ter acesso, fale com o suporte Movia para revisar suas permissões.". Com isso, o admin do sistema também nunca aparece como contato. _(fonte: resposta da Isabela à P-4, 08/10/2026, que sugeriu o sentido do texto e liberou ajustar a redação; 002 RN-25)_

**Auditoria (003)**
- **RN-11** **Acessos:** entrada, escolha de empresa, saída e sessão expirada do admin do sistema ficam no histórico **da empresa acessada** (003, RN-9), com o perfil `administrador` e a indicação "admin do sistema". Nenhuma outra empresa recebe registro. _(fonte: 003 RN-9; ADR-019)_
- **RN-12** **Alterações:** toda entrada de histórico feita por um admin do sistema (criação, alteração, desativação, reativação de qualquer entidade auditável) guarda a mesma indicação. O autor continua vindo da sessão (003, RN-7). _(fonte: 003 RN-2 e RN-7; [HIPÓTESE] para guardar a indicação na própria entrada)_
- **RN-13** **Como o histórico mostra:** na seção "Histórico de alterações" (006, RN-12), a entrada de um admin do sistema mostra só o nome, como as demais ("Equipe Movia · dd/mm/aaaa, HH:mm"). A indicação da RN-12 fica gravada, mas não aparece na tela. _(fonte: resposta da Isabela à P-2, 08/10/2026)_

**Seed local**
- **RN-14** **Equipe Movia no seed:**
  - `equipe.movia@exemplo.com.br` recebe a marca de admin do sistema;
  - os 7 vínculos `administrador` dela no seed deixam de existir no seed novo e ficam **inativos** nos bancos locais que já os têm, para provar que o acesso vem da marca;
  - Marcela Bastos (006, RN-32) continua admin da empresa da Irmãos Lessa.

  _(fonte: pedido da Isabela, 08/10/2026, que acompanha esta demanda; ADR-012; inativar em vez de apagar os vínculos antigos: [HIPÓTESE])_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 09:15** (fuso `America/Sao_Paulo`). Dados: seed local depois desta demanda (RN-14).

**Entrada do admin do sistema**
- **CA-1** (lista) Dado `equipe.movia@exemplo.com.br`, com a marca e sem nenhum vínculo ativo, Quando entra com a senha certa, Então vê o modal "Selecione a empresa" com as 7 empresas em ordem alfabética: Caminhos do Norte Viagens, Expresso Vale Sereno, Fretamentos Pedra Clara, Irmãos Lessa, Rota Quaresmeira, Translago Fretamento e Viação Ipê Dourado. O e2e da 002 (CA-36b) continua passando.
- **CA-2** (empresa nova) Dado uma empresa H ativa, criada no teste, sem nenhum vínculo, Quando um admin do sistema pede a lista de empresas, Então H aparece. Quando escolhe H, Então a sessão fica em H com o perfil `administrador`, e uma consulta pelo RLS só devolve dados de H.
- **CA-3** (empresa inativa) Dado uma empresa I inativa, criada no teste, Quando um admin do sistema pede a lista, Então I não aparece. Quando ele tenta escolher I pela API, Então recebe 403 "Você não tem acesso a esta empresa." em `ProblemDetail` pt-BR, e a sessão continua sem empresa.
- **CA-4** (uma empresa só) Dado um banco de teste com uma única empresa ativa e um admin do sistema, Quando ele entra, Então vai direto para ela, sem modal.
- **CA-5** (marca vale mais que vínculo) Dado um usuário com a marca e um vínculo `trafego` ativo na empresa A, criados no teste, Quando ele entra e escolhe A, Então a sessão tem o perfil `administrador`, e o topo mostra "Admin do sistema".
- **CA-6** (sem marca nem vínculo) Dado um usuário sem marca e sem vínculo ativo, Quando entra com a senha certa, Então continua vendo "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia." (002, CA-13). Dado um admin do sistema com o usuário inativo, Quando tenta entrar com a senha certa, Então recebe a mesma resposta de senha incorreta (002, CA-7).

**Permissões e isolamento**
- **CA-7** (permissões herdadas) Dado a equipe Movia na Irmãos Lessa, Quando cadastra, edita, desativa e reativa um ônibus (006), Então todas as ações são aceitas. Os CA-19 e CA-31 da 006 continuam passando, só com o texto do autor ajustado pela RN-13.
- **CA-8** (isolamento) Dado a equipe Movia na Expresso Vale Sereno, Quando abre Cadastros › Ônibus, Então vê "Nenhum ônibus cadastrado ainda." com o botão "Novo ônibus". Quando chama a ficha, a edição e o histórico com o id do 1009 da Irmãos Lessa, Então recebe 404. Quando envia o id da Irmãos Lessa em parâmetro, corpo ou cabeçalho de qualquer rota, Então o id é ignorado e a resposta só tem dados da Expresso Vale Sereno.
- **CA-9** (marca fora da API) Dado a documentação OpenAPI da aplicação, Quando se procuram rotas que dão ou retiram a marca, Então não há nenhuma. Dado uma requisição de qualquer rota com um campo de marca no corpo, enviada por um admin da empresa, Então o campo é ignorado, e o usuário continua sem a marca.

**Rótulos e "sem permissão"**
- **CA-10** (topo) Dado cada usuário abaixo, Quando entra, Então o topo mostra:

  | Usuário | Empresa | Rótulo |
  |---|---|---|
  | `marcela.bastos@exemplo.com.br` | Irmãos Lessa | "Admin da empresa" |
  | `equipe.movia@exemplo.com.br` | Expresso Vale Sereno | "Admin do sistema" |
  | `diretor.lessa@exemplo.com.br` | Irmãos Lessa | "Diretor" |

  A palavra "Administrador" não aparece mais na interface.
- **CA-11** (sem permissão) Dado `renata.duarte@exemplo.com.br` (cliente), Quando entra, Então vê "Acesso não autorizado", "Seu perfil não tem permissão para acessar esta área." e a orientação para falar com o suporte Movia, sem o nome de ninguém da empresa. Dado uma empresa de teste com um admin da empresa e um admin do sistema que já entrou nela, Quando um usuário com perfil cliente dessa empresa entra, Então a sessão não traz nenhum contato, e o nome do admin do sistema não aparece. _(ajustado pela resposta à P-4)_

**Auditoria**
- **CA-12** (acessos) Dado a equipe Movia, Quando entra, escolhe a Expresso Vale Sereno e sai, Então o histórico da Expresso Vale Sereno tem a escolha de empresa e a saída, com o perfil `administrador` e a indicação "admin do sistema". Nenhuma das outras 6 empresas ganha registro.
- **CA-13** (alterações) Dado a ficha do 1010 na Irmãos Lessa, Quando a equipe Movia muda o km e, em seguida, a Marcela Bastos muda o km de novo, Então o histórico mostra, de cima para baixo:
  - "Marcela Bastos · 08/10/2026, 09:15";
  - "Equipe Movia · 08/10/2026, 09:15", sem sufixo (resposta à P-2).

  A entrada da equipe Movia guarda a indicação "admin do sistema", e a da Marcela não.

**Seed e registro de decisões**
- **CA-14** (seed) Dado o seed local aplicado num banco novo e num banco que já tinha o seed da 002, Quando se consultam os vínculos da equipe Movia, Então não há nenhum ativo, e ela tem a marca. Marcela Bastos tem vínculo `administrador` ativo só na Irmãos Lessa.
- **CA-15** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então há uma ADR para a marca de admin do sistema (onde fica, como é lida, como é dada e retirada) e a ADR-012 aponta que a regra provisória do perfil da equipe Movia foi revista por ela.

**Não se aplica nesta demanda:**
- estados de vazio, carregando e erro novos: o modal e o carregamento já têm os da 002, e a lista de empresas só muda de fonte;
- sem conexão no app do motorista;
- formatos pt-BR além da data e hora do histórico (CA-13).

## Dados de teste
- **Seed local depois desta demanda:**

  | Usuário | Marca | Vínculos ativos | Usado em |
  |---|---|---|---|
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | admin do sistema | nenhum | CA-1, CA-7, CA-8, CA-10, CA-12 a CA-14 |
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`, da 006) | — | IML, administrador | CA-10, CA-13, CA-14 |
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | — | IML, diretor | CA-10, CA-11 |
  | Renata Duarte (`renata.duarte@exemplo.com.br`) | — | IML, cliente | CA-11 |

- **Empresas do seed:** as 7 da 001 (CA-1). A Expresso Vale Sereno não tem ônibus (CA-8).
- **Ônibus:** 1009 (CA-8) e 1010 (CA-13), do seed da 005.
- **Criados pelo próprio teste:** empresa H ativa sem vínculo (CA-2); empresa I inativa (CA-3); banco com uma empresa só (CA-4); usuário com marca e vínculo `trafego` (CA-5); usuário sem marca nem vínculo e admin do sistema inativo (CA-6); empresa sem diretor (CA-11).

## Fora do escopo
- **Tela para dar ou retirar a marca** de admin do sistema (pergunta P-3).
- **Cadastro de usuários** (008 a 010).
- **Troca de empresa sem sair** e lembrar a última empresa escolhida (002, RN-11).
- **Perfil de suporte só leitura** para a equipe Movia.
- **Tela de "Acessos"** para o diretor ver quem entrou na empresa, inclusive a equipe Movia (003, pergunta em aberto).
- **Aviso ao diretor** quando o admin do sistema entra na empresa dele.
- **Ativar ou desativar empresas** e cadastrar empresa nova pela aplicação.
- **Qualquer visão com dados de várias empresas** (painel do Movia, relatórios entre empresas).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Os rótulos ficam "Admin da empresa" (no lugar de "Administrador") e "Admin do sistema"? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** sim.
- [x] **P-2** (bloqueante? não) No histórico das telas, a alteração feita pela equipe Movia aparece como "Equipe Movia (admin do sistema)". Assim o diretor sabe que não foi ninguém da empresa dele. Pode ser assim, ou prefere não mostrar? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** mostrar só "Equipe Movia". Aplicado na RN-13 e no CA-13; a indicação continua gravada.
- [x] **P-3** (bloqueante? não) A marca de admin do sistema só é dada ou retirada direto no banco, pela equipe Movia, com procedimento documentado. Quando houver mais gente no suporte, abrimos uma tela para isso, com histórico próprio? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** a ideia, por ora, é que o cadastro de usuários fique dentro de cada empresa, em Cadastros, filtrado pelo acesso de quem olha:
  - quem só tem acesso à Irmãos Lessa vê só os usuários vinculados a ela e não fica sabendo se eles têm acesso a outras empresas;
  - quem tem acesso à Irmãos Lessa e à empresa XYZ vê os usuários das duas, mas só os vínculos com essas duas;
  - nessa tela, os administradores Movia escolhem quem tem acesso a quê, inclusive quem é administrador.

  Ela pediu para pensarmos numa forma melhor depois. Vai como orientação para as demandas de usuários (008 a 010). Nesta demanda, a marca continua só pelo banco.
- [x] **P-4** (bloqueante? não) Na tela "sem permissão", hoje aparece o primeiro diretor da empresa e, sem diretor, "o suporte Movia". Como agora o admin da empresa é quem dá acesso (008), ele deve aparecer quando não houver diretor, ou até antes do diretor? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** nenhuma pessoa; uma mensagem genérica de "Acesso não autorizado" que oriente procurar o suporte, com liberdade para melhorar a redação. Aplicado na RN-10 e no CA-11.

## Notas do analista
- **Tamanho estimado:** P a M (1,5 a 2 dias): marca no usuário, lista e escolha de empresa, rótulos, indicação no histórico e seed. Se apertar, o corte é a RN-13 (sufixo na tela): a indicação continua gravada no histórico (RN-11 e RN-12) e aparece numa demanda futura.
- **Testes de outras demandas que mudam:**
  - 002 e 004: o rótulo "Administrador" passa a "Admin da empresa" ou "Admin do sistema" (002 `SessaoApiTest`, 004 CA-6 e `casca.spec`);
  - 006: CA-31 e CA-32 passam a esperar "Equipe Movia (admin do sistema)" e "Admin da empresa".
- **Segurança:** a marca dá acesso a todas as empresas. Por isso ela não tem rota na API (RN-8) e só é lida pelo caminho privilegiado. O procedimento de dar e retirar a marca precisa ficar documentado antes do uso real.
- **Ligação:**
  - 006: as permissões de ônibus valem para o admin do sistema sem mudança;
  - 008: o admin do sistema escolhe várias empresas no cadastro de usuários; o admin da empresa, só a própria;
  - 003: a pergunta "o diretor deve ver os acessos da equipe Movia?" continua aberta e vira uma tela futura.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (`V8__admin_do_sistema`):**
  - `usuario.admin_sistema` (marca global) e `historico.autor_admin_sistema` (indicação em cada entrada);
  - `credencial_por_email` passa a devolver a marca;
  - `empresas_do_usuario` devolve, para o admin do sistema ativo, todas as empresas ativas como `administrador` (RN-3 a RN-6). A escolha da empresa usa a mesma função, então empresa inativa recebe o 403 da 002;
  - `autor_da_sessao` (nome e marca) substitui `nome_do_usuario` na limpeza de sessões expiradas.
- **Backend:** `UsuarioLogado.adminDoSistema` e `rotuloDoPerfil()`. O perfil `administrador` passa a ter o rótulo "Admin da empresa". `AcessoNaEmpresa` e o `GravadorDeHistorico` levam a indicação; `HistoricoDeRegistros.Entrada` e a rota de histórico do ônibus a devolvem.
- **Frontend:** o rótulo do topo vem pronto da sessão. A tela "sem permissão" tem o texto novo, sem contato. O histórico mostra só o nome (P-2).
- **Respostas da Isabela (08/10/2026):** P-2 e P-4 mudaram a RN-10, a RN-13, o CA-11 e o CA-13. Por causa da P-4, a sessão não traz mais `contato`, e a função `contato_da_empresa` sai na V8.
- **Seed:** a equipe Movia ganha a marca, os vínculos dela saem do seed e ficam inativos nos bancos que já os tinham.
- **Documentação:** ADR-021, nota na ADR-012 e o procedimento de dar e retirar a marca no README.

## Notas do dev
Branch: `demanda/007-admin-da-empresa-e-admin-do-sistema`.

**Critério → teste**

| CA | Teste |
|---|---|
| CA-1 | `AdminDoSistemaTest.ca1_ca2_…`; `SeedLocalTest.ca2_…` (7 empresas pela marca); e2e `CA-36b` (as 7, em ordem alfabética) |
| CA-2 | `AdminDoSistemaTest.ca1_ca2_listaTodasAsEmpresasAtivasEmOrdemEEntraNumaEmpresaSemVinculo` |
| CA-3 | `AdminDoSistemaTest.ca3_empresaInativaNaoPodeSerEscolhida` |
| CA-4 | `SeedLocalTest.ca4_comUmaEmpresaSoOAdminDoSistemaTemSoEla` (banco próprio); a entrada direta com uma empresa é a da 002 (`SessaoApiTest.ca12_…`) |
| CA-5 | `AdminDoSistemaTest.ca5_marcaValeMaisQueVinculo` |
| CA-6 | `AdminDoSistemaTest.ca6_semMarcaNemVinculoContinuaSemAcesso_eAdminInativoNaoEntra` |
| CA-7 | `AdminDoSistemaTest.ca7_ca13_…`; e2e `006 CA-9, 16, 21, 24 e 25` (equipe Movia na Viação Ipê Dourado) |
| CA-8 | `AdminDoSistemaTest.ca8_naEmpresaEscolhidaNadaDeOutraEmpresaAparece`; e2e `005 CA-18` (lista vazia na Expresso Vale Sereno) |
| CA-9 | `AdminDoSistemaTest.ca9_nenhumaRotaDaOuRetiraAMarca_eCampoDeMarcaNoCorpoEhIgnorado` |
| CA-10 | `AdminDoSistemaTest.ca10_rotulosDoTopo`; `SessaoApiTest.ca16_…`; e2e `006 CA-32` ("Admin da empresa") e `CA-36b` ("Admin do sistema") |
| CA-11 | `AdminDoSistemaTest.ca11_adminDoSistemaNuncaApareceComoContato`; `SessaoApiTest.ca33_…` e `ca34_sessaoNaoIndicaContatoNaEmpresa`; `casca.spec.ts` (CA-10, texto novo) |
| CA-12 | `AdminDoSistemaTest.ca12_acessosFicamSoNaEmpresaAcessadaComAIndicacao`; `AcessosNoHistoricoTest.sessaoExpiradaDoAdminDoSistemaGuardaAIndicacao` |
| CA-13 | `AdminDoSistemaTest.ca7_ca13_…` (indicação gravada); `ficha-do-onibus.spec.ts` (`007 CA-13 e P-2`, só o nome); e2e `006 CA-9, 16, 21, 24 e 25` |
| CA-14 | `SeedLocalTest.ca2_…` (banco novo) e `SeedLocalTest.ca14_seedNovoInativaOsVinculosAntigosDaEquipeMovia` (banco com o seed da 002) |
| CA-15 | ADR-021 e nota na ADR-012 (`docs/decisoes.md`) |

**Decisões**
- A indicação "admin do sistema" fica numa coluna própria do histórico (`autor_admin_sistema`), e não no `detalhe`, para servir a qualquer entidade e a futuras consultas.
- Retirar a marca vale a partir da próxima entrada. Para cortar na hora, o README mostra como encerrar as sessões da pessoa.
- **Numeração da migração:** a V7 está reservada para Motoristas (013a), desenvolvida em paralelo. Se esta demanda entrar antes, um banco local que já aplicou a V8 recusa a V7 depois. Nesse caso, basta recriar o banco local ou rodar o Flyway uma vez com `outOfOrder`. O CI usa banco novo e não é afetado.

**Como testar manualmente:** entrar como `equipe.movia@exemplo.com.br` (modal com as 7 empresas), escolher a Irmãos Lessa (topo "Admin do sistema"), editar o km de um ônibus e conferir "Equipe Movia" no histórico. Depois, entrar como `marcela.bastos@exemplo.com.br` (topo "Admin da empresa") e como `renata.duarte@exemplo.com.br` ("Acesso não autorizado").

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
