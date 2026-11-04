# Registro de decisões

Formato curto: contexto → decisão → consequências. Novas decisões no fim, numeradas.

## ADR-001 — Multiempresa desde o primeiro dia
- **Contexto:** o objetivo principal é virar um SaaS com receita recorrente.
- **Decisão:** todo dado de negócio pertence a uma empresa (`empresa_id`), com isolamento imposto no banco.
- **Consequências:** um pouco mais de trabalho no início; evita reescrever o modelo de dados quando entrar a segunda empresa.

## ADR-002 — Irmãos Lessa como cliente-piloto, não como molde
- **Decisão:** regras específicas dela viram configuração por empresa ou contrato. Ela paga assinatura recorrente.
- **Pendente:** formalizar o acordo de piloto (preço, prazo, propriedade do produto, uso dos dados como caso de referência).

## ADR-003 — Design antes do código
- **Decisão:** primeiro um protótipo navegável (demanda 000) para a reunião de descoberta; o desenvolvimento só começa depois do design e da reunião.

## ADR-004 — Stack — DECIDIDA
- **Contexto:** a desenvolvedora domina Java/Spring, Flutter, Supabase e SQL Server; o desenvolvimento será feito com agentes. Requisitos: multiempresa com isolamento no banco; gestão web com muitas telas de formulário, CRUD e tabelas densas; app do motorista que funciona sem internet; custo baixo para um time de uma pessoa.
- **Decisão:**
  - **Backend:** Java (LTS atual) + Spring Boot, como monólito modular com Spring Modulith.
  - **Banco:** PostgreSQL + PostGIS, com migrações em Flyway.
  - **Multiempresa:** schema compartilhado, `empresa_id` em toda tabela de negócio e Row-Level Security (FORCE, falha fechada).
  - **Front web:** Angular (standalone, signals, Reactive Forms).
  - **App do motorista:** Flutter, na fase 2.
- **Por quê:**
  - O Angular traz formulários, injeção de dependência e uma estrutura única para um ERP com muito CRUD.
  - O Postgres não tem custo de licença, resolve o isolamento com RLS e trata pontos e distâncias com o PostGIS.
  - O monólito modular evita o custo dos microsserviços e permite extrair um módulo no futuro (por exemplo, o rastreamento).
  - O Flutter já é conhecido.
- **Consequências:**
  - O teste de isolamento roda contra Postgres real (Testcontainers).
  - As fronteiras entre módulos são verificadas no CI.
  - Detalhes em `docs/PROMPT-DEV.md`.
  - **Versões exatas (07/10/2026, demanda 001):**
    - Java 25 (LTS, Temurin 25.0.4);
    - Spring Boot 4.1.1, Spring Modulith 2.1.1, springdoc-openapi 3.1.1 e Testcontainers 2.0.5;
    - PostgreSQL 18 + PostGIS 3.6 (imagem `postgis/postgis:18-3.6`, a mesma no compose e nos testes);
    - Angular 22.2, com Node 24 LTS (`frontend/.nvmrc`; o Angular 22 aceita `^22.22.3 || ^24.15`);
    - MinIO pela imagem `cgr.dev/chainguard/minio`, porque a imagem oficial deixou de ser publicada no Docker Hub.

## ADR-005 — Nome do produto: Movia
- **Decisão (07/10/2026):** o produto se chama **Movia**, com identidade visual própria (ADR-011). Substitui o nome provisório anterior. Repositório `movia`, pacote Java `br.com.movia`.
- **Slogans:** "Gestão inteligente para empresas de transporte." e "Mais que transporte. É gestão."
- **Pendente:** checar registro no INPI, domínio e redes antes do uso comercial.

## ADR-006 — A Pendência é a entidade central
- **Decisão:** um problema (pneu, quebra, ar-condicionado, motorista faltou, precisa abastecer) e um prazo (documento, preventiva, multa) são a mesma entidade: Pendência, com tipo, alvo, responsável (papel), prazo, status e histórico. Alertas e conflitos da Escala são visões dela.
- **Consequências:** nada de um módulo por tipo de problema; a home e a escala leem da mesma fonte.

## ADR-007 — Home: "pontos que precisam de atenção"
- **Decisão:** a home mantém "Bom dia, Ronaldo Lessa." e a foto do ônibus, mas todo o conteúdo é da operação do dia: fila de pendências, situação (viagens, frota, vencimentos), diário de hoje, notificações reais, atalhos de ação e "O sistema percebeu". Rica, mas verdadeira: nenhum dado genérico ou de outro negócio.

## ADR-008 — Viagens é um módulo próprio
- **Decisão:** sai do submenu de Operação. Abas Já aconteceram / Hoje / Marcadas, gráficos e CRUD. O componente de busca, filtros e tabela de Viagens é o padrão visual do sistema.

## ADR-009 — Cadastros
- **Decisão:** Ônibus (completo, ficha viva com abas) · Motoristas · Clientes e linhas. "Operadores" → Motoristas e "Itinerários" → Linhas (vocabulário do cliente). Usuários vai para Configurações.
- **Revisto em 08/10/2026 (resposta da Isabela à P-3 da 007; demanda 008):** Usuários fica em **Cadastros**, depois de "Clientes e linhas", só para os administradores (o admin da empresa e o admin do sistema), e não em Configurações, que continua indisponível. A lista é sempre a da empresa da sessão, e ninguém vê os acessos de uma pessoa a empresas que não administra.
- **Revisto em 15/10/2026 (demanda 042):** o grupo "Cadastros" sai do menu. Ônibus, Manutenção, Motoristas e Clientes e linhas ficam no primeiro nível, com endereços próprios (`/onibus`, `/motoristas`, `/clientes`, `/linhas`), e Usuários vai para depois do separador, com Relatórios e Configurações, só para os administradores (`/usuarios`). Os endereços `/cadastros/...` continuam valendo como redirecionamento, com os mesmos parâmetros.
- **A ficha viva mora no item do recurso, não em "Cadastros":** a ficha do ônibus (e, depois, a do motorista e a do contrato) é a fonte de tudo o que acontece com ele. As telas de módulo (Manutenção, Ocorrências, Alertas, Escala) são visões filtradas dessas fichas, de vários recursos ao mesmo tempo, e levam de volta à ficha. Problema e conserto do mesmo ônibus aparecem juntos na aba "Problemas e consertos".

## ADR-010 — Nada com histórico é apagado em silêncio
- **Decisão:** ônibus com histórico é desativado (vendido, sucata, devolvido). Viagem passada só é excluída com motivo, confirmação dupla e rastro; o sistema sugere "não realizada". Viagem marcada pode ser cancelada (motivo) ou excluída (criada por engano).

## ADR-011 — Identidade visual e design de referência
- **Decisão (07/10/2026):** o design é a referência visual e vale sobre qualquer diretriz em texto (inclusive HANDOFF §8). São dois projetos no editor de design: o do **sistema** (todas as telas, ex.: Mapa) e o do **login** (login, carregamento e seleção de empresa).
- **Tipografia:** **Poppins** no produto inteiro (substitui a Manrope do protótipo antigo).
- **Paleta da marca:** vermelho principal #E11D2E (hover #C8152A), escuro #1F2937, cinza #E5E7EB, branco #FFFFFF. Os demais valores (texto, bordas, estados) saem do design e viram tokens CSS.
- **Contraste (11/10/2026, demanda 038):** texto vermelho sobre fundo vermelho-claro (#fdecea), como o item atual do menu e "Avisar um problema", usa **#C8152A** (5,1:1, WCAG AA), e não #E11D2E (4,1:1). O #E11D2E continua nos fundos, botões e selos com texto branco.
- **Nota (28/10/2026, demanda 058):** o botão "Avisar um problema" passou a se chamar **"Reportar um problema"**; a regra de contraste acima vale para ele.
- **Consequências:** os protótipos exportados em `docs/design/prototipo/` são versões antigas; em divergência, vale o design atual.

## ADR-012 — Seleção de empresa após o login
- **Decisão (07/10/2026):**
  - O modal "Selecione o cliente" escolhe a **empresa (tenant)** que o usuário vai acessar.
  - Só aparece para quem tem acesso a **mais de uma** empresa; hoje, só a equipe Movia (desenvolvedora). Com acesso a uma empresa só, o usuário vai direto para ela, sem modal.
  - A empresa escolhida define o contexto de isolamento (RLS) da sessão.
  - A saudação do login é "Bem-vindo(a) ao Movia".
  - **Perfil da equipe Movia (07/10/2026):** "Administrador", com acesso total a cada empresa. Provisório: a regra será revista.
  - **Revisto em 08/10/2026 (demanda 007, ADR-021):** a equipe Movia entra pela marca de admin do sistema, sem vínculo em cada empresa, e o perfil `administrador` por vínculo passa a se chamar "Admin da empresa".
  - Textos do modal: "Selecione a empresa", porque no Movia "cliente" é quem contrata o transporte.
  - **Revisto em 03/11/2026 (demanda 050f):** o modal passa a "Selecione o cliente", com a busca "Buscar cliente por nome ou sigla", como a Plataforma já chama a empresa que usa o Movia ("Clientes do Movia", 046). O mesmo modal troca de cliente pelo menu do nome, sem sair: o cliente atual vem marcado "Atual", e a sessão muda de identificador. Cada requisição da tela informa no cabeçalho `X-Movia-Cliente` o cliente que mostra; se outra aba trocou, o servidor responde 409 "Você trocou de cliente em outra aba." sem gravar. O cabeçalho só confere: o cliente continua vindo da sessão.
- **Dados:** a Irmãos Lessa é a única empresa real; o nome e o logo dela podem ser usados (autorização da Isabela). As demais empresas da lista são **fictícias**, só para visualizar o modal, sem ambiente nem dados próprios. E-mails de exemplo usam o domínio `exemplo.com.br`.

## ADR-013 — Mapa da frota com dados de exemplo
- **Decisão (07/10/2026):** a tela Mapa segue o design, mas com **posições fictícias** e o selo "dados de exemplo". Não há rastreador nem GPS no MVP.
- **Pendente:** fonte real das posições (rastreador, fornecedor e API), decidida depois.
- **Atualização (09/10/2026, demanda 025):** as posições deixam de ser "fictícias" e passam a ser **estimadas** pelo horário e pelos pontos da linha: início = saída real (ou a prevista), duração = chegada prevista − saída prevista, e o veículo anda em linha reta entre os pontos, proporcional ao tempo (025, RN-3). O campo `posicao` da massa, que simula um rastreador, não é usado. A tela e o Início mostram "Posição estimada às HH:MM — sem rastreador" no lugar do selo "dados de exemplo".
- **Atualização (14/10/2026, demanda 040):** o Mapa mostra a **frota inteira**, cada ônibus com uma situação calculada na leitura (em viagem, aguardando no destino, na garagem, na oficina ou parado por documento). Os parados ficam no último ponto do sentido da última viagem concluída (a portaria na ida, o primeiro ponto na volta) ou no **local da garagem** cadastrado por empresa (tabela `movia.garagem`, V58, com RLS). Sempre posição estimada: nada de "ao vivo", velocidade nem "GPS há N s". Sem garagem cadastrada, os ônibus da garagem ficam só na lista, com o aviso "Local da garagem não cadastrado".

## ADR-014 — Maven como ferramenta de build do backend
- **Decisão (07/10/2026):** Maven, com o wrapper (`./mvnw`) versionado.
- **Por quê:**
  - é o que a desenvolvedora já usa em Java/Spring;
  - o `pom.xml` é declarativo e previsível para um time de uma pessoa;
  - o Spring Initializr e o CI (cache do `setup-java`) já o suportam;
  - o ganho de velocidade do Gradle não compensa a curva de aprendizado num monólito.
- **Consequências:** um único `pom.xml` em `backend/`. Os módulos do Modulith são pacotes, não módulos Maven.

## ADR-015 — Contexto de empresa no banco
- **Decisão (07/10/2026):**
  - As políticas usam `movia.empresa_atual()`, que devolve `nullif(current_setting('app.empresa_id', true), '')::uuid`.
  - Motivo: depois de um `set_config(..., true)`, a conexão devolvida ao pool fica com `app.empresa_id = ''`, e `''::uuid` daria erro em vez de "nenhuma linha". Com o `nullif`, a falha continua fechada e sem erro.
  - A listagem de todas as empresas é a função `movia.listar_empresas()`, com `SECURITY DEFINER`. Ela devolve só id, código, nome e situação, e é o único caminho privilegiado da aplicação.
- **Consequências:** a RN-3 da demanda 001 é cumprida com a função no lugar da expressão literal. O `CatalogoRlsTest` exige a política por `empresa_atual()`.

## ADR-016 — Identidade global do usuário, sem RLS
- **Decisão (07/10/2026, demanda 002):**
  - A tabela `usuario` (nome, e-mail, hash da senha e situação) não tem `empresa_id` nem RLS, porque um usuário atravessa empresas.
  - Ela não guarda dado de negócio e fica fechada para a aplicação (`REVOKE ALL`). Só as funções `credencial_por_email`, `empresas_do_usuario` e `autor_da_sessao` (`SECURITY DEFINER`) a leem. A `contato_da_empresa` saiu na demanda 007 (V8), quando a tela "sem permissão" deixou de indicar uma pessoa. O cadastro de usuários (008) acrescentou `conta_por_email`, `criar_conta` e `pessoas_da_empresa` (ADR-029). O primeiro acesso e a nova senha provisória (009) acrescentaram `hash_da_senha_provisoria`, `criar_senha_propria`, `definir_senha_provisoria` e `empresas_com_vinculo_ativo` (ADR-029, V37). Editar, desativar e reativar o acesso (010) acrescentaram `renomear_conta` e `empresas_com_vinculo` (ADR-029, V40).
  - O acesso a cada empresa é o `vinculo` (usuário + empresa + perfil + ativo), que é tabela de negócio com RLS. O perfil vale por vínculo.
- **Consequências:** é a única tabela sem RLS além de `empresa` (que tem RLS próprio) e das tabelas de sessão. Qualquer dado novo de pessoa que seja de uma empresa vai para tabela com `empresa_id`, não para `usuario`.

## ADR-017 — Sessão no servidor com cookie HttpOnly
- **Decisão (07/10/2026, demanda 002):**
  - Sessão HTTP guardada no PostgreSQL (Spring Session JDBC), identificada pelo cookie `MOVIA_SESSAO`, com HttpOnly, SameSite=Lax e Secure configurável.
  - Sem "Lembrar de mim", o cookie some ao fechar o navegador e a sessão termina após **10 horas** sem uso. Com "Lembrar de mim", o cookie vale **30 dias**. Os dois prazos são configuráveis.
  - "Sair" apaga a sessão no servidor. O identificador muda ao entrar e ao escolher a empresa.
  - CSRF por cookie `XSRF-TOKEN`, que o Angular reenvia no cabeçalho `X-XSRF-TOKEN`. CORS só para a origem do frontend (`MOVIA_FRONT_ORIGEM`).
- **Por quê, e não token (JWT):**
  - o navegador não expõe o cookie a scripts;
  - "Sair" e expirar valem no servidor na hora, sem lista de tokens revogados;
  - a sessão sobrevive a reinícios do backend.
  - O custo é uma consulta à tabela de sessão por requisição, aceitável no porte do Movia.
- **Consequências:** o app do motorista (fase 2) vai precisar de outra forma de autenticação, a decidir.

## ADR-018 — Angular CDK com componentes próprios
- **Decisão (07/10/2026, demanda 002):**
  - Angular CDK para o comportamento (foco preso em modais, sobreposições, tabela, teclado), com componentes e estilos próprios sobre os tokens CSS da marca.
  - Sem Angular Material visual e sem PrimeNG.
- **Por quê:**
  - o design manda no visual (ADR-011), e sobrescrever o tema de uma biblioteca pronta custa mais do que estilizar componentes simples;
  - o CDK já traz a tabela (`cdk-table`) e a acessibilidade de que a tela Viagens vai precisar (ADR-008).
- **Consequências:** cada componente novo (tabela, filtros, campos) é construído uma vez e reaproveitado. Tokens em `frontend/src/styles.scss`.

## ADR-019 — Auditoria em tabela própria
- **Contexto:** a demanda 003 pede histórico imutável, isolado por empresa, com quem, quando, antes → depois, motivo, campos sensíveis mascarados e também eventos de acesso (entrada, saída). O PROMPT-DEV §7.1 pede a escolha entre Hibernate Envers e uma tabela própria.
- **Decisão (07/10/2026):** tabela própria `movia.historico`, preenchida por um ouvinte do Hibernate (inserção, alteração e exclusão de entidades marcadas com `@Auditavel`) e pelos eventos de acesso do módulo `empresas`.
- **Como cada regra é atendida:**
  - **RN-2 (conteúdo):**
    - a linha guarda empresa, autor (usuário ou "Sistema" + tarefa), instante, entidade, id, operação, motivo e as alterações em `jsonb` (`campo`, `antes`, `depois`);
    - só os campos que mudaram entram, então salvar sem mudança não gera linha.
  - **RN-3 (motivo):** `Auditoria.exigirMotivo(...)` recusa vazio com 422 "Informe o motivo." antes de qualquer alteração. `Auditoria.comMotivo(...)` leva o motivo até o ouvinte.
  - **RN-4 (imutável):** o papel da aplicação só tem `INSERT` e `SELECT` em `historico`, e o banco recusa `UPDATE` e `DELETE`.
  - **RN-5 (atômico):** o ouvinte grava na mesma conexão e transação da alteração. Erro em qualquer lado desfaz os dois.
  - **RN-6 (isolado):** `empresa_id` com RLS forçado, como toda tabela de negócio.
  - **RN-7 (quem):** o autor vem da sessão (`UsuarioLogado`) ou do executor de jobs (nome da tarefa), nunca da requisição.
  - **RN-8 (sensível):** campo com `@Sensivel` vira `{"campo": ..., "sensivel": true}`, sem valores.
  - **RN-9 (acessos):** `empresas` publica eventos de entrada, escolha de empresa, saída e sessão expirada, e `auditoria` os grava na empresa do evento. Falha de login vai só para o log, com o e-mail mascarado.
- **Por que não Envers:**
  - cria uma tabela `_AUD` por entidade, e cada uma precisaria de `empresa_id` e RLS próprios;
  - guarda o retrato inteiro em vez do antes → depois de cada campo;
  - mascarar campo sensível exige tirá-lo da auditoria;
  - não cobre os eventos de acesso, que precisariam de outra tabela de qualquer jeito.
- **Contras da escolha:**
  - mudanças feitas fora do Hibernate (SQL direto) não são auditadas, então toda alteração de entidade auditável passa pela JPA;
  - o valor fica como texto no `jsonb`, sem tipo.

## ADR-020 — Registro de leitura de dado sensível
- **Contexto:** CPF, CNH, RENAVAM, chassi e exame toxicológico aparecem mascarados, e "mostrar" fica registrado (HANDOFF §6, regra 12). A 003 deixou o registro de leitura para a demanda de Motoristas, e a Isabela decidiu que o mecanismo nasce uma vez só (006, P-4). Complementa a ADR-019.
- **Decisão (08/10/2026, demanda 013a):**
  - O módulo `auditoria` expõe `LeiturasSensiveis.registrar(entidade, id, campo)`. Cada leitura vira uma linha em `movia.historico` com a operação `leitura`, o autor da sessão, o instante e o campo marcado como sensível, **sem o valor**.
  - **Falha fechada:** o registro é gravado na transação de quem lê, antes de o valor ser devolvido. Se a gravação falhar, a transação é desfeita e o valor não sai. Sem transação ou sem empresa no contexto, o registro recusa a operação.
  - O valor completo só sai por uma rota própria, um campo por chamada, com `Cache-Control: no-store`. Listas e fichas devolvem só a máscara, feita no servidor. Cada "Mostrar" é uma leitura nova; "Ocultar" fica na tela.
  - Os mesmos campos têm `@Sensivel` na entidade, então criação e alteração vão para o histórico sem o valor (ADR-019, RN-8).
- **Como outro módulo usa (ex.: 011, para RENAVAM, chassi e o laudo do toxicológico):** dentro da transação, carrega o registro (404 se não existir na empresa), chama `registrar` e só então devolve o valor.
- **Consequências:** as leituras ficam gravadas junto das alterações no histórico de cada registro, mas a ficha mostra só as alterações (`HistoricoDeRegistros.consultarAlteracoes`; decisão de 08/10/2026 na 013b, P-2). As leituras serão exibidas numa futura tela de "Acessos", só para o diretor e o admin.

## ADR-021 — Admin do sistema como marca global no usuário
- **Contexto:** a Isabela pediu dois administradores: o da empresa, com acesso total a ela, e o do sistema, com acesso a todas as empresas (demanda 007). Até aqui, a equipe Movia entrava em cada empresa por um vínculo `administrador` criado no seed (ADR-012, provisório).
- **Decisão (08/10/2026):**
  - **Onde fica:** coluna `admin_sistema` em `movia.usuario` (migração V8). É uma marca da identidade global (ADR-016), não um perfil de vínculo, porque não pertence a nenhuma empresa.
  - **O que dá:** acesso a todas as empresas **ativas**, uma por vez. Na empresa escolhida, o admin do sistema entra com o perfil `administrador`, então nenhuma regra de funcionalidade precisa conhecer a marca. A marca vale mais que um vínculo com outro perfil.
  - **Como é lida:** só pelas funções privilegiadas `credencial_por_email`, `empresas_do_usuario` e `autor_da_sessao`. A tabela de usuários continua fechada para a aplicação. A sessão guarda a marca em `UsuarioLogado.adminDoSistema` e só a usa para o rótulo do topo ("Admin do sistema") e para o histórico.
  - **Histórico:** cada entrada feita por um admin do sistema, inclusive os acessos e a sessão expirada, grava `autor_admin_sistema = true` no histórico da empresa acessada. As telas mostram só o nome ("Equipe Movia"), sem a indicação (resposta da Isabela à P-2 da 007).
  - **Como é dada e retirada:** só direto no banco, pela equipe Movia, com o papel dono (procedimento no README). Nenhuma rota da API dá, retira ou devolve a marca, e campos com esse nome no corpo das requisições são ignorados.
- **Por quê:**
  - não exige criar um vínculo a cada empresa nova;
  - mantém o isolamento: a empresa continua vindo só da sessão, e o RLS não muda;
  - quem dá acesso a todas as empresas não deve ser um botão (pergunta P-3 da 007, em aberto).
- **Consequências:**
  - retirar a marca vale a partir da próxima entrada; para cortar na hora, apagam-se as sessões do usuário (README);
  - um dia, com mais gente no suporte, a marca pode ganhar tela própria, com histórico (P-3 da 007).
- **Revista pela ADR-037 (22/10/2026, demanda 046):** a marca passou a ser dada e retirada pela tela dos admins do sistema, só por quem já a tem, com registro de quem e quando.
- **Revista pela ADR-040 (28/10/2026, demanda 050a):** na empresa, o admin do sistema não entra mais "com o perfil administrador": a marca dá as permissões do perfil Administrador (todo o catálogo) e a Plataforma, sem vínculo.

## ADR-022 — Tentativas de login em tabela global fechada
> **Revista pela ADR-023 (021-b):** o resumo passou a ser HMAC-SHA256 com segredo, as funções mudaram de assinatura, entrou a janela de 24 horas e a liberação antes do prazo passou a ser pelo procedimento de `docs/suporte.md`. O que segue é o registro da 021.

- **Contexto:** o login não podia aceitar tentativas sem limite antes do uso real (002, P-3). A demanda 021 bloqueia por alguns minutos a entrada com um e-mail depois de várias senhas erradas seguidas, inclusive para e-mail sem conta, para não revelar quem tem conta.
- **Decisão (08/10/2026, demanda 021):**
  - **Onde fica:** tabela `movia.tentativa_de_login` (migração V12), com o resumo SHA-256 do e-mail normalizado, as falhas seguidas e o fim do bloqueio. Não guarda o e-mail legível nem a senha.
  - **Exceção à RN-3 da 001, como `usuario` (ADR-016):** não tem `empresa_id` nem RLS, porque o login acontece antes de haver empresa. Fica fechada para a aplicação (`REVOKE ALL`). O acesso é só pelas funções `SECURITY DEFINER` `fim_do_bloqueio_de_login`, `registrar_falha_de_login`, `zerar_falhas_de_login` e `limpar_bloqueios_vencidos`, que recebem um e-mail (ou um instante) e nunca listam e-mails.
  - **Contagem atômica:** `registrar_falha_de_login` trava a linha do e-mail (`SELECT … FOR UPDATE`), então tentativas simultâneas não passam do limite.
  - **Valores:** 5 falhas seguidas bloqueiam por 15 minutos, iguais para todo o Movia. Mudam pelas propriedades `movia.login.limite-de-falhas` e `movia.login.bloqueio` (variáveis `MOVIA_LOGIN_LIMITE_DE_FALHAS` e `MOVIA_LOGIN_BLOQUEIO`).
  - **Limpeza:** de hora em hora, `TentativasDeLogin` apaga as linhas de bloqueios vencidos, que já não guardam falhas. Falhas pendentes, sem bloqueio, ficam (021, RN-4).
- **Por quê:**
  - contar por e-mail informado, e não por usuário, é o que mantém a mesma resposta para quem tem e quem não tem conta;
  - guardar só o resumo evita que e-mails inventados por quem testa senhas fiquem legíveis no banco.
- **Consequências:**
  - quem conhece o e-mail de alguém consegue mantê-lo bloqueado; por isso as sessões abertas não caem, e o limite por IP no proxy reverso continua necessário antes da exposição na internet (021, notas);
  - não há desbloqueio manual (021, P-3); para liberar antes do prazo, vale o procedimento de `docs/suporte.md` (ADR-023).

## ADR-023 — Janela, resumo com segredo e encerramento do bloqueio de login
- **Contexto:** o conselho de revisão da 021 (respostas às P-1 a P-4) pediu que falhas antigas deixem de contar, que o resumo do e-mail não possa ser revertido com uma lista de e-mails (o SHA-256 puro da V12 podia), que a mensagem do bloqueio diga o fuso e o que fazer, e que a senha provisória (009) encerre o bloqueio. A demanda 021-b faz isso na migração V15, sem mudar a V12.
- **Decisão (08/10/2026, demanda 021-b):**
  - **Janela:** uma falha mais de 24 horas depois da última falha que contou recomeça a contagem em 1; exatamente 24 horas ainda conta como seguida. Recusas durante um bloqueio não contam nem renovam a janela, e a janela não encerra um bloqueio vigente. A tabela ganha a coluna `ultima_falha`.
  - **Resumo:** `email_resumo` passa a ser o HMAC-SHA256 (`pgcrypto`) do e-mail normalizado, nesta ordem: forma Unicode NFKC, sem espaços nas pontas, minúsculas pela tabela do Unicode (`COLLATE pg_c_utf8`, que não depende do idioma do servidor). Acentos ficam ("joão" ≠ "joao"). A normalização vale só para a chave da contagem; a busca da conta no login não muda. O cálculo fica num só lugar, a função `resumo_do_email_com_segredo(email, segredo)`, que a aplicação não pode executar. `resumo_do_email(text)` deixou de existir.
  - **Onde fica o segredo:** só na variável de ambiente `MOVIA_LOGIN_SEGREDO` do servidor (propriedade `movia.login.segredo`), sem valor padrão; sem ela, ou com menos de 32 caracteres, o backend não sobe e a mensagem cita a variável. O backend passa o segredo às funções em cada chamada, como **parâmetro** (nunca no texto do SQL). O banco não o guarda em tabela, função nem configuração, então uma cópia do banco (ou um backup) não basta para reverter o resumo. Ele não vai para o log da aplicação (a configuração esconde o valor no `toString`), nem para resposta da API. Valores fictícios: `.env.example` (local), `TesteIntegrado` (testes) e o job de ponta a ponta do CI.
  - **Funções que a aplicação pode executar sobre as tentativas** (todas `SECURITY DEFINER`, recebem um e-mail ou um instante, devolvem no máximo uma linha, sem e-mail e sem resumo; o teste `JanelaEDesbloqueioTest.ca19_…` confere esta lista no catálogo):
    - `fim_do_bloqueio_de_login(email, segredo, agora)`: fim do bloqueio vigente, ou nulo;
    - `registrar_falha_de_login(email, segredo, agora, limite, prazo, janela)`: conta a falha (atômica, linha travada) e diz se bloqueou;
    - `confirmar_senha_certa(email, segredo, agora)`: zera as falhas, salvo se um bloqueio em paralelo já vale;
    - `encerrar_bloqueio_de_login(email, segredo)`: encerra o bloqueio e zera as falhas daquele e-mail; devolve se havia algo. É chamada pelo método `TentativasDeLogin.encerrarBloqueio(email)` (para a 009, ao definir a senha provisória), que grava no log "Tentativas de login zeradas para di***@…", e pelo suporte com o papel dono;
    - `limpar_tentativas_de_login(agora, janela)`: de hora em hora, apaga bloqueios vencidos e linhas sem bloqueio com a última falha fora da janela. Nunca apaga bloqueio vigente nem falha dentro da janela.
  - **Nenhuma rota da API** encerra, zera, consulta ou lista tentativas.
  - **Propriedades e variáveis:** `movia.login.limite-de-falhas` (`MOVIA_LOGIN_LIMITE_DE_FALHAS`, 5), `movia.login.bloqueio` (`MOVIA_LOGIN_BLOQUEIO`, 15m), `movia.login.janela` (`MOVIA_LOGIN_JANELA`, 24h; o padrão fica no `application.yml`, e valor vazio, zero, negativo ou que não seja duração impede a subida) e `movia.login.segredo` (`MOVIA_LOGIN_SEGREDO`, obrigatória, 32 caracteres ou mais).
  - **Migração das linhas:** a V15 apaga todas as linhas gravadas com o resumo antigo. Trocar o segredo tem o mesmo efeito: contagens e bloqueios em andamento são esquecidos, e as linhas antigas saem na limpeza.
  - **Mensagem do 429:** "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.". Título e `Retry-After` não mudam.
  - **Suporte:** consultar e encerrar o bloqueio, e trocar o segredo, seguem `docs/suporte.md` (papel dono, `psql` 16+, segredo lido do teclado e passado com `\bind`).
- **Por que calcular o resumo no banco, e não no backend:** um só cálculo da normalização e do HMAC, usado igual pela aplicação e pelo suporte (as mesmas funções), sem uma segunda implementação para manter em sincronia. O preço é o segredo trafegar até o banco em cada login, como parâmetro.
- **Consequências:**
  - com o log padrão do Postgres, os parâmetros não são gravados (o teste `ca19` confere o log do contêiner). Quem ligar `log_statement` ou `log_min_duration_statement` em produção precisa usar `log_parameter_max_length = 0` (e manter `log_parameter_max_length_on_error = 0`), senão o segredo vai para o log do banco;
  - a V15 exige a extensão `pgcrypto` no schema `public` (o script `infra/postgres/init/20-movia-papeis.sh` já a instala) e Postgres 17 ou mais novo (`pg_c_utf8`);
  - quem digitar o próprio e-mail numa forma Unicode equivalente, mas diferente, conta falha no mesmo contador e não acha a conta (401). Só deixa a proteção mais rígida;
  - **condição para abrir o Movia na internet** (021, resposta à P-1): limite de tentativas por IP no proxy reverso **e** a 021-b entregue. Sem as duas, o login não deve ser exposto na internet com dados reais.
  - **as funções confiam no instante e na configuração que a aplicação manda** (QA da 021-b, O-1): com o papel da aplicação, quem controlar o backend consegue apagar a tabela inteira (chamando a limpeza com um instante no futuro) ou bloquear um e-mail por anos (com um prazo enorme). Já valia na V12 e não muda o isolamento: as funções continuam sem ler nem devolver e-mails. Quem controla o backend já tem as credenciais do banco, então o risco é aceito;
  - **checklist de produção** (QA da 021-b, O-4): conferir `log_parameter_max_length = 0` e `log_parameter_max_length_on_error = 0` no Postgres de produção antes de ligar qualquer log de comandos.

## ADR-024 — Arquivos em object storage, só pela API
- **Contexto:** a 011a traz o primeiro anexo do sistema: o arquivo do documento renovado (CRLV, seguro, licença). Os arquivos de motorista (011b), as fotos e os anexos de manutenção vão usar o mesmo caminho. O `compose.yaml` já tinha um MinIO.
- **Decisão (08/10/2026, demanda 011a):**
  - **Onde fica:** object storage compatível com S3 (MinIO no ambiente local), num bucket **privado**, criado pela aplicação na primeira gravação. Endereço, bucket e credenciais vêm de `MOVIA_ARQUIVOS_*` (com o `MINIO_ROOT_*` do `.env` como padrão local). O acesso usa o AWS SDK v2, só o cliente síncrono.
  - **Chave:** `{empresa_id}/{id aleatório}`, gerada pela aplicação e guardada no documento, numa tabela com RLS. A chave nunca vem da requisição e não tem o nome do arquivo nem dado pessoal. Arquivos com o mesmo nome em empresas diferentes nunca se encontram.
  - **O que entra:** PDF, JPG ou PNG, até 10 MB. O tipo é conferido pelo **conteúdo** (assinatura do arquivo), não pela extensão. O nome original é limpo (sem caminho nem caracteres de controle, até 120 caracteres) e guardado só para exibir.
  - **Como sai:** só pela API, depois de conferir a empresa da sessão (RLS) e o perfil. A resposta usa o tipo conferido no envio, `inline`, `X-Content-Type-Options: nosniff` e `Cache-Control: no-store`. Não há link direto para o storage.
  - **Tipo protegido:** quando o tipo de documento tem "abertura registrada", abrir o arquivo grava uma leitura de dado sensível antes de entregar o conteúdo (ADR-020, falha fechada), e o nome do arquivo não aparece na tela nem no histórico.
  - **Ordem da gravação:** o arquivo vai para o storage antes de o documento ser salvo. Se o storage estiver fora do ar, a resposta é 503 e nada muda no banco.
- **Arquivos soltos:** se o banco recusar depois do envio (ex.: renovação simultânea), o arquivo fica no storage sem documento ligado. Ele nunca aparece na tela porque só se chega a um arquivo pelo documento. A limpeza desses arquivos é débito técnico: uma tarefa que compare as chaves do bucket com as do banco.
- **Nada se apaga:** documento substituído guarda o arquivo dele, e não existe rota para apagar arquivo (ADR-010).
- **Consequências:** os testes de integração sobem um MinIO com Testcontainers, e o CI do ponta a ponta sobe o `minio` do `compose.yaml`. A aplicação sobe mesmo com o storage fora do ar; só o envio e a abertura falham.

## ADR-025 — Documentos com validade: tipos por empresa e situação calculada
- **Contexto:** documento vencido tira o veículo (e, na 011b, o motorista) da escala (HANDOFF §6, regras 1 a 3). Cada empresa controla documentos diferentes e avisa com antecedências diferentes.
- **Decisão (08/10/2026, demanda 011a):**
  - **Módulo `documentos`:** dono genérico (veículo, motorista, empresa ou contrato; só veículo e motorista têm tela), tipo de documento, validade e arquivo opcional. Para cada dono e tipo há no máximo um documento **atual** (índice único parcial). A renovação cria um documento novo e marca o anterior como substituído, sem apagar.
  - **Tipos e faixas são configuração por empresa**, em `movia.tipo_documento` e `movia.faixa_severidade`, com RLS. Cada tipo tem nome, dono, ordem, "obrigatório", "abertura registrada" e "ativo". As faixas são "crítico" e "atenção" em dias (padrão 15 e 30), e o banco garante `0 ≤ crítico < atenção ≤ 365`. A migração V16 cria o catálogo padrão para todas as empresas pela função `movia.criar_catalogo_de_documentos`. Não há tela de configuração nesta fase: a equipe Movia muda direto no banco (README).
  - **Situação calculada na leitura,** nunca gravada: vencido, crítico, atenção, em dia ou sem data, pela validade, pelas faixas e pelo dia de hoje em `America/Sao_Paulo`. O documento vale até o fim do dia da validade. A situação muda sozinha à meia-noite, sem tarefa agendada e sem entrada no histórico.
  - **"Parado (documento)":** o dono ativo com algum documento de tipo obrigatório e ativo vencido. "Sem data" é aviso e não para (decisão de 08/10/2026, P-2 da 011a). Tipo não obrigatório vencido aparece vencido, mas não para.
  - **API pública:** `DocumentosDosDonos` entrega as linhas da aba, a situação de vários donos numa data (a lista calcula tudo numa consulta) e o registro de informar e renovar. A escala (015) e as viagens (018) vão perguntar pela data da viagem, não só pela de hoje.
  - **Histórico:** as entradas do documento vão para o histórico do **dono** (`RegistroDeHistorico`, a API explícita da 008), com o nome do tipo no detalhe, e aparecem na ficha do ônibus junto das do cadastro.
- **Por quê:**
  - o catálogo muda por empresa sem mudar código (resposta do diretor à P-1 da 011a);
  - situação gravada ficaria velha à meia-noite, e corrigir isso exigiria uma tarefa agendada que pode falhar.
- **Consequências:**
  - a lista de ônibus faz uma consulta a mais por carga (todos os documentos atuais da frota), e não uma por ônibus;
  - uma empresa nova precisa do catálogo: `select movia.criar_catalogo_de_documentos('<id>')` (README), até o cadastro de empresas chamar a função sozinho.

## ADR-026 — Painel com o passo Documentos: cadastro e documentos gravados juntos
- **Contexto:** a 011c leva os documentos para o painel Novo / Editar do ônibus e do motorista, com RENAVAM e chassi no ônibus. Salvar o cadastro e depois cada documento, em chamadas separadas, deixaria um ônibus salvo pela metade quando um documento falhasse.
- **Decisão (09/10/2026, demanda 011c):**
  - **Um envio só:** o painel manda tudo num `multipart/form-data`:
    - a parte `dados`, um JSON com o cadastro, RENAVAM, chassi e as linhas do passo Documentos;
    - um arquivo por tipo, em `arquivo.<tipoId>`.

    As rotas são `POST /api/onibus/cadastro` e `POST /api/onibus/{id}/cadastro`, e as mesmas em `/api/motoristas`. As rotas JSON da 006 e da 013b continuam valendo.
  - **Tudo ou nada:**
    - o módulo `documentos` expõe `DocumentosDosDonos.aplicarNoCadastro`, que roda na transação de quem chama;
    - o dono valida e grava o cadastro e depois chama o módulo; qualquer recusa desfaz tudo;
    - os arquivos vão para o storage antes de gravar no banco; se o banco recusar depois, ficam soltos, como na ADR-024.
  - **Informar, corrigir e substituir:**
    - linha sem documento e com validade: informa o primeiro documento;
    - linha com documento e validade diferente: **corrige** o mesmo documento. O histórico mostra "validade: antes → depois", sem guardar um documento anterior, porque não houve renovação (decisão de 08/10/2026, P-2 da 011c);
    - arquivo novo numa linha que já tem arquivo: **substitui**, e o anterior fica em `documento_arquivo_anterior` (V17);
    - renovar continua só pela aba Documentos.
  - **Edição simultânea:**
    - cada linha leva o id e a versão do documento que a tela mostrava;
    - se outra pessoa informou, renovou ou corrigiu depois que o painel abriu, o módulo recusa (`DocumentoAlteradoPorOutraPessoa`);
    - o dono transforma essa recusa no 409 dele.
  - **RENAVAM e chassi:**
    - são dados do ônibus, sensíveis (`@Sensivel`);
    - aparecem mascarados na ficha e nunca na lista;
    - o "Mostrar" registra a leitura (ADR-020);
    - são únicos na empresa, contando os desativados.
- **Consequências:**
  - o histórico do ônibus passa a usar `consultarAlteracoes`, para as leituras de RENAVAM e chassi não aparecerem na ficha;
  - o painel carrega as linhas do passo Documentos só ao entrar nele: `/tipos-de-documento` no novo, a aba Documentos no editar.

## ADR-027 — Início com cartões que cada módulo acende (contrato `ContribuicaoDoInicio`)
- **Contexto:** a Home (A1) mostra números de quase todos os módulos. Se a Home consultasse cada módulo, ela dependeria de todos, e cada demanda nova mexeria no mesmo código (plano acelerado, seção 3).
- **Decisão (09/10/2026, demanda 019a):**
  - **Módulo `inicio`, sem tabela.** Ele define a interface pública `br.com.movia.inicio.ContribuicaoDoInicio` e as chaves de `LugaresDoInicio`, e monta `GET /api/inicio` para a empresa e o perfil da sessão. O `inicio` não depende de nenhum módulo de negócio: os módulos é que implementam a interface, e o `inicio` recebe a lista de implementações por injeção. O `ApplicationModules.verify()` garante a direção.
  - **Os 7 lugares** ficam num catálogo do `inicio`, na ordem do design, com os blocos esperados em cada um e os perfis que veem:

    | Ordem | Lugar (`LugaresDoInicio`) | Blocos | Perfis |
    |---|---|---|---|
    | 0 | `PRECISA_DE_VOCE` | (itens de todos os módulos) | gestão |
    | 1 | `VIAGENS_DE_HOJE` | `BLOCO_VIAGENS` | gestão |
    | 2 | `EM_VIAGEM_AGORA` | `BLOCO_EM_VIAGEM` | gestão |
    | 3 | `FROTA_E_MOTORISTAS` (cada bloco num cartão) | `BLOCO_FROTA`, `BLOCO_MOTORISTAS` | gestão; motoristas sem a manutenção |
    | 4 | `ALERTAS_E_OCORRENCIAS` | `BLOCO_ALERTAS`, `BLOCO_AVISOS`, `BLOCO_OCORRENCIAS` | gestão |
    | 5 | `MES_ANTERIOR` (título = mês anterior, "Setembro") | `BLOCO_MEDICOES` | administrador, diretor, administrativo |
    | 6 | `PROXIMOS_30_DIAS` | `BLOCO_CONTAS` | administrador, diretor, administrativo |
  - **O que uma contribuição devolve** (`contribuir(PedidoDoInicio)`, com o perfil e o dia de hoje em `America/Sao_Paulo`):
    - **blocos** (`Bloco`): lugar, chave, título (nulo usa o do catálogo), número principal, detalhes e lista, e os perfis que veem. Cada número (`Numero`) tem valor, rótulo já no plural certo, severidade e link para a lista já filtrada (nulo quando a lista ainda não existe);
    - **itens de "Precisa de você agora"** (`Item`): rótulo ("Bloqueante · documento"), texto, severidade, ação, rota, `desde` (para ordenar) e perfis que veem.
  - **Regras da montagem:**
    - bloco esperado sem contribuição sai `emBreve: true`, sem principal, detalhes nem lista ("nada de dado inventado");
    - lugar ou bloco que o perfil não vê **não vem** na resposta, nem como "em breve";
    - cada bloco tem um dono só: dois donos para o mesmo bloco é erro de programação (exceção);
    - os itens saem por severidade e, na mesma severidade, do mais antigo (`desde`) para o mais novo;
    - a resposta mantém o campo `empresa` da 002 (lido do banco pelo `empresas.EmpresaAtual`, com o isolamento) e traz `atualizadoEm`.
  - **A tela** (`frontend/src/app/inicio/`) desenha os cartões de forma genérica a partir da resposta. Componente especial (linha do tempo, mapa) entra em `frontend/src/app/inicio/cartoes/`, um arquivo por cartão.
  - **Alertas de documento sem o `documentos` conhecer os donos:** o `documentos` define a interface pública `DonosComDocumentos` (tipo do dono, donos ativos com o nome para os textos e perfis que veem), que a frota e os motoristas implementam. O bloco "Alertas" (`AlertasNoInicio`) conta vencidos, críticos e atenção dos donos ativos e lista os 3 mais urgentes. A consulta é interna do `documentos`: a API pública `DocumentosDosDonos` não precisou mudar (RN-8 da 019a). A 016a pode usar o mesmo caminho para a tela de Alertas.
- **Receita para acender um cartão** (ex.: 018a, Viagens de hoje):
  1. no módulo, crie um bean interno que implementa `ContribuicaoDoInicio` (modelo: `frota/internal/FrotaNoInicio.java`);
  2. devolva `new Bloco(LugaresDoInicio.VIAGENS_DE_HOJE, LugaresDoInicio.BLOCO_VIAGENS, null, principal, detalhes, lista, perfis)` com os números calculados na empresa do contexto (o RLS faz o isolamento) e, se houver, os itens de "Precisa de você";
  3. não mexa no `inicio` nem na tela, salvo para um componente especial em `inicio/cartoes/`;
  4. teste: o número com a massa, o perfil que não vê e o isolamento (modelos: `InicioComOSeedTest`, que sobe a aplicação num banco com o seed do perfil local, e `InicioIsolamentoTest`). O teste do "em breve" daquele bloco muda de lado.
- **Ampliação (09/10/2026, demanda 018a): linha do tempo no próprio `Bloco`.** A linha do tempo das "Viagens de hoje" não cabia no `Bloco`. Escolha: ampliar o contrato, e não criar uma rota do módulo, para a Home continuar com uma chamada só.
  - `Bloco` ganhou o campo opcional `linhaDoTempo` (lista de `Marca(hora "HH:mm", severidade, texto)`). Nulo = o bloco não tem faixa; lista vazia = faixa sem marcas (empresa sem viagens hoje). Um construtor com os 7 campos de antes mantém as contribuições existentes sem mudança.
  - `Severidade` ganhou `INFORMATIVO` (azul, "em andamento"), no fim do enum, para não mudar a ordem dos itens de "Precisa de você".
  - A tela desenha a faixa (04h à 01h, com a marca "agora · HH:MM" pela hora da resposta) em `frontend/src/app/inicio/cartoes/linha-do-tempo.ts` sempre que o bloco traz `linhaDoTempo`. O Mapa (025) pode reaproveitar o mesmo campo, se precisar.
- **Ampliação (09/10/2026, demanda 026): valores em reais e percentual no `Numero`.** O `valor` do `Numero` é inteiro e a tela o escreve com o separador de milhar; o cartão "Setembro" precisa de "R$ 410.535,00" e "99,1%". Escolha: o mais simples, um texto já formatado pelo módulo.
  - `Numero` ganhou o campo opcional `valorFormatado` (ex.: "R$ 410.535,00", "99,1%", "Só 1 de 5"). Quando vem, a tela mostra "{valorFormatado} {rotulo}" no lugar de "{valor} {rotulo}"; nulo mantém o comportamento de antes. O `valor` continua inteiro (o valor arredondado), para quem precisar comparar.
  - Um construtor com os 4 campos de antes mantém as contribuições existentes sem mudança.
  - A formatação em pt-BR fica no módulo que contribui (`medicoes/internal/MedicoesNoInicio`: `reais` e `percentual`). A 027 (Contas) usa o mesmo campo (`contas/internal/ContasNoInicio`), com "+ R$ 24.200,00" no em atraso.
- **Ampliação (09/10/2026, demanda 025): mini mapa no próprio `Bloco`.** O cartão "Em viagem agora" tem um mini mapa com os prefixos. Escolha: ampliar o contrato, como a 018a, e não fazer o cartão pedir `/api/mapa`, por dois motivos: a Home continua com uma chamada só, e a manutenção vê o cartão com os prefixos (025, RN-5) sem abrir o Mapa, que é 403 para ela.
  - `Bloco` ganhou o campo opcional `mapa` (`MiniMapa(legenda, marcadores)`, cada `Marcador(rotulo, latitude, longitude, percentual)`). Nulo = o bloco não tem mapa; marcadores vazios = mapa sem veículos. Os construtores de 7 campos (sem faixa nem mapa) e de 8 campos (com a faixa, 018a) continuam valendo. Esta ampliação não mexe no `Numero`.
  - A tela desenha o mini mapa em `frontend/src/app/inicio/cartoes/mapa.ts`, sem fundo de mapa (os prefixos ficam na caixa das coordenadas), para o Início não carregar o Leaflet.
- **Ampliação (10/10/2026, polimento do Início): o que faltava para desenhar os cartões como no design.** Todos os campos novos são opcionais, e os construtores de antes continuam valendo:
  - `Item` ganhou `destaques` (trechos do texto em negrito: nomes e prefixos), `assunto` (`veiculo-<id>` ou `motorista-<id>`) e `continuacao` (a frase que o item acrescenta quando se junta a outro), e o `desde` passou a ter hora (`LocalDateTime`; o construtor com `LocalDate` usa a meia-noite). Os conflitos da escala usam a saída da primeira viagem, e os itens do mesmo dia saem nessa ordem.
  - **Itens do mesmo assunto viram um cartão só** (ex.: o documento vencido de Rogério Campos e o conflito dele na escala): ficam no lugar do primeiro na ordem, com o rótulo, a severidade e o texto dele, seguidos da continuação dos outros; os destaques de todos; e a ação do mais recente, que é o problema de hoje (a escala).
  - `Numero` ganhou `apoio`, um número ou texto menor embaixo dele ("+ R$ 24.200 em atraso" sob o a receber).
  - `Linha` ganhou `percentual` (0 a 100), desenhado como barra (o trajeto feito, em "Em viagem agora").
  - `Bloco` ganhou `faixa` (`Faixa(total, cheios, legenda)`): segmentos iguais, os primeiros cheios, com o número escrito embaixo ("Só 1 de 5 medições foi faturada").
  - O catálogo dos lugares ganhou o link do título de cada cartão (`Cartao.link`: "ver todos" → `/alertas`, "medições" → `/financeiro/medicoes`, "contas" → `/financeiro/contas`).
  - A tela escolhe a disposição pela chave do lugar (Viagens de hoje com o total ao lado do título, Em viagem agora com o mapa à esquerda, o mês anterior com os números grandes e a faixa, os próximos 30 dias com 4 quadros); os outros lugares continuam genéricos.
- **Ampliação (11/10/2026, demanda 031): os lugares do Home v2.** O Início passou a seguir o `Home v2.dc.html`. O contrato continua o mesmo (uma chamada só, `empresa`, `atualizadoEm` e `cartoes`), e o catálogo troca os 7 lugares do A1 pelos 6 do Home v2:

    | Ordem | Lugar | Blocos (dono) | Perfis |
    |---|---|---|---|
    | 0 | `PRECISA_DE_VOCE` ("Precisa de atenção"; o `link` do cartão é `/escala`, ou `#notificacoes` para a manutenção) | itens de todos os módulos | gestão |
    | 1 | `VIAGENS_DE_HOJE` | `BLOCO_VIAGENS` (viagens) | gestão |
    | 2 | `FROTA` | `BLOCO_FROTA` (frota) | gestão |
    | 3 | `VENCIMENTOS` | `BLOCO_VENCIMENTOS` (documentos) | gestão |
    | 4 | `AGORA_NA_OPERACAO` (cada bloco num quadro) | `BLOCO_EM_VIAGEM` e `BLOCO_ATRASADAS` (viagens), `BLOCO_PARADOS` (frota), `BLOCO_RESERVA` (escala) | gestão; reserva sem a manutenção |
    | 5 | `DIARIO_DE_HOJE` | `BLOCO_DIARIO`, sem dono: sai "em breve" até a 031b (desde a 031b, montado pelo `inicio` com os fatos dos módulos) | gestão |

  - `Item` ganhou `resumo`: a frase curta do módulo ("1011 parado por documento", "viagem extra em conflito"), usada na descrição do cartão "Precisa de atenção" e no título de cada notificação. No item juntado vale o do primeiro.
  - O `apoio` do número principal de Viagens e de Frota leva o trecho da linha-resumo do topo ("53 viagens hoje", "15 de 18 ônibus prontos"), para a tela não montar plurais.
  - Saíram as contribuições `MapaNoInicio`, `MedicoesNoInicio` e `ContasNoInicio`, e os blocos de motoristas, avisos e ocorrências abertas (os itens de motoristas e ocorrências continuam). `MiniMapa`, `Faixa`, `Marca`/`linhaDoTempo`, `Linha.percentual` e `Numero.apoio` em outros usos ficam no contrato, sem uso; podem sair numa limpeza futura.
  - Na API pública: `OnibusNaOficina.Passagem` ganhou o `tipo` da OS ("oficina" ou "revisão" na Frota); `VeiculosIndisponiveis.Motivo` ganhou o trecho curto do resumo ("na oficina", "parado por documento", "sem rodar").
  - A tela deixou de ser genérica: `inicio.html` desenha cada lugar do Home v2 pela chave. A foto do topo vem do token `FOTO_DO_INICIO` (`frontend/src/app/inicio/foto-do-inicio.ts`).
- **Ampliação (11/10/2026, demanda 031b): o "Diário de hoje" com fatos de vários módulos.** O bloco `BLOCO_DIARIO` junta o que aconteceu hoje em cinco módulos, e um bloco tem um dono só. Escolha: os módulos mandam **fatos**, e o `inicio` monta o bloco, como já faz com os itens de "Precisa de você". A Home continua com uma chamada só, e nada é gravado.
  - `Contribuicao` ganhou `diario` (lista de `Fato`); o construtor de 2 campos continua valendo, sem fatos. `Fato(tipo, quando, destaque, texto, selo, corDoSelo, perfis, assunto)`: o `tipo` (`TipoDoFato`: `ATRASO`, `CONSERTO`, `QUEBRA`, `OCORRENCIA`, `AVISO`, `TROCA`) dá o ícone e a cor do ícone e desempata a mesma hora, nessa ordem; o `destaque` vai em negrito e o `texto` em cinza; o `selo` vem escrito, com a cor numa `Severidade` (laranja `CRITICO`, azul `INFORMATIVO`, verde `POSITIVO`, vermelho `BLOQUEANTE`, cinza `NEUTRO`).
  - **Montagem:** o `inicio` sempre preenche o bloco `diario` (não sai mais "em breve"), com o campo novo `BlocoDoCartao.diario` (`LinhaDoDiario(hora "HH:mm", tipo, destaque, texto, selo, corDoSelo)`; nulo nos outros blocos). Fica só o fato de hoje (horário de Brasília) que o perfil vê, do mais recente para o mais antigo.
  - **O mesmo fato em dois módulos** tem o mesmo `assunto` (`Fato.daViagem`, `Fato.daOcorrencia`), e fica o do tipo que vem antes: o atraso da viagem tira a ocorrência de atraso ligada a ela (031b, RN-2), e a quebra tira o aviso ligado a ela (016c).
  - **Donos dos fatos:** `ViagensNoInicio` (viagem concluída hoje acima da tolerância, pela chegada real), `ManutencaoNoInicio` (novo; OS aberta hoje), `OcorrenciasNoInicio` (ocorrência de hoje, com o filtro da manutenção da 023 e o status do aviso ligado), `PendenciasNoInicio` (problema avisado hoje; o de motorista sem a manutenção) e `EscalaNoInicio` (uma linha por troca de veículo ou de motorista da escala de hoje, que não foi desfeita, com "Enviado" ou "Não enviado"; sem a manutenção).
  - A tela mostra as 6 primeiras e "Ver todas →", que abre todas na mesma lista e vira "Ver menos"; sem fatos, "Nada registrado hoje.".
- **Ampliação (14/10/2026, demanda 020): o Início fora do sistema, para o resumo diário.** O resumo das 05:00 é uma fotografia do Início de cada perfil, para o número ser o mesmo em todas as telas.
  - API pública nova `inicio.FotografiaDoInicio`: monta o Início de um perfil num instante, na empresa do contexto e sem sessão (um job), com as mesmas contribuições do `GET /api/inicio`, e devolve os itens de "Precisa de você agora" e uma linha por cartão de "Hoje" (Viagens de hoje, Frota e Vencimentos, o número principal e os detalhes escritos como a tela). Ficam fora "Agora na operação" e o "Diário de hoje".
  - `PedidoDoInicio` ganhou `foraDoSistema` (o construtor de 2 campos continua valendo, com `false`). Com ele, quem escreve o tipo de um documento vencido no texto troca o tipo com abertura registrada (o exame toxicológico, ADR-024) por "documento obrigatório" (`TextosDosDocumentos.vencidos(lista, foraDoSistema)`; `DocumentosDosDonos.Vencido` ganhou `aberturaRegistrada`). Hoje fazem isso `MotoristasNoInicio` e `FrotaNoInicio`; uma contribuição nova que cite dado sensível precisa olhar o mesmo campo.
- **Consequências:**
  - `GET /api/inicio` também é a chamada que confere a sessão na tela de carregamento e a cada clique no menu: ficou mais pesada (algumas consultas por módulo). Se pesar, separar a conferência da sessão é débito técnico;
  - textos com o nome do tipo de documento ficam sem concordância de gênero ("licença de fretamento venceu em 30/09/2026"), como na 011a, porque o tipo é configurável.
  - a tela do Início aproveita a resposta da tela de carregamento feita há menos de 10 segundos (`SessaoService.aproveitarInicio`), e se atualiza sozinha a cada minuto, sem o esqueleto e só com a aba visível (polimento).

## ADR-028 — Mapa com Leaflet e o fundo do OpenStreetMap
- **Contexto:** a tela Mapa (025) desenha as linhas, os pontos e os veículos em viagem. Nem o plano nem o PROMPT-DEV escolhem a biblioteca, e não há PostGIS no caminho desta demanda (traços retos entre os pontos).
- **Decisão (09/10/2026, demanda 025):**
  - **Leaflet 1.9.4** (licença BSD-2-Clause), com versão exata no `package.json` e o `@types/leaflet` 1.9.22 só no desenvolvimento. O CSS do Leaflet entra nos estilos globais, porque o Leaflet cria os elementos fora dos componentes; o código fica só no pedaço da rota `/mapa` (o Início não carrega o Leaflet).
  - **Fundo do OpenStreetMap** (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`), com a atribuição "© OpenStreetMap" e o link para a página de direitos autorais, exigidos pela licença ODbL e pela política de uso dos tiles. Se o fundo não carregar (sem internet ou servidor fora), as linhas e os pontos continuam sobre um fundo liso, com "Mapa de fundo indisponível".
  - A tela fala com o mapa por uma interface pequena (`DesenhoDoMapa`, em `frontend/src/app/mapa/desenho-do-mapa.ts`): os testes de componente trocam o Leaflet por um desenho falso, e o desenho com Leaflet tem o seu próprio teste.
  - Os textos dos pontos e dos prefixos entram no mapa como texto, nunca como HTML.
- **Consequências:**
  - os tiles do OpenStreetMap servem para a demonstração. A política de uso deles não aceita tráfego pesado: para produção, escolher um provedor de tiles (com contrato) ou servir os próprios, e trocar só a URL e a atribuição;
  - se a casca ganhar uma política de segurança de conteúdo (CSP), ela precisa liberar `https://tile.openstreetmap.org` em `img-src`. Hoje não há CSP;
  - o Leaflet é CommonJS: o build lista `leaflet` em `allowedCommonJsDependencies`.

## ADR-029 — Contas e lista de usuários por funções fechadas, vínculos no contexto de cada empresa
- **Contexto:** a demanda 008 cadastra uma pessoa em uma ou mais empresas, com um perfil em cada, e lista quem acessa a empresa. A tabela `usuario` é global e fechada para a aplicação (ADR-016), e o vínculo é tabela de negócio com RLS. Criar a conta, saber se o e-mail já tem conta e montar a lista exigem ler ou gravar `usuario`; gravar vínculos em várias empresas, tudo ou nada, exige mais de uma empresa na mesma transação.
- **Decisão (10/10/2026, demanda 008):**
  - **Conta por funções `SECURITY DEFINER` (migração V34), e não por acesso à tabela:**
    - `conta_por_email(email)` devolve só id, nome e situação, sem a senha nem a marca de admin do sistema;
    - `criar_conta(id, nome, email, hash)` grava a conta com `senha_provisoria = true` e `admin_sistema = false`, sempre;
    - `pessoas_da_empresa()` devolve nome, e-mail e perfil das pessoas com vínculo ativo na empresa do contexto (`movia.empresa_atual()`). Sem contexto, nada volta, e nunca volta nada dos vínculos com outras empresas.
  - A tabela `usuario` continua com `REVOKE ALL` para a aplicação. As únicas chamadas a essas funções ficam no módulo `usuarios` (`ContasJdbc`), atrás da rota `/api/usuarios`, só para o perfil `administrador`.
  - **Vínculos no contexto de cada empresa, na mesma transação:** `TrocaDeEmpresa` (interna ao módulo `usuarios`) troca o `app.empresa_id` da transação com `set_config(..., true)` antes de ler ou gravar o vínculo de cada empresa, e volta para a empresa da sessão depois. É o mesmo jeito do seed (002): o RLS continua valendo em cada gravação, e o `WITH CHECK` recusa um vínculo fora da empresa da vez.
  - A troca só aceita a empresa da sessão ou, para o admin do sistema, uma empresa ativa. Ela é conferida de novo a cada chamada, além da validação do serviço (403 "Você não tem acesso a esta empresa.").
  - O histórico (003) de cada vínculo é gravado no contexto da própria empresa, com `RegistroDeHistorico`, sem a senha.
  - **Senha provisória:** 12 caracteres sorteados com `SecureRandom` entre letras e números, sem 0, O, 1, l e I. Só o hash vai para o banco, e o texto só sai na resposta do cadastro.
- **Por quê:**
  - mantém a ADR-016: a aplicação continua sem ler a tabela de usuários, e cada função devolve o mínimo de que a tela precisa;
  - uma transação só garante o tudo ou nada (RN-13), o que transações separadas por empresa não garantem;
  - nada desliga nem contorna o RLS: a empresa muda, mas cada linha continua presa à empresa da vez.
- **Consequências:**
  - `TrocaDeEmpresa` é o segundo caminho que mexe em mais de uma empresa, depois do executor de jobs. Ela fica fechada no módulo `usuarios`, e o seu teste (`CadastroTudoOuNadaTest`) prova a recusa de empresa fora do acesso e o desfazer de tudo quando o segundo vínculo falha;
  - quem cadastra um e-mail que já tem conta fica sabendo que a pessoa usa o Movia, mas não onde (008, P-7);
  - a 009 usa a coluna `senha_provisoria` para exigir a troca no primeiro acesso. Até lá, a senha provisória vale como senha comum.
- **Ampliação (14/10/2026, demanda 020): a API pública `usuarios.PessoasDaEmpresa`.** O resumo diário precisa do nome, do e-mail e do perfil de quem tem acesso ativo à empresa do contexto. Em vez de outra função, o módulo `usuarios` expõe a leitura que já existe (`pessoas_da_empresa`, por `ContasJdbc`), filtrada para vínculo ativo e conta ativa. Nada lê a tabela `usuario` fora das funções, e nada volta de outras empresas.
- **Revista na 009 (10/10/2026, migração V37):**
  - **Sessão restrita:** com a senha provisória, o login abre uma sessão sem empresa e com um papel só (`SENHA_PROVISORIA`), que só chega a `POST /api/sessao/senha` e a "Sair"; qualquer outra rota, inclusive `GET /api/sessao`, recebe 403 "Crie sua senha para continuar." com `criarSenha: true`, que a tela usa para voltar à "Crie sua senha".
  - **Troca:** `criar_senha_propria` só troca se a senha ainda é a provisória lida antes (`hash_da_senha_provisoria`); uma nova senha provisória gerada no meio vence, e a sessão restrita recebe 401. O histórico "criou a própria senha" vai para cada empresa com vínculo ativo pelo evento `SenhaPropriaCriada` (módulo `empresas`), ouvido pelo módulo `usuarios` na mesma transação, com `TrocaDeEmpresa` restrita às empresas da própria conta logada.
  - **Nova senha provisória:** `definir_senha_provisoria` só vale para quem tem vínculo ativo na empresa do contexto. `pessoas_da_empresa` passou a dizer se a senha é provisória e se só a equipe Movia gera a nova senha (vínculo ativo em outra empresa, ou a marca de admin do sistema), sem dizer qual empresa. A API pública `AcessoDasContas` (módulo `empresas`) encerra todas as sessões da conta e o bloqueio de login (021-b, RN-13). Quem pode gerar fica só em `QuemGeraSenhaProvisoria`: vale a opção (a) da P-6 da 008 (admin da empresa e equipe Movia, resposta de 10/10/2026); passar a (b) seria trocar `ADMIN_DA_EMPRESA_GERA` para `false`.
  - **Hash:** as senhas novas passam a ser gravadas com PBKDF2 (`pbkdf2@SpringSecurity_v5_8`), porque a 009 aceita até 128 caracteres e o bcrypt recusa mais de 72 bytes. Os hashes `{bcrypt}` já gravados (seed e contas antigas) continuam valendo. O tempo de conferência dos dois algoritmos é parecido, mas não igual (débito anotado na 009).
- **Revista na 010 (10/10/2026, migração V40):**
  - **Desativar, não apagar:** o vínculo ganha `desativado_em`, `motivo_desativacao` (texto livre, até 200 caracteres) e `versao`; o autor fica no histórico. Reativar volta com o mesmo perfil. `pessoas_da_empresa` passa a trazer também os acessos desativados da empresa do contexto, com a data, a situação da conta e a versão da conta; os vínculos inativos de quem tem a marca de admin do sistema ficam de fora.
  - **Nome da conta:** `renomear_conta(usuario, versao, nome)` só troca para quem tem vínculo ativo na empresa do contexto e só se a versão da conta (`usuario.versao`, nova) ainda é a lida pelo painel. Quem pode trocar fica em `QuemEditaUsuario` (admin do sistema, ou admin da empresa para quem não tem vínculo ativo em outra empresa nem a marca). A entrada "Nome: antes → depois" vai para cada empresa em que a pessoa tem vínculo, ativo ou não (`empresas_com_vinculo`), pela `TrocaDeEmpresa`, que confere que a pessoa tem vínculo com a empresa da sessão.
  - **Edição simultânea sem revelar outras empresas:** o painel envia a versão da conta e a de cada vínculo que mostrou. O admin da empresa só confere a da conta e a do vínculo da empresa dele, então a mudança de um vínculo em outra empresa não lhe dá 409.
  - **Sessões:** a API pública `AcessoDasContas` ganha `encerrarSessoesNaEmpresa(usuario, empresa)`, que apaga só as sessões `usuario:empresa`. A troca de perfil e a desativação encerram as sessões da pessoa naquela empresa; as outras empresas seguem.
  - **Admin do sistema:** lê o vínculo da pessoa em cada empresa ativa pela `TrocaDeEmpresa` (RLS de cada uma), sem função nova que leia vínculos de todas as empresas.

## ADR-030 — Gravação das viagens com histórico explícito e o seed do dia
- **Contexto:** a 018b traz as primeiras ações que gravam nas viagens (cancelar, desfazer, não realizada e excluir). O módulo `viagens` grava com SQL (`JdbcClient`), fora do ouvinte da JPA (ADR-019). A 015b (trocar na escala) e a 018d (criar e editar) também vão gravar viagens. O seed local era reaplicado a cada subida (`${flyway:timestamp}`), o que desfaria qualquer ação no dia seguinte e também no mesmo dia.
- **Decisão (10/10/2026, demanda 018b):**
  - **Caminho de gravação único**, na API pública do módulo: `viagens.GravacaoDeViagens`. Cada operação trava a linha (`select ... for update`), confere a situação no estado atual do servidor (409 se mudou, RN-14), grava e registra no histórico pelo `RegistroDeHistorico` (que ganhou a sobrecarga com o motivo), na mesma transação. As próximas demandas usam `alterar(id, operacao, decidir)`: a função recebe a viagem gravada (`Gravada`) e devolve a `Mudanca` (campos, motivo e detalhe); o caminho grava só o que mudou e monta o antes → depois. Recusas saem como `RecusaNaViagem` (status e mensagem, em `ProblemDetail`).
  - **Exclusão sem apagar a linha:** colunas `excluida_em`, `excluida_por` e `motivo_exclusao` (V35). `doDia`, `doPeriodo` e as abas deixam a excluída de fora; `buscar` a devolve com `Viagem.exclusao`. O nº continua ocupado no dia.
  - **Histórico:** entidade `viagem`; cancelar = `cancelamento`; desfazer e não realizada = `alteracao`, com `detalhe.acao` (`desfez_cancelamento`, `nao_realizada`); excluir = `exclusao`. A ciência do aviso de medição vai em `detalhe.medicao`. Horários em "HH:mm", status pelo código (a tela traduz).
  - **Aviso de medição sem ciclo:** a interface `viagens.MedicoesDasViagens` é implementada por `medicoes` (que já depende de `viagens`); `viagens` a recebe como opcional.
  - **Seed do dia:** os 7 seeds com datas relativas usam o placeholder `${diaDaMassa}` como o próprio D (`'${diaDaMassa}'::date`), no lugar do `${flyway:timestamp}` e do `current_setting('movia.dia_da_massa')`. O valor vem de `DiaDaMassa` (um `FlywayConfigurationCustomizer`): hoje em São Paulo, salvo quando `spring.flyway.placeholders.diaDaMassa` já vem configurado (os testes usam 2026-10-06). Como o Flyway calcula o checksum dos repetíveis depois de trocar os placeholders, eles só são reaplicados quando o conteúdo muda ou na primeira subida de um dia novo. Ao reaplicar, o seed das viagens desfaz a exclusão das viagens da massa e apaga o histórico delas (só a entidade `viagem`, só os ids da massa, só na IML, com o papel dono e o RLS da IML). O papel da aplicação continua só com `INSERT` e `SELECT` no histórico.
- **Consequências:**
  - no ambiente local, o que se faz na tela fica até a virada do dia; na primeira subida do dia seguinte, a demonstração recomeça (como o "Reiniciar demo" do protótipo);
  - as outras entidades da massa (OS, ocorrências, medições) continuam sem limpeza de histórico na virada do dia: as demandas "b" de cada módulo avaliam;
  - quem ler `movia.viagem` com SQL direto (como a lista de ocorrências) precisa decidir se mostra a excluída.
- **Ampliação (10/10/2026, demanda 015b): veículo e motorista no caminho de gravação.**
  - `GravacaoDeViagens.Campo` ganhou `VEICULO` e `MOTORISTA`; a `Gravada` ganhou o veículo e o motorista atuais como `Referencia(id, rotulo)`. Para esses campos, o caminho compara pelo id, grava o id e põe no histórico o rótulo (prefixo ou nome), nunca o id. A 018d acrescenta os horários do mesmo jeito.
  - A troca na escala usa `alterar` com `detalhe.acao = troca_na_escala` e o motivo (o rótulo do conflito na sugestão; opcional na troca manual). Várias viagens numa confirmação rodam numa transação só: se uma recusa, nenhuma muda.
  - O módulo `escala` registra cada troca e cada afastamento em `escala_alteracao` (V39), com `enviada_em` nulo, para a 015c enviar e desfazer; a lista de quem pode substituir e a troca ficam abertas na API pública `escala.TrocasNaEscala` (016c).
- **Ampliação (10/10/2026, demanda 015c): enviar e desfazer as alterações da escala.**
  - "Alterado, não enviado" passa a ser calculado: para cada viagem e campo, o valor do último envio (o "depois" da última alteração enviada) ou o da escala (o "antes" da primeira) contra o atual. Trocar e voltar ao que era não conta. Por isso **toda troca de veículo ou motorista de uma viagem de hoje precisa ficar em `escala_alteracao`**; se a 018d trocar fora da escala, registra a alteração também.
  - `escala_alteracao` ganhou a ordem de gravação (`ordem`, identidade), o envio (`envio_id`) e o desfazer (`desfeita_em`, `desfeita_por`) na V42. "Marcar como enviadas" grava `escala_envio` (quem, quando, quantas, os motoristas e o texto) e marca só as alterações da prévia; o histórico da empresa recebe a entidade `escala_envio` sem o texto.
  - Desfazer volta a viagem pelo `GravacaoDeViagens.alterar` (`detalhe.acao = desfez_troca_na_escala`, motivo "Desfeito na escala antes do envio"), só se a ação ainda é a última do campo na viagem; o afastamento desfeito vai ao histórico do motorista (`desfez_afastamento`). Nada é apagado.
- **Ampliação (10/10/2026, demanda 018d): criar, editar a marcada e corrigir a concluída.**
  - Nova API pública `viagens.EdicaoDeViagens` (`criar`, `editar`, `corrigir`). Criar insere a viagem Programada com o maior nº do dia mais 1, contando as excluídas, sob uma trava transacional por empresa e dia (`pg_advisory_xact_lock`), e registra `criacao` no histórico com os campos preenchidos. Editar e corrigir usam `alterar`, com `detalhe.acao` = `edicao` ou `correcao` (esta com o motivo e a ciência da medição).
  - `Campo` ganhou data, nº, linha, turno, sentido, saída e chegada previstas, passageiros previstos e observação (linha e turno como `Referencia`). A chegada (prevista ou real) antes da saída é gravada no dia seguinte; com a data trocada, os horários previstos vão para o dia novo. `alterar` passa a devolver se algo mudou e não grava nada nem registra entrada quando nenhum campo é diferente do gravado.
  - **Versão da viagem (V43):** coluna `versao`, que sobe a cada gravação pelo caminho (inclusive troca na escala e exclusão). A edição e a correção mandam a versão que o painel abriu; diferente, 409 e nada gravado.
  - **Disponibilidade sem ciclo:** a interface `viagens.DisponibilidadeParaViagens` (sugeridos, outros com menos lugares e indisponíveis com o motivo e a frase da recusa) é implementada pelo módulo `escala` (`DisponibilidadeNaEscala`), com a mesma leitura do dia da 015a/015b: documento vencido e oficina pelas `VeiculosIndisponiveis`, "pode dirigir", ausência e sobreposição em [saída, chegada). `viagens` a recebe como opcional e, sem implementação, recusa veículo e motorista (falha fechada). A correção não confere disponibilidade.
  - **Troca de hoje fora da escala (regra da 015c):** a edição da marcada de hoje que troca o veículo ou o motorista publica o evento público `viagens.VeiculoOuMotoristaAlterado` dentro da transação da edição; a `escala` o ouve (`AlteracoesPelasViagens`, `@EventListener` síncrono) e grava em `escala_alteracao` na mesma transação, como a 024b fez com a frota. Tirar o veículo ou o motorista ("a definir") não é registrado, porque a troca exige o "depois". A correção da concluída não gera alteração a enviar.
  - **Seed:** `criada_por` (V43) marca a viagem criada pela tela. O seed das viagens apaga, antes de reaplicar a massa, as criadas da IML com o histórico, os trechos, as alterações da escala e as falhas de medição delas, e solta a ocorrência que apontava para elas (só no perfil local).

## ADR-031 — Importar planilha: leitura no servidor, só os novos válidos, registro sem o arquivo
- **Contexto:** a 012 traz a carga inicial da frota por planilha (HANDOFF §7 e §11), e a 012b vai fazer o mesmo com os motoristas. Ainda não sabemos como é a planilha da Irmãos Lessa, então o usuário liga as colunas dele aos campos do sistema. As respostas da coordenação às P-1 a P-6 da 012 definiram as regras.
- **Decisão (10/10/2026, demanda 012):**
  - **Biblioteca:** o .xlsx é lido no servidor com o **FastExcel** (`org.dhatim:fastexcel-reader` **0.20.2**, licença Apache 2.0), que lê a aba em fluxo, sem montar a planilha inteira na memória, e traz o formato de cada célula (para reconhecer as datas) e o valor calculado das fórmulas. O Apache POI foi descartado: o `XSSFWorkbook` carrega o arquivo inteiro na memória, e o modo em fluxo dele exige montar o leitor de XML à mão. A tela só envia o arquivo e mostra a prévia.
  - **Formatos e limites (P-3 e P-4):** .xlsx (Excel 2007 em diante) e CSV (`;` ou `,`, detectado pelo cabeçalho; UTF-8 com ou sem BOM, ou Windows-1252), conferidos pelo **conteúdo**; .xls, .ods e o resto são recusados com a orientação de "Salvar como". Até **5 MB** e **500 linhas** de dados. Antes de abrir, o pacote do .xlsx é descompactado pelo diretório central (o mesmo que a biblioteca usa, pelo `commons-compress` 1.28.0, que já vem com ela) com limite de **50 MB** descompactados e de 1.000 entradas: um arquivo feito para travar a leitura é recusado como "não abre", sem esgotar a memória. Cada linha lê até 100 colunas.
  - **O arquivo não é guardado (P-5):** ele vai de novo em cada passo (ler, conferir, importar) e é descartado; nada vai para o storage dos documentos (ADR-024).
  - **Só os novos e válidos, em bloco (P-1):** a importação grava só as linhas novas sem erro, todas numa transação (ônibus, RENAVAM, chassi e documentos, pelo mesmo caminho do painel da 011c, `DocumentosDosDonos.aplicarNoCadastro`). Ao importar, a API lê e confere tudo de novo, com uma trava por empresa e tipo de importação (`pg_advisory_xact_lock`), e só grava se a conferência der a mesma da tela (assinatura SHA-256 das linhas conferidas); senão, 409 com a conferência de agora. Corrida com o painel (o banco recusa o prefixo repetido) também vira 409. Não há "Desfazer" (P-6): o ônibus importado por engano é desativado na ficha (ADR-010).
  - **Já cadastrado não muda (P-2):** a chave é o prefixo; a linha de um ônibus que já existe (na frota ou desativado) só mostra as diferenças dos campos ligados, e RENAVAM e chassi só pelo nome, sem valores.
  - **Registro:** tabela de negócio `movia.importacao` (V46, RLS forçado), só com `INSERT` e `SELECT` para a aplicação: quem, quando, o nome do arquivo (sem caminho, até 120 caracteres), a aba, o que foi importado, os números (lidas, cadastrados, já cadastrados, com erro), os cadastrados (id e prefixo) e as linhas com erro (nº, prefixo e placa e as mensagens, sem RENAVAM nem chassi). Leitura e conferência sem importar não são registradas. O histórico de cada ônibus cadastrado diz de qual planilha ele veio (`detalhe.planilha` na entrada de criação, pelo novo `Auditoria.comDetalhe`).
  - **Módulo `importacao`, genérico:** a leitura, a ligação das colunas, a conferência, a gravação em bloco, o registro e as rotas `/api/importacoes/{oQue}` ficam nele. Quem conhece o cadastro implementa `importacao.ImportadorDePlanilha` (campos, valores padrão, textos, conferência e gravação), como o `ContribuicaoDoInicio` da ADR-027: a frota implementa `onibus`, e a 012b implementa os motoristas sem mudar o módulo. As leituras comuns (inteiro, sim ou não, datas) estão em `importacao.ValoresDaPlanilha`. Na tela, o modal `importacao/ModalDeImportacao` recebe o tipo e os textos.
- **Consequências:**
  - o arquivo trafega até três vezes (ler, conferir, importar); com o limite de 5 MB, é aceitável e evita guardar dado que não é da frota (LGPD);
  - a lista de títulos sugeridos (RN-10) é hipótese até a planilha do diretor chegar (P-7 da 012);
  - acima de 12 MB, o limite do servidor responde com a mensagem do anexo de documento (10 MB); a tela não deixa enviar acima de 5 MB.
- **Motoristas (14/10/2026, demanda 012b):** a importação dos motoristas (`motoristas`) usa o mesmo módulo, rotas e tabela (`o_que = 'motoristas'`), sem migração nova. A chave do "já cadastrado" é o **CPF** (P-2 da 012b), e a categoria aceita AD e AE como D e E (P-1). Por causa da LGPD, o importador ganhou três pontos de extensão em `ImportadorDePlanilha`, neutros para a frota: `amostra` (os exemplos do passo 2 com só números e pontuação e 9 dígitos ou mais saem do servidor como `*******8900`, qualquer que seja a coluna), `registraIdentificacaoDosErros` (as linhas com erro dos motoristas ficam no registro só com o nº e as mensagens, sem nome, CPF, CNH nem telefone, P-3) e `noDetalhe` (o registro guarda só o id dos cadastrados, e o detalhe lê o nome do cadastro). A conferência mostra o CPF mascarado como na ficha, e nenhuma mensagem repete CPF, CNH nem telefone.

## ADR-032 — Configurações da empresa: o nome pela coluna, cada configuração no seu dono e a tela num módulo próprio
- **Contexto:** a 035 deixa o administrador da empresa mudar o nome, o telefone e o logo da empresa, as faixas dos prazos dos documentos (ADR-025) e os limites da preventiva "próxima" (024). A V1 fechou a tabela `empresa` para a aplicação ("cadastro de empresas não é da aplicação"), e cada configuração já tinha, ou passa a ter, um módulo dono.
- **Decisão (12/10/2026, demanda 035):**
  - **Nome da empresa:** exceção pequena e explícita, na V54: `GRANT UPDATE (nome) ON movia.empresa` ao papel da aplicação. Só a coluna `nome` pode mudar; a política `empresa_isolamento` (FOR ALL, `USING` e `WITH CHECK` pela empresa do contexto) limita a mudança à linha da própria empresa. Inserir, apagar e mudar código, situação ou data continuam fechados. O código de 3 letras não muda pela aplicação.
  - **Donos:** nome, telefone e logo atual são do módulo `empresas` (`DadosDaEmpresa`; tabelas `empresa_dados` e `empresa_logo`); as faixas, do `documentos` (`FaixasDosPrazos`, sobre a `faixa_severidade` da V16); os limites da preventiva, do `manutencao` (`LimitesDaPreventiva`, tabela `preventiva_limite`, sem linha valem 1.000 km e 15 dias). O arquivo do logo vai para o object storage dos documentos (ADR-024) pela API pública `documentos.ArquivosDaEmpresa` (chave `<empresa>/logo/<uuid>`, sem o nome do arquivo); trocar ou remover só muda o logo atual, e todo logo enviado fica registrado em `empresa_logo` (nada se apaga).
  - **Módulo `configuracoes`:** só a tela (rotas `/api/configuracoes`). Ele não tem tabela: grava pelo dono, confere a versão de cada seção (409 para quem salvou com a tela velha) e registra no histórico da empresa (entidade `configuracoes`, registro = id da empresa) na mesma transação. Nenhum módulo depende dele. A escala lê o telefone por `DadosDaEmpresa` para o rodapé da mensagem da 015c.
  - **Sessão:** `GET /api/sessao` passa a ler o nome vigente e o id do logo atual da empresa a cada chamada (antes, o nome ficava guardado no login), para o menu de todos os perfis acompanhar a mudança.
- **Consequências:**
  - uma linha a mais por empresa em `empresa_dados` e em `preventiva_limite` só depois da primeira gravação;
  - o logo sai por `GET /api/configuracoes/logo` para toda a gestão da empresa, com cache privado de um dia; o endereço leva o id do logo, então a troca aparece na hora;
  - mudar o código ou criar empresas continua com a equipe Movia, no banco.
- **Revista pela ADR-037 (22/10/2026, demanda 046):** nome, sigla, telefone e logo saíram das Configurações e foram para o cadastro do cliente, do admin do sistema, que também cria empresas e muda a sigla.

## ADR-034 — Conferência de prazos: alertas na leitura, pendência só para o responsável, idempotência no banco e a falha à vista
- **Contexto:** a 017b põe um responsável em cada documento e preventiva que vence. A ADR-025 recusou gravar a situação do documento porque isso exigiria uma tarefa agendada que pode falhar, e o HANDOFF §11 pede monitoramento do agendador.
- **Decisão (14/10/2026, demanda 017b):**
  - **Alertas continuam calculados na leitura** (P-1). A conferência só materializa uma pendência de prazo (`pendencia` da 016b, tipo `prazo`, origem `regra`) por linha de Alertas fora de Planejamento, com quem cuida, status e histórico, sem guardar a severidade. Se ela falhar, nenhum alerta some; perde-se só o responsável dos itens novos e o encerramento dos resolvidos até a próxima conferência. A conferência lê as linhas pelo mesmo cálculo da tela (as faixas e os limites da preventiva da 035 valem nela sem código a mais).
  - **Sem ciclo entre módulos:** o `documentos` publica `PrazosDosAlertas` (as linhas com o id da fonte e o motivo de saída da janela) e a interface `AcompanhamentoDosPrazos` (o chip da linha), que o `pendencias` implementa; a `manutencao` entra pela `FonteDeAlertas`.
  - **Horários** em configuração (`movia.prazos.conferencia.*`, `America/Sao_Paulo`, `-` desliga): 04:30 em todas as empresas ativas; de hora em hora, das 05:30 às 23:30, só nas sem conferência concluída no dia; alarme às 06:00. Nos testes, desligados: os testes chamam a conferência com o relógio injetado.
  - **Uma empresa por vez**, pelo `ExecutorPorEmpresa` (001), numa transação com a empresa no contexto e a tarefa "Conferência de prazos" (autor "Sistema" no histórico), com `pg_advisory_xact_lock` por empresa. Tudo ou nada: pendências, encerramentos e histórico (`RegistroDeHistorico`, ADR-019) na mesma transação.
  - **Idempotência pelo banco:** dois índices únicos parciais garantem no máximo uma pendência de prazo aberta por documento e por item do plano; chaves estrangeiras compostas com o `empresa_id` impedem ligar fonte e alvo de outra empresa. A conferência compara o que existe com o que deveria existir; sem mudança, não grava nada.
  - **Registro de execução** em `conferencia_de_prazos` (RLS forçado, sem `UPDATE`/`DELETE` para a aplicação). A falha é gravada numa transação própria, depois do rollback, com uma mensagem curta sem dado pessoal; o detalhe vai só para o log.
  - **Monitoramento (RN-18):** log de erro com o texto fixo "Conferência de prazos falhou" (id e código da empresa); alarme às 06:00 com a quantidade e os códigos das atrasadas ou com falha; indicador `/actuator/health/prazos` com só a quantidade de empresas ativas sem conferência concluída hoje, sempre `UP` (ou `UNKNOWN`), para não derrubar a aplicação. Procedimento em `docs/suporte.md`.
  - **Recuperação na tela:** "Conferir agora" (administrador e diretor) roda só a empresa da sessão; dois pedidos simultâneos da mesma empresa usam a mesma execução.
- **Consequências:**
  - o encerramento de um prazo espera a próxima conferência (ou o "Conferir agora"); o encerramento na hora fica para a demanda dos botões rápidos de Alertas;
  - a pendência de prazo não entra em "Precisa de você", na Escala, no aviso repetido nem nas ações de encerrar da 016c (409);
  - a 020 (resumo diário) pode ler as pendências e o registro de execução.

## ADR-035 — Resumo diário: e-mail por SMTP configurável, fotografia do Início e link público assinado
- **Contexto:** a 020 manda às 05:00, por e-mail, o que precisa de atenção hoje, com um link público que vale até o fim do dia e um botão para compartilhar no WhatsApp (sem API). É a primeira saída de dados da empresa para fora do sistema e a primeira rota sem login que mostra dado de empresa.
- **Decisão (14/10/2026, demanda 020):**
  - **Módulo `notificacoes`** (PROMPT-DEV §5), sem dependentes: a escolha de cada pessoa (`resumo_escolha`), a fotografia do Início de cada perfil e dia (`resumo_fotografia`, conteúdo em JSON, já sem dado sensível) e o registro de cada envio (`resumo_envio`), as três com `empresa_id`, RLS forçado e índice por `empresa_id` (V63). Usa `inicio.FotografiaDoInicio`, `usuarios.PessoasDaEmpresa` e `empresas.ExecutorPorEmpresa` (ampliações das ADR-027 e ADR-029).
  - **E-mail:** `spring-boot-starter-mail` (Jakarta Mail), com o `JavaMailSenderImpl` montado pelo próprio módulo a partir de `MOVIA_SMTP_ENDERECO`, `_PORTA`, `_USUARIO`, `_SENHA`, `_SEGURANCA` (`nenhuma`, `starttls` ou `ssl`) e `_REMETENTE`, sem valor real no repositório. Sem endereço, a aplicação sobe, o job não faz nada e o log avisa uma vez. HTML com a alternativa em texto puro, sem imagens.
  - **Ambiente local e testes:** o Mailpit (`axllent/mailpit`) no `compose.yaml` guarda as mensagens e mostra em `http://localhost:8025`; o perfil local aponta para ele. Os testes usam o GreenMail em memória, só em `127.0.0.1`: nenhum e-mail sai da máquina.
  - **Job:** `@Scheduled` a cada minuto (`movia.resumo.verificacao`; "-" desliga, como nos testes), que só age a partir de `movia.resumo.hora` (05:00, igual para todas as empresas). Duas passadas pelo `ExecutorPorEmpresa`: preparar (fotografia do perfil na primeira vez e envio pendente por pessoa, até o fim da janela de 2 horas) e enviar (reserva, envio e marcação, cada um na própria transação, para o e-mail que saiu não voltar a sair). Falha no SMTP: nova tentativa a cada 15 minutos com a mesma fotografia; depois das 07:00, "falhou", e o log tem o e-mail mascarado (`di***@exemplo.com.br`), nunca o conteúdo. A unicidade (empresa, pessoa, dia) está no banco: reiniciar ou rodar de novo não manda outro e-mail.
  - **Link público:** `GET /api/publico/resumos/{codigo}`, liberado sem login na configuração de segurança. O código tem a empresa, a fotografia e a hora em que expira (meia-noite do dia seguinte em São Paulo) e a assinatura HMAC-SHA256 delas com `MOVIA_RESUMO_SEGREDO` (obrigatório, 32 caracteres ou mais, sem valor padrão, como o `MOVIA_LOGIN_SEGREDO` da ADR-023), em Base64 para endereço, 96 caracteres sem sobra de bits. A empresa da consulta vem só do código conferido, e a leitura roda no contexto dela (RLS). Inválido, adulterado, de outro segredo ou de fotografia inexistente: 404 "Link inválido.", igual; depois do fim do dia, 410. Toda resposta leva `Cache-Control: no-store`, `X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer`; o log da abertura tem o id da fotografia, não o código.
  - **WhatsApp:** `https://wa.me/?text=…` sem número, montado no servidor junto com o e-mail.
  - **Escolha:** `GET` e `PUT /api/resumo-diario/escolha`, só da própria sessão (outro id no corpo é ignorado), com histórico da empresa (entidade `resumo_diario`, registro = id da pessoa). O admin do sistema não tem vínculo, não recebe e não vê o interruptor.
- **Consequências:**
  - variável obrigatória nova (`MOVIA_RESUMO_SEGREDO`) no `.env`, no CI e no `scripts/verificar.sh`; quem já tinha um `.env` precisa acrescentá-la;
  - trocar o segredo invalida os links do dia; as fotografias e os envios ficam guardados (retenção e limpeza ficam para depois);
  - escolher o provedor de produção e configurar o domínio (SPF, DKIM) é implantação;
  - o job percorre todas as empresas ativas a cada minuto só entre 05:00 e o fim do dia; depois que tudo saiu, descansa até o dia seguinte.

## ADR-036 — Fadiga: eventos do fornecedor com chave própria, vídeo de exemplo desenhado e descanso calculado na leitura
- **Contexto:** a Isabela pediu, em 15/10/2026, uma lista dos sinais de fadiga e, em cada um, a evidência:
  - vídeo da cabine no cochilo;
  - mapa, velocidade e câmeras na freada.

  O Movia não tem câmera nem telemetria integradas, e o fornecedor ainda não foi escolhido. A decisão dela foi uma primeira versão com eventos e vídeos de exemplo na massa e uma API pronta para o fornecedor (demanda 045).
- **Decisão (15/10/2026, demanda 045):**
  - **Módulo `fadiga`.** Ele guarda os eventos em `fadiga_evento`, com a série de telemetria em `jsonb`: `{t, v, lat, lon}` a cada meio segundo, num trecho em volta do evento. Os vídeos ficam em `fadiga_video`: cada envio é uma linha, vale a mais recente e nada se apaga. O arquivo vai para o object storage dos documentos pela API pública `documentos.ArquivosDaEmpresa` (ADR-024).
  - **Motorista e viagem vêm do Movia, não do equipamento.** O fornecedor manda o prefixo do ônibus e o horário; o Movia acha a viagem do ônibus naquele horário pelos horários previstos e, nela, o motorista.
  - **API do fornecedor numa cadeia de segurança própria.** Ela atende `/api/integracao/**` e vem antes da cadeia da gestão, sem sessão, sem CSRF e sem CORS, só com `Authorization: Bearer <chave>`.
    - A chave é por empresa, e o banco guarda só o SHA-256 dela (`fadiga_integracao`).
    - Antes de haver empresa no contexto, a busca usa a função privilegiada `movia.empresa_da_integracao_fadiga(hash)`, que devolve só o id da empresa, como a `listar_empresas` da V1.
    - A empresa fica no contexto de isolamento durante a requisição, e a referência do fornecedor é única por empresa (reenviar não duplica).
    - Nesta fase, a equipe Movia cria as chaves no banco.
  - **Vídeo de exemplo.** O vídeo da massa não tem arquivo (`exemplo = true`). A tela desenha a câmera num canvas, no instante da linha do tempo, com o selo "Vídeo de exemplo". Assim o repositório não guarda vídeo de ninguém (LGPD) e a demonstração funciona sem o storage. O vídeo do fornecedor toca no `<video>` do navegador, na mesma linha do tempo.
  - **Descanso curto calculado na leitura (`CalculoDoDescanso`).** Para cada viagem, conta o maior descanso que termina nas 24 horas antes da saída; vale o pior do dia. O mínimo, padrão de 11 horas, fica em `fadiga_limite`, com API pública `fadiga.LimitesDaFadiga`. Na dupla pegada do fretamento, o intervalo do meio do dia conta como descanso. A conta "chegada de ontem até a saída de hoje" marcaria quase todos os motoristas da massa.
- **Consequências:**
  - trocar de fornecedor é só emitir outra chave, desde que ele aceite mandar no formato da API; um adaptador por fornecedor fica para quando houver um;
  - o vídeo inteiro sai numa resposta (até 50 MB), sem `Range`;
  - os vídeos da cabine são imagem do motorista (dado pessoal): os perfis que veem são os da Escala, e a retenção precisa ser revista com o jurídico antes do vídeo real (pergunta aberta da 045).

## ADR-037 — Clientes e admins do sistema pela tela: plataforma num módulo próprio, funções privilegiadas e a sigla editável
- **Contexto:** a Isabela pediu que o admin do sistema gerencie os clientes do Movia (as empresas que usam o sistema) e cadastre outros admins do sistema (demanda 046). Até aqui, criar empresa e dar ou retirar a marca era só direto no banco, pela equipe Movia (V1, ADR-021), e nome, telefone e logo ficavam nas Configurações do admin da empresa (ADR-032). Ela também pediu que esses dados saíssem das Configurações e fossem para o cadastro do cliente.
- **Decisão (22/10/2026, demanda 046):**
  - **Módulo `plataforma`:** só a tela dos clientes (rotas `/api/plataforma/clientes`). Não tem tabela: cria a empresa por `empresas.CadastroDeEmpresas`, grava nome, sigla, telefone e logo por `empresas.DadosDaEmpresa` e o arquivo por `documentos.ArquivosDaEmpresa`. Cada leitura e gravação roda com `EmpresaContexto.executarComo(id do cliente)`, numa transação daquela empresa: o RLS continua valendo.
  - **Criar empresa:** função `movia.criar_empresa` (V64, `SECURITY DEFINER`), que confere de novo que o autor é admin do sistema ativo, insere a empresa no contexto dela e roda `criar_catalogo_de_documentos` (V16). A empresa, os dados, o logo e o histórico entram numa transação só.
  - **Sigla:** é o `codigo` de 3 letras da V1, agora editável pelo admin do sistema (`GRANT UPDATE (codigo)` na V64, como o nome na V54). Continua única entre as empresas; a sessão lê a sigla vigente a cada `GET /api/sessao`.
  - **Admins do sistema:** funções `movia.admins_do_sistema` e `movia.definir_admin_do_sistema` (V64). Só um admin do sistema ativo dá ou retira, nunca a própria marca; quem deu ou retirou e quando fica em `movia.admin_do_sistema_registro`, tabela da plataforma, sem empresa, fechada para a aplicação. Dar ou retirar a marca encerra as sessões abertas da pessoa. As rotas ficam no módulo `usuarios` (`/api/plataforma/admins`), dono das contas.
  - **Usuários do cliente:** o vínculo de uma pessoa a um cliente usa o cadastro da 008, com a empresa do cliente (`/api/plataforma/clientes/{id}/usuarios`).
  - **Autorização:** a sessão de quem tem a marca ganha o papel `ROLE_ADMIN_DO_SISTEMA` dentro de qualquer empresa; todas as rotas da plataforma exigem esse papel (403 para o admin da empresa e os outros perfis). Campos de marca no corpo de outras rotas continuam ignorados.
  - **Histórico:** o cadastro entra no histórico do próprio cliente (entidade `empresa`); as mudanças de nome, sigla, telefone e logo continuam na entidade `configuracoes`, para o admin da empresa ver, no histórico das Configurações, que a equipe Movia mudou.
- **Consequências:**
  - revê a ADR-021 ("só direto no banco") e a ADR-032 (o admin da empresa não muda mais nome, telefone e logo);
  - o admin do sistema precisa entrar numa empresa para abrir a Plataforma (a casca exige empresa); com nenhuma empresa ativa, a primeira continua sendo criada no banco;
  - desativar um cliente ainda não tem tela.

## ADR-038 — Tenant de homologação: a massa fictícia sai da Irmãos Lessa e vai para a HML
- **Contexto:** desde o início, toda a massa fictícia do seed local (frota, motoristas, contratos, viagens, medições, financeiro, fadiga) ficava na empresa `IML · Irmãos Lessa`. Antes do primeiro deploy, a Isabela pediu que o tenant da Irmãos Lessa ficasse limpo, para receber os dados reais do cliente-piloto, e que os dados fictícios só aparecessem num tenant de homologação.
- **Decisão (27/10/2026):**
  - **HML · Homologação:** a empresa de id `6f1c2a40-…-000000000001`, que guarda a massa, passa a se chamar `Homologação`, com a sigla `HML`. Os ids não mudam, então os seeds e os testes que conferem os números da massa continuam valendo; muda só o nome (a garagem vira "Garagem Homologação" e a razão social do AFD fictício, "HOMOLOGACAO TRANSPORTES (FICTICIO)").
  - **IML · Irmãos Lessa:** nova empresa de id `6f1c2a40-…-000000000008`, sem usuários nem dados fictícios; só o catálogo padrão de documentos, que toda empresa recebe ao ser criada (V16, V64). O `SeedLocalTest` confere que ela continua vazia.
  - **Bancos locais antigos:** o seed das empresas usa `ON CONFLICT … DO UPDATE` no id `…0001`, o que troca a sigla e o nome e libera o código `IML` (único) antes de criar a Irmãos Lessa. O mesmo vale para o nome da garagem.
  - **Pessoas fictícias continuam como estão** (o diretor "Sr. Lessa", `diretor.lessa@exemplo.com.br`): são da massa e do design, não do cliente.
- **Consequências:**
  - o seed local passa a ter 8 empresas; a equipe Movia vê a `Irmãos Lessa` logo depois da `Homologação` na seleção de empresa;
  - o seed continua só no perfil `local`: em produção não entra nenhum dado fictício, nem a HML. Ter a HML com a massa num ambiente publicado pede uma decisão à parte;
  - as demandas e os relatórios de QA antigos continuam falando em "IML" para a massa: valem como registro da época.

## ADR-039 — Implantação portátil: Dockerfiles e variáveis, o Render só como atalho
- **Contexto:** a Isabela quer o Movia no ar para demonstração. O Railway, a primeira opção, está fora do ar; o Render entra agora, com a volta para o Railway quando ele voltar (demanda 048). O projeto só rodava pelo `docker compose`.
- **Decisão (27/10/2026, demanda 048):**
  - **Sem amarra à hospedagem:** banco, backend e frontend sobem pelos Dockerfiles do repositório e por variáveis de ambiente, com as mesmas chaves em qualquer lugar. O `render.yaml` é só um atalho do Render; o passo a passo fica em `docs/implantacao.md`.
  - **Frontend:** `frontend/Dockerfile.producao`, com o build de produção servido pelo nginx, que encaminha `/api` para `MOVIA_BACKEND_ENDERECO`. O navegador só fala com o frontend, e os cookies da sessão e do CSRF continuam na mesma origem, como no local. Não usamos o site estático do Render, porque o encaminhamento dele só existe lá.
  - **Banco:** os papéis `movia_owner` e `movia_app` saem do `infra/postgres/papeis.sql`, rodado uma vez com o usuário administrador (idempotente). O backend aceita o endereço inteiro (`MOVIA_DB_URL`) ou em partes (`MOVIA_DB_HOST`, `MOVIA_DB_PORTA`, `MOVIA_DB_NOME`) e a porta por `PORT`, a variável que as hospedagens definem.
  - **Arquivos:** qualquer storage compatível com S3, pelas `MOVIA_ARQUIVOS_*` da ADR-024; o código não muda.
  - **Demonstração:** perfil `local`, com o seed fictício (a massa fica na `HML · Homologação` e a `IML · Irmãos Lessa` vem vazia, ADR-038; esta é a decisão à parte que a ADR-038 pede para publicar a massa), e o resumo diário desligado (`MOVIA_RESUMO_VERIFICACAO=-`) enquanto não houver servidor de e-mail. Planos gratuitos: a Isabela não quer pagar pelo projeto por enquanto.
- **Consequências:**
  - o banco gratuito do Render expira em 30 dias; até lá a demonstração precisa ir para o Railway ou para um banco pago;
  - levar dados de verdade entre bancos exige um usuário com `BYPASSRLS` (as tabelas têm `FORCE ROW LEVEL SECURITY`).
- **Atualização (27/10/2026, demanda 049):** a Isabela não quer usuários do seed na hospedagem: as pessoas são cadastradas pela tela, como se fossem reais. A implantação sobe **sem perfil** (nenhum dado do seed, nem a HML da ADR-038) e o primeiro acesso sai do `infra/postgres/primeiro-acesso.sql`, rodado uma vez com o papel dono: o primeiro admin do sistema, com senha provisória (troca obrigatória no primeiro login), a marca registrada por ele mesmo em `admin_do_sistema_registro` e a primeira empresa (`HML · Homologação` por padrão) criada por `movia.criar_empresa`, como na Plataforma. Se já existe um admin do sistema, o script não muda nada. Revê o item **Demonstração** acima.

## ADR-040 — Permissões no lugar dos perfis fixos: catálogo no código, perfis por empresa
- **Contexto:** até a 050a, o perfil era um valor fixo do vínculo (`administrador`, `diretor`, `administrativo`, `trafego`, `manutencao`, `motorista`, `cliente`), um por empresa, e quem podia o quê estava escrito no código (cerca de 100 `hasAnyRole` e regras por perfil nos serviços e no frontend). A Isabela pediu permissões granulares, perfis montados com elas, vários perfis por pessoa e a migração sem ninguém perder acesso (pacote 050).
- **Decisão (28/10/2026, demanda 050a):**
  - **Catálogo no código:** as permissões são um enum (`br.com.movia.empresas.Permissao`, espelhado em `frontend/src/app/nucleo/permissoes.ts`), cada uma ligada a uma funcionalidade. Uma permissão só existe se o código a confere; a tela não cria permissão.
  - **Perfis por empresa:** `movia.perfil`, `movia.perfil_permissao` e `movia.vinculo_perfil`, com `empresa_id` e RLS forçado como toda tabela de negócio. Toda empresa nasce com os 7 perfis padrão (gatilho na criação da empresa, função `criar_perfis_padrao`), com as permissões que reproduzem o acesso de antes. Os códigos dos perfis padrão não mudam: o "Para" dos avisos usa `manutencao` e `trafego`.
  - **Vários perfis por vínculo, nunca zero:** as permissões efetivas são a **união** das permissões dos perfis. Um gatilho adiado recusa, no fim da transação, o vínculo sem perfil.
  - **Administrador calculado:** o perfil Administrador não guarda lista; tem todo o catálogo, e uma permissão nova chega a ele sozinha. Usuários e Configurações não são permissões: só o Administrador e o admin do sistema os veem.
  - **Admin do sistema:** revê a ADR-021 no ponto "entra com o perfil administrador": a marca dá, em qualquer empresa ativa, as permissões do Administrador mais a Plataforma, sem vínculo e sem perfil.
  - **Lidas a cada requisição:** a sessão guarda só quem é e a empresa; um filtro antes da autorização lê do banco os perfis e as permissões e monta as autoridades do Spring Security (`ROLE_GESTAO`, uma autoridade por permissão, `ROLE_ADMINISTRADOR`, `ROLE_ADMIN_DO_SISTEMA`). Os controladores usam as constantes `Pode.*` (`hasAuthority('gerar_os')`). Assim, tirar uma permissão de um perfil vale na próxima requisição (050b, RN-7), sem sair e entrar.
  - **Matriz de acesso:** `backend/src/test/resources/permissoes/matriz-de-acesso.txt`, gerada com o código de antes da 050a, guarda para cada rota da API e cada perfil padrão (e o admin do sistema) se a rota é liberada; o `MatrizDeAcessoTest` exige o mesmo resultado.
- **Consequências:**
  - uma consulta a mais por requisição autenticada (os perfis do vínculo e as permissões, no contexto da empresa);
  - a migração encerrou as sessões abertas (o retrato da sessão mudou);
  - a fotografia do resumo diário passou a ser por conjunto de permissões, não por perfil;
  - a 050b monta perfis pela tela; a 050e limita as permissões pelo plano (plano ∩ perfis).

## ADR-041 — Banco no Neon, com o Render para o backend e o frontend, e a cópia dos dados sem contornar o RLS
- **Contexto:** no Render gratuito, o backend leva uns 4 minutos para acordar, e o banco gratuito expira em 30 dias (por volta de 26/11/2026). O Railway não volta. A Isabela quer seguir sem pagar nada e manter os dados que já estão no banco (demanda 059).
- **Decisão (28/10/2026, demanda 059):**
  - **Banco no Neon** (plano grátis): Postgres 17 com PostGIS, sem prazo de validade. O administrador do Neon pode criar papéis, então o `papeis.sql` da ADR-039 serve sem mudança. O banco dorme sem uso; para ele poder dormir, o pool do backend não segura conexões paradas (`MOVIA_DB_CONEXOES_OCIOSAS=0`, `MOVIA_DB_OCIOSA_MS=60000`). Sem as variáveis, o pool fica como antes.
  - **Backend e frontend continuam no Render**, agora apontados para o Neon por `MOVIA_DB_URL`. A primeira escolha foi o Google Cloud Run (cota grátis, 1 vCPU na subida), mas, ao ligar o faturamento, o Google pediu um pré-pagamento de R$ 200, e a Isabela não quis. O `scripts/movia/implantar-cloud-run.ps1` fica pronto para quando valer a pena. Ele sobe o backend com 1 vCPU, CPU extra na subida e uma instância só, e aproveita que os endereços do Cloud Run são fixos por projeto e região: cada serviço já sobe sabendo o do outro.
  - **Scripts SQL sem `psql` na máquina:** o `scripts/movia/rodar-sql.ps1` usa o `psql` de uma imagem do Postgres e pede as senhas sem eco.
  - **Cópia dos dados pelo `scripts/copiar_banco.py`, sem desligar o RLS:**
    - lê e grava empresa por empresa, com o contexto de cada uma (`app.empresa_id`), conectado como `movia_owner`;
    - lê a origem num retrato só e grava o destino numa transação só, conferida antes do commit;
    - recusa migrações diferentes e linhas que só existam no destino;
    - desliga os gatilhos do destino só durante a carga, porque os dados já vêm prontos e o gatilho de empresa nova criaria de novo os cargos e perfis padrão.

    Desligar o `FORCE ROW LEVEL SECURITY` para um `pg_dump` foi descartado: as regras não deixam desligar o isolamento, nem temporariamente.
  - **Arquivos:** continuam no mesmo bucket do Backblaze B2; nada a copiar.
- **Consequências:**
  - o backend continua lento para acordar no Render (uns 4 minutos); a subida do Spring pode ser atacada à parte;
  - a cota grátis do Neon é de 0,5 GB e 100 CU-horas por mês; se acabar, o banco para até o mês seguinte;
  - os serviços continuam dormindo sem uso, e a conferência de prazos das 04:30 segue sem garantia;
  - revê a consequência da ADR-039 que dizia que levar dados entre bancos exige `BYPASSRLS`.
- **Atualização (28/10/2026, 059b):** o frontend vai para a Vercel, que nunca dorme. As 750 horas mensais gratuitas do Render ficam só para o backend. O `frontend/vercel.json` encaminha o `/api` ao backend do Render, então o site continua numa origem só. A tela passa a repetir também as respostas da própria hospedagem que não são JSON: o 429 do Render enquanto acorda e o erro da Vercel depois de 30 segundos. Depois de um tempo esgotado, só as leituras se repetem. O plano gratuito da Vercel é para uso não comercial: serve para a demonstração.

## ADR-042 — Verificação em duas etapas por aplicativo autenticador (TOTP)
- **Contexto:** a SCRUM-7 pede um segundo fator no login: sugerir o cadastro a quem não tem e pedir o código a quem tem, em todo login.
- **Decisão (03/11/2026, SCRUM-7):**
  - **Código de aplicativo autenticador** (TOTP da RFC 6238: HMAC-SHA1, 6 dígitos, 30 s), cadastrado por QR code ou chave. SMS custa e não há provedor; o código por e-mail dependeria do servidor de e-mail estar no ar e é mais fraco.
  - **O código é mais um degrau da entrada**, como a senha provisória (009): a senha certa abre uma sessão restrita que só informa o código e sai. Código errado conta no mesmo bloqueio por tentativas do e-mail (021), sem um limite à parte.
  - **Um código não vale duas vezes:** a conta guarda o último passo aceito, e o banco só aceita um passo mais novo, numa operação só.
  - **Segredo na tabela global `movia.dois_fatores`**, fechada para a aplicação como `movia.usuario` (só funções privilegiadas), sem cifrar: quem lê essa tabela já tem o banco inteiro. O segredo do cadastro em andamento fica só na sessão HTTP.
  - **Celular perdido é caso do suporte**, pelo banco (`docs/suporte.md`), até existir a tela do perfil e os códigos de recuperação.
- **Consequências:**
  - a verificação é opcional, por pessoa; exigir por empresa ou perfil é outra demanda;
  - o QR code sai do backend em SVG (`io.nayuki:qrcodegen`, MIT, sem dependências), e o frontend não ganha biblioteca;
  - quem perde o celular depende do suporte para entrar.
