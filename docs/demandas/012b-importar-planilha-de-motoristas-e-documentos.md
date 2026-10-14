---
id: 012b
titulo: Importar a planilha de motoristas, com as validades de CNH, curso e exame, sem expor CPF e CNH
status: concluida
prioridade: MVP
depende_de: [012, 011b, 011c, 013b]
telas: ["Cadastros-Motoristas (cabeçalho da lista: botão Importar planilha; sem design próprio, segue o modal da 012)", "PROMPT-DESIGN B4 (referência de interação: arrastar → prévia → mapear colunas → mostrar o que entra)"]
perfis: [administrador]
criada_em: 2026-10-10
---

# 012b — Importar a planilha de motoristas, com as validades de CNH, curso e exame, sem expor CPF e CNH

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 012 resolve a carga inicial da frota. A dos motoristas tem o mesmo problema ("quem coloca o dado?", HANDOFF §11) e um risco a mais: a planilha de motoristas tem **CPF e número da CNH**, que o sistema mascara e só mostra com registro de leitura (013a, RN-5 a RN-9; HANDOFF §6, regra 12). É dos documentos do motorista que saem os avisos de CNH, exame e curso (HANDOFF §7) e o estado "Pode dirigir" / "Não pode dirigir" (011b).

Esta demanda é a continuação da 012, separada para cada uma caber em até 3 dias (012, "Notas do analista"). Ela **reaproveita** o modal, a leitura do arquivo, a ligação de colunas, a conferência por linha, a gravação e o registro da 012, e acrescenta só o que é do motorista. A lista de motoristas não tem design de importação: segue o modal da 012, como o painel do motorista seguiu o do ônibus (013b e 011c).

## Objetivo
O admin da empresa importa a planilha de motoristas (Excel ou CSV), liga as colunas, confere linha a linha, sem ver CPF e CNH completos, e cadastra de uma vez os motoristas novos com as validades da CNH, do curso e do exame toxicológico. A importação fica registrada.

## Histórias
- Como admin da empresa, quero importar a planilha dos motoristas, para não digitar 30 cadastros com CPF e CNH.
- Como admin da empresa, quero saber antes de importar quem vai entrar sem poder dirigir, para resolver o documento antes de escalar.
- Como diretor, quero que a importação não deixe CPF e CNH aparecendo na tela nem guardados fora do cadastro.

## Regras de negócio

**O que vale da 012**
- **RN-1** Valem para motoristas, sem mudança, as regras da 012:
  - RN-3 a RN-7 (modal, passo Arquivo, formatos, limites, aba, cabeçalho e arquivo não guardado), com o texto "A planilha não tem nenhuma linha de motorista." no lugar de "…de ônibus";
  - RN-9 (tabela de ligação e campo único), com a mudança da RN-5 abaixo;
  - RN-14 e RN-15 (erros por linha, todos os erros juntos, repetidos na planilha);
  - RN-17 a RN-19 (resumo, importar só os novos e válidos, todos juntos ou nenhum, 409 se o cadastro mudou desde a conferência);
  - RN-20 e RN-21 (registro e "Últimas importações"), com o que é importado = "motoristas" e a RN-12 abaixo;
  - RN-24 a RN-26 (sem desfazer, multiempresa, migração e ADR: esta demanda acrescenta um parágrafo à ADR da 012, sem ADR nova).

  _(fonte: 012)_
- **RN-2** **Onde fica e quem pode:** o botão **"Importar planilha"** (secundário, à esquerda de "Novo motorista") no cabeçalho da lista de motoristas e no estado "Nenhum motorista cadastrado ainda.". Só o perfil `administrador` (013b, RN-23). Diretor, administrativo e tráfego veem a lista, mas não o botão, e recebem 403 nas rotas da importação; `manutencao`, `motorista` e `cliente` recebem 403 (013a, RN-11). _(fonte: 013b, RN-23; 012, RN-1 e RN-2)_
- **RN-3** **As importações de ônibus e de motoristas são separadas:** "Últimas importações" da lista de motoristas mostra só as de motoristas, e a da frota só as de ônibus. _(fonte: [HIPÓTESE])_

**Colunas**
- **RN-4** **Campos do sistema:**

  | Grupo | Campo | Obrigatório |
  |---|---|---|
  | Motorista | Nome completo, CPF, Telefone, Número da CNH, Categoria da CNH | sim |
  | Motorista | Admissão | não |
  | Documentos | "Validade: <tipo>", um por tipo **ativo** de dono motorista da empresa (na IML: CNH, Curso de transporte coletivo, Exame toxicológico) | não |

  **Não há bloco "Para as linhas sem essa informação":** a categoria da CNH não tem valor padrão (013b, RN-12, "sem valor inicial"). Arquivos de documento (inclusive o laudo do exame) não se importam. _(fonte: 013b, RN-12 e RN-14; 011b)_
- **RN-5** **Sugestão automática** (como a 012, RN-10):

  | Campo | Títulos reconhecidos |
  |---|---|
  | Nome completo | nome, nome completo, motorista |
  | CPF | cpf |
  | Telefone | telefone, celular, fone, whatsapp |
  | Número da CNH | cnh, nº da cnh, número da cnh, registro da cnh |
  | Categoria da CNH | categoria, cat, cat., categoria da cnh |
  | Admissão | admissão, data de admissão |
  | Validade: <tipo> | como na 012, RN-10 (ex.: "Validade CNH", "Vencimento exame toxicológico") |

  _(fonte: [HIPÓTESE], a revisar com a planilha do diretor, 012 P-7)_
- **RN-6** **Amostras sem dado sensível:** na tabela de ligação, qualquer amostra que tenha **só números e pontuação, com 9 dígitos ou mais**, aparece mascarada, mostrando só os 4 últimos dígitos (ex.: `*******8900`). A máscara é feita **no servidor**, antes de a amostra sair, independentemente da ligação escolhida, então nenhum CPF, CNH ou telefone completo volta da API. _(fonte: 013a, RN-5 e RN-10; HANDOFF §6, regra 12; regra dos 9 dígitos: [HIPÓTESE], para não depender de qual coluna o usuário ligou)_

**Conferir**
- **RN-7** **Como cada valor é lido** (as regras de validade são as da 013b, RN-14):

  | Campo | Aceita |
  |---|---|
  | Nome completo | texto; espaços nas pontas e repetidos são limpos (013b, RN-14) |
  | CPF | com ou sem pontuação; texto ou número da célula; com 9 ou 10 dígitos, completado com zeros à esquerda até 11 (o Excel tira os zeros do começo) |
  | Telefone | com ou sem parênteses, espaço e hífen; texto ou número da célula |
  | Número da CNH | só dígitos, texto ou número da célula; com 9 ou 10 dígitos, completado com zeros à esquerda até 11 |
  | Categoria da CNH | D, E, e também **AD → D** e **AE → E**, sem diferenciar maiúsculas |
  | Admissão e validades | como as validades da 012 (RN-12) |

  _(fonte: 013b, RN-14; zeros à esquerda: [HIPÓTESE], como o RENAVAM na 011c; AD e AE: decisão da coordenação, P-1)_
- **RN-8** **Situação de cada linha**, como a 012 (RN-13), com a chave pelo **CPF**:
  - **Novo:** o CPF não existe na empresa e a linha não tem erro;
  - **Já cadastrado:** o CPF já existe na empresa, ativo ou desativado. **Nada muda** nesse cadastro (012, RN-16). As diferenças aparecem pelo nome do campo ("Nome", "Telefone", "Número da CNH", "Validade da CNH (planilha 20/10/2027; sistema 20/10/2026)"), **sem mostrar CPF, CNH nem telefone** de nenhum dos lados: "Já cadastrado. A planilha tem outro valor em: Telefone e Validade da CNH (planilha 20/10/2027; sistema 20/10/2026). Nada muda: para corrigir, use “Editar” na ficha.";
  - **Com erro:** as mensagens da 013b (RN-15), com o nome do campo na frente quando não o diz, e mais "Categoria da CNH: use D ou E", "Admissão: a admissão não pode ser depois de hoje" e as de validade da 012 (RN-14). Número da CNH de **outro** motorista da empresa: "Esta CNH já é de Rogério Campos." (013b, RN-15). Repetidos na planilha: "CPF repetido na planilha (linhas 3 e 7)." e "CNH repetida na planilha (linhas 3 e 7).", sem os números.

  _(fonte: 013b, RN-14 e RN-15; chave pelo CPF: decisão da coordenação, P-2)_
- **RN-9** **Lista do passo 3:** colunas **Linha · Nome · CPF** (mascarado como na ficha, `***.456.789-**`; "—" se inválido) **· Situação · O que acontece**. Nos novos, "O que acontece" mostra "Sem data: curso de transporte coletivo" e, com documento obrigatório vencido, **"Vai entrar como “Não pode dirigir”: exame toxicológico venceu em 20/09/2026."**. O resumo troca o aviso "vai entrar parado por documento" por **"1 vai entrar como “Não pode dirigir”"** (laranja). _(fonte: 011b, RN-6 e quadro "Não pode dirigir"; 012, RN-17)_
- **RN-10** **Nenhum CPF ou número da CNH completo** aparece em resposta da API, mensagem de erro, log, registro da importação ou histórico. A tela nunca os recebe completos: nem nas amostras (RN-6), nem na conferência (RN-9). _(fonte: 013a, RN-10; 013b, RN-16)_

**Importar e registro**
- **RN-11** **Ao importar:** cada motorista novo é cadastrado como pelo painel (013b e 011c, RN-12), com as validades informadas, numa gravação só para todos os novos (012, RN-18). O aviso: "2 motoristas cadastrados pela planilha motoristas-lessa-exemplo.xlsx. 2 linhas com erro ficaram de fora.". _(fonte: 012, RN-19; 013b, RN-17)_
- **RN-12** **Registro da importação** (012, RN-20), com estas diferenças por causa da LGPD:
  - as linhas com erro guardam **só o nº da linha e as mensagens**, sem nome, CPF, CNH nem telefone;
  - os cadastrados, pelo id.

  Em "Últimas importações", o detalhe mostra os cadastrados pelo **nome** (lido do cadastro, com link para a ficha) e as linhas com erro pelo número e pelas mensagens. _(fonte: [HIPÓTESE], minimização: quem tem erro não entrou no sistema e não deve ficar guardado fora dele)_
- **RN-13** **Histórico de cada motorista cadastrado:** "Fez o cadastro pela importação da planilha motoristas-lessa-exemplo.xlsx" (013b, RN-9, com a origem), e as entradas dos documentos informados ("CNH — validade informada: 15/08/2030") logo acima, com o mesmo autor e horário (011c, RN-14). CPF e número da CNH continuam `@Sensivel` (013b, RN-24). _(fonte: 013b, RN-24; 011c, RN-14; 012, RN-22)_
- **RN-14** Os importados entram na lista, nos contadores, na ficha, no estado "Pode dirigir" / "Não pode dirigir", na Home e nos alertas **sem regra própria da importação** (012, RN-23). _(fonte: 011b; ADR-027)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (fuso `America/Sao_Paulo`). Dados: seed local da IML com os 31 motoristas (013a) e os documentos deles (011b). "A admin" é `marcela.bastos@exemplo.com.br`. "A planilha de exemplo" é `motoristas-lessa-exemplo.xlsx` ("Dados de teste").

- **CA-1** (botão e permissão) Dado a admin na lista de motoristas, Então o cabeçalho tem "Importar planilha" à esquerda de "Novo motorista". Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br` e `julio.ramos@exemplo.com.br`, Quando abrem a lista, Então o botão não aparece, e as rotas da importação de motoristas respondem 403 em `ProblemDetail` pt-BR. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Então as mesmas rotas respondem 403.
- **CA-2** (separadas da frota) Dado a importação de ônibus da 012 feita (CA-14 de lá), Quando a admin abre "Importar planilha" na lista de motoristas, Então "Últimas importações" mostra "Nenhuma importação feita ainda.". Quando abre o da frota, Então a importação de ônibus continua lá.
- **CA-3** (ligação) Dado a planilha de exemplo no passo 2, Então as sugestões são: Nome → Nome completo, CPF → CPF, Celular → Telefone, CNH → Número da CNH, Cat. → Categoria da CNH, Admissão → Admissão, Validade CNH → Validade: CNH; Toxicológico e Curso → Não importar. Não há o bloco "Para as linhas sem essa informação". Quando a admin liga "Toxicológico" a "Validade: Exame toxicológico" e "Curso" a "Validade: Curso de transporte coletivo", Então "Continuar" fica habilitado.
- **CA-4** (amostras mascaradas) Dado o passo 2 do CA-3, Então as amostras das colunas CPF, Celular e CNH aparecem como `*******` seguido dos 4 últimos dígitos, e a resposta da API desse passo não contém `12345678909`, `98765432100`, `12345678900` nem `31988776655`. As colunas Nome, Cat. e as datas aparecem como estão.
- **CA-5** (resumo e linhas) Dado o CA-3, Quando a admin clica em "Continuar", Então o passo 3 mostra "2 motoristas novos", "3 já cadastrados", "2 linhas com erro", "1 com documento sem data — completar depois" e "1 vai entrar como “Não pode dirigir”", e:

  | Linha | Nome | CPF | Situação | O que acontece |
  |---|---|---|---|---|
  | 7 | Joana Ribeiro | — | × Com erro | "CPF inválido. Confira os números.; Categoria da CNH: use D ou E" |
  | 8 | Marcos Teles | `***.222.333-**` | × Com erro | "Esta CNH já é de Rogério Campos." |
  | 5 | Lívia Moreira | `***.456.789-**` | + Novo | "Sem data: curso de transporte coletivo" |
  | 6 | Otávio Prado | `***.654.321-**` | + Novo | "Vai entrar como “Não pode dirigir”: exame toxicológico venceu em 20/09/2026." |
  | 2 | Rogério Campos | mascarado | = Já cadastrado | "Já cadastrado, sem mudança." |
  | 3 | Hélio Correia | mascarado | = Já cadastrado | "Já cadastrado, sem mudança." |
  | 4 | Sabrina Silva | mascarado | = Já cadastrado | "Já cadastrado. A planilha tem outro valor em: Validade da CNH (planilha 20/10/2027; sistema 20/10/2026). Nada muda: para corrigir, use “Editar” na ficha." |

  A resposta da API e o log não contêm nenhum CPF nem número da CNH completo.
- **CA-6** (valores aceitos) Dado uma planilha criada no teste, Quando é conferida, Então são lidos sem erro: o CPF de Rogério Campos (`009.339.907-31`) como número da célula, `933990731`, que é completado com zeros à esquerda e reconhecido como "já cadastrado"; telefone `31988776655` como número, categorias `d`, `AD` (vira D) e `AE` (vira E), admissão como célula de data. E dão erro: categoria `B` ("Categoria da CNH: use D ou E"), telefone `8877-6655` (sem DDD, a mensagem da 013b), admissão `07/10/2026` ("Admissão: a admissão não pode ser depois de hoje"), duas linhas com o mesmo CPF ("CPF repetido na planilha (linhas N e M).", sem o número).
- **CA-7** (importar) Dado o CA-5, Quando a admin clica em "Importar 2 motoristas", Então aparece "2 motoristas cadastrados pela planilha motoristas-lessa-exemplo.xlsx. 2 linhas com erro ficaram de fora."; a lista mostra Lívia Moreira com "✓ Pode dirigir" e Otávio Prado com "■ Não pode dirigir" e "exame toxicológico venceu em 20/09", com a categoria D; o contador passa a 33 motoristas; Sabrina Silva continua com a CNH em 20/10/2026, e nenhum dos 3 já cadastrados ganhou entrada no histórico.
- **CA-8** (ficha e histórico) Dado o CA-7, Quando a admin abre a ficha de Otávio Prado, Então ela mostra CPF `***.654.321-**` e Número da CNH `*******3322`, a aba Documentos com CNH 10/05/2029, curso 30/06/2027 e exame "vencido há 16 dias", e o histórico "Marcela Bastos · 06/10/2026, 06:40" com "Fez o cadastro pela importação da planilha motoristas-lessa-exemplo.xlsx" e, logo acima, as três entradas "— validade informada". A entrada de criação gravada tem CPF e CNH como sensíveis, sem `98765432100` nem `55544433322`.
- **CA-9** (todos ou nenhum e mudança no meio) Dado o passo 3 do CA-5 aberto, Quando um segundo `administrador` da IML, criado no teste, cadastra Lívia Moreira pelo painel antes de a admin importar, Então a API responde 409, nada é gravado (Otávio também não), e o passo 3 volta atualizado, com Lívia em "já cadastrado" e a mensagem "O cadastro de motoristas mudou desde a conferência. Confira de novo antes de importar." (no lugar do texto da frota da 012, RN-19).
- **CA-10** (registro sem dado pessoal das linhas com erro) Dado o CA-7, Quando se consulta o banco, Então o registro da importação tem o autor, a hora, o arquivo, 7 linhas lidas, 2 cadastrados, 3 já cadastrados, 2 com erro, os ids de Lívia e Otávio e as linhas 7 e 8 só com o número e as mensagens, sem "Joana Ribeiro", "Marcos Teles", CPF, CNH nem telefone. Quando a admin abre o detalhe em "Últimas importações", Então vê "Lívia Moreira" e "Otávio Prado" com link para a ficha e as linhas 7 e 8 com as mensagens. O storage de arquivos não ganhou objeto.
- **CA-11** (isolamento) Dado as empresas A e B, criadas no teste, e A com Rogério Campos, Quando um `administrador` de B importa uma planilha com o CPF e a CNH de Rogério, Então a linha aparece como "+ Novo" em B e é cadastrada em B, e nenhuma mensagem menciona o cadastro de A. O `administrador` de B não vê as importações de motoristas de A, e o detalhe com o id de uma delas responde 404.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2); layout próprio (o modal é o da 012, CA-24 de lá).

## Dados de teste
- **Planilha de exemplo `motoristas-lessa-exemplo.xlsx`**, gerada pelo próprio teste (fictícia), aba "Motoristas". Cabeçalho na linha 1: **Nome · CPF · Celular · CNH · Cat. · Admissão · Validade CNH · Toxicológico · Curso**.

  | Linha | Conteúdo | Usado em |
  |---|---|---|
  | 2 | **Rogério Campos**, com os dados e as validades do seed (013a e 011b), inclusive o exame vencido em 05/10/2026 | já cadastrado: CA-5, CA-7 |
  | 3 | **Hélio Correia** (`mot_025`), igual ao seed | CA-5 |
  | 4 | **Sabrina Silva** (`mot_018`), igual ao seed, menos a Validade CNH: 20/10/2027 (no sistema, 20/10/2026) | diferença: CA-5, CA-7 |
  | 5 | Lívia Moreira · `123.456.789-09` · `31 98877-6655` · `12345678900` · D · 01/10/2026 · 15/08/2030 · 01/09/2027 · (vazio) | novo com sem data: CA-4, CA-5, CA-7, CA-9 |
  | 6 | Otávio Prado · `98765432100` (célula numérica) · `31977665544` · `55544433322` · AD · 15/03/2024 · 10/05/2029 · 20/09/2026 · 30/06/2027 | novo "Não pode dirigir": CA-4, CA-5, CA-7, CA-8 |
  | 7 | Joana Ribeiro · `123.456.789-00` (verificador errado) · `31 96655-4433` · `11122233344` · B · · 01/02/2030 · 01/02/2027 · 01/02/2027 | erros: CA-5, CA-10 |
  | 8 | Marcos Teles · `111.222.333-96` · `31 95544-3322` · o número da CNH de Rogério Campos no seed · E · · 01/03/2030 · 01/03/2027 · 01/03/2027 | CNH de outro: CA-5, CA-10 |

  Lívia Moreira usa os dados da 013b (CA-5 de lá); os demais nomes e números (CPF `987.654.321-00` e `111.222.333-96`, com verificador válido; CNH `55544433322` e `11122233344`) são inventados e não existem na massa. Para o CA-6, uma planilha de valores aceitos e recusados, gerada pelo teste.
- **Seed local da IML:** 31 motoristas (013a), documentos (011b). A massa `dados-ficticios.json` **não muda**.
- **Usuários** do seed: Marcela Bastos ("a admin"); Sr. Lessa, Patrícia Moura e Júlio Ramos (CA-1); Edson Pires e Renata Duarte (CA-1).
- **Criados pelo próprio teste:** o segundo `administrador` (CA-9), o usuário de perfil motorista (CA-1), as empresas A e B (CA-11).

## Fora do escopo
- **Atualizar motoristas já cadastrados** pela planilha (RN-8).
- **Anexar arquivos** de CNH, curso e laudo pela importação.
- **Criar usuário** de acesso para o motorista (fase 2, 013a RN-4).
- **Jornada, afastamentos e ausências** (015).
- Tudo o que a 012 deixa de fora (desfazer, guardar o arquivo, baixar as linhas com erro, .xls e .ods, celular).

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Na planilha, a categoria costuma vir como "AD" ou "AE" (a CNH com moto e ônibus). O cadastro só aceita D ou E (013b). Lemos "AD" como D e "AE" como E? — quem responde: Isabela. **Recomendação:** sim; recusar obrigaria a editar quase todas as linhas da planilha. O cadastro continua guardando só D ou E. **Decisão da coordenação (10/10/2026, plano-acelerado §9):** segue a recomendação (RN-7). Outras categorias ("B", "C") continuam como erro.
- [x] **P-2** (bloqueante? não) O motorista "já cadastrado" é reconhecido pelo **CPF**? — quem responde: Isabela. **Recomendação:** sim; o CPF é único na empresa (013a, RN-3) e não muda, e o nome pode vir escrito de outro jeito. **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-8).
- [x] **P-3** (bloqueante? não) Guardar o nome das linhas com erro no registro da importação? — quem responde: Isabela. **Recomendação:** não; só o nº da linha e as mensagens, porque essas pessoas não entraram no sistema. **Decisão da coordenação (10/10/2026):** segue a recomendação (RN-12).

## Notas do analista
- **Tamanho estimado:** P/M, 1,5 a 2 dias, com a 012 pronta: campos e leitura do motorista (0,5), máscara das amostras e da conferência (0,5), "Não pode dirigir" no resumo e o registro sem dado pessoal (0,5), testes (0,5).
- **Ordem:** depois da 012. Se a 012 ainda não estiver mergeada, esta não começa.
- **Corte, se apertar:** as categorias AD e AE (P-1) e o completar com zeros do CPF e da CNH (RN-7) podem sair; nesse caso, a planilha precisa vir com D ou E e com os 11 dígitos.
- **Risco:** a planilha real pode não ter CPF ou CNH de todos os motoristas. Como os dois são obrigatórios no cadastro (013b, RN-14), essas linhas ficam com erro. Se a planilha do diretor (012, P-7) mostrar que isso é comum, a solução é rever a obrigatoriedade na 013b, e não aqui.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Reaproveita o módulo `importacao` da 012** (leitura, ligação, conferência com assinatura, 409, gravação em bloco, registro e rotas `/api/importacoes/{oQue}`). O módulo ganha três pontos de extensão com padrão neutro em `ImportadorDePlanilha`, para a frota continuar igual: `amostra` (a máscara das amostras do passo 2, RN-6), `registraIdentificacaoDosErros` (as linhas com erro guardadas só com o nº e as mensagens, RN-12) e `noDetalhe` (os cadastrados lidos do cadastro para o detalhe, RN-12).
- **Motoristas:** `motoristas.internal.ImportacaoDeMotoristas` implementa o importador `motoristas` (campos, sugestões, leitura do CPF e da CNH com zeros à esquerda, AD/AE, conferência pelo CPF, CNH de outro motorista, repetidos, "Não pode dirigir" e a gravação com os documentos pela `aplicarNoCadastro`, com `Auditoria.comDetalhe` para a planilha no histórico). As regras e mensagens do cadastro saem do `ServicoDeMotoristas` sem lançar exceção (`regras`) e a gravação de um novo já conferido vira `gravarNovo`, como na frota.
- **Sem migração:** o registro usa a tabela `importacao` da V46 (`o_que = 'motoristas'`). A V57 reservada não é usada. Um parágrafo na ADR-031 (RN-1, RN-26 da 012), sem ADR nova.
- **Tela:** "Importar planilha" no cabeçalho e no estado vazio da lista de motoristas (só administrador), `motoristas/importacao-de-motoristas.ts` com os textos, o modal da 012 sem o bloco "Para as linhas sem essa informação" quando não há padrões e sem identificação nas linhas com erro do detalhe; histórico "Fez o cadastro pela importação da planilha …".
- **Riscos:** CPF, CNH ou telefone completos escaparem em amostra, mensagem, registro ou log (testes procuram os números em todas as respostas e na saída); a ordem das mensagens e o texto das diferenças dos já cadastrados.
## Notas do dev
Branch: `demanda/012b-importar-planilha-de-motoristas`. Sem migração (a V57 reservada não foi usada): o registro é a tabela `importacao` da V46, com `o_que = 'motoristas'`. Sem ADR nova: um parágrafo na ADR-031 (RN-1).

**Como testar manualmente**
1. Entre como `marcela.bastos@exemplo.com.br` (seed local) e abra Cadastros › Motoristas: "Importar planilha" fica à esquerda de "Novo motorista". Com `diretor.lessa@exemplo.com.br`, o botão não aparece.
2. Monte no Excel a planilha da seção "Dados de teste" (cabeçalho Nome · CPF · Celular · CNH · Cat. · Admissão · Validade CNH · Toxicológico · Curso; linhas 2 a 4 com Rogério Campos, Hélio Correia e Sabrina Silva do seed; 5 a 8 como na tabela). O teste `ImportacaoDeMotoristasComOSeedTest.exemplo()` gera a mesma planilha.
3. Arraste o arquivo: no passo 2, CPF, Celular e CNH aparecem como `*******` e os 4 últimos dígitos, e não há o bloco "Para as linhas sem essa informação". Ligue "Toxicológico" a "Validade: Exame toxicológico" e "Curso" a "Validade: Curso de transporte coletivo" e clique em "Continuar": 2 novos, 3 já cadastrados, 2 linhas com erro, "1 vai entrar como “Não pode dirigir”".
4. Clique em "Importar 2 motoristas": o aviso "2 motoristas cadastrados pela planilha …. 2 linhas com erro ficaram de fora.", a lista com 33 motoristas e Otávio Prado em "Não pode dirigir". O histórico dele diz "Fez o cadastro pela importação da planilha …", com as três validades logo acima.
5. Reabra o modal: "Últimas importações" mostra a importação; o detalhe traz Lívia Moreira e Otávio Prado (com link para a ficha) e as linhas 7 e 8 só com o número e as mensagens. Na lista de ônibus, a importação de motoristas não aparece.

**Decisões**
- **Reaproveitamento da 012:** `motoristas.internal.ImportacaoDeMotoristas` implementa `ImportadorDePlanilha` (`oQue = motoristas`); o módulo `importacao` ganhou três métodos `default` (neutros para a frota): `amostra` (máscara das amostras, RN-6), `registraIdentificacaoDosErros` (RN-12) e `noDetalhe` (nomes lidos do cadastro, RN-12). As regras e mensagens do cadastro saem de `ServicoDeMotoristas.regras` (sem lançar) e a gravação de um novo de `ServicoDeMotoristas.gravarNovo`, os mesmos do painel.
- **Máscara das amostras (RN-6):** vale para valores com só dígitos, espaço e `. , - / ( ) +` e 9 dígitos ou mais; o resultado é sempre `*******` e os 4 últimos dígitos. Datas (8 dígitos) e textos com letras saem como estão.
- **CPF na conferência:** mascarado como na ficha (`***.456.789-**`); CPF inválido vai vazio, e a tela mostra "—".
- **Categoria:** vazia ou fora de D, E, AD e AE dá "Categoria da CNH: use D ou E" (a demanda só dá o texto para o valor inválido; o "Escolha a categoria da CNH" do painel não faz sentido na planilha).
- **Mensagem da planilha acima de 5 MB:** "A planilha passa de 5 MB. Apague as colunas que não são dos motoristas ou envie um CSV." [HIPÓTESE: a RN-1 só troca o texto de "nenhuma linha"; o "da frota" não faz sentido aqui].
- **Já cadastrado:** só as células com valor nas colunas ligadas são comparadas. Nome, Telefone e Número da CNH entram só pelo nome; Categoria da CNH, Admissão e as validades com os valores ("Validade da CNH (planilha 20/10/2027; sistema 20/10/2026)"), juntas com "e" como no exemplo da RN-8. O artigo de "Validade da/do <tipo>" sai da primeira palavra do tipo (feminino quando termina em "a", "ção" ou "dade", e a CNH), porque os nomes dos tipos são configuráveis. Desativado: "Já cadastrado (desativado). Nada muda.", como na 012.
- **Repetidos:** o CPF repetido vale para todas as linhas (é a chave); a CNH repetida e a CNH de outro motorista são conferidas só entre as linhas que seriam novas, como placa e RENAVAM na 012. Novo sem aviso: "Vai ser cadastrado.", como na 012.
- **Modal da 037c (merge da main):** o modal ficou no design novo (sem barra de passos, "Colunas encontradas" com o primeiro exemplo e os três no título, resumo em faixas). Os motoristas têm o título "Importar planilha de motoristas", a faixa "1 sem data de documento · completar depois" (como a frota) e "1 vai entrar como “Não pode dirigir”" no lugar do "parado". As amostras continuam mascaradas pela API.
- **Perguntas não bloqueantes:** P-1 a P-3 seguem a decisão já registrada (recomendação do analista).
- **CA-8 (hora no histórico):** como na 012, o histórico grava com `Instant.now()` (ADR-019); o teste confere o autor e a ordem, e o relógio da demo só no registro da importação (CA-10).

**Testes por critério**
- CA-1: `ImportacaoDeMotoristasComOSeedTest.ca1_*` (5 rotas × diretor, administrativo, tráfego, manutenção, cliente e um motorista criado no teste → 403 em ProblemDetail pt-BR) e `lista-de-motoristas-012b.spec.ts` (botão para a admin; diretor, administrativo e tráfego sem o botão).
- CA-2: `ImportacaoDeMotoristasComOSeedTest.ca2_*` e `modal-de-importacao-012b.spec.ts` (CA-2).
- CA-3: `ImportacaoDeMotoristasComOSeedTest.ca3_ca4_*` e `modal-de-importacao-012b.spec.ts` (CA-3, sem o bloco de padrões).
- CA-4: `ImportacaoDeMotoristasComOSeedTest.ca3_ca4_*` (a resposta da leitura sem os números), `ValoresDaPlanilhaDeMotoristasTest.ca4_*` e `modal-de-importacao-012b.spec.ts` (CA-4).
- CA-5: `ImportacaoDeMotoristasComOSeedTest.ca5_*` (resumo, as 7 linhas, a resposta e o log sem CPF nem CNH), `ValoresDaPlanilhaDeMotoristasTest.ca5_*` e `modal-de-importacao-012b.spec.ts` (CA-5).
- CA-6: `ImportacaoDeMotoristasComOSeedTest.ca6_*` e `ValoresDaPlanilhaDeMotoristasTest.ca6_*`.
- CA-7: `ImportacaoDeMotoristasComOSeedTest.ca7_ca8_ca10_*` e `lista-de-motoristas-012b.spec.ts` (CA-7, recarregar e o aviso).
- CA-8: `ImportacaoDeMotoristasComOSeedTest.ca7_ca8_ca10_*` (ficha, documentos, histórico e CPF e CNH sensíveis na entrada de criação) e `lista-de-motoristas-012b.spec.ts` (CA-8, texto do histórico).
- CA-9: `ImportacaoDeMotoristasComOSeedTest.ca9_*` e `modal-de-importacao-012b.spec.ts` (CA-9).
- CA-10: `ImportacaoDeMotoristasComOSeedTest.ca7_ca8_ca10_*` (registro no banco sem nome, CPF, CNH nem telefone das linhas com erro; detalhe com os nomes; sem arquivo no storage) e `modal-de-importacao-012b.spec.ts` (CA-10).
- CA-11: `ImportacaoDeMotoristasApiTest.ca11_*` (pela API e por query no contexto de B).
- Os testes da 012 (`ImportacaoComOSeedTest`, `ImportacaoApiTest`, `modal-de-importacao.spec.ts`) continuam passando com os pontos de extensão.

**Débitos técnicos**
- Corrida com o painel durante a gravação (o banco recusa o CPF repetido) vira 409, como na 012; o aviso de violação de unicidade que o driver do banco escreve no log pode conter o valor da chave. O mesmo vale para o painel da 013b; fica para uma demanda de logs.
- Sem ponta a ponta próprio da importação (a 012 também não tem): o fluxo do modal é coberto pelos testes de componente e de integração.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
