---
id: 050a
titulo: Trocar os perfis fixos por permissões, com perfis padrão em cada cliente, sem ninguém perder acesso
status: concluida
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
- **Matriz antes de mexer (CA-1):** `MatrizDeAcessoTest` percorre todas as rotas `/api/**` da gestão e avalia, para cada perfil do seed e para o admin Movia, a regra da URL (cadeia de filtros) e o `@PreAuthorize` do método. A matriz foi gerada com o código de antes da 050a e gravada em `backend/src/test/resources/permissoes/matriz-de-acesso.txt`; depois da troca, o teste exige o mesmo resultado.
- **Banco (migração nova):** tabelas `perfil` (por empresa: código, nome, ordem, `administrador`, `acessa_gestao`), `perfil_permissao` e `vinculo_perfil`, todas com `empresa_id`, RLS com FORCE e leitura sem filtro só para o dono (como o `vinculo`). Função `criar_perfis_padrao(empresa)` e gatilho na criação da empresa (cliente novo nasce com os 7 perfis). Migração dos vínculos: cada um recebe o perfil padrão do mesmo código, com histórico "Sistema · migração 050a". Gatilho adiado recusa vínculo sem perfil. A coluna `vinculo.perfil` sai; as funções que a devolviam passam a devolver os perfis. As sessões abertas são encerradas (o retrato da sessão mudou).
- **Backend `empresas`:** `Permissao` e `Funcionalidade` (catálogo no código), `Acesso` (perfis, permissões efetivas, Administrador, admin Movia), `AcessosDaEmpresa` (leitura do acesso de uma pessoa na empresa do contexto), constantes `Pode.*` para os `@PreAuthorize`. As permissões são lidas do banco **a cada requisição** (filtro antes da autorização), não ficam presas ao retrato do login: isso já atende a RN-7 da 050b. `Perfil` (enum fixo) sai.
- **Controladores e serviços:** as constantes e os `@PreAuthorize` passam a `hasAuthority('<permissão>')`; Usuários e Configurações ficam com `hasRole('ADMINISTRADOR')`; Plataforma com `hasRole('ADMIN_DO_SISTEMA')`. As regras por perfil dentro dos serviços (Início, alertas, solução sugerida, afastar, importação, ocorrências e pendências sem motorista, resumo diário) passam a perguntar a permissão.
- **Resumo diário:** a fotografia passa a ser por conjunto de permissões (chave), não por perfil.
- **Frontend:** `sessao.ts` expõe `pode(permissao)`, `administrador` e os perfis; `menu.ts` filtra por permissão; o topo mostra os perfis separados por " · "; os `pode*` de cada módulo e o `podeAdministrar` passam a permissões. Rótulo "Admin da empresa" vira "Administrador".
- **Riscos:** troca larga (≈30 controladores, ≈30 serviços, ≈60 arquivos do front); a matriz do CA-1 e os testes existentes seguram a regressão. Conflito com as trilhas 2 e 3 nas constantes: os nomes das constantes ficam os mesmos.

## Notas do dev
**Como testar à mão (seed local):**
1. Entre como Júlio (`julio.ramos@exemplo.com.br`): o topo mostra "Tráfego"; o menu é o mesmo de antes; na ficha do 1005 não há "Editar" nem "⋯", há "Avisar um problema"; na Escala, as trocas aparecem.
2. Entre como Edson: na ficha do 1005 aparece "Abrir conserto"; em Ocorrências não aparece nome de motorista.
3. Entre como Patrícia: em Ponto aparecem "Importar arquivo do relógio" e "Fechar o mês"; num mês fechado não aparece "Reabrir mês".
4. Entre como Marcela: o topo mostra "Administrador"; Usuários e Configurações aparecem; na lista de Usuários a linha dela diz "Administrador".
5. Entre como Equipe Movia, na HML ou na IML: o topo mostra "Admin do sistema" e o grupo Plataforma aparece.
6. Vários perfis: no banco, com o contexto da HML, acrescente o perfil `manutencao` ao vínculo do Júlio (`insert into movia.vinculo_perfil ...`); ao entrar, o topo mostra "Tráfego · Manutenção" e ele abre OS.

**Testes por CA:**
- CA-1: `MatrizDeAcessoTest` (backend) com a matriz `backend/src/test/resources/permissoes/matriz-de-acesso.txt`, gerada com o código de antes da 050a (185 rotas × 7 colunas). As 4 rotas de cargos da 051a, que chegaram pela `main` depois, entraram na matriz com as regras das constantes do módulo de antes (`VEEM` e `SO_ADMINISTRADOR`).
- CA-2: `casca/menu-050a.spec.ts` ("CA-2: … vê no menu exatamente os itens de antes" e a barra do celular); os specs de casca e de cada tela seguem passando com as sessões montadas pelas permissões.
- CA-3: `casca/menu-050a.spec.ts` (Júlio, Edson e Patrícia) e `PermissoesComOSeedTest.ca4_…` (o lado da API); os specs das fichas (`ficha-do-onibus-*.spec.ts`, `ponto/*.spec.ts`, `ocorrencias.spec.ts`) seguem passando pelos perfis.
- CA-4: `PermissoesComOSeedTest.ca4_julioRecebe403AoAbrirOsImportarOnibusEAjustarPonto`.
- CA-5: `PermissoesComOSeedTest.ca5_julioComTrafegoEManutencao_…` e `AcessoTest.rn5_…`; no front, `menu-050a.spec.ts` "CA-5".
- CA-6: `PermissoesComOSeedTest.ca6_vinculoSemPerfilRecusadoPelaApiEPeloBanco` (422 na API; o banco recusa o vínculo sem perfil e tirar o último perfil).
- CA-7: `PermissoesComOSeedTest.ca7_marcelaAdministradora_…`, `PermissoesComOSeedTest.ca7_umaPermissaoNovaNoCatalogoChegaAoAdministradorSemMaisNada` e `AcessoTest.ca7_…`; no front, `menu-050a.spec.ts` "CA-7".
- CA-8: `PermissoesComOSeedTest.ca8_equipeMovia_naHmlENaIml_…`, `AcessoTest.ca8_…`, `menu-050a.spec.ts` "CA-8".
- CA-9: `ClientesApiTest.ca9_050a_clienteNovoNasceComOsPerfisPadrao`.
- CA-10: `PerfisIsolamentoTest` (leitura e gravação entre A e B, e sem contexto) e `CatalogoRlsTest` com `perfil`, `perfil_permissao` e `vinculo_perfil`.
- CA-11: `MigracaoDosPerfisTest.ca11_ca14_…` (banco até a V72, migrado depois) e `PermissoesComOSeedTest.ca11_renataClienteContinuaSemPermissao`.
- CA-12: `ResumoDiarioComOSeedTest` (o resumo de cada pessoa continua o mesmo; a fotografia passou a ser por conjunto de permissões).
- CA-13: `menu-050a.spec.ts` "CA-13", `lista-de-usuarios.spec.ts` (CA-3 da 008) e o e2e `usuarios.spec.ts`.
- CA-14: `MigracaoDosPerfisTest.ca11_ca14_…` (histórico "Sistema · migração 050a") e a ADR-040 em `docs/decisoes.md`, que revê a ADR-021.

**Decisões:**
- [DECISÃO] As permissões são lidas do banco **a cada requisição** (um filtro antes da autorização monta as autoridades), e não guardadas no retrato do login. Já atende a RN-7 da 050b. Custo: uma consulta por requisição.
- [DECISÃO] A migração apaga as sessões abertas (`spring_session`): o objeto da sessão mudou de forma. Todo mundo entra de novo uma vez.
- [DECISÃO] Perfis padrão criados por gatilho na criação da empresa (`criar_perfis_padrao`), para valer pela Plataforma, pelo seed, pelo `primeiro-acesso.sql` e direto no banco. A criação entra no histórico com o autor "Sistema" (tarefa "migração 050a" nas empresas que já existiam e "perfis padrão do cliente novo" nas novas).
- [DECISÃO] A migração de cada vínculo entra no histórico da empresa na entidade `usuario` (a mesma da 010), com o evento "migrou o perfil para as permissões" e o perfil.
- [DECISÃO] A sessão continua devolvendo `perfil` (código do primeiro perfil, rótulo do topo e `acessaGestao`) e passa a devolver `perfis`, `permissoes` e `administrador`; o front usa as permissões.
- [DECISÃO] A tela de Usuários (008, 010) continua com um perfil por cliente (RN-12): grava-o como o único perfil do vínculo; trocar o perfil sobe a versão do vínculo (edição simultânea) e continua encerrando as sessões.
- [DECISÃO] "Eu" no aviso (papel da sessão): Administrador para quem tem o perfil Administrador ou é admin do sistema; senão, o primeiro perfil que é um papel. Na "Outra pessoa", a pessoa aparece no papel do primeiro perfil dela.

**Correções da matriz da RN-1 (RN-2, vale o código):**
- Nova permissão `excluir_viagens_realizadas` (Viagens), só do Diretor (e do Administrador): o código só deixava o diretor e o administrador excluírem a viagem que já aconteceu, e o Tráfego tem `alterar_viagens`.
- `mostrar_dados_sensiveis` ficou com Diretor, Administrativo, Tráfego e Manutenção (a manutenção mostra RENAVAM e chassi do ônibus); o "Mostrar" do motorista pede também `acessar_operadores`.
- Ver o histórico e os turnos em uso do contrato pede `editar_contratos` (era só de quem altera).
- Os valores de cobrança, glosa e reajuste do contrato (que o tráfego não via, 014a RN-3) aparecem para quem tem `acessar_financeiro`.
- Rotas de apoio das ações pedem a permissão da ação: prévia da Escala (`alterar_escala`), opções e programadas da linha (`editar_linhas`), opções da nova viagem, sugestões e aviso de medição (`alterar_viagens`), tipos de documento do motorista e do ônibus (`editar_operadores`, `editar_onibus`), viagens da ausência (`registrar_ausencias`).
- A importação de planilha continua aberta à gestão na rota; o serviço confere `importar_planilhas` e devolve 403 (como antes com o perfil).
- O logo da empresa (`GET /api/configuracoes/logo`) e o Início continuam para toda a gestão, sem permissão.
- Alvos, equipe e "repetido" do aviso pedem `reportar_problema` ou `acessar_alertas`.

**Débitos técnicos:**
- Os botões "Importar planilha" das listas de ônibus e de motoristas aparecem com a permissão de editar (`editar_onibus`, `editar_operadores`), não com `importar_planilhas`; no padrão, só o Administrador tem as duas. Separar quando a 050b permitir perfis sob medida (o servidor já confere `importar_planilhas`).
- Um perfil criado pela 050b sem nenhum dos papéis do aviso (Oficina, Tráfego, Escritório, Diretor) não consegue "Eu" no aviso (404, como antes para um perfil desconhecido).

<!-- ===== Seções do QA ===== -->

**Verificação (28/10/2026):** backend `./mvnw verify` (1.097 testes; os 6 que falharam na primeira rodada foram corrigidos e passaram de novo), frontend lint, testes (1.260) e build, e o ponta a ponta inteiro (`scripts/verificar.sh --so-e2e`, 145 testes) verdes.

## Resultado do QA

Sem QA, por decisão da Isabela.
