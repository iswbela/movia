---
id: 047d
titulo: Fechar o mês do ponto, reabrir com motivo e exportar a planilha para a folha
status: pronta
prioridade: MVP
depende_de: [047a, 047b, 047c]
telas: ["Ponto: barra do mês (Fechar, Reabrir, Exportar)"]
perfis: [administrador, administrativo, diretor]
criada_em: 2026-10-23
---

# 047d — Fechar o mês e exportar

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Conferido o ponto, o RH manda os números para a contabilidade fazer a folha. Depois disso, o mês não pode mudar sem rastro.

## Objetivo
O RH fecha o mês, o que trava os ajustes, e baixa uma planilha com os totais por motorista; reabrir pede motivo.

## Regras de negócio
- **RN-1** Fechar: administrador e administrativo. Só fecha se não houver dia incompleto no mês; senão: "Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar." Infrações não impedem (aviso na confirmação).
- **RN-2** Mês fechado: sem importar nem ajustar; o selo "Fechado em 05/10 por Ana" fica no topo. Batidas novas de um AFD nesse período são recusadas e contadas como "em mês fechado".
- **RN-3** Reabrir: só administrador, motivo obrigatório. Fechar e reabrir vão para o histórico.
- **RN-4** Exportar (.xlsx), aberto ou fechado (aberto leva "PRÉVIA" no nome do arquivo): uma linha por motorista com nome, CPF mascarado, matrícula se houver, dias trabalhados, horas trabalhadas, extras 50%, extras 100%, noturnas (reduzidas), dias incompletos e infrações. Horas em `HH:MM`. Segunda aba com o espelho dia a dia. _[HIPÓTESE: o layout da contabilidade é desconhecido]_
- **RN-5** O diretor exporta, mas não fecha nem reabre.

## Critérios de aceite
- **CA-1** Com dias incompletos, "Fechar mês" mostra a mensagem da RN-1 com o número.
- **CA-2** Sem pendências, Quando fecho, Então os botões de ajuste somem e aparece o selo.
- **CA-3** Importar um AFD com batidas do mês fechado conta "N em mês fechado" e não muda nada.
- **CA-4** Reabrir sem motivo fica bloqueado; com motivo, volta a aceitar ajustes.
- **CA-5** A planilha bate com os totais da tela e o nome do arquivo é `ponto-2026-09.xlsx` (ou `ponto-2026-09-PREVIA.xlsx`).
- **CA-6** (permissão) Diretor: só exportar. Administrativo: fechar, não reabrir.
- **CA-7** (isolamento) A planilha só tem motoristas da própria empresa.
- **CA-8** (auditoria) Fechar, reabrir e exportar aparecem no histórico.

## Fora do escopo
Integração direta com sistema de folha, layout específico da contabilidade, assinatura do espelho pelo motorista.

## Perguntas em aberto
- [ ] (não) Qual planilha a contabilidade espera? — diretor. **Provisório:** RN-4.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
