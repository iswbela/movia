---
id: 060a
titulo: Baixar o modelo da planilha no modal de importação
status: em_desenvolvimento
prioridade: MVP
depende_de: [012, 012b]
telas: [Ônibus, Operadores]
perfis: [administrador, quem tem importar_planilhas]
criada_em: 2026-11-04
---

# 060a — Modelo da planilha para baixar

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema

Origem: https://isacisneirosdev.atlassian.net/browse/SCRUM-29 (épico SCRUM-28, "Importar planilha em todas as telas de cadastro").
Pedido da Isabela em 04/11/2026: cada tela que recebe dados deve ter "Importar planilha" e oferecer o modelo da planilha.
Hoje Ônibus (012) e Operadores (012b) importam, mas quem não tem uma planilha pronta não sabe quais colunas montar, nem
como escrever datas, sim/não e categorias. O Ponto já oferece um arquivo de exemplo (052), e o AFD não é planilha.

Esta é a onda 0 do épico. As próximas telas (060b a 060k) usam o mesmo modal e ganham o modelo sem trabalho extra.

## Objetivo

No modal de importação, o usuário baixa uma planilha modelo, preenche e importa sem precisar escolher nenhuma coluna.

## Histórias

- Como administrador de uma empresa nova, quero baixar o modelo da planilha de ônibus, para cadastrar a frota sem
  adivinhar o formato.

## Regras de negócio

- **RN-1** O passo "Arquivo" do modal mostra "Baixar modelo da planilha", para todas as importações do modal genérico.
- **RN-2** O modelo é um .xlsx com duas abas:
  - **Dados** (primeira aba): só a linha de títulos, um por campo do sistema, na ordem da tela, com os campos da
    empresa (ex.: os documentos do catálogo dela). Os títulos obrigatórios ficam destacados.
  - **Instruções**: uma linha por coluna com "Obrigatória", "Como preencher" e um exemplo fictício.
- **RN-3** A aba Dados não traz linha de exemplo: um exemplo esquecido nela viraria cadastro fictício.
- **RN-4** O título de cada coluna do modelo é o rótulo do campo. Uma coluna com o título igual ao rótulo do campo é
  reconhecida sozinha (além dos títulos que o sistema já reconhecia, 012 RN-10).
- **RN-5** Os exemplos das instruções valem: preenchidos numa linha da aba Dados, a conferência aceita a linha como nova.
- **RN-6** Baixar o modelo segue a permissão de importar (`importar_planilhas`); sem ela, 403, como as outras rotas.
- **RN-7** O nome do arquivo é `modelo-<o que importa>.xlsx`, ex.: `modelo-onibus.xlsx`.

## Critérios de aceite

- **CA-1** Dado o modal de importação de ônibus aberto, Quando o usuário escolhe "Baixar modelo da planilha", Então
  baixa `modelo-onibus.xlsx` com as abas Dados e Instruções.
- **CA-2** Dado o modelo preenchido com os exemplos das instruções, Quando é enviado, Então todas as colunas vêm ligadas
  ao campo certo e a conferência mostra 1 novo, sem erro. Vale para ônibus e motoristas.
- **CA-3** Dado uma empresa com um tipo de documento próprio, Quando baixa o modelo, Então ele tem a coluna
  "Validade: <tipo>" dela, e uma empresa B não vê os tipos da A.
- **CA-4** (permissão) Dado um perfil sem `importar_planilhas`, Quando pede o modelo, Então recebe 403.
- **CA-5** (estados) Dado uma falha ao baixar, Então o modal mostra "Não foi possível baixar o modelo agora. Tente de
  novo." e continua no passo "Arquivo".

## Dados de teste

Empresas e catálogos criados nos testes (`ModeloDaPlanilhaTest`). Os exemplos do modelo são fictícios (placa
`ABC1D23`, CPF de teste válido).

## Fora do escopo

- Modelo em CSV.
- Listas suspensas (validação de dados do Excel) nas células.
- Modelo do arquivo do relógio do ponto (já tem o exemplo da 052).

## Perguntas em aberto

Nenhuma.

## Notas do analista

Dependência das 060b–060k: cada importação nova declara como preencher cada campo e ganha o modelo.

<!-- ===== Seções do DEV ===== -->

## Plano técnico

- `ImportadorDePlanilha.preenchimento(Campo)`: como preencher e o exemplo de cada campo (padrão: vazio).
- `ModeloDaPlanilha` escreve o .xlsx com o FastExcel (o mesmo da 047d); `GET /api/importacoes/{oQue}/modelo`.
- `ServicoDeImportacao.sugerir` reconhece também o rótulo do campo (RN-4).
- Frontend: botão no passo 1 do modal genérico, download pelo `HttpClient` como a planilha do ponto.

## Notas do dev

Branch: `demanda/060a-modelo-da-planilha`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
