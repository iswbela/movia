---
id: 000
titulo: Protótipo de design navegável para a reunião de descoberta
status: pronta
prioridade: MVP
depende_de: []
telas: [A1-A10, M1-M6, B1-B9]
perfis: [diretor, administrativo, trafego, manutencao, motorista, cliente, passageiro]
criada_em: 2026-10-05
---

# 000 — Protótipo de design navegável para a reunião de descoberta

## Contexto e problema
Ainda não conhecemos a operação da Irmãos Lessa (tamanho, ferramentas, dores). Em vez de perguntar no abstrato, vamos mostrar um protótipo com dados realistas e observar as reações do diretor. O protótipo também servirá de base visual para o desenvolvimento.

## Objetivo
Ter um protótipo clicável, em alta fidelidade, que conte a "manhã de hoje" de uma empresa de fretamento e cubra as hipóteses de módulo (operação, frota, manutenção, motoristas, medição, financeiro), pronto para a reunião.

## Entregável do analista
- `docs/design/PROMPT-DESIGN.md`: prompt completo para a ferramenta de design (gerado a partir de `prompt-design.base.md`).
- `docs/design/dados-ficticios-design.json`: massa reduzida para anexar (a completa é `dados-ficticios.json`). Relógio da demo: terça, 06/10/2026, 06:40.
- Revisão crítica do prompt feita por um agente no papel de designer: 25 apontamentos, todos tratados; consistência dos dados checada por `scripts/validar_dados.py`.

## Critérios de aceite (do design entregue)
- **CA-1** Telas ALTA (A1, A2, A9, A10, M1, M2, M3) nas resoluções indicadas: A1, A2 e A9 em desktop 1440 e celular 390; A10 em desktop; M1–M3 em celular 390.
- **CA-2** Telas MÉDIA (A3–A8, M4–M6, B1–B9) com layout e conteúdo reais.
- **CA-3** Fluxos essenciais 1, 2 e 4 clicáveis de ponta a ponta. Os fluxos 3 e 5 são desejáveis.
- **CA-4** Números, nomes e horários batem com a seção 11 do prompt.
- **CA-5** Biblioteca de componentes com os estados carregando, vazio, erro, sem conexão e sem permissão.
- **CA-6** Status sempre com cor + ícone + texto; formatos pt-BR em todas as telas.
- **CA-7** Regras de transição (OS, viagem, medição) e hipóteses de cada tela anotadas fora da área visível ao diretor.

## Fora do escopo
Código de produto; escolha de stack; site de vendas e cadastro de nova empresa no SaaS.

## Perguntas em aberto
- [ ] (não bloqueante) Qual ferramenta de design será usada? Pode exigir dividir o prompt em blocos. — Isabela
- [ ] (não bloqueante) Logo e cores da Irmãos Lessa, para o espaço do cliente. — Isabela

## Notas do analista
- O protótipo é uma ferramenta de descoberta: cada tela tem uma hipótese. Depois da reunião, as telas que o diretor não reconhecer como dor saem do MVP.
- Candidatos mais fortes a MVP (hipótese): **Escala do dia (A2)**, **Vencimentos (A9)** e **Medição (A10)**.
