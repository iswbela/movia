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
  - As versões exatas são registradas na demanda 001.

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

## ADR-010 — Nada com histórico é apagado em silêncio
- **Decisão:** ônibus com histórico é desativado (vendido, sucata, devolvido). Viagem passada só é excluída com motivo, confirmação dupla e rastro; o sistema sugere "não realizada". Viagem marcada pode ser cancelada (motivo) ou excluída (criada por engano).

## ADR-011 — Identidade visual e design de referência
- **Decisão (07/10/2026):** o design é a referência visual e vale sobre qualquer diretriz em texto (inclusive HANDOFF §8). São dois projetos no editor de design: o do **sistema** (todas as telas, ex.: Mapa) e o do **login** (login, carregamento e seleção de empresa).
- **Tipografia:** **Poppins** no produto inteiro (substitui a Manrope do protótipo antigo).
- **Paleta da marca:** vermelho principal #E11D2E (hover #C8152A), escuro #1F2937, cinza #E5E7EB, branco #FFFFFF. Os demais valores (texto, bordas, estados) saem do design e viram tokens CSS.
- **Consequências:** os protótipos exportados em `docs/design/prototipo/` são versões antigas; em divergência, vale o design atual.

## ADR-012 — Seleção de empresa após o login
- **Decisão (07/10/2026):**
  - O modal "Selecione o cliente" escolhe a **empresa (tenant)** que o usuário vai acessar.
  - Só aparece para quem tem acesso a **mais de uma** empresa; hoje, só a equipe Movia (desenvolvedora). Com acesso a uma empresa só, o usuário vai direto para ela, sem modal.
  - A empresa escolhida define o contexto de isolamento (RLS) da sessão.
  - A saudação do login é "Bem-vindo(a) ao Movia".
- **Dados:** a Irmãos Lessa é a única empresa real; o nome e o logo dela podem ser usados (autorização da Isabela). As demais empresas da lista são **fictícias**, só para visualizar o modal, sem ambiente nem dados próprios. E-mails de exemplo usam o domínio `exemplo.com.br`.

## ADR-013 — Mapa da frota com dados de exemplo
- **Decisão (07/10/2026):** a tela Mapa segue o design, mas com **posições fictícias** e o selo "dados de exemplo". Não há rastreador nem GPS no MVP.
- **Pendente:** fonte real das posições (rastreador, fornecedor e API), decidida depois.
