---
id: 037a
titulo: Deixar a lista de ônibus igual ao design atual, com a situação do dia, a linha padrão e os vencimentos
status: em_revisao
prioridade: MVP
depende_de: [005, 006, 011a, 012, 014b, 015b, 016b, 024, 024b]
telas: ["docs/design/atual/Cadastros-Onibus.dc.html (lista: cabeçalho, contadores, busca, Filtros, chips, Visões salvas, filtros ativos, tabela, paginação e menu ⋯; no <script>: ST, SORD, OPTS, VIEWS, enrich, nextDoc, nextPlan, counters, cols, rows, popAt)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 037a — Deixar a lista de ônibus igual ao design atual, com a situação do dia, a linha padrão e os vencimentos

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A lista de ônibus foi construída aos poucos (005, 006, 011a, 012, 024 e o polimento da 024), a partir das exportações antigas do design, sempre "só com o que o sistema já sabe" (005, "rico, mas verdadeiro"). Hoje o sistema já sabe quase tudo o que o design mostra: documentos (011a), oficina (024), problemas avisados (016b), linhas e escala padrão (014b), contratos com idade máxima (014a) e viagens em andamento (018a, 015b). Mesmo assim, a lista continua com os contadores por tipo, o chip "Na frota" e sem as colunas Foto, Linha padrão e Próximo vencimento.

O design atual está em `docs/design/atual/Cadastros-Onibus.dc.html` (LEIA-ME, baixado em 10/10/2026). Pela ADR-011, ele manda na apresentação. Esta demanda leva a **lista** ao design. A ficha, as abas, o painel, os modais e a importação ficam na 037b e na 037c (ver "Notas do analista"). A casca (menu e topo) fica na 038.

**Regras que não mudam:** permissões (006 RN-24; 012 RN-2), auditoria, cadastro, desativação, importação, cálculo de "Parado (documento)" (011a RN-10) e de "Na oficina" (024 RN-3; 016b RN-13). A fidelidade é de apresentação e interação; o que é novo no backend são **campos de leitura** na lista, calculados na hora, sem migração.

## O que muda (comparação com a tela de hoje)
| Parte | Hoje | Design atual (passa a valer) |
|---|---|---|
| Cabeçalho | "Importar planilha" com seta para baixo | Seta para cima com base (ícone do design), botões alinhados pela base do título |
| Contadores | "18 na frota", "1 parado por documento", "2 na oficina", "11 ônibus", "4 micros", "3 vans" | "18 ônibus", "15 prontos para rodar", "4 em viagem agora", "2 na oficina", "1 parado por documento", com ponto colorido e dica |
| Situação | "● Na frota", "▲ Na oficina", "■ Parado (documento)", "– Desativado" | "✓ Pronto para rodar", "▶ Em viagem", "◔ Na oficina", "■ Parado (documento)", "– Desativado" |
| Barra de busca | Busca e Filtros | Busca, Filtros e o interruptor "Só com pendência" |
| Filtros | Situação, Tipo, Idade, Ar-condicionado | Tipo, Situação, Cliente / linha, Documentos, Manutenção, Idade, Ar-condicionado, e a linha "Visões salvas" |
| Filtros ativos | Um chip por filtro ("Tipo: Micro, Van") | Um chip por valor ("Tipo: Micro ×", "Tipo: Van ×"), azul |
| Colunas | Prefixo, Placa, Tipo, Modelo / carroceria, Ano, Lugares, Km atual, Situação, Próxima preventiva | Foto, Prefixo, Placa, Tipo, Modelo / carroceria, Ano, Lugares, Linha padrão, Km atual, Situação, Próximo vencimento, Próxima preventiva |
| Próxima preventiva | "Próxima · faltam 420 km" | Item em cinza e, abaixo, "faltam 420 km" |
| Menu ⋯ | Menu do CDK com estilo próprio | Cartão de 220 px, cantos de 16 px, sombra do design |

## Objetivo
Quem abre Cadastros › Ônibus vê a mesma lista do design em 1440 px, com os dados reais: quantos ônibus estão prontos, em viagem, na oficina e parados, a linha padrão de cada um, o próximo documento a vencer e a próxima preventiva, e filtra por cliente, documentos, manutenção e pendência.

## Histórias
- Como diretor, quero ver de cara quantos ônibus estão prontos para rodar, em viagem, na oficina e parados, para saber se a frota dá conta do dia.
- Como tráfego, quero ver a linha padrão de cada ônibus e quais estão de reserva livres, para cobrir uma quebra sem abrir outra tela.
- Como administrativo, quero ver na lista o próximo documento a vencer de cada ônibus, para renovar antes de o ônibus parar.
- Como diretor, quero ver só os ônibus com alguma pendência, para cuidar do que precisa de atenção.

## Regras de negócio

**Cabeçalho**
- **RN-1** Subtítulo "Cadastros · Ônibus" (14 px, 600, cinza `#6b6966`), **sem** o selo "dados de exemplo"; título "Sua frota" (26 px, 800). À direita, alinhados pela base: "Importar planilha" (pílula branca, 14 px, 600, sombra `0 1px 2px rgba(20,24,40,.04)`, fundo `#f0f1f3` no hover, ícone de envio do design: seta para cima com uma base) e "Novo ônibus" (pílula grafite `#24221f`, `#000` no hover, 14 px, 700, ícone "+"). Os dois continuam só para o administrador (006 RN-5; 012 RN-1). _(fonte: design, cabeçalho da lista)_

**Situação do dia**
- **RN-2** **Situação de cada ônibus**, calculada na leitura e nunca gravada, nesta precedência:

  | Situação | Quando | Chip |
  |---|---|---|
  | **Desativado** | o ônibus está desativado (006) | "– Desativado", fundo `#f0f1f3`, texto `#6b6966` |
  | **Parado (documento)** | 011a RN-10 (como hoje) | "■ Parado (documento)", fundo `#fdecea`, texto `#b3261a` |
  | **Na oficina** | 024 RN-3 ou problema avisado que impede rodar, 016b RN-13 (como hoje) | "◔ Na oficina", fundo `#fff0e3`, texto `#a3470a` |
  | **Em viagem** | ativo, com uma viagem **de hoje** com status gravado `em_andamento` nesse ônibus (a mesma regra dos "em viagem agora" da 015b, RN-12) | "▶ Em viagem", fundo `#e8eefb`, texto `#2456a8` |
  | **Pronto para rodar** | os demais ativos | "✓ Pronto para rodar", fundo `#eaf6ef`, texto `#1b6b33` |

  O chip "● Na frota" deixa de existir. O ícone "◔" substitui o "▲" da oficina. _(fonte: design, `ST`, `enrich()` e `SORD`; cores de estado do design, como na 030a RN-16)_
- **RN-3** **Nota abaixo do chip** (14 px, 600):

  | Situação | Nota | Cor |
  |---|---|---|
  | Parado | "<tipo do documento em minúsculas, menos siglas> venceu há N dias" ("há 1 dia"); com mais de um vencido, o mais antigo e " e mais N" | `#b3261a` |
  | Na oficina, por OS | "<nº da OS> · desde HH:mm" se a OS foi aberta hoje; "<nº da OS> · desde dd/mm" se antes | `#6b6966` |
  | Na oficina, por problema avisado sem OS | "não roda: <categoria>" | `#6b6966` |
  | Desativado | "<motivo em minúsculas> em dd/mm" (como hoje) | `#6b6966` |
  | Em viagem, Pronto | sem nota | — |

  _(fonte: design, `nota` em `enrich()`; "venceu há" no lugar de "vencida há" para não depender do gênero do nome do tipo, que é configurável (011a RN-3); "desde" da OS: design `'desde ' + o.hora`; texto do problema: [HIPÓTESE])_

**Contadores**
- **RN-4** Os contadores por tipo e o "N na frota" saem. Entram os cinco do design, nesta ordem, contando **depois da busca e dos outros filtros** (como hoje, 005 RN-7):

  | Contador | Conta | Visual | Dica (`title`) | Ao clicar |
  |---|---|---|---|---|
  | "18 ônibus" | todos os da lista | fundo branco, sombra leve, sem ponto | "Mostrar todos" | tira o filtro Situação |
  | "15 prontos para rodar" ("1 pronto para rodar") | Pronto **e** Em viagem | fundo `#eaf6ef`, texto `#1b6b33`, ponto `#2a9d4f` | "Inclui os que estão em viagem agora" | Situação = Pronto para rodar + Em viagem |
  | "4 em viagem agora" | Em viagem | fundo `#e8eefb`, texto `#2456a8`, ponto `#2f6fd6` | "Saíram e ainda não chegaram" | Situação = Em viagem |
  | "2 na oficina" | Na oficina | fundo `#fff5ea`, texto `#a3470a`, ponto `#e0702a` | "Com conserto aberto que impede de rodar" | Situação = Na oficina |
  | "1 parado por documento" ("2 parados por documento") | Parado | com algum: fundo `#fdecea`, texto `#b3261a`, ponto vermelho da marca; com zero: fundo `#f0f1f3`, texto `#6b6966`, ponto `#b0afad` | "Documento vencido: não pode entrar na escala" | Situação = Parado (documento) |

  O contador cujo filtro está aplicado ganha o contorno interno de 2 px na cor do texto; clicar nele de novo tira o filtro. Pílulas de 14 px, 600, `padding 8px 14px`. _(fonte: design, `counters`)_

**Busca, Filtros e pendência**
- **RN-5** **Busca** "Buscar por prefixo, placa ou modelo": como hoje (005 RN-8). Campo dentro de um cartão branco de cantos de 20 px.
- **RN-6** **Botão "Filtros"** (pílula `#f5f6f8`; aberto: grafite com texto branco), com o selo da quantidade de filtros ativos (fundo vermelho da marca, branco, 800) e "▾"/"▴". Ao lado, o **interruptor "Só com pendência"** (`role="switch"`, trilho de 38×22 px grafite quando ligado e `#d6d8dc` desligado, botão branco de 16 px). _(fonte: design)_
- **RN-7** **Só com pendência:** mostra os ônibus **ativos** com pelo menos um destes: documento que não está "em dia" (vencido, crítico, atenção ou sem data, 011a RN-8); preventiva vencida ou próxima (024); conserto aberto (OS que não está concluída nem cancelada, 024); problema avisado em aberto (016b). Ligado, conta como um filtro ativo e aparece como o chip "Só com pendência ×". _(fonte: design, `pend` em `enrich()`; problema avisado no lugar dos "problemas" do protótipo: [HIPÓTESE])_
- **RN-8** **Chips de filtro**, nesta ordem, cada um com o menu de seleção múltipla que já existe (busca no menu, contagem por opção, "Nada encontrado.", "Limpar" e "Pronto"; cartão de 300 px, cantos de 16 px):

  | Filtro | Opções | Valor de cada ônibus |
  |---|---|---|
  | Tipo | Ônibus · Micro · Van | o tipo |
  | Situação | Pronto para rodar · Em viagem · Na oficina · Parado (documento) · Desativados | a situação da RN-2 (uma só) |
  | Cliente / linha | uma opção por cliente: "<nome do cliente> (<menor>–<maior código de linha do cliente>)", ou "(501)" com uma linha só; e "Reserva" | o cliente da linha padrão (RN-11), ou Reserva |
  | Documentos | Em dia · Vence em até 30 dias · Vencido · Sem data | o pior documento do ônibus (vencido > sem data > vencendo > em dia). "30" é a faixa de atenção da empresa (011a RN-5) |
  | Manutenção | Em dia · Preventiva próxima · Preventiva vencida · Conserto aberto | **todos** os que valem: preventiva vencida, preventiva próxima, conserto aberto; "Em dia" quando nenhum vale |
  | Idade | Até 5 anos · 6 a 8 anos · Mais de 8 anos | como hoje |
  | Ar-condicionado | Com · Sem | como hoje |

  - **Sem filtro Situação**, os desativados ficam de fora, como hoje (006 RN-2). A opção "Na frota" sai.
  - O endereço `?situacao=` vindo do Início (019a RN-7) continua: `parado` e `oficina` aplicam a opção; `frota` vale como "sem filtro Situação".

  _(fonte: design, `OPTS`, `FL` e `fv`; "Sem data" como quarta opção de Documentos, porque o design soma "sem data" em "Vence em até 30 dias": decisão do analista, P-2; nome completo do cliente no lugar do apelido do protótipo: dado do cadastro, 014a)_
- **RN-9** **Visões salvas**, dentro da área dos filtros abertos, abaixo dos chips: o rótulo "Visões salvas" e três pílulas fixas, com o ícone de marcador:
  - **"Parados agora"**: Situação = Na oficina + Parado (documento);
  - **"Reservas livres"**: Situação = Pronto para rodar + Cliente / linha = Reserva;
  - **"Documentos vencendo"**: Documentos = Vence em até 30 dias + Vencido.

  Clicar **substitui** os filtros pelos da visão e limpa a busca e o "Só com pendência". A pílula fica grafite enquanto os filtros forem exatamente os dela; clicar nela de novo limpa os filtros. Não há criar, renomear nem apagar visão. _(fonte: design, `VIEWS` e `views`)_
- **RN-10** **Filtros ativos:** abaixo da barra, **um chip por valor** ("Tipo: Micro ×", "Situação: Na oficina ×", "Só com pendência ×"), fundo `#e8eefb`, texto `#2456a8`, `#dbe5f8` no hover; o "×" tira só aquele valor. No fim, "Limpar filtros" (sublinhado, 700, vermelho da marca), que limpa filtros, busca e pendência. Substitui a decisão da 005 de um chip por filtro. _(fonte: design, `active`)_

**Tabela**
- **RN-11** **Linha padrão do ônibus** (dado de leitura, sem edição nesta demanda): a linha cuja **escala padrão** (014b) usa o ônibus. Com mais de uma, a de menor código e, abaixo, " e mais N" no lugar do cliente. Sem nenhuma: **Reserva**. _(fonte: design, coluna "Linha padrão"; ligação pela escala padrão: 014b RN-2 e RN-5; "e mais N": [HIPÓTESE], não acontece no seed)_
- **RN-12** **Colunas**, com as larguras do design (`grid-template-columns` da linha, largura mínima de 1290 px e rolagem lateral):

  | Coluna | Conteúdo |
  |---|---|
  | Foto | quadro de 42×32 px, cantos de 8 px, fundo `#eef0f3`, ícone de ônibus `#9a9fa7` (decorativo, `aria-hidden`); sem ordenação |
  | Prefixo | negrito, 15 px |
  | Placa | 600, espaçamento `.04em` |
  | Tipo | Ônibus, Micro ou Van |
  | Modelo / carroceria | modelo e, abaixo em cinza, a carroceria ou "—" |
  | Ano | ano e, abaixo, a idade; a idade fica **laranja `#a3470a`, 700** quando é maior ou igual à idade máxima do contrato da linha padrão (014a, exigências), e cinza `#6b6966`, 500, nos outros casos |
  | Lugares | número |
  | Linha padrão | código da linha em 600 e, abaixo em cinza, o nome do cliente; ou "Reserva" e, abaixo, "cobre qualquer linha" |
  | Km atual | com ponto de milhar, ou "—" |
  | Situação | chip e nota (RN-2 e RN-3) |
  | Próximo vencimento | nome do documento em cinza e, abaixo, o texto da RN-13 |
  | Próxima preventiva | item em cinza e, abaixo, o texto da RN-14 |
  | (sem título) | botão "⋯" redondo de 30 px, `#eceef1` no hover |

  Cabeçalho em 14 px, 700, com as setas "↕" (opacidade .35), "↑" e "↓" e `aria-sort`. Linhas de 14 px, borda superior `#f0f1f3`, `#f9f9fa` no hover; desativado com opacidade .65. _(fonte: design, `cols` e `rows`)_
- **RN-13** **Próximo vencimento:** entre os documentos dos tipos ativos do ônibus (011a), vale o "sem data" se houver; senão, o de menor número de dias para vencer.

  | Caso | Texto | Cor |
  |---|---|---|
  | Sem data | "sem data — completar" | `#a3470a`, 700 |
  | Vencido | "venceu dd/mm" | `#b3261a`, 700 |
  | Crítico ou atenção | "vence dd/mm · em N dias" ("em 1 dia", "vence hoje") | `#a3470a`, 700 |
  | Em dia | "dd/mm/aa" | `#4b4a48`, 500 |
  | Empresa sem tipo ativo de veículo | "—" | `#6b6966` |

  _(fonte: design, `nextDoc()`; "vence hoje": 011a RN-8)_
- **RN-14** **Próxima preventiva:** o item mais urgente (como hoje, polimento da 024), com o texto da 024 **sem** o "Próxima ·" na frente: "faltam 420 km", "vencida há 1.200 km", "faltam 12 dias", "vencida há 3 dias". Cor: vencida `#b3261a` 700; próxima `#a3470a` 700; em dia `#4b4a48` 500. Ônibus desativado ou sem plano: "—". _(fonte: design, `nextPlan()`)_
- **RN-15** **Ordenação** por todas as colunas, menos Foto e "⋯" (padrão: Prefixo crescente; empate pelo prefixo):
  - Situação: Parado → Na oficina → Em viagem → Pronto → Desativado;
  - Linha padrão: pelo código, com Reserva no fim;
  - Próximo vencimento: "sem data" primeiro, depois pelos dias para vencer;
  - Próxima preventiva: como hoje, pela situação (vencida → próxima → em dia) e, na mesma situação, a que já percorreu mais do intervalo, porque km e dias não se comparam.

  _(fonte: design, `SK` e `SORD`; preventiva: ordem atual do polimento da 024)_
- **RN-16** **Paginação** de 12, como hoje. **Clique na linha** abre a ficha, como hoje. **Menu "⋯"**: cartão de 220 px, cantos de 16 px, sombra `0 12px 32px rgba(20,24,40,.16)`, itens de 14 px, 600, `#f5f6f8` no hover; itens como hoje: "Ver ficha", "Editar" e "Desativar" ou "Reativar", conforme o perfil (006 RN-4). _(fonte: design, `pop`)_
- **RN-17** **Estados**, com os textos de hoje (005 RN-18; 006 RN-5; 012 RN-1): carregando (agora com 5 contadores-esqueleto), "Nenhum ônibus cadastrado ainda.", "Nenhum ônibus com esses filtros" com "Limpar filtros" (grafite), e o erro com "Tentar de novo".

**Perfis**
- **RN-18** Ver a lista continua para administrador, diretor, administrativo, tráfego e manutenção; `motorista` e `cliente` continuam com 403 (005 RN-5). A **manutenção não vê linhas nem contratos** (014a RN-3; 014b RN-3). Por isso, para ela:
  - não há a coluna Linha padrão, o filtro Cliente / linha nem a visão "Reservas livres";
  - a idade fica sempre cinza (sem a comparação com o contrato);
  - a API da lista não devolve linha, cliente nem idade máxima.

  _(fonte: 014b RN-3; proposta da P-1)_

**API (leitura, sem migração)**
- **RN-19** A rota da lista (`GET /api/onibus`) passa a devolver, em cada ônibus, calculado na hora:
  - a **situação** da RN-2 (ou os dados para a tela calculá-la, a critério do dev, desde que um só lugar decida);
  - a **viagem em andamento** (número, linha, sentido, saída prevista e motorista), ou nada;
  - a **linha padrão** (código, cliente, idade máxima do contrato e quantas linhas a mais), ou nada para Reserva, e nunca para a manutenção;
  - o **próximo vencimento** (tipo, validade, situação e dias);
  - a **manutenção**: tem preventiva vencida, tem preventiva próxima, quantos consertos abertos;
  - se há **problema avisado em aberto**;
  - a nota da oficina (nº da OS e abertura).

  A tela também precisa da faixa de atenção da empresa (para o "30" de "Vence em até 30 dias"), pela rota que o dev escolher. Tudo vem pelas consultas públicas dos módulos (`ViagensDaEmpresa`, `LinhasDaEmpresa`, `ContratosDaEmpresa`, `DocumentosDosDonos`, `OnibusNaOficina`, `ProximaPreventiva`, `ProblemasQueImpedemRodar` ou equivalentes), sem associação entre módulos e sem uma consulta por ônibus. _(fonte: PROMPT-DEV §5; 015a, risco de uma consulta por linha)_

**Visual**
- **RN-20** O design manda (ADR-011): medidas, cantos, sombras e cores de estado do arquivo, com a fonte **Poppins**. Os vermelhos de marca do design (`#e23a2b`, `#c6281a`: selo do botão Filtros, ponto do contador de parados, "Limpar filtros") viram **#E11D2E** (hover **#C8152A**). Não entram: o selo "dados de exemplo" e o "Relógio da demo: ter 06/10/2026, 06:40". _(fonte: brief de fidelidade; LEIA-ME)_
- **RN-21** **Celular:** o design da lista não tem versão de celular. Abaixo de 768 px, a lista continua como hoje (contadores e chips quebrando linha, tabela com rolagem lateral). _(fonte: [HIPÓTESE])_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`). Dados: seed local da Irmãos Lessa (IML) com os 18 veículos (005), os documentos (011a), as linhas e a escala padrão (014b), os contratos (014a), as viagens (018a e 018c) e as OS e o plano (024). "O diretor" é `diretor.lessa@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`.

**Contadores e situação**
- **CA-1** (contadores) Dado o diretor, Quando abre Cadastros › Ônibus, Então os contadores são, nesta ordem, "18 ônibus", "15 prontos para rodar", "4 em viagem agora", "2 na oficina" e "1 parado por documento" (vermelho), e não há "na frota", "11 ônibus", "4 micros" nem "3 vans". Ao lado de "Ônibus cadastrados" aparece "18 ônibus", e a página 1 tem do 1001 ao 1012.
- **CA-2** (situação por ônibus) Dado a lista, Então:
  - 1001, 1002, 1003 e 1017 mostram "▶ Em viagem", sem nota;
  - 1009 mostra "◔ Na oficina" e "OS-0241 · desde 05:40"; 1015 mostra "◔ Na oficina" e "OS-0238 · desde 05/10";
  - 1011 mostra "■ Parado (documento)" e, em vermelho, "licença de fretamento venceu há 6 dias";
  - os outros 11 mostram "✓ Pronto para rodar";
  - nenhum mostra "Na frota".
- **CA-3** (contador filtra) Dado a lista, Quando o diretor clica em "4 em viagem agora", Então ficam 1001, 1002, 1003 e 1017, o contador ganha o contorno azul, o chip ativo é "Situação: Em viagem ×", e os contadores passam a "4 ônibus", "4 prontos para rodar", "4 em viagem agora", "0 na oficina" e "0 parados por documento" (cinza). Quando clica em "4 prontos para rodar", Então a lista tem os 15 prontos e em viagem, com os chips "Situação: Pronto para rodar ×" e "Situação: Em viagem ×". Quando clica em "15 ônibus", Então o filtro Situação sai e voltam os 18.

**Colunas**
- **CA-4** (linha padrão e idade) Dado a lista, Então:
  - 1002: Linha padrão "102" com "Mineração Pedra Alta" abaixo; Ano "2018" com "8 anos" em laranja e negrito (idade máxima 8 da Pedra Alta);
  - 1001: "101" com "Mineração Pedra Alta"; "7 anos" em cinza;
  - 1009: "302" com "Metalúrgica Ferrovale"; "9 anos" em cinza (idade máxima 10);
  - 1007: "Reserva" com "cobre qualquer linha".
- **CA-5** (vencimento e preventiva) Dado a lista, Então:

  | Ônibus | Próximo vencimento | Próxima preventiva |
  |---|---|---|
  | 1003 | "Seguro APP/RC" · "vence 15/10 · em 9 dias" (laranja) | "Alinhamento e balanceamento" · "vencida há 1.200 km" (vermelho) |
  | 1011 | "Licença de fretamento" · "venceu 30/09" (vermelho) | o item mais urgente do plano dele |
  | 1009 | "CRLV" · "01/04/27" (cinza) | o item mais urgente do plano dele |
  | 1005 | o documento mais próximo dele | "Troca de óleo do motor e filtros" · "faltam 420 km" (laranja) |
  | 1015 | o documento mais próximo dele | "Revisão de freios" · "vencida há 150 km" (vermelho) |

  Nenhuma célula mostra "Próxima ·". A coluna Foto mostra o quadro cinza com o ícone em todas as linhas.

**Filtros, pendência e visões**
- **CA-6** (chips e contagens) Dado o diretor, Quando clica em "Filtros", Então aparecem, nesta ordem, Tipo, Situação, Cliente / linha, Documentos, Manutenção, Idade e Ar-condicionado, e a linha "Visões salvas" com "Parados agora", "Reservas livres" e "Documentos vencendo". Os menus mostram:

  | Filtro | Opções e contagens |
  |---|---|
  | Situação | Pronto para rodar 11 · Em viagem 4 · Na oficina 2 · Parado (documento) 1 · Desativados 0 |
  | Cliente / linha | Mineração Pedra Alta (101–104) 4 · Laticínios Vertente (201–202) 2 · Metalúrgica Ferrovale (301–303) 3 · Atlas Log — Centro de Distribuição (401–402) 2 · Hospital Vida Plena (501) 1 · Reserva 6 |
  | Documentos | Em dia 14 · Vence em até 30 dias 3 · Vencido 1 · Sem data 0 |
  | Manutenção | Em dia 12 · Preventiva próxima 1 · Preventiva vencida 2 · Conserto aberto 5 |

- **CA-7** (visões salvas) Dado os filtros abertos, Quando o diretor clica em:
  - "Parados agora": Então ficam 1009, 1011 e 1015, a pílula fica grafite, e os chips ativos são "Situação: Na oficina ×" e "Situação: Parado (documento) ×";
  - "Reservas livres": Então ficam 1007, 1008, 1010 e 1018;
  - "Documentos vencendo": Então ficam 1003, 1006, 1011 e 1014.

  Quando clica de novo na visão ativa, Então os filtros saem e voltam os 18. Com uma busca digitada, clicar numa visão limpa a busca.
- **CA-8** (só com pendência) Dado a lista, Quando o diretor liga "Só com pendência", Então ficam 9 ônibus: 1003, 1005, 1006, 1008, 1009, 1011, 1014, 1015 e 1017; o botão Filtros mostra o selo "1"; e aparece o chip "Só com pendência ×". Quando clica no "×" do chip, Então o interruptor desliga e voltam os 18.
- **CA-9** (chip por valor) Dado Tipo = Micro e Van e Documentos = Vence em até 30 dias, Então fica só o 1014, ao lado do título aparece "1 ônibus de 18", o selo de Filtros mostra "3", e os chips ativos são "Tipo: Micro ×", "Tipo: Van ×" e "Documentos: Vence em até 30 dias ×". Quando o diretor clica em "Tipo: Van ×", Então só a Van sai do filtro. Quando clica em "Limpar filtros", Então saem filtros, busca e pendência.
- **CA-10** (endereço do Início) Dado o endereço `/cadastros/onibus?situacao=parado`, Quando a lista abre, Então só o 1011 aparece e o contador "1 parado por documento" tem contorno. Dado `?situacao=frota`, Então aparecem os 18, sem filtro Situação.

**Ordenação, desativado e menu**
- **CA-11** (ordenação) Dado a lista, Quando o diretor ordena por Situação crescente, Então a ordem começa por 1011, 1009, 1015, 1001, 1002, 1003, 1017, 1004. Quando ordena por Próximo vencimento crescente, Então começa por 1011, 1003, 1006, 1014. Quando ordena por Próxima preventiva crescente, Então começa pelas duas vencidas (1003 e 1015) e, logo depois, o 1005 (próxima).
- **CA-12** (desativado) Dado o 1008 desativado como "Vendido" pela admin no teste, Quando a lista abre sem filtros, Então os contadores são "17 ônibus" e "14 prontos para rodar", e "Reservas livres" traz 1007, 1010 e 1018. Com Situação = Desativados, Então o 1008 aparece com opacidade reduzida, "– Desativado" e "vendido em 06/10".
- **CA-13** (menu ⋯) Dado a admin, Quando abre o "⋯" do 1009, Então o cartão de 220 px mostra "Ver ficha", "Editar" e "Desativar". Dado o diretor, Então mostra só "Ver ficha". O botão "Importar planilha" tem o ícone de seta para cima e só aparece para a admin.

**Perfis e isolamento**
- **CA-14** (manutenção) Dado `edson.pires@exemplo.com.br` (manutenção), Quando abre a lista, Então não há a coluna Linha padrão, o filtro Cliente / linha nem a visão "Reservas livres"; o "8 anos" do 1002 aparece em cinza; e a resposta da API da lista não tem linha, cliente nem idade máxima em nenhum ônibus. Os contadores e as demais colunas são iguais aos do diretor.
- **CA-15** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Então veem a lista igual à do diretor. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então a API da lista responde 403, como hoje.
- **CA-16** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um ônibus de prefixo "1001", e só A com linha, escala padrão, contrato com idade máxima, viagem de hoje em andamento com o 1001, OS que impede rodar num segundo ônibus e documento vencido, Quando um usuário de B abre a lista, Então o 1001 de B aparece como "✓ Pronto para rodar" e "Reserva", sem próximo vencimento de A, e os contadores de B não contam nada de A. A resposta da API de B não contém nenhum id, número de viagem, linha ou cliente de A.

**Estados e visual**
- **CA-17** (estados) Dado uma resposta lenta, Então aparecem os 5 contadores-esqueleto e as linhas-esqueleto. Dado erro da API, Então aparece "Não foi possível carregar os ônibus. Verifique sua conexão e tente de novo." com "Tentar de novo". Dado uma empresa sem ônibus, Então aparece "Nenhum ônibus cadastrado ainda.", com "Importar planilha" e "Novo ônibus" só para o administrador. _(teste de componente)_
- **CA-18** (comparação visual) Dado a lista aberta em 1440×900 pelo diretor, com os filtros abertos e o menu Situação aberto, Quando a captura do app é posta ao lado da captura do `Cadastros-Onibus.dc.html` no mesmo estado, Então cabeçalho, contadores, barra de busca, interruptor, chips, menu do chip, Visões salvas, filtros ativos, tabela, chips de situação, notas e paginação seguem o design. **Diferenças aceitas:**
  - fonte Poppins e vermelho da marca #E11D2E;
  - sem o selo "dados de exemplo" e sem o "Relógio da demo";
  - sem a coluna de seleção nem a barra "Exportar Excel / Exportar PDF";
  - sem o selo "novo" no prefixo e sem "Excluir" no menu;
  - placas, km, modelos e notas vêm do seed, e não do protótipo (005, P-1); as notas inventadas do protótipo ("consumo caiu 18%", "cobrindo a linha 302 hoje", "completa 8 anos — limite da Pedra Alta") não aparecem;
  - nome completo do cliente ("Mineração Pedra Alta (101–104)") no lugar do apelido;
  - a opção "Sem data" no filtro Documentos;
  - a casca segue a 038.

**Não se aplica nesta demanda:** auditoria (só leitura; nada é gravado); sem conexão do app do motorista.

## Dados de teste
| Registro | Usado em |
|---|---|
| 1001, 1002, 1003, 1017: viagens `V-20261006-010`, `-011`, `-012` e `-014` em andamento | CA-1 a CA-3, CA-11 |
| 1009: OS-0241 (impede rodar, aberta 06/10 05:40) | CA-2, CA-11, CA-13 |
| 1015: OS-0238 (em execução, aberta 05/10 08:00); revisão de freios vencida há 150 km | CA-2, CA-5, CA-11 |
| 1011: licença de fretamento vencida em 30/09/2026 (011a) | CA-2, CA-5, CA-10, CA-11 |
| 1003: seguro em 15/10/2026; alinhamento vencido há 1.200 km | CA-5, CA-11 |
| 1006 (aferição em 28/10/2026) e 1014 (CRLV em 31/10/2026) | CA-6, CA-7, CA-11 |
| 1005: troca de óleo faltando 420 km; OS-0240 aberta | CA-5, CA-6 |
| 1008 (OS-0236, aguardando peça, não impede) e 1017 (OS-0239 aberta, não impede) | CA-6, CA-8, CA-12 |
| Contratos: Pedra Alta 8 anos, Vertente 10, Ferrovale 10, Atlas 6, Vida Plena 7 | CA-4, CA-6 |
| Escala padrão (014b): reservas 1007, 1008, 1010, 1011, 1015 e 1018 | CA-4, CA-6, CA-7, CA-12 |

Usuários do seed: Sr. Lessa (diretor), Marcela Bastos (administrador), Patrícia Moura (administrativo), Júlio Ramos (tráfego), Edson Pires (manutenção), Renata Duarte (cliente). Empresas A e B e o motorista: criados no teste.

## Fora do escopo
- **Seleção de linhas e exportação** em Excel e PDF (005, "Fora do escopo"; demanda futura de exportar listas).
- **Selo "novo"** no prefixo e **"Excluir"** no menu (006 RN-29 e P-6).
- **Editar a linha padrão** do ônibus (depende de editar a escala padrão, 014c).
- **Criar, renomear ou apagar** visões salvas.
- **Fotos** reais na coluna Foto (demanda futura de fotos do ônibus).
- Notas do protótipo sem dado por trás (consumo, "cobrindo a linha", "completa N anos").
- Ficha, abas, painel, modais e importação (037b e 037c); casca (038).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) A manutenção não vê linhas nem contratos (014b RN-3). Por isso a proposta tira dela a coluna Linha padrão, o filtro Cliente / linha e a visão "Reservas livres" (RN-18). Prefere mostrar a linha padrão também para a manutenção, por ser informação da frota? — quem responde: Isabela. **Proposta:** não mostrar, como está na RN-18.
- [ ] **P-2** (bloqueante? não) O design soma o ônibus com documento "sem data" na opção "Vence em até 30 dias". A proposta separa em "Sem data" (RN-8), para o filtro não misturar duas coisas. De acordo? — quem responde: Isabela. **Proposta:** sim.

## Notas do analista
- **Divisão da tela** (a tela inteira passa de 3 dias):
  - **037a (esta):** a lista;
  - **037b:** a ficha (cabeçalho, ações, barra de abas, Resumo com os cartões e as exigências do cliente, aba Viagens);
  - **037c:** aba Problemas, abas Documentos e Manutenção no desenho do design, painel Novo / Editar, modais e importação.

  As três podem ser feitas em qualquer ordem depois desta, porque a 037b e a 037c usam os campos de leitura da RN-19.
- **Tamanho estimado:** M, cerca de 3 dias: 1 dia de API (campos de leitura em lote) e 2 de tela. Se apertar, cortes nesta ordem, cada um virando demanda própria: (1) visões salvas (RN-9, CA-7); (2) filtro Manutenção (parte da RN-8); (3) "Só com pendência" (RN-7, CA-8).
- **Testes de outras demandas que mudam:** 005 CA-3, CA-5, CA-9 e CA-14 (contadores por tipo e chip por filtro); 006 CA-1 (chip "Na frota"); 011a CA-11 ("licença de fretamento venceu em 30/09" vira "venceu há 6 dias"; contador "18 na frota"); os testes do polimento da 024 ("Próxima ·"); os da 019a que abrem `?situacao=frota`.
- **"Em viagem"** usa o status gravado da viagem, como a 015b. Com o relógio real, depois de 06/10/2026, o seed não tem viagem em andamento, e a demo mostra 0 em viagem (011a P-6: sem "relógio da demo").
- **Ligação:** 038 (casca); 033a (sino e número de Alertas no menu); 035 (a faixa de atenção pode mudar o "30").

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend (sem migração):** `GET /api/onibus` ganha, por ônibus, campos de leitura calculados na hora, num lugar só (`frota/internal/SituacaoDaLista`): `situacao` (RN-2), `viagemEmAndamento`, `linhaPadrao` (nula para a manutenção), `proximoVencimento`, `documentos` (o pior: vencido > sem data > vencendo > em dia), `manutencao` (preventiva vencida/próxima, consertos abertos) e `problemaEmAberto`; a passagem pela oficina ganha a `abertura`. A faixa de atenção da empresa vai no cabeçalho `X-Faixa-Atencao-Dias` da mesma resposta (a lista continua um vetor, sem quebrar quem já a usa).
- **Consultas em lote nas APIs públicas** (uma por módulo, nunca uma por ônibus): `ViagensDaEmpresa.doDia` (já existe); `LinhasDaEmpresa.linhasDosVeiculos()` (escala padrão); `ContratosDaEmpresa.idadesMaximas()`; `DocumentosDosDonos.listarDeVarios()` e `faixas()`; `ManutencaoDaFrota.resumo()` (nova interface pública da manutenção); `ProblemasQueImpedemRodar.veiculosComProblemaEmAberto()`; `OnibusNaOficina.Passagem.abertura`.
- **Frontend:** `frota/lista-de-onibus.*` reescrita no desenho do design (contadores, interruptor "Só com pendência", 7 filtros, Visões salvas, chip por valor, colunas Foto, Linha padrão e Próximo vencimento, menu de 220 px); `estado-da-lista.ts` guarda também a pendência; `documento.ts` (`notaDoParado` com "venceu há N dias"); novos tokens de cor em `styles.scss`. A manutenção não recebe a coluna, o filtro nem a visão de linha.
- **Testes:** integração com o seed (relógio 06/10/2026 06:40) para CA-1 a CA-15 no backend; isolamento A/B (CA-16); testes de componente do Angular para a tela (CA-1 a CA-17); os testes antigos da lista (005, 006, 011a, 012, 019a, 024) mudam só onde a demanda manda.
- **Riscos:** a 038 mexe numa linha do `lista-de-onibus.scss` (selo do botão Filtros); "Em viagem" depende do status gravado da viagem (sem relógio da demo, a lista real mostra 0 em viagem fora de 06/10/2026).
## Notas do dev
Branch: `demanda/037a-onibus-lista-fiel-ao-design`. Sem migração.

**Como testar manualmente**
1. Suba o ambiente local com o seed e entre como `diretor.lessa@exemplo.com.br`. Abra Cadastros › Ônibus.
2. Confira os cinco contadores, os chips de situação com as notas, as colunas Foto, Linha padrão e Próximo vencimento, e a Próxima preventiva sem o "Próxima ·".
3. Clique em "4 em viagem agora" e depois em "N ônibus". Abra "Filtros" e confira os sete chips, os menus com contagem e as três visões salvas. Ligue "Só com pendência". Remova chips pelo "×" e use "Limpar filtros".
4. Entre como `edson.pires@exemplo.com.br` (manutenção): sem a coluna Linha padrão, sem o filtro Cliente / linha e sem "Reservas livres". Entre como `marcela.bastos@exemplo.com.br` e abra o "⋯".
5. "Em viagem" usa o status gravado da viagem de hoje. O seed grava as viagens no dia da subida (placeholder `diaDaMassa`), então os quatro em viagem aparecem em qualquer dia. As notas "venceu há N dias" e "desde" usam o relógio real.

**Decisões**
- **Um lugar decide a situação:** `frota/internal/SituacaoDaLista` calcula, na leitura, a situação do dia (RN-2), a viagem em andamento, a linha padrão, o próximo vencimento, o pior documento, a manutenção e o problema em aberto. A tela só mostra o que a API manda.
- **Leitura em lote, pelas APIs públicas:** cada módulo é lido uma vez para a frota inteira. Métodos novos: `LinhasDaEmpresa.linhasDosVeiculos()`, `ContratosDaEmpresa.idadesMaximas()`, `DocumentosDosDonos.listarDeVarios()` e `faixas()`, `ProblemasQueImpedemRodar.veiculosComProblemaEmAberto()` e a interface nova `manutencao.ManutencaoDaFrota` (preventiva vencida e próxima, consertos abertos). `OnibusNaOficina.Passagem` ganhou a `abertura`, para a nota "desde".
- **Faixa de atenção:** vai no cabeçalho `X-Faixa-Atencao-Dias` da própria `GET /api/onibus`. Assim a lista continua um vetor, e quem já a usa (painel de nova OS, testes) não muda. Sem o cabeçalho, a tela usa 30.
- **Manutenção (P-1, proposta adotada):** a API não manda `linhaPadrao` nem `viagemEmAndamento` para ela. A tela esconde a coluna, o filtro e a visão, e a idade fica sempre cinza. A situação "Em viagem" continua, porque é calculada no servidor.
- **"Sem data" (P-2, proposta adotada):** é a quarta opção de Documentos. Vale para os tipos ativos do ônibus, como a aba Documentos da ficha (RN-13).
- **Opções de Cliente / linha:** saem dos clientes das linhas padrão da frota, com a faixa de códigos de todas as linhas do cliente (vinda da API). Um cliente sem nenhum ônibus na escala padrão não aparece como opção. Com o seed, os cinco aparecem.
- **Nota do parado:** a lista de motoristas continua com "venceu em dd/mm". A lista de ônibus usa a função nova `notaDoParadoHaDias` ("venceu há N dias").
- **Tabela em grade:** cada linha é um grid com as larguras do design, sem a coluna de seleção, e os elementos `table`/`tr`/`td` levam os papéis explícitos. A Situação tem 184 px, e não 168: com a Poppins, o chip "Parado (documento)" não cabe em 168. A largura mínima é a soma das colunas (1.368 px; 1.260 px sem a Linha padrão), porque os 1.290 px do arquivo não cabem as colunas dele, e a linha passava da tabela na rolagem lateral.
- **Tokens novos** em `styles.scss` (`--mv-onibus-*`, `--mv-lista-interruptor-desligado`, `--mv-lista-botao-hover`, `--mv-lista-mais-hover`, `--mv-sombra-menu-da-lista`). O selo de Filtros (texto branco) e o ponto do contador de parados usam `--mv-cor-marca` (#E11D2E). "Limpar filtros", texto vermelho sobre fundo claro, usa o tom da casca da 038 (`--mv-menu-ativo-texto`, #C8152A, 5,1:1), com #A50F20 no hover.
- **Testes antigos que mudaram, como a demanda manda:** 005 (CA-3, CA-4, CA-5, CA-7, CA-14, CA-17), 006 (CA-1), 011a (CA-11, CA-12 e as regras da nota), polimento da 024 (oficina e preventiva) e 019a (fixture). Os ponta a ponta que conferiam "na frota", "4 micros", "venceu em 30/09" e "Na frota" na lista (`e2e/onibus*.spec.ts`, `e2e/documentos-onibus.spec.ts` e os dois da 011a em `e2e-qa`) passaram a conferir os textos novos. Não rodei os ponta a ponta.

**Comparação visual (CA-18)** — `docs/qa/capturas/037a/design.png` e `app.png`, em 1440 px, com os filtros abertos e o menu Situação aberto (respostas falsas tiradas da API com o seed, relógio em 06/10/2026 06:40). Além das diferenças aceitas, sobram:
- "Importar planilha" e "Novo ônibus" não aparecem na captura do app porque ela foi tirada como diretor (só a admin vê os dois, 006 RN-5).
- Com a Poppins, mais larga, os títulos "Linha padrão" e "Próxima preventiva" quebram em duas linhas, e a Situação tem 16 px a mais (ver acima).
- O campo de busca do menu do chip tem o contorno de foco no vermelho da marca, e não grafite. É o componente comum de filtros (005), que esta demanda não muda.
- A casca (menu e topo) é a da 038, que entrou na main antes deste PR.

**Débitos**
- Cliente sem ônibus na escala padrão não vira opção do filtro Cliente / linha (ver Decisões).
- Os códigos de linha são comparados como texto ("101" < "99"). Vale para o seed, que só tem códigos de três dígitos.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/037a-onibus-lista-fiel-ao-design.md`.
