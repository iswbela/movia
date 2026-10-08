---
id: 011a
titulo: Ver e renovar os documentos do ônibus, com anexo, e saber quando ele está parado por documento
status: em_revisao
prioridade: MVP
depende_de: [003, 005, 006]
telas: ["Cadastros-Onibus.dc.html (ficha: barra de abas e aba Documentos)", "Cadastros-Onibus.dc.html (modal Anexar documento renovado)", "Cadastros-Onibus.dc.html (lista: chip Parado (documento), contador e filtro Situação)", "Alertas.dc.html (faixas de severidade, cores e modal Anexar documento renovado)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 011a — Ver e renovar os documentos do ônibus, com anexo, e saber quando ele está parado por documento

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Um ônibus com documento vencido não pode rodar: se roda, a empresa leva multa; se fica parado sem aviso, a viagem não sai. Hoje os vencimentos ficam na cabeça do diretor ou num caderno [HIPÓTESE, PROMPT-DESIGN A9]. "Vencimentos e alertas" é uma das três hipóteses de MVP (docs/contexto.md) e um dos itens do núcleo (HANDOFF §7).

A linha "011 Documentos com validade (veículo e motorista) + anexo" do HANDOFF §12 estava estimada em P, mas o escopo real é bem maior: armazenamento de arquivos, configuração por empresa, situação derivada, dado sensível, ônibus e motorista, aba na ficha e passo no cadastro. Ela foi dividida em três demandas encadeadas:
- **011a (esta):** a base. Modelo do documento, configuração por empresa (tipos e faixas de severidade), armazenamento dos arquivos, aba Documentos na ficha do ônibus, "Informar" e "Anexar renovado", abrir o arquivo e a situação derivada **"Parado (documento)"** na ficha e na lista. Seed dos documentos dos 18 veículos;
- **011b:** os documentos do motorista, com o laudo do exame toxicológico protegido, e o estado derivado **"Pode dirigir" / "Não pode dirigir"** (rótulo decidido em 08/10/2026, 011b P-1);
- **011c:** RENAVAM e chassi (máscara, "Mostrar" e registro de leitura) e o **passo Documentos** nos painéis Novo / Editar do ônibus e do motorista.

**O que as demandas anteriores deixaram para cá:**
- **006:** a aba Documentos, o passo Documentos do painel e a situação "Parado (documento)" (006, "Notas do analista"). O quadro de situação da ficha diz hoje, em tom neutro, que a situação do dia "vai aparecer aqui quando documentos e manutenção estiverem no sistema" (006, RN-8; P-5 em aberto). Com esta demanda, o quadro passa a dizer a verdade sobre os documentos;
- **006, P-4:** RENAVAM e chassi entram com Documentos. Ficam na 011c;
- **ADR-020:** o registro de leitura de dado sensível já existe (`LeiturasSensiveis`, 013a) e é reaproveitado aqui para abrir arquivos protegidos.

**Tela de referência.** No projeto do sistema do editor de design (ADR-011), `Cadastros-Onibus.dc.html` tem:
- a ficha com a barra de abas (Resumo, Documentos, Manutenção, Problemas, Viagens, Custos) e o selo de quantidade na aba Documentos;
- a aba Documentos: tabela Documento · Validade · Situação · Arquivo, com o botão "Anexar renovado" em cada linha e a nota "Anexar o documento renovado atualiza a validade e encerra o alerta. Documento vencido tira o ônibus da escala.";
- o modal "Anexar documento renovado": área "Arraste o PDF ou a foto aqui, ou escolha um arquivo", campo "Nova validade", aviso "A nova validade precisa ser depois de hoje (06/10/2026).";
- a situação "Parado (documento)" (■, fundo `#fdecea`, texto `#b3261a`), o contador "parado por documento" e a opção do filtro Situação.

A tela `Alertas.dc.html` define as faixas de severidade e as cores (vencido `#e23a2b`, crítico `#e0702a` "até 15 dias", atenção `#d9a300` "até 30 dias") e o modal "Configurar avisos" com as faixas configuráveis. A tela de Alertas em si é das demandas 016 e 017.

## Objetivo
Todos os perfis da gestão abrem a ficha de um ônibus, veem cada documento com a validade, a situação e o arquivo, e sabem na hora se o ônibus está parado por documento vencido, na ficha e na lista. O admin da empresa informa a validade de um documento que faltava ou anexa o documento renovado, e isso fica no histórico do ônibus.

## Histórias
- Como diretor, quero ver na ficha do ônibus quais documentos estão vencidos ou perto de vencer, para não ser pego de surpresa por uma multa ou por um ônibus parado.
- Como tráfego, quero ver na lista da frota qual ônibus está parado por documento, para não colocá-lo na escala.
- Como admin da empresa, quero anexar o documento renovado com a nova validade, para o ônibus voltar a rodar e o arquivo ficar guardado no sistema.
- Como manutenção, quero abrir o arquivo do documento do ônibus, para conferir sem procurar a pasta de papel.
- Como diretor, quero que o sistema use as regras da minha empresa (quais documentos contam e com quanta antecedência avisar), e não regras fixas de outra empresa.

## Regras de negócio

**Modelo e configuração**
- **RN-1** **Documento:** pertence a um **dono** (tipo e id), tem um **tipo de documento**, uma **validade** (data) e, opcionalmente, **um arquivo**. Guarda quem o registrou e quando. Para cada dono e tipo existe **no máximo um documento atual**; os anteriores ficam como **substituídos** (RN-27). Não há campo "número" nesta fase: a ficha do design não mostra número de documento. _(fonte: HANDOFF §5 "Documento (dono, tipo, validade, arquivo)"; design, aba Documentos; sem número: [HIPÓTESE], corte de escopo)_
- **RN-2** **Dono:** veículo, motorista, empresa ou contrato. O modelo aceita os quatro, mas:
  - **veículo:** tela, regras e seed nesta demanda;
  - **motorista:** 011b;
  - **empresa** (certidões, alvará) e **contrato** (contrato assinado): só o modelo aceita o tipo de dono. Não há tipos no catálogo, tela, rota nem seed.

  O id do dono é uma referência por id, sem associação entre módulos (PROMPT-DEV §5). _(fonte: HANDOFF §5; diretriz da sessão principal, 08/10/2026)_
- **RN-3** **Tipos de documento são configuração por empresa**, nunca código fixo. Cada tipo tem:

  | Atributo | Uso |
  |---|---|
  | nome | o que aparece na tela (até 60 caracteres, único por empresa e dono) |
  | dono | veículo, motorista, empresa ou contrato |
  | obrigatório | se vencido, deixa o dono indisponível (RN-10) |
  | abertura registrada | abrir o arquivo grava uma leitura de dado sensível (RN-26) |
  | ordem | ordem das linhas na aba |
  | ativo | tipo inativo não aparece e não conta para a situação; os documentos dele continuam no banco |

  Nenhuma regra do código depende do nome de um tipo. _(fonte: docs/regras.md "piloto, não molde"; PROMPT-DEV §7, item 3; diretriz da sessão principal)_
- **RN-4** **Catálogo padrão**, criado para **todas as empresas existentes** pela migração (é configuração, não dado fictício):

  | Ordem | Nome | Dono | Obrigatório | Abertura registrada |
  |---|---|---|---|---|
  | 1 | CRLV | veículo | sim | sim (o arquivo mostra RENAVAM e chassi completos) |
  | 2 | Seguro APP/RC | veículo | sim | não |
  | 3 | Licença de fretamento | veículo | sim | não |
  | 4 | Aferição do cronotacógrafo | veículo | sim | não |
  | 1 | CNH | motorista | sim | sim |
  | 2 | Curso de transporte coletivo | motorista | sim | sim |
  | 3 | Exame toxicológico | motorista | sim | sim |

  Os tipos de motorista já entram no catálogo, mas só são usados a partir da 011b. Para uma empresa criada depois, a equipe Movia cria o catálogo pelo procedimento do README (o dev decide se por função no banco ou por script). _(fonte: tipos: HANDOFF §2 [HIPÓTESE], massa `documentos`, design `DOCK`; todos obrigatórios e nomes: decisão provisória de 08/10/2026 (P-1), a confirmar com o diretor; abertura registrada do CRLV e dos documentos do motorista: decisão de 08/10/2026 (P-3))_
- **RN-5** **Faixas de severidade por empresa:** "crítico" até **15 dias** e "atenção" até **30 dias**, por padrão. O banco garante `0 ≤ crítico < atenção ≤ 365`. A migração cria as faixas padrão para todas as empresas existentes. _(fonte: HANDOFF §6, regra 1 "as faixas são configuráveis por empresa"; design Alertas, modal "Configurar avisos"; limites: [HIPÓTESE])_
- **RN-6** **Sem tela de configuração nesta demanda.** Tipos e faixas mudam direto no banco, pela equipe Movia, pelo procedimento do README. Essas mudanças não passam pela aplicação e não vão para o histórico. A tela de configuração é demanda futura. _(fonte: diretriz da sessão principal "a tela de configuração pode ficar para depois")_
- **RN-7** Tipos de documento, faixas, documentos e os dados dos arquivos são **tabelas de negócio**: `empresa_id`, RLS forçado, política por `empresa_atual()`, índice começando por `empresa_id`, e entram no teste de catálogo e no teste A/B (001). _(fonte: docs/regras.md "Multiempresa sempre"; ADR-015)_

**Situação de cada documento**
- **RN-8** O documento **vale até o fim do dia da validade**, no fuso `America/Sao_Paulo`. "Dias para vencer" = validade − hoje. A situação de cada linha:

  | Situação | Quando | Texto | Ícone e cor |
  |---|---|---|---|
  | **vencido** | hoje depois da validade | "vencido há 1 dia", "vencido há 6 dias" | × vermelho (fundo `#fdecea`, texto `#b3261a`) |
  | **crítico** | de 0 até a faixa crítica (15) | "vence hoje", "vence amanhã", "vence em 9 dias" | ! laranja (fundo `#fff0e3`, texto `#a3470a`) |
  | **atenção** | acima da crítica até a faixa de atenção (30) | "vence em 22 dias" | ! amarelo (o amarelo da faixa "Atenção" de Alertas) |
  | **em dia** | acima da faixa de atenção | "em dia" | ✓ verde (fundo `#eaf6ef`, texto `#1b6b33`) |
  | **sem data** | tipo ativo sem documento atual | "sem data — completar" | ○ cinza (fundo `#f0f1f3`, texto `#4b4a48`) |

  Os textos e as cores de "vencido" são os mesmos em todas as telas que vierem depois (HANDOFF §8, "o mesmo texto e a mesma cor para documento vencido"). _(fonte: design, `DST` da ficha; cores das faixas: design Alertas; separar crítico e atenção na ficha, que no design usa uma faixa só de 30 dias: decisão do analista, para a ficha bater com Alertas; "vence hoje" e "vence amanhã": [HIPÓTESE])_
- **RN-9** A situação é **calculada na leitura**, a partir da validade, das faixas da empresa e da data de hoje. Ela **nunca é gravada**: muda sozinha à meia-noite, sem tarefa agendada e sem entrada no histórico. _(fonte: PROMPT-DEV §5 "status derivados são calculados"; HANDOFF §5)_

**Situação do ônibus**
- **RN-10** O ônibus fica **"Parado (documento)"** quando algum documento de **tipo obrigatório e ativo** está **vencido**. Além disso:
  - documento **sem data** não deixa o ônibus parado: vira aviso no quadro (RN-11);
  - documento de tipo **não obrigatório** vencido aparece como vencido na aba, mas não deixa o ônibus parado;
  - ônibus **desativado** fica "Desativado", com ou sem documento vencido;
  - a situação **nunca é editada**: a API não tem campo para ela, e um campo "situação" no corpo da edição da 006 é ignorado.

  _(fonte: HANDOFF §5 "parado_documento: documento obrigatório vencido"; design, `enrich()`; sem data não para: design, passo Documentos "o ônibus entra com o aviso 'sem data'", e decisão de 08/10/2026 (P-2))_
- **RN-11** **Quadro de situação da ficha** (substitui o texto "na frota" da 006, RN-8, e responde à P-5 da 006):

  | Caso | Chip no alto | Quadro |
  |---|---|---|
  | **Parado** | "■ Parado (documento)" (vermelho) | tom vermelho: "Parado por documento vencido: licença de fretamento (venceu em 30/09/2026). Não pode entrar na escala." Com mais de um: "…: licença de fretamento (venceu em 30/09/2026) e CRLV (venceu em 01/10/2026). Não pode entrar na escala.", do mais antigo para o mais novo |
  | **Na frota, com obrigatório sem data** | "● Na frota" | tom de aviso (laranja): "Na frota. Falta informar a validade de: CRLV e seguro APP/RC." |
  | **Na frota, obrigatórios em dia** (inclusive crítico e atenção) | "● Na frota" | tom neutro: "Na frota, com os documentos obrigatórios em dia. Viagem e oficina vão aparecer aqui quando a escala e a manutenção estiverem no sistema." |
  | **Desativado** | "– Desativado" | o texto da 006, sem mudança |

  "Pronto para rodar", "Em viagem" e "Na oficina" **não aparecem**: dependem da escala (015) e da manutenção, que não existem. Os textos evitam concordância de gênero ("venceu em"), porque o nome do tipo é configurável. _(fonte: design, `stText` "Parado — licença de fretamento vencida há 6 dias. Não pode entrar na escala."; HANDOFF §3 "rico, mas verdadeiro"; textos: [HIPÓTESE])_
- **RN-12** **Lista de ônibus** (mudanças sobre a 005 e a 006):
  - **coluna Situação:** o ônibus parado mostra "■ Parado (documento)" e, abaixo, em vermelho, a nota "licença de fretamento venceu em 30/09" (com mais de um, o mais antigo e "e mais 1"). Os demais da frota continuam "● Na frota";
  - **ordenação** por Situação: Parado (documento) → Na frota → Desativado;
  - **contador novo** "1 parado por documento" / "2 parados por documento", logo depois de "N na frota": vermelho quando há algum, cinza com "0 parados por documento" quando não há. Clicar aplica o filtro Situação = Parado (documento) e o chip fica com contorno; clicar de novo, ou em "na frota", tira o filtro. Conta depois da busca e dos outros filtros, como os demais (005, RN-7);
  - **filtro Situação:** "Na frota" · "Parado (documento)" · "Desativados". "Na frota" são **todos os ativos, inclusive os parados**, porque o parado continua na frota; "Parado (documento)" sozinho mostra só os parados. Sem esse filtro, a lista mostra os ativos, como na 006 (RN-2). O contador "N na frota" não muda.

  _(fonte: design, `counters`, `OPTS.sit`, `SORD` e a nota da linha; "Na frota" inclui os parados: decisão do analista, para o contador "18 na frota" da 005 continuar valendo)_

**Aba Documentos**
- **RN-13** **Abas:** a ficha do ônibus ganha a barra de abas do design, só com **"Resumo"** e **"Documentos"** (a 006, RN-9, previa a barra quando houvesse a segunda aba). "Resumo" tem tudo o que a 006 entregou, inclusive o "Histórico de alterações". A aba "Documentos" tem um **selo** com a quantidade de documentos que não estão "em dia" (vencido, crítico, atenção e sem data): vermelho se algum está vencido, laranja nos demais casos, sem selo quando é zero. Cada aba tem **endereço próprio** (ex.: `/cadastros/onibus/<id>?aba=documentos`), para links diretos das demandas 016, 017 e 019. _(fonte: design, `TABS` e `tabs`; endereço próprio: [HIPÓTESE])_
- **RN-14** **Tabela da aba**, com as colunas do design: **Documento · Validade · Situação · Arquivo** e a ação da linha (RN-18).
  - uma linha por tipo **ativo** de dono veículo, na ordem do catálogo;
  - Validade em `dd/mm/aaaa`, ou "sem data";
  - Situação com o chip da RN-8;
  - tipo não obrigatório com "(opcional)" depois do nome.

  Abaixo da tabela, a nota: "Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o ônibus da escala." (sem a parte "encerra o alerta", porque os alertas ainda não existem). _(fonte: design, aba Documentos; "(opcional)": [HIPÓTESE])_
- **RN-15** **Coluna Arquivo:**

  | Caso | O que aparece |
  |---|---|
  | Sem arquivo | ícone de documento e "nenhum arquivo", em cinza |
  | Arquivo de tipo comum | ícone e o **nome do arquivo** (cortado com reticências se for longo), como link que abre o arquivo numa aba nova |
  | Arquivo de tipo com abertura registrada (RN-4) | ícone de cadeado, "Arquivo protegido" e o botão **"Abrir"**, com a dica "A abertura fica registrada." O nome do arquivo **não aparece** |

  Se a abertura falhar, aparece na linha "Não foi possível abrir o arquivo agora. Tente de novo.". _(fonte: design, coluna Arquivo; arquivo protegido: decisão de 08/10/2026 (P-3), ver RN-26)_
- **RN-16** **Estados da aba:**

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | linhas-esqueleto na tabela |
  | **Erro ou sem conexão** | "Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.", com "Tentar de novo", sem derrubar o resto da ficha |
  | **Empresa sem nenhum tipo ativo para veículo** | "Nenhum tipo de documento configurado para ônibus nesta empresa." |

  O selo da aba e o quadro de situação usam a mesma resposta da ficha, então não ficam inconsistentes entre si. _(fonte: PROMPT-DESIGN §12, estados obrigatórios; textos: [HIPÓTESE])_
- **RN-17** **Ônibus desativado:** a aba continua visível para quem vê a ficha, com os arquivos abríveis, mas **sem** "Informar" nem "Anexar renovado". A API recusa com 409 "Ônibus desativado não pode ser editado. Reative antes." (o texto da 006, RN-27). _(fonte: 006, RN-27; ADR-010)_

**Informar e anexar renovado**
- **RN-18** **Ação de cada linha**, só para quem pode alterar (RN-28) e só com o ônibus na frota:
  - **"Anexar renovado"**, quando há documento atual: botão grafite se a situação não é "em dia", e claro (fundo cinza) se é "em dia", como no design;
  - **"Informar"**, quando a linha está "sem data".

  _(fonte: design, `btnBg`; "Informar": [HIPÓTESE], porque "renovado" não faz sentido para o primeiro registro)_
- **RN-19** **Modal** (CDK, foco preso, Esc fecha como "Cancelar"):

  | Parte | "Anexar renovado" | "Informar" |
  |---|---|---|
  | Título | "Anexar documento renovado" | "Informar documento" |
  | Subtítulo | "Licença de fretamento do 1011 · validade atual 30/09/2026." | "CRLV do 1019 · ainda sem validade." |
  | Arquivo | área tracejada "Arraste o PDF ou a foto aqui, ou escolha um arquivo" ("escolha um arquivo" é um botão acessível pelo teclado). Escolhido o arquivo, a área fica verde com "✓ <nome do arquivo>" e o link "Trocar arquivo" | igual |
  | Campo | "Nova validade" (`dd/mm/aaaa`) | "Validade" (`dd/mm/aaaa`) |
  | Botões | "Cancelar" e "Salvar e atualizar validade", desabilitado até a validade ser aceita (RN-20) | "Cancelar" e "Salvar" |

  _(fonte: design, modal `anexar` e Alertas, modal "Anexar documento renovado"; modal "Informar": [HIPÓTESE])_
- **RN-20** **Validade:**

  | Caso | Regra | Mensagem (sob o campo) |
  |---|---|---|
  | Data inexistente ou formato errado | — | "Informe uma data válida (dd/mm/aaaa)" |
  | Renovação | depois de hoje | "A nova validade precisa ser depois de hoje (06/10/2026)." |
  | Renovação | depois da validade atual | "A nova validade precisa ser depois da validade atual (01/04/2027)." |
  | Renovação e Informar | no máximo hoje + 10 anos | "A validade pode ser no máximo 06/10/2036." |
  | Informar | a partir de 01/01/2000; pode ser no passado, para registrar a verdade | — |
  | Informar com data já passada | aceita, com o aviso abaixo do campo | "Essa validade já passou: o 1019 vai ficar parado por documento." (só se o tipo for obrigatório) |

  _(fonte: design, `okV` e o aviso "depois de hoje"; demais limites e textos: [HIPÓTESE])_
- **RN-21** **Arquivo:**
  - **opcional**, na renovação e no Informar: há casos em que o documento renovado ainda não foi digitalizado. A linha mostra "nenhum arquivo" até alguém anexar;
  - **um arquivo** por documento;
  - tipos aceitos: **PDF, JPG e PNG**, conferidos pelo **conteúdo** do arquivo, e não só pela extensão;
  - tamanho máximo: **10 MB**;
  - o nome original é guardado para mostrar na tela (até 120 caracteres, sem caminho nem caracteres de controle).

  | Caso | Mensagem (na área do arquivo) |
  |---|---|
  | Tipo não aceito | "Envie um PDF ou uma foto (JPG ou PNG)." |
  | Acima de 10 MB | "O arquivo passa de 10 MB. Envie um arquivo menor." |

  A tela confere antes de enviar, e a API confere de novo. _(fonte: design "Arraste o PDF ou a foto"; PROMPT-DESIGN A6 "upload por foto do celular"; tipos e tamanho: decisão de 08/10/2026 (P-4); arquivo opcional: design, botão do modal habilitado só pela data)_
- **RN-22** **Ao salvar:**
  - **renovação:** o documento novo vira o **atual**, e o anterior fica **substituído**, com a validade e o arquivo dele guardados (RN-27);
  - **Informar:** cria o primeiro documento daquele tipo para o ônibus;
  - a validade e o arquivo são gravados **juntos**: se o envio do arquivo falhar, nada muda.

  | Situação | O que acontece |
  |---|---|
  | Enquanto espera | o botão mostra "Salvando…", e um segundo clique não gera outra requisição |
  | Sucesso | o modal fecha, a linha, o selo, o chip e o quadro são atualizados, e aparece "Validade de licença de fretamento atualizada para 30/09/2027." |
  | Sucesso, e o ônibus deixou de estar parado | "Validade de licença de fretamento atualizada para 30/09/2027. O 1011 não está mais parado por documento." |
  | Sucesso, e o ônibus passou a estar parado (Informar com data passada) | "Validade de CRLV informada. O 1019 está parado por documento." |
  | Falha, sem conexão ou armazenamento indisponível | o modal continua aberto com o que foi preenchido e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo." |

  O nome do tipo vai em minúsculas no meio da frase, menos siglas (CRLV, APP/RC). Os avisos somem em 10 segundos ou no "×", sem "Desfazer". _(fonte: design, `md.ok` e o aviso "volta a ficar pronto para rodar"; textos ajustados, porque "pronto para rodar" ainda não é verdade e o tipo é configurável: [HIPÓTESE])_
- **RN-23** **A API valida tudo de novo:** 422 em `ProblemDetail` pt-BR, com as mesmas mensagens da tela; 404 para ônibus ou documento de outra empresa ou inexistente; 409 para ônibus desativado (RN-17). Nenhuma mensagem de erro repete o conteúdo do arquivo. _(fonte: 006, RN-21)_
- **RN-24** **Renovação simultânea:** se outra pessoa renovou ou informou o mesmo documento depois que o modal foi aberto, salvar é recusado com 409 e a mensagem "Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.". Nada é gravado. _(fonte: 006, RN-23, aplicada ao documento)_

**Arquivos**
- **RN-25** **Armazenamento** em object storage compatível com S3 (MinIO no ambiente local, já no `compose.yaml`):
  - o bucket é **privado**: nenhum arquivo é acessível sem passar pela aplicação;
  - a chave de cada arquivo começa pelo **id da empresa** e usa um **id aleatório**, sem o nome do arquivo, prefixo, placa ou qualquer dado pessoal;
  - a chave **nunca vem da requisição**: a aplicação a gera e a guarda junto do documento, na tabela com RLS;
  - **abrir um arquivo** passa pela API, que confere a empresa da sessão (RLS) e a permissão do perfil sobre o dono (RN-28) **antes** de entregar o conteúdo. Se o dev usar link temporário do storage, ele só é gerado depois dessa conferência e expira em até 60 segundos;
  - a resposta usa o tipo conferido no envio, `X-Content-Type-Options: nosniff` e `Cache-Control: no-store`, e abre no navegador (`inline`);
  - endereço, bucket e credenciais vêm de variáveis de ambiente, sem segredo no código.

  _(fonte: PROMPT-DEV §4 "Arquivos", §6 e §7, item 6; diretriz da sessão principal "isolamento por empresa no caminho e na consulta"; 60 segundos: [HIPÓTESE])_
- **RN-26** **Abertura registrada:** abrir o arquivo de um tipo com "abertura registrada" (RN-4; nesta demanda, o CRLV) usa o registro de leitura da ADR-020:
  - dentro da transação, carrega o documento (404 se não existir na empresa), chama `LeiturasSensiveis.registrar` com o documento e o campo "arquivo", e só então entrega o conteúdo;
  - **falha fechada:** se o registro falhar, o arquivo não sai;
  - cada abertura é uma leitura nova;
  - as leituras **não aparecem** no "Histórico de alterações" da ficha (013b, P-2): ficam para a futura tela de "Acessos".

  Abrir arquivo de tipo comum não grava leitura. _(fonte: ADR-020; 013a, RN-9 e RN-27; diretriz da sessão principal)_
- **RN-27** **Nada se apaga em silêncio:**
  - não existe "excluir documento" nem "remover arquivo";
  - o documento substituído por renovação continua no banco, com a validade e o arquivo dele, e o arquivo continua no storage;
  - um arquivo enviado cujo salvamento falhou não fica ligado a nenhum documento e nunca aparece na tela. A limpeza desses arquivos soltos no storage pode ficar como débito técnico, registrado nas notas do dev.

  Ver os documentos substituídos numa tela fica para uma demanda futura. _(fonte: ADR-010; docs/regras.md "Nada se apaga em silêncio"; diretriz da sessão principal; tela futura: decisão de 08/10/2026 (P-5))_

**Permissões**
- **RN-28** O que cada perfil da sessão pode fazer com os documentos do ônibus:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver a aba, a situação e o chip "Parado (documento)" | sim | sim | sim | sim | sim |
  | Abrir os arquivos (o CRLV com a abertura registrada) | sim | sim | sim | sim | sim |
  | Informar e anexar renovado | sim | não | não | não | não |

  - `motorista` e `cliente` não têm acesso (005, RN-5): 403 em `ProblemDetail` pt-BR em todas as rotas de documento, inclusive abrir arquivo.
  - O que o perfil não pode fazer **não aparece**.
  - Como na 006 (RN-24), a regra olha só o perfil `administrador` da sessão; o admin do sistema (007) a herda sem mudança.

  _(fonte: 006, resposta da Isabela à P-2; PROMPT-DESIGN §3, manutenção vê a frota; diretriz da sessão principal)_

**Auditoria**
- **RN-29** O documento é **entidade auditável** (003), e as entradas dele aparecem no **"Histórico de alterações" do ônibus**, junto com as do cadastro, da mais recente para a mais antiga e na mesma paginação de 10 por vez (006, RN-12). As leituras não aparecem (RN-26). Textos, sem concordância de gênero:

  | Operação | Texto |
  |---|---|
  | Informar | "CRLV — validade informada: 10/03/2027" |
  | Renovação | "Licença de fretamento — renovação: validade 30/09/2026 → 30/09/2027" |
  | Arquivo anexado (na mesma entrada) | "Licença de fretamento — arquivo anexado" |

  O autor vem da sessão. O nome do arquivo de um tipo com abertura registrada é **campo sensível** no histórico (003, RN-8): a entrada diz só que o arquivo foi anexado. Como o dev liga as entradas do documento ao histórico do ônibus fica a critério dele (por exemplo, gravando também o id do dono), desde que a rota de histórico da 006 as devolva e as autorize pelo ônibus. _(fonte: HANDOFF §6, regra 13; 003, RN-2, RN-7 e RN-8; design, `addHist` "<label> renovado: validade X → Y"; textos sem gênero: [HIPÓTESE])_

**Regras para as próximas demandas**
- **RN-30** O módulo expõe, na API pública, a **situação documental** de um dono **numa data**: se está indisponível, por quais documentos e desde quando. Ela é entregue e testada na 011b (RN-11 e CA-17 de lá), já para veículo e motorista; aqui, a ficha e a lista calculam a situação de hoje. A data importa porque a Escala (015) e as Viagens (018) olham o dia da viagem, e um documento em dia hoje pode vencer antes de uma viagem marcada. A 015 aplica a indisponibilidade (HANDOFF §6, regras 2 e 3), a 017 gera as pendências de vencimento, e o "Anexar renovado" da tela de Alertas (016/017) reaproveita o modal desta demanda. Documento de ônibus desativado não gera alerta (013b, RN-25, aplicada ao ônibus). _(fonte: HANDOFF §6, regras 2 e 3; PROMPT-DEV §5, exemplo de evento "um documento vence")_

**Dados de teste**
- **RN-31** **Seed local** dos documentos dos 18 veículos da Irmãos Lessa, gerado por script a partir da massa, sem arquivo. Detalhes em "Dados de teste". _(fonte: diretriz da sessão principal; 005 e 013a, seed por script)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (fuso `America/Sao_Paulo`, o relógio da demo), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML), com os 18 veículos (005) e os 72 documentos desta demanda (RN-31). "A admin" é `marcela.bastos@exemplo.com.br` (006, RN-32), com o autor "Marcela Bastos" no histórico.

**Configuração**
- **CA-1** (catálogo padrão) Dado o banco migrado, Quando se consultam os tipos e as faixas da IML e da Expresso Vale Sereno, Então cada uma tem os 7 tipos da RN-4, com a ordem, o dono, "obrigatório" e "abertura registrada" da tabela, e as faixas crítico 15 e atenção 30. Dado faixas com crítico 30 e atenção 15, inseridas direto no banco, Então o banco recusa.
- **CA-2** (configuração por empresa, sem código fixo) Dado a empresa B, criada no teste, com faixas crítico 7 e atenção 20, **sem** o tipo "Aferição do cronotacógrafo" (inativo) e com um tipo "Vistoria do cliente" **não obrigatório**, e um ônibus de B com o seguro vencendo em 10 dias e a "Vistoria do cliente" vencida, Quando um usuário de B abre a aba Documentos, Então:
  - o seguro mostra "vence em 10 dias" com o amarelo de atenção (na IML, 10 dias seria crítico, laranja);
  - não há linha de aferição;
  - "Vistoria do cliente (opcional)" mostra "vencido há N dias", mas o ônibus continua "● Na frota", sem quadro vermelho.
- **CA-3** (catálogo do RLS) Dado o banco migrado, Quando o teste de catálogo da 001 roda, Então as tabelas novas (tipos, faixas, documentos e dados de arquivo) passam: RLS habilitado e forçado, política por `empresa_atual()` e índice começando por `empresa_id`.

**Aba Documentos**
- **CA-4** (layout) Dado a ficha do 1011 aberta em 1440×900, Quando ela é comparada lado a lado com a ficha do design, Então a barra de abas (só Resumo e Documentos), o selo, a tabela Documento · Validade · Situação · Arquivo, os chips de situação, os botões da linha, a nota abaixo da tabela, o modal "Anexar documento renovado", o chip "Parado (documento)" e o quadro vermelho seguem o design, com Poppins. _(verificação manual com checklist)_
- **CA-5** (conteúdo) Dado o seed, Quando o diretor `diretor.lessa@exemplo.com.br` abre a aba Documentos, Então vê:

  | Ônibus | Linha | Validade | Situação | Selo da aba |
  |---|---|---|---|---|
  | 1003 | Seguro APP/RC | 15/10/2026 | "! vence em 9 dias", laranja | "1", laranja |
  | 1006 | Aferição do cronotacógrafo | 28/10/2026 | "! vence em 22 dias", amarelo | "1", laranja |
  | 1011 | Licença de fretamento | 30/09/2026 | "× vencido há 6 dias", vermelho | "1", vermelho |
  | 1009 | as quatro linhas: CRLV 01/04/2027, Seguro APP/RC 15/05/2027, Licença de fretamento 15/07/2027, Aferição do cronotacógrafo 28/08/2028 | | "✓ em dia" nas quatro | sem selo |

  As linhas vêm na ordem CRLV, Seguro APP/RC, Licença de fretamento, Aferição do cronotacógrafo, e a coluna Arquivo mostra "nenhum arquivo" em todas.
- **CA-6** (endereço da aba) Dado o endereço da aba Documentos do 1011, Quando o diretor o abre direto numa aba nova do navegador, Então a ficha abre já na aba Documentos. Quando clica em "Resumo", Então o endereço muda e o histórico da 006 aparece.
- **CA-7** (sem data) Dado um ônibus cadastrado pela tela da 006 depois do seed, sem nenhum documento (ex.: o 1019 da 006, CA-9), Quando a ficha abre, Então:
  - a aba mostra as quatro linhas com "sem data" e "○ sem data — completar", e o selo "4" laranja;
  - o chip é "● Na frota", e o quadro diz "Na frota. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo." em tom de aviso.
- **CA-8** (carregando e erro) Dado uma resposta lenta, Quando a aba abre, Então aparecem as linhas-esqueleto. Dado que só a consulta dos documentos falha, Então a aba mostra o erro da RN-16 com "Tentar de novo", e o Resumo continua funcionando. Dado uma empresa sem tipos ativos de veículo, Então aparece "Nenhum tipo de documento configurado para ônibus nesta empresa.". _(teste de componente)_

**Situação do ônibus**
- **CA-9** (parado na ficha) Dado o 1011, Quando a ficha abre, Então o chip é "■ Parado (documento)", e o quadro, em tom vermelho, diz "Parado por documento vencido: licença de fretamento (venceu em 30/09/2026). Não pode entrar na escala.". Dado o 1009, Então o chip é "● Na frota", e o quadro diz "Na frota, com os documentos obrigatórios em dia. Viagem e oficina vão aparecer aqui quando a escala e a manutenção estiverem no sistema.". Nenhuma ficha mostra "Pronto para rodar", "Em viagem" nem "Na oficina".
- **CA-10** (calculado pelo relógio) Dado o seguro do 1003 com validade 15/10/2026:
  - Quando o relógio marca 15/10/2026, 23:59, Então a linha mostra "vence hoje" (crítico), e o 1003 está "Na frota";
  - Quando o relógio marca 16/10/2026, 00:00, Então a linha mostra "vencido há 1 dia", o 1003 está "Parado (documento)" na ficha e na lista, e o contador mostra "2 parados por documento".

  Nos dois casos, nada foi gravado: o histórico do 1003 não ganhou entrada, e nenhuma tarefa agendada rodou. Dado uma chamada à API de edição da 006 com o campo "situacao" no corpo, Então a situação não muda.
- **CA-11** (lista) Dado a lista sem filtros, Quando ela abre, Então:
  - os contadores mostram "18 na frota", "1 parado por documento" (em vermelho), "11 ônibus", "4 micros" e "3 vans";
  - a linha do 1011 mostra "■ Parado (documento)" com a nota "licença de fretamento venceu em 30/09", em vermelho, e as outras 17 mostram "● Na frota".

  Quando o usuário clica em "1 parado por documento", Então só o 1011 aparece, o contador fica com contorno, e o chip ativo mostra "Situação: Parado (documento) ×". Quando abre o filtro Situação, Então vê "Na frota 18", "Parado (documento) 1" e "Desativados 0". Quando ordena por Situação crescente, Então o 1011 vem primeiro.
- **CA-12** (desativado) Dado o 1011 desativado como "Sucata", Quando a lista abre sem filtros, Então os contadores mostram "17 na frota" e "0 parados por documento". Com o filtro "Desativados", o 1011 mostra "– Desativado". Na ficha, o quadro é o da 006, a aba Documentos continua com a licença vencida, e não há "Anexar renovado". Uma chamada direta à API de renovação do 1011 recebe 409 "Ônibus desativado não pode ser editado. Reative antes.".

**Informar e anexar renovado**
- **CA-13** (renovar com arquivo e sair de parado) Dado a admin na aba Documentos do 1011, Quando clica em "Anexar renovado" na linha da licença, Então o modal mostra "Anexar documento renovado" e "Licença de fretamento do 1011 · validade atual 30/09/2026.". Quando escolhe `licenca-1011.pdf` (PDF de 300 KB), informa 30/09/2027 e clica em "Salvar e atualizar validade", Então:
  - aparece "Validade de licença de fretamento atualizada para 30/09/2027. O 1011 não está mais parado por documento.";
  - a linha mostra 30/09/2027, "✓ em dia" e o link `licenca-1011.pdf`, e o selo da aba some;
  - o chip passa a "● Na frota", e o quadro, ao texto de "em dia";
  - na lista, o contador passa a "0 parados por documento";
  - o histórico do 1011, na aba Resumo, tem no topo "Marcela Bastos · 06/10/2026, 06:40" com "Licença de fretamento — renovação: validade 30/09/2026 → 30/09/2027" e "Licença de fretamento — arquivo anexado";
  - no banco, o documento de 30/09/2026 continua guardado como substituído.
- **CA-14** (renovar sem arquivo) Dado a aba do 1003, Quando a admin renova o seguro para 15/10/2027 sem arquivo, Então aparece "Validade de seguro APP/RC atualizada para 15/10/2027.", a linha mostra "✓ em dia" e "nenhum arquivo", e o histórico ganha só "Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027".
- **CA-15** (informar) Dado o ônibus sem documentos do CA-7, Quando a admin clica em "Informar" na linha do CRLV, Então o modal mostra "Informar documento" e "CRLV do 1019 · ainda sem validade.". Quando escolhe a foto `crlv-1019.jpg` e informa 10/03/2027, Então, ao salvar:
  - a linha mostra 10/03/2027, "✓ em dia" e, na coluna Arquivo, "Arquivo protegido" com "Abrir", sem o nome do arquivo (o CRLV tem abertura registrada);
  - o selo passa a "3", e o quadro passa a listar só seguro APP/RC, licença de fretamento e aferição do cronotacógrafo;
  - o histórico ganha "CRLV — validade informada: 10/03/2027" e "CRLV — arquivo anexado", e a entrada gravada não contém `crlv-1019.jpg`.

  Quando a admin informa a licença de fretamento com 01/10/2026, Então o modal mostra "Essa validade já passou: o 1019 vai ficar parado por documento.", e, ao salvar, aparece "Validade de licença de fretamento informada. O 1019 está parado por documento." e o chip vira "■ Parado (documento)".
- **CA-16** (validade) Dado o modal de renovação do CRLV do 1009 (validade atual 01/04/2027), Quando a admin informa cada valor, Então vê a mensagem e o botão continua desabilitado:

  | Valor | Mensagem |
  |---|---|
  | 06/10/2026 | "A nova validade precisa ser depois de hoje (06/10/2026)." |
  | 01/03/2027 | "A nova validade precisa ser depois da validade atual (01/04/2027)." |
  | 07/10/2036 | "A validade pode ser no máximo 06/10/2036." |
  | 31/02/2027 | "Informe uma data válida (dd/mm/aaaa)" |

  Dado chamadas diretas à API com os mesmos valores, Então cada uma recebe 422 em `ProblemDetail` com a mesma mensagem, e nada muda.
- **CA-17** (arquivo) Dado o modal de renovação do seguro do 1009, Quando a admin escolhe `planilha.xlsx`, Então vê "Envie um PDF ou uma foto (JPG ou PNG)."; Quando escolhe um PDF de 11 MB, Então vê "O arquivo passa de 10 MB. Envie um arquivo menor.". Dado uma chamada direta à API com um arquivo de texto renomeado para `falso.pdf`, Então recebe 422 com "Envie um PDF ou uma foto (JPG ou PNG).". Em todos os casos, a validade não muda, e nenhum arquivo fica ligado a documento.
- **CA-18** (salvando e falha) Dado o modal preenchido corretamente, Quando a admin clica duas vezes em "Salvar e atualizar validade", Então só uma requisição é enviada, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, ou que o storage está fora do ar, Então o modal continua aberto com o arquivo e a data, aparece "Não foi possível salvar agora. Verifique sua conexão e tente de novo.", e a validade e o histórico não mudam.
- **CA-19** (renovação simultânea) Dado a admin e um segundo `administrador` da IML, criado no teste, com o modal de renovação do seguro do 1003 aberto, Quando o segundo salva primeiro e a admin salva depois, Então a admin recebe a mensagem da RN-24, o seguro fica com a validade do segundo usuário, e o histórico tem só a entrada dele.

**Abrir arquivo**
- **CA-20** (abrir arquivo comum) Dado o arquivo do CA-13, Quando `edson.pires@exemplo.com.br` (manutenção) clica em `licenca-1011.pdf`, Então o PDF abre numa aba nova. A resposta tem `Content-Type: application/pdf`, `X-Content-Type-Options: nosniff` e `Cache-Control: no-store`, e o histórico da empresa não ganha leitura.
- **CA-21** (abrir arquivo protegido) Dado o CRLV do CA-15, Quando o diretor clica em "Abrir", Então a foto abre numa aba nova, e o histórico da empresa (consulta da auditoria, 003) ganha uma leitura com Sr. Lessa como autor, o documento e o campo "arquivo", sem o nome nem o conteúdo. Quando clica de novo, Então ganha uma segunda leitura. Nenhuma das duas aparece no "Histórico de alterações" da ficha. Dado que a gravação da leitura falha, Então a rota responde erro, o arquivo não sai, e a linha mostra "Não foi possível abrir o arquivo agora. Tente de novo.". _(teste de integração com falha simulada, como no 013a CA-19)_
- **CA-22** (storage) Dado o arquivo do CA-13, Quando se inspeciona o storage, Então a chave começa pelo id da IML e não contém `licenca`, `1011`, a placa nem o nome original. Dado uma requisição anônima direto ao endereço do objeto no MinIO, Então ela é recusada. Dado uma chamada à API que tenta informar a chave do arquivo no corpo, Então a chave enviada é ignorada.

**Permissões**
- **CA-23** (só consulta) Dado cada um destes usuários: `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` e `edson.pires@exemplo.com.br`, Quando abre a aba Documentos do 1011, Então vê a tabela, o chip e o quadro, e não vê "Informar" nem "Anexar renovado". Pela API, informar e renovar recebem 403 em `ProblemDetail` pt-BR para os quatro, e nada muda. Dado `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Quando chamam a lista de documentos do 1011 e a abertura do arquivo do CA-13, Então recebem 403.

**Isolamento**
- **CA-24** (A/B) Dado as empresas A e B, criadas no teste, e um ônibus X de A com um documento e um arquivo, Quando um `administrador` de B chama, com o id de X ou do documento, as rotas de listar documentos, informar, renovar e abrir arquivo, Então todas respondem 404. O documento e o arquivo de X continuam iguais, e nem A nem B ganham entrada no histórico ou leitura. Quando a aplicação, no contexto de B, lê as tabelas novas por repositório e por query nativa sem filtro, Então só vê linhas de B.
- **CA-25** (mesmo nome de arquivo) Dado A e B, Quando cada uma anexa um arquivo chamado `crlv.pdf`, com conteúdos diferentes, Então cada empresa abre o seu, sem sobrescrever o da outra.

**Auditoria**
- **CA-26** (histórico do ônibus) Dado o 1003 com a renovação do CA-14 e mais 10 alterações de cadastro feitas depois pela admin, Quando a ficha abre, Então o "Histórico de alterações" mostra as 10 mais recentes, e "Ver mais antigas" traz a renovação do seguro na ordem certa. Dado a rota de histórico do 1003 chamada por `julio.ramos@exemplo.com.br`, Então ela devolve a entrada da renovação e nenhuma entrada de documento de outro ônibus (ex.: a renovação do 1011 no CA-13).

**Seed e registro de decisões**
- **CA-27** (seed) Dado o seed local aplicado, Quando se consultam os documentos da IML, Então:
  - são 72 documentos atuais, 4 por veículo, um de cada tipo de veículo do catálogo, com as validades da massa;
  - nenhum tem arquivo;
  - com o relógio de 06/10/2026, há 1 vencido (licença do 1011), 1 crítico (seguro do 1003), 2 em atenção (aferição do 1006 e CRLV do 1014) e 68 em dia, iguais ao campo `situacao` da massa.

  Quando o script de geração roda de novo, Então o arquivo do seed sai idêntico, e `docs/design/dados-ficticios.json` não muda.
- **CA-28** (ADR e README) Dado o fim da demanda, Quando se abrem `docs/decisoes.md` e o README, Então:
  - há uma ADR sobre os arquivos (storage, chave por empresa, bucket privado, tipos e tamanho aceitos, como o arquivo sai e o que acontece com os arquivos soltos);
  - há uma ADR sobre os documentos (tipos e faixas como configuração por empresa, situação calculada na leitura, "Parado (documento)");
  - o README explica como a equipe Movia muda tipos e faixas de uma empresa e cria o catálogo de uma empresa nova.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
- **Seed local dos documentos (RN-31):** um script novo (ex.: `scripts/gerar_seed_documentos.py`), no padrão de `scripts/gerar_seed_veiculos.py` (005), gera o seed SQL a partir dos itens de `documentos` da massa com `dono_tipo = "veiculo"` (`doc_0001` a `doc_0072`). O JSON **não muda**.

  | Campo | Origem |
  |---|---|
  | dono | o veículo do seed da 005 com o prefixo de `dono_id` |
  | tipo | pelo nome da massa: "CRLV (licenciamento 2026)" → CRLV; "Seguro APP/RC" → Seguro APP/RC; "Licença/vistoria de fretamento (órgão estadual — a confirmar)" → Licença de fretamento; "Aferição do cronotacógrafo" → Aferição do cronotacógrafo |
  | validade | `vencimento` |
  | arquivo | **nenhum** (os nomes de `arquivo` da massa não viram arquivo) |
  | `numero`, `dias_para_vencer`, `situacao` | não entram (a situação é calculada; `situacao` só serve para conferir o CA-27) |
  | id | estável, derivado do id da massa |

  Os documentos de empresa (`doc_0166` a `doc_0170`) e de contrato não entram (RN-2). Os de motorista entram na 011b.
- **Veículos por critério** (relógio em 06/10/2026):

  | Ônibus | Documentos | Usado em |
  |---|---|---|
  | **1011** | Licença de fretamento vencida em 30/09/2026 (`doc_0043`) | parado, renovação, desativado: CA-4, CA-5, CA-6, CA-9, CA-11 a CA-13, CA-20, CA-23 |
  | **1003** | Seguro APP/RC em 15/10/2026, crítico (`doc_0010`) | crítico, relógio, renovação sem arquivo, simultânea, histórico: CA-5, CA-10, CA-14, CA-19, CA-26 |
  | **1006** | Aferição do cronotacógrafo em 28/10/2026, atenção (`doc_0024`) | CA-5 |
  | **1014** | CRLV em 31/10/2026, atenção (`doc_0053`) | CA-27 |
  | **1009** | os quatro em dia (CRLV 01/04/2027, seguro 15/05/2027, licença 15/07/2027, aferição 28/08/2028) | em dia, validações: CA-5, CA-9, CA-16, CA-17 |
  | **ônibus sem documentos** | cadastrado pela 006 no próprio teste (ex.: 1019, Volare W9 Fly, placa RTA4C21) | sem data, Informar: CA-7, CA-15 |

- **Arquivos de teste**, gerados pelo próprio teste, sem dado real: `licenca-1011.pdf` (PDF válido, cerca de 300 KB), `crlv-1019.jpg` (JPG válido), `planilha.xlsx`, um PDF de 11 MB e `falso.pdf` (texto com extensão .pdf).
- **Usuários** do seed, todos na IML:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | administrador (admin da empresa) | "a admin": CA-12 a CA-19, CA-26 |
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | diretor | CA-5, CA-6, CA-21, CA-23 |
  | Patrícia Moura | administrativo | CA-23 |
  | Júlio Ramos | tráfego | CA-23, CA-26 |
  | Edson Pires | manutenção | CA-20, CA-23 |
  | Renata Duarte | cliente | CA-23 |

- **Criados pelo próprio teste:** o segundo `administrador` da IML (CA-19); o usuário de perfil motorista (CA-23); as empresas A e B, com usuários, ônibus, tipos e faixas (CA-2, CA-24, CA-25).
- **Expresso Vale Sereno:** catálogo padrão (CA-1).

## Fora do escopo
- **Documentos do motorista** e o estado "Pode dirigir" / "Não pode dirigir" (011b).
- **RENAVAM e chassi** e o **passo Documentos** do painel Novo / Editar, inclusive **corrigir** uma validade digitada errada e **substituir** um arquivo (011c). Até a 011c, uma renovação com a data errada é corrigida com outra renovação, e as duas ficam no histórico.
- **Tela de configuração** de tipos de documento e faixas (demanda futura; RN-6).
- **Alertas, pendências e o agendador de prazos**, inclusive "encerrar o alerta", "Adiar", "Em andamento", "quem recebe os avisos" e o modal "Configurar avisos" (016 e 017).
- **Coluna "Próximo vencimento"** e **filtro "Documentos"** na lista, a visão "Documentos vencendo" e os cartões "Próximo vencimento" e "Próxima preventiva" da ficha (demanda futura, de preferência junto da 017 ou da 019).
- **Ver os documentos substituídos** numa tela (P-5).
- **Excluir documento** ou **remover arquivo** (RN-27).
- **Número do documento** (apólice, protocolo).
- **Documentos da empresa** (certidões, alvará) e **do contrato**: só o modelo aceita o tipo de dono (RN-2).
- **Importar planilha** de ônibus e documentos (012).
- Ler a validade do arquivo automaticamente, compactar fotos, antivírus e miniaturas.
- Abas Manutenção, Problemas, Viagens e Custos; fotos do ônibus.
- "Desfazer" nos avisos.
- **Versão de celular** da aba e do modal.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) "Quais destes documentos, se vencerem, deixam o ônibus parado na garagem: CRLV, seguro APP/RC, licença de fretamento, aferição do cronotacógrafo? Falta algum que vocês controlam? E qual é o nome certo da licença de fretamento de vocês (de quem é a vistoria)?" — quem responde: diretor do cliente-piloto. **Proposta até a resposta:** os quatro obrigatórios, com os nomes da RN-4. Como é configuração (RN-3), a resposta muda o catálogo da IML no banco, sem mudar código. **Decisão (08/10/2026, delegada pela Isabela ao dev):** decisão provisória, a confirmar na conversa com o diretor: os quatro documentos são obrigatórios, com os nomes da RN-4. Se o diretor responder diferente, muda só o catálogo da IML no banco (RN-3 e RN-6).
- [x] **P-2** (bloqueante? não) Um documento obrigatório **sem validade informada** não deixa o ônibus parado: só aparece o aviso "Falta informar a validade de…" (RN-10 e RN-11), como no design ("o ônibus entra com o aviso 'sem data'"). De acordo? — quem responde: Isabela. **Proposta:** sim, seguir o design. Bloquear deixaria todo ônibus novo e todo ônibus importado (012) fora da escala até alguém digitar os quatro documentos. **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim, segue o design: documento sem data é aviso e não deixa o ônibus parado (RN-10 e RN-11).
- [x] **P-3** (bloqueante? não) A diretriz pedia abertura registrada só para o laudo do toxicológico. Propus também para o **CRLV** (o arquivo mostra RENAVAM e chassi completos, que a 011c mascara) e para **CNH e curso** (os arquivos mostram CPF e número da CNH, que a 013a mascara). Sem isso, abrir a foto do documento seria um jeito de ver o dado mascarado sem registro. É só um atributo do tipo (RN-4), então dá para mudar no banco. De acordo? — quem responde: Isabela. **Proposta:** sim, como está na RN-4. **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim, abertura registrada no CRLV, na CNH, no curso e no exame toxicológico, como está na RN-4.
- [x] **P-4** (bloqueante? não) Arquivos aceitos: **PDF, JPG e PNG, até 10 MB** (RN-21). Fotos do iPhone em formato HEIC normalmente são convertidas para JPG pelo navegador ao enviar, mas isso precisa ser conferido no aparelho. De acordo com os tipos e o limite? — quem responde: Isabela. **Proposta:** sim. **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim, PDF, JPG e PNG, até 10 MB (RN-21). A conversão de HEIC para JPG continua a conferir no aparelho.
- [x] **P-5** (bloqueante? não) Os documentos substituídos por renovação ficam guardados (com o arquivo) e aparecem só como entrada no histórico. Uma tela para ver e abrir os anteriores ("Ver anteriores") fica para uma demanda futura. De acordo? — quem responde: Isabela. **Proposta:** sim. **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim, os substituídos ficam guardados e a tela "Ver anteriores" fica para uma demanda futura (RN-27).
- [x] **P-6** (bloqueante? não) As validades do seed são as da massa, que foi montada para o dia 06/10/2026. Com o relógio real, a demo muda com o tempo: a partir de 16/10/2026, o 1003 também aparece parado (seguro vencido). Os testes usam relógio fixo e não são afetados. Precisa de um "relógio da demo" no ambiente local, ou basta saber disso? — quem responde: Isabela. **Proposta:** só registrar; se a demo com o diretor precisar, vira uma demanda pequena. **Decisão (08/10/2026, delegada pela Isabela ao dev):** só registrar, sem "relógio da demo" nesta demanda. Se a demo com o diretor precisar, vira uma demanda pequena.

## Notas do analista
- **Quebra da linha 011 e ordem:** 011a (esta) → 011b → 011c. A 011b e a 011c dependem desta (modelo, configuração, storage, modal). A 011c depende também da 011b, porque o passo Documentos do painel do motorista usa os tipos e o arquivo protegido da 011b.
- **Tamanho estimado:** M, 3 dias, no limite. É a demanda que cria o storage, a configuração e a situação derivada. Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. renovação simultânea (RN-24, CA-19);
  2. contador "parados por documento" e a opção do filtro Situação (parte da RN-12 e do CA-11). O chip e a nota na lista **não** são cortáveis, para a lista não contradizer a ficha;
  3. o aviso "Essa validade já passou" no Informar (parte da RN-20 e do CA-15);
  4. o endereço próprio da aba (parte da RN-13 e o CA-6).
- **Decisões tomadas (diretrizes da sessão principal, 08/10/2026, e do analista):**
  - escopo e quebra em 011a, 011b e 011c;
  - tipos e faixas como configuração por empresa, com catálogo padrão pela migração e sem tela por enquanto (RN-3 a RN-6);
  - situação calculada na leitura, nunca gravada (RN-9 e RN-10), com "sem data" como aviso (P-2);
  - a ficha usa as duas faixas (crítico e atenção) com as cores de Alertas, e não a faixa única de 30 dias do design da ficha, para as telas não divergirem (RN-8);
  - "Na frota" inclui os parados no filtro, para o contador "N na frota" da 005 continuar valendo (RN-12);
  - renovação cria um documento novo e guarda o anterior; não há excluir (RN-22 e RN-27);
  - arquivo opcional, PDF, JPG ou PNG, até 10 MB, conferido pelo conteúdo (RN-21, P-4);
  - storage privado, chave por empresa sem dado pessoal, arquivo só sai pela API depois da permissão (RN-25);
  - abertura registrada por atributo do tipo, ligada por padrão no CRLV e nos três documentos do motorista (RN-4, RN-26, P-3);
  - textos sem concordância de gênero ("venceu em", "— renovação:"), porque o nome do tipo é configurável;
  - sem número do documento nesta fase (RN-1).
- **Perguntas decididas em 08/10/2026** (a Isabela delegou a decisão ao dev): P-2 a P-6 seguem as propostas; a P-1 vale como decisão provisória, a confirmar na conversa com o diretor. Nenhuma muda regra ou critério: só as fontes passaram a citar a decisão.
- **Onde o código mora:** o PROMPT-DEV §5 põe "documentos do veículo" em `frota` e "documentos (CNH, toxicológico, curso)" em `motoristas`. Como o modelo, a configuração, o storage e a situação são os mesmos para os quatro tipos de dono, um módulo próprio (ex.: `documentos`) evita duplicar tudo. A escolha é do dev, desde que a verificação do Spring Modulith passe, as referências entre módulos sejam por id e a decisão fique na ADR do CA-28.
- **Testes de outras demandas que mudam:** 005 CA-3 (contadores ganham "1 parado por documento"); 006 CA-1 (o 1011 mostra "Parado (documento)"), CA-4 (barra de abas) e CA-5 (texto do quadro); 006, P-5, fica respondida pela RN-11.
- **Risco:** um alerta que falha pode gerar multa ou ônibus parado (HANDOFF §11). Esta demanda não avisa ninguém: ela só mostra. O aviso ativo é da 017. Arquivos enviados por usuários não passam por antivírus nesta fase; como só a própria empresa os abre e o tipo é conferido pelo conteúdo, o risco fica registrado para antes do uso por mais empresas.
- **Migração:** próximo número livre combinado com as outras sessões (a 013b registrou V11 para a 008 e V12 reservada).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V16):** `tipo_documento`, `faixa_severidade` e `documento`, com RLS forçado, política por `empresa_atual()` e índices começando por `empresa_id`. Índice único parcial garante um documento atual por dono e tipo. A função `criar_catalogo_de_documentos` cria os 7 tipos e as faixas 15/30, e a migração a roda para todas as empresas.
- **Módulo `documentos`:**
  - API pública `DocumentosDosDonos`: linhas da aba, situação de vários donos numa data e registro;
  - por dentro: cálculo da situação, conferência do arquivo pelo conteúdo e `Armazenamento` (S3/MinIO, AWS SDK v2).
  - Registro numa transação: confere o tipo e a versão do documento atual, valida, envia o arquivo, substitui o anterior, grava o novo e escreve no histórico do dono com `RegistroDeHistorico`, a API explícita da 008, copiada sem mudança.
- **Frota:**
  - `GET/POST /api/onibus/{id}/documentos` e `GET .../{documentoId}/arquivo`;
  - o ônibus devolve `situacaoDocumental` na lista e na ficha;
  - o histórico devolve o `detalhe` das entradas de documento.
- **Frontend:**
  - `documentos/`: serviço, textos, aba e modal;
  - a ficha ganha as abas Resumo e Documentos (`?aba=documentos`), o selo, o chip e o quadro;
  - a lista ganha o chip, a nota, o contador, o filtro e a ordenação.
- **ADRs:** 024 (arquivos) e 025 (documentos). O README traz o procedimento de tipos e faixas.

## Notas do dev
Branch: `demanda/011a-onibus-documentos-com-validade-anexo-e-parado`.

**Como testar manualmente**
1. `docker compose up -d` (banco e MinIO) e o backend no perfil local.
2. Como `diretor.lessa@exemplo.com.br`:
   - a lista mostra "1 parado por documento" e o 1011 parado;
   - na ficha do 1011, a aba Documentos tem a licença "vencido há N dias" e nenhum botão.
3. Como `marcela.bastos@exemplo.com.br`, no 1011:
   - "Anexar renovado" na licença, com um PDF e validade 30/09/2027: o aviso diz que o 1011 não está mais parado;
   - o histórico ganha a renovação e o arquivo.
4. "Informar" num ônibus novo: com o CRLV, o arquivo aparece como "Arquivo protegido", e "Abrir" grava uma leitura (consulta da auditoria).

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | `DocumentosDoOnibusTest.ca1_catalogoPadraoEFaixasCoerentes` |
| CA-2 | `DocumentosDoOnibusTest.ca2_cadaEmpresaComSuasFaixasETipos_semCodigoFixo` |
| CA-3 | `CatalogoRlsTest` (as três tabelas novas) |
| CA-4 | manual, com checklist (QA); `aba-documentos.spec.ts` e `ficha-do-onibus-011a.spec.ts` cobrem classes e textos |
| CA-5 | `ca5_ca9_linhasNaOrdemComSituacaoEDias_eOParadoPelaLicencaVencida`; `aba-documentos.spec.ts` "RN-14 e CA-5"; `ficha-do-onibus-011a.spec.ts` "RN-13 e CA-5" |
| CA-6 | `ficha-do-onibus-011a.spec.ts` "CA-6" (2); e2e `documentos-onibus.spec.ts` (1º teste) |
| CA-7 | `ca7_onibusSemDocumentosFicaNaFrotaComOsObrigatoriosSemData`; `ficha-do-onibus-011a.spec.ts` "CA-7"; e2e (2º teste) |
| CA-8 | `aba-documentos.spec.ts` "CA-8" (3); `ficha-do-onibus-011a.spec.ts` "CA-8" |
| CA-9 | `ca5_ca9_...`; `ficha-do-onibus-011a.spec.ts` "CA-9" (2); `documento.spec.ts` "CA-9"; e2e (1º teste) |
| CA-10 | `ca10_situacaoCalculadaPelaData_semGravarNada_eNaoEditavel` |
| CA-11 | `ca11_listaTrazASituacaoDocumentalDeCadaOnibus`; `lista-de-onibus-011a.spec.ts` "CA-11" (5); e2e (1º teste) |
| CA-12 | `ca12_onibusDesativadoNaoInformaNemRenova`; `lista-de-onibus-011a.spec.ts` e `ficha-do-onibus-011a.spec.ts` "CA-12" |
| CA-13 | `ca13_renovarComArquivo_substituiOAnterior_eVaiParaOHistorico`; `modal-do-documento.spec.ts` e `aba-documentos.spec.ts` "CA-13"; `documento.spec.ts` (aviso e histórico) |
| CA-14 | `ca14_renovarSemArquivo`; `documento.spec.ts` "CA-14" |
| CA-15 | `ca15_informarCrlvProtegido_semONomeDoArquivoNaTelaNemNoHistorico`; `modal-do-documento.spec.ts` "CA-15"; e2e (2º teste) |
| CA-16 | `ca16_validadeComAsMensagensDaTela`; `modal-do-documento.spec.ts` "CA-16" |
| CA-17 | `ca17_soPdfJpgOuPngAte10Mb_conferidosPeloConteudo`; `modal-do-documento.spec.ts` "CA-17" |
| CA-18 | `ArmazenamentoForaDoArTest.ca18_storageForaDoAr_nadaMuda`; `modal-do-documento.spec.ts` "CA-18" (2) |
| CA-19 | `ca19_renovacaoSimultanea_oSegundoRecebe409`; `modal-do-documento.spec.ts` "CA-19" |
| CA-20 | `ca20_abrirArquivoComum_semCacheENemLeitura`; `aba-documentos.spec.ts` "RN-15" |
| CA-21 | `ca21_abrirArquivoProtegidoRegistraCadaLeitura_eFalhaFechada`; `aba-documentos.spec.ts` "CA-21" (2); e2e (2º teste) |
| CA-22 | `ca22_chaveDoArquivoPorEmpresaSemDadoPessoal_bucketPrivado_eChaveDoCorpoIgnorada` |
| CA-23 | `ca23_soOAdministradorInformaERenova_clienteEMotoristaNemVeem`; `aba-documentos.spec.ts` e `ficha-do-onibus-011a.spec.ts` "CA-23" |
| CA-24, CA-25 | `ca24_ca25_outraEmpresaRecebe404_eArquivosDeMesmoNomeNaoSeMisturam` |
| CA-26 | `ca26_historicoDoOnibusTrazSoOsDocumentosDele` |
| CA-27 | `SeedLocalTest` (`conferirDocumentos`) |
| CA-28 | ADR-024, ADR-025 e a seção "Tipos de documento e faixas de aviso" do README |

**Decisões**
- Linha, situação e selo vêm de uma resposta só (`GET .../documentos`). Antes dela chegar, o quadro usa a `situacaoDocumental` da ficha, e a aba de Resumo não espera os documentos para abrir (CA-8).
- A abertura do arquivo protegido busca o conteúdo pela API (com a sessão) e abre numa aba nova como `blob:`. A aba é aberta no clique, para o navegador não bloquear. O arquivo comum é um link direto para a rota da API, que confere a sessão do mesmo jeito.
- Validade enviada como `aaaa-mm-dd`. A tela valida com as mesmas mensagens do servidor, e a mensagem só aparece ao sair do campo ou com a data completa.
- Os testes da 006 que viram a ficha sem documentos respondem a aba vazia. Os contadores da 005 e da 006 ganharam "parado(s) por documento", como a demanda previa.
- Ônibus desativado: o chip e o quadro são os da 006, mesmo com documento vencido (RN-10).
- Seed: `scripts/gerar_seed_documentos.py` gera `R__veiculos_ficticios_documentos.sql`, determinístico, sem arquivos.

**Arquivos compartilhados alterados**
- `styles.scss`: só tokens novos (`--mv-documento-*`).
- `lista-de-onibus.scss`: estilos do chip e do contador de parados, também usados pela lista de motoristas.
- `ci.yml`: o ponta a ponta sobe também o `minio`.
- `pom.xml`: AWS SDK v2 (S3, sem o cliente Netty) e Testcontainers MinIO.
- `TesteIntegrado`: registra o MinIO de teste. Os ajudantes de documento ficam em `DocumentosDeTeste`, para não conflitar com a 008 em `BancoComoDono`.
- `auditoria/RegistroDeHistorico` e `internal/RegistroExplicito`: cópia idêntica da 008. Quem fizer o merge depois mantém um só.

**Correções depois do QA (08/10/2026)**
- D-1: o link do arquivo comum abre pela API, como o "Abrir" do protegido. Com o storage fora do ar, a linha mostra "Não foi possível abrir o arquivo agora. Tente de novo.", e a API responde 503 com essa mesma mensagem, não mais a de salvar. A leitura registrada do tipo protegido volta junto, porque o arquivo não saiu. O link continua com o endereço, para quem abre em nova aba pelo menu do navegador. Testes: `ArmazenamentoForaDoArTest.qaD1_storageForaDoArAoAbrir_mensagemDeAbrir_semLeituraGravada` e `aba-documentos.spec.ts`, "QA 011a D-1".
- D-2: o modal ganhou "Remover arquivo", para o arquivo escolhido, e "Continuar sem arquivo", junto da mensagem do arquivo recusado. Os dois deixam salvar só a validade. Testes: `modal-do-documento.spec.ts`, "QA 011a D-2" (2).
- D-3: enquanto salva, o modal não fecha com Esc nem com clique fora, e "Cancelar" fica desabilitado. Se a gravação falhar, ele volta a fechar. Teste: `modal-do-documento.spec.ts`, "QA 011a D-3".
- O-4: o arquivo de tipo protegido sai com o nome genérico (`documento.pdf`, `.jpg` ou `.png`) no `Content-Disposition`. Teste: `ca21_...`.
- Ficam para outras demandas: O-1, o `denyAll` que transforma erro interno em 403 e afeta o sistema todo, e O-3, o tom do chip "atenção", que é decisão do analista.

**Débitos**
- Limpeza dos arquivos soltos no storage (ADR-024).
- Antivírus dos arquivos enviados, antes do uso por mais empresas (Notas do analista).
- O cadastro de empresas (futuro) precisa chamar `criar_catalogo_de_documentos` para a empresa nova.
- A 008 move `lista-de-onibus.scss` e `painel-do-onibus.scss` para `compartilhado/`. No merge, levar junto os estilos de parado desta demanda.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Reprovada** em 08/10/2026 (commit `ce02b28`). Relatório: [`docs/qa/011a-onibus-documentos-com-validade-anexo-e-parado.md`](../qa/011a-onibus-documentos-com-validade-anexo-e-parado.md).

- **Critérios:** os 28 passaram, com backend 140/140, frontend 198/198, ponta a ponta do repositório 21/21 e 26 testes de ponta a ponta do QA, mais 2 de backend.
- **Defeitos:**
  - **D-1 (média):** abrir o arquivo comum quando o storage falha abre uma aba com o JSON técnico ("Não foi possível salvar agora…"), em vez da mensagem da RN-15 na linha;
  - **D-2 (baixa):** depois de escolher um arquivo recusado, não dá para salvar só a data (RN-21);
  - **D-3 (baixa):** Esc durante o "Salvando…" fecha o modal; o salvamento conclui, mas a aba fica velha, e a nova tentativa recebe a mensagem de "outra pessoa".
- **Para o analista:** O-3 (tom do chip "atenção"). **Transversal:** O-1 (erro inesperado vira 403 por causa do `/error` negado).
