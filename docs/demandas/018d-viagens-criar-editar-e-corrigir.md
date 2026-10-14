---
id: 018d
titulo: Criar viagem, editar a marcada e corrigir a que já aconteceu
status: concluida
prioridade: MVP
depende_de: [018b, 015a, 011a, 011b, 014b]
telas: ["PROMPT-DESIGN A3 Viagens (lista): Nova viagem extra, editar e aviso de medição", "PROMPT-DESIGN A4 Viagem (detalhe): ação Editar", "prompts-design.md, bloco B (Viagens.dc.html), itens 7 (Criar) e 8 (Editar)", "Cadastros-Onibus.dc.html: padrão do painel Novo / Editar (como na 006 e na 013b)"]
perfis: [administrador, diretor, trafego, administrativo, manutencao, motorista, cliente]
migracao: próxima livre na main no momento do PR (a maior hoje é a V33), se o dev precisar de controle de versão na viagem
criada_em: 2026-10-10
---

# 018d — Criar viagem, editar a marcada e corrigir a que já aconteceu

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Esta demanda é a segunda metade do pedido "Viagens: criar, editar, cancelar, marcar como não realizada e excluir", dividido porque passava de 3 dias. A 018b trouxe cancelar, não realizada, excluir, o menu "⋯", o histórico da viagem e o aviso de medição. Ainda falta lançar a viagem extra que o cliente pediu por e-mail, trocar o motorista de uma viagem de amanhã e corrigir o horário que o motorista anotou errado.

Hoje isso vive no papel e no WhatsApp (HANDOFF §1). O sistema precisa evitar o erro mais caro: colocar numa viagem nova um ônibus parado ou um motorista com exame vencido, ou alguém que já está em outra viagem no mesmo horário (HANDOFF §6, regras 2, 3 e 5).

## Objetivo
O escritório cria uma viagem extra ou regular avulsa com o sistema sugerindo ônibus e motorista livres, edita uma viagem marcada e corrige, com motivo, os dados reais de uma viagem que já aconteceu. Tudo fica no histórico da viagem.

## Histórias
- Como tráfego, quero lançar a viagem extra que a Atlas Log pediu para amanhã, já com um ônibus e um motorista livres, para não descobrir o conflito na hora.
- Como tráfego, quero trocar o motorista de uma viagem de amanhã sem apagar e criar de novo.
- Como diretor, quero corrigir o horário de chegada que o motorista anotou errado, com o motivo, para o atraso e a medição ficarem certos.

## Regras de negócio

**Nova viagem**

- **RN-1** O botão **"Nova viagem"** (grafite, no cabeçalho da lista, como no design) abre um painel lateral com estes campos:

  | Campo | Regra |
  |---|---|
  | Tipo | "Extra" ou "Regular avulsa" |
  | Cliente e contrato | só contratos vigentes na data; com um só contrato, ele vem escolhido |
  | Linha | só as linhas do contrato |
  | Data | de hoje (D) em diante, em dd/mm/aaaa |
  | Saída prevista | HH:mm |
  | Chegada prevista | calculada: saída + duração da linha (014b), mostrada e não editável. Se a linha não tem duração, a chegada é obrigatória. Pode passar da meia-noite |
  | Turno e sentido | turnos do contrato; ida ou volta |
  | Passageiros previstos | inteiro de 1 a 99 |
  | Ônibus e motorista | opcionais. Sem um deles, a lista mostra "Ônibus a definir" ou "Motorista a definir", com selo laranja |
  | Observação | até 500 caracteres |

  _(fonte: prompts-design B7; B5 "Motorista a definir" (selo laranja); A3; [HIPÓTESE] nos limites e em "data de hoje em diante")_
- **RN-2** **Número:** o próximo nº livre do dia, isto é, o maior nº do dia mais 1, contando as excluídas (018b, RN-10). Exemplo: num dia com 001 a 052, a nova é a 053. _(fonte: 018a, RN-1, nº único por empresa e dia; [HIPÓTESE] na regra do próximo)_
- **RN-3** **Sugestão de ônibus e motorista.** As listas de escolha mostram:
  - primeiro, os **sugeridos**: ativos e livres na data e no horário. O ônibus também precisa estar sem impedimento e ter lugares para os passageiros previstos; o motorista, poder dirigir e não ter ausência na data. Na lista de ônibus, o veículo padrão da linha vem primeiro, se estiver livre;
  - depois, **esmaecidos e sem poder escolher**, os indisponíveis com o motivo, como no design:
    - "1009 — na oficina";
    - "1011 — licença de fretamento vencida";
    - "Rogério Campos — exame toxicológico vencido";
    - "Paulo Barbosa — já está na volta das 18:05";
    - o motorista com ausência na data, com o tipo dela (ex.: "— de férias").

  Os desativados não aparecem. _(fonte: HANDOFF §6, regras 2 e 5; prompts-design B7; 015a, RN-4 (sobreposição) e RN-5 (livres); [HIPÓTESE] na ordem)_
- **RN-4** **Bloqueios ao salvar.** A API recusa com 422, com a mesma frase da tela, quando o ônibus ou o motorista escolhido:
  - está indisponível na data (oficina, documento obrigatório vencido, "não pode dirigir", ausência, desativado);
  - ou está em outra viagem Programada ou Em andamento do mesmo dia com horário que se cruza. O intervalo é [saída prevista, chegada prevista), e encostar não conta, como na 015a, RN-4.

  A frase é: "Paulo Barbosa já está na volta das 18:05 — escolha outro." ou "O ônibus 1016 já está na volta das 18:05 — escolha outro.", com a sugestão ao lado. Ônibus com menos lugares que os passageiros previstos não bloqueia: mostra o aviso "O 1016 tem 16 lugares para 20 passageiros previstos." _(fonte: HANDOFF §6, regras 2 e 3; prompts-design B7 "Conflito na hora"; [HIPÓTESE] no aviso de lugares)_
- **RN-5** **Ao salvar:**
  - a viagem nasce Programada, com o nº da RN-2;
  - aparece o aviso "Viagem 054 de 07/10/2026 criada." com "Ver viagem" e "Desfazer" por 10 segundos. "Desfazer" exclui a viagem como "Criada por engano" (018b, RN-8);
  - nas Marcadas, a viagem tem o selo "Nova" nas primeiras 24 horas depois de criada;
  - se for de hoje, entra também na aba Hoje, no cartão do Início e na Escala, porque todos leem as viagens do dia.

  _(fonte: prompts-design B7; [HIPÓTESE] nas 24 horas)_

**Editar a marcada**

- **RN-6** Na viagem **marcada** (018b, RN-1), "Editar" abre o mesmo painel com os dados atuais. Tipo, cliente e contrato não mudam; linha (do mesmo contrato), turno, sentido, data, saída, passageiros previstos, ônibus, motorista e observação mudam.
  - As regras de sugestão e de bloqueio (RN-3 e RN-4) valem, sem contar a própria viagem.
  - Sem motivo. _(fonte: prompts-design B8 "todos os campos editáveis"; [HIPÓTESE] em tipo, cliente e contrato fixos)_
- **RN-7** Se a data muda e o nº já existe no novo dia, a viagem recebe o próximo nº livre (RN-2), e o histórico mostra a troca. _(fonte: [HIPÓTESE])_

**Corrigir a que já aconteceu**

- **RN-8** Na viagem **Concluída**, "Corrigir" abre o painel só com os campos do que aconteceu:
  - saída e chegada reais, em HH:mm; a chegada pode passar da meia-noite;
  - passageiros embarcados;
  - ônibus e motorista que fizeram a viagem;
  - km inicial e final, com o final maior ou igual ao inicial;
  - observação;
  - motivo obrigatório, de 3 a 300 caracteres.

  Não há checagem de disponibilidade, porque a viagem já aconteceu. O status não muda aqui: para "não realizada", vale a 018b. _(fonte: HANDOFF §6, regra 7; prompts-design B8 "só correções… com motivo obrigatório"; [HIPÓTESE] em sem checagem)_
- **RN-9** **Atraso:** com a chegada real informada, o atraso passa a ser a chegada real menos a chegada prevista, em minutos, nunca menor que 0. A conta confere com a massa: 004, 06:04 − 05:50 = 14; 007, 06:31 − 05:50 = 41. Sem chegada real (as viagens de setembro da massa), o atraso gravado não muda. "Atrasada" e "acima da tolerância" seguem a 018a, RN-3. _(fonte: massa de hoje; [HIPÓTESE] na regra)_
- **RN-10** **Viagem com trechos** (007 de D): ônibus, km inicial e km final ficam só leitura, com a nota "Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui." Os outros campos podem ser corrigidos. _(fonte: [HIPÓTESE], para não editar trechos nesta demanda)_
- **RN-11** Viagem Em andamento, Não realizada, Cancelada, excluída ou Programada com data passada não tem "Corrigir" nem "Editar", e a API responde 409, como na 018b, RN-14. _(fonte: 018b, RN-2; [HIPÓTESE])_

**Histórico, aviso de medição e concorrência**

- **RN-12** O histórico da viagem (018b, RN-11 e RN-12) ganha três entradas:
  - "Criou a viagem", com os campos preenchidos;
  - "Alterou a viagem", com "Campo: antes → depois" (ex.: "Motorista: Paulo Barbosa → Anderson Rodrigues");
  - "Corrigiu a viagem (motivo)", com os campos corrigidos, inclusive o atraso recalculado.

  Salvar sem nenhuma mudança não grava entrada e mostra "Nada mudou na viagem 037.". _(fonte: HANDOFF §6, regra 13; 013b, RN-17; ADR-019)_
- **RN-13** O **aviso de medição já enviada** (018b, RN-15) vale para a correção: "Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.", com "Estou ciente" antes de salvar, e a ciência fica no histórico. _(fonte: prompts-design B8; 018b, RN-15)_
- **RN-14** **Edição ao mesmo tempo:** se outra pessoa salvou a viagem depois que o painel foi aberto, salvar é recusado com 409 e a mensagem "Esta viagem foi alterada por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.". Nada é gravado. _(fonte: 013b, RN-18)_
- **RN-15** **Perfis:** criar, editar a marcada e corrigir ficam com `administrador`, `diretor` e `trafego`, como as ações da 018b (RN-16). O `administrativo` só vê: não aparecem "Nova viagem", "Editar" nem "Corrigir", e a API responde 403. `manutencao`, `motorista` e `cliente` recebem 403. _(fonte: 018b, RN-16 e P-1; [HIPÓTESE])_
- **RN-16** **Seed local:** as viagens criadas à mão não são da massa. Na virada do dia, o reinício da demonstração (018b, RN-20) também as apaga, com o histórico delas, só na IML e só no perfil local. Assim nenhuma colide em nº com a massa deslocada. Se alguma tabela apontar para uma delas, a reaplicação não pode falhar: o dev resolve só no perfil local e registra. Reiniciar o backend no mesmo dia não as apaga (018b, RN-19). _(fonte: 018b, RN-18 a RN-20; [HIPÓTESE]; ver P-2)_
- **RN-17** O menu "⋯" e o painel da viagem ganham "Editar" (marcada) ou "Corrigir" (concluída) como primeira ação depois de "Ver viagem", para quem pode (RN-15). _(fonte: prompts-design B6; 018b, RN-13)_

## Critérios de aceite
Dados: seed local da IML, D = 06/10/2026, D+1 = 07/10/2026 (quarta). Usuário `julio.ramos@exemplo.com.br` (tráfego, "Júlio Ramos"), salvo indicação.

**Criar**
- **CA-1** (extra com conflito e sugestão) Dado "Nova viagem" com Extra, Atlas Log, linha 402, D+1, saída 17:50, ADM, volta e 12 passageiros:
  - Então a chegada mostra 18:15 (25 min da linha);
  - Quando abre a lista de motoristas, Então Paulo Barbosa aparece esmaecido com "já está na volta das 18:05" e Rogério Campos com "exame toxicológico vencido", e Anderson Rodrigues está entre os sugeridos;
  - Quando abre a lista de ônibus, Então o 1016 aparece esmaecido com "já está na volta das 18:05", e o 1009 com "na oficina".
  - Dado uma chamada direta à API com Paulo Barbosa, Então ela responde 422 "Paulo Barbosa já está na volta das 18:05 — escolha outro.", e nada é gravado.
- **CA-2** (salvar) Dado o mesmo painel com a van 1018 e Anderson Rodrigues, Quando Júlio salva, Então:
  - aparece "Viagem NNN de 07/10/2026 criada.", com NNN = o maior nº de D+1 mais 1;
  - a viagem está em Marcadas, Programada, com "Extra" e "Nova";
  - o histórico dela tem "Júlio Ramos · 06/10/2026, HH:MM — Criou a viagem".
- **CA-3** (desfazer a criação) Dado a viagem do CA-2 recém-criada, Quando Júlio clica em "Desfazer" em até 10 segundos, Então ela some de Marcadas, e o histórico tem "Excluiu a viagem (Criada por engano)".
- **CA-4** (hoje entra na Escala) Dado uma viagem extra criada para D às 20:00, com um ônibus e um motorista sugeridos, Então ela aparece na aba Hoje, no quadro da Escala e no cartão do Início (54 viagens e 40 programadas).
- **CA-5** (a definir e validações) Dado "Nova viagem" sem motorista, Quando Júlio salva, Então a linha mostra "Motorista a definir" com selo laranja. Dado data D−1, passageiros 0 ou linha de outro contrato numa chamada direta à API, Então ela responde 422 com o campo e a mensagem, e nada é gravado.

**Editar a marcada**
- **CA-6** (troca de motorista) Dado a 037 de D+1 (Paulo Barbosa), Quando Júlio edita e troca o motorista para Anderson Rodrigues, Então a lista mostra Anderson, e o histórico tem "Alterou a viagem" com "Motorista: Paulo Barbosa → Anderson Rodrigues", sem motivo. Quando tenta trocar para Rogério Campos pela API, Então recebe 422 com "exame toxicológico vencido".
- **CA-7** (sem mudança e ao mesmo tempo) Dado o painel de edição da 037 de D+1, Quando Júlio salva sem mudar nada, Então vê "Nada mudou na viagem 037.", sem entrada no histórico. Dado o diretor e Júlio com o painel aberto, Quando o diretor salva primeiro, Então Júlio recebe a mensagem da RN-14, e a viagem fica com a mudança do diretor.

**Corrigir**
- **CA-8** (correção que tira o atraso) Dado a 004 de D (Concluída, chegada real 06:04, 14 min, acima da tolerância de 10), Quando o diretor corrige a chegada real para 05:58 com o motivo "Horário anotado errado pelo motorista", Então:
  - a 004 mostra "No horário" e atraso 8;
  - ela sai de "Só com problema";
  - os indicadores da aba Hoje e o cartão do Início passam a "1 atrasada";
  - o histórico tem "Corrigiu a viagem (Horário anotado errado pelo motorista)" com "Chegada real: 06:04 → 05:58" e "Atraso: 14 → 8".
- **CA-9** (motivo e trechos) Dado "Corrigir" na 004 sem motivo, Então "Salvar" fica desabilitado, e a API responde 422 "Informe o motivo.". Dado "Corrigir" na 007 de D, Então ônibus e km estão só leitura, com a nota da RN-10.
- **CA-10** (medição enviada) Dado uma viagem Concluída de D−7 (29/09/2026) da Metalúrgica Ferrovale (medição "Aprovada pelo cliente"), Quando o diretor abre "Corrigir", Então vê "Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.", e "Salvar" só habilita com "Estou ciente". A medição não muda.
- **CA-11** (situações sem edição) Dado a 010 de D (Em andamento), a 015 marcada como não realizada (018b) e a 053 cancelada, Então nenhuma tem "Editar" nem "Corrigir", e as APIs respondem 409.

**Permissões e isolamento**
- **CA-12** (perfis) Dado `patricia.moura@exemplo.com.br` (administrativo), Então não vê "Nova viagem", "Editar" nem "Corrigir", e as APIs respondem 403. Dado `edson.pires@`, `renata.duarte@` e um motorista criado no teste, Então as APIs respondem 403. Dado `diretor.lessa@` e `marcela.bastos@`, Então criam, editam e corrigem.
- **CA-13** (empresas A e B) Dado as empresas A e B, criadas no teste, Quando um `diretor` de B cria uma viagem com contrato, linha, ônibus ou motorista de A, Então a API responde 422 (ou 404) sem gravar nada. Quando edita ou corrige, com o id, uma viagem de A, Então recebe 404, e nada muda em A nem no histórico das duas. As listas de sugestão de B não mostram ônibus nem motorista de A.

**Estados e seed**
- **CA-14** (estados) Dado o painel de nova viagem:
  - com as listas de ônibus e motorista carregando, Então elas mostram "Carregando…" e "Salvar" fica desabilitado;
  - com erro nas listas, Então aparece "Não foi possível carregar as sugestões." com "Tentar de novo";
  - com a gravação falhando ou sem conexão, Então o painel continua aberto com o que foi preenchido e mostra "Não foi possível salvar. Nada foi alterado. Tente de novo.".

  _(teste de componente)_
- **CA-15** (seed) Dado a viagem do CA-2 criada com D = 06/10/2026, Quando o backend reinicia com o mesmo D, Então ela continua lá. Quando sobe com D = 07/10/2026, Então ela e o histórico dela não existem mais, e a reaplicação não falha.

## Dados de teste
| Registro | Situação na massa | CAs |
|---|---|---|
| Linha 402 (Atlas Log, 25 min) e a 037 de D+1 (402 volta 18:05–18:30, van 1016, Paulo Barbosa) | Programada, regular da 018c | CA-1, CA-2, CA-6, CA-7 |
| Anderson Rodrigues e van 1018 | folguista e reserva, livres em D+1 às 17:50 | CA-1, CA-2, CA-6 |
| Rogério Campos | exame toxicológico vencido (011b) | CA-1, CA-6 |
| 1009 | na oficina (024) | CA-1 |
| 1011 | licença de fretamento vencida (011a) | RN-3 |
| 004 de D (102, Pedra Alta, chegada 06:04, 14 min) | Concluída, acima da tolerância | CA-8, CA-9 |
| 007 de D (trechos 1009 e 1007) | Concluída | CA-9 |
| Viagem de D−7 da Ferrovale (ex.: a 006 de D−7, linha 302) | Concluída; medição CT-2023-011 "Aprovada" | CA-10 |
| 010 de D; 015 e 053 depois da 018b | Em andamento; Não realizada; Cancelada | CA-11 |
| Usuários do `R__usuarios_ficticios.sql`; empresas A e B e motorista com acesso | criados no teste | CA-12, CA-13 |

O dev confere no seed se Paulo Barbosa e a van 1016 estão na 037 de D+1, e se Anderson Rodrigues e a 1018 estão livres às 17:50. Se não estiverem, escolhe outro par com a mesma situação e anota em "Notas do dev".

## Fora do escopo
- "Trajeto livre" (origem e destino sem linha): exige linha opcional na viagem (migração e regras de medição).
- "Repetir" (todo dia útil até uma data), "Duplicar" e ações em lote.
- Prévia e envio da mensagem de WhatsApp ao motorista e ao cliente (B7 "Avisar motorista e cliente"), e "Enviar alterações" da Escala (015b).
- Checar idade máxima e ar-condicionado exigidos pelo contrato na sugestão (HANDOFF §6, regra 5): fica com a 015b, que trata a sugestão de substituto, e depois vale aqui.
- Jornada do motorista acima do limite semanal.
- Corrigir trechos, passageiros por ponto, status (Em andamento e Concluída) e o motivo da não realizada.
- Lançar no passado uma viagem que aconteceu e não foi registrada.
- Recalcular glosa e medição (026b).

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) A viagem nova pode ser só de hoje em diante (RN-1), ou é preciso lançar uma viagem de ontem que aconteceu e ninguém registrou? — quem responde: Isabela. **Recomendação:** só de hoje em diante nesta demanda. O lançamento no passado precisa de dados reais e de motivo, e fica para uma demanda própria se o diretor pedir.
- [ ] **P-2** (bloqueante? não) Na virada do dia, as viagens criadas à mão no ambiente local somem com o reinício da demonstração (RN-16). Pode ser assim? — quem responde: Isabela. **Recomendação:** sim, porque é o mesmo comportamento do "Reiniciar demo" e evita viagens com nº repetido.
- [ ] **P-3** (bloqueante? não, para a conversa com o diretor) Quando um cliente pede uma viagem extra, como chega o pedido (e-mail, WhatsApp, telefone) e com quanto tempo de antecedência? A viagem extra tem número próprio na sua planilha? — quem responde: diretor do cliente-piloto.

## Notas do analista
- **Tamanho estimado:** M (cerca de 3 dias). Se apertar, cortar nesta ordem, cada corte virando item de `docs/polimento.md` ou demanda própria:
  1. o selo "Nova" (RN-5);
  2. "Desfazer" da criação (CA-3);
  3. a troca de data na edição (RN-7): a data fica fixa, e para mudar o dia cancela-se e cria-se outra.
- **Disponibilidade sem ciclo entre módulos.** A regra de indisponibilidade de veículo (`VeiculosIndisponiveis`) está no módulo `escala`, que depende de `viagens`. Se `viagens` usar essa interface, os módulos formam um ciclo. O dev resolve (por exemplo, levando a interface para um módulo que os dois usam, ou validando pela escala) e registra no `docs/decisoes.md`. A regra precisa ser a mesma da 015a, para a viagem nova não nascer em conflito.
- **Ligação com a 015b.** Se a 015b ("Trocar" e "Aplicar sugestão" na Escala) entrar antes, as listas de sugestão desta demanda reaproveitam a regra e os textos dela. Se esta entrar antes, a 015b reaproveita os daqui.
- **Divergência de fonte:** o B8 diz "todos os campos editáveis" na marcada. Esta demanda deixa tipo, cliente e contrato fixos (RN-6), porque trocar o contrato muda a medição de outro cliente. Para isso, cancela-se e cria-se outra viagem.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V43** (`viagem`): `versao` (edição ao mesmo tempo, RN-14) e `criada_por` (quem criou à mão; nula na massa). A "Nova" (RN-5) e a limpeza do seed (RN-16) usam `criada_por`.
- **viagens (API pública):** `EdicaoDeViagens` com `criar`, `editar` e `corrigir`, e a interface `DisponibilidadeParaViagens` (sugeridos, outros e indisponíveis com o motivo), que o módulo `escala` implementa. Assim a regra de disponibilidade é a da 015a/015b (mesma leitura do dia, mesmos documentos, oficina e ausências), sem ciclo: `escala` continua dependendo de `viagens`, nunca o contrário (como `MedicoesDasViagens`).
- **Caminho de gravação (ADR-030):** `GravacaoDeViagens.alterar` ganha os campos da edição (data, nº, linha, turno, sentido, saída e chegada previstas, passageiros previstos, observação), sobe a `versao` a cada gravação, converte a chegada que passa da meia-noite para o dia seguinte e não grava entrada quando nada mudou (devolve se mudou). A criação insere com o próximo nº do dia (trava por empresa e dia) e registra "criacao" no histórico.
- **API:** `GET /api/viagens/opcoes-da-nova` (contratos, turnos e linhas com a duração), `GET /api/viagens/sugestoes`, `POST /api/viagens`, `POST /api/viagens/{id}/editar` e `/corrigir`; 422 com `campo` no `ProblemDetail`; 403 para administrativo, manutenção, motorista e cliente.
- **Seed:** `scripts/gerar_seed_viagens.py` passa a apagar, antes de reaplicar a massa, as viagens com `criada_por` da IML, o histórico, os trechos, as alterações da escala e as falhas de medição delas, e solta a ocorrência que apontava para elas.
- **Front:** painel lateral "Nova viagem" / "Editar a viagem NNN" / "Corrigir a viagem NNN" (padrão do painel do ônibus), botão grafite "Nova viagem", "Editar"/"Corrigir" no "⋯" e no painel, selos "Nova", "Ônibus a definir" e "Motorista a definir", aviso com "Ver viagem" e "Desfazer", frases novas no histórico.
- **Riscos:** concorrência no nº (resolvida com trava transacional por empresa e dia); textos de documento vencido com gênero ("vencido"/"vencida") por regra simples sobre o nome do tipo.
## Notas do dev
Branch: `demanda/018d-viagens-criar-editar-e-corrigir`. Migração **V43** (`versao` e `criada_por` na viagem).

**Como testar (perfil local, seed do dia):**
1. Entre como `julio.ramos@exemplo.com.br`, abra Viagens › Marcadas e clique em "Nova viagem". Escolha amanhã, Atlas Log, linha 402, ADM, volta, saída 17:50 e 12 passageiros: a chegada mostra 18:15; em Motorista, Paulo Barbosa e Rogério Campos aparecem esmaecidos com o motivo e Anderson Rodrigues em "Sugeridos"; em Ônibus, 1016 e 1009 esmaecidos.
2. Salve com a 1018 e o Anderson: aviso "Viagem 053 de dd/mm/aaaa criada." com "Ver viagem" e "Desfazer"; a viagem tem "Extra" e "Nova". "Desfazer" a exclui como "Criada por engano".
3. No "⋯" da 037 de amanhã, "Editar": troque o motorista. Salvar sem mudar nada mostra "Nada mudou na viagem 037.".
4. Como `diretor.lessa@`, "Corrigir" na 004 de hoje: chegada real 05:58 e o motivo. A 004 passa a "No horário" (8 min), e Hoje e o Início ficam com 1 atrasada.
5. Na 007 de hoje, "Corrigir" mostra ônibus e km só leitura, com a nota dos trechos. Numa concluída da Ferrovale de 29/09, o aviso de medição pede "Estou ciente".

**Decisões:**
- **Disponibilidade sem ciclo:** a regra está no módulo `escala` (que já depende de `viagens`), exposta pela interface `viagens.DisponibilidadeParaViagens` e implementada por `escala.internal.DisponibilidadeNaEscala`, com a mesma leitura do dia da 015a/015b (`LeituraDoDia`). Registrado como ampliação da ADR-030. Os textos são os desta demanda ("já está na volta das 18:05", "exame toxicológico vencido", "de férias"), não os da 015b ("Ocupado: viagem 037 (...)"), porque os CAs pedem estes.
- **Gênero do documento vencido** ("vencido"/"vencida"): o nome do tipo é configurável e não tem gênero gravado. [HIPÓTESE] Regra simples: feminino quando a primeira palavra é "CNH" ou termina em "a", "ção", "são" ou "dade". Com mais de um vencido: "documentos vencidos: CNH e exame toxicológico".
- **Ônibus com menos lugares** fica num terceiro grupo, "Com menos lugares", que pode ser escolhido com o aviso da RN-4. Os desativados não aparecem na lista, mas a API recusa com "O ônibus X está desativado — escolha outro.".
- **Edição:** a checagem de disponibilidade roda quando o ônibus ou o motorista muda, ou quando a data, a saída ou a chegada mudam. Mudar só a observação de uma viagem cujo ônibus entrou na oficina não é bloqueado (a Escala já mostra esse conflito). A chegada só é recalculada pela duração da linha quando a saída ou a linha mudam, para não alterar a chegada da massa sem querer.
- **Atraso (RN-9):** recalculado só quando a chegada ou a saída real mudam, e só com a chegada prevista gravada. Assim corrigir só a observação de uma viagem de setembro não mexe no atraso nem na medição.
- **Número na troca de data (RN-7):** o nº continua se estiver livre no dia novo; senão, o próximo livre. A trava por empresa e dia (`pg_advisory_xact_lock`) evita nº repetido com duas criações ao mesmo tempo.
- **Seed (RN-16, P-2 seguida):** as viagens com `criada_por` somem na virada do dia com o histórico, os trechos, as alterações da escala (`escala_alteracao`) e as falhas de medição delas; a ocorrência que apontava para uma delas fica sem viagem. Tudo só na IML e só no perfil local (o seed só existe lá). Reiniciar no mesmo D não reaplica o seed.
- **P-1** seguida: só de hoje em diante. **P-3** não afeta o código.
- **Regra da 015c:** editar o veículo ou o motorista de uma viagem de hoje publica `VeiculoOuMotoristaAlterado`; a escala registra a troca em `escala_alteracao` na mesma transação e ela entra em "Enviar alterações". Tirar ("a definir") não entra, porque a alteração exige o novo; a correção da concluída também não.
- O aviso de rodapé ganhou uma segunda ação (`outraAcao`) para "Ver viagem" e "Desfazer".

**Massa conferida:** a 037 de D+1 é a 402 volta 18:05–18:30 com a van 1016 e Paulo Barbosa; Anderson Rodrigues (folguista, sem ausência) e a 1018 (reserva) não têm viagem em D+1. A conferência com o banco fica no teste `CriarEditarCorrigirComOSeedTest` (o Docker estava fora do ar nesta máquina; roda no CI).

**Débitos técnicos:**
- A sugestão não confere idade máxima nem ar-condicionado do contrato (fora do escopo; fica com a 015b).
- A viagem do dia anterior que atravessa a meia-noite não ocupa o ônibus nem o motorista no dia seguinte (mesma limitação da 015a).
- O teste de ponta a ponta cria e desfaz uma extra de amanhã; a excluída deixa o nº ocupado até a virada do dia, como qualquer exclusão.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
