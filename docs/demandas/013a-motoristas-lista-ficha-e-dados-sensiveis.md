---
id: 013a
titulo: Ver os motoristas numa lista e abrir a ficha, com CPF e CNH mascarados e "mostrar" registrado
status: concluida
prioridade: MVP
depende_de: [003, 004, 005]
telas: ["Cadastros-Motoristas.dc.html (cabeçalho, caminho, menu e cartão de estado vazio)", "Cadastros-Onibus.dc.html (padrão da lista, como na 005)", "Cadastros-Onibus.dc.html (padrão da ficha, como na 006)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 013a — Ver os motoristas numa lista e abrir a ficha, com CPF e CNH mascarados e "mostrar" registrado

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O motorista é a outra metade da escala: sem ele no sistema, não há escala, troca nem aviso de documento vencido (HANDOFF §7, "Motoristas (documentos e estado)"). Hoje a lista de motoristas da Irmãos Lessa está em planilha e no WhatsApp [HIPÓTESE, HANDOFF §2 "o que ainda não sabemos"].

A linha "013 Motoristas (cadastro e estado)" do HANDOFF §12 passa de 3 dias e foi dividida em duas demandas:
- **013a (esta):** o banco do motorista, a carga dos dados fictícios, a lista, a ficha só para leitura, o mascaramento de CPF e CNH e o **"mostrar" com registro da leitura**;
- **013b:** novo, editar, desativar, reativar e a seção de histórico na ficha.

**Dado sensível.** CPF e CNH são mascarados por padrão, e "mostrar" fica registrado (HANDOFF §6, regra 12; PROMPT-DEV §7, item 5; PROMPT-DESIGN A7 e §12). A 003 deixou o **registro de leitura de dado sensível** para a demanda de Motoristas (003, "Fora do escopo"). Na 006, a Isabela decidiu que esse mecanismo nasce **uma vez só**, na primeira demanda que precisar dele (resposta à P-4). É esta. A 011 (Documentos) reaproveita o mesmo mecanismo para RENAVAM, chassi e exame toxicológico.

**Estado derivado.** O estado do motorista ("Pode dirigir" / "Não pode ser escalado") é calculado a partir de documentos obrigatórios vencidos e **nunca é editado à mão** (HANDOFF §5; PROMPT-DEV §5). Os documentos com validade (CNH, curso de transporte coletivo e exame toxicológico, com anexo) são da 011, que ainda não existe. Como na "situação do dia" do ônibus (006, RN-8), a ficha mostra **só o que o sistema sabe de verdade** (HANDOFF §3, "rico, mas verdadeiro") e diz que o estado vai aparecer quando os documentos estiverem no sistema.

**Tela de referência.** No projeto do sistema do editor de design (ADR-011), `Cadastros-Motoristas.dc.html` é **só um estado vazio** (prompts-design.md §C.2):
- caminho "Cadastros · Motoristas", com o selo "dados de exemplo", e título "Motoristas";
- um cartão branco centralizado com ícone de pessoa, o título "Vamos montar esta parte juntos", um texto e o botão "Ver cadastro de ônibus";
- o item Cadastros › Motoristas ativo no menu lateral.

Não há lista nem ficha de motorista desenhadas na gestão (`Motorista.dc.html` é o app do motorista, fase 2). Por isso:
- a **lista** segue o padrão da lista de Ônibus (005), que segue o padrão Viagens (ADR-008);
- a **ficha** segue o padrão da ficha do ônibus (006);
- colunas, campos e filtros vêm de PROMPT-DESIGN A7 e da massa, cortados ao que o sistema sabe. O que não vem do design está marcado como `[HIPÓTESE]`.

## Objetivo
O usuário abre Cadastros › Motoristas, encontra um motorista pelo nome ou pelo telefone e abre a ficha dele, com CPF e número da CNH mascarados. Quem tem permissão clica em "Mostrar" e vê o número completo, e essa leitura fica registrada no histórico do motorista.

## Histórias
- Como diretor, quero ver todos os meus motoristas numa lista, para não depender da planilha.
- Como tráfego, quero achar o telefone de um motorista em segundos, para ligar quando ele atrasa.
- Como administrativo, quero ver o CPF completo de um motorista quando preciso preencher um documento, sabendo que essa consulta fica registrada.
- Como diretor, quero que o CPF e a CNH dos motoristas não fiquem expostos na tela para qualquer um, para cumprir a LGPD.

## Regras de negócio

**Dados**
- **RN-1** **Dados do motorista** nesta fase:
  - **nome** (completo);
  - **CPF**;
  - **telefone**;
  - **número da CNH** (o número de registro, com 11 dígitos);
  - **categoria da CNH**: D ou E;
  - **admissão** (data, opcional).

  _(fonte: HANDOFF §5 "Motorista (CNH/categoria, ...)"; PROMPT-DESIGN A7; massa `motoristas`; categorias D e E: HANDOFF §2 "CNH D/E" e massa; só D e E e número com 11 dígitos: decisão provisória de 08/10/2026, P-5, a confirmar com o diretor)_
- **RN-2** **O que não entra no cadastro:**

  | Dado da massa | Por quê | Onde entra |
  |---|---|---|
  | `status` (ativo, folga, férias) e `observacao` ("folga hoje", "Férias de 21/09 a 20/10/2026", "Folguista / reserva") | é situação da escala do dia, não do cadastro | Escala (015) |
  | validade da CNH, EAR, `curso_transporte_coletivo_validade`, `toxicologico_validade` | são documentos com validade e anexo | Documentos (011) |
  | `jornada_semana` | vem das viagens | Escala (015) e Viagens (018) |

  Nenhum desses dados vira campo do motorista nesta demanda, nem campo editável na 013b. _(fonte: pedido da Isabela; HANDOFF §5; PROMPT-DEV §5 "status derivados ... não são editados à mão"; validade da CNH na 011: resposta da Isabela à P-1, em 08/10/2026, que delegou a análise ao dev)_
- **RN-3** A tabela de motoristas é tabela de negócio: tem `empresa_id`, RLS forçado e índice começando por `empresa_id` (001, RN-3), e entra no teste de catálogo e no teste A/B. **CPF** e **número da CNH** são **únicos por empresa**, garantidos pelo banco. A mesma pessoa pode estar cadastrada em duas empresas. _(fonte: docs/regras.md "Multiempresa sempre"; 001; unicidade: [HIPÓTESE], uma pessoa não é dois motoristas na mesma empresa)_
- **RN-4** O motorista desta demanda **não é um usuário** do sistema. A ligação com um usuário de perfil `motorista` (app do motorista) fica para a fase 2. _(fonte: HANDOFF §7, fase 2; 002)_

**Dado sensível (LGPD)**
- **RN-5** **Máscaras**, aplicadas **no servidor**:

  | Dado | Máscara | Exemplo (Rogério Campos) |
  |---|---|---|
  | CPF | mostra do 4º ao 9º dígito | `***.339.907-**` |
  | Número da CNH | mostra só os 4 últimos dígitos | `*******4535` |

  O valor completo **nunca** sai nas respostas da lista nem da ficha. Ele só sai pela rota de "mostrar" (RN-8), um campo por chamada. _(fonte: HANDOFF §6, regra 12; formato das máscaras: massa `motoristas`)_
- **RN-6** **A lista não mostra CPF nem número da CNH**, nem mascarados. Eles só aparecem na ficha. _(fonte: [HIPÓTESE], minimização de dados da LGPD; o design A7 não põe CPF na lista)_
- **RN-7** **Telefone não é mascarado: aparece completo e formatado.** Ele nunca é escondido, nem em parte, e aparece com a máscara de exibição, `(31) 90000-1009` (celular, 11 dígitos) ou `(31) 3333-4444` (fixo, 10 dígitos), na lista e na ficha, para todos os perfis que veem motoristas (RN-11). É o dado que o tráfego mais usa: ligar para o motorista e, depois, mandar a prévia da escala pelo WhatsApp (015). Também não é campo sensível no histórico (013b). A máscara de digitação no formulário entra na 013b (RN-12 e RN-14). _(fonte: resposta da Isabela à P-2, em 08/10/2026; PROMPT-DEV §7, item 5, lista CPF, CNH, RENAVAM, chassi e toxicológico, sem telefone)_
- **RN-8** **"Mostrar":** na ficha, ao lado do CPF e do número da CNH mascarados, há o botão "Mostrar" (com rótulo acessível "Mostrar CPF" e "Mostrar número da CNH"). Ao clicar:
  - a tela chama a rota de "mostrar" daquele campo;
  - o valor completo aparece formatado (CPF `009.339.907-31`; CNH `00000094535`), e o botão vira "Ocultar";
  - o valor continua visível até "Ocultar" ou até o usuário sair da ficha; "Ocultar" não chama o servidor;
  - cada "Mostrar" é uma leitura nova e gera um registro novo (RN-9), mesmo que o usuário já tenha visto o valor antes.

  Aparece para todos os perfis que veem motoristas: administrador, diretor, administrativo e tráfego (RN-11). Se a chamada falhar, o campo continua mascarado e aparece, abaixo dele, "Não foi possível mostrar agora. Tente de novo.". _(fonte: PROMPT-DESIGN A7 "tocar em 'mostrar' fica registrado"; quem mostra: resposta da Isabela à P-3, em 08/10/2026, "por enquanto", sujeita a revisão; reapresentação e textos: [HIPÓTESE])_
- **RN-9** **Registro da leitura** (mecanismo novo do módulo de auditoria, 003):
  - cada leitura grava no histórico da empresa: quem (da sessão, 003 RN-7), quando, a entidade e o id do motorista, a operação de leitura e o campo lido ("CPF" ou "Número da CNH"), **sem o valor**;
  - o registro é gravado **antes** de o valor ser devolvido e na mesma transação: se a gravação falhar, a rota responde erro e **não devolve o valor** (falha fechada);
  - quem não pode mostrar (manutenção, cliente e motorista, que não veem motoristas) recebe 403, e nada é registrado;
  - o mecanismo é genérico (entidade, id e campo) e fica na API pública do módulo `auditoria`, para a 011 usar em RENAVAM, chassi e exame toxicológico sem criar outro.

  Os registros de leitura **não aparecem na ficha** (nem na seção "Histórico de alterações" da 013b): ficam para a futura tela de "Acessos", só para o diretor e o admin (HANDOFF §12). Nesta demanda, eles são conferidos pela consulta de histórico da 003. _(fonte: HANDOFF §6, regra 12; 003 "Fora do escopo"; 006, resposta da Isabela à P-4; ADR-019; leituras fora da ficha: decisão de 08/10/2026, 013b P-2)_
- **RN-10** **Sem vazamento por outro caminho:**
  - a resposta da rota de "mostrar" não pode ser guardada em cache (navegador ou intermediários);
  - CPF e número da CNH completos não aparecem no log da aplicação, nem em mensagem de erro;
  - CPF e número da CNH são campos sensíveis do histórico (`@Sensivel`, 003 RN-8): na criação e nas alterações (013b), eles aparecem como "valor alterado", sem o valor.

  _(fonte: 003 RN-8 e CA-10; HANDOFF §6, regra 12)_

**Permissões**
- **RN-11** O que cada perfil da sessão pode fazer:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver a lista e a ficha (com máscaras) | sim | sim | sim | sim | não |
  | "Mostrar" CPF e número da CNH | sim | sim | sim | sim | não |

  - **Todos os perfis que veem motoristas podem "Mostrar"**, por enquanto (resposta da Isabela à P-3, em 08/10/2026; sujeito a revisão). Cada "Mostrar" continua registrado (RN-9), e esse registro passa a ser o único controle sobre o acesso ao CPF e à CNH.
  - O item Cadastros › Motoristas do menu (004) fica **disponível** para `administrador`, `diretor`, `administrativo` e `trafego`, e **não aparece** para `manutencao` (004, RN-4). A resposta à P-3 não muda isso: manutenção continua sem acesso a Motoristas (confirmado em 08/10/2026, P-3).
  - `manutencao`, `motorista` e `cliente` que chegam por link direto veem o estado "sem permissão" da 002, e a API responde 403 em `ProblemDetail` pt-BR.
  - O que o perfil não pode fazer não aparece.
  - Cadastrar, editar, desativar e reativar ficam só com `administrador` (013b, como na 006, resposta da Isabela à P-2).

  _(fonte: PROMPT-DESIGN §3: tráfego vê "motoristas"; manutenção vê "frota, manutenção e ocorrências de veículo", sem motoristas; PROMPT-DESIGN §12; quem mostra: resposta da Isabela à P-3, em 08/10/2026)_

**Cabeçalho e contadores**
- **RN-12** **Cabeçalho:** caminho "Cadastros · Motoristas" e título "Motoristas", como no design. O selo "dados de exemplo" do design **não aparece**: é do protótipo. O botão "Novo motorista" entra na 013b. _(fonte: design Cadastros-Motoristas)_
- **RN-13** **Contadores**, no estilo de chips da 005:
  - "N motoristas" ("1 motorista" no singular);
  - "N com CNH D";
  - "N com CNH E".

  Contam **depois** da busca e dos filtros. Clicar em "com CNH D" ou "com CNH E" aplica o filtro CNH só com aquela categoria, e o chip fica com contorno. Clicar de novo, ou clicar em "motoristas", tira o filtro CNH. _(fonte: 005, RN-7; contadores por categoria: [HIPÓTESE], porque escalado, reserva, folga e férias são da escala, 015)_

**Busca e filtros (padrão da 005)**
- **RN-14** **Busca** "Buscar por nome ou telefone": filtra enquanto o usuário digita.
  - Nome: trecho em qualquer posição, sem diferenciar maiúsculas, minúsculas e acentos.
  - Telefone: compara só os dígitos (ignora parênteses, espaço e hífen).
  - **Não busca por CPF nem por CNH**, porque a lista não tem esses dados (RN-6).

  _(fonte: 005, RN-8; campos: [HIPÓTESE])_
- **RN-15** **Filtro nesta demanda:** **CNH**, com D · E, no chip com menu da 005 (busca no menu, quantidade por opção, "Limpar" e "Pronto"), com o botão "Filtros", o selo de quantidade, os chips ativos removíveis e "Limpar filtros". O filtro Situação (Ativos · Desativados) entra na 013b. _(fonte: 005, RN-9 a RN-12)_

**Tabela**
- **RN-16** Título "Motoristas cadastrados" e, ao lado, o total: "N motoristas" ou, com busca ou filtro, "N motoristas de T". **Colunas:**

  | Coluna | Conteúdo | Ordenável |
  |---|---|---|
  | Nome | em negrito | sim (padrão, crescente) |
  | Telefone | `(31) 90000-1009` (11 dígitos) ou `(31) 3333-4444` (10 dígitos) | não |
  | CNH | a categoria: "D" ou "E" | sim |
  | Admissão | `24/09/2012`, ou "—" | sim |
  | "⋯" | menu da linha | não |

  _(fonte: PROMPT-DESIGN A7 "nome, ... CNH (categoria e validade)"; validade, curso, toxicológico, horas na semana e próximo vencimento ficam para 011, 015 e 018; Telefone e Admissão: [HIPÓTESE], da massa)_
- **RN-17** **Ordenação**, com a seta ↕/↑/↓ e `aria-sort`, como na 005:
  - Nome em ordem alfabética do português, sem diferenciar acentos (Márcio antes de Marcos);
  - em empate, desempata pelo nome crescente;
  - Admissão vazia fica sempre no fim;
  - mudar a ordenação volta para a página 1.

  _(fonte: 005, RN-15; ordem do português: [HIPÓTESE])_
- **RN-18** **Paginação** de 12 linhas, com o rodapé da 005 ("Mostrando A–B de N", "‹ Anterior", "Página X de Y", "Próxima ›"). _(fonte: 005, RN-16)_
- **RN-19** **Abrir a ficha:** clicar na linha, apertar Enter com o foco nela, ou "Ver ficha" no menu "⋯". Nesta demanda, o "⋯" só tem "Ver ficha" (a 013b acrescenta Editar, Desativar e Reativar). "Voltar" da ficha retorna à lista com a mesma busca, os mesmos filtros, a mesma ordenação e a mesma página. _(fonte: 006, RN-3, RN-4 e RN-6)_
- **RN-20** **Sem seleção múltipla, exportação nem importação de planilha** (como na 005, RN-17). _(fonte: corte de escopo)_

**Estados da lista**
- **RN-21** Estados:

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | linhas-esqueleto na tabela e contadores sem número |
  | **Empresa sem nenhum motorista** | o cartão de estado vazio do design (cartão branco centralizado, ícone de pessoa) com o texto "Nenhum motorista cadastrado ainda.", sem contadores, busca nem filtros. O título e o texto do design ("Vamos montar esta parte juntos", "É daqui que saem os avisos...") e o botão "Ver cadastro de ônibus" **não** aparecem. O botão "Novo motorista" entra na 013b |
  | **Busca ou filtros sem resultado** | "Nenhum motorista com esses filtros", com "Limpar filtros" |
  | **Erro ou sem conexão** | "Não foi possível carregar os motoristas. Verifique sua conexão e tente de novo.", com "Tentar de novo" |
  | **Sem permissão** | o estado da 002 |

  _(fonte: design, cartão vazio; 005, RN-18; textos: [HIPÓTESE])_

**Ficha**
- **RN-22** A ficha é uma **página própria**, com endereço próprio (pode ser aberta por link). No alto:
  - "Voltar";
  - o caminho "Cadastros › Motoristas › Rogério Campos", com "Motoristas" clicável.

  Bloco principal:
  - o rótulo "Motorista";
  - o nome, grande;
  - a linha "CNH categoria D · admissão em 24/09/2012", sem a parte da admissão quando ela não foi informada;
  - o **quadro de estado** (RN-23).

  O chip de situação (Ativo / Desativado) entra na 013b. _(fonte: 006, RN-7, adaptado; textos: [HIPÓTESE])_
- **RN-23** **Quadro de estado**, em tom neutro (o mesmo da "situação do dia" do ônibus na 006, RN-8):

  > "Se o motorista pode dirigir ou não pode ser escalado vai aparecer aqui quando a CNH, o curso de transporte coletivo e o exame toxicológico estiverem no sistema, com as validades."

  **Nunca** aparece "Pode dirigir", "Não pode ser escalado", folga, férias, reserva ou qualquer validade. A API também não devolve nenhum campo de estado nesta demanda. _(fonte: pedido da Isabela; HANDOFF §3 e §5; texto: [HIPÓTESE])_
- **RN-24** **Dados**, na grade do Resumo da ficha da 006:

  | Rótulo | Valor |
  |---|---|
  | Nome | Rogério Campos |
  | CPF | `***.339.907-**` com "Mostrar" (RN-8) |
  | Telefone | `(31) 90000-1009` |
  | Número da CNH | `*******4535` com "Mostrar" (RN-8) |
  | Categoria da CNH | D |
  | Admissão | 24/09/2012, ou "—" |

  **Não há abas nem ações** nesta demanda. Documentos (011), Escala da semana e Jornada (015), Ocorrências (016) e Multas (fase 2) entram com as suas demandas. "Editar" e o "⋯" com Desativar e Reativar entram na 013b. _(fonte: PROMPT-DESIGN A7 "dados com CPF mascarado"; 006, RN-9)_
- **RN-25** **Estados da ficha:**

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | esqueleto do cabeçalho e dos dados |
  | **Não encontrado** | "Motorista não encontrado.", com "Voltar para motoristas". Vale também para o id de outra empresa, sem revelar que ele existe |
  | **Erro ou sem conexão** | "Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.", com "Tentar de novo" |
  | **Sem permissão** | o estado da 002 |

  _(fonte: 006, RN-11; textos: [HIPÓTESE])_

**Regras registradas para as próximas demandas**
- **RN-26** **Estado derivado (para a 011):**
  - o estado do motorista é "Pode dirigir" ou "Não pode ser escalado";
  - "Não pode ser escalado" quando **qualquer documento obrigatório** do motorista está vencido (CNH, curso de transporte coletivo, exame toxicológico, conforme a configuração da empresa);
  - é **calculado**, nunca gravado nem editado à mão, e não tem campo no formulário;
  - quando ele existir, o quadro da RN-23 mostra o estado com cor + ícone + texto e o motivo (ex.: "Não pode ser escalado: exame toxicológico vencido desde 05/10/2026").

  _(fonte: HANDOFF §5 e §6, regras 1 e 2; PROMPT-DESIGN A7; PROMPT-DEV §5)_
- **RN-27** **Exame toxicológico é dado sensível (para a 011):**
  - o **laudo** (arquivo) e qualquer **resultado** do exame são sensíveis: campo `@Sensivel` no histórico, e abrir ou baixar o laudo usa o registro de leitura da RN-9;
  - a **validade** e a **situação** do exame (em dia, vence em N dias, vencido) **não** são mascaradas para quem vê o motorista, porque a Escala, os Alertas e o conflito de documento vencido dependem delas (PROMPT-DESIGN §11, CF-2 e Alertas).

  _(fonte: HANDOFF §6, regra 12; PROMPT-DEV §7, item 5; divisão entre laudo e validade: resposta da Isabela à P-4, em 08/10/2026)_
- **RN-28** **Situação da escala (para a 015):** escalado hoje, reserva, folga, férias e afastamentos são da escala, com período, e não do cadastro (RN-2). _(fonte: pedido da Isabela; PROMPT-DESIGN A7 "status (escalado hoje, reserva, folga, férias)")_

**Dados de teste**
- **RN-29** **Seed local dos motoristas**, gerado por script a partir da massa (como os ônibus na 005). Detalhes em "Dados de teste". _(fonte: 005, "Dados de teste"; docs/regras.md "Só dados fictícios")_

## Critérios de aceite
Relógio dos testes: **08/10/2026, 10:20** (fuso `America/Sao_Paulo`). Dados: seed local da Irmãos Lessa (IML) com os 31 motoristas (RN-29). Usuários do seed da 002.

**Acesso e layout**
- **CA-1** (menu) Dado o diretor `diretor.lessa@exemplo.com.br`, Quando abre o grupo Cadastros e clica em "Motoristas", Então:
  - abre a página com o caminho "Cadastros · Motoristas" e o título "Motoristas", sem o selo "dados de exemplo";
  - o grupo Cadastros fica aberto, com "Motoristas" destacado e marcado como página atual;
  - "Clientes e linhas" continua indisponível (004, RN-2).
- **CA-2** (menu e acesso por perfil) Dado `edson.pires@exemplo.com.br` (manutenção), Quando abre o grupo Cadastros, Então vê "Ônibus" e "Clientes e linhas", sem "Motoristas". Quando abre o endereço da lista ou de uma ficha de motorista direto, Então vê o estado "sem permissão" da 002. Pela API, a lista, a ficha e o "mostrar" respondem 403 em `ProblemDetail` pt-BR para manutenção, para `renata.duarte@exemplo.com.br` (cliente) e para um usuário de perfil motorista criado no teste.
- **CA-3** (layout) Dado as páginas abertas em 1440×900, Quando são comparadas lado a lado com o design, Então:
  - o cabeçalho, o menu e o cartão do estado vazio seguem `Cadastros-Motoristas.dc.html`;
  - a lista (contadores, busca, chip de filtro, chips ativos, tabela e paginação) segue a lista de `Cadastros-Onibus.dc.html` (005);
  - a ficha (caminho, bloco principal, quadro e grade de dados) segue a ficha de `Cadastros-Onibus.dc.html` (006), sem abas e sem ações;
  - a fonte é Poppins, e só aparecem as colunas da RN-16.

  _(verificação manual com checklist)_

**Lista**
- **CA-4** (lista inicial) Dado a IML com os 31 motoristas do seed, Quando a página abre, Então:
  - os contadores mostram "31 motoristas", "23 com CNH D" e "8 com CNH E";
  - o título "Motoristas cadastrados" tem, ao lado, "31 motoristas";
  - a página 1 tem, nesta ordem: Ademir Pereira, Adriano Gomes, Anderson Rodrigues, Bruno Carvalho, Caio Barros, Cícero Valadares, Elaine Fonseca, Fernando Martins, Gustavo Araújo, Hélio Correia, Joaquim Nascimento e José Rezende;
  - o rodapé mostra "Mostrando 1–12 de 31" e "Página 1 de 3".
- **CA-5** (formatos e minimização) Dado a lista, Quando se olha a linha de Rogério Campos, Então aparecem "Rogério Campos", "(31) 90000-1009", "D" e "24/09/2012", e não aparece CPF nem número da CNH. Dado a resposta da API da lista, Quando ela é inspecionada, Então não contém nenhum CPF nem número de CNH, completo ou mascarado (nenhum campo com esses dados; nenhum `009.339.907-31`, `00933990731` nem `00000094535`).
- **CA-6** (busca) Dado a lista, Quando o usuário digita:
  - "jose": Então fica só José Rezende;
  - "FERNAND": Então ficam Fernando Martins e Leandro Fernandes, e os contadores mudam para "2 motoristas", "2 com CNH D" e "0 com CNH E";
  - "1009": Então fica só Rogério Campos (pelo telefone);
  - "xyz": Então aparece "Nenhum motorista com esses filtros", com "Limpar filtros". Ao clicar, a busca é apagada e os 31 voltam.
- **CA-7** (filtro e contadores) Dado a lista, Quando o usuário clica em "Filtros" e abre o chip CNH, Então vê "D 23" e "E 8". Quando marca E, Então:
  - ficam, nesta ordem, Caio Barros, Cícero Valadares, Elaine Fonseca, Gustavo Araújo, Márcio Costa, Sabrina Silva, Thiago Santos e Valdir Machado;
  - ao lado do título aparece "8 motoristas de 31";
  - o botão "Filtros" mostra o selo "1", e o chip ativo mostra "CNH: E ×".

  Dado a lista sem filtros, Quando o usuário clica no contador "23 com CNH D", Então o filtro CNH = D é aplicado e o contador fica com contorno. Quando clica em "23 motoristas", Então o filtro CNH sai.
- **CA-8** (ordenação) Dado a lista:
  - na ordem padrão, Márcio Costa vem antes de Marcos Nogueira (16º e 17º);
  - Quando o usuário ordena por Admissão crescente, Então a ordem começa por Ricardo Vieira (08/12/2008), Thiago Santos (01/06/2010), Gustavo Araújo (09/07/2010) e Rafael Freitas (02/10/2010);
  - Quando ordena por Admissão decrescente, Então a primeira é Caio Barros (04/10/2025), e o cabeçalho tem a seta ↓ e `aria-sort="descending"`;
  - Quando ordena por CNH decrescente, Então vêm primeiro os 8 de categoria E, em ordem de nome, e depois Ademir Pereira.
- **CA-9** (paginação) Dado a página 1, Quando o usuário clica em "Próxima ›" duas vezes, Então vê Ronaldo Cavalcante, Sabrina Silva, Sérgio Quintino, Thiago Santos, Valdir Machado, Vinícius Lima e Wellington Teixeira, "Mostrando 25–31 de 31", "Página 3 de 3" e "Próxima ›" desabilitado. Quando aplica qualquer filtro, Então volta para a página 1.
- **CA-10** (abrir e voltar) Dado a lista com o filtro CNH = D, ordenada por Admissão crescente e na página 2 (que começa por Hélio Correia, 20/11/2020), Quando o usuário clica na linha de Hélio Correia, Então a ficha dele abre. Quando clica em "Voltar", Então a lista volta com o mesmo filtro, a mesma ordenação e a mesma página. Com o foco numa linha, Enter também abre a ficha, e o "⋯" de cada linha tem só "Ver ficha".

**Estados da lista**
- **CA-11** (vazio) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, que não tem motoristas, Quando abre a página, Então vê o cartão com ícone de pessoa e "Nenhum motorista cadastrado ainda.", sem contadores, busca, filtros nem botão.
- **CA-12** (carregando e erro) Dado uma resposta lenta da API, Quando a página abre, Então aparecem as linhas-esqueleto. Dado que a API falha ou a rede cai, Então aparece a mensagem de erro da RN-21 com "Tentar de novo", que repete a carga. _(teste de componente)_

**Ficha**
- **CA-13** (conteúdo) Dado Rogério Campos no seed, Quando a ficha abre, Então mostra:
  - o caminho "Cadastros › Motoristas › Rogério Campos";
  - "Motorista", "Rogério Campos" e "CNH categoria D · admissão em 24/09/2012";
  - o quadro de estado com o texto da RN-23;
  - nos dados: CPF `***.339.907-**`, Telefone `(31) 90000-1009`, Número da CNH `*******4535`, Categoria da CNH "D" e Admissão "24/09/2012".

  Em nenhum lugar da ficha aparecem "Pode dirigir", "Não pode ser escalado", "toxicológico vencido" nem validade. Na ficha de Rafael Freitas (de férias na massa), não aparece "férias". A resposta da API da ficha não tem CPF nem CNH completos, nem campo de estado.
- **CA-14** (link e não encontrado) Dado o endereço da ficha de Rogério Campos, Quando o diretor o abre direto numa aba nova, Então a ficha aparece. Dado um id inexistente, Quando a ficha é aberta, Então aparece "Motorista não encontrado." com "Voltar para motoristas", e a API responde 404.
- **CA-15** (carregando e erro) Dado uma resposta lenta, Quando a ficha abre, Então aparece o esqueleto. Dado que a API falha, Então aparece o erro da RN-25 com "Tentar de novo", que repete a carga. _(teste de componente)_

**"Mostrar" e registro da leitura**
- **CA-16** (mostrar CPF) Dado o diretor na ficha de Rogério Campos, Quando clica em "Mostrar" ao lado do CPF, Então:
  - aparece `009.339.907-31`, e o botão vira "Ocultar";
  - o histórico de Rogério Campos, consultado pela API do módulo de auditoria, ganha uma entrada com Sr. Lessa como autor, 08/10/2026 10:20, a operação de leitura e o campo "CPF", **sem** o valor.

  Quando clica em "Ocultar", Então volta `***.339.907-**`, e nenhum registro novo é gravado. Quando clica em "Mostrar" de novo, Então o histórico ganha uma segunda entrada de leitura.
- **CA-17** (mostrar CNH) Dado `patricia.moura@exemplo.com.br` (administrativo) na mesma ficha, Quando clica em "Mostrar" ao lado do número da CNH, Então aparece `00000094535`, e o histórico ganha a leitura do campo "Número da CNH" com Patrícia Moura como autora.
- **CA-18** (tráfego mostra) Dado `julio.ramos@exemplo.com.br` (tráfego) na ficha de Rogério Campos, Quando clica em "Mostrar" no CPF, Então vê `009.339.907-31`, e o histórico ganha a leitura com Júlio Ramos como autor. O 403 do "mostrar" continua valendo para manutenção, cliente e motorista (CA-2).
- **CA-19** (falha fechada) Dado que a gravação do registro de leitura falha, Quando a rota de "mostrar" é chamada, Então responde erro, **sem** o valor, e nada fica gravado. Na tela, o campo continua mascarado e aparece "Não foi possível mostrar agora. Tente de novo.". _(teste de integração com falha simulada, mais teste de componente)_
- **CA-20** (sem vazamento) Dado as chamadas dos CA-16 e CA-17, Quando se inspecionam a resposta da rota de "mostrar" e o log da aplicação, Então:
  - a resposta tem `Cache-Control: no-store`;
  - o log não contém `009.339.907-31`, `00933990731` nem `00000094535`;
  - nenhuma entrada do histórico contém esses valores.

**Isolamento**
- **CA-21** (A/B) Dado as empresas A e B, criadas no teste, cada uma com motoristas, inclusive o mesmo CPF nas duas, Quando um usuário de B lista os motoristas pela API, Então só vêm os de B. Quando chama a ficha e o "mostrar" com o id de um motorista de A, Então recebe 404, e nem A nem B ganham registro de leitura. Quando a aplicação, no contexto de B, lê a tabela por repositório e por query nativa sem filtro, Então só vê linhas de B.
- **CA-22** (catálogo) Dado o banco migrado, Quando o teste de catálogo da 001 (CA-5) roda, Então a tabela de motoristas passa: RLS habilitado e forçado, política por `empresa_atual()` e índice começando por `empresa_id`. Dado dois motoristas de A com o mesmo CPF ou o mesmo número de CNH, inseridos direto no banco, Então o banco recusa o segundo.

**Seed e registro de decisões**
- **CA-23** (seed) Dado o seed local aplicado, Quando se consultam os motoristas da IML, Então:
  - são 31, com os nomes, telefones, categorias e admissões da massa;
  - todo CPF tem 11 dígitos e dígitos verificadores válidos, e a máscara dele é igual ao `cpf` da massa (ex.: Rogério Campos, `009.339.907-31`, mascarado `***.339.907-**`);
  - todo número de CNH tem 11 dígitos, e os 4 últimos são iguais aos da massa (Rogério Campos: `00000094535`);
  - não há CPF nem CNH repetidos;
  - nenhum dado da RN-2 foi carregado.

  Quando o script de geração roda de novo, Então o arquivo do seed sai idêntico.
- **CA-24** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então a ADR-019 (ou uma ADR nova que a complemente) descreve o registro de leitura de dado sensível: o que é gravado, a falha fechada e como outro módulo o usa (a 011, para RENAVAM, chassi e toxicológico).

**Não se aplica nesta demanda:** auditoria de alterações (não há alteração pela aplicação; criar, editar e desativar entram na 013b); sem conexão no app do motorista (fase 2).

## Dados de teste
- **Seed local da IML (RN-29):** os 31 itens de `motoristas` de `docs/design/dados-ficticios.json`, só no perfil local, por um script novo (ex.: `scripts/gerar_seed_motoristas.py`) que gera o seed SQL, como `scripts/gerar_seed_veiculos.py` na 005. O JSON **não muda**.

  | Campo | Origem |
  |---|---|
  | nome, categoria da CNH (`cnh.categoria`) e admissão | direto da massa |
  | telefone | da massa, guardado só com os dígitos (`31900001009`) |
  | CPF | **gerado**, determinístico: 3 primeiros dígitos = número do id com 3 dígitos (`mot_009` → `009`); 6 do meio = os visíveis na massa (`***.339.907-**` → `339907`); 2 últimos = dígitos verificadores calculados. Rogério Campos: `00933990731` |
  | número da CNH | **gerado**, determinístico: 7 primeiros dígitos = número do id com 7 dígitos (`mot_009` → `0000009`); 4 últimos = os visíveis na massa (`*******4535` → `4535`). Rogério Campos: `00000094535`. Sem dígito verificador (ver "Notas do analista") |
  | id | estável, derivado do id da massa (como os ônibus na 005) |
  | `status`, `observacao`, validades, `ear`, `jornada_semana` | **não entram** (RN-2) |

  Os números são inventados e não pertencem a ninguém de propósito. Nenhum dado real.

- **Motoristas por critério** (relógio em 08/10/2026):

  | Motorista | Dados | Usado em |
  |---|---|---|
  | **Rogério Campos** (`mot_009`) | CPF `009.339.907-31` (`***.339.907-**`), CNH `00000094535` (`*******4535`), D, (31) 90000-1009, admissão 24/09/2012 | CA-5, CA-6, CA-13, CA-14, CA-16 a CA-20, CA-23 |
  | **Hélio Correia** (`mot_025`) | D, admissão 20/11/2020: 13º dos 23 de categoria D por admissão, primeiro da página 2 | CA-10 |
  | **Rafael Freitas** (`mot_031`) | de férias na massa | CA-8, CA-13 |
  | **José Rezende** | busca sem acento | CA-4, CA-6 |
  | **Fernando Martins** e **Leandro Fernandes** | busca "FERNAND" | CA-4, CA-6 |
  | **Márcio Costa** e **Marcos Nogueira** | ordem com acento | CA-8 |
  | **Ricardo Vieira**, **Thiago Santos**, **Gustavo Araújo**, **Rafael Freitas** | admissões mais antigas | CA-8 |
  | **Caio Barros** | admissão mais recente (04/10/2025) | CA-8 |
  | Categoria E (8): Caio Barros, Cícero Valadares, Elaine Fonseca, Gustavo Araújo, Márcio Costa, Sabrina Silva, Thiago Santos, Valdir Machado | os demais 23 são D | CA-4, CA-7, CA-8 |

- **Usuários** do seed da 002, todos na IML:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | diretor | CA-1, CA-14, CA-16 |
  | Patrícia Moura (`patricia.moura@exemplo.com.br`) | administrativo | CA-17 |
  | Júlio Ramos (`julio.ramos@exemplo.com.br`) | tráfego | CA-18 |
  | Edson Pires (`edson.pires@exemplo.com.br`) | manutenção | CA-2 |
  | Renata Duarte (`renata.duarte@exemplo.com.br`) | cliente | CA-2 |
  | Equipe Movia (`equipe.movia@exemplo.com.br`) | administrador | CA-11 (na Expresso Vale Sereno) |

  Nenhum usuário novo entra no seed. O usuário de perfil motorista do CA-2 e as empresas A e B (CA-21, CA-22) são criados pelo próprio teste.
- **Expresso Vale Sereno (EVS):** sem motoristas (CA-11).

## Fora do escopo
- **Novo, editar, desativar, reativar**, chip e filtro de Situação, botão "Novo motorista" e seção de histórico na ficha (013b).
- **Documentos com validade** (validade da CNH, EAR, curso de transporte coletivo, exame toxicológico, anexos), coluna "Próximo vencimento", filtro Documentos e o **estado derivado** (011).
- **Situação da escala** (escalado hoje, reserva, folga, férias, afastado), **escala da semana** e **jornada** (horas na semana × limite) (015 e 018).
- **Ocorrências** (016) e **multas** (fase 2) na ficha.
- Ligar o motorista a um **usuário** e o app do motorista (fase 2).
- **Busca por CPF ou CNH**.
- **Exportar** e **importar planilha** de motoristas.
- **Tela de "Acessos"** com as leituras de toda a empresa, só para o diretor e o admin (demanda futura, sem número, HANDOFF §12). Até ela existir, as leituras não aparecem em nenhuma tela (RN-9; 013b, P-2).
- O selo "dados de exemplo" e o cartão "Vamos montar esta parte juntos" do design.
- **Versão de celular** da lista e da ficha.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Deixei a **validade da CNH** para a 011, junto com o curso e o exame toxicológico, e não nesta demanda. Motivos: (1) mostrar só a validade da CNH faria a ficha parecer "em dia" para quem está com o toxicológico vencido, como o Rogério Campos; (2) severidade, alerta e anexo nascem juntos na 011; (3) evita criar o campo no motorista e depois mudá-lo para documento. Nesta demanda ficam só o número e a categoria da CNH. De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** delegou ao dev; decidido manter na 011, pelos três motivos acima. A RN-2 vale como está.
- [x] **P-2** (bloqueante? não) O **telefone** do motorista aparece completo, sem máscara, para quem vê motoristas, porque é o que o tráfego mais usa (RN-7). Só CPF e CNH são mascarados. De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** "Uma não impede a outra. O telefone pode (e deve) aparecer completo e com máscara." Ou seja: completo (nunca escondido) e formatado com a máscara de exibição, `(31) 90000-1009` (RN-7). A máscara de digitação no formulário entra na 013b.
- [x] **P-3** (bloqueante? não) **Quem vê o quê:** administrador, diretor e administrativo podem "mostrar" CPF e CNH; tráfego vê a lista e a ficha, mas não pode "mostrar"; manutenção não vê motoristas (PROMPT-DESIGN §3). De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** "Por enquanto pode mostrar CNH e CPF para todos." Todos os perfis que veem motoristas (administrador, diretor, administrativo e tráfego) podem "Mostrar", e cada "Mostrar" continua registrado (RN-8, RN-11 e CA-18). O "por enquanto" deixa a regra sujeita a revisão. **Decisão (08/10/2026, delegada pela Isabela ao dev):** manutenção continua sem acesso a Motoristas, confirmado em 08/10/2026 (PROMPT-DESIGN §3; RN-11 e CA-2).
- [x] **P-4** (bloqueante? não) Na 011, proponho tratar como sensível o **laudo e o resultado** do exame toxicológico (mascarados e com leitura registrada), mas deixar a **validade** visível para quem vê o motorista, porque a Escala e os Alertas mostram "exame toxicológico vencido" (RN-27). De acordo? — quem responde: Isabela **Resposta da Isabela (08/10/2026):** "Pode ser." A RN-27 vale como está.
- [x] **P-5** (bloqueante? não) "Algum motorista de vocês tem carteira de categoria diferente de D ou E? E vocês usam o número de registro da carteira (o de 11 números) para alguma coisa?" — quem responde: diretor do cliente-piloto _(08/10/2026: a Isabela vai levar a pergunta ao diretor.)_ **Decisão (08/10/2026, delegada pela Isabela ao dev):** provisória, a confirmar na conversa com o diretor. A categoria aceita só D ou E, e o número da CNH tem 11 dígitos (RN-1; 013b, RN-14).

## Notas do analista
- **Por que dividir a linha 013:** o HANDOFF §12 estimava a 013 em P (até 1 dia), antes de três decisões que a fizeram crescer: o "mostrar" com registro (que a 003 deixou para cá), o padrão completo da 006 (ficha, painel, modal, histórico) e a resposta da Isabela à P-2 da 006. Somadas, passam de 3 dias. A divisão segue a sugestão da Isabela: 013a (esta) e 013b (cadastro e histórico na tela).
- **Tamanho estimado:** M (2,5 a 3 dias): módulo `motoristas`, migração com RLS, seed por script, lista reaproveitando as peças da 005, ficha só leitura e o mecanismo de leitura sensível no módulo de auditoria. Se apertar, cortes nesta ordem:
  1. o clique no contador aplicando filtro (parte do CA-7);
  2. "Voltar" mantendo os filtros (parte do CA-10);
  3. a ordenação por CNH (parte do CA-8).

  O "mostrar" com registro **não** é cortável: é o motivo de a demanda existir agora.
- **Ordem com a 006:** o dev reaproveita a ficha e o padrão de estados da 006. Se a 006 ainda não estiver mergeada quando a 013a começar, a ficha segue o padrão descrito na 006 e é alinhada aos componentes dela no merge. Isso não muda nenhuma regra.
- **Ordem com a 011:** os documentos do motorista (CNH, curso, toxicológico) precisam do motorista cadastrado. Por isso a 013a deve vir **antes** da parte de motoristas da 011. A Isabela decidiu em 08/10/2026: "Suba na fila." A 013 (013a e 013b) passa a vir logo depois da 007, antes da 008 (HANDOFF §12, "Ordem sugerida").
- **CPF com dígito verificador:** a validação de CPF na 013b confere os dígitos verificadores, então o seed precisa de CPFs válidos. O cálculo é o padrão do CPF. Os 3 primeiros dígitos vêm do id, e não de sorteio, para o seed ser determinístico e não depender de nova semente do gerador da massa.
- **CNH sem dígito verificador:** o número de registro da CNH tem dígitos verificadores, mas a massa fixa os 4 últimos dígitos, e acertar os verificadores exigiria mudar a massa. Como a validação desta fase é só "11 dígitos" (013b), o seed não precisa deles. Se a validação ganhar o verificador no futuro, o gerador busca os 7 primeiros dígitos que fecham a conta.
- **Testes de outras demandas que mudam:** 004 (`casca.spec`: "Motoristas" deixa de ser indisponível e some para manutenção) e 005 (CA-1: "Motoristas e Clientes e linhas continuam indisponíveis" passa a valer só para "Clientes e linhas").
- **Admin do sistema (007):** quando a 007 estiver mergeada, a equipe Movia entra com o perfil `administrador` e segue a RN-11 sem mudança. As leituras feitas por ela guardam a indicação "admin do sistema" (007, RN-12).
- **Ligação:**
  - 013b: cadastro, situação (ativo/desativado) e histórico de alterações na ficha. As leituras desta demanda não aparecem nele (013b, P-2);
  - tela de "Acessos" (futura, sem número, HANDOFF §12): mostra as leituras desta demanda, só para o diretor e o admin;
  - 011: documentos do motorista, estado derivado (RN-26), toxicológico sensível (RN-27) e "mostrar" de RENAVAM e chassi com o mesmo mecanismo;
  - 015: situação da escala (RN-28), prévia de WhatsApp com o telefone;
  - 019: o contador "Motoristas" da Home.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Base:** `origin/main`, já com a 005 e a 006 (PR #7). Começou sobre a branch da 005 e foi rebaseada quando a 006 entrou.
- **Banco:** migração `V9__motorista.sql`. Começou como V7, mas a V8 da 007 entrou antes na `main`, e a migração foi renumerada para a próxima livre, para nenhum banco precisar de `outOfOrder`:
  - tabela `movia.motorista` com `empresa_id`, RLS forçado, política por `empresa_atual()` e unicidade de CPF e de CNH por empresa (os índices únicos começam por `empresa_id`);
  - CPF, telefone e CNH só com dígitos, conferidos por `CHECK`;
  - a operação `leitura` entra no `CHECK` do histórico, que é recriado com a lista completa (inclui a `reativacao` da 006).
- **Backend:**
  - módulo novo `br.com.movia.motoristas`: entidade `Motorista` (`@Auditavel`, CPF e CNH com `@Sensivel`), serviço e controller `/api/motoristas`;
  - lista sem CPF nem CNH; ficha com as máscaras feitas no servidor; `POST /api/motoristas/{id}/mostrar/{cpf|cnh}` com `Cache-Control: no-store`;
  - permissões com `@PreAuthorize` (o `@EnableMethodSecurity` já veio com a 006);
  - no módulo `auditoria`, a API pública `LeiturasSensiveis` (registro de leitura na transação de quem lê, falha fechada) e a operação `LEITURA`. Decisão registrada na ADR-020.
- **Seed:** `scripts/gerar_seed_motoristas.py` gera `R__motoristas_ficticios.sql` a partir da massa, de forma determinística, sem mudar o JSON.
- **Frontend:**
  - `app/motoristas/`: lista (reaproveita as peças da lista de ônibus e os estilos dela), ficha com "Mostrar"/"Ocultar" e o estado da lista guardado num serviço, para o "Voltar";
  - rotas `cadastros/motoristas` e `cadastros/motoristas/:id`, postas antes da rota de ônibus para não conflitar com a rota da ficha da 006;
  - item do menu liberado para administrador, diretor, administrativo e tráfego;
  - o quadro de estado usa os tokens de situação da ficha do ônibus (`--mv-situacao-frota-*`); nenhum token novo.
- **Riscos:**
  - a 007 (admin do sistema) muda o autor do histórico (`autorAdminDoSistema`) e usa a V8. Quem entrar depois ajusta;
  - os estilos da ficha repetem parte dos da ficha do ônibus (débito abaixo).

## Notas do dev
Branch: `demanda/013a-motoristas-lista-ficha-e-dados-sensiveis`.

**Como testar manualmente**
1. `docker compose up -d postgres` e o backend no perfil `local` (o seed carrega os 31 motoristas da IML).
2. Entre como `diretor.lessa@exemplo.com.br` e abra Cadastros › Motoristas: 31 motoristas, 23 com CNH D, 8 com CNH E.
3. Busque "1009" e abra Rogério Campos: CPF `***.339.907-**`, CNH `*******4535`. "Mostrar" revela `009.339.907-31`.
4. Entre como `julio.ramos@exemplo.com.br` (tráfego): ele também vê e usa o "Mostrar" (resposta da Isabela à P-3). Como `edson.pires@exemplo.com.br` (manutenção), o item some do menu, e o link direto mostra "sem permissão".
5. As leituras ficam em `movia.historico`, com `operacao = 'leitura'` e o campo marcado como sensível, sem valor. Elas não aparecem na ficha (013b, P-2) e ficam para a futura tela de "Acessos".

**CAs e testes**

| CA | Teste |
|---|---|
| CA-1 | e2e `013a CA-1, CA-4 e CA-5`; `casca.spec` CA-4 (Motoristas com link) |
| CA-2 | `MotoristasApiTest.ca2_…`; `lista-de-motoristas.spec` e `ficha-do-motorista.spec` CA-2; `casca.spec` "013a CA-2/RN-11"; e2e `013a CA-2` |
| CA-3 | verificação manual em 1440×900: lista e ficha conferidas no navegador contra a lista e a ficha do ônibus (Poppins, contadores, busca, chip, tabela, paginação, caminho, quadro e grade de dados) |
| CA-4 | `lista-de-motoristas.spec` CA-4; e2e |
| CA-5 | `MotoristasApiTest.ca5_…` (resposta sem CPF nem CNH); `lista-de-motoristas.spec` CA-5; e2e |
| CA-6 a CA-9 | `lista-de-motoristas.spec` CA-6, CA-7, CA-8 (+ RN-17, admissão vazia no fim) e CA-9 |
| CA-10 | `lista-de-motoristas.spec` CA-10; e2e `013a CA-10, CA-13 e CA-16` |
| CA-11 | `lista-de-motoristas.spec` CA-11; e2e `013a CA-11 e CA-14` |
| CA-12 | `lista-de-motoristas.spec` CA-12 |
| CA-13 | `MotoristasApiTest.ca13_…`; `ficha-do-motorista.spec` CA-13; e2e |
| CA-14 | `MotoristasApiTest.ca14_…`; `ficha-do-motorista.spec` CA-14; e2e |
| CA-15 | `ficha-do-motorista.spec` CA-15 |
| CA-16 | `MotoristasApiTest.ca16_…` (autor, campo, sem valor, uma entrada por "Mostrar"); `ficha-do-motorista.spec` CA-16; e2e |
| CA-17 | `MotoristasApiTest.ca17_…`; `ficha-do-motorista.spec` CA-17; e2e |
| CA-18 | `MotoristasApiTest.ca18_…` (tráfego mostra, e a leitura fica registrada com ele como autor); `ficha-do-motorista.spec` CA-18; e2e `013a CA-18` |
| CA-19 | `MotoristasApiTest.ca19_…` (falha real: o papel da aplicação perde o `INSERT` no histórico; o valor não sai); `ficha-do-motorista.spec` CA-19 |
| CA-20 | `MotoristasApiTest.ca20_…` (`no-store`, log capturado e histórico sem os valores) e `rn10_…` (criação com CPF e CNH sem valor) |
| CA-21 | `MotoristasApiTest.ca21_…` (API, repositório e query nativa) |
| CA-22 | `CatalogoRlsTest` (tabela `motorista` na lista) e `MotoristasApiTest.ca22_…` |
| CA-23 | `SeedLocalTest` (os 31 da massa, CPF com verificador, máscaras iguais às da massa, sem repetição, sem colunas da RN-2). A geração repetida foi conferida rodando o script duas vezes (mesmo MD5) |
| CA-24 | ADR-020 em `docs/decisoes.md` |

**Decisões**
- Com a resposta à P-3, o "mostrar" vale para todos que veem motoristas: a rota de "mostrar" usa a mesma permissão da lista e da ficha, e a tela mostra o botão sempre que mostra a ficha.
- O "mostrar" é `POST /api/motoristas/{id}/mostrar/{cpf|cnh}`, e não `GET`, porque grava a leitura. O 403 vem antes de qualquer consulta, e o 404 vem antes do registro.
- O registro de leitura usa a própria tabela `historico`, com a operação `leitura` e o campo como `{"campo": "cpf", "sensivel": true}`. Assim a 013b mostra as leituras com a mesma consulta das alterações (ADR-020).
- No CA-19, a falha devolve o erro 500 padrão do Spring, sem corpo detalhado e sem o valor.
- O telefone fica só com os dígitos no banco e na API, e a tela formata.
- A lista reaproveita `lista-de-onibus.scss` (`styleUrls`) para não duplicar o padrão de listas.

**Débitos**
- Extrair os estilos comuns de lista e ficha para `compartilhado/` (hoje a lista de motoristas aponta para o SCSS da lista de ônibus, e a ficha repete parte do da ficha do ônibus).
- A hora dos registros de leitura vem do relógio do servidor. Os testes conferem que ela é recente, e não "08/10/2026 10:20".
- Estimativa da linha 013 no HANDOFF §12 (P) ficou desatualizada; não mexi na tabela, como pedido.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Aprovada com ressalvas** em 08/10/2026, sobre a `main` (`cd677c1`): os 24 CAs passaram (o CA-3 sem comparação lado a lado com o editor de design). Ficam 2 defeitos baixos: id malformado na ficha mostra "erro de conexão" e a API responde 400 em inglês (D-1); busca e filtros da lista passam para o próximo usuário na mesma aba (D-2). Relatório: [`docs/qa/013a-motoristas-lista-ficha-e-dados-sensiveis.md`](../qa/013a-motoristas-lista-ficha-e-dados-sensiveis.md).
