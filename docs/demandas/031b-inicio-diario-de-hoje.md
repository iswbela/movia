---
id: 031b
titulo: Ver no Início o "Diário de hoje", com o que aconteceu na operação desde a madrugada
status: em_revisao
prioridade: MVP
depende_de: [031, 018a, 023, 024, 016b, 015b, 015c]
telas: ["docs/design/atual/Home v2.dc.html (seção 'Diário de hoje', dentro do quadro de 'Agora na operação', e o `diario` do script)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 031b — Ver no Início o "Diário de hoje"

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 031 leva o Início ao Home v2 e deixa o "Diário de hoje" no lugar do design, com "Em breve". No design, o diário é a linha do tempo do dia: o que quebrou, o que atrasou, o que foi para a oficina, o que foi trocado e o que um passageiro causou, com a hora e um selo de situação ("Problema", "Em andamento", "Resolvido", "Atraso", "Registrado", "Enviado"). Hoje esses fatos estão espalhados em Ocorrências, Manutenção, Viagens, avisos e Escala, e o diretor só sabe do conjunto pelo WhatsApp (HANDOFF §2). Esta demanda junta os fatos que **já estão gravados**, sem criar dado novo.

## Objetivo
Quem abre o Início vê, abaixo de "Agora na operação", a lista do que aconteceu hoje, do mais recente para o mais antigo, cada linha com o ícone, o fato em uma frase, o selo e "Hoje, HH:MM".

## Histórias
- Como diretor, quero ver em uma lista o que aconteceu desde as 4h, para não depender do grupo de WhatsApp.
- Como manutenção, quero ver no diário os consertos abertos e as quebras de ônibus, sem nada de motorista.

## Regras de negócio
- **RN-1** **Linha do diário** (design Home v2): ícone redondo de 36 px com a cor do tipo, a frase com o começo em **negrito** e o resto em cinza, o selo e a hora "Hoje, 06:31" à direita, com as colunas, a linha divisória e os tamanhos do design. As linhas não são links, como no design. _(fonte: design Home v2)_
- **RN-2** **Fontes e textos.** Cada módulo contribui com os fatos de hoje (00:00 até agora, `America/Sao_Paulo`) pelo contrato do Início (ADR-027, mais uma ampliação, decisão do dev). Nada é gravado:

  | Fato | Hora | Negrito | Cinza | Ícone (fundo) | Selo |
  |---|---|---|---|---|---|
  | viagem concluída hoje acima da tolerância (018a) | chegada real | "Linha 302" | "chegou 41 min atrasada" (minutos = chegada real − chegada prevista) | relógio (laranja) | "Atraso" (laranja) |
  | OS aberta hoje (024) | abertura | corretiva: "Conserto do 1009"; preventiva: "Revisão do 1015" | "aberto na oficina" / "aberta na oficina" | chave (azul) | aberta, em diagnóstico, aguardando peça ou em execução: "Em andamento" (azul); concluída: "Resolvido" (verde); cancelada: "Cancelado" (cinza) |
  | ocorrência de quebra ou acidente registrada hoje (023) | data e hora da ocorrência | "Ônibus 1009" (sem ônibus: "Quebra" ou "Acidente") | "quebrou na linha 302" / "se envolveu num acidente na linha 302" (sem linha, sem "na linha …") | alerta (vermelho) | não resolvida: "Problema" (vermelho); resolvida: "Resolvido" (verde) |
  | outra ocorrência registrada hoje (passageiro, avaria, objeto esquecido, atraso sem viagem) | data e hora | o tipo: "Passageiro", "Avaria", "Objeto esquecido", "Atraso" | "ocorrência registrada na linha 201" (sem linha: "ocorrência registrada") | pessoa (cinza) | aberta: "Registrado" (cinza); em tratamento: "Em andamento" (azul); resolvida: "Resolvido" (verde) |
  | problema avisado hoje (016b) | avisada em | "Micro 1014" ou "Thiago Santos" | "pneu furado, não roda" / "faltou" (a categoria em minúsculas e, no ônibus, "não roda" ou "roda") | alerta (vermelho) | aberta: "Problema" (vermelho); em andamento: "Em andamento" (azul); resolvida: "Resolvido" (verde); cancelada: "Cancelado" (cinza) |
  | troca na escala de hoje (015b), uma linha por troca | hora da troca | "Ônibus 1007" ou o nome do motorista | "assume as viagens 031, 034 e 051 da linha 302" (com uma: "assume a viagem 031 da linha 302") | setas (verde) | enviada aos motoristas (015c): "Enviado" (verde); não enviada: "Não enviado" (laranja) |

  A ocorrência de **atraso** ligada a uma viagem que já entra no diário pelo atraso não gera linha própria (não repetir o mesmo atraso). Os textos livres (descrição da ocorrência, observação da viagem) não entram. _(fonte: design Home v2, `diario` e as linhas fixas; ícones e selos: design; frases sem texto livre: [HIPÓTESE])_
- **RN-3** **Ordem e quantidade:** do mais recente para o mais antigo; empate pela ordem da tabela da RN-2. Mostra as **6** mais recentes (o design mostra 6); com mais, "Ver todas →" (à direita do título, azul, como no design) mostra todas as de hoje na mesma lista e vira "Ver menos". Com 6 ou menos, o link não aparece. Sem nenhuma: "Nada registrado hoje.". _(fonte: design Home v2; "Ver todas" na própria lista e "Ver menos": [HIPÓTESE], o design não diz o destino)_
- **RN-4** **Perfis:** cada fato só aparece para quem vê a fonte: a manutenção não vê trocas de motorista, avisos de motorista nem nome de motorista (013a RN-11, 016b RN-15), nem as trocas da escala (015a RN-8); as ocorrências seguem o que cada perfil vê na lista de Ocorrências (023 RN-4). Cliente e motorista continuam fora (403). _(fonte: demandas citadas)_
- **RN-5** **Isolamento:** tudo na empresa da sessão (RLS); nada de outra empresa entra no diário. _(fonte: ADR-001)_
- **RN-6** O diário entra na mesma chamada `GET /api/inicio`, no lugar "Diário de hoje" (que deixa de vir `emBreve`), e se atualiza junto com o resto a cada minuto. _(fonte: ADR-027)_

## Critérios de aceite
Relógio dos testes: 06/10/2026, 06:40; seed da IML sem alterações.
- **CA-1** (diretor) Dado `diretor.lessa@exemplo.com.br`, Quando abre o Início, Então "Diário de hoje" mostra, nesta ordem:
  1. "**Linha 302** chegou 41 min atrasada", "Atraso", "Hoje, 06:31";
  2. "**Linha 102** chegou 14 min atrasada", "Atraso", "Hoje, 06:04";
  3. "**Conserto do 1009** aberto na oficina", "Em andamento", "Hoje, 05:40";
  4. "**Ônibus 1009** quebrou na linha 302", "Problema", "Hoje, 05:28";
  5. "**Passageiro** ocorrência registrada na linha 201", "Registrado", "Hoje, 04:31".

  A OC-0406 (atraso da viagem 004) não tem linha própria, e "Ver todas →" não aparece (5 linhas).
- **CA-2** (aviso e troca) Dado o aviso da 016b CA-1 (micro 1014, pneu furado, não roda) feito às 06:40, Então a primeira linha é "**Micro 1014** pneu furado, não roda", "Problema", "Hoje, 06:40". Dado também a troca da 015b que põe o 1007 nas viagens 031, 034 e 051, ainda não enviada, Então surge "**Ônibus 1007** assume as viagens 031, 034 e 051 da linha 302", "Não enviado"; depois de marcar como enviadas (015c), o selo vira "Enviado". Com 7 linhas, aparecem as 6 mais recentes e "Ver todas →"; ao clicar, aparecem as 7 e o link vira "Ver menos".
- **CA-3** (manutenção) Dado `edson.pires@exemplo.com.br`, Então o diário tem as linhas do CA-1 que ela vê pela lista de Ocorrências (023 RN-4), o conserto do 1009 e os atrasos; com o aviso "Motorista faltou" de Thiago Santos e uma troca de motorista feitos no teste, nenhum dos dois aparece, e a resposta não tem "Thiago".
- **CA-4** (vazio e isolamento) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então o diário mostra "Nada registrado hoje.". Dado as empresas A e B criadas no teste, A com uma ocorrência, uma OS e uma viagem atrasada hoje, Quando o diretor de B abre o Início, Então nenhuma linha de A aparece.
- **CA-5** (ontem não entra) Dado a OS-0240 (aberta em 05/10/2026, 16:10) e a OC-0403 (05/10/2026, 22:41), Então nenhuma das duas está no diário de 06/10.
- **CA-6** (estados) Dado a tela pronta e um fato novo gravado (uma ocorrência registrada no teste), Quando passa um minuto, Então a linha aparece no topo do diário sem o esqueleto. Carregando e erro são os do Início (031, RN-16). _(teste de componente)_
- **CA-7** (visual, 1440 px) Dado o app e o `Home v2.dc.html` lado a lado em 1440 px, Então as linhas do diário (ícone, colunas, negrito, selo e hora) são iguais. **Diferenças aceitas:** Poppins e o vermelho #E11D2E; as frases sem os textos livres do design ("chegou à Ferrovale no reserva 1007", "(trânsito no Anel Rodoviário)", "não ligou no ponto 2 …", "não estava no ponto Bairro Progresso"); a linha "Reserva 1007 saiu da garagem" do design, que não tem fonte (fora do escopo).

**Não se aplica:** auditoria (só leitura); app do motorista; moeda e placa.

## Dados de teste
| Registro | Hora | Usado em |
|---|---|---|
| viagem 007 (linha 302), chegada 06:31, prevista 05:50 | 06:31 | CA-1 |
| viagem 004 (linha 102), chegada 06:04, prevista 05:50; OC-0406 ligada | 06:04 | CA-1 |
| OS-0241 (corretiva, 1009, em diagnóstico), aberta 05:40 | 05:40 | CA-1 |
| OC-0405 (quebra, 1009, linha 302, em tratamento) | 05:28 | CA-1 |
| OC-0404 (passageiro, linha 201, aberta) | 04:31 | CA-1 |
| OS-0240 (05/10, 16:10) e OC-0403 (05/10, 22:41) | ontem | CA-5 |
| micro 1014 e Thiago Santos (avisos da 016b), troca do 1007 (015b) | criados no teste | CA-2, CA-3 |

## Fora do escopo
- Saída de reserva da garagem e outros fatos sem registro estruturado (o "Reserva 1007 saiu da garagem" do design).
- Textos livres (descrição, observação) na frase.
- Link de cada linha para a tela do fato; página própria do diário; dias anteriores.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) "Ver todas →" deve abrir a lista completa do dia no próprio Início (recomendação) ou levar a uma tela própria? — quem responde: Isabela.
- [ ] **P-2** (bloqueante? não) "No resumo do dia, o senhor quer ver também os atrasos pequenos, dentro da tolerância do contrato, ou só os que passaram dela?" — quem responde: diretor do cliente-piloto. Até a resposta, só os acima da tolerância.

## Notas do analista
- **Tamanho:** ~2 dias (cinco fontes, uma ampliação do contrato e a lista na tela).
- **Para o dev:** as trocas e o "enviado" já estão gravados pela 015b/015c (ação de troca e marca de envio); a OS tem a abertura; a ocorrência tem data e hora; a viagem tem as chegadas. Nenhuma migração é esperada; se alguma fonte não tiver a hora gravada, registrar no PR e tirar a fonte desta demanda, sem inventar hora.
- **Ligação:** 031 (o lugar do diário), 016c (resolver o aviso muda o selo para "Resolvido").

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Contrato (ADR-027, mais uma ampliação):** `Contribuicao` ganha a lista `diario` de `Fato` (tipo, quando, destaque, texto, selo, cor do selo, perfis e assunto), com o construtor de 2 campos mantido. O `inicio` monta o bloco `diario` com os fatos de todos os módulos (um bloco tem um dono só): só os de hoje que o perfil vê, sem repetir o mesmo assunto, do mais recente para o mais antigo e, na mesma hora, pela ordem da tabela da RN-2 (`TipoDoFato`). `BlocoDoCartao` ganha o campo `diario` (linhas com hora, tipo, destaque, texto, selo e cor); o bloco deixa de vir `emBreve`.
- **Módulos (cada um lê o que já grava):** `ViagensNoInicio` (concluídas com a chegada real hoje e acima da tolerância; minutos = chegada real − prevista), `ManutencaoNoInicio` (novo; OS abertas hoje), `OcorrenciasNoInicio` (as de hoje, com o filtro da manutenção da 023 e o status do aviso ligado da 016c), `PendenciasNoInicio` (problemas avisados hoje; os de motorista sem a manutenção) e `EscalaNoInicio` (trocas de veículo e de motorista de hoje que não foram desfeitas, agrupadas por ação e por quem assumiu, com "Enviado" quando a 015c marcou; sem a manutenção).
- **Não repetir:** a ocorrência de atraso ligada a uma viagem usa o assunto da viagem (fica o atraso da viagem); o aviso ligado a uma ocorrência usa o assunto dela (fica a quebra).
- **Tela:** `inicio.html` desenha as linhas no grid do design (40 px · frase · selo · 110 px), com os ícones e as cores do Home v2 em tokens novos (`--mv-diario-*`); 6 linhas e "Ver todas →" / "Ver menos"; "Nada registrado hoje.".
- **Migração:** nenhuma.
- **Riscos:** o aviso do 1009 do seed (016c, 05:29) não está na lista do CA-1: tratado pelo "não repetir" (é o mesmo fato da OC-0405). Testes do Início que conferiam o "em breve" mudam de lado.

## Notas do dev
Branch: `demanda/031b-inicio-diario-de-hoje`, criada a partir da 031 (PR #71, ainda fora da `main`). Migração: nenhuma.

**Como testar manualmente.** Suba o ambiente com o seed (perfil local, relógio em 06/10/2026 06:40) e entre como `diretor.lessa@exemplo.com.br`: abaixo de "Agora na operação", o "Diário de hoje" mostra as 5 linhas do CA-1, sem "Ver todas". Avise "Pneu furado" no micro 1014 (não roda) e, na Escala, aplique a sugestão do 1009: surgem "Micro 1014 pneu furado, não roda · Problema" e "Ônibus 1007 assume as viagens 031, 034 e 051 da linha 302 · Não enviado", e o "Ver todas →" (7 linhas); clique para ver todas e em "Ver menos" para voltar. Marque as alterações como enviadas (015c): o selo vira "Enviado" na próxima atualização (um minuto) ou ao recarregar. Entre como `edson.pires@exemplo.com.br`: 4 linhas (os atrasos, o conserto e a quebra), sem avisos de motorista nem trocas. Na Expresso Vale Sereno (`equipe.movia`), "Nada registrado hoje.".

**Decisões.**
- Contrato: o diário é montado pelo `inicio` com os fatos que cada módulo manda (`Contribuicao.diario`), e não por um bloco com dono, porque cinco módulos contribuem. Ampliação registrada no ADR-027 (`docs/decisoes.md`).
- O mesmo fato visto por dois módulos fica uma vez (`Fato.assunto`): o atraso da viagem tira a ocorrência de atraso ligada (RN-2), e a quebra tira o aviso ligado a ela (016c). Sem isso, o aviso do 1009 do seed (05:29, "Em andamento") apareceria junto da OC-0405 e o CA-1 teria 6 linhas.
- A ocorrência ligada a um aviso usa o status do aviso (016c, RN-13), como na lista de Ocorrências.
- "Ônibus" no começo da linha da quebra e da troca para qualquer tipo de veículo, como a tabela da RN-2; o aviso usa o rótulo do alvo ("Micro 1014"), como já faz em "Precisa de você".
- No aviso de motorista, o texto é a frase do motorista da 016b ("faltou", "envolvido em acidente", "com um problema"), e não o nome da categoria ("motorista faltou").
- Trocas: uma linha por ação e por quem assumiu (a mesma confirmação que troca o veículo e o motorista gera duas linhas); as viagens em ordem de número; "das linhas 302 e 201" quando a troca pega mais de uma linha; o afastamento (015b) não entra; a troca desfeita (015c) sai; "Enviado" só quando todas as viagens da troca foram marcadas.
- Só entra o fato com dia de hoje (horário de Brasília); não há corte por "até agora" além do que já está gravado.
- "Ver todas →" é um botão (abre a lista na própria página, P-1 com a recomendação), com `aria-expanded`.
- O ícone de alerta usa o vermelho da marca (#E11D2E, ADR-011); o texto do selo "Problema" fica no vermelho escuro do design (#b3261a), como os outros selos vermelhos do sistema.

**Comparação visual (CA-7).** `docs/qa/capturas/031b/design.png` (o `Home v2.dc.html` servido da pasta `docs/design/atual/`, 1440 px) e `docs/qa/capturas/031b/app.png` (a tela com a resposta da massa às 06:40, 1440 px). As colunas da linha medem o mesmo (40 px · frase · selo · 110 px), o ícone tem 36 px e cada linha 61 px de altura nas duas. Diferenças que sobraram, todas aceitas: Poppins e o vermelho #E11D2E; as frases sem os textos livres do design; a linha "Reserva 1007 saiu da garagem", sem fonte; "Ver todas →", que o design mostra com 6 linhas e aqui só aparece com mais de 6 (RN-3; com a massa são 5). O resto da tela é o da 031 (casca, notificações, atalhos).

**Testes.** Backend: `JuntarODiarioTest` (ordem, desempate, não repetir, perfil e ontem), `DiarioDeHojeComOSeedTest` (CA-1 a CA-5 com a massa), `InicioIsolamentoTest` (CA-4, empresas A e B) e `InicioComOSeedTest` (o diário deixa de vir "em breve"). Frontend: `inicio.spec.ts` (CA-1, CA-2, CA-4, CA-6 e o perfil sem o diário). Ponta a ponta `inicio` ajustado (sem o "Em breve" e com as linhas), não rodado aqui.

**Débitos.**
- O `inicio.scss` passou do orçamento de 8 kB do Angular (aviso, não erro: 9,8 kB). Se pesar, os estilos do diário podem ir para um componente em `inicio/cartoes/`.
- P-2 (atrasos dentro da tolerância) segue em aberto: hoje só os acima dela.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/031b-inicio-diario-de-hoje.md`.
