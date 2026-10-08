---
id: 006
titulo: Cadastrar, corrigir e desativar ônibus, com ficha e histórico de alterações
status: pronta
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

## Objetivo
O usuário abre a ficha de um ônibus, cadastra um ônibus novo, corrige os dados de um existente, desativa um ônibus vendido, sucateado ou devolvido (e o reativa, se foi engano), e vê no histórico quem mudou o quê, quando e por quê.

## Histórias
- Como diretor, quero cadastrar um ônibus que acabou de chegar, para ele existir no sistema antes de entrar na escala.
- Como administrativo, quero corrigir a placa ou o km de um ônibus, para o cadastro bater com o documento.
- Como diretor, quero desativar um ônibus vendido sem perder a ficha nem o histórico dele, para não misturar com a frota atual e poder consultar depois.
- Como diretor, quero ver quem mudou um dado do ônibus, quando e de quanto para quanto, para confiar no cadastro.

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

  _(fonte: design, `pop`; PROMPT-DESIGN §12 "o que um perfil não pode fazer não aparece")_
- **RN-5** O botão **"Novo ônibus"** (grafite) entra no cabeçalho, para quem pode cadastrar. O estado "Nenhum ônibus cadastrado ainda." (005) ganha o mesmo botão. _(fonte: design)_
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

  _(fonte: design, cabeçalho da ficha e `fx.line`; sem linha padrão, que entra na 010)_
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

  **Não há abas** nesta demanda: Documentos (007), Manutenção, Problemas (012), Viagens (014) e Custos entram com as suas demandas, e a barra de abas aparece quando houver a segunda. _(fonte: design, `facts`; ver "Fora do escopo")_
- **RN-10** **Ações da ficha**, conforme o perfil (RN-24):
  - "Editar" (grafite), só se o ônibus estiver na frota;
  - "⋯", com "Desativar" ou "Reativar".

  Sem nenhum item, o "⋯" não aparece. "Avisar um problema" não aparece (012). _(fonte: design, `canEdit` e `pop`)_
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
  - **um passo só ("Dados")**, sem barra de progresso, porque os passos Documentos e Fotos do design entram com a 007 e com as fotos.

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

  "Linha padrão" fica para a 010. Valores iniciais no novo: Tipo Ônibus, Ar-condicionado Com, Acessibilidade Sem. Botões: "Cancelar" e "Salvar ônibus" (novo) ou "Salvar alterações" (editar). Esc equivale a "Cancelar". _(fonte: design, `openNew`, `openEdit` e o painel; Esc: [HIPÓTESE])_
- **RN-17** **Prefixo:**
  - obrigatório, com até 10 caracteres: letras, números e hífen;
  - guardado em maiúsculas, sem espaços nas pontas;
  - **único na empresa**, contando os desativados e sem diferenciar maiúsculas de minúsculas.

  **Sugestão no novo:** se todos os prefixos da empresa (inclusive os desativados) forem só números, o campo vem com o maior + 1 (ex.: 1019); senão, vem vazio.

  **No editar,** o prefixo fica só para leitura, com a dica "O prefixo não muda depois de cadastrado.", e a API recusa a troca. _(fonte: PROMPT-DESIGN §2 "prefixo"; design, sugestão e dica; formato livre em vez de "só números": [HIPÓTESE], pergunta P-1, porque a regra "só números" do design pode ser só da Irmãos Lessa)_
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
- **RN-24** O que aparece para cada perfil:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver lista, ficha e histórico | sim | sim | sim | sim | sim |
  | Cadastrar e editar | sim | sim | sim | não | sim [HIPÓTESE] |
  | Desativar e reativar | sim | sim | não [HIPÓTESE] | não | não [HIPÓTESE] |

  `motorista` e `cliente` não têm acesso (005, RN-5). O que o perfil não pode fazer **não aparece**. Pela API, recebe 403 em `ProblemDetail` pt-BR. _(fonte: PROMPT-DESIGN §3: administrativo "tudo, menos escala e OS", tráfego "frota (leitura)", manutenção "frota"; ADR-012; desativar só com diretor por ser decisão de patrimônio: [HIPÓTESE], pergunta P-2)_

**Desativar e reativar**
- **RN-25** **Desativar:** abre o modal do design:
  - título "Desativar o ônibus 1009?";
  - texto "Ele sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Ônibus com histórico não é apagado.";
  - escolha obrigatória entre **Vendido · Sucata · Devolvido**;
  - botão "Desativar", desabilitado até a escolha, e "Cancelar".

  Ao confirmar:
  - o ônibus fica desativado, com data, autor e motivo;
  - o histórico ganha a operação de desativação **com o motivo**;
  - aparece o aviso "O 1009 foi desativado (vendido). A ficha continua em Situação › Desativados.".

  _(fonte: design, `modal.kind === 'desat'`; ADR-010)_
- **RN-26** **Motivo obrigatório** pelo mecanismo da 003 (`Auditoria.exigirMotivo`):
  - sem motivo, ou só com espaços: 422 "Informe o motivo.";
  - motivo fora da lista: 422 "Escolha o motivo: vendido, sucata ou devolvido.";
  - já desativado: 409 "Este ônibus já está desativado.".

  Em todos os casos, nada muda e nada vai para o histórico. _(fonte: 003 RN-3; HANDOFF §6, regra 10; texto do motivo fora da lista e do 409: [HIPÓTESE])_
- **RN-27** **Desativado não se edita:** o "Editar" some, e a API recusa com 409 "Ônibus desativado não pode ser editado. Reative antes.". A ficha e o histórico continuam abertos para quem pode ver. _(fonte: design, `canEdit`; texto: [HIPÓTESE])_
- **RN-28** **Reativar:** no "⋯" do desativado, sem motivo e sem modal, como no design. O histórico ganha "Reativou o ônibus" e aparece o aviso "O 1009 voltou para a frota.". Se o ônibus já está na frota, a API responde 409 "Este ônibus já está na frota.". _(fonte: design, item "Reativar"; 409: [HIPÓTESE])_
- **RN-29** **Excluir não existe nesta demanda.** Só se pode excluir ônibus sem viagem nem manutenção (HANDOFF §6, regra 10), e viagens e manutenção ainda não existem para conferir isso. Até lá, um cadastro errado é corrigido em "Editar" ou desativado. _(fonte: HANDOFF §6, regra 10; ADR-010; pergunta P-3)_
- **RN-30** **Regra para as próximas demandas:** ônibus desativado não entra na escala nem nas sugestões de substituto, e não pode ser escolhido em viagem nova. A Escala (011) e as Viagens (014) aplicam essa regra. _(fonte: design, texto do modal; ADR-010)_

**Auditoria**
- **RN-31** O ônibus é **entidade auditável** (003):
  - criação, com os valores iniciais;
  - alteração, só com os campos que mudaram, antes → depois;
  - desativação, com o motivo;
  - reativação.

  O autor vem da sessão. Nesta demanda, nenhum campo do ônibus é sensível. _(fonte: HANDOFF §6, regra 13; 003 RN-2, RN-3 e RN-7)_

## Critérios de aceite
Relógio dos testes: **07/10/2026, 14:32** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (005).

**Lista**
- **CA-1** (situação) Dado o 1008 desativado como "Vendido" em 07/10/2026, Quando a lista abre sem filtros, Então:
  - o 1008 não aparece;
  - os contadores mostram "17 na frota" e "10 ônibus";
  - os demais ônibus mostram o chip "● Na frota".

  Quando o usuário marca Situação = Desativados, Então só o 1008 aparece, esmaecido, com o chip "– Desativado" e a nota "vendido em 07/10". Com Na frota e Desativados marcados, Então aparecem os 18.
- **CA-2** (abrir e voltar) Dado a lista filtrada por Tipo = Ônibus, ordenada por Km atual decrescente e na página 1, Quando o usuário clica na linha do 1009, Então a ficha do 1009 abre. Quando clica em "Voltar", Então a lista volta com o mesmo filtro, a mesma ordenação e a mesma página. Com o foco numa linha, Enter também abre a ficha.
- **CA-3** (menu ⋯ do diretor) Dado o diretor, Quando abre o "⋯" do 1009, Então vê "Ver ficha", "Editar" e "Desativar". Quando abre o "⋯" do 1008 desativado, Então vê "Ver ficha" e "Reativar".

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
- **CA-8** (abrir) Dado o diretor na lista, Quando clica em "Novo ônibus", Então abre o painel "Novo ônibus" com:
  - o prefixo "1019" sugerido;
  - Tipo Ônibus, Ar-condicionado Com e Acessibilidade Sem marcados;
  - os demais campos vazios;
  - o botão "Salvar ônibus".
- **CA-9** (cadastrar) Dado o painel aberto, Quando o diretor preenche:
  - prefixo 1019, placa "rta4c21" e Tipo Micro;
  - modelo "Volare W9 Fly", sem carroceria;
  - ano 2025, 30 lugares, sem km, Ar-condicionado Com, Acessibilidade Sem;

  e clica em "Salvar ônibus", Então:
  - o painel fecha e aparece "O 1019 foi cadastrado." com "Ver ficha";
  - a lista mostra o 1019 com a placa "RTA4C21", "Volare W9 Fly" com "—", "2025" com "1 ano" e o km "—";
  - os contadores passam a "19 na frota" e "5 micros".

  Ao clicar em "Ver ficha", Então o histórico do 1019 tem "Sr. Lessa · 07/10/2026, 14:32" e "Cadastrou o ônibus".
- **CA-10** (obrigatórios) Dado o painel com o prefixo apagado e os demais campos vazios, Quando o diretor clica em "Salvar ônibus", Então aparecem "Informe o prefixo", "Informe a placa", "Informe o modelo", "Informe o ano" e "Informe os lugares", além de "Corrija os campos marcados para continuar.", e nenhuma requisição é enviada.
- **CA-11** (formatos) Dado o painel, Quando o diretor sai de cada campo com estes valores, Então vê a mensagem correspondente da RN-20:

  | Campo | Valor | Mensagem |
  |---|---|---|
  | Prefixo | "10 19" | formato inválido |
  | Placa | "AB12" | "Placa no formato ABC1D23" |
  | Ano | 1990 e 2028 | "Ano entre 1995 e 2027" |
  | Lugares | 7 e 61 | "Entre 8 e 60 lugares" |

  Com a placa antiga "RTA4321", Então não há erro.
- **CA-12** (duplicidade) Dado o painel, Quando o diretor digita:
  - o prefixo "1009": Então vê "Já existe o ônibus 1009. Use outro prefixo.";
  - o prefixo "1008", com o 1008 desativado: Então vê "Já existe o ônibus 1008 (desativado). Use outro prefixo.";
  - a placa "hdp-0r23": Então vê "Essa placa já é do ônibus 1009.".
- **CA-13** (API valida) Dado uma chamada direta à API de cadastro, sem passar pela tela, Quando ela envia uma placa inválida ou um prefixo repetido, Então recebe 422 em `ProblemDetail` com o erro do campo e a mesma mensagem, e nada é gravado. Dado dois cadastros simultâneos com o mesmo prefixo, Então só um é gravado, e o outro recebe 422 com a mensagem de prefixo repetido.
- **CA-14** (unicidade por empresa) Dado a empresa A com o ônibus 1001 de placa GWK4R35, Quando um usuário da empresa B cadastra o prefixo 1001 com a placa GWK4R35, Então o cadastro é aceito em B. Nenhuma resposta de B menciona o ônibus de A.
- **CA-15** (salvando e falha) Dado o painel preenchido corretamente, Quando o diretor clica em "Salvar ônibus" duas vezes seguidas, Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Editar**
- **CA-16** (editar) Dado a ficha do 1009, Quando o diretor clica em "Editar", muda o km de 778.310 para 781.200 e a acessibilidade de Sem para Com, e salva, Então:
  - aparece "Alterações do 1009 salvas e registradas no histórico (2 mudanças).";
  - a ficha mostra "781.200 km" e "Com elevador";
  - o histórico tem, no topo, "Sr. Lessa · 07/10/2026, 14:32" com "Km atual: 778.310 → 781.200" e "Acessibilidade: sem elevador → com elevador".
- **CA-17** (prefixo não muda) Dado o painel "Editar o ônibus 1009", Quando ele abre, Então o prefixo aparece só para leitura, com "O prefixo não muda depois de cadastrado.". Dado uma chamada direta à API que tenta trocar o prefixo, Então recebe 422 e nada muda.
- **CA-18** (sem mudança) Dado o painel de edição do 1009, Quando o diretor salva sem mudar nada, Então vê "Nada mudou no 1009." e o histórico não ganha entrada.
- **CA-19** (edição simultânea) Dado o diretor e a Patrícia (administrativo) com o painel de edição do 1009 aberto, Quando a Patrícia salva primeiro e o diretor salva depois, Então o diretor recebe a mensagem da RN-23. O 1009 fica com a alteração da Patrícia, e o histórico tem só a entrada dela.
- **CA-20** (desativado não edita) Dado o 1008 desativado, Quando o diretor abre a ficha, Então não há "Editar". Dado uma chamada direta à API de edição do 1008, Então recebe 409 "Ônibus desativado não pode ser editado. Reative antes.".

**Desativar e reativar**
- **CA-21** (desativar) Dado a ficha do 1008, Quando o diretor abre "⋯", clica em "Desativar", escolhe "Vendido" e confirma, Então:
  - aparece "O 1008 foi desativado (vendido). A ficha continua em Situação › Desativados.";
  - o chip passa a "Desativado", e o quadro mostra "Desativado em 07/10/2026 — vendido. Saiu da escala; a ficha e o histórico continuam aqui.";
  - o histórico tem "Sr. Lessa · 07/10/2026, 14:32" com "Desativou o ônibus (vendido)", e a entrada da 003 guarda o motivo "Vendido";
  - na lista, o 1008 só aparece com o filtro "Desativados".
- **CA-22** (motivo obrigatório) Dado o modal de desativar aberto, Quando nenhum motivo foi escolhido, Então "Desativar" está desabilitado. Dado chamadas diretas à API de desativação do 1009:
  - sem motivo, ou com "   ": 422 "Informe o motivo.";
  - com o motivo "Roubado": 422 "Escolha o motivo: vendido, sucata ou devolvido.".

  Nos dois casos, o 1009 continua na frota e o histórico não ganha entrada.
- **CA-23** (desativar duas vezes) Dado o 1008 já desativado, Quando a API de desativação é chamada de novo, Então recebe 409 "Este ônibus já está desativado." e nada muda.
- **CA-24** (reativar) Dado o 1008 desativado, Quando o diretor abre o "⋯" e clica em "Reativar", Então:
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
- **CA-29** (tráfego) Dado `julio.ramos@exemplo.com.br`, Quando ele abre a lista e a ficha do 1009, Então:
  - não vê "Novo ônibus", "Editar" nem "Desativar";
  - o "⋯" da lista só tem "Ver ficha", e o "⋯" da ficha não aparece;
  - o histórico aparece normalmente.

  Pela API, o cadastro, a edição, a desativação e a reativação recebem 403.
- **CA-30** (administrativo e manutenção) Dado `patricia.moura@exemplo.com.br` ou `edson.pires@exemplo.com.br`, Quando abre a ficha do 1009, Então vê "Editar" e consegue salvar uma alteração, mas não vê "Desativar" nem "Reativar". A API de desativação recebe 403.
- **CA-31** (equipe Movia) Dado `equipe.movia@exemplo.com.br` (administrador) na Irmãos Lessa, Quando altera o km do 1010, Então a alteração é salva, e o histórico mostra "Equipe Movia" como autor.

**Isolamento**
- **CA-32** Dado as empresas A e B, criadas no teste, e um ônibus X de A, Quando um usuário de B chama, com o id de X, as rotas de ficha, edição, desativação, reativação e histórico, Então todas respondem 404. X continua igual, e o histórico de A não ganha entrada.
- **CA-33** Dado o histórico de ônibus de A e de B, Quando um usuário de B consulta o histórico de um ônibus de B, Então só vêm entradas de B.

## Dados de teste
- **Seed local da Irmãos Lessa (005):**

  | Ônibus | Usado em |
  |---|---|
  | **1009** (HDP0R23, Mercedes-Benz OF-1721 / Caio Apache Vip, 2017, 46 lugares, 778.310 km, com ar, sem elevador) | ficha, edição, duplicidade e permissões: CA-2 a CA-7, CA-12, CA-16 a CA-19, CA-22, CA-29, CA-30 |
  | **1008** (2016, o mais velho da frota) | desativar e reativar: CA-1, CA-3, CA-12, CA-20, CA-21, CA-23, CA-24 |
  | **1007** (com elevador) | CA-5 |
  | **1010** | CA-31 |

- **Ônibus novo** (CA-9, CA-25): 1019, placa RTA4C21, Micro, Volare W9 Fly, 2025, 30 lugares, sem km. É fictício e vem do exemplo de importação do design (`IMP`).
- **Usuários** do seed da 002: Sr. Lessa (diretor), Patrícia Moura (administrativo), Júlio Ramos (tráfego), Edson Pires (manutenção), Renata Duarte (cliente) e Equipe Movia (administrador).
- **Empresas A e B:** criadas pelo próprio teste (CA-14, CA-32, CA-33).
- **Relógio:** 07/10/2026, 14:32, para conferir os textos com data e hora.

## Fora do escopo
- **Excluir ônibus**, mesmo cadastrado por engano (RN-29).
- **"Desfazer"** nos avisos.
- **Selo "novo"** na lista e na ficha.
- **Passos Documentos e Fotos** do painel, e a aba Documentos (007).
- **Galeria de fotos** e "Adicionar foto".
- **Abas** Manutenção, Problemas, Viagens e Custos, os cartões "Próximo vencimento" e "Próxima preventiva" e o "O sistema percebeu".
- **Situação do dia** (pronto, em viagem, na oficina, parado por documento) e "Trocar na Escala →".
- **Linha padrão**, "Exigências do cliente" e a validação "A Pedra Alta aceita no máximo 8 anos" (010).
- **Consumo** de referência e dos últimos 30 dias, e **rastreador**.
- **RENAVAM e chassi**, inclusive a máscara e o "mostrar" com registro de leitura (pergunta P-4).
- **"Avisar um problema"** na ficha (012).
- **Exportar**, "Importar planilha" (008) e motivo livre ("Outro") na desativação.
- **Versão de celular** da ficha e do painel.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) "Os números dos ônibus de vocês (o prefixo, como o 1009) são sempre só números, ou algum tem letra?" Até a resposta, o prefixo aceita letras, números e hífen (RN-17), porque outras empresas podem usar letras. — quem responde: diretor do cliente-piloto **Resposta da Isabela (08/10/2026):** sim, o prefixo pode ter letra (letras, números e hífen).
- [ ] **P-2** (bloqueante? não) "Quem na empresa pode cadastrar um ônibus ou mudar os dados dele? E quem pode marcar um ônibus como vendido ou sucata?" Até a resposta, vale a tabela da RN-24. — quem responde: diretor do cliente-piloto
- [ ] **P-3** (bloqueante? não) Os motivos de desativação são só Vendido, Sucata e Devolvido, como no design. Faltam "Cadastrado por engano" ou "Outro (descrever)"? E abrimos a demanda de "Excluir" (sem viagem nem manutenção) depois de Viagens (014) e da manutenção? — quem responde: Isabela
- [x] **P-4** (bloqueante? não) RENAVAM e chassi ficaram fora. Proponho que entrem com Documentos (007), porque vêm do CRLV, junto com o "mostrar" e o registro da leitura, que a 003 previa para Motoristas. Assim o mecanismo de dado sensível nasce uma vez só, na primeira demanda que precisar dele. De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** sim, RENAVAM e chassi entram com Documentos (007).
- [ ] **P-5** (bloqueante? não) O quadro de situação de um ônibus na frota diz que a situação do dia "vai aparecer aqui quando documentos e manutenção estiverem no sistema" (RN-8). Prefere esse aviso ou um quadro mais curto, só com "Na frota"? — quem responde: Isabela

## Notas do analista
- **Tamanho estimado:** M (3 dias, no limite). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. edição simultânea (RN-23, CA-19);
  2. "Voltar" mantendo os filtros (RN-6, parte do CA-2);
  3. paginação do histórico com "Ver mais antigas" (CA-25): mostra as 50 mais recentes;
  4. reativar (RN-28, CA-24): o desativado por engano é reativado pela equipe Movia direto na API, com histórico.
- **Ligação:**
  - 003: primeira entidade de negócio auditável e primeira tela de histórico. A rota de consulta nasce aqui e serve de modelo para viagem, OS, pendência e contrato.
  - 007: acrescenta a aba Documentos, o passo Documentos do painel e a situação "Parado (documento)".
  - 010: acrescenta a linha padrão e a validação de idade pelo contrato.
  - 011 e 014: aplicam a RN-30 (desativado não entra na escala nem em viagem nova).
- **Demandas futuras sem número, registradas aqui:** excluir ônibus sem viagem nem manutenção (P-3); fotos do ônibus (armazenamento de arquivos); exportar listas em Excel e PDF; "Desfazer" nos avisos de rotina (PROMPT-DESIGN §12).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/006-onibus-ficha-novo-editar-desativar`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/006-onibus-ficha-novo-editar-desativar.md`.
