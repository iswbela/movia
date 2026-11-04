---
id: 050f
titulo: Escolher o cliente ao entrar e trocar de cliente pelo menu do nome, sem sair do Movia
status: concluida
prioridade: MVP
depende_de: [050a, 050d]
telas: ["Login: modal de seleção (projeto Login do editor de design, ADR-011; 002)", "Topo: menu do nome do usuário (038), com o bloco do cliente atual e 'Trocar de cliente'"]
perfis: [admin Movia, administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 050f — Escolher e trocar de cliente

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026):
- "No login, sempre deixar o usuário escolher em qual cliente quer entrar (quando tiver mais de um vínculo ativo; com um só, entra direto). Admin Movia escolhe entre todos os clientes ativos."
- "Clicar no nome do usuário, no canto superior direito, abre um menu com 'Trocar de cliente' (só para quem tem mais de um cliente). Mostra o cliente atual em destaque; ao trocar, recarrega a tela inicial com dados, plano e permissões do novo cliente."

Hoje o login já mostra o modal "Selecione a empresa" para quem tem mais de uma empresa (002, ADR-012). Para trocar, a pessoa precisa clicar em "Sair" e entrar de novo. Com a sessão dentro de uma empresa, `GET /api/sessao` não devolve as outras opções.

## Objetivo
Quem acessa mais de um cliente escolhe o cliente ao entrar e troca de cliente pelo menu do nome a qualquer momento, caindo no Início do novo cliente com o menu, as permissões e o plano dele.

## Histórias
- Como admin Movia, quero trocar de cliente pelo menu do nome, para atender vários clientes sem sair e entrar.
- Como pessoa com acesso a dois clientes, quero ver em qual cliente estou e trocar quando precisar.

## Regras de negócio
- **RN-1** **Quem escolhe no login:** quem tem vínculo ativo em mais de um cliente ativo vê o modal de seleção depois da senha (e depois da troca da senha provisória, 009); com um só, entra direto; o admin Movia escolhe entre todos os clientes ativos. Cliente inativo (050d) e vínculo desativado (010) não aparecem. Não há "último cliente" lembrado: o modal aparece em toda entrada. _(fonte: pedido da Isabela; ADR-012)_
- **RN-2** **Termo "cliente".** O modal passa de "Selecione a empresa" para **"Selecione o cliente"**, a busca para "Buscar cliente por nome ou sigla", e o rótulo do menu do nome de "Empresa" para "Cliente". _(fonte: [DECISÃO] seguir o pedido, que usa "cliente" para a empresa que usa o Movia, como em "Clientes do Movia" (046); revê o texto da ADR-012)_
- **RN-3** **Menu do nome** (topo, à direita), de cima para baixo:
  1. bloco **"Cliente"** em destaque: logo (ou o selo da sigla) e o nome do cliente atual;
  2. **"Trocar de cliente"**, só para quem tem mais de um cliente disponível pela RN-1;
  3. o resumo diário (020), como hoje;
  4. "Sair".

  _(fonte: pedido da Isabela; 038)_
- **RN-4** **"Trocar de cliente"** abre o mesmo modal do login, com a mesma busca e ordem, e o cliente atual marcado com o selo "Atual" e sem ação. "Cancelar" ou Esc fecha sem mudar nada. _(fonte: pedido da Isabela)_
- **RN-5** **Ao escolher outro cliente:** a sessão passa para o novo cliente (o identificador da sessão muda, ADR-017), aparece a tela de carregamento do login ("Carregando <nome do cliente>…", 002) e a pessoa cai no **Início** do novo cliente, com logo, sigla, menu, perfis, permissões, plano e o número do sino do novo cliente. Painéis e modais abertos fecham; nada do cliente anterior continua na tela. _(fonte: pedido da Isabela)_
- **RN-6** **Recusa:** se o cliente escolhido ficou inativo ou o vínculo foi desativado no meio do caminho, aparece "Você não tem acesso a esta empresa." (texto da 002, `ErroDeAcesso`), a lista do modal é recarregada e a pessoa continua no cliente atual. _(fonte: 002)_
- **RN-7** **Outras abas.** A sessão vale para o navegador inteiro. Depois de uma troca, uma aba que ainda mostra o cliente anterior não pode gravar nada no cliente novo: toda requisição da tela informa o cliente que ela está mostrando, e o servidor, se for diferente do cliente da sessão, responde 409 "Você trocou de cliente em outra aba." sem gravar; a tela mostra o aviso com o botão "Recarregar". _(fonte: [DECISÃO], para não gravar dado de um cliente em outro)_
- **RN-8** **Opções na sessão:** `GET /api/sessao` passa a dizer, também dentro de um cliente, se há outros clientes disponíveis; a lista do modal vem por uma chamada própria, só quando o modal abre. _(fonte: [HIPÓTESE])_
- **RN-9** **Auditoria:** a troca grava a saída no histórico do cliente anterior e a escolha no histórico do novo (eventos de acesso da 003), com `autor_admin_sistema` para o admin Movia (ADR-021). _(fonte: 003; ADR-019 RN-9)_

## Critérios de aceite
- **CA-1** (um cliente) Dado o Sr. Lessa (só HML), Quando entra, Então cai direto no Início da HML, e o menu do nome mostra o bloco "Cliente · HML · Homologação", sem "Trocar de cliente".
- **CA-2** (vários clientes) Dado a Patrícia com vínculo ativo na HML e na Expresso Vale Sereno (montado no teste), Quando entra, Então vê "Selecione o cliente" com as duas; Quando escolhe a EVS, Então cai no Início da EVS.
- **CA-3** (admin Movia) Dado a Equipe Movia e a Translago Fretamento inativada no teste, Quando entra, Então o modal lista os 7 clientes ativos, sem a Translago.
- **CA-4** (trocar) Dado a Patrícia no Financeiro da HML, Quando abre o menu do nome e clica em "Trocar de cliente", Então vê o modal com a HML marcada "Atual"; Quando escolhe a EVS, Então vê "Carregando Expresso Vale Sereno…" e cai no Início da EVS, com o selo "EVS" no topo, o menu da EVS e o perfil dela na EVS abaixo do nome.
- **CA-5** (permissões e plano do novo cliente) Dado a EVS no Profissional (050e) e a HML no Completo, Quando a Patrícia troca da HML para a EVS, Então Ponto e Financeiro somem do menu e aparece "Medições"; Quando volta para a HML, Então reaparecem.
- **CA-6** (cancelar) Dado o modal de troca aberto, Quando a pessoa aperta Esc ou "Cancelar", Então continua na mesma tela e no mesmo cliente.
- **CA-7** (recusa) Dado o modal de troca aberto pela Patrícia, Quando a Equipe Movia inativa a EVS e a Patrícia escolhe a EVS, Então vê "Você não tem acesso a esta empresa.", a EVS some do modal, e ela continua na HML.
- **CA-8** (outra aba) Dado a Patrícia com duas abas na HML, Quando troca para a EVS na primeira e, na segunda, tenta "Reportar um problema" (ou qualquer gravação), Então recebe o aviso "Você trocou de cliente em outra aba." com "Recarregar", e nada é gravado na EVS nem na HML.
- **CA-9** (celular) Dado a largura de 390 px, Quando a Patrícia toca no avatar do topo, Então vê o mesmo menu, com "Trocar de cliente".
- **CA-10** (auditoria) Dado o CA-4, Quando se consulta o histórico da HML e da EVS, Então a HML tem a saída da Patrícia e a EVS a escolha, com o instante.

## Dados de teste
- Seed local: Sr. Lessa e Patrícia Moura (HML); Equipe Movia (admin do sistema); clientes HML, EVS e Translago Fretamento (TLG).
- Vínculo da Patrícia na EVS e a inativação da TLG: montados nos testes.

## Fora do escopo
- Lembrar o último cliente escolhido.
- Avisar de alterações não salvas antes de trocar (o painel aberto fecha como numa navegação comum).
- Ver dados de dois clientes ao mesmo tempo.

## Perguntas em aberto
- [x] (não bloqueante) "Selecione a empresa" ou "Selecione o cliente"? — [DECISÃO] "cliente" (RN-2), como no pedido; a ADR-012 tinha escolhido "empresa" para não confundir com o cliente do contrato, mas a Plataforma já chama o tenant de "cliente".

## Notas do analista
- **Tamanho:** 2 dias.
- **Arquivos compartilhados:** `casca.html` e `casca.ts` também mudam na 057 (lateral e sino, trilha 3). Esta demanda mexe só no menu do nome.
- **Ligação:** 050d (cliente inativo some), 050e (plano do novo cliente).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend (`empresas`):** `POST /api/sessao/empresa` passa a valer também dentro de um cliente: grava a saída no histórico do anterior, muda o identificador da sessão e grava a escolha no novo (RN-5, RN-9); o cliente atual escolhido de novo não grava nada. `GET /api/sessao/empresas` lista as opções do modal (RN-8), e `GET /api/sessao` traz `trocarCliente`. O `ClienteDaTelaFilter` compara o cabeçalho `X-Movia-Cliente` com o cliente da sessão e responde 409 com `outraAba: true` (RN-7), fora das chamadas `/api/sessao`.
- **Frontend:** o modal `selecao-de-empresa` ganha os textos de "cliente" (RN-2) e o modo de troca (cliente "Atual" sem ação, "Cancelar" e Esc, recusa no modal). A casca mostra o bloco "Cliente" e "Trocar de cliente" no menu do nome, abre o modal, troca, mostra o `mv-carregamento` e abre o Início do novo cliente numa página nova. O interceptor `cliente-da-tela` manda o cabeçalho e mostra o aviso com "Recarregar".

## Notas do dev
- **Branch:** `demanda/050f-escolher-e-trocar-de-cliente`, criada a partir da branch da 050e (PR 126 ainda aberto), porque o CA-5 usa os planos. Entra na `main` depois da 050e.
- **[DECISÃO] Início numa página nova.** Depois da troca, o Início abre com `location.assign('/inicio')`, e não por navegação interna: vários serviços guardam estado fora da tela (filtros e seleções das listas, totais do sino), e assim nada do cliente anterior fica na memória (RN-5). A tela de carregamento aparece até o Início do novo cliente responder.
- **[DECISÃO] O cabeçalho vale para leituras também (RN-7).** Uma aba antiga que só lê também recebe o 409, para não mostrar dados de um cliente misturados com o menu de outro. Um 409 de uma requisição que saiu antes da troca feita na própria aba não mostra o aviso.
- **Login (RN-6):** quando o modal do login recebe "Você não tem acesso a esta empresa.", a lista é relida.
- **CA-3, CA-7 e CA-10** ficam cobertos no `TrocaDeClienteTest` (cliente inativo fora da lista do admin Movia, recusa no meio do caminho e histórico dos dois clientes); CA-1, CA-4, CA-6, CA-8 e CA-9 também no ponta a ponta `trocar-cliente-050f.spec.ts`. CA-2 (Patrícia com dois vínculos) fica no teste do backend. O CA-5 vem da 050e: o menu segue as permissões e o plano da sessão, e a sessão nova vem do cliente novo; não há teste próprio da troca HML → EVS com planos diferentes.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela (09/10/2026): merge na main em 04/11/2026 (#128) com o CI manual verde (backend, frontend e ponta a ponta).
