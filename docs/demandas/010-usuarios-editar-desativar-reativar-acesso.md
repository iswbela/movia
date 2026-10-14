---
id: 010
titulo: Mudar o perfil e as empresas de um usuário, e desativar ou reativar o acesso com motivo e histórico
status: concluida
prioridade: MVP
depende_de: [008, 009]
telas: ["Cadastros › Usuários (008): coluna Situação, filtro, menu ⋯, painel Editar e modal Desativar acesso (sem design próprio)"]
perfis: [administrador]
criada_em: 2026-10-08
---

# 010 — Mudar o perfil e as empresas de um usuário, e desativar ou reativar o acesso com motivo e histórico

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Com a 008 e a 009, o administrador cadastra pessoas, mas não consegue corrigir um perfil errado, promover alguém, dar acesso a mais uma empresa nem tirar o acesso de quem saiu da empresa. Hoje, quem sai continua entrando.

Pela regra do produto, **nada se apaga em silêncio** (ADR-010; docs/regras.md): tirar o acesso de alguém é **desativar** o vínculo, com motivo e histórico, e o acesso pode ser reativado.

Esta é a terceira de três demandas de usuários (ver 008, "Contexto"). Não há design: a tela segue a lista da 008, o painel e o modal "Desativar" da 006, e a seção "Histórico de alterações" da 006.

## Objetivo
O administrador muda o perfil de uma pessoa na empresa, dá acesso a outras empresas (admin do sistema), desativa o acesso de quem saiu, com motivo, reativa quando preciso, e vê no histórico quem mudou o quê, quando e por quê.

## Histórias
- Como admin da empresa, quero mudar o perfil de um funcionário que mudou de função, para ele ver só o que precisa.
- Como admin da empresa, quero desativar o acesso de quem saiu da empresa, informando o motivo, para ele não entrar mais, sem perder o histórico do que ele fez.
- Como admin do sistema, quero dar a uma pessoa já cadastrada o acesso a mais uma empresa, para não cadastrar a mesma pessoa duas vezes.
- Como admin da empresa, quero ver quem mudou o acesso de uma pessoa, para responder quando alguém perguntar.

## Regras de negócio

**Lista (mudanças sobre a 008)**
- **RN-1** **Quem aparece:** a lista passa a incluir as pessoas com vínculo **desativado** na empresa da sessão. _(fonte: ADR-010; padrão da 006, RN-1 e RN-2)_
- **RN-2** **Coluna "Situação"**, depois de "Perfil":
  - **ativo:** chip "● Ativo";
  - **desativado:** chip cinza "– Desativado" e, abaixo, "desde dd/mm/aaaa"; a linha inteira fica esmaecida.

  Ordenável: Ativo antes de Desativado. _(fonte: padrão da 006, RN-1; textos: [HIPÓTESE])_
- **RN-3** **Filtro "Situação"**, com "Ativos" e "Desativados". Sem esse filtro, os desativados não aparecem na tabela nem no total. _(fonte: padrão da 006, RN-2)_
- **RN-4** **Menu "⋯"** de cada linha, para o administrador, com o item da 009 e mais:
  - "Editar" (só com acesso ativo);
  - "Desativar acesso" (ativo) ou "Reativar acesso" (desativado).

  Clicar na linha de uma pessoa ativa abre "Editar". Na linha da própria pessoa logada, não aparecem "Desativar acesso" nem a troca de perfil (RN-9). _(fonte: padrão da 006, RN-3 e RN-4)_

**Editar**
- **RN-5** **Painel "Editar Edson Pires"**, no padrão do painel da 008:
  - **Nome:** editável, com as regras da 008 (RN-8), salvo na RN-8 abaixo;
  - **E-mail:** só leitura, com a dica "O e-mail não muda por aqui.";
  - **Acesso às empresas** (RN-6 e RN-7).

  Botões "Cancelar" e "Salvar alterações". Esc equivale a "Cancelar". _(fonte: 008 RN-8; padrão da 006, RN-16)_
- **RN-6** **Acesso às empresas, para o admin da empresa:** uma linha só, com a empresa da sessão e o perfil atual, que ele pode trocar entre os perfis da 008 (RN-10). Ele **não vê** se a pessoa tem acesso a outras empresas, nem quais, nem quantas: nem no painel, nem nas mensagens, nem na resposta da API (008, RN-2). _(fonte: 008 RN-2 e RN-9; resposta da Isabela à P-3 da 007, "não poderei saber se ele tem acesso a mais clientes")_
- **RN-7** **Acesso às empresas, para o admin do sistema:** é o único que vê os vínculos da pessoa com todas as empresas (008, RN-2). O bloco mostra todas as empresas ativas, em ordem alfabética, com a busca da 008:
  - empresas em que a pessoa tem **vínculo ativo:** marcadas, com o perfil, que ele pode trocar. A caixa não pode ser desmarcada: tirar o acesso é "Desativar acesso", na lista da empresa (RN-10);
  - empresas em que a pessoa tem **vínculo desativado:** com o texto "Acesso desativado", sem edição. Reativar é "Reativar acesso", na lista da empresa (RN-12);
  - **demais empresas:** sem marca. Marcar uma delas e escolher o perfil **dá acesso** a ela ao salvar.

  _(fonte: pedido da Isabela, "a mais de uma empresa de uma vez"; 007; desativar só na lista da própria empresa: [HIPÓTESE], para cada desativação ter o seu motivo e ficar na sua empresa)_
- **RN-8** **Nome de quem acessa mais de uma empresa:** o nome é da conta, e vale em todas as empresas (ADR-016). Por isso, o admin da empresa só muda o nome de quem **não tem vínculo ativo em outra empresa**. Para quem tem, o campo fica só para leitura, com a dica "Para mudar o nome desta pessoa, fale com o suporte Movia.", e a API recusa com 403 com o mesmo texto. A dica e a resposta **não dizem o motivo** nem citam outra empresa (008, RN-2). O admin do sistema muda o nome de qualquer pessoa. _(fonte: [HIPÓTESE]; mesma regra da 009, RN-8; texto sem o motivo: resposta da Isabela à P-3 da 007; a dedução que ainda é possível está na pergunta P-7 da 008)_
- **RN-9** **Própria conta:** o administrador não muda o próprio perfil nem desativa o próprio acesso. Pela API, 422 "Você não pode mudar o seu próprio perfil nem desativar o seu acesso.". Ele pode mudar o próprio nome, com a RN-8. _(fonte: [HIPÓTESE], para ninguém se trancar fora por engano)_
- **RN-10** **Mensagens e validação:** as da 008 (RN-11 e RN-12), inclusive o 403 para o admin da empresa que envia outra empresa e o 422 para perfil fora da lista. A API recusa a troca de e-mail com 422 "O e-mail não muda por aqui.". _(fonte: 008)_
- **RN-11** **Ao salvar:**

  | Situação | O que acontece |
  |---|---|
  | Enquanto espera | "Salvando…", sem segunda requisição |
  | Com mudança | o painel fecha, a lista é atualizada e aparece "Alterações de Edson Pires salvas e registradas no histórico (1 mudança)." ou "(N mudanças)." |
  | Sem mudança | "Nada mudou em Edson Pires.", sem entrada no histórico |
  | Edição simultânea | 409 "Este usuário foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.", e nada é gravado |
  | Falha ou sem conexão | o painel continua aberto e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." |

  As mudanças de um salvamento são gravadas juntas: se uma falhar, nenhuma fica (008, RN-13). _(fonte: padrão da 006, RN-22 e RN-23)_

**Desativar e reativar**
- **RN-12** **Desativar acesso:** abre o modal, no padrão do modal "Desativar" da 006:
  - título "Desativar o acesso de Edson Pires à Irmãos Lessa?";
  - texto "A pessoa deixa de entrar nesta empresa. O cadastro e o histórico continuam, e o acesso pode ser reativado.";
  - campo "Motivo", **obrigatório**, texto livre de até 200 caracteres (ex.: "Saiu da empresa");
  - botão "Desativar acesso", desabilitado até haver motivo, e "Cancelar".

  Ao confirmar, o vínculo fica desativado, com data, autor e motivo, e aparece "O acesso de Edson Pires foi desativado.". _(fonte: ADR-010; 003 RN-3; motivo livre: [HIPÓTESE], porque não há lista de motivos no design nem no contexto; pergunta P-1)_
- **RN-13** **Motivo obrigatório** pelo mecanismo da 003 (`Auditoria.exigirMotivo`):
  - sem motivo, ou só com espaços: 422 "Informe o motivo.";
  - mais de 200 caracteres: 422 "Use no máximo 200 caracteres.";
  - acesso já desativado: 409 "Este acesso já está desativado.".

  Em todos os casos, nada muda e nada vai para o histórico. _(fonte: 003 RN-3; padrão da 006, RN-26)_
- **RN-14** **Efeitos da desativação:**
  - a pessoa deixa de ver a empresa na lista de seleção (002, RN-8);
  - se era a única empresa dela, a entrada passa a ser recusada com "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia." (002, RN-9);
  - as **sessões abertas** dela **nesta empresa** são encerradas: a próxima ação leva ao login com "Sua sessão terminou. Entre novamente.";
  - os vínculos em outras empresas e a conta continuam como estão.

  _(fonte: 002; ADR-017; [HIPÓTESE] para o encerramento imediato)_
- **RN-15** **Reativar acesso:** no "⋯" do desativado, sem motivo, como o "Reativar" da 006. O vínculo volta com o **mesmo perfil** de antes, e aparece "O acesso de Edson Pires foi reativado.". Se o acesso já está ativo, a API responde 409 "Este acesso já está ativo.". Se a conta está inativa, 422 "Esta conta está desativada. Fale com o suporte Movia.". _(fonte: padrão da 006, RN-28; textos: [HIPÓTESE])_
- **RN-16** **Mudança de perfil vale na hora:** ao trocar o perfil de alguém numa empresa, as sessões abertas dela nessa empresa são encerradas, para o perfil novo valer na próxima entrada. _(fonte: [HIPÓTESE], para não deixar alguém com mais permissão do que deveria até a sessão expirar)_

**Histórico**
- **RN-17** **Entradas no histórico (003)**, cada uma na empresa indicada:

  | Operação | Texto | Empresa |
  |---|---|---|
  | Troca de perfil | "Perfil: Tráfego → Manutenção" | a do vínculo |
  | Troca de nome | "Nome: Edson Pires → Edson Pires da Silva" | todas em que a pessoa tem vínculo, ativo ou não |
  | Acesso a uma empresa nova | "Deu acesso com o perfil Diretor" | a nova |
  | Desativação | "Desativou o acesso (motivo: Saiu da empresa)" | a do vínculo |
  | Reativação | "Reativou o acesso" | a do vínculo |

  O autor vem da sessão. Quando é um admin do sistema, a entrada guarda a indicação "admin do sistema" (007, RN-12). Nenhuma entrada de uma empresa cita outra empresa. _(fonte: 003 RN-2 e RN-3; ADR-010; 008 RN-2; empresas da troca de nome: [HIPÓTESE])_
- **RN-18** **Seção "Histórico de alterações"** no painel "Editar", com o componente da 006 (RN-12 e RN-14): as entradas desta pessoa **na empresa da sessão**, inclusive as da 008 e da 009, da mais recente para a mais antiga, 10 por vez, com "Ver mais antigas". O autor aparece só pelo nome, como na 006 e na 007 ("Equipe Movia · dd/mm/aaaa, HH:mm"): a indicação "admin do sistema" fica gravada e não aparece na tela. _(fonte: 006 RN-12 a RN-15; 007 RN-13; resposta da Isabela à P-2 da 007)_

**Permissões e segurança**
- **RN-19** Só o perfil `administrador` usa as ações desta demanda (008, RN-1). Os demais recebem 403 em `ProblemDetail` pt-BR e, na tela, o estado "sem permissão" da 008 (RN-1), com os textos da 007 (RN-10). Um id de pessoa sem vínculo na empresa da sessão recebe 404, sem revelar que a pessoa existe. Nenhuma resposta revela vínculos com empresas que quem olha não administra (008, RN-2). A marca de admin do sistema nunca é alterada por esta tela (007, RN-8). _(fonte: 008; 007; padrão da 006, RN-11)_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 15:00** (fuso `America/Sao_Paulo`). Dados: seed local depois da 007, com Marcela Bastos (admin da empresa da Irmãos Lessa) e a equipe Movia (admin do sistema).

**Lista**
- **CA-1** (situação e filtro) Dado o acesso do Edson Pires desativado em 08/10/2026, Quando a Marcela abre a lista sem filtros, Então o Edson não aparece, e o total é "5 usuários". Quando ela marca Situação = Desativados, Então só o Edson aparece, esmaecido, com "– Desativado" e "desde 08/10/2026". Com Ativos e Desativados marcados, Então aparecem os 6.
- **CA-2** (menu ⋯) Dado a Marcela, Quando abre o "⋯" do Júlio Ramos, Então vê "Editar", "Desativar acesso" e "Gerar nova senha provisória" (009). Quando abre o "⋯" do Edson desativado, Então vê "Reativar acesso". Quando abre o "⋯" da própria linha, Então não vê "Desativar acesso".

**Editar**
- **CA-3** (trocar perfil) Dado a Marcela e o Júlio Ramos com uma sessão aberta, Quando a Marcela abre "Editar Júlio Ramos", troca o perfil de Tráfego para Manutenção e salva, Então:
  - aparece "Alterações de Júlio Ramos salvas e registradas no histórico (1 mudança).";
  - a lista mostra o Júlio como Manutenção;
  - a próxima ação do Júlio leva ao login com "Sua sessão terminou. Entre novamente.", e, ao entrar de novo, o topo mostra "Manutenção";
  - o histórico do painel tem, no topo, "Marcela Bastos · 08/10/2026, 15:00" com "Perfil: Tráfego → Manutenção".
- **CA-4** (nome) Dado a Marcela, Quando muda o nome do Edson Pires para "Edson Pires da Silva" e salva, Então a lista mostra o nome novo, e o histórico tem "Nome: Edson Pires → Edson Pires da Silva".
- **CA-5** (nome de quem acessa outra empresa) Dado a Patrícia Moura com vínculo ativo na Irmãos Lessa e na Expresso Vale Sereno (como no CA-15 da 008), Quando a Marcela abre "Editar Patrícia Moura", Então o nome está só para leitura, com "Para mudar o nome desta pessoa, fale com o suporte Movia.", o bloco de empresas só tem a linha da Irmãos Lessa, e nem a tela nem a resposta da API mencionam a Expresso Vale Sereno ou dizem que a Patrícia acessa outra empresa. Pela API, a troca do nome recebe 403 com o mesmo texto. Dado a equipe Movia, Quando abre "Editar Patrícia Moura", Então vê a Irmãos Lessa e a Expresso Vale Sereno marcadas, cada uma com o perfil. Quando troca o nome da Patrícia, Então funciona, e o histórico das duas empresas ganha a entrada.
- **CA-6** (sem mudança) Dado o painel "Editar Júlio Ramos", Quando a Marcela salva sem mudar nada, Então vê "Nada mudou em Júlio Ramos.", e o histórico não ganha entrada.
- **CA-7** (e-mail e própria conta) Dado o painel, Quando ele abre, Então o e-mail está só para leitura, com "O e-mail não muda por aqui.". Dado uma chamada direta à API que troca o e-mail, Então recebe 422, e nada muda. Dado a Marcela, Quando chama a API para trocar o próprio perfil ou desativar o próprio acesso, Então recebe 422 "Você não pode mudar o seu próprio perfil nem desativar o seu acesso.".
- **CA-8** (dar acesso a outra empresa) Dado a equipe Movia na Irmãos Lessa, Quando abre "Editar Júlio Ramos", marca a Translago Fretamento com o perfil Diretor e salva, Então o Júlio passa a ver o modal com Irmãos Lessa e Translago Fretamento, e o histórico da Translago Fretamento tem "Equipe Movia", sem sufixo, com "Deu acesso com o perfil Diretor". A entrada guarda a indicação "admin do sistema" (consulta pela API da 003).
- **CA-9** (admin da empresa não dá acesso a outra empresa) Dado a Marcela, Quando abre "Editar Júlio Ramos", Então só vê a linha da Irmãos Lessa. Quando chama a API para dar acesso à Translago Fretamento, Então recebe 403 "Você não tem acesso a esta empresa.", e nada muda.
- **CA-10** (edição simultânea) Dado a Marcela e a equipe Movia com o painel do Júlio aberto, Quando a equipe Movia salva primeiro e a Marcela depois, Então a Marcela recebe a mensagem de edição simultânea da RN-11, e só a alteração da equipe Movia fica.

**Desativar e reativar**
- **CA-11** (desativar) Dado o Edson Pires ativo, só na Irmãos Lessa, com uma sessão aberta, Quando a Marcela abre "⋯", clica em "Desativar acesso", escreve "Saiu da empresa" e confirma, Então:
  - aparece "O acesso de Edson Pires foi desativado.";
  - a próxima ação do Edson leva ao login com "Sua sessão terminou. Entre novamente.";
  - ao tentar entrar, o Edson vê "Sua conta não tem acesso a nenhuma empresa. Fale com o suporte Movia.";
  - o histórico tem "Marcela Bastos · 08/10/2026, 15:00" com "Desativou o acesso (motivo: Saiu da empresa)".
- **CA-12** (motivo obrigatório) Dado o modal aberto, Quando o motivo está vazio, Então "Desativar acesso" está desabilitado. Dado chamadas diretas à API de desativação do Júlio sem motivo, com "   " ou com 201 caracteres, Então recebe 422 com a mensagem da RN-13, o Júlio continua ativo, e o histórico não ganha entrada. Dado o Edson já desativado, Quando a API de desativação é chamada de novo, Então recebe 409 "Este acesso já está desativado.".
- **CA-13** (desativar em uma empresa só) Dado a Patrícia com acesso na Irmãos Lessa e na Expresso Vale Sereno, Quando a Marcela desativa o acesso dela à Irmãos Lessa, Então a Patrícia entra direto na Expresso Vale Sereno, sem modal, e o vínculo da Expresso Vale Sereno continua ativo.
- **CA-14** (reativar) Dado o Edson desativado, Quando a Marcela abre o "⋯" e clica em "Reativar acesso", Então aparece "O acesso de Edson Pires foi reativado.", o Edson volta à lista sem filtro com o perfil Manutenção e consegue entrar de novo. O histórico ganha "Reativou o acesso". Uma segunda chamada à API recebe 409 "Este acesso já está ativo.".

**Permissões e isolamento**
- **CA-15** (permissão) Dado o diretor `diretor.lessa@exemplo.com.br`, Quando chama as rotas de edição, desativação, reativação e histórico de usuário da API, Então recebe 403, e nada muda. Quando abre o endereço da página de usuários, Então vê "Acesso não autorizado" (008, CA-2).
- **CA-16** (isolamento) Dado as empresas A e B, criadas no teste, e uma pessoa só de A, Quando o admin da empresa de B chama, com o id dessa pessoa, as rotas de edição, desativação, reativação e histórico, Então todas respondem 404, a pessoa continua igual, e o histórico de A não ganha entrada.
- **CA-17** (histórico só da empresa) Dado a Patrícia com histórico na Irmãos Lessa e na Expresso Vale Sereno, Quando a Marcela abre o painel da Patrícia, Então o histórico mostra só as entradas da Irmãos Lessa.

**Estados**
- **CA-18** (histórico vazio, carregando e erro) Dado uma pessoa do seed sem nenhuma entrada de histórico, Quando o painel abre, Então a seção mostra "Nenhuma alteração registrada desde o cadastro.". Dado que a consulta do histórico falha, Então a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo", e o resto do painel funciona. _(teste de componente para carregando e erro)_
- **CA-19** (salvar com falha) Dado o painel com uma mudança, Quando a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Não se aplica nesta demanda:** formatos de moeda e placa; sem conexão no app do motorista.

## Dados de teste
- **Seed local** (002, 006 e 007), todos na Irmãos Lessa:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | admin da empresa | quase todos |
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | admin do sistema | CA-5, CA-8, CA-10 |
  | Júlio Ramos | tráfego | CA-2, CA-3, CA-6, CA-8 a CA-10, CA-12 |
  | Edson Pires | manutenção | CA-1, CA-2, CA-4, CA-11, CA-12, CA-14 |
  | Patrícia Moura | administrativo | CA-5, CA-13, CA-17 |
  | Sr. Lessa | diretor | CA-15 |

- **Empresas:** Expresso Vale Sereno (vínculo da Patrícia criado pelo teste, como no CA-15 da 008) e Translago Fretamento (CA-8).
- **Criados pelo próprio teste:** o vínculo da Patrícia na Expresso Vale Sereno; empresas A e B (CA-16).
- **Ordem:** os CA-1, CA-11, CA-12 e CA-14 compartilham o Edson. Cada teste prepara o estado de que precisa, sem depender da ordem de execução.

## Fora do escopo
- **Mudar o e-mail** de uma conta.
- **Desativar a conta inteira** (em todas as empresas de uma vez) e reativar conta.
- **Desativar o acesso a outra empresa** a partir do painel do admin do sistema (RN-7): ele entra na outra empresa e desativa lá.
- **Admin da empresa que é admin em várias empresas** vendo ou editando os acessos da pessoa nas várias de uma vez (008, P-3).
- **Excluir** pessoa ou vínculo.
- **Lista de motivos** de desativação (P-1).
- **Marca de admin do sistema** (007, P-3).
- **Perfis Motorista e Cliente** (008, P-4).
- **"Desfazer"** nos avisos, exportar e versão de celular.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) O motivo para desativar o acesso de alguém é texto livre (ex.: "Saiu da empresa"). Prefere uma lista fixa, como no ônibus (por exemplo: saiu da empresa, mudou de função, afastado)? — quem responde: Isabela
  - **Resposta (10/10/2026, pela recomendação da demanda):** texto livre, até 200 caracteres. A lista fixa fica para outra demanda, se for pedida.
- [x] **P-2** (bloqueante? não) Quando o perfil de alguém muda, ou o acesso é desativado, a pessoa sai do sistema na hora e precisa entrar de novo. Pode ser assim? — quem responde: Isabela
  - **Resposta (10/10/2026, pela recomendação da demanda):** sim. Saem só as sessões da pessoa naquela empresa (RN-14 e RN-16).
- [ ] **P-3** (bloqueante? não) "Quando um funcionário sai da empresa, quem avisa que ele não deve mais entrar no sistema? Isso acontece no mesmo dia?" (para saber se a desativação precisa de algum aviso ou rotina) — quem responde: diretor do cliente-piloto
  - Continua em aberto. Nada de aviso nem rotina foi feito nesta demanda.

## Notas do analista
- **Tamanho estimado:** M (3 dias, no limite). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. edição simultânea (parte da RN-11, CA-10);
  2. seção "Histórico de alterações" no painel (RN-18, CA-17, CA-18): o histórico continua gravado e consultável pela API;
  3. troca de nome (RN-8, CA-4, CA-5): o nome fica só para leitura.
- **Segurança:** a RN-8 (nome) e a 009 RN-8 (senha) seguem o mesmo princípio: o admin de uma empresa não altera a identidade de quem também está em outra empresa.
- **Revisão de 08/10/2026 (respostas da Isabela na 007):**
  - a tela fica em Cadastros › Usuários, e não em Configurações (008, RN-1);
  - o admin da empresa não vê os vínculos da pessoa com outras empresas (RN-6, RN-8, RN-19; 008, RN-2). A dica do nome deixou de dizer "Esta pessoa também acessa outra empresa". O campo só para leitura ainda permite deduzir isso, sem dizer qual empresa; a pergunta está na P-7 da 008;
  - o histórico mostra o autor só pelo nome; a indicação "admin do sistema" fica gravada (RN-18; 007, RN-13);
  - se a resposta à P-6 da 008 for "só a equipe Movia cadastra", as ações desta demanda também passam a ser só do admin do sistema.
- **Ligação:** reaproveita o modal de desativar, os avisos e o histórico da 006. A 007 define como o autor admin do sistema aparece.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V40** (`V40__editar_desativar_reativar_acesso.sql`, reversível pelo comentário do topo):
  - `vinculo` ganha `versao`, `desativado_em` e `motivo_desativacao` (até 200 caracteres), com a regra "ativo não tem data nem motivo de desativação";
  - `usuario` ganha `versao`, para a edição simultânea do nome (RN-11);
  - `pessoas_da_empresa()` passa a devolver também os vínculos desativados da empresa do contexto, com a data, a situação da conta e a versão da conta (RN-1). Os vínculos inativos de quem tem a marca de admin do sistema ficam de fora (o acesso dele vem da marca);
  - funções novas `SECURITY DEFINER`: `renomear_conta(usuario, versao, nome)` (só para quem tem vínculo ativo na empresa do contexto e só se a versão é a lida) e `empresas_com_vinculo(usuario)` (ativo ou não: onde vai a entrada da troca de nome, RN-17).
- **Módulo `empresas`:** `AcessoDasContas` ganha `encerrarSessoesNaEmpresa(usuario, empresa)`, que apaga só as sessões `usuario:empresa` (RN-14 e RN-16).
- **Módulo `usuarios`:**
  - `Vinculo` com `@Version`, troca de perfil, desativar e reativar;
  - rotas novas, só `ADMINISTRADOR`: `GET /api/usuarios/{id}` (dados do painel "Editar"), `PUT /api/usuarios/{id}`, `POST /api/usuarios/{id}/desativar`, `POST /api/usuarios/{id}/reativar` e `GET /api/usuarios/{id}/historico`;
  - quem pode mexer em quem numa regra só (`QuemEditaUsuario`, na linha de `QuemGeraSenhaProvisoria`): própria conta (RN-9), nome de quem acessa outra empresa só pelo suporte (RN-8), outra empresa só para o admin do sistema (RN-6 e RN-7);
  - o salvamento é uma transação só (RN-11): versões da conta e de cada vínculo conferidas, vínculos de outras empresas gravados no contexto de cada uma (`TrocaDeEmpresa`), histórico em cada empresa (RN-17) e sessões encerradas na empresa da troca de perfil.
- **Frontend:** lista com a coluna e o filtro "Situação", linha esmaecida e o menu "⋯" com "Editar", "Desativar acesso" e "Reativar acesso"; painel "Editar" (nome, e-mail só leitura, acesso às empresas e "Histórico de alterações"); modal "Desativar acesso" com motivo livre.
- **Riscos:** a troca de nome grava histórico em empresas que o admin da empresa não administra (só quando a pessoa tem lá vínculo desativado), pela lista do banco e nunca pelo pedido; o admin da empresa não pode deduzir outras empresas pela edição simultânea (a versão que ele confere é só a da conta e a do vínculo da empresa dele).

## Notas do dev
Branch: `demanda/010-usuarios-editar-desativar-reativar-acesso`. Migração **V40** (`V40__editar_desativar_reativar_acesso.sql`, reversão no comentário do topo). ADR-029 revista e lista de funções da ADR-016 atualizada.

**Como testar manualmente** (seed local, `MOVIA_SEED_SENHA`):
1. Entre como `marcela.bastos@exemplo.com.br` › Cadastros › Usuários: a coluna "Situação" mostra "● Ativo". Abra o "⋯" do Júlio ("Editar", "Gerar nova senha provisória", "Desativar acesso") e o da própria linha (só "Editar") (CA-2).
2. Clique na linha do Júlio: painel "Editar Júlio Ramos", e-mail só para leitura com "O e-mail não muda por aqui." e a linha da Irmãos Lessa. Troque para Manutenção e salve: aviso "(1 mudança)", a lista mostra Manutenção, e o histórico do painel tem "Marcela Bastos · …" com "Perfil: Tráfego → Manutenção". Com o Júlio logado em outro navegador, a próxima ação leva ao login com "Sua sessão terminou. Entre novamente." (CA-3). Salve de novo sem mudar nada: "Nada mudou em Júlio Ramos." (CA-6). Volte o Júlio para Tráfego no fim.
3. "⋯" do Edson › "Desativar acesso": o botão só habilita com motivo. Com "Saiu da empresa", aparece "O acesso de Edson Pires foi desativado.", ele some da lista e o total vira "5 usuários". Filtros › Situação › Desativados: só o Edson, esmaecido, com "– Desativado" e "desde dd/mm/aaaa" (CA-1 e CA-11). Ao entrar como Edson: "Sua conta não tem acesso a nenhuma empresa.". "⋯" › "Reativar acesso": ele volta como Manutenção (CA-14).
4. Dê à Patrícia acesso também à Expresso Vale Sereno (pela equipe Movia, no "Editar" dela). O painel da Marcela mostra o nome só para leitura, com "Para mudar o nome desta pessoa, fale com o suporte Movia.", e só a linha da Irmãos Lessa (CA-5). Como `equipe.movia@exemplo.com.br` na Irmãos Lessa, o "Editar" mostra todas as empresas ativas, com a busca: as com acesso vêm marcadas e não se desmarcam, as desativadas mostram "Acesso desativado", e as outras se marcam com um perfil (CA-8).
5. Edição simultânea: abra o painel do Júlio como Marcela e como equipe Movia; salve primeiro na equipe e depois na Marcela: "Este usuário foi alterado por outra pessoa…" (CA-10). Com a rede cortada (DevTools › Offline), salvar mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." e o painel continua aberto (CA-19).

**Decisões**
- **Rotas**, só para `ADMINISTRADOR`, como na 008: `GET /api/usuarios/{id}` (painel), `PUT /api/usuarios/{id}`, `POST /api/usuarios/{id}/desativar`, `POST /api/usuarios/{id}/reativar` e `GET /api/usuarios/{id}/historico`. A lista ganhou `ativo`, `desativadoEm` e `podeDesativar`. Quem não tem vínculo com a empresa da sessão, ou tem a conta inteira desativada, recebe 404 "Usuário não encontrado.". A exceção é a reativação de quem tem a conta inteira desativada, que recebe o 422 da RN-15.
- **Quem mexe em quem** fica numa classe só, `QuemEditaUsuario`, como a `QuemGeraSenhaProvisoria` da 009 (P-6 (a) e P-7 "sim" da 008). O nome só para leitura também vale para quem tem a marca de admin do sistema, pela mesma razão da 009.
- **Salvar envia o que o painel mostrou:** a versão da conta e, para cada empresa, o perfil e a versão do vínculo (nula para a empresa nova). Uma empresa que não vem no pedido não muda: tirar o acesso é só pela desativação (RN-7). O admin da empresa que envia outra empresa recebe 403 (CA-9).
- **Histórico:**
  - troca de perfil e de nome: `alteracao`, com os campos `perfil` e `nome` (na mesma entrada quando os dois mudam na mesma empresa);
  - acesso novo: `criacao`, com `detalhe.evento` "deu acesso a um usuário que já tinha conta", como na 008;
  - desativação: `desativacao`, com o motivo no campo próprio;
  - reativação: `reativacao`.

  A tela mostra os textos da RN-17. As entradas da 008 e da 009 aparecem como "Cadastrou o usuário com o perfil …", "Deu acesso com o perfil …", "Criou a própria senha" e "Gerou nova senha provisória". A rota do histórico não devolve a indicação "admin do sistema" (RN-18), que continua gravada.
- **[HIPÓTESE]** Editar pela API um acesso desativado recebe 409 "Este acesso está desativado. Reative antes de editar.", como o ônibus desativado (006). Na tela, o "Editar" nem aparece.
- **Esmaecido** como o ônibus desativado (opacidade), e a linha desativada não abre o painel. Sem o filtro Situação, o total conta só os ativos; em "N usuários de M", M também conta só os ativos, como na lista de ônibus.
- **Menu "⋯"** em todas as linhas (antes não aparecia na própria). A ordem é "Editar", "Gerar nova senha provisória", "Desativar acesso"; no desativado, só "Reativar acesso".

**Débitos técnicos**
- A troca de nome não encerra as sessões da pessoa: o topo dela mostra o nome antigo até a próxima entrada.
- O e2e cria a própria pessoa a cada execução, como o da 009, e não muda o Edson, o Júlio nem a Patrícia do seed. Os CAs com essas pessoas ficam cobertos pelos testes de integração, com as mesmas pessoas criadas no banco do teste.
- O teste de integração não usa o relógio fixo dos CAs (08/10/2026, 15:00): o histórico usa a hora do servidor, como na 003. O formato "dd/mm/aaaa, HH:mm" é coberto no teste de componente.
- Os testes do backend com banco não rodaram localmente (Docker parado); rodaram no CI.

**Testes por CA**

| CA | Teste |
|---|---|
| CA-1 | `EditarDesativarReativarTest.ca1_ca2_…`; `usuarios-010.spec.ts` (CA-1 sem filtros e com Desativados; RN-2, ordenação); e2e `usuarios-010.spec.ts` |
| CA-2 | `EditarDesativarReativarTest.ca1_ca2_…`; `usuarios-010.spec.ts` (três casos do CA-2); `lista-de-usuarios.spec.ts` (CA-12 da 009, menu da própria linha); e2e |
| CA-3 | `EditarDesativarReativarTest.ca3_…` (sessão encerrada, "Manutenção" ao entrar, histórico); `usuarios-010.spec.ts` (CA-3 no painel, na lista, no aviso e no histórico); e2e |
| CA-4 | `EditarDesativarReativarTest.ca4_…`; `usuarios-010.spec.ts` (CA-4 e textos do histórico) |
| CA-5 | `EditarDesativarReativarTest.ca5_…` (403 sem citar a outra empresa; a equipe Movia vê as duas e o histórico vai para as duas); `QuemEditaUsuarioTest`; `usuarios-010.spec.ts` (CA-5) |
| CA-6 | `EditarDesativarReativarTest.ca6_…`; `usuarios-010.spec.ts` (CA-6) |
| CA-7 | `EditarDesativarReativarTest.ca7_…`; `QuemEditaUsuarioTest`; `usuarios-010.spec.ts` (RN-5 e CA-7; CA-7 no próprio painel) |
| CA-8 | `EditarDesativarReativarTest.ca8_…` (seleção com as duas empresas, "Equipe Movia" e a indicação gravada); `usuarios-010.spec.ts` (CA-5 e CA-8) |
| CA-9 | `EditarDesativarReativarTest.ca9_…`; `QuemEditaUsuarioTest`; `usuarios-010.spec.ts` (CA-9) |
| CA-10 | `EditarDesativarReativarTest.ca10_…` (perfil e nome); `usuarios-010.spec.ts` (CA-10) |
| CA-11 | `EditarDesativarReativarTest.ca11_…`; `usuarios-010.spec.ts` (CA-11 no modal e no aviso); e2e |
| CA-12 | `EditarDesativarReativarTest.ca12_…` (vazio, espaços, 201 caracteres, sem corpo, 409); `usuarios-010.spec.ts` (CA-12); e2e |
| CA-13 | `EditarDesativarReativarTest.ca13_…` (só a sessão na Irmãos Lessa termina; entra direto na Expresso Vale Sereno) |
| CA-14 | `EditarDesativarReativarTest.ca14_…` (inclui o 409 e a conta desativada); `usuarios-010.spec.ts` (CA-14); e2e |
| CA-15 | `EditarDesativarReativarTest.ca15_…`; a tela "Acesso não autorizado" é a da 008 (`lista-de-usuarios.spec.ts`, CA-2) |
| CA-16 | `EditarDesativarReativarTest.ca16_…` (cinco rotas com 404, nada muda, nenhum histórico) |
| CA-17 | `EditarDesativarReativarTest.ca17_ca18_…` |
| CA-18 | `EditarDesativarReativarTest.ca17_ca18_…` (lista vazia e páginas de 10); `usuarios-010.spec.ts` (CA-18 vazio; carregando, erro e "Tentar de novo"; "Ver mais antigas") |
| CA-19 | `usuarios-010.spec.ts` (CA-19) |

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
