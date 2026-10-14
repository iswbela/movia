---
id: 006
titulo: Cadastrar, corrigir e desativar ônibus, com ficha e histórico de alterações
status: concluida
prioridade: MVP
depende_de: [003, 005]
telas: ["Cadastros-Onibus.dc.html (ficha, Resumo e Histórico de alterações)", "Cadastros-Onibus.dc.html (painel Novo ônibus / Editar, passo Dados)", "Cadastros-Onibus.dc.html (modal Desativar e menu ⋯)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-07
---

# 006 — Cadastrar, corrigir e desativar ônibus, com ficha e histórico de alterações

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 005 mostra a frota, mas ninguém consegue incluir um ônibus novo, corrigir uma placa errada nem tirar da frota um ônibus vendido. Pela regra do produto, **ônibus com histórico não é apagado: é desativado com motivo** (ADR-010; HANDOFF §6, regras 10 e 13), e toda alteração fica no histórico com quem, quando e antes → depois.

Esta é a segunda de duas demandas do cadastro de ônibus (ver 004 e 005). Ela também entrega o que a 003 deixou para depois: a **rota de consulta do histórico** e a seção **"Histórico de alterações"** na tela (003, RN-11).

A referência é `Cadastros-Onibus.dc.html`, no projeto do sistema do editor de design (prompt em `docs/design/prompts-design.md`, §C.6, §C.7 e §C.9):
- a ficha, com a aba Resumo e o "Histórico de alterações";
- o painel "Novo ônibus" / "Editar", no passo Dados;
- o modal "Desativar";
- o menu "⋯".

Como na 005, a ficha mostra **só o que o sistema já sabe** (HANDOFF §3, "rico, mas verdadeiro").

**Quem altera o cadastro (P-2, Isabela em 08/10/2026):** cadastrar, editar, desativar e reativar ônibus fica **só com os administradores**:
- o **admin da empresa**, que é o perfil por vínculo `administrador` (002);
- o **admin do sistema**, um admin geral para todas as empresas, que ainda não existe e entra na 007.

Os demais perfis da gestão (diretor, administrativo, tráfego e manutenção) só consultam a lista, a ficha e o histórico.

## Objetivo
O admin da empresa abre a ficha de um ônibus, cadastra um ônibus novo, corrige os dados de um existente, desativa um ônibus vendido, sucateado ou devolvido (e o reativa, se a desativação foi um engano). Todos os perfis da gestão veem a ficha e o histórico: quem mudou o quê, quando e por quê.

## Histórias
- Como admin da empresa, quero cadastrar um ônibus que acabou de chegar, para ele existir no sistema antes de entrar na escala.
- Como admin da empresa, quero corrigir a placa ou o km de um ônibus, para o cadastro bater com o documento.
- Como admin da empresa, quero desativar um ônibus vendido sem perder a ficha nem o histórico dele, para não misturar com a frota atual e poder consultar depois.
- Como diretor, quero ver quem mudou um dado do ônibus, quando e de quanto para quanto, para confiar no cadastro.
- Como tráfego ou manutenção, quero abrir a ficha de um ônibus, para conferir os dados dele sem correr o risco de alterar algo.

## Regras de negócio

**Lista (mudanças sobre a 005)**
- **RN-1** **Coluna "Situação"** entra entre "Km atual" e o menu "⋯":
  - **na frota:** chip neutro cinza-azulado com "●" e "Na frota";
  - **desativado:** chip cinza com "–" e "Desativado"; abaixo, a nota "<motivo> em dd/mm" (ex.: "vendido em 07/10"); a linha inteira fica esmaecida.

  Ordenável: "Na frota" antes de "Desativado". _(fonte: design, `ST.desat` e a nota da linha; chip "Na frota": [HIPÓTESE], porque a situação do dia ainda não existe)_
- **RN-2** **Filtro "Situação"** com "Na frota" e "Desativados":
  - **sem esse filtro**, os desativados não aparecem na tabela, nos contadores nem no total "N ônibus";
  - **com "Desativados"** marcado, eles aparecem.

  _(fonte: design, `bm()` e `OPTS.sit`; prompts-design.md §C.9 "no filtro Desativados")_
- **RN-3** **Abrir a ficha:** clicar numa linha, ou apertar Enter com o foco nela, abre a ficha. _(fonte: design)_
- **RN-4** **Menu "⋯" de cada linha**, só com o que o perfil pode fazer (RN-24):
  - "Ver ficha";
  - "Editar" (só na frota);
  - "Desativar" (na frota) ou "Reativar" (desativado).

  Para quem só consulta, o menu tem só "Ver ficha". _(fonte: design, `pop`; PROMPT-DESIGN §12 "o que um perfil não pode fazer não aparece")_
- **RN-5** O botão **"Novo ônibus"** (grafite) entra no cabeçalho, só para quem pode cadastrar (RN-24). O estado "Nenhum ônibus cadastrado ainda." (005) ganha o mesmo botão, com a mesma regra. _(fonte: design)_
- **RN-6** **"Voltar"** da ficha retorna à lista com a mesma busca, os mesmos filtros, a mesma ordenação e a mesma página. _(fonte: [HIPÓTESE], para não obrigar o usuário a refazer a busca)_

**Ficha**
- **RN-7** A ficha é uma **página própria**, com endereço próprio (pode ser aberta por link). No alto ficam:
  - "Voltar";
  - o caminho "Cadastros › Ônibus › 1009", com "Ônibus" clicável;
  - o chip de situação.

  Bloco principal:
  - "Ônibus · Mercedes-Benz OF-1721 / Caio Apache Vip";
  - o prefixo grande;
  - a placa num selo;
  - a linha "2017 (9 anos) · 46 lugares · 778.310 km", sem o km quando ele não foi informado;
  - o **quadro de situação**.

  _(fonte: design, cabeçalho da ficha e `fx.line`; sem linha padrão, que entra na 014)_
- **RN-8** **Quadro de situação:**
  - **na frota:** "Na frota. A situação do dia (pronto para rodar, em viagem, na oficina ou parado por documento) vai aparecer aqui quando documentos e manutenção estiverem no sistema." (tom neutro);
  - **desativado:** "Desativado em 07/10/2026 — vendido. Saiu da escala; a ficha e o histórico continuam aqui." (tom cinza).

  _(fonte: design, `stText` do desativado; texto "na frota": [HIPÓTESE], pergunta P-5)_
- **RN-9** **Dados**, na grade do Resumo do design:
  - Tipo;
  - Modelo;
  - Carroceria, ou "—";
  - Ano: "2017 · 9 anos";
  - Lugares;
  - Ar-condicionado: "Com" ou "Sem";
  - Acessibilidade: "Com elevador" ou "Sem elevador";
  - Km atual: "778.310 km", ou "—".

  **Não há abas** nesta demanda: Documentos (011), Manutenção, Problemas (016), Viagens (018) e Custos entram com as suas demandas, e a barra de abas aparece quando houver a segunda. _(fonte: design, `facts`; ver "Fora do escopo")_
- **RN-10** **Ações da ficha**, conforme o perfil (RN-24):
  - "Editar" (grafite), só se o ônibus estiver na frota;
  - "⋯", com "Desativar" ou "Reativar".

  Sem nenhum item, o "⋯" não aparece. "Avisar um problema" não aparece (016). _(fonte: design, `canEdit` e `pop`)_
- **RN-11** **Estados da ficha:**

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | esqueleto do cabeçalho e dos dados |
  | **Não encontrado** | "Ônibus não encontrado.", com "Voltar para a frota". Vale também para o id de outra empresa, sem revelar que ele existe |
  | **Erro ou sem conexão** | "Não foi possível carregar o ônibus. Verifique sua conexão e tente de novo.", com "Tentar de novo" |

  _(fonte: PROMPT-DESIGN §12; textos: [HIPÓTESE])_

**Histórico de alterações**
- **RN-12** A seção **"Histórico de alterações"** fica abaixo dos dados. Ela lê o histórico da 003, do mais recente para o mais antigo, **10 por vez**, com o botão "Ver mais antigas" enquanto houver mais. Cada entrada tem:
  - na primeira linha, em cinza: "<nome do autor> · dd/mm/aaaa, HH:mm" (autor "Sistema" quando não houve usuário);
  - abaixo, o que aconteceu.

  _(fonte: design, `fx.hist`; 003 RN-11; tamanho da página: [HIPÓTESE])_
- **RN-13** **Textos das entradas**:

  | Operação | Texto |
  |---|---|
  | Criação | "Cadastrou o ônibus" |
  | Alteração | uma linha por campo: "<Rótulo>: <antes> → <depois>" |
  | Desativação | "Desativou o ônibus (vendido)", com o motivo em minúsculas |
  | Reativação | "Reativou o ônibus" |

  Rótulos e valores das alterações:
  - Placa, Tipo (Ônibus, Micro, Van), Modelo, Carroceria, Ano, Lugares;
  - Km atual, com ponto de milhar;
  - Ar-condicionado: "com" ou "sem";
  - Acessibilidade: "com elevador" ou "sem elevador";
  - valor vazio: "—".

  _(fonte: design, `saveForm` e `addHist`)_
- **RN-14** **Histórico sem nenhuma entrada** (ex.: ônibus carregado pelo seed fora da aplicação): "Nenhuma alteração registrada desde o cadastro.". **Carregando:** linhas-esqueleto. **Erro:** "Não foi possível carregar o histórico.", com "Tentar de novo", sem derrubar o resto da ficha. _(fonte: [HIPÓTESE])_
- **RN-15** **Rota de consulta do histórico do ônibus** (003, RN-11):
  - paginada, do mais recente para o mais antigo;
  - pode consultar quem pode ver a ficha (RN-24);
  - id inexistente ou de outra empresa: 404.

  A rota pode ser específica do ônibus ou genérica por entidade, a critério do dev, desde que a autorização siga a entidade. _(fonte: 003 RN-10 e RN-11)_

**Novo e editar**
- **RN-16** **Painel lateral** do design:
  - título "Novo ônibus" ou "Editar o ônibus 1009";
  - **um passo só ("Dados")**, sem barra de progresso, porque os passos Documentos e Fotos do design entram com a 011 e com as fotos.

  Campos, nesta ordem:
  1. Prefixo;
  2. Placa;
  3. Tipo (Ônibus · Micro · Van, em botões);
  4. Modelo (chassi);
  5. Carroceria;
  6. Ano;
  7. Lugares;
  8. Km atual;
  9. Ar-condicionado (Com · Sem);
  10. Acessibilidade (elevador) (Com · Sem).

  "Linha padrão" fica para a 014. Valores iniciais no novo: Tipo Ônibus, Ar-condicionado Com, Acessibilidade Sem. Botões: "Cancelar" e "Salvar ônibus" (novo) ou "Salvar alterações" (editar). Esc equivale a "Cancelar". _(fonte: design, `openNew`, `openEdit` e o painel; Esc: [HIPÓTESE])_
- **RN-17** **Prefixo:**
  - obrigatório, com até 10 caracteres: letras, números e hífen;
  - guardado em maiúsculas, sem espaços nas pontas;
  - **único na empresa**, contando os desativados e sem diferenciar maiúsculas de minúsculas.

  **Sugestão no novo:** se todos os prefixos da empresa (inclusive os desativados) forem só números, o campo vem com o maior + 1 (ex.: 1019); senão, vem vazio.

  **No editar,** o prefixo fica só para leitura, com a dica "O prefixo não muda depois de cadastrado.", e a API recusa a troca. _(fonte: PROMPT-DESIGN §2 "prefixo"; design, sugestão e dica; letras, números e hífen: resposta da Isabela à P-1, em 08/10/2026)_
- **RN-18** **Placa:**
  - obrigatória;
  - guardada em maiúsculas, sem espaço nem hífen;
  - aceita o padrão antigo (ABC1234) e o Mercosul (ABC1D23);
  - **única na empresa**, contando os desativados.

  _(fonte: design, `validate()`; HANDOFF §6, regra 14)_
- **RN-19** **Demais campos:**

  | Campo | Regra |
  |---|---|
  | Modelo | obrigatório, até 80 caracteres |
  | Carroceria | opcional, até 80 caracteres |
  | Ano | obrigatório, inteiro de 1995 até o ano atual + 1 |
  | Lugares | obrigatório, inteiro de 8 a 60 |
  | Km atual | opcional, inteiro de 0 a 9.999.999, digitado com ou sem ponto de milhar. Vazio quer dizer "não informado", e não zero |

  _(fonte: design, `validate()` (ano de 1995 a 2027, lugares de 8 a 60); tamanhos, limite do km e "vazio não é zero": [HIPÓTESE])_
- **RN-20** **Mensagens**, sob cada campo:

  | Caso | Mensagem | Fonte |
  |---|---|---|
  | Prefixo vazio | "Informe o prefixo" | design |
  | Prefixo com formato inválido | "Use letras, números ou hífen (até 10)" | [HIPÓTESE] |
  | Prefixo repetido | "Já existe o ônibus 1009. Use outro prefixo." | design |
  | Prefixo repetido, desativado | "Já existe o ônibus 1008 (desativado). Use outro prefixo." | design |
  | Placa vazia | "Informe a placa" | design |
  | Placa com formato inválido | "Placa no formato ABC1D23" | design |
  | Placa repetida | "Essa placa já é do ônibus 1009." | design |
  | Placa repetida, desativado | "Essa placa já é do ônibus 1008 (desativado)." | [HIPÓTESE] |
  | Modelo vazio | "Informe o modelo" | design |
  | Ano vazio | "Informe o ano" | design |
  | Ano fora da faixa | "Ano entre 1995 e 2027" (com o ano atual + 1) | design |
  | Lugares vazio | "Informe os lugares" | design |
  | Lugares fora da faixa | "Entre 8 e 60 lugares" | design |
  | Km fora da faixa | "Km entre 0 e 9.999.999" | [HIPÓTESE] |

  A mensagem aparece ao sair do campo e ao tentar salvar. Com erro, a área dos botões mostra "Corrija os campos marcados para continuar." e nada é enviado. _(fonte: design, `validate()` e `fm.hint`)_
- **RN-21** **A API valida tudo de novo** (a tela nunca é a única barreira):
  - recusa com 422 em `ProblemDetail` pt-BR, com o erro de cada campo e as mesmas mensagens;
  - a unicidade de prefixo e de placa por empresa também é garantida pelo banco, então dois cadastros simultâneos não criam duplicata;
  - a mensagem de duplicidade nunca menciona dados de outra empresa.

  _(fonte: PROMPT-DEV §4; docs/regras.md "Multiempresa sempre")_
- **RN-22** **Ao salvar:**

  | Situação | O que acontece |
  |---|---|
  | Enquanto espera | o botão mostra "Salvando…", e um segundo clique não gera outra requisição |
  | Novo, com sucesso | o painel fecha, a lista é atualizada e aparece o aviso "O 1019 foi cadastrado." com "Ver ficha" |
  | Edição, com sucesso | "Alterações do 1009 salvas e registradas no histórico (2 mudanças)." ou "(1 mudança)." |
  | Edição sem nenhuma mudança | "Nada mudou no 1009.", sem entrada no histórico |
  | Falha ou sem conexão | o painel continua aberto com o que foi digitado e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." |

  Os avisos somem em 10 segundos ou no "×". **Não há "Desfazer"** nesta demanda. _(fonte: design, `toast` e `saveForm`; texto do novo trocado, porque "pronto para entrar na escala" ainda não é verdade: [HIPÓTESE]; textos de falha: [HIPÓTESE])_
- **RN-23** **Edição simultânea:** se outra pessoa salvou o ônibus depois que o formulário foi aberto, salvar é recusado com 409 e a mensagem "Este ônibus foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.". Nada é gravado. _(fonte: [HIPÓTESE], para não apagar em silêncio a correção de outra pessoa)_

**Permissões**
- **RN-24** O que aparece para cada perfil da sessão:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver lista, ficha e histórico | sim | sim | sim | sim | sim |
  | Cadastrar e editar | sim | não | não | não | não |
  | Desativar e reativar | sim | não | não | não | não |

  - `motorista` e `cliente` não têm acesso (005, RN-5).
  - O que o perfil não pode fazer **não aparece**. Pela API, recebe 403 em `ProblemDetail` pt-BR.
  - A regra olha **só o perfil `administrador` da sessão**. Nesta demanda, ele é o admin da empresa (perfil por vínculo, 002).
  - O admin do sistema (007), quando existir, entra na empresa escolhida com o perfil `administrador` e por isso herda estas permissões **sem nenhuma mudança nesta demanda**. Por isso a 006 não testa "admin do sistema" em lugar nenhum: testa o perfil da sessão.

  _(fonte: resposta da Isabela à P-2, em 08/10/2026; ADR-012; PROMPT-DESIGN §12)_

**Desativar e reativar**
- **RN-25** **Desativar:** abre o modal do design:
  - título "Desativar o ônibus 1009?";
  - texto "Ele sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Ônibus com histórico não é apagado.";
  - escolha obrigatória entre **Vendido · Sucata · Devolvido**, os únicos três motivos;
  - botão "Desativar", desabilitado até a escolha, e "Cancelar".

  Ao confirmar:
  - o ônibus fica desativado, com data, autor e motivo;
  - o histórico ganha a operação de desativação **com o motivo**;
  - aparece o aviso "O 1009 foi desativado (vendido). A ficha continua em Situação › Desativados.".

  _(fonte: design, `modal.kind === 'desat'`; ADR-010; só os três motivos: resposta da Isabela à P-3, em 08/10/2026)_
- **RN-26** **Motivo obrigatório** pelo mecanismo da 003 (`Auditoria.exigirMotivo`):
  - sem motivo, ou só com espaços: 422 "Informe o motivo.";
  - motivo fora da lista: 422 "Escolha o motivo: vendido, sucata ou devolvido.";
  - já desativado: 409 "Este ônibus já está desativado.".

  Em todos os casos, nada muda e nada vai para o histórico. _(fonte: 003 RN-3; HANDOFF §6, regra 10; texto do motivo fora da lista e do 409: [HIPÓTESE])_
- **RN-27** **Desativado não se edita:** o "Editar" some, e a API recusa com 409 "Ônibus desativado não pode ser editado. Reative antes.". A ficha e o histórico continuam abertos para quem pode ver. _(fonte: design, `canEdit`; texto: [HIPÓTESE])_
- **RN-28** **Reativar:** no "⋯" do desativado, sem motivo e sem modal, como no design. O histórico ganha "Reativou o ônibus" e aparece o aviso "O 1009 voltou para a frota.". Se o ônibus já está na frota, a API responde 409 "Este ônibus já está na frota.". _(fonte: design, item "Reativar"; 409: [HIPÓTESE])_
- **RN-29** **Excluir não existe nesta demanda.** Só se pode excluir ônibus sem viagem nem manutenção (HANDOFF §6, regra 10), e viagens e manutenção ainda não existem para conferir isso. Até lá, um cadastro errado é corrigido em "Editar" ou desativado. _(fonte: HANDOFF §6, regra 10; ADR-010; pergunta P-6)_
- **RN-30** **Regra para as próximas demandas:** ônibus desativado não entra na escala nem nas sugestões de substituto, e não pode ser escolhido em viagem nova. A Escala (015) e as Viagens (018) aplicam essa regra. _(fonte: design, texto do modal; ADR-010)_

**Auditoria**
- **RN-31** O ônibus é **entidade auditável** (003):
  - criação, com os valores iniciais;
  - alteração, só com os campos que mudaram, antes → depois;
  - desativação, com o motivo;
  - reativação.

  O autor vem da sessão. Nesta demanda, nenhum campo do ônibus é sensível. _(fonte: HANDOFF §6, regra 13; 003 RN-2, RN-3 e RN-7)_

**Dados de teste**
- **RN-32** **Admin da empresa no seed local:** entra no seed a pessoa fictícia **Marcela Bastos**, com vínculo `administrador` na Irmãos Lessa. É ela quem exercita as ações de administrador nos critérios. A equipe Movia continua com o vínculo `administrador` (CA-31). Detalhes em "Dados de teste". _(fonte: decisão do analista, ver "Notas do analista")_

## Critérios de aceite
Relógio dos testes: **07/10/2026, 14:32** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (005), com Marcela Bastos (RN-32). "A admin" nos critérios é `marcela.bastos@exemplo.com.br`.

**Lista**
- **CA-1** (situação) Dado o 1008 desativado como "Vendido" em 07/10/2026, Quando a lista abre sem filtros, Então:
  - o 1008 não aparece;
  - os contadores mostram "17 na frota" e "10 ônibus";
  - os demais ônibus mostram o chip "● Na frota".

  Quando o usuário marca Situação = Desativados, Então só o 1008 aparece, esmaecido, com o chip "– Desativado" e a nota "vendido em 07/10". Com Na frota e Desativados marcados, Então aparecem os 18.
- **CA-2** (abrir e voltar) Dado a lista filtrada por Tipo = Ônibus, ordenada por Km atual decrescente e na página 1, Quando o usuário clica na linha do 1009, Então a ficha do 1009 abre. Quando clica em "Voltar", Então a lista volta com o mesmo filtro, a mesma ordenação e a mesma página. Com o foco numa linha, Enter também abre a ficha.
- **CA-3** (menu ⋯) Dado a admin, Quando abre o "⋯" do 1009, Então vê "Ver ficha", "Editar" e "Desativar". Quando abre o "⋯" do 1008 desativado, Então vê "Ver ficha" e "Reativar". Dado o diretor `diretor.lessa@exemplo.com.br`, Quando abre o "⋯" das mesmas linhas, Então vê só "Ver ficha".

**Ficha**
- **CA-4** (layout) Dado a ficha do 1009 aberta em 1440×900, Quando ela é comparada lado a lado com a ficha do design, Então cabeçalho, caminho, chip, bloco principal, quadro de situação, grade de dados e "Histórico de alterações" seguem o design, com Poppins, sem galeria de fotos, sem abas e sem os blocos de "Fora do escopo". _(verificação manual com checklist)_
- **CA-5** (conteúdo) Dado o 1009 do seed, Quando a ficha abre, Então mostra:
  - o caminho "Cadastros › Ônibus › 1009";
  - "Ônibus · Mercedes-Benz OF-1721 / Caio Apache Vip", "1009" e "HDP0R23";
  - "2017 (9 anos) · 46 lugares · 778.310 km";
  - o quadro "Na frota…" da RN-8;
  - nos dados: Ar-condicionado "Com", Acessibilidade "Sem elevador" e Km atual "778.310 km".

  Na ficha do 1007, Acessibilidade mostra "Com elevador".
- **CA-6** (link e não encontrado) Dado o endereço da ficha do 1009, Quando o diretor o abre direto numa aba nova, Então a ficha aparece. Dado um id inexistente, Quando a ficha é aberta, Então aparece "Ônibus não encontrado." com "Voltar para a frota", e a API responde 404.
- **CA-7** (carregando e erro) Dado uma resposta lenta, Quando a ficha abre, Então aparece o esqueleto. Dado que a API falha, Então aparece o erro da RN-11 com "Tentar de novo", que repete a carga. _(teste de componente)_

**Novo ônibus**
- **CA-8** (abrir) Dado a admin na lista, Quando clica em "Novo ônibus", Então abre o painel "Novo ônibus" com:
  - o prefixo "1019" sugerido;
  - Tipo Ônibus, Ar-condicionado Com e Acessibilidade Sem marcados;
  - os demais campos vazios;
  - o botão "Salvar ônibus".
- **CA-9** (cadastrar) Dado o painel aberto, Quando a admin preenche:
  - prefixo 1019, placa "rta4c21" e Tipo Micro;
  - modelo "Volare W9 Fly", sem carroceria;
  - ano 2025, 30 lugares, sem km, Ar-condicionado Com, Acessibilidade Sem;

  e clica em "Salvar ônibus", Então:
  - o painel fecha e aparece "O 1019 foi cadastrado." com "Ver ficha";
  - a lista mostra o 1019 com a placa "RTA4C21", "Volare W9 Fly" com "—", "2025" com "1 ano" e o km "—";
  - os contadores passam a "19 na frota" e "5 micros".

  Ao clicar em "Ver ficha", Então o histórico do 1019 tem "Marcela Bastos · 07/10/2026, 14:32" e "Cadastrou o ônibus".
- **CA-10** (obrigatórios) Dado o painel com o prefixo apagado e os demais campos vazios, Quando a admin clica em "Salvar ônibus", Então aparecem "Informe o prefixo", "Informe a placa", "Informe o modelo", "Informe o ano" e "Informe os lugares", além de "Corrija os campos marcados para continuar.", e nenhuma requisição é enviada.
- **CA-11** (formatos) Dado o painel, Quando a admin sai de cada campo com estes valores, Então vê a mensagem correspondente da RN-20:

  | Campo | Valor | Mensagem |
  |---|---|---|
  | Prefixo | "10 19" | formato inválido |
  | Placa | "AB12" | "Placa no formato ABC1D23" |
  | Ano | 1990 e 2028 | "Ano entre 1995 e 2027" |
  | Lugares | 7 e 61 | "Entre 8 e 60 lugares" |

  Com a placa antiga "RTA4321", Então não há erro. Com o prefixo "G-12", Então não há erro.
- **CA-12** (duplicidade) Dado o painel, Quando a admin digita:
  - o prefixo "1009": Então vê "Já existe o ônibus 1009. Use outro prefixo.";
  - o prefixo "1008", com o 1008 desativado: Então vê "Já existe o ônibus 1008 (desativado). Use outro prefixo.";
  - a placa "hdp-0r23": Então vê "Essa placa já é do ônibus 1009.".
- **CA-13** (API valida) Dado uma chamada direta à API de cadastro, sem passar pela tela, Quando ela envia uma placa inválida ou um prefixo repetido, Então recebe 422 em `ProblemDetail` com o erro do campo e a mesma mensagem, e nada é gravado. Dado dois cadastros simultâneos com o mesmo prefixo, Então só um é gravado, e o outro recebe 422 com a mensagem de prefixo repetido.
- **CA-14** (unicidade por empresa) Dado a empresa A com o ônibus 1001 de placa GWK4R35, Quando um administrador da empresa B cadastra o prefixo 1001 com a placa GWK4R35, Então o cadastro é aceito em B. Nenhuma resposta de B menciona o ônibus de A.
- **CA-15** (salvando e falha) Dado o painel preenchido corretamente, Quando a admin clica em "Salvar ônibus" duas vezes seguidas, Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Editar**
- **CA-16** (editar) Dado a ficha do 1009, Quando a admin clica em "Editar", muda o km de 778.310 para 781.200 e a acessibilidade de Sem para Com, e salva, Então:
  - aparece "Alterações do 1009 salvas e registradas no histórico (2 mudanças).";
  - a ficha mostra "781.200 km" e "Com elevador";
  - o histórico tem, no topo, "Marcela Bastos · 07/10/2026, 14:32" com "Km atual: 778.310 → 781.200" e "Acessibilidade: sem elevador → com elevador".
- **CA-17** (prefixo não muda) Dado o painel "Editar o ônibus 1009", Quando ele abre, Então o prefixo aparece só para leitura, com "O prefixo não muda depois de cadastrado.". Dado uma chamada direta à API que tenta trocar o prefixo, Então recebe 422 e nada muda.
- **CA-18** (sem mudança) Dado o painel de edição do 1009, Quando a admin salva sem mudar nada, Então vê "Nada mudou no 1009." e o histórico não ganha entrada.
- **CA-19** (edição simultânea) Dado a admin e `equipe.movia@exemplo.com.br` (administrador) na Irmãos Lessa, com o painel de edição do 1009 aberto, Quando a equipe Movia salva primeiro e a admin salva depois, Então a admin recebe a mensagem da RN-23. O 1009 fica com a alteração da equipe Movia, e o histórico tem só a entrada dela.
- **CA-20** (desativado não edita) Dado o 1008 desativado, Quando a admin abre a ficha, Então não há "Editar". Dado uma chamada direta à API de edição do 1008, Então recebe 409 "Ônibus desativado não pode ser editado. Reative antes.".

**Desativar e reativar**
- **CA-21** (desativar) Dado a ficha do 1008, Quando a admin abre "⋯", clica em "Desativar", escolhe "Vendido" e confirma, Então:
  - aparece "O 1008 foi desativado (vendido). A ficha continua em Situação › Desativados.";
  - o chip passa a "Desativado", e o quadro mostra "Desativado em 07/10/2026 — vendido. Saiu da escala; a ficha e o histórico continuam aqui.";
  - o histórico tem "Marcela Bastos · 07/10/2026, 14:32" com "Desativou o ônibus (vendido)", e a entrada da 003 guarda o motivo "Vendido";
  - na lista, o 1008 só aparece com o filtro "Desativados".
- **CA-22** (motivo obrigatório) Dado o modal de desativar aberto, Quando nenhum motivo foi escolhido, Então "Desativar" está desabilitado, e as únicas opções são "Vendido", "Sucata" e "Devolvido". Dado chamadas diretas à API de desativação do 1009:
  - sem motivo, ou com "   ": 422 "Informe o motivo.";
  - com o motivo "Roubado": 422 "Escolha o motivo: vendido, sucata ou devolvido.".

  Nos dois casos, o 1009 continua na frota e o histórico não ganha entrada.
- **CA-23** (desativar duas vezes) Dado o 1008 já desativado, Quando a API de desativação é chamada de novo, Então recebe 409 "Este ônibus já está desativado." e nada muda.
- **CA-24** (reativar) Dado o 1008 desativado, Quando a admin abre o "⋯" e clica em "Reativar", Então:
  - aparece "O 1008 voltou para a frota.";
  - o chip volta a "Na frota", e "Editar" reaparece;
  - o histórico ganha "Reativou o ônibus";
  - o 1008 volta à lista sem filtro.

  Uma segunda chamada à API de reativação recebe 409 "Este ônibus já está na frota.".

**Histórico**
- **CA-25** (paginação) Dado o 1019 com a criação e mais 11 alterações, Quando a ficha abre, Então o histórico mostra as 10 mais recentes, da mais nova para a mais antiga, e o botão "Ver mais antigas". Ao clicar, Então aparecem as 2 restantes, a última é "Cadastrou o ônibus", e o botão some.
- **CA-26** (vazio) Dado um ônibus do seed sem nenhuma entrada de histórico, Quando a ficha abre, Então a seção mostra "Nenhuma alteração registrada desde o cadastro.".
- **CA-27** (erro só no histórico) Dado que a consulta do histórico falha e a da ficha não, Quando a ficha abre, Então os dados aparecem normalmente, e a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo".
- **CA-28** (rota de consulta) Dado a rota de histórico do ônibus:
  - chamada pelo diretor, devolve as entradas da mais recente para a mais antiga, paginadas;
  - chamada por `renata.duarte@exemplo.com.br` (cliente), devolve 403;
  - com um id de outra empresa, devolve 404.

**Permissões**
- **CA-29** (só consulta) Dado cada um destes usuários: `diretor.lessa@exemplo.com.br` (diretor), `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego) e `edson.pires@exemplo.com.br` (manutenção), Quando abre a lista e a ficha do 1009, Então:
  - não vê "Novo ônibus", "Editar", "Desativar" nem "Reativar";
  - o "⋯" da lista só tem "Ver ficha", e o "⋯" da ficha não aparece;
  - os dados e o histórico aparecem normalmente.

  Pela API, o cadastro, a edição, a desativação e a reativação recebem 403 em `ProblemDetail` pt-BR para os quatro, e nada muda.
- **CA-30** (estado vazio por perfil) Dado uma empresa sem nenhum ônibus, Quando um usuário com perfil `administrador` abre a lista, Então vê "Nenhum ônibus cadastrado ainda." com o botão "Novo ônibus". Quando um usuário com perfil `diretor` abre a mesma lista, Então vê a mensagem sem o botão. _(teste de componente, ou empresa e usuários criados no teste)_
- **CA-31** (equipe Movia) Dado `equipe.movia@exemplo.com.br` (administrador) na Irmãos Lessa, Quando altera o km do 1010, Então a alteração é salva, e o histórico mostra "Equipe Movia" como autor.
- **CA-32** (seed) Dado o seed local, Quando `marcela.bastos@exemplo.com.br` entra com a senha do seed, Então cai direto na Irmãos Lessa, sem modal, e o topo mostra "MB", "Marcela Bastos" e o rótulo do perfil `administrador` da 004 ("Administrador").

**Isolamento**
- **CA-33** Dado as empresas A e B, criadas no teste, e um ônibus X de A, Quando um administrador de B chama, com o id de X, as rotas de ficha, edição, desativação, reativação e histórico, Então todas respondem 404. X continua igual, e o histórico de A não ganha entrada.
- **CA-34** Dado o histórico de ônibus de A e de B, Quando um usuário de B consulta o histórico de um ônibus de B, Então só vêm entradas de B.

## Dados de teste
- **Seed local da Irmãos Lessa (005):**

  | Ônibus | Usado em |
  |---|---|
  | **1009** (HDP0R23, Mercedes-Benz OF-1721 / Caio Apache Vip, 2017, 46 lugares, 778.310 km, com ar, sem elevador) | ficha, edição, duplicidade e permissões: CA-2 a CA-7, CA-12, CA-16 a CA-19, CA-22, CA-29 |
  | **1008** (2016, o mais velho da frota) | desativar e reativar: CA-1, CA-3, CA-12, CA-20, CA-21, CA-23, CA-24 |
  | **1007** (com elevador) | CA-5 |
  | **1010** | CA-31 |

- **Ônibus novo** (CA-9, CA-25): 1019, placa RTA4C21, Micro, Volare W9 Fly, 2025, 30 lugares, sem km. É fictício e vem do exemplo de importação do design (`IMP`).
- **Admin da empresa no seed (novo, RN-32):**
  - no `scripts/gerar_dados_ficticios.py`, a lista `usuarios` ganha, no fim, `{"id": "usr_admin", "nome": "Marcela Bastos", "perfil": "administrador", "email": "marcela@lessa.exemplo"}`, de forma **determinística**, sem novo sorteio. Depois, o dev regera o JSON, roda `scripts/validar_dados.py` e confere que o resto do JSON não mudou (como na 005);
  - no seed local da 002, entra a usuária "Marcela Bastos", com o e-mail `marcela.bastos@exemplo.com.br`, a senha de `MOVIA_SEED_SENHA` e vínculo `administrador` só com a Irmãos Lessa;
  - o nome é fictício e não aparece em nenhum outro registro do JSON.
- **Usuários** do seed da 002, todos na Irmãos Lessa:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | administrador (admin da empresa) | CA-3, CA-8 a CA-12, CA-15 a CA-24, CA-32 |
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | diretor | CA-3, CA-6, CA-28, CA-29 |
  | Patrícia Moura | administrativo | CA-29 |
  | Júlio Ramos | tráfego | CA-29 |
  | Edson Pires | manutenção | CA-29 |
  | Renata Duarte | cliente | CA-28 |
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | administrador | CA-19, CA-31 |

- **Empresas A e B:** criadas pelo próprio teste, cada uma com um usuário `administrador` (CA-14, CA-33, CA-34).
- **Relógio:** 07/10/2026, 14:32, para conferir os textos com data e hora.

## Fora do escopo
- **Excluir ônibus** (RN-29 e pergunta P-6).
- **Admin do sistema** e o rótulo "Admin da empresa" no topo (007). Nesta demanda, o topo continua com "Administrador", como na 004.
- **"Desfazer"** nos avisos.
- **Selo "novo"** na lista e na ficha.
- **Passos Documentos e Fotos** do painel, e a aba Documentos (011).
- **Galeria de fotos** e "Adicionar foto".
- **Abas** Manutenção, Problemas, Viagens e Custos, os cartões "Próximo vencimento" e "Próxima preventiva" e o "O sistema percebeu".
- **Situação do dia** (pronto, em viagem, na oficina, parado por documento) e "Trocar na Escala →".
- **Linha padrão**, "Exigências do cliente" e a validação "A Pedra Alta aceita no máximo 8 anos" (014).
- **Consumo** de referência e dos últimos 30 dias, e **rastreador**.
- **RENAVAM e chassi**, inclusive a máscara e o "mostrar" com registro de leitura (011, P-4).
- **"Avisar um problema"** na ficha (016).
- **Exportar** e "Importar planilha" (012).
- **Versão de celular** da ficha e do painel.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) "Os números dos ônibus de vocês (o prefixo, como o 1009) são sempre só números, ou algum tem letra?" Até a resposta, o prefixo aceita letras, números e hífen (RN-17), porque outras empresas podem usar letras. — quem responde: diretor do cliente-piloto **Resposta da Isabela (08/10/2026):** sim, o prefixo pode ter letra (letras, números e hífen).
- [x] **P-2** (bloqueante? não) "Quem na empresa pode cadastrar um ônibus ou mudar os dados dele? E quem pode marcar um ônibus como vendido ou sucata?" — quem responde: diretor do cliente-piloto **Resposta da Isabela (08/10/2026):** cadastrar, editar, desativar e reativar ficam só com os administradores: o admin da empresa e o admin do sistema (admin geral, para todas as empresas). Diretor, administrativo, tráfego e manutenção só consultam a lista e a ficha. Aplicado na RN-24. O admin do sistema entra na 007.
- [x] **P-3** (bloqueante? não) Os motivos de desativação são só Vendido, Sucata e Devolvido, como no design, ou falta algum? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** ficam só os três do design (Vendido, Sucata e Devolvido). A segunda parte da pergunta, sobre a demanda de Excluir, continua em aberto na P-6.
- [x] **P-4** (bloqueante? não) RENAVAM e chassi ficaram fora. Proponho que entrem com Documentos (011, antes numerada 007), porque vêm do CRLV, junto com o "mostrar" e o registro da leitura, que a 003 previa para Motoristas. Assim o mecanismo de dado sensível nasce uma vez só, na primeira demanda que precisar dele. De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** sim, RENAVAM e chassi entram com Documentos.
- [ ] **P-5** (bloqueante? não) O quadro de situação de um ônibus na frota diz que a situação do dia "vai aparecer aqui quando documentos e manutenção estiverem no sistema" (RN-8). Prefere esse aviso ou um quadro mais curto, só com "Na frota"? — quem responde: Isabela
- [ ] **P-6** (bloqueante? não) Abrimos a demanda de "Excluir ônibus" (só para ônibus sem viagem nem manutenção) depois de Viagens (018) e da manutenção? Até lá, cadastro errado se corrige em "Editar" ou se desativa. — quem responde: Isabela

## Notas do analista
- **Decisão sobre o administrador no seed (P-2):** criar uma admin da empresa fictícia, **Marcela Bastos**, em vez de usar só a equipe Movia. Motivos:
  - com a resposta da P-2, o Sr. Lessa (diretor) deixa de cadastrar ônibus. Se só a equipe Movia fosse administradora, todo cadastro da Irmãos Lessa no ambiente local e na demo apareceria como feito pela equipe Movia, o que não representa a operação do cliente;
  - a 007 transforma a equipe Movia em admin do sistema, e o acesso dela deixa de vir de um vínculo. Sem uma admin da empresa no seed, ninguém exercitaria o caminho do perfil por vínculo, que é o principal;
  - as demandas de usuários (008 a 010) precisam de um admin da empresa que enxergue só a própria empresa.

  A equipe Movia continua coberta pelo CA-19 e pelo CA-31. A Marcela entra pelo gerador da massa, para o JSON continuar sendo a única massa oficial (docs/regras.md).
- **Tamanho estimado:** M (3 dias, no limite). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. edição simultânea (RN-23, CA-19);
  2. "Voltar" mantendo os filtros (RN-6, parte do CA-2);
  3. paginação do histórico com "Ver mais antigas" (CA-25): mostra as 50 mais recentes;
  4. reativar (RN-28, CA-24): o desativado por engano é reativado pela equipe Movia direto na API, com histórico.
- **Ligação:**
  - 003: primeira entidade de negócio auditável e primeira tela de histórico. A rota de consulta nasce aqui e serve de modelo para viagem, OS, pendência e contrato.
  - 007: cria o admin do sistema, que entra com o perfil `administrador` e herda as permissões da RN-24 sem mudar esta demanda. A 007 também troca o rótulo do perfil para "Admin da empresa" e acrescenta "(admin do sistema)" ao autor no histórico.
  - 011: acrescenta a aba Documentos, o passo Documentos do painel e a situação "Parado (documento)".
  - 014: acrescenta a linha padrão e a validação de idade pelo contrato.
  - 015 e 018: aplicam a RN-30 (desativado não entra na escala nem em viagem nova).
- **Numeração:** em 08/10/2026, entraram as demandas 007 a 010 (administradores e usuários), e as demandas planejadas a partir de Documentos subiram quatro números (HANDOFF §12). Esta demanda já usa a numeração nova.
- **Demandas futuras sem número, registradas aqui:** excluir ônibus sem viagem nem manutenção (P-6); fotos do ônibus (armazenamento de arquivos); exportar listas em Excel e PDF; "Desfazer" nos avisos de rotina (PROMPT-DESIGN §12).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco:** `V6__veiculo_desativacao_e_versao` acrescenta `desativado_em`, `motivo_desativacao` (vendido, sucata, devolvido), `versao` e a checagem de coerência entre `ativo` e os dois campos; recria a checagem de `historico.operacao` com `reativacao`.
- **Backend (`frota`):** `ServicoDeOnibus` valida com as mesmas mensagens da tela, normaliza prefixo e placa, trata a corrida de cadastro pela restrição única e usa `@Version` para a edição simultânea (409 da RN-23). Escritas com `@PreAuthorize("hasRole('ADMINISTRADOR')")`. Rotas: `POST /api/onibus`, `GET|PUT /api/onibus/{id}`, `POST /api/onibus/{id}/desativar`, `POST /api/onibus/{id}/reativar`, `GET /api/onibus/{id}/historico?pagina=`.
- **Auditoria (003):** `Operacao.REATIVACAO`, `Auditoria.comMotivo` para operações sem retorno e o campo de versão fora do histórico.
- **Frontend:** ficha em `/cadastros/onibus/:id` (`FichaDoOnibus`), painel lateral `PainelDoOnibus` e modal `ModalDesativar` com CDK Dialog, ações e avisos centralizados em `AcoesDoOnibus` e `AvisosService`, estado da lista guardado em `EstadoDaListaDeOnibus` para o "Voltar". `SessaoService.podeAdministrar` esconde as ações de quem só consulta.
- **Seed:** Marcela Bastos (administrador só na Irmãos Lessa), gerada por `scripts/gerar_dados_ficticios.py`.

## Notas do dev
Branch: `demanda/006-onibus-ficha-novo-editar-desativar` (sobre a 005).

**Critério → teste**

| CA | Teste |
|---|---|
| CA-1, CA-2, CA-3, CA-30 | `lista-de-onibus-006.spec.ts`; backend `listaTrazOsDesativadosComDataEMotivo` |
| CA-4 | verificação manual com o design |
| CA-5, CA-6, CA-7, CA-25 a CA-27 | `ficha-do-onibus.spec.ts`; e2e `006 CA-32` (ficha do 1009) |
| CA-8, CA-10 a CA-12, CA-15, CA-17, CA-19 | `painel-do-onibus.spec.ts` |
| CA-9 | `painel-do-onibus.spec.ts`; backend `ca9_cadastraNormalizaERegistraACriacaoComOAutor`; e2e `006 CA-9, 16, 21, 24 e 25` |
| CA-12, CA-13 | backend `ca13_aApiValidaCadaCampoComAsMensagensDaTela`, `ca12_ca13_prefixoEPlacaRepetidosNaEmpresa_inclusiveDesativado`, `ca13_cadastrosSimultaneosComOMesmoPrefixo_soUmEhGravado` |
| CA-14 | backend `ca14_mesmoPrefixoEPlacaSaoAceitosEmOutraEmpresa` |
| CA-16 a CA-19 | backend `ca16_…`, `ca17_…`, `ca18_…`, `ca19_…`; e2e (edição do km) |
| CA-20, CA-21 | backend `ca20_ca21_desativarComMotivoRegistraEBloqueiaAEdicao`; `ficha-do-onibus.spec.ts` (quadro); e2e |
| CA-22, CA-23 | `painel-do-onibus.spec.ts` (modal); backend `ca22_ca23_motivoObrigatorioDaListaEDesativarDuasVezes` |
| CA-24 | backend `ca24_reativarVoltaParaAFrotaERegistra`; e2e |
| CA-25, CA-28 | backend `ca25_ca28_rotaDoHistoricoPaginadaDoMaisRecente` |
| CA-29 | backend `ca29_ca30_soOsAdministradoresAlteram_osDemaisSoConsultam` (nome da numeração anterior); `ficha-do-onibus.spec.ts`; `lista-de-onibus-006.spec.ts`; e2e `006 CA-29` |
| CA-31 | e2e `006 CA-9, 16, 21, 24 e 25` (autor "Equipe Movia") |
| CA-32 | e2e `006 CA-32`; backend `SeedLocalTest` |
| CA-33, CA-34 | backend `ca32_ca33_idDeOutraEmpresaResponde404EmTodasAsRotas` (nome da numeração anterior) |

**Decisões**
- O e2e de escrita roda na Viação Ipê Dourado, com prefixo e placa novos a cada execução, para não mudar a frota da Irmãos Lessa que o e2e da 005 confere.
- Sem filtro de Situação, a lista esconde os desativados; o contador "N na frota" conta só os ativos.

**Como testar manualmente:** entrar como `marcela.bastos@exemplo.com.br`, abrir Cadastros › Ônibus, "Novo ônibus" (prefixo 1019 sugerido), abrir a ficha pelo aviso, editar, desativar e reativar pelo "⋯", conferindo o histórico a cada passo.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
