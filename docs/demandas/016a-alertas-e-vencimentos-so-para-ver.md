---
id: 016a
titulo: Alertas e vencimentos só para ver
status: concluida
trilha: rapida
depende_de: [011a, 011b, 019a]
telas: ["Alertas.dc.html (resumo por severidade, filtro Categoria, grupos, quadro Como funciona e sino do topo)", "PROMPT-DESIGN A9 Vencimentos e alertas", "PROMPT-DESIGN A1, cartão Ocorrências e alertas (da 019a)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-09
---

# 016a — Alertas e vencimentos só para ver

## Objetivo
Quem cuida da frota e dos motoristas abre "Alertas" (pelo menu ou pelo sino do topo) e vê, agrupados por severidade, os documentos de ônibus e de motoristas vencidos ou perto de vencer, calculados na hora a partir dos documentos da 011a e da 011b, sem gerar pendência e sem alterar nada.

## O que a tela mostra
Rota `/alertas` [HIPÓTESE]. O item "Alertas" do menu (004, RN-1) passa a ficar disponível. Layout do design `Alertas.dc.html`, com Poppins:
- **Cabeçalho:** "Vencimentos e alertas" e o título "O que vence e o que precisa de atenção". Sem "Configurar avisos" e sem "Exportar".
- **Resumo:** 4 cartões, Vencido · Crítico · Atenção · Planejamento, com a bolinha de cor, o número e o subtítulo:
  - Vencido: "bloqueia nova viagem";
  - Crítico: "até N dias";
  - Atenção: "até N dias";
  - Planejamento: "mais de 30 dias ou sem data".
  Os N vêm das faixas da empresa (011a, RN-5). Clicar num cartão filtra a severidade, e o cartão fica com contorno. Clicar de novo tira o filtro. O filtro vai para o endereço (`?severidade=vencido`) [HIPÓTESE].
- **Filtro Categoria:** os chips do design. "Todas" e "Documento" funcionam. Preventiva, jornada, contrato, frota, consumo e multa ficam indisponíveis, com a dica "Em breve" e sem número, como os itens do menu da 004 (RN-2).
- **Grupos por severidade**, na ordem do resumo. Cada grupo tem o título e "N alertas" (ou "1 alerta"). Cada linha mostra:
  - o texto: "<tipo> — <ônibus|micro|van> <prefixo>" ou "<tipo> — <nome do motorista>";
  - o chip "documento";
  - à direita, o prazo com os textos da 011a, RN-8 ("vencido há 6 dias", "vence em 9 dias", "sem data — completar") e a validade `dd/mm/aaaa`;
  - o link "Ver veículo" ou "Ver motorista", que abre a ficha na aba Documentos (011a, RN-13; 011b, RN-5).
  Dentro do grupo, a ordem é da validade mais antiga para a mais nova; os "sem data" vêm por último.
- **Quadro "Como funciona"** com as 4 faixas do design, usando os dias da empresa, e a nota "Renovar o documento na ficha atualiza a validade e tira o alerta." Sem o quadro "Quem recebe os avisos".
- **Números da massa** (relógio de 06/10/2026, 06:40, diretor):

  | Severidade | Alertas |
  |---|---|
  | Vencido (2) | Licença de fretamento — ônibus 1011 (30/09/2026, "vencido há 6 dias"); Exame toxicológico — Rogério Campos (05/10/2026, "vencido há 1 dia") |
  | Crítico (2) | Seguro APP/RC — ônibus 1003 (15/10/2026, "vence em 9 dias"); CNH — Sabrina Silva (20/10/2026, "vence em 14 dias") |
  | Atenção (3) | Aferição do cronotacógrafo — ônibus 1006 (28/10/2026, 22 dias); CRLV — micro 1014 (31/10/2026, 25 dias); Curso de transporte coletivo — Thiago Santos (03/11/2026, 28 dias) |
  | Planejamento (0) | — |

  O design mostra 4/5/6/3 porque inclui preventiva, multa, contrato, jornada, frota, consumo e a certidão da empresa, que ainda não existem (ver "Fora do escopo"). Com o relógio real, os números mudam com o tempo, como já aceito no plano (§4).
- **Estados:**
  - carregando: grupos-esqueleto;
  - erro ou sem conexão: "Não foi possível carregar os alertas. Verifique sua conexão e tente de novo.", com "Tentar de novo" [HIPÓTESE no texto];
  - filtro sem resultado: "Nenhum alerta nesta categoria." com "Limpar filtros" (design);
  - nenhum alerta na empresa: "Nenhum documento vencido ou perto de vencer." [HIPÓTESE].
- **Sino do topo** (entra agora; a 004, RN-7, deixou para cá):
  - fica à esquerda do bloco do usuário, como no design, com o selo vermelho do **total de alertas** que o perfil vê (no seed, 7);
  - sem selo quando o total é zero [HIPÓTESE];
  - clicar abre `/alertas`. O nome acessível é "Alertas: 7" [HIPÓTESE];
  - o número é atualizado ao abrir ou recarregar uma página, sem atualização automática [HIPÓTESE];
  - se a consulta falhar, o sino aparece sem selo, e o resto da casca não quebra.

## Cartão na Home
Nenhum cartão novo. A 019a já acende a parte de alertas do cartão 4 (Ocorrências e alertas) com `DocumentosDosDonos.situacao`. Esta demanda:
- faz cada número de severidade do cartão 4 levar a `/alertas?severidade=<severidade>`;
- usa **a mesma contagem** no cartão 4, no sino e na tela: se a 019a já tiver o cálculo, ele é reaproveitado, e não se faz um segundo cálculo.

Os itens de "Precisa de você agora" para documento vencido continuam sendo os da 019a, sem mudança.

## Regras
- **RN-1** Um alerta é um documento **atual** de ônibus ou de motorista, de tipo **ativo**, com a situação vencido, crítico ou atenção (011a, RN-8), calculada na leitura com as faixas da empresa. Nada é gravado, e a situação muda sozinha à meia-noite (011a, RN-9). Documento "em dia" não é alerta. _(fonte: 011a, RN-8 e RN-9; HANDOFF §6, regra 1)_
- **RN-2** Documento **sem data** de tipo obrigatório e ativo aparece em **Planejamento**, com "sem data — completar". _([HIPÓTESE]: HANDOFF §6, regra 1, e o design põem "sem data" em planejamento; a massa não tem nenhum)_
- **RN-3** Ônibus e motoristas **desativados** não geram alerta. _(fonte: 011a, RN-30; 011b, RN-10)_
- **RN-4** Documento vencido de tipo **não obrigatório** aparece em Vencido, como na aba Documentos, com "(opcional)" depois do nome do tipo. _([HIPÓTESE], seguindo 011a, RN-14)_
- **RN-5** **Quem vê:** `administrador`, `diretor`, `administrativo` e `trafego` veem os alertas de ônibus e de motoristas. `manutencao` vê **só os de ônibus** (011b, RN-8; design: "Edson Pires (manutenção) · só frota"). `motorista` e `cliente` recebem 403 em `ProblemDetail` pt-BR e não veem o sino. O sino e os números contam só o que o perfil vê. _(fonte: 011a, RN-28; 011b, RN-8; PROMPT-DESIGN §3)_
- **RN-6** Sem tabela nova e sem migração: tudo sai de `br.com.movia.documentos.DocumentosDosDonos` e das tabelas da 011a, com o RLS que já existe.

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML), com os documentos da 011a e da 011b.

- **CA-1** (caminho principal) Dado `diretor.lessa@exemplo.com.br`, Quando clica no item "Alertas" do menu, Então vê o resumo **2 · 2 · 3 · 0** e os 7 alertas da tabela "Números da massa", nos grupos, na ordem, com os textos e as datas de lá, comparados lado a lado com `Alertas.dc.html` (verificação manual do layout). Quando clica em "Ver motorista" na linha de Rogério Campos, Então abre a ficha dele na aba Documentos.
- **CA-2** (filtros) Dado a tela do CA-1, Quando clica no cartão "Vencido", Então só o grupo Vencido aparece, o cartão fica com contorno, e o endereço tem `?severidade=vencido`. Quando clica em "Planejamento", Então aparece "Nenhum alerta nesta categoria." com "Limpar filtros", que volta aos 7. O chip "Preventiva" está indisponível, mostra "Em breve" e não filtra.
- **CA-3** (calculado, desativado, sem data) Dado o relógio em **16/10/2026, 00:00**, Então o seguro do 1003 aparece em Vencido com "vencido há 1 dia", e o resumo mostra 3 · 1 · 3 · 0. Dado Rogério Campos desativado (013b), Então o exame dele some, e o sino mostra 6. Dado um ônibus cadastrado no teste sem documentos (como o 1019 da 011a, CA-7), Então Planejamento mostra 4 linhas "sem data — completar". Em nenhum caso o histórico ganha entrada.
- **CA-4** (perfis) Dado `edson.pires@exemplo.com.br` (manutenção), Então o resumo mostra 1 · 1 · 2 · 0, o sino mostra 4, e não há Rogério Campos, Sabrina Silva nem Thiago Santos, nem pela tela nem pela resposta da API. Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem os 7. Dado `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Quando chamam a API dos alertas e do contador, Então recebem 403.
- **CA-5** (sino) Dado o diretor em qualquer tela da casca, Então o sino mostra "7" e, ao clicar, abre `/alertas`. Dado que `marcela.bastos@exemplo.com.br` renovou a licença do 1011 pela ficha (011a, CA-13), Quando o diretor recarrega a página, Então o sino mostra "6", e a linha do 1011 não está mais na tela. Dado uma empresa sem alertas, Então o sino aparece sem selo.
- **CA-6** (cartão na Home) Dado o diretor no Início, Então os números de alertas do cartão 4 são os mesmos do resumo da tela (2 vencidos, 2 críticos, 3 em atenção). Quando clica no número de vencidos, Então abre `/alertas?severidade=vencido`, só com o grupo Vencido.
- **CA-7** (isolamento e faixas por empresa) Dado as empresas A e B, criadas no teste, com B nas faixas crítico 7 e atenção 20 e um ônibus de B com o seguro vencendo em 10 dias, Quando um usuário de B abre Alertas, Então vê só esse alerta, em **Atenção**, o subtítulo do Crítico diz "até 7 dias", e o sino mostra 1. Nenhum documento de A aparece nem é contado. Quando a aplicação, no contexto de B, monta os alertas, Então só lê linhas de B (RLS).
- **CA-8** (estados) Dado uma resposta lenta, Então aparecem os grupos-esqueleto. Dado que a consulta falha, Então aparece a mensagem de erro com "Tentar de novo", e o sino fica sem selo, sem derrubar a casca. Dado uma empresa sem alertas, Então aparece "Nenhum documento vencido ou perto de vencer.". _(teste de componente)_

## Fora do escopo
- **Ações da tela** (onda 5, demandas 016 e 017): "Em andamento" com responsável, "Anexar" a partir da tela (o modal da 011a), "Adiar lembrete", "Configurar avisos" (faixas e canais), "Quem recebe os avisos", pendências e o agendador que avisa sozinho.
- **Alertas que dependem de dados que ainda não existem:**
  - preventiva vencida ou próxima: 024 (planos preventivos), com o alerta ligado na 017;
  - reajuste e renovação de contrato: 014a (contratos), com o alerta numa demanda futura (016/017);
  - idade máxima do veículo no contrato: 014a, com o alerta numa demanda futura (016/017);
  - jornada acima do limite: 015a e 018a (escala e viagens);
  - multa e indicação de condutor: fase 2 (B7, sem número);
  - consumo: sem demanda (depende de abastecimento);
  - documentos da empresa (certidões, alvará) e do contrato: sem tipos no catálogo (011a, RN-2), demanda futura.
- **Exportar** (Excel e PDF), versão de celular e a barra inferior com "Alertas" (004, P-2).
- **Atualização automática** do sino sem recarregar.
- Acabamento visual: vai para `docs/polimento.md`.

## Plano técnico
- **Backend, módulo `documentos`, sem migração (RN-6):**
  - `ServicoDeDocumentos.alertas` passa a devolver também os tipos obrigatórios sem documento ("sem data", RN-2), se o tipo é obrigatório (para o "(opcional)", RN-4) e as faixas da empresa lidas na mesma transação;
  - `internal/PainelDeAlertas`: o único cálculo, por perfil (`DonosComDocumentos.perfis()`, RN-5), com a ordem dos grupos e, no grupo, da validade mais antiga para a mais nova. A tela, o sino e o cartão 4 do Início usam este cálculo;
  - `internal/AlertasController`: `GET /api/alertas` (faixas e alertas) e `GET /api/alertas/total` (sino). Motorista e cliente já recebem 403 da regra de `/api/**`;
  - `AlertasNoInicio` passa a usar o `PainelDeAlertas`, e os 3 números ganham link para `/alertas?severidade=...`. O módulo `inicio` não muda;
  - `FrotaNoInicio.ativos()` usa o tipo do veículo nos textos ("micro 1014").
- **Frontend:** rota `/alertas` (`alertas/`), item "Alertas" do menu com rota, sino no topo da casca (contagem a cada navegação, sem selo se falhar ou se for zero). A Home não muda: ela já segue o link dos números.
- **Testes:** `AlertasComOSeedTest` (massa da IML), `AlertasIsolamentoTest` (empresas do teste), spec do componente e da casca.
- **Riscos:** o sino faz uma chamada a mais por navegação (leve); conflito com a 018a só no `InicioComOSeedTest` (uma asserção de links).

## Notas do dev
**Como testar à mão** (perfil local, com o seed): entre como `diretor.lessa@exemplo.com.br`, clique em "Alertas" no menu ou no sino do topo. Com o relógio real, os números mudam com o tempo (plano, §4). Confira que o sino, a soma do resumo e os números do cartão "Alertas e ocorrências" do Início batem. Clique num cartão do resumo (o endereço ganha `?severidade=`), clique de novo para tirar. "Ver veículo" ou "Ver motorista" abre a ficha na aba Documentos. Entre como `edson.pires@exemplo.com.br`: só ônibus. Renove a licença do 1011 pela ficha (administrador) e recarregue: a linha some e o sino desce 1.

**Decisões:**
- Um cálculo só: `documentos/internal/PainelDeAlertas`, usado pela tela, pelo sino (`GET /api/alertas/total`) e pelo cartão 4 do Início (`AlertasNoInicio`). O módulo `inicio` não mudou; só a asserção dos links no `InicioComOSeedTest`.
- O sino conta **todos** os grupos, inclusive Planejamento ("sem data"). O cartão do Início continua com vencido, crítico e atenção.
- O sino é consultado ao abrir cada página da casca (evento de navegação), sem atualização automática. Se falhar, fica sem selo e com o nome "Alertas".
- O subtítulo do Planejamento usa a faixa de atenção da empresa ("mais de 30 dias ou sem data" na IML).
- "(opcional)" vale para qualquer alerta de tipo não obrigatório, não só o vencido, como na aba Documentos (011a, RN-14).
- Os textos usam o tipo do veículo ("micro 1014"): `FrotaNoInicio.ativos()` passou a usar o tipo, o que vale também para a lista do Início.
- Resposta 403 na tela mostra "Acesso não autorizado" (o perfil sem gestão já nem chega à casca).
- No quadro "Como funciona", o Vencido diz só "veículo ou motorista não entra em nova viagem" (a escala ainda não existe).

**Desvios da demanda:**
- **CA-3, 16/10/2026:** o resumo dá **3 · 3 · 1 · 0**, não 3 · 1 · 3 · 0. Com crítico até 15 dias, a aferição do 1006 (28/10, 12 dias) e o CRLV do 1014 (31/10, 15 dias) passam a crítico, e só o curso do Thiago (03/11, 18 dias) fica em atenção. O teste confere 3 · 3 · 1 · 0.
- **CA-3 (desativado e sem data), CA-5 (renovação) e CA-7:** testados com empresas criadas no teste (`AlertasIsolamentoTest`), não com Rogério, o 1019 e a renovação da Marcela no seed, para não alterar o banco com o seed que os outros testes leem. Um motorista desativado sai com todos os seus alertas (o do teste também tinha documentos "sem data").

**Testes por CA:**

| CA | Testes |
|---|---|
| CA-1 | `AlertasComOSeedTest.ca1_diretorVeOsSeteAlertasDaMassaNosGruposENaOrdem`; `alertas.spec.ts` "CA-1" (2); `casca.spec.ts` "016a CA-1"; e2e `alertas.spec.ts` (1º) |
| CA-2 | `alertas.spec.ts` "CA-2" (3); e2e `alertas.spec.ts` (1º) |
| CA-3 | `AlertasComOSeedTest.ca3_em16DeOutubroOSeguroDo1003Venceu`; `AlertasIsolamentoTest.ca3_desativadoSaiOSemDataVaiParaPlanejamentoENadaVaiParaOHistorico`; `alertas.spec.ts` "CA-3" |
| CA-4 | `AlertasComOSeedTest.ca4_manutencaoSoVeOsAlertasDosOnibus`, `ca4_trafegoEAdministrativoVeemOsSete`, `ca4_clienteRecebe403NaListaENoTotal`; `AlertasIsolamentoTest.ca4_motoristaRecebe403NaListaENoTotal`; `casca.spec.ts` "016a RN-5"; e2e `alertas.spec.ts` (2º) |
| CA-5 | `casca.spec.ts` "016a CA-5" (2); `AlertasComOSeedTest.ca1` (total 7); e2e `alertas.spec.ts` (sino = soma do resumo) |
| CA-6 | `AlertasComOSeedTest.ca6_numerosDoCartaoDoInicioSaoOsDaTelaELevamAoGrupo`; `InicioComOSeedTest.ca1` (links); `alertas.spec.ts` "CA-6"; e2e `alertas.spec.ts` (1º) |
| CA-7 | `AlertasIsolamentoTest.ca7_usuarioDeBVeSoOSeuAlertaEmAtencaoPelasFaixasDeB` (API e `PainelDeAlertas` no contexto de B); `alertas.spec.ts` "CA-7" |
| CA-8 | `alertas.spec.ts` "CA-8" (3); `casca.spec.ts` "016a CA-8" |

**Débitos:** os do `docs/polimento.md` (linhas da 016a). O e2e `entrar.spec.ts` (004 CA-13) passou a contar o sino na ordem do teclado.

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
