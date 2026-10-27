---
id: 014c
titulo: Cadastrar e editar clientes e contratos, encerrar contrato e desativar cliente
status: em_revisao
prioridade: MVP
depende_de: [014a, 003, 007]
telas: ["PROMPT-DESIGN A5 Contrato (detalhe): aba Resumo, aba Turnos e dias, aba Histórico e ação 'editar contrato'", "PROMPT-DESIGN §11, Clientes e contratos", "Cadastros-Clientes.dc.html (só o aviso, sem desenho): vale o padrão de lista, painel lateral Novo/Editar e modal Desativar de Cadastros-Onibus.dc.html (006, 037a, 037b)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V60
criada_em: 2026-10-14
---

# 014c — Cadastrar e editar clientes e contratos, encerrar contrato e desativar cliente

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A avaliação da main em 14/10/2026 mostrou que uma empresa real não consegue operar no Movia: clientes e contratos só existem se vierem do seed. A 014a entregou a lista e a ficha **só para ver** (`/cadastros/clientes` e `/cadastros/clientes/:id`), lendo as tabelas `cliente`, `contrato` e `contrato_turno` (V18) pela API pública `ContratosDaEmpresa`.

Esta é a primeira das 6 demandas da trilha "operar sem a massa". As outras dependem dela:
- 014d: as linhas, os pontos e a escala padrão são do contrato e usam os turnos dele;
- 018e: gera as viagens nos dias de operação e nos turnos do contrato, só dentro da vigência;
- 026d: calcula a medição a partir da cobrança, das glosas e da tolerância do contrato;
- 027b: lança a conta a receber para o cliente.

Hoje, no cliente-piloto, os contratos vivem em papel e na cabeça do diretor (HANDOFF §1, item 2). Ninguém confirmou com ele como cobra os clientes (HANDOFF §2, pergunta 5 da rodada 1). Por isso, tudo o que é regra de cobrança, glosa, tolerância e reajuste é **configuração por contrato**, e não regra fixa da Irmãos Lessa (ADR-002; regras.md, "piloto, não molde").

## Objetivo
O escritório cadastra um cliente com o contato a avisar e um contrato com vigência, turnos, dias, cobrança, glosas, tolerância, exigências e reajuste. Depois, edita esses dados com histórico, encerra o contrato sem apagá-lo e desativa o cliente que já não tem contrato vigente.

## Histórias
- Como administrativo, quero cadastrar um cliente novo e o contato que devo avisar, para não depender de planilha nem do WhatsApp do diretor.
- Como diretor, quero cadastrar o contrato com as regras de cobrança e glosa daquele cliente, para que a medição do mês saia certa sem eu refazer a conta.
- Como administrativo, quero registrar um reajuste ou um aditivo editando o contrato com um motivo, para saber depois quem mudou o valor, quando e por quê.
- Como diretor, quero encerrar um contrato numa data, com o motivo, para que o sistema pare de gerar viagens depois dela sem perder o histórico.
- Como administrativo, quero desativar um cliente que não tem mais contrato, para ele não aparecer na hora de lançar coisa nova.
- Como tráfego, quero continuar vendo turnos, dias, tolerância e exigências, sem os valores, para montar a escala.

## Regras de negócio

**Onde fica e o que aparece**
- **RN-1** **Lista** (`/cadastros/clientes`, aba "Contratos"), no padrão da lista de ônibus (037a):
  - continua uma linha por contrato (014a). Cada cliente **sem nenhum contrato** ganha uma linha própria, com "Sem contrato" na coluna Contrato e a ação "Novo contrato" no menu "⋯";
  - a coluna Situação mostra: "Vigente", "A iniciar", "Encerrado", "Vigente · encerra em dd/mm/aaaa" (com encerramento marcado, RN-15), "Sem contrato" ou "Cliente desativado". Sempre com cor, ícone e texto;
  - ganha o filtro **Situação** (Vigente, A iniciar, Encerrado, Sem contrato, Cliente desativado), em chips e no endereço (`?situacao=`). Sem filtro, aparecem todas as linhas;
  - no cabeçalho, para quem pode alterar (RN-20), entram os botões "Novo cliente" (contorno) e "Novo contrato" (vermelho). O estado vazio da 014a ("Nenhum contrato cadastrado ainda.") ganha os mesmos dois botões. O contador continua contando os contratos ("5 contratos"); se houver clientes sem contrato, ele vira "5 contratos · 1 cliente sem contrato".
  _(fonte: 014a; padrão 037a; padrão de botões do revamp: vermelho resolve, contorno navega; textos: [HIPÓTESE])_
- **RN-2** **Ficha do contrato** (014a): o alto ganha, para quem pode alterar, "Editar contrato" (vermelho), "Encerrar contrato" (contorno) e, no bloco do cliente da aba Resumo, "Editar cliente". Com encerramento marcado, "Encerrar contrato" vira "Cancelar encerramento" (RN-16). A aba **Histórico**, hoje "Em breve", passa a funcionar (RN-24). As outras abas "Em breve" continuam como estão. _(fonte: A5, "Ações: editar contrato"; 014a)_
- **RN-3** **Painéis laterais**, no padrão do painel Novo/Editar do ônibus (006 RN-16, 037b): fecham com Esc e com "Cancelar", perguntam "Descartar as alterações?" se algo foi digitado, mostram "Salvando…" e mandam uma requisição só, e, se a rede cair, continuam abertos com os dados e a mensagem "Não foi possível salvar agora. Verifique sua conexão e tente de novo.". _(fonte: 006 RN-16 e CA-15)_

**Cliente**
- **RN-4** **Campos do cliente** (painel "Novo cliente" / "Editar cliente"):
  - **Nome** (obrigatório, até 120 caracteres; vazio: "Informe o nome do cliente."): único na empresa, sem diferenciar maiúsculas, minúsculas nem espaços nas pontas, contando os desativados. Repetido: "Já existe um cliente com este nome.";
  - **CNPJ** (opcional): 14 dígitos com dígitos verificadores válidos, exibido como 00.000.000/0000-00. Inválido: "CNPJ inválido. Confira os números.". Único na empresa, contando os desativados: "Este CNPJ já está no cliente {nome}.";
  - **Cidade** (opcional, até 80 caracteres, no formato "Cidade/UF", ex.: "Itabirito/MG");
  - **Contato a avisar** (opcional, todo o bloco): nome (até 120), cargo (até 80), telefone (DDD + 8 ou 9 dígitos, exibido como "(31) 90000-0101") e e-mail (formato válido, até 120). Se o nome do contato for informado, é preciso informar também o telefone ou o e-mail: "Informe o telefone ou o e-mail do contato.". Sem contato, a aba Resumo mostra "Nenhum contato a avisar cadastrado.".
  _(fonte: HANDOFF §5, "Cliente (contato a avisar, exigências)"; campos da V18; limites e textos: [HIPÓTESE])_
- **RN-5** Depois de salvar um cliente novo, o painel mostra "Cliente {nome} cadastrado." e oferece "Cadastrar um contrato para este cliente", que abre o painel do contrato já com o cliente escolhido. _(fonte: [HIPÓTESE], para o fluxo do primeiro cadastro)_
- **RN-6** **Desativar cliente** (no "⋯" da linha do cliente e no painel "Editar cliente"):
  - só se o cliente **não tem contrato Vigente nem A iniciar**. Um contrato com encerramento marcado ainda conta como vigente até a data (RN-15). Se tiver: 409 "O cliente tem o contrato {número} vigente ou a iniciar. Encerre o contrato antes de desativar o cliente.", e a ação não aparece na tela;
  - abre um modal com o motivo obrigatório (texto livre, até 200 caracteres), pelo `Auditoria.exigirMotivo` (003). Vazio: "Informe o motivo.";
  - o cliente desativado continua na lista (Situação "Cliente desativado"), e os contratos encerrados, as viagens, as medições e as contas dele continuam onde estão. Nada é apagado.
  _(fonte: pedido da trilha; ADR-010; 006 RN-25 e RN-26)_
- **RN-7** **Cliente desativado:**
  - não se edita: o "Editar cliente" some, e a API recusa com 409 "Cliente desativado não pode ser editado. Reative antes.";
  - não pode receber contrato novo: 422 "Este cliente está desativado.";
  - é **reativado** pelo "⋯", sem motivo e sem modal, como o ônibus (006 RN-28). O histórico ganha "Reativou o cliente". Se o cliente já está ativo, a API responde 409 "Este cliente já está ativo.".
  _(fonte: 006 RN-27 e RN-28)_
- **RN-8** **Para as outras demandas:** cliente desativado não aparece para escolha em conta a receber nova (027b) nem em passageiro novo (022). O que já existe continua valendo. `ContratosDaEmpresa.clientes()` passa a dizer se o cliente está ativo. _(fonte: ADR-010)_

**Contrato: cadastro e edição**
- **RN-9** **Painel do contrato** em 3 passos, como o "Novo ônibus" (006): **1. Contrato e turnos** · **2. Cobrança e glosas** · **3. Exigências e reajuste**. Dá para voltar a um passo sem perder o que foi digitado. "Salvar contrato" fica no passo 3 e confere os 3 passos; se algum tiver erro, a tela volta para o primeiro passo com erro e mostra "Corrija os campos marcados para continuar.". _(fonte: 006; divisão em passos: [HIPÓTESE], pelo número de campos)_
- **RN-10** **Passo 1, Contrato e turnos:**
  - **Cliente** (obrigatório): só clientes ativos. Depois de cadastrado, o cliente do contrato **não muda**: no "Editar", ele aparece só para leitura, e a API recusa a troca com 422 "O cliente do contrato não muda depois de cadastrado.". (Linhas, viagens, passageiros e medições já apontam para ele.);
  - **Número** (obrigatório, até 20 caracteres): único na empresa, contando os encerrados. Repetido: "Já existe o contrato {número} nesta empresa.". Pode ser corrigido no "Editar";
  - **Objeto** (opcional, até 200 caracteres);
  - **Vigência**: início e fim obrigatórios, em dd/mm/aaaa. Fim antes do início: "O fim da vigência não pode ser antes do início.";
  - **Dias de operação** (pelo menos um): caixas de segunda a domingo. A tela escreve por extenso como na 014a ("todos os dias", "segunda a sexta", "segunda a sábado"; outros conjuntos viram a lista: "segunda, quarta e sexta"). Nenhum marcado: "Marque pelo menos um dia de operação.";
  - **Turnos** (pelo menos um): código (obrigatório, até 10 caracteres, único no contrato), início e fim em HH:MM (24 h). Fim menor ou igual ao início quer dizer que o turno termina no dia seguinte (ex.: C 22:00–06:00), e a tela mostra "termina no dia seguinte". Código repetido: "Já existe o turno {código} neste contrato.". Nenhum turno: "Cadastre pelo menos um turno.".
  _(fonte: HANDOFF §5; 014a; massa: "todos os dias", "segunda a sexta", "segunda a sábado", turnos noturnos; textos: [HIPÓTESE])_
- **RN-11** **Turno em uso não sai:** um turno que já tem linha na escala padrão, viagem ou passageiro ligado não pode ser removido. O botão de remover fica desabilitado, com a dica "Este turno tem linhas, viagens ou passageiros ligados.", e a API recusa com 409 e a mesma frase. O horário dele pode mudar: viagens já criadas guardam os próprios horários e não mudam; o painel avisa "As viagens já marcadas não mudam de horário." quando o horário de um turno em uso é alterado. _(fonte: ADR-010; FKs da V19, V21 e V33; texto: [HIPÓTESE])_
- **RN-12** **Passo 2, Cobrança e glosas.** Tudo é configuração **deste contrato** [HIPÓTESE: os modelos vêm da massa e da hipótese de domínio do HANDOFF §2, nunca confirmados com o diretor]:
  - **Forma de cobrança** (obrigatória, uma só):
    - **"Fixo mensal por veículo"**: uma ou mais linhas de **tipo de veículo** (ônibus, micro ou van, sem repetir o tipo), cada uma com a **quantidade contratada** (inteiro de 1 a 99) e o **valor mensal por veículo** (maior que zero). Ex.: CT-2024-007 = 4 ônibus × R$ 58.500,00; CT-2025-009 = 1 micro × R$ 13.800,00 e 1 van × R$ 10.400,00;
    - **"Por viagem"**: **valor por viagem realizada** (maior que zero);
    - **"Por km, com mínimo mensal"**: **valor por km** (maior que zero) e **mínimo mensal** (opcional, zero ou mais; vazio = sem mínimo).
  - **Viagem extra** (opcional): valor por viagem extra. Vazio = "o contrato não prevê valor para viagem extra".
  - **Glosa por viagem não realizada** (opcional): valor fixo por viagem. Vazio = "sem glosa".
  - **Glosa por atraso** (opcional): valor fixo por viagem com atraso **acima** da tolerância. Vazio = "sem glosa".
  - **Tolerância de atraso** (obrigatória): de 0 a 120 minutos.
  - Os valores são em reais, com duas casas, digitados e exibidos como "R$ 58.500,00". Ao trocar a forma de cobrança, os valores da forma anterior são apagados ao salvar, e o histórico mostra o antes → depois de cada um.
  _(fonte: HANDOFF §2 [HIPÓTESE]; massa e PROMPT-DESIGN §11; 014a RN-4; quantidades: conferidas com os valores das medições da massa, ver Notas)_
- **RN-13** **Passo 3, Exigências e reajuste:**
  - **Idade máxima do veículo** (opcional): de 1 a 40 anos;
  - **Tipos de veículo aceitos**: caixas ônibus, micro e van. Nenhuma marcada = qualquer tipo;
  - **Ar-condicionado obrigatório**: sim ou não (padrão: não);
  - **Outras exigências** (opcional): uma por linha, até 10 linhas de até 200 caracteres;
  - **Reajuste**: índice (IPCA, INPC, IGP-M, "Outro" com o nome em até 10 caracteres, ou "Sem reajuste") e data-base (dia e mês, "dd/mm", data que existe em qualquer ano, então 29/02 é recusado: "Escolha um dia que exista em todos os anos."). Com "Sem reajuste", a data-base fica vazia. Com índice, a data-base é obrigatória;
  - o **próximo reajuste** não é digitado: é a primeira data-base depois de hoje (ex.: hoje 14/10/2026 e data-base 01/03 → 01/03/2027), como a 014a mostra. O sistema **não aplica** o reajuste: quem reajusta edita os valores com o motivo (RN-14).
  _(fonte: HANDOFF §2 [HIPÓTESE]; 014a; massa)_
- **RN-14** **Motivo na edição:** editar um contrato que já começou (situação Vigente ou Encerrado) exige um motivo (texto livre, até 200 caracteres, ex.: "Reajuste IPCA 2027", "Aditivo nº 3"), pedido no passo 3 antes de salvar. Contrato "A iniciar" se edita sem motivo. Salvar sem nenhuma mudança mostra "Nada mudou no contrato {número}." e não grava nada nem cria entrada no histórico. _(fonte: ADR-010 e 003 RN-3; HANDOFF §6, regra 13; decisão da coordenação, P-5)_

**Contrato: encerrar**
- **RN-15** **Encerrar contrato** abre um modal com:
  - **data de encerramento** (obrigatória): de hoje até o fim da vigência. Antes de hoje: "A data de encerramento não pode ser antes de hoje."; depois do fim da vigência: "A data de encerramento não pode passar do fim da vigência ({dd/mm/aaaa}).";
  - **motivo** obrigatório (até 200 caracteres);
  - o aviso fixo "Depois dessa data, o Movia não gera mais viagens para este contrato. Viagens já marcadas depois dela não são canceladas sozinhas: confira em Viagens.".

  O contrato **opera até o fim do dia** da data de encerramento e fica "Encerrado" a partir do dia seguinte. Até lá, a situação é "Vigente · encerra em dd/mm/aaaa" (ou "A iniciar", se ainda não começou). O fim da vigência original fica gravado, e o **fim efetivo** passa a ser a data de encerramento. Nada é apagado: linhas, turnos, viagens, medições e o próprio contrato continuam consultáveis.
  _(fonte: pedido da trilha; ADR-010; textos: [HIPÓTESE])_
- **RN-16** **Cancelar encerramento:** enquanto a data de encerramento não passou (hoje ≤ data), "Cancelar encerramento" pede um motivo obrigatório e volta o fim efetivo para o fim da vigência. Depois que a data passou, o contrato encerrado não reabre por esta demanda (ver Fora do escopo). Encerrar de novo um contrato já com encerramento marcado: 409 "Este contrato já tem encerramento marcado para dd/mm/aaaa.". _(fonte: [HIPÓTESE], para corrigir um encerramento por engano sem apagar nada)_
- **RN-17** **Situação** continua calculada na leitura, nunca gravada (014a RN-2), agora pelo **fim efetivo**: "A iniciar" (hoje antes do início), "Vigente" (do início ao fim efetivo, inclusive) e "Encerrado" (depois do fim efetivo). Um contrato encerrado antes de começar fica "Encerrado" a partir do dia seguinte à data de encerramento. Dia de hoje em `America/Sao_Paulo`. _(fonte: 014a RN-2; ADR-025, mesmo jeito da situação dos documentos)_

**Dados, histórico e permissões**
- **RN-18** **V60:** o cliente ganha a desativação (data, motivo e versão); o contrato ganha o encerramento (data e motivo), a versão, os dias de operação como conjunto de dias da semana, as linhas de veículos contratados (tipo, quantidade e valor mensal) e os tipos aceitos como conjunto. A migração converte o que a V18 já tem (o texto dos dias, os valores mensais por tipo e o texto "micro ou van") sem perder nada. Tudo com `empresa_id`, RLS forçado e índices começando por `empresa_id`; tabela nova entra no `CatalogoRlsTest`. O seed dos contratos (`scripts/gerar_seed_contratos.py`) passa a gerar os campos novos (ver Dados de teste). _(fonte: regras.md, "Multiempresa sempre"; 014a RN-1)_
- **RN-19** **A API valida tudo de novo**, sem confiar na tela: cada recusa sai em `ProblemDetail` pt-BR, 422 com o erro de cada campo e a mesma mensagem da tela, e nada é gravado. Cadastros simultâneos com o mesmo número de contrato ou o mesmo nome de cliente: só um é gravado, o outro recebe 422 com a mensagem de repetido. _(fonte: 006 RN-21 e CA-13)_
- **RN-20** **Permissões:**

  | Ação | administrador | diretor | administrativo | trafego | manutencao, motorista, cliente |
  |---|---|---|---|---|---|
  | Ver lista e ficha (014a) | sim | sim | sim | sim, sem financeiro | 403 |
  | Ver a aba Histórico | sim | sim | sim | não (403) | 403 |
  | Cadastrar e editar cliente e contrato | sim | sim | sim | não (403) | 403 |
  | Encerrar e cancelar encerramento | sim | sim | sim | não (403) | 403 |
  | Desativar e reativar cliente | sim | sim | sim | não (403) | 403 |

  - O que o perfil não pode fazer **não aparece** na tela; pela API, 403 em `ProblemDetail`.
  - O tráfego não vê o Histórico porque as entradas trazem os valores de cobrança e glosa, que são financeiro (014a RN-3).
  - O admin do sistema entra com o perfil `administrador` e herda tudo sem mudança (ADR-021).
  _(fonte: PROMPT-DESIGN §3, administrativo "tudo, menos edição de escala e de OS"; 014a RN-3; decisão da coordenação, P-1)_
- **RN-21** **Edição simultânea:** o painel e os modais mandam a versão que abriram. Se outra pessoa salvou o cliente ou o contrato depois disso, a gravação é recusada com 409 "Este contrato foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual." (ou "Este cliente…"), e nada é gravado. _(fonte: 006 RN-23)_
- **RN-22** **Histórico** (ADR-019), na mesma transação da gravação, com autor da sessão, instante e antes → depois só dos campos que mudaram:
  - entidade `cliente`: criação, alteração, desativação (com o motivo) e reativação;
  - entidade `contrato`: criação, alteração (com o motivo, quando exigido pela RN-14), encerramento (com a data e o motivo) e cancelamento do encerramento (com o motivo);
  - os turnos entram no histórico do **contrato**, por código: "Turno A: 06:00–14:00 → 05:30–14:00", "Incluiu o turno D 08:00–17:00", "Removeu o turno D";
  - valores em reais escritos em pt-BR ("R$ 58.500,00 → R$ 60.900,00"), dias por extenso, datas em dd/mm/aaaa.
  _(fonte: ADR-019; 003; HANDOFF §6, regra 13)_
- **RN-23** **Nada se apaga.** Não existe excluir cliente nem contrato nesta demanda (ver Fora do escopo). Contrato cadastrado por engano é encerrado com o motivo; cliente cadastrado por engano é desativado. _(fonte: ADR-010; decisão da coordenação, P-8)_
- **RN-24** **Aba Histórico do contrato:** mostra as entradas do contrato **e as do cliente dele**, estas com o selo "Cliente", da mais recente para a mais antiga, 10 por vez, com "Ver mais antigas", no padrão da ficha do ônibus (006 RN-12 a RN-14). Sem entradas (contrato vindo do seed): "Nenhuma alteração registrada desde o cadastro.". Erro: "Não foi possível carregar o histórico." com "Tentar de novo", sem derrubar a ficha. O histórico de um cliente sem contrato fica gravado, mas só aparece quando ele tiver um contrato. _(fonte: 006 RN-12 a RN-14; corte do analista)_

**O que o contrato entrega para as outras demandas da trilha**
- **RN-25** `ContratosDaEmpresa` (014a RN-5) passa a entregar, para quem tem o perfil do financeiro e para os módulos (as rotas do tráfego continuam com `semFinanceiro()`):
  - **id dos turnos** (além de código, início e fim) e a **versão** do contrato;
  - **vigência**: início, fim, **data de encerramento** (ou nula), motivo e **fim efetivo** (= a data de encerramento, se houver, senão o fim da vigência);
  - **dias de operação** como conjunto de dias da semana (o texto por extenso continua, para quem já o lê);
  - **cobrança**: modelo; **veículos contratados** (tipo, quantidade, valor mensal); valor por viagem; valor por km; mínimo mensal; valor da viagem extra; glosa por não realizada; glosa por atraso. Campo vazio = "não se aplica" ou "sem glosa", nunca zero inventado;
  - **tolerância** de atraso em minutos;
  - **exigências**: idade máxima, tipos aceitos como conjunto (e o texto antigo, "onibus" ou "micro ou van", enquanto a escala o ler), ar-condicionado e outras;
  - **reajuste**: índice, data-base e próximo (calculado);
  - `clientes()` com a situação do cliente (ativo ou desativado).

  Quem já lê a API (escala 015, viagens 018, medições 026, financeiro 030, lista de ônibus 037a) continua funcionando sem mudança de comportamento. _(fonte: 014a RN-5; trilha "operar sem a massa")_
- **RN-26** **Para a 018e (gerar as viagens):** gera viagens só nos dias em que **início ≤ dia ≤ fim efetivo**, só nos **dias da semana** do contrato e só nos turnos que existem no contrato naquele momento, com o horário do turno. Cliente desativado não muda nada aqui (ele não tem contrato vigente, RN-6). Feriados não estão no contrato (P-6). _(fonte: RN-10, RN-15, RN-17)_
- **RN-27** **Para a 026d (gerar a medição)**, o que ler do contrato e a conta que **bate com as 5 medições de setembro/2026 da massa (026)**. É a conta da massa, não regra confirmada do negócio [HIPÓTESE], e a 026d decide os detalhes:
  - **fixo mensal por veículo:** Σ (quantidade × valor mensal) de cada tipo. Ex.: CT-2024-007, 4 × R$ 58.500,00 = R$ 234.000,00; CT-2025-009, R$ 13.800,00 + R$ 10.400,00 = R$ 24.200,00;
  - **por viagem:** viagens regulares realizadas × valor por viagem. Ex.: CT-2025-002, 207 × R$ 215,00 = R$ 44.505,00;
  - **por km:** km rodado no mês × valor por km, e o mínimo mensal se a conta ficar abaixo dele. Ex.: CT-2023-011, 6.300 km × R$ 13,60 = R$ 85.680,00 (acima do mínimo de R$ 80.000,00). De onde vem o km (km por viagem da linha, 014d) é da 026d;
  - **mais** extras realizadas × valor da viagem extra (vazio = extra listada sem valor e com aviso). Ex.: CT-2024-007, 3 × R$ 890,00;
  - **menos** não realizadas × glosa por não realizada, e atrasos **acima** da tolerância (atraso > tolerância, em minutos) × glosa por atraso. Glosa vazia = item "sem glosa no contrato" (026). Ex.: CT-2024-007, − 4 × R$ 650,00 e − 7 × R$ 150,00 = R$ 233.020,00;
  - o mês é recortado pela vigência: dias antes do início e depois do **fim efetivo** não entram. Como cobrar o fixo de um mês incompleto (proporcional aos dias ou não) **não está definido** [HIPÓTESE]: a 026d decide e registra;
  - **a medição guarda uma fotografia** dos parâmetros usados (forma, valores, glosas, tolerância e versão do contrato). Editar o contrato depois não muda medição já gerada; refazer a medição em aberto com os valores novos é decisão da 026d;
  - o que é "pode ser abonada" **não vem do contrato**: fica com a 026d.
  _(fonte: 026, tabela e itens da massa; conta conferida pelo analista nos 5 contratos; PROMPT-DESIGN A5, "as regras de cobrança e glosa variam por cliente")_

## Critérios de aceite
Relógio dos testes: **14/10/2026, 10:00** (`America/Sao_Paulo`), salvo quando o critério disser outro. Dados: seed local da Irmãos Lessa (IML). "A administrativa" é `patricia.moura@exemplo.com.br`; "o diretor" é `diretor.lessa@exemplo.com.br`; "o tráfego" é `julio.ramos@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`.

**Lista e seed**
- **CA-1** (seed convertido) Dado o seed local depois da V60, Quando o diretor abre a ficha do CT-2024-007, Então vê os mesmos dados da 014a (CA-2 de lá), com "Todos os dias", e a cobrança "Fixo mensal por veículo: 4 ônibus × R$ 58.500,00". A ficha do CT-2025-009 mostra "1 micro × R$ 13.800,00 · 1 van × R$ 10.400,00" e os tipos aceitos "micro ou van". O script do seed gera o mesmo arquivo de novo, e o `SeedLocalTest` confere 5 clientes, 5 contratos e 10 turnos.
- **CA-2** (cliente sem contrato e filtro) Dado um cliente "Cerâmica Horizonte" cadastrado sem contrato, Quando o diretor abre a lista, Então vê uma linha "Sem contrato · Cerâmica Horizonte" e o contador "5 contratos · 1 cliente sem contrato". Quando filtra Situação "Sem contrato", Então vê só essa linha, e o endereço tem `?situacao=sem_contrato`.

**Cliente**
- **CA-3** (cadastrar cliente) Dado a administrativa na lista, Quando clica em "Novo cliente", preenche nome "Cerâmica Horizonte", CNPJ "11.222.333/0001-81", cidade "Pará de Minas/MG" e o contato "Joana Prado", "RH", "(37) 90000-1111", e salva, Então vê "Cliente Cerâmica Horizonte cadastrado." e a opção "Cadastrar um contrato para este cliente", e o histórico do cliente ganha a entrada de criação com a autora e os campos.
- **CA-4** (validações do cliente) Dado o painel "Novo cliente", Quando a administrativa tenta salvar:
  - sem nome → "Informe o nome do cliente.";
  - nome "mineração pedra alta " → "Já existe um cliente com este nome.";
  - CNPJ "11.222.333/0001-82" → "CNPJ inválido. Confira os números.";
  - CNPJ "23.456.789/0001-01" → "Este CNPJ já está no cliente Mineração Pedra Alta.";
  - contato "Joana Prado" sem telefone nem e-mail → "Informe o telefone ou o e-mail do contato.";

  Então nenhuma requisição é enviada pela tela. Dado as mesmas entradas direto na API, Então cada uma recebe 422 com a mesma mensagem, e nada é gravado.
- **CA-5** (editar cliente) Dado a ficha do CT-2025-002, Quando a administrativa clica em "Editar cliente", troca o telefone do contato de "(31) 90000-0202" para "(31) 90000-0222" e salva, Então a aba Resumo mostra o telefone novo, e a aba Histórico do contrato mostra, com o selo "Cliente", "Telefone do contato: (31) 90000-0202 → (31) 90000-0222", a autora e a data e hora.
- **CA-6** (desativar cliente bloqueado) Dado a Mineração Pedra Alta, com o CT-2024-007 vigente, Então o "⋯" e o painel não mostram "Desativar". Quando a API recebe o pedido de desativar, Então responde 409 "O cliente tem o contrato CT-2024-007 vigente ou a iniciar. Encerre o contrato antes de desativar o cliente.", e nada muda.
- **CA-7** (desativar e reativar cliente) Dado a "Cerâmica Horizonte" sem contrato, Quando a administrativa escolhe "Desativar" e confirma sem motivo, Então vê "Informe o motivo." e nada muda. Quando informa "Proposta não fechada" e confirma, Então a linha mostra "Cliente desativado", o "Editar cliente" some, a API recusa a edição com 409 "Cliente desativado não pode ser editado. Reative antes." e o cliente não aparece para escolha no painel "Novo contrato". Quando escolhe "Reativar", Então a linha volta a "Sem contrato" e o histórico do cliente tem "Desativou o cliente · Proposta não fechada" e "Reativou o cliente".

**Contrato**
- **CA-8** (cadastrar contrato fixo por veículo) Dado a "Cerâmica Horizonte" ativa, Quando a administrativa cadastra o contrato "CT-2026-014", vigência 01/11/2026 a 31/10/2027, segunda a sexta, turnos "1º" 06:00–15:00 e "2º" 15:00–00:00, "Fixo mensal por veículo" com 2 ônibus × R$ 41.000,00, viagem extra R$ 600,00, glosa por não realizada R$ 500,00, sem glosa por atraso, tolerância 10 min, idade máxima 10 anos, tipo ônibus, ar-condicionado obrigatório e reajuste IPCA com data-base 01/11, Então:
  - a ficha abre com situação "A iniciar", "segunda a sexta", o turno "2º 15:00–00:00 (termina no dia seguinte)", a cobrança e as glosas em R$, "Glosa por atraso: sem glosa" e "Próximo reajuste em 01/11/2027";
  - a lista tem a linha do CT-2026-014, e a da "Cerâmica Horizonte" sem contrato sumiu;
  - o histórico do contrato tem a entrada de criação, com os campos e os turnos.
- **CA-9** (outras formas de cobrança) Dado o painel "Novo contrato", Quando a administrativa escolhe "Por viagem", Então só aparece "Valor por viagem realizada". Quando escolhe "Por km, com mínimo mensal", Então aparecem "Valor por km" e "Mínimo mensal". Quando escolhe "Fixo mensal por veículo", Então aparecem as linhas de tipo, quantidade e valor, com "Adicionar tipo de veículo". Cada uma das três formas salva e aparece na ficha como na 014a RN-4.
- **CA-10** (validações do contrato) Dado o painel "Novo contrato", Quando a administrativa tenta salvar com, um caso por vez:
  - número "CT-2024-007" → "Já existe o contrato CT-2024-007 nesta empresa.";
  - vigência 01/11/2026 a 31/10/2026 → "O fim da vigência não pode ser antes do início.";
  - nenhum dia marcado → "Marque pelo menos um dia de operação.";
  - nenhum turno → "Cadastre pelo menos um turno.";
  - dois turnos "A" → "Já existe o turno A neste contrato.";
  - fixo mensal com dois tipos "ônibus", ou quantidade 0, ou valor R$ 0,00 → mensagem no campo;
  - tolerância 150 → "A tolerância vai de 0 a 120 minutos.";
  - reajuste IPCA sem data-base, ou data-base 29/02 → mensagem no campo;

  Então a tela vai para o passo com o erro e mostra "Corrija os campos marcados para continuar.". Dado as mesmas entradas direto na API, Então 422 com a mesma mensagem, e nada é gravado. Dado dois cadastros simultâneos com o número "CT-2026-020", Então só um é gravado.
- **CA-11** (editar com motivo: reajuste) Dado o CT-2024-007 (vigente), Quando o diretor edita o valor mensal por ônibus de R$ 58.500,00 para R$ 60.900,00 e tenta salvar sem motivo, Então vê "Informe o motivo." e nada muda. Quando informa "Reajuste IPCA 2027" e salva, Então a ficha mostra R$ 60.900,00, e o Histórico mostra "Valor mensal por ônibus: R$ 58.500,00 → R$ 60.900,00 · Reajuste IPCA 2027", o autor e a data e hora.
- **CA-12** (editar sem motivo, sem mudança e cliente fixo) Dado o CT-2026-014 (A iniciar) do CA-8, Quando a administrativa troca a tolerância de 10 para 15 sem motivo, Então salva. Quando abre "Editar contrato" e salva sem mudar nada, Então vê "Nada mudou no contrato CT-2026-014." e o histórico não ganha entrada. O cliente aparece só para leitura; pela API, a troca de cliente recebe 422 "O cliente do contrato não muda depois de cadastrado.".
- **CA-13** (turnos) Dado o CT-2024-007, cujo turno A tem linhas e viagens, Quando o diretor abre "Editar contrato", Então o remover do turno A está desabilitado com "Este turno tem linhas, viagens ou passageiros ligados."; pela API, remover o turno A recebe 409 e nada muda. Quando muda o turno A para 05:30–14:00, Então vê "As viagens já marcadas não mudam de horário.", e, ao salvar com o motivo, as viagens do seed do turno A continuam com os horários de antes, e o Histórico mostra "Turno A: 06:00–14:00 → 05:30–14:00". Dado o CT-2026-014, Quando a administrativa inclui o turno "3º" 00:00–06:00 e depois o remove (sem nada ligado), Então o histórico mostra "Incluiu o turno 3º 00:00–06:00" e "Removeu o turno 3º".
- **CA-14** (troca da forma de cobrança) Dado o CT-2026-014 fixo mensal, Quando a administrativa troca para "Por viagem" com R$ 250,00 e salva, Então a ficha só mostra o valor por viagem, e o histórico mostra a forma de cobrança e o valor de 2 ônibus × R$ 41.000,00 indo para vazio e o valor por viagem vindo de vazio para R$ 250,00.

**Encerrar**
- **CA-15** (encerrar) Dado o CT-2025-002 (vigência até 31/12/2026), Quando o diretor escolhe "Encerrar contrato", Então vê o aviso fixo da RN-15. Quando informa 13/10/2026, Então vê "A data de encerramento não pode ser antes de hoje."; com 05/01/2027, "A data de encerramento não pode passar do fim da vigência (31/12/2026).". Quando informa 30/11/2026 e o motivo "Cliente trocou de fornecedor" e confirma, Então:
  - a lista e a ficha mostram "Vigente · encerra em 30/11/2026";
  - `ContratosDaEmpresa.buscar` devolve o fim efetivo 30/11/2026, com o fim da vigência ainda 31/12/2026;
  - o Histórico mostra "Encerrou o contrato em 30/11/2026 · Cliente trocou de fornecedor";
  - nenhuma viagem, linha ou turno do contrato muda.
- **CA-16** (situação depois da data) Dado o CT-2025-002 com encerramento em 30/11/2026, Quando o relógio é 30/11/2026 23:59, Então a situação é "Vigente · encerra em 30/11/2026". Quando o relógio é 01/12/2026 00:00, Então é "Encerrado", sem nenhuma gravação nem entrada no histórico, e o "Cancelar encerramento" não aparece mais.
- **CA-17** (cancelar encerramento e encerrar duas vezes) Dado o CT-2025-002 com encerramento marcado e o relógio em 14/10/2026, Quando o diretor pede pela API um segundo encerramento, Então recebe 409 "Este contrato já tem encerramento marcado para 30/11/2026.". Quando escolhe "Cancelar encerramento" sem motivo, Então vê "Informe o motivo."; com o motivo "Cliente renovou", Então a situação volta a "Vigente", o fim efetivo volta a 31/12/2026 e o Histórico mostra "Cancelou o encerramento · Cliente renovou".

**Permissões, isolamento, estados e concorrência**
- **CA-18** (permissão) Dado o tráfego, Quando abre a lista e a ficha, Então não vê "Novo cliente", "Novo contrato", "Editar", "Encerrar", "Desativar" nem a aba Histórico; quando chama pela API cada rota de criar, editar, encerrar, cancelar encerramento, desativar, reativar e o histórico, Então recebe 403. Dado `edson.pires@exemplo.com.br` (manutenção), `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam as mesmas rotas, Então recebem 403. Dado a admin e o diretor, Então fazem tudo da RN-20.
- **CA-19** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um cliente e um contrato, Quando um administrador de B:
  - pede para editar, encerrar ou cancelar o encerramento do contrato de A, ou editar, desativar ou reativar o cliente de A → 404, e nada muda em A;
  - cadastra um contrato em B com o id do cliente de A → 422 "Escolha um cliente." (o cliente não existe para B), e nada é gravado;
  - cadastra em B um cliente com o mesmo nome e CNPJ do de A e um contrato com o mesmo número → aceito em B;
  - abre o Histórico do contrato de B → só entradas de B.

  O `CatalogoRlsTest` cobre as tabelas novas ou alteradas pela V60.
- **CA-20** (edição simultânea) Dado o diretor e a administrativa com o painel "Editar contrato" do CT-2024-007 aberto, Quando a administrativa salva primeiro e o diretor salva depois, Então o diretor recebe a mensagem da RN-21, o contrato fica com a alteração da administrativa, e o histórico tem só a entrada dela. O mesmo vale para "Editar cliente" e para o modal de encerrar aberto antes de uma edição.
- **CA-21** (estados) Dado o painel do contrato, Quando a administrativa clica em "Salvar contrato" duas vezes seguidas, Então só uma requisição sai, e o botão mostra "Salvando…". Dado que a rede cai ao salvar, Então o painel continua aberto com os dados e a mensagem da RN-3. Dado uma resposta lenta do Histórico, Então aparece o esqueleto; dado erro, "Não foi possível carregar o histórico." com "Tentar de novo", e o resto da ficha continua. Dado uma empresa sem nenhum cliente, Então a lista mostra "Nenhum contrato cadastrado ainda." com "Novo cliente" e "Novo contrato" para quem pode alterar, e só o texto para o tráfego. Dado o tráfego abrindo direto o endereço de um painel de edição, Então vê "Acesso não autorizado" (007). _(testes de componente)_
- **CA-22** (formatos pt-BR) Em toda a demanda, datas em dd/mm/aaaa, horas em HH:MM (24 h), valores como "R$ 1.234,56", CNPJ como 00.000.000/0000-00 e telefone como "(31) 90000-0101", na tela e no histórico. O campo de valor aceita "58500", "58.500" e "58.500,00" e grava 58500.00. _(teste de componente)_

## Dados de teste
Registros do `docs/design/dados-ficticios.json` (seed local da IML, 014a):

| Registro | Usado em |
|---|---|
| `cli_pedra_alta` / `ctr_001` CT-2024-007, fixo mensal, 3 turnos com linhas e viagens; **seed passa a ter 4 ônibus contratados** (234.000 ÷ 58.500, item da medição de setembro da massa) | CA-1, CA-6, CA-11, CA-13, CA-20 |
| `cli_vertente` / `ctr_002` CT-2025-002, por viagem, vigência até 31/12/2026, contato Marcelo Antunes (31) 90000-0202 | CA-5, CA-15, CA-16, CA-17 |
| `cli_atlas` / `ctr_004` CT-2025-009, fixo por tipo; **seed passa a ter 1 micro e 1 van** (R$ 24.200,00 da medição da massa), tipos aceitos micro e van | CA-1 |
| `cli_ferrovale` / `ctr_003` CT-2023-011, por km com mínimo | CA-9 (conferência da exibição) |
| `cli_vida_plena` / `ctr_005` CT-2026-001, por viagem | RN-27 (conta da medição) |
| CNPJ `23.456.789/0001-01` (Mineração Pedra Alta) | CA-4 |
| Cliente "Cerâmica Horizonte", CNPJ 11.222.333/0001-81 (válido, fictício) e contrato CT-2026-014: **criados no teste**, não entram no seed | CA-2, CA-3, CA-7, CA-8, CA-12 a CA-14 |
| Empresas A e B criadas no teste | CA-19 |
| Usuários do seed: Marcela Bastos (administrador), diretor.lessa, Patrícia Moura (administrativo), Júlio Ramos (tráfego), Edson Pires (manutenção), Renata Duarte (cliente) | CA-18, CA-20 |

O seed converte os dias por extenso da massa em dias da semana ("todos os dias" = segunda a domingo; "segunda a sábado"; "segunda a sexta") e o "micro ou van" em dois tipos aceitos.

## Fora do escopo
- **Versões do contrato** com "vale a partir de" (A5, "gera nova versão"): o histórico guarda o antes → depois, e a medição guarda a fotografia (RN-27). Ver P-2.
- Aplicar o reajuste pelo índice sozinho, buscar o índice na internet ou avisar a data-base: quem reajusta edita o valor com motivo. O aviso de renovação e de reajuste pode virar uma pendência do agendador (017b) numa demanda futura.
- **Excluir** cliente ou contrato, mesmo sem nada ligado (RN-23), e **reabrir** contrato depois que a data de encerramento passou.
- Cancelar sozinho as viagens marcadas depois do encerramento, ou contá-las no modal (RN-15).
- Feriados e exceções no calendário do contrato (P-6); escalas tipo 12x36 além dos dias da semana.
- Glosa em percentual, teto de glosa, multa contratual, regra de "pode ser abonada" e qualquer outra forma de cobrança além das três.
- Mais de um contato por cliente; exigências do cliente separadas das do contrato.
- Linhas, pontos e escala padrão (014d); gerar viagens (018e); gerar a medição (026d); contas (027b).
- Abas "Linhas e pontos" (já entregue pela 014b), "Passageiros", "Medições" e "Documentos" da ficha: nada muda nelas.
- Importar clientes e contratos por planilha; portal do cliente; exportar Excel e PDF.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Quem cadastra e edita clientes e contratos: só o admin da empresa, como no ônibus (006), ou também o diretor e o administrativo? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** administrador, diretor e administrativo, porque o contrato é a base da cobrança e o administrativo cuida de medição e faturamento (PROMPT-DESIGN §3), e a 026b já deu o abono aos três. O tráfego só vê (RN-20).
- [x] **P-2** (bloqueante? não) O A5 diz "editar contrato gera nova versão". Fazer versões com data de início agora? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não. Cada edição fica no histórico com antes → depois e motivo, e a medição guarda a fotografia dos valores usados (RN-27). Versões com "vale a partir de" ficam para quando houver reajuste no meio do mês na prática.
- [x] **P-3** (bloqueante? não) Encerrar o contrato cancela sozinho as viagens marcadas depois da data? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não. O modal avisa, e o cancelamento continua pelo caminho das viagens (018b), com motivo. A 018e não gera viagens depois do fim efetivo.
- [x] **P-4** (bloqueante? não) No fixo mensal, de onde vem quantos veículos se cobra: das linhas (veículos padrão) ou de um número no contrato? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** um número no contrato, por tipo de veículo (RN-12), porque o veículo padrão das linhas muda e a cobrança não deveria mudar com ele.
- [x] **P-5** (bloqueante? não) Toda edição de contrato pede motivo? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** só a do contrato que já começou (Vigente ou Encerrado). Contrato "A iniciar" ainda é rascunho na prática e se corrige sem motivo (RN-14).
- [x] **P-6** (bloqueante? não) Os dias de operação precisam tratar feriados? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não nesta demanda. O contrato guarda só os dias da semana; feriado é tratado na geração (018e) ou cancelando a viagem.
- [x] **P-7** (bloqueante? não) Cliente com contas a receber em aberto pode ser desativado? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** sim. Desativar só tira o cliente das escolhas novas; as contas dele continuam e seguem sendo cobradas (RN-8).
- [x] **P-8** (bloqueante? não) Existe "excluir contrato criado por engano"? — quem responde: Isabela. **Decidido pela coordenação em 14/10/2026:** não nesta demanda. Contrato por engano é encerrado com o motivo (RN-23), e o número fica ocupado.
- [ ] **P-9** (bloqueante? não) Perguntas para o diretor, para confirmar as hipóteses da cobrança (a demanda já funciona com qualquer resposta, porque tudo é configuração por contrato) — quem responde: diretor do cliente-piloto:
  - "Como o senhor cobra cada cliente: um valor fixo por ônibus no mês, um valor por viagem ou pelos quilômetros rodados? Algum cliente cobra de outro jeito?"
  - "Quando um ônibus atrasa ou uma viagem não acontece, o cliente desconta alguma coisa? Quanto, e a partir de quantos minutos de atraso?"
  - "O valor do contrato sobe todo ano? Por qual índice e em que mês?"
  - "O cliente exige ônibus com no máximo quantos anos, ou com ar-condicionado?"
  - "Quando um contrato acaba no meio do mês, o senhor cobra o mês inteiro ou só os dias rodados?"

## Notas do analista
- **Tamanho:** é a maior demanda da trilha, perto do limite de 3 dias. O núcleo cabe porque a lista, a ficha, a API de leitura e as tabelas já existem (014a). Se apertar, o corte proposto, nesta ordem, é: (1) o filtro de Situação da lista (RN-1), mantendo a linha "Sem contrato"; (2) o "Cancelar encerramento" (RN-16), que vira demanda própria; (3) a aba Histórico (RN-24), mantendo a gravação do histórico, que é obrigatória. Cadastrar, editar, encerrar e desativar não se cortam: são o que destrava a trilha.
- **Conta da medição conferida com a massa (RN-27):** CT-2024-007 = 4 × 58.500 + 3 × 890 − 4 × 650 − 7 × 150 = R$ 233.020,00; CT-2025-002 = 207 × 215 + 2 × 215 = R$ 44.935,00; CT-2023-011 = 6.300 km × 13,60 = R$ 85.680,00; CT-2025-009 = 13.800 + 10.400 + 380 = R$ 24.580,00; CT-2026-001 = 120 × 180 + 4 × 180 = R$ 22.320,00. As cinco batem com a tabela da 026. É coerência com a massa fictícia, não confirmação do negócio.
- **Quantidades contratadas no seed:** saem dessa mesma conta (4 ônibus no CT-2024-007; 1 micro e 1 van no CT-2025-009). A massa não tinha o campo, então o `gerar_dados_ficticios.py` pode ganhar o campo também; se o dev preferir, só o seed dos contratos o recebe.
- **Ligação com as outras demandas da trilha:** a 014d precisa dos ids dos turnos e do fim efetivo; a 018e, dos dias da semana, dos turnos e do fim efetivo (RN-26); a 026d, da RN-27 inteira; a 027b, da situação do cliente (RN-8). Os analistas dessas demandas devem citar estas RN, e não redefinir os campos.
- **Compatibilidade:** a escala (015b, `CalculoDosCandidatos`) lê o tipo exigido como texto ("onibus", "micro ou van"). A RN-25 mantém o texto enquanto houver leitor; trocar a escala para o conjunto de tipos é opcional aqui.
- **Sem desenho próprio:** `Cadastros-Clientes.dc.html` ainda é só um aviso. A tela segue a lista, o painel em passos e o modal de desativar do Ônibus (037a, 037b), e o padrão de botões do revamp. Se o editor de design ganhar a tela de clientes depois, o acabamento vai para `docs/polimento.md`.
- **Risco:** a V60 mexe em colunas que a V18 criou e que vários módulos leem (dias por extenso, tipo exigido, valores por tipo). A conversão precisa manter a API de leitura igual para quem já a usa (RN-25); os testes da 014a, 015b, 026 e 037a devem continuar verdes sem mudança.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração `V70__clientes_e_contratos_criar_editar_e_encerrar.sql`** (a demanda previa V60, número já usado na `main`; V70 foi o reservado):
  - `cliente` ganha `ativo`, `desativado_em`, `desativacao_motivo` e `versao`, com CHECK de coerência; índices únicos `(empresa_id, lower(btrim(nome)))` e `(empresa_id, dígitos do CNPJ)`, que são a garantia final contra dois cadastros simultâneos (RN-19);
  - `contrato` ganha `dias_semana smallint[]` (1 = segunda … 7 = domingo), `tipos_aceitos varchar(10)[]`, `encerramento_data`, `encerramento_motivo` (CHECK: data ≤ fim da vigência, com motivo) e `versao`;
  - tabela nova `contrato_veiculo` (tipo, quantidade 1–99, valor mensal > 0), com `empresa_id`, índice começando por `empresa_id`, RLS habilitado e forçado e política por `empresa_atual()`;
  - a conversão roda empresa por empresa (o RLS está forçado também para o dono): o texto dos dias vira o conjunto (função `dias_da_semana_do_texto`), o "micro ou van" vira os tipos aceitos (`tipos_do_texto`) e os valores mensais por tipo viram linhas de `contrato_veiculo` com quantidade 1 [HIPÓTESE: a V18 não tinha a quantidade];
  - as colunas da V18 continuam e a aplicação grava as duas formas juntas (o texto dos dias, os valores por tipo, o tipo exigido em texto e o `reajuste_proximo`), porque escala, medições, financeiro e viagens leem essas colunas direto; um gatilho `BEFORE INSERT` preenche os conjuntos de quem só grava as colunas antigas (os testes dos outros módulos). Reversível (comentário "Para desfazer").
- **Backend (`contratos`):** `CadastroDeClientes` (cadastrar, editar, desativar, reativar) e `CadastroDeContratos` (cadastrar, editar com turnos e veículos, encerrar, cancelar o encerramento, turnos em uso), com SQL direto e o histórico pelo `RegistroDeHistorico` na mesma transação; `Formatos` (pt-BR, CNPJ, telefone, data-base, próximo reajuste); `ProblemaDosContratos` + `ErrosDosContratos` (`ProblemDetail` 422 com `erros` por campo, 409, 404). `ServicoDeContratos` passa a calcular a situação pelo fim efetivo e o próximo reajuste na leitura (RN-13, RN-17) e entrega o que a RN-25 pede (ids dos turnos, versão, encerramento, fim efetivo, dias da semana, veículos, tipos aceitos, `ativo` do cliente).
- **Auditoria:** `HistoricoDeRegistros.consultarAlteracoes(List<Alvo>, …)`, para juntar numa página as entradas do contrato e do cliente dele (RN-24).
- **Rotas:** `GET /api/contratos/clientes`; `POST /api/contratos/clientes`, `PUT /api/contratos/clientes/{id}`, `POST …/clientes/{id}/desativar` e `…/reativar`; `POST /api/contratos`, `PUT /api/contratos/{id}`, `POST /api/contratos/{id}/termino` (encerrar) e `…/termino/cancelar`; `GET /api/contratos/{id}/turnos-em-uso` e `GET /api/contratos/{id}/historico?pagina=`. Escrita, turnos em uso e histórico só para administrador, diretor e administrativo (RN-20).
- **Frontend (`contratos`):** a lista junta contratos e clientes (linha "Sem contrato"), com o filtro Situação em chips e em `?situacao=`, os botões "Novo cliente" (contorno) e "Novo contrato" (vermelho) e o "⋯"; `PainelDoCliente`, `PainelDoContrato` (3 passos), `ModalDeMotivo` (desativar, encerrar, cancelar o encerramento) e `AcoesDosContratos`; a ficha ganha "Editar contrato", "Encerrar contrato"/"Cancelar encerramento", "Editar cliente", a situação "Vigente · encerra em", os veículos contratados e a aba Histórico.
- **Seed:** `scripts/gerar_seed_contratos.py` passa a gerar os dias da semana, os tipos aceitos e os veículos contratados (4 ônibus no CT-2024-007; 1 micro e 1 van no CT-2025-009, conferidos com as medições de setembro da massa). Só o seed dos contratos recebe a quantidade; a massa (`dados-ficticios.json`) não mudou.
- **Riscos:** a V70 mexe em colunas que vários módulos leem; por isso nada da V18 sai e a leitura antiga continua igual. Turnos em uso são conferidos por SQL nas tabelas `escala_padrao`, `viagem` e `passageiro` (como as outras leituras entre módulos já fazem), e a chave estrangeira continua sendo a garantia final.

## Notas do dev
Branch: `demanda/014c-clientes-e-contratos-criar-editar-e-encerrar`.

**Como testar à mão** (perfil local, com o seed):
1. Entre como `patricia.moura@exemplo.com.br` e abra Clientes e linhas (`/clientes`). "Novo cliente": Cerâmica Horizonte, CNPJ 11.222.333/0001-81, Pará de Minas/MG, Joana Prado, RH, (37) 90000-1111. O painel mostra "Cliente Cerâmica Horizonte cadastrado." e "Cadastrar um contrato para este cliente". Fechando, a lista mostra a linha "Sem contrato" e o contador "5 contratos · 1 cliente sem contrato"; o chip "Sem contrato" filtra e vai para `?situacao=sem_contrato`.
2. Pelo "⋯" da linha, "Novo contrato": CT-2026-014, 01/11/2026 a 31/10/2027, segunda a sexta, turnos 1º 06:00–15:00 e 2º 15:00–00:00 ("termina no dia seguinte"), fixo mensal com 2 ônibus × 41.000, viagem extra 600, glosa por não realizada 500, tolerância 10, idade 10, ônibus, ar-condicionado, IPCA 01/11. A ficha abre "A iniciar", com "2 ônibus × R$ 41.000,00", "Glosa por atraso: sem glosa" e o próximo reajuste em 01/11/2027.
3. Na ficha do CT-2024-007 (vigente), "Editar contrato": o "Remover" do turno A fica desabilitado com a dica; mudar o horário do A mostra "As viagens já marcadas não mudam de horário."; salvar pede o motivo. A aba Histórico mostra a entrada com o motivo.
4. Na ficha do CT-2025-002, "Encerrar contrato" com 30/11/2026 e um motivo: "Vigente · encerra em 30/11/2026" e "Cancelar encerramento" no lugar de "Encerrar contrato". Com `julio.ramos@…` (tráfego), nada disso aparece, nem a aba Histórico.

**Decisões tomadas**
- **Rotas do encerramento: `/termino` e `/termino/cancelar`**, não `/encerrar`: o teste da 021b (`JanelaEDesbloqueioTest.ca19`) proíbe rota da API com "encerr" (ninguém encerra bloqueio de login pela API). Os textos da tela continuam "Encerrar contrato" e "Cancelar encerramento".
- **Histórico com rótulo e valor em pt-BR** ("Valor mensal por ônibus", "R$ 58.500,00", "30/11/2026"), gravados assim na entrada (as entradas são só para ler). Turnos por código ("Turno A"): incluir é antes vazio, remover é depois vazio, e a tela escreve "Incluiu o turno 3º 00:00–06:00" e "Removeu o turno 3º". Encerrar e cancelar o encerramento são `alteracao` com `detalhe.acao` = `encerramento` ou `cancelamento_do_encerramento` (sem operação nova na auditoria). No fixo mensal, cada tipo tem duas linhas: "Quantidade de ônibus" e "Valor mensal por ônibus".
- **CNPJ:** conferido contra os outros clientes antes dos dígitos verificadores, para o CA-4 ("23.456.789/0001-01" é da Pedra Alta). Os CNPJs da massa são fictícios e não têm os verificadores certos; por isso, na edição, campo que não mudou (CNPJ, cidade, telefone, e-mail) não é conferido de novo.
- **[HIPÓTESE] textos novos:** "Use o formato Cidade/UF, ex.: Itabirito/MG.", "Informe o DDD e o número, ex.: (31) 90000-0101.", "Informe um e-mail válido.", "Informe o nome do contato." (cargo, telefone ou e-mail sem o nome), "Este cliente já está desativado.", "Este contrato já está encerrado." (encerrar depois do fim da vigência), "Este contrato não tem encerramento marcado.", "O contrato foi encerrado em dd/mm/aaaa e não reabre." (cancelar depois da data), "O fim da vigência não pode ser antes do encerramento marcado (…)".
- **[HIPÓTESE] próximo reajuste:** a primeira data-base depois de hoje **e** do início da vigência (assim o CT-2026-014, que começa em 01/11/2026, reajusta em 01/11/2027, como no CA-8). Calculado na leitura; a coluna `reajuste_proximo` continua gravada para quem a lê.
- **[HIPÓTESE] reajuste no painel:** "Sem reajuste" vem marcado no contrato novo; o índice "Outro" leva o nome em até 10 caracteres.
- **Motivo:** o servidor só o exige quando algo mudou num contrato Vigente ou Encerrado; sem mudança, responde "Nada mudou" (0 mudanças) sem pedir motivo. A tela pede o motivo quando o formulário foi mexido. No "A iniciar", um motivo informado também é gravado.
- **Edição simultânea:** a versão vai no painel do cliente, no do contrato e nos modais (desativar, encerrar, cancelar); versão nula não é conferida (só chamadas diretas à API).
- **Turno com id que não é do contrato** entra como turno novo [HIPÓTESE]; turno em uso removido recebe 409 com a frase da RN-11.
- **Datas** nos campos `type="date"` (o navegador mostra dd/mm/aaaa em pt-BR); horários em `type="time"`; valores em texto com "58500", "58.500" ou "58.500,00" e formatação ao sair do campo.

**Divergências com a demanda (vale a `main`)**
- Endereços: a lista e a ficha estão em `/clientes` e `/clientes/:id` (042), não em `/cadastros/clientes`.
- Migração: V70 (reservada), não V60.
- CA-1 "Fixo mensal por veículo: 4 ônibus × R$ 58.500,00": a ficha mostra "Cobrança: Fixo mensal por veículo" e "Veículos contratados: 4 ônibus × R$ 58.500,00", no padrão de pares da 014a; os dias aparecem com maiúscula ("Todos os dias").
- CA-8 "Próximo reajuste em 01/11/2027": a ficha mantém o formato da 014a, "Próximo reajuste: IPCA em 01/11/2027 (em N dias)".
- CA-21 "o tráfego abrindo direto o endereço de um painel de edição": os painéis não têm endereço próprio (abrem por botão, como no ônibus); o tráfego não vê os botões e a API responde 403.
- RN-8 (027b e 022 não oferecerem cliente desativado): a API entrega `ativo` em `ContratosDaEmpresa.clientes()` e em `GET /api/contratos/clientes`; hoje não existe tela de conta a receber nova nem de passageiro novo para filtrar. Quem fizer essas telas filtra por `ativo`.

**Testes por critério**

| CA | Testes |
|---|---|
| CA-1 | `SeedLocalTest.conferirContratos` (4 ônibus; 1 micro e 1 van; dias da semana e tipos aceitos dos 5 contratos); `contratos-014c.spec.ts` "RN-10 e CA-1"; e2e `zzz-contratos-014c.spec.ts` "CA-1"; seed regerado pelo script sem diferença |
| CA-2 | `contratos-014c.spec.ts` "CA-2" (linha "Sem contrato", contador, filtro e `?situacao=`); `CadastroDeContratosApiTest.ca3_…` (o cliente novo na lista dos clientes) |
| CA-3 | `CadastroDeContratosApiTest.ca3_…` (criação, autora e campos no histórico); `contratos-014c.spec.ts` "CA-3 e RN-5"; e2e |
| CA-4 | `CadastroDeContratosApiTest.ca4_…` (422 com a mensagem de cada caso, nada gravado); `contratos-014c.spec.ts` "CA-4" (nenhuma requisição) |
| CA-5 | `CadastroDeContratosApiTest.ca5_…` (telefone novo e a entrada do cliente no histórico do contrato); `contratos-014c.spec.ts` "CA-5 e CA-21" (selo "Cliente") |
| CA-6 | `CadastroDeContratosApiTest.ca6_…` (409 com a frase, nada muda); a ação não aparece: `ListaDeContratos.podeDesativar` |
| CA-7 | `CadastroDeContratosApiTest.ca7_…` (motivo, edição recusada, contrato recusado, reativar, 409 "já está ativo", histórico); `contratos-014c.spec.ts` "CA-17 e CA-7" e "RN-1" |
| CA-8 | `CadastroDeContratosApiTest.ca8_…`; `contratos-014c.spec.ts` "CA-8 e CA-21"; e2e |
| CA-9 | `CadastroDeContratosApiTest.ca9_…`; `contratos-014c.spec.ts` "CA-9" |
| CA-10 | `CadastroDeContratosApiTest.ca10_…` (cada caso com 422 e a mensagem, e dois cadastros simultâneos do CT-2026-020: um 200 e um 422); `contratos-014c.spec.ts` "CA-10" |
| CA-11 | `CadastroDeContratosApiTest.ca11_…`; `contratos-014c.spec.ts` "CA-11 e CA-13" |
| CA-12 | `CadastroDeContratosApiTest.ca12_…` (sem motivo no A iniciar, "nada mudou" sem entrada, cliente fixo); `contratos-014c.spec.ts` "RN-21" (sem campo de motivo no A iniciar) |
| CA-13 | `CadastroDeContratosApiTest.ca13_…` (turnos em uso, 409, horário com histórico, incluir e remover o 3º); `contratos-014c.spec.ts` "CA-11 e CA-13" (remover desabilitado com a dica e o aviso) |
| CA-14 | `CadastroDeContratosApiTest.ca14_…` |
| CA-15 | `CadastroDeContratosApiTest.ca15_…` (datas, fim efetivo pela `ContratosDaEmpresa.buscar`, histórico, linhas e turnos intactos); `contratos-014c.spec.ts` "CA-15" (modal) e "CA-15 e CA-16" (ficha); e2e |
| CA-16 | `CadastroDeContratosApiTest.ca16_…` (30/11 23:59 Vigente, 01/12 00:00 Encerrado, sem entrada nova, cancelar recusado) |
| CA-17 | `CadastroDeContratosApiTest.ca17_…`; `contratos-014c.spec.ts` "CA-17 e CA-7"; e2e |
| CA-18 | `CadastroDeContratosApiTest.ca18_…` (tráfego, manutenção, cliente e motorista com 403 em todas as rotas; tráfego lê a ficha sem financeiro; a admin faz tudo); `contratos-014c.spec.ts` "CA-18 e CA-21" e "RN-2 e CA-18"; e2e "CA-18" |
| CA-19 | `CadastroDeContratosApiTest.ca19_bNaoMexe…` (404 em tudo de A, 422 "Escolha um cliente.", mesmos nomes e número em B, histórico só de B) e `ca19_contratoVeiculoIsoladoPorQueryNativa`; `CatalogoRlsTest` com `contrato_veiculo` |
| CA-20 | `CadastroDeContratosApiTest.ca20_…` (contrato, modal de encerrar aberto antes e cliente); `contratos-014c.spec.ts` "RN-21" |
| CA-21 | `contratos-014c.spec.ts` "CA-8 e CA-21" (uma requisição e "Salvando…"), "RN-3" (descartar e sem rede), "CA-5 e CA-21" (esqueleto e erro do histórico), "CA-21" e "CA-18 e CA-21" (vazio) |
| CA-22 | `FormatosTest`; `contratos-014c.spec.ts` "CA-22" |

**Verificação (26/10/2026):** VERIFICACAO_AQUI

**Débitos técnicos**
- Escala, medições, financeiro, viagens e linhas ainda leem as colunas antigas do contrato direto no banco (não pela `ContratosDaEmpresa`); quando passarem a ler o conjunto de dias, os tipos aceitos e os veículos, as colunas da V18 e o gatilho da V70 podem sair.
- A quantidade dos contratos convertidos pela V70 num banco que não seja o seed entra como 1: confira e corrija editando o contrato.
- A lista dos clientes e a dos contratos vão inteiras para o painel (aviso de repetido); se a empresa tiver centenas de clientes, trocar por uma conferência na API.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
