---
id: 050a
titulo: Trocar os perfis fixos por permissões, com perfis padrão em cada cliente, sem ninguém perder acesso
status: pronta
prioridade: MVP
depende_de: [008, 010, 046]
telas: ["Sem tela nova. Muda o rótulo 'Admin da empresa' para 'Administrador' em Usuários, no topo e no 'Para' dos avisos"]
perfis: [admin Movia, administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 050a — Permissões no lugar dos perfis fixos

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela em 27/10/2026 (pacote 050): "Permissões granulares e gerenciáveis, ex.: `acessar_manutencao`, `gerar_os`. [...] Perfil = conjunto de permissões; cada cliente tem sua lista de perfis. [...] Todo usuário tem pelo menos um perfil por cliente, podendo ter vários. [...] Migrar os perfis atuais (os de 008) para o modelo novo sem ninguém perder acesso."

Hoje o perfil é um valor fixo no vínculo (`administrador`, `diretor`, `administrativo`, `trafego`, `manutencao`, `motorista`, `cliente`; enum `empresas.Perfil`), um só por empresa (unicidade `empresa_id, usuario_id` no `vinculo`). Quem pode o quê está escrito no código: cerca de 100 `@PreAuthorize(hasAnyRole(...))` em ~30 controladores, regras por perfil dentro dos serviços (Início, solução sugerida, afastar pelo alerta, importação, ocorrências e pendências para a manutenção, resumo diário) e ~100 comparações com o código do perfil em ~30 arquivos do frontend.

Esta demanda é a fundação do pacote 050: troca a pergunta "qual é o perfil?" por "tem a permissão?", sem mudar o que cada pessoa vê. As telas de perfis (050b), de usuários (050c), de clientes (050d) e de planos (050e) vêm depois.

**Papéis (pedido da Isabela):**
- **Admin Movia** = quem tem a marca de admin do sistema (ADR-021, ADR-037). Acesso total, em todos os clientes.
- **Administrador do cliente** = quem tem o perfil **Administrador** naquele cliente. Acesso completo só nele. Não é admin Movia.
- **Usuário comum** = acessa só o que os perfis dele permitem.

## Objetivo
Cada tela, botão e rota da API passa a ser liberado por permissão; cada cliente tem os perfis padrão com as permissões que reproduzem o acesso de hoje; o vínculo aceita vários perfis; e todos os usuários existentes continuam vendo e fazendo exatamente o que faziam.

## Histórias
- Como Isabela, quero que o acesso dependa de permissões, para depois montar perfis sob medida sem mexer no código.
- Como usuário do Movia, quero continuar entrando e trabalhando como antes, sem perceber a troca.

## Regras de negócio
- **RN-1** **Catálogo de permissões.** É fixo, entregue com o sistema: uma permissão só existe se o código a confere. Cada permissão pertence a **uma** funcionalidade (a 050e usa a funcionalidade para o plano). Código em `snake_case`, rótulo e descrição em pt-BR. Carga inicial (a coluna "Perfis padrão" reproduz o acesso de hoje; o Administrador recebe todas):

  | Funcionalidade | Permissão | Libera | Perfis padrão com ela |
  |---|---|---|---|
  | Ônibus | `acessar_onibus` | lista e ficha do ônibus (abas Documentos, Problemas e consertos, Custos) | Diretor, Administrativo, Tráfego, Manutenção |
  | Ônibus | `editar_onibus` | novo, editar, desativar, reativar e documentos do ônibus (inclusive "Anexar" pelo alerta) | — |
  | Operadores | `acessar_operadores` | lista e ficha dos motoristas, documentos e ausências (ver); ver o motorista em avisos, ocorrências, alertas e na escolha do "Reportar um problema" | Diretor, Administrativo, Tráfego |
  | Operadores | `editar_operadores` | novo, editar, desativar, reativar e documentos do motorista | — |
  | Operadores | `registrar_ausencias` | lançar e cancelar folga, férias e afastamento; "Afastar" pelo alerta | Diretor, Tráfego |
  | Operadores | `mostrar_dados_sensiveis` | "Mostrar" CPF, CNH, RENAVAM, chassi e laudo (ADR-020) | todos os perfis que hoje veem o dado |
  | Alertas e pendências | `acessar_alertas` | Alertas, sino, painel do aviso | Diretor, Administrativo, Tráfego, Manutenção |
  | Alertas e pendências | `reportar_problema` | "Avisar um problema" (vira "Reportar um problema" na 058) | Diretor, Administrativo, Tráfego, Manutenção |
  | Alertas e pendências | `tratar_avisos` | assumir, trocar responsável, resolver, cancelar aviso | Diretor, Administrativo, Tráfego, Manutenção |
  | Alertas e pendências | `conferir_prazos` | "Conferir agora" (017b) | Diretor |
  | Escala | `acessar_escala` | Escala do dia | Diretor, Administrativo, Tráfego |
  | Escala | `alterar_escala` | trocar, aplicar sugestão, enviar alterações | Diretor, Tráfego |
  | Viagens | `acessar_viagens` | Viagens e a aba Viagens do ônibus | Diretor, Administrativo, Tráfego |
  | Viagens | `alterar_viagens` | criar, editar, corrigir, cancelar, não realizada, excluir, confirmar realizadas | Diretor, Tráfego |
  | Ocorrências | `acessar_ocorrencias` | Ocorrências | Diretor, Administrativo, Tráfego, Manutenção |
  | Resumo diário | `receber_resumo_diario` | a escolha no menu do nome e o e-mail do resumo | Diretor, Administrativo, Tráfego, Manutenção |
  | Importação de planilha | `importar_planilhas` | importar planilha de ônibus e de motoristas | — |
  | Clientes e contratos | `acessar_clientes` | Clientes e linhas: clientes, contratos, linhas, pontos, escala padrão, passageiros | Diretor, Administrativo, Tráfego |
  | Clientes e contratos | `editar_contratos` | criar, editar e encerrar clientes e contratos | Diretor, Administrativo |
  | Clientes e contratos | `editar_linhas` | criar e editar linhas, pontos e escala padrão | Diretor, Tráfego |
  | Medição | `acessar_medicoes` | lista e detalhe das medições | Diretor, Administrativo |
  | Medição | `conduzir_medicoes` | conferência, abono de glosa, prévia, envio, aprovação, nota fiscal | Diretor, Administrativo |
  | Relatórios | `acessar_relatorios` | Relatórios do mês por cliente | Diretor, Administrativo, Tráfego |
  | Manutenção | `acessar_manutencao` | Manutenção (quadro e plano) | Diretor, Administrativo, Tráfego, Manutenção |
  | Manutenção | `gerar_os` | abrir, editar, mover, concluir, cancelar e reabrir OS; "Abrir conserto"; "Gerar OS" pelo alerta | Diretor, Manutenção |
  | Mapa | `acessar_mapa` | Mapa | Diretor, Administrativo, Tráfego |
  | Financeiro | `acessar_financeiro` | Financeiro (visão, contas, caixa) | Diretor, Administrativo |
  | Financeiro | `lancar_contas` | lançar, editar, baixar e cancelar contas; cobrança pelo WhatsApp | Diretor, Administrativo |
  | Rentabilidade | `acessar_rentabilidade` | Rentabilidade (seção do Financeiro e gaveta do contrato) | Diretor, Administrativo |
  | Fadiga | `acessar_fadiga` | Fadiga: lista, evento e descanso | Diretor, Administrativo, Tráfego |
  | Fadiga | `tratar_fadiga` | tratar o evento | Diretor, Tráfego |
  | Ponto | `acessar_ponto` | Ponto e espelho | Diretor, Administrativo |
  | Ponto | `ajustar_ponto` | importar o arquivo do relógio e ajustar batidas | Administrativo |
  | Ponto | `fechar_mes_do_ponto` | fechar o mês | Administrativo |
  | Ponto | `reabrir_mes_do_ponto` | reabrir o mês | — |

  _(fonte: pedido da Isabela; matriz levantada dos `@PreAuthorize` e das regras por perfil do código em 27/10/2026)_
- **RN-2** **A matriz manda menos que o código de hoje.** Se, ao trocar uma regra, o dev encontrar no código um acesso diferente da coluna "Perfis padrão", vale o código (ninguém ganha nem perde acesso) e a tabela é corrigida nas notas do dev. _(fonte: pedido da Isabela, "sem ninguém perder acesso")_
- **RN-3** **Fora do catálogo, exclusivos do Administrador:** Usuários (008, 010) e Configurações (035). Não são permissões atribuíveis: só o perfil Administrador e o admin Movia os veem. Início não tem permissão: todo usuário da gestão vê, com os cartões que as permissões dele liberam. _(fonte: pedido da Isabela, "a tela Usuários aparece só para o admin Movia e para o admin do cliente"; [DECISÃO] Configurações segue a mesma regra de hoje)_
- **RN-4** **Perfis padrão em cada cliente.** Cada cliente (empresa) tem a sua lista de perfis, isolada por empresa. Todo cliente, inclusive os que forem criados depois, nasce com:

  | Perfil | Código | Observação |
  |---|---|---|
  | Administrador | `administrador` | todas as permissões; não pode ser editado nem removido (RN-6) |
  | Diretor | `diretor` | permissões da RN-1 |
  | Administrativo | `administrativo` | permissões da RN-1 |
  | Tráfego | `trafego` | permissões da RN-1 |
  | Manutenção | `manutencao` | permissões da RN-1 |
  | Motorista | `motorista` | sem permissão da gestão (app do motorista, fase 2); não aparece nas escolhas |
  | Cliente | `cliente` | sem permissão da gestão (portal do cliente, fase 2); não aparece nas escolhas |

  Os códigos não mudam, porque o "Para" dos avisos usa `manutencao` ("Oficina") e `trafego` ("Tráfego") como destinatário de grupo (016b). _(fonte: pedido da Isabela; 008 RN-10; 016b)_
- **RN-5** **Vários perfis por cliente.** O acesso de uma pessoa a um cliente continua sendo um vínculo (ativo ou desativado, 010), e o vínculo passa a ter **um ou mais** perfis. Nunca zero. As permissões efetivas da pessoa no cliente são a **união** das permissões dos perfis dela. _(fonte: pedido da Isabela)_
- **RN-6** **Perfil Administrador.** Tem todas as permissões do catálogo (na 050e, todas as que o plano libera) e os exclusivos da RN-3. Não guarda lista de permissões: o "tudo" é calculado, então uma permissão nova do catálogo chega a ele sozinha. Não pode ser editado, removido nem renomeado. _(fonte: pedido da Isabela)_
- **RN-7** **Admin Movia.** Em qualquer cliente ativo em que entrar, tem as mesmas permissões do perfil Administrador, mais a Plataforma (046). Não precisa de vínculo. _(fonte: pedido da Isabela; ADR-021; [DECISÃO] "acesso total" = o mesmo do Administrador do cliente, para ver o que o cliente vê)_
- **RN-8** **Migração sem perda.** Cada vínculo existente (ativo ou desativado) passa a ter exatamente um perfil: o perfil padrão do mesmo código que ele tinha. Nada é apagado; o vínculo desativado continua desativado e volta com o mesmo perfil ao ser reativado (010). Depois da migração, para cada pessoa e cliente, o conjunto de telas, botões e rotas liberados é o mesmo de antes. Vale para o banco local (seed), para a demonstração publicada (048, 049) e para qualquer banco já em uso. _(fonte: pedido da Isabela)_
- **RN-9** **A sessão carrega as permissões.** Ao entrar num cliente, a sessão passa a dizer: os perfis da pessoa (código e rótulo), as permissões efetivas, se ela é Administrador do cliente e se é admin Movia. O frontend esconde menu, botões e ações pelas permissões; a API recusa com 403 em `ProblemDetail` pt-BR (o texto que já existe: "Seu perfil não tem acesso a esta área.") qualquer chamada sem a permissão, mesmo que a tela tenha sido contornada. _(fonte: 007 RN-10; 008 RN-1)_
- **RN-10** **Regras por perfil viram regras por permissão**, inclusive as que não são `@PreAuthorize`:
  - "a manutenção não vê dados de motorista" (ocorrências, pendências, alertas, Reportar um problema) passa a ser "quem não tem `acessar_operadores` não vê dados de motorista";
  - cartões do Início, o que cada um vê no Alertas e na solução sugerida, "Afastar" pelo alerta, importação de planilha, "Gerar OS", "Conferir agora";
  - resumo diário: a fotografia do Início de cada pessoa segue as permissões efetivas dela (pessoas com as mesmas permissões podem dividir a mesma fotografia); ligado por padrão para quem tem o perfil Administrador ou Diretor (020, RN-2).

  _(fonte: código em 27/10/2026)_
- **RN-11** **Rótulo.** "Admin da empresa" passa a ser "Administrador" em toda a interface (Usuários, topo, "Para" dos avisos, histórico novo). O topo mostra, abaixo do nome, os perfis da pessoa no cliente separados por " · " (ex.: "Tráfego"); para o admin Movia continua "Admin do sistema" (a 050c troca o termo). _(fonte: pedido da Isabela, "perfil Administrador")_
- **RN-12** **Cadastro e edição de usuários nesta demanda** continuam com um perfil por cliente na tela (o seletor da 008 e da 010), gravando-o como o único perfil do vínculo. Os vários perfis na tela entram na 050b. Trocar o perfil continua encerrando as sessões da pessoa naquele cliente (010). _(fonte: corte desta demanda)_
- **RN-13** **Auditoria.** A criação dos perfis padrão de cada cliente e a migração de cada vínculo entram no histórico do cliente, com o autor "Sistema" e a tarefa "migração 050a"; trocar o perfil de uma pessoa continua registrando "Perfil: antes → depois" (010). _(fonte: 003; ADR-019)_

## Critérios de aceite
Dados: seed local (HML com a massa, IML vazia, as outras 6 empresas fictícias; ADR-038).

- **CA-1** (matriz sem perda) Dado o banco do seed antes e depois da migração, Quando um teste percorre, para cada perfil padrão (Administrador, Diretor, Administrativo, Tráfego, Manutenção, Cliente) e para o admin Movia, todas as rotas da API da gestão, Então cada rota responde com o mesmo status de autorização (liberada ou 403) antes e depois. O teste guarda a matriz esperada num arquivo legível, que serve de base para a 050b.
- **CA-2** (menu) Dado cada usuário do seed na HML (Sr. Lessa, Patrícia Moura, Júlio Ramos, Edson Pires, Marcela Bastos) e a Equipe Movia, Quando entram, Então o menu lateral e a barra do celular mostram exatamente os mesmos itens de antes da demanda.
- **CA-3** (botões) Dado o Júlio (Tráfego), Quando abre a ficha do ônibus 1005, Então não vê "Editar" nem "⋯", vê "Avisar um problema"; Quando abre a Escala do dia, Então vê as ações de troca. Dado o Edson (Manutenção), Quando abre a ficha do 1005, Então vê "Abrir conserto"; Quando abre Ocorrências, Então não vê nome de motorista. Dado a Patrícia (Administrativo), Quando abre Ponto, Então vê "Importar arquivo do relógio" e "Fechar o mês", e não vê "Reabrir mês" num mês fechado.
- **CA-4** (API sem a permissão) Dado o Júlio, Quando chama `POST` de abrir OS, de importar planilha de ônibus e de ajustar batida do ponto, Então recebe 403 em `ProblemDetail` pt-BR, e nada é gravado.
- **CA-5** (vários perfis no banco) Dado um vínculo do Júlio na HML com os perfis Tráfego e Manutenção (montado no teste), Quando ele entra, Então o topo mostra "Tráfego · Manutenção", e ele pode tanto trocar na Escala (`alterar_escala`) quanto abrir OS (`gerar_os`).
- **CA-6** (nunca zero perfis) Dado qualquer tentativa de gravar um vínculo sem perfil (pela API de usuários ou direto pela aplicação), Então a gravação é recusada (422 na API; o banco também recusa).
- **CA-7** (Administrador) Dado a Marcela (Administrador na HML), Quando entra, Então o topo mostra "Administrador" e ela vê Usuários e Configurações. Quando uma permissão nova é acrescentada ao catálogo num teste, Então a Marcela a tem sem nenhuma outra mudança.
- **CA-8** (admin Movia) Dado a Equipe Movia, Quando entra na HML e na IML, Então tem as mesmas permissões do Administrador e vê o grupo Plataforma; o topo mostra "Admin do sistema".
- **CA-9** (perfis padrão em cliente novo) Dado o admin Movia, Quando cria o cliente "Viação Serra Azul" (046), Então ele nasce com os 7 perfis da RN-4, e o Administrador já tem todas as permissões.
- **CA-10** (isolamento) Dado as empresas A e B criadas no teste, Quando a aplicação, no contexto de B, lê perfis e vínculos por repositório e por query nativa, Então só vê os de B. O `CatalogoRlsTest` inclui as tabelas novas.
- **CA-11** (migração em banco em uso) Dado um banco com vínculos desativados e um usuário com perfil `cliente` (Renata Duarte), Quando a migração roda, Então o vínculo desativado continua desativado com o perfil de antes, a Renata continua vendo o estado "sem permissão" da 007 ao entrar, e reativar um vínculo devolve o mesmo perfil.
- **CA-12** (resumo diário) Dado o Sr. Lessa (Diretor) e o Júlio (Tráfego) com o resumo ligado, Quando o resumo do dia é gerado, Então cada um recebe o Início que as próprias permissões liberam, igual ao de antes da demanda.
- **CA-13** (rótulo) Dado a lista de Usuários da HML, Quando a Marcela abre, Então a linha dela mostra "Administrador" (e não "Admin da empresa"); o filtro Perfil também.
- **CA-14** (auditoria e ADR) Dado o fim da migração, Quando se consulta o histórico da HML, Então há a entrada da criação dos perfis padrão e da migração dos vínculos com o autor "Sistema". Em `docs/decisoes.md` há uma ADR do modelo de permissões (catálogo no código, perfis por empresa, união das permissões, Administrador calculado) que revê a ADR-021 no ponto "entra com o perfil administrador".

## Dados de teste
- Seed local (`R__usuarios_ficticios.sql`): Sr. Lessa (Diretor), Patrícia Moura (Administrativo), Júlio Ramos (Tráfego), Edson Pires (Manutenção), Renata Duarte (Cliente), Marcela Bastos (Administrador), todos na HML; Equipe Movia (admin do sistema).
- Ônibus 1005 da massa (CA-3); Ponto com o AFD fictício de setembro da 047a (CA-3).
- Empresas A e B, cliente "Viação Serra Azul" e o vínculo com dois perfis: criados pelos testes.

## Fora do escopo
- Tela de perfis e permissões, criar ou editar perfil, escolher vários perfis na tela de Usuários (050b).
- Usuários e admins Movia (050c), clientes (050d), planos e funcionalidades (050e), troca de cliente (050f).
- Personalizar perfis por cliente (pedido da Isabela: "fica para depois").
- Permissões novas sem tela ou ação que já exista.
- App do motorista e portal do cliente.

## Perguntas em aberto
- [x] (não bloqueante) O admin Movia vê, dentro de um cliente, só o que o plano dele libera, ou tudo? — [DECISÃO] o mesmo do Administrador do cliente (RN-7): ver exatamente o que o cliente vê ajuda o suporte e não mostra telas que o cliente não contratou. A 050e aplica o plano.
- [x] (não bloqueante) Configurações vira permissão atribuível? — [DECISÃO] não; continua exclusiva do Administrador, como Usuários (RN-3). Pode virar permissão quando houver pedido.
- [x] (não bloqueante) A permissão pode ser criada pela tela? — [DECISÃO] não: o catálogo é do sistema, porque uma permissão sem código que a confira não faz nada (RN-1). A tela da 050b mostra o catálogo e monta os perfis.

## Notas do analista
- **Tamanho:** 3 dias, no limite. É uma troca mecânica e larga. Para caber, a tela de perfis e a escolha de vários perfis ficaram na 050b.
- **Onde o perfil aparece no código (27/10/2026):** `@PreAuthorize` em `ContasController`, `ContratosController`, `ConfiguracoesController`, `FinanceiroController`, `SolucaoController`, `DocumentosDoMotoristaController`, `EscalaController`, `AusenciasController`, `FadigaController`, `ManutencaoController`, `MotoristasController`, `MapaController`, `OnibusController`, `AfastarPeloAlertaController`, `MedicoesController`, `ViagensController`, `DocumentosDoOnibusController`, `ProblemasDoOnibusController`, `OcorrenciasController`, `PassageirosController`, `LinhasController`, `RelatoriosController`, `PendenciasController`, `PrazosController`, `RentabilidadeController`, `PontoController`, `UsuariosController`; regras dentro de `SolucaoSugerida`, `AfastarPeloAlerta`, `ImportacaoDeOnibus`, `ImportacaoDeMotoristas`, `ServicoDeOcorrencias`, `ServicoDePendencias`, `AlvosDoAviso`, `EscolhasDoResumo`, `FotografiasDoResumo`, `ResumoDiario`, `AlertasController`, `PrazosNosAlertas`, `InfracoesNosAlertas`, os `*NoInicio` e `LugaresDoInicio`; no frontend, `menu.ts`, `sessao.ts` (`podeAdministrar`) e os `pode*` de escala, fadiga, viagens, manutenção, pendências, contratos, ponto, ocorrências e relatórios.
- **Outras trilhas:** as demandas 051 a 058 rodam em paralelo. Para reduzir conflito, elas usam as constantes de autorização que já existem em cada módulo (ex.: `MotoristasController.SO_ADMINISTRADOR`, `PontoController.IMPORTAM`) em vez de escrever `hasAnyRole` novo; a 050a troca as constantes e o resto acompanha.
- **Testes antigos** que conferem o texto "Admin da empresa" (008, 010, 016b, e2e) mudam para "Administrador".
- **Ligação:** 050b (tela de perfis e vários perfis), 050e (plano ∩ perfis), 051a (os nomes `acessar_operadores` e `editar_operadores` já valem para "Operadores").

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
