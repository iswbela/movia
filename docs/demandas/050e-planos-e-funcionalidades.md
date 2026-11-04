---
id: 050e
titulo: Cadastrar os planos com as funcionalidades liberadas e limitar o acesso de cada cliente ao plano dele
status: concluida
prioridade: MVP
depende_de: [050a, 050b, 050d]
telas: ["Sem design: Plataforma › Planos (lista e painel no padrão de Plataforma › Perfis, 050b)", "Plataforma › Clientes (046, 050d): coluna e filtro Plano; campo Plano no cadastro"]
perfis: [admin Movia]
criada_em: 2026-10-27
---

# 050e — Planos e funcionalidades

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026):
- "Cada cliente tem um plano. O plano define as funcionalidades (módulos) liberadas. Acesso efetivo = plano ∩ perfis. O perfil Administrador recebe tudo o que o plano libera e acompanha mudança de plano."
- "Só o admin Movia cadastra e edita planos e funcionalidades."
- "Preços são hipótese; não há cobrança automática. Guardar valor por ônibus e mínimo de ônibus."
- Carga inicial: Essencial (R$ 25/ônibus/mês), Profissional (R$ 45, principal), Completo (R$ 65), Grupo (sob consulta), com as funcionalidades de cada um (RN-9).
- "Regras comerciais só registradas (sem cobrança): mínimo de 10 ônibus, usuários ilimitados, fundador (até 3 empresas, piloto grátis, preço congelado 12 meses), anual com 2 meses grátis, Ponto e Fadiga como adicional do Profissional cobrado por motorista."
- "[DECISÃO sugerida] Irmãos Lessa começa no Completo, para não perder nada do que usa hoje."

Preços e regras comerciais são **hipótese** (não estão em `docs/contexto.md`); o Movia só os guarda e mostra, sem cobrar.

## Objetivo
O admin Movia cadastra os planos (preço de referência, mínimo de ônibus, funcionalidades e observações), escolhe o plano de cada cliente, e cada pessoa do cliente passa a acessar só o que o plano libera e os perfis dela permitem.

## Histórias
- Como admin Movia, quero cadastrar os planos com as funcionalidades de cada um, para vender o Movia em faixas.
- Como admin Movia, quero mudar o plano de um cliente, para liberar ou tirar funcionalidades sem mexer em perfil nenhum.
- Como Administrador do cliente, quero ver tudo o que o meu plano libera, sem configurar nada.

## Regras de negócio
**Funcionalidades**
- **RN-1** **Catálogo de funcionalidades.** É o agrupamento das permissões da 050a (cada permissão pertence a uma funcionalidade). Fixo, entregue com o sistema: uma funcionalidade nova só existe com código. O admin Movia edita o **nome exibido** e a **descrição** de cada uma (rótulo comercial), na seção "Funcionalidades" de Plataforma › Planos; código e permissões não mudam pela tela. **Início** é sempre incluída em todo plano e não pode ser desmarcada. _(fonte: pedido da Isabela; [DECISÃO] "cadastrar funcionalidade" sem código não teria efeito)_
- **RN-2** **Usuários e Configurações** não são funcionalidades de plano: o Administrador e o admin Movia sempre os têm (050a RN-3). _(fonte: 050a)_

**Planos**
- **RN-3** **Onde fica.** Grupo "Plataforma", item **"Planos"**, depois de "Perfis". Só o admin Movia vê e usa; os outros veem "Acesso não autorizado" e recebem 403. _(fonte: pedido da Isabela)_
- **RN-4** **Lista "Planos":** colunas Nome (com o selo "Principal" no plano principal); Preço ("R$ 45,00 por ônibus/mês" ou "Sob consulta"); Mínimo ("10 ônibus" ou "—"); Funcionalidades ("N de T"); Clientes (quantos clientes estão nele); Situação (Ativo, Inativo). Botão "Novo plano". Abaixo, a seção "Funcionalidades" com o catálogo (nome, descrição, planos que a incluem) e "Editar" em cada linha (RN-1). Estados: carregando, erro com "Tentar de novo". _(fonte: [HIPÓTESE])_
- **RN-5** **Painel do plano** (novo ou editar):

  | Campo | Regra |
  |---|---|
  | Nome | obrigatório, 2 a 40 caracteres, único sem diferenciar maiúsculas e acentos ("Já existe um plano com este nome.") |
  | Preço por ônibus/mês | opcional, em reais, maior que zero, formato "R$ 45,00"; vazio = "Sob consulta" |
  | Mínimo de ônibus | opcional, inteiro de 1 a 999 |
  | Plano principal | caixa; marcar um desmarca o outro (no máximo um) |
  | Funcionalidades | caixas do catálogo, Início marcada e travada; pelo menos uma além do Início |
  | Observações comerciais | opcional, até 1.000 caracteres; o que é só registrado (fundador, anual, adicionais) |
  | Situação | Ativo ou Inativo; plano inativo não é oferecido a cliente novo nem na troca, e os clientes que já estão nele continuam |

  Sem exclusão de plano (nada se apaga). _(fonte: pedido da Isabela; [HIPÓTESE] limites)_
- **RN-6** **Mudar as funcionalidades de um plano com clientes** pede confirmação: "3 clientes usam este plano. Eles perdem: Fadiga, Ponto." (só quando algo sai). A mudança vale para todos eles na próxima requisição (050b RN-7). _(fonte: [HIPÓTESE])_
- **RN-7** **Versão:** duas gravações do mesmo plano com a mesma versão: a segunda recebe 409, como no perfil (050b RN-8). _(fonte: padrão)_

**Plano do cliente**
- **RN-8** **Todo cliente tem exatamente um plano.** O cadastro do cliente (046) ganha o campo obrigatório "Plano" (planos ativos; o cliente novo vem com o plano principal escolhido). A lista de clientes ganha a coluna "Plano" e o chip **Plano** (seleção múltipla, com a contagem). _(fonte: pedido da Isabela)_
- **RN-9** **Carga inicial** (gravada pela migração; editável depois pela tela):

  | Plano | Preço | Mínimo | Funcionalidades | Observações comerciais |
  |---|---|---|---|---|
  | Essencial | R$ 25,00 | 10 | Início, Ônibus, Operadores e documentos, Alertas e pendências, Escala, Viagens, Ocorrências, Resumo diário, Importação de planilha, **Clientes, contratos e linhas** (RN-10) | Usuários ilimitados. |
  | Profissional (principal) | R$ 45,00 | 10 | Essencial + Medição com glosas, Relatórios ao cliente, Manutenção, Mapa | Usuários ilimitados. Ponto e Fadiga como adicional, cobrado por motorista (ainda sem cobrança). |
  | Completo | R$ 65,00 | 10 | Profissional + Financeiro, Rentabilidade, Fadiga, Ponto | Usuários ilimitados. |
  | Grupo | sob consulta | — | as do Completo | Vários CNPJs; depende de visão consolidada que ainda não existe. Só cadastro. |

  Em todos, também nas observações: "Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses. Anual: 2 meses grátis. Sem cobrança automática." _(fonte: pedido da Isabela)_
- **RN-10** **Clientes, contratos e linhas no Essencial.** A Escala e as Viagens do Essencial precisam de linhas, e toda linha pertence a um contrato (014d RN-1). Por isso a funcionalidade "Clientes, contratos e linhas" entra no Essencial, e não no Profissional como no pedido. O Profissional se diferencia pela medição, relatórios, manutenção e mapa. _(fonte: [DECISÃO], dependência do código; ver perguntas)_
- **RN-11** **Clientes existentes** começam todos no **Completo**, inclusive a Irmãos Lessa e a Homologação, para ninguém perder nada. _(fonte: decisão sugerida pela Isabela, estendida a todos os clientes já criados)_
- **RN-12** **Mudar o plano do cliente:** no cadastro do cliente, com confirmação quando funcionalidades saem ("Viação Ipê Dourado perde: Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo."). Vale na próxima requisição de cada pessoa do cliente. Nada é apagado. _(fonte: pedido da Isabela; ADR-010)_

**Acesso efetivo**
- **RN-13** **Plano ∩ perfis.** Uma permissão vale para a pessoa só se a funcionalidade dela está no plano do cliente **e** algum perfil da pessoa a tem. O Administrador e o admin Movia têm todas as permissões das funcionalidades do plano (050a RN-6 e RN-7). Os perfis não mudam quando o plano muda: a permissão fica guardada no perfil e volta a valer se a funcionalidade voltar. _(fonte: pedido da Isabela)_
- **RN-14** **Fora do plano na tela e na API:** o menu, a barra do celular, os cartões do Início, os botões e as abas da funcionalidade somem; quem abre o endereço direto vê "Esta funcionalidade não faz parte do plano do seu cliente." e "Fale com a equipe Movia para mudar de plano."; a API responde 403 com o mesmo título. A sessão (`GET /api/sessao`) passa a trazer as funcionalidades do plano. _(fonte: [HIPÓTESE] textos)_
- **RN-15** **Medições sem Financeiro.** Com "Medição com glosas" e sem "Financeiro" (Profissional), o menu mostra o item **"Medições"** (ícone do Financeiro), que abre `/financeiro/medicoes`; com Financeiro, continua o item "Financeiro" (030a). _(fonte: [DECISÃO]: hoje as medições só abrem pelo Financeiro, 030a RN-1)_
- **RN-16** **Integração da fadiga** de cliente sem a funcionalidade Fadiga recusa os eventos com 403 "Funcionalidade fora do plano." _(fonte: [DECISÃO], como o cliente inativo da 050d)_

**Auditoria**
- **RN-17** Criar e editar plano e editar funcionalidade: registro da plataforma com quem, quando e antes → depois (como `admin_do_sistema_registro`, ADR-037). Mudar o plano de um cliente: histórico do próprio cliente (entidade `empresa`), "Plano: Completo → Profissional", autor "Equipe Movia". _(fonte: 003; ADR-037)_

## Critérios de aceite
- **CA-1** (acesso) Dado a Marcela (Administrador da HML), Quando abre `/plataforma/planos` ou chama as rotas de planos, Então vê "Acesso não autorizado" e recebe 403.
- **CA-2** (carga inicial) Dado o banco depois da migração, Quando a Equipe Movia abre Planos, Então vê Essencial, Profissional ("Principal"), Completo e Grupo com os preços "R$ 25,00 por ônibus/mês", "R$ 45,00 por ônibus/mês", "R$ 65,00 por ônibus/mês" e "Sob consulta", o mínimo "10 ônibus" nos três primeiros e as funcionalidades da RN-9; a coluna Clientes do Completo mostra 8.
- **CA-3** (ninguém perde nada) Dado o banco do seed, Quando a migração roda, Então a matriz de acesso do CA-1 da 050a continua a mesma para todos os perfis em todos os clientes.
- **CA-4** (plano ∩ perfis) Dado a HML mudada para o Profissional, Quando a Patrícia (Administrativo) navega, Então não vê Financeiro nem Ponto no menu, vê "Medições" e a abre; `GET /api/ponto/...` responde 403 "Esta funcionalidade não faz parte do plano do seu cliente."; abrir `/ponto` mostra a mesma frase com "Fale com a equipe Movia para mudar de plano.".
- **CA-5** (Administrador acompanha o plano) Dado a HML no Profissional, Quando a Marcela entra, Então não vê Fadiga, Ponto, Financeiro nem Rentabilidade; Quando a HML volta para o Completo, Então ela volta a ver tudo, sem mudar nenhum perfil, e os dados de ponto e fadiga estão lá.
- **CA-6** (perfil guarda a permissão) Dado o Tráfego com `acessar_fadiga` e a HML no Profissional, Quando o Júlio entra, Então não vê Fadiga; Quando a HML volta ao Completo, Então ele volta a ver.
- **CA-7** (mudar o plano do cliente) Dado a Equipe Movia no cadastro da Viação Ipê Dourado (Completo), Quando escolhe Profissional, Então aparece "Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo."; Quando confirma, Então a lista de clientes mostra Profissional, e o histórico da VIP tem "Plano: Completo → Profissional".
- **CA-8** (painel e validações) Dado o painel "Novo plano", Quando salva sem nome, com o nome "essencial", com o preço "0" ou só com o Início marcado, Então aparecem as mensagens dos campos e nada é gravado. Início está marcado e não pode ser desmarcado. Marcar "Plano principal" num plano desmarca o do Profissional.
- **CA-9** (mudar funcionalidades de plano com clientes) Dado o Completo com 8 clientes, Quando a Equipe Movia desmarca Fadiga, Então vê "8 clientes usam este plano. Eles perdem: Fadiga." e, ao confirmar, ninguém desses clientes vê Fadiga na próxima navegação.
- **CA-10** (filtro por plano) Dado a VIP no Profissional e o resto no Completo, Quando a Equipe Movia filtra Plano = Profissional, Então só a VIP aparece, com "1 cliente de 8".
- **CA-11** (cliente novo) Dado a Equipe Movia, Quando abre "Novo cliente", Então o campo Plano vem com o Profissional; Planos inativos não aparecem na escolha.
- **CA-12** (funcionalidade: nome exibido) Dado a Equipe Movia, Quando renomeia "Operadores e documentos" para "Equipe e documentos", Então o novo nome aparece nos painéis de plano e de perfil (050b); o código e as permissões não mudam.
- **CA-13** (integração) Dado a HML no Profissional, Quando a integração da fadiga envia um evento com a chave da HML, Então recebe 403 e nada é gravado.
- **CA-14** (auditoria) Dado o CA-8 e o CA-12, Então o registro da plataforma tem quem e quando, com antes → depois.

## Dados de teste
- Seed local: Equipe Movia; Marcela Bastos, Patrícia Moura, Júlio Ramos (HML); os 8 clientes (HML, IML, VIP, EVS, RQT, FPC, TLG, CNV).
- A massa da HML tem ponto (AFD fictício da 047a) e fadiga (045): servem para o CA-5 conferir que os dados voltam.
- Chave de integração da fadiga da HML: criada no teste.

## Fora do escopo
- Cobrança, fatura, boleto, cálculo do valor mensal, limite de usuários ou de ônibus.
- Adicionais por cliente (ex.: Ponto e Fadiga no Profissional): só ficam nas observações.
- Visão consolidada do plano Grupo.
- Esconder seções das Configurações de funcionalidades fora do plano (fica para depois da 056).
- Personalizar plano por cliente.

## Perguntas em aberto
- [x] (não bloqueante) "Clientes e contratos" fica no Profissional, como no pedido? — [DECISÃO] vai para o Essencial (RN-10), porque sem contrato não há linha, e sem linha não há escala nem viagem. A Isabela pode mudar a carga depois pela tela, se preferir outro corte comercial.
- [x] (não bloqueante) Em que plano começam os clientes que já existem? — [DECISÃO] todos no Completo (RN-11), como sugerido para a Irmãos Lessa.
- [x] (não bloqueante) Ponto e Fadiga como adicional do Profissional viram configuração? — [DECISÃO] não nesta versão: ficam registrados nas observações do plano.

## Notas do analista
- **Tamanho:** 3 dias.
- **Risco:** o menu de quem tem Medição sem Financeiro (RN-15) e os links internos para a Rentabilidade (gaveta do contrato, 030c) precisam respeitar o plano.
- **Configurações (056):** as seções de Jornada (Ponto) e Preventiva (Manutenção) continuam visíveis ao Administrador mesmo fora do plano; esconder fica para uma demanda curta depois da 056, para não cruzar trilhas.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V80, migração nova):** tabelas da plataforma, sem `empresa_id` (como `usuario` e `admin_do_sistema_registro`): `funcionalidade` (código fixo, nome exibido, descrição, ordem), `plano` (nome, preço por ônibus `numeric(14,2)`, mínimo de ônibus, principal, situação, observações, versão), `plano_funcionalidade` e `plataforma_registro` (quem, quando, antes → depois dos planos e das funcionalidades). A aplicação só lê as três primeiras; gravar passa por funções privilegiadas que conferem de novo que o autor é admin do sistema (`gravar_plano`, `gravar_funcionalidade`, `definir_plano_da_empresa`) e gravam o registro. `empresa.plano_id` obrigatório: carga da RN-9, clientes existentes no Completo (RN-11), gatilho que dá o plano principal à empresa criada sem plano. `clientes_por_plano()` conta os clientes de cada plano sem abrir o RLS da empresa.
- **Backend `empresas`:** `Funcionalidade` ganha Início e o código; `PlanosDoMovia` (API pública: ler e gravar planos e funcionalidades, plano da empresa do contexto). O acesso efetivo passa a ser plano ∩ perfis em `AcessosJdbc` (o catálogo do Administrador e do admin Movia fica limitado ao plano), e o `Acesso` e a sessão trazem as funcionalidades do plano. O 403 de uma rota cuja permissão está fora do plano sai com o título "Esta funcionalidade não faz parte do plano do seu cliente." (`RespostasDeSeguranca`, pela expressão do `@PreAuthorize`).
- **Backend `plataforma`:** `PlanosController` (`/api/plataforma/planos`, só admin Movia) e `ServicoDePlanos` (validações da RN-5, versão, principal único, quem perde o quê). Clientes: campo `plano` no cadastro e na edição, histórico "Plano: antes → depois" no cliente. Perfis: o catálogo usa o nome exibido das funcionalidades.
- **Backend `fadiga`:** a integração recusa com 403 "Funcionalidade fora do plano." a chave de cliente sem Fadiga.
- **Frontend:** Plataforma › Planos (lista, painel do plano e seção Funcionalidades com edição do nome e da descrição), item no menu depois de Perfis; Clientes com coluna e chip Plano e o campo Plano no cadastro, com a confirmação de quem perde; o item "Medições" no menu sem Financeiro (RN-15); o estado "sem permissão" mostra a frase do plano quando a tela é de funcionalidade fora dele.
- **Riscos:** consulta a mais por requisição (o plano junto dos perfis, numa consulta só); a matriz de acesso (050a) precisa continuar igual com todos no Completo; telas que abrem outra funcionalidade por link (gaveta do contrato → Rentabilidade) seguem as permissões, que já vêm cortadas pelo plano.
## Notas do dev
**Como testar à mão (seed local):**
1. Entre como Equipe Movia na HML e abra Plataforma › Planos (depois de Perfis): Essencial (R$ 25,00 por ônibus/mês, 10 ônibus, 10 de 18), Profissional ("Principal", R$ 45,00, 14 de 18), Completo (R$ 65,00, 18 de 18, 8 clientes) e Grupo ("Sob consulta", "—"). Abaixo, as 18 funcionalidades com os planos que as incluem e "Editar".
2. "Novo plano": salvar vazio mostra "Informe o nome" e "Escolha pelo menos uma funcionalidade além do Início."; "essencial" dá "Já existe um plano com este nome."; preço "0" dá "Informe um preço maior que zero."; o Início fica marcado e travado. Marcar "Plano principal" avisa "O Profissional deixa de ser o principal.".
3. Abra o Completo, desmarque Fadiga e salve: aparece "8 clientes usam este plano. Eles perdem: Fadiga."; "Confirmar" grava, e ninguém dos 8 clientes vê Fadiga na próxima tela. Marque de novo para voltar.
4. Em Plataforma › Clientes, a coluna e o chip Plano; abra a Viação Ipê Dourado, escolha Profissional: aparece "Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo."; "Salvar" pede confirmação ("Mudar o plano"). Filtre Plano = Profissional: só a VIP, "1 cliente de 8". "Novo cliente" vem com o Profissional; planos inativos não aparecem.
5. Mude a HML para o Profissional e entre como Patrícia: o menu mostra "Medições" (ícone do Financeiro) no lugar de "Financeiro", sem Ponto e sem Fadiga; `/ponto` mostra "Esta funcionalidade não faz parte do plano do seu cliente." e "Fale com a equipe Movia para mudar de plano.". Volte a HML para o Completo.

**Testes por CA:**
- CA-1: `PlanosComOSeedTest.ca1_soOAdminMoviaUsaPlanos`; `MatrizDeAcessoTest` com as 6 rotas novas só para o admin Movia; `planos-050e.spec.ts` "CA-1"; e2e `planos-050e.spec.ts` "050e CA-1".
- CA-2: `PlanosComOSeedTest.ca2_cargaInicial_…` (preços, mínimos, principal, funcionalidades da RN-9, 8 clientes no Completo, nomes do catálogo); `planos-050e.spec.ts` "CA-2 e RN-4" e "RN-4"; e2e "050e CA-2".
- CA-3: `PlanosComOSeedTest.ca3_aMigracaoPoeTodosNoCompleto_…` (os 8 no Completo; o admin Movia com o catálogo inteiro em cada cliente) e `MatrizDeAcessoTest` (a matriz da 050a igual, só com as rotas novas acrescentadas).
- CA-4: `PlanosComOSeedTest.ca4_patriciaNoProfissional_…` (403 com "Esta funcionalidade não faz parte do plano do seu cliente." em `/api/ponto` e `/api/financeiro`; `/api/medicoes` 200); `planos-050e.spec.ts` "CA-4 e RN-14" e "CA-4, CA-5 e RN-15"; e2e "050e CA-4".
- CA-5: `PlanosComOSeedTest.ca5_administradorAcompanhaOPlano_eOsDadosVoltam` (permissões, 403 do plano, Usuários e Configurações continuam; contagens de fadiga, ponto, perfis e contas iguais depois); `AcessoTest.rn13_050e_…`; `planos-050e.spec.ts` "CA-4, CA-5 e RN-15".
- CA-6: `PlanosComOSeedTest.ca6_oPerfilGuardaAPermissaoForaDoPlano`; `AcessoTest.rn13_050e_…`.
- CA-7: `PlanosComOSeedTest.ca7_ca10_…` (lista com Profissional e histórico "plano: Completo → Profissional" com "Equipe Movia"); `planos-050e.spec.ts` "CA-7 e RN-12"; e2e "050e CA-7 e CA-10".
- CA-8: `PlanosComOSeedTest.ca8_ca14_…` (as quatro recusas sem gravar nada; o Início entra sempre; o principal novo desmarca o Profissional); `planos-050e.spec.ts` "CA-8".
- CA-9: `PlanosComOSeedTest.ca9_rn7_…` (8 clientes; Júlio e a IML sem Fadiga na próxima requisição; 409 da versão velha); `planos-050e.spec.ts` "CA-9 e RN-6".
- CA-10: `planos-050e.spec.ts` "CA-10 e RN-8"; `PlanosComOSeedTest.ca7_ca10_…` (o plano na lista); e2e "050e CA-7 e CA-10".
- CA-11: `PlanosComOSeedTest.ultimo_ca11_…` (sem plano: Profissional; plano inativo recusado no cadastro e na edição; o plano no histórico da criação); `ClientesApiTest.ca9_050a_…` (o Administrador do cliente novo tem as permissões do Profissional); `planos-050e.spec.ts` "CA-11" e "CA-7 e RN-12" (inativo fora da escolha).
- CA-12: `PlanosComOSeedTest.ca12_ca14_…` (o nome novo no catálogo dos perfis e dos planos; código e permissões iguais); `planos-050e.spec.ts` "CA-12".
- CA-13: `PlanosComOSeedTest.ca13_integracaoDaFadigaDeClienteSemFadigaRecebe403ENadaEGravado`.
- CA-14: `PlanosComOSeedTest.ca8_ca14_…` e `ca12_ca14_…` (`movia.plataforma_registro` com autor, instante e antes → depois); `PlanosComOSeedTest.soAsFuncoesGravamPlanos_eSoOAdminDoSistema` (a aplicação não grava as tabelas nem lê o registro direto; a função recusa quem não é admin do sistema).

**Decisões:**
- [DECISÃO] Plano ∩ perfis é calculado na leitura do acesso de cada requisição (a mesma consulta da 050a, mais as funcionalidades do plano, numa transação só): o catálogo do Administrador e do admin Movia fica limitado ao plano, e as permissões dos perfis de fora do plano não valem, mas continuam gravadas. Todas as regras por permissão (menu, botões, cartões do Início, resumo diário, links para a Rentabilidade) seguem sozinhas.
- [DECISÃO] O 403 de funcionalidade fora do plano sai da camada de segurança: quando todas as permissões citadas na regra recusada (o `@PreAuthorize`) são de funcionalidades fora do plano, o título é "Esta funcionalidade não faz parte do plano do seu cliente." e o detalhe "Fale com a equipe Movia para mudar de plano."; senão, o 403 de sempre.
- [DECISÃO] Na tela, o estado "sem permissão" de cada tela (o componente que todas usam) diz a frase do plano quando o endereço é de uma funcionalidade fora dele (`nucleo/funcionalidades.ts`); a sessão passa a trazer `funcionalidades`.
- [DECISÃO] As tabelas de planos e funcionalidades são da plataforma, sem `empresa_id` (como `usuario`): a aplicação só lê; gravar passa por funções que conferem de novo o admin do sistema e gravam `movia.plataforma_registro` (RN-17). Os ids dos 4 planos da carga são fixos (o seed usa o do Completo).
- [DECISÃO] Empresa criada sem plano (primeiro acesso, seed, direto no banco) nasce no plano principal, por gatilho; pela tela, o plano escolhido. As empresas de teste (`BancoComoDono`) nascem no Completo, para os testes de cada módulo não dependerem do plano.
- [DECISÃO] Mudar o plano do cliente vai no mesmo "Salvar" dos dados do cliente (campo `plano` no pedido); sem plano no pedido, o atual fica. A confirmação de quem perde é da tela.
- [DECISÃO] Ordem da lista de planos: por preço, "Sob consulta" por último, e nome.
- [DECISÃO] (nova, conservadora) O plano principal precisa estar ativo ("O plano principal precisa estar ativo."), para o cliente novo nunca vir com um plano que não é oferecido.
- [DECISÃO] (nova, conservadora) A coluna Clientes conta os clientes ativos e inativos (CA-2 conta 8 no Completo).
- [DECISÃO] A integração da fadiga confere o plano depois da chave: chave válida de cliente sem Fadiga recebe 403 "Funcionalidade fora do plano." antes de qualquer gravação.

**Débitos técnicos:**
- Sem design próprio para Plataforma › Planos: lista e painel no padrão de Perfis (050b); vale revisar com o editor de design.
- As seções de Jornada (Ponto) e Preventiva (Manutenção) das Configurações continuam visíveis fora do plano (fora do escopo, ver Notas do analista).
- `Acesso.completo()` (cálculos da empresa, como a conferência de prazos) não olha o plano: os alertas que dele saem são filtrados depois pelas permissões de cada pessoa.
- `gaveta-do-aviso.spec.ts` ("CA-2/RN-2 e RN-4: um link dentro do Movia abre a gaveta…") falhou uma vez por tempo na rodada completa dos testes do frontend e passou sozinho; não é desta demanda.

**Verificação (30/10/2026):** `scripts/verificar.sh` completo, com portas próprias: backend `./mvnw verify` verde; frontend lint, 1.424 testes e build verdes; ponta a ponta com 171 de 173 na primeira tentativa e as 2 restantes (`inicio.spec.ts` "em 375 px…" e `motoristas.spec.ts` "051a CA-2…") verdes na nova tentativa (flaky, telas que esta demanda não toca); os 4 e2e da 050e passaram.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela (09/10/2026): merge na main em 04/11/2026 (#126, junto com o #128) com o CI manual verde (backend, frontend e ponta a ponta).
