---
id: 012
titulo: Importar a planilha da frota, com os ônibus e as validades dos documentos, sem digitar um por um
status: concluida
prioridade: MVP
depende_de: [006, 011a, 011c]
telas: ["Cadastros-Onibus.dc.html (cabeçalho: botão Importar planilha; modal Importar planilha, prompts-design.md §C.3 e §C.8)", "PROMPT-DESIGN B4 (referência de interação: arrastar o arquivo → prévia → mapear colunas → mostrar o que entra)"]
perfis: [administrador]
criada_em: 2026-10-10
---

# 012 — Importar a planilha da frota, com os ônibus e as validades dos documentos, sem digitar um por um

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O maior risco do produto é nascer vazio: "sem importar a planilha e sem um 'avisar problema' rápido, o sistema nasce vazio" (HANDOFF §11, "Quem coloca o dado"). "Importar planilha" é item do **núcleo** do MVP: "carga inicial sem digitar tudo (resposta a 'quem coloca isso no sistema?')" (HANDOFF §7). O diretor trabalha hoje "com planilha, papel e WhatsApp" (PROMPT-DESIGN §1), e o concorrente real é "planilha + WhatsApp" (docs/contexto.md, "Riscos"): se cadastrar a frota exigir digitar ônibus por ônibus no painel da 006 e cada validade na aba da 011a, a primeira impressão é de trabalho a mais.

Hoje o admin da empresa só cadastra um ônibus por vez, pelo painel "Novo ônibus" (006, com o passo Documentos da 011c). Não sabemos ainda como é a planilha da Irmãos Lessa: ela foi pedida ao diretor e não chegou (docs/contexto.md, "Material pedido"; HANDOFF §10). Por isso a importação **não pressupõe um modelo de planilha**: o usuário liga as colunas dele aos campos do sistema.

**Tela de referência.** O design do sistema (`Cadastros-Onibus.dc.html`, prompts-design.md §C) tem:
- no cabeçalho da lista de ônibus, o botão **"Importar planilha"** (secundário), ao lado de "Novo ônibus" (§C.3);
- o modal: "arrastar um arquivo Excel → prévia das colunas encontradas (Prefixo, Placa, Modelo, Ano, Lugares, Vencimento CRLV) ligadas aos campos do sistema → resumo '3 ônibus novos · 15 já cadastrados (sem mudança) · 2 sem data de documento — completar depois' → 'Importar'", com a mensagem "Você não precisa digitar tudo: o sistema lê a planilha que você já usa." (§C.8).

A importação de passageiros do B4 (PROMPT-DESIGN §9 e §11) é a referência da interação: arrastar o Excel → prévia → mapear colunas → mostrar o que entra e o que ficou de fora. A massa `importacao_exemplo` de `dados-ficticios.json` é dessa importação de passageiros (linha 401, turno ADM). Ela não tem ônibus e só serve de referência para o tom do resumo ("3 novos, 2 saíram, 4 mudaram de ponto, 1 com ponto não reconhecido"). A planilha de teste desta demanda é gerada pelo próprio teste (ver "Dados de teste").

**O que já existe e é reaproveitado:**
- validações, normalização e mensagens do cadastro do ônibus (006, RN-17 a RN-21) e de RENAVAM e chassi (011c, RN-2);
- catálogo de tipos de documento por empresa, situação calculada e "Informar" a validade (011a, RN-3, RN-8, RN-10 e RN-20);
- gravação do cadastro com os documentos numa transação só e o histórico do cadastro com as entradas dos documentos logo acima (011c, RN-11 e RN-14).

## Objetivo
O admin da empresa envia a planilha da frota (Excel ou CSV), liga as colunas dela aos campos do sistema, confere linha a linha o que vai entrar, o que já existe e o que tem erro, e cadastra de uma vez os ônibus novos com as validades dos documentos. A importação fica registrada: quem, quando, qual arquivo e o resultado.

## Histórias
- Como admin da empresa, quero enviar a planilha da frota que eu já uso, para não digitar 18 ônibus um por um.
- Como admin da empresa, quero dizer qual coluna da minha planilha é a placa, qual é o ano e qual é o vencimento do CRLV, porque a minha planilha não tem os nomes que o sistema espera.
- Como admin da empresa, quero ver antes de importar o que vai entrar, o que já está cadastrado e o que está errado em cada linha, para corrigir a planilha e não sujar o cadastro.
- Como admin da empresa, quero corrigir as linhas com erro e enviar a mesma planilha de novo, sem duplicar o que já entrou.
- Como diretor, quero saber quem importou a frota e quando, para confiar de onde vieram os dados.

## Regras de negócio

**Entrada e permissão**
- **RN-1** **Onde fica:** o botão **"Importar planilha"** (secundário, à esquerda de "Novo ônibus") no cabeçalho da lista de ônibus. O estado "Nenhum ônibus cadastrado ainda." (005 e 006, RN-5) também ganha o botão, porque a carga inicial é o caso principal. _(fonte: design §C.3; botão no estado vazio: [HIPÓTESE])_
- **RN-2** **Quem pode:** só o perfil `administrador` da sessão, como cadastrar ônibus (006, RN-24, resposta da Isabela à P-2 de lá). O admin do sistema (007) herda sem mudança.
  - Para diretor, administrativo, tráfego e manutenção, o botão **não aparece**, e todas as rotas da importação (ler a planilha, conferir, importar e consultar as importações) respondem 403 em `ProblemDetail` pt-BR.
  - `motorista` e `cliente`: 403, como em toda a frota (005, RN-5).

  _(fonte: 006, RN-24; PROMPT-DESIGN §12 "o que um perfil não pode fazer não aparece")_

**Passos do modal**
- **RN-3** **Modal "Importar planilha"** (CDK, foco preso, Esc equivale a "Cancelar"), com a barra de passos **"1. Arquivo" · "2. Colunas" · "3. Conferir"**. "Voltar" volta ao passo anterior sem perder nada. Fechar o modal antes de importar não grava nada. _(fonte: design §C.8 e B4; barra de passos no padrão do painel da 011c, RN-7)_

**Passo 1. Arquivo**
- **RN-4** **Conteúdo do passo:**
  - o texto do design: "Você não precisa digitar tudo: o sistema lê a planilha que você já usa.";
  - a área tracejada "Arraste a planilha aqui, ou escolha um arquivo" ("escolha um arquivo" é um botão acessível pelo teclado), com a dica "Excel (.xlsx) ou CSV, até 5 MB e 500 linhas.";
  - a seção **"Últimas importações"** (RN-21).

  Escolhido o arquivo, a tela mostra "Lendo a planilha…" e, se a leitura der certo, vai sozinha para o passo 2. _(fonte: design §C.8; textos da área: 011a, RN-19, adaptados; [HIPÓTESE])_
- **RN-5** **Arquivos aceitos:**
  - **.xlsx** (Excel 2007 em diante) e **.csv**, conferidos pelo **conteúdo**, e não só pela extensão;
  - CSV com separador `;` ou `,` (detectado pelo cabeçalho), em UTF-8 (com ou sem BOM) ou Windows-1252, que é o que o Excel em português salva;
  - no .xlsx com mais de uma aba, aparece o seletor **"Aba da planilha"**, com a primeira aba com dados já escolhida; trocar a aba refaz a leitura;
  - as células com fórmula valem pelo **valor calculado** guardado no arquivo;
  - até **5 MB** e **500 linhas** de dados.

  | Caso | Mensagem (na área do arquivo) |
  |---|---|
  | Formato não aceito (inclusive .xls antigo e .ods) | "Envie uma planilha do Excel (.xlsx) ou um arquivo CSV. Se a sua é .xls, abra no Excel e use “Salvar como” › Pasta de Trabalho do Excel (.xlsx)." |
  | Acima de 5 MB | "A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV." |
  | Acima de 500 linhas | "A planilha tem mais de 500 linhas. Divida em partes menores e importe uma de cada vez." |
  | Arquivo corrompido, protegido por senha ou que não abre | "Não foi possível ler a planilha. Abra no Excel, salve de novo como .xlsx ou CSV e tente outra vez." |
  | Sem nenhuma linha de dados (vazia ou só o cabeçalho) | "A planilha não tem nenhuma linha de ônibus." |

  A tela confere a extensão e o tamanho antes de enviar, e a API confere tudo de novo. Um arquivo feito para travar a leitura (por exemplo, um .xlsx que descompactado fica gigante) é recusado com a mensagem de arquivo que não abre, sem derrubar o sistema para os outros usuários. _(fonte: formatos e limites: decisão da coordenação, P-3 e P-4; Windows-1252: [HIPÓTESE], é o padrão do "CSV (separado por vírgulas)" do Excel no Brasil; textos: [HIPÓTESE])_
- **RN-6** **Cabeçalho e linhas:** a **primeira linha não vazia** da aba é o cabeçalho. Coluna sem título aparece como "Coluna F" (a letra do Excel; no CSV, "Coluna 6"). Linhas totalmente vazias são ignoradas e não contam em nada. O número de cada linha é o **número da linha na planilha** (o que o usuário vê no Excel), para ele achar a linha e corrigir. _(fonte: [HIPÓTESE])_
- **RN-7** **O arquivo não fica guardado.** Ele só é usado para ler, conferir e importar, e é descartado depois da importação ou se o modal for fechado; nada dele vai para o storage dos documentos (011a). O que fica é o **registro da importação** (RN-20). _(fonte: decisão da coordenação, P-5: a planilha pode ter dados que não são da frota, como nomes de motoristas, e guardar sem necessidade contraria a minimização da LGPD)_

**Passo 2. Colunas**
- **RN-8** **Campos do sistema** que podem receber uma coluna, nesta ordem:

  | Grupo | Campo | Obrigatório |
  |---|---|---|
  | Ônibus | Prefixo, Placa, Modelo, Ano, Lugares | sim |
  | Ônibus | Tipo, Carroceria, Km atual, Ar-condicionado, Acessibilidade (elevador) | não |
  | Do CRLV | RENAVAM, Chassi | não |
  | Documentos | **"Validade: <tipo>"**, um por tipo **ativo** de dono veículo da empresa, na ordem do catálogo (na IML: CRLV, Seguro APP/RC, Licença de fretamento, Aferição do cronotacógrafo) | não |

  Os documentos vêm do **catálogo da empresa** (011a, RN-3), e não de uma lista fixa: outra empresa vê os tipos dela. Arquivo de documento não se importa. _(fonte: design §C.8 (Prefixo, Placa, Modelo, Ano, Lugares, Vencimento CRLV); campos: 006, RN-16, e 011c, RN-1 e RN-8)_
- **RN-9** **Tabela de ligação:** uma linha por **coluna da planilha**, com o título da coluna, os **3 primeiros valores** dela como exemplo e o seletor **"Campo do sistema"**, que começa com a sugestão (RN-10) ou com **"Não importar"**.
  - Cada campo do sistema só pode ser escolhido para **uma** coluna: ao escolher um campo já usado, a coluna anterior volta para "Não importar", com o aviso "Placa estava na coluna “Placa antiga” e passou para esta.".
  - **Campos obrigatórios** sem coluna: o botão "Continuar" fica desabilitado, e aparece "Escolha a coluna de: Modelo e Lugares.".

  _(fonte: design §C.8 "prévia das colunas encontradas ligadas aos campos do sistema"; B4 "mapear colunas"; textos: [HIPÓTESE])_
- **RN-10** **Sugestão automática:** o sistema sugere o campo quando o título da coluna, **sem diferenciar maiúsculas, acentos e espaços nas pontas**, é:

  | Campo | Títulos reconhecidos |
  |---|---|
  | Prefixo | prefixo, nº do carro, número do carro, carro |
  | Placa | placa |
  | Tipo | tipo |
  | Modelo | modelo |
  | Carroceria | carroceria |
  | Ano | ano, ano de fabricação, ano fab |
  | Lugares | lugares, capacidade, assentos |
  | Km atual | km, km atual, quilometragem, hodômetro |
  | Ar-condicionado | ar, ar-condicionado, ar condicionado |
  | Acessibilidade | acessibilidade, elevador |
  | RENAVAM | renavam |
  | Chassi | chassi, nº do chassi |
  | Validade: <tipo> | o nome do tipo, ou "vencimento", "validade" ou "venc." seguido do nome do tipo (ex.: "Vencimento CRLV", "Validade Aferição do cronotacógrafo") |

  Sugestão é só sugestão: o usuário pode trocar qualquer uma. Se dois títulos sugerem o mesmo campo, só o primeiro (da esquerda para a direita) recebe a sugestão. _(fonte: design §C.8; lista de títulos: [HIPÓTESE], a revisar quando a planilha do diretor chegar, P-7)_
- **RN-11** **Valor para as linhas sem a coluna.** Para os campos opcionais com valor padrão no painel da 006 (RN-16), quando nenhuma coluna está ligada a eles ou a célula está vazia, vale o valor escolhido aqui, num bloco **"Para as linhas sem essa informação"**:
  - Tipo: Ônibus · Micro · Van (padrão **Ônibus**);
  - Ar-condicionado: Com · Sem (padrão **Com**);
  - Acessibilidade: Com · Sem (padrão **Sem**).

  Os demais opcionais sem coluna ficam vazios: Carroceria "—", Km atual "não informado", RENAVAM e Chassi sem valor e os documentos **"sem data"** (011a, RN-8). _(fonte: 006, RN-16, valores iniciais do novo; [HIPÓTESE])_

**Passo 3. Conferir**
- **RN-12** **Como cada valor é lido** (as regras de validade são as do cadastro, RN-14):

  | Campo | Aceita |
  |---|---|
  | Prefixo | texto ou número da célula (`1009` ou `1009,0` viram "1009"); normalizado como na 006 (RN-17) |
  | Placa | com ou sem hífen e espaço, em maiúsculas ou minúsculas (006, RN-18) |
  | Tipo | ônibus, onibus, micro, micro-ônibus, microônibus, van, sem diferenciar maiúsculas e acentos |
  | Ano, Lugares | número inteiro |
  | Km atual | número inteiro, com ou sem ponto de milhar (`778.310` ou `778310`) |
  | Ar-condicionado, Acessibilidade | sim, s, com, x → **com**; não, nao, n, sem → **sem** |
  | RENAVAM | com ou sem pontuação, com 9, 10 ou 11 dígitos, inclusive quando o Excel tirou os zeros à esquerda (011c, RN-2) |
  | Chassi | 011c, RN-2 |
  | Validade | célula de data do Excel, ou texto `dd/mm/aaaa`, `dd/mm/aa` (lido como 20aa) ou `aaaa-mm-dd` |

  _(fonte: 006, RN-17 a RN-19; 011c, RN-2; formatos de data aceitos: [HIPÓTESE], o Excel em português mostra `dd/mm/aaaa` e muita planilha usa o ano com 2 dígitos)_
- **RN-13** **Situação de cada linha**, conferida pela API contra a frota atual da empresa:

  | Situação | Quando | O que acontece ao importar |
  |---|---|---|
  | **Novo** | o prefixo não existe na empresa e a linha não tem erro | o ônibus é cadastrado, com as validades informadas |
  | **Já cadastrado** | o prefixo já existe na empresa, na frota ou desativado | **nada muda** nesse ônibus (RN-16) |
  | **Com erro** | algum valor não passa nas regras (RN-14) ou a linha conflita com outra (RN-15) | a linha fica de fora |

  _(fonte: design §C.8 "3 ônibus novos · 15 já cadastrados (sem mudança)"; chave pelo prefixo: 006, RN-17, o prefixo não muda depois de cadastrado)_
- **RN-14** **Erros por linha:** as regras e mensagens são as do cadastro, com o **nome do campo** na frente quando a mensagem não o diz:

  | Origem | Exemplos de mensagem na linha |
  |---|---|
  | 006, RN-20 | "Informe o prefixo", "Use letras, números ou hífen (até 10)", "Placa no formato ABC1D23", "Informe o modelo", "Ano entre 1995 e 2027", "Entre 8 e 60 lugares", "Km entre 0 e 9.999.999" |
  | 006, RN-20 (placa de outro ônibus) | "Essa placa já é do ônibus 1009.", "Essa placa já é do ônibus 1008 (desativado)." |
  | 011c, RN-2 | "RENAVAM inválido. Confira os números.", "O chassi tem 17 letras e números, sem I, O e Q.", "Este RENAVAM já é do ônibus 1009.", "Este chassi já é do ônibus 1008 (desativado)." |
  | Desta demanda | "Tipo: use Ônibus, Micro ou Van", "Ar-condicionado: use Sim ou Não", "Acessibilidade: use Sim ou Não", "Lugares: use um número inteiro", "CRLV: informe uma data válida (dd/mm/aaaa)", "CRLV: a validade pode ser no máximo 06/10/2036.", "CRLV: a validade precisa ser a partir de 01/01/2000." |

  Uma linha mostra **todos** os erros dela, separados por "; ". As validades seguem o "Informar" (011a, RN-20): de 01/01/2000 até hoje + 10 anos; data já passada é aceita (RN-17). **Nenhuma mensagem repete RENAVAM ou chassi** digitados (011c, RN-6). _(fonte: 006, RN-20 e RN-21; 011a, RN-20; 011c, RN-2 e RN-6; mensagens novas: [HIPÓTESE])_
- **RN-15** **Repetidos dentro da planilha:** duas ou mais linhas com o mesmo prefixo, a mesma placa, o mesmo RENAVAM ou o mesmo chassi ficam **todas** com erro, com a mensagem "Prefixo 1024 repetido na planilha (linhas 21 e 22)." (ou "Placa…", "RENAVAM repetido na planilha (linhas 8 e 12).", sem o número, "Chassi…"). O sistema não escolhe qual das duas vale. _(fonte: [HIPÓTESE], para não importar o ônibus errado em silêncio)_
- **RN-16** **Já cadastrado nunca é alterado pela importação.** A linha mostra:
  - sem diferença nos campos ligados: "Já cadastrado, sem mudança.";
  - com diferença: "Já cadastrado. A planilha tem outro valor em: Km atual (planilha 781.200; sistema 778.310). Nada muda: para corrigir, use “Editar” na ficha." As validades entram na comparação com o documento atual ("CRLV (planilha 10/03/2027; sistema 01/04/2027)"); RENAVAM e chassi entram só como "RENAVAM" ou "Chassi", sem os valores;
  - desativado: "Já cadastrado (desativado). Nada muda.".

  Só os campos **ligados a uma coluna** são comparados. _(fonte: design §C.8 "já cadastrados (sem mudança)"; não atualizar: decisão da coordenação, P-2)_
- **RN-17** **Resumo e lista do passo 3:**
  - no alto, os contadores no estilo dos chips da lista, cada um aplicando o filtro da lista abaixo: **"3 ônibus novos"**, **"15 já cadastrados"**, **"4 linhas com erro"** (vermelho quando há algum);
  - e, só sobre os novos, os avisos: **"3 com documento sem data — completar depois"** (algum tipo obrigatório sem validade, 011a, RN-10) e **"1 vai entrar parado por documento"** (algum obrigatório já vencido; laranja);
  - abaixo, a lista das linhas: **Linha** (nº na planilha) · **Prefixo** · **Placa** · **Situação** (chip com ícone e texto: "+ Novo", "= Já cadastrado", "× Com erro") · **O que acontece** (as mensagens das RN-14 a RN-16, ou, no novo, "Sem data: licença de fretamento e aferição do cronotacógrafo" e "Vai entrar parado: seguro APP/RC venceu em 01/10/2026."). As linhas com erro vêm primeiro; depois, os novos; depois, os já cadastrados, cada grupo pela ordem da planilha. Mais de 50 linhas: paginação de 50.

  _(fonte: design §C.8 (o resumo) e B4 (mostrar o que entra e o que ficou de fora); textos: [HIPÓTESE])_
- **RN-18** **Importar só as linhas novas e válidas.** O botão principal é **"Importar 3 ônibus"** (com o número de novos).
  - Com linhas com erro, abaixo do botão: "As 4 linhas com erro ficam de fora. Corrija a planilha e importe de novo quando quiser: o que já entrou vai aparecer como “já cadastrado”.";
  - sem nenhum novo, o botão fica desabilitado, com "Nenhum ônibus novo para importar." (e, se houver erros, "Corrija a planilha e envie de novo.").

  **Os novos entram todos juntos ou nenhum:** se qualquer gravação falhar (banco, storage, outra pessoa cadastrou o mesmo prefixo), **nada** é gravado. _(fonte: decisão da coordenação, P-1; tudo ou nada entre os novos: 011c, RN-11)_
- **RN-19** **Ao importar:**
  - a API **lê e confere tudo de novo** a partir do arquivo e das ligações; a tela nunca é a única barreira;
  - se o resultado mudou desde a conferência (ex.: outra pessoa cadastrou o 1020 nesse meio-tempo), **nada** é gravado, a API responde 409 e o modal mostra o passo 3 atualizado com "A frota mudou desde a conferência. Confira de novo antes de importar.";
  - enquanto espera, o botão mostra "Importando…", e um segundo clique não gera outra requisição;
  - sucesso: o modal fecha, a lista é atualizada e aparece o aviso "3 ônibus cadastrados pela planilha frota-lessa-exemplo.xlsx." (com erros: "… 4 linhas com erro ficaram de fora."), com "Ver importação", que reabre o modal no passo 1 com a importação aberta em "Últimas importações";
  - falha ou sem conexão: o modal continua no passo 3, com o arquivo e as ligações, e mostra "Não foi possível importar agora. Verifique sua conexão e tente de novo.". Nada foi gravado.

  _(fonte: 006, RN-21 e RN-22; 011c, RN-11; textos: [HIPÓTESE])_

**Registro e histórico**
- **RN-20** **Registro da importação** (tabela de negócio, com `empresa_id` e RLS, RN-25). Cada importação concluída guarda:
  - quem importou e quando;
  - o nome do arquivo (até 120 caracteres, sem caminho) e a aba lida;
  - o que foi importado ("ônibus");
  - os números: linhas lidas, ônibus cadastrados, já cadastrados e linhas com erro;
  - a lista dos ônibus cadastrados (pelo id);
  - as linhas com erro: o nº da linha, o prefixo e a placa como estavam na planilha e as mensagens (sem RENAVAM nem chassi).

  Leituras e conferências que não terminaram em importação **não** são registradas. O registro **nunca é alterado nem apagado** pela aplicação. _(fonte: pedido "histórico da importação"; ADR-010; o que guardar: [HIPÓTESE])_
- **RN-21** **"Últimas importações"** (passo 1 do modal): as **5 mais recentes** da empresa, da mais nova para a mais antiga, cada uma como "Marcela Bastos · 06/10/2026, 06:40 · frota-lessa-exemplo.xlsx" e, abaixo, "3 ônibus cadastrados · 15 já cadastrados · 4 linhas com erro". Clicar abre o detalhe: os prefixos cadastrados (cada um com link para a ficha) e as linhas com erro, com as mensagens. Sem nenhuma importação: "Nenhuma importação feita ainda.". Se a consulta falhar: "Não foi possível carregar as importações.", com "Tentar de novo", sem impedir a importação. _(fonte: [HIPÓTESE])_
- **RN-22** **Histórico de cada ônibus cadastrado** (006, RN-12 e RN-13; 011c, RN-14): a entrada de criação diz **"Cadastrou o ônibus pela importação da planilha frota-lessa-exemplo.xlsx"**, e as entradas dos documentos informados ("CRLV — validade informada: 10/03/2027") ficam logo acima dela, com o mesmo autor e horário. O autor é quem importou, da sessão. RENAVAM e chassi seguem como campos sensíveis (011c, RN-6). _(fonte: 006, RN-13; 011c, RN-14; texto: [HIPÓTESE])_

**Efeitos nas outras telas**
- **RN-23** Os ônibus importados são cadastros como os do painel: entram na lista, nos contadores, na ficha, na aba Documentos, no quadro de situação ("Parado (documento)" ou "Falta informar a validade de…", 011a, RN-11), na Home (cartão Frota e motoristas e alertas, ADR-027) e na Escala, **sem nenhuma regra própria da importação**. _(fonte: 011a, RN-9 e RN-30)_
- **RN-24** **Não há "Desfazer importação".** Um ônibus importado por engano é desativado na ficha (006, RN-25). _(fonte: decisão da coordenação, P-6; ADR-010)_

**Multiempresa**
- **RN-25** O registro da importação é **tabela de negócio**: `empresa_id`, RLS forçado, política por `empresa_atual()`, índice começando por `empresa_id`, no teste de catálogo e no teste A/B (001). As conferências de "já cadastrado", placa, RENAVAM e chassi olham **só a empresa da sessão**, e nenhuma mensagem menciona ônibus de outra empresa. _(fonte: docs/regras.md "Multiempresa sempre"; ADR-015; 006, RN-21)_
- **RN-26** **Migração:** a próxima livre na `main` no momento do PR (a maior hoje é a V39). Uma ADR nova (próximo número livre) registra: formatos e limites, arquivo não guardado, gravação só dos novos e válidos em bloco, já cadastrado não muda, e o que o registro guarda. _(fonte: brief da onda 5)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML) com os 18 veículos (005), os 72 documentos (011a) e RENAVAM e chassi (011c). "A admin" é `marcela.bastos@exemplo.com.br` (administrador), com o autor "Marcela Bastos". "A planilha de exemplo" é `frota-lessa-exemplo.xlsx`, descrita em "Dados de teste".

**Entrada e leitura**
- **CA-1** (botão e permissão) Dado a admin na lista de ônibus, Quando a lista abre, Então o cabeçalho tem "Importar planilha" (secundário) à esquerda de "Novo ônibus". Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` e `edson.pires@exemplo.com.br`, Quando abrem a lista, Então o botão não aparece, e as rotas de ler, conferir, importar e consultar importações respondem 403 em `ProblemDetail` pt-BR para os quatro. Dado `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Então as mesmas rotas respondem 403.
- **CA-2** (estado vazio) Dado uma empresa sem ônibus, criada no teste, Quando um `administrador` abre a lista, Então "Nenhum ônibus cadastrado ainda." mostra "Importar planilha" e "Novo ônibus". Quando um `diretor` abre a mesma lista, Então não vê nenhum dos dois. _(teste de componente, ou empresa e usuários criados no teste)_
- **CA-3** (passo 1) Dado a admin, Quando clica em "Importar planilha", Então o modal abre no passo "1. Arquivo", com a barra "1. Arquivo · 2. Colunas · 3. Conferir", o texto "Você não precisa digitar tudo: o sistema lê a planilha que você já usa.", a área de arrastar com "Excel (.xlsx) ou CSV, até 5 MB e 500 linhas." e "Nenhuma importação feita ainda." em "Últimas importações". Quando escolhe a planilha de exemplo, Então aparece "Lendo a planilha…", e o modal vai para o passo 2.
- **CA-4** (arquivos recusados) Dado o passo 1, Quando a admin escolhe cada arquivo, Então vê a mensagem da RN-5, continua no passo 1, e nada é gravado:

  | Arquivo | Mensagem |
  |---|---|
  | `frota.xls` (Excel antigo) e `frota.pdf` | formato não aceito |
  | `texto.xlsx` (texto renomeado) | formato não aceito |
  | planilha de 6 MB | "A planilha passa de 5 MB…" |
  | planilha com 501 linhas de dados | "A planilha tem mais de 500 linhas…" |
  | `.xlsx` corrompido | "Não foi possível ler a planilha…" |
  | `.xlsx` só com o cabeçalho | "A planilha não tem nenhuma linha de ônibus." |

  Dado uma chamada direta à API com os mesmos arquivos, Então cada uma recebe 422 com a mesma mensagem. Dado um `.xlsx` de 1 MB que descompactado passa de 1 GB, Então a API recusa com a mensagem de arquivo que não abre, sem esgotar a memória, e uma chamada à lista de ônibus feita ao mesmo tempo responde normalmente. _(teste de integração)_
- **CA-5** (CSV e abas) Dado `frota-lessa-exemplo.csv` (o mesmo conteúdo da planilha de exemplo, separado por `;`, salvo em Windows-1252, com "Ônibus" e "Aferição" acentuados), Quando a admin o envia, Então os passos 2 e 3 mostram exatamente o que mostram com o .xlsx, com os acentos certos. Dado o mesmo conteúdo em UTF-8, separado por `,`, Então o resultado é o mesmo. Dado um .xlsx com a aba "Instruções" (só texto) antes da aba "Frota", Quando é lido, Então aparece o seletor "Aba da planilha" com "Frota" já escolhida; trocar para "Instruções" refaz a leitura e mostra "A planilha não tem nenhuma linha de ônibus.".

**Colunas**
- **CA-6** (sugestão e ligação manual) Dado a planilha de exemplo no passo 2, Quando o passo abre, Então a tabela tem as 10 colunas da planilha, cada uma com o título e os 3 primeiros valores, e as sugestões:

  | Coluna | Sugestão |
  |---|---|
  | Prefixo, Placa, Tipo, Modelo, Ano, Lugares | o campo de mesmo nome |
  | Km | Km atual |
  | Vencimento CRLV | Validade: CRLV |
  | Seguro | Não importar |
  | Observação | Não importar |

  Quando a admin escolhe "Validade: Seguro APP/RC" para a coluna "Seguro", Então a ligação aparece. O bloco "Para as linhas sem essa informação" mostra Tipo Ônibus, Ar-condicionado Com e Acessibilidade Sem.
- **CA-7** (obrigatórios e campo único) Dado o passo 2 da planilha de exemplo, Quando a admin troca "Modelo" e "Lugares" para "Não importar", Então "Continuar" fica desabilitado e aparece "Escolha a coluna de: Modelo e Lugares.". Quando escolhe "Placa" para a coluna "Observação", Então a coluna "Placa" volta para "Não importar", e aparece "Placa estava na coluna “Placa” e passou para esta.".
- **CA-8** (catálogo da empresa) Dado a empresa B, criada no teste, com o catálogo de veículo **sem** "Aferição do cronotacógrafo" (inativo) e com o tipo "Vistoria do cliente", Quando um `administrador` de B chega ao passo 2, Então os campos de documento são "Validade: CRLV", "Validade: Seguro APP/RC", "Validade: Licença de fretamento" e "Validade: Vistoria do cliente", sem aferição.

**Conferir**
- **CA-9** (resumo) Dado a planilha de exemplo com as ligações do CA-6 (inclusive o seguro), Quando a admin clica em "Continuar", Então o passo 3 mostra "3 ônibus novos", "15 já cadastrados", "4 linhas com erro" (vermelho), "3 com documento sem data — completar depois" e "1 vai entrar parado por documento", e o botão "Importar 3 ônibus" com "As 4 linhas com erro ficam de fora. Corrija a planilha e importe de novo quando quiser: o que já entrou vai aparecer como “já cadastrado”.". A lista mostra primeiro as linhas 20, 21, 22 e 24 (com erro), depois 17, 18 e 19 (novos) e depois 2 a 16 (já cadastrados). Clicar em "4 linhas com erro" deixa só as 4 na lista.
- **CA-10** (erros por linha) Dado o CA-9, Então a coluna "O que acontece" mostra:

  | Linha | Prefixo | Mensagem |
  |---|---|---|
  | 20 | 1022 | "Placa no formato ABC1D23; Ano entre 1995 e 2027" |
  | 21 | 1024 | "Prefixo 1024 repetido na planilha (linhas 21 e 22)." |
  | 22 | 1024 | "Prefixo 1024 repetido na planilha (linhas 21 e 22)." |
  | 24 | 1025 | "Essa placa já é do ônibus 1009." |

  A linha 23 (vazia) não aparece e não conta.
- **CA-11** (novos e avisos) Dado o CA-9, Então:
  - linha 17, 1019, "RTA4C21": "+ Novo", com "Sem data: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo";
  - linha 18, 1020, "RTB5F12": "+ Novo", com "Sem data: licença de fretamento e aferição do cronotacógrafo";
  - linha 19, 1021, "RTC7H88" (escrita `rtc-7h88` na planilha): "+ Novo", com "Sem data: CRLV, licença de fretamento e aferição do cronotacógrafo" e "Vai entrar parado: seguro APP/RC venceu em 01/10/2026.".
- **CA-12** (já cadastrados) Dado o CA-9, Então as linhas 2 a 16 (1001 a 1015) mostram "= Já cadastrado", 14 com "Já cadastrado, sem mudança." e a do 1009 (linha 10) com "Já cadastrado. A planilha tem outro valor em: Km atual (planilha 781.200; sistema 778.310). Nada muda: para corrigir, use “Editar” na ficha.". Dado o 1008 desativado como "Vendido" antes da leitura (006), Então a linha 9 mostra "Já cadastrado (desativado). Nada muda.".
- **CA-13** (valores aceitos) Dado uma planilha criada no teste com uma linha nova por caso, Quando é conferida, Então são lidos sem erro: prefixo como número `1030` (célula numérica), placa `rtd-1a23`, tipo `micro-ônibus`, `MICRO` e `van`, km `12.430` e `12430`, ar-condicionado `S`, `x` e `não`, RENAVAM `123456789` (9 dígitos, completado para `00123456789`), validade como célula de data, `10/03/2027`, `10/03/27` e `2027-03-10`. E dão erro, com as mensagens da RN-14: tipo `caminhão`, ar-condicionado `talvez`, lugares `46,5`, validade `31/02/2027`, validade `07/10/2036`, validade `31/12/1999`, RENAVAM `00123456780` e chassi `9MVTESTI202500019`. Nenhuma resposta, nenhuma mensagem nem o log contêm `00123456780` ou `9MVTESTI202500019`.

**Importar**
- **CA-14** (importar) Dado o CA-9, Quando a admin clica em "Importar 3 ônibus", Então:
  - o botão mostra "Importando…", e um segundo clique não gera outra requisição;
  - o modal fecha, e aparece "3 ônibus cadastrados pela planilha frota-lessa-exemplo.xlsx. 4 linhas com erro ficaram de fora." com "Ver importação";
  - a lista mostra 1019, 1020 e 1021, e os contadores passam a "21 na frota" e "2 parados por documento" (1011 e 1021);
  - o 1009 continua com 778.310 km, e nenhum dos 15 já cadastrados ganhou entrada no histórico;
  - nenhum ônibus 1022, 1024 ou 1025 existe.
- **CA-15** (ficha e histórico do importado) Dado o CA-14, Quando a admin abre a ficha do 1020, Então ela mostra "Ônibus", "Mercedes-Benz OF-1721", "2024 (2 anos) · 46 lugares · 12.430 km", Ar-condicionado "Com" e Acessibilidade "Sem elevador"; a aba Documentos mostra CRLV 15/01/2027 e Seguro APP/RC 20/02/2027 "✓ em dia" e as outras duas "sem data"; o quadro diz "Na frota. Falta informar a validade de: licença de fretamento e aferição do cronotacógrafo."; e o histórico tem "Marcela Bastos · 06/10/2026, 06:40" com "Cadastrou o ônibus pela importação da planilha frota-lessa-exemplo.xlsx" e, logo acima, "CRLV — validade informada: 15/01/2027" e "Seguro APP/RC — validade informada: 20/02/2027". A ficha do 1021 mostra o chip "■ Parado (documento)".
- **CA-16** (importar de novo) Dado o CA-14, Quando a admin envia a mesma planilha, com as mesmas ligações, Então o passo 3 mostra "0 ônibus novos", "18 já cadastrados" e "4 linhas com erro", e o botão fica desabilitado com "Nenhum ônibus novo para importar." e "Corrija a planilha e envie de novo.". Dado a planilha corrigida (linha 20 com placa `RTE2B34` e ano 2022; linha 22 com prefixo 1026; linha 24 removida), Então o passo 3 mostra "3 ônibus novos" (1022, 1024 e 1026) e "0 linhas com erro".
- **CA-17** (tudo ou nada e mudança no meio) Dado o passo 3 do CA-9 aberto, Quando um segundo `administrador` da IML, criado no teste, cadastra o 1020 pelo painel e a admin clica depois em "Importar 3 ônibus", Então a API responde 409, nada é gravado (o 1019 e o 1021 também não), e o modal mostra o passo 3 atualizado com "A frota mudou desde a conferência. Confira de novo antes de importar.", agora com o 1020 em "já cadastrado". Dado que a gravação do terceiro ônibus falha (falha simulada no teste), Então nenhum dos três existe, e nenhuma importação é registrada. Dado dois "Importar" simultâneos da mesma planilha, Então só um grava; o outro recebe 409. _(teste de integração)_
- **CA-18** (sem conexão) Dado o passo 3, Quando a rede cai ao importar, Então o modal continua no passo 3, com o arquivo e as ligações, mostra "Não foi possível importar agora. Verifique sua conexão e tente de novo.", e nada foi gravado. Quando a admin clica em "Voltar" e depois em "Continuar", Então nada se perdeu. _(teste de componente)_
- **CA-19** (a API não confia na tela) Dado uma chamada direta à rota de importar com a planilha de exemplo e uma ligação que deixa "Lugares" sem coluna, Então recebe 422 com "Escolha a coluna de: Lugares.", e nada é gravado. Dado uma chamada que manda, junto, uma lista de linhas "válidas" diferente da conferência do servidor (ex.: inclui a linha 20), Então a lista enviada é ignorada, e só entram os novos válidos que o servidor conferiu.

**Registro da importação**
- **CA-20** (últimas importações) Dado o CA-14, Quando a admin abre o modal de novo, Então "Últimas importações" mostra "Marcela Bastos · 06/10/2026, 06:40 · frota-lessa-exemplo.xlsx" e "3 ônibus cadastrados · 15 já cadastrados · 4 linhas com erro". Quando clica nela, Então vê 1019, 1020 e 1021, cada um com link para a ficha, e as linhas 20, 21, 22 e 24 com as mensagens do CA-10. Dado 6 importações feitas no teste, Então aparecem só as 5 mais recentes, da mais nova para a mais antiga. Dado que só essa consulta falha, Então aparece "Não foi possível carregar as importações." com "Tentar de novo", e a área de arrastar continua funcionando.
- **CA-21** (o que fica e o que não fica) Dado o CA-14, Quando se consulta o banco, Então há um registro de importação da IML com o autor, a hora, `frota-lessa-exemplo.xlsx`, a aba, 22 linhas lidas, 3 cadastrados, 15 já cadastrados, 4 com erro, os ids dos 3 ônibus e as 4 linhas com erro; e o storage de arquivos (011a) não ganhou nenhum objeto. Dado uma conferência que foi até o passo 3 e foi cancelada, Então nenhum registro de importação foi criado. Dado uma planilha com RENAVAM e chassi, Então o registro e o histórico não contêm os valores.

**Isolamento**
- **CA-22** (A/B) Dado as empresas A e B, criadas no teste, e A com o ônibus 1001, placa GWK4R35, Quando um `administrador` de B importa uma planilha com o 1001 e a placa GWK4R35, Então a linha aparece como "+ Novo" em B e é cadastrada em B, e nenhuma mensagem menciona o ônibus de A. Dado uma importação de A, Quando o `administrador` de B consulta "Últimas importações" ou chama o detalhe com o id da importação de A, Então não a vê, e a rota responde 404. Quando a aplicação, no contexto de B, lê a tabela de importações por repositório e por query nativa sem filtro, Então só vê linhas de B.
- **CA-23** (catálogo do RLS) Dado o banco migrado, Quando o teste de catálogo da 001 roda, Então a tabela nova passa: RLS habilitado e forçado, política por `empresa_atual()` e índice começando por `empresa_id`.

**Layout e registro de decisões**
- **CA-24** (layout) Dado o modal aberto em 1440×900, Quando ele é comparado com o design (§C.8 e o padrão do painel da 011c), Então a barra de passos, a área de arrastar, a tabela de ligação, os contadores do resumo e os chips de situação seguem o padrão do sistema, com Poppins, status com cor, ícone e texto, e texto de no mínimo 14 px. _(verificação manual com checklist)_
- **CA-25** (ADR) Dado o fim da demanda, Quando se abre `docs/decisoes.md`, Então há uma ADR com o que a RN-26 lista.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
- **Planilha de exemplo `frota-lessa-exemplo.xlsx`**, gerada pelo próprio teste (fictícia), aba "Frota". Cabeçalho na linha 1: **Prefixo · Placa · Tipo · Modelo · Ano · Lugares · Km · Vencimento CRLV · Seguro · Observação**.

  | Linha | Conteúdo | Usado em |
  |---|---|---|
  | 2 a 16 | os ônibus **1001 a 1015** do seed, com o prefixo, a placa, o tipo, o modelo, o ano, os lugares e o km do seed, e as validades de CRLV e seguro iguais às do seed (011a); Observação com texto livre | já cadastrados: CA-9, CA-12, CA-14, CA-16 |
  | 10 | o **1009**, igual ao seed, menos o km: `781.200` (no sistema, 778.310) | diferença: CA-12, CA-14 |
  | 9 | o **1008** (desativado no CA-12 pela 006) | CA-12 |
  | 17 | `1019` · `RTA4C21` · Micro · Volare W9 Fly · 2025 · 30 · (vazio) · 10/03/2027 · (vazio) | novo com sem data: CA-11 |
  | 18 | `1020` · `RTB5F12` · Ônibus · Mercedes-Benz OF-1721 · 2024 · 46 · `12.430` · 15/01/2027 · 20/02/2027 | novo: CA-11, CA-15, CA-17 |
  | 19 | `1021` · `rtc-7h88` · Van · Renault Master · 2023 · 15 · `58400` · (vazio) · 01/10/2026 | novo parado: CA-11, CA-14, CA-15 |
  | 20 | `1022` · `AB12` · Ônibus · Marcopolo Torino · 2030 · 44 | erros de formato: CA-10, CA-16 |
  | 21 e 22 | `1024` nas duas, com placas `RTF3C45` e `RTG4D56` | repetido na planilha: CA-10, CA-16 |
  | 23 | vazia | ignorada: CA-10 |
  | 24 | `1025` · `HDP0R23` (a placa do 1009) · Ônibus · Marcopolo Torino · 2021 · 44 | placa de outro ônibus: CA-10 |

  O 1019 é o do exemplo de importação do design (`IMP`, já usado na 006, CA-9). As placas `RTA4C21`, `RTB5F12`, `RTC7H88`, `RTD1A23`, `RTE2B34`, `RTF3C45` e `RTG4D56` são inventadas e não existem na massa. Variações: `frota-lessa-exemplo.csv` (`;`, Windows-1252) e a mesma em UTF-8 com `,` (CA-5); a planilha corrigida (CA-16); a planilha de valores aceitos e recusados (CA-13); os arquivos recusados do CA-4, todos gerados pelo teste.
- **Seed local da IML:** os 18 veículos (005), os documentos (011a) e RENAVAM e chassi (011c). A massa `dados-ficticios.json` **não muda**. A `importacao_exemplo` da massa é da importação de passageiros (B4) e não é usada aqui.
- **Usuários** do seed, todos na IML: Marcela Bastos (administrador, "a admin": CA-1, CA-3 a CA-21); Sr. Lessa, Patrícia Moura, Júlio Ramos e Edson Pires (CA-1); Renata Duarte (cliente, CA-1).
- **Criados pelo próprio teste:** o segundo `administrador` da IML (CA-17); o usuário de perfil motorista (CA-1); a empresa sem ônibus (CA-2); as empresas A e B, com usuários, ônibus e catálogo (CA-8, CA-22).

## Fora do escopo
- **Importar motoristas** e os documentos deles (012b).
- **Atualizar ônibus já cadastrados** pela planilha (RN-16, P-2).
- **Anexar arquivos** de documento pela importação: os arquivos continuam pela aba Documentos (011a) ou pelo painel (011c).
- **Desfazer importação** (RN-24, P-6).
- **Guardar o arquivo** importado ou baixar de novo a planilha (RN-7, P-5).
- **Baixar as linhas com erro** numa planilha, e um **modelo de planilha para baixar** (demanda futura, se o uso pedir).
- **Linha padrão** e exigências do cliente na importação (014).
- Formatos **.xls**, **.ods** e Google Planilhas por link (P-3).
- **Importar passageiros** da lista do cliente (B4; demanda própria da tela de passageiros).
- **Versão de celular** do modal.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Com linhas com erro, a importação grava **tudo ou nada** ou **só as linhas válidas**? — quem responde: Isabela. **Recomendação:** só as válidas, depois da conferência linha a linha e com o aviso de quantas ficam de fora; os novos válidos entram juntos ou nenhum; reimportar a mesma planilha não duplica, porque o que já entrou vira "já cadastrado". Tudo ou nada obrigaria a corrigir a última linha errada antes de ver qualquer ônibus no sistema, o que vai contra a carga inicial rápida. **Decisão da coordenação (10/10/2026, plano-acelerado §9):** segue a recomendação (RN-18).
- [x] **P-2** (bloqueante? não) Uma linha com prefixo já cadastrado **atualiza** o ônibus? — quem responde: Isabela. **Recomendação:** não; mostra as diferenças e manda corrigir pela ficha, onde a alteração fica no histórico com antes → depois. Atualizar em lote é fácil de fazer errado (planilha velha sobrescrevendo km novo) e é difícil de conferir. **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-16).
- [x] **P-3** (bloqueante? não) Formatos aceitos. — quem responde: Isabela. **Recomendação:** .xlsx e .csv (UTF-8 ou Windows-1252, `;` ou `,`); .xls antigo e .ods recusados com a orientação de "Salvar como". **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-5).
- [x] **P-4** (bloqueante? não) Limites. — quem responde: Isabela. **Recomendação:** 5 MB e 500 linhas de dados, folgado para frotas pequenas e médias e seguro para a máquina. **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-5).
- [x] **P-5** (bloqueante? não) Guardar a planilha original? — quem responde: Isabela. **Recomendação:** não guardar; o registro da importação guarda o nome do arquivo, os números, os ônibus criados e as linhas com erro. A planilha pode ter dados que não são da frota (nomes, telefones), e guardar sem necessidade contraria a LGPD. **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-7 e RN-20).
- [x] **P-6** (bloqueante? não) "Desfazer importação"? — quem responde: Isabela. **Recomendação:** não nesta demanda; a conferência antes de importar é a proteção, e um ônibus importado por engano é desativado (ADR-010). **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-24).
- [ ] **P-7** (bloqueante? não) Para o diretor: "Pode mandar a planilha que vocês usam para controlar os ônibus (pode tapar o que for pessoal)? Queremos ver o nome que vocês dão a cada coluna, por exemplo, se chamam o ônibus de 'prefixo', 'carro' ou 'número', e como anotam o vencimento dos documentos." — quem responde: diretor do cliente-piloto. Não bloqueia: as colunas são ligadas pelo usuário (RN-9), e a resposta só ajusta a lista de títulos sugeridos (RN-10), sem mudar regra.

## Notas do analista
- **Divisão:** os motoristas ficaram na **012b**, que reaproveita o modal, a leitura, a ligação de colunas, a conferência e o registro desta demanda e acrescenta só o que é do motorista (CPF e CNH mascarados, "Pode dirigir"). Juntas, passariam de 3 dias.
- **Tamanho estimado:** M, 3 dias, no limite: leitura de .xlsx e CSV com os limites e a proteção contra arquivo malicioso (cerca de 0,5 dia); ligação de colunas com sugestão (0,5); conferência por linha reaproveitando as validações da 006 e da 011c (1); importar em bloco com o 409 de "frota mudou" e o registro com "Últimas importações" (1). Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. o detalhe da importação em "Últimas importações" (parte da RN-21 e do CA-20): fica só a linha de resumo;
  2. o seletor de aba (parte da RN-5 e do CA-5): lê só a primeira aba com dados e diz o nome dela;
  3. o CSV em Windows-1252 (parte do CA-5): só UTF-8, com a orientação de salvar como "CSV UTF-8".

  A conferência linha a linha, o "já cadastrado" e o "não muda nada" **não** são cortáveis: são a resposta à pergunta "e se eu importar errado?".
- **Por que só os válidos e não tudo ou nada (P-1):** a planilha real vai ter erros (placa sem hífen é aceita, mas ano digitado errado não). Com só os válidos, o admin vê a frota quase toda no sistema no primeiro dia e corrige o resto sem pressa; a conferência antes do botão garante que nada entra sem ele ver.
- **Riscos:**
  - planilha real com uma linha por documento (e não uma linha por ônibus) não cabe neste modelo de ligação. Só saberemos com a P-7; se for o caso, vira uma demanda de "importar documentos" separada;
  - modelo e carroceria juntos numa célula ("Mercedes-Benz OF-1721 / Caio Apache Vip") vão inteiros para Modelo. Separar automaticamente é adivinhar, e fica de fora.
- **Ligação:** 006 (validações e histórico), 011a (catálogo, situação e "Informar"), 011c (RENAVAM, chassi e gravação em bloco), 012b (motoristas), 019a e 016a (os importados aparecem no cartão da frota e nos alertas sem nada novo), 015 (os importados entram na escala pelas regras de sempre).
- **Numeração:** HANDOFF §12 lista a 012 como "Importar planilha de ônibus e documentos", tamanho P. O escopo real (dois formatos, ligação de colunas, conferência por linha e registro) é M.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Módulo novo `importacao`** (genérico, para a 012b reaproveitar): leitura do arquivo (.xlsx com FastExcel, CSV `;`/`,` em UTF-8 ou Windows-1252), limites (5 MB, 500 linhas, proteção contra .xlsx que descompactado fica gigante), sugestão de colunas, ligação, conferência com assinatura (409 se mudou), gravação em bloco e o registro da importação. Interface pública `ImportadorDePlanilha`, implementada por quem conhece o cadastro (a frota agora; os motoristas na 012b), como o `ContribuicaoDoInicio` da ADR-027: `importacao` não depende da frota.
- **Rotas** `/api/importacoes/{oQue}`: `POST .../leitura`, `POST .../conferencia`, `POST /api/importacoes/{oQue}` (importar), `GET /api/importacoes/{oQue}` (últimas 5) e `GET .../{id}` (detalhe). O arquivo vai de novo em cada chamada e nunca é guardado (RN-7).
- **Frota:** `ImportacaoDeOnibus` (em `frota.internal`) confere cada linha com as regras do cadastro (validações da 006 e da 011c extraídas para reaproveitar), compara os já cadastrados e grava os novos com os documentos (`DocumentosDosDonos.aplicarNoCadastro`), tudo numa transação, com trava por empresa. A entrada de criação no histórico ganha o nome da planilha (`Auditoria` passa a levar um detalhe até o ouvinte).
- **Migração V46** `importacao` (tabela de negócio com RLS forçado; a aplicação só insere e lê). **ADR-031** com a biblioteca, formatos, limites e o que o registro guarda.
- **Tela:** botão "Importar planilha" na lista (e no estado vazio), modal de 3 passos em `importacao/` (componentes genéricos que recebem o "o quê" e os textos), com "Últimas importações".
- **Riscos:** memória e CPU com arquivo malicioso (limite de bytes descompactados antes de abrir); concorrência entre duas importações e com o painel (trava + unicidade do banco → 409).
## Notas do dev
Branch: `demanda/012-importar-planilha-de-onibus-e-documentos`. Migração **V46** (`importacao`). ADR-031.

**Como testar manualmente**
1. Entre como `marcela.bastos@exemplo.com.br` (seed local) e abra Cadastros › Ônibus: "Importar planilha" fica à esquerda de "Novo ônibus". Com `diretor.lessa@exemplo.com.br`, o botão não aparece.
2. Monte no Excel a planilha da seção "Dados de teste" (cabeçalho Prefixo · Placa · Tipo · Modelo · Ano · Lugares · Km · Vencimento CRLV · Seguro · Observação; linhas 2 a 16 com os ônibus 1001 a 1015 do seed; 17 a 24 como na tabela). O teste `ImportacaoComOSeedTest.exemplo()` gera a mesma planilha.
3. Arraste o arquivo: "Lendo a planilha…" e o passo 2 com as sugestões. Ligue "Seguro" a "Validade: Seguro APP/RC" e clique em "Continuar": 3 novos, 15 já cadastrados, 4 linhas com erro. Clique em "Importar 3 ônibus".
4. O aviso "3 ônibus cadastrados pela planilha …. 4 linhas com erro ficaram de fora." traz "Ver importação", que reabre o modal com a importação aberta. Abra a ficha do 1020: o histórico diz "Cadastrou o ônibus pela importação da planilha …", com as validades logo acima.
5. Envie a mesma planilha de novo: "0 ônibus novos", botão desabilitado.

**Decisões**
- **Módulo novo `importacao`, genérico** (para a 012b): leitura, limites, sugestão, ligação, conferência com assinatura, gravação em bloco, registro e as rotas `/api/importacoes/{oQue}` (`POST …/leitura`, `POST …/conferencia`, `POST` para importar, `GET` para as 5 últimas e `GET …/{id}` para o detalhe). A frota implementa `ImportadorDePlanilha` em `frota.internal.ImportacaoDeOnibus`; a tela usa `importacao/ModalDeImportacao` com os textos de `frota/importacao-de-onibus.ts`. A 012b só precisa implementar o importador dos motoristas e passar os textos dela.
- **Biblioteca:** FastExcel `fastexcel-reader` 0.20.2 (Apache 2.0), com `commons-compress` 1.28.0 declarado para conferir o pacote antes de abrir (ADR-031).
- **409 "a frota mudou":** a conferência devolve uma assinatura (SHA-256 das linhas conferidas). O importar confere de novo, com `pg_advisory_xact_lock` por empresa e tipo, e só grava se a assinatura for a mesma; senão devolve 409 com a conferência de agora em `conferencia` (o modal mostra o passo 3 atualizado). Duas importações ao mesmo tempo: a segunda espera a trava, confere de novo e recebe 409. Corrida com o painel (prefixo repetido no banco) também vira 409.
- **Histórico:** `Auditoria.comDetalhe` leva `detalhe.planilha` até a entrada de criação do ônibus (o ouvinte JPA). As entradas dos documentos são as mesmas do painel da 011c (`aplicarNoCadastro`).
- **Repetidos na planilha (RN-15):** o prefixo vale para todas as linhas; placa, RENAVAM e chassi repetidos são conferidos só entre as linhas que seriam novas. Assim, a linha 24 (placa do 1009) mostra só "Essa placa já é do ônibus 1009." e a linha 10 (o próprio 1009) continua "já cadastrado", como pedem o CA-10 e o CA-12.
- **Identificação na lista e no registro:** Prefixo e Placa aparecem normalizados (maiúsculas, sem hífen nem espaço), como o sistema grava: a linha 19 mostra "RTC7H88" (escrita `rtc-7h88`). Placa inválida aparece como está (ex.: "AB12").
- **Já cadastrado:** só as células com valor nas colunas ligadas são comparadas; célula vazia não conta como diferença. Valor que não se lê (ex.: ano "abc") aparece como está na diferença.
- **Novo sem aviso:** o "O que acontece" diz "Vai ser cadastrado." [HIPÓTESE: a demanda não dá texto para esse caso].
- **Leitura:** a primeira linha não vazia é o cabeçalho; linhas vazias não contam; no CSV, o nº da linha é o nº do registro. Célula booleana do Excel vira "Sim"/"Não"; número sem formato de data em coluna de validade é recusado como data inválida. Cada linha lê até 100 colunas (as demais são ignoradas).
- **CA-15 (hora no histórico):** o histórico grava com `Instant.now()` (como em todo o sistema, ADR-019), não com o relógio da aplicação; o teste confere o autor e a ordem, e a hora do relógio da demo só no registro da importação (CA-20).
- **CA-21 (storage):** a importação não envia nenhum arquivo ao storage (os documentos entram sem arquivo); o teste confere que os documentos dos importados não têm `arquivo_chave`.

**Testes por critério**
- CA-1: `ImportacaoComOSeedTest.ca1_*` (5 rotas × diretor, administrativo, tráfego, manutenção, cliente e um motorista criado no teste → 403 em ProblemDetail pt-BR) e `lista-de-onibus-012.spec.ts` (botão).
- CA-2: `lista-de-onibus-012.spec.ts` (estado vazio, admin e diretor) e `lista-de-onibus-006.spec.ts` ajustado.
- CA-3: `modal-de-importacao.spec.ts` (passo 1, arrastar e escolher) e `ImportacaoComOSeedTest.ca3_ca6_*`.
- CA-4: `LeitorDePlanilhaTest.ca4_*` (inclusive o .xlsx de ~1 MB que passa de 1 GB), `ImportacaoApiTest.ca4_*` (422 nas três rotas, nada gravado; a bomba com a lista de ônibus respondendo ao mesmo tempo) e `modal-de-importacao.spec.ts` (recusa antes de enviar).
- CA-5: `LeitorDePlanilhaTest.ca5_*`, `ImportacaoComOSeedTest.ca5_*` (o passo 3 do CSV Windows-1252 e do UTF-8 com vírgula igual ao do .xlsx) e o seletor de aba no `modal-de-importacao.spec.ts`.
- CA-6 e CA-7: `ImportacaoComOSeedTest.ca3_ca6_*`, `SugestoesEValoresTest.ca6_*` e `modal-de-importacao.spec.ts`.
- CA-8: `ImportacaoApiTest.ca8_*`.
- CA-9 a CA-12: `ImportacaoComOSeedTest.ca9_ca10_ca11_ca12_*` e `ca12_*` (1008 desativado); tela em `modal-de-importacao.spec.ts`.
- CA-13: `ImportacaoComOSeedTest.ca13_*` (aceitos e recusados, e nenhum `00123456780` nem `9MVTESTI202500019` em respostas, log, histórico ou registro) e `SugestoesEValoresTest.ca13_*`.
- CA-14, CA-15, CA-20 e CA-21: `ImportacaoComOSeedTest.ca14_ca15_ca20_ca21_*`, `ca20_*` (6 importações) e, na tela, `modal-de-importacao.spec.ts`, `lista-de-onibus-012.spec.ts` e `onibus.spec.ts` (texto do histórico).
- CA-16: `ImportacaoComOSeedTest.ca16_*` e `modal-de-importacao.spec.ts`.
- CA-17: `ImportacaoComOSeedTest.ca17_*` (outro admin cadastra o 1020; falha simulada no 1021 por gatilho; dois importar ao mesmo tempo) e `modal-de-importacao.spec.ts` (409).
- CA-18: `modal-de-importacao.spec.ts`.
- CA-19: `ImportacaoComOSeedTest.ca19_*`.
- CA-22: `ImportacaoApiTest.ca22_*` (pela API, pelo registro e por query nativa no contexto de B).
- CA-23: `CatalogoRlsTest` (tabela `importacao` incluída).
- CA-24: verificação manual (layout em 1440×900), ainda não feita.
- CA-25: ADR-031.

**Débitos técnicos**
- Acima de 12 MB, o limite do servidor responde com a mensagem do anexo de documento ("O arquivo passa de 10 MB…"); a tela não deixa enviar acima de 5 MB.
- O modal não tem versão de celular (fora do escopo).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
