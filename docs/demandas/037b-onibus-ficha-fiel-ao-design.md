---
id: 037b
titulo: Deixar a ficha do ônibus igual ao design atual, com o Resumo completo e a aba Viagens
status: concluida
prioridade: MVP
depende_de: [037a, 006, 011a, 011c, 014a, 014b, 016b, 018a, 024, 015b]
telas: ["docs/design/atual/Cadastros-Onibus.dc.html (ficha: topo com Voltar, caminho e chip; barra de abas e ações; aba Resumo com galeria, quadro de situação, cartões rápidos, dados, Exigências do cliente e Histórico; aba Viagens; no <script>: stText, facts, exig, quick, TABS, tripsOf, TR, nada)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 037b — Deixar a ficha do ônibus igual ao design atual, com o Resumo completo e a aba Viagens

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A ficha do ônibus nasceu na 006 e ganhou as abas Documentos (011a) e Manutenção (024), RENAVAM e chassi (011c) e o "Avisar um problema" (016b). Ela ainda segue as exportações antigas: o bloco principal ocupa a largura toda, sem galeria nem cartões rápidos; o quadro de situação diz "Na frota, com os documentos obrigatórios em dia e fora da oficina." em vez de dizer se o ônibus está pronto ou em viagem; não há linha padrão, exigências do cliente nem aba Viagens.

O design atual (`docs/design/atual/Cadastros-Onibus.dc.html`, ADR-011) manda na apresentação. Esta é a segunda das três demandas da tela de ônibus (ver 037a, "Notas do analista"). Ela usa a situação do dia e os campos de leitura que a 037a coloca na API.

**Regras que não mudam:** permissões (006 RN-24; 016b; 024c), auditoria e histórico (006 RN-12 e RN-13), RENAVAM e chassi com "Mostrar" registrado (011c RN-4), documentos e renovação (011a), OS (024, 024b, 024c).

## O que muda (comparação com a tela de hoje)
| Parte | Hoje | Design atual (passa a valer) |
|---|---|---|
| Topo | Voltar, caminho e chip "● Na frota" | Voltar em pílula branca, caminho, chip da situação do dia (037a RN-2) |
| Ações | Abas, "Editar", "Avisar um problema" grafite, "⋯" só com Desativar/Reativar | Abas numa cápsula branca, "Editar" grafite, "Avisar um problema" vermelho-claro com ícone, "⋯" redondo de 44 px com Editar e Desativar/Reativar |
| Abas | Resumo · Documentos · Manutenção | Resumo · Documentos · Manutenção · Problemas (037c) · Viagens, com selos em Documentos, Manutenção e Problemas |
| Resumo | Bloco único: tipo, prefixo, placa, linha, quadro, dados, histórico | Duas colunas: galeria (Frente, Lateral, Interior) e, ao lado, tipo, prefixo de 52 px, placa, linha, quadro e três cartões rápidos; abaixo, dados, Exigências do cliente e Histórico |
| Quadro de situação | "Na frota, com os documentos obrigatórios em dia e fora da oficina." | "Pronto para rodar — próxima saída hoje às 13:20 (linha 104)", "Em viagem agora — linha 101, volta das 06:05 com Fernando Martins" |
| Dados | Sem linha padrão | Com "Linha padrão" |
| Viagens | Não existe | Aba com "Últimas viagens" e "Próximas viagens" |

## Objetivo
Quem abre a ficha de um ônibus vê a mesma tela do design em 1440 px: a situação do dia em palavras, a linha padrão, se ele atende a idade exigida pelo cliente, o próximo vencimento, a próxima preventiva e as últimas e próximas viagens dele.

## Histórias
- Como tráfego, quero ver na ficha se o ônibus está pronto, em viagem ou na oficina, e qual é a próxima saída dele, para decidir se ele pode cobrir uma linha.
- Como diretor, quero ver se o ônibus ainda atende a idade máxima do contrato, para planejar a troca antes de perder o cliente.
- Como tráfego, quero ver as últimas e as próximas viagens do ônibus, para entender o que ele fez e o que ainda vai fazer.

## Regras de negócio

**Topo e ações**
- **RN-1** **Topo:** "Voltar" (pílula branca, 14 px, 700, sombra leve, ícone de seta, `#f0f1f3` no hover), o caminho "Cadastros › Ônibus › 1009" ("Ônibus" sublinhado e clicável) e o chip da situação do dia (037a RN-2). Sem o selo "dados de exemplo". "Voltar" mantém a lista como estava (006 RN-6). _(fonte: design)_
- **RN-2** **Linha das ações:** à esquerda, as abas numa cápsula branca (`padding 4px`, cantos de 999 px, sombra leve); à direita:
  - "Editar" (grafite, 14 px, 700), só para o administrador e com o ônibus ativo (como hoje);
  - "Avisar um problema" (pílula vermelho-clara com o ícone de alerta, no desenho do topo da 038), para os perfis da 016b e com o ônibus ativo (como hoje);
  - "⋯" (círculo branco de 44 px, sombra leve), com "Editar" (administrador, ativo) e "Desativar" ou "Reativar" (administrador). Sem itens, o "⋯" não aparece (como hoje).

  _(fonte: design, `fx.canEdit`, `fx.menu` e `pop` com `inFicha`)_
- **RN-3** **Abas**, nesta ordem: Resumo · Documentos · Manutenção · Problemas · Viagens. Aba atual grafite com texto branco; as outras transparentes, `#4b4a48`; 14 px, 700, `padding 9px 18px`. Selos de 20 px, 12 px, 800, brancos:
  - Documentos: como hoje (011a RN-13: vermelho com algum vencido, laranja nos outros casos);
  - Manutenção: consertos abertos (OS que não estão concluídas nem canceladas) + itens do plano vencidos ou próximos, laranja;
  - Problemas: entra com a 037c.

  Cada aba tem endereço próprio (`?aba=viagens`, como as outras). A aba **Viagens não aparece para a manutenção** (018a RN-6), e `?aba=viagens` abre o Resumo para ela. A aba **Custos** do design não entra (ver "Fora do escopo"). _(fonte: design, `TABS`; badge de Manutenção: `e.os.length + plan.filter(falt < 1000)`, com "próximo" pela regra da 024)_

**Resumo**
- **RN-4** **Bloco principal** (cartão branco, cantos de 20 px, `padding 16px`, duas colunas `repeat(auto-fit, minmax(min(100%,420px),1fr))`, espaço de 24 px):
  - **galeria** de 380 px de altura: "Frente" à esquerda, ocupando as duas linhas (2/3 da largura), "Lateral" e "Interior" à direita; cada quadro com cantos de 16 px, fundo `#eef0f3` e o rótulo numa pílula branca no canto superior esquerdo. Como o sistema ainda não guarda fotos, cada quadro mostra no centro o ícone de ônibus `#9a9fa7` e "Sem foto" em cinza, sem botão de envio;
  - **ao lado:** o tipo e o modelo ("Ônibus · Mercedes-Benz OF-1721 / Caio Apache Vip", 14 px, 600, cinza); o prefixo (52 px, 800) com a placa num selo (17 px, 700, cantos de 8 px, fundo `#f5f6f8`, contorno `#e3e5e9`, espaçamento `.08em`); a linha "Linha padrão 302 — Metalúrgica Ferrovale · 2017 (9 anos) · 46 lugares · 778.310 km" (ou "Reserva · …"; sem o km quando ele não foi informado); o quadro de situação (RN-5); e, embaixo, os três cartões rápidos (RN-6).

  Para a manutenção, a linha começa pelo ano ("2017 (9 anos) · 46 lugares · 778.310 km"), sem linha padrão (037a RN-18). _(fonte: design, `fx.kind`, `fx.line`, galeria; "Sem foto": [HIPÓTESE], porque fotos são demanda futura)_
- **RN-5** **Quadro de situação** (cantos de 16 px, `padding 14px 18px`, 17 px, 700, ícone num círculo branco de 34 px; cores do chip da situação):

  | Situação | Texto |
  |---|---|
  | Pronto, com viagem programada de hoje até 7 dias | "Pronto para rodar — próxima saída hoje às 13:20 (linha 104)"; amanhã: "… amanhã às 05:20 (linha 104)"; depois: "… qua 08/10 às 05:20 (linha 104)" |
  | Pronto, Reserva, sem viagem nesse período | "Pronto para rodar — reserva livre agora" |
  | Pronto, com linha padrão e sem viagem nesse período | "Pronto para rodar" |
  | Pronto com documento obrigatório sem data | o texto de uma das linhas acima, um ponto e " Falta informar a validade de: CRLV e seguro APP/RC." (ex.: "Pronto para rodar — reserva livre agora. Falta informar a validade de: CRLV e seguro APP/RC."), no tom de aviso (laranja), como a 011a RN-11 |
  | Em viagem | "Em viagem agora — linha 101, volta das 06:05 com Fernando Martins" |
  | Na oficina | o texto de hoje (024 e 016b, com "Ver o aviso") e, se ainda há viagens **programadas de hoje** com o ônibus, " N viagens de hoje ainda estão com ele." e o link **"Trocar na Escala →"** (para os perfis que veem a Escala, 015a RN-8) |
  | Parado (documento) | o texto de hoje (011a RN-11), com o mesmo acréscimo das viagens de hoje e o link |
  | Desativado | o texto de hoje (006 RN-8) |

  Os textos "Na frota, …" deixam de existir. _(fonte: design, `stText` e `hasStLink`; acréscimo no parado: [HIPÓTESE], pela mesma razão da oficina)_
- **RN-6** **Cartões rápidos** (três, fundo `#f5f6f8`, cantos de 14 px): rótulo 14 px cinza, valor 18 px 800, apoio 14 px cinza:
  - "Km atual": "778.310" e "km rodados" (ou "—");
  - "Próximo vencimento": o texto e a cor da 037a RN-13 e, abaixo, o nome do documento;
  - "Próxima preventiva": o texto e a cor da 037a RN-14 e, abaixo, o item.

  _(fonte: design, `fx.quick`)_
- **RN-7** **Dados** (cartão branco abaixo; grade `repeat(auto-fill, minmax(210px,1fr))`, espaço 16×24 px; rótulo cinza 14 px, valor 15 px 700, apoio 14 px 600): Tipo · Modelo · Carroceria · Ano ("2017 · 9 anos") · Lugares · Ar-condicionado · Acessibilidade · Km atual · RENAVAM · Chassi (como hoje, com "Mostrar", 011c RN-4) · **Linha padrão** ("302 — Metalúrgica Ferrovale" com o nome da linha abaixo, "Contagem (Cidade Industrial) → Ferrovale"; ou "Reserva" com "cobre qualquer linha da frota"). A manutenção não vê "Linha padrão". Consumo de referência e consumo dos últimos 30 dias não entram (ver "Fora do escopo"). _(fonte: design, `fx.facts`)_
- **RN-8** **Exigências do cliente** (quadro `#f5f6f8`, cantos de 16 px, título 14 px 800), só sobre a **idade máxima** do contrato (014a, exigências), comparada com a idade de hoje:
  - **com linha padrão:** uma linha "✓ idade máxima 10 anos — atende até 2027" (verde `#1b6b33`) ou "× idade máxima 8 anos — não atende desde 2025" (laranja `#a3470a`). Atende enquanto a idade for menor ou igual ao limite: até o ano (ano do ônibus + limite); não atende a partir do ano seguinte;
  - **Reserva:** uma linha por contrato vigente com idade máxima, com o cliente na frente ("Mineração Pedra Alta: idade máxima 8 anos — atende até 2031");
  - contrato sem idade máxima: "✓ O contrato da <cliente> não tem limite de idade".

  Para a manutenção, o quadro não aparece. _(fonte: design, `fx.exig`; ano de "não atende desde": design soma só o limite, o que diria "não atende" no último ano em que ainda atende; corrigido: [HIPÓTESE])_
- **RN-9** **Histórico de alterações:** como hoje (006 RN-12 a RN-14), no desenho do design (título 14 px 800 `#4b4a48`; cada entrada com borda superior, "<autor> · <quando>" em cinza e o que mudou em 600).

**Aba Viagens**
- **RN-10** Dois grupos, cada um com título (17 px, 800) e tabela:
  - **"Últimas viagens":** até 8, as mais recentes de hoje para trás, com status concluída, não realizada, cancelada ou em andamento;
  - **"Próximas viagens":** até 8, as próximas programadas, de agora em diante.

  Janela: dos 30 dias anteriores aos 7 seguintes [HIPÓTESE, a janela do seed da 018c]. Viagens excluídas não entram (018b RN-10). Uma viagem conta para o ônibus se ele é o veículo dela. _(fonte: design, `tripsOf`, `last`, `nextT`)_
- **RN-11** **Colunas:** Nº ("023", 700) · Data ("06/10" e, abaixo em cinza, "hoje" ou o dia da semana abreviado: "seg", "ter"…) · Saída (prevista, "HH:mm") · Cliente / linha (cliente em 700 e, abaixo em cinza, "Linha 104 · Itabirito (Centro) → Mina Pedra Alta") · Turno ("B · ida") · Motorista (ou "a definir") · Status:

  | Status da viagem | Chip |
  |---|---|
  | concluída dentro da tolerância | "✓ no horário", verde |
  | concluída acima da tolerância (018a RN-3) | "! atrasada N min", laranja |
  | não realizada | "× não realizada", vermelho |
  | em andamento | "▶ em andamento", azul |
  | programada | "○ programada", cinza `#f0f1f3` / `#4b4a48` |
  | cancelada | "– cancelada", cinza `#f0f1f3` / `#6b6966` |

  Abaixo do chip, a nota "viagem extra" quando a viagem é extra. Cada linha abre a viagem (`/viagens/<id>`, 018a). _(fonte: design, `TST` e `TR`; "cancelada": [HIPÓTESE], o design não tem)_
- **RN-12** **Sem viagens no grupo:** desativado: "Desativado: não entra mais na escala."; Reserva: "Nenhuma viagem marcada. Reservas entram quando a Escala precisa."; nos outros casos: "Nenhuma viagem.". Abaixo dos grupos, o link "Ver todas em Viagens →" para `/viagens`. **Estados:** carregando (linhas-esqueleto) e erro ("Não foi possível carregar as viagens. Verifique sua conexão e tente de novo." com "Tentar de novo", sem derrubar o resto da ficha). _(fonte: design, `nada`; textos de erro: padrão da 011a RN-16)_

**API (leitura, sem migração)**
- **RN-13** A ficha (`GET /api/onibus/{id}`) passa a devolver os mesmos campos da 037a RN-19 e, além deles: a **próxima viagem programada** (de agora até 7 dias: data, saída, linha); o **nome da linha padrão**; as **exigências de idade** (do contrato da linha padrão, ou de todos os contratos vigentes para a Reserva); quantas **viagens programadas de hoje** ainda estão com o ônibus; o número do selo de Manutenção. Uma rota nova devolve as viagens da aba (`GET /api/onibus/{id}/viagens` ou equivalente), com 403 para a manutenção, o cliente e o motorista, e 404 para ônibus de outra empresa. Para a manutenção, a ficha não traz linha, cliente nem exigências. _(fonte: 018a RN-6; 014b RN-3; PROMPT-DEV §5)_

**Visual**
- **RN-14** O design manda (ADR-011), com Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar dos vermelhos de marca do design; cores de estado do design. Celular: o design não tem; abaixo de 768 px, as duas colunas do Resumo viram uma (a galeria em cima) e as tabelas da aba Viagens rolam de lado [HIPÓTESE].

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`). Dados: seed local da IML (ver 037a, "Dados de teste"). "O diretor" é `diretor.lessa@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`.

**Topo, ações e abas**
- **CA-1** (topo e ações) Dado a admin na ficha do 1009, Então vê "Voltar", "Cadastros › Ônibus › 1009", o chip "◔ Na oficina", as abas "Resumo", "Documentos", "Manutenção" (com o selo laranja "1": a OS-0241; o plano do 1009 não tem item vencido nem próximo), "Problemas" e "Viagens", e os botões "Editar", "Avisar um problema" e "⋯". O "⋯" tem "Editar" e "Desativar". Dado o diretor, Então não vê "Editar" nem "⋯", e vê "Avisar um problema".
- **CA-2** (abas por perfil) Dado `edson.pires@exemplo.com.br` (manutenção), Quando abre a ficha do 1004, Então não há a aba "Viagens", e o endereço `?aba=viagens` abre o Resumo. A rota das viagens da aba responde 403 para ele.

**Resumo**
- **CA-3** (pronto com próxima saída) Dado o diretor na ficha do 1004, Então:
  - o chip é "✓ Pronto para rodar", e o quadro, verde, diz "Pronto para rodar — próxima saída hoje às 13:20 (linha 104)";
  - a linha diz "Linha padrão 104 — Mineração Pedra Alta · 2022 (4 anos) · 46 lugares · 340.578 km";
  - Exigências do cliente: "✓ idade máxima 8 anos — atende até 2030".

  Dado a ficha do 1005, Então a aba Manutenção tem o selo "2" (a OS-0240 aberta e a troca de óleo próxima).
- **CA-4** (em viagem) Dado a ficha do 1001, Então o chip é "▶ Em viagem", e o quadro, azul, diz "Em viagem agora — linha 101, volta das 06:05 com Fernando Martins". Os dados mostram "Linha padrão" "101 — Mineração Pedra Alta" com "Contagem (Eldorado) → Mina Pedra Alta" abaixo.
- **CA-5** (oficina com viagens de hoje) Dado a ficha do 1009, Então o quadro, laranja, tem o texto de hoje da 024 seguido de " 3 viagens de hoje ainda estão com ele." e o link "Trocar na Escala →", que abre `/escala`. Dado `edson.pires@exemplo.com.br`, Então o mesmo quadro aparece **sem** o link. Dado as três viagens trocadas para o 1007 na Escala (015b) no próprio teste, Então o acréscimo e o link somem.
- **CA-6** (reserva) Dado a ficha do 1010, Então o quadro diz "Pronto para rodar — reserva livre agora", a linha começa por "Reserva · 2024 (2 anos)", e Exigências do cliente lista as cinco linhas, uma por contrato: "Mineração Pedra Alta: idade máxima 8 anos — atende até 2032", "Laticínios Vertente: idade máxima 10 anos — atende até 2034", "Metalúrgica Ferrovale: idade máxima 10 anos — atende até 2034", "Atlas Log — Centro de Distribuição: idade máxima 6 anos — atende até 2030" e "Hospital Vida Plena: idade máxima 7 anos — atende até 2031".
- **CA-7** (não atende) Dado um ônibus de 2016 cadastrado no teste com linha padrão numa linha da Pedra Alta (idade máxima 8), Então a idade "10 anos" e "× idade máxima 8 anos — não atende desde 2025" aparecem em laranja. Dado o 1002 (2018, Pedra Alta), Então aparece "✓ idade máxima 8 anos — atende até 2026".
- **CA-8** (cartões rápidos) Dado a ficha do 1003, Então os cartões mostram "Km atual" com "420.046" e "km rodados", "Próximo vencimento" com "vence 15/10 · em 9 dias" (laranja) e "Seguro APP/RC", e "Próxima preventiva" com "vencida há 1.200 km" (vermelho) e "Alinhamento e balanceamento".
- **CA-9** (galeria) Dado qualquer ficha, Então a galeria mostra "Frente" (2/3 da largura, duas linhas), "Lateral" e "Interior", cada quadro com o ícone de ônibus e "Sem foto", sem botão de envio.
- **CA-10** (sem data) Dado um ônibus cadastrado no teste sem documentos e sem linha padrão (como o 1019 da 006), Então o quadro, laranja, diz "Pronto para rodar — reserva livre agora. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.", e o cartão "Próximo vencimento" diz "sem data — completar".
- **CA-11** (manutenção no Resumo) Dado `edson.pires@exemplo.com.br` na ficha do 1009, Então a linha começa por "2017 (9 anos)", não há "Linha padrão" nos dados nem o quadro "Exigências do cliente", e a resposta da API da ficha não tem linha, cliente nem exigências.

**Viagens**
- **CA-12** (próximas e últimas) Dado o diretor na aba Viagens do 1004, Então:
  - "Próximas viagens" começa por "023", "06/10" com "hoje", "13:20", "Mineração Pedra Alta" com "Linha 104 · Itabirito (Centro) → Mina Pedra Alta", "B · ida", "Rodrigo Pinto" e "○ programada", seguida das 14:05, 21:20 e 22:05 de hoje, até 8 linhas;
  - "Últimas viagens" começa pela volta das 06:05 de hoje e pela ida das 05:20 de hoje, as duas "✓ no horário", até 8 linhas;
  - o link "Ver todas em Viagens →" abre `/viagens`.

  Quando o diretor clica na linha "023", Então abre a viagem 023 de 06/10.
- **CA-13** (em andamento e vazio) Dado a aba Viagens do 1001, Então a viagem "010" aparece em "Últimas viagens" com "▶ em andamento". Dado a aba do 1010, Então os dois grupos mostram "Nenhuma viagem marcada. Reservas entram quando a Escala precisa.". Dado o 1008 desativado no teste, Então mostram "Desativado: não entra mais na escala.".
- **CA-14** (erro só na aba) Dado que a rota das viagens falha e a da ficha não, Então a aba mostra "Não foi possível carregar as viagens. Verifique sua conexão e tente de novo." com "Tentar de novo", e o resto da ficha continua de pé. _(teste de componente)_

**Isolamento, permissões e o que não muda**
- **CA-15** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um ônibus, e A com linha, contrato e viagens, Quando um usuário de B chama a ficha e a rota de viagens com o id do ônibus de A, Então recebe 404; e a ficha do ônibus de B não traz nada de A (próxima saída, viagens, exigências).
- **CA-16** (o que não muda) Dado a ficha do 1009, Quando a admin edita o km, desativa e reativa pelo "⋯" e o diretor usa "Mostrar" no RENAVAM, Então tudo funciona como na 006 e na 011c, com as mesmas entradas no histórico e o mesmo registro de leitura. Dado `renata.duarte@exemplo.com.br` (cliente), Então a ficha e as viagens respondem 403.

**Visual**
- **CA-17** (comparação visual) Dado o diretor em 1440×900 na ficha do 1009 (Resumo) e do 1004 (Viagens), Quando as capturas do app são postas ao lado das capturas do design no mesmo estado, Então topo, ações, abas e selos, galeria, bloco principal, quadro, cartões rápidos, dados, Exigências do cliente, Histórico e as tabelas de Viagens seguem o design. **Diferenças aceitas:**
  - Poppins e vermelho da marca #E11D2E;
  - sem "dados de exemplo";
  - galeria com "Sem foto" (sem fotos e sem envio);
  - sem a aba Custos e sem "Consumo de referência" e "Consumo últimos 30 dias";
  - textos de oficina, parado e desativado das demandas anteriores, com o acréscimo das viagens de hoje;
  - números, nomes e datas do seed, e não do protótipo;
  - a aba Problemas entra com a 037c; a casca segue a 038.

**Não se aplica nesta demanda:** auditoria nova (só leitura; as ações que gravam são as de antes e mantêm o histórico); sem conexão do app do motorista.

## Dados de teste
| Registro | Usado em |
|---|---|
| 1004 (2022, linha 104, pronto; viagens de hoje: 05:20 e 06:05 concluídas, `V-20261006-023` 13:20 B ida com Rodrigo Pinto, 14:05, 21:20 e 22:05 programadas) | CA-2, CA-3, CA-12 |
| 1001 (linha 101, `V-20261006-010` em andamento, C volta 06:05, Fernando Martins) | CA-4, CA-13 |
| 1009 (OS-0241; viagens 031, 034 e 051 de hoje, programadas; linha 302, Ferrovale 10 anos) | CA-1, CA-5, CA-11, CA-16, CA-17 |
| 1010 (2024, Reserva, sem viagens) | CA-6, CA-13 |
| 1002 (2018, Pedra Alta 8 anos) | CA-7 |
| 1003 (seguro 15/10/2026; alinhamento vencido há 1.200 km) | CA-8 |
| 1008 (desativado no teste) | CA-13 |
| Ônibus de 2016 numa linha da Pedra Alta e ônibus sem documentos (como o 1019 da 006): criados no teste | CA-7, CA-10 |

Usuários do seed: Sr. Lessa, Marcela Bastos, Edson Pires, Renata Duarte. Empresas A e B: criadas no teste.

## Fora do escopo
- **Fotos** do ônibus (envio, galeria com imagem, passo "3. Fotos" do painel): demanda futura de fotos.
- **Aba Custos** (oficina, diesel, acumulado e custo por km): o sistema não tem abastecimento nem consumo, e o diesel do design é estimado; os custos de oficina já estão na aba Manutenção (037c). Fica para uma demanda de custos por ônibus (pergunta P-1).
- **Consumo** de referência e dos últimos 30 dias: a massa tem os números (`consumo_referencia_km_l`, `consumo_medio_km_l_30d`), mas o sistema não registra abastecimento; mostrar um número congelado seria inventar.
- **"O sistema percebeu"** e a aba Problemas (037c).
- **Selo "novo"**, **Excluir** e "Desfazer" nos avisos.
- Exigências do cliente além da idade (tipo de veículo, ar-condicionado, outras).
- Lista (037a); painel, modais, abas Documentos e Manutenção e importação (037c); casca (038).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) A aba Custos do design soma oficina e diesel (estimado pelo consumo) e calcula o custo por km. Abrimos uma demanda de custos por ônibus, só com a oficina (que já existe nas OS) e o km rodado das viagens, deixando o diesel para quando houver abastecimento? — quem responde: Isabela.
  - **Decidido pelo dev, pela recomendação do analista (sem resposta da Isabela):** sim. A aba Custos fica para uma demanda de custos por ônibus, só com a oficina (OS) e o km rodado das viagens; o diesel entra quando houver abastecimento. Nada disso nesta demanda.

## Notas do analista
- **Tamanho estimado:** M, cerca de 3 dias: 1 dia de API (ficha e rota de viagens) e 2 de tela. Se apertar, cortes nesta ordem: (1) "Trocar na Escala →" e o acréscimo das viagens de hoje (parte da RN-5, CA-5); (2) Exigências do cliente para a Reserva (parte da RN-8, CA-6).
- **Testes de outras demandas que mudam:** 006 CA-4 e CA-5 (layout e quadro); 011a CA-9 (texto "Na frota, com os documentos obrigatórios em dia…"); 024 CA-4 (chip "Na oficina" com o ícone "◔"); 011c CA-1 (posição de RENAVAM e chassi na grade).
- **Ligação:** 037a (situação, campos de leitura), 037c (aba Problemas e o desenho das abas Documentos e Manutenção), 038 (botão "Avisar um problema" do topo, mesmo desenho), demanda futura de fotos.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
Sem migração. Em cima da 037a (PR #69).

- **Backend (frota):** a ficha (`GET /api/onibus/{id}`) passa a usar o mesmo cálculo da lista (`SituacaoDaLista`, com um ônibus só) e ganha o campo `ficha` (classe nova `ResumoDaFicha`): próxima viagem programada (hoje até 7 dias), viagens programadas de hoje, nome da linha padrão e exigências de idade (contrato da linha padrão; na Reserva, os contratos vigentes com idade máxima, na ordem das linhas). Nada de linha, cliente nem exigências para a manutenção.
- **Rota nova** `GET /api/onibus/{id}/viagens` (administrador, diretor, administrativo e tráfego): últimas (até 8, de hoje para trás, 30 dias) e próximas (até 8, programadas, até 7 dias). 404 para ônibus de outra empresa (o RLS esconde o ônibus).
- **APIs públicas:** `ViagensDaEmpresa.doVeiculo(veiculo, inicio, fim)` (uma consulta), `ManutencaoDaFrota.Resumo` com a quantidade de itens do plano vencidos ou próximos (selo de Manutenção), `SituacaoDaLista.LinhaPadrao` com o nome da linha.
- **Frontend:** `ficha-do-onibus.*` refeita no desenho do design (topo, cápsula de abas com selos, ações, galeria "Sem foto", bloco principal, quadro, cartões rápidos, dados com Linha padrão, Exigências do cliente, Histórico); aba Problemas como lugar reservado para a 037c (sem conteúdo); componente novo `aba-viagens-do-onibus` com carregando, erro e vazio. Funções puras do texto do quadro, da linha e das exigências em `frota/ficha.ts`; textos de vencimento e preventiva da lista passam para `onibus.ts`, para a lista e a ficha usarem os mesmos.
- **Testes:** integração com o seed (relógio 06/10/2026 06:40), isolamento A/B, componente (ficha e aba Viagens), ponta a ponta das specs da ficha.
- **Riscos:** muitos testes antigos conferem "Na frota" e o "▲" da oficina (006, 011a, 024): mudam como a demanda manda. Aba Problemas: entra na barra, mas o conteúdo é da 037c.
## Notas do dev
Branch: `demanda/037b-onibus-ficha-fiel-ao-design`, empilhada sobre a 037a (PR #69). Sem migração.

**Como testar manualmente**
1. Suba o ambiente local com o seed e entre como `diretor.lessa@exemplo.com.br`. Abra Cadastros › Ônibus › 1004: chip "✓ Pronto para rodar", quadro verde "Pronto para rodar — próxima saída hoje às 13:20 (linha 104)", galeria com "Sem foto", cartões rápidos, "Linha padrão" nos dados e "Exigências do cliente".
2. Clique em "Viagens" (`?aba=viagens`): "Últimas viagens" e "Próximas viagens", até 8 cada. Clique numa linha: abre a viagem em `/viagens/<id>`.
3. Abra o 1009: chip "◔ Na oficina", selo "1" em Manutenção, quadro laranja com " 3 viagens de hoje ainda estão com ele." e "Trocar na Escala →". Troque as três na Escala e volte: o acréscimo e o link somem.
4. Abra o 1010 (Reserva): "Pronto para rodar — reserva livre agora" e as cinco exigências, uma por contrato.
5. Entre como `marcela.bastos@exemplo.com.br`: "Editar", "Avisar um problema" e o "⋯" com "Editar" e "Desativar". Entre como `edson.pires@exemplo.com.br`: sem a aba Viagens (`?aba=viagens` abre o Resumo), sem "Linha padrão" e sem "Exigências do cliente".

**Decisões**
- **Um lugar decide a situação:** a ficha usa o mesmo cálculo da lista (`SituacaoDaLista`, com um ônibus só) e ganha o campo `ficha` (classe nova `frota/internal/ResumoDaFicha`): próxima viagem, viagens programadas de hoje e exigências. A rota nova é `GET /api/onibus/{id}/viagens` (administrador, diretor, administrativo e tráfego; 404 para ônibus de outra empresa, pelo RLS).
- **APIs públicas novas:** `ViagensDaEmpresa.doVeiculo(veiculo, inicio, fim)` (uma consulta); `ManutencaoDaFrota.Resumo.preventivasVencidasOuProximas` (selo de Manutenção = consertos abertos + itens vencidos ou próximos); `SituacaoDaLista.LinhaPadrao` com o nome da linha e o contrato.
- **Próxima saída e "Próximas viagens":** as viagens com status `programada` de hoje até 7 dias, pela data e pela saída, mesmo a de hoje cuja hora já passou (ela continua programada). "Últimas viagens": concluída, não realizada, cancelada ou em andamento, de hoje para trás, até 30 dias.
- **Manutenção:** a ficha não traz linha, cliente, próxima viagem nem exigências; traz só o número de viagens de hoje, porque o quadro da oficina mostra o acréscimo para ela (CA-5), sem o link. Em viagem, o quadro dela diz só "Em viagem agora".
- **Dia da semana:** o calendário real ("qui 08/10" em 2026). O exemplo "qua 08/10" da RN-5 veio do protótipo.
- **Idade em laranja** quando chega à idade máxima do contrato (maior ou igual), como na lista (037a RN-12).
- **Reserva sem contrato com limite de idade:** "Nenhum contrato vigente tem limite de idade." [HIPÓTESE: a demanda não tem esse caso; não acontece no seed].
- **Aba Problemas:** aparece na barra, sem selo, com "Os problemas avisados deste ônibus vão aparecer aqui." e o link para o aviso em aberto, se houver. O conteúdo é da 037c.
- **"Avisar um problema"** usa os tokens do botão da casca da 038 (fundo `#fdecea`, texto `#C8152A`).
- **P-1:** decidida pela recomendação do analista (ver "Perguntas em aberto").
- **Textos compartilhados:** o chip da situação, o próximo vencimento e a próxima preventiva saíram da lista para `frota/situacao-do-dia.ts`; os textos da ficha ficam em `frota/ficha.ts` (funções puras).
- **Testes antigos alterados, como a demanda manda:** 006 CA-5 e 011a CA-7, CA-9 e RN-13/RN-22 (fim do "Na frota"), 024 CA-4 (ícone "◔" e quadro laranja); ponta a ponta `onibus-006`, `documentos-onibus` e `manutencao` (com o selo, o nome da aba Manutenção virou `/^Manutenção/`), e os dois da 011a em `e2e-qa`.

**Comparação visual (CA-17)** — `docs/qa/capturas/037b/`: `design-1009-resumo.png` × `app-1009-resumo.png` e `design-1004-viagens.png` × `app-1004-viagens.png`, em 1440 px como diretor, e `app-1004-celular.png` (390 px). O app foi capturado com o seed num dia real (14/10), por isso as datas e os números diferem do protótipo. Além das diferenças aceitas: o diretor não tem "Editar" nem "⋯" (só a admin, 006 RN-24); o nome do cliente é o completo do cadastro ("Metalúrgica Ferrovale"), e não o apelido do protótipo; o quadro da oficina tem o texto das demandas anteriores, mais longo.

**Débitos**
- `quadroDoOnibus` (documentos) ainda tem os ramos "Na frota, …"; a ficha não os usa mais. Ficaram porque os testes da 011a e da 024 os conferem como função.
- O SCSS da ficha passou do orçamento de aviso do Angular (9,6 kB para 8 kB); o build só avisa, como já acontece com a lista e a Escala.
- `ContratosApiTest.ca3` é instável fora desta demanda: confere que o JSON não contém "650", e um UUID aleatório pode conter (falhou uma vez no `verify` e passou na repetição).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
