---
id: 022
titulo: Passageiros da linha, por turno, só para ver
status: em_andamento
trilha: rapida
depende_de: [014b]
telas: ["PROMPT-DESIGN A5 (aba Passageiros)", "ficha da linha (014b)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V28
criada_em: 2026-10-09
---

# 022 — Passageiros da linha, por turno, só para ver

## Objetivo
O escritório vê quem embarca em cada linha e turno, e em qual ponto. A tela serve para conferir a lista do cliente e preparar a escala. É só leitura e vem da massa fictícia: 821 passageiros em 12 linhas.

## O que a tela mostra
- **Ficha da linha (014b):**
  - ganha as abas "Resumo" e "Passageiros", cada uma com endereço próprio (`?aba=passageiros`);
  - **Passageiros:** um filtro por turno ("Todos", "A", "B"...), cada um com a contagem, e busca por nome ou matrícula;
  - a tabela tem Nome, Matrícula, Turno e Ponto (ordem e nome), em ordem de turno e nome;
  - o contador fica no formato "103 passageiros" ou "35 passageiros de 103".
- **Ficha do contrato (014a):** a aba "Passageiros" deixa de ser "Em breve" e mostra uma linha por linha do contrato, com o total de cada turno e o total geral. Cada linha leva à aba Passageiros da ficha da linha.
- **Estados:** carregando, erro com "Tentar de novo", vazio ("Nenhum passageiro nesta linha.") e busca sem resultado.
- **Exemplo da massa:**
  - a linha 101 tem 103 passageiros;
  - a 102 é a maior, com 113;
  - o CT-2024-007 (linhas 101 a 104) soma 436.

## Cartão na Home
Nenhum.

## Regras
- **RN-1:** `passageiro` é tabela de negócio, com `empresa_id`, RLS forçado e índice começando por `empresa_id`.
  - Cada passageiro pertence a um cliente, a uma linha, a um turno do contrato da linha e a um ponto da linha.
  - A matrícula é única por cliente.
- **RN-2 (LGPD):** do passageiro, o Movia guarda e mostra só o nome, a matrícula (do cliente) e o ponto. Nada de CPF, telefone ou endereço.
- **RN-3:** os perfis são os da 014a. A manutenção, o motorista e o cliente recebem 403.
- **RN-4:** o módulo expõe uma consulta pública, com os passageiros de uma linha e a contagem por linha e turno de um contrato. Viagens (018a), ocupação e medições usam essa consulta.
- **RN-5:** só passageiros ativos aparecem. Na massa, todos estão ativos.

## Critérios de aceite
- **CA-1** Dado o seed, Quando o tráfego abre a aba Passageiros da linha 101, Então vê 103 passageiros, com nome, matrícula, turno e ponto, e os filtros por turno com a contagem de cada um.
- **CA-2** Dado a aba Passageiros da linha, Quando filtra por um turno ou busca por nome ou matrícula, Então a tabela e o contador mudam juntos.
- **CA-3** Dado a ficha do CT-2024-007, Quando o diretor abre a aba Passageiros, Então vê as linhas 101 a 104, com o total por turno e o total de 436, e cada linha leva à aba Passageiros da linha.
- **CA-4** Dado a manutenção, o motorista e o cliente, Quando chamam as rotas de passageiros, Então recebem 403.
- **CA-5** Dado as empresas A e B, criadas no teste, Quando um usuário de B pede os passageiros de uma linha de A, Então a lista vem vazia, e a contagem de B só tem as linhas de B.
- **CA-6** Dado o seed local, Então há 821 passageiros na IML, todos com turno e ponto da própria linha. O script do seed gera o mesmo arquivo de novo.

## Fora do escopo
- Cadastrar, editar e importar passageiros: fica para a importação de planilha (onda 5).
- Embarque por QR ou crachá, link de localização e relatório de ocupação para o cliente.
- Acabamento: `docs/polimento.md`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
