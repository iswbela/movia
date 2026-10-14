---
id: 023
titulo: Ocorrências só para ver
status: concluida
trilha: rapida
depende_de: [018a, 019a, 005, 013a]
telas: ["PROMPT-DESIGN B3 Ocorrências (lista) e §11 Ocorrências", "Painel v2.dc.html: cartão Alertas e ocorrências e item de quebra em Precisa de você agora (A1)", "padrão de lista e painel lateral da casca (Viagens, 018a)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: V23
criada_em: 2026-10-09
---

# 023 — Ocorrências só para ver

## Objetivo
A gestão abre "Ocorrências" e consulta o que aconteceu nas viagens e com os ônibus (atraso, quebra, passageiro, avaria, objeto esquecido), com filtros e o histórico de cada uma. A Home passa a mostrar as ocorrências abertas e a quebra em tratamento. Nada é alterado.

## O que a tela mostra
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, `movia.dia_da_massa` = 06/10/2026, como na 018a).
- **Seed** (`scripts/gerar_seed_ocorrencias.py`, ids `uuid5`, empresa IML): as 6 `ocorrencias` da massa e os 9 eventos de histórico, com datas relativas a D e as horas da massa. As ligações:

  | Ocorrência | Viagem | Ônibus | Motorista |
  |---|---|---|---|
  | OC-0406 | 004 | 1002 | Gustavo Araújo |
  | OC-0405 | 007 | 1009 | Vinícius Lima |
  | OC-0404 | 002 | 1013 | Kátia Dias |
  | OC-0403 | — | 1003 | — |
  | OC-0402 | — | 1006 | — |
  | OC-0401 | — | 1001 | — |

  OC-0403 é de D−1, OC-0402 de D−3 e OC-0401 de D−5.
- **Lista** em `/ocorrencias`, no grupo "Operação" do menu (ver 015a), no padrão de lista da casca:
  - colunas: Nº · Quando (dd/mm/aaaa HH:MM) · Tipo · Gravidade · Ônibus · Linha · Viagem · Status · Responsável;
  - ordem: da mais recente para a mais antiga;
  - contador "6 ocorrências · 3 abertas";
  - filtros do B3: Tipo, Gravidade, Status, Ônibus e Linha, com chips removíveis, "Limpar filtros" e os filtros no endereço;
  - status com cor, ícone e texto: Aberta, Em tratamento, Resolvida. Gravidade: Alta, Média, Baixa.
- **Detalhe** em painel lateral com endereço próprio (`/ocorrencias/:id`):
  - nº, tipo, gravidade, status, quando, descrição completa;
  - ônibus (link para a ficha), viagem (link para `/viagens/:id`, "007 · linha 302 · 1º ida"), linha, motorista (link para a ficha) e OS ("OS-0241", em texto);
  - "Registrada por", responsável;
  - **Histórico** em ordem de tempo, com quando, quem e o quê. Na OC-0405, por exemplo, são 4 eventos, de 05:29 a 06:05.
- **Painel da viagem (018a):** a seção "Ocorrências" deixa de ser "Em breve" e lista as ocorrências da viagem (nº, tipo, status e link), ou mostra "Nenhuma ocorrência nesta viagem." [HIPÓTESE no texto].
- **Estados:** carregando (esqueleto); erro ou sem conexão com "Tentar de novo"; empresa sem ocorrências: "Nenhuma ocorrência registrada." [HIPÓTESE]; filtro sem resultado: "Nenhuma ocorrência com esses filtros" e "Limpar filtros"; sem permissão: "Acesso não autorizado" (007).

## Cartão na Home
Contribuição para `GET /api/inicio` (ADR-027):
- **Bloco `BLOCO_OCORRENCIAS`** (lugar `ALERTAS_E_OCORRENCIAS`): "3 ocorrências abertas" (neutro), com link para `/ocorrencias?status=aberta,em_tratamento`. Para a manutenção, conta só o que ela vê (RN-4).
- **Precisa de você agora:** um item por quebra ou acidente não resolvido [HIPÓTESE]. Com a massa, sai só a OC-0405:
  - rótulo "Quebra · em tratamento" e severidade `CRITICO` (laranja, como no design);
  - texto "Ônibus 1009 quebrou na linha 302 às 05:28." [HIPÓTESE: o resumo do design sai de texto livre e não é calculável];
  - ação "Ver ocorrência" e rota `/ocorrencias/<id>` [HIPÓTESE: o design diz "Ver ordem de serviço", que depende da 024];
  - `desde` = data e hora da ocorrência;
  - perfis: os 5 da gestão.

## Regras
- **RN-1** **V23:** a tabela `ocorrencia` tem número ("OC-0406", único por empresa), data e hora, tipo, gravidade, status, descrição, viagem, ônibus e motorista (opcionais), OS (texto), "registrada por" e responsável. A tabela `ocorrencia_evento` guarda quando, quem e o quê. As duas têm `empresa_id`, RLS forçado e índice começando por `empresa_id`. _(fonte: plano §2; massa)_
- **RN-2** **Valores:**
  - tipo: atraso, quebra, acidente, passageiro, avaria e objeto esquecido (glossário do PROMPT-DESIGN §2);
  - gravidade: baixa, média e alta;
  - status: aberta, em tratamento e resolvida.

  "Abertas" quer dizer aberta ou em tratamento: são 3 na massa (OC-0406, OC-0405 e OC-0404), como no painel. _(fonte: massa)_
- **RN-3** **Texto livre nesta fase** [HIPÓTESE]: "registrada por", responsável e o "quem" do histórico ficam como na massa ("motorista (app)", "Júlio Ramos (tráfego)"). A OS também fica como texto, porque a V24 (024) vem depois. Ligar ao usuário e à OS fica para a 023b. A linha sai da viagem; ocorrência sem viagem mostra "—" e não aparece no filtro de linha.
- **RN-4** **Perfis:**
  - administrador, diretor, administrativo e tráfego veem tudo;
  - a manutenção vê só as "ocorrências de veículo", que aqui são as de tipo quebra e avaria (OC-0405 e OC-0402) [HIPÓTESE sobre o PROMPT-DESIGN §3]. Ela não vê o nome do motorista (013a, RN-11), e a viagem aparece sem link (018a, RN-6);
  - motorista e cliente recebem 403.
- **RN-5** O módulo expõe uma consulta pública das ocorrências de uma viagem e de um ônibus, para Viagens (painel), Relatórios (029) e a ficha do ônibus no futuro.

## Critérios de aceite
- **CA-1** (lista) Dado `diretor.lessa@exemplo.com.br` e o seed em D, Quando abre "Ocorrências", Então vê 6 linhas da OC-0406 à OC-0401 e "6 ocorrências · 3 abertas". A OC-0405 aparece como "06/10/2026 05:28", Quebra, Alta, 1009, linha 302, viagem 007, "Em tratamento" e Júlio Ramos (tráfego).
- **CA-2** (filtros) Dado a lista, Quando filtra Tipo "Atraso", Então vê a OC-0406 e a OC-0401. Quando troca por Ônibus "1009", Então vê só a OC-0405 e o chip "Ônibus: 1009 ×". Quando filtra Linha "302" e Status "Resolvida", Então vê "Nenhuma ocorrência com esses filtros" e "Limpar filtros". Quando reabre o endereço, os filtros continuam.
- **CA-3** (detalhe e histórico) Dado a lista, Quando o diretor clica na OC-0405, Então o painel mostra a descrição completa, o 1009, a viagem 007 (link), Vinícius Lima, "OS-0241" e o histórico com 4 eventos em ordem, de "Ocorrência de quebra registrada (um toque)" até "Passageiros transferidos para o 1007". O endereço abre o painel direto numa aba nova.
- **CA-4** (painel da viagem) Dado o painel da viagem 007 (018a), Então a seção "Ocorrências" lista a OC-0405 com o link. A viagem 001 mostra "Nenhuma ocorrência nesta viagem.".
- **CA-5** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem as 6 ocorrências. Dado `edson.pires@exemplo.com.br` (manutenção), Então vê só a OC-0405 e a OC-0402, sem nome de motorista e sem link de viagem, também pela API. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API da lista e do detalhe, Então recebem 403.
- **CA-6** (isolamento) Dado as empresas A e B criadas no teste, cada uma com uma ocorrência aberta, Quando um usuário de B pede o detalhe da de A, Então recebe 404. A lista, o cartão e "Precisa de você" de B só contam a de B. `CatalogoRlsTest` cobre `ocorrencia` e `ocorrencia_evento`.
- **CA-7** (cartão na Home) Dado o diretor no Início, Então "ocorrências abertas" deixa de ser "Em breve" e mostra "3 ocorrências abertas". Clicar nele abre a lista com OC-0406, OC-0405 e OC-0404. "Precisa de você agora" ganha "Quebra · em tratamento" com "Ônibus 1009 quebrou na linha 302 às 05:28." e "Ver ocorrência". Dado a manutenção, Então vê "1 ocorrência aberta" e o mesmo item. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então vê "0 ocorrências abertas" e nenhum item.
- **CA-8** (seed e estados) Dado o seed local, Então há 6 ocorrências e 9 eventos na IML, 3 delas em D, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo". _(teste de componente)_

## Fora do escopo
- Registrar, editar, atribuir responsável, mudar status, resolver, anexar foto e áudio, "Avisar um problema" e gerar OS a partir da ocorrência: **023b** (onda 5, junto da 016/017).
- Link para a OS e a origem da OS na 024; aba de ocorrências na ficha do ônibus e do motorista; ocorrências pelo app do motorista (fase 2); relatório por cliente (029).
- Exportar Excel e PDF, busca livre e período: 023b ou `docs/polimento.md`. Acabamento: `docs/polimento.md`.

## Notas do analista
- Não há tela de Ocorrências exportada em `docs/design/prototipo/`, e o conector de design não foi usado nesta sessão. A referência é o B3 e a massa. O dev confere o `Mapa.html` e registra as divergências em `docs/polimento.md`.
- A 019a e a 018a deixam "ocorrências abertas" e a seção do painel da viagem como "Em breve". Os testes desses pontos mudam de lado nesta demanda.
- A V23 vem antes da V24 (024). Por isso a OS fica em texto. Se a 024 entrar antes, o dev pode trocar o texto pela referência à OS e registrar a mudança nas notas.

## Plano técnico
- **Migração V23** (`V23__ocorrencias.sql`): `ocorrencia` (número único por empresa, data e hora em `timestamptz`, tipo, gravidade, status, descrição, viagem, ônibus e motorista opcionais, OS em texto, "registrada por" e responsável em texto) e `ocorrencia_evento` (ocorrência, quando, quem, o quê). `empresa_id`, RLS forçado e índices começando por `empresa_id`.
- **Módulo `ocorrencias`** (backend): API pública `OcorrenciasDaEmpresa` (as de uma viagem e as de um ônibus, RN-5); `ServicoDeOcorrencias` com `JdbcClient` na transação da empresa (RLS), com viagem, linha, turno, ônibus e motorista por junção no banco, como na 018a; `GET /api/ocorrencias` (com `?viagem=`) e `GET /api/ocorrencias/{id}` para os 5 perfis da gestão. Para a manutenção, só quebra e avaria, sem motorista e sem o id da viagem (RN-4).
- **Início:** `OcorrenciasNoInicio` acende o bloco `ocorrencias` ("N ocorrências abertas", link para a lista filtrada) e um item "Quebra · em tratamento" por quebra ou acidente não resolvido.
- **Seed:** `scripts/gerar_seed_ocorrencias.py` gera `R__viagens_ficticias_ocorrencias.sql` (o nome faz o Flyway rodá-lo depois do seed das viagens), com datas relativas a D, `${flyway:timestamp}` e upsert por id. As viagens entram pelos ids `uuid5` da 018a, sem mexer no seed de viagens.
- **Frontend:** `ocorrencias/` com a lista (chips Tipo, Gravidade, Status, Ônibus e Linha no endereço, contador) e o painel lateral em `/ocorrencias/:id` com o histórico; item "Ocorrências" no grupo "Operação" do menu; a seção "Ocorrências" do painel da viagem chama `GET /api/ocorrencias?viagem=`.
- **Riscos:** conflito com a 018c no painel da viagem e com Alertas (#22) no menu; testes do "em breve" da 019a e da 018a mudam de lado.

## Notas do dev

**Como testar manualmente**
1. Suba o ambiente local (perfil `local`, com o seed) e entre como `diretor.lessa@exemplo.com.br`.
2. Início: em "Alertas e ocorrências", "3 ocorrências abertas" (abre `/ocorrencias?status=aberta,em_tratamento` com OC-0406, OC-0405 e OC-0404). Em "Precisa de você agora", depois dos bloqueantes, "Quebra · em tratamento" com "Ônibus 1009 quebrou na linha 302 às 05:28." e "Ver ocorrência".
3. Menu "Operação" › "Ocorrências": 6 linhas, "6 ocorrências · 3 abertas". Filtre Tipo "Atraso" (OC-0406 e OC-0401), Ônibus "1009" (OC-0405, chip "Ônibus: 1009 ×"), Linha "302" com Status "Resolvida" ("Nenhuma ocorrência com esses filtros"). Recarregue: os filtros continuam.
4. Clique na OC-0405: descrição, 1009, "007 · linha 302 · 1º ida" (link), Vinícius Lima, OS-0241 e os 4 eventos de 05:29 a 06:05. Copie o endereço numa aba nova: o painel abre direto.
5. Viagens › Hoje › 007: a seção "Ocorrências" mostra a OC-0405 com o link; a 001 mostra "Nenhuma ocorrência nesta viagem.".
6. `edson.pires@exemplo.com.br` (manutenção): só OC-0405 e OC-0402, viagem sem link e motorista "—"; no Início, "1 ocorrência aberta" e o mesmo item.

**Testes por CA**
| CA | Backend | Frontend |
|---|---|---|
| CA-1 | `OcorrenciasComOSeedTest.ca1_seisOcorrenciasDaMaisRecenteParaAMaisAntiga_tresAbertas_eAOC0405ComOsDadosDaMassa` | `ocorrencias.spec.ts` "CA-1"; e2e `ocorrencias.spec.ts` "023 CA-7, CA-1 e CA-3" |
| CA-2 | `OcorrenciasComOSeedTest.ca2_dadosDosFiltros_…` | `ocorrencias.spec.ts` "CA-2" (tipo, ônibus com chip, linha + status sem resultado, endereço, "Limpar filtros") e "CA-2/CA-7" |
| CA-3 | `OcorrenciasComOSeedTest.ca3_detalheDaOC0405ComDescricaoViagemMotoristaOsEHistoricoEmOrdem` | `ocorrencias.spec.ts` "CA-3"; e2e idem (inclui abrir o endereço direto) |
| CA-4 | `OcorrenciasComOSeedTest.ca4_asOcorrenciasDaViagem007ESoAOC0405_a001SemNenhuma` | `viagens.spec.ts` "023 CA-4" (lista com link, erro com "Tentar de novo", "Nenhuma ocorrência nesta viagem.") |
| CA-5 | `OcorrenciasComOSeedTest.ca5_…` (tráfego, administrativo, manutenção e cliente); `OcorrenciasApiTest.ca5_motoristaEClienteRecebem403NaListaENoDetalhe_…` | `ocorrencias.spec.ts` "CA-5" (manutenção e cliente); `casca.spec.ts` "023" |
| CA-6 | `OcorrenciasApiTest.ca6_empresaBNaoVeAOcorrenciaDeA_naListaNoDetalheNoCartaoNemEmPrecisaDeVoce`; `CatalogoRlsTest` com `ocorrencia` e `ocorrencia_evento` | — |
| CA-7 | `OcorrenciasComOSeedTest.ca7_cartaoComTresAbertasEOLink_…`; `InicioComOSeedTest` (ca1, ca2, ca5 e ca6 mudaram de lado) | e2e `ocorrencias.spec.ts` e `inicio.spec.ts` ("3 ocorrências abertas") |
| CA-8 | `OcorrenciasComOSeedTest.ca8_seedTem6OcorrenciasE9EventosNaIml_3EmD`; o script gera o mesmo arquivo (conferido rodando duas vezes: mesmo hash) | `ocorrencias.spec.ts` "CA-8" (esqueleto, erro com "Tentar de novo", empresa sem ocorrências) |

**Decisões**
- **Módulo `ocorrencias`** próprio, com a API pública `OcorrenciasDaEmpresa` (`daViagem`, `doOnibus`, RN-5). Viagem, linha, turno, ônibus e motorista vêm por junção no banco, como na 018a; o módulo não depende do `viagens` em Java, e o `viagens` também não depende dele.
- **Painel da viagem:** a seção chama `GET /api/ocorrencias?viagem=<id>` (que usa a mesma consulta da API pública), em vez de ampliar o detalhe da viagem. Assim o backend de Viagens não muda e a 018c não conflita.
- **Manutenção (RN-4):** filtro no banco por tipo `quebra` e `avaria`; a API devolve `viagemId`, `motoristaId` e `motorista` nulos (o texto da viagem continua). Detalhe de outra ocorrência: 404.
- **Seed:** `R__viagens_ficticias_ocorrencias.sql`, para o Flyway rodá-lo depois do `R__viagens_ficticias.sql` (ordem pela descrição). As ligações usam os ids `uuid5` da 018a (viagens, veículos e motoristas); o seed de viagens não mudou.
- **Bloco no Início:** o cartão "Alertas e ocorrências" é composto, e a tela mostra só os detalhes dos blocos. Por isso "3 ocorrências abertas" vai como detalhe (neutro, com o link), sem número principal.
- **Item de "Precisa de você":** um por quebra ou acidente não resolvido, severidade `CRITICO`, `desde` = dia da ocorrência (o `Item` do ADR-027 só tem a data). De outro dia, a frase ganha "em dd/mm"; sem linha, sai sem "na linha". O rótulo do acidente é "Acidente · aberta/em tratamento" [HIPÓTESE].
- **Menu:** "Operação" virou grupo só com "Ocorrências" (para os 5 perfis da gestão); a 015a acrescenta "Escala do dia" antes dele.
- **Cores:** status e gravidade com cor, ícone e texto, reaproveitando os tokens de Viagens (sem mexer em `styles.scss`, para não conflitar com Alertas).
- **Migração V23** conferida na origin/main: livre.

**Débitos técnicos**
- "Registrada por", responsável, o "quem" do histórico e a OS ficam em texto (RN-3); ligar ao usuário e à OS na 023b/024.
- A lista não pagina no servidor; com muitas ocorrências, paginar como a 018c.
- Os detalhes de acabamento estão em `docs/polimento.md`.

<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
