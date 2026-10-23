---
id: 046
titulo: Gerenciar os clientes do Movia e os admins do sistema pela tela, com os dados da empresa no cadastro do cliente
status: concluida
prioridade: MVP
depende_de: [007, 008, 035]
telas: ["Menu lateral, grupo novo 'Plataforma' (Clientes e Admins do sistema), só para o admin do sistema", "Configurações (035), sem 'Dados da empresa' e com cartões mais compactos"]
perfis: [admin do sistema]
criada_em: 2026-10-22
---

# 046 — Gerenciar os clientes do Movia e os admins do sistema pela tela

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela em 22/10/2026: "Caso eu faça login como admin do sistema, permitir o gerenciamento de clientes. O perfil de admin do sistema deve permitir que eu cadastre demais admins do sistema, que possuem acesso a todos os clientes. Ao cadastrar um cliente, permitir escolher logo do cliente, sigla, telefone para dúvidas, nome e, dentro dos usuários, permitir o vínculo com aquele tenant. A parte de Dados da empresa deve ser alterada para dentro do cadastro e retirada de configurações. Na parte de configurações, deixe os cards mais compactos."

Hoje, criar uma empresa e dar ou retirar a marca de admin do sistema só é possível direto no banco (V1, ADR-021, README). Nome, telefone e logo ficam nas Configurações do admin da empresa (035).

"Cliente", aqui, é a empresa que usa o Movia (o tenant), não o cliente do contrato de fretamento (014a). Na tela, o grupo se chama "Plataforma" e a lista "Clientes do Movia", para não confundir com "Cadastros › Clientes e linhas".

## Objetivo
O admin do sistema cadastra e edita os clientes do Movia (nome, sigla, telefone para dúvidas e logo), vincula usuários a cada um e dá ou retira a marca de admin do sistema de outras pessoas, sem depender do banco.

## Histórias
- Como admin do sistema, quero cadastrar uma empresa nova com nome, sigla, telefone e logo, para ela começar a usar o Movia.
- Como admin do sistema, quero vincular as pessoas da empresa nova, com o perfil de cada uma, para elas entrarem.
- Como admin do sistema, quero cadastrar outro admin do sistema, para dividir o suporte.

## Regras de negócio
- **RN-1** Só quem tem a marca de admin do sistema vê o grupo "Plataforma" e usa as rotas `/api/plataforma/**`; os outros perfis, inclusive o admin da empresa, recebem 403 e veem "Acesso não autorizado". _(pedido da Isabela)_
- **RN-2** Cliente novo: nome (2 a 120 caracteres), sigla (3 letras, sem acento, única entre os clientes), telefone para dúvidas (opcional, com DDD) e logo (opcional, PNG ou JPG até 1 MB, como a 035). Nasce ativo, com o catálogo padrão de documentos e as faixas 15/30 (V16). _(pedido da Isabela; regras da 035)_
- **RN-3** Na edição valem as mesmas regras, a sigla pode mudar, e a versão protege de duas gravações ao mesmo tempo (409). Sem mudança, nada é gravado. _(035, RN-10; [HIPÓTESE] sigla editável, decidida na nota do dev)_
- **RN-4** "Dados da empresa" sai das Configurações. As mudanças feitas no cadastro do cliente continuam no histórico das Configurações daquela empresa, com o autor "Equipe Movia". _(pedido da Isabela; 035, RN-12)_
- **RN-5** No cadastro de um cliente já criado, a seção "Usuários" lista quem tem vínculo com ele e vincula uma pessoa (nome, e-mail e perfil). E-mail novo vira conta com senha provisória, mostrada uma vez; e-mail que já tem conta só ganha o acesso. _(pedido da Isabela; 008)_
- **RN-6** Admins do sistema: a lista mostra quem tem a marca; "Cadastrar admin" dá a marca pelo e-mail (conta nova recebe senha provisória; conta desativada é recusada); "Retirar marca" pede confirmação, não aparece na própria linha e encerra as sessões abertas da pessoa. Dar a marca também encerra as sessões dela, para valer na próxima entrada. _(pedido da Isabela; ADR-021)_
- **RN-7** Configurações fica com Prazos dos documentos e Manutenção preventiva lado a lado, em cartões compactos alinhados no topo e na base, e o histórico embaixo; no celular, um embaixo do outro. _(pedido da Isabela)_

## Critérios de aceite
- **CA-1** Dado o admin do sistema na IML, Quando cadastra "Viação Serra Azul", sigla "vsa", telefone (31) 99999-0000 e um PNG, Então o cliente aparece na lista com a sigla "VSA", entre as empresas da escolha após o login, com os 7 tipos de documento e as faixas 15/30.
- **CA-2** Dado o cadastro, Quando o nome está vazio, a sigla tem 2 letras ou acento, ou já é de outro cliente, ou o telefone tem 9 dígitos, Então aparece a mensagem do campo e nada é gravado.
- **CA-3** Dado o cliente da sessão, Quando o admin do sistema muda nome, sigla e logo, Então o alto do menu muda sem recarregar, e o histórico das Configurações mostra "Equipe Movia".
- **CA-4** (permissão) Dado o admin da empresa ou outro perfil, Quando abre `/plataforma/clientes` ou chama as rotas da plataforma, Então vê "Acesso não autorizado" e recebe 403.
- **CA-5** (isolamento) Dado o admin do sistema, Quando muda um cliente, Então nada muda nos outros; cada gravação roda no contexto da empresa do cliente.
- **CA-6** Dado um cliente, Quando o admin do sistema vincula "Renata Duarte" como Tráfego, Então ela aparece na lista do cliente com "Aguardando primeiro acesso", e a senha provisória aparece uma vez.
- **CA-7** Dado o admin do sistema, Quando dá a marca a um e-mail novo, Então a pessoa entra com a senha provisória e vê todas as empresas; Quando retira a marca de outra pessoa, as sessões dela terminam; a própria marca não pode ser retirada.
- **CA-8** Dado a administradora da IML, Quando abre Configurações, Então não há "Dados da empresa" e os dois cartões ficam lado a lado, alinhados.
- **CA-9** (estados) Storage fora do ar ao enviar o logo: 503 e nada gravado, nem o cliente novo.

## Dados de teste
Seed local: `equipe.movia@exemplo.com.br` (admin do sistema), `marcela.bastos@exemplo.com.br` (admin da IML), as 7 empresas fictícias. Clientes e pessoas novas dos testes são fictícios.

## Fora do escopo
- Desativar e reativar um cliente pela tela.
- Editar, desativar ou gerar nova senha de um usuário pelo cadastro do cliente (continua em Cadastros › Usuários, dentro da empresa).
- Abrir a Plataforma sem entrar numa empresa (a casca exige empresa).

## Perguntas em aberto
- [x] (não bloqueante) A sigla pode mudar depois do cadastro? — Decidido pela recomendação: sim, pelo admin do sistema, continuando única (ver notas do dev).
- [x] (não bloqueante) O admin da empresa continua mudando nome, telefone e logo? — Não: o pedido tira "Dados da empresa" das Configurações. Ele vê as mudanças no histórico.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V64):** `movia.criar_empresa` (SECURITY DEFINER, confere que o autor é admin do sistema, cria a empresa no contexto dela e o catálogo da V16); `GRANT UPDATE (codigo)` para a sigla; `movia.admins_do_sistema`, `movia.definir_admin_do_sistema` e a tabela `admin_do_sistema_registro` (quem deu ou retirou e quando).
- **Backend:** módulo novo `plataforma` (clientes); `empresas.CadastroDeEmpresas`; `DadosDaEmpresa.Mudanca` com a sigla; papel `ROLE_ADMIN_DO_SISTEMA` na sessão de quem tem a marca; rotas de admins e de usuários do cliente no módulo `usuarios`; a seção "empresa" saiu de `configuracoes`. ADR-037.
- **Frontend:** `plataforma/` (lista de clientes, cadastro do cliente com usuários, admins do sistema); grupo "Plataforma" no menu só com `adminDoSistema` na sessão; Configurações sem "Dados da empresa" e compacta.

## Notas do dev
- Branch: `demanda/046-clientes-e-admins-do-sistema`.
- Sigla editável: o `codigo` não é usado em nenhum identificador de negócio (prefixos, OS e medições não o usam), então mudar a sigla só muda o selo do menu e a busca da escolha de empresa.
- O admin do sistema entra numa empresa para abrir a Plataforma; com nenhuma empresa ativa, a primeira ainda é criada no banco (README).
- Testes: `ClientesApiTest`, `LogoComStorageForaDoArTest` (plataforma), `AdminsEUsuariosDoClienteTest`, `AdminDoSistemaTest` (CA-9 revisto), `ConfiguracoesApiTest` e `ConfiguracoesComOSeedTest` ajustados; `plataforma.spec.ts` e `configuracoes.spec.ts` (unitários e ponta a ponta).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Validação local em 22/10/2026: `mvnw verify` verde; frontend com lint verde e 1113 de 1114 testes (a falha de Alertas 033a CA-4 é da `main`, pela data real); ponta a ponta completo não concluído (ambiente). Merge pedido pela Isabela junto com 045c e 042.
