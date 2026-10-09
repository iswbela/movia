---
id: 022
titulo: Passageiros da linha, por turno, só para ver
status: concluida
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
- **Backend:**
  - A V28 cria `passageiro`, com RLS e índice por `empresa_id`, linha e turno.
  - O módulo `passageiros` só lê, com `JdbcClient`.
  - A consulta pública é `PassageirosDaEmpresa`, com `daLinha(linha)` e `contagemDoContrato(contrato)`.
  - As rotas são `/api/passageiros?linha=` e `/api/passageiros/contagem?contrato=`.
- **Seed:** `scripts/gerar_seed_passageiros.py` gera `R__veiculos_ficticios_linhas_e_escala_passageiros.sql`. O nome faz o Flyway rodá-lo depois do seed das linhas.
- **Frontend:**
  - `passageiros/` tem dois componentes, `mv-passageiros-da-linha` e `mv-passageiros-do-contrato`.
  - A ficha da linha ganha as abas Resumo e Passageiros.
  - Na ficha do contrato, a aba Passageiros deixa de ser "Em breve".

## Notas do dev
Branch: `demanda/022-passageiros-da-linha`.

**Migração:** a 022 tinha a V20. Passou para a **V28**, a pedido da coordenação: a V21 (Viagens) entrou antes, e a V22 até a V27 estão reservadas para a onda 2.

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | `PassageirosApiTest.ca1_...`; `passageiros.spec.ts` "CA-1"; e2e `passageiros.spec.ts` (1º teste) |
| CA-2 | `passageiros.spec.ts` "CA-2"; e2e (1º teste) |
| CA-3 | `ca3_contagemPorLinhaETurnoDoContrato`; `passageiros.spec.ts` "CA-3"; e2e (2º teste) |
| CA-4 | `ca4_manutencaoClienteEMotoristaRecebem403` |
| CA-5 | `ca5_outraEmpresaNaoVeOsPassageiros`; `CatalogoRlsTest` |
| CA-6 | `SeedLocalTest.conferirPassageiros`; o script do seed gera o mesmo arquivo de novo (MD5 conferido) |
| RN-2 | `rn2_soNomeMatriculaTurnoEPonto`: a resposta só tem id, nome, matrícula, turno e ponto |

**Decisões**
- O filtro por turno usa botões com `aria-pressed`, e não o chip de seleção múltipla das listas. Só um turno por vez faz mais sentido aqui.
- A busca acha a matrícula por parte do número. No nome, ela ignora acentos e maiúsculas.
- A contagem do contrato traz todos os turnos de cada linha, inclusive os sem passageiros, para as colunas fecharem.
- Os passageiros só são pedidos quando a aba abre.

**Débitos:**
- A junção com linha, turno e ponto é feita por SQL. A troca pelas consultas públicas fica para quando houver consulta em lote.
- O build e o e2e locais não terminaram porque a máquina estava sem memória. Fica valendo o CI do PR.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Sem QA**, por decisão da Isabela (trilha rápida, 09/10/2026). A demanda foi aceita com os testes do dev:
- backend com `PassageirosApiTest` (5), catálogo do RLS e seed;
- frontend com 275 testes e lint;
- CI do PR, que inclui o build e o ponta a ponta.
