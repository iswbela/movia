---
id: 047b
titulo: Incluir, corrigir e desconsiderar batidas do ponto com motivo, sem perder a original
status: concluida
prioridade: MVP
depende_de: [047a, 003]
telas: ["Ponto: espelho do motorista, gaveta do dia"]
perfis: [administrador, administrativo]
criada_em: 2026-10-23
---

# 047b — Ajustar batidas com motivo

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O relógio falha, o motorista esquece de bater e, sem relógio, o RH copia a papeleta. A tela de Ponto (047a) precisa aceitar correção, e a regra do projeto é que nada se apaga em silêncio.

## Objetivo
O RH abre um dia do espelho e inclui, corrige ou desconsidera uma batida, com motivo; os totais se recalculam e a batida original continua visível.

## Histórias
- Como administrativo, quero incluir a batida que faltou, para o dia deixar de ser incompleto.
- Como administrativo, quero lançar o dia inteiro à mão, para usar o Movia sem relógio.
- Como diretor, quero ver o que foi ajustado e por quem.

## Regras de negócio
- **RN-1** A batida importada **nunca é alterada nem apagada**. O ajuste é um registro novo: inclusão (hora nova), correção (aponta a original e dá a hora nova) ou desconsideração (aponta a original). Os cálculos da 047a usam as batidas válidas depois dos ajustes.
- **RN-2** Motivo obrigatório, de uma lista: "Esqueceu de bater", "Relógio com defeito", "Papeleta", "Batida duplicada", "Outro" (com texto obrigatório de até 200 caracteres).
- **RN-3** A batida mostra a origem: Relógio, Ajuste (com quem, quando e motivo) ou Desconsiderada (riscada).
- **RN-4** Ajuste só em mês aberto (o fechamento é da 047d). Só administrador e administrativo.
- **RN-5** Hora do ajuste dentro do dia do espelho ou até 12 h depois (jornada que passa da meia-noite).

## Critérios de aceite
- **CA-1** Dado um dia incompleto com 3 batidas, Quando incluo a que falta com "Esqueceu de bater", Então o dia fica completo, os totais do dia e do mês mudam, e a batida mostra "Ajuste · Ana · Esqueceu de bater".
- **CA-2** Dada uma batida importada, Quando a corrijo, Então a original aparece riscada ao lado da nova.
- **CA-3** Dada uma batida duplicada, Quando a desconsidero, Então ela sai do cálculo e continua visível, riscada.
- **CA-4** Sem motivo, "Salvar" fica bloqueado; "Outro" pede o texto.
- **CA-5** Num motorista sem batidas no dia, Quando lanço 4 batidas, Então o dia é calculado como se viessem do relógio.
- **CA-6** (permissão) O diretor vê os ajustes, mas não os botões; a API responde 403.
- **CA-7** (isolamento) Ajuste em batida de outra empresa → 404.
- **CA-8** (auditoria) Cada ajuste vai para o histórico com o antes e o depois.
- **CA-9** Desfazer um ajuste também é um ajuste com motivo; nada some.

## Dados de teste
O dia incompleto e a batida duplicada do AFD fictício da 047a.

## Fora do escopo
Aprovação do ajuste pelo motorista, ajuste em lote, mês fechado (047d).

## Perguntas em aberto
- [ ] (não) O motorista precisa assinar ou concordar com o ajuste? — diretor. **Provisório:** não.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V66__ponto_ajuste.sql:** tabela `ponto_ajuste` (empresa, motorista, dia do espelho, tipo `inclusao`/`correcao`/`desconsideracao`/`desfazer`, alvo — a batida importada ou outro ajuste —, hora nova, motivo da lista, texto do "Outro", quem e quando). RLS forçado, índice começando por `empresa_id`, chaves estrangeiras compostas com a empresa, CHECK da forma de cada tipo, do motivo ("Outro" pede texto) e do horário (RN-5), um "desfazer" por ajuste (índice único parcial) e sem UPDATE/DELETE para a aplicação. `ponto_batida` ganha a chave única (empresa_id, id) para a chave estrangeira. A batida importada não muda.
- **Backend (`ponto`):** `AjustesDoPonto` (sem banco) aplica os ajustes às batidas: inclusão e correção geram batida, correção e desconsideração riscam o alvo, desfazer anula outro ajuste. As leituras da 047a (lista do mês e espelho) passam a calcular só com as válidas, ainda na leitura. Rotas novas: `GET /api/ponto/motoristas/{id}/dias/{data}` (gaveta do dia) e `POST /api/ponto/motoristas/{id}/ajustes` (só administrador e administrativo). Cada ajuste entra no histórico (`ponto_ajuste`, com antes → depois e o motivo). `TravaDoMes` é o ponto de extensão para a 047d (hoje todo mês está aberto).
- **Frontend:** `GavetaDoDia` aberta ao clicar num dia do espelho (avisos, batidas com a origem, formulário de ajuste, viagens, histórico); o espelho mostra a batida de ajuste em azul e as riscadas, e recarrega depois de cada ajuste.
- **Riscos:** a hora da madrugada seguinte (jornada que passa da meia-noite) precisa ser dita: a gaveta sugere e deixa trocar; a regra de corte da jornada da 047a (`VIRADA`) vale também para as batidas lançadas.

## Notas do dev
**Como testar à mão** (perfil local, com o seed e o AFD importado como na 047a):
1. Entre como `patricia.moura@exemplo.com.br`, abra Ponto, setembro, e o espelho do Caio Barros. Clique no dia 05/09 (incompleto): a gaveta mostra o aviso, as três batidas ("Relógio · NSR …"), as viagens e o histórico ("importou o arquivo do relógio").
2. "+ Incluir batida": "Salvar ajuste" fica bloqueado até ter horário e motivo; com "Outro", até ter o texto (até 200 caracteres). Inclua a que falta com "Esqueceu de bater": o dia fecha, a batida aparece "Ajuste · Patrícia Moura · Esqueceu de bater", em azul no espelho, e os totais do dia e do mês mudam.
3. Em outro dia, "Corrigir" uma batida: a original fica riscada com "Corrigida para HH:MM" ao lado da nova. "Desconsiderar": a batida fica riscada ("Desconsiderada · quem · motivo") e sai do cálculo.
4. "Desfazer" (na batida de ajuste ou na desconsiderada) pede motivo; a batida do ajuste desfeito fica riscada ("Ajuste desfeito") e o histórico mostra "desfez: …".
5. `diretor.lessa@…` vê tudo, sem os botões; a API responde 403 para ele.

**Decisões tomadas**
- **Modelo:** um registro por ajuste, imutável; desfazer é um ajuste do tipo `desfazer` que aponta outro (CA-9). Um ajuste desfeito não se refaz: lança-se um ajuste novo. Para desfazer uma inclusão ou correção cuja batida já foi corrigida ou desconsiderada, desfaz-se antes o ajuste de cima (409 com a mensagem).
- **Corrigir ou desconsiderar** vale também para a batida que veio de um ajuste (o alvo é o ajuste). Só se ajusta a batida que está valendo (409 "Esta batida já foi ajustada.").
- **Onde aparece a riscada:** no dia do ajuste que a riscou (o dia da gaveta).
- **Madrugada seguinte (RN-5):** a API recebe `hora` e `diaSeguinte`. A gaveta mostra "Na madrugada do dia seguinte (dd/mm)" quando a hora é antes das 12:00, já marcado na correção de uma batida da madrugada e na inclusão quando a jornada do dia começa depois do meio-dia e a hora vem antes da primeira batida. O banco também confere o intervalo.
- **"Desfazer"** não está no design: é um link na batida de ajuste e na desconsiderada (na corrigida, desfaz-se pela batida nova). Fica na mesma área do formulário, com motivo.
- **Histórico:** além da auditoria (`movia.historico`, entidade `ponto_ajuste`, com o antes → depois em "dd/MM HH:mm" e o motivo), a gaveta mostra os ajustes do dia e as importações das batidas do dia, em ordem.
- **Autor:** o nome do usuário (o admin do sistema aparece como "Equipe Movia", como na importação). No CA-1 o nome é o de quem fez ("Patrícia Moura" no seed), não "Ana".
- **Mês fechado (047d):** `TravaDoMes` (hoje `TodoMesAberto`) é consultada no ajuste (409 com a mensagem do design) e na gaveta (`podeAjustar`, que troca os botões pelo aviso "O mês está fechado…"). A 047d só precisa trocar o componente.
- **Tokens:** `--mv-ponto-ajuste` e `--mv-ponto-ajuste-fundo` (o azul "--info" do design) para a batida de ajuste.

**Desvios do design:** sem as frases de infração (047c) e sem o mês fechado de verdade (047d); "Desfazer" acrescentado (CA-9); a linha da viagem mostra também o número e a linha; o aviso de viagem fora do ponto é genérico (sem as horas).

**Testes por critério**
- CA-1: `AjustesDoPontoComOSeedTest.ca01_…` (Caio 05/09: dia completo, totais do dia e do mês, "Ajuste · Patrícia Moura · Esqueceu de bater", batida azul no espelho); `AjustesDoPontoTest.ca01_…`; `gaveta-do-dia.spec.ts` "CA-1"; e2e `ponto-047b.spec.ts`.
- CA-2: `AjustesDoPontoComOSeedTest.ca02_…` (original riscada com "Corrigida para", a importada intacta no banco, não se ajusta de novo: 409); `AjustesDoPontoTest.ca02_…`; `gaveta-do-dia.spec.ts` "CA-2".
- CA-3: `AjustesDoPontoComOSeedTest.ca03_…` (a duplicada sai do cálculo e continua riscada); `AjustesDoPontoTest.ca03_…`; `gaveta-do-dia.spec.ts` "CA-3".
- CA-4: `AjustesDoPontoComOSeedTest.ca04_…` (sem motivo, motivo fora da lista, "Outro" sem texto ou com mais de 200: 422; RN-5 fora do horário: 422); `gaveta-do-dia.spec.ts` "CA-4" e "RN-5"; e2e.
- CA-5: `AjustesDoPontoComOSeedTest.ca05_…` (4 batidas num dia sem batida: 8:00, dois pares).
- CA-6: `AjustesDoPontoComOSeedTest.ca06_…` (diretor 200 na gaveta e 403 no ajuste; tráfego 403); `gaveta-do-dia.spec.ts` "CA-6"; e2e.
- CA-7: `AjustesDoPontoComOSeedTest.ca07_…` (a empresa B: 404 na gaveta e no ajuste do motorista da A e na batida da A; no banco, não lê nem grava ajuste da A); `CatalogoRlsTest` com `ponto_ajuste`.
- CA-8: `AjustesDoPontoComOSeedTest.ca08_…` (um registro no histórico por ajuste, com autor, motivo e antes → depois; o histórico da gaveta).
- CA-9: `AjustesDoPontoComOSeedTest.ca09_…` (desfazer pede motivo, a original volta, a nova fica "desfeita", nada some, não se desfaz duas vezes, a aplicação não apaga ajuste); `AjustesDoPontoTest.ca09_…`; `gaveta-do-dia.spec.ts` "CA-9"; e2e.

**Verificação (26/10/2026, `scripts/verificar.sh`):** backend `./mvnw verify` verde; frontend lint verde, testes 1.163 de 1.164 (a falha é `alertas.spec.ts`, 033a CA-4, pela data vencida, já conhecida na 047a), build verde. Ponta a ponta só dos arquivos do ponto e das Configurações: `ponto-047a.spec.ts`, `ponto-047b.spec.ts` e `configuracoes.spec.ts` passaram. A suíte inteira não rodou porque o script para na falha conhecida do frontend.

**Débitos técnicos**
- O aviso "Viagem fora do ponto" da gaveta não diz as horas da viagem e da batida (o design diz); fica para a 047c, que reescreve os avisos do dia.
- Não há tela com todos os ajustes do mês (só por dia e na auditoria).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Validação local em 26/10/2026: `mvnw verify` verde; frontend com lint e build verdes e 1.163 de 1.164 testes (a falha de Alertas 033a CA-4 é da `main`, pela data real); ponta a ponta do ponto (047a e 047b) e das Configurações verde, e o completo não rodou. Merge pedido pela Isabela em 26/10/2026 (#103, que substituiu o #102).
