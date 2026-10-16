---
id: 045
titulo: Ver os sinais de fadiga dos motoristas (cochilo, celular, bocejo, freada e descanso curto) com o vídeo e o trajeto do que houve
status: concluida
prioridade: MVP
depende_de: [018a, 018c, 025]
telas: ["Operação · Fadiga (nova): lista de eventos em /fadiga e detalhe em /fadiga/:id", "Protótipo da Isabela (15/10/2026): lista de eventos; detalhe com vídeo da cabine, mapa, gráfico de velocidade e câmera frontal sincronizados"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-15
---

# 045 — Ver os sinais de fadiga dos motoristas com o vídeo e o trajeto do que houve

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje o dono só sabe que um motorista cochilou ou freou de repente quando alguém reclama: o cliente, um passageiro, o próprio motorista ou o seguro depois de um acidente. A jornada e o descanso do motorista estão na lista do que a empresa precisa controlar: Lei 13.103/2015 (`docs/contexto.md`, Motoristas). O design já previa um alerta de "intervalo curto entre jornadas" (PROMPT-DESIGN §11).

O mercado resolve isso com dois equipamentos no ônibus:
- **câmera de cabine com detecção de fadiga**, que vê olhos fechados, celular na mão e bocejos;
- **telemetria**, que registra velocidade, posição e acelerômetro, e dela sai a freada brusca.

Esses equipamentos mandam o evento com um trecho de vídeo. O Movia não tem nenhum deles integrado (rastreador e GPS estavam em "Futuro", HANDOFF §7). A Isabela pediu, em 15/10/2026:
- uma lista com cada problema;
- ao abrir, ver o que houve;
- no cochilo e no celular, o vídeo da cabine;
- na freada, o mapa, o gráfico de velocidade e os vídeos das câmeras.

**Decisão da Isabela (15/10/2026):** primeira versão com eventos e vídeos de exemplo na massa, e uma API pronta para receber os eventos de um fornecedor de câmera e telemetria depois.

**Levantamento do descanso.** O Movia já sabe uma coisa sem equipamento nenhum: os horários das viagens. Daí sai o **descanso curto**. A lei pede 11 horas de descanso dentro de 24 horas (CTB 67-C §3º; CLT 235-C §3º). No fretamento, a "dupla pegada" faz o intervalo longo do meio do dia contar como descanso. Por isso, a conta "chegada de ontem até a saída de hoje" marcaria quase todos os motoristas.

## Objetivo
O tráfego e o diretor abrem "Fadiga", veem a lista dos eventos do período e, ao abrir um, entendem em segundos o que aconteceu: a frase, o vídeo, o mapa e a velocidade no mesmo instante. Depois registram a tratativa com o motorista.

## Histórias
- Como tráfego, quero ver na hora quem cochilou ao volante, para ligar para o motorista e trocar a volta dele.
- Como diretor, quero ver o vídeo e a velocidade de uma freada brusca, para saber se foi imprudência ou manobra correta.
- Como diretor, quero registrar o que foi feito com o motorista, para ter o histórico se o problema se repetir.
- Como fornecedor de câmera e telemetria, quero mandar os eventos e os vídeos por uma API, sem ninguém digitar nada.

## Regras de negócio

**Eventos (RN-1 a RN-4)**
- **RN-1 Tipos.** Cada tipo tem uma fonte e uma gravidade padrão, usada quando o fornecedor não manda a gravidade:

  | Tipo | Fonte | Gravidade padrão |
  |---|---|---|
  | Cochilo ao volante | câmera da cabine | grave |
  | Uso do celular | câmera da cabine | média |
  | Bocejos repetidos | câmera da cabine | leve |
  | Freada brusca | telemetria | grave a partir de 0,60 g; média a partir de 0,40 g; leve abaixo disso |
  | Descanso curto | calculado pela escala (RN-4) | média |

  [HIPÓTESE nos cortes de 0,40 g e 0,60 g]
- **RN-2 Dados do evento.** Cada evento traz:
  - quando aconteceu, o ônibus e o local (texto, latitude e longitude);
  - a velocidade e a duração;
  - na freada, a velocidade final e a desaceleração em g;
  - a **série da telemetria**: velocidade e posição a cada meio segundo, num trecho de 20 segundos em volta do evento;
  - os **vídeos** (câmera da cabine e, na freada, a câmera frontal) do mesmo trecho.

  O motorista e a viagem não vêm do equipamento. O Movia descobre os dois pela viagem do ônibus naquele horário: em andamento ou concluída, da saída prevista à chegada prevista. Sem viagem nesse horário, o evento fica "sem viagem" e sem motorista.
- **RN-3 Situação.** Os eventos começam como **Novo**. Daí podem ir para:
  - **Em análise**: sem texto;
  - **Tratado**: com a tratativa, obrigatória, como em "Conversei com o motorista; folga amanhã.";
  - **Falso alarme**: com o motivo, obrigatório.

  Tratado e falso alarme podem voltar para Em análise, com motivo. Toda mudança vai para o histórico, com autor, data, situação antes e depois e o texto (regras.md, "Nada se apaga em silêncio"). Mudam a situação o administrador, o diretor e o tráfego. O administrativo só vê.
- **RN-4 Descanso curto.** É calculado na leitura, nunca gravado. Para cada viagem do dia, o Movia olha as 24 horas antes da saída e acha o maior tempo sem viagem que termina nelas, contando também o que termina na própria saída. O pior valor do dia, quando é menor que **11:00**, vira um evento "Descanso curto" do motorista naquele dia.
  - Contam as viagens programadas, em andamento e concluídas, pelos horários previstos. Viagens sobrepostas contam uma vez.
  - A busca vai até 7 dias antes.
  - O detalhe mostra as viagens das últimas 24 horas e o intervalo que definiu o valor.
  - O descanso curto não tem tratativa. Ele se resolve trocando o motorista na Escala, e o detalhe leva para lá.
  - O mínimo de 11:00 fica gravado por empresa (`fadiga_limite`), com o padrão da lei. A tela para mudá-lo é da 045b.

  _(fonte: CTB 67-C §3º; [HIPÓTESE] sem o fracionamento 8 + 3)_

**Tela (RN-5 a RN-9)**
- **RN-5 Acesso.** Item "Fadiga" no grupo Operação, logo abaixo de "Escala do dia". Perfis: administrador, diretor, administrativo e tráfego (os da Escala, 015a RN-8). Para os demais, o item não aparece, `/fadiga` mostra "Acesso não autorizado" e a API responde 403.
- **RN-6 Lista.** Subtítulo "Operação · Fadiga", título "Sinais de cansaço e direção arriscada".
  - **Período:** Hoje, 7 dias ou 30 dias, padrão Hoje, no endereço (`?periodo=7`).
  - **Contadores:** um cartão por tipo, com a quantidade e a fonte. Clicar filtra pelo tipo, e o filtro vai para o endereço (`&tipo=freada`).
  - **Tabela:** do mais recente para o mais antigo, com as colunas Evento (tipo e local), Gravidade, Motorista, Ônibus · viagem, Quando ("Hoje, 04:31", "Ontem, 22:52", "13/10, 21:58"), Evidência (Cabine, Frontal, Mapa, Velocidade, Escala) e Situação.
  - Clicar na linha abre o detalhe.
  - **Rodapé:** "Cochilo, celular e bocejo vêm da câmera da cabine. Freada brusca vem da telemetria do ônibus. Descanso curto é calculado pela escala."
- **RN-7 Detalhe.** O detalhe tem:
  - cabeçalho com tipo, motorista, gravidade e situação;
  - fatos: quando, ônibus, viagem, local e velocidade;
  - **"O que houve"**: a frase do evento (RN-8);
  - **evidência**, conforme o tipo:
    - cochilo, celular e bocejo: vídeo da cabine e gráfico de velocidade com a faixa do evento;
    - freada: mapa com o trajeto e o ponto da freada, gráfico de velocidade, câmera frontal e câmera da cabine;
    - descanso curto: as viagens das últimas 24 horas numa régua de horas, com o intervalo destacado.
  - **uma só linha do tempo**, com Reproduzir e Pausar e a faixa do evento marcada: ela move juntos os vídeos, o ponto no mapa e a agulha do gráfico. O detalhe abre 3 segundos antes do evento.
  - **lateral**: situação com os botões da RN-3, campo da tratativa e histórico.
- **RN-8 Frase "O que houve".** Os modelos são:
  - cochilo: "A câmera da cabine detectou os olhos fechados por 2,4 segundos a 61 km/h.";
  - celular: "A câmera da cabine identificou o celular na mão do motorista por 6,0 segundos a 44 km/h.";
  - bocejo: "A câmera da cabine registrou bocejos repetidos em 4,0 segundos a 64 km/h.";
  - freada: "O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,71 g).";
  - descanso: "Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00."

  Nos eventos de câmera e telemetria, entram mais duas frases quando forem verdade:
  - "É o 2º alerta dele nesta viagem.";
  - "Paulo Barbosa descansou só 9:50 nas 24 horas antes desta viagem (mínimo 11:00)."
- **RN-9 Vídeo de exemplo.** O vídeo da massa é de exemplo e é desenhado na tela: estrada, cabine, olhos e celular, sincronizados com a série. Ele leva o selo "Vídeo de exemplo". O vídeo do fornecedor toca no player do navegador, na mesma linha do tempo. O arquivo só sai pela API, da empresa da sessão.

**API de integração (RN-10 a RN-12)**
- **RN-10 Acesso por chave.** O fornecedor chama `POST /api/integracao/fadiga/eventos` com `Authorization: Bearer <chave>`. A chave é por empresa e o banco guarda só o hash SHA-256 dela. A empresa vem da chave, nunca do corpo. Chave ausente, desconhecida ou inativa recebe 401. Nesta fase, a equipe Movia cria a chave direto no banco (ADR-036).
- **RN-11 Evento.** O corpo leva:
  - `referencia` (o id do evento no fornecedor), `tipo` e `gravidade` (opcional);
  - `ocorridoEm` e `prefixo` do ônibus;
  - `local`, `latitude` e `longitude`;
  - `velocidadeKmh`, `duracaoMs`, `velocidadeFinalKmh` e `desaceleracaoG`;
  - `inicioDoTrecho` e `serie`, uma lista de `{t, v, lat, lon}`.

  A mesma referência devolve o evento já gravado e não duplica (resposta 200; o evento novo responde 201). Tipo inválido ou ônibus desconhecido recebe 422 com o campo.
- **RN-12 Vídeo.** O vídeo vai em `PUT /api/integracao/fadiga/eventos/{referencia}/videos/{camera}`, com `camera` cabine ou frontal. O conteúdo é `video/mp4` ou `video/webm`, até 50 MB, guardado no armazenamento de arquivos da empresa (ADR-024). Mandar de novo troca o vídeo atual, e o anterior continua guardado.

**Isolamento e auditoria**
- **RN-13** As tabelas `fadiga_evento`, `fadiga_video`, `fadiga_integracao` e `fadiga_limite` têm `empresa_id` e RLS. A busca da chave usa uma função privilegiada que devolve só o id da empresa. A mudança de situação vai para o histórico (RN-3). O recebimento do fornecedor fica registrado no próprio evento, com `recebido_em`.

## Critérios de aceite
Massa local, D = 06/10/2026 (terça), relógio às 06:40. Paulo Barbosa cobriu ontem (D−1) a volta 046 da linha 101 B, das 22:05 às 23:20.
- **CA-1** (lista) Dado o diretor da Irmãos Lessa, Quando abre Fadiga em 7 dias, Então:
  - os 8 eventos aparecem do mais recente para o mais antigo;
  - o primeiro é o descanso curto de Paulo hoje, pela saída da volta 037 (18:05), seguido da freada leve de Robson Bittencourt (Hoje, 04:31);
  - aparecem o cochilo e os bocejos de Reginaldo Tavares e a freada grave de Paulo Barbosa (Ontem, 22:52, 1001 · 046);
  - os contadores batem com a lista: cochilo 2, celular 1, bocejo 1, freada 3, descanso 1.
- **CA-2** (freada) Quando abre a freada de Paulo, Então:
  - a frase é "O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,70 g)."; antes da 046 de ontem ele descansou 12:55, então a frase do descanso (RN-8) não entra;
  - aparecem mapa, gráfico, câmera frontal e câmera da cabine com o selo "Vídeo de exemplo";
  - mover a linha do tempo move o ponto do mapa e a agulha do gráfico.
- **CA-3** (cochilo) Quando abre o cochilo de Reginaldo, Então:
  - aparecem o vídeo da cabine e o gráfico, sem mapa nem câmera frontal;
  - a frase traz "olhos fechados por 2,4 segundos" e "É o 2º alerta dele nesta viagem.".
- **CA-4** (tratativa) Dado o tráfego, Quando marca o cochilo como Tratado sem texto, Então o campo pede "Escreva o que foi feito com o motorista.". Com texto, a situação muda e o histórico mostra a mudança com o autor. Dado o administrativo, Então os botões não aparecem e a API responde 403.
- **CA-5** (descanso) O descanso curto de Paulo hoje mostra a frase da RN-8 e as viagens de ontem e de hoje, sem botões de tratativa e com o link "Abrir a escala do dia".
- **CA-6** (integração) Dado uma chave válida da Irmãos Lessa, Quando o fornecedor manda uma freada do ônibus 1001 às 22:52 de D−1, Então:
  - o evento é criado com a viagem 046 e Paulo Barbosa;
  - mandar de novo a mesma referência não duplica;
  - um vídeo mp4 enviado aparece no detalhe e é servido pela API.

  Chave inválida recebe 401. Prefixo de outra empresa recebe 422 ("Ônibus não encontrado.").
- **CA-7** (permissão) A manutenção não vê o item, recebe "Acesso não autorizado" em `/fadiga` e 403 em `/api/fadiga/**`.
- **CA-8** (isolamento) Um usuário da empresa B não vê nenhum evento da Irmãos Lessa. A chave da A não grava evento na B. Teste no banco.
- **CA-9** (cálculo) Testes de unidade cobrem:
  - viagem que passa da meia-noite;
  - viagens sobrepostas;
  - dupla pegada em dia (Fernando Martins: 13:15);
  - canceladas e não realizadas fora da conta;
  - motorista sem viagem anterior.

## Dados de teste
`scripts/gerar_seed_fadiga.py` gera `R__fadiga_ficticia.sql`. A viagem de cada evento é achada pela data e pelo nº:

| Evento | Motorista | Quando | Viagem (ônibus) | Situação |
|---|---|---|---|---|
| Freada leve | Robson Bittencourt | D, 04:31 | 001 de D (1014) | novo |
| Freada grave | Paulo Barbosa | D−1, 22:52 | 046 de D−1, cobertura (1001) | novo |
| Cochilo grave | Reginaldo Tavares | D−1, 22:41 | 047 de D−1 (1002) | novo |
| Bocejo leve | Reginaldo Tavares | D−1, 22:36 | 047 de D−1 (1002) | novo |
| Celular médio | Leandro Fernandes | D−1, 12:58 | 019 de D−1 (1014) | em análise |
| Freada média | Sabrina Silva | D, 00:12 | 050 de D−1, que passa da meia-noite (1005) | tratado |
| Cochilo grave | Caio Barros | D−3, 21:58 | 044 de D−3 (1013) | tratado |

Os vídeos são de exemplo: os de câmera têm a cabine, e as freadas também a frontal. O histórico dos que não estão como novos é do Júlio Ramos (tráfego).

O total de viagens da massa não muda: só o motorista da 046 de D−1.

## Fora do escopo
- Integração com um fornecedor específico: a API é genérica (RN-10 a RN-12).
- Tela para criar chaves de integração: a equipe Movia cria no banco.
- Aviso na escala e na sugestão de substituto, alerta no Início e nos Alertas, e tela para mudar os limites em Configurações: **045b**.
- Tirar o motorista da escala a partir do evento (a 044 faz isso a partir do alerta).
- Excesso de velocidade, curva brusca e aceleração brusca: novos tipos quando houver fornecedor.
- Ao vivo: o evento chega quando o fornecedor manda.

## Perguntas em aberto
- [ ] (bloqueante? não) Qual fornecedor de câmera e telemetria? Quem responde: diretor do cliente-piloto. **Decisão provisória:** API genérica.
- [ ] (bloqueante? não) A convenção coletiva muda as 11 horas de descanso? Quem responde: diretor do cliente-piloto. **Decisão provisória:** 11:00, gravado por empresa.
- [ ] (bloqueante? não) Vídeos da cabine são dado pessoal sensível (imagem do motorista, LGPD). Por quanto tempo guardar e quem pode ver? **Decisão provisória:** os mesmos perfis da Escala, guardados sem apagar, como os documentos (ADR-024). Revisar com o jurídico antes de usar com vídeo real.

## Notas do analista
- Uma primeira versão desta demanda media só jornada e descanso pelas viagens. A Isabela trocou o desenho por uma central de eventos com evidência. O descanso continua, como um dos tipos.
- Entra no PDF de apresentação, na página 8: "O Movia mostra o que aconteceu na cabine quando o motorista cochila ou freia de repente". A captura é o detalhe da freada.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- Migração `V62__fadiga.sql` com as tabelas:
  - `fadiga_evento`, com a série em `jsonb`;
  - `fadiga_video`, em que cada envio é uma linha e vale a mais recente;
  - `fadiga_integracao`, com o hash da chave;
  - `fadiga_limite`;
  - a função `movia.empresa_da_integracao_fadiga(hash)`.

  O número da migração pula a 59 a 61, que estão em branches abertas.
- Módulo `fadiga`:
  - `CalculoDaFadiga`, puro;
  - `ServicoDeEventos`, que faz lista, detalhe e situação;
  - `RecebimentoDoFornecedor`;
  - `FadigaController`;
  - `IntegracaoFadigaController`, numa cadeia de segurança própria, sem sessão nem CSRF, com o filtro da chave.
- Frontend `fadiga/`:
  - lista;
  - detalhe com o `RelogioDoTrecho` (a linha do tempo), o mapa em Leaflet (ADR-028), o gráfico em SVG, o vídeo desenhado em canvas no exemplo e o `<video>` no real.

## Notas do dev
Branch: `demanda/045-controle-de-fadiga`.

- **Como testar manualmente:** suba o ambiente local e entre como `diretor.lessa@exemplo.com.br`. Abra Operação → Fadiga e escolha 7 dias. Abra a freada do Paulo e arraste a linha do tempo: o ônibus anda no mapa, a agulha do gráfico acompanha e as câmeras mudam.
- **Fornecedor de teste:** crie uma chave no banco, como dono, no contexto da empresa:

  ```sql
  insert into movia.fadiga_integracao (id, empresa_id, nome, chave_hash)
  values (gen_random_uuid(), '<empresa>', 'Fornecedor', encode(sha256('<chave>'), 'hex'));
  ```

  Depois chame `POST /api/integracao/fadiga/eventos` com `Authorization: Bearer <chave>`.
- **Decisões:**
  - a lista e o detalhe leem o banco por SQL do próprio módulo: veículo, motorista, viagem, linha e turno vêm em joins, porque não há API pública de leitura da frota;
  - o descanso usa `ViagensDaEmpresa.doPeriodo`;
  - o mapa reaproveita o fundo e a atribuição do OpenStreetMap do Mapa (ADR-028).
- **Testes:**
  - `CalculoDoDescansoTest`: 9 testes de unidade;
  - `FadigaComOSeedTest`: 7 testes integrados com a massa e um MinIO real;
  - `CatalogoRlsTest`: as quatro tabelas novas;
  - `fadiga.spec.ts`: 10 specs, incluindo a reprodução pela linha do tempo;
  - `e2e/fadiga.spec.ts`: 2 testes ponta a ponta.
- **Débitos:**
  - tela das chaves de integração e dos limites (045b);
  - `Range` no vídeo do fornecedor: hoje ele vai inteiro, o que basta até 50 MB;
  - a série tem tamanho livre: o fornecedor manda até onde o JSON da requisição deixa.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Verificação local antes do merge (16/10/2026):
- backend: `mvnw verify` com 892 testes verdes;
- frontend: lint, 1.100 testes e build;
- ponta a ponta: os 2 testes da Fadiga passaram. Na repetição, sobraram 9 falhas em outras telas (menu sem Configurações, documentos vencidos pela data real, sugestão da escala e tempo esgotado da API). As mesmas 9 falham na `main` sem a 045.
