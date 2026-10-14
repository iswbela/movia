---
id: 033a
titulo: Deixar a tela de Alertas e o sino iguais ao design atual e anexar o documento renovado direto da linha do alerta
status: concluida
prioridade: MVP
depende_de: [011a, 011b, 016a, 017a]
telas: ["docs/design/atual/Alertas.dc.html (versão 1a, cartões): cabeçalho, resumo por severidade, filtro Categoria, grupos, linha do alerta, quadro 'Como funciona', modal 'Anexar documento renovado', aviso no rodapé (toast)", "docs/design/atual/Alertas.dc.html: sino do topo e número ao lado de 'Alertas' no menu lateral", "docs/design/atual/Alertas 1b.dc.html (versão 1b, tabela): avaliada e não adotada (RN-1)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 033a — Deixar a tela de Alertas e o sino iguais ao design atual e anexar o documento renovado direto da linha do alerta

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A tela de Alertas (016a, com as preventivas da 017a) foi feita a partir de exportações antigas do design. O design atual está em `docs/design/atual/` (ADR-011; `LEIA-ME.md`) e, para Alertas, tem duas versões: **1a** (`Alertas.dc.html`, cartões agrupados por severidade) e **1b** (`Alertas 1b.dc.html`, uma tabela só, com ordenação). Hoje a tela segue a estrutura da 1a, mas difere em textos, pesos, na linha do alerta, no quadro "Como funciona", nos botões do cabeçalho e no número ao lado de "Alertas" no menu, e não tem nenhuma das ações das linhas.

**Ações das linhas do design e onde ficam:**

| Ação do design | Existe hoje no backend? | Onde entra |
|---|---|---|
| **Anexar** (modal "Anexar documento renovado") | **Sim.** A renovação da 011a/011b (`POST /api/onibus/{id}/documentos` e `POST /api/motoristas/{id}/documentos`, só administrador) e o modal da ficha (`documentos/modal-do-documento`) | **Aqui (033a)**, para documento, reaproveitando a API e o modal. Nenhuma API nova |
| **Adiar** com **"Desfazer"** | **Não.** Não há onde guardar o adiamento | **033b** (migração e API novas) |
| **Em andamento** (com responsável) | **Em parte.** "Assumir" e "Trocar responsável" existem nas pendências da 016b (`/api/pendencias/{id}/assumir`, `/responsavel`), mas a pendência de **prazo** de cada documento e preventiva só nasce com a **017b**, que está `pronta` e sem código | **033c**, depois da 017b |
| **Ver solução sugerida** e **Concluir** (linhas de problema) | **Não.** São da **016c** (`pronta`, sem código) | **Fora desta série:** ficam na 016c, com os ajustes listados em "Notas do analista" |
| **Configurar avisos** (modal com faixas e canais) | Faixas existem no banco (V16), sem tela | **035** (Configurações). Ver RN-11 |
| **Exportar** | Não | Fora (016a, "Fora do escopo"). Aqui o botão aparece indisponível (RN-10) |

**Divisão.** O pedido inteiro (fidelidade + Anexar + Adiar + Em andamento) passa de 3 dias e tem dependências diferentes. Ficou assim:
- **033a (esta):** fidelidade visual da tela, do sino e do número no menu, os textos de prazo do design e "Anexar" na linha de documento. Sem migração. Cerca de 2 dias.
- **033b** (`033b-alertas-adiar-lembrete-com-desfazer.md`): "Adiar" por 7 dias com "Desfazer". Migração nova. Depende só desta.
- **033c** (`033c-alertas-em-andamento-com-um-toque.md`): "Em andamento" com um toque e o encerramento na hora da pendência de prazo ao renovar. Depende da 017b.

## Objetivo
Quem está na gestão abre Alertas e vê a tela igual ao design atual (versão 1a), com o sino e o número no menu batendo com a tela; o administrador anexa o documento renovado direto na linha do alerta, sem abrir a ficha, e a linha sai da lista na hora.

## Histórias
- Como admin da empresa, quero anexar o seguro renovado do 1003 direto em Alertas, para não ter de procurar o ônibus e a aba Documentos.
- Como diretor, quero ver no menu e no sino quantos alertas há, com o mesmo número da tela, para saber se preciso entrar.
- Como tráfego, quero ler o prazo do jeito curto do design ("venceu ontem", "9 dias"), para bater o olho e entender.

## Regras de negócio

**Versão escolhida**
- **RN-1** **Versão 1a (cartões).** A tela segue `Alertas.dc.html`. A 1b não é adotada. Motivos:
  - a 1a agrupa por severidade, que é como o diretor pensa ("o que está vencido?"), e os grupos já existem (016a), o que dá menos retrabalho e menos risco para os testes da 016a e da 017a;
  - a coluna **Status** da 1b ficaria quase toda "Aberto" até a 017b e a 033c existirem; a ordenação por coluna e os "Ver detalhes" da 1b servem mais às linhas de problema da 016c, que ainda não existe;
  - a tabela da 1b exige 1.130 px de largura e rola de lado abaixo disso; a 1a se reorganiza sozinha em telas menores, como já faz no celular.

  Se a coordenação preferir a 1b, esta demanda volta para rascunho: muda a estrutura inteira da lista. _(fonte: design 1a e 1b; plano acelerado §9)_

**Cabeçalho, resumo e filtros**
- **RN-2** **Cabeçalho:** linha de cima "Vencimentos e alertas" (13 px, 600, cinza), sem "versão 1a · ver 1b (tabela)", que é do protótipo; título "O que vence e o que precisa de atenção" (28 px, **800**, `letter-spacing -.02em`, altura de linha 1.15). À direita, os botões claros em pílula (fundo branco, 14 px, 600, `padding 11px 18px`, sombra `0 1px 2px rgba(20,24,40,.04)`): "Exportar" (RN-10) e, quando a 035 estiver na `main`, "Configurar avisos" à esquerda dele (RN-11). _(fonte: design 1a, linhas 48–55)_
- **RN-3** **Cartões do resumo**, nesta ordem: Vencido · Crítico · Atenção · Planejamento, com os subtítulos de hoje ("bloqueia nova viagem", "até 15 dias", "até 30 dias", "mais de 30 dias ou sem data", com os dias da empresa). O número fica em 30 px, **800**. Cartão ativo: fundo da cor clara da severidade e contorno interno de 2 px na cor da severidade; inativo: branco com a sombra leve. Clicar filtra e clicar de novo tira o filtro, com `?severidade=` no endereço, como na 016a. O cartão "Problemas de hoje" do design é da 016c. _(fonte: design 1a, linhas 58–62 e `renderVals`; 016a)_
- **RN-4** **Filtro Categoria:** rótulo "Categoria" e chips em pílula: "Todas", "documento", "preventiva", e "jornada", "contrato", "frota", "consumo", "multa" indisponíveis com a dica "Em breve", como hoje. Chip ativo grafite com texto branco; inativo branco. O chip "problema" do design entra com a 016c, entre "Todas" e "documento". _(fonte: design 1a, `catsList`; 016a; 017a RN-7)_

**Grupos e linhas**
- **RN-5** **Cartão de cada grupo:** fundo branco, canto 20 px, sombra leve; cabeçalho com a bolinha de 10 px, o nome em 17 px **800** e "N alertas" (ou "1 alerta") em 13 px cinza. _(fonte: design 1a, linhas 73–74)_
- **RN-6** **Linha do alerta**, na estrutura do design: à esquerda, um bloco com o **texto** (15 px, **600**), embaixo o **chip da categoria** e, no mesmo bloco, à direita, o **prazo** (negrito, na cor do grupo) com a **data** embaixo (13 px, cinza); depois, à direita, os **botões**, na ordem do design: o atalho principal (pílula grafite) e "Anexar" (pílula cinza, RN-8). Linha com `padding 14px 24px` e divisória `#f0f1f3` em cima. O texto e o chip ficam como hoje: "Seguro APP/RC — ônibus 1003", "Revisão de freios — micro 1015" (nomes do catálogo de tipos da 011a e do plano da 024). _(fonte: design 1a, linhas 76–88)_
- **RN-7** **Prazo com os textos do design**, só na tela de Alertas:

  | Situação | Texto (design) | Hoje (016a) |
  |---|---|---|
  | documento vencido há 1 dia | "venceu ontem" | "vencido há 1 dia" |
  | documento vencido há N dias | "venceu há N dias" | "vencido há N dias" |
  | documento vence hoje | "vence hoje" [HIPÓTESE: o design não tem o caso] | "vence hoje" |
  | documento vence em 1 dia | "1 dia" [HIPÓTESE, pelo padrão do design] | "vence amanhã" |
  | documento vence em N dias | "N dias" | "vence em N dias" |
  | documento sem data | "sem data — completar" (sem mudança) | igual |
  | preventiva | "vencida há 1.200 km", "faltam 420 km" (sem mudança) | igual |

  A aba Documentos das fichas, o cartão 4 do Início e "Precisa de você agora" **continuam** com os textos da 011a (RN-8), que são os do design da ficha (`Cadastros-Onibus.dc.html`: "vencido há", "vence em"). _(fonte: design 1a, `alertas()`; Cadastros-Onibus.dc.html, `DST`)_

**Anexar**
- **RN-8** **"Anexar"** na linha de **documento**, só para o **administrador** (quem renova na ficha, 011a RN-28 e 011b), e só com o dono ativo (desativado não gera alerta, 016a RN-3):
  - abre o modal da ficha (011a RN-19 a RN-24), com o desenho do design: título "Anexar documento renovado", embaixo o **texto da linha** ("Seguro APP/RC — ônibus 1003"), a área "Arraste o PDF ou a foto aqui, ou escolha um arquivo", o campo "Nova validade" (dd/mm/aaaa) e os botões "Cancelar" e **"Salvar e encerrar alerta"** (vermelho da marca). As validações, as mensagens, o arquivo opcional, o laudo protegido (011b) e o 409 de renovação simultânea são os da 011a/011b, sem mudança;
  - na linha **"sem data — completar"** (Planejamento, sem documento atual), o mesmo botão abre o modo "Informar documento" da 011a, com o título e o botão "Salvar" de lá;
  - ao salvar: a lista, o resumo, o sino e o número do menu se atualizam **sem recarregar a página**, e aparece o aviso no rodapé (toast do design: fundo grafite, pílula, centro embaixo):
    - se a linha saiu dos alertas: "✓ Documento anexado e validade atualizada. Alerta encerrado.";
    - se a nova validade ainda cai numa faixa de alerta (ex.: 20/10/2026): "✓ Documento anexado e validade atualizada." [HIPÓTESE], e a linha muda de grupo ou de prazo;
    - sem "Desfazer": a renovação cria um documento novo e o anterior fica substituído (ADR-025, "nada se apaga"); para corrigir, renova-se de novo pela ficha;
  - o histórico é o da renovação pela ficha (011a RN-29), no dono, com o autor da sessão: "Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027".
  - **Não aparece** na linha de preventiva (o design mostra, mas não há documento a anexar: a preventiva sai ao concluir a OS, 024b), nem para os outros perfis (a API já responde 403).

  _(fonte: design 1a, modal `mAnexar`, `confirmAnexar` e quadro "Como funciona"; 011a RN-19 a RN-29; 011b; texto do toast parcial: [HIPÓTESE])_

**Quadro lateral**
- **RN-9** **"Como funciona"**, à direita (300 a 360 px), com as bolinhas e os textos do design, nos dias da empresa:
  - "**Vencido** — veículo ou motorista não entra em nova viagem; as já escaladas viram alerta na escala." (igual);
  - "**Crítico** — vence em até 15 dias." (igual);
  - "**Atenção** — até 30 dias ou preventiva próxima." (o design diz "…, preventiva próxima ou jornada acima do limite": jornada ainda não existe);
  - "**Planejamento** — mais de 30 dias ou sem data." (o design completa com "renovação de contrato, idade de veículo, consumo": ainda não existem);
  - nota: "Anexar o documento renovado atualiza a validade e encerra o alerta." (texto do design; hoje é "Renovar o documento na ficha…"). A frase "Os prazos são configuráveis." entra com a 035.

  A linha "Problema" é da 016c. O quadro **"Quem recebe os avisos"** não entra: não há cadastro de destinatários nem de canais (RN-11). _(fonte: design 1a, linhas 98–117)_

**Exportar, Configurar avisos, sino e menu**
- **RN-10** **"Exportar"** aparece no cabeçalho, indisponível, com a dica "Em breve" e o "(em breve)" para leitor de tela, no padrão dos itens indisponíveis do menu (004 RN-2). _(fonte: design 1a; 016a, "Fora do escopo": exportar)_
- **RN-11** **O que fica para a 035 (Configurações):**
  - o botão "Configurar avisos", **só para o administrador**, que leva a `/configuracoes?secao=prazos` (035 RN-8: tela, e não o modal do design);
  - a frase "Os prazos são configuráveis." no "Como funciona";
  - os campos "Crítico a partir de" e "Atenção a partir de" do modal do design (são os da seção Prazos da 035, RN-7).

  Ficam **sem dono** (nem 033, nem 035): os **canais** do modal (Sistema, E-mail, WhatsApp) e o quadro **"Quem recebe os avisos"** (035, "Fora do escopo"). Registrados em "Notas do analista". _(fonte: 035 RN-7, RN-8 e "Fora do escopo")_
- **RN-12** **Sino do topo:** como hoje (016a), com o desenho do design: círculo de 44 px, fundo vermelho claro **só na tela de Alertas** (nas outras telas o fundo é cinza, como no design e na 038, D-3), ícone do sino; selo vermelho da marca no canto (`top -3px; right -3px`, 20 px de altura, 11 px, **800**). Leva a `/alertas`; nome acessível "Alertas: 10". Sem selo com zero ou quando a consulta falha (016a, mantido: o design mostra sempre o número porque o protótipo nunca chega a zero). _(fonte: design 1a, linha 42; 016a)_
- **RN-13** **Número ao lado de "Alertas" no menu lateral** (novo): pílula vermelha da marca, texto branco 11 px **800**, altura 20 px, mínimo 22 px de largura, à direita do rótulo, com **o mesmo total do sino**, da mesma consulta (sem pedido a mais). Some com zero ou quando a consulta falha. O nome acessível do item passa a "Alertas, 10 alertas" [HIPÓTESE]. O destaque do item ativo e o resto do menu são da casca (004), sem mudança aqui. _(fonte: design 1a, linha 20; 016a "mesma contagem")_
- **RN-14** **Mesma contagem e nada mais muda:** o cálculo, os grupos, a ordem das linhas, os perfis (016a RN-5; 017a RN-9), os atalhos da preventiva (017a RN-5) e os números do cartão 4 do Início continuam os de hoje. Esta demanda **não** cria tabela, migração nem regra de cálculo. Se o dev precisar dos ids do documento e do tipo para abrir o modal, ele pode devolvê-los no alerta ou ler a aba do dono ao clicar; os dois são aceitos. _(fonte: brief de fidelidade, "comportamento que já existe não pode quebrar")_
- **RN-15** **Celular:** o design de Alertas não tem versão de celular. O comportamento atual abaixo de 768 px (resumo em 2 colunas, categorias rolando de lado, linhas em bloco) continua; os botões da linha passam para baixo do bloco, em linha, quebrando quando não cabem. O modal ocupa a largura toda com 16 px de margem. _(fonte: 016a "Celular"; [HIPÓTESE] na posição dos botões)_
- **RN-16** Formatos pt-BR: datas dd/mm/aaaa, km com ponto de milhar, o veículo pelo tipo e pelo prefixo. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed local da IML com os documentos da 011a/011b e o plano da 024. Os números são os da 017a (sem o aviso do 1009 da 016c; se a 016c já estiver na `main`, some 1 em Vencido e 1 no sino e no menu).

- **CA-1** (caminho principal) Dado `diretor.lessa@exemplo.com.br`, Quando clica em "Alertas" no menu, Então vê:
  - o cabeçalho "Vencimentos e alertas" / "O que vence e o que precisa de atenção", sem "versão 1a", com "Exportar" indisponível e **sem** "Configurar avisos";
  - o resumo **4 · 2 · 4 · 0**, com "bloqueia nova viagem", "até 15 dias", "até 30 dias", "mais de 30 dias ou sem data";
  - o grupo Vencido com "4 alertas": "Licença de fretamento — ônibus 1011" ("venceu há 6 dias", 30/09/2026, "Ver veículo"), "Exame toxicológico — Rogério Campos" ("venceu ontem", 05/10/2026, "Ver motorista"), "Alinhamento e balanceamento — ônibus 1003" ("vencida há 1.200 km", "por km", "Gerar OS") e "Revisão de freios — micro 1015" ("vencida há 150 km", "por km", "Ver OS-0238");
  - o grupo Crítico: "Seguro APP/RC — ônibus 1003" ("9 dias", 15/10/2026) e "CNH — Sabrina Silva" ("14 dias", 20/10/2026);
  - o grupo Atenção: aferição do 1006 ("22 dias", 28/10/2026), CRLV do micro 1014 ("25 dias", 31/10/2026), curso de Thiago Santos ("28 dias", 03/11/2026) e a troca de óleo do 1005 ("faltam 420 km", "Ver OS-0240");
  - o sino com **10** e o número **10** ao lado de "Alertas" no menu;
  - o quadro "Como funciona" com os textos da RN-9 e **sem** "Quem recebe os avisos";
  - nenhuma linha com "Anexar" (o diretor não renova documentos).
- **CA-2** (textos de prazo só em Alertas) Dado o diretor, Quando abre a ficha do 1011 na aba Documentos, Então a licença continua "vencido há 6 dias"; o cartão "Alertas e ocorrências" do Início continua com os textos de hoje ("vencido há 6 dias"). Dado o relógio em **14/10/2026, 06:40**, Então o seguro do 1003 aparece em Alertas como "1 dia" e, na ficha, "vence amanhã". Dado o relógio em **15/10/2026**, Então aparece "vence hoje" nos dois lugares.
- **CA-3** (Anexar, alerta encerrado) Dado `marcela.bastos@exemplo.com.br` (administrador) em Alertas, Então as 7 linhas de documento têm "Anexar" e as 3 de preventiva não. Quando clica em "Anexar" na linha "Seguro APP/RC — ônibus 1003", Então abre o modal "Anexar documento renovado" com "Seguro APP/RC — ônibus 1003", a área de arquivo, "Nova validade" e "Salvar e encerrar alerta". Quando informa **15/10/2027**, anexa um PDF fictício e salva, Então:
  - aparece "✓ Documento anexado e validade atualizada. Alerta encerrado.";
  - a linha some, o resumo passa a **4 · 1 · 4 · 0**, e o sino e o número do menu passam a **9**, sem recarregar a página;
  - o histórico do 1003 tem "Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027" e "Seguro APP/RC — arquivo anexado", com Marcela Bastos e a hora;
  - o diretor, ao abrir o Início, vê 4 vencidos, 1 crítico e 4 em atenção.
- **CA-4** (Anexar, validações e casos) Dado a Marcela no modal do CA-3:
  - Quando informa 01/10/2026, Então vê a mensagem de data passada da 011a e o botão continua desabilitado;
  - Quando informa **20/10/2026** e salva, Então aparece "✓ Documento anexado e validade atualizada." e a linha continua em Crítico, com "14 dias" e 20/10/2026;
  - Dado que outra pessoa renovou o mesmo seguro depois de o modal abrir, Quando salva, Então vê a mensagem de renovação simultânea da 011a (409) e nada é gravado;
  - Quando clica em "Cancelar" ou aperta Esc, Então o modal fecha sem gravar, e o foco volta ao botão "Anexar" da linha.

  Dado a Marcela na linha "Exame toxicológico — Rogério Campos", Quando renova com 05/10/2027, Então o resumo passa a 3 · 2 · 4 · 0, e o histórico de Rogério Campos registra a renovação com o arquivo como campo sensível (011b). Dado uma empresa criada no teste com um ônibus sem o CRLV ("sem data — completar"), Quando a administradora clica em "Anexar" nessa linha, Então abre "Informar documento", e, ao salvar uma validade de 10/03/2027, a linha sai de Planejamento.
- **CA-5** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego) e `edson.pires@exemplo.com.br` (manutenção), Então nenhum vê "Anexar", e um `POST` de renovação feito por eles responde 403 em `ProblemDetail` pt-BR (como hoje). O Edson vê **3 · 1 · 3 · 0**, o sino e o menu com **7**, e só linhas de ônibus. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então não veem o sino nem o item "Alertas", e a API de alertas responde 403.
- **CA-6** (sino e menu) Dado o diretor, Então o sino e o número do menu mostram o mesmo valor em todas as telas da casca, de **uma** consulta ao total por navegação (como na 016a). Dado uma empresa sem alertas, Então nem o sino nem o menu têm número, e o sino se chama "Alertas: 0". Dado que a consulta do total falha, Então nenhum dos dois tem número e a casca continua de pé.
- **CA-7** (o que fica de fora) Dado a Marcela, Então "Configurar avisos" **não** aparece enquanto a 035 não estiver na `main` (com a 035, aparece só para ela e leva a `/configuracoes?secao=prazos`, CA da 035). "Exportar" não faz nada ao clicar e mostra "Em breve" ao passar o mouse. Os chips "jornada" a "multa" continuam "Em breve".
- **CA-8** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um ônibus com o seguro vencendo em 9 dias e uma administradora, Quando a administradora de B abre Alertas, Então vê só o seguro de B, e o sino e o menu mostram 1. Quando ela renova pelo modal mandando o id do ônibus ou do documento de A, Então recebe 404 e nada de A muda (011a RN-23).
- **CA-9** (estados) Dado uma resposta lenta, Então aparecem os grupos-esqueleto; dado que a consulta falha, Então "Não foi possível carregar os alertas. Verifique sua conexão e tente de novo." com "Tentar de novo"; dado uma empresa sem alertas, Então "Nenhum documento vencido ou perto de vencer."; dado o filtro Crítico com "preventiva", Então "Nenhum alerta nesta categoria." com "Limpar filtros". Dado a rede caindo ao salvar no modal, Então o modal continua aberto com o que foi digitado e a mensagem de falha da 011a, e a lista não muda. Dado a resposta 403 em `/api/alertas`, Então a tela mostra "Acesso não autorizado". _(testes de componente)_
- **CA-10** (comparação visual) Dado o diretor e a Marcela em Alertas, a 1440 px, Quando se tira a captura do app e a de `docs/design/atual/Alertas.dc.html` aberta no navegador na mesma largura, Então as duas, lado a lado, batem em estrutura, ordem, espaçamentos, cantos, sombras, pesos e cores, **com só estas diferenças aceitas**:
  - fonte Poppins e vermelho da marca #E11D2E (hover #C8152A) no lugar da Manrope e dos vermelhos do design;
  - sem "versão 1a · ver 1b", sem "Reiniciar demo", logo e nome da empresa conforme a casca (004);
  - números e linhas da massa (4 · 2 · 4 · 0 e 10 linhas; o design mostra 4 · 5 · 6 · 3 com categorias que não existem): sem certidão da empresa, multas, contrato, jornada, frota e consumo;
  - nomes dos tipos de documento do catálogo da 011a ("Licença de fretamento", "CRLV") no lugar dos do design ("Licença/vistoria de fretamento", "CRLV (licenciamento 2026)");
  - "Ver veículo"/"Ver motorista" em **todas** as linhas de documento (o design mostra só nos vencidos), para que quem não renova tenha sempre um caminho;
  - sem "Em andamento" e "Adiar" (033c e 033b), sem "Anexar" para quem não é administrador e na preventiva;
  - sem "Configurar avisos" (035), "Exportar" indisponível, sem "Quem recebe os avisos";
  - sem o cartão "Problemas de hoje", o chip "problema" e a linha "Problema" do "Como funciona" (016c);
  - chips de categoria indisponíveis com "Em breve";
  - "Como funciona" sem "jornada acima do limite", sem "renovação de contrato, idade de veículo, consumo" e sem "Os prazos são configuráveis.";
  - toast sem "Desfazer" depois de anexar.

  A captura do modal "Anexar documento renovado" aberto também é comparada com a do design. As duas capturas e a lista vão no PR. O design não tem versão de celular: a 390 px, confere-se só que a tela continua usável (RN-15), sem comparação.

**Não se aplica:** auditoria nova (a renovação grava o histórico da 011a); sem conexão no app do motorista (fase 2); moeda; placa (a tela usa o prefixo).

## Dados de teste
Seed local da IML (011a, 011b, 024, 024b), relógio em 06/10/2026, 06:40:

| Registro | Situação | Usado em |
|---|---|---|
| Licença de fretamento do 1011 (30/09/2026) | "venceu há 6 dias" | CA-1, CA-2 |
| Exame toxicológico de Rogério Campos (05/10/2026) | "venceu ontem"; renovado no CA-4 | CA-1, CA-4 |
| Seguro APP/RC do 1003 (15/10/2026) | "9 dias"; renovado no CA-3 e no CA-4 | CA-1 a CA-4 |
| CNH de Sabrina Silva (20/10/2026), aferição do 1006, CRLV do 1014, curso de Thiago Santos | Crítico e Atenção | CA-1 |
| Preventivas do 1003, 1015 (OS-0238) e 1005 (OS-0240) | sem "Anexar" | CA-1, CA-3 |

Usuários do seed: `marcela.bastos@exemplo.com.br` (administrador), `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br`, `edson.pires@exemplo.com.br`, `renata.duarte@exemplo.com.br`. Criados no teste: um motorista, as empresas A e B, o ônibus sem CRLV, os PDFs fictícios.

## Fora do escopo
- "Adiar" com "Desfazer": **033b**.
- "Em andamento" com responsável e o encerramento na hora da pendência de prazo: **033c** (depois da 017b).
- Linhas de problema, "Ver solução sugerida", "Concluir", cartão "Problemas de hoje", chip "problema": **016c** (ver "Notas do analista").
- "Configurar avisos" e "Os prazos são configuráveis.": **035**.
- Canais de aviso e "Quem recebe os avisos"; "Exportar" funcionando; a versão 1b (tabela, ordenação, detalhes).
- Desfazer uma renovação.
- Mudar os textos de prazo da ficha, do Início ou do resumo diário (020).
- Destaque do item ativo do menu, botão "Avisar um problema" e o resto do topo: são da casca (004) e da demanda de fidelidade da casca, se houver.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Versão 1a ou 1b? — quem responde: coordenação (plano acelerado §9). **Recomendação adotada:** 1a (RN-1).
- [x] **P-2** (bloqueante? não) "Ver veículo"/"Ver motorista" fica em todas as linhas de documento, e não só nas vencidas como no design? — quem responde: coordenação. **Recomendação adotada:** sim, para não deixar linha sem ação para quem não renova.
- [x] **P-3** (bloqueante? não) "Quem recebe os avisos" e os canais (sistema, e-mail, WhatsApp) do design não têm dono em nenhuma demanda. Vale abrir uma demanda própria, junto do resumo diário (020)? — quem responde: Isabela.
  - **Resposta (10/10/2026, coordenação, plano-acelerado §9):** o quadro "Quem recebe os avisos" e os canais ficam na 035 (Configurações), usando os destinatários que a 020 (resumo diário) define. Nesta demanda o quadro fica como "Em breve".

## Notas do analista
- **Tamanho estimado:** P/M (2 dias): estilos e estrutura da linha, textos de prazo, número no menu, "Exportar" indisponível e "Anexar" com o modal que já existe. Sem migração.
- **Testes que mudam de lado, de propósito:** os textos de prazo em Alertas no `AlertasComOSeedTest` e no `alertas.spec.ts` ("vencido há 6 dias" → "venceu há 6 dias"; "vence em 9 dias" → "9 dias"); a nota do "Como funciona". O `InicioComOSeedTest` e os testes da aba Documentos **não** mudam (RN-7).
- **Para a 016c (ajuste recomendado à coordenação, não feito aqui):** a 016c (`pronta`) descreve a linha de problema com o link "Ver o aviso". O design atual (1a) mostra, na linha de problema: o chip de status ("Registrado · aguardando decisão" ou "Em andamento · <pessoa>"), a linha de detalhe ("<o que foi feito>. Pendência: …"), "avisado às HH:mm" embaixo do prazo, o prazo "até HH:mm" ou "N viagens afetadas", o botão **"Ver solução sugerida"** quando o aviso está aberto e **"Concluir"** (que seria o "Dar como resolvido" da 016c) quando está em andamento, além do cartão "Problemas de hoje" e da linha "Problema" no "Como funciona". Recomendo revisar a RN-16 da 016c com isso antes de ela ir para o dev.
- **Ligação:** 011a/011b (modal e API de renovação), 016a e 017a (tela), 033b e 033c (ações seguintes), 035 (Configurar avisos), 016c (problemas).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Backend (`documentos`), sem migração:** o alerta de documento passa a levar, em `detalhe`, o `tipoId`, o `documentoId` atual (nulo no "sem data"), o nome do tipo, se é obrigatório e o nome do dono, para o modal da 011a abrir direto da linha (RN-14, primeira opção). O prazo dos documentos **só na tela de Alertas** passa aos textos do design ("venceu ontem", "venceu há N dias", "vence hoje", "N dia(s)"), numa função própria do `AlertasController`; o Início e a aba Documentos continuam com `AlertasNoInicio.textoDaSituacao` (RN-7). A renovação usa a API que já existe (`POST /api/onibus|motoristas/{id}/documentos`), sem mudança.
- **Frontend `alertas/`:** cabeçalho com "Exportar" indisponível, pesos 800, linha do alerta na estrutura do design (texto + chip e prazo no mesmo bloco, botões à direita), "Anexar" (pílula cinza) só para o administrador nas linhas de documento, quadro "Como funciona" com os textos da RN-9, chip "problema" entre "Todas" e "documento" (016c já está na `main`). "Anexar" abre o `ModalDoDocumento` (011a) com o texto da linha no subtítulo e "Salvar e encerrar alerta"; ao salvar, recarrega a lista em silêncio, atualiza o total do topo e mostra o aviso do rodapé (`AvisosService`).
- **Casca:** o total do sino passa a um sinal do `AlertasService`, lido pelo sino e pelo novo número ao lado de "Alertas" no menu (mesma consulta); a tela de Alertas atualiza esse sinal depois de anexar. Selo do sino e do menu no vermelho da marca. Mudança mínima em `casca.ts/html/scss` (a 035, PR #78, mexe na casca).
- **Modal (011a):** dois campos opcionais nos dados (`subtitulo` e `rotuloDoBotao`), sem mudar o comportamento na ficha.
- **Testes:** `AlertasComOSeedTest` (textos de prazo, detalhe), novo `AnexarNosAlertasComOSeedTest` (seed + MinIO, relógio em 06/10/2026: CA-2 a CA-5), `AlertasIsolamentoTest` (CA-4 "sem data" e CA-8), specs de componente de Alertas, casca e modal, e o e2e `alertas.spec.ts`.
- **Riscos:** testes da 016a/017a/016c que conferem os textos de prazo em Alertas mudam de propósito; conflito pequeno com a 035 na casca e no cabeçalho de Alertas ("Configurar avisos").
## Notas do dev
Branch: `demanda/033a-alertas-fiel-ao-design`. Sem migração.

**Como testar manualmente** (seed local, `docker compose up --build`):
1. Entre como `diretor.lessa@exemplo.com.br` e abra Alertas: cabeçalho sem "versão 1a", "Exportar" cinza com "Em breve" ao passar o mouse, números em 800, prazos curtos ("venceu há N dias", "venceu ontem", "N dias"), "Ver veículo"/"Ver motorista" em todas as linhas de documento, nenhum "Anexar". O número ao lado de "Alertas" no menu é o mesmo do sino.
2. Abra a ficha do 1011 na aba Documentos e o Início: os textos continuam "vencido há N dias" / "vence em N dias".
3. Entre como `marcela.bastos@exemplo.com.br`: "Anexar" nas linhas de documento (não nas de preventiva nem na do aviso). Anexe o seguro do 1003 com uma validade de 2027: o modal fecha, aparece "✓ Documento anexado e validade atualizada. Alerta encerrado.", a linha sai e o resumo, o sino e o menu mudam sem recarregar. "Cancelar" ou Esc fecham sem gravar e o foco volta ao "Anexar".

**Testes por CA**
| CA | Testes |
|---|---|
| CA-1 | `AlertasComOSeedTest.ca1_016a_017a_ca14_016c_…` (textos de prazo do design), `ca3_033a_linhaDeDocumentoLevaOTipoEODocumentoAtualParaOModal`; `alertas.spec.ts` › "033a" › CA-1 (cabeçalho, linhas, "Como funciona"); `casca.spec.ts` › "033a" › CA-1 e CA-6; e2e `alertas.spec.ts` › "033a CA-1 e CA-6" |
| CA-2 | `AlertasComOSeedTest.ca2_033a_textosCurtosSoEmAlertas_oInicioContinuaComOsDa011a` (06/10, 14/10 e 15/10, Alertas e Início), `rn7_033a_prazoNaTelaDeAlertas`; a aba Documentos continua com `textoDaSituacao` (`documento.spec.ts`, sem mudança) |
| CA-3 | `AnexarNosAlertasComOSeedTest.ca3_ca4_anexarOSeguroDo1003…` (5 · 1 · 4 · 0 com o aviso do 1009, sino 10, Início 5/1/4, histórico com Marcela Bastos, validade e arquivo); `alertas.spec.ts` › CA-3 (7 "Anexar", modal, envio, aviso, total 9 sem recarregar); `modal-do-documento.spec.ts` › 033a CA-3; `casca.spec.ts` › CA-3; e2e "033a CA-3 e CA-4" (aferição do 1006) |
| CA-4 | `AnexarNosAlertasComOSeedTest.ca4_dataPassada…`, `ca4_novaValidadeAindaNaFaixa…`, `ca3_ca4_…` (409), `ca4_anexarOToxicologico…` (arquivo sensível); `AlertasIsolamentoTest.ca4_033a_anexarNoSemData…`; `alertas.spec.ts` › CA-4 (20/10, data passada, Cancelar e foco, "Informar documento", rota do motorista); `modal-do-documento.spec.ts` › 033a CA-4 |
| CA-5 | `AnexarNosAlertasComOSeedTest.ca5_…` (403 em ProblemDetail para administrativo, tráfego, manutenção e diretor; Edson 4 · 1 · 3 · 0 e 8, com o aviso do 1009); `alertas.spec.ts` › CA-5 por perfil; cliente e motorista: `AlertasComOSeedTest.ca4_016a_ca6_017a_cliente…`, `AlertasIsolamentoTest.ca4_motoristaRecebe403…`, `casca.spec.ts` › 016a RN-5 |
| CA-6 | `casca.spec.ts` › "033a" (mesmo total, uma consulta por navegação, zero, falha) |
| CA-7 | `alertas.spec.ts` › CA-1 e CA-7 (Exportar não faz nada), CA-7 (RN-4) chips |
| CA-8 | `AlertasIsolamentoTest.ca8_033a_adminDeBVeSoOSeguroDeBERenovarComOsIdsDeARecebe404` |
| CA-9 | `alertas.spec.ts` › 016a CA-8 (esqueleto, erro, vazio), CA-2 (filtros), RN-5 (403), 033a CA-9 (rede cai e 409 ao salvar) |
| CA-10 | capturas em `docs/qa/capturas/033a/` (design, design-modal, app-diretor, app-administradora, app-modal, app-celular) |

**Decisões**
- RN-14: o alerta de documento traz em `detalhe` o `tipoId`, o `documentoId` atual (nulo no "sem data"), o nome do tipo, se é obrigatório e o nome do dono; o modal abre sem ler a aba do dono.
- RN-7: os textos curtos ficam numa função própria do `AlertasController` (`prazoNaTela`); o Início usa a da 011a, sem mudança.
- O total do sino virou um sinal do `AlertasService` (`totalNoTopo`), lido pelo sino e pelo número do menu; depois de anexar, a tela de Alertas recarrega a lista em silêncio e atualiza esse sinal com o tamanho dela (é o mesmo cálculo do `/api/alertas/total`).
- O modal da 011a ganhou o campo opcional `textoDoAlerta`: com ele, o subtítulo é o texto da linha, o botão é "Salvar e encerrar alerta" e o desenho é o do modal de Alertas (título 800, botão vermelho da marca). No "sem data" continua "Informar documento" / "Salvar".
- O aviso do rodapé usa o `AvisosService` (pílula grafite, centro embaixo), sem "Desfazer". Textos [HIPÓTESE] da RN-8 adotados como estão.
- RN-4: o chip "problema" foi para entre "Todas" e "documento" (ordem do design); o teste `ligacoes-016c.spec.ts` foi ajustado, com comentário.
- RN-12/RN-13: selo do sino e número do menu no vermelho da marca (`--mv-cor-marca`), como pede o CA-10.
- CA-4, "nova validade ainda na faixa": no teste com o seed, o seguro do 1003 já é renovado para 2027 no CA-3 (mesma massa), então o caso "continua em alerta" usa a aferição do 1006 (04/11/2026, "29 dias", continua em Atenção). Nos testes de componente, o caso é o do seguro com 20/10/2026.
- CA-8: com o ônibus ou o tipo de A, a renovação responde 404 e nada de A muda. Mandar o id do documento de A no ônibus de B, com o tipo de B, responde 409 (o documento informado não é o atual de B) e também não muda nada: não mexi na API (RN-14).
- O e2e anexa a aferição do 1006 (e não o seguro do 1003), porque o seguro do 1003 aparece em outros specs; o e2e usa o relógio de verdade.
- No celular, prazo longo (o "Em andamento · Júlio Ramos (tráfego)" do aviso da 016c) desce para baixo do texto em vez de espremê-lo.
- `e2e/alertas.spec.ts`: o tempo de cada teste passou a 60 s (o dobro da entrada), porque a entrada sozinha podia gastar os 30 s do padrão numa máquina ocupada.
- Novos tokens: `--mv-alerta-discreto`, `--mv-alerta-botao-cinza-hover`, `--mv-alerta-botao-claro-hover` e `--mv-documento-area-borda`.

**Diferenças em relação ao design (todas aceitas no CA-10):** Poppins e o vermelho da marca; sem "versão 1a · ver 1b", "Reiniciar demo", busca e "Quem recebe os avisos"; números e linhas da massa (com o aviso do 1009 da 016c); nomes do catálogo da 011a; "Ver veículo"/"Ver motorista" em todas as linhas de documento; sem "Em andamento" e "Adiar"; sem "Configurar avisos"; "Exportar" indisponível; sem o cartão "Problemas de hoje" e a linha "Problema" do "Como funciona"; chips "Em breve"; "Como funciona" sem os trechos de jornada, contrato, idade e consumo e sem "Os prazos são configuráveis."; toast sem "Desfazer". Fora da lista: o véu do modal é o claro do sistema (`mv-veu-modal-claro`), o mesmo da ficha.

**Débitos e pendências**
- "Configurar avisos" e "Os prazos são configuráveis." entram com a 035 (PR #78), que mexe no cabeçalho desta tela e na casca: o merge das duas pode pedir ajuste manual nesses trechos.
- A linha "Problema" do "Como funciona" e o cartão "Problemas de hoje" seguem para a 016c/revisão da coordenação (ver "Notas do analista").

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
