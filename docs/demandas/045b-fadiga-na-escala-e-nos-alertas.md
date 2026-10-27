---
id: 045b
titulo: Avisar na escala e nos alertas quem ficaria sem o descanso mínimo
status: rascunho
prioridade: MVP
depende_de: [045, 015b, 018d, 033a]
telas: ["Escala do dia: troca e sugestão de substituto", "Viagens: criar e editar (motorista)", "Alertas e Início"]
perfis: [administrador, diretor, administrativo, trafego]
criada_em: 2026-10-15
---

# 045b — Avisar na escala e nos alertas quem ficaria sem o descanso mínimo

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
A 045 mostra a fadiga num painel. O momento em que o risco nasce é a troca: o tráfego põe o motorista que está livre na viagem, sem ver que ele chegou às 23:20 da noite anterior. A HANDOFF (§6, regras 3 e 5) pede "jornada acima do limite" como conflito bloqueante da escala e "documentos em dia" como critério da sugestão de substituto. A fadiga entra no mesmo lugar.

## Objetivo
Na hora de escolher um motorista (troca na escala, sugestão de substituto, criar ou editar viagem), o Movia mostra quem ficaria com descanso curto e por quê, e não o sugere. Nos Alertas e no Início, aparece o motorista escalado com descanso curto e o evento grave da câmera que ninguém tratou. O administrador muda o mínimo de descanso e cuida das chaves do fornecedor.

## Regras de negócio (rascunho)
- **RN-1** Uma interface pública do módulo `fadiga` diz, para um motorista e uma viagem que ele assumiria, como ficaria o descanso nas 24 horas antes de cada saída. O cálculo é o mesmo da 045 (RN-4, `CalculoDoDescanso`).
- **RN-2** Na sugestão de substituto (015b) e na lista de motoristas de criar e editar viagem (018d), quem ficaria com **descanso curto** vai para o grupo indisponível, com o motivo curto "descansou 9:50 (mínimo 11:00)".
- **RN-3** Na Escala do dia, o motorista escalado com descanso curto gera o conflito "Bloqueante · motorista sem o descanso mínimo" (HANDOFF §6, regra 3), no padrão dos conflitos da 015a. A escala de amanhã só é publicada sem ele.
- **RN-4** Nos Alertas e no Início, entram duas coisas, que levam para o detalhe na Fadiga:
  - o motorista escalado hoje ou amanhã com descanso curto;
  - o evento grave da câmera ou da telemetria ainda "Novo" há mais de 1 hora [HIPÓTESE].
- **RN-5** Configurações ganha a seção "Fadiga dos motoristas", com o mínimo de descanso ("HH:MM", de 08:00 a 16:00) gravado por `fadiga.LimitesDaFadiga`, no padrão das outras seções (035): versão e histórico.
- **RN-6** O administrador vê as chaves de integração da empresa, cria uma (o valor aparece uma vez só) e desativa as outras, com histórico. Hoje a equipe Movia faz isso no banco (ADR-036).

## Perguntas em aberto
- [x] (bloqueante? sim) Bloquear ou só avisar? A HANDOFF diz bloqueante, mas o dono pode precisar escalar alguém com descanso curto numa emergência. Ver se o bloqueio aceita "Escalar mesmo assim" com motivo (auditoria). Quem responde: Isabela. **Respondido pela Isabela em 26/10/2026: bloqueia sempre**, sem "Escalar mesmo assim". O motorista com descanso curto não pode ser escalado em nenhuma tela (troca, sugestão, criar ou editar viagem), como os outros conflitos bloqueantes da HANDOFF §6.
- [ ] (bloqueante? não) A segunda pergunta da 045, sobre a dupla pegada em acordo coletivo.

## Notas do analista
Dividida da 045 para caber em ~3 dias (regras.md, "Escopo pequeno"). Mexe no cálculo de conflitos e de candidatos da escala, o código mais sensível do sistema. Por isso precisa de testes próprios e de uma conferência dos números do Início e dos Alertas com a massa.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
