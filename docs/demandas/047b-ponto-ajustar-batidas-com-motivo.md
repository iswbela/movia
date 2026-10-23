---
id: 047b
titulo: Incluir, corrigir e desconsiderar batidas do ponto com motivo, sem perder a original
status: pronta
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
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
