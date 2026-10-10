---
id: 014b
titulo: Linhas e pontos, com a escala padrão, só para ver
status: concluida
trilha: rapida
depende_de: [014a]
telas: ["PROMPT-DESIGN A5 (aba Linhas e pontos)", "PROMPT-DESIGN §11, Linhas", "padrão de lista e ficha de Cadastros-Onibus (ADR-008)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V19
criada_em: 2026-10-09
---

# 014b — Linhas e pontos, com a escala padrão, só para ver

## Objetivo
O escritório vê cada linha (trajeto até o cliente) com os pontos de embarque em ordem e a escala padrão (veículo e motorista de cada turno). A tela é só leitura e vem da massa fictícia.

## O que a tela mostra
- **Abas no alto de Clientes e linhas:** "Contratos" (014a) e "Linhas", cada uma com endereço próprio (`/cadastros/clientes` e `/cadastros/linhas`).
- **Lista de linhas:**
  - colunas: Linha (código e nome) · Contrato e cliente · Turnos · Pontos · Km por viagem · Duração;
  - busca por código, nome ou cliente, e contador "12 linhas";
  - a massa tem 12 linhas em 5 contratos, com 50 pontos.
- **Ficha da linha** (`/cadastros/linhas/<id>`):
  - **cabeçalho:** código, nome, contrato e cliente (com link para a ficha do contrato), km e duração;
  - **Pontos de embarque:** em ordem, com o nome e "N min antes da chegada";
  - **Escala padrão:** uma linha por turno, com o turno e o horário, o veículo padrão (prefixo) e o motorista padrão.
- **Ficha do contrato (014a):** a aba "Linhas e pontos" deixa de ser "Em breve" e lista as linhas do contrato, com link para cada uma.
- **Estados:** carregando, erro com "Tentar de novo" e vazio ("Nenhuma linha cadastrada ainda.").
- **Exemplo da massa (linha 101, Contagem (Eldorado) → Mina Pedra Alta):**
  - CT-2024-007, 62 km e 75 min;
  - 5 pontos, o primeiro "Praça do Eldorado", 75 min antes da chegada, e o último a portaria da mina;
  - escala padrão: turnos A, B e C, todos com o ônibus 1001.

## Cartão na Home
Nenhum.

## Regras
- **RN-1:** linha, ponto de embarque e escala padrão são tabelas de negócio, com `empresa_id`, RLS forçado e índice começando por `empresa_id`. O código da linha é único na empresa. Cada ponto tem a sua ordem na linha, e cada linha tem uma escala padrão por turno do contrato.
- **RN-2:** a escala padrão liga a linha e o turno a um veículo e a um motorista da empresa. A Escala do dia (015a) e as Viagens (018a) partem dela.
- **RN-3:** os perfis são os da 014a. A manutenção, o motorista e o cliente recebem 403.
- **RN-4:** o módulo expõe uma consulta pública das linhas (lista e uma linha com os pontos e a escala padrão), para Viagens (018a), Escala (015a), Mapa (025) e Passageiros (022).
- **RN-5:** [HIPÓTESE] o motorista padrão de cada linha e turno vem das viagens de hoje da massa, porque a massa não traz a escala padrão. O veículo padrão é o da linha.

## Critérios de aceite
- **CA-1** Dado o seed, Quando o diretor abre a aba Linhas, Então vê as 12 linhas com contrato, cliente, turnos, número de pontos, km e duração, e o contador "12 linhas".
- **CA-2** Dado a ficha da linha 101, Quando o diretor a abre, Então vê os 5 pontos em ordem, da Praça do Eldorado (75 min antes) até a portaria da mina (a chegada), e a escala padrão A, B e C com o 1001 e os motoristas.
- **CA-3** Dado a ficha do CT-2024-007, Quando o diretor abre a aba Linhas e pontos, Então vê as linhas 101 a 104, com link para cada uma.
- **CA-4** Dado a manutenção e o cliente, Quando chamam as rotas de linhas, Então recebem 403.
- **CA-5** Dado as empresas A e B, criadas no teste, Quando um usuário de B pede a linha de A, Então recebe 404, e a lista de B só tem as linhas de B.
- **CA-6** Dado o seed local, Então há 12 linhas, 50 pontos e 26 escalas padrão na IML, e o script do seed gera o mesmo arquivo de novo.

## Fora do escopo
- Criar e editar linhas, reordenar pontos arrastando e duplicar linha: demanda 014c (onda 5).
- O mapa da linha (025) e os passageiros (022).
- Acabamento: `docs/polimento.md`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- Backend:
  - V19 cria `linha`, `ponto_embarque` e `escala_padrao`, todas com RLS.
  - O módulo `linhas` só lê, com `JdbcClient`.
  - A consulta pública é `LinhasDaEmpresa`, com `listar(contrato)` e `buscar(id)`.
  - As rotas são `/api/linhas?contrato=` e `/api/linhas/{id}`.
- Seed: `scripts/gerar_seed_linhas.py` gera `R__veiculos_ficticios_linhas_e_escala.sql`. O nome vem depois dos seeds de veículos, motoristas e contratos na ordem alfabética.
- Frontend:
  - `linhas/` tem a lista em `/cadastros/linhas` e a ficha em `/cadastros/linhas/:id`.
  - As abas "Contratos" e "Linhas" ficam no alto das duas listas (`contratos/abas-de-clientes.ts`).
  - Na ficha do contrato, a aba "Linhas e pontos" deixa de ser "Em breve".

## Notas do dev
Branch: `demanda/014b-linhas-pontos-e-escala-padrao`, a partir da 014a.

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | `LinhasApiTest.ca1_...`; `linhas.spec.ts` "CA-1"; e2e `linhas.spec.ts` (1º teste) |
| CA-2 | `ca2_fichaComPontosEmOrdemEEscalaPadraoPorTurno`; `linhas.spec.ts` "CA-2"; e2e (1º teste) |
| CA-3 | `ca3_linhasDoContrato`; `contratos.spec.ts` "CA-3 da 014b" (2); e2e (2º teste) |
| CA-4 | `ca4_manutencaoClienteEMotoristaRecebem403`; `linhas.spec.ts` "CA-4" (2) |
| CA-5 | `ca5_outraEmpresaNaoVeALinha`; `CatalogoRlsTest` (as três tabelas) |
| CA-6 | `SeedLocalTest.conferirLinhas`; o script do seed gera o mesmo arquivo de novo |

**Decisões**
- A escala padrão segue a RN-5 [HIPÓTESE]:
  - o veículo é o veículo padrão da linha na massa;
  - o motorista é o da primeira viagem de hoje naquela linha e turno.
  - As 26 escalas saem completas.
- Turno sem escala aparece como "Sem ônibus definido" e "Sem motorista definido". Isso ainda não acontece no seed.
- Na ficha do contrato, as linhas carregam junto com o contrato. Se elas falharem, a ficha continua de pé, com "Tentar de novo" só na aba.
- A ficha da linha leva ao contrato já na aba "Linhas e pontos".

**Débitos:**
- O serviço junta contrato, cliente, veículo e motorista por SQL. Quando os módulos tiverem consultas por id em lote, trocar pelas consultas públicas.
- O mapa da linha fica para a 025.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Sem QA**, por decisão da Isabela (trilha rápida, 09/10/2026). A demanda foi aceita com os testes do dev:
- backend com `LinhasApiTest` (5), catálogo do RLS e seed;
- frontend com 270 testes, lint e build;
- ponta a ponta local;
- CI do PR.
