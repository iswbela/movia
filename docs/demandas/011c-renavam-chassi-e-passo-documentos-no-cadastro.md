---
id: 011c
titulo: Informar RENAVAM, chassi e documentos ao cadastrar ou editar ônibus e motoristas
status: concluida
prioridade: MVP
depende_de: [011a, 011b]
telas: ["Cadastros-Onibus.dc.html (painel Novo ônibus / Editar: barra de passos e passo Documentos)", "Cadastros-Onibus.dc.html (ficha, Resumo: RENAVAM e Chassi na grade de dados)", "Cadastros-Onibus.dc.html (padrão do painel, aplicado ao motorista como na 013b)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-08
---

# 011c — Informar RENAVAM, chassi e documentos ao cadastrar ou editar ônibus e motoristas

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Com a 011a e a 011b, os documentos aparecem na ficha e são renovados um a um pela aba Documentos. Mas quem cadastra um ônibus ou um motorista novo ainda precisa salvar o cadastro e depois abrir a aba para informar cada documento. E uma validade digitada errada só se corrige com outra renovação, que deixa duas entradas no histórico (011a, "Fora do escopo"). O design resolve isso com o **passo Documentos** do painel Novo / Editar: "Informe a validade e anexe o arquivo de cada documento. Pode pular e completar depois: o ônibus entra com o aviso “sem data”."

Esta é a terceira das três demandas da linha 011 (ver 011a, "Contexto e problema"). Ela também entrega o que a 006 deixou para Documentos:
- **006, P-4 (resposta da Isabela):** "RENAVAM e chassi entram com Documentos", porque vêm do CRLV, com a máscara e o "Mostrar" com registro de leitura;
- **006, RN-16:** o painel tem "um passo só ('Dados')", porque os passos Documentos e Fotos "entram com a 011 e com as fotos".

O mecanismo do "Mostrar" já existe (ADR-020, 013a), e o padrão de editar um dado mascarado ("Trocar" / "Manter o atual") também (013b, RN-13).

**Tela de referência.** No projeto do sistema do editor de design (ADR-011), `Cadastros-Onibus.dc.html` tem:
- o painel com a barra de passos "1. Dados", "2. Documentos" e "3. Fotos", os botões "Continuar", "Voltar" e "Pular e completar depois", e a dica "2 documentos sem data — pode completar depois.";
- no passo Documentos, uma linha por documento: nome, campo de validade e o botão "Anexar arquivo", que vira "✓ arquivo anexado";
- na ficha, os dados "RENAVAM" (`•••••••1234`) e "Chassi" (`9BM••••••••123456`).

O painel do motorista não tem design: segue o do ônibus, como na 013b.

## Objetivo
O admin da empresa informa RENAVAM, chassi e as validades e arquivos dos documentos no mesmo painel em que cadastra ou edita o ônibus, e informa os documentos do motorista no painel do motorista. Ele corrige uma validade digitada errada sem registrar uma renovação falsa. Todos os perfis da gestão veem RENAVAM e chassi mascarados na ficha do ônibus e, ao clicar em "Mostrar", veem o número completo, com a leitura registrada.

## Histórias
- Como admin da empresa, quero cadastrar um ônibus novo já com o CRLV e o seguro, para ele não nascer com "sem data".
- Como admin da empresa, quero corrigir uma validade que digitei errado, para o histórico mostrar uma correção, e não uma renovação que não aconteceu.
- Como administrativo, quero ver o RENAVAM completo de um ônibus quando preciso preencher um documento, sabendo que essa consulta fica registrada.
- Como diretor, quero que RENAVAM e chassi não fiquem expostos na tela para qualquer um.

## Regras de negócio

**RENAVAM e chassi**
- **RN-1** **RENAVAM** e **chassi** são dados do **ônibus**, opcionais. Vêm do CRLV, mas não mudam quando o CRLV é renovado, por isso não ficam no documento. _(fonte: 006, P-4; design, `facts` da ficha; dados do ônibus e não do documento: decisão do analista)_
- **RN-2** **Validação:**

  | Campo | Regra |
  |---|---|
  | RENAVAM | digitado com ou sem pontos, hífen e espaço; com 9, 10 ou 11 dígitos, completado com zeros à esquerda até 11; **dígito verificador** válido (cálculo padrão do RENAVAM); recusa os 11 dígitos iguais; **único na empresa**, contando os desativados |
  | Chassi | 17 caracteres, só letras e números, **sem I, O e Q**; guardado em maiúsculas, sem espaços; **único na empresa**, contando os desativados. Sem conferência de dígito verificador |

  | Caso | Mensagem (sob o campo) |
  |---|---|
  | RENAVAM inválido (tamanho, verificador ou dígitos iguais) | "RENAVAM inválido. Confira os números." |
  | Chassi inválido | "O chassi tem 17 letras e números, sem I, O e Q." |
  | RENAVAM repetido | "Este RENAVAM já é do ônibus 1009." |
  | RENAVAM repetido, desativado | "Este RENAVAM já é do ônibus 1008 (desativado)." |
  | Chassi repetido | "Este chassi já é do ônibus 1009." |
  | Chassi repetido, desativado | "Este chassi já é do ônibus 1008 (desativado)." |

  As mensagens de formato aparecem ao sair do campo e ao tentar salvar. **As de repetido só aparecem depois de salvar**, vindas da API, porque a tela não conhece os números completos dos outros ônibus (como CPF e CNH na 013b, RN-15). A unicidade é garantida pelo banco. _(fonte: 006, RN-18 e RN-21, aplicadas aos dois campos; 9 e 10 dígitos e sem verificador no chassi: [HIPÓTESE]; textos: [HIPÓTESE])_
- **RN-3** **Máscaras**, feitas no servidor:

  | Dado | Máscara | Exemplo (1009 do seed) |
  |---|---|---|
  | RENAVAM | mostra só os 4 últimos dígitos | `*******0090` |
  | Chassi | mostra os 3 primeiros e os 6 últimos caracteres | `9MV********001009` |

  O valor completo **nunca** sai na lista, na ficha nem no formulário de edição; só pela rota de "Mostrar", um campo por chamada. A lista de ônibus não mostra RENAVAM nem chassi, nem mascarados. _(fonte: HANDOFF §6, regra 12; design, `facts` "•••••••1234" e "9BM••••••••123456"; 013a, RN-5 e RN-6)_
- **RN-4** **Ficha, aba Resumo:** na grade de dados da 006, depois de "Km atual", entram **"RENAVAM"** e **"Chassi"**, mascarados, cada um com o botão **"Mostrar"** (rótulos acessíveis "Mostrar RENAVAM" e "Mostrar chassi"), igual ao da 013a (RN-8):
  - o valor completo aparece formatado, e o botão vira "Ocultar"; "Ocultar" não chama o servidor;
  - cada "Mostrar" é uma leitura nova, registrada por `LeiturasSensiveis` antes de o valor sair, com falha fechada e `Cache-Control: no-store` (ADR-020);
  - as leituras **não aparecem** no "Histórico de alterações" (013b, P-2);
  - sem valor informado: "—", sem botão;
  - se a chamada falhar: o campo continua mascarado, com "Não foi possível mostrar agora. Tente de novo." abaixo.

  _(fonte: design, `facts`; 013a, RN-8 a RN-10; ADR-020)_
- **RN-5** **Quem pode "Mostrar":** todos os perfis que veem a ficha do ônibus (administrador, diretor, administrativo, tráfego e manutenção), como o CPF e a CNH para quem vê motoristas (013a, resposta da Isabela à P-3, "por enquanto"). `motorista` e `cliente` recebem 403, sem registro. _(fonte: 013a, P-3, aplicada ao ônibus; 006, RN-24; decisão de 08/10/2026 (P-3))_
- **RN-6** RENAVAM e chassi são **campos sensíveis** do histórico (`@Sensivel`, 003 RN-8): o histórico mostra "RENAVAM: valor alterado" e "Chassi: valor alterado", sem valores. Nenhuma resposta de erro nem o log repetem os valores digitados. _(fonte: 003, RN-8; 013b, RN-16)_

**Passo Documentos no painel do ônibus**
- **RN-7** O painel "Novo ônibus" / "Editar o ônibus 1009" ganha a **barra de passos** do design, com **dois passos**: "1. Dados" e "2. Documentos" (o passo "3. Fotos" fica para a demanda das fotos).
  - No passo Dados, o botão principal é **"Continuar"**. Com erro, aparecem as mensagens da 006 e "Corrija os campos marcados para continuar.", e o passo não muda.
  - No passo Documentos, os botões são **"Voltar"** (volta ao passo Dados, sem perder nada) e **"Salvar ônibus"** (novo) ou **"Salvar alterações"** (editar).
  - Clicar no nome de um passo leva a ele; o passo Documentos só abre com os dados válidos.
  - **Não há "Pular e completar depois"**: sem o passo Fotos, "Salvar" no passo Documentos já faz isso.
  - Esc continua valendo "Cancelar" (006, RN-16).

  _(fonte: design, `steps`, `go1` e os botões do painel; sem "Pular": [HIPÓTESE])_
- **RN-8** **Conteúdo do passo Documentos do ônibus:**
  - o texto: "Informe a validade e anexe o arquivo de cada documento. Pode completar depois: o ônibus entra com o aviso “sem data”.";
  - o bloco **"Do CRLV"**, com RENAVAM e Chassi (RN-2). No novo, os campos vêm vazios. No editar, um campo já preenchido aparece **mascarado, só para leitura**, com **"Trocar"**: "Trocar" esvazia o campo para digitar o valor novo e mostra "Manter o atual", que volta à máscara. Abrir o editar **não** gera leitura, e o formulário nunca recebe os valores completos (013b, RN-13);
  - **uma linha por tipo ativo** de dono veículo, na ordem do catálogo (011a, RN-4), com o nome ("(opcional)" se não for obrigatório), o campo **"Validade"** (`dd/mm/aaaa`) e o arquivo:

    | Caso | O que a linha mostra |
    |---|---|
    | Sem arquivo | botão "Anexar arquivo" |
    | Arquivo escolhido agora | "✓ <nome do arquivo>", em verde, com "Trocar arquivo" |
    | Editar, com arquivo de tipo comum | "Arquivo atual: <nome do arquivo>" e "Substituir arquivo" |
    | Editar, com arquivo de tipo com abertura registrada | "Arquivo protegido" e "Substituir arquivo". O arquivo **não abre pelo painel**: só pela aba Documentos, com o registro (011a, RN-26) |

  - na área dos botões, a dica do design: "1 documento sem data — pode completar depois." ou "3 documentos sem data — pode completar depois.", contando só os tipos obrigatórios.

  RENAVAM e chassi ficam no passo Documentos, e não no passo Dados, porque vêm do CRLV: decisão de 08/10/2026 (P-1). _(fonte: design, passo 2 do painel; 013b, RN-13; 011a, RN-15 e RN-26)_
- **RN-9** **Validade no painel:**
  - linha **sem data**: informar a validade cria o primeiro documento, como o "Informar" da 011a. Vale de 01/01/2000 até hoje + 10 anos; data já passada é aceita, com o aviso "Essa validade já passou: o 1019 vai ficar parado por documento." (só para tipo obrigatório);
  - linha **com validade**, no editar: mudar a data é uma **correção** do documento atual (dado digitado errado), e não uma renovação. A data fica na mesma faixa, e o histórico registra antes → depois. Renovação continua sendo pela aba Documentos ("Anexar renovado"), que guarda o documento anterior (011a, RN-22);
  - **não dá para apagar** uma validade já informada: com o campo vazio, aparece "Informe a validade. Um documento informado não volta a ficar sem data.";
  - **arquivo sem validade** numa linha sem data: "Informe a validade para anexar o arquivo.".

  As demais mensagens de data são as da 011a (RN-20). _(fonte: 011a, RN-20 e RN-22; correção diferente de renovação, para o histórico não registrar renovação que não aconteceu: decisão de 08/10/2026 (P-2); textos: [HIPÓTESE])_
- **RN-10** **Substituir arquivo:** o arquivo novo passa a ser o do documento atual. O anterior **não é apagado**: continua no storage e ligado ao documento como arquivo anterior, e o histórico registra "<Tipo> — arquivo substituído". Os tipos e o tamanho aceitos são os da 011a (RN-21). _(fonte: 011a, RN-27; ADR-010)_
- **RN-11** **Ao salvar o painel, tudo ou nada:** dados do ônibus, RENAVAM, chassi, validades e arquivos são gravados juntos. Se qualquer parte falhar (validação na API, envio de arquivo, storage fora do ar), **nada** é gravado, o painel continua aberto com tudo o que foi preenchido e mostra a mensagem do erro no passo e no campo em que ele está (ou "Não foi possível salvar agora. Verifique sua conexão e tente de novo."). Arquivos enviados de um salvamento que falhou nunca aparecem na tela (011a, RN-27).

  | Situação | Aviso (textos da 006, RN-22) |
  |---|---|
  | Novo | "O 1019 foi cadastrado." com "Ver ficha" |
  | Edição | "Alterações do 1009 salvas e registradas no histórico (3 mudanças).": o número é a quantidade de linhas que entram no histórico (RN-14) |
  | Edição sem mudança | "Nada mudou no 1009." |

  **Edição simultânea** (006, RN-23): se o ônibus **ou um documento dele** foi alterado por outra pessoa (inclusive uma renovação pela aba) depois que o painel foi aberto, salvar é recusado com a mensagem da 006, e nada é gravado. _(fonte: 006, RN-22 e RN-23; tudo ou nada: [HIPÓTESE], para não deixar um ônibus salvo pela metade)_

**Passo Documentos no painel do motorista**
- **RN-12** O painel "Novo motorista" / "Editar o cadastro de Hélio Correia" (013b, RN-12) ganha os mesmos dois passos, com as mesmas regras do ônibus (RN-7 e RN-9 a RN-11), e estas diferenças:
  - não há bloco de RENAVAM e chassi;
  - as linhas são os tipos ativos de dono motorista (CNH, Curso de transporte coletivo, Exame toxicológico);
  - o texto: "Informe a validade e anexe o arquivo de cada documento. Pode completar depois.";
  - aviso de data já passada: "Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”." (011b, RN-6, com o rótulo da 011b, P-1);
  - os arquivos do motorista são todos protegidos (011a, RN-4): no editar, aparecem como "Arquivo protegido" e não abrem pelo painel;
  - avisos ao salvar: os da 013b, RN-17 ("O cadastro de Lívia Moreira foi salvo.", "Alterações de Hélio Correia salvas e registradas no histórico (2 mudanças).", "Nada mudou no cadastro de Hélio Correia.").

  _(fonte: 013b, RN-12 e RN-17; 011b, RN-6 e RN-7)_

**Permissões**
- **RN-13** Cadastrar e editar continuam só com `administrador` (006, RN-24; 013b, RN-23), agora com os documentos, RENAVAM e chassi. Para os demais perfis, a API recusa com 403 qualquer tentativa de mudar esses dados, e nada muda. "Mostrar" RENAVAM e chassi segue a RN-5. _(fonte: 006, resposta da Isabela à P-2)_

**Auditoria**
- **RN-14** **Histórico** do ônibus e do motorista, com os textos da 006, da 013b e da 011a, mais:

  | Operação | Texto |
  |---|---|
  | RENAVAM ou chassi informado ou trocado | "RENAVAM: valor alterado" / "Chassi: valor alterado" |
  | Validade informada no painel (linha sem data) | "CRLV — validade informada: 10/03/2027" |
  | Validade corrigida no editar | "Aferição do cronotacógrafo — validade: 28/10/2026 → 28/10/2027" |
  | Arquivo anexado | "CRLV — arquivo anexado" |
  | Arquivo substituído | "Licença de fretamento — arquivo substituído" |

  No **novo**, a entrada "Cadastrou o ônibus" (ou "Fez o cadastro") vem acompanhada das entradas dos documentos informados, com o mesmo autor e horário, logo acima dela. Nomes de arquivo de tipo com abertura registrada e os valores de RENAVAM e chassi nunca vão para o histórico. _(fonte: 006, RN-13; 013b, RN-9; 011a, RN-29; design, `saveForm` "<label> — validade: X → Y" e "<label> — arquivo anexado")_

**Dados de teste**
- **RN-15** **Seed de RENAVAM e chassi** dos 18 veículos da Irmãos Lessa, gerados por script, de forma determinística. A massa não tem esses dados e **não muda**. Detalhes em "Dados de teste". _(fonte: 013a, seed de CPF e CNH gerados; docs/regras.md "Só dados fictícios")_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (fuso `America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML) com os veículos, os motoristas e os documentos da 011a e da 011b, e RENAVAM e chassi desta demanda (RN-15). "A admin" é `marcela.bastos@exemplo.com.br`, com o autor "Marcela Bastos" no histórico.

**RENAVAM e chassi na ficha**
- **CA-1** (máscara) Dado o 1009 do seed, Quando a ficha abre, Então a grade de dados mostra, depois de "Km atual", "RENAVAM" `*******0090` e "Chassi" `9MV********001009`, cada um com "Mostrar". As respostas da API da lista, da ficha e do formulário de edição não contêm `00000010090` nem `9MVSEED0000001009`.
- **CA-2** (mostrar) Dado `edson.pires@exemplo.com.br` (manutenção) na ficha do 1009, Quando clica em "Mostrar" no RENAVAM, Então aparece `00000010090`, o botão vira "Ocultar", e o histórico da empresa (consulta da auditoria, 003) ganha uma leitura com Edson Pires como autor e o campo "RENAVAM", sem o valor. Quando clica em "Mostrar" no chassi, Então aparece `9MVSEED0000001009`, e o histórico ganha a leitura do campo "Chassi". Quando clica em "Ocultar", Então volta a máscara, sem registro novo. Nenhuma leitura aparece no "Histórico de alterações" da ficha.
- **CA-3** (falha fechada e sem vazamento) Dado que a gravação da leitura falha, Quando o "Mostrar" do RENAVAM é chamado, Então a rota responde erro sem o valor, e a tela mostra "Não foi possível mostrar agora. Tente de novo." com a máscara. Dado as chamadas do CA-2, Então a resposta tem `Cache-Control: no-store`, e o log e o histórico não contêm `00000010090` nem `9MVSEED0000001009`. _(teste de integração com falha simulada)_
- **CA-4** (sem valor e permissões) Dado um ônibus cadastrado pela 006 sem RENAVAM nem chassi, Quando a ficha abre, Então os dois mostram "—", sem "Mostrar". Dado `renata.duarte@exemplo.com.br` (cliente) e um usuário de perfil motorista criado no teste, Quando chamam o "Mostrar" do 1009, Então recebem 403, e nada é registrado.

**Painel do ônibus**
- **CA-5** (dois passos) Dado a admin na lista, Quando clica em "Novo ônibus", Então o painel mostra a barra "1. Dados" e "2. Documentos" e o botão "Continuar". Quando clica em "Continuar" com o modelo vazio, Então aparece "Informe o modelo" e "Corrija os campos marcados para continuar.", e o passo não muda. Com os dados válidos, Quando clica em "Continuar", Então o passo Documentos mostra o texto da RN-8, o bloco "Do CRLV" com RENAVAM e Chassi vazios, as linhas CRLV, Seguro APP/RC, Licença de fretamento e Aferição do cronotacógrafo, cada uma com "Validade" e "Anexar arquivo", a dica "4 documentos sem data — pode completar depois.", e os botões "Voltar" e "Salvar ônibus". Quando clica em "Voltar", Então o passo Dados volta com tudo o que foi digitado.
- **CA-6** (cadastrar com documentos) Dado o painel com os dados do 1019 da 006 (CA-9 de lá), Quando a admin, no passo Documentos, informa o RENAVAM `123456789` (9 dígitos), o chassi `9mvteste202500019` (minúsculas), o CRLV com validade 10/03/2027 e o arquivo `crlv-1019.pdf`, deixa os outros três sem data, e clica em "Salvar ônibus", Então:
  - aparece "O 1019 foi cadastrado." com "Ver ficha";
  - a ficha mostra RENAVAM `*******6789` e Chassi `9MV********500019` (guardados como `00123456789` e `9MVTESTE202500019`);
  - a aba Documentos mostra o CRLV com 10/03/2027, "✓ em dia" e "Arquivo protegido", e as outras três linhas "sem data", e o quadro diz "Na frota. Falta informar a validade de: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.";
  - o histórico tem "Cadastrou o ônibus" e, logo acima, com o mesmo autor e horário, "CRLV — validade informada: 10/03/2027" e "CRLV — arquivo anexado". Nenhuma entrada gravada contém `00123456789`, `9MVTESTE202500019` nem `crlv-1019.pdf`.
- **CA-7** (validação de RENAVAM e chassi) Dado o passo Documentos, Quando a admin sai de cada campo com estes valores, Então vê a mensagem:

  | Campo | Valor | Mensagem |
  |---|---|---|
  | RENAVAM | `00123456780` (verificador errado) | "RENAVAM inválido. Confira os números." |
  | RENAVAM | `11111111111` | "RENAVAM inválido. Confira os números." |
  | RENAVAM | `1234` | "RENAVAM inválido. Confira os números." |
  | Chassi | `9MVTESTE20250001` (16) | "O chassi tem 17 letras e números, sem I, O e Q." |
  | Chassi | `9MVTESTI202500019` (com I) | "O chassi tem 17 letras e números, sem I, O e Q." |

  Dado chamadas diretas à API com os mesmos valores, Então cada uma recebe 422 em `ProblemDetail` com a mesma mensagem, e nem a resposta nem o log repetem o valor enviado.
- **CA-8** (duplicidade) Dado o 1008 desativado (006), Quando a admin tenta salvar um ônibus novo com:
  - o RENAVAM `00000010090` (do 1009): Então, depois de salvar, o painel mostra o passo Documentos com "Este RENAVAM já é do ônibus 1009." sob o campo;
  - o chassi `9MVSEED0000001008` (do 1008): Então vê "Este chassi já é do ônibus 1008 (desativado).".

  Em todos os casos, nada é gravado. Dado dois cadastros simultâneos com o mesmo RENAVAM, Então só um é gravado, e o outro recebe 422 com a mensagem de repetido. Dado a empresa B, criada no teste, Quando cadastra um ônibus com o RENAVAM e o chassi do 1009, Então o cadastro é aceito em B, e nenhuma resposta de B menciona o 1009.
- **CA-9** (trocar RENAVAM no editar) Dado a ficha do 1009, Quando a admin clica em "Editar" e vai ao passo Documentos, Então RENAVAM e Chassi aparecem mascarados, só para leitura, com "Trocar", e o histórico da empresa não ganha leitura. Quando clica em "Trocar" no RENAVAM e depois em "Manter o atual", Então volta a máscara. Quando troca o RENAVAM por `00987654322` e salva, Então aparece "Alterações do 1009 salvas e registradas no histórico (1 mudança).", a ficha mostra `*******4322`, e o histórico tem "RENAVAM: valor alterado", sem o valor antigo nem o novo.
- **CA-10** (corrigir validade) Dado o 1006 (aferição em 28/10/2026), Quando a admin edita, muda a validade da aferição para 28/10/2027 no passo Documentos e salva, Então:
  - aparece "Alterações do 1006 salvas e registradas no histórico (1 mudança).";
  - a aba mostra 28/10/2027, "✓ em dia", e o selo da aba some;
  - o histórico tem "Aferição do cronotacógrafo — validade: 28/10/2026 → 28/10/2027";
  - no banco, continua um documento só, sem substituído (não houve renovação).

  Dado o 1009, Quando a admin corrige o CRLV para 01/09/2026, Então o campo mostra "Essa validade já passou: o 1009 vai ficar parado por documento.", e, ao salvar, o 1009 fica "Parado (documento)". Quando apaga a validade de uma linha já informada, Então vê "Informe a validade. Um documento informado não volta a ficar sem data.", e nada é enviado.
- **CA-11** (substituir arquivo) Dado o seguro do 1003 renovado pela aba com o arquivo `seguro-1003-a.pdf` (011a), Quando a admin edita o 1003, clica em "Substituir arquivo" no seguro, escolhe `seguro-1003-b.pdf` e salva, Então a aba mostra `seguro-1003-b.pdf`, o histórico tem "Seguro APP/RC — arquivo substituído", e `seguro-1003-a.pdf` continua no storage, ligado ao documento como arquivo anterior. Dado uma linha sem data, Quando a admin anexa um arquivo sem informar a validade, Então vê "Informe a validade para anexar o arquivo.".
- **CA-12** (tudo ou nada) Dado o painel de edição do 1009 com o km alterado, o chassi trocado e o seguro com um arquivo novo, Quando o storage está fora do ar ao salvar, Então o painel continua aberto com tudo o que foi preenchido e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.", e o km, o chassi, o seguro e o histórico do 1009 não mudam.
- **CA-13** (edição simultânea e sem mudança) Dado a admin com o painel de edição do 1003 aberto, Quando um segundo `administrador` da IML, criado no teste, renova o seguro do 1003 pela aba e a admin salva depois, Então a admin recebe a mensagem da 006 (RN-23), e nada do que ela preencheu é gravado. Dado o painel de edição do 1009, Quando a admin salva sem mudar nada nos dois passos, Então vê "Nada mudou no 1009.", e o histórico não ganha entrada.

**Painel do motorista**
- **CA-14** (novo motorista com documentos) Dado o painel "Novo motorista" com os dados de Lívia Moreira da 013b (CA-5 de lá), Quando a admin clica em "Continuar", informa a CNH com 15/08/2030 e `cnh-livia.jpg` e o exame toxicológico com 01/09/2027 e `laudo-livia.pdf`, deixa o curso sem data e clica em "Salvar motorista", Então:
  - aparece "O cadastro de Lívia Moreira foi salvo." com "Ver ficha";
  - a ficha mostra "✓ Pode dirigir" e "Pode dirigir, mas falta informar a validade de: curso de transporte coletivo.";
  - a aba Documentos mostra a CNH e o exame "✓ em dia", com "Arquivo protegido", e o curso "sem data";
  - o histórico tem "Fez o cadastro" e, logo acima, "CNH — validade informada: 15/08/2030", "CNH — arquivo anexado", "Exame toxicológico — validade informada: 01/09/2027" e "Exame toxicológico — arquivo anexado", sem os nomes dos arquivos.
- **CA-15** (laudo no editar) Dado Lívia Moreira do CA-14, Quando a admin abre "Editar" e vai ao passo Documentos, Então a linha do exame mostra "Arquivo protegido" e "Substituir arquivo", sem link para abrir, e o histórico da empresa não ganha leitura. A resposta da API que alimenta o formulário não contém `laudo-livia.pdf`. Quando substitui o laudo e salva, Então o histórico ganha "Exame toxicológico — arquivo substituído", e o laudo anterior continua guardado.
- **CA-16** (corrigir validade do motorista) Dado Sabrina Silva (CNH em 20/10/2026), Quando a admin edita e corrige a CNH para 20/10/2027, Então aparece "Alterações de Sabrina Silva salvas e registradas no histórico (1 mudança).", e o histórico tem "CNH — validade: 20/10/2026 → 20/10/2027".

**Permissões e isolamento**
- **CA-17** (só administrador altera) Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` e `edson.pires@exemplo.com.br`, Quando chamam direto a API de edição do 1009 com RENAVAM, chassi ou validade de documento no corpo, Então recebem 403 em `ProblemDetail` pt-BR, e nada muda. O mesmo vale, para os três primeiros, na edição de Hélio Correia com validade de documento.
- **CA-18** (A/B) Dado as empresas A e B, criadas no teste, e um ônibus X de A com RENAVAM e chassi, Quando um `administrador` de B chama, com o id de X, a edição com documentos e o "Mostrar" de RENAVAM e chassi, Então todas respondem 404, X continua igual, e nem A nem B ganham entrada no histórico ou leitura.

**Layout e seed**
- **CA-19** (layout) Dado o painel do ônibus aberto em 1440×900, Quando ele é comparado com o painel do design, Então a barra de passos, o passo Documentos (texto, linhas com validade e "Anexar arquivo", "✓ arquivo anexado") e a dica de documentos sem data seguem o design, sem o passo Fotos e sem "Pular e completar depois". A ficha mostra RENAVAM e Chassi na grade de dados, como no design. _(verificação manual com checklist)_
- **CA-20** (seed) Dado o seed local aplicado, Quando se consultam os 18 veículos da IML, Então todos têm RENAVAM com 11 dígitos e verificador válido e chassi com 17 caracteres válidos, sem repetição, gerados pela regra de "Dados de teste" (1009: `00000010090` e `9MVSEED0000001009`). Quando o script roda de novo, Então o arquivo do seed sai idêntico, e `docs/design/dados-ficticios.json` não muda.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
- **RENAVAM e chassi do seed (RN-15):** gerados pelo script do seed de veículos (`scripts/gerar_seed_veiculos.py`, 005) ou por um script novo, a critério do dev. O JSON **não muda**.

  | Campo | Regra | 1009 |
  |---|---|---|
  | RENAVAM | 6 zeros + o prefixo com 4 dígitos (os 10 primeiros) + o dígito verificador calculado | `0000001009` + `0` = `00000010090` |
  | Chassi | `9MV` + `SEED` + 6 zeros + o prefixo com 4 dígitos | `9MVSEED0000001009` |

  O "SEED" no meio do chassi deixa claro que o número é inventado. Nenhum dado real.
- **Valores de exemplo**, válidos e inventados: RENAVAM `00123456789` (digitado como `123456789` no CA-6) e `00987654322` (CA-9); chassi `9MVTESTE202500019` (CA-6).
- **Valores inválidos** (CA-7): RENAVAM `00123456780`, `11111111111` e `1234`; chassi `9MVTESTE20250001` e `9MVTESTI202500019`.
- **Ônibus e motoristas por critério:**

  | Registro | Usado em |
  |---|---|
  | **1009** (RENAVAM e chassi do seed, documentos em dia) | CA-1 a CA-4, CA-8, CA-9, CA-10, CA-12, CA-13, CA-17 |
  | **1008** (desativado pela 006 no teste) | CA-8 |
  | **1006** (aferição em 28/10/2026) | CA-10 |
  | **1003** (seguro renovado pela aba no teste) | CA-11, CA-13 |
  | **1019** (novo, dados da 006 CA-9) | CA-5, CA-6 |
  | **Lívia Moreira** (nova, dados da 013b CA-5) | CA-14, CA-15 |
  | **Sabrina Silva** (`mot_018`, CNH em 20/10/2026) | CA-16 |
  | **Hélio Correia** (`mot_025`) | CA-17 |

- **Arquivos de teste**, gerados pelo próprio teste: `crlv-1019.pdf`, `seguro-1003-a.pdf`, `seguro-1003-b.pdf`, `cnh-livia.jpg` e `laudo-livia.pdf`.
- **Usuários** do seed: Marcela Bastos (administrador, "a admin": CA-5 a CA-16), Sr. Lessa (CA-17), Patrícia Moura (CA-17), Júlio Ramos (CA-17), Edson Pires (CA-2, CA-17), Renata Duarte (CA-4).
- **Criados pelo próprio teste:** o segundo `administrador` da IML (CA-13); o usuário de perfil motorista (CA-4); as empresas A e B (CA-8, CA-18).

## Fora do escopo
- **Passo Fotos** e fotos do ônibus (demanda futura).
- **Renovar** pelo painel: renovação continua pela aba Documentos (011a), e o painel só informa e corrige (RN-9).
- **Remover** um arquivo ou apagar uma validade (RN-9 e RN-10).
- **Ver os arquivos anteriores** numa tela (011a, P-5).
- **Tela de configuração** dos tipos de documento (011a, RN-6).
- **Busca** por RENAVAM ou chassi na lista.
- **Linha padrão** e "Exigências do cliente" no painel (014).
- **Importar planilha** com RENAVAM, chassi e documentos (012).
- **Versão de celular** do painel.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) RENAVAM e chassi ficaram no passo **Documentos**, no bloco "Do CRLV", porque vêm do CRLV. O design não os mostra no painel, só na ficha. Prefere no passo Dados, junto da placa? — quem responde: Isabela. **Proposta até a resposta:** no passo Documentos (RN-8). **Decisão (08/10/2026, delegada pela Isabela ao dev):** no passo Documentos, no bloco "Do CRLV" (RN-8).
- [x] **P-2** (bloqueante? não) No editar, mudar uma validade é **correção** (dado digitado errado) e não renovação: o histórico mostra "validade: antes → depois", e não guarda um documento anterior (RN-9). Renovar continua pela aba, com "Anexar renovado". Assim o histórico não registra uma renovação que não aconteceu. De acordo? — quem responde: Isabela. **Proposta:** sim. **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim: no editar, mudar a validade é correção; renovar continua pela aba, com "Anexar renovado" (RN-9).
- [x] **P-3** (bloqueante? não) "Mostrar" RENAVAM e chassi vale para todos os perfis que veem o ônibus, inclusive a manutenção, como o CPF para quem vê motoristas ("por enquanto", 013a, P-3). De acordo? — quem responde: Isabela. **Proposta:** sim (RN-5). **Decisão (08/10/2026, delegada pela Isabela ao dev):** sim, "Mostrar" para todos os perfis que veem o ônibus, inclusive a manutenção, com cada leitura registrada (RN-5).

## Notas do analista
- **Tamanho estimado:** M, 2,5 a 3 dias: RENAVAM e chassi (campos, validação, máscara, "Mostrar", "Trocar" e seed) cerca de 1 dia; o passo Documentos do ônibus, com o salvamento tudo ou nada, cerca de 1,5 dia; o do motorista reaproveita o do ônibus. Se apertar, cortes nesta ordem, cada um virando demanda própria:
  1. substituir arquivo no editar (RN-10, CA-11, parte do CA-15): até lá, o arquivo de um documento é trocado por uma renovação na aba;
  2. o passo Documentos do **motorista** (RN-12, CA-14 a CA-16): até lá, os documentos do motorista novo são informados pela aba (011b);
  3. o aviso de data já passada no painel (parte do CA-10).

  RENAVAM e chassi com "Mostrar" **não** são cortáveis: foram prometidos na 006 (P-4).
- **Ordem:** depois da 011a e da 011b.
- **Decisões tomadas (diretrizes da sessão principal, 08/10/2026, e do analista):**
  - RENAVAM e chassi são dados do ônibus, no passo Documentos, com máscara, "Mostrar" registrado e "Trocar" no editar (RN-1 a RN-8; P-1);
  - "Mostrar" para todos que veem o ônibus (P-3);
  - no painel, validade nova é "informar", e mudança de validade é "correção"; renovação só pela aba (P-2);
  - salvar o painel é tudo ou nada (RN-11);
  - nada se apaga: arquivo substituído fica guardado; validade não volta a "sem data" (RN-9 e RN-10);
  - sem "Pular e completar depois", porque não há passo Fotos (RN-7).
- **Perguntas decididas em 08/10/2026** (a Isabela delegou a decisão ao dev): P-1 a P-3 seguem as propostas. O aviso de data já passada no painel do motorista usa o rótulo "Não pode dirigir" (011b, P-1).
- **Testes de outras demandas que mudam:** 006 CA-8 a CA-11, CA-15 e CA-16 (o painel ganha o passo Documentos e o botão "Continuar"; "Salvar ônibus" passa para o passo 2) e 013b CA-4 a CA-7 e CA-12 (o mesmo no painel do motorista).
- **Ligação:** 012 (importar planilha com RENAVAM, chassi e validades usa as mesmas validações); demanda das fotos (passo 3).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Banco (V17):**
  - `veiculo` ganha `renavam` e `chassi`, com o formato conferido e únicos na empresa (índices parciais);
  - nova tabela `documento_arquivo_anterior`, com RLS forçado, para os arquivos substituídos.
- **Módulo `documentos`:**
  - `aplicarNoCadastro` informa, corrige, anexa e substitui, na transação de quem chama;
  - `modelo` devolve as linhas do novo;
  - cada linha ganha `versao`.
- **Frota e motoristas:**
  - rotas multipart `/cadastro`;
  - rotas `tipos-de-documento` e "Mostrar" de RENAVAM e chassi;
  - o serviço do dono valida tudo, grava e chama o módulo.
- **Frontend:**
  - componente compartilhado `PassoDocumentos`;
  - barra de passos e bloco "Do CRLV" nos painéis;
  - RENAVAM e chassi na ficha, com "Mostrar";
  - textos novos no histórico.
- **ADR-026.**

## Notas do dev
Branch: `demanda/011c-renavam-chassi-e-passo-documentos-no-cadastro`, a partir da 011b.

**Como testar manualmente**
1. Suba o banco e o MinIO (`docker compose up -d`) e o backend no perfil local.
2. Como `marcela.bastos@exemplo.com.br`, cadastre um ônibus novo:
   - abra "Novo ônibus", preencha os dados e clique em "Continuar";
   - informe o RENAVAM `123456789`, o chassi `9mvteste202500019` e o CRLV com uma data e um PDF;
   - salve. A ficha mostra `*******6789` e `9MV********500019`, e o "Mostrar" traz o valor completo.
3. No 1006, abra "Editar", vá a "Documentos" e mude a aferição para 28/10/2027. O histórico mostra "Aferição do cronotacógrafo — validade: 28/10/2026 → 28/10/2027".

**Critérios de aceite e testes**

Os testes `ca*` sem classe indicada são de `CadastroComDocumentosTest` (ônibus) ou de `CadastroDoMotoristaComDocumentosTest` (motorista).

| CA | Teste |
|---|---|
| CA-1 | `CadastroComDocumentosTest.ca1_ca6_...` (ficha mascarada, lista sem RENAVAM e chassi); `ficha-do-onibus-011c.spec.ts` "CA-1"; e2e `cadastro-com-documentos.spec.ts` |
| CA-2 | `ca2_mostrarRenavamEChassi_registraCadaLeitura_semAparecerNaFicha`; `ficha-do-onibus-011c.spec.ts` "CA-2"; e2e |
| CA-3 | `ca3_seALeituraNaoGrava_oValorNaoSai`; `ficha-do-onibus-011c.spec.ts` "CA-3"; log e histórico sem valores em `ca1_ca6_...` e `ca7_...` |
| CA-4 | `ca4_semValorNaoHaOQueMostrar_eClienteEMotoristaRecebem403`; `ficha-do-onibus-011c.spec.ts` "CA-4" |
| CA-5 | `painel-do-onibus-011c.spec.ts` "CA-5" (2); e2e |
| CA-6 | `ca1_ca6_cadastroComRenavamChassiECrlv_...`; `painel-do-onibus-011c.spec.ts` "CA-6"; e2e |
| CA-7 | `ca7_renavamEChassiInvalidos_...`; `painel-do-onibus-011c.spec.ts` "CA-7"; `crlv.spec.ts` |
| CA-8 | `ca8_renavamEChassiRepetidosNaEmpresa_...`; `painel-do-onibus-011c.spec.ts` "CA-8 e RN-11". O cadastro simultâneo cai no índice único, como prefixo e placa |
| CA-9 | `ca9_trocarRenavamNoEditar_...`; `painel-do-onibus-011c.spec.ts` "CA-9" |
| CA-10 | `ca10_corrigirValidade_mesmoDocumento_semRenovacao_eNaoApagar`; `passo-documentos.spec.ts` "RN-9" (2); e2e |
| CA-11 | `ca11_substituirArquivo_guardaOAnterior_eArquivoSemValidadeNaoVale`; `passo-documentos.spec.ts` "RN-8" e "RN-10" |
| CA-12 | `ca12_tudoOuNada_umDocumentoRecusadoNaoDeixaOOnibusMudar`; `painel-do-onibus-011c.spec.ts` "CA-12" |
| CA-13 | `ca13_documentoRenovadoPorOutraPessoa_recusaTudo_eSemMudancaNaoGravaNada` |
| CA-14 | `CadastroDoMotoristaComDocumentosTest.ca14_...`; `painel-do-motorista-011c.spec.ts` "CA-14" |
| CA-15 | `ca15_substituirOLaudo_...`; `painel-do-motorista-011c.spec.ts` "CA-15" |
| CA-16 | `ca16_corrigirACnh_umaMudanca_comAntesEDepois` |
| CA-17 | `ca17_soOAdministradorAltera` (ônibus) e `ca17_soOAdministradorAlteraDocumentosDoMotorista` |
| CA-18 | `ca18_outraEmpresaRecebe404_semMudarNemRegistrar` |
| CA-19 | manual, com checklist (QA) |
| CA-20 | `SeedLocalTest` (`conferirCrlv`) |

**Decisões**
- **Passo Documentos:**
  - o painel carrega as linhas só ao entrar no passo Documentos;
  - "Continuar" com erro nos dados não sai do passo 1, e clicar em "2. Documentos" segue a mesma regra.
- **Erros da API:**
  - um 422 volta o painel para o passo do primeiro campo com erro;
  - os erros de documento chegam como `documentos.<tipoId>.validade` ou `.arquivo` e aparecem na linha.
- **RENAVAM e chassi:**
  - vazios no editar mantêm o valor atual; não há como apagar, como nas validades (RN-9);
  - na ficha, aparecem sem pontuação: os 11 dígitos do RENAVAM e os 17 caracteres do chassi.
- **Seed:** o script novo `scripts/gerar_seed_crlv.py` gera `R__veiculos_ficticios_crlv.sql`, que atualiza os 18 veículos da IML.

**Arquivos compartilhados alterados**
- **`documentos/` (011a e 011b):**
  - a linha ganha `versao`;
  - a conferência do arquivo do modal virou `erroDoArquivo`, usada também pelo passo;
  - `linhasDoDocumento` ganha os textos de correção e de substituição.
- **Ônibus (006):**
  - o painel ganha os passos;
  - a ficha ganha RENAVAM e chassi;
  - o histórico passa a usar `consultarAlteracoes`.
- **Motoristas (013b):** o painel ganha os passos.
- **Testes da 006 e da 013b:**
  - os painéis passam por "Continuar" e enviam multipart, como a demanda previa;
  - os ponta a ponta clicam em "Continuar" antes de salvar.
- **`e2e-qa/`:** os testes do QA da 013 ainda salvam num passo só e ficam para o QA atualizar.
- **`CatalogoRlsTest`** inclui a tabela nova, e **`SeedLocalTest`** inclui o CA-20.

**Débitos**
- Os arquivos substituídos ficam guardados, mas ainda não há tela para vê-los (011a, P-5).
- Edição simultânea pelas rotas JSON antigas do ônibus: agora responde 409 (antes, uma corrida dava 500).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Sem QA**, por decisão da Isabela (09/10/2026), para priorizar o desenvolvimento. A demanda foi aceita com os testes do dev:
- backend `clean verify`: 229 testes;
- frontend: 253 testes, lint e build;
- ponta a ponta local: 24 de 24;
- CI do PR.
