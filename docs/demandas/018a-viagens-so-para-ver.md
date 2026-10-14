---
id: 018a
titulo: Viagens só para ver
status: concluida
trilha: rapida
depende_de: [014a, 014b, 019a]
telas: ["PROMPT-DESIGN A3 Viagens (lista) e A4 Viagem (detalhe)", "prompts-design.md, bloco B (Viagens.dc.html no Mapa.html): abas, filtros, tabela e painel Ver", "Painel v2.dc.html, cartão Viagens de hoje (A1)", "PROMPT-DESIGN §11, Painel do dia e Viagens de hoje que já começaram ou têm problema"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V21
criada_em: 2026-10-09
---

# 018a — Viagens só para ver

## Objetivo
O escritório abre "Viagens" e consulta as viagens que já aconteceram, as de hoje e as marcadas, com o detalhe de cada uma, e a Home passa a mostrar o cartão "Viagens de hoje" com a linha do tempo. Tudo só leitura, vindo da massa fictícia.

## O que a tela mostra
Datas do seed relativas a hoje (plano §4): "D" é o dia de hoje em `America/Sao_Paulo`; na massa, D = 06/10/2026.
- **Seed** (`scripts/gerar_seed_viagens.py`, ids `uuid5`, empresa IML):
  - as 53 `viagens_hoje` em D, com status, horários, veículo, motorista, passageiros, km, atraso e observação da massa; a 007 com os 2 `trechos` (1009 de 05:10 a 05:28, km 778.303 → 778.310, "Quebrou no ponto 2"; 1007 de 06:05 a 06:31, km 270.361 → 270.377);
  - as 18 viagens de setembro citadas nas `falhas` das `medicoes` (5 não realizadas e 13 com atraso), em D + (data − 06/10/2026), com data, contrato, linha, turno, sentido, atraso e motivo da massa.
- **Lista** em `/viagens` (item "Viagens" do menu), no padrão de lista da casca:
  - abas **Já aconteceram** (aberta ao entrar pelo menu) · **Hoje** · **Marcadas**, com endereço próprio (`?aba=`);
  - colunas do design: Nº · Data · Saída prevista → real · Cliente / Linha · Turno e sentido · Ônibus · Motorista · Passageiros (embarcados/previstos) · Status · Atraso · ícone de problema;
  - filtros principais: busca ("Buscar por nº da viagem, linha, motorista ou ônibus"), Cliente, Linha, Status e "Só com problema"; período (de/até) só em Já aconteceram e Marcadas; chips removíveis e "Limpar filtros"; filtros no endereço;
  - aba Hoje com os indicadores "53 viagens · 10 concluídas · 4 em andamento · 39 programadas · 2 atrasadas", que respeitam os filtros.
- **Detalhe** em painel lateral, como o da Frota, com endereço próprio:
  - cabeçalho com nº, data, status, atraso e o selo "Extra" (053);
  - contrato e cliente, linha (link para a ficha da linha), turno e sentido; horários previstos e reais;
  - ônibus e motorista (links para as fichas); na 007, os dois trechos com veículo, horário, km e observação;
  - passageiros embarcados/previstos; km previsto, inicial, final e rodado; observação e motivo;
  - pontos de embarque da linha, em ordem, pela `LinhasDaEmpresa`;
  - "Em breve", sem número: lista de passageiros (022), checklist, ocorrências (023), mapa (025) e histórico de alterações (018b).
- **Estados:** carregando (esqueleto); erro ou sem conexão com "Tentar de novo"; aba sem viagens: "Nenhuma viagem marcada." (Marcadas), "Nenhuma viagem hoje." e "Nenhuma viagem registrada." [HIPÓTESE nos textos]; filtro sem resultado: "Nenhuma viagem com esses filtros" e "Limpar filtros" (design).

## Cartão na Home
Contribuição para `GET /api/inicio`, lugar `viagens-de-hoje`, bloco `viagens` (`LugaresDoInicio`):
- principal "53"; detalhes "10 concluídas" (verde), "4 em andamento" (azul), "39 programadas" (neutro) e "2 atrasadas acima da tolerância" (vermelho), cada um com o link para `/viagens?aba=hoje&status=<status>` ou `/viagens?aba=hoje&problema=atraso`;
- **linha do tempo** de 04h a 01h: uma barra por viagem de hoje na saída prevista, verde (concluída no horário), azul (em andamento), cinza (programada) ou vermelha (atraso acima da tolerância), e a marca "agora · HH:MM" pela hora da resposta;
- legenda: "Barras vermelhas: viagens com atraso acima da tolerância." [HIPÓTESE: o design fala em conflito na escala, que só existe na 015a, e ela amplia a legenda].
- Nenhum item em "Precisa de você agora".

## Regras
- **RN-1** `viagem` e `viagem_trecho` são tabelas de negócio, com `empresa_id`, RLS forçado e índice começando por `empresa_id`. O número da viagem é único por empresa e dia e aparece como "007"; o código "V-AAAAMMDD-NNN" sai da data e do número. _(fonte: plano §2; massa)_
- **RN-2** Status gravado: Programada, Em andamento, Concluída, Cancelada ou Não realizada. O atraso é um selo sobre o status, não um status. A tela mostra a Concluída como "No horário" (verde) ou "Atrasada" (laranja), como no design. _(fonte: HANDOFF §6, regra 6; prompts-design B5)_
- **RN-3** "Acima da tolerância" = atraso maior que a tolerância do contrato (`ContratosDaEmpresa`, `toleranciaAtrasoMin`): 004 (14 min, tolerância 10) e 007 (41 min, tolerância 10). O atraso é o da massa, gravado, e não é recalculado. "Só com problema" = atraso acima da tolerância ou não realizada. _(fonte: HANDOFF §6, regra 6; massa; [HIPÓTESE] no atraso gravado)_
- **RN-4** As abas separam pela data da viagem: antes de D, D e depois de D [HIPÓTESE]. Hoje ordena pela saída prevista; Já aconteceram, da mais recente para a mais antiga; Marcadas, da mais próxima para a mais distante [HIPÓTESE].
- **RN-5** Nada de dado inventado: das viagens de setembro, a massa não traz veículo, motorista, passageiros, km nem horário real, e a tela mostra "—". Os horários previstos delas vêm da viagem de hoje com a mesma linha, turno e sentido [HIPÓTESE]. O seed não cria viagens marcadas, porque a massa não tem nenhuma [HIPÓTESE].
- **RN-6** Quem vê: `administrador`, `diretor`, `administrativo` e `trafego`. `manutencao`, `motorista` e `cliente` recebem 403, e o item do menu não aparece para a manutenção. No Início, a manutenção vê o cartão com os números, sem link [HIPÓTESE]. _(fonte: PROMPT-DESIGN §3; 019a, RN-3)_
- **RN-7** O módulo `viagens` expõe uma consulta pública das viagens de um dia e de uma viagem, para Escala (015a), Ocorrências (023), Mapa (025) e Medições (026). Para a linha do tempo, que não cabe no `Bloco` de hoje, o dev amplia o contrato do ADR-027 ou cria uma rota do próprio módulo, e registra a escolha no ADR-027.
- **RN-8** Os status não mudam com o relógio: são os do seed. A marca do "agora" usa a hora real e some fora das 04h às 01h [HIPÓTESE].

## Critérios de aceite
Dados: seed local da IML, com D = hoje. Os exemplos usam D = 06/10/2026.
- **CA-1** (Hoje) Dado `diretor.lessa@exemplo.com.br`, Quando abre Viagens e clica em Hoje, Então vê 53 viagens pela saída prevista, os indicadores 53 · 10 · 4 · 39 · 2, e a linha da 007 mostra "05:10 → 05:10", Metalúrgica Ferrovale / 302, "1º · ida", 1007, Vinícius Lima, 32/36, "Atrasada" e 41 min.
- **CA-2** (Já aconteceram e Marcadas) Dado o mesmo diretor, Quando entra em Viagens pelo menu, Então a aba Já aconteceram vem aberta com 18 viagens, de D−6 a D−34, das quais 5 "Não realizada" com o motivo e 13 "Atrasada", com "—" onde a massa não tem dado. Quando clica em Marcadas, Então vê "Nenhuma viagem marcada.".
- **CA-3** (filtros) Dado a aba Hoje, Quando filtra Cliente "Mineração Pedra Alta", Então vê 24 viagens, o chip "Cliente: Mineração Pedra Alta ×" e os indicadores recalculados. Quando liga "Só com problema" sem o cliente, Então vê só a 004 e a 007. Quando busca "1009", Então vê a 031, a 034 e a 051 (a busca olha o ônibus da viagem, não os trechos [HIPÓTESE]). Quando busca "9999", Então vê "Nenhuma viagem com esses filtros" com "Limpar filtros".
- **CA-4** (detalhe) Dado a aba Hoje, Quando o diretor clica na 007, Então o painel mostra "Concluída", "Atrasada · 41 min", os dois trechos (1009 com "Quebrou no ponto 2", 1007), 32/36 passageiros, a observação da quebra, os 5 pontos da linha 302 em ordem e "Em breve" em passageiros, checklist, ocorrências, mapa e histórico. Quando clica na 053, Então vê o selo "Extra" e a observação do e-mail de 05/10.
- **CA-5** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem a lista e o detalhe. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API da lista e do detalhe, Então recebem 403, e a manutenção não vê o item "Viagens" no menu.
- **CA-6** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com uma viagem em D, Quando um usuário de B pede o detalhe da viagem de A, Então recebe 404; a lista de B e o cartão do Início de B só contam a viagem de B. `CatalogoRlsTest` cobre `viagem` e `viagem_trecho`.
- **CA-7** (cartão na Home) Dado o diretor no Início, Então o cartão "Viagens de hoje" deixa de ser "Em breve" e mostra 53, "10 concluídas", "4 em andamento", "39 programadas", "2 atrasadas acima da tolerância" e a linha do tempo com 53 barras (8 verdes, 2 vermelhas, 4 azuis e 39 cinza). Quando clica em "2 atrasadas acima da tolerância", Então abre a aba Hoje só com a 004 e a 007. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então o cartão mostra 0 e nenhuma barra.
- **CA-8** (seed e estados) Dado o seed local, Então há 71 viagens e 2 trechos na IML, 53 delas em D, e o script gera o mesmo arquivo de novo. Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha, Então aparece o erro com "Tentar de novo". _(teste de componente)_

## Fora do escopo
- Nova viagem, editar, corrigir, duplicar, cancelar, excluir, marcar como não realizada e ações em lote: **018b**.
- Gráficos e indicadores de Já aconteceram e Marcadas, visões salvas, ordenação por coluna, exportar Excel/PDF e os filtros Turno, Sentido, Tipo, Motorista e Ônibus: 018b ou `docs/polimento.md`.
- Conflitos da escala e barras vermelhas por conflito (015a), ocorrências (023), posição e mapa (025), lista nominal de passageiros (022), checklist e eventos do app do motorista (fase 2), glosas (026).
- Status que mudam sozinhos com o relógio e atualização automática.
- Acabamento: `docs/polimento.md`.

## Notas do analista
- O conector de design não estava disponível: as referências foram o `Painel v2.dc.html`, o bloco B de `prompts-design.md` e o PROMPT-DESIGN. O dev confere `Mapa.html` e registra divergências em `docs/polimento.md`.
- Pela massa, a aba Já aconteceram só tem viagens com problema (as das glosas de setembro), e Marcadas fica vazia. Se a Isabela quiser as abas cheias, o caminho é uma demanda que gere a massa de viagens regulares (por exemplo, copiar a escala padrão para os dias passados e futuros), e não inventar números aqui.
- A 019a, CA-2, passa a não valer para o cartão 1: o teste dela é ajustado nesta demanda.
- Sinal para a 026: as viagens de setembro entram com datas relativas a D, e as medições terão de seguir a mesma regra para continuarem casando com elas.

## Plano técnico
- **Migração V21** (`V21__viagens.sql`): `viagem` (data, número único por empresa e dia, contrato, linha, turno, sentido, tipo, status, saídas e chegadas previstas e reais em `timestamptz`, veículo, motorista, passageiros, km, atraso, observação e motivo) e `viagem_trecho` (viagem, ordem, veículo, início, fim, km e observação). `empresa_id`, RLS forçado e índices começando por `empresa_id`.
- **Módulo `viagens`** (backend): API pública `ViagensDaEmpresa` (viagens de um dia e uma viagem) para 015a, 023, 025 e 026; `ServicoDeViagens` com `JdbcClient` na transação da empresa (RLS); tolerância pela `ContratosDaEmpresa` e pontos pela `LinhasDaEmpresa`; `GET /api/viagens?aba=` e `GET /api/viagens/{id}` para administrador, diretor, administrativo e tráfego.
- **Início:** `ViagensNoInicio` acende o bloco `viagens`. O `Bloco` do ADR-027 ganha o campo opcional `linhaDoTempo` (marcas com hora e severidade) e a `Severidade` ganha `INFORMATIVO` (azul); registro no ADR-027. Componente `inicio/cartoes/linha-do-tempo.ts`.
- **Seed:** `scripts/gerar_seed_viagens.py` gera `R__viagens_ficticias.sql`, com D = hoje em São Paulo (ou `movia.dia_da_massa`, que os testes fixam em 06/10/2026) e `${flyway:timestamp}` para reaplicar a cada subida e manter as datas relativas a hoje (upsert por id).
- **Frontend:** `viagens/` com a lista (abas, busca, chips, "Só com problema", período, indicadores de Hoje, filtros no endereço) e o painel lateral em `/viagens/:id`; item "Viagens" no menu sem a manutenção.
- **Riscos:** o seed reaplicado sobrescreve alterações locais nas viagens da massa (aceitável no perfil local; revisar na 018b); a mudança no `Bloco` tem construtor compatível para não mexer nas contribuições existentes.

## Notas do dev

**Como testar manualmente**
1. Suba o ambiente local (perfil `local`, com o seed) e entre como `diretor.lessa@exemplo.com.br`.
2. Início: o cartão "Viagens de hoje" mostra 53, os 4 números e a linha do tempo com 53 barras (8 verdes, 2 vermelhas, 4 azuis, 39 cinza). "2 atrasadas acima da tolerância" abre `/viagens?aba=hoje&problema=atraso` com a 004 e a 007.
3. Menu "Viagens": abre em Já aconteceram (18 viagens de setembro, com "—" onde a massa não tem dado); Marcadas mostra "Nenhuma viagem marcada.".
4. Aba Hoje: indicadores "53 viagens · 10 concluídas · 4 em andamento · 39 programadas · 2 atrasadas"; filtre Cliente, ligue "Só com problema", busque "1009" e "9999".
5. Clique na 007: painel com "Concluída", "Atrasada · 41 min", os 2 trechos, 32/36, km rodado 23 (soma dos trechos), os 5 pontos e o "Em breve". A 053 tem o selo "Extra".
6. Entre como `edson.pires@exemplo.com.br` (manutenção): sem o item Viagens; no Início, os números sem link.

**Testes por CA**
| CA | Backend | Frontend |
|---|---|---|
| CA-1 | `ViagensComOSeedTest.ca1_hojeTem53ViagensPelaSaidaPrevistaEA007ComOsDadosDaMassa` | `viagens.spec.ts` "CA-1"; e2e `viagens.spec.ts` "018a CA-1, CA-2 e CA-4" |
| CA-2 | `ViagensComOSeedTest.ca2_jaAconteceramTemAs18DeSetembro_eMarcadasVazia` | `viagens.spec.ts` "CA-2"; e2e idem |
| CA-3 | `ViagensComOSeedTest.ca3_dadosDosFiltros_pedraAlta24_problema004e007_onibus1009` | `viagens.spec.ts` "CA-3" (chip no endereço, indicadores, "Só com problema", busca, sem resultado) |
| CA-4 | `ViagensComOSeedTest.ca4_detalheDa007ComTrechosEPontos_eA053Extra`; `ViagensApiTest.ca4_…` | `viagens.spec.ts` "CA-4" (007 e 053); e2e idem |
| CA-5 | `ViagensApiTest.ca5_trafegoEAdministrativoVeem_manutencaoClienteEMotoristaRecebem403` | `casca.spec.ts` "018a CA-5/RN-6"; `viagens.spec.ts` "CA-5"; e2e "018a CA-5" |
| CA-6 | `ViagensApiTest.ca6_empresaBNaoVeAViagemDeA_naListaNoDetalheNemNoInicio`; `CatalogoRlsTest` com `viagem` e `viagem_trecho` | — |
| CA-7 | `ViagensComOSeedTest.ca7_cartaoViagensDeHojeComNumerosLinksELinhaDoTempo`; `InicioComOSeedTest.ca6_…` (EVS com 0 e sem barras) | `linha-do-tempo.spec.ts`; `inicio.spec.ts` "018a CA-7"; `viagens.spec.ts` "CA-7"; e2e "018a CA-7" |
| CA-8 | `ViagensComOSeedTest.ca8_seedTem71ViagensE2TrechosNaIml_53EmD`; o script gera o mesmo arquivo (conferido rodando duas vezes: mesmo hash) | `viagens.spec.ts` "CA-8" (esqueleto, erro e "Tentar de novo") |

**Decisões**
- **Módulo `viagens`** próprio (não `operacao`), como no plano acelerado e na RN-7. API pública `ViagensDaEmpresa` com `doDia` e `buscar`; as abas usam um método interno do serviço.
- **Datas relativas a hoje:** o seed `R__viagens_ficticias.sql` usa D = hoje em São Paulo, ou `movia.dia_da_massa` quando definido (os testes com o seed fixam 06/10/2026 por `spring.flyway.init-sqls` em `BancoComOSeed`). Tem `${flyway:timestamp}` num comentário para o Flyway reaplicá-lo a cada subida, com upsert pelo id; assim as datas acompanham o dia. A restrição de nº único por empresa e dia é adiável (`DEFERRABLE`) para o deslocamento das datas não colidir no meio do upsert.
- **Horários** gravados como `timestamptz` (instantes) e mostrados em "HH:mm" de Brasília; a chegada pode passar da meia-noite.
- **"Atrasada"** na tela = concluída com atraso acima da tolerância do contrato; com atraso dentro da tolerância, "No horário" e o atraso na coluna. No painel, o status gravado ("Concluída") e o selo do atraso aparecem separados (RN-2).
- **Linha do tempo:** ampliação do `Bloco` do ADR-027 (campo `linhaDoTempo` e severidade `INFORMATIVO`), registrada no ADR. A não realizada também ganha barra vermelha.
- **Km rodado:** final − inicial; sem eles, a soma dos trechos (007: 7 + 16 = 23 km).
- **Busca** por nº, linha, motorista e ônibus da viagem (não olha os trechos nem o código "V-…").
- **"Só com problema"** vai para o endereço como `problema=sim`; o link do Início usa `problema=atraso` (só o atraso acima da tolerância), com o chip "Atraso acima da tolerância".
- A 019a, CA-2: o teste do "em breve" deixou de incluir "viagens" (backend e ponta a ponta).

**Débitos técnicos**
- O seed reaplicado a cada subida sobrescreve, no ambiente local, alterações feitas nas viagens da massa. Rever na 018b, quando houver edição.
- Os nomes de contrato, cliente, linha, turno, ônibus e motorista vêm por junção no banco, como nas linhas (014b); quando houver consultas públicas por id, trocar.
- A tolerância é buscada pela `ContratosDaEmpresa.buscar` uma vez por contrato em cada chamada (5 contratos na IML).
- Os detalhes de acabamento estão em `docs/polimento.md`.

<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
