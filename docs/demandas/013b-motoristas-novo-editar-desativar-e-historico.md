---
id: 013b
titulo: Cadastrar, corrigir e desativar motoristas, com histórico de alterações na ficha
status: concluida
prioridade: MVP
depende_de: [003, 006, 013a]
telas: ["Cadastros-Onibus.dc.html (padrão do painel Novo / Editar, passo Dados, como na 006)", "Cadastros-Onibus.dc.html (padrão do modal Desativar, do menu ⋯ e do Histórico de alterações, como na 006)", "Cadastros-Motoristas.dc.html (cartão de estado vazio)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 013b — Cadastrar, corrigir e desativar motoristas, com histórico de alterações na ficha

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 013a mostra os motoristas da empresa, mas ninguém consegue incluir um motorista recém-contratado, corrigir um telefone errado nem tirar do quadro quem saiu da empresa. Pela regra do produto, **o que tem histórico não é apagado em silêncio** (ADR-010; docs/regras.md): o motorista que sai é **desativado com motivo**, e toda alteração fica no histórico com quem, quando e antes → depois (HANDOFF §6, regra 13; 003).

Esta é a segunda de duas demandas da linha "013 Motoristas (cadastro e estado)" do HANDOFF §12 (ver 013a, "Contexto"). Ela segue o padrão da 006 (ônibus) em tudo o que se aplica:
- painel lateral "Novo" / "Editar", com um passo só;
- modal "Desativar" com motivo obrigatório e "Reativar" sem modal;
- menu "⋯" por perfil;
- seção de histórico na ficha, paginada, com a rota de consulta;
- só o perfil `administrador` altera o cadastro (006, resposta da Isabela à P-2).

O design não tem painel, modal nem histórico de motorista: `Cadastros-Motoristas.dc.html` é só um estado vazio. A referência visual é a da 006, em `Cadastros-Onibus.dc.html`. Campos, textos e motivos próprios do motorista estão marcados como `[HIPÓTESE]` quando não vêm de outra fonte.

**Dado sensível.** CPF e número da CNH continuam mascarados (013a, RN-5). Esta demanda garante que o cadastro e a edição **também não expõem** esses valores, e que o histórico os registra como "valor alterado" (003, RN-8). As leituras registradas pelo "mostrar" da 013a continuam gravadas no histórico da empresa, mas **não aparecem na ficha**: ficam para a futura tela de "Acessos" (P-2).

## Objetivo
O admin da empresa cadastra um motorista novo, corrige os dados de um existente, desativa quem saiu da empresa (e reativa, se foi engano). Todos os perfis que veem motoristas consultam na ficha o histórico de alterações: quem mudou o quê, quando e por quê.

## Histórias
- Como admin da empresa, quero cadastrar um motorista que acabou de ser contratado, para ele existir no sistema antes de entrar na escala.
- Como admin da empresa, quero corrigir o telefone ou a categoria da CNH de um motorista, para o cadastro bater com a realidade.
- Como admin da empresa, quero desativar um motorista que saiu da empresa sem perder a ficha nem o histórico dele.
- Como diretor, quero ver quem mudou um dado do motorista, quando e por quê, para confiar no cadastro.

## Regras de negócio

**Lista (mudanças sobre a 013a)**
- **RN-1** **Coluna "Situação"** entra entre "Admissão" e o menu "⋯":
  - **ativo:** chip neutro cinza-azulado com "●" e "Ativo";
  - **desativado:** chip cinza com "–" e "Desativado"; abaixo, a nota "<motivo> em dd/mm" (ex.: "saiu da empresa em 08/10"); a linha inteira fica esmaecida.

  Ordenável: "Ativo" antes de "Desativado". _(fonte: 006, RN-1; texto "Ativo": [HIPÓTESE])_
- **RN-2** **Filtro "Situação"** com "Ativos" e "Desativados", como na 006 (RN-2):
  - **sem esse filtro**, os desativados não aparecem na tabela, nos contadores nem no total;
  - **com "Desativados"** marcado, eles aparecem.

  _(fonte: 006, RN-2)_
- **RN-3** **Menu "⋯" de cada linha**, só com o que o perfil pode fazer (RN-23):
  - "Ver ficha";
  - "Editar" (só ativo);
  - "Desativar" (ativo) ou "Reativar" (desativado).

  Para quem só consulta, o menu tem só "Ver ficha". _(fonte: 006, RN-4)_
- **RN-4** O botão **"Novo motorista"** (grafite) entra no cabeçalho, só para quem pode cadastrar. O estado vazio da 013a ("Nenhum motorista cadastrado ainda.") ganha o mesmo botão, com a mesma regra. _(fonte: 006, RN-5)_

**Ficha (mudanças sobre a 013a)**
- **RN-5** No alto da ficha, ao lado do caminho, entra o **chip de situação** (RN-1). O **quadro de estado** fica assim:
  - **ativo:** o texto neutro da 013a (RN-23), sem mudança;
  - **desativado:** "Desativado em 08/10/2026 — saiu da empresa. Não entra na escala; a ficha e o histórico continuam aqui." (tom cinza).

  _(fonte: 006, RN-8, adaptado; texto: [HIPÓTESE])_
- **RN-6** **Ações da ficha**, conforme o perfil (RN-23):
  - "Editar" (grafite), só se o motorista estiver ativo;
  - "⋯", com "Desativar" ou "Reativar".

  Sem nenhum item, o "⋯" não aparece. _(fonte: 006, RN-10)_
- **RN-7** O "Mostrar" da 013a continua igual, para motorista ativo ou desativado. _(fonte: 013a, RN-8)_

**Histórico**
- **RN-8** A seção **"Histórico de alterações"** fica abaixo dos dados. Ela lê o histórico da 003, do mais recente para o mais antigo, **10 por vez**, com o botão "Ver mais antigas" enquanto houver mais. Cada entrada tem:
  - na primeira linha, em cinza: "<nome do autor> · dd/mm/aaaa, HH:mm" (autor "Sistema" quando não houve usuário; com a 007, "(admin do sistema)" depois do nome, 007 RN-13);
  - abaixo, o que aconteceu (RN-9).

  A seção mostra **só as alterações do cadastro** (criação, alteração, desativação e reativação). As **leituras de dado sensível** da 013a **não aparecem** e não contam nos 10 por vez: continuam gravadas no histórico da empresa (013a, RN-9; ADR-020) e ficam para a futura tela de "Acessos", só para o diretor e o admin (HANDOFF §12). _(fonte: 006, RN-12; leituras fora da ficha: decisão de 08/10/2026, P-2)_
- **RN-9** **Textos das entradas**, sem gênero, porque o motorista pode ser homem ou mulher:

  | Operação | Texto |
  |---|---|
  | Criação | "Fez o cadastro" |
  | Alteração | uma linha por campo: "<Rótulo>: <antes> → <depois>" |
  | Alteração de campo sensível | "<Rótulo>: valor alterado" |
  | Desativação | "Desativou o cadastro (saiu da empresa)", com o motivo em minúsculas |
  | Reativação | "Reativou o cadastro" |

  Rótulos e valores das alterações:
  - Nome;
  - CPF e Número da CNH: sempre "valor alterado", sem valores (`@Sensivel`, 003 RN-8);
  - Telefone, formatado: `(31) 90000-1025 → (31) 98765-1025`;
  - Categoria da CNH: "D" ou "E";
  - Admissão: `dd/mm/aaaa`;
  - valor vazio: "—".

  Não há texto para leitura de dado sensível, porque as leituras não aparecem na seção (RN-8). _(fonte: 006, RN-13; 003, RN-8; textos: [HIPÓTESE]; sem leituras: decisão de 08/10/2026, P-2)_
- **RN-10** **Histórico sem nenhuma alteração** (ex.: motorista do seed que ninguém alterou, mesmo que alguém tenha clicado em "Mostrar"): "Nenhuma alteração registrada desde o cadastro.". **Carregando:** linhas-esqueleto. **Erro:** "Não foi possível carregar o histórico.", com "Tentar de novo", sem derrubar o resto da ficha. _(fonte: 006, RN-14; texto do vazio igual ao da 006, com o título "Histórico de alterações": decisão de 08/10/2026, P-2)_
- **RN-11** **Rota de consulta do histórico do motorista** (003, RN-11):
  - paginada, do mais recente para o mais antigo;
  - devolve só criação, alteração, desativação e reativação; **não devolve as leituras** de dado sensível, nem as conta na paginação;
  - pode consultar quem pode ver a ficha (RN-23);
  - id inexistente ou de outra empresa: 404.

  As leituras continuam disponíveis só pela consulta de histórico da auditoria (003), até a tela de "Acessos". Se a 006 já tiver criado uma rota genérica por entidade, o dev a reaproveita, desde que a autorização siga a entidade motorista e as leituras fiquem de fora. _(fonte: 006, RN-15; leituras fora da rota: decisão de 08/10/2026, P-2)_

**Novo e editar**
- **RN-12** **Painel lateral** da 006:
  - título "Novo motorista" ou "Editar o cadastro de Hélio Correia";
  - **um passo só**, sem barra de progresso (o passo Documentos entra com a 011).

  Campos, nesta ordem:
  1. Nome completo;
  2. CPF;
  3. Telefone, formatado enquanto o usuário digita: `(31) 98877-6655` (celular, 11 dígitos) ou `(31) 3333-4444` (fixo, 10 dígitos). Aceita colar o número com ou sem pontuação;
  4. Número da CNH, com a dica "O número de registro da CNH, com 11 números.";
  5. Categoria da CNH (D · E, em botões, **sem** valor inicial);
  6. Admissão (dd/mm/aaaa, opcional).

  Botões: "Cancelar" e "Salvar motorista" (novo) ou "Salvar alterações" (editar). Esc equivale a "Cancelar". _(fonte: 006, RN-16; campos: 013a, RN-1; telefone formatado ao digitar: resposta da Isabela à P-2 da 013a, em 08/10/2026; categoria sem valor inicial: [HIPÓTESE], para ninguém salvar a categoria errada sem perceber)_
- **RN-13** **CPF e número da CNH no editar:**
  - aparecem **mascarados** (como na ficha), só para leitura, com o botão "Trocar";
  - "Trocar" esvazia o campo para digitar o valor novo e mostra "Manter o atual", que volta à máscara;
  - sem "Trocar", o valor atual continua;
  - o formulário de edição **nunca** recebe nem mostra os valores completos, e abrir o editar **não** gera registro de leitura.

  _(fonte: [HIPÓTESE], para editar não virar um "mostrar" sem registro; 013a, RN-5 e RN-9)_
- **RN-14** **Validações:**

  | Campo | Regra |
  |---|---|
  | Nome | obrigatório; até 120 caracteres; guardado sem espaços nas pontas e com espaços repetidos reduzidos a um |
  | CPF | obrigatório; digitado com ou sem pontuação; guardado só com os 11 dígitos; dígitos verificadores válidos; recusa os 11 dígitos iguais (ex.: `111.111.111-11`); **único na empresa**, contando os desativados |
  | Telefone | obrigatório; DDD + número, com 10 dígitos (fixo) ou 11 (celular, começando por 9); digitado ou colado com ou sem parênteses, espaço e hífen, e formatado na tela enquanto o usuário digita (RN-12); guardado só com os dígitos |
  | Número da CNH | obrigatório; exatamente 11 dígitos; guardado só com os dígitos; **único na empresa**, contando os desativados. Sem conferência de dígito verificador nesta fase |
  | Categoria da CNH | obrigatória: D ou E |
  | Admissão | opcional; data válida; não pode ser depois de hoje (fuso `America/Sao_Paulo`) |

  _(fonte: 013a, RN-1 e RN-3; telefone obrigatório e regras de formato: [HIPÓTESE], o tráfego precisa falar com o motorista e a 015 manda a prévia por WhatsApp; telefone formatado ao digitar: resposta da Isabela à P-2 da 013a, em 08/10/2026; CNH sem verificador: 013a, "Notas do analista")_
- **RN-15** **Mensagens**, sob cada campo:

  | Caso | Mensagem |
  |---|---|
  | Nome vazio | "Informe o nome" |
  | Nome com mais de 120 caracteres | "Use até 120 caracteres" |
  | CPF vazio | "Informe o CPF" |
  | CPF inválido (tamanho, verificador ou dígitos iguais) | "CPF inválido. Confira os números." |
  | CPF repetido | "Este CPF já é de Rogério Campos." |
  | CPF repetido, desativado | "Este CPF já é de Leandro Fernandes (desativado)." |
  | Telefone vazio | "Informe o telefone" |
  | Telefone inválido | "Telefone com DDD, ex.: (31) 91234-5678" |
  | Número da CNH vazio | "Informe o número da CNH" |
  | Número da CNH inválido | "A CNH tem 11 números" |
  | Número da CNH repetido | "Esta CNH já é de Rogério Campos." |
  | Número da CNH repetido, desativado | "Esta CNH já é de Leandro Fernandes (desativado)." |
  | Categoria sem escolha | "Escolha a categoria da CNH" |
  | Admissão inválida (formato ou data inexistente) | "Informe uma data válida (dd/mm/aaaa)" |
  | Admissão no futuro | "A admissão não pode ser depois de hoje" |

  As mensagens de formato aparecem ao sair do campo e ao tentar salvar. Com erro, a área dos botões mostra "Corrija os campos marcados para continuar." e nada é enviado. **As de CPF e CNH repetidos só aparecem depois de salvar**, vindas da API, porque a tela não conhece os números completos dos outros motoristas (013a, RN-6). _(fonte: 006, RN-20; textos: [HIPÓTESE])_
- **RN-16** **A API valida tudo de novo:**
  - recusa com 422 em `ProblemDetail` pt-BR, com o erro de cada campo e as mesmas mensagens;
  - a unicidade de CPF e de CNH por empresa é garantida pelo banco (013a, RN-3), então dois cadastros simultâneos não criam duplicata;
  - a mensagem de duplicidade nunca menciona dados de outra empresa;
  - **nenhuma resposta de erro nem o log repetem o CPF ou o número da CNH digitados.**

  _(fonte: 006, RN-21; 013a, RN-10)_
- **RN-17** **Ao salvar:**

  | Situação | O que acontece |
  |---|---|
  | Enquanto espera | o botão mostra "Salvando…", e um segundo clique não gera outra requisição |
  | Novo, com sucesso | o painel fecha, a lista é atualizada e aparece "O cadastro de Lívia Moreira foi salvo." com "Ver ficha" |
  | Edição, com sucesso | "Alterações de Hélio Correia salvas e registradas no histórico (3 mudanças)." ou "(1 mudança)." |
  | Edição sem nenhuma mudança | "Nada mudou no cadastro de Hélio Correia.", sem entrada no histórico |
  | Falha ou sem conexão | o painel continua aberto com o que foi digitado e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." |

  Os avisos somem em 10 segundos ou no "×". **Não há "Desfazer"**. _(fonte: 006, RN-22; textos: [HIPÓTESE])_
- **RN-18** **Edição simultânea:** se outra pessoa salvou o cadastro depois que o formulário foi aberto, salvar é recusado com 409 e a mensagem "Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.". Nada é gravado. _(fonte: 006, RN-23)_

**Desativar e reativar**
- **RN-19** **Desativar:** abre o modal da 006, com:
  - título "Desativar o cadastro de Leandro Fernandes?";
  - texto "O motorista sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Cadastro com histórico não é apagado.";
  - escolha obrigatória entre **Saiu da empresa · Mudou de função · Cadastro por engano · Outros**, os únicos quatro motivos. "Outros" **não pede descrição** nem texto livre (P-4). Afastamento (licença, acidente) **não** é motivo de desativação: é situação da escala (015), com período (P-3, provisório);
  - botão "Desativar", desabilitado até a escolha, e "Cancelar".

  Ao confirmar:
  - o cadastro fica desativado, com data, autor e motivo;
  - o histórico ganha a desativação **com o motivo**;
  - aparece "O cadastro de Leandro Fernandes foi desativado (saiu da empresa). A ficha continua em Situação › Desativados.".

  _(fonte: 006, RN-25; ADR-010; os quatro motivos: resposta da Isabela à P-1, em 08/10/2026; "Outros" sem descrição: decisão de 08/10/2026, P-4; afastamento fora dos motivos: decisão provisória de 08/10/2026, P-3, a confirmar com o diretor)_
- **RN-20** **Motivo obrigatório** pelo mecanismo da 003 (`Auditoria.exigirMotivo`):
  - sem motivo, ou só com espaços: 422 "Informe o motivo.";
  - motivo fora da lista: 422 "Escolha o motivo: saiu da empresa, mudou de função, cadastro por engano ou outros.";
  - já desativado: 409 "Este cadastro já está desativado.".

  Em todos os casos, nada muda e nada vai para o histórico. _(fonte: 006, RN-26; lista de motivos: resposta da Isabela à P-1, em 08/10/2026)_
- **RN-21** **Desativado não se edita:** o "Editar" some, e a API recusa com 409 "Cadastro desativado não pode ser editado. Reative antes.". A ficha, o "Mostrar" e o histórico continuam para quem pode ver. _(fonte: 006, RN-27)_
- **RN-22** **Reativar:** no "⋯" do desativado, sem motivo e sem modal. O histórico ganha "Reativou o cadastro" e aparece "O cadastro de Leandro Fernandes foi reativado.". Se o cadastro já está ativo, a API responde 409 "Este cadastro já está ativo.". **Excluir não existe:** cadastro errado se corrige em "Editar" ou se desativa com "Cadastro por engano". _(fonte: 006, RN-28 e RN-29)_

**Permissões**
- **RN-23** O que aparece para cada perfil da sessão:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver lista, ficha e histórico | sim | sim | sim | sim | não |
  | "Mostrar" CPF e número da CNH (013a) | sim | sim | sim | sim | não |
  | Cadastrar e editar | sim | não | não | não | não |
  | Desativar e reativar | sim | não | não | não | não |

  - `manutencao`, `motorista` e `cliente` não têm acesso (013a, RN-11).
  - O que o perfil não pode fazer **não aparece**. Pela API, recebe 403 em `ProblemDetail` pt-BR.
  - A regra olha **só o perfil `administrador` da sessão**, como na 006 (RN-24). O admin do sistema (007) herda estas permissões sem mudança nesta demanda.

  _(fonte: 006, resposta da Isabela à P-2, aplicada a motoristas; 013a, RN-11; "Mostrar" para todos que veem motoristas: resposta da Isabela à P-3 da 013a, em 08/10/2026, "por enquanto", sujeita a revisão)_

**Auditoria**
- **RN-24** O motorista é **entidade auditável** (003):
  - criação, com os valores iniciais;
  - alteração, só com os campos que mudaram, antes → depois;
  - desativação, com o motivo;
  - reativação.

  **CPF e número da CNH são `@Sensivel`**: na criação e nas alterações, o histórico guarda só que o campo foi definido ou alterado, sem o valor. O autor vem da sessão. _(fonte: HANDOFF §6, regras 12 e 13; 003, RN-2, RN-7 e RN-8)_

**Regras para as próximas demandas**
- **RN-25** Motorista desativado:
  - não entra na escala, nem nas sugestões de substituto, nem em viagem nova (015 e 018);
  - os documentos dele não geram pendência nem alerta de vencimento (011 e 017).

  _(fonte: 006, RN-30, aplicada a motoristas; documentos sem alerta: [HIPÓTESE])_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 10:20** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da IML com os 31 motoristas (013a). "O admin" nos critérios é `equipe.movia@exemplo.com.br`, o único usuário do seed com perfil `administrador` na IML nesta base. O autor dele aparece como "Equipe Movia"; se a 007 já estiver mergeada, como "Equipe Movia (admin do sistema)" (007, RN-13).

**Lista**
- **CA-1** (situação) Dado Leandro Fernandes desativado como "Saiu da empresa" em 08/10/2026, Quando a lista abre sem filtros, Então:
  - Leandro Fernandes não aparece;
  - os contadores mostram "30 motoristas", "22 com CNH D" e "8 com CNH E";
  - os demais mostram o chip "● Ativo".

  Quando o usuário marca Situação = Desativados, Então só Leandro Fernandes aparece, esmaecido, com "– Desativado" e a nota "saiu da empresa em 08/10". Com Ativos e Desativados marcados, Então aparecem os 31.
- **CA-2** (menu ⋯) Dado o admin, Quando abre o "⋯" de Hélio Correia, Então vê "Ver ficha", "Editar" e "Desativar". Quando abre o "⋯" de Leandro Fernandes desativado, Então vê "Ver ficha" e "Reativar". Dado o diretor `diretor.lessa@exemplo.com.br`, Quando abre o "⋯" das mesmas linhas, Então vê só "Ver ficha".
- **CA-3** (estado vazio por perfil) Dado a Expresso Vale Sereno, sem motoristas, Quando o admin abre a lista, Então vê "Nenhum motorista cadastrado ainda." com o botão "Novo motorista". Dado uma empresa sem motoristas e um usuário com perfil `diretor` nela, Quando ele abre a lista, Então vê a mensagem sem o botão. _(teste de componente, ou empresa e usuário criados no teste)_

**Novo motorista**
- **CA-4** (abrir) Dado o admin na lista, Quando clica em "Novo motorista", Então abre o painel "Novo motorista" com os seis campos da RN-12, nessa ordem, todos vazios, nenhuma categoria marcada e o botão "Salvar motorista".
- **CA-5** (cadastrar) Dado o painel aberto, Quando o admin preenche:
  - nome "Lívia Moreira";
  - CPF "12345678909";
  - telefone "31 98877-6655";
  - número da CNH "12345678900", categoria D;
  - admissão 01/10/2026;

  e clica em "Salvar motorista", Então:
  - o painel fecha, e aparece "O cadastro de Lívia Moreira foi salvo." com "Ver ficha";
  - a lista mostra Lívia Moreira entre Leandro Fernandes e Luiz Batista, com "(31) 98877-6655", "D", "01/10/2026" e "● Ativo";
  - os contadores passam a "32 motoristas" e "24 com CNH D".

  Ao clicar em "Ver ficha", Então a ficha mostra CPF `***.456.789-**` e Número da CNH `*******8900`, e o histórico tem "Equipe Movia · 08/10/2026, 10:20" com "Fez o cadastro". A entrada de criação gravada no histórico tem CPF e Número da CNH marcados como sensíveis, **sem** `12345678909` nem `12345678900`.
- **CA-6** (obrigatórios) Dado o painel com todos os campos vazios, Quando o admin clica em "Salvar motorista", Então aparecem "Informe o nome", "Informe o CPF", "Informe o telefone", "Informe o número da CNH" e "Escolha a categoria da CNH", além de "Corrija os campos marcados para continuar.", e nenhuma requisição é enviada.
- **CA-7** (formatos) Dado o painel, Quando o admin sai de cada campo com estes valores, Então vê a mensagem correspondente:

  | Campo | Valor | Mensagem |
  |---|---|---|
  | CPF | `123.456.789-00` (verificador errado) | "CPF inválido. Confira os números." |
  | CPF | `111.111.111-11` | "CPF inválido. Confira os números." |
  | CPF | `1234567890` (10 dígitos) | "CPF inválido. Confira os números." |
  | Telefone | `98877-6655` (sem DDD) | "Telefone com DDD, ex.: (31) 91234-5678" |
  | Número da CNH | `1234` | "A CNH tem 11 números" |
  | Admissão | 09/10/2026 | "A admissão não pode ser depois de hoje" |
  | Admissão | 31/02/2026 | "Informe uma data válida (dd/mm/aaaa)" |

  Com o CPF `123.456.789-09` (com pontuação) e o telefone fixo `(31) 3333-4444`, Então não há erro. Quando digita `31988776655` no Telefone, Então o campo mostra `(31) 98877-6655` enquanto ele digita; quando cola `3133334444`, Então o campo mostra `(31) 3333-4444` (RN-12).
- **CA-8** (duplicidade) Dado Leandro Fernandes desativado (CPF do seed `016.730.225-61`), Quando o admin tenta salvar um motorista novo com:
  - o número da CNH `00000094535` (de Rogério Campos): Então, depois de salvar, vê "Esta CNH já é de Rogério Campos." sob o campo, e o painel continua aberto;
  - o CPF `016.730.225-61`: Então vê "Este CPF já é de Leandro Fernandes (desativado).".

  Dado Lívia Moreira cadastrada (CA-5), Quando o admin tenta cadastrar outro motorista com o CPF `123.456.789-09`, Então vê "Este CPF já é de Lívia Moreira.". Em todos os casos, nada é gravado.
- **CA-9** (API valida) Dado uma chamada direta à API de cadastro, sem passar pela tela, Quando ela envia um CPF inválido, um telefone sem DDD ou uma CNH com 10 dígitos, Então recebe 422 em `ProblemDetail` com o erro de cada campo e a mesma mensagem, e nada é gravado. A resposta e o log não contêm o CPF nem a CNH enviados. Dado dois cadastros simultâneos com o mesmo CPF, Então só um é gravado, e o outro recebe 422 com a mensagem de CPF repetido.
- **CA-10** (unicidade por empresa) Dado a empresa A com um motorista de CPF `123.456.789-09`, Quando um administrador da empresa B cadastra um motorista com o mesmo CPF e o mesmo número de CNH, Então o cadastro é aceito em B. Nenhuma resposta de B menciona o motorista de A.
- **CA-11** (salvando e falha) Dado o painel preenchido corretamente, Quando o admin clica em "Salvar motorista" duas vezes seguidas, Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.".

**Editar**
- **CA-12** (editar) Dado a ficha de Hélio Correia, Quando o admin clica em "Editar", muda o telefone de (31) 90000-1025 para (31) 98765-1025 e a categoria de D para E, clica em "Trocar" no CPF, digita `987.654.321-00` e salva, Então:
  - aparece "Alterações de Hélio Correia salvas e registradas no histórico (3 mudanças).";
  - a ficha mostra "(31) 98765-1025", categoria "E" e CPF `***.654.321-**`;
  - o histórico tem, no topo, "Equipe Movia · 08/10/2026, 10:20" com "Telefone: (31) 90000-1025 → (31) 98765-1025", "Categoria da CNH: D → E" e "CPF: valor alterado";
  - a entrada gravada no histórico não contém o CPF antigo nem `98765432100`.
- **CA-13** (sensível no editar) Dado o painel "Editar o cadastro de Hélio Correia", Quando ele abre, Então CPF e Número da CNH aparecem mascarados, só para leitura, com "Trocar". A resposta da API que alimenta o formulário não contém CPF nem CNH completos, e o histórico da empresa não ganha entrada de leitura (conferido pela consulta da auditoria, 003). Quando o admin clica em "Trocar" e depois em "Manter o atual", Então o campo volta à máscara. Quando salva só com outra mudança, Então CPF e CNH continuam os mesmos.
- **CA-14** (sem mudança) Dado o painel de edição de Hélio Correia, Quando o admin salva sem mudar nada, Então vê "Nada mudou no cadastro de Hélio Correia." e o histórico não ganha entrada.
- **CA-15** (edição simultânea) Dado o admin e um segundo usuário `administrador` da IML, criado no teste, com o painel de edição de Hélio Correia aberto, Quando o segundo salva primeiro e o admin salva depois, Então o admin recebe a mensagem da RN-18. Hélio Correia fica com a alteração do segundo usuário, e o histórico tem só a entrada dele.
- **CA-16** (desativado não edita) Dado Leandro Fernandes desativado, Quando o admin abre a ficha, Então não há "Editar", mas o "Mostrar" continua. Dado uma chamada direta à API de edição dele, Então recebe 409 "Cadastro desativado não pode ser editado. Reative antes.".

**Desativar e reativar**
- **CA-17** (desativar) Dado a ficha de Leandro Fernandes, Quando o admin abre "⋯", clica em "Desativar", escolhe "Saiu da empresa" e confirma, Então:
  - aparece "O cadastro de Leandro Fernandes foi desativado (saiu da empresa). A ficha continua em Situação › Desativados.";
  - o chip passa a "Desativado", e o quadro mostra "Desativado em 08/10/2026 — saiu da empresa. Não entra na escala; a ficha e o histórico continuam aqui.";
  - o histórico tem "Equipe Movia · 08/10/2026, 10:20" com "Desativou o cadastro (saiu da empresa)", e a entrada da 003 guarda o motivo "Saiu da empresa";
  - na lista, Leandro Fernandes só aparece com o filtro "Desativados".
- **CA-18** (motivo obrigatório) Dado o modal de desativar aberto, Quando nenhum motivo foi escolhido, Então "Desativar" está desabilitado, e as únicas opções são as quatro: "Saiu da empresa", "Mudou de função", "Cadastro por engano" e "Outros", sem campo de texto livre. Dado chamadas diretas à API de desativação de Hélio Correia:
  - sem motivo, ou com "   ": 422 "Informe o motivo.";
  - com o motivo "Aposentou": 422 "Escolha o motivo: saiu da empresa, mudou de função, cadastro por engano ou outros.".

  Nos dois casos, Hélio Correia continua ativo e o histórico não ganha entrada.
- **CA-19** (desativar duas vezes) Dado Leandro Fernandes já desativado, Quando a API de desativação é chamada de novo, Então recebe 409 "Este cadastro já está desativado." e nada muda.
- **CA-20** (reativar) Dado Leandro Fernandes desativado, Quando o admin abre o "⋯" e clica em "Reativar", Então:
  - aparece "O cadastro de Leandro Fernandes foi reativado.";
  - o chip volta a "Ativo", e "Editar" reaparece;
  - o histórico ganha "Reativou o cadastro";
  - Leandro Fernandes volta à lista sem filtro.

  Uma segunda chamada à API de reativação recebe 409 "Este cadastro já está ativo.".

**Histórico**
- **CA-21** (leituras fora da ficha) Dado que o diretor clicou em "Mostrar" no CPF de Rogério Campos, Quando qualquer perfil que vê motoristas abre a ficha dele, Então o "Histórico de alterações" não mostra a leitura, e a rota do histórico não a devolve; a leitura continua gravada no histórico da empresa (conferida pela consulta da auditoria, 003).
- **CA-22** (paginação) Dado Lívia Moreira com a criação e mais 11 alterações (12 entradas, nenhuma leitura), Quando a ficha abre, Então o "Histórico de alterações" mostra as 10 mais recentes, da mais nova para a mais antiga, e o botão "Ver mais antigas". Ao clicar, Então aparecem as 2 restantes, a última é "Fez o cadastro", e o botão some.
- **CA-23** (vazio) Dado um motorista do seed sem nenhuma alteração, como Rogério Campos mesmo depois da leitura do CA-21, Quando a ficha abre, Então a seção "Histórico de alterações" mostra "Nenhuma alteração registrada desde o cadastro.".
- **CA-24** (erro só no histórico) Dado que a consulta do histórico falha e a da ficha não, Quando a ficha abre, Então os dados aparecem normalmente, e a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo".
- **CA-25** (rota de consulta) Dado a rota de histórico do motorista:
  - chamada pelo diretor ou por `julio.ramos@exemplo.com.br` (tráfego), devolve as entradas da mais recente para a mais antiga, paginadas;
  - chamada por `edson.pires@exemplo.com.br` (manutenção) ou por `renata.duarte@exemplo.com.br` (cliente), devolve 403;
  - com um id de outra empresa, devolve 404.

**Permissões**
- **CA-26** (só consulta) Dado cada um destes usuários: `diretor.lessa@exemplo.com.br` (diretor), `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Quando abre a lista e a ficha de Hélio Correia, Então:
  - não vê "Novo motorista", "Editar", "Desativar" nem "Reativar";
  - o "⋯" da lista só tem "Ver ficha", e o "⋯" da ficha não aparece;
  - os dados e o histórico aparecem normalmente.

  Pela API, o cadastro, a edição, a desativação e a reativação recebem 403 em `ProblemDetail` pt-BR para os três, e nada muda.

**Isolamento**
- **CA-27** Dado as empresas A e B, criadas no teste, e um motorista X de A, Quando um administrador de B chama, com o id de X, as rotas de edição, desativação, reativação e histórico, Então todas respondem 404. X continua igual, e o histórico de A não ganha entrada.
- **CA-28** Dado o histórico de motoristas de A e de B, Quando um usuário de B consulta o histórico de um motorista de B, Então só vêm entradas de B.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
- **Seed local da IML (013a):**

  | Motorista | Dados | Usado em |
  |---|---|---|
  | **Hélio Correia** (`mot_025`) | (31) 90000-1025, categoria D | editar, permissões e motivo: CA-2, CA-12 a CA-15, CA-18, CA-26 |
  | **Leandro Fernandes** (`mot_016`) | CPF do seed `016.730.225-61`, categoria D | desativar e reativar: CA-1, CA-2, CA-8, CA-16, CA-17, CA-19, CA-20 |
  | **Rogério Campos** (`mot_009`) | CNH do seed `00000094535`; sem alterações no seed | CNH repetida, leitura fora da ficha e vazio: CA-8, CA-21, CA-23 |
  | Qualquer outro do seed, sem alterações | | CA-23 |

- **Motorista novo** (CA-5, CA-8, CA-22): **Lívia Moreira**, nome fictício que não aparece na massa; CPF `123.456.789-09` (válido, de exemplo); telefone (31) 98877-6655; CNH `12345678900`; categoria D; admissão 01/10/2026.
- **CPF para a troca** (CA-12): `987.654.321-00` (válido, de exemplo).
- **CPFs inválidos** (CA-7): `123.456.789-00`, `111.111.111-11` e `1234567890`.
- **Usuários** do seed da 002, todos na IML:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | administrador | "o admin": CA-2 a CA-20 |
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | diretor | CA-2, CA-21, CA-25, CA-26 |
  | Patrícia Moura | administrativo | CA-26 |
  | Júlio Ramos | tráfego | CA-25, CA-26 |
  | Edson Pires | manutenção | CA-25 |
  | Renata Duarte | cliente | CA-25 |

  Nenhum usuário novo entra no seed. Se a 006 já estiver mergeada, a admin fictícia **Marcela Bastos** (006, RN-32) pode substituir a equipe Movia nos testes de tela, com o autor "Marcela Bastos" no histórico.
- **Criados pelo próprio teste:** o segundo `administrador` da IML (CA-15); a empresa sem motoristas com um diretor (CA-3); as empresas A e B, cada uma com um `administrador` (CA-10, CA-27, CA-28).
- **Expresso Vale Sereno:** sem motoristas (CA-3).

## Fora do escopo
- **Excluir** cadastro (o motivo "Cadastro por engano" cobre o erro de cadastro).
- **Passo Documentos** no painel, validade da CNH, curso, toxicológico e anexos (011).
- **Estado derivado** ("Pode dirigir" / "Não pode ser escalado") (011).
- **Situação da escala** (folga, férias, reserva, afastamento) como campo do cadastro ou como motivo de desativação (015; 013a, RN-28; P-3).
- **Exibir as leituras de dado sensível** (tela de "Acessos", futura, HANDOFF §12). Elas continuam gravadas (013a, RN-9), mas não aparecem na ficha nem na rota do histórico do motorista (P-2).
- **Descrição em texto livre** no motivo "Outros" (P-4).
- **Ligar o motorista a um usuário** do sistema (fase 2).
- **"Desfazer"** nos avisos.
- **Importar planilha** de motoristas e **exportar** a lista.
- **Selo "novo"** na lista e na ficha.
- **Foto** do motorista.
- **Versão de celular** do painel e do modal.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Os motivos para desativar um motorista ficaram **Saiu da empresa · Mudou de função · Cadastro por engano** (o último faz o papel do "excluir", que não existe). Faltou algum, ou algum sobra? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** "Adicione um 'Outros'." Os motivos ficam **Saiu da empresa · Mudou de função · Cadastro por engano · Outros**, os únicos quatro (RN-19, RN-20 e CA-18). "Outros" não pede texto livre; se for preciso descrever, a P-4 decide.
- [x] **P-2** (bloqueante? não) As leituras de CPF e CNH ("Sr. Lessa viu o CPF") aparecem no histórico da ficha, junto com as alterações, para todos que veem o motorista. Prefere assim, ou só para o diretor e o admin, ou só numa tela futura de "Acessos"? — quem responde: Isabela
  - **Pergunta da Isabela (08/10/2026):** "Não sei se é necessário um 'Viu o CPF'. Por que precisaríamos disso?"
  - **Explicação do analista:**
    - o **registro** da leitura é regra do produto (HANDOFF §6, regra 12: "mostrar" fica registrado; PROMPT-DEV §7, item 5). Ele serve de prestação de contas da LGPD: quem acessou o dado pessoal, quando e de qual pessoa;
    - agora que todos os perfis que veem motoristas podem "Mostrar" (013a, resposta à P-3), o registro passa a ser o único controle sobre esse acesso;
    - por isso o registro continua de qualquer jeito. O que está em aberto é só **onde ele aparece**: na ficha, para todos (como está na RN-8 e no CA-21), ou só numa futura tela de "Acessos", para o diretor e o admin.
  - **Decisão (08/10/2026, delegada pela Isabela ao dev):** as leituras **não aparecem na ficha**.
    - O registro de cada "Mostrar" continua gravado no histórico da empresa (HANDOFF §6, regra 12; 013a, RN-9; ADR-020). Ele só não é exibido na seção de histórico da ficha, e a rota do histórico do motorista não o devolve.
    - As leituras ficam para a futura tela de "Acessos", só para o diretor e o admin (demanda ainda sem número, já prevista no HANDOFF §12).
    - Motivo: o histórico da ficha conta o que mudou no cadastro. As leituras são muitas, viram ruído para quem consulta e expõem quem olhou para todos que veem o motorista.
    - Aplicado em: RN-8 (a seção volta a se chamar "Histórico de alterações", como na 006), RN-9 (sai o texto "Viu o CPF"), RN-10 (vazio "Nenhuma alteração registrada desde o cadastro.", como na 006), RN-11 (a rota não devolve as leituras), CA-21, CA-23 e "Fora do escopo".
- [x] **P-3** (bloqueante? não) "Quando um motorista fica afastado por um tempo, por licença médica ou acidente, por exemplo, como vocês controlam hoje? Ele continua na lista dos motoristas da empresa?" — quem responde: diretor do cliente-piloto **Decisão (08/10/2026, delegada pela Isabela ao dev):** provisória, a confirmar na conversa com o diretor. Afastamento (licença, acidente) é situação da escala (015), com período, e não motivo de desativação. O motorista afastado continua ativo e na lista (RN-19 e "Fora do escopo").
- [x] **P-4** (bloqueante? não) Quando o motivo da desativação for **"Outros"**, é preciso escrever o que aconteceu (ex.: "aposentou"), para ficar no histórico, ou basta escolher "Outros"? — quem responde: Isabela **Decisão (08/10/2026, delegada pela Isabela ao dev):** não. "Outros" não pede descrição, e o histórico mostra "Desativou o cadastro (outros)". Assim o fluxo continua simples, e o histórico não guarda texto livre, que poderia ter dado pessoal. Se faltar informação na prática, isso vira demanda nova (RN-19 e "Fora do escopo").

## Notas do analista
- **Tamanho estimado:** M (2,5 a 3 dias), reaproveitando o painel, o modal, o aviso e a seção de histórico da 006. Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. edição simultânea (RN-18, CA-15);
  2. paginação do histórico com "Ver mais antigas" (CA-22): mostra as 50 mais recentes;
  3. reativar (RN-22, CA-20): o desativado por engano é reativado pela equipe Movia direto na API, com histórico.
- **Dependência da 006:** a 013b reaproveita peças que nascem na 006 e ainda não estão nesta base: a operação de reativação no histórico, o controle de versão para edição simultânea, o painel, o modal, os avisos e a seção de histórico. Por isso a 006 está em `depende_de`. Se a 013b começar antes do merge da 006, o dev cria o que faltar seguindo a 006 e o alinha no merge. As regras não mudam.
- **CPF no editar (RN-13):** a alternativa seria mostrar o CPF completo no formulário, com registro de leitura a cada edição. Preferi "Trocar", porque a maioria das edições (telefone, categoria) não precisa do CPF, e cada abertura do editar viraria uma leitura registrada sem necessidade.
- **Duplicidade só ao salvar (RN-15):** na 006, o prefixo e a placa repetidos aparecem enquanto o usuário digita, porque a lista já tem esses valores. Aqui, a lista não tem CPF nem CNH (013a, RN-6), então a conferência é da API.
- **Textos sem gênero:** "Fez o cadastro", "O cadastro de ... foi salvo" etc., para servir a motoristas homens e mulheres sem lógica de gênero na tela.
- **Ligação:**
  - 013a: lista, ficha e máscaras. As leituras da 013a continuam gravadas, mas não aparecem no histórico desta demanda (P-2);
  - tela de "Acessos" (futura, sem número, HANDOFF §12): mostra as leituras de dado sensível, só para o diretor e o admin;
  - 007: o admin do sistema herda as permissões da RN-23 e aparece com "(admin do sistema)" no histórico;
  - 011: passo e aba Documentos, estado derivado e a RN-25 (documentos de desativado não geram alerta);
  - 015 e 018: aplicam a RN-25 (desativado não entra na escala nem em viagem nova).
- **Demanda futura sem número:** importar planilha de motoristas (a 012 cobre ônibus e documentos).
- **Impacto das decisões de 08/10/2026 no que já foi feito:** a implementação seguia a versão anterior da RN-8 (seção "Histórico" com as leituras). Com a P-2, o dev ajusta o título da seção, o texto do vazio, a rota do histórico (sem leituras) e os testes do CA-21 e do CA-23, além do "Plano técnico" e do passo 5 do "Como testar manualmente", que ainda citam "Viu o CPF" no histórico. O dev ajustou tudo isso, inclusive o título da demanda, em 08/10/2026.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Base:** a branch da 013a (PR #9). O PR desta demanda aponta para ela e pode ser rebaseado na `main` depois do merge da 013a. A 006 já está na `main`, então a operação `reativacao`, a coluna de versão fora do histórico, o painel, o modal, os avisos e `podeAdministrar` são reaproveitados.
- **Banco:** `V10__motorista_desativacao_e_versao.sql` (a V8 é da 007 e a V9 é da 013a) com `ativo`, `desativado_em`, `motivo_desativacao` (só os quatro códigos) e `versao`, além de um CHECK de coerência, como na V6 do ônibus.
- **Backend (`motoristas`):**
  - `POST /api/motoristas`, `PUT /api/motoristas/{id}` (com `versao`; CPF e CNH nulos mantêm os atuais), `POST /{id}/desativar` (motivo pelo código), `POST /{id}/reativar` e `GET /{id}/historico` (paginado, 10 por vez);
  - escrita só para `administrador` (`@PreAuthorize`) e leitura do histórico para quem vê motoristas;
  - validação com as mensagens da tela; CPF e CNH repetidos vêm do banco e da consulta antes de gravar; erro e log sem os números digitados.
- **Frontend:**
  - painel "Novo motorista" / "Editar o cadastro de N" com "Trocar" / "Manter o atual" para CPF e CNH e com máscara de digitação no telefone;
  - modal "Desativar", `AcoesDoMotorista` com os avisos e filtro e coluna Situação na lista;
  - "Novo motorista" no cabeçalho e no estado vazio;
  - ficha com chip, "Editar", "⋯" e a seção "Histórico de alterações". As leituras ficam gravadas, mas a rota usa `HistoricoDeRegistros.consultarAlteracoes`, que as deixa de fora (P-2).
- **Riscos:** nenhum aberto. A 007 entrou na `main` e o histórico mostra só o nome do autor, como as telas da 007.

## Notas do dev
Branch: `demanda/013b-motoristas-novo-editar-desativar-e-historico`.

**Como testar manualmente**
1. Backend no perfil `local`. Entre como `marcela.bastos@exemplo.com.br` (admin da empresa no seed da 006) e abra Cadastros › Motoristas.
2. "Novo motorista": os erros aparecem ao sair de cada campo. Salve um motorista com CPF válido: aparece "O cadastro de … foi salvo." com "Ver ficha", e a ficha mostra "Fez o cadastro" no Histórico.
3. Em "Editar", CPF e CNH aparecem mascarados. "Trocar" abre o campo vazio, e "Manter o atual" volta à máscara.
4. "⋯" › "Desativar" › "Saiu da empresa": o chip vira "Desativado" e o motorista some da lista. Ele volta com o filtro Situação › Desativados. "Reativar" desfaz.
5. Como `diretor.lessa@exemplo.com.br`: não há "Novo motorista", "Editar" nem "⋯" da ficha. Um "Mostrar CPF" fica gravado, mas não aparece no "Histórico de alterações".

**CAs e testes** (backend: `CadastroDeMotoristasTest`; frontend: specs em `app/motoristas/`; ponta a ponta: `e2e/motoristas.spec.ts`, testes "013b")

| CA | Teste |
|---|---|
| CA-1 | `lista-de-motoristas.spec` "013b CA-1" |
| CA-2 | `lista-de-motoristas.spec` "013b CA-2" e "013b CA-2/CA-26" |
| CA-3 | `lista-de-motoristas.spec` "013b CA-3" |
| CA-4 | `painel-do-motorista.spec` CA-4; `lista-de-motoristas.spec` "013b CA-4" |
| CA-5 | `ca5_…`; `painel-do-motorista.spec` CA-5; `acoes-do-motorista.spec` CA-5; e2e |
| CA-6 | `ca6_…`; `painel-do-motorista.spec` CA-6 |
| CA-7 | `ca7_…`; `painel-do-motorista.spec` CA-7 e "RN-12/CA-7" (máscara do telefone ao digitar e ao colar) |
| CA-8 | `ca8_…`; `painel-do-motorista.spec` CA-8 |
| CA-9 | `ca9_…` (422 sem os números, log capturado, dois cadastros simultâneos) |
| CA-10 | `ca10_…` |
| CA-11 | `painel-do-motorista.spec` CA-11 |
| CA-12 | `ca12_…`; `painel-do-motorista.spec` CA-12; `acoes-do-motorista.spec`; `ficha-do-motorista.spec` "013b CA-12"; e2e |
| CA-13 | `ca13_…`; `painel-do-motorista.spec` CA-13; e2e |
| CA-14 | `ca14_…`; `acoes-do-motorista.spec` |
| CA-15 | `ca15_…`; `painel-do-motorista.spec` CA-15 |
| CA-16 | `ca16_ca17_ca19_ca20_…`; `ficha-do-motorista.spec` "013b RN-6/CA-16"; e2e |
| CA-17 | `ca16_ca17_ca19_ca20_…`; modal em `acoes-do-motorista.spec`; `ficha-do-motorista.spec` "013b RN-5"; e2e |
| CA-18 | `ca18_…` (inclui "Outros"); modal em `acoes-do-motorista.spec` (quatro opções) |
| CA-19 e CA-20 | `ca16_ca17_ca19_ca20_…`; `acoes-do-motorista.spec`; e2e |
| CA-21 | `ca21_ca22_ca25_…` (a leitura fica gravada e a rota não a devolve); e2e `013b CA-21 e CA-26` (a ficha não mostra "Viu o CPF") |
| CA-22 | `ca21_ca22_ca25_…`; `ficha-do-motorista.spec` "013b CA-22" |
| CA-23 e CA-24 | `ficha-do-motorista.spec` "013b CA-23" e "013b CA-24" |
| CA-25 | `ca21_ca22_ca25_…` |
| CA-26 | `ca26_…`; `lista-de-motoristas.spec`; `ficha-do-motorista.spec` "013b CA-26"; e2e |
| CA-27 e CA-28 | `ca27_ca28_…` |

**Decisões**
- Migração V10: a V8 é da 007 e a 013a foi renumerada para V9 quando a 007 entrou antes. Combinado com as outras sessões (V11 para a 008, V12 para a 021).
- Decisões de 08/10/2026 (delegadas pela Isabela): as leituras não aparecem na ficha (P-2), "Outros" sem texto (P-4) e afastamento fica com a escala (P-3, a confirmar com o diretor).
- Respostas da Isabela aplicadas: motivo "Outros" (sem texto livre; P-4 aberta), telefone com máscara de digitação (013a, P-2) e "Mostrar" também para tráfego (013a, P-3).
- O motivo vai para a API como código (`saiu_da_empresa`, `mudou_de_funcao`, `cadastro_por_engano`, `outros`), e a API devolve o rótulo, como na 006.
- O "de T" do total conta os ativos. Com "Desativados" no filtro, conta todos (ex.: "31 motoristas de 31"), para não aparecer "31 de 30".
- Nos testes de backend, "o admin" é um usuário `administrador` criado no próprio teste. No ponta a ponta é a Marcela Bastos (seed da 006), porque com a 007 a equipe Movia deixa de ter vínculo.
- A lista, a ficha e o painel reaproveitam os SCSS do ônibus (`styleUrls`), e as datas usam `data`, `dataEHora` e `diaEMes` de `frota/onibus.ts`.
- O ponta a ponta cria um motorista com CPF aleatório válido a cada execução, para não depender do estado do banco local.

**Débitos**
- Mover para `compartilhado/` os estilos comuns de lista, ficha e painel e as funções de data, hoje importados de `frota/`.
- A hora das entradas vem do relógio do servidor. Os testes de backend conferem o autor e a ordem, e a hora com "08/10/2026, 10:20" é conferida no teste de componente.
- A máscara do telefone reescreve o campo inteiro a cada tecla, então o cursor vai para o fim se o usuário editar no meio do número.

**Correções depois do QA (08/10/2026)**
- D-1: a ficha volta à máscara sempre que recarrega (depois de editar, desativar ou reativar). O valor revelado antes pode não ser mais o atual, e "Mostrar" de novo grava outra leitura. Teste: `ficha-do-motorista.spec.ts`, "QA 013b D-1".
- D-2: a gravação que perde a corrida da versão (`OptimisticLockingFailureException`) responde o 409 da RN-18, com a mesma mensagem. Teste: `QaCorridasDoCadastroTest.qa_d2_edicaoNoMesmoInstanteRecebe409`, que segura a linha numa transação do dono, como o teste de corrida do QA.
- D-3: "Editar" pela lista avisa "Não foi possível carregar o motorista. Verifique sua conexão e tente de novo." quando a ficha não carrega, e não abre o painel. Teste: `acoes-do-motorista.spec.ts`, "QA 013b D-3".
- O cadastro de ônibus tem o mesmo padrão do D-2. Fica como débito, fora desta correção, para não mexer na 006.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Aprovada** em 08/10/2026, na 2ª rodada, sobre a branch `ajuste/013b-correcoes-do-qa`.
- Os 28 CAs passaram.
- Os três defeitos da 1ª rodada foram corrigidos e cobertos por teste:
  - D-1 (médio): a ficha volta à máscara depois de trocar o CPF ou a CNH;
  - D-2: a edição no mesmo instante responde o 409 da RN-18;
  - D-3: "Editar" pela lista avisa quando a ficha não carrega.
- Na 1ª rodada, sobre `cd677c1`, a demanda tinha sido reprovada pelo D-1.

Relatório: [`docs/qa/013b-motoristas-novo-editar-desativar-e-historico.md`](../qa/013b-motoristas-novo-editar-desativar-e-historico.md).
