---
id: 011b
titulo: Ver e renovar os documentos do motorista, com o laudo protegido, e saber se ele pode dirigir
status: concluida
prioridade: MVP
depende_de: [011a, 013a, 013b]
telas: ["Cadastros-Onibus.dc.html (padrão da barra de abas, da aba Documentos e do modal Anexar documento renovado, como na 011a)", "Cadastros-Onibus.dc.html (padrão do chip, da nota, do contador e do filtro Situação, como na 011a)", "Alertas.dc.html (faixas de severidade e cores)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 011b — Ver e renovar os documentos do motorista, com o laudo protegido, e saber se ele pode dirigir

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Motorista com CNH, curso de transporte coletivo ou exame toxicológico vencido não pode dirigir. Se for escalado mesmo assim, a empresa corre risco de multa e de problema com o cliente; se a falta for descoberta na hora, a viagem atrasa. É daqui que saem os avisos de CNH, exame e curso (HANDOFF §7, "Motoristas (documentos e estado)"). O caso da demo é o **Rogério Campos**, com o exame toxicológico vencido desde 05/10/2026 e escalado para dirigir (PROMPT-DESIGN §11, conflito CF-2).

Esta é a segunda das três demandas da linha 011 (ver 011a, "Contexto e problema"). Ela aplica ao motorista tudo o que a 011a criou para o ônibus (modelo, configuração por empresa, situação de cada documento, armazenamento, modal, abertura registrada e histórico) e entrega o que a 013a e a 013b deixaram para cá:
- **013a, RN-23:** o quadro de estado da ficha diz, em tom neutro, que o estado "vai aparecer aqui quando a CNH, o curso de transporte coletivo e o exame toxicológico estiverem no sistema". Agora ele mostra o estado real;
- **013a, RN-26:** estado derivado "Pode dirigir" / "Não pode ser escalado", calculado, nunca editado. O rótulo "Não pode ser escalado" fica **substituído por "Não pode dirigir"** (decisão de 08/10/2026, P-1); a regra é a mesma;
- **013a, RN-27:** o laudo e qualquer resultado do exame toxicológico são sensíveis; a validade e a situação do exame ficam visíveis para quem vê o motorista;
- **013a, P-1:** a validade da CNH entra aqui, como documento, junto do curso e do exame;
- **013b, RN-25:** documento de motorista desativado não gera alerta.

**Tela de referência.** Não há tela de documentos do motorista no design (`Cadastros-Motoristas.dc.html` é só um estado vazio). A aba, o modal, o chip, o contador e o filtro seguem o padrão do ônibus em `Cadastros-Onibus.dc.html`, como na 011a. O que não vem de lá está marcado como `[HIPÓTESE]`.

## Objetivo
Os perfis que veem motoristas abrem a ficha e sabem na hora se o motorista pode dirigir, veem cada documento com a validade e a situação, e abrem os arquivos (com a abertura registrada). O admin da empresa informa ou renova um documento, com o arquivo, e isso fica no histórico do motorista.

## Histórias
- Como tráfego, quero ver na lista quais motoristas não podem dirigir, para não montar a escala com eles.
- Como diretor, quero ver na ficha do motorista qual documento venceu e desde quando, para cobrar a renovação.
- Como admin da empresa, quero anexar o exame toxicológico renovado, para o motorista voltar a poder dirigir.
- Como diretor, quero que o laudo do exame só seja aberto por quem precisa e que cada abertura fique registrada, para cumprir a LGPD.

## Regras de negócio

**O que vem da 011a**
- **RN-1** Valem para os documentos do motorista, sem mudança, as regras da 011a:
  - modelo e configuração: RN-1, RN-3, RN-5 a RN-7, com os tipos de dono **motorista** do catálogo padrão (RN-4 de lá): **CNH**, **Curso de transporte coletivo** e **Exame toxicológico**, todos obrigatórios e com abertura registrada;
  - situação de cada documento: RN-8 e RN-9;
  - aba Documentos: RN-13 a RN-16;
  - "Informar" e "Anexar renovado": RN-18 a RN-24;
  - arquivos: RN-25 a RN-27;
  - auditoria: RN-29.

  Abaixo estão só as diferenças. _(fonte: 011a)_

**Estado do motorista**
- **RN-2** O motorista fica **"Não pode dirigir"** quando algum documento de **tipo obrigatório e ativo** está **vencido**; senão, fica **"Pode dirigir"**. Além disso:
  - documento **sem data** não bloqueia: vira aviso no quadro (RN-3), como no ônibus (011a, RN-10 e P-2);
  - documento **crítico** ou **em atenção** não bloqueia;
  - motorista **desativado** fica "Desativado", sem estado;
  - o estado é **calculado na leitura**, nunca gravado nem editado: a API não tem campo para ele, e um campo "estado" no corpo da edição da 013b é ignorado.

  _(fonte: HANDOFF §5 "nao_pode_ser_escalado: documento obrigatório vencido"; 013a, RN-26; PROMPT-DEV §5; sem data não bloqueia: 011a, decisão de 08/10/2026 (P-2); rótulo "Não pode dirigir": decisão de 08/10/2026 (P-1), que substitui o "Não pode ser escalado" da 013a, RN-26)_
- **RN-3** **Chip e quadro da ficha** (substituem o chip "Ativo" da 013b, RN-5, e o texto neutro da 013a, RN-23):

  | Caso | Chip no alto | Quadro |
  |---|---|---|
  | **Não pode dirigir** | "■ Não pode dirigir" (vermelho, como "Parado (documento)") | tom vermelho: "Não pode dirigir por documento vencido: exame toxicológico (venceu em 05/10/2026)." Com mais de um, separados por "e", do mais antigo para o mais novo |
  | **Pode dirigir, com obrigatório sem data** | "✓ Pode dirigir" (verde) | tom de aviso (laranja): "Pode dirigir, mas falta informar a validade de: CNH, curso de transporte coletivo e exame toxicológico." |
  | **Pode dirigir, obrigatórios em dia** (inclusive crítico e atenção) | "✓ Pode dirigir" (verde) | tom neutro: "Pode dirigir: documentos obrigatórios em dia." |
  | **Desativado** | "– Desativado" | o texto da 013b, RN-5, sem mudança |

  Folga, férias, reserva e afastamento continuam fora: são da escala (013a, RN-28). _(fonte: 013a, RN-26 "cor + ícone + texto e o motivo"; texto do exemplo da 013a ajustado para "venceu em", sem concordância de gênero, como na 011a; demais textos: [HIPÓTESE])_
- **RN-4** **Lista de motoristas** (mudanças sobre a 013a e a 013b):
  - **coluna Situação:** "✓ Pode dirigir" ou "■ Não pode dirigir"; no segundo caso, abaixo, em vermelho, a nota "exame toxicológico venceu em 05/10" (com mais de um, o mais antigo e "e mais 1"). O desativado continua com "– Desativado" e a nota da 013b;
  - **ordenação** por Situação: Não pode dirigir → Pode dirigir → Desativado;
  - **contador novo** "1 não pode dirigir" / "2 não podem dirigir", logo depois de "N motoristas": vermelho quando há algum, cinza com "0 não podem dirigir" quando não há. Clicar aplica o filtro Situação = Não pode dirigir, e o chip fica com contorno; clicar de novo, ou em "motoristas", tira o filtro. Conta depois da busca e dos outros filtros;
  - **filtro Situação:** "Pode dirigir" · "Não pode dirigir" · "Desativados" (no lugar de "Ativos" · "Desativados" da 013b). Sem esse filtro, a lista mostra os dois primeiros, como mostrava os ativos.

  _(fonte: 011a, RN-12, aplicada ao motorista; 013b, RN-1 e RN-2)_

**Aba Documentos**
- **RN-5** A ficha do motorista ganha a **barra de abas** "Resumo" e "Documentos", como a do ônibus (011a, RN-13). "Resumo" tem tudo o que a 013a e a 013b entregaram, inclusive o "Mostrar" e o "Histórico de alterações". Endereço próprio da aba: `/cadastros/motoristas/<id>?aba=documentos`. Diferenças de texto:

  | Onde | Texto |
  |---|---|
  | Nota abaixo da tabela | "Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o motorista da escala." |
  | Empresa sem tipos ativos de motorista | "Nenhum tipo de documento configurado para motoristas nesta empresa." |
  | API, motorista desativado | 409 "Cadastro desativado não pode ser editado. Reative antes." (013b, RN-21) |

  _(fonte: 011a, RN-13 a RN-17; 013b, RN-21)_
- **RN-6** **Modal e avisos**, com os textos do motorista:

  | Onde | Texto |
  |---|---|
  | Subtítulo, renovação | "Exame toxicológico de Rogério Campos · validade atual 05/10/2026." |
  | Subtítulo, Informar | "CNH de Lívia Moreira · ainda sem validade." |
  | Aviso de data já passada (Informar) | "Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”." |
  | Sucesso | "Validade de CNH atualizada para 20/10/2031." |
  | Sucesso, e o motorista voltou a poder dirigir | "Validade de exame toxicológico atualizada para 10/09/2028. Rogério Campos pode dirigir." |
  | Sucesso, e o motorista passou a não poder dirigir | "Validade de CNH informada. O cadastro de Lívia Moreira está como “Não pode dirigir”." |

  Os demais textos (título, área do arquivo, botões, validações, falha) são os da 011a. _(fonte: 011a, RN-19 a RN-22; textos sem gênero, como na 013b: [HIPÓTESE])_

**Exame toxicológico e arquivos protegidos**
- **RN-7** **Exame toxicológico** (013a, RN-27):
  - a **validade** e a **situação** aparecem sem máscara para todos que veem o motorista, porque a Escala, os Alertas e o conflito de documento vencido dependem delas;
  - o **laudo** (o arquivo) é protegido: "Arquivo protegido" com "Abrir", abertura registrada, nome do arquivo fora da tela, das respostas da API, do histórico e do log (011a, RN-15, RN-26 e RN-29);
  - **não existe campo de resultado** do exame. O sistema guarda só a validade e o laudo, e não lê o conteúdo do laudo.

  Os arquivos da CNH e do curso também são protegidos, pelo catálogo padrão (011a, RN-4 e P-3), porque mostram CPF e número da CNH, que a 013a mascara. _(fonte: 013a, RN-27 e resposta da Isabela à P-4; HANDOFF §6, regra 12; sem campo de resultado: decisão do analista, minimização de dado sensível de saúde)_

**Permissões**
- **RN-8** O que cada perfil da sessão pode fazer com os documentos do motorista:

  | Ação | administrador | diretor | administrativo | trafego | manutencao |
  |---|---|---|---|---|---|
  | Ver a aba, o estado, o chip, o contador e o filtro | sim | sim | sim | sim | não |
  | Abrir os arquivos (todos com a abertura registrada) | sim | sim | sim | sim | não |
  | Informar e anexar renovado | sim | não | não | não | não |

  - `manutencao`, `motorista` e `cliente` não têm acesso a motoristas (013a, RN-11): 403 em `ProblemDetail` pt-BR em todas as rotas de documento de motorista, inclusive abrir arquivo.
  - O que o perfil não pode fazer **não aparece**. O admin do sistema (007) herda o perfil `administrador`.

  _(fonte: 013a, RN-11 e resposta da Isabela à P-3, "por enquanto pode mostrar para todos"; diretriz da sessão principal "download só para quem vê o dono"; quem abre o laudo: decisão de 08/10/2026 (P-2))_

**Auditoria**
- **RN-9** As entradas dos documentos aparecem no **"Histórico de alterações" do motorista** (013b, RN-8), junto com as do cadastro, na mesma paginação, com os textos da 011a, RN-29 (ex.: "Exame toxicológico — renovação: validade 05/10/2026 → 10/09/2028" e "Exame toxicológico — arquivo anexado"). As leituras dos arquivos, como as de CPF e CNH, **não aparecem** na ficha nem na rota de histórico do motorista (013b, RN-11). _(fonte: 011a, RN-29; 013b, P-2)_

**Desativado e próximas demandas**
- **RN-10** **Motorista desativado:** a aba continua visível para quem vê a ficha, sem "Informar" nem "Anexar renovado"; ele não conta no contador "não podem dirigir", e os documentos dele não geram pendência nem alerta (013b, RN-25; aplicado pela 017). _(fonte: 013b, RN-21 e RN-25)_
- **RN-11** **Consulta pública da situação documental** (prevista na 011a, RN-30), entregue nesta demanda para **veículo e motorista**:
  - recebe o dono (tipo e id) e uma **data**;
  - responde se o dono está **indisponível** naquela data e, se estiver, cada documento obrigatório vencido, com o tipo e a validade;
  - documento que vence na própria data ainda vale (011a, RN-8);
  - é API pública do módulo, para a Escala (015), as Viagens (018), o agendador (017) e a Home (019). Ela não tem rota HTTP nesta demanda.

  A 015 aplica a regra "motorista com documento vencido dirigindo agora: afastar após a chegada" (HANDOFF §6, regra 4). _(fonte: HANDOFF §6, regras 2 a 4; PROMPT-DEV §5, fronteiras por API pública)_

**Dados de teste**
- **RN-12** **Seed local** dos documentos dos 31 motoristas da Irmãos Lessa, gerado pelo mesmo script da 011a, sem arquivo. Detalhes em "Dados de teste". _(fonte: diretriz da sessão principal; 013a, RN-29)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML) com os 31 motoristas (013a), os 18 veículos (005) e os documentos da 011a e desta demanda (RN-12). "A admin" é `marcela.bastos@exemplo.com.br`, com o autor "Marcela Bastos" no histórico.

**Layout e aba**
- **CA-1** (layout) Dado a ficha de Rogério Campos aberta em 1440×900, Quando ela é comparada com a ficha do ônibus da 011a, Então a barra de abas, o selo, a tabela da aba Documentos, o chip "Não pode dirigir", o quadro vermelho e o modal seguem o mesmo padrão, com Poppins. A lista de motoristas mostra a coluna Situação, o contador novo e o filtro no padrão da lista de ônibus. _(verificação manual com checklist)_
- **CA-2** (conteúdo) Dado o seed, Quando o diretor `diretor.lessa@exemplo.com.br` abre a aba Documentos, Então vê:

  | Motorista | Linha | Validade | Situação | Selo da aba |
  |---|---|---|---|---|
  | Rogério Campos | CNH | 11/02/2030 | "✓ em dia" | "1", vermelho |
  | Rogério Campos | Curso de transporte coletivo | 19/09/2028 | "✓ em dia" | |
  | Rogério Campos | Exame toxicológico | 05/10/2026 | "× vencido há 1 dia", vermelho | |
  | Sabrina Silva | CNH | 20/10/2026 | "! vence em 14 dias", laranja | "1", laranja |
  | Thiago Santos | Curso de transporte coletivo | 03/11/2026 | "! vence em 28 dias", amarelo | "1", laranja |

  As linhas vêm na ordem CNH, Curso de transporte coletivo, Exame toxicológico, e a coluna Arquivo mostra "nenhum arquivo". Dado o endereço da aba Documentos de Rogério Campos aberto direto, Então a ficha abre na aba Documentos.
- **CA-3** (carregando, erro e catálogo vazio) Dado uma resposta lenta, Então a aba mostra linhas-esqueleto. Dado que só a consulta dos documentos falha, Então a aba mostra o erro da 011a (RN-16) com "Tentar de novo", e o Resumo, o "Mostrar" e o histórico continuam funcionando. Dado uma empresa sem tipos ativos de motorista, Então aparece "Nenhum tipo de documento configurado para motoristas nesta empresa.". _(teste de componente)_

**Estado do motorista**
- **CA-4** (estado na ficha) Dado o seed, Quando a ficha abre, Então:
  - Rogério Campos: chip "■ Não pode dirigir" e, em tom vermelho, "Não pode dirigir por documento vencido: exame toxicológico (venceu em 05/10/2026).";
  - Sabrina Silva (CNH crítica) e Hélio Correia: chip "✓ Pode dirigir" e "Pode dirigir: documentos obrigatórios em dia.".

  A resposta da API da ficha traz o estado calculado e não traz o nome de nenhum arquivo.
- **CA-5** (sem data) Dado um motorista cadastrado pela tela da 013b no próprio teste, sem documentos (ex.: Lívia Moreira, 013b CA-5), Quando a ficha abre, Então a aba mostra as três linhas "sem data — completar" e o selo "3", o chip é "✓ Pode dirigir", e o quadro diz "Pode dirigir, mas falta informar a validade de: CNH, curso de transporte coletivo e exame toxicológico." em tom de aviso.
- **CA-6** (calculado pelo relógio) Dado a CNH de Sabrina Silva com validade 20/10/2026:
  - Quando o relógio marca 20/10/2026, 23:59, Então a linha mostra "vence hoje", e ela "Pode dirigir";
  - Quando o relógio marca 21/10/2026, 00:00, Então a linha mostra "vencido há 1 dia", ela fica "Não pode dirigir" na ficha e na lista, e o contador mostra "2 não podem dirigir".

  Nada foi gravado: o histórico dela não ganhou entrada. Dado uma chamada à API de edição da 013b com o campo "estado" no corpo, Então o estado não muda.
- **CA-7** (lista) Dado a lista sem filtros, Quando ela abre, Então:
  - os contadores mostram "31 motoristas", "1 não pode dirigir" (em vermelho), "23 com CNH D" e "8 com CNH E";
  - a linha de Rogério Campos mostra "■ Não pode dirigir" com a nota "exame toxicológico venceu em 05/10", em vermelho, e as outras 30 mostram "✓ Pode dirigir".

  Quando o usuário clica em "1 não pode dirigir", Então só Rogério Campos aparece, e o chip ativo mostra "Situação: Não pode dirigir ×". Quando abre o filtro Situação, Então vê "Pode dirigir 30", "Não pode dirigir 1" e "Desativados 0". Quando ordena por Situação crescente, Então Rogério Campos vem primeiro.
- **CA-8** (desativado) Dado Rogério Campos desativado com o motivo "Outros", Quando a lista abre sem filtros, Então os contadores mostram "30 motoristas" e "0 não podem dirigir". Com o filtro "Desativados", ele mostra "– Desativado". Na ficha, o quadro é o da 013b, a aba Documentos continua com o exame vencido, e não há "Anexar renovado". Uma chamada direta à API de renovação recebe 409 "Cadastro desativado não pode ser editado. Reative antes.".

**Informar e renovar**
- **CA-9** (renovar o exame toxicológico) Dado a admin na aba Documentos de Rogério Campos, Quando clica em "Anexar renovado" na linha do exame, Então o modal mostra "Exame toxicológico de Rogério Campos · validade atual 05/10/2026.". Quando escolhe `laudo-rogerio.pdf`, informa 10/09/2028 e salva, Então:
  - aparece "Validade de exame toxicológico atualizada para 10/09/2028. Rogério Campos pode dirigir.";
  - a linha mostra 10/09/2028, "✓ em dia" e, na coluna Arquivo, "Arquivo protegido" com "Abrir", sem o nome do arquivo;
  - o chip passa a "✓ Pode dirigir", e o contador da lista, a "0 não podem dirigir";
  - o histórico de Rogério Campos tem no topo "Marcela Bastos · 06/10/2026, 06:40" com "Exame toxicológico — renovação: validade 05/10/2026 → 10/09/2028" e "Exame toxicológico — arquivo anexado";
  - a entrada gravada no histórico tem o arquivo marcado como sensível e não contém `laudo-rogerio.pdf`; o exame de 05/10/2026 continua no banco como substituído.
- **CA-10** (renovar a CNH) Dado a aba de Sabrina Silva, Quando a admin renova a CNH para 20/10/2031 com a foto `cnh-sabrina.jpg`, Então aparece "Validade de CNH atualizada para 20/10/2031.", a linha mostra "✓ em dia" e "Arquivo protegido", e o selo da aba some.
- **CA-11** (informar com data passada) Dado o motorista sem documentos do CA-5, Quando a admin clica em "Informar" na linha da CNH, Então o modal mostra "CNH de Lívia Moreira · ainda sem validade.". Quando informa 01/10/2026, Então aparece "Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”.", e, ao salvar, "Validade de CNH informada. O cadastro de Lívia Moreira está como “Não pode dirigir”.", com o chip vermelho e o quadro "Não pode dirigir por documento vencido: CNH (venceu em 01/10/2026).".

**Laudo e arquivos protegidos**
- **CA-12** (abrir o laudo) Dado o laudo do CA-9, Quando o diretor clica em "Abrir", Então o PDF abre numa aba nova, e o histórico da empresa (consulta da auditoria, 003) ganha uma leitura com Sr. Lessa como autor, o documento e o campo "arquivo", sem o nome nem o conteúdo. Quando clica de novo, Então ganha uma segunda leitura. Dado `julio.ramos@exemplo.com.br` (tráfego), Quando abre o mesmo laudo, Então o PDF abre e a leitura fica registrada com ele como autor. Nenhuma leitura aparece no "Histórico de alterações" da ficha nem na rota de histórico do motorista.
- **CA-13** (falha fechada) Dado que a gravação da leitura falha, Quando a abertura do laudo é chamada, Então a rota responde erro, o arquivo não sai, e a linha mostra "Não foi possível abrir o arquivo agora. Tente de novo.". _(teste de integração com falha simulada)_
- **CA-14** (sem vazamento) Dado os CA-9 a CA-12, Quando se inspecionam as respostas da API da lista de motoristas, da ficha e da aba Documentos, o histórico gravado e o log da aplicação, Então nenhum contém `laudo-rogerio.pdf` nem `cnh-sabrina.jpg`. A resposta da abertura tem `Cache-Control: no-store`. A chave do laudo no storage começa pelo id da IML e não contém o nome nem o CPF do motorista.

**Permissões**
- **CA-15** (só consulta) Dado cada um destes usuários: `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br` e `julio.ramos@exemplo.com.br`, Quando abre a aba Documentos de Rogério Campos, Então vê a tabela, o chip e o quadro, e não vê "Informar" nem "Anexar renovado". Pela API, informar e renovar recebem 403 para os três, e nada muda. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Quando chamam a lista de documentos de Rogério Campos e a abertura do laudo do CA-9, Então recebem 403, e nenhuma leitura é registrada.

**Isolamento**
- **CA-16** (A/B) Dado as empresas A e B, criadas no teste, e um motorista X de A com um exame toxicológico e um laudo, Quando um `administrador` de B chama, com o id de X ou do documento, as rotas de listar documentos, informar, renovar e abrir arquivo, Então todas respondem 404. Nada de X muda, e nem A nem B ganham entrada no histórico ou leitura. Dado A com motorista de CPF `123.456.789-09` e B com outro motorista de mesmo CPF, Quando cada empresa renova o exame do seu motorista, Então cada uma vê só o seu documento e o seu laudo.

**Consulta pública**
- **CA-17** (situação documental por data) Dado a consulta pública da RN-11, chamada por um teste de módulo no contexto da IML:
  - Rogério Campos em 05/10/2026: disponível; em 06/10/2026: indisponível, com "Exame toxicológico", validade 05/10/2026;
  - Sabrina Silva em 20/10/2026: disponível; em 21/10/2026: indisponível, com "CNH";
  - ônibus 1011 em 30/09/2026: disponível; em 01/10/2026: indisponível, com "Licença de fretamento";
  - ônibus 1009 em 06/10/2026: disponível.

  Chamada no contexto de outra empresa com o id de Rogério Campos, Então não devolve nada dele (falha fechada, sem erro que revele a existência).

**Seed**
- **CA-18** (seed) Dado o seed local aplicado, Quando se consultam os documentos de motorista da IML, Então:
  - são 93 documentos atuais, 3 por motorista, um de cada tipo de motorista do catálogo, com as validades da massa;
  - nenhum tem arquivo nem número;
  - com o relógio de 06/10/2026, há 1 vencido (exame de Rogério Campos), 1 crítico (CNH de Sabrina Silva), 1 em atenção (curso de Thiago Santos) e 90 em dia, iguais ao campo `situacao` da massa;
  - na lista, só Rogério Campos está "Não pode dirigir".

  Quando o script roda de novo, Então o arquivo do seed sai idêntico, e `docs/design/dados-ficticios.json` não muda.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
- **Seed local dos documentos de motorista (RN-12):** o script da 011a (ex.: `scripts/gerar_seed_documentos.py`) passa a gerar também os itens de `documentos` com `dono_tipo = "motorista"` (`doc_0073` a `doc_0165`). O JSON **não muda**.

  | Campo | Origem |
  |---|---|
  | dono | o motorista do seed da 013a com o id de `dono_id` (ex.: `mot_009` → Rogério Campos) |
  | tipo | "CNH" → CNH; "Curso de transporte coletivo de passageiros" → Curso de transporte coletivo; "Exame toxicológico" → Exame toxicológico |
  | validade | `vencimento` |
  | arquivo | **nenhum** |
  | `numero` (ex.: `*******4535` na CNH) | **não entra**: o número da CNH já está no cadastro do motorista (013a) e não é duplicado no documento |
  | `dias_para_vencer`, `situacao` | não entram (só conferem o CA-18) |

  Os campos `cnh.validade`, `curso_transporte_coletivo_validade` e `toxicologico_validade` do item do motorista na massa repetem as mesmas datas; a fonte do seed é a lista `documentos`.
- **Motoristas por critério** (relógio em 06/10/2026):

  | Motorista | Documentos | Usado em |
  |---|---|---|
  | **Rogério Campos** (`mot_009`) | CNH 11/02/2030, curso 19/09/2028, exame toxicológico vencido em 05/10/2026 (`doc_0099`) | não pode dirigir, renovação do exame, laudo, desativado, consulta: CA-1, CA-2, CA-4, CA-7 a CA-9, CA-12 a CA-15, CA-17 |
  | **Sabrina Silva** (`mot_018`) | CNH em 20/10/2026, crítica (`doc_0124`) | crítico não bloqueia, relógio, renovação da CNH: CA-2, CA-4, CA-6, CA-10, CA-17 |
  | **Thiago Santos** (`mot_023`) | curso em 03/11/2026, atenção (`doc_0140`) | CA-2, CA-18 |
  | **Hélio Correia** (`mot_025`) | os três em dia | CA-4 |
  | **motorista sem documentos** | cadastrado pela 013b no próprio teste (ex.: Lívia Moreira, CPF `123.456.789-09`) | sem data, Informar com data passada: CA-5, CA-11 |

- **Veículos** do seed da 011a: **1011** (licença vencida em 30/09/2026) e **1009** (em dia), no CA-17.
- **Arquivos de teste**, gerados pelo próprio teste: `laudo-rogerio.pdf` (PDF válido) e `cnh-sabrina.jpg` (JPG válido). Nenhum documento real.
- **Usuários** do seed, todos na IML:

  | Usuário | Perfil | Usado em |
  |---|---|---|
  | Marcela Bastos (`marcela.bastos@exemplo.com.br`) | administrador (admin da empresa) | "a admin": CA-8 a CA-11 |
  | Sr. Lessa (`diretor.lessa@exemplo.com.br`) | diretor | CA-2, CA-12, CA-15 |
  | Patrícia Moura | administrativo | CA-15 |
  | Júlio Ramos | tráfego | CA-12, CA-15 |
  | Edson Pires | manutenção | CA-15 |
  | Renata Duarte | cliente | CA-15 |

- **Criados pelo próprio teste:** o motorista sem documentos (CA-5, CA-11); o usuário de perfil motorista (CA-15); as empresas A e B (CA-16).

## Fora do escopo
- **Passo Documentos** no painel Novo / Editar do motorista, corrigir uma validade e substituir um arquivo (011c).
- **Situação da escala** (escalado hoje, reserva, folga, férias, afastado) e **jornada** (015 e 018).
- **"Afastar após a chegada"** e o conflito de documento vencido na Escala (015).
- **Alertas, pendências e agendador** (016 e 017), inclusive "Anexar" a partir da tela de Alertas.
- **Coluna "Próximo vencimento"** e **filtro "Documentos"** na lista de motoristas (demanda futura, junto com a do ônibus; 011a, "Fora do escopo").
- **Resultado do exame toxicológico** como dado (RN-7) e qualquer leitura do conteúdo do laudo.
- **EAR** ("exerce atividade remunerada") da CNH, que está na massa: fica para quando o diretor confirmar se controla (P-3).
- **Tela de "Acessos"** com as leituras dos arquivos (futura, sem número, HANDOFF §12).
- **Ver os documentos substituídos** numa tela (011a, P-5).
- **Versão de celular** da aba e do modal.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) O estado "Não pode ser escalado" vem do HANDOFF e da diretriz, mas fica estranho ao lado de uma motorista ("Sabrina Silva — Não pode ser escalado"). A 013b evitou textos com gênero. Trocamos o rótulo para **"Não pode dirigir"**, par de "Pode dirigir", sem gênero? Só muda o texto; a regra é a mesma. — quem responde: Isabela. **Até a resposta:** fica "Não pode ser escalado", como na diretriz. **Sugestão do analista:** trocar para "Não pode dirigir". **Decisão (08/10/2026, delegada pela Isabela ao dev):** fica **"Não pode dirigir"**. É mais simples, serve para homem e mulher e faz par com "Pode dirigir". A regra não muda. As RN-2 a RN-4, RN-6 e RN-10 e os CA-1, CA-4, CA-6 a CA-8, CA-11 e CA-18 já usam o termo novo. Esta decisão **substitui** o rótulo "Não pode ser escalado" da 013a, RN-26 (a 013a não foi editada).
- [x] **P-2** (bloqueante? não) O laudo do exame toxicológico é dado de saúde. Pela diretriz, todos que veem o motorista (admin, diretor, administrativo e tráfego) podem abri-lo, com cada abertura registrada, como o "Mostrar" do CPF (013a, P-3). Prefere restringir a abertura do laudo ao admin, ao diretor e ao administrativo, deixando o tráfego só com a validade? — quem responde: Isabela. **Proposta até a resposta:** seguir a diretriz (RN-8) e rever junto com a tela de "Acessos". **Decisão (08/10/2026, delegada pela Isabela ao dev):** segue a diretriz: admin, diretor, administrativo e tráfego abrem o laudo, com cada abertura registrada (RN-8). A restrição é revista junto com a tela de "Acessos".
- [x] **P-3** (bloqueante? não) "Vocês controlam algum outro documento dos motoristas além da carteira, do curso de transporte coletivo e do exame toxicológico? A anotação 'exerce atividade remunerada' da carteira é conferida?" — quem responde: diretor do cliente-piloto. **Proposta até a resposta:** só os três tipos do catálogo padrão, todos obrigatórios. Um tipo novo entra pelo banco, sem código (011a, RN-3). **Decisão (08/10/2026, delegada pela Isabela ao dev):** decisão provisória, a confirmar na conversa com o diretor: só os três tipos do catálogo padrão, todos obrigatórios, e o EAR fica fora. Se o diretor responder diferente, um tipo novo entra pelo banco, sem código (011a, RN-3).

## Notas do analista
- **Tamanho estimado:** M, 2 a 2,5 dias, reaproveitando quase tudo da 011a (modelo, configuração, storage, modal, aba e histórico). O que é novo: o estado do motorista, a lista com contador e filtro, o laudo protegido de ponta a ponta, a consulta pública por data e o seed. Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. o contador "não podem dirigir" e a opção do filtro Situação (parte da RN-4 e do CA-7). O chip e a nota na lista **não** são cortáveis;
  2. o aviso de data já passada no Informar (parte do CA-11);
  3. o endereço próprio da aba (parte do CA-2).

  A consulta pública por data (RN-11, CA-17) **não** é cortável: a Escala (015) depende dela.
- **Ordem:** depois da 011a. A 011c vem depois desta.
- **Decisões tomadas (diretrizes da sessão principal, 08/10/2026, e do analista):**
  - o motorista usa as mesmas regras do ônibus, sem código específico por tipo (RN-1);
  - "Não pode dirigir" só por documento obrigatório vencido; sem data é aviso (RN-2);
  - rótulo "Não pode dirigir" no lugar de "Não pode ser escalado" (P-1, decisão de 08/10/2026), substituindo o da 013a, RN-26;
  - chip do motorista mostra o estado ("Pode dirigir" / "Não pode dirigir") no lugar de "Ativo", porque, para o motorista, os documentos definem o estado inteiro. No ônibus, o chip continua "Na frota", porque viagem e oficina ainda não existem (011a, RN-11);
  - laudo protegido, sem campo de resultado (RN-7);
  - arquivos da CNH e do curso também protegidos (011a, P-3);
  - a consulta pública por data nasce aqui, para veículo e motorista (RN-11).
- **Perguntas decididas em 08/10/2026** (a Isabela delegou a decisão ao dev): P-1 com "Não pode dirigir"; P-2 pela proposta; P-3 como decisão provisória, a confirmar na conversa com o diretor.
- **Testes de outras demandas que mudam:** 013a CA-4 (contadores ganham "1 não pode dirigir"), CA-13 (a ficha passa a mostrar o estado: as afirmações "não aparece 'Pode dirigir', 'Não pode ser escalado' nem validade" deixam de valer) e o texto do quadro (RN-23); 013b CA-1 e CA-2 (chip "● Ativo" vira "✓ Pode dirigir"; o filtro "Ativos" vira "Pode dirigir" e "Não pode dirigir").
- **Ligação:** 015 (conflito de documento vencido e "Afastar após a chegada"), 017 (pendências de vencimento, sem os desativados), 019 (contador de motoristas da Home), tela de "Acessos" (leituras dos laudos).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Sem migração:** o catálogo da V16 (011a) já tem os três tipos de motorista, com a abertura registrada. A V17, que estava reservada, fica livre.
- **Backend:**
  - `DocumentosDoMotoristaController` em `/api/motoristas/{id}/documentos` (listar, informar e renovar, abrir arquivo). Ele confere o motorista (404 de outra empresa, 409 desativado) e chama a API pública `DocumentosDosDonos` da 011a com o dono `MOTORISTA`;
  - a lista e a ficha de motoristas devolvem `situacaoDocumental`; a lista calcula todos numa consulta;
  - o histórico devolve o `detalhe` das entradas de documento.
- **Consulta pública por data (RN-11):** é a `DocumentosDosDonos.situacao(dono, id, data)` / `situacoes(...)`, já usada pela 011a. Esta demanda a cobre para motorista e veículo (CA-17).
- **Frontend:**
  - a aba, o modal e os avisos da 011a passam a receber um `DonoDosDocumentos` (endereço da API e textos do dono), com `donoOnibus` e `donoMotorista`;
  - a ficha do motorista ganha as abas, o selo, o chip e o quadro;
  - a lista ganha o chip, a nota, o contador, o filtro e a ordenação.
- **Seed:** o mesmo script da 011a gera `R__motoristas_ficticios_documentos.sql` com os 93 documentos. O arquivo dos veículos não muda.

## Notas do dev
Branch: `demanda/011b-motoristas-documentos-laudo-protegido-e-pode-dirigir`, criada a partir da 011a, que é pré-requisito.

**Como testar manualmente**
1. Suba o banco e o MinIO (`docker compose up -d`) e o backend no perfil local.
2. Como `diretor.lessa@exemplo.com.br`, em Motoristas:
   - a lista mostra "1 não pode dirigir";
   - a ficha de Rogério Campos tem o chip vermelho e, na aba Documentos, o exame "vencido há N dias", sem botões.
3. Como `marcela.bastos@exemplo.com.br`, em "Anexar renovado" no exame de Rogério:
   - salve um PDF e uma validade futura: o aviso diz "Rogério Campos pode dirigir.";
   - o arquivo aparece como "Arquivo protegido";
   - "Abrir" grava uma leitura, que aparece na consulta da auditoria e não aparece na ficha.

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | manual, com checklist (QA); `ficha-do-motorista-011b.spec.ts` e `lista-de-motoristas-011b.spec.ts` cobrem classes e textos |
| CA-2 | `DocumentosDoMotoristaTest.ca2_linhasNaOrdemDoCatalogo_todasComAberturaRegistrada`; `ficha-do-motorista-011b.spec.ts` "CA-2" (2); e2e `documentos-motorista.spec.ts` (1º teste) |
| CA-3 | `ficha-do-motorista-011b.spec.ts` "CA-3" (2); esqueleto e erro da aba em `aba-documentos.spec.ts` (011a) |
| CA-4 | `ca4_fichaEListaTrazemONaoPodeDirigir_semNomeDeArquivo`; `ficha-do-motorista-011b.spec.ts` "CA-4" (2); `documento.spec.ts` "RN-3"; e2e (1º teste) |
| CA-5 | `ca5_semDocumentos_podeDirigirComOsTresSemData`; `ficha-do-motorista-011b.spec.ts` "CA-5"; e2e (2º teste) |
| CA-6 | `ca6_estadoCalculadoPelaData_semGravarNada_eNaoEditavel` |
| CA-7 | `ca4_...` (lista); `lista-de-motoristas-011b.spec.ts` "CA-7" (5); e2e (1º teste) |
| CA-8 | `ca8_motoristaDesativadoNaoInformaNemRenova`; `lista-de-motoristas-011b.spec.ts` e `ficha-do-motorista-011b.spec.ts` "CA-8" |
| CA-9 | `ca9_renovarOExameComLaudo_voltaAPoderDirigir_eOLaudoNaoApareceEmLugarNenhum`; `ficha-do-motorista-011b.spec.ts` "CA-9"; `modal-do-documento.spec.ts` "011b CA-9"; `documento.spec.ts` (aviso e histórico) |
| CA-10 | `ca10_renovarACnhComFoto`; `documento.spec.ts` "RN-6" |
| CA-11 | `ca11_informarComDataPassada_naoPodeDirigir`; `modal-do-documento.spec.ts` "011b CA-9 e CA-11"; e2e (2º teste) |
| CA-12, CA-14 | `ca12_ca14_abrirOLaudoRegistraCadaLeitura_semONomeNoCabecalho`; `ca9_...` (respostas, histórico e log); e2e (2º teste) |
| CA-13 | `ca13_seALeituraNaoGrava_oLaudoNaoSai`; a mensagem na linha é a da 011a (`aba-documentos.spec.ts` "CA-21") |
| CA-15 | `ca15_soOAdministradorInforma_manutencaoClienteEMotoristaNemVeem`; `ficha-do-motorista-011b.spec.ts` "CA-15" |
| CA-16 | `ca16_outraEmpresaRecebe404_eMesmoCpfEmDuasEmpresasNaoSeMistura` |
| CA-17 | `ca17_situacaoDocumentalPorData_paraMotoristaEVeiculo_eFalhaFechadaEmOutraEmpresa` |
| CA-18 | `SeedLocalTest` (`conferirDocumentos`: 93 documentos, 31 donos, 1/1/1/90 e o exame de Rogério Campos) |

**Decisões**
- O chip do motorista mostra o estado ("✓ Pode dirigir", verde com as cores de "em dia") no lugar de "Ativo", como a demanda pede. O filtro "Ativos" virou "Pode dirigir" e "Não pode dirigir".
- Os testes de componente da 013 respondem a aba vazia. Os que esperavam "Ativo", o quadro neutro antigo e os contadores sem "não podem dirigir" foram atualizados, como a demanda previa.
- Os três arquivos do motorista são protegidos pelo catálogo, então o nome não sai na tela, nas respostas nem no histórico. No cabeçalho da abertura vai um nome genérico (`documento.pdf`), como na correção da 011a.
- Em outra empresa, a consulta pública devolve "disponível" e nenhum vencido para o id de um motorista que ela não enxerga. Não há erro que revele que o motorista existe.

**Arquivos compartilhados alterados**
- `documentos/` (aba, modal e textos): a aba e o modal passam a receber o dono, em vez do id e do prefixo do ônibus.
- `frota/ficha-do-onibus` e `frota/onibus.ts`: usam o dono do ônibus e a função comum `linhasDoDocumento`.
- `SeedLocalTest`: a conferência dos documentos dos motoristas, e um javadoc que estava no método errado.
- `e2e/motoristas.spec.ts` (013b): o chip esperado depois de reativar passa a "✓Pode dirigir".
- Os testes do QA da 013 em `e2e-qa/` (fora do CI) ainda esperam o quadro antigo. O QA da 011b atualiza.

**Débitos**
- Os da 011a continuam: limpeza dos arquivos soltos, antivírus, catálogo de empresa nova e o 403 do `/error` (O-1).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Sem QA** por decisão da Isabela (09/10/2026). A demanda entrou com os testes do dev:
- backend `clean verify` com 158 testes;
- frontend com 227 testes, lint e build;
- ponta a ponta local com 23 de 23;
- CI do PR.
