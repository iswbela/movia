---
id: 015c
titulo: Enviar as alterações da escala do dia aos motoristas com a prévia da mensagem
status: concluida
prioridade: MVP
depende_de: [015b]
telas: ["PROMPT-DESIGN A2 Escala do dia ('Enviar alterações'; estados 'alterações não enviadas' e 'tudo enviado')", "PROMPT-DESIGN §10, fluxos 1 e 2", "docs/design/prototipo/Escala.dc.html (botão 'Enviar alterações (N)', modal 'Enviar alterações aos motoristas', cartão '✓ Resolvido … Desfazer', aviso no rodapé)", "docs/design/prototipo/Fluxo2.dc.html (modal com as mensagens de Adriano Gomes e Rogério Campos)"]
perfis: [administrador, diretor, trafego, administrativo]
criada_em: 2026-10-10
---

# 015c — Enviar as alterações da escala do dia aos motoristas com a prévia da mensagem

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Com a 015b, o tráfego troca motorista e veículo na escala de hoje, mas os motoristas não ficam sabendo pelo sistema: as trocas ficam como "alterado, não enviado". Hoje o diretor avisa por WhatsApp (HANDOFF §1, item 6, e §3: "o WhatsApp é o canal, não o inimigo"). O Movia **não tem API de WhatsApp** (HANDOFF §7, Futuro: "API oficial"): o sistema monta a mensagem pronta, e a pessoa copia ou abre o WhatsApp pelo link e envia ela mesma.

## Objetivo
Depois de trocar, o tráfego clica em "Enviar alterações", vê a prévia da mensagem para os motoristas afetados, copia o texto ou abre o WhatsApp de cada motorista já com a mensagem dele, e marca as alterações como enviadas. Antes de enviar, pode desfazer uma troca.

## Histórias
- Como tráfego, quero a mensagem pronta para cada motorista afetado, para avisar em segundos sem redigir nada (fluxos 1 e 2).
- Como diretor, quero ver na escala se ainda há alteração sem avisar, para não deixar motorista sem saber da troca.
- Como tráfego, quero desfazer uma troca que ainda não avisei, para corrigir um engano sem confundir o motorista.

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo` (nos testes, 06/10/2026, às 06:40).

- **RN-1 Botão.** O cabeçalho da escala ganha "Enviar alterações (N)", com N = viagens alteradas mais afastamentos de D ainda não enviados (015b, RN-9), o mesmo N da RN-2. Sem nenhuma, o botão fica desabilitado, sem número, com a dica "Nenhuma alteração para enviar". Um conflito ainda pendente **não impede** enviar. _(fonte: HANDOFF §6, regra 3; A2)_
- **RN-2 Situação no cabeçalho.** À direita dos chips:
  - com pendentes: "N alterações ainda não enviadas aos motoristas" (N = viagens alteradas mais afastamentos);
  - tudo enviado: "N alterações enviadas às HH:MM · tudo enviado" (N do último envio, hora do último envio);
  - nenhuma alteração em D: nada (a 015a tirou "publicada ontem por…").
  _(fonte: Escala.dc.html)_
- **RN-3 O que entra na mensagem.** Para cada viagem com alteração não enviada, compara-se o valor **do último envio** (ou o da escala, se nunca houve envio) com o valor **atual**. Trocar e voltar ao que era antes do envio não gera aviso. Afetados [HIPÓTESE no "quem saiu", ver 015b P-2]:
  - o motorista atual da viagem, quando o veículo mudou ou quando ele entrou na viagem;
  - o motorista que saiu da viagem;
  - o motorista afastado após a chegada (015b, RN-8).
- **RN-4 Texto.** Formato do WhatsApp (asterisco = negrito), horários 24 h, data dd/mm. Cabeçalho: "*<nome da empresa> — escala de hoje (dd/mm) alterada*". Uma linha por motorista, na ordem da saída da primeira viagem dele na mensagem, começando pelo nome e com as frases dele em ordem de saída:
  - veículo mudou: "viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009)." (viagens com a mesma troca juntas; uma só: "viagem 034 (15:05), linha 302 — …");
  - entrou na viagem: "você assume a viagem 042 — linha 103, ida do turno C, *21:05*, ônibus 1003." (o tipo do veículo em minúsculas: ônibus, micro, van; extra acrescenta ", extra" depois do turno);
  - saiu da viagem: "você não faz mais a viagem 042 (21:05), linha 103.";
  - afastado: "após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório.";
  - a primeira frase vem logo depois de "Nome: " em minúscula; as seguintes da mesma pessoa começam com maiúscula.

  Sem rodapé com telefone: a empresa não tem telefone cadastrado [HIPÓTESE; o design traz "Dúvidas: tráfego (31) 90000-0001"]. A mensagem **não cita o tipo do documento vencido**, porque pode ser o exame toxicológico, dado sensível, e o texto pode ir para um grupo [HIPÓTESE; HANDOFF §6, regra 12]. _(fonte: Escala.dc.html e Fluxo2.dc.html, prévias)_
- **RN-5 Prévia.** O diálogo "Enviar alterações aos motoristas" mostra:
  - "N motoristas afetados. Prévia da mensagem:" e o texto completo (para colar num grupo), com "Copiar mensagem" (área de transferência e aviso "Mensagem copiada.");
  - a lista dos afetados com o telefone do cadastro em "(31) 99999-9999" e "Abrir no WhatsApp", que abre numa aba nova `https://wa.me/55<telefone só com números>?text=<mensagem dele>`, em que a mensagem dele é o cabeçalho mais a linha dele, codificada para endereço;
  - "Os outros N alertas continuam pendentes e não impedem este envio." quando houver conflito pendente;
  - a frase "O Movia não envia sozinho: copie ou abra o WhatsApp e envie." [HIPÓTESE no texto];
  - os botões "Voltar" e "Marcar como enviadas" [HIPÓTESE: o design diz "Enviar agora", mas nada é enviado pelo sistema].
  _(fonte: A2; HANDOFF §7, sem API de WhatsApp; PROMPT-DESIGN §4, item 5)_
- **RN-6 Marcar como enviadas.** Marca como enviadas **as alterações que estavam na prévia** (as feitas depois de abrir o diálogo continuam pendentes). Registra o envio: quem, quando, as alterações, os motoristas e o texto. Depois:
  - os blocos perdem o tracejado e o "↻";
  - aparece o aviso "✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas." (sem conflitos: "Nenhum alerta pendente.");
  - o cabeçalho passa ao "tudo enviado" (RN-2).

  Abrir o WhatsApp ou copiar **não** marca nada: só o botão marca [HIPÓTESE: o sistema não sabe se a mensagem saiu]. _(fonte: Escala.dc.html, `sendChanges`; HANDOFF §6, regra 13)_
- **RN-7 Desfazer.** Enquanto não enviada, cada ação da 015b aparece no topo de "Alertas de hoje" como "✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer" (troca de motorista: "Rogério Campos → Adriano Gomes na viagem 042"; afastamento: "Rogério Campos afastado após a chegada da viagem 012"). Desfazer:
  - volta cada viagem da ação ao valor de antes, **tudo ou nada**, só se todas continuam programadas e com o valor que a ação deixou; senão, 409 "Não dá para desfazer: a viagem 031 mudou depois." e nada muda;
  - não aplica as regras de indisponibilidade da 015b (RN-2 a RN-4): o conflito simplesmente volta;
  - desfazer o afastamento faz a viagem em andamento voltar ao conflito; o registro do afastamento fica marcado como desfeito, não é apagado;
  - grava no histórico de cada viagem (ou do motorista) a volta, com o motivo "Desfeito na escala antes do envio";
  - não tem prazo de 10 segundos: vale até o envio [HIPÓTESE; o design mostra "Desfazer" enquanto há pendentes]. Depois do envio, o cartão some, e corrigir é uma troca nova.
  _(fonte: Escala.dc.html, `undo`; PROMPT-DESIGN §12 "Desfazer" nas rotineiras; ADR-010)_
- **RN-8 Histórico.** O envio grava uma linha no histórico da empresa (ADR-019, registro explícito): quem, quando, quantas alterações e os nomes dos motoristas, **sem o texto da mensagem** no histórico [HIPÓTESE; o texto fica no registro do envio]. _(fonte: HANDOFF §6, regra 13)_
- **RN-9 Perfis.** Enviar, marcar e desfazer: administrador, diretor e tráfego. O administrativo vê a situação do cabeçalho e o tracejado, mas não vê "Enviar alterações", "Desfazer" nem a prévia, e a API responde 403. Manutenção, motorista e cliente: 403. _(fonte: PROMPT-DESIGN §3; 015b, RN-13)_
- **RN-10 Só o dia de hoje.** A escala mostra e envia só as alterações de D. Alteração de um dia que passou sem envio fica registrada e não aparece mais [HIPÓTESE].

## Critérios de aceite
- **CA-1** (prévia do fluxo 1) Dado o tráfego `julio.ramos@exemplo.com.br` depois de aplicar a sugestão do 1009 (015b, CA-1), Quando clica em "Enviar alterações (3)", Então o diálogo diz "2 motoristas afetados." e a prévia é exatamente:
  ```
  *Irmãos Lessa — escala de hoje (06/10) alterada*
  Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).
  Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).
  ```
  e mostra "Os outros 2 alertas continuam pendentes e não impedem este envio."
- **CA-2** (prévia do fluxo 2) Dado o tráfego depois de afastar Rogério Campos após a chegada e trocar a 042 por Adriano Gomes (015b, CA-3), Então a prévia é exatamente:
  ```
  *Irmãos Lessa — escala de hoje (06/10) alterada*
  Rogério Campos: após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório. Você não faz mais a viagem 042 (21:05), linha 103.
  Adriano Gomes: você assume a viagem 042 — linha 103, ida do turno C, *21:05*, ônibus 1003.
  ```
  e a palavra "toxicológico" não aparece.
- **CA-3** (consolidação) Dado o tráfego, Quando troca a 015 do 1012 para o 1013 e depois do 1013 para o 1014, Então a prévia tem uma só frase para Thiago Santos: "viagem 015 (07:05), linha 401 — veículo agora é o *1014* (antes 1012)." Quando troca de volta para o 1012, Então a 015 não entra na prévia; se não sobrar nenhuma alteração, o botão fica desabilitado. Dado um envio já feito com o 1007 na 031, Quando troca a 031 para o 1010, Então a frase diz "agora é o *1010* (antes 1007)".
- **CA-4** (copiar e WhatsApp) Dado a prévia do CA-1, Quando clica em "Copiar mensagem", Então a área de transferência tem o texto completo e aparece "Mensagem copiada.". Então a lista mostra Bruno Carvalho e Vinícius Lima com o telefone no formato "(31) 99999-9999", e o "Abrir no WhatsApp" de Bruno Carvalho aponta para `https://wa.me/55` + o telefone dele + `?text=`, cujo texto decodificado é o cabeçalho mais a linha dele, sem a de Vinícius Lima. Nenhum dos dois cliques muda a situação das alterações.
- **CA-5** (marcar como enviadas) Dado a prévia do CA-1, Quando clica em "Marcar como enviadas", Então aparece "✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas."; os blocos 031, 034 e 051 perdem o tracejado; o cabeçalho diz "3 alterações enviadas às HH:MM · tudo enviado" (hora do envio); o botão fica desabilitado; e o histórico da empresa tem o envio com Júlio Ramos, a hora, 3 alterações e os dois nomes. Dado que outra pessoa fez uma troca depois de o diálogo abrir, Então essa troca continua pendente, e o botão volta a "Enviar alterações (1)".
- **CA-6** (desfazer) Dado a sugestão do 1009 aplicada e não enviada, Então o topo de "Alertas de hoje" mostra "✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer". Quando clica em "Desfazer", Então as 3 viagens voltam ao 1009, o conflito do 1009 volta, o botão volta a ficar desabilitado e cada viagem tem no histórico `veiculo` "1007" → "1009" com "Desfeito na escala antes do envio". Dado que a 034 foi trocada de novo depois, Quando desfaz a primeira ação, Então recebe "Não dá para desfazer: a viagem 034 mudou depois." e nenhuma viagem muda. Dado o afastamento de Rogério Campos desfeito, Então o conflito volta a citar a 012 e a 042. Dado as alterações já enviadas, Então não há "Desfazer".
- **CA-7** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo) com alterações pendentes feitas pelo tráfego, Então vê "3 alterações ainda não enviadas aos motoristas" e o tracejado, mas não vê "Enviar alterações" nem "Desfazer", e a API da prévia, do envio e do desfazer responde 403. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então essas APIs respondem 403.
- **CA-8** (isolamento) Dado as empresas A e B criadas no teste, A com uma alteração pendente, Quando um tráfego de B abre a escala, pede a prévia, marca como enviadas ou tenta desfazer a ação de A pelo id, Então não vê nome, telefone nem viagem de A, recebe 404 no desfazer e a alteração de A continua pendente. `CatalogoRlsTest` cobre a tabela nova do envio, se houver.
- **CA-9** (estados) Dado que a prévia demora, Então aparece o esqueleto no diálogo; dado que "Marcar como enviadas" falha ou está sem conexão, Então o diálogo continua aberto com o erro e "Tentar de novo", e nada é marcado; dado nenhuma alteração em D, Então o botão está desabilitado com a dica "Nenhuma alteração para enviar" e o cabeçalho não mostra situação; dado a tela a 390 px, Então o diálogo ocupa a largura, o texto quebra linha e "Abrir no WhatsApp" de cada motorista funciona. _(teste de componente)_

## Dados de teste
Massa `docs/design/dados-ficticios.json` (seed do perfil local, D = 06/10/2026 06:40), sempre depois das ações da 015b:
- **CA-1, CA-4, CA-5, CA-6:** viagens 031 e 051 (Bruno Carvalho) e 034 (Vinícius Lima), linha 302, 1009 → 1007; telefones de Bruno Carvalho e Vinícius Lima no cadastro de motoristas (013a).
- **CA-2:** Rogério Campos (viagem 012 em andamento, chegada prevista 06:50; viagem 042, ida do turno C, 21:05, ônibus 1003) e Adriano Gomes.
- **CA-3:** viagem 015 (Thiago Santos, linha 401, 07:05, 1012) e os micros 1013 e 1014 (não atendem ao ar-condicionado da Atlas, mas podem ser escolhidos pela 015b, RN-4); 1010 (ônibus livre o dia todo) para a 031.
- **CA-7:** `julio.ramos@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `edson.pires@exemplo.com.br`, `renata.duarte@exemplo.com.br`.
- **CA-8:** empresas A e B criadas no próprio teste.
- Nome da empresa no cabeçalho da mensagem: "Irmãos Lessa" (`R__empresas_ficticias.sql`).

## Fora do escopo
- Envio automático por WhatsApp, SMS ou e-mail, e qualquer API de WhatsApp (HANDOFF §7, Futuro).
- Aviso no app do motorista ("Viagem das 21:05 alterada", PROMPT-DESIGN §12): o app é da fase 2.
- Mensagem ao cliente (RH da Ferrovale) e ao responsável: "Avisar um problema" (016).
- Telefone do tráfego ou da empresa no rodapé da mensagem (precisa de campo novo no cadastro da empresa).
- "Publicar escala de amanhã" e a prévia da escala de amanhã.
- Tela com o histórico dos envios anteriores (fica no registro e no histórico, sem tela).
- Desfazer depois do envio.

## Perguntas em aberto
- [ ] (bloqueante? não) Quando o senhor avisa uma troca no WhatsApp, manda para cada motorista ou num grupo? — quem responde: diretor do cliente-piloto. A prévia atende aos dois (texto completo para o grupo e um link por motorista).
- [ ] (bloqueante? não) No fim da mensagem, que telefone o motorista deve chamar se tiver dúvida: o seu, o do escritório ou o do tráfego? — quem responde: diretor do cliente-piloto. Hoje a mensagem sai sem telefone (RN-4).
- [ ] (bloqueante? não) Para o motorista afastado, dá para escrever o motivo ("exame vencido") ou é melhor só "regularizar a documentação"? — quem responde: Isabela (LGPD). **Recomendação:** não citar o exame, porque a mensagem pode ir para um grupo.

## Notas do analista
- **Divisão:** esta é a segunda parte do pedido "trocar, aplicar a sugestão e enviar as alterações"; a primeira é a 015b. Esta demanda depende dos registros de alteração da 015b (antes → depois, agrupados por ação).
- **"Marcar como enviadas" no lugar de "Enviar agora":** sem API, o sistema não envia. O botão com outro nome evita que o diretor ache que o motorista já recebeu. Se a Isabela preferir manter "Enviar agora" como no design, só muda o texto.
- **Fluxo 1 no design termina "volta ao painel com 2 conflitos bloqueantes restantes":** isso já vem da 015b (conflitos calculados, RN-14). O link "Voltar ao início →" do aviso do design pode entrar aqui sem custo, levando a `/inicio` [HIPÓTESE].
- **Telefone:** o cadastro do motorista guarda 10 ou 11 dígitos com DDD (V9); o link usa "55" na frente. Telefone fixo (10 dígitos) também gera o link; o WhatsApp é que decide se existe conta.
- **Migração:** se o envio pedir tabela própria (ou colunas na tabela de alterações da 015b), usar a próxima livre na `main` no momento do PR, com `empresa_id`, RLS forçado e índice começando por `empresa_id`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V42** (`V42__envio_das_alteracoes_da_escala.sql`; a V40 é da 010 e a V41 da 026b): tabela `escala_envio` (dia, autor, hora, quantas alterações, nomes dos motoristas e o texto da mensagem), com `empresa_id`, RLS forçado, índice começando por `empresa_id` e sem `UPDATE`/`DELETE` para a aplicação; em `escala_alteracao`, a ordem de gravação (`ordem`, identidade), o envio (`envio_id`) e o desfazer (`desfeita_em`, `desfeita_por`); o índice único do afastamento passa a valer só para o não desfeito. Reversível pelo comentário no fim.
- **Cálculo puro `CalculoDoEnvio`** (sem banco, com teste unitário): para cada viagem e campo, compara o valor do último envio (ou o da escala) com o atual (RN-3), junta as frases por motorista na ordem da saída e monta o texto (RN-4), o telefone "(31) 99999-9999" e o link `wa.me` de cada um (RN-5). A mesma conta dá o N do botão e o tracejado (RN-1 e RN-2) e os cartões "✓ Resolvido" (RN-7).
- **Serviço `EnvioDasAlteracoes`** (módulo `escala`, interno): prévia; marcar como enviadas só as alterações da prévia (trava as alterações de D, 409 se alguma mudou, grava `escala_envio`, marca `enviada_em`/`envio_id` e registra no histórico da empresa sem o texto, RN-6 e RN-8); desfazer a ação inteira (tudo ou nada, pelo `GravacaoDeViagens.alterar` com o motivo "Desfeito na escala antes do envio", 409 "Não dá para desfazer: a viagem 031 mudou depois."; o afastamento é marcado como desfeito e vai ao histórico do motorista, RN-7). Perfis: administrador, diretor e tráfego (RN-9).
- **API:** `GET /api/escala` ganha os cartões das ações não enviadas e o último envio; rotas novas `GET /api/escala/previa`, `POST /api/escala/envios` e `POST /api/escala/acoes/{acao}/desfazer`.
- **Front** (`frontend/src/app/escala/`): botão "Enviar alterações (N)" no cabeçalho (desabilitado com a dica), situação à direita dos chips, cartões "✓ Resolvido — … Desfazer" no topo de "Alertas de hoje", modal "Enviar alterações aos motoristas" com esqueleto, texto, "Copiar mensagem", lista com "Abrir no WhatsApp", "Voltar" e "Marcar como enviadas", erro com "Tentar de novo", aviso com "Voltar ao início →". Histórico da viagem e do motorista com o desfazer.
- **Riscos:** o envio e o desfazer travam as alterações de D (serializa os dois); o "atual" depende de toda troca de veículo e motorista passar pela escala (a 018d, se trocar fora dela, precisa registrar a alteração também); o e2e não marca como enviadas (o envio não se desfaz e mudaria os outros testes do dia).

## Notas do dev
Branch: `demanda/015c-escala-enviar-alteracoes-previa-da-mensagem`. Migração: V42 (`V42__envio_das_alteracoes_da_escala.sql`; a V40 é da 010 e a V41 da 026b).

**Como testar manualmente** (perfil local, D = hoje):
1. Entre como `julio.ramos@exemplo.com.br` e abra a Escala: "Enviar alterações" está desabilitado, com a dica "Nenhuma alteração para enviar", e não há situação à direita dos chips.
2. No cartão do 1009, "Aplicar sugestão nas 3 viagens" e confirme. O botão vira "Enviar alterações (3)", o cabeçalho diz "↻ 3 alterações ainda não enviadas aos motoristas" e o topo de "Alertas de hoje" mostra "✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer".
3. Clique em "Enviar alterações (3)": "2 motoristas afetados. Prévia da mensagem:", o texto do fluxo 1, "Copiar mensagem" ("Mensagem copiada."), Bruno Carvalho e Vinícius Lima com o telefone e "Abrir no WhatsApp" (aba nova, só a linha de cada um), "Os outros 2 alertas continuam pendentes e não impedem este envio." Copiar e abrir não mudam nada.
4. "Marcar como enviadas": aviso "✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas." com "Voltar ao início →"; os blocos perdem o tracejado e o cabeçalho diz "✓ 3 alterações enviadas às HH:MM · tudo enviado". No Início, ficam os 2 bloqueantes da escala.
5. Desfazer: aplique a sugestão de Rogério Campos (ou "Afastar após a chegada") e clique em "Desfazer" no cartão "✓ Resolvido": a viagem volta e o conflito reaparece; o histórico da viagem tem "Desfez a troca na escala (Desfeito na escala antes do envio)".
6. Como `patricia.moura@exemplo.com.br`: a situação, o tracejado e o cartão "✓ Resolvido", sem o botão e sem "Desfazer".
7. As alterações e os envios ficam até a virada do dia (ADR-030), em `movia.escala_alteracao` e `movia.escala_envio`.

**CAs e testes:**
- CA-1: `EnvioDasAlteracoesComOSeedTest.ca1_ca4_ca5_fluxo1_doInicioAoEnvio_eOInicioFicaComDoisBloqueantes`; `CalculoDoEnvioTest.ca1_…`; `escala-015c.spec.ts` ("CA-1, CA-4 e CA-5: …").
- CA-2: `EnvioDasAlteracoesComOSeedTest.ca2_previaDoFluxo2_semOTipoDoDocumento`; `CalculoDoEnvioTest.ca2_…` e `rn4_…` (extra e tipo do veículo).
- CA-3: `EnvioDasAlteracoesComOSeedTest.ca3_duasTrocasNa015…` e `ca3_depoisDoEnvioComO1007…`; `CalculoDoEnvioTest.ca3_…` (os dois).
- CA-4: `EnvioDasAlteracoesComOSeedTest.ca1_ca4_ca5_…` (telefone "(31) 90000-1020", link `wa.me` só com a linha do Bruno, a prévia não marca nada); `CalculoDoEnvioTest.ca4_…`; `escala-015c.spec.ts` (área de transferência, "Mensagem copiada.", links, sem chamada de envio).
- CA-5: `EnvioDasAlteracoesComOSeedTest.ca1_ca4_ca5_…` (tracejado, "tudo enviado", histórico da empresa com Júlio Ramos, a hora, 3 e os nomes, sem o texto; o texto no registro do envio) e `ca5_aTrocaFeitaDepoisDeAPreviaAbrirContinuaPendente`; `CalculoDoEnvioTest.ca5_…`; `escala-015c.spec.ts` (aviso e "Voltar ao início →").
- CA-6: `EnvioDasAlteracoesComOSeedTest.ca6_…` (desfazer a sugestão com o histórico "veiculo: 1007 → 1009", 409 "Não dá para desfazer: a viagem 034 mudou depois." sem mudar nada, afastamento desfeito com o conflito citando 012 e 042, sem "Desfazer" depois do envio); `CalculoDoEnvioTest.ca6_…` e `rn7_…`; `escala-015c.spec.ts` (cartão, desfazer e 409).
- CA-7: `EnvioDasAlteracoesComOSeedTest.ca7_…` (Patrícia, Edson e Renata); `EnvioDasAlteracoesApiTest.ca7_…` (motorista criado no teste, manutenção, cliente e administrativo); `escala-015c.spec.ts` (CA-7); e2e `escala.spec.ts` (015c CA-7).
- CA-8: `EnvioDasAlteracoesApiTest.ca8_trafegoDeBNaoVeNemMarcaNemDesfazOQueEDeA`; `CatalogoRlsTest` inclui `escala_envio`.
- CA-9: `escala-015c.spec.ts` (esqueleto, erro da prévia com "Tentar de novo", marcar sem conexão com o diálogo aberto e nada marcado, 409 com a prévia recarregada, botão desabilitado com a dica e sem situação, 390 px); e2e `escala.spec.ts` (015c CA-9).

**Decisões:**
- **N calculado (RN-1 a RN-3):** o N do botão, o tracejado e a prévia saem da mesma conta (`CalculoDoEnvio`, sem banco): para cada viagem e campo, o valor do último envio (ou o da escala) contra o atual. Trocar e voltar não conta, e a viagem perde o tracejado. Mudou o comportamento da 015b, que contava qualquer alteração não enviada (ampliação da ADR-030).
- **Corte da prévia (RN-6):** a prévia devolve os ids das alterações que mostrou; "Marcar como enviadas" marca só esses, refaz o texto com eles e grava o texto no registro do envio. Com alteração desfeita depois da prévia, ou com uma mais antiga fora da lista, recusa com 409 e o diálogo recarrega a prévia.
- **Desfazer (RN-7):** vale para a ação inteira, só se ela ainda é a última troca do campo em cada viagem (e a viagem continua programada com o valor que a ação deixou); o afastamento desfeito fica marcado, e o índice único passa a valer só para o não desfeito (dá para afastar de novo). O administrativo vê o cartão "✓ Resolvido" sem o "Desfazer".
- **"Marcar como enviadas"** no lugar de "Enviar agora" e a frase "O Movia não envia sozinho: copie ou abra o WhatsApp e envie." (hipóteses da demanda).
- **Fluxo 1:** o aviso do envio tem "Voltar ao início →" (`/inicio`), como no design.
- **Perguntas não bloqueantes:** P-1 a prévia atende aos dois (texto para o grupo e um link por motorista); P-2 sem telefone no rodapé; P-3 segui a recomendação: a mensagem não cita o documento.
- [HIPÓTESE] Textos sem definição: "1 motorista afetado.", "O outro alerta continua pendente e não impede este envio.", "Fica 1 alerta.", "Sem telefone no cadastro", "Desfeito: 1009 → 1007 nas viagens 031, 034 e 051." (aviso do desfazer), "Desfez a troca na escala (…)" e "Desfez o afastamento após a chegada da viagem 012 (…)" nos históricos, as recusas ("Estas alterações já foram marcadas como enviadas.", "As alterações mudaram enquanto a prévia estava aberta. Abra a prévia de novo.", "Esta alteração já foi enviada aos motoristas. Para corrigir, faça uma troca nova."), "veículo agora: nenhum" quando a viagem fica sem veículo.

**Débitos técnicos:**
- O "atual" depende de toda troca de veículo e motorista de hoje passar pela escala: se a 018d editar o veículo ou o motorista fora dela, precisa registrar em `escala_alteracao` também.
- Os testes com banco rodaram só no CI (Docker fora do ar na máquina); a tela foi coberta pelos testes de componente, sem abrir no navegador com o backend.
- O e2e não marca como enviadas nem troca: o envio não se desfaz e mudaria os outros testes do dia; o fluxo 1 de ponta a ponta está no teste com o seed (API) e no de componente.
- Não há tela com os envios anteriores (fora do escopo); ficam em `escala_envio` e no histórico da empresa.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
