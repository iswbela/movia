---
id: 024
titulo: Manutenção só para ver (OS em kanban e planos preventivos)
status: concluida
trilha: rapida
depende_de: [005, 011a, 019a]
telas: ["Mapa.html: Manutenção (kanban de OS, detalhe da OS, plano preventivo) e ficha do ônibus, aba Manutenção", "PROMPT-DESIGN A8 Manutenção, A6 (aba Manutenção) e §11 Ordens de serviço"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: V24
criada_em: 2026-10-09
---

# 024 — Manutenção só para ver (OS em kanban e planos preventivos)

## Objetivo
A gestão vê as 9 OS da massa num kanban por status, abre o detalhe de cada uma, consulta os 88 itens de plano preventivo com "faltam X km" e vê, na ficha do ônibus, as OS e o plano dele e se ele está "Na oficina".

## O que a tela mostra
- **Manutenção** (rota `/manutencao`), com duas abas de endereço próprio (`?aba=os` e `?aba=plano`). No alto: "5 OS abertas" (calculado) e os indicadores do mês como "Em breve", sem número.
- **Aba Ordens de serviço (kanban):** colunas Aberta (OS-0240, OS-0239) · Em diagnóstico (OS-0241) · Aguardando peça (OS-0236) · Em execução (OS-0238) · Concluída (OS-0235, OS-0233, OS-0231), cada uma com a contagem. Canceladas ficam no filtro "Mostrar canceladas" (OS-0230). Cartão: nº da OS, prefixo, tipo (preventiva/corretiva), origem, oficina, selo "Impede rodar", selo "RETRABALHO" (OS-0231) e "parado há X h" quando a OS deixa o ônibus na oficina (RN-3). Sem arrastar e sem botões de ação.
- **Detalhe da OS** (painel lateral, endereço próprio): nº, ônibus (link para a ficha), tipo, status, origem (texto, sem link), descrição, oficina, responsável, abertura, previsão, conclusão, impede rodar, retrabalho, observação (OS-0233) e motivo do cancelamento (OS-0230).
- **Aba Plano preventivo:** tabela Ônibus · Item · Intervalo · Último · Próximo · Faltam · Situação, com barra de progresso. Filtros por situação e por ônibus; ordem vencida → próxima → em dia. Destaques: 1005 troca de óleo "faltam 420 km" (próxima), 1003 alinhamento "vencida há 1.200 km" e 1015 revisão de freios "vencida há 150 km".
- **Ficha do ônibus, aba Manutenção** (`?aba=manutencao`, depois de Documentos): lista das OS do ônibus (nº, tipo, status, abertura, previsão ou conclusão, selos), da mais recente para a mais antiga, cada uma abrindo o detalhe; abaixo, o plano preventivo do ônibus com as barras. Ex.: 1009 com a OS-0241; 1008 com a OS-0236 e a OS-0231 (RETRABALHO).
- **Situação "Na oficina"** na ficha (RN-3): chip "Na oficina" e quadro "Na oficina pela OS-0241 (em diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala." [HIPÓTESE: texto]. O texto neutro da 011a (RN-11) passa a "Na frota, com os documentos obrigatórios em dia e fora da oficina." [HIPÓTESE].
- **Estados:** carregando (esqueleto), erro ("Não foi possível carregar a manutenção. Verifique sua conexão e tente de novo." com "Tentar de novo"), coluna vazia ("Nenhuma OS"), ônibus sem OS ("Nenhuma OS para este ônibus.", ex.: 1001) e sem permissão (tela "Acesso não autorizado" da 007).

## Cartão na Home
Detalhe **"N na oficina"** no cartão 3 (Frota e motoristas), dono 019a. O módulo de manutenção expõe uma consulta pública "ônibus na oficina" (por id, sem associação entre módulos), e a contribuição do cartão Frota passa a usá-la: com o seed, **"15 de 18 aptos" · "2 na oficina" · "1 parado por documento"** (PROMPT-DESIGN §11). "2 na oficina" leva à Manutenção, aba OS. Nenhum item em "Precisa de você agora" (a quebra OC-0405 é da 023).

## Regras
- **RN-1** Tabelas `ordem_servico` e `plano_preventivo` com `empresa_id`, RLS forçado, política por `empresa_atual()` e índice começando por `empresa_id`; ônibus referenciado por id. Status da OS: aberta, em_diagnostico, aguardando_peca, em_execucao, concluida, cancelada (HANDOFF §6, regra 8). Custos, peças, fotos e histórico de transições não entram (024b).
- **RN-2** Plano preventivo guarda item, intervalo em km e/ou dias, último km e/ou última data. Próximo, "faltam" e situação são **calculados na leitura** a partir do km atual do ônibus (005) e de hoje: **vencida** se faltam < 0 km ou < 0 dias; **próxima** se faltam ≤ 1.000 km ou ≤ 15 dias; senão **em dia**. Com km e dias, vale a pior das duas. _(fonte: massa, `gerar_dados_ficticios.py`; limites: [HIPÓTESE], viram configuração por empresa na 024b)_
- **RN-3** **Na oficina** = ônibus ativo com OS de "impede rodar" em status aberto (aberta, em diagnóstico, aguardando peça ou em execução) ou com qualquer OS em execução. Calculado na leitura, nunca gravado. Com o seed: 1009 (OS-0241) e 1015 (OS-0238); o 1005 e o 1017 **não** (OS abertas sem impede rodar). _(fonte: `regras_os`; PROMPT-DESIGN A8)_ Ônibus parado por documento e na oficina: o chip mostra "Parado (documento)", o quadro cita os dois, e a Home o conta só como parado [HIPÓTESE].
- **RN-4** "Parado há X h" = de abertura até agora, só nas OS da RN-3 [HIPÓTESE]. A coluna Concluída mostra as concluídas nos últimos 30 dias; dentro da coluna, abertura mais recente primeiro [HIPÓTESE].
- **RN-5** Oficina: "Própria" ou "Terceirizada — <nome>". Responsável e origem são texto nesta fase [HIPÓTESE]; ligar ao usuário e à ocorrência fica para a 024b e a 023.
- **RN-6** Formatos pt-BR: dd/mm/aaaa HH:MM, km com ponto de milhar ("1.200 km").
- **RN-7** Menu: item "Manutenção" no lugar do `Mapa.html`. Se o design não tiver o item, [HIPÓTESE] subitem de Cadastros logo abaixo de "Ônibus" (PROMPT-DESIGN §6 junta Veículos e Manutenção). Layout e textos do `Mapa.html` valem sobre esta demanda.
- **RN-8** Seed por `scripts/gerar_seed_manutencao.py` → `db/seed-local/R__manutencao_ficticios.sql`, ids `uuid5`, empresa IML, só perfil `local`, a partir de `ordens_servico` (9) e `planos_preventiva` (88). Datas de OS e de plano relativas a hoje (`CURRENT_DATE + (data - DATE '2026-10-06')`), com as horas da massa [HIPÓTESE: o plano-acelerado §4 não cita OS e plano; relativo mantém "parado há" e "faltam N dias" estáveis]. `faltam_km` e `situacao` da massa não entram: servem para conferir.

## Critérios de aceite
"Hoje" é o dia em que o seed rodou, com o relógio às 06:40. Usuários do seed da IML.
- **CA-1** (kanban) Dado `edson.pires@exemplo.com.br` (manutenção), Quando abre Manutenção, Então vê as colunas com 2 · 1 · 1 · 1 · 3 OS nos lugares da seção "O que a tela mostra", "5 OS abertas", OS-0241 com "Impede rodar" e "parado há 1 h", OS-0231 com "RETRABALHO", e os indicadores "Em breve". Quando liga "Mostrar canceladas", Então aparece a OS-0230. Não há arrastar nem botão de ação.
- **CA-2** (detalhe) Dado o kanban, Quando abre a OS-0241, Então o painel mostra 1009, corretiva, em diagnóstico, origem "ocorrência OC-0405 (quebra em viagem)", oficina Própria, responsável Edson Pires e previsão de amanhã às 12:00 em dd/mm/aaaa. A OS-0230 mostra "Duplicada (feita junto com a OS-0228).". O endereço do painel abre direto numa aba nova.
- **CA-3** (plano) Dado a aba Plano preventivo, Quando abre, Então há 88 linhas: 2 vencidas (1003 alinhamento "vencida há 1.200 km"; 1015 freios "vencida há 150 km"), 1 próxima (1005 óleo "faltam 420 km") e 85 em dia, nessa ordem. O filtro "Vencida" deixa 2 linhas.
- **CA-4** (ficha e Na oficina) Dado a ficha do 1009, Quando abre a aba Manutenção, Então vê a OS-0241 e os 5 itens do plano dele; o chip é "Na oficina" e o quadro, o da seção acima. O 1015 também está "Na oficina"; o 1005 e o 1017 continuam "Na frota"; o 1011 continua "Parado (documento)"; o 1001 mostra "Nenhuma OS para este ônibus.".
- **CA-5** (Home) Dado o diretor na Home, Quando o cartão Frota carrega, Então mostra "15 de 18 aptos", "2 na oficina" e "1 parado por documento"; clicar em "2 na oficina" abre a Manutenção na aba OS.
- **CA-6** (perfis) Dado administrador, diretor, administrativo, tráfego e manutenção, Então todos veem a tela, o detalhe e a aba, sem ações. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam as rotas de OS, plano e da aba, Então recebem 403 em `ProblemDetail` pt-BR, e o item do menu não aparece.
- **CA-7** (isolamento) Dado as empresas A e B, criadas no teste, cada uma com um ônibus, uma OS que impede rodar e um plano, Quando um usuário de B lista OS e planos e chama o detalhe e a aba com os ids de A, Então só vê as de B e recebe 404 nas de A; a Home de B não conta o ônibus de A na oficina. As duas tabelas novas passam no teste de catálogo do RLS (001).
- **CA-8** (seed) Dado o seed local, Então há 9 OS e 88 planos da IML, com situações iguais ao `situacao` da massa. Rodar o script de novo gera o mesmo arquivo, e o JSON não muda.

## Fora do escopo
- Transições (arrastar), concluir, reabrir, cancelar, criar OS, "Gerar OS" pelo plano, custos, peças, fotos e histórico da OS (024b).
- Indicadores do mês (MKBF, MTTR, disponibilidade, retrabalho, custo/km): "Em breve".
- Chip, contador e filtro "Na oficina" na lista de ônibus; coluna "Próxima preventiva" (024b ou polimento).
- Alertas de preventiva na tela de Alertas e no cartão 4 (016a/017); conflito de veículo na escala (015a).
- Link da origem para a ocorrência (023); configuração das faixas da RN-2; versão de celular; acabamento (`docs/polimento.md`).
- Testes da 011a que conferem o texto neutro do quadro mudam junto (RN-3).

## Plano técnico
- **Migração V24** (`V24__manutencao.sql`): `ordem_servico` (nº, ônibus por id, tipo, status com os 6 valores, origem e responsável em texto, oficina própria ou terceirizada com o nome, abertura, previsão, conclusão, impede rodar, retrabalho, observação, motivo do cancelamento) e `plano_preventivo` (item, intervalo em km e/ou dias, último km e/ou última data). As duas com `empresa_id`, RLS forçado, política por `empresa_atual()` e índices começando por `empresa_id`. Reversível (DROP no comentário, como as anteriores).
- **Módulo `manutencao`** (backend), só leitura: `ManutencaoController` (`GET /api/manutencao/os`, `/os/{id}`, `/plano`, `/onibus/{id}`), perfis da gestão; `ServicoDeManutencao` com `JdbcClient` na transação da empresa (RLS), junção com `veiculo` só para prefixo, km atual e ativo, sem dependência Java da frota. Próximo, faltam e situação do plano calculados na leitura (RN-2); "parado há" e "na oficina" calculados com o relógio (RN-3, RN-4).
- **API pública `manutencao.OnibusNaOficina`**: ônibus ativos na oficina agora (por id), com a OS que os prende. A frota usa: `FrotaNoInicio` passa a "15 de 18 aptos" · "2 na oficina" · "1 parado por documento" e a ficha (`GET /api/onibus/{id}`) ganha o campo `oficina`.
- **Seed**: `scripts/gerar_seed_manutencao.py` → `db/seed-local/R__veiculos_ficticios_manutencao.sql` (o nome pedido, `R__manutencao_...`, rodaria antes do seed dos veículos, que as OS referenciam), datas relativas a hoje como nas viagens.
- **Frontend**: `manutencao/` com a tela `/manutencao` (abas OS e Plano, kanban, filtro "Mostrar canceladas", filtros do plano), o painel `/manutencao/os/:id`, e a aba Manutenção da ficha do ônibus (`?aba=manutencao`). Chip e quadro "Na oficina" na ficha; texto neutro da 011a atualizado. Item "Manutenção" no menu, em Cadastros, abaixo de Ônibus (RN-7, hipótese).
- **Riscos**: a ordem dos seeds repetíveis do Flyway (resolvida pelo nome); testes da 011a e da 019a que conferem textos e números mudam junto.

## Notas do dev
**Como testar manualmente** (perfil `local`, com o seed):
1. Entre como `diretor.lessa@exemplo.com.br`. No Início, o cartão Frota mostra "15 de 18 aptos", "2 na oficina" e "1 parado por documento"; clique em "2 na oficina": abre `/manutencao?aba=os`.
2. No kanban: "5 OS abertas", indicadores do mês "Em breve", colunas 2 · 1 · 1 · 1 · 3; a OS-0241 com "Impede rodar" e "parado há N h"; a OS-0231 com "RETRABALHO". Ligue "Mostrar canceladas": aparece a coluna Cancelada com a OS-0230.
3. Clique na OS-0241: o painel abre em `/manutencao/os/<id>`; recarregue a página e ele abre direto. A OS-0230 mostra o motivo do cancelamento.
4. Aba Plano preventivo: 88 linhas, 1003 e 1015 vencidas no alto e o 1005 próximo; o filtro Situação "Vencida" deixa 2.
5. Cadastros › Ônibus › 1009: chip "Na oficina", o quadro com a OS-0241 e a previsão de amanhã às 12:00; aba Manutenção com a OS-0241 e os 5 itens do plano. O 1001 mostra "Nenhuma OS para este ônibus.".

**CAs e testes**
- CA-1: `ManutencaoComOSeedTest.ca1_…`, `manutencao.spec.ts` "CA-1" (colunas, selos, "Em breve", sem arrastar, canceladas, coluna vazia), `e2e/manutencao.spec.ts`.
- CA-2: `ManutencaoComOSeedTest.ca2_…`, `manutencao.spec.ts` "CA-2" (painel e endereço direto), e2e.
- CA-3: `RegrasDoPlanoTest`, `ManutencaoComOSeedTest.ca3_…`, `manutencao.spec.ts` "CA-3", e2e.
- CA-4: `ManutencaoComOSeedTest.ca4_…` (ficha e aba pela API), `manutencao.spec.ts` "CA-4" (chip, quadro, aba, 1011 parado e na oficina, sem OS), e2e.
- CA-5: `ManutencaoComOSeedTest.ca5_…`, `InicioComOSeedTest` (números atualizados), e2e.
- CA-6: `ManutencaoApiTest.ca6_…` (5 perfis 200; cliente e motorista 403 em `ProblemDetail`), `ManutencaoComOSeedTest.ca6_…` (Renata), `casca.spec.ts` (item do menu por perfil), `manutencao.spec.ts` "CA-6".
- CA-7: `ManutencaoApiTest.ca7_…` (lista, detalhe, aba e ficha com ids de A dão 404, Home de B, escrita barrada pelo RLS) e `CatalogoRlsTest` (as duas tabelas novas).
- CA-8: `ManutencaoComOSeedTest.ca8_…` (9 OS, 88 planos, situação, faltam km e próxima data iguais à massa). O script rodado duas vezes gerou o mesmo arquivo (mesmo md5) e o JSON não mudou; não há teste automático do script (o CI não roda Python).

**Decisões**
- Seed em `R__veiculos_ficticios_manutencao.sql`, e não `R__manutencao_ficticios.sql`: os seeds repetíveis rodam em ordem alfabética, e "manutencao" viria antes de "veiculos", que as OS referenciam (falharia num banco novo).
- Ordem dentro das colunas pela RN-4 (abertura mais recente primeiro): na coluna Aberta sai OS-0239 (05/10 19:55) antes da OS-0240 (05/10 16:10); a seção "O que a tela mostra" listava ao contrário.
- O módulo `manutencao` não depende da frota em Java: prefixo, km atual e ativo vêm por junção no banco, como nas viagens. A frota depende da API pública `OnibusNaOficina` (ficha e Início).
- A ficha recebe a OS que prende o ônibus no campo `oficina` de `GET /api/onibus/{id}` (só na ficha, nulo na lista). Com mais de uma OS, vale a aberta mais recentemente.
- "Na oficina" no Início com severidade de atenção (amarelo) quando maior que zero; aptos = ativos − parados por documento − só na oficina.
- Plano sem km atual do ônibus e só com intervalo em km fica sem situação ("—"), no fim da tabela.
- Item do menu em Cadastros, abaixo de Ônibus (RN-7, hipótese: o `Mapa.html` não estava acessível nesta sessão).
- Limites de 1.000 km e 15 dias ficam em constantes de `RegrasDoPlano` até a configuração por empresa da 024b.

**Débitos**
- OS aberta pela ficha abre o painel sobre o kanban, não sobre a ficha (em `docs/polimento.md`).
- "Parado há" sempre em horas.

<!-- QA: Resultado do QA (rápido: 1 ponta a ponta + isolamento) -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
