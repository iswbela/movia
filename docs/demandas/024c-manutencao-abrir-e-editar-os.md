---
id: 024c
titulo: Abrir uma OS (nova ou pelo plano preventivo) e corrigir os dados de uma OS
status: concluida
prioridade: MVP
depende_de: [003, 024, 024b]
telas: ["PROMPT-DESIGN A8 Manutenção (kanban, detalhe da OS, plano preventivo com o botão “Gerar OS”)", "PROMPT-DESIGN A6 (ficha do ônibus, aba Manutenção)", "Mapa.html: Manutenção (não acessível nesta sessão; conferir no PR, polimento.md linha 11)"]
perfis: [administrador, diretor, manutencao, administrativo, trafego]
criada_em: 2026-10-10
---

# 024c — Abrir uma OS (nova ou pelo plano preventivo) e corrigir os dados de uma OS

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 024 mostra as OS e a 024b as move até a conclusão, mas **só existem as 9 OS do seed**: ninguém consegue registrar o ar-condicionado que parou hoje nem mandar o 1003 fazer o alinhamento vencido há 1.200 km. O design prevê o botão **"Gerar OS"** no plano preventivo (PROMPT-DESIGN A8) e OS com origem em plano, ocorrência, checklist ou tráfego (A8, "Cartão").

Esta demanda é a segunda metade do pedido "024b — abrir OS, mover entre status e concluir com custos e km", dividido porque passava de 3 dias (ver 024b, "Contexto e problema"). Ela usa a ligação OS ↔ item do plano e o histórico da OS criados na 024b.

## Objetivo
Quem cuida da manutenção abre uma OS em poucos campos, pelo kanban, pela ficha do ônibus ou direto do item vencido do plano, e corrige os dados de uma OS ainda em andamento (ou os custos de uma concluída), com tudo no histórico.

## Histórias
- Como manutenção, quero abrir uma OS quando o motorista avisa um defeito, para o conserto entrar no quadro.
- Como manutenção, quero gerar a OS direto do item vencido do plano, para não digitar de novo o que o sistema já sabe.
- Como manutenção, quero marcar que a OS "impede rodar", para o ônibus sair da escala na hora.
- Como diretor, quero corrigir a previsão ou a oficina de uma OS, e corrigir um custo lançado errado, com o motivo guardado.

## Regras de negócio

**Abrir**
- **RN-1** **Onde se abre**, para quem pode (RN-11):
  - botão "Nova OS" (grafite) no cabeçalho da Manutenção, nas duas abas;
  - botão "Nova OS" na aba Manutenção da ficha do ônibus (024), com o ônibus já escolhido;
  - botão "Gerar OS" em cada linha **vencida** ou **próxima** da aba Plano preventivo e do plano na ficha, com tipo, ônibus, item e descrição já preenchidos (RN-4).

  _(fonte: PROMPT-DESIGN A8 "Botão Gerar OS"; "Nova OS" e lugares: [HIPÓTESE])_
- **RN-2** **Painel lateral "Nova OS"** (o mesmo padrão de painel da 006), campos nesta ordem:

  | Campo | Regra |
  |---|---|
  | Ônibus | obrigatório; busca por prefixo ou placa entre os **ativos** da empresa |
  | Tipo | obrigatório: Preventiva · Corretiva, em botões, **sem** valor inicial |
  | Itens do plano | só para Preventiva: os itens do plano do ônibus escolhido, com a situação ("vencida há 1.200 km"), para marcar; opcional |
  | Descrição | obrigatória; até 1.000 caracteres |
  | Origem | obrigatória: Plano preventivo · Checklist do motorista · Tráfego · Ocorrência · Outra. "Ocorrência" pede o número (ex.: "OC-0405"), até 20 caracteres; "Outra" pede um texto até 120 caracteres |
  | Impede rodar | obrigatório: Sim · Não, **sem** valor inicial; abaixo, a dica "Com “Sim”, o ônibus fica “Na oficina” e as viagens dele viram conflito na Escala." |
  | Oficina | obrigatória: Própria · Terceirizada; Terceirizada pede o nome, até 120 caracteres |
  | Responsável | opcional; texto até 120 caracteres, pré-preenchido com o nome de quem abre |
  | Previsão de saída | opcional; dd/mm/aaaa HH:MM; não pode ser antes de agora |

  Botões "Cancelar" e "Abrir OS". Esc equivale a "Cancelar". _(fonte: campos da massa `ordens_servico` e do cartão no A8; origens: valores da massa ("plano", "ocorrência OC-…", "checklist do motorista", "tráfego"); sem valor inicial em Tipo e Impede rodar: [HIPÓTESE], para ninguém salvar "não impede" sem perceber; demais: [HIPÓTESE])_
- **RN-3** **Ao abrir:**
  - número = o próximo da empresa (maior + 1: com o seed, **OS-0242**), único por empresa mesmo com duas aberturas no mesmo instante;
  - status **Aberta**, abertura = agora, retrabalho = não;
  - a origem fica gravada como o texto da 024 (RN-5), no formato da massa: "plano (alinhamento e balanceamento — vencida há 1.200 km)", "ocorrência OC-0405", "checklist do motorista", "tráfego" ou o texto de "Outra" [HIPÓTESE: até a 023b ligar a ocorrência de verdade];
  - o painel fecha, o cartão aparece na coluna Aberta (primeiro, por ser o mais recente, 024 RN-4), e aparece "OS-0242 aberta para o 1003." com "Ver OS";
  - com "Impede rodar" = Sim, o ônibus fica "Na oficina" na hora (024 RN-3), e a Home e a Escala mudam sozinhas (024b RN-6).

  _(fonte: 024 RN-1 e RN-3; número sequencial: formato "OS-0241" da massa; textos: [HIPÓTESE])_
- **RN-4** **"Gerar OS" pelo plano** abre o painel com: ônibus do item, Tipo = Preventiva, o item marcado em "Itens do plano", Descrição = nome do item ("Alinhamento e balanceamento") e Origem = Plano preventivo. O resto segue a RN-2. **Item já ligado a uma OS não concluída nem cancelada** não tem "Gerar OS": no lugar, o link "OS-0240 aberta", que abre o detalhe (ex.: 1005 "Troca de óleo"). Na Nova OS, esse item aparece desabilitado com "já está na OS-0240". A API recusa ligar o mesmo item a duas OS abertas com 409 "Este item do plano já está na OS-0240.". _(fonte: PROMPT-DESIGN A8 "Botão Gerar OS"; trava de duplicidade: [HIPÓTESE], a massa tem a OS-0230 cancelada por "Duplicada")_
- **RN-5** **Validações** (na tela ao sair do campo e ao salvar; de novo na API, 422 em `ProblemDetail` pt-BR com o erro de cada campo):

  | Caso | Mensagem |
  |---|---|
  | Ônibus vazio | "Escolha o ônibus" |
  | Ônibus desativado ou de outra empresa (API) | "Escolha um ônibus ativo da empresa" |
  | Tipo sem escolha | "Escolha o tipo" |
  | Descrição vazia | "Descreva o serviço" |
  | Descrição acima de 1.000 caracteres | "Use até 1.000 caracteres" |
  | Origem sem escolha | "Escolha a origem" |
  | Ocorrência sem número | "Informe o número da ocorrência" |
  | Impede rodar sem escolha | "Diga se o ônibus pode rodar" |
  | Terceirizada sem nome | "Informe o nome da oficina" |
  | Previsão antes de agora | "A previsão não pode ser antes de agora" |
  | Item do plano de outro ônibus (API) | "Escolha itens do plano deste ônibus" |

  Com erro, "Corrija os campos marcados para continuar." e nada é enviado. _(fonte: [HIPÓTESE])_

**Editar**
- **RN-6** **"Editar"** no detalhe da OS (024), só para OS **Aberta, Em diagnóstico, Aguardando peça ou Em execução**. Abre o mesmo painel, título "Editar a OS-0241", com os campos da RN-2 **menos Ônibus e Tipo** (que não mudam: OS errada se cancela, 024b RN-11). Itens do plano podem ser marcados ou desmarcados. Botões "Cancelar" e "Salvar alterações". OS concluída ou cancelada não tem "Editar"; a API recusa com 409 "OS concluída ou cancelada não pode ser editada.". _(fonte: [HIPÓTESE])_
- **RN-7** **Ao salvar a edição:** só os campos que mudaram vão para o histórico da OS (024b RN-16), uma linha por campo ("Previsão: 07/10/2026 12:00 → 08/10/2026 18:00", "Impede rodar: não → sim", "Oficina: Própria → Terceirizada — Auto Elétrica Sol (fictícia)"). Aviso "Alterações da OS-0241 salvas (2 mudanças)."; sem mudança, "Nada mudou na OS-0241." e nenhuma entrada. Mudar "Impede rodar" muda o "Na oficina" na hora (024 RN-3). Se outra pessoa salvou ou moveu a OS depois que o painel abriu: 409 "Esta OS foi alterada por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual." e nada é gravado. _(fonte: padrão da 006/013b; textos: [HIPÓTESE])_
- **RN-8** **Corrigir custos de OS concluída:** no detalhe de uma OS concluída, "Corrigir custos" abre um modal com Peças, Mão de obra e **motivo obrigatório** (3 a 300 caracteres). Km na conclusão e plano **não** se corrigem aqui [HIPÓTESE: km errado se corrige no cadastro do ônibus (006); se o serviço não foi bem feito, reabre-se (024b)]. Sem motivo: 422 "Informe o motivo.". Valores com as regras da 024b (RN-8). Histórico: "Peças: R$ 680,00 → R$ 860,00", "Motivo: …". _(fonte: HANDOFF §6 "nada se perde"; ADR-010; [HIPÓTESE])_

**Estados**
- **RN-9** Salvando: "Abrindo…" / "Salvando…", e um segundo clique não envia outra requisição. Falha ou sem conexão: o painel continua aberto com o que foi digitado e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.". Lista de ônibus vazia na busca: "Nenhum ônibus ativo com “1099”.". Ônibus sem plano preventivo, em Preventiva: "Este ônibus não tem itens no plano preventivo.". _(fonte: padrão da 006/013b; [HIPÓTESE])_

**Auditoria**
- **RN-10** Abrir grava no histórico da OS a entrada "Abriu a OS" com os valores iniciais (autor da sessão, instante). Editar e corrigir custos: RN-7 e RN-8. Ligar e desligar item do plano: "Itens do plano: + Alinhamento e balanceamento" / "− Lubrificação geral". _(fonte: HANDOFF §6, regra 13; 003)_

**Permissões**
- **RN-11** Abrir, editar e corrigir custos: **administrador, diretor e manutenção**, os mesmos que movem a OS (024b RN-15). Administrativo e tráfego só veem: sem "Nova OS", "Gerar OS", "Editar" nem "Corrigir custos"; pela API, 403 em `ProblemDetail` pt-BR. Motorista e cliente sem acesso. _(fonte: 024b RN-15; PROMPT-DESIGN §3; o tráfego também abre OS no design (origem "tráfego"), mas aqui fica só com leitura até a P-1)_

## Critérios de aceite
"Hoje" é o dia em que o seed rodou, com o relógio às 06:40. Usuários do seed da IML; cada CA parte do seed sem alterações.

**Abrir**
- **CA-1** (nova OS) Dado `edson.pires@exemplo.com.br` no kanban, Quando clica em "Nova OS", Então abre o painel com os campos da RN-2 nessa ordem, Tipo e Impede rodar sem escolha e Responsável "Edson Pires". Quando escolhe o 1017, Corretiva, descrição "Porta traseira não fecha.", Origem Checklist do motorista, Impede rodar Sim, Oficina Própria e previsão amanhã às 18:00, e clica em "Abrir OS", Então aparece "OS-0242 aberta para o 1017." com "Ver OS", o cartão OS-0242 está em primeiro na coluna Aberta (contagem 3) com "Impede rodar" e "parado há 0 h", "6 OS abertas", a ficha do 1017 mostra "Na oficina" pela OS-0242, e a Home do diretor mostra "14 de 18 aptos" e "3 na oficina".
- **CA-2** (gerar pelo plano) Dado a aba Plano preventivo, Quando o Edson clica em "Gerar OS" na linha 1003 "Alinhamento e balanceamento" (vencida há 1.200 km), Então o painel abre com 1003, Preventiva, o item marcado, Descrição "Alinhamento e balanceamento" e Origem Plano preventivo. Quando escolhe Impede rodar Não, Oficina Própria e abre, Então a OS-0242 tem a origem "plano (alinhamento e balanceamento — vencida há 1.200 km)", e a linha do plano troca "Gerar OS" por "OS-0242 aberta". Quando a OS-0242 é levada a Em execução e concluída com km 420.046 (024b), Então o item mostra "faltam 20.000 km" e em dia.
- **CA-3** (item já em OS aberta) Dado a linha 1005 "Troca de óleo do motor e filtros" (ligada à OS-0240), Então ela mostra "OS-0240 aberta" no lugar de "Gerar OS". Dado a Nova OS do 1005 em Preventiva, Então o item aparece desabilitado com "já está na OS-0240". Pela API, abrir uma OS ligada a esse item responde 409 "Este item do plano já está na OS-0240.". Dado a OS-0230 (cancelada, ligada à "Lubrificação geral" do 1012), Então essa linha tem "Gerar OS".
- **CA-4** (pela ficha) Dado a ficha do 1001, aba Manutenção ("Nenhuma OS para este ônibus."), Quando o Edson clica em "Nova OS", Então o painel abre com o 1001 escolhido; ao abrir a OS, Então a aba mostra a OS nova.
- **CA-5** (validações) Dado o painel vazio, Quando o Edson clica em "Abrir OS", Então aparecem "Escolha o ônibus", "Escolha o tipo", "Descreva o serviço", "Escolha a origem" e "Diga se o ônibus pode rodar", com "Corrija os campos marcados para continuar.", e nenhuma requisição é enviada. Com Terceirizada sem nome: "Informe o nome da oficina"; com previsão ontem: "A previsão não pode ser antes de agora". Pela API: ônibus desativado (criado no teste) ou de outra empresa, "Escolha um ônibus ativo da empresa"; item do plano do 1003 numa OS do 1005, "Escolha itens do plano deste ônibus"; tudo 422, nada gravado.
- **CA-6** (número único) Dado duas aberturas simultâneas na IML, Então uma fica OS-0242 e a outra OS-0243, sem erro. Dado as empresas A e B do CA-12, Então a numeração de cada uma é independente.

**Editar**
- **CA-7** (editar) Dado o detalhe da OS-0241, Quando o Edson clica em "Editar", muda a previsão para depois de amanhã às 18:00 e a oficina para Terceirizada "Auto Elétrica Sol (fictícia)" e salva, Então aparece "Alterações da OS-0241 salvas (2 mudanças).", o detalhe e a ficha do 1009 mostram a nova previsão, e o histórico ganha "Previsão: … → …" e "Oficina: Própria → Terceirizada — Auto Elétrica Sol (fictícia)". Salvar sem mudar nada: "Nada mudou na OS-0241." e nenhuma entrada.
- **CA-8** (impede rodar) Dado a OS-0239 (1017, aberta, não impede), Quando o Edson edita Impede rodar para Sim, Então o 1017 fica "Na oficina" e a Home mostra "3 na oficina"; voltando para Não, o 1017 volta para a frota.
- **CA-9** (não edita) Dado a OS-0235 (concluída) e a OS-0230 (cancelada), Então o detalhe não tem "Editar"; pela API, 409 "OS concluída ou cancelada não pode ser editada.". O painel de edição da OS-0241 não tem os campos Ônibus e Tipo. Dado o painel aberto e outra pessoa movendo a OS-0241 antes de salvar, Então 409 com a mensagem da RN-7 e nada gravado.
- **CA-10** (corrigir custos) Dado a OS-0235 (concluída, peças R$ 680,00), Quando o diretor clica em "Corrigir custos", muda Peças para "860,00", escreve o motivo "Nota da peça chegou com outro valor." e confirma, Então o detalhe mostra "Peças R$ 860,00 · Mão de obra R$ 120,00 · Total R$ 980,00" e o histórico "Peças: R$ 680,00 → R$ 860,00" com o motivo. Sem motivo: 422 "Informe o motivo.".

**Estados e permissões**
- **CA-11** (estados) Dado o painel preenchido, Quando a rede cai ao clicar em "Abrir OS", Então o painel continua aberto com os dados e "Não foi possível salvar agora. Verifique sua conexão e tente de novo."; dois cliques seguidos enviam uma requisição só. Dado um ônibus sem itens no plano (criado no teste), Quando o Edson escolhe Preventiva para ele, Então "Este ônibus não tem itens no plano preventivo.".
- **CA-12** (permissões e isolamento) Dado `patricia.moura@exemplo.com.br` e `julio.ramos@exemplo.com.br`, Então não veem "Nova OS", "Gerar OS", "Editar" nem "Corrigir custos", e a API responde 403 nas quatro ações; `renata.duarte@exemplo.com.br` e um motorista criado no teste, 403. Dado as empresas A e B, criadas no teste, Quando um usuário `manutencao` de B abre uma OS com o ônibus ou o item do plano de A, Então 422 "Escolha um ônibus ativo da empresa" (ou o erro do item), sem revelar o ônibus de A; editar ou corrigir custos com o id de uma OS de A responde 404, e nada muda em A.

**Não se aplica nesta demanda:** sem conexão no app do motorista (fase 2).

## Dados de teste
| Registro | Usado em |
|---|---|
| 1003 "Alinhamento e balanceamento": último 398.846 km, intervalo 20.000, vencida há 1.200 km (km atual 420.046), sem OS aberta | CA-2 |
| 1005 "Troca de óleo do motor e filtros", ligada à OS-0240 (seed da 024b) | CA-3 |
| 1012 "Lubrificação geral", ligada à OS-0230 cancelada | CA-3 |
| 1017 sem OS que o prenda; OS-0239 aberta sem impede rodar | CA-1, CA-8 |
| OS-0241 (1009, em diagnóstico, Própria, previsão 07/10 12:00) | CA-7, CA-9 |
| OS-0235 (1006, concluída, R$ 680,00 + R$ 120,00); OS-0230 (cancelada) | CA-9, CA-10 |
| 1001 sem OS | CA-4 |
| Maior número do seed: OS-0241 | CA-1, CA-2, CA-6 |

Usuários: `edson.pires@exemplo.com.br` (manutenção), `diretor.lessa@exemplo.com.br` (diretor), `patricia.moura@exemplo.com.br` (administrativo), `julio.ramos@exemplo.com.br` (tráfego), `renata.duarte@exemplo.com.br` (cliente). Criados no teste: ônibus desativado, motorista, empresas A e B. Nomes de oficina novos são fictícios.

## Fora do escopo
- Mover, concluir, cancelar e reabrir (024b).
- Ligar a origem à ocorrência de verdade e abrir OS a partir da ocorrência ou do checklist do motorista (023b; app do motorista, fase 2).
- Responsável escolhido entre os usuários (texto nesta fase, 024 RN-5).
- Peças em lista, fotos e anexos (nota da oficina).
- Cadastrar, editar ou excluir itens do plano preventivo e os intervalos; configuração por empresa das faixas de "próxima".
- Gerar OS automaticamente pelo agendador (017).
- Aviso de quantas viagens do ônibus viram conflito ao marcar "Impede rodar" (a Escala já mostra o conflito, 015a).
- Versão de celular do painel.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) O tráfego também deveria poder **abrir** uma OS (a massa tem OS com origem "tráfego"), mesmo sem poder movê-la? — quem responde: Isabela. **Recomendação:** sim, numa demanda curta depois; por enquanto o tráfego avisa pelo "Avisar um problema" (016), e a manutenção abre a OS.
- [ ] **P-2** (bloqueante? não) "Quando um ônibus vai para a oficina, quem anota isso hoje, e o que é anotado: o defeito, a oficina, a previsão de ficar pronto?" — quem responde: diretor do cliente-piloto.

## Notas do analista
- **Tamanho estimado:** M (2 a 2,5 dias). Cortes, se apertar: (1) corrigir custos de OS concluída (RN-8, CA-10); (2) "Nova OS" na ficha do ônibus (CA-4).
- **Depende da 024b:** a tabela de ligação OS ↔ item do plano, o histórico da OS e a regra de permissões. Se a 024b mudar essas peças, esta demanda segue a versão mergeada.
- **Ligação com a 016 ("Avisar um problema"):** a quebra avisada pode virar OS no futuro; esta demanda não faz essa ligação.
- **Migração:** só se precisar (ex.: sequência do número da OS por empresa); próxima livre na `main` no momento do PR.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Sem migração nova** (a V38 fica livre): a 024b já trouxe `versao`, `parado_desde` e a tabela `ordem_servico_plano`. O número da OS sai do maior da empresa + 1 com um `pg_advisory_xact_lock` por empresa (duas aberturas simultâneas esperam uma pela outra; a chave única `(empresa_id, numero)` continua sendo a garantia final). A trava de "item do plano já numa OS aberta" usa `select … for update` nos itens.
- **Backend, módulo `manutencao`:**
  - API pública `manutencao.AberturaDeOs` (`abrir(NovaOs)` → `OsAberta`), para a 016c; a implementação interna `AberturaEEdicaoDaOs` também edita e corrige custos, com `JdbcClient` na transação da empresa (RLS), validações da RN-5 (422 por campo), 409 da RN-4, RN-6 e RN-7 (versão) e o histórico explícito pelo `RegistroDeHistorico` (criação com os valores iniciais; edição só com o que mudou; custos com motivo).
  - Rotas `POST /api/manutencao/os`, `PUT /api/manutencao/os/{id}` e `POST /api/manutencao/os/{id}/custos`, só para administrador, diretor e manutenção (403 para os outros, 404 para OS de outra empresa).
  - O item do plano ganha `osAberta` (a OS não concluída nem cancelada ligada a ele), para o "Gerar OS" / "OS-0240 aberta"; a OS ganha `oficinaTipo` e `oficinaNome` para preencher a edição.
- **Frontend (`manutencao/`):** painel lateral `PainelDaNovaOs` (nova e editar, padrão da 006), modal `ModalCustosOs`; `AcoesDaOs` ganha `abrirNova`, `editar` e `corrigirCustos` (avisos e o sinal `mudou`). Botões "Nova OS" no cabeçalho da Manutenção e na aba Manutenção da ficha, "Gerar OS"/"OS-0240 aberta" nas linhas do plano (aba e ficha), "Editar" e "Corrigir custos" no detalhe. O kanban insere a OS nova e o plano recarrega quando muda.
- **Testes:** API com o seed (CA-1 a CA-12, com o seed limpo e as OS criadas apagadas antes de cada teste), API com empresas A e B (CA-6 e CA-12), telas com `HttpTestingController` e um e2e só com as validações (não grava, o seed é compartilhado).
- **Riscos:** Docker local fora do ar (testes com banco só no CI); o texto da origem "plano (…)" com vários itens pode passar de 200 caracteres: é cortado com "…".
## Notas do dev
Branch: `demanda/024c-manutencao-abrir-e-editar-os`. **Sem migração** (a V38 ficou livre): a 024b já tinha `versao`, `parado_desde` e `ordem_servico_plano`.

**Como testar manualmente** (perfil `local`, com o seed; o seed da manutenção reaplica as 9 OS a cada subida, mas **não apaga** as OS abertas por aqui: depois de abrir, a próxima vira OS-0243):
1. Entre como `edson.pires@exemplo.com.br`, abra Manutenção e clique em "Nova OS". Clique em "Abrir OS" vazio: os cinco erros e "Corrija os campos marcados para continuar.", sem envio. Busque "1017", escolha Corretiva, descreva, Origem "Checklist do motorista", Impede rodar "Sim", previsão `07/10/2026 18:00` (ou amanhã) e "Abrir OS": "OS-0242 aberta para o 1017." com "Ver OS", o cartão em primeiro na Aberta com "Impede rodar" e "parado há 0 h", "6 OS abertas"; a ficha do 1017 fica "Na oficina" e o Início do diretor mostra "14 de 18 aptos" e "3 na oficina".
2. Aba Plano preventivo: "Gerar OS" só nas linhas vencidas ou próximas sem OS; a do 1005 "Troca de óleo" mostra o link "OS-0240 aberta". "Gerar OS" no 1003 "Alinhamento e balanceamento" abre o painel preenchido; abrindo, a linha passa a "OS-0242 aberta" e a origem fica "plano (alinhamento e balanceamento — vencida há 1.200 km)".
3. Ficha do 1001, aba Manutenção: "Nova OS" com o 1001 já escolhido; ao abrir, a OS aparece na aba.
4. Detalhe da OS-0241: "Editar" (sem Ônibus e Tipo); mude a previsão e a oficina para Terceirizada: "Alterações da OS-0241 salvas (2 mudanças)." e as duas linhas no histórico. Salvar sem mudar: "Nada mudou na OS-0241.".
5. Detalhe da OS-0235 (concluída): só "Corrigir custos"; Peças 860,00 com motivo: "Peças R$ 860,00 · Mão de obra R$ 120,00 · Total R$ 980,00" e o motivo no histórico. A OS-0230 (cancelada) não tem nenhum dos dois.
6. Como `patricia.moura@exemplo.com.br` ou `julio.ramos@exemplo.com.br`: sem "Nova OS", "Gerar OS", "Editar" e "Corrigir custos"; o link "OS-0240 aberta" continua.

**CAs e testes** (backend em `backend/src/test/java/br/com/movia/manutencao/internal/`; frontend em `frontend/src/app/manutencao/abrir-e-editar-os.spec.ts`, salvo indicação)
- CA-1: `AberturaDaOsComOSeedTest.ca1_…` (OS-0242, primeira na Aberta, contagens, ficha do 1017, Início 14 e 3, entrada "Abriu a OS"); tela: "CA-1: campos na ordem da RN-2…" (painel) e "CA-1: "Nova OS" abre o painel…" (kanban e aviso com "Ver OS").
- CA-2: `AberturaDaOsComOSeedTest.ca2_…` (origem do plano, `osAberta` no item, concluir com 420.046 → faltam 20.000 km, em dia); tela: "CA-2: "Gerar OS" pelo plano abre…" e "CA-2 e CA-3: "Gerar OS" nas linhas…" (o plano recarrega).
- CA-3: `AberturaDaOsComOSeedTest.ca3_…` (409 "Este item do plano já está na OS-0240.", OS-0230 cancelada libera o item); tela: "CA-3: na Nova OS do 1005…" e "CA-2 e CA-3…"; e2e "024c CA-5, CA-3 e CA-12".
- CA-4: `AberturaDaOsComOSeedTest.ca4_…`; tela: "CA-4: "Nova OS" abre com o 1001 escolhido…" (aba da ficha).
- CA-5: `AberturaDaOsComOSeedTest.ca5_…` (422 por campo, ônibus desativado criado no teste, item do 1003 numa OS do 1005, nada gravado); tela: "CA-5: vazio…" e "CA-5 e RN-9: busca sem resultado…"; e2e "024c CA-5, CA-3 e CA-12".
- CA-6: `AberturaDaOsComOSeedTest.ca6_…` (duas aberturas em paralelo: OS-0242 e OS-0243) e `AberturaDaOsApiTest.ca6_…` (empresas A e B com numeração própria, e a API pública `AberturaDeOs`).
- CA-7: `AberturaDaOsComOSeedTest.ca7_rn10_…` (2 mudanças, ficha do 1009 com a nova previsão, sem mudança nenhuma entrada, item desligado "−"); tela: "CA-9 e CA-7: "Editar a OS-0241"…", "CA-7: "Editar" salva…" e "CA-7: salvar sem mudar nada…".
- CA-8: `AberturaDaOsComOSeedTest.ca8_…` (1017 na oficina, Início com 3, e volta).
- CA-9: `AberturaDaOsComOSeedTest.ca9_…` (409 em concluída e cancelada; 409 da RN-7 com a OS movida por outra pessoa, nada gravado); tela: "CA-9: "Editar" só em OS em andamento…", "CA-9 e CA-7…" e "CA-9: a OS movida por outra pessoa…".
- CA-10: `AberturaDaOsComOSeedTest.ca10_…` (diretor, histórico com o motivo, 422 "Informe o motivo.", OS aberta 409); tela: "CA-10: peças e mão de obra preenchidas…" (modal) e "CA-10: "Corrigir custos" mostra os custos novos…".
- CA-11: tela: "CA-11: sem rede o painel continua…" (uma requisição para dois cliques) e "CA-11: ônibus sem itens no plano…".
- CA-12: `AberturaDaOsComOSeedTest.ca12_…` (403 nas três rotas para administrativo, tráfego, cliente e motorista criado no teste) e `AberturaDaOsApiTest.ca12_…` (A e B: 422 sem revelar o ônibus de A, 404 ao editar e corrigir, A intacta); tela: "CA-12: administrativo e tráfego…", "CA-12: administrativo não tem…" e "CA-2 e CA-12" (ficha); e2e "024c CA-12: tráfego…".

**Decisões**
- **API pública para a 016c:** `br.com.movia.manutencao.AberturaDeOs` (`abrir(NovaOs)` → `OsAberta`), o mesmo caminho do painel (validações, número, trava do item, histórico). Recusas saem em `ProblemDetail` pt-BR (422 com as chaves de `NovaOs`, 409 do item).
- **Número:** maior da empresa + 1, com `pg_advisory_xact_lock` por empresa; a chave única `(empresa_id, numero)` continua sendo a garantia. Sem tabela de sequência, por isso sem migração.
- **Rotas:** `POST /api/manutencao/os`, `PUT /api/manutencao/os/{id}` (com `versao`; a 024b já incrementa a versão a cada ação, então mover também invalida a edição aberta) e `POST /api/manutencao/os/{id}/custos`.
- **Origem:** gravada como texto (024 RN-5): "checklist do motorista", "tráfego", "ocorrência OC-0405", o texto de "Outra", ou "plano (item — situação)" com a situação calculada na hora; vários itens separados por ";"; acima de 200 caracteres (tamanho da coluna) é cortada com "…". Na edição, a origem só vai à API se o usuário mexeu nela (senão o texto gravado, como "ocorrência OC-0405 (quebra em viagem)", fica igual).
- **Histórico:** "Abriu a OS" é a operação `criacao` com os valores iniciais (ônibus, tipo, descrição, origem, impede rodar, oficina, responsável, previsão e um "+ item" por item); edição com uma linha por campo; itens como `itemDoPlano` (+/−); custos com o motivo no campo da 003. Valores sem formatação ("860.00", instantes ISO), formatados na tela ("Previsão: 07/10/2026 12:00 → 08/10/2026 18:00").
- **Impede rodar:** passar de não para sim numa OS que não está em execução faz o "parado há" contar de agora (como a entrada em execução da 024b).
- **Mensagens novas [HIPÓTESE]:** "Descreva a origem" (Outra sem texto), "Escolha a oficina" (só pela API; a tela começa em Própria), "Itens do plano só numa OS preventiva", "Use o formato dd/mm/aaaa HH:MM", "Só os custos de uma OS concluída se corrigem aqui.", aviso "Custos da OS-0235 corrigidos.". A previsão só é conferida contra "agora" quando muda (uma previsão antiga que ficou no passado não impede editar o resto).
- **Tela:** o item do plano ganhou `osAberta`, e a OS ganhou `oficinaTipo` e `oficinaNome` (para preencher a edição). O kanban insere a OS aberta em primeiro e o plano recarrega quando a aba dele está na tela. A ficha do ônibus recarrega o cabeçalho ("Na oficina") quando uma OS do ônibus muda pela aba. A busca do ônibus usa a lista da frota (`GET /api/onibus`), carregada na primeira tecla. O link "OS-0240 aberta" aparece para todos os perfis; só o botão "Gerar OS" depende de mexer na OS.

**Débitos**
- A previsão é um campo de texto com o formato `dd/mm/aaaa HH:MM`, sem calendário.
- O seed local não apaga as OS abertas à mão (só reaplica as 9 da massa); os testes com o seed apagam as OS criadas antes de cada teste. Os testes de ponta a ponta só conferem validações e o que aparece na tela, sem gravar.
- Os testes do backend com banco não rodaram nesta máquina (Docker fora do ar); rodam no CI. O `ModulosTest` e os testes sem banco passaram localmente.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
