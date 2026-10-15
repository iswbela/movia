---
id: 018e
titulo: Gerar as viagens de hoje e de amanhã pela escala padrão, todo dia, com a falha à vista e "Gerar agora" na Escala
status: pronta
prioridade: MVP
depende_de: [001, 003, 014c, 014d, 015a, 018b, 018d, 034, 035, 036]
telas: ["docs/design/atual/Escala.dc.html (cabeçalho e quadro; o aviso e o 'Gerar agora' não estão no design)", "PROMPT-DESIGN A2 Escala do dia", "Configurações da empresa (035): seção nova 'Operação'", "Início (019a/ADR-027): item em 'Precisa de você agora'"]
perfis: [administrador, diretor, trafego, administrativo, manutencao, motorista, cliente]
migracao: V62
criada_em: 2026-10-14
---

# 018e — Gerar as viagens de hoje e de amanhã pela escala padrão, todo dia, com a falha à vista e "Gerar agora" na Escala

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A avaliação da main em 14/10/2026 mostrou que nenhuma rotina cria as viagens do dia. As viagens de hoje e as marcadas vêm do seed (018a, 018c), e fora do perfil local a Escala do dia (015a, 036) e a aba Hoje de Viagens ficam vazias. A única saída é lançar viagem por viagem pela "Nova viagem" (018d), umas 50 por dia na Irmãos Lessa. O HANDOFF põe isto no núcleo do MVP: "Escala do dia — gerada a partir da escala padrão das linhas" (§7).

A 014d transforma a escala padrão num **molde**: cada item tem linha, turno, sentido, horários previstos, dias da semana, vigência, ônibus padrão e motorista padrão. As mudanças no molde só valem para os dias que **ainda não foram gerados**. Esta demanda é a rotina que transforma o molde em viagens.

O risco é o mesmo da 017b (HANDOFF §11): uma rotina agendada que falha em silêncio. Se ela não rodar, a escala de amanhã amanhece vazia, e o tráfego volta para o papel. Por isso esta demanda segue o padrão da 017b: registro de cada execução, falha à vista na tela e no Início, recuperação pela própria tela ("Gerar agora") e monitoramento para a equipe Movia.

### A decisão central: o que a rotina faz, e o que não faz
- **Cria, nunca altera.** A rotina só **insere** viagens Programadas nos dias que ainda não foram gerados. Ela não altera, não cancela e não apaga nenhuma viagem, inclusive as extras e as criadas à mão (018d).
- **Um dia é gerado uma vez só.** Depois de gerado, o dia fica marcado. Rodar de novo, no mesmo dia ou em seguida, não cria nada. Mudar o molde depois disso não muda o dia já gerado (regra da 014d). Para mudar uma viagem já gerada, usa-se a Escala (015b) ou a edição da viagem (018d).
- **Hoje e amanhã.** No caminho normal, cada execução gera **amanhã**. Hoje já foi gerado na véspera, e a rotina só o gera quando a véspera falhou. Assim a escala de amanhã está pronta de madrugada, e o tráfego a confere antes do dia começar.
- **O conflito aparece, não some.** Se o motorista padrão está de férias ou com documento vencido, ou se o ônibus padrão está na oficina, a viagem é gerada **com ele mesmo**, e a Escala mostra o conflito com a sugestão de troca (015a, 015b, 034). Ela não é gerada "sem motorista" em silêncio.

## Objetivo
Todo dia, no horário configurado pela empresa, o Movia gera as viagens de hoje e de amanhã a partir da escala padrão, pulando os dias sem operação. A Escala de amanhã já nasce pronta, com os conflitos à vista. Quando a geração falha ou atrasa, o administrador, o diretor e o tráfego veem o aviso e podem clicar em "Gerar agora".

## Histórias
- Como tráfego, quero chegar de madrugada e encontrar as viagens do dia já montadas pela escala padrão, para só tratar as exceções.
- Como tráfego, quero que a folga, as férias ou o exame vencido de um motorista apareçam como conflito na Escala, para trocar antes da saída, e não descobrir uma viagem sem motorista.
- Como diretor, quero ser avisado quando as viagens de amanhã não foram geradas, e gerar na hora, sem chamar o suporte.
- Como administrador, quero dizer em que dias um cliente não roda (feriado), para o sistema não gerar viagens que não vão acontecer.
- Como equipe Movia, quero saber, sem entrar em cada empresa, se a geração de alguma empresa falhou.

## Regras de negócio

**A geração**
- **RN-1** **O que é:** uma rotina, a "Geração das viagens do dia", que roda **empresa por empresa**, nas empresas **ativas**, cada uma com o seu contexto de empresa (RLS), pelo executor de jobs da 001 (`ExecutorPorEmpresa`). A falha numa empresa não impede as outras. _(fonte: 001; 017b RN-1; PROMPT-DEV §6)_
- **RN-2** **Quando roda** (horários em `America/Sao_Paulo`):
  - **no horário da empresa** (RN-17), por padrão às **04:00**;
  - **repetição:** a cada 30 minutos, depois do horário da empresa e até 23:30, **só nas empresas em que hoje ou amanhã ainda não foram gerados**. Isso cobre a falha e a aplicação fora do ar no horário, inclusive no dia da subida;
  - **pedida na tela**, com "Gerar agora" (RN-14).

  O intervalo da repetição e o padrão de 04:00 ficam em configuração, sem código fixo. _(fonte: pedido da coordenação ("de madrugada", "horário configurável por empresa"); 04:00 antes do resumo das 05:00 da 020 e a repetição a cada 30 min: [HIPÓTESE])_
- **RN-3** **Quais dias:** **hoje** e **amanhã**, na data de `America/Sao_Paulo` do momento da execução. Cada um só é gerado se ainda não estiver marcado como gerado (RN-6). Dias passados **nunca** são gerados. Se a aplicação ficou fora do ar três dias, os dias perdidos ficam sem geração, e o registro diz isso (RN-11). Dias depois de amanhã não são gerados aqui. _(fonte: pedido da coordenação; [HIPÓTESE] em "dias passados nunca")_
- **RN-4** **O que entra num dia:** cada item do molde da 014d que vale naquela data:
  - o item está **vigente** na data (vigência da 014d) e o **dia da semana** da data está entre os dias do item;
  - a **linha** está ativa e o **contrato** está vigente na data (014a/014c), e não está encerrado;
  - o **dia da semana** da data está entre os **dias de operação do contrato** (014c, RN-26). Os dias do item (014d) e os do contrato valem juntos: se o horário marca sábado e o contrato não opera sábado, não há viagem;
  - a data **não** é dia sem operação para aquele contrato (RN-16);
  - **não existe** no dia uma viagem **regular**, não excluída e não cancelada, com a mesma linha, turno, sentido e saída prevista, criada à mão (018d, "Regular avulsa"). Nesse caso, a criada à mão vale, e o item é contado como "já existia" (RN-11).

  As **extras** nunca impedem um item. _(fonte: 014d (molde); 014a (vigência); pedido da coordenação ("extras e criadas à mão não são tocadas"); 018c RN-3 (sem colisão); [HIPÓTESE] na regra da regular avulsa)_
- **RN-5** **Como nasce cada viagem gerada:**

  | Campo | Valor |
  |---|---|
  | Tipo e status | regular; Programada |
  | Contrato, linha, turno, sentido | os do item do molde |
  | Saída e chegada previstas | as do item, na data (a chegada que passa da meia-noite vai para o dia seguinte, como na 018d) |
  | Ônibus e motorista | os **padrão** do item, **mesmo que estejam indisponíveis na data** (RN-8) |
  | Passageiros previstos | o do item, se a 014d o tiver; senão, vazio |
  | Km previsto | o km por viagem da linha (014b) |
  | Ligação com o molde | o id do item do molde que a gerou |
  | Observação, horários reais, km inicial e final, embarcados | vazios |

  Sem `criada_por` (não é criada à mão; 018d). _(fonte: 014d; 018c RN-5 (mesma origem dos valores); [HIPÓTESE] em passageiros)_
- **RN-6** **Idempotente, garantido pelo banco:**
  - cada dia gerado de cada empresa fica **marcado** (empresa, data, quando, por qual execução). O banco garante **no máximo uma marca** por empresa e data;
  - o banco garante **no máximo uma viagem** por empresa, data e item do molde, contando as excluídas e as canceladas;
  - rodar de novo, no mesmo dia ou em seguida, com o mesmo molde, **não cria nada** e não grava histórico;
  - duas gerações ao mesmo tempo na mesma empresa (a do horário e um "Gerar agora", ou duas instâncias da aplicação) criam o dia **uma vez só**. A que perde a corrida termina como "já gerado", e **não** como falha;
  - uma viagem gerada que foi **excluída** (018b) ou **cancelada** não volta na próxima execução.

  _(fonte: pedido da coordenação ("rodar duas vezes não duplica"); 017b RN-4 e RN-8 (mesmo padrão))_
- **RN-7** **Tudo ou nada por empresa e por dia:** as viagens de um dia, o histórico delas e a marca de dia gerado entram juntos. Se qualquer parte falhar, aquele dia daquela empresa fica sem nenhuma viagem gerada e sem marca, e a execução diz "falhou" (RN-11). Hoje pode ter sido gerado e amanhã ter falhado: cada dia é independente. _(fonte: ADR-019 RN-5; 017b RN-3; [HIPÓTESE] no "por dia")_
- **RN-8** **Indisponível vira conflito, não lacuna:** a rotina **não** confere disponibilidade e **não** troca ninguém. Ela grava o padrão, e a Escala do dia calcula o conflito na leitura, como já faz hoje:
  - motorista de folga, férias ou afastamento (034): "Alerta · motorista ausente";
  - motorista com documento vencido ou que não pode dirigir (011b): "Vencido · documento";
  - ônibus na oficina, parado por documento ou com problema que impede rodar (011a, 024, 016b): "Alerta · veículo indisponível";
  - dois itens do molde que se cruzam no mesmo ônibus ou motorista: "Alerta · sobreposição de horário".

  A sugestão de troca e o "Aplicar sugestão" da 015b valem para essas viagens. _(fonte: pedido da coordenação (recomendação); 015a, 015b, 036 RN-11 e Notas do dev; 034)_
- **RN-9** **Sem padrão definido:** quando o item do molde não tem ônibus ou motorista padrão, ou quando o padrão está **desativado** (006, 013b), a viagem é gerada com "Ônibus a definir" ou "Motorista a definir" (selo laranja da 018d). Na Escala de hoje, essa viagem programada ganha um alerta novo, laranja: **"Alerta · sem motorista definido"** ou **"Alerta · sem ônibus definido"**, com o texto "A viagem 015 (07:05) está sem motorista definido." e sem botão de sugestão. O tráfego resolve com "Trocar motorista" ou "Trocar veículo" na viagem selecionada (015b). O alerta conta no chip "N alertas" e no item "Bloqueante · escala" do Início, como os outros conflitos. _(fonte: pedido da coordenação ("em vez de silenciosamente sem motorista"); 018d RN-1; texto e cor: [HIPÓTESE])_
- **RN-10** **Número da viagem:** num dia sem nenhuma viagem, as geradas recebem 001, 002… pela saída prevista (desempate pelo código da linha e depois ida antes de volta). Num dia que já tem viagens criadas à mão, as geradas continuam do maior nº do dia mais 1, contando as excluídas (018d RN-2), na mesma ordem. A criação usa a mesma trava por empresa e dia da 018d. _(fonte: 018a RN-1 (nº único por empresa e dia); 018d RN-2; [HIPÓTESE] na ordem)_

**Registro de execução e falha à vista**
- **RN-11** **Registro de execução:** cada execução, em cada empresa, grava uma linha com `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`:
  - início e fim;
  - como começou: `agendada`, `repeticao` ou `pedida` (com o usuário que pediu);
  - resultado: `concluida` ou `falhou`;
  - para cada dia (hoje e amanhã): `gerado` (com o nº de viagens criadas), `ja_gerado`, `sem_operacao` (todas as linhas do dia caíram em dia sem operação ou fora dos dias da semana) ou `falhou`;
  - os números: viagens criadas, itens pulados por dia sem operação e itens que "já existiam" (RN-4);
  - na falha, uma mensagem curta e técnica, **sem dado pessoal**. O detalhe vai só para o log.

  A falha é gravada **fora** da transação que foi desfeita. Se a 017b já estiver na main, o registro é o mesmo da conferência de prazos, com a rotina identificada (ver "Notas do analista"). _(fonte: 017b RN-14; HANDOFF §11)_
- **RN-12** **Situação da geração**, calculada a partir das marcas de dia gerado e do registro, no dia em `America/Sao_Paulo`:
  - **em dia:** hoje e amanhã estão gerados;
  - **falhou:** falta hoje ou amanhã, e a última tentativa de hoje falhou;
  - **atrasada:** falta hoje ou amanhã, nenhuma tentativa falhou, e já passou **1 hora** do horário da empresa;
  - **aguardando:** falta só amanhã, e ainda não chegou o horário mais 1 hora. É normal e não mostra aviso.

  Falta **hoje** depois do horário da empresa é sempre falhou ou atrasada. _(fonte: 017b RN-15; 1 hora de folga: [HIPÓTESE])_
- **RN-13** **Onde a falha aparece:**
  - **Escala do dia**, para os 4 perfis que a abrem (administrador, diretor, tráfego, administrativo): com **falhou** ou **atrasada**, um aviso amarelo no alto, abaixo do cabeçalho:
    - falta hoje: "As viagens de hoje não foram geradas pela escala padrão. A escala abaixo mostra só as viagens lançadas à mão.";
    - falta só amanhã: "As viagens de amanhã (qua 07/10) ainda não foram geradas pela escala padrão.";
    - nos dois casos, em seguida: "Última geração concluída: 06/10/2026, 04:00." (ou "Nenhuma geração concluída ainda.") e, para quem pode, o botão "Gerar agora" (RN-14).
  - **Escala do dia vazia** com o dia gerado sem nenhuma viagem (ex.: domingo de um contrato de segunda a sexta): além de "Nenhuma viagem hoje.", o texto "Nenhuma linha da escala padrão roda neste dia.";
  - **Início**, "Precisa de você agora", para o **administrador**, o **diretor** e o **tráfego**: com **falhou** ou **atrasada**, um item com o rótulo "Sistema · viagens", a severidade `ATENCAO`, o texto "As viagens de amanhã (07/10/2026) ainda não foram geradas pela escala padrão." (ou "de hoje (06/10/2026)"), a ação "Abrir a escala" (`/escala`) e `desde` = a última tentativa (ou o horário mais 1 hora). O item some quando o dia que faltava é gerado.

  _(fonte: 017b RN-16 (mesmo padrão); ADR-027; textos, cor e perfis: [HIPÓTESE]; o design da Escala não tem aviso, então segue o aviso amarelo da 017b)_
- **RN-14** **"Gerar agora"**, para o **administrador**, o **diretor** e o **tráfego**, no aviso da RN-13:
  - roda a geração **só da empresa da sessão**, na hora, para hoje e amanhã, com o registro `pedida` e o nome de quem pediu. Gera **só os dias que faltam**: nunca gera de novo um dia já gerado;
  - enquanto roda, "Gerando…", desabilitado. Dois cliques fazem uma geração só;
  - no fim, "Viagens geradas: 52 para amanhã (qua 07/10)." (ou "… 53 para hoje e 52 para amanhã."), e a Escala recarrega. Se nada faltava (outra pessoa gerou antes): "As viagens de hoje e de amanhã já estavam geradas.";
  - na falha: "Não foi possível gerar as viagens agora. Tente de novo em alguns minutos.", e o registro diz "falhou";
  - o administrativo vê o aviso sem o botão. Pela API, 403 em `ProblemDetail` pt-BR para administrativo, manutenção, motorista e cliente.

  _(fonte: pedido da coordenação ("Gerar agora" para administrador, diretor e tráfego); 017b RN-17)_
- **RN-15** **Monitoramento para a equipe Movia**, sem entrar em cada empresa:
  - cada falha vai para o log de erro com o texto fixo "Geração de viagens falhou", o id e o código da empresa;
  - a cada execução agendada, se alguma empresa ativa estiver **atrasada** ou **falhou**, uma linha de erro no log com a quantidade e os códigos das empresas;
  - o indicador de saúde consultável pela equipe Movia mostra quantas empresas ativas estão sem as viagens de amanhã geradas depois do horário mais 1 hora. Sem nomes nem dados de negócio, e ele não derruba a aplicação;
  - o procedimento (onde olhar, como gerar de novo uma empresa) entra em `docs/suporte.md`.

  O dev usa o mesmo mecanismo da 017b, se ela já estiver na main; senão, escolhe e registra numa ADR curta. _(fonte: 017b RN-18; HANDOFF §11)_

**Configuração da empresa: horário e dias sem operação**
- **RN-16** **Dias sem operação** (feriado, recesso do cliente), por empresa:
  - cada um tem a **data**, a **descrição** (3 a 60 caracteres, ex.: "Finados") e os **contratos** que não rodam: "Todos os contratos" ou uma lista de contratos vigentes (pelo menos um);
  - no máximo **um** dia sem operação por data na empresa (para mudar os contratos, remove-se e inclui-se de novo);
  - só datas **de hoje em diante**;
  - incluir uma data **já gerada** é permitido, mas não muda as viagens já criadas. A tela avisa: "As viagens de 07/10/2026 já foram geradas. Cancele em Viagens as que não vão rodar.";
  - remover só enquanto a data **não foi gerada**. Depois disso, o dia sem operação fica como registro, sem botão de remover;
  - **não há** lista automática de feriados nacionais: cada empresa cadastra os seus, porque o mesmo feriado para um cliente e não para outro (na massa, as mineradoras rodam no feriado, e a Ferrovale e a Atlas param).

  _(fonte: pedido da coordenação ("lista simples de dias sem operação por empresa"); massa 018c RN-2 (feriado só para alguns contratos); [HIPÓTESE] nas regras de inclusão e remoção)_
- **RN-17** **Horário da geração**, por empresa: um horário HH:mm, de 15 em 15 minutos, entre 00:00 e 23:45. Sem valor gravado, vale 04:00 (RN-2). Mudar o horário vale a partir da próxima execução. _(fonte: pedido da coordenação; [HIPÓTESE] nos limites)_
- **RN-18** **Onde se configura:** a tela de Configurações da empresa (035) ganha a seção **"Operação"**, com o mesmo padrão das outras seções (cartão, "Salvar" grafite habilitado só com mudança, "Descartar", conferência de versão com 409):
  - "Gerar as viagens do dia às" (campo de hora, RN-17) e o texto de ajuda "O Movia gera as viagens de hoje e de amanhã pela escala padrão. Dias já gerados não mudam.";
  - "Dias sem operação": a lista de hoje em diante, em ordem de data, com "02/11/2026 · Finados · Metalúrgica Ferrovale, Atlas Log" (ou "· Todos os contratos"), o botão "Incluir dia sem operação" (data, descrição e contratos) e "Remover" (RN-16);
  - lista vazia: "Nenhum dia sem operação cadastrado.".

  Como toda a tela de Configurações, a seção é só do **administrador** (035 RN-1). _(fonte: 035 RN-1 e RN-2; ADR-032 (cada configuração no seu dono); [HIPÓTESE] na seção)_

**Histórico, perfis e formatos**
- **RN-19** **Histórico** (003; ADR-019; ADR-030):
  - cada viagem gerada ganha a entrada de criação no histórico da viagem, com o autor **"Sistema"** e a tarefa **"Geração das viagens do dia"**, inclusive quando foi pedida na tela (quem pediu fica no registro de execução, RN-11). Texto: "Criou a viagem (gerada pela escala padrão)", com os campos preenchidos, como a criação da 018d;
  - mudar o horário e incluir ou remover um dia sem operação vão para o histórico da empresa (entidade `configuracoes`, 035), com o usuário da sessão: "Horário da geração das viagens: 04:00 → 03:30", "Incluiu o dia sem operação 02/11/2026 · Finados · Metalúrgica Ferrovale, Atlas Log", "Removeu o dia sem operação 02/11/2026 · Finados";
  - a execução que não cria nada não grava histórico (RN-6).

  _(fonte: HANDOFF §6, regra 13; 003 RN-7 ("Sistema" e o nome da tarefa); 017b RN-19)_
- **RN-20** **Quem faz o quê:**

  | Ação | administrador | diretor | trafego | administrativo | manutencao | motorista, cliente |
  |---|---|---|---|---|---|---|
  | Ver o aviso na Escala | sim | sim | sim | sim | não (403 na Escala) | não |
  | "Gerar agora" | sim | sim | sim | não (403) | não (403) | não (403) |
  | Item "Sistema · viagens" no Início | sim | sim | sim | não | não | não |
  | Seção "Operação" em Configurações | sim | não (403) | não (403) | não (403) | não (403) | não (403) |

  O admin do sistema (007) entra como `administrador`. As rotas novas respondem 403 em `ProblemDetail` pt-BR. _(fonte: pedido da coordenação; 015a (quem abre a Escala); 035 RN-1; 017b RN-20)_
- **RN-21** Formatos pt-BR: dd/mm/aaaa, HH:mm 24 h, `America/Sao_Paulo`, dia da semana abreviado como na Escala ("qua 07/10"), o veículo pelo prefixo. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
O relógio dos testes é injetável e o agendamento automático pode ser desligado nos testes, que chamam a geração com o relógio. Salvo quando o critério disser outro, as empresas **A** e **B** são criadas no teste, cada uma com um contrato vigente, uma linha L1 de 50 min e um molde (014d) com três itens:
- **I1:** ida às 05:00, segunda a sexta, ônibus O1, motorista M1;
- **I2:** volta às 17:00, segunda a sexta, ônibus O1, motorista M1;
- **I3:** ida às 08:00, só aos sábados, ônibus O1, motorista M1.

Datas: 07/10/2026 é quarta, 10/10/2026 é sábado, 11/10/2026 é domingo.

**A geração**
- **CA-1** (geração normal) Dado A sem nenhuma viagem e o horário padrão, Quando a geração roda às **07/10/2026, 04:00**, Então A ganha **4 viagens Programadas**: 001 (I1, 05:00–05:50) e 002 (I2, 17:00–17:50) em 07/10, e 001 e 002 em 08/10, todas regulares, com O1, M1, km previsto da linha e a ligação com o item do molde. O registro de A diz `agendada`, `concluida`, 07/10 `gerado` (2) e 08/10 `gerado` (2). Cada viagem tem no histórico "Sistema · Geração das viagens do dia — Criou a viagem (gerada pela escala padrão)".
- **CA-2** (idempotente) Dado o CA-1, Quando a geração roda de novo às 04:30 e às 05:00, e quando "Gerar agora" é pedido, Então A continua com as mesmas 4 viagens (mesmos ids e números), sem entrada nova no histórico, e os registros dizem 07/10 e 08/10 `ja_gerado`. Quando a geração roda em **08/10/2026, 04:00**, Então só 09/10 é gerado (2 viagens), e 08/10 fica `ja_gerado`. Dado duas gerações de A iniciadas ao mesmo tempo, Então A tem 4 viagens, e a segunda termina `concluida` com `ja_gerado`, sem falha. Uma inserção direta de uma segunda marca de dia gerado para A em 07/10, ou de uma segunda viagem de I1 em 07/10, é recusada pelo banco.
- **CA-3** (dias da semana e domingo) Dado A, Quando a geração roda em **10/10/2026, 04:00** (sábado), Então 10/10 ganha só a viagem de I3 (08:00), e 11/10 (domingo) fica marcado como gerado, sem viagem, com `sem_operacao` no registro. Quando o diretor de A abre a Escala em 11/10, Então vê "Nenhuma viagem hoje." e "Nenhuma linha da escala padrão roda neste dia.", sem aviso de falha.
- **CA-4** (extras e criadas à mão não são tocadas) Dado A em 07/10/2026 às 10:00, com 07/10 gerado (CA-1), Quando o tráfego cria pela 018d uma **extra** para 09/10 às 05:00 em L1 e uma **regular avulsa** para 09/10 com a mesma linha, turno, sentido e saída de I2 (17:00), e a geração roda em 08/10/2026, 04:00, Então 09/10 tem 3 viagens: a extra (001, intacta), a regular avulsa (002, intacta) e só a de I1, com o nº **003**; I2 não é gerada de novo, e o registro conta 1 item "já existia". A extra e a regular avulsa ficam com os mesmos campos e sem entrada nova no histórico.
- **CA-5** (excluída e cancelada não voltam; molde mudado não muda o dia) Dado o CA-1, Quando o tráfego exclui a 001 de 08/10 (018b, "Criada por engano") e cancela a 002 de 08/10, e "Gerar agora" é pedido, Então nada volta. Quando o molde muda o horário de I1 para 05:30 (014d) em 07/10, Então as viagens de 08/10 continuam às 05:00, e a de I1 em 09/10, gerada em 08/10, nasce às 05:30.
- **CA-6** (contrato e linha fora da vigência) Dado A com o contrato vencendo em 08/10/2026, Quando a geração roda em 08/10/2026, 04:00, Então 09/10 fica marcado sem viagens, com `sem_operacao`. Dado uma linha desativada (014d) ou um item do molde com vigência terminada, Então ele não gera viagem.

**Conflitos em vez de lacunas**
- **CA-7** (folga, férias e documento) Dado A com M1 de **férias** de 08/10 a 10/10/2026 (034), Quando a geração roda em 07/10/2026, 04:00, Então as viagens de 08/10 nascem com M1. Quando o tráfego de A abre a Escala em **08/10/2026, 06:40**, Então vê o alerta laranja "Alerta · motorista ausente" com M1 e as viagens 001 e 002, com a sugestão da 015b, e "Aplicar sugestão" troca o motorista com o histórico da 015b. Dado M1 com a CNH vencida em 07/10/2026 (011b), Então as viagens de 08/10 nascem com M1, e a Escala de 08/10 mostra "Vencido · documento". Dado O1 com uma OS aberta (024) em 08/10, Então a Escala de 08/10 mostra "Alerta · veículo indisponível". Em nenhum desses casos a viagem nasce sem motorista ou sem ônibus.
- **CA-8** (sem padrão definido) Dado A com o motorista M1 **desativado** (013b) e um item I4 (ida às 06:00, segunda a sexta) sem ônibus padrão, Quando a geração roda em 07/10/2026, 04:00, Então as viagens de I1 e I2 nascem com "Motorista a definir" e a de I4 com "Ônibus a definir", com o selo laranja da 018d. Quando o tráfego abre a Escala em 07/10, Então vê "Alerta · sem motorista definido" (texto "A viagem 001 (05:00) está sem motorista definido.") e "Alerta · sem ônibus definido", ambos laranja, sem botão de sugestão, contados no chip "N alertas". Quando o tráfego escolhe um motorista com "Trocar motorista" na viagem selecionada, Então o alerta daquela viagem some.

**Com a massa**
- **CA-9** (seed: dia seguinte à massa) Dado o seed local da IML com D = 06/10/2026, com os dias de D−30 a D+7 já marcados como gerados e o molde da 014d com as 52 viagens regulares do modelo do dia (018c), Quando a geração roda em **13/10/2026, 04:00** (D+7), Então 13/10 fica `ja_gerado`, e **14/10/2026** (quarta) ganha **52 viagens**: Pedra Alta 24, Vertente 8, Ferrovale 12, Atlas 4 e Vida Plena 4, numeradas de 001 a 052 pela saída prevista. As viagens da linha 103, turno C, nascem com Rogério Campos, e a Escala de 14/10, às 06:40, mostra "Vencido · documento" para ele. Nenhuma viagem de D−30 a D+7 muda.
- **CA-10** (feriado só para alguns contratos) Dado o seed e o administrador da IML, Quando ele inclui em Configurações o dia sem operação **02/11/2026 · Finados**, para a Metalúrgica Ferrovale e a Atlas Log, e a geração roda em **01/11/2026, 04:00**, Então 01/11 (domingo) ganha **28 viagens** (Pedra Alta e Vida Plena), e 02/11 (segunda) ganha **36** (sem Ferrovale e Atlas). O registro de 02/11 conta os 16 itens pulados por dia sem operação.

**Falha e monitoramento**
- **CA-11** (falha numa empresa) Dado A e B, e um teste em que a geração de A falha depois de criar a primeira viagem de 08/10, Quando a geração roda em 07/10/2026, 04:00, Então A não ganha nenhuma viagem de 08/10 nem histórico nem marca desse dia, o registro de A diz `falhou` com a mensagem curta, o log tem "Geração de viagens falhou" com o id e o código de A, e B gera os seus dois dias normalmente. Com a falha mantida na repetição das 04:30 e das 05:00, às 05:10 o diretor de A vê na Escala o aviso "As viagens de amanhã (qui 08/10) ainda não foram geradas pela escala padrão." com "Última geração concluída" e "Gerar agora", e o item "Sistema · viagens" no Início. O diretor de B não vê nenhum dos dois. Quando a falha é retirada e a repetição das 05:30 conclui em A, Então o aviso e o item somem, e o registro diz `repeticao`, `concluida`.
- **CA-12** (atrasada e hoje faltando) Dado A sem nenhuma execução desde 06/10/2026, 03:00 (aplicação fora do ar, simulada no teste sem rodar a geração), sem 07/10 nem 08/10 gerados, Quando o tráfego abre a Escala em 07/10/2026, às 05:10, Então vê o aviso "As viagens de hoje não foram geradas pela escala padrão. A escala abaixo mostra só as viagens lançadas à mão.". Quando a repetição das 05:30 roda, Então 07/10 e 08/10 são gerados, incluindo a viagem de I1 das 05:00 (já passada), Programada, e o aviso some. Dado A com o horário em 04:00 e nenhuma geração às 04:40, Então não há aviso (`aguardando`) se 07/10 já estava gerado. Às 05:01, Então a situação é atrasada.
- **CA-13** ("Gerar agora") Dado o aviso do CA-11, Quando o tráfego de A clica em "Gerar agora", Então vê "Gerando…", a geração roda **só em A**, o registro diz `pedida` com o nome dele, o histórico das viagens diz "Sistema · Geração das viagens do dia", e aparece "Viagens geradas: 2 para amanhã (qui 08/10).", com a Escala recarregada. Dois cliques seguidos fazem uma geração só. Clicar de novo depois disso mostra "As viagens de hoje e de amanhã já estavam geradas.". Dado o administrativo de A, Então ele vê o aviso sem o botão, e a API responde 403. Dado que a geração pedida falha, Então aparece "Não foi possível gerar as viagens agora. Tente de novo em alguns minutos.".
- **CA-14** (equipe Movia) Dado A em `falhou` e B em dia, Quando a equipe Movia consulta o indicador de saúde, Então ele informa 1 empresa ativa sem as viagens de amanhã geradas, sem nome de empresa nem dado de negócio, e a aplicação continua respondendo normalmente. `docs/suporte.md` tem o procedimento.

**Configuração**
- **CA-15** (horário por empresa) Dado o administrador de A, Quando muda em Configurações › Operação o horário para 02:30 e salva, Então o histórico da empresa tem "Horário da geração das viagens: 04:00 → 02:30", e a geração de A roda às 02:30 do dia seguinte, enquanto B continua às 04:00. Dado um horário 02:20 numa chamada direta à API, Então ela responde 422 com o campo e a mensagem, e nada é gravado.
- **CA-16** (dias sem operação) Dado o administrador de A, Quando inclui "Todos os contratos" em 09/10/2026 com a descrição "Recesso", Então a lista mostra "09/10/2026 · Recesso · Todos os contratos", o histórico da empresa tem "Incluiu o dia sem operação…", e a geração de 08/10 deixa 09/10 marcado sem viagens. Dado uma data já gerada (08/10), Quando inclui, Então vê "As viagens de 08/10/2026 já foram geradas. Cancele em Viagens as que não vão rodar.", e as viagens de 08/10 não mudam. Dado um dia sem operação já gerado, Então ele não tem "Remover", e a API de remoção responde 409. Dado uma data passada, descrição com 2 caracteres, nenhum contrato escolhido ou uma segunda entrada na mesma data, Então a API responde 422 e nada é gravado.

**Perfis e isolamento**
- **CA-17** (perfis) Dado `diretor.lessa@exemplo.com.br` e `julio.ramos@exemplo.com.br` (tráfego), Então "Gerar agora" funciona, e a seção "Operação" em Configurações responde 403 (035 RN-1). Dado `patricia.moura@exemplo.com.br` (administrativo), Então ela vê o aviso sem o botão e não recebe o item no Início. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então "Gerar agora", a situação da geração e as rotas de configuração respondem 403 em `ProblemDetail` pt-BR.
- **CA-18** (isolamento) Dado A e B, cada uma com o seu molde, Quando a geração roda, Então cada empresa ganha só as suas viagens, cada viagem gerada aponta para contrato, linha, item do molde, ônibus e motorista da própria empresa, e um dia sem operação de A não muda a geração de B. Quando o tráfego de B pede "Gerar agora", Então só B é gerada. Quando o diretor de B lê a situação da geração, Então vê só o registro e as marcas de B. Uma viagem de B ligada a um item do molde de A, ou uma marca de dia gerado de B gravada com o contexto de A, é recusada pelo banco. As tabelas novas passam no `CatalogoRlsTest` (001).

**Histórico e estados**
- **CA-19** (histórico tudo ou nada) Dado um teste em que a gravação do histórico falha na geração de 08/10 de A, Quando ela roda, Então 08/10 fica sem viagens e sem marca, e o registro diz `falhou` (RN-7). Dado o CA-1, Então cada viagem gerada tem exatamente uma entrada de criação.
- **CA-20** (estados) Dado uma resposta lenta da situação da geração, Então a Escala mostra o quadro normalmente, e o aviso só aparece quando a situação chega. Se a consulta da situação falhar, Então a Escala não mostra aviso, e o resto não quebra. Dado a rede caindo em "Gerar agora", Então aparece "Não foi possível gerar as viagens agora. Tente de novo em alguns minutos.". Dado a seção "Operação" carregando, com erro ou com a gravação falhando, Então ela segue os estados da 035 (CA-10 dela). _(testes de componente)_

**Não se aplica:** sem conexão no app do motorista (fase 2); moeda; placa (a tela usa o prefixo).

## Dados de teste
| Registro | Situação | Usado em |
|---|---|---|
| Empresas A e B, criadas no teste, com contrato, linha L1 (50 min), ônibus O1, motorista M1 e o molde I1, I2, I3 (I4 no CA-8) | descritas no início dos CAs | CA-1 a CA-8, CA-11 a CA-19 |
| Ausência de férias de M1 de 08/10 a 10/10/2026 (034); CNH de M1 vencida (011b); OS aberta em O1 (024) | criadas no teste | CA-7 |
| Seed local da IML com D = 06/10/2026 (018c) e o molde da 014d (52 itens, dias da semana dos contratos: Pedra Alta e Vida Plena todos os dias, Vertente segunda a sábado, Ferrovale e Atlas segunda a sexta) | dias D−30 a D+7 marcados como gerados | CA-9, CA-10 |
| Rogério Campos (exame toxicológico vencido, 011b), padrão da linha 103 turno C | conflito na Escala de 14/10 | CA-9 |
| Contratos CT-2023-011 (Metalúrgica Ferrovale) e CT-2025-009 (Atlas Log) | parados em 02/11/2026 | CA-10 |
| Usuários do seed: `diretor.lessa@`, `julio.ramos@` (tráfego), `patricia.moura@` (administrativo), `edson.pires@` (manutenção), `renata.duarte@` (cliente); um administrador, um diretor, um tráfego e um administrativo por empresa de teste; um motorista com acesso | perfis | CA-11, CA-13, CA-15 a CA-17 |

O dev confere no seed da 014d se o molde reproduz as 52 regulares do modelo do dia e se a ordem pela saída prevista dá 001 = 202 "1º · ida" às 04:15. Se o molde da 014d sair diferente, ajusta os números do CA-9 e do CA-10 e anota em "Notas do dev".

## Fora do escopo
- **Gerar mais de dois dias** (a semana, o mês), "Copiar para amanhã" e "Publicar amanhã" do design (036 D-3), e a Escala de amanhã como tela.
- **Gerar de novo um dia já gerado**, desfazer uma geração ou "aplicar o molde novo" aos dias já gerados (regra da 014d).
- **Gerar dias passados** e lançar viagens que aconteceram e não foram registradas (018d, P-1).
- **Lista automática de feriados** nacionais, estaduais ou municipais, e dia sem operação só para uma linha ou turno.
- **Cancelar sozinho** as viagens já geradas quando se inclui um dia sem operação, ou quando um contrato é encerrado (014c): o escritório cancela pela 018b.
- Escolher sozinho um substituto na geração: a sugestão continua sendo da Escala (015b), por decisão do tráfego.
- Conferir idade máxima, ar-condicionado e capacidade exigidos pelo contrato na geração (fica com a Escala).
- Mostrar conflitos das viagens de amanhã na lista de Viagens (a Escala só mostra hoje).
- Marcar a viagem como realizada (018f), medição (026d) e qualquer envio de mensagem (020).
- Tela com o histórico das execuções: só a situação de hoje aparece; o registro completo fica no banco para o suporte.
- Seção "Operação" para o diretor e o tráfego (035 RN-1).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Motorista de folga ou férias, documento vencido ou ônibus na oficina: a viagem nasce com o padrão e o conflito aparece na Escala, ou nasce "a definir"? — quem responde: coordenação. **Decidido pela coordenação em 14/10/2026:** nasce com o padrão, e a Escala mostra o conflito com a sugestão (RN-8). Assim nada some em silêncio, e o tráfego decide a troca com o "Aplicar sugestão" que já existe.
- [x] **P-2** (bloqueante? não) Feriados: lista simples de dias sem operação por empresa, com os contratos que param, ou deixar para depois? — quem responde: coordenação. **Decidido pela coordenação em 14/10/2026:** lista simples, com os contratos que param (RN-16), porque a massa já tem um feriado em que só parte dos clientes para (018c RN-2). Sem lista automática de feriados.
- [x] **P-3** (bloqueante? não) Hoje gerado tarde ("Gerar agora" às 10:00): as viagens cuja saída já passou entram também? — quem responde: coordenação. **Decidido pela coordenação em 14/10/2026:** entram, Programadas (CA-12). Elas provavelmente rodaram pela escala de papel, e o escritório as marca como realizadas na 018f.
- [x] **P-4** (bloqueante? não) Quem configura o horário e os dias sem operação? — quem responde: coordenação. **Decidido pela coordenação em 14/10/2026:** o administrador, em Configurações (035 RN-1). Se o tráfego do piloto precisar cadastrar feriados, a seção "Dias sem operação" vai para a Escala numa demanda própria.
- [x] **P-5** (bloqueante? não) Item no Início e "Gerar agora" também para o tráfego, e não só para o administrador e o diretor (como na 017b)? — quem responde: coordenação. **Decidido pela coordenação em 14/10/2026:** sim, porque o tráfego é quem monta a escala e pode agir (RN-13, RN-14).
- [ ] **P-6** (bloqueante? não) Para o diretor do cliente-piloto: "Em que horário vocês fecham a escala do dia seguinte? Nos feriados, quais clientes param e quais continuam rodando? Algum cliente avisa recesso (férias coletivas) com antecedência?" — quem responde: diretor do cliente-piloto. **Até a resposta:** geração às 04:00 e dias sem operação cadastrados pelo administrador.

## Notas do analista
- **Tamanho estimado:** M (3 dias): 1 dia para a rotina, as marcas, a idempotência no banco e o histórico; 1 dia para o registro, a situação, o aviso na Escala, o "Gerar agora", o item do Início e o monitoramento; 1 dia para a seção "Operação" (horário e dias sem operação) e o alerta "sem motorista/ônibus definido". Se apertar, cortar nesta ordem, cada corte virando demanda própria:
  1. a seção "Dias sem operação" (RN-16, CA-10, CA-16). Sem ela, o escritório cancela pela 018b as viagens do feriado, que aparecem na véspera em Marcadas;
  2. o horário por empresa (RN-17, CA-15): fica 04:00 para todas, em configuração da aplicação;
  3. o item no Início (RN-13, terceiro item), mantendo o aviso na Escala.

  **Não se cortam:** a idempotência garantida pelo banco (RN-6), o tudo ou nada por dia (RN-7), o registro da falha (RN-11), o aviso na Escala com "Gerar agora" e o conflito em vez de lacuna (RN-8, RN-9). Sem eles, o risco do HANDOFF §11 fica descoberto.
- **Dependência da 017b:** esta demanda **não depende do código** da 017b (ela está `pronta`, não implementada). Segue o mesmo padrão: executor da 001, registro de execução com a falha gravada fora da transação desfeita, situação de hoje, aviso amarelo, botão de recuperação, monitoramento e `docs/suporte.md`. A recomendação para o dev: um **registro de execução único** para as rotinas, com a rotina identificada e os números em formato livre. Quem entrar primeiro na main cria; a outra reaproveita, sem migração de tabela nova. Se a 017b entrar antes com uma tabela só dela, esta cria a sua e registra o débito.
- **Dependência da 014d (forte):** a geração lê o molde da 014d (itens com linha, turno, sentido, horários, dias da semana, vigência, ônibus e motorista padrão). O nome e o formato do item são os da 014d; esta demanda só precisa do id estável do item, para a ligação da RN-5 e a garantia da RN-6. Se a 014d não tiver passageiros previstos, o campo fica vazio (RN-5). A 014d também deve semear o molde da IML com as 52 regulares do modelo do dia (CA-9).
- **Seed local (ADR-030):** o seed das viagens passa a gravar as marcas de dia gerado de D−30 a D+7 da IML, para a rotina não duplicar a massa. No perfil local, as viagens criadas pela rotina somem na virada do dia, como as criadas à mão (018d RN-16), e as marcas seguem o D novo. Sem isso, a primeira execução no ambiente local criaria 52 viagens repetidas em D+1.
- **Para o dev (não é decisão de stack):**
  - a criação passa pelo caminho de gravação das viagens (ADR-030), mas **sem** a recusa por disponibilidade da 018d (`EdicaoDeViagens.criar` recusa indisponíveis). Um método próprio de geração, com a mesma trava de nº por empresa e dia, é o caminho natural; registrar como ampliação da ADR-030;
  - o módulo dono da rotina (escala, viagens ou um módulo novo) precisa ler linhas, contratos e o molde e gravar viagens sem criar ciclo. O `ApplicationModules.verify()` confere;
  - as garantias da RN-6 têm de estar no banco (únicos), não só no código, por causa das gerações simultâneas e de mais de uma instância;
  - o alerta "sem motorista/ônibus definido" (RN-9) é um conflito novo no cálculo da Escala; o rótulo segue o padrão da 036 (`RotuloNaEscala`), e o item do Início segue o "Bloqueante · escala";
  - a ADR curta registra: criar e nunca alterar, a marca de dia gerado, hoje e amanhã, o conflito em vez de lacuna, o horário por empresa com a repetição, e o monitoramento escolhido.
- **Ligação:** 014d (molde), 014c (encerrar contrato), 015a/015b/036 (conflitos e sugestão na Escala), 034 (ausências), 011a/011b/024 (indisponibilidades), 018b (cancelar e excluir), 018d (nº, "a definir", criadas à mão), 018f (marcar realizada, inclusive as geradas tarde), 026d (medição a partir das realizadas), 035 (Configurações), 019a/ADR-027 (item do Início), 020 (o resumo diário das 05:00 pode ler a situação da geração).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/018e-gerar-as-viagens-do-dia-pela-escala-padrao`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/018e-gerar-as-viagens-do-dia-pela-escala-padrao.md`.
