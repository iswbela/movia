---
id: 017a
titulo: Ver em Alertas as preventivas vencidas e próximas, calculadas na hora a partir do plano
status: concluida
prioridade: MVP
depende_de: [016a, 024, 024b, 024c]
telas: ["Alertas.dc.html (linhas de preventiva: 'Alinhamento e balanceamento — ônibus 1003 · vencida há 1.200 km · Gerar OS', 'Revisão de freios — micro 1015 · Ver OS-0238', 'Troca de óleo e filtros — ônibus 1005 · faltam 420 km · Ver OS-0240'; chip de categoria 'preventiva'; quadro 'Como funciona')", "PROMPT-DESIGN A9 Vencimentos e alertas (categoria preventiva)", "PROMPT-DESIGN A8 Manutenção (plano preventivo, 'Gerar OS')", "PROMPT-DESIGN A1, cartão Ocorrências e alertas (da 019a e 016a)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 017a — Ver em Alertas as preventivas vencidas e próximas, calculadas na hora a partir do plano

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A tela de Alertas (016a) mostra só documentos. O chip "Preventiva" está lá, mas indisponível, com "Em breve". O plano preventivo já existe e é calculado na leitura (024, RN-2): o 1003 está com o alinhamento "vencida há 1.200 km", e a revisão de freios do 1015, "vencida há 150 km". Mas só quem abre a aba Plano preventivo da Manutenção fica sabendo. O design A9 junta tudo o que vence numa tela só ("nada vencer sem alguém saber antes"), e o HANDOFF §6, regra 1, põe a "preventiva próxima" na faixa de atenção.

**Divisão da 017.** O pedido "agendador de prazos (vencimentos e preventiva) gerando pendências" passa de 3 dias e foi dividido:
- **017a (esta):** as preventivas entram em Alertas, **calculadas na leitura**, como os documentos. Não há agendador, pendência nem tabela nova. É um pedaço só de leitura, com cerca de 1 dia de trabalho, e não depende da 016b.
- **017b** (`017b-agendador-de-prazos-gerando-pendencias.md`): a conferência diária, que cria e encerra as **pendências de prazo** dos documentos e das preventivas, com responsável, registro de execução e falha visível. Ela usa as linhas de preventiva desta demanda.

## Objetivo
Quem abre Alertas vê, junto dos documentos, as preventivas vencidas e próximas de cada ônibus. Cada uma tem o mesmo texto da aba Plano e um atalho para a OS que já cuida dela ou para gerar a OS. O sino e o cartão do Início contam do mesmo jeito.

## Histórias
- Como diretor, quero ver numa lista só o que está vencido, documento ou revisão, para não depender de abrir a Manutenção.
- Como manutenção, quero ver em Alertas que o alinhamento do 1003 está vencido e gerar a OS dali mesmo.
- Como tráfego, quero saber que a revisão do 1015 já está na OS-0238, para não cobrar a oficina à toa.

## Regras de negócio
- **RN-1** **Alerta de preventiva:** cada item do plano preventivo (024) de ônibus **ativo** com a situação **vencida** ou **próxima**, calculada na leitura pela regra da 024 (RN-2): vencida se faltam menos de 0 km ou menos de 0 dias; próxima se faltam até 1.000 km ou até 15 dias; com km e dias, vale a pior. Item "em dia" e item sem situação (sem km atual do ônibus, como decidido nas notas da 024) não são alerta. Nada é gravado, e nada vai para o histórico. _(fonte: 024 RN-2; HANDOFF §6, regras 1 e 9; ADR-025, "situação calculada na leitura")_
- **RN-2** **Grupo:** preventiva **vencida** vai para **Vencido**, e **próxima** para **Atenção**. Os limites de 1.000 km e 15 dias são os da 024 e **não** usam as faixas de documento da empresa (011a RN-5), que são em dias de validade. _(fonte: design Alertas (1003 e 1015 em Vencido, 1005 em Atenção); HANDOFF §6, regra 1 "atenção: preventiva próxima")_
- **RN-3** **Preventiva vencida não tira o ônibus da escala** nesta demanda. Ela não vira conflito na Escala nem "Na oficina", e o cartão Frota não muda: só o documento obrigatório vencido e a pendência que impede rodar tiram o ônibus (HANDOFF §6, regra 2). O subtítulo do cartão Vencido ("bloqueia nova viagem") continua o do design. _(fonte: HANDOFF §6, regra 2; [HIPÓTESE] até a resposta do diretor, P-1)_
- **RN-4** **Linha de preventiva**, no layout das linhas de documento da 016a:
  - texto: "<item> — <tipo> <prefixo>": "Alinhamento e balanceamento — ônibus 1003", "Revisão de freios — micro 1015", com o nome do item como está no plano;
  - chip "preventiva";
  - à direita, a situação com o **mesmo texto da coluna "Faltam" da aba Plano preventivo** ("vencida há 1.200 km", "faltam 420 km"; por dias, o texto da 024) e, embaixo, "por km" (item só por km) ou a data do próximo em dd/mm/aaaa (item por dias ou pelos dois);
  - o atalho (RN-5).

  _(fonte: design Alertas; 024 "Aba Plano preventivo")_
- **RN-5** **Atalho de cada linha de preventiva:**
  - item ligado a uma OS ainda aberta (o `osAberta` da 024c): **"Ver OS-0238"**, que abre o detalhe da OS (`/manutencao/os/<id>`), para todos os perfis;
  - senão, para quem abre OS (administrador, diretor e manutenção, 024c RN-11): **"Gerar OS"**, que abre o mesmo painel "Gerar OS" da 024c, já preenchido com o ônibus e o item. Ao abrir a OS, a linha passa a "Ver OS-<nº>" sem recarregar a página [HIPÓTESE];
  - para os outros (administrativo e tráfego): **"Ver plano"**, que abre a ficha do ônibus na aba Manutenção (024).

  _(fonte: design Alertas ("Gerar OS", "Ver OS-0238", "Ver OS-0240"); 024c RN-11 e CA-3)_
- **RN-6** **Ordem dentro do grupo:** primeiro os documentos (como na 016a), depois as preventivas e, se a 016c estiver na main, por último os avisos de problema. Entre as preventivas, a pior primeiro: vencidas por "vencida há" (maior primeiro; km antes de dias [HIPÓTESE]) e próximas por "faltam" (menor primeiro). _(fonte: 016a; 016c RN-16 ("os avisos vêm depois dos documentos"); ordem das preventivas: [HIPÓTESE], P-2)_
- **RN-7** **Chip "Preventiva"** passa a funcionar: sai o "Em breve", e filtra como "Documento". Jornada, contrato, frota, consumo e multa continuam "Em breve". O quadro "Como funciona" passa a dizer, na Atenção: "até N dias ou preventiva próxima" (N = faixa de atenção da empresa). _(fonte: design Alertas; 016a)_
- **RN-8** **Mesma contagem em todo lugar:** o resumo, o sino e os números do cartão 4 do Início usam o mesmo cálculo da 016a, que passa a incluir as preventivas. Não se faz um segundo cálculo. O cartão 4 não ganha item novo em "Precisa de você agora". _(fonte: 016a "Cartão na Home"; ADR-027; 024b "Fora do escopo": itens de manutenção em "Precisa de você agora")_
- **RN-9** **Quem vê:** os 5 perfis da gestão veem as preventivas, inclusive a manutenção, porque são de ônibus (016a RN-5; 024 CA-6). `motorista` e `cliente` continuam com 403. _(fonte: 016a RN-5; PROMPT-DESIGN §3)_
- **RN-10** **Sem tabela, sem migração, sem agendador.** Tudo sai do plano e das OS da 024/024b/024c, com o RLS que já existe. _(fonte: ADR-025; esta divisão)_
- **RN-11** Formatos pt-BR: km com ponto de milhar ("1.200 km"), datas dd/mm/aaaa, o veículo pelo tipo e pelo prefixo. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`). Seed local da IML (planos e OS da 024, ligações OS ↔ plano da 024b). Os números abaixo são **sem** o aviso do 1009 da 016c; se a 016c já estiver na main, some 1 em Vencido e 1 no sino do diretor e da manutenção.

- **CA-1** (caminho principal) Dado `diretor.lessa@exemplo.com.br`, Quando abre Alertas, Então o resumo é **4 · 2 · 4 · 0** e o sino mostra **10**. O grupo Vencido tem, nesta ordem, os 2 documentos da 016a, "Alinhamento e balanceamento — ônibus 1003" ("vencida há 1.200 km", "por km", "Gerar OS") e "Revisão de freios — micro 1015" ("vencida há 150 km", "por km", "Ver OS-0238"). O grupo Atenção tem os 3 documentos da 016a e, por último, "Troca de óleo do motor e filtros — ônibus 1005" ("faltam 420 km", "Ver OS-0240"). Layout comparado lado a lado com `Alertas.dc.html` (verificação manual).
- **CA-2** (filtro) Dado a tela do CA-1, Quando clica no chip "Preventiva", Então ficam só as 3 linhas de preventiva, nos grupos Vencido e Atenção. Quando clica em "Documento", Então ficam as 7 da 016a. "Jornada" continua com "Em breve". Com "Preventiva" e o cartão "Crítico", aparece "Nenhum alerta nesta categoria." com "Limpar filtros". O quadro "Como funciona" diz "até 30 dias ou preventiva próxima".
- **CA-3** (atalhos por perfil) Dado o diretor, Quando clica em "Ver OS-0238", Então abre o detalhe da OS-0238. Quando clica em "Gerar OS" na linha do 1003, Então abre o painel da 024c com o ônibus 1003, o tipo Preventiva e o item "Alinhamento e balanceamento" marcados. Ao abrir a OS, a linha passa a "Ver OS-<nº>". Dado `edson.pires@exemplo.com.br` (manutenção), Então vê "Gerar OS" no 1003. Dado `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Então veem "Ver plano" no 1003, que abre a ficha do 1003 na aba Manutenção, e "Ver OS-0238" no 1015.
- **CA-4** (calculado na leitura) Dado que o Edson concluiu a OS-0238 pela 024b (km 333.629, como no CA-7 da 024b), Quando o diretor recarrega Alertas, Então a linha do 1015 some, o resumo vai para 3 · 2 · 4 · 0, o sino para 9, e o cartão 4 do Início para 3 vencidos. Nenhuma entrada de histórico é criada pela tela de Alertas, e nada é gravado ao abrir a tela.
- **CA-5** (desativado e sem situação) Dado uma empresa do teste com um ônibus com um item vencido, Quando o ônibus é desativado (006), Então a linha some. Dado um ônibus sem km atual com item só por km, Então não há linha para ele. Dado um item só por dias, com o próximo daqui a 10 dias, Então ele aparece em Atenção com o texto de dias da 024 e a data do próximo.
- **CA-6** (perfis) Dado o Edson, Então o resumo é **3 · 1 · 3 · 0**, o sino mostra **7**, e as 3 preventivas aparecem. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam a API dos alertas e do total, Então recebem 403 em `ProblemDetail` pt-BR, como na 016a.
- **CA-7** (Início) Dado o diretor no Início, Então os números de alertas do cartão 4 são os do resumo (4 vencidos, 2 críticos, 4 em atenção). Quando clica nos vencidos, Então abre `/alertas?severidade=vencido` com as 4 linhas. "Precisa de você agora" não ganha item de preventiva. O cartão Frota continua "15 de 18 aptos" (RN-3), e a Escala não ganha conflito.
- **CA-8** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um ônibus com um item vencido, Quando um usuário de B abre Alertas, Então vê só a preventiva de B, e o sino conta 1. Nenhum item, OS ou número de A aparece nem é contado. Quando a aplicação monta os alertas no contexto de B, Então só lê linhas de B (RLS).
- **CA-9** (estados) Dado o chip "Preventiva" numa empresa sem preventiva vencida nem próxima, Então aparece "Nenhum alerta nesta categoria." com "Limpar filtros". Carregando, erro e sem permissão continuam os da 016a (um pedido só para documentos e preventivas). _(teste de componente)_

**Não se aplica:** auditoria (nada é gravado), sem conexão no app do motorista (fase 2), moeda e placa.

## Dados de teste
Massa `docs/design/dados-ficticios.json` (`planos_preventiva`, `ordens_servico`), carregada pelo seed da 024, com as ligações OS ↔ plano da 024b.

| Registro | Situação em 06/10/2026 | Usado em |
|---|---|---|
| 1003 "Alinhamento e balanceamento" | vencida há 1.200 km; sem OS | CA-1, CA-2, CA-3 |
| 1015 (micro) "Revisão de freios" | vencida há 150 km; ligada à OS-0238 (em execução) | CA-1, CA-3, CA-4 |
| 1005 "Troca de óleo do motor e filtros" | faltam 420 km; ligada à OS-0240 (aberta) | CA-1, CA-2 |
| Os outros 85 itens | em dia | CA-1 (não aparecem) |
| Documentos da 016a (7) | 2 vencidos, 2 críticos, 3 em atenção | CA-1, CA-2, CA-6 |

Usuários do seed: `diretor.lessa@exemplo.com.br`, `edson.pires@exemplo.com.br` (manutenção), `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: um motorista, as empresas A e B, os ônibus do CA-5.

## Fora do escopo
- Pendência de prazo, responsável, "em andamento" e a conferência diária: **017b**.
- Preventiva vencida tirar o ônibus da escala (RN-3; depende da P-1).
- Configuração por empresa dos limites de "próxima" (1.000 km e 15 dias): continuam constantes da 024.
- Jornada, contrato, frota, consumo, multa e documentos da empresa em Alertas (ver a 016a, "Fora do escopo").
- "Em andamento", "Anexar" e "Adiar" nas linhas, "Configurar avisos" e "Quem recebe os avisos": demanda futura (ver a 017b, "Notas do analista").
- Itens de preventiva em "Precisa de você agora" e a coluna "Próxima preventiva" da lista de ônibus.
- Acabamento visual: `docs/polimento.md`.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) "Um ônibus com a revisão vencida, de freio ou de alinhamento, pode continuar rodando até fazer? Ou o senhor tira ele da escala?" — quem responde: diretor do cliente-piloto. **Até a resposta:** não tira (RN-3), e a linha fica em Vencido, como no design.
- [x] **P-2** (bloqueante? não) Ordem dentro do grupo: documentos, depois preventivas, depois problemas; entre as preventivas, a pior primeiro. — quem responde: coordenação (plano acelerado §9). **Resposta adotada (10/10/2026):** como na RN-6, pela recomendação. Mudar no polimento se o diretor estranhar.
- [x] **P-3** (bloqueante? não) Administrativo e tráfego veem "Ver plano" no lugar de "Gerar OS", já que não abrem OS (024c RN-11)? — quem responde: coordenação. **Resposta adotada (10/10/2026):** sim, como na RN-5.

## Notas do analista
- **Tamanho estimado:** P (1 dia). Sem migração.
- **Testes que mudam de lado, de propósito:** os números do seed da 016a (7 → 10 no diretor, 4 → 7 na manutenção), o teste do chip "Preventiva" com "Em breve" (`alertas.spec.ts`, CA-2 da 016a) e os números do cartão 4 no `InicioComOSeedTest`. Se a 016c entrar antes, os números dela (8 e 5) também sobem 3.
- **Para o dev (não é decisão de stack):** hoje o cálculo único dos alertas fica em `documentos/internal/PainelDeAlertas`. Para somar as preventivas, ele precisa ler o plano, que é do módulo `manutencao`. Hoje a frota depende da manutenção (`OnibusNaOficina`), e a 016c faz a pendência depender da manutenção (abrir OS). Escolher o caminho sem dependência circular, por exemplo com uma interface pública que a manutenção implementa, como `DonosComDocumentos` na ADR-027, ou levando o painel para um módulo que só lê os outros. O `ApplicationModules.verify()` confere. A 017b vai precisar do mesmo caminho para as pendências.
- **Ligação:** 016a (tela e cálculo), 024 (regra do plano), 024b (concluir a OS atualiza o plano), 024c ("Gerar OS" e `osAberta`), 017b (pendências de prazo sobre estas linhas), 016c (ordem com os avisos).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Dependência sem ciclo (ADR-027):** o `documentos` ganha a interface pública `FonteDeAlertas` (categoria, alertas da empresa do contexto num dia, cada um com grupo, texto, prazo, data, complemento, dono e um detalhe próprio da categoria). A manutenção a implementa (`manutencao/internal/PreventivasNosAlertas`); o `documentos` recebe a lista por injeção e não conhece a manutenção. Direção: `manutencao` → `documentos` (a frota já depende dos dois; nenhum dos dois depende da frota). O `ModulosTest` confere.
- **Cálculo único:** `PainelDeAlertas` soma documentos e fontes. Em cada grupo, os documentos primeiro e depois as fontes, na ordem que a fonte devolve. Tela, sino e cartão 4 do Início usam o mesmo `Painel`. A lista dos "3 mais urgentes" do cartão continua só de documentos (é por dias de validade).
- **Manutenção:** `ServicoDeManutencao` ganha a leitura do plano para os alertas (só ônibus ativos, com o tipo do veículo e o dia passado pelo painel), reaproveitando `RegrasDoPlano`. Texto "Faltam" igual ao da aba Plano (`textoDoFaltam` do front), com ponto de milhar. "por km" quando o item é só por km; senão a data do próximo. Ordem: km antes de dias, do pior para o melhor. O detalhe é o próprio item do plano (com `osAberta`), que o front usa no "Gerar OS" da 024c.
- **Front (`alertas/`):** chip "Preventiva" disponível; linha de preventiva com "Ver OS-<nº>" (`/manutencao/os/<id>`), "Gerar OS" (`AcoesDaOs.abrirNova({ item })`, e a linha passa a "Ver OS-<nº>" com a OS devolvida) ou "Ver plano" (`/cadastros/onibus/<id>?aba=manutencao`) conforme o perfil; "Como funciona" com "ou preventiva próxima".
- **Sem migração**, sem gravação, sem histórico.
- **Testes:** `AlertasComOSeedTest` (números novos, ordem, textos, perfis, conclusão da OS-0238), `InicioComOSeedTest` (números novos), teste de isolamento e do CA-5 com empresas criadas no teste, `alertas.spec.ts` (chip, atalhos por perfil, Gerar OS, vazio).
- **Riscos:** os números da 016a e do Início mudam de propósito; se a 016c entrar antes, a ordem "documentos, preventivas, avisos" precisa ser revista no merge.

## Notas do dev
Branch: `demanda/017a-alertas-de-preventiva-calculados-na-leitura`. Sem migração.

**Como testar manualmente** (seed local, relógio em 06/10/2026):
1. Entre como `diretor.lessa@exemplo.com.br` e abra Alertas: resumo 4 · 2 · 4 · 0, sino 10. Em Vencido, depois dos 2 documentos, "Alinhamento e balanceamento — ônibus 1003" ("vencida há 1.200 km", "por km", "Gerar OS") e "Revisão de freios — micro 1015" ("vencida há 150 km", "por km", "Ver OS-0238"). Em Atenção, por último, "Troca de óleo do motor e filtros — ônibus 1005" ("faltam 420 km", "Ver OS-0240"). Compare com `Alertas.dc.html`.
2. Chip "Preventiva": só as 3 preventivas. "Documento": as 7. "Jornada" continua com "Em breve". "Preventiva" com o cartão Crítico mostra "Nenhum alerta nesta categoria." e "Limpar filtros". O quadro "Como funciona" diz "até 30 dias ou preventiva próxima".
3. "Gerar OS" no 1003 abre o painel da 024c com o 1003, Preventiva e o item marcado. Ao abrir a OS, a linha passa a "Ver OS-<nº>" sem recarregar.
4. Como `patricia.moura@exemplo.com.br` ou `julio.ramos@exemplo.com.br`: "Ver plano" no 1003 (ficha na aba Manutenção) e "Ver OS-0238" no 1015.
5. Como `edson.pires@exemplo.com.br`: 3 · 1 · 3 · 0, sino 7, "Gerar OS" no 1003. Ao concluir a OS-0238 (km 333.629) e recarregar Alertas com o diretor, a linha do 1015 some: 3 · 2 · 4 · 0, sino 9, Início com 3 vencidos.

**Decisões:**
- **Dependência:** o `documentos` ganhou a interface pública `FonteDeAlertas`, que a manutenção implementa em `PreventivasNosAlertas`. O `PainelDeAlertas` recebe as fontes por injeção. A dependência vai de `manutencao` para `documentos`, sem ciclo (o `ModulosTest` passa). A 017b e a 016c podem usar o mesmo caminho: uma fonte nova entra nos grupos depois dos documentos, na ordem em que é injetada.
- **O dia do cálculo** é o do painel (`documentos.hoje()`), passado para a manutenção. Assim, documentos e preventivas usam o mesmo "hoje".
- **Texto e data:** o "Faltam" é calculado no backend com o mesmo texto do `textoDoFaltam` da tela (ponto de milhar; "falta 1 dia"). Embaixo, "por km" no item só por km; senão, a data do próximo. A troca de óleo do 1005 é por km **e** dias, então mostra "01/02/2027" e não "por km" (RN-4). O CA-1 não diz qual dos dois aparece nessa linha.
- **Ordem entre as preventivas** ([HIPÓTESE] da RN-6): primeiro as decididas por km, depois as por dias. Em cada medida, a que falta menos vem primeiro (a mais vencida, no caso das vencidas). O desempate é pelo prefixo e depois pelo item.
- **Cartão 4 do Início:** os números somam as preventivas (RN-8). A lista dos "3 mais urgentes" continua só com documentos, porque é ordenada por dias de validade e a preventiva por km não entra nessa conta. "Precisa de você agora" não mudou.
- **Gerar OS:** a linha passa a "Ver OS-<nº>" para todos os itens que a OS aberta liga (`itensDoPlano` da resposta). O sino não muda, porque a preventiva continua vencida até a OS ser concluída.
- O estado vazio geral ("Nenhum documento vencido ou perto de vencer.") ficou como na 016a.

**Testes por CA:**
- CA-1: `AlertasComOSeedTest.ca1_016a_017a_…` e `ca1_ca3_017a_…`; `alertas.spec.ts` "CA-1 (016a e 017a)" e "CA-1 (017a)". O layout comparado lado a lado com o design fica para verificação manual.
- CA-2: `alertas.spec.ts` "CA-2 (017a)" (3 testes).
- CA-3: `alertas.spec.ts` "CA-3 (017a)" (Ver OS-0238, Gerar OS, painel fechado, administrativo e tráfego); `AlertasComOSeedTest.ca4_016a_ca3_017a_…`.
- CA-4: `PreventivasNosAlertasComOSeedTest.ca4_…` (conclui a OS-0238; 3 · 2 · 4 · 0, sino 9, Início 3; histórico igual antes e depois de abrir Alertas, o sino e o Início).
- CA-5: `PreventivasNosAlertasTest.ca5_…`; `TextoDoFaltamTest`.
- CA-6: `AlertasComOSeedTest.ca4_016a_ca6_017a_…` (Edson 3 · 1 · 3 · 0, sino 7; cliente 403 em ProblemDetail); motorista 403: `AlertasIsolamentoTest.ca4_motoristaRecebe403NaListaENoTotal` (016a, mesma rota).
- CA-7: `AlertasComOSeedTest.ca6_016a_ca7_017a_…` e `InicioComOSeedTest` (4 vencidos, 2 críticos, 4 atenção; Frota "15 de 18 aptos"; "Precisa de você agora" igual); o link `/alertas?severidade=vencido` está no `alertas.spec.ts` (CA-6 da 016a) e no e2e `alertas.spec.ts`.
- CA-8: `PreventivasNosAlertasTest.ca8_…` (tela, sino, Início e leitura no contexto de A e de B).
- CA-9: `alertas.spec.ts` "CA-9 (017a)"; carregando, erro e 403 seguem os testes da 016a.

**Débitos:** a ordem com os avisos da 016c ("documentos, preventivas, avisos") precisa ser conferida quando a 016c entrar: hoje as fontes entram na ordem em que são injetadas.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
