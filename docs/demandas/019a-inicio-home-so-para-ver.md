---
id: 019a
titulo: Início (Home) só para ver, com o contrato de cartões
status: concluida
trilha: rapida
depende_de: [011a, 011b, 013a]
telas: ["Mapa.html, tela de Início/Painel [HIPÓTESE: conferida pela exportação local docs/design/prototipo/Painel v2.dc.html]", "PROMPT-DESIGN A1 Painel do dia e §11 Painel do dia"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma (ADR-027 reservado)
criada_em: 2026-10-09
---

# 019a — Início (Home) só para ver, com o contrato de cartões

## Objetivo
Trocar o Início provisório pela Home do A1, com todos os cartões no lugar do design: os que já têm dado (frota, motoristas, alertas de documento) mostram números verdadeiros que levam à lista filtrada, e os outros aparecem "Em breve", sem número.

## O que a tela mostra
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`). Seeds da IML: 18 veículos, 31 motoristas e documentos da 011a e da 011b (datas fixas).
- **Topo:** "Bom dia, Sr. Lessa" e "Terça-feira, 06/10/2026 · atualizado às 06:40" (hora da resposta). Saudação por horário ("Bom dia" até 11:59, "Boa tarde" até 17:59, "Boa noite") [HIPÓTESE].
- **Cartões, na ordem do plano (seção 3):** 0 Precisa de você agora · 1 Viagens de hoje · 2 Em viagem agora · 3 Frota e Motoristas · 4 Alertas e ocorrências · 5 Mês anterior ("Setembro") · 6 Próximos 30 dias. Títulos do design.
- **Estados:** carregando (esqueleto dos cartões); erro ou sem conexão: "Não foi possível carregar o Início. Verifique sua conexão e tente de novo." com "Tentar de novo" [HIPÓTESE no texto]; empresa sem ônibus nem motoristas: números zerados, e os "Em breve" continuam sem número.

## Cartão na Home
Contribuições desta demanda para `GET /api/inicio`:
- **Frota (cartão 3):** "17 de 18 aptos" e "1 parado por documento". Os pedaços "em viagem", "livres" e "em manutenção" não aparecem (são da 018a e da 024).
- **Motoristas (cartão 3):** "31 motoristas", "30 podem dirigir" e "1 não pode dirigir". Escalados, reserva, folga e férias não aparecem (são da 015a).
- **Alertas (cartão 4):** "2 vencidos · 2 críticos · 3 atenção", e os 3 mais urgentes: "Licença de fretamento — ônibus 1011 · vencido há 6 dias", "Exame toxicológico — Rogério Campos · vencido há 1 dia", "Seguro APP/RC — ônibus 1003 · vence em 9 dias". "Avisos" e "ocorrências abertas" ficam "Em breve".
- **Precisa de você agora (cartão 0):** um item "Bloqueante · documento" por ônibus parado e por motorista que não pode dirigir: "Ônibus 1011 está parado: licença de fretamento vencida em 30/09/2026." e "Rogério Campos não pode dirigir: exame toxicológico vencido em 05/10/2026.", com "Ver documentos" (abre a aba Documentos da ficha, `?aba=documentos`).
- **Em breve:** cartões 1, 2, 5 e 6, sem número.

## Regras
- **RN-1** Contrato (ADR-027): o módulo novo `inicio` define `ContribuicaoDoInicio` (cartão: chave, ordem, título, número principal, detalhes com rótulo, valor, severidade e link; perfis que veem; itens de "Precisa de você" com texto, severidade, rótulo e rota) e monta `GET /api/inicio` para a empresa e o perfil da sessão. O `inicio` não conhece os módulos; frota, motoristas e documentos implementam a interface. _(fonte: plano-acelerado §3)_
- **RN-2** A resposta traz os 7 lugares do design que o perfil vê; lugar sem contribuição vem marcado "em breve", sem número. A tela desenha tudo de forma genérica. O `GET /api/inicio` atual (empresa da sessão, usado por `SessaoService.carregarInicio`) continua respondendo os mesmos campos. _(fonte: plano §3; código da 002)_
- **RN-3** Perfis: cartões 0 a 4 para os 5 perfis da gestão; 5 e 6 só para administrador, diretor e administrativo, nem como "Em breve" para os outros. Manutenção não vê a parte de Motoristas, nem alertas e itens de motorista (013a, RN-11). Cliente e motorista não entram na gestão (403, como hoje). _(fonte: plano §3; PROMPT-DESIGN §3)_
- **RN-4** "Apto" = ônibus ativo sem documento obrigatório vencido; desativados ficam fora do total. Quando a 024 existir, ela desconta os em manutenção. _(fonte: plano §7; [HIPÓTESE] até a 024)_
- **RN-5** Alertas contam documentos com situação vencido, crítico e atenção (`SituacaoDoDocumento`) de ônibus e motoristas **ativos**; "sem data" e "em dia" não contam. Os 3 mais urgentes: vencidos do mais antigo para o mais novo, depois os de menos dias para vencer. Textos de situação iguais aos da 011a (RN-8). _(fonte: 011a; 011b, RN-10; ordem: [HIPÓTESE])_
- **RN-6** Não existe severidade "planejamento" nos documentos: "avisos" fica "Em breve" até a demanda que a criar. Os números do bloco `painel` da massa (4 vencidos, 5 críticos…) **não** são copiados: incluem documentos da empresa, multas e OS que ainda não existem. _(fonte: código de `documentos`; regras "nada de dado inventado")_
- **RN-7** Cada número leva à lista já filtrada quando ela existe: aptos → `/cadastros/onibus`; parado → `/cadastros/onibus?situacao=parado`; podem dirigir → `/cadastros/motoristas?situacao=pode`; não pode → `/cadastros/motoristas?situacao=nao-pode`. As duas listas passam a ler `?situacao=` com os valores do filtro Situação que já existem; o filtro da URL substitui o estado guardado, limpa a busca e vai para a página 1 [HIPÓTESE]. Número sem lista (alertas, até a 016a) não é link.
- **RN-8** "Precisa de você" some quando não há itens [HIPÓTESE]. Se a consulta pública `DocumentosDosDonos` não bastar para contar por severidade, o dev a amplia (decisão registrada no ADR-027).

## Critérios de aceite
- **CA-1** (diretor, caminho principal) Dado `diretor.lessa@exemplo.com.br` às 06:40 de 06/10/2026, Quando abre o Início, Então vê os 7 cartões na ordem de "O que a tela mostra", com os números e textos de "Cartão na Home", e "atualizado às 06:40".
- **CA-2** (Em breve) Dado o mesmo diretor, Então os cartões Viagens de hoje, Em viagem agora, Setembro e Próximos 30 dias, e os pedaços "avisos" e "ocorrências abertas", mostram "Em breve" e **nenhum** número; a resposta da API não tem número nesses lugares.
- **CA-3** (número leva à lista filtrada) Dado o Início, Quando o diretor clica em "1 parado por documento", Então abre `/cadastros/onibus?situacao=parado` só com o 1011 e o chip "Situação: Parado (documento) ×". Quando volta e clica em "1 não pode dirigir", Então a lista de motoristas abre só com Rogério Campos e o chip "Situação: Não pode dirigir ×".
- **CA-4** (perfil sem financeiro) Dado `julio.ramos@exemplo.com.br` (tráfego), Quando abre o Início, Então não vê os cartões Setembro e Próximos 30 dias, nem como "Em breve", e a resposta da API não os traz. O mesmo vale para manutenção; para `patricia.moura@exemplo.com.br` (administrativo), eles aparecem "Em breve".
- **CA-5** (manutenção sem motoristas) Dado `edson.pires@exemplo.com.br` (manutenção), Então vê a Frota, mas não a parte Motoristas; os alertas mostram "1 vencido · 1 crítico · 2 atenção", e "Precisa de você" só tem o item do 1011.
- **CA-6** (isolamento) Dado as empresas A e B criadas no teste, A com um ônibus parado e um motorista com documento vencido, Quando um usuário de B chama `GET /api/inicio`, Então nenhum número, item ou nome de A aparece. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então a Frota mostra "0 de 0 aptos", e "Precisa de você" não aparece.
- **CA-7** (o tempo passa) Dado o relógio em 16/10/2026, 00:00, Quando o Início abre, Então a Frota mostra "16 de 18 aptos" e "2 parados por documento" (1011 e 1003), sem mudar nenhum dado.
- **CA-8** (estados) Dado uma resposta lenta, Então aparece o esqueleto; dado que a API falha ou a rede cai, Então aparece o erro com "Tentar de novo", que repete a carga. _(teste de componente)_

## Fora do escopo
- Toda ação (resolver conflito, renovar documento pela Home) e a atualização automática periódica: onda 5 ou `docs/polimento.md`.
- Cartões 1, 2, 5 e 6 com dado, ocorrências, avisos de planejamento, em viagem/livres/manutenção da frota e situação da escala dos motoristas (018a, 025, 026, 027, 023, 024, 015a).
- Tela de Alertas e contador no sino (016a); versão de celular fiel (polimento); busca global do topo.

## Notas do analista
- O conector de design não estava disponível nesta sessão: a referência foi a exportação local `Painel v2.dc.html`, que bate com o A1. O dev confere `Mapa.html` e registra divergência em `docs/polimento.md`.
- No design, Frota e Motoristas são dois cartões lado a lado; o plano os trata como um lugar só (ordem 3).
- Sinal para o QA: as datas dos documentos são fixas (plano §4); os números deste texto valem para o relógio dos testes.

## Plano técnico
- **Módulo novo `inicio`** (sem tabela):
  - API pública `ContribuicaoDoInicio` (blocos dos cartões e itens de "Precisa de você", cada um com os perfis que veem) e `LugaresDoInicio` (os 7 lugares do design e os blocos esperados em cada um);
  - `GET /api/inicio` passa do `empresas` para o `inicio`: junta as contribuições, filtra pelo perfil da sessão e marca "em breve" o bloco sem dono. O campo `empresa` continua igual (lido do banco pelo `empresas`, com o isolamento).
- **Contribuições:** `frota` (Frota e o item do ônibus parado), `motoristas` (Motoristas e o item de quem não pode dirigir) e `documentos` (Alertas). Para os alertas, o `documentos` define a interface pública `DonosComDocumentos`, que frota e motoristas implementam (donos ativos, nome e perfis que veem): assim o `documentos` não depende de quem tem documento.
- **Frontend:** Home genérica em `inicio/` (esqueleto, erro com "Tentar de novo", cartões e "Em breve"); as listas de ônibus e motoristas leem `?situacao=`.
- **ADR-027** com o contrato e a receita de uma contribuição.
- **Riscos:** o `GET /api/inicio` também confere a sessão a cada clique no menu, e passa a ler a frota e os documentos (algumas consultas a mais); textos com o nome do tipo de documento, que é configurável (sem concordância de gênero, como na 011a).

## Notas do dev
Branch: `demanda/019a-inicio-home-so-para-ver`, a partir de `docs/plano-acelerado`, com a `main` (014a) mesclada.

**Como testar manualmente**
1. Suba o banco e o backend no perfil local (o `MOVIA_LOGIN_SEGREDO` é obrigatório) e o frontend.
2. Entre como `diretor.lessa@exemplo.com.br`: o Início mostra a saudação, "atualizado às HH:MM", "Precisa de você agora" com o 1011 e Rogério Campos, Frota, Motoristas e Alertas com números, e os outros cartões "Em breve". Os números mudam com o dia, porque as datas dos documentos são fixas.
3. Clique em "1 parado por documento" e em "1 não pode dirigir": as listas abrem filtradas, com o chip.
4. Entre como `edson.pires@exemplo.com.br` (sem Motoristas e sem os cartões de dinheiro) e como `patricia.moura@exemplo.com.br` (Setembro e Próximos 30 dias "Em breve").

**Critérios de aceite e testes**

Backend: `InicioComOSeedTest` sobe a aplicação num banco com o seed do perfil local e o relógio em 06/10/2026, 06:40. Frontend: `inicio.spec.ts`, `lista-de-onibus-019a.spec.ts` e `lista-de-motoristas-019a.spec.ts`. Ponta a ponta: `e2e/inicio.spec.ts`.

| CA | Teste |
|---|---|
| CA-1 | `InicioComOSeedTest.ca1_diretorVeOsSeteCartoesNaOrdemComOsNumerosDaMassa`; `inicio.spec.ts` "CA-1"; e2e "019a CA-1, CA-2 e CA-3" |
| CA-2 | `ca2_cartoesSemDonoVemEmBreveESemNenhumNumero`; `inicio.spec.ts` "CA-2"; e2e |
| CA-3 | `lista-de-onibus-019a.spec.ts` e `lista-de-motoristas-019a.spec.ts` "CA-3"; `inicio.spec.ts` "CA-3 e RN-7"; links em `ca1_…`; e2e |
| CA-4 | `ca4_trafegoEManutencaoNaoRecebemOsCartoesDeDinheiro_administrativoRecebeEmBreve`, `ca4_clienteNaoEntraNaGestao`; `inicio.spec.ts` "CA-4 e CA-5"; e2e da manutenção |
| CA-5 | `ca5_manutencaoVeAFrotaSemMotoristas`; e2e "019a CA-4 e CA-5" |
| CA-6 | `InicioIsolamentoTest.ca6_usuarioDeBNaoVeNadaDeA` (A e B criadas no teste); `ca6_empresaSemOnibusNemMotoristas_zeradaESemPrecisaDeVoce` (EVS); `inicio.spec.ts` "CA-6 e RN-8" |
| CA-7 | `ca7_oTempoPassa_em16DeOutubroO1003TambemFicaParado` |
| CA-8 | `inicio.spec.ts` "CA-8" (esqueleto, rede caída e "Tentar de novo"; resposta 500) |

**Decisões**
- `GET /api/inicio` saiu do `empresas` para o módulo `inicio`; o campo `empresa` continua igual, lido pelo `empresas.EmpresaAtual` (público), e a sessão continua sendo conferida por essa chamada.
- Alertas: o `documentos` define `DonosComDocumentos`, que frota e motoristas implementam; `DocumentosDosDonos` não mudou (ADR-027).
- **Desvio de texto:** "licença de fretamento **venceu em** 30/09/2026" no lugar de "vencida em", e "exame toxicológico venceu em 05/10/2026": o nome do tipo é configurável e não dá para concordar o gênero (mesma decisão da 011a, RN-11).
- O item de veículo começa com "Ônibus" mesmo para micro e van [HIPÓTESE].
- "31 motoristas" não é link (RN-7 só lista os quatro números com lista); "17 de 18 aptos" leva a `/cadastros/onibus`.
- O `?situacao=` continua na URL depois de aplicado; mudar os filtros na tela não a atualiza [HIPÓTESE].
- 403 no `GET /api/inicio` mostra "Acesso não autorizado".

**Débitos técnicos**
- `GET /api/inicio` ficou mais pesado e é chamado também ao clicar no menu e no carregamento (duas vezes ao entrar).
- O teste com o seed cria um banco a mais no contêiner dos testes (`BancoComOSeed`).
- O resto do acabamento está em `docs/polimento.md`.

<!-- DEV: Plano técnico · Notas do dev -->
<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
