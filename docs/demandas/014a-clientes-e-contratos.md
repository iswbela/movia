---
id: 014a
titulo: Clientes e contratos só para ver
status: concluida
trilha: rapida
depende_de: []
telas: ["PROMPT-DESIGN A5 (Contrato, detalhe: aba Resumo e Turnos e dias)", "PROMPT-DESIGN §11, Clientes e contratos", "padrão de lista e ficha de Cadastros-Onibus (ADR-008)"]
perfis: [administrador, diretor, administrativo, trafego]
migracao: V18
criada_em: 2026-10-09
---

# 014a — Clientes e contratos só para ver

## Objetivo
O escritório abre "Clientes e linhas" e vê os contratos de cada cliente: turnos, dias, cobrança, tolerância, exigências, vigência e reajuste. A tela é só leitura e vem da massa fictícia.

## O que a tela mostra
- **Lista** em Cadastros › Clientes e linhas (`/cadastros/clientes`), no padrão da lista de ônibus, com uma linha por contrato.
  - Colunas: Contrato · Cliente (e a cidade) · Turnos · Dias · Cobrança (o modelo) · Vigência · Situação.
  - Busca por número do contrato, cliente ou cidade.
  - Contador "5 contratos".
  - A massa tem 5 contratos de 5 clientes, todos vigentes em 09/10/2026.
- **Ficha do contrato** (`/cadastros/clientes/<id>`), com as abas do A5:
  - **Resumo:**
    - cliente: nome, CNPJ, cidade e contato com nome, cargo, telefone e e-mail;
    - objeto, vigência e situação;
    - cobrança: modelo e valores, viagem extra e glosas;
    - tolerância de atraso;
    - reajuste: índice, data-base e "próximo reajuste em dd/mm/aaaa (em N dias)";
    - exigências: idade máxima do veículo, tipo, ar-condicionado e outras.
  - **Turnos e dias:** os turnos com código e horário, e os dias de operação.
  - **Linhas e pontos**, **Passageiros**, **Medições**, **Documentos** e **Histórico** aparecem como "Em breve". As três primeiras vêm nas demandas 014b, 022 e 026.
- **Estados:** carregando (esqueleto), erro com "Tentar de novo" e vazio ("Nenhum contrato cadastrado ainda.").
- **Exemplo da massa (CT-2024-007, Mineração Pedra Alta):**
  - turnos A 06:00–14:00, B 14:00–22:00 e C 22:00–06:00, todos os dias;
  - cobrança fixa mensal por veículo de R$ 58.500,00, viagem extra R$ 890,00, glosa R$ 650,00 por viagem não realizada e R$ 150,00 por atraso;
  - tolerância de 10 min e idade máxima de 8 anos;
  - vigência de 01/03/2024 a 28/02/2027, reajuste IPCA em 01/03/2027.

## Cartão na Home
Nenhum.

## Regras
- **RN-1:** cliente, contrato e turno do contrato são tabelas de negócio, com `empresa_id`, RLS forçado e índice começando por `empresa_id`. O número do contrato é único na empresa.
- **RN-2:** a situação vem da vigência: "Vigente" (hoje dentro da vigência), "A iniciar" ou "Encerrado". Não é editada. [HIPÓTESE]
- **RN-3:** quem vê: `administrador`, `diretor`, `administrativo` e `trafego`.
  - O tráfego vê sem os valores de cobrança, glosa e reajuste, que são financeiro (PROMPT-DESIGN §3). A API omite esses campos para ele. [HIPÓTESE]
  - `manutencao`, `motorista` e `cliente` recebem 403, e o item não aparece no menu.
- **RN-4:** o modelo de cobrança aparece por extenso: "Fixo mensal por veículo", "Por viagem" ou "Por km, com mínimo mensal". Os valores aparecem em reais.
- **RN-5:** o módulo expõe uma consulta pública dos contratos (lista resumida e um contrato com turnos), para Linhas (014b), Viagens (018a), Medições (026) e Contas (027).

## Critérios de aceite
- **CA-1** Dado o seed, Quando o diretor abre Clientes e linhas, Então vê os 5 contratos com cliente, turnos, dias, modelo de cobrança, vigência e "Vigente", e o contador "5 contratos".
- **CA-2** Dado a ficha do CT-2024-007, Quando o diretor a abre, Então o Resumo mostra os dados do exemplo acima, inclusive o contato Renata Duarte e o reajuste IPCA em 01/03/2027. A aba Turnos e dias mostra A, B e C com os horários e "todos os dias".
- **CA-3** Dado o tráfego, Quando abre a ficha, Então não vê nem recebe da API os valores de cobrança, glosa e reajuste. Vê os turnos, a tolerância e as exigências.
- **CA-4** Dado a manutenção e o cliente, Quando chamam a lista ou a ficha pela API, Então recebem 403. O item do menu não aparece para a manutenção.
- **CA-5** Dado as empresas A e B, criadas no teste, cada uma com um contrato, Quando um usuário de B pede a ficha do contrato de A, Então recebe 404, e a lista de B só tem o contrato de B.
- **CA-6** Dado o seed local, Então há 5 clientes, 5 contratos e 10 turnos na IML, e o script do seed gera o mesmo arquivo de novo.

## Fora do escopo
- Criar, editar e encerrar cliente e contrato, versões do contrato e importar: demanda 014c (onda 5).
- Linhas, pontos e escala padrão (014b); passageiros (022); medições (026); documentos do contrato.
- Portal do cliente.
- Acabamento: `docs/polimento.md`.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **V18:** tabelas `cliente`, `contrato` e `contrato_turno`, todas com RLS forçado e índices a partir de `empresa_id`.
  - A cobrança fica em colunas tipadas, uma para cada valor possível do modelo.
  - As outras exigências ficam em texto, uma por linha.
- **Módulo `contratos`:** API pública `ContratosDaEmpresa` com `listar()` e `buscar(id)` (RN-5). As consultas são feitas com `JdbcClient`, na transação da empresa.
- **Rotas `/api/contratos` e `/api/contratos/{id}`:** o tráfego recebe o contrato sem cobrança e sem reajuste (`semFinanceiro()`).
- **Frontend:** em `contratos/`, a lista e a ficha com abas por endereço (`?aba=`), nas rotas `/cadastros/clientes` e `/cadastros/clientes/:id`, mais o item do menu.
- **Seed:** `scripts/gerar_seed_contratos.py` gera `R__empresas_ficticias_contratos.sql`. O nome faz o arquivo rodar logo depois do seed das empresas, de que ele depende; `R__contratos…` rodaria antes.

## Notas do dev
Branch: `demanda/014a-clientes-e-contratos`, a partir de `docs/plano-acelerado`, então o plano vai junto no PR.

**Critérios de aceite e testes**
| CA | Teste |
|---|---|
| CA-1 | `ContratosApiTest.ca1_...`; `contratos.spec.ts` "CA-1"; e2e `contratos.spec.ts` (1º teste) |
| CA-2 | `ca2_fichaComClienteCobrancaReajusteExigenciasETurnos`; `contratos.spec.ts` "CA-2" (2); e2e (1º teste) |
| CA-3 | `ca3_traficoNaoRecebeOsValoresDeCobrancaGlosaEReajuste`; `contratos.spec.ts` "CA-3"; e2e (2º teste) |
| CA-4 | `ca4_manutencaoClienteEMotoristaRecebem403`; `contratos.spec.ts` "CA-4"; `casca.spec.ts`; e2e (2º teste) |
| CA-5 | `ca5_outraEmpresaNaoVeOContrato`; `CatalogoRlsTest` (as três tabelas) |
| CA-6 | `SeedLocalTest.conferirContratos`; o script do seed gera o mesmo arquivo de novo (MD5 conferido) |

**Decisões**
- Uma linha por contrato na lista. A massa tem um contrato por cliente.
- A situação é calculada pela vigência (RN-2) e não usa o campo `status` da massa.
- Na ficha, as abas Linhas e pontos, Passageiros, Medições, Documentos e Histórico aparecem como "Em breve".
- Os valores aparecem com `Intl.NumberFormat` em reais.
- Na casca, "Clientes e linhas" deixa de ser "em breve" e some para a manutenção (`casca.spec.ts` atualizado).

**Para o ambiente local:** a 021b passou a exigir `MOVIA_LOGIN_SEGREDO` no `.env` para subir o backend.

**Débitos:** o ícone do cliente e o mapa das linhas (A5) ficam para a 014b e para `docs/polimento.md`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
**Sem QA**, por decisão da Isabela (trilha rápida, 09/10/2026). A demanda foi aceita com os testes do dev:
- backend com `ContratosApiTest` (5), catálogo do RLS e seed;
- frontend com 261 testes, lint e build;
- ponta a ponta local de 27 de 27;
- CI do PR.
