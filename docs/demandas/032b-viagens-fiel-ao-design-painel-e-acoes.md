---
id: 032b
titulo: Deixar o painel da viagem, os formulários e os modais de Viagens iguais ao design atual
status: concluida
prioridade: MVP
depende_de: [032a, 018a, 018b, 018d, 023]
telas: ["docs/design/atual/Viagens 1b.dc.html (igual à 1a nestas partes): painel 'Detalhes da viagem', painel 'Nova viagem' / 'Editar a viagem NNN', painel 'Corrigir a viagem NNN', modais 'salvar', 'cancelar', 'delF', 'delP' (2 passos) e o aviso de rodapé", "docs/design/atual/LEIA-ME.md (exceções de fonte, cor e nome)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao, motorista, cliente]
migracao: nenhuma
criada_em: 2026-10-10
---

# 032b — Deixar o painel da viagem, os formulários e os modais de Viagens iguais ao design atual

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Segunda metade da fidelidade de Viagens ao design atual. A 032a cuidou da lista. Esta demanda cuida do que abre a partir dela:
- o painel da viagem, que hoje é uma ficha em seções ("Contrato e linha", "Horários", "Pontos de embarque" e "Mais sobre a viagem"). No design, ele é uma **linha do tempo** da viagem, com cartões de ônibus e motorista, fatos, problemas, histórico e as ações no rodapé;
- o painel "Nova viagem" / "Editar", que hoje usa listas de escolha. No design, ele tem botões em pílula e **cartões de sugestão** de ônibus e motorista;
- o painel "Corrigir", que no design calcula o atraso enquanto a pessoa digita;
- os modais de cancelar e excluir e os avisos de rodapé, com outros textos.

As regras de negócio (quem pode o quê, motivos obrigatórios, aviso de medição, edição ao mesmo tempo, histórico) são as da 018b e da 018d e **não mudam**. Muda a apresentação e a interação.

Versão do design: a mesma escolhida na 032a (1b). Nestas partes, a 1a e a 1b são iguais.

## Objetivo
Quem abre uma viagem vê o que aconteceu, em ordem, numa linha do tempo, e age pelo rodapé do painel. Quem cria, edita ou corrige uma viagem usa os painéis e os modais do design, com os mesmos textos.

## Histórias
- Como diretor, quero abrir a 007 e ver em ordem a saída, a troca de ônibus e a chegada atrasada, sem juntar horários de seções diferentes.
- Como tráfego, quero lançar uma viagem extra escolhendo o ônibus e o motorista num cartão que já diz que estão livres.
- Como diretor, quero corrigir um horário e ver o atraso recalculado antes de salvar.

## Regras de negócio

**Exceções fixas ao design** _(fonte: ADR-011; `docs/design/atual/LEIA-ME.md`)_
- **RN-1** Fonte Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar dos vermelhos do design (#e23a2b, #c6281a e #b3261a), inclusive no botão de confirmação destrutivo. As outras cores ficam como no design. O nome é Movia. Nos textos, quem fez é o usuário da sessão ("Sr. Lessa"), e não o "Ronaldo Lessa" do protótipo.

**Painel da viagem** _(fonte: design, linhas 249 a 293 e `viewModel`)_
- **RN-2** O painel lateral tem 560 px, com fundo escurecido atrás. Fecha pelo "×", pelo Esc e pelo clique fora (018a). O cabeçalho tem:
  - o dia: "Ter 06/10/2026" (dia da semana com inicial maiúscula), em cinza;
  - o título "Viagem 007" (24 px, peso 800);
  - a pílula de status (032a, RN-12);
  - a pílula laranja "41 min de atraso", quando há chegada real e atraso maior que 0, mesmo dentro da tolerância;
  - a pílula verde "nova" (018d, RN-5);
  - a linha "Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida".

  O selo "Extra", o código "V-20261006-007", o contrato e a faixa "Excluída por…" (018b) saem do cabeçalho. A extra aparece em "Tipo" (RN-5), e a excluída, na pílula "– excluída" e na linha do tempo (RN-3).
- **RN-3** **"Linha do tempo"**, uma etapa por linha. Cada etapa tem um ponto colorido, a hora (peso 700) e o título em negrito, com a descrição em cinza abaixo. Um traço liga as etapas, menos na última. As cores dos pontos são:
  - verde #2a9d4f: aconteceu;
  - branco com anel cinza: ainda não aconteceu;
  - vermelho (marca): problema;
  - azul #2f6fd6 com halo: em andamento.

  As etapas mudam conforme a situação da viagem:

  | Situação | Etapas, em ordem de hora |
  |---|---|
  | Programada, em andamento ou concluída | **Saída**: "{1º ponto} · prevista 05:10, real 05:10" (sem real, só a prevista). **Embarque**, uma por ponto do meio, na hora prevista do ponto (`pontosComHorario`, 018a). **Chegada**: "{último ponto} · prevista 05:50, real 06:31 (+41 min)". Na volta, os pontos vêm ao contrário |
  | Com trechos (007) | as mesmas, mais "Ônibus 1009 deixou a viagem" na hora do fim do 1º trecho, com a observação dele ("Quebrou no ponto 2"), em vermelho, e "Ônibus 1007 assume" na hora do início do 2º trecho, em verde |
  | Não realizada | "Não saiu", na saída prevista, em vermelho, com o motivo |
  | Cancelada | "Saída prevista" (anel cinza) e "Viagem cancelada", com "—" e o motivo, em vermelho |
  | Excluída | "Saída prevista" e "Viagem excluída", com "—" e "Excluída por Sr. Lessa em 06/10/2026, 06:45 — Lançada em duplicidade." (o texto da faixa da 018b, RN-10) |

  A cor de cada etapa segue estas regras:
  - na concluída, todas as etapas ficam verdes, e a Chegada fica vermelha acima da tolerância;
  - na programada, todas ficam com anel cinza;
  - na em andamento, a Saída fica verde, e a primeira etapa ainda com anel cinza fica azul.

  A etapa "Checklist do ônibus" do design não entra, porque o checklist é da fase 2 ("Fora do escopo"). Logo abaixo da linha do tempo fica o link "Ver no mapa" (025). _(fonte: design, `steps`; [HIPÓTESE] no título "deixou a viagem", porque o banco não guarda o motivo da troca em campo próprio)_
- **RN-4** **"Ônibus e motorista"**, em cartões cinza (#f5f6f8, cantos de 14 px). Cada cartão tem o rótulo em cinza e, abaixo, o valor em negrito seguido de "· complemento":
  - **Ônibus:** "1009 · ônibus · 46 lugares · 2017" (o tipo em minúscula, os lugares e o ano do cadastro);
  - **com trechos:** um cartão por trecho, "Ônibus 1009" / "05:10 → 05:28 · Quebrou no ponto 2", sem o "·" quando não há observação;
  - **Motorista:** "Vinícius Lima · CNH D · documentos em dia". Quando ele não pode dirigir (011b), o motivo entra no lugar de "documentos em dia" (ex.: "CNH D · exame toxicológico vencido");
  - **sem ônibus ou sem motorista:** "A definir · escolha em Editar".

  O prefixo e o nome continuam ligando às fichas (018a), com a aparência do design (sem sublinhado, que só aparece ao passar o mouse).
- **RN-5** **Fatos**, numa grade de duas colunas (rótulo em cinza e valor em peso 600):

  | Fato | Valor |
  |---|---|
  | Passageiros | "32 de 36 embarcados"; sem embarcados, "36 previstos" |
  | Km rodado | concluída: "22 km"; com trechos, "23 km (7 no 1009 e 16 no 1007)". Programada ou em andamento: "22 km previstos". Não realizada, cancelada ou excluída: "0 km" |
  | Tipo | "Viagem extra", "Regular avulsa" (regular criada à mão, 018d) ou "Regular, da escala" |
  | Contato do cliente | "Sílvia Rangel · Metalúrgica Ferrovale" (o contato do cadastro do cliente, 014a). Sem contato, o fato não aparece |
  | Observação | o texto, só quando há |

  _(fonte: design, `facts`)_
- **RN-6** **"Problemas ligados à viagem"**: uma caixa vermelho-clara (#fdecea, texto #7f1d14, ícone de alerta) por problema:
  - atraso acima da tolerância: "Atraso de 41 min" e, com motivo, "Atraso de 41 min — {motivo}";
  - não realizada: o motivo, ou "Não realizada" sem ele;
  - uma caixa por ocorrência da viagem (023): "OC-0405 · {tipo} · {status}", com os rótulos da 023 e o nº ligando a `/ocorrencias/:id`.

  Sem nenhuma: "Nenhum problema registrado.". A seção "Ocorrências" da 018a e da 023 passa a ser esta. Se a consulta das ocorrências falhar, a seção mostra as caixas de atraso e de não realizada e "Não foi possível carregar as ocorrências." com "Tentar de novo". _(fonte: design, `probs`; 023)_
- **RN-7** **"Histórico de alterações"**: cada entrada vem com um traço em cima e mostra:
  - "Sr. Lessa · 06/10/2026, 06:45" em cinza;
  - a frase em peso 600 ("Cancelou a viagem (Cliente cancelou)");
  - as linhas "Campo: antes → depois" em #4b4a48.

  As frases, as linhas, a ordem, o vazio ("Nenhuma alteração registrada."), o esqueleto e o erro continuam os da 018b, RN-12, e da 018d, RN-12. _(fonte: design, `hist`; 018b)_
- **RN-8** **Rodapé de ações**, com um traço em cima, para quem pode (018b, RN-16; 018d, RN-15):
  - **"Editar"**, grafite: na marcada, abre "Editar a viagem NNN"; na concluída, abre "Corrigir a viagem NNN". O rótulo é "Editar" nos dois casos, como no design, e não "Corrigir";
  - **"Cancelar viagem"**, cinza, na marcada;
  - **"Marcar como não realizada"**, cinza, quando a 018b, RN-2, permite (diferença aceita: o design só a oferece dentro do "Excluir");
  - **"Excluir"**, texto em vermelho da marca, encostado à direita.

  "Duplicar" não entra ("Fora do escopo"). Sem nenhuma ação (administrativo, viagem excluída, em andamento ou cancelada), o rodapé não aparece. As seções "Contrato e linha", "Horários", "Pontos de embarque" e "Mais sobre a viagem" (com a lista "Em breve") saem do painel.
- **RN-9** **Estados do painel:** carregando (esqueleto), erro ("Não foi possível carregar a viagem." com "Tentar de novo") e não encontrada ("Viagem não encontrada.") continuam os da 018a.

**Painel "Nova viagem" e "Editar"** _(fonte: design, linhas 296 a 356 e `formModel`)_
- **RN-10** O painel lateral tem 600 px.
  - **Títulos:** "Nova viagem" ou "Editar a viagem 037".
  - **Linha de apoio:** "Os ônibus e motoristas sugeridos já estão livres no horário escolhido." ou, na edição, "Viagem marcada: tipo e cliente não mudam. Toda mudança entra no histórico." (adaptada: o design fala em avisar motorista e cliente, que não entra).

  Campos, de cima para baixo. Os botões em pílula (marcado em grafite e texto branco; desmarcado em branco com contorno) substituem as listas de escolha da 018d:
  - **Tipo** (só na nova): "Extra" (vem marcado) e "Regular avulsa";
  - **Cliente:** uma pílula por contrato vigente na data, com o nome do cliente. Se um cliente tiver dois contratos vigentes, as pílulas viram "Cliente · CT-2024-007" [HIPÓTESE]. Escolher o cliente limpa a linha e marca o primeiro turno do contrato. Na edição, só a pílula da viagem aparece, marcada e sem clique (018d, RN-6);
  - **Linha** (depois do cliente): uma pílula por linha com o código e a dica com o nome. Abaixo vem "Contagem (Centro) → CD Atlas · 11 km · 25 min" ou, sem linha, "Escolha a linha do contrato.";
  - **Data e Saída**, lado a lado. Abaixo vem "Chega às 18:15 · a linha 402 leva 25 min · qua 07/10". Na linha sem duração, aparece o campo "Chegada prevista" (018d, RN-1);
  - **Sentido** ("Ida", "Volta"), **Turno** (os turnos do contrato) e **Passageiros previstos**, na mesma linha;
  - **Ônibus** e **Motorista** (RN-11);
  - **Observação**, com "Opcional" de dica.
- **RN-11** **Cartões de sugestão** (ônibus e motorista):
  - **Cabeçalho:** o rótulo, seguido em cinza de "livres no horário, compatíveis com o contrato e com documentos em dia" (ônibus) ou "livres no horário e com documentos em dia" (motorista);
  - **Até 4 cartões dos sugeridos**, na ordem da 018d, RN-3 (o veículo padrão da linha primeiro). O ônibus aparece como "Van 1018" / "16 lug. · 2024 · livre, docs em dia", e o motorista como "Anderson Rodrigues" / "CNH D · livre neste horário";
  - **Cartão marcado:** fundo #eaf6ef e contorno verde de 2 px. Clicar de novo desmarca, e o campo fica "a definir";
  - **Indisponíveis:** abaixo dos cartões, em linhas cinza, um por linha: "1009 — na oficina", "Paulo Barbosa — já está na volta das 18:05", "Rogério Campos — exame toxicológico vencido" (os motivos da 018d). Eles não podem ser escolhidos;
  - **"Ver todos os ônibus" / "Ver todos os motoristas"** (sublinhado) abre a lista completa dos que podem ser escolhidos, em pílulas. Os "com menos lugares" (018d) aparecem em laranja (#fff5ea / #a3470a), com a dica do aviso de lugares. Aberta, o rótulo vira "Ocultar a lista completa";
  - **Conflito:** quando a API recusa a escolha (018d, RN-4), aparece a caixa vermelho-clara com a frase da API ("Paulo Barbosa já está na volta das 18:05 — escolha outro.") e o botão grafite "Usar 1018" ou "Usar Anderson Rodrigues", com o primeiro sugerido;
  - **Estados:** listas carregando, erro ("Não foi possível carregar as sugestões." com "Tentar de novo") e "Preencha a data e a saída" seguem a 018d, CA-14, no lugar dos cartões.

  _(fonte: design, `vSug`, `mSug`, `vBad`, `mBad`, `vAll`, `mAll`, `vConf`; [HIPÓTESE] na descrição do motorista, porque a sugestão não conta as viagens do dia dele)_
- **RN-12** **Rodapé e confirmação:**
  - **Faixa de dica**, em laranja, à esquerda do rodapé. Enquanto há dica, o botão de salvar fica cinza e desabilitado. As dicas são:
    - "Falta o cliente, a linha, a data e o horário." (só os que faltam, ligados por vírgula e "e");
    - "A data já passou.";
    - "Para hoje, a saída precisa ser depois das HH:MM." (a hora atual);
    - na edição sem mudança, "Nada foi alterado." (substitui o aviso "Nada mudou na viagem 037." da 018d: sem mudança, nada é enviado).
  - **Botões:** "Cancelar" (cinza) e "Salvar viagem" ou "Salvar alterações" (grafite).
  - **Modal de confirmação ao salvar:**
    - na nova, o título é "Marcar a viagem extra?" ou "Marcar a viagem avulsa?". As linhas são "Atlas Log — Centro de Distribuição · linha 402 · Contagem (Centro) → CD Atlas · qua 07/10, 17:50 → 18:15 · 1018 · Anderson Rodrigues" (sem ônibus ou motorista: "ônibus a definir", "motorista a definir") e "Ela entra em Marcadas com o selo "nova"." (em D: "Ela entra em Marcadas com o selo "nova" e já aparece na Escala de hoje.");
    - na edição, o título é "Salvar as alterações da viagem 037?", com uma linha por campo mudado ("Motorista: Paulo Barbosa → Anderson Rodrigues");
    - os botões são "Voltar" e "Confirmar e salvar" ou "Salvar alterações".

    O bloco "Avisar motorista e cliente pelo WhatsApp" não entra ("Fora do escopo").
  - **Depois de salvar a nova:**
    - a lista vai para a aba da data (Hoje ou Marcadas), sem filtros, com o período que contém a data ("Amanhã" para D+1, senão "Próximos 7 dias" ou "Próximos 30 dias", senão "Personalizado");
    - a linha da nova fica destacada (032a, RN-21);
    - aparece o aviso "✓ Viagem 053 marcada para qua 07/10" (em D, mais " · já aparece na Escala"), com "Desfazer" por 10 segundos (018d, RN-5). O "Ver viagem" do aviso sai.
  - **Depois de salvar a edição:** o painel da viagem reabre, com o aviso "✓ Viagem 037 alterada · 1 mudança · entra no histórico" ("2 mudanças" no plural).
- **RN-13** **Saída de hoje no passado:** a API também recusa criar ou editar uma viagem de D com saída prevista até a hora atual: 422, com o campo e a frase "Para hoje, a saída precisa ser depois das HH:MM.". _(fonte: design, dica do `formModel`; [HIPÓTESE] na regra também na API, para a tela e o servidor dizerem o mesmo)_

**Painel "Corrigir"** _(fonte: design, linhas 358 a 386 e `fixModel`)_
- **RN-14** O painel tem 560 px, com:
  - o título "Corrigir a viagem 004 · ter 06/10";
  - a linha de apoio "Esta viagem já aconteceu: só dá para corrigir o que realmente aconteceu. Toda correção entra no histórico.";
  - **aviso de medição** (018b, RN-15; 018d, RN-13): a faixa laranja (#fff5ea, ícone de alerta) com o texto da API, logo abaixo, e a caixa "Estou ciente";
  - o resumo "Linha 102 · BH (Barreiro) → Mina Pedra Alta · prevista 04:45 → 05:50 · N passageiros previstos";
  - **Saída real** e **Chegada real**, lado a lado. Abaixo, o atraso calculado enquanto se digita (chegada real − chegada prevista, 018d, RN-9):
    - "Atraso calculado: 8 min (dentro da tolerância)";
    - "Atraso calculado: 14 min (acima da tolerância de 10 min)", com a tolerância do contrato;
    - "Chegou no horário";
  - **Passageiros embarcados** (220 px);
  - **"Ônibus que realmente fez"** e **"Motorista que realmente fez"**, lado a lado. Ficam as listas de escolha da 018d, e não o texto livre do design;
  - **Km inicial** e **Km final**, e a nota dos trechos (018d, RN-10). Não estão no design e ficam (diferença aceita);
  - **Observação** (018d). Não está no design e fica (diferença aceita);
  - **"Motivo da correção (obrigatório)"**, com a dica "Ex.: horário corrigido pelo disco do tacógrafo".

  O rodapé tem a dica em laranja: "Nada foi alterado.", "O motivo da correção é obrigatório." ou "Marque "Estou ciente" para salvar." [HIPÓTESE no último]. Os botões são "Cancelar" e "Salvar correção" (grafite, desabilitado com dica). Depois de salvar, o painel da viagem reabre com o aviso "✓ Correção salva na viagem 004 · entra no histórico".

**Modais de cancelar, excluir e não realizada** _(fonte: design, linhas 388 a 414 e `md`)_
- **RN-15** Os modais são centrais, com 600 px, cantos de 22 px, sombra do design e o título de 22 px (peso 800). As linhas de texto têm 15 px. Os motivos aparecem como pílulas de escolha; "Outro" abre o campo "Escreva o motivo". Os botões ficam à direita: "Voltar" (cinza) e o de confirmar (vermelho da marca nos destrutivos, grafite nos outros; cinza e desabilitado enquanto falta algo).
- **RN-16** **Cancelar viagem** (substitui os textos da 018b, RN-4 e RN-5):
  - título "Cancelar a viagem 053 de 06/10?";
  - as linhas "A viagem continua na lista como "cancelada" e sai da escala. Dá para desfazer logo depois." e "Motivo:";
  - as pílulas "Cliente cancelou" (vem marcada), "Feriado" e "Outro";
  - o botão "Cancelar viagem".

  O resumo da viagem do modal da 018b sai. Depois, aparece o aviso "Viagem 053 cancelada · cliente cancelou · continua na lista" (o motivo em minúscula) com "Desfazer" por 10 segundos. Ao desfazer, o aviso troca para "Desfeito." por 3 segundos.
- **RN-17** **Excluir a marcada** (substitui os textos da 018b, RN-8):
  - título "Excluir a viagem 001 de 07/10?";
  - as linhas "Use só para viagem criada por engano. Ela sai da lista e da escala." e "Se o cliente desistiu, prefira "Cancelar viagem": ela continua registrada.";
  - o botão "Excluir".

  O aviso depois é "Viagem 001 de 07/10 excluída".
- **RN-18** **Excluir a que já aconteceu**, em 2 passos (substitui os textos da 018b, RN-9):
  - **Passo 1:**
    - título "Excluir a viagem 003 de 05/10?";
    - a linha "Linha 101 · 04:35 · Ademir Pereira · no horário. Ela já aconteceu, então a exclusão fica registrada no histórico." (linha, saída prevista, motorista e status da viagem) e "Motivo (obrigatório):";
    - as pílulas "Lançada em duplicidade", "Lançada na data errada" e "Outro", com nenhuma marcada;
    - quando a 018b, RN-2, permite marcar como não realizada, o quadro cinza "Prefere marcar como não realizada?", com o texto "Viagens que já aconteceram entram na medição e nos relatórios do cliente. Se ela não aconteceu, marque como não realizada: continua no histórico e aparece como falta na medição." e o botão grafite "Marcar como não realizada". Ele abre o modal da RN-19 para a mesma viagem (018b, CA-8);
    - os botões "Voltar" e "Continuar".
  - **Passo 2:**
    - título "Tem certeza?";
    - a linha "A viagem 003 sai da medição de outubro e dos relatórios do cliente." (o mês da data da viagem). Com aviso de medição, a linha é "A viagem 001 sai da medição de setembro, já enviada à Laticínios Vertente, e dos relatórios do cliente.";
    - a linha "Fica registrado: excluída por Sr. Lessa — lançada em duplicidade.";
    - com aviso de medição, a faixa laranja com o texto da API e a caixa "Estou ciente" (018b, RN-15);
    - os botões "Voltar" (volta ao passo 1, com o motivo escolhido) e "Sim, excluir definitivamente".
  - **Depois:** o aviso "Viagem 003 de 05/10 excluída · registrada no histórico", sem "Desfazer".
- **RN-19** **Marcar como não realizada.** O design não tem um modal próprio para isso: ele marca direto a partir do "Excluir", sem pedir motivo. Fica o modal da 018b, RN-6, com os textos dela, o motivo obrigatório e o aviso de medição, no visual da RN-15. O botão de confirmar é grafite. O aviso depois é "Viagem 015 marcada como não realizada · continua na medição como falta".
- **RN-20** **Aviso de rodapé:** pílula grafite (#24221f) centralizada embaixo, com o texto branco (14 px), "Desfazer" em negrito (#ff9783) quando houver, e "×" para fechar. Some em 10 segundos. As mensagens de erro dos modais e dos painéis continuam as da 018b e da 018d ("Não foi possível salvar. Nada foi alterado. Tente de novo.", 409 e 422).

**Backend que o painel e os formulários pedem** _(sem migração)_
- **RN-21** O detalhe da viagem (`GET /api/viagens/{id}`) passa a trazer:
  - o nome do contato do cliente;
  - o tipo, os lugares e o ano do ônibus da viagem e dos ônibus dos trechos;
  - a categoria da CNH do motorista e a situação dele para dirigir (011b: "documentos em dia" ou o motivo);
  - se a viagem regular foi criada à mão ("Regular avulsa", pela marca de quem criou, da 018d).
- **RN-22** As opções da nova viagem trazem os km da linha. As sugestões de ônibus trazem o tipo, os lugares e o ano separados, para o cartão "Van 1018" / "16 lug. · 2024". A RN-13 vale na criação e na edição.

Perfis e isolamento continuam os da 018a, da 018b e da 018d.

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026 (terça), D+1 = 07/10 (quarta), com a massa da 018c e da 029. Usuário `diretor.lessa@exemplo.com.br` ("Sr. Lessa"), salvo indicação. Os números de viagem seguem a 018b e a 018d.

**Painel**
- **CA-1** (007, concluída com trechos) Dado a aba Hoje, Quando o diretor abre a 007, Então o painel mostra:
  - "Ter 06/10/2026", "Viagem 007", "! atrasada", "41 min de atraso" e "Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida";
  - na linha do tempo, nesta ordem: Saída 05:10 ("prevista 05:10, real 05:10"), os embarques, "Ônibus 1009 deixou a viagem" às 05:28 com "Quebrou no ponto 2", "Ônibus 1007 assume" às 06:05 e Chegada 06:31 ("prevista 05:50, real 06:31 (+41 min)") com o ponto vermelho;
  - os cartões "Ônibus 1009" / "05:10 → 05:28 · Quebrou no ponto 2", "Ônibus 1007" / "06:05 → 06:31" e "Motorista" / "Vinícius Lima · CNH D · documentos em dia";
  - os fatos "32 de 36 embarcados", "23 km (7 no 1009 e 16 no 1007)", "Regular, da escala", "Sílvia Rangel · Metalúrgica Ferrovale" e a observação da quebra;
  - em "Problemas ligados à viagem", a caixa que começa com "Atraso de 41 min" (com o motivo gravado, se houver) e a caixa da OC-0405, ligada a `/ocorrencias/<id>`;
  - no rodapé, "Editar", "Marcar como não realizada" e "Excluir", sem "Cancelar viagem" e sem "Duplicar".

  Não aparecem "V-20261006-007", "Contrato e linha", "Pontos de embarque" nem "Em breve".
- **CA-2** (037 de D+1, programada) Quando o diretor abre a 037 de D+1, Então o painel mostra:
  - "Qua 07/10/2026", "○ programada" e "Linha 402 · Contagem (Centro) → CD Atlas · Atlas Log — Centro de Distribuição · turno ADM · volta";
  - a linha do tempo toda com anel cinza, com Saída 18:05 e Chegada 18:30 ("prevista 18:30"), e os pontos da 402 ao contrário;
  - "1016 · van · 16 lugares · 2023" e Paulo Barbosa com a categoria da CNH do cadastro;
  - os fatos "N previstos", "11 km previstos", "Regular, da escala" e "Diego Furtado · Atlas Log — Centro de Distribuição";
  - "Nenhum problema registrado.";
  - no rodapé, "Editar", "Cancelar viagem" e "Excluir".
- **CA-3** (situações) Dado a 053 cancelada (018b, CA-1), Então o painel mostra "⊘ cancelada" riscado, as etapas "Saída prevista" e "Viagem cancelada" com "Cliente cancelou", "0 km" e nenhum rodapé. Dado a 003 de D−1 excluída (018b, CA-7), Então mostra "– excluída", a etapa "Viagem excluída" com "Excluída por Sr. Lessa em 06/10/2026, HH:MM — Lançada em duplicidade.", o histórico e nenhum rodapé. Dado a V-20260908-010, Então mostra "× não realizada", a etapa "Não saiu" com "Quebra do veículo sem reserva disponível a tempo" e a mesma frase em "Problemas ligados à viagem".

**Nova viagem e edição**
- **CA-4** (nova extra) Dado `julio.ramos@exemplo.com.br`, Quando clica em "Nova viagem", Então vê "Nova viagem", "Extra" marcado e a dica "Falta o cliente, a linha, a data e o horário." com "Salvar viagem" desabilitado. Quando escolhe Atlas Log, a linha 402, 07/10/2026, 17:50, "Volta", ADM e 12 passageiros, Então:
  - aparecem "Contagem (Centro) → CD Atlas · 11 km · 25 min" e "Chega às 18:15 · a linha 402 leva 25 min · qua 07/10";
  - em Ônibus, o cartão "Van 1018" / "16 lug. · 2024 · livre, docs em dia" está entre os sugeridos, e as linhas cinza mostram "1016 — já está na volta das 18:05" e "1009 — na oficina";
  - em Motorista, "Anderson Rodrigues" / "CNH D · livre neste horário" está entre os sugeridos, e as linhas cinza mostram "Paulo Barbosa — já está na volta das 18:05" e "Rogério Campos — exame toxicológico vencido".
- **CA-5** (confirmar e salvar) Dado o mesmo painel, Quando Júlio marca os cartões "Van 1018" e "Anderson Rodrigues" e clica em "Salvar viagem", Então abre o modal "Marcar a viagem extra?" com "Atlas Log — Centro de Distribuição · linha 402 · Contagem (Centro) → CD Atlas · qua 07/10, 17:50 → 18:15 · 1018 · Anderson Rodrigues" e "Ela entra em Marcadas com o selo "nova".". Quando clica em "Confirmar e salvar", Então:
  - a lista abre em Marcadas, em "Amanhã", sem filtros, com a linha da nova destacada em verde-claro e o selo "nova";
  - o aviso é "✓ Viagem 053 marcada para qua 07/10" com "Desfazer";
  - o histórico dela tem "Júlio Ramos · 06/10/2026, HH:MM" e "Criou a viagem".
- **CA-6** (dicas e regra de hoje) Dado o painel da nova, Quando Júlio escolhe a data 05/10/2026 (pelo teclado), Então a dica é "A data já passou.". Quando escolhe 06/10/2026 e uma saída anterior à hora atual, Então a dica é "Para hoje, a saída precisa ser depois das HH:MM.". Dado uma chamada direta à API com D e saída já passada, Então ela responde 422 com essa frase, e nada é gravado.
- **CA-7** (editar a 037 de D+1) Dado "Editar" no painel da 037 de D+1, Então:
  - o título é "Editar a viagem 037", sem "Tipo", com só a pílula de Atlas Log, marcada e sem clique;
  - a dica é "Nada foi alterado.", e "Salvar alterações" fica desabilitado.

  Quando Júlio marca o cartão "Anderson Rodrigues" e salva, Então o modal "Salvar as alterações da viagem 037?" mostra "Motorista: Paulo Barbosa → Anderson Rodrigues". Quando confirma, Então o painel da 037 reabre com "Anderson Rodrigues", o aviso "✓ Viagem 037 alterada · 1 mudança · entra no histórico" aparece, e o histórico tem "Alterou a viagem" com a mesma linha.
- **CA-8** (conflito na hora de salvar) Dado o painel de edição da 037 de D+1 com Anderson Rodrigues marcado, e outra pessoa que põe Anderson numa viagem que cruza o horário antes de Júlio salvar, Quando Júlio confirma, Então aparece a caixa vermelho-clara com a frase da API e o botão "Usar <primeiro sugerido>", e nada é gravado.

**Corrigir**
- **CA-9** (004) Dado "Editar" no painel da 004 de D (concluída), Então abre "Corrigir a viagem 004 · ter 06/10", com "Linha 102 · BH (Barreiro) → Mina Pedra Alta · prevista 04:45 → 05:50 · …", Chegada real 06:04 e "Atraso calculado: 14 min (acima da tolerância de 10 min)". Quando o diretor muda a chegada real para 05:58, Então o texto passa a "Atraso calculado: 8 min (dentro da tolerância)", e a dica passa a "O motivo da correção é obrigatório.". Quando escreve "Horário anotado errado pelo motorista" e clica em "Salvar correção", Então:
  - o painel da 004 reabre com "✓ no horário" e "8 min de atraso";
  - aparece o aviso "✓ Correção salva na viagem 004 · entra no histórico";
  - o histórico tem "Corrigiu a viagem (Horário anotado errado pelo motorista)" com "Chegada real: 06:04 → 05:58" e "Atraso: 14 min → 8 min".
- **CA-10** (medição enviada) Dado "Editar" numa viagem concluída da Metalúrgica Ferrovale de 29/09/2026 (018d, CA-10), Então a faixa laranja mostra "Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.", com "Estou ciente", e "Salvar correção" só habilita depois de marcar a caixa.

**Cancelar, excluir e não realizada**
- **CA-11** (cancelar a 053) Dado o painel da 053 de D, Quando o diretor clica em "Cancelar viagem", Então o modal mostra "Cancelar a viagem 053 de 06/10?", as duas linhas da RN-16 e "Cliente cancelou" marcado. Quando escolhe "Outro" e deixa o campo vazio, Então "Cancelar viagem" fica cinza e desabilitado. Quando volta a "Cliente cancelou" e confirma, Então aparece "Viagem 053 cancelada · cliente cancelou · continua na lista" com "Desfazer". Quando clica em "Desfazer", Então a 053 volta a "○ programada", e o aviso passa a "Desfeito.".
- **CA-12** (excluir a marcada) Dado o painel da 001 de D+1, Quando o diretor clica em "Excluir", Então o modal mostra "Excluir a viagem 001 de 07/10?" e as duas linhas da RN-17. Quando confirma "Excluir", Então o painel fecha, a 001 some de Marcadas, e aparece "Viagem 001 de 07/10 excluída".
- **CA-13** (excluir a que já aconteceu) Dado o painel da 003 de D−1, Quando o diretor clica em "Excluir", Então o passo 1 mostra "Excluir a viagem 003 de 05/10?", a linha com a linha, a saída, o motorista e "no horário", as três pílulas sem nenhuma marcada, o quadro "Prefere marcar como não realizada?" e "Continuar" desabilitado. Quando escolhe "Lançada na data errada" e "Continuar", Então o passo 2 mostra "Tem certeza?", "A viagem 003 sai da medição de outubro e dos relatórios do cliente." e "Fica registrado: excluída por Sr. Lessa — lançada na data errada.". Quando clica em "Voltar", Então volta ao passo 1 com "Lançada na data errada" marcado. Quando confirma "Sim, excluir definitivamente", Então aparece "Viagem 003 de 05/10 excluída · registrada no histórico", e o histórico tem "Excluiu a viagem (Lançada na data errada)".
- **CA-14** (alternativa e aviso de medição) Dado o passo 1 da exclusão da 003 de D−1, Quando o diretor clica em "Marcar como não realizada" no quadro, Então abre o modal de não realizada da mesma viagem, e a exclusão não acontece. Dado a exclusão da 001 de D−7 (29/09, Laticínios Vertente, medição enviada), Quando chega ao passo 2, Então vê "A viagem 001 sai da medição de setembro, já enviada à Laticínios Vertente, e dos relatórios do cliente.", a faixa do aviso e "Estou ciente", e "Sim, excluir definitivamente" só habilita com a caixa marcada.
- **CA-15** (não realizada) Dado o painel da 015 de D (programada), Quando o diretor clica em "Marcar como não realizada" no rodapé e confirma com "Motorista faltou sem aviso", Então aparece "Viagem 015 marcada como não realizada · continua na medição como falta", e o painel mostra "× não realizada" e a etapa "Não saiu".

**Permissões, isolamento e estados**
- **CA-16** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Quando abre a 007 e a 037 de D+1, Então vê o painel inteiro, sem o rodapé de ações. Dado `julio.ramos@exemplo.com.br` (tráfego), Quando abre a 003 de D−1, Então o rodapé não tem "Excluir" (018b, RN-16). Dado `edson.pires@exemplo.com.br`, `renata.duarte@exemplo.com.br` e um motorista criado no teste, Quando chamam o detalhe, as sugestões e as opções da nova, Então recebem 403.
- **CA-17** (isolamento) Dado as empresas A e B, criadas no teste, Quando um usuário de B pede o detalhe de uma viagem de A, Então recebe 404. Quando abre uma viagem de B, Então o contato do cliente, o ônibus e o motorista são os de B. As sugestões e as opções da nova de B não trazem ônibus, motorista, linha nem contrato de A.
- **CA-18** (estados) Dado o painel com o detalhe lento, Então aparece o esqueleto. Com o detalhe falhando, Então aparece "Não foi possível carregar a viagem." com "Tentar de novo". Com as ocorrências falhando, Então "Problemas ligados à viagem" (na 007) mostra a caixa do atraso e "Não foi possível carregar as ocorrências." com "Tentar de novo". Com a gravação falhando ou sem conexão num modal ou painel, Então ele continua aberto com o que foi preenchido e mostra "Não foi possível salvar. Nada foi alterado. Tente de novo.". _(teste de componente)_

**Comparação visual**
- **CA-19** (captura lado a lado, 1440 px) Dado o app e `docs/design/atual/Viagens 1b.dc.html` abertos em 1440 × 900, Quando se tiram as capturas, Então elas ficam iguais em estrutura, ordem, textos, espaçamentos, cantos e sombras, nestes 8 estados:
  1. painel da 007;
  2. painel de uma programada (037 de D+1);
  3. "Nova viagem" preenchida como no CA-4;
  4. modal "Marcar a viagem extra?";
  5. "Corrigir a viagem 004";
  6. modal "Cancelar a viagem 053 de 06/10?";
  7. passo 1 da exclusão da 003 de D−1;
  8. aviso de rodapé com "Desfazer".

  As capturas ficam anexadas no PR. O design não tem versão de celular, e não há captura em 375 px.

  **Diferenças aceitas:**
  - a fonte (Poppins) e o vermelho da marca (RN-1);
  - a massa do Movia no lugar da do protótipo;
  - sem a etapa "Checklist do ônibus" e sem "Duplicar";
  - "Marcar como não realizada" no rodapé, com o modal da 018b (RN-8 e RN-19);
  - "Ver no mapa" abaixo da linha do tempo;
  - sem "Trajeto livre", sem "Repetir" e sem o bloco do WhatsApp no modal de salvar;
  - no Corrigir, ônibus e motorista em listas de escolha, mais km, observação e "Estou ciente";
  - "Estou ciente" no passo 2 da exclusão;
  - o texto do aviso de medição, que vem da API ("setembro/2026", nome completo do cliente);
  - sem "Desfazer" nos avisos de edição, correção, não realizada e exclusão (o backend não desfaz essas ações, 018b e 018d);
  - a descrição do motorista nos cartões ("CNH D · livre neste horário", sem a contagem de viagens do dia nem "folguista");
  - o cancelamento só da viagem marcada (018b, RN-2), enquanto o design deixa excluir a cancelada.

## Dados de teste
| Registro | Situação | CAs |
|---|---|---|
| 007 de D (302, trechos 1009 05:10–05:28 "Quebrou no ponto 2" e 1007 06:05–06:31, 32/36, 41 min, OC-0405, Vinícius Lima CNH D) | concluída, atrasada | CA-1, CA-18, CA-19 |
| Contatos dos clientes: Sílvia Rangel (Ferrovale), Diego Furtado (Atlas Log) | cadastro (014a) | CA-1, CA-2 |
| 037 de D+1 (402 volta 18:05–18:30, van 1016 2023, Paulo Barbosa); linha 402 (11 km, 25 min) | programada | CA-2, CA-7, CA-8 |
| Van 1018 (16 lugares, 2024) e Anderson Rodrigues; 1009 na oficina; Rogério Campos com exame vencido | sugestões da 018d | CA-4, CA-5, CA-7 |
| 053 de D (extra, 402, 1016, Paulo Barbosa) | programada; cancelada na 018b | CA-3, CA-11 |
| 004 de D (102, prevista 04:45 → 05:50, chegada real 06:04, 14 min, tolerância 10) | concluída, atrasada | CA-9 |
| Concluída da Ferrovale de 29/09 (medição aprovada) | aviso de medição | CA-10 |
| 001 de D+1; 003 de D−1; 001 de D−7 (Vertente, medição enviada) | programada; concluída; concluída | CA-3, CA-12, CA-13, CA-14 |
| 015 de D (401, Thiago Santos) | programada | CA-15 |
| V-20260908-010 | não realizada | CA-3 |
| Usuários `diretor.lessa@`, `julio.ramos@`, `patricia.moura@`, `edson.pires@`, `renata.duarte@`; empresas A e B e motorista criados no teste | — | CA-16, CA-17 |

Se um registro não estiver no seed como descrito, o dev escolhe outro com a mesma situação e anota em "Notas do dev".

## Fora do escopo
- A lista (abas, filtros, indicadores, gráficos e tabela): **032a**.
- "Duplicar", "Repetir" (todo dia útil até uma data), "Trajeto livre" e as ações em lote (018d, "Fora do escopo").
- Avisar motorista e cliente pelo WhatsApp ao salvar ou cancelar (prévia da mensagem): 015c e 018d.
- "Desfazer" na edição, na correção, na não realizada e na exclusão (exige desfazer no servidor).
- Checklist do ônibus, posição em tempo real e eventos do app do motorista (fase 2).
- Mudar as regras de quem pode o quê, os motivos obrigatórios, o aviso de medição ou a edição ao mesmo tempo (018b e 018d).

## Perguntas em aberto
- [x] (bloqueante? não) O design só oferece "Marcar como não realizada" dentro do "Excluir", e marca sem pedir motivo. Esta demanda mantém o botão no rodapé e o motivo obrigatório da 018b (RN-8 e RN-19). — quem responde: Isabela. **Recomendação:** manter, porque o motivo vai para a medição e para o relatório do cliente.
  - **Resposta (10/10/2026, coordenação, plano-acelerado §9):** mantém o botão no rodapé com motivo obrigatório (regra da 018b; o design não remove regra de negócio).
- [x] (bloqueante? não) A regra "para hoje, a saída precisa ser depois de agora" (RN-13) passa a valer também no servidor. — quem responde: Isabela. **Recomendação:** sim. Lançar no passado uma viagem que aconteceu já está fora (018d, P-1).
  - **Resposta (10/10/2026, coordenação, plano-acelerado §9):** sim, o servidor recusa com 422.

## Notas do analista
- **Tamanho:** cerca de 3 dias. Pouco backend (RN-21 a RN-22, sem migração, mais a RN-13) e a maior parte no frontend: o painel novo, as pílulas e os cartões do formulário, o Corrigir com o atraso ao vivo, os modais e os avisos.
- **Se apertar, cortar nesta ordem**, cada corte virando item de `docs/polimento.md`:
  1. "Ver todos os ônibus/motoristas" (RN-11);
  2. o destaque da linha depois de criar (RN-12), ficando a lista onde estava;
  3. as caixas das ocorrências em "Problemas ligados à viagem" (RN-6), que viram só o link "Ver ocorrências".
- **Testes que mudam junto:** os da 018a, 018b e 018d que conferem o painel (seções, faixa de excluída, "Corrigir" como rótulo, "Nada mudou na viagem 037.", "Ver viagem" no aviso, textos dos modais e dos avisos). O dev ajusta e lista em "Notas do dev".
- **Dependência da 032a:** a 032a tira o "⋯" da linha. Com a 032b, as ações passam ao rodapé do painel no formato do design. As duas podem ir em PRs separados, a 032a primeiro.
- **Dados que não existem:** checklist (fase 2), contagem de viagens do motorista no dia e marca "folguista" não estão no banco ou na API de sugestões. Ficam fora, sem número inventado. Contato do cliente, tipo, lugares e ano do ônibus, CNH do motorista e km da linha já existem nos cadastros e só passam a vir nas APIs de Viagens (RN-21 e RN-22).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
Sem migração e sem ADR novo. Para não mexer na API pública de Viagens (`ViagensDaEmpresa`, que a 030d também altera), o que o painel e o formulário pedem a mais fica no próprio controlador.

**Backend (`viagens`)**
- `DetalheDaViagem` (interno): `GET /api/viagens/{id}` passa a devolver a `Viagem` de sempre (mesmos campos, via `@JsonUnwrapped`) mais um `complemento`: contato do cliente, tipo, lugares e ano dos ônibus da viagem e dos trechos, categoria da CNH e situação do motorista para dirigir (pelos documentos obrigatórios na data da viagem, `DocumentosDosDonos`) e a marca de "regular avulsa" (`criada_por`) (RN-21).
- `ServicoDeEdicao`: as opções da nova trazem os km da linha; as sugestões trazem tipo, lugares e ano do ônibus e a CNH do motorista, lidos por junção como nas listas (RN-22); a regra "para hoje, a saída precisa ser depois das HH:MM" na criação e na edição (RN-13).
- Testes novos em classes próprias (`ViagensNoDesignComOSeedTest` e `ViagensNoDesignApiTest`), para não cruzar com os PRs abertos que mexem em `ViagensApiTest` e `ViagensComOSeedTest`.

**Frontend (`viagens`)**
- `painel-da-viagem`: refeito no design (cabeçalho, linha do tempo, cartões, fatos, problemas, histórico e rodapé). As contas da linha do tempo, dos cartões, dos fatos e dos problemas ficam em funções puras (`painel-no-design.ts`).
- `painel-de-edicao` (nova e editar) com pílulas e cartões de sugestão, a dica no rodapé e o modal de confirmação; `painel-de-correcao` (novo, saído do mesmo componente) com o atraso calculado ao vivo.
- `modal-da-viagem`: textos e visual da RN-15 a RN-19 (pílulas de motivo, exclusão em 2 passos com o mês da medição).
- `acoes-da-viagem`: os avisos novos, a lista na aba e no período da nova, sem filtros, com o destaque da 032a (`destaque`).
- `compartilhado/avisos`: opção de duração (o "Desfeito." de 3 s) e o "Desfazer" no estilo do design, só para quem pede (as outras telas não mudam).

**Riscos:** os testes de componente da 018a, 018b e 018d que olham o painel, os modais e os avisos mudam junto; a regra de hoje no servidor pode afetar testes que criam viagem para hoje com saída já passada.

## Notas do dev
Branch: `demanda/032b-viagens-fiel-ao-design-painel-e-acoes`, empilhada sobre a da 032a (PR #81). Sem migração e sem ADR novo.

**Como testar manualmente** (seed local, `diretor.lessa@exemplo.com.br`, salvo indicação):
1. Viagens › Hoje › 007: "Ter dd/mm/aaaa", "Viagem 007", "! atrasada", "41 min de atraso", a linha do tempo com a troca de ônibus (05:28 e 06:05), os cartões dos trechos e do Vinícius Lima, os fatos (Sílvia Rangel), a caixa do atraso e a da OC-0405, e o rodapé "Editar", "Marcar como não realizada" e "Excluir".
2. Marcadas › Amanhã › 037: tudo com anel cinza, a volta com os pontos ao contrário, "1016 · van · 16 lugares · 2023", "Nenhum problema registrado." e "Cancelar viagem" no rodapé.
3. `julio.ramos@exemplo.com.br` › "Nova viagem": Atlas Log, 402, amanhã, 17:50, Volta e 12; os cartões "Van 1018" e "Anderson Rodrigues", as linhas cinza dos indisponíveis e "Ver todos os ônibus". "Salvar viagem" › "Marcar a viagem extra?" › "Confirmar e salvar": a lista vai para Marcadas › Amanhã, sem filtros, com a nova em verde-claro, e o aviso "✓ Viagem NNN marcada para qua dd/mm" com "Desfazer".
4. Hoje › 004 › "Editar": "Corrigir a viagem 004 · ter dd/mm"; mude a chegada real e veja o atraso calculado mudar.
5. Hoje › 053 › "Cancelar viagem" e Já aconteceram › Ontem › 003 › "Excluir" (2 passos).

**Testes por critério de aceite**

| CA | Teste |
|---|---|
| CA-1 | `viagens-032b.spec.ts` "CA-1" (contas e tela); `ViagensNoDesignComOSeedTest.c032b_ca1_...`; e2e "032b CA-1" |
| CA-2 | `viagens-032b.spec.ts` "CA-2" (contas e tela); `ViagensNoDesignComOSeedTest.c032b_ca2_...` |
| CA-3 | `viagens-032b.spec.ts` "CA-3" (contas e tela); `viagens-018b.spec.ts` "RN-13 ... a excluída"; e2e "018b CA-1 e CA-3, 032a CA-8 e 032b CA-11" (a cancelada sem rodapé) |
| CA-4 | `viagens-032b.spec.ts` "CA-4" (contas e painel); `ViagensNoDesignComOSeedTest.c032b_ca4_rn22_...`; e2e "032b CA-4 e CA-5, ..." |
| CA-5 | `viagens-032b.spec.ts` "CA-5: marca os cartões ..." e "CA-5 e RN-12: a nova de D+1 ..."; e2e "032b CA-4 e CA-5, ..." |
| CA-6 | `viagens-032b.spec.ts` "CA-6"; `ViagensNoDesignComOSeedTest.c032b_ca6_rn13_...` (422 com a frase e nada gravado, na criação e na edição) |
| CA-7 | `viagens-032b.spec.ts` "CA-7: editar a 037 ..." e "CA-7 e CA-9: ✓ Viagem 037 alterada ..."; `viagens-018d.spec.ts` "RN-12" (as linhas do histórico) |
| CA-8 | `viagens-032b.spec.ts` "CA-8" |
| CA-9 | `viagens-032b.spec.ts` "CA-9" (painel, atraso calculado e aviso); `CriarEditarCorrigirComOSeedTest` (018d, a gravação e o histórico) |
| CA-10 | `viagens-032b.spec.ts` "CA-10" |
| CA-11 | `viagens-032b.spec.ts` "CA-11" (modal e avisos); `viagens-018b.spec.ts` "CA-1" e "CA-2"; e2e "018b CA-1 e CA-3, 032a CA-8 e 032b CA-11" |
| CA-12 | `viagens-032b.spec.ts` "CA-12" e "CA-11 ... CA-12, CA-13 e CA-15"; `viagens-018b.spec.ts` "CA-6" (o painel fecha) |
| CA-13 | `viagens-032b.spec.ts` "CA-13"; `viagens-018b.spec.ts` "CA-7" |
| CA-14 | `viagens-032b.spec.ts` "CA-14"; `viagens-018b.spec.ts` "CA-8" |
| CA-15 | `viagens-032b.spec.ts` "CA-15 e CA-18" e os avisos; `viagens-018b.spec.ts` "CA-4" |
| CA-16 | `viagens-032b.spec.ts` "CA-16"; `ViagensNoDesignApiTest.ca16_...`; `viagens-018b.spec.ts` "CA-14" |
| CA-17 | `ViagensNoDesignApiTest.ca17_...` (empresas A e B criadas no teste) |
| CA-18 | `viagens-032b.spec.ts` "CA-18" (painel, nova, correção e modal) |
| CA-19 | Capturas em `docs/qa/capturas/032b/` (app e design, 1440 × 900, nos 8 estados), anexadas ao PR |

**Decisões**
- **Detalhe sem mexer na API pública:** o `GET /api/viagens/{id}` devolve os campos de sempre mais `complemento` (contato do cliente, ônibus com tipo, lugares e ano, CNH e situação do motorista e a marca de avulsa), montado no controlador (`DetalheDaViagem` e `ComplementoDoDetalhe`). Assim `ViagensDaEmpresa`, que a 030d também altera, fica como está.
- **Situação do motorista no cartão:** pelos documentos obrigatórios na data da viagem, com o mesmo texto das sugestões da escala ("exame toxicológico vencido"). Numa viagem antiga, vale o que estava vencido naquele dia.
- **Sugestões:** a lista mantém os campos da 018d e ganha `tipo`, `lugares`, `ano` e `cnh`, lidos no módulo de viagens. O módulo da escala, que calcula quem está livre, não mudou.
- **Ordem dos ônibus sugeridos:** o padrão da linha no turno continua primeiro (018d, RN-3); os outros vêm pelos lugares mais próximos dos passageiros previstos e pelo prefixo, como no design. Sem isso, a Van 1018 do CA-4 ficava fora dos 4 cartões (a frota vinha na ordem do cadastro).
- **RN-13 na edição:** a regra "para hoje, a saída precisa ser depois das HH:MM" vale na criação e, na edição, só quando a data ou a saída mudam. A marcada de hoje que atrasou continua editável (por exemplo, para trocar o motorista que faltou). A dica do painel segue a mesma regra.
- **Dicas além das da RN-12:** depois do que falta, da data e de hoje, o rodapé ainda pede a chegada (linha sem duração), o turno e os passageiros (1 a 99), e, com conflito, "Resolva o conflito de ônibus ou motorista." (do design). Assim o salvar nunca fica habilitado com algo que o servidor recusa.
- **Conflito:** além da recusa da API ao salvar (CA-8), o escolhido que passa a indisponível depois de trocar o horário também mostra a caixa, como no design. A recusa fecha o modal e pede as listas de novo.
- **Cliente com dois contratos vigentes:** a pílula vira "Cliente · CT-..." [HIPÓTESE da demanda].
- **Modal de confirmação** fica dentro do painel (não é outro diálogo), para a recusa voltar direto aos cartões e a falha manter o modal aberto (CA-18).
- **"Corrigir" virou um componente próprio** (`painel-de-correcao`), com os estilos do painel de edição.
- **Avisos:** o "Desfazer" no estilo do design (negrito, salmão, sem sublinhado) e o "Desfeito." de 3 s são opções novas do aviso compartilhado (`forte` e `duracaoMs`); as outras telas não mudam. O "Desfazer" da criação também mostra "Desfeito.".
- **Exclusão:** a marcada fecha o painel (sai da lista); a que já aconteceu deixa o painel aberto, já com "– excluída" e a etapa "Viagem excluída".
- **"Excluída por Sr. Lessa"** no passo 2 usa o nome da sessão; o motivo vai com a primeira letra em minúscula ("lançada na data errada"), e o texto livre de "Outro" não perde as maiúsculas do meio.
- **Em andamento:** além da saída, os embarques de hoje que já passaram da hora ficam verdes, como no design; a primeira etapa ainda pendente fica azul.

**Verificação:** testes do backend afetados (`ViagensNoDesignComOSeedTest`, `ViagensNoDesignApiTest`, `CriarEditarCorrigirComOSeedTest`, `EdicaoDeViagensApiTest`, `ViagensApiTest`, `ViagensComOSeedTest`, `AcoesNasViagensComOSeedTest`, `GravacaoDeViagensApiTest` e `ModulosTest`) verdes; `./mvnw verify` verde (751 testes; numa primeira rodada, o `ContratosApiTest.ca3_...` falhou porque um UUID sorteado continha "650", um dos valores que o teste procura no texto: falha intermitente que não é desta demanda, e a segunda rodada passou inteira); `npm run lint`, `npm test` (875 testes) e `npm run build` verdes; ponta a ponta de `viagens.spec.ts` (11 testes), `medicoes.spec.ts`, `mapa.spec.ts` e `escala.spec.ts` verdes.

**Capturas (CA-19):** `docs/qa/capturas/032b/app-*.png` e `design-*.png`, nos 8 estados, em 1440 × 900. Fora das diferenças aceitas: a massa do protótipo não tem a 1018 nem o Anderson livres no horário, então a captura do design marca o primeiro cartão de cada lista; e, na Poppins, os nomes completos dos clientes quebram as pílulas de cliente em três linhas (no design, os nomes curtos cabem em uma).

**Testes que mudaram junto**
- `viagens.spec.ts` (018a): os testes do painel olham a linha do tempo, os cartões, os fatos e as caixas de problema; saíram os de "Pontos de embarque" e "Em breve".
- `viagens-018b.spec.ts`: o rodapé no lugar de `.acoes-do-painel`, "Editar" também na concluída, os textos novos dos modais e dos avisos, o painel que fecha na exclusão da marcada e a etapa "Viagem excluída" no lugar da faixa.
- `viagens-018d.spec.ts`: os testes do painel "Nova viagem", "Editar" e "Corrigir" e dos avisos de criar e editar passaram para `viagens-032b.spec.ts` (as listas de escolha saíram); ficaram as regras e a lista.
- e2e `viagens.spec.ts`: o cancelamento da 053 com os textos novos e "Desfeito.", o painel da 007 e a nova viagem pelos cartões; `medicoes.spec.ts`: a pílula "não realizada" em minúscula.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
