---
id: 042
titulo: Tirar Ônibus, Manutenção, Motoristas e Clientes e linhas de "Cadastros" e juntar Manutenção e Problemas na aba "Problemas e consertos" da ficha do ônibus
status: em_desenvolvimento
prioridade: MVP
depende_de: [037b, 037c, 038, 008, 024c]
telas: ["Ficha-nova.dc.html (canvas do revamp, aprovado pela Isabela): menu lateral sem 'Cadastros'; ficha do ônibus 1009 com as abas Resumo · Documentos · Problemas e consertos · Viagens · Custos; aba 'Problemas e consertos' (Agora, Preventivas, Histórico dos últimos 90 dias); aba Custos", "Percebeu-ficha.dc.html (só para a posição do aviso de repetição, conteúdo na 043)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-15
---

# 042 — Tirar Ônibus, Manutenção, Motoristas e Clientes e linhas de "Cadastros" e juntar Manutenção e Problemas na aba "Problemas e consertos" da ficha do ônibus

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Hoje o menu tem o grupo **Cadastros** (Ônibus, Manutenção, Motoristas, Clientes e linhas, Usuários), e a ficha do ônibus mora em `/cadastros/onibus/:id`, com as abas Resumo · Documentos · Manutenção · Problemas · Viagens (037b, 037c). Dois problemas apareceram no revamp aprovado pela Isabela (canvas, `Ficha-nova.dc.html`):

- **"Cadastros" esconde as telas de uso diário.** A ficha do ônibus não é um cadastro que se preenche uma vez: é onde o diretor e a oficina acompanham o ônibus todo dia (ADR-009 já chama de "ficha viva"). No design novo, Ônibus, Manutenção, Motoristas e Clientes e linhas ficam no primeiro nível do menu.
- **O problema e o conserto estão em abas separadas.** Para saber se a pane do 1009 já tem conserto, hoje é preciso olhar a aba Problemas (a OC-0405) e depois a aba Manutenção (a OS-0241). O design junta as duas numa aba só, "Problemas e consertos", com o que está acontecendo agora, as preventivas e o histórico dos últimos 90 dias, com o custo.

A ligação entre o problema e o conserto já existe no banco: a ocorrência guarda a OS (`ocorrencia.os_id`, seed: OC-0405 → OS-0241, OC-0402 → OS-0235) e o aviso também (`pendencia.os_id`, 016c). Ela só não chega à aba Problemas, cuja rota (037c, `GET /api/onibus/{id}/problemas`) não devolve a OS.

**Regras que não mudam:** permissões de cada tela, regras e textos das OS (024, 024b, 024c), documentos (011a), viagens da ficha (037b), avisos (016b, 016c), ocorrências (023) e o histórico de cada ação que grava.

## Objetivo
Quem está na gestão acha Ônibus, Manutenção, Motoristas e Clientes e linhas direto no menu, todos os endereços antigos continuam funcionando, e a ficha do ônibus mostra numa aba só o que quebrou, o conserto de cada problema, as preventivas e o histórico com o custo, além de uma aba Custos só com a oficina.

## Histórias
- Como diretor, quero achar Ônibus no menu sem abrir um grupo, porque é a tela que mais uso depois do Início.
- Como manutenção, quero ver na mesma aba o problema do 1009 e a OS que cuida dele, para não precisar cruzar duas abas.
- Como diretor, quero ver o que o ônibus quebrou e quanto custou nos últimos 90 dias, para decidir se ainda vale manter ele na frota.
- Como tráfego, quero que os links que eu salvei (`/cadastros/onibus/...`) continuem abrindo a tela certa.

## Regras de negócio

**Menu**
- **RN-1** **Itens, nesta ordem** (sem o grupo "Cadastros"):
  1. Início · Operação (Escala do dia, Ocorrências) · Viagens · Mapa · Alertas (como hoje);
  2. **Ônibus** · **Manutenção** · **Motoristas** · **Clientes e linhas**, no primeiro nível, com ícone próprio cada um (ônibus, chave, pessoas e prédio, os do design);
  3. Financeiro (como hoje);
  4. separador; **Relatórios** · **Usuários** · **Configurações**.

  Perfis de cada item, como hoje: Ônibus e Manutenção para toda a gestão; Motoristas e Clientes e linhas sem a manutenção (013a RN-11; 014a RN-3); Relatórios sem a manutenção (029); **Usuários e Configurações só para o administrador** (admin da empresa e admin do sistema; 008 RN-1, ADR-009 revista; 035 RN-1). O separador segue a regra de hoje: se o primeiro item depois dele some para o perfil, ele passa para o próximo visível, e some se não sobrar nenhum. _(fonte: design `Ficha-nova.dc.html`, menu; perfis: 008, 013a, 014a, 029, 035)_
- **RN-2** **Item atual:** o item fica marcado (fundo `#fdecea`, texto #C8152A, ADR-011) em qualquer endereço que comece pela rota dele: `/onibus` e `/onibus/...` marcam Ônibus; `/manutencao` e `/manutencao/os/...` marcam Manutenção; `/clientes` e `/linhas` marcam Clientes e linhas. _(fonte: design; regra de hoje da casca, 004 e 038)_
- **RN-3** **Celular:** a barra inferior não muda (Início · Escala · Alertas · Viagens); em "Mais", os quatro itens novos aparecem soltos, sem grupo. _(fonte: 004 P-2; [HIPÓTESE] na ordem dentro de "Mais": a do menu lateral)_

**Endereços**
- **RN-4** **Rotas novas:**

  | Tela | Novo | Antigo (passa a redirecionar) |
  |---|---|---|
  | Lista de ônibus | `/onibus` | `/cadastros/onibus` |
  | Ficha do ônibus | `/onibus/:id` | `/cadastros/onibus/:id` |
  | OS aberta sobre a ficha | `/onibus/:id/os/:os` | `/cadastros/onibus/:id/os/:os` |
  | Lista de motoristas | `/motoristas` | `/cadastros/motoristas` |
  | Ficha do motorista | `/motoristas/:id` | `/cadastros/motoristas/:id` |
  | Clientes e contratos | `/clientes` | `/cadastros/clientes` |
  | Contrato | `/clientes/:id` | `/cadastros/clientes/:id` |
  | Linhas | `/linhas` | `/cadastros/linhas` |
  | Linha | `/linhas/:id` | `/cadastros/linhas/:id` |
  | Usuários | `/usuarios` | `/cadastros/usuarios` |

  Manutenção (`/manutencao`), Configurações e as demais não mudam. _(fonte: pedido da Isabela)_
- **RN-5** **Redirecionamento sem perder nada:** o endereço antigo leva ao novo **com os mesmos parâmetros** (`?aba=`, `?situacao=`, `?busca=` e qualquer outro) e o mesmo trecho final (ids e `os/:os`), trocando o endereço no navegador, sem criar uma entrada a mais no "Voltar". Endereço antigo de um registro que não existe leva ao novo e mostra o "não encontrado" da tela, como hoje. Os títulos das abas do navegador continuam os de hoje. _(fonte: pedido da Isabela; mesmo jeito do redirecionamento de `/financeiro/contas`, 030b)_
- **RN-6** **Links internos nas rotas novas:** todo link, botão e navegação do sistema passa a apontar para as rotas novas, inclusive:
  - as rotas que o servidor manda prontas: os itens de documento do ônibus e do motorista em "Precisa de você" do Início (`FrotaNoInicio`, `MotoristasNoInicio`) e o link da lista de ônibus já filtrada;
  - "Ver veículo"/"Ver motorista" e "Ver plano" em Alertas; o painel do ônibus no Mapa; os links da OS, da ocorrência, do aviso, da viagem, do contrato, da linha e dos passageiros;
  - "Voltar" e a migalha das fichas.

  Nenhum texto visível diz "Cadastros": as migalhas ficam "Ônibus › 1009", "Motoristas › Rogério Campos", "Clientes e linhas › …", e o subtítulo das listas perde o "Cadastros · " ("Ônibus" sobre "Sua frota", "Motoristas", "Clientes e linhas"). _(fonte: pedido da Isabela; design, migalha "Ônibus › 1009")_

**Ficha do ônibus: abas**
- **RN-7** **Abas, nesta ordem:** Resumo · Documentos · **Problemas e consertos** · Viagens · **Custos**, na cápsula de abas de hoje (037b RN-3). A aba Viagens continua fora para a manutenção (018a RN-6). Endereços: `?aba=documentos`, `?aba=problemas`, `?aba=viagens`, `?aba=custos`; sem parâmetro, Resumo. **`?aba=manutencao` e `?aba=problemas` abrem "Problemas e consertos"**, e o `manutencao` é trocado por `problemas` no endereço, sem entrada a mais no "Voltar". Parâmetro desconhecido abre o Resumo. _(fonte: design, `ABAS`; pedido da Isabela)_
- **RN-8** **Selos:** Documentos como hoje (011a RN-13). "Problemas e consertos": a quantidade de itens em "Agora" (RN-11) **mais** as preventivas vencidas ou próximas (024), laranja, sem selo com zero (soma do selo de Manutenção e do de Problemas de hoje, sem contar duas vezes o problema e a OS ligada a ele). Viagens e Custos sem selo. _(fonte: design, selo "1" do 1009; 037b RN-3; 037c RN-3)_
- **RN-9** **O resto da ficha não muda nesta demanda:** topo, Resumo, Documentos e Viagens continuam como na 037b e na 037c (o design avisa que o redesenho dessas abas e do cabeçalho vem depois), com duas exceções:
  - a migalha passa a "Ônibus › 1009" (RN-6);
  - **"Abrir conserto"** sai da antiga aba Manutenção e vai para a linha das ações do topo, entre "Editar" e "Avisar um problema", com o vermelho da marca e o ícone "+", para os perfis que abrem OS (024c RN-11: administrador, diretor e manutenção) e com o ônibus ativo. Abre o painel "Nova OS" da 024c com o ônibus já escolhido, como hoje.

  _(fonte: design, cabeçalho com "Abrir conserto"; 037c RN-5)_

**Aba "Problemas e consertos"** (cartão branco, título "Problemas e consertos", 18 px, 600)
- **RN-10** **Linha do título:** à direita, em cinza 13 px, o resumo "1 conserto aberto · 1 preventiva vencida": "N conserto(s) aberto(s)" conta as OS não concluídas nem canceladas; "N preventiva(s) vencida(s)" conta os itens vencidos do plano; parte com zero não aparece; os dois zerados: "Nada em aberto". Logo abaixo do título fica **a área do aviso de repetição**, vazia nesta demanda (nada aparece, nem espaço em branco); o conteúdo é da 043. _(fonte: design; plural e "Nada em aberto": [HIPÓTESE])_
- **RN-11** **"Agora"** (subtítulo 15 px, 600): o que está aberto, nesta ordem:
  1. **cada problema que não está resolvido** (as ocorrências e os avisos da 037c com situação "em aberto" ou "em andamento"), do mais recente para o mais antigo;
  2. **cada OS não concluída nem cancelada que não está ligada a um problema da lista 1**, da abertura mais recente para a mais antiga.

  **Item de problema** (grade `40px 1fr auto`): ícone de alerta em quadrado vermelho-claro de 40 px; o título (15 px, 600: o tipo da ocorrência, "Quebra", ou a categoria do aviso, "Pneu furado") e, ao lado, em cinza 13 px, "06/10 · 05:28 · OC-0405 · gravidade alta" (no aviso: "06/10 · 06:42 · aviso"); à direita, a pílula da situação; abaixo, a descrição da ocorrência ou a observação do aviso. Embaixo, uma faixa cinza (`#f7f8fa`, cantos de 12 px):
  - **com OS ligada:** "**Conserto:** OS-0241, em diagnóstico com Edson Pires · previsão 07/10, 12:00" ("previsão a definir" sem previsão; sem responsável, sem o "com …"; OS concluída: "OS-0235, concluída em 04/10") e, à direita, os botões "Ver ocorrência" (ou "Ver aviso"; contorno branco) e "Ver OS-0241" (vermelho da marca);
  - **sem OS ligada:** "**Conserto:** nenhum aberto" e só o botão "Ver ocorrência" (ou "Ver aviso").

  **Item de OS sem problema:** ícone de chave em quadrado cinza; título "Corretiva · OS-0236" (ou "Preventiva · …"), ao lado "aberta 02/10 10:20 · previsão 09/10, 18:00 · Terceirizada — Oficina Diesel Forte (fictícia) · Edson Pires"; à direita a pílula do status da OS ("Aberta", "Em diagnóstico", "Aguardando peça", "Em execução") e, se a OS impede rodar, a pílula "impede de rodar"; abaixo, a descrição da OS; à direita, embaixo, "Ver OS-0236" (vermelho).

  Pílulas de situação do problema: "Em aberto" e "Em tratamento" em laranja (`#fff5ea` / `#a3470a`); "Resolvido" em verde (`#eaf6ee` / `#1f6b3a`). Vazio: "Nenhum problema ou conserto em aberto.". _(fonte: design, seção "Agora"; a OS ligada: `ocorrencia.os_id` e `pendencia.os_id`; rótulos "Em aberto" e o item de OS sem problema: [HIPÓTESE])_
- **RN-12** **Qual OS está ligada ao problema:** a da ocorrência; sem ela, a do aviso ligado à ocorrência; no aviso sem ocorrência, a do aviso. A rota dos problemas (037c RN-20) passa a devolver, em cada item, o id da OS ligada (ou nulo) e a gravidade da ocorrência. Os dados da OS (número, status, responsável, previsão, conclusão e custos) vêm da rota da manutenção do ônibus (024), que a aba já usa. _(fonte: V23 e 016c; único ajuste de servidor desta demanda, junto com a RN-6)_
- **RN-13** **"Preventivas"** (subtítulo 15 px, 600): uma linha por item do plano (grade `minmax(0,1.4fr) minmax(120px,1fr) 180px 140px`):
  - o nome (600) e, abaixo, "a cada 15.000 km" ou "a cada 180 dias" (037c RN-5);
  - a barra de 8 px (fundo `#eef0f2`): vermelho da marca vencida, `#e0702a` próxima, grafite em dia (cheia na vencida);
  - o **selo do prazo**, no padrão do revamp: vencida "Venceu há 300 km" / "Venceu há 12 dias" / "Venceu ontem" (`#fef3f4` / `#b3261a`); próxima "Vence em 420 km" / "Vence em 9 dias" / "Vence amanhã" / "Vence hoje" (`#fff5ea` / `#a3470a`); em dia "Vence em 6.800 km" (cinza `#f0f1f3` / `#4b4a48`). Abaixo do selo, "por quilometragem" ou "em dd/mm/aaaa"; sem dados, "—";
  - à direita, para quem abre OS (024c RN-11): "**Gerar OS**" (vermelho na vencida, contorno branco na próxima, como no design) ou, se o item já tem OS aberta, o link "OS-0240" (024c RN-4); em dia, "—". Para os outros perfis, nada.

  Vazio: "Nenhum item no plano preventivo.". _(fonte: design; padrão de prazos do revamp; vencida/próxima/em dia: 024 e ADR-032. O design tem um terceiro tom, amarelo, que o sistema não tem: em dia fica cinza)_
- **RN-14** **"Histórico dos últimos 90 dias"** (subtítulo 15 px, 600; à direita "N consertos · R$ 4.870,00", a soma das OS concluídas na janela, com centavos; sem nenhuma, a parte da direita não aparece). Uma linha por:
  - **problema resolvido** dos últimos 90 dias (037c RN-1): ícone de alerta em cinza; título como na RN-11; ao lado "19/09 · OC-0371 → OS-0222" (sem OS: "19/09 · OC-0371"; aviso: "19/09 · aviso"); a descrição; e, com OS ligada, a linha "**Conserto:** Troca do alternador · concluído em 19/09 · R$ 2.350,00" (OS ainda aberta: "**Conserto:** OS-0222, em execução"; sem custo informado: "sem custo informado"); pílula "Resolvido";
  - **OS concluída** dos últimos 90 dias (pela conclusão) **que não está ligada a um problema da aba**: ícone de chave em cinza; título "Preventiva · OS-0207" ou "Corretiva · OS-0233"; ao lado a data da conclusão; a descrição da OS e " · R$ 4.750,00" (ou " · sem custo informado"); pílula "Feito" (verde).

  Do mais recente para o mais antigo (problema pela data dele, OS pela conclusão). Canceladas (OS e avisos) não entram. Custo = peças + mão de obra, como no detalhe da OS (024c CA-10). Cada linha abre a ocorrência, o aviso ou a OS. Vazio: "Nada nos últimos 90 dias.". _(fonte: design; 90 dias e "canceladas não entram": 037c; textos do conserto: [HIPÓTESE], o design usa uma frase livre que o sistema não guarda)_
- **RN-15** **Abrir a OS:** "Ver OS-…", "Gerar OS", os links do plano e as linhas de OS abrem o painel da OS sobre a ficha (`/onibus/:id/os/:os`), como a 037c, e ao fechar voltam para `?aba=problemas`. "Ver ocorrência" abre `/ocorrencias/<id>`; "Ver aviso" abre `/pendencias/<id>`. _(fonte: 037c, Notas do dev)_
- **RN-16** **Estados:** a aba usa duas rotas (problemas e manutenção do ônibus). Carregando: linhas-esqueleto em cada seção. Se uma falha, a seção que depende dela mostra "Não foi possível carregar. Verifique sua conexão e tente de novo." com "Tentar de novo", e o resto da aba e da ficha continua (os problemas sem a manutenção aparecem sem a faixa do conserto). _(fonte: 037c RN-3, mesmo padrão)_

**Aba Custos**
- **RN-17** **Só a oficina.** Título "Custos de setembro/2026" (o **mês anterior** ao de hoje, fechado) e, à direita, em cinza, "Só oficina" e, se há OS aberta, " · fora o conserto aberto (OS-0241)". Dois quadros, no desenho dos quadros do design:
  - **"Oficina no mês":** a soma das OS concluídas no mês anterior (pela conclusão), com centavos; abaixo, "N consertos concluídos em setembro" ou "nenhum conserto concluído em setembro";
  - **"Oficina no ano":** a soma das OS concluídas de 1º de janeiro até o fim do mês anterior; abaixo, "janeiro a setembro" (em janeiro, o ano anterior inteiro: "janeiro a dezembro de 2025").

  Abaixo, a nota em cinza com o ícone "i": "Diesel e custo por km entram quando o sistema registrar o abastecimento.". Os números saem da rota da manutenção do ônibus (024), sem rota nova. Estados como a RN-16. _(fonte: design, aba Custos; resposta da P-1 da 037b: custos por ônibus começam só pela oficina; "Diesel no mês", "Acumulado do ano" com diesel e "Custo por km" ficam fora, ver "Fora do escopo")_

**Perfis e visual**
- **RN-18** A ficha e as abas "Problemas e consertos" e Custos aparecem para toda a gestão (administrador, diretor, administrativo, tráfego e manutenção), cada fonte com a sua regra: o que a manutenção vê das ocorrências (023 RN-4) e dos avisos (016b RN-15); o custo para quem vê a ficha, como na antiga aba Manutenção (037c RN-7). "Abrir conserto" e "Gerar OS" só para quem abre OS (024c RN-11). `motorista` e `cliente`: 403 nas rotas e "Acesso não autorizado" na tela, como hoje.
- **RN-19** O design manda (ADR-011): Poppins, vermelho da marca #E11D2E (hover #C8152A), botões com cantos de 10 px, 40 px de altura nas linhas, a ação que resolve em vermelho e a que navega com contorno branco (padrão do revamp). Abaixo de 768 px, as linhas viram blocos e os botões descem para baixo do texto [HIPÓTESE; o design não tem celular].

**Decisão de arquitetura (emenda à ADR-009, para o dev gravar em `docs/decisoes.md`)**
- **RN-20** Texto proposto, a acrescentar no fim da ADR-009:

  > - **Revisto em 15/10/2026 (demanda 042):** o grupo "Cadastros" sai do menu. Ônibus, Manutenção, Motoristas e Clientes e linhas ficam no primeiro nível, com endereços próprios (`/onibus`, `/motoristas`, `/clientes`, `/linhas`), e Usuários vai para depois do separador, com Relatórios e Configurações, só para os administradores (`/usuarios`). Os endereços `/cadastros/...` continuam valendo como redirecionamento, com os mesmos parâmetros.
  > - **A ficha viva mora no item do recurso, não em "Cadastros":** a ficha do ônibus (e, depois, a do motorista e a do contrato) é a fonte de tudo o que acontece com ele. As telas de módulo (Manutenção, Ocorrências, Alertas, Escala) são visões filtradas dessas fichas, de vários recursos ao mesmo tempo, e levam de volta à ficha. Problema e conserto do mesmo ônibus aparecem juntos na aba "Problemas e consertos".

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed local da IML. "O diretor" é `diretor.lessa@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`; "o Edson" é `edson.pires@exemplo.com.br` (manutenção).

**Menu**
- **CA-1** (ordem, diretor) Dado o diretor, Quando abre qualquer tela, Então o menu mostra, nesta ordem: Início, Operação, Viagens, Mapa, Alertas, Ônibus, Manutenção, Motoristas, Clientes e linhas, Financeiro, o separador e Relatórios. Não há "Cadastros", "Usuários" nem "Configurações".
- **CA-2** (perfis) Dado a admin, Então depois do separador vêm Relatórios, Usuários e Configurações. Dado o Edson, Então vê Início, Operação, Alertas, Ônibus e Manutenção, sem Motoristas, Clientes e linhas, Financeiro, Relatórios, Usuários e Configurações, e sem separador sobrando no fim. Dado `julio.ramos@exemplo.com.br` (tráfego) e `patricia.moura@exemplo.com.br` (administrativo), Então veem os quatro itens novos e Relatórios, sem Usuários e Configurações.
- **CA-3** (item atual) Dado o diretor em `/onibus/<id do 1009>?aba=problemas`, Então "Ônibus" está marcado. Em `/manutencao/os/<id da OS-0241>`, "Manutenção". Em `/linhas/<id>`, "Clientes e linhas". A 390 px, "Mais" lista Ônibus, Manutenção, Motoristas e Clientes e linhas soltos, sem o grupo.

**Endereços**
- **CA-4** (redirecionamentos) Dado o diretor, Quando abre cada endereço antigo, Então chega ao novo com tudo o que vinha depois, e o "Voltar" do navegador não volta para o antigo:
  - `/cadastros/onibus?situacao=parado` → `/onibus?situacao=parado`, com o filtro aplicado;
  - `/cadastros/onibus/<1011>?aba=documentos` → `/onibus/<1011>?aba=documentos`, na aba Documentos;
  - `/cadastros/onibus/<1009>/os/<OS-0241>?aba=manutencao` → painel da OS-0241 sobre a ficha, com a aba "Problemas e consertos" atrás e `?aba=problemas` no endereço;
  - `/cadastros/motoristas/<Rogério Campos>?aba=documentos`, `/cadastros/clientes/<contrato>`, `/cadastros/linhas/<linha 302>` → os novos, nas mesmas abas;
  - a admin em `/cadastros/usuarios` → `/usuarios`.

  Dado `/cadastros/onibus/<id inexistente>`, Então chega a `/onibus/<id>` com o "não encontrado" de hoje.
- **CA-5** (links internos) Dado o diretor, Então: o item "Licença de fretamento" do 1011 em "Precisa de você" do Início leva a `/onibus/<1011>?aba=documentos`; "Ver motorista" de Rogério Campos em Alertas leva a `/motoristas/<id>?aba=documentos`; "Ver plano" (para quem não abre OS) leva a `/onibus/<id>?aba=problemas`; o ônibus no painel do Mapa leva a `/onibus/<id>`. Nenhum `href` gerado pelo sistema começa por `/cadastros` (teste de componente das telas citadas na RN-6 e teste da API do Início).
- **CA-6** (textos) Dado a ficha do 1009, Então a migalha é "Ônibus › 1009", e "Ônibus" leva a `/onibus`. A ficha de Rogério Campos tem "Motoristas › Rogério Campos". A lista de ônibus tem "Ônibus" sobre "Sua frota"; nenhuma tela mostra a palavra "Cadastros".

**Abas da ficha**
- **CA-7** (abas e endereço) Dado o diretor na ficha do 1009, Então as abas são "Resumo", "Documentos", "Problemas e consertos" (selo laranja "1"), "Viagens" e "Custos", e "Abrir conserto" aparece na linha das ações do topo. `?aba=manutencao` abre "Problemas e consertos" e o endereço passa a `?aba=problemas`. Dado o Edson, Então não há "Viagens", e `?aba=viagens` abre o Resumo. Dado o tráfego e o administrativo, Então não há "Abrir conserto".

**"Problemas e consertos"**
- **CA-8** (1009) Dado o Edson na aba do 1009, Então:
  - o título tem, à direita, "1 conserto aberto";
  - "Agora" tem **um** item: "Quebra", "06/10 · 05:28 · OC-0405 · gravidade alta", a pílula "Em tratamento", a descrição da OC-0405 e a faixa "Conserto: OS-0241, em diagnóstico com Edson Pires · previsão 07/10, 12:00" com "Ver ocorrência" e "Ver OS-0241" (o aviso do 1009, ligado à OC-0405, não aparece de novo);
  - "Preventivas" lista os 5 itens do 1009, cada um com "a cada …", a barra e o selo cinza "Vence em …", e "—" na coluna da direita;
  - "Histórico dos últimos 90 dias" mostra "Nada nos últimos 90 dias.".

  Quando clica em "Ver OS-0241", Então o painel da OS abre sobre a ficha e, ao fechar, volta para `?aba=problemas`. "Ver ocorrência" abre a OC-0405.
- **CA-9** (histórico com custo) Dado a aba do 1006, Então "Agora" mostra "Nenhum problema ou conserto em aberto.", não há selo, o título diz "Nada em aberto", e o histórico tem "1 conserto · R$ 800,00" e a linha "Avaria", "03/10 · OC-0402 → OS-0235", a descrição da OC-0402, "Conserto: Troca do retrovisor direito · concluído em 04/10 · R$ 800,00" e "Resolvido". Dado o 1003, Então o histórico tem "Corretiva · OS-0233" com " · R$ 4.750,00" e "Feito" (OS sem problema ligado) e "Objeto esquecido", "05/10 · OC-0403", "Resolvido" (sem linha de conserto). Dado o 1012, Então a OS-0230 (cancelada) não aparece.
- **CA-10** (OS sem problema e preventiva) Dado a aba do 1008, Então "Agora" tem "Corretiva · OS-0236" com "Aguardando peça", a descrição e "Ver OS-0236", e o histórico tem "Corretiva · OS-0231" com " · R$ 1.550,00" e "Feito". Dado o 1005, Então "Agora" tem "Preventiva · OS-0240", a troca de óleo aparece com o selo laranja "Vence em 420 km", "por quilometragem" e o link "OS-0240" no lugar de "Gerar OS", e o selo da aba é "2". Dado o Edson no 1003, Então o alinhamento aparece com o selo vermelho "Venceu há 1.200 km", a barra cheia vermelha e "Gerar OS" em vermelho, que abre o painel "Nova OS" da 024c com o item; o título diz "1 preventiva vencida".
- **CA-11** (perfis nas ações) Dado o diretor e a admin, Então veem "Abrir conserto" e "Gerar OS"; dado o tráfego e o administrativo, Então veem a aba inteira, com os custos, mas sem "Abrir conserto" e "Gerar OS". Dado `renata.duarte@exemplo.com.br` (cliente), Então `/onibus/<id>` mostra "Acesso não autorizado" e as rotas da ficha respondem 403.
- **CA-12** (estados) Dado que a rota dos problemas falha e a da manutenção não, Então "Agora" e o histórico mostram o erro com "Tentar de novo", e "Preventivas" continua; dado o contrário, Então os problemas aparecem sem a faixa do conserto, e "Preventivas" mostra o erro. Em nenhum caso o Resumo cai. Enquanto carrega, cada seção mostra linhas-esqueleto. _(teste de componente)_

**Custos**
- **CA-13** (oficina) Dado uma OS corretiva do 1006 concluída em 15/09/2026 com R$ 500,00 de peças e R$ 100,00 de mão de obra, criada no teste, Quando o diretor abre a aba Custos do 1006, Então vê "Custos de setembro/2026", "Só oficina", "Oficina no mês" com "R$ 600,00" e "1 conserto concluído em setembro", "Oficina no ano" com "R$ 600,00" e "janeiro a setembro", e a nota do diesel. Dado o 1009, Então o subtítulo é "Só oficina · fora o conserto aberto (OS-0241)" e "Oficina no mês" mostra "R$ 0,00" e "nenhum conserto concluído em setembro". Com o relógio em 10/01/2027, Então o título é "Custos de dezembro/2026" e o ano diz "janeiro a dezembro de 2026".

**Isolamento e visual**
- **CA-14** (isolamento) Dado as empresas A e B criadas no teste, A com um ônibus com ocorrência ligada a uma OS concluída com custo, Quando um usuário de B abre `/onibus/<id de A>` ou `/cadastros/onibus/<id de A>`, Então vê "não encontrado", e a rota dos problemas e a da manutenção com o id de A respondem 404; a rota dos problemas de um ônibus de B nunca devolve OS de A.
- **CA-15** (comparação visual) Dado o diretor a 1440×900, Quando a captura da aba "Problemas e consertos" do 1009 e a do menu são postas ao lado de `Ficha-nova.dc.html`, Então seguem o design. **Diferenças aceitas:** topo, Resumo, Documentos e Viagens da 037b/037c (o cabeçalho novo do design vem com o redesenho dessas abas); "Abrir conserto" na linha das ações; sem o aviso de repetição (043); títulos dos problemas pelo tipo da ocorrência ("Quebra"), sem o "· pane elétrica"; o 1009 do seed sem preventiva vencida e sem histórico (a 043 traz as panes anteriores); selo cinza na preventiva em dia; Custos só com a oficina; Poppins, vermelho da marca e os números do seed.

**Não se aplica:** auditoria nova (só leitura e navegação; "Abrir conserto" e "Gerar OS" gravam o histórico da 024c, sem mudança); sem conexão do app do motorista (fase 2); placa (a aba usa o prefixo).

## Dados de teste
| Registro (seed local / `dados-ficticios.json`) | Usado em |
|---|---|
| 1009: OC-0405 (quebra, alta, em tratamento, 06/10 05:28) → OS-0241 (em diagnóstico, Edson Pires, previsão 07/10 12:00); aviso ligado à OC-0405; 5 itens do plano | CA-3, CA-4, CA-7, CA-8, CA-13, CA-15 |
| 1006: OC-0402 (avaria, resolvida, 03/10) → OS-0235 (concluída 04/10, R$ 680 + R$ 120) | CA-9, CA-13 |
| 1003: OC-0403 (objeto esquecido, resolvida); OS-0233 (concluída, R$ 4.600 + R$ 150, sem ocorrência); alinhamento vencido há 1.200 km | CA-9, CA-10 |
| 1008: OS-0236 (aguardando peça); OS-0231 (concluída, R$ 950 + R$ 600) | CA-10 |
| 1005: OS-0240 (preventiva aberta, ligada à troca de óleo, faltam 420 km) | CA-10 |
| 1012: OS-0230 cancelada | CA-9 |
| 1011: licença vencida (item do Início) | CA-4, CA-5 |
| Rogério Campos (motorista, documento vencido) | CA-4, CA-5, CA-6 |
| OS do 1006 de 15/09, empresas A e B, relógio em 10/01/2027: criados no teste | CA-13, CA-14 |

Usuários do seed: `diretor.lessa@`, `marcela.bastos@`, `edson.pires@`, `julio.ramos@`, `patricia.moura@`, `renata.duarte@exemplo.com.br`.

## Fora do escopo
- O conteúdo do aviso de repetição ("O sistema percebeu") na aba e no Início: **043**.
- O redesenho do cabeçalho da ficha (ícone, "Ônibus 1009" em 28 px, chip "Na oficina · OS-0241"), do Resumo, de Documentos e da aba Viagens ("Viagens de hoje" com o conflito e "Aplicar sugestão nas 3 viagens"): o design avisa que entram depois.
- Na aba Custos: "Diesel no mês", o diesel no acumulado do ano e "Custo por km" (o sistema não registra abastecimento, e o km do mês por ônibus exige uma leitura nova das viagens). Demanda futura de custos por ônibus.
- O subtipo do problema ("pane elétrica") e a frase livre do conserto ("trocado o alternador"): o sistema não guarda esses campos.
- Tirar a tela Manutenção (kanban) ou mudar o que ela mostra.
- Mudar a ficha do motorista, a do contrato e a da linha além da migalha e dos links.
- Mudar regras de OS, ocorrência, aviso ou documento.

## Perguntas em aberto
Nenhuma bloqueante. Decididas pela recomendação (autorização da Isabela para perguntas não bloqueantes):
- [x] **P-1** (bloqueante? não) A aba Custos entra agora só com a oficina ou espera o diesel? — quem responde: Isabela. **Decidido:** entra só com a oficina (RN-17), como a P-1 da 037b já havia indicado; o diesel e o custo por km ficam para quando houver abastecimento.
- [x] **P-2** (bloqueante? não) O cabeçalho novo da ficha entra nesta demanda? — quem responde: Isabela. **Decidido:** não; o design marca o redesenho do Resumo e de Documentos para depois, e o cabeçalho novo tira o "Avisar um problema" e o "⋯" (Desativar), que precisam de lugar antes. Aqui só a migalha e o "Abrir conserto" (RN-9).
- [x] **P-3** (bloqueante? não) A preventiva em dia aparece em amarelo, como o terceiro item do design? — quem responde: Isabela. **Decidido:** não; o sistema só tem vencida, próxima e em dia (024, ADR-032), e amarelo sugeriria atenção. Em dia fica cinza (RN-13).

## Notas do analista
- **Tamanho estimado:** cerca de 3 dias: menu, rotas, redirecionamentos e troca dos links (1 dia, muitos testes de componente e de ponta a ponta mudam de endereço); a aba "Problemas e consertos" com a junção (1,5 dia); Custos (0,5 dia). **Cortes, se apertar, nesta ordem:** (1) a aba Custos (RN-17, CA-13), que vira demanda própria; (2) "Abrir conserto" no topo (continua dentro da aba, ao lado do título).
- **Servidor:** o pedido era "só frontend se possível". Ficam duas mudanças pequenas e sem migração: o id da OS e a gravidade em cada item de `GET /api/onibus/{id}/problemas` (RN-12) e as duas rotas prontas do Início (`FrotaNoInicio.LISTA` e as rotas dos itens de documento, RN-6). As rotas antigas seguiriam funcionando pelo redirecionamento, mas o pedido é que nenhum link interno use `/cadastros`.
- **Testes que mudam de lado, de propósito:** `casca.spec.ts` e `barra-inferior.spec.ts` (grupo Cadastros); os specs que conferem `/cadastros/...` (cerca de 45 arquivos de componente) e os de ponta a ponta; 037b CA-1 (abas e migalha); 037c CA-1 a CA-6 (as abas Problemas e Manutenção viram uma); 024 CA-4 e 024c CA-2/CA-4/CA-12 ("Abrir conserto" muda de lugar); `InicioComOSeedTest` (rotas dos itens).
- **Conflito com outras sessões:** o revamp do Início (`ajuste/inicio-revamp-visual`) e o de Alertas mexem em links de ficha. Quem mergear depois troca os `/cadastros/...` que sobrarem.
- **Ligação:** 043 (aviso de repetição na área reservada da RN-10 e cartão no Início), 044 (Alertas, "Abrir ficha" do motorista na rota nova), 024c (Nova OS), 037b e 037c (ficha atual), 038 (casca).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Menu (frontend, `casca/menu.ts`, `icone-do-menu.ts`, `casca.ts/html`):** tira o grupo Cadastros; Ônibus, Manutenção, Motoristas e Clientes e linhas no primeiro nível com ícones novos (ônibus, chave, pessoas, prédio); Usuários depois de Relatórios. O item ganha `tambemEm` (Clientes e linhas marca `/clientes` e `/linhas`) e o "atual" passa a ser calculado pela URL (começo da rota), sem depender do `routerLinkActive`.
- **Rotas (`app.routes.ts`):** as telas passam a `/onibus`, `/onibus/:id`, `/onibus/:id/os/:os`, `/motoristas`, `/clientes`, `/linhas`, `/usuarios`. `/cadastros/**` vira um `redirectTo` em função (como `/financeiro/contas`), que monta o endereço novo com o mesmo resto e os mesmos parâmetros (o redirecionamento do roteador troca a URL sem entrada a mais no histórico).
- **Links:** troca de todos os `/cadastros/...` do frontend; no backend, `FrotaNoInicio.LISTA`, as rotas dos itens de documento (`FrotaNoInicio`, `MotoristasNoInicio`) e os javadocs. Migalhas e subtítulos sem "Cadastros".
- **Ficha do ônibus:** abas Resumo · Documentos · Problemas e consertos · Viagens · Custos; `?aba=manutencao` troca por `?aba=problemas` com `replaceUrl`. "Abrir conserto" no topo (024c RN-11). Componente novo `frota/aba-problemas-e-consertos` (Agora, Preventivas, Histórico 90 dias) com as duas rotas, cada seção com o seu estado; componente novo `frota/aba-custos-do-onibus`. Funções puras em `frota/problemas-e-consertos.ts` (junção problema × OS, resumo do título, selo do prazo, custos do mês e do ano), testadas à parte. A antiga `AbaManutencao` e a antiga aba Problemas saem (as funções reaproveitadas ficam).
- **Servidor (sem migração):** `GET /api/onibus/{id}/problemas` devolve `os` (id da OS ligada: a da ocorrência, senão a do aviso ligado; no aviso, a dele) e `gravidade`. `OcorrenciasDoOnibus` e `AvisosDoOnibus` passam a trazer o `os_id`.
- **Riscos:** muitos testes de componente e de ponta a ponta mudam de endereço; o selo da aba soma problemas e OS sem contar duas vezes (feito no frontend com as duas rotas).
- **ADR-009:** emenda da RN-20 em `docs/decisoes.md`.

## Notas do dev
Branch: `demanda/042-onibus-fora-de-cadastros-problemas-e-consertos`.

**Como testar à mão** (seed local, `diretor.lessa@`, `marcela.bastos@`, `edson.pires@`):
1. O menu não tem "Cadastros": Ônibus, Manutenção, Motoristas e Clientes e linhas no primeiro nível; a Marcela vê Usuários e Configurações depois de Relatórios; o Edson vê só Início, Operação, Alertas, Ônibus e Manutenção, sem separador.
2. Abra `/cadastros/onibus?situacao=parado`, `/cadastros/onibus/<id>?aba=documentos` e `/cadastros/onibus/<id do 1009>/os/<id da OS-0241>?aba=manutencao`: o endereço vira o novo, com os mesmos parâmetros (o último termina em `?aba=problemas`), e o "Voltar" não volta para o antigo.
3. Ficha do 1009, aba "Problemas e consertos": a quebra OC-0405 com a faixa "Conserto: OS-0241, em diagnóstico com Edson Pires · previsão …"; "Ver OS-0241" abre o painel sobre a ficha e, ao fechar, volta para `?aba=problemas`. Aba Custos: "Custos de setembro/2026", "Só oficina · fora o conserto aberto (OS-0241)".
4. 1006: histórico com "1 conserto · R$ 800,00"; 1005: selo "2" e a troca de óleo com o link "OS-0240"; 1003 com o Edson: o alinhamento vencido com "Gerar OS" em vermelho.

**Decisões:**
- O "atual" do menu passou a ser calculado pela URL (`itemAtual` em `casca/menu.ts`), com `tambemEm: ['/linhas']` em Clientes e linhas (RN-2); os subitens de Operação continuam com o `routerLinkActive`.
- `/cadastros/**` é uma rota só, com `redirectTo` em função que monta o endereço novo com o mesmo resto, os parâmetros e o fragmento (mesmo jeito da `/financeiro/contas`). Por ser redirecionamento do roteador, o endereço antigo não fica no histórico.
- A ficha carrega as duas rotas (problemas e manutenção do ônibus) junto com ela, para o selo de "Problemas e consertos" (RN-8), e passa o estado de cada uma para a aba; a aba Custos usa a mesma manutenção (sem rota nova). Quando uma OS do ônibus muda (`AcoesDaOs.mudou`), a ficha recarrega, como a antiga aba Manutenção fazia.
- Na migalha da linha, "Cadastros" virou "Clientes e linhas" ("Clientes e linhas › Linhas › 302"), seguindo a RN-6.
- Faixa do conserto: OS ligada cancelada conta como "nenhum aberto" (o histórico não mostra canceladas); com a manutenção fora do ar, o problema aparece só com "Ver ocorrência", sem a faixa (RN-16).
- No histórico, a linha de problema abre a ocorrência ou o aviso; a de OS abre a OS sobre a ficha.
- Várias OS abertas na aba Custos: "fora os consertos abertos (OS-0236, OS-0240)" [HIPÓTESE de plural; o design só tem o caso de uma].
- As antigas `AbaManutencao` (024/037c) e aba Problemas (037c) saíram; `textoDoACada` foi para `manutencao/manutencao.ts`. Os testes delas mudaram de lado para `ficha-do-onibus-042.spec.ts` (e2e: `onibus-042.spec.ts`), como a demanda previa.
- Os e2e `casca-038` e `entrar` esperavam "Configurações" para o tráfego, a manutenção e o administrativo, o que a 035 já tinha tirado; ficaram com os itens de cada perfil.

**Débitos:**
- CA-15 (comparação visual com o `Ficha-nova.dc.html` a 1440×900) não tem teste automatizado; as medidas do design (grade `40px 1fr auto`, faixa `#f7f8fa`, plano em `minmax(0,1.4fr) minmax(120px,1fr) 180px 140px`, pílulas e botões de 40 px com cantos de 10 px) estão no SCSS da aba.
- O selo da aba conta a partir das duas rotas; enquanto elas não voltam, a aba aparece sem selo.

**Testes por critério de aceite:**
| CA | Testes |
|---|---|
| CA-1 | `casca.spec.ts` "CA-1/RN-1 (042 CA-1)" e "042 CA-1/RN-1"; e2e `onibus-042.spec.ts` "042 CA-1, CA-3 e CA-5"; e2e `usuarios.spec.ts` "008 CA-1 e CA-2 (042 CA-1)" |
| CA-2 | `casca.spec.ts` "013a CA-2/RN-11 (042 CA-2)", "008 CA-1 (042 CA-2)" e "CA-6: os itens do tráfego e da manutenção"; e2e `casca-038.spec.ts` "038 CA-6 (042 CA-2)" e `usuarios.spec.ts` "008 CA-1 e CA-3 (042 CA-2)" |
| CA-3 | `casca.spec.ts` "CA-3 (042 CA-3)" e "042 CA-3/RN-2"; `barra-inferior.spec.ts` (os quatro soltos em "Mais"); e2e `onibus-042.spec.ts` e `casca-038.spec.ts` |
| CA-4 | `enderecos-042.spec.ts` (cada endereço antigo, inclusive o id inexistente); e2e `onibus-042.spec.ts` "042 CA-4 e CA-6" (com o "Voltar") |
| CA-5 | `InicioComOSeedTest.d042_ca5_…`; `alertas.spec.ts` "CA-1 (042 CA-5)" e "CA-3 (017a) … (042 CA-5)"; `mapa.spec.ts` (painel do ônibus); `inicio.spec.ts`; e2e `onibus-042.spec.ts`, `inicio.spec.ts` e `alertas.spec.ts` |
| CA-6 | `ficha-do-onibus.spec.ts` "CA-5", `ficha-do-onibus-037b.spec.ts` "CA-1 (042 CA-6 e CA-7)", `ficha-do-motorista.spec.ts`, `lista-de-onibus.spec.ts`, `lista-de-motoristas.spec.ts`, `lista-de-usuarios.spec.ts`; e2e `onibus-042.spec.ts` |
| CA-7 | `ficha-do-onibus-042.spec.ts` "abas e endereço" (5 testes); `ficha-do-onibus-037b.spec.ts`; e2e `onibus-042.spec.ts` e `onibus-037b.spec.ts` |
| CA-8 | `ficha-do-onibus-042.spec.ts` "CA-8"; `manutencao.spec.ts` "042 CA-8/RN-15" e "CA-4 (042 CA-8)"; `ProblemasDoOnibusComOSeedTest.d042_rn12_ca8_ca9_…`; e2e `onibus-042.spec.ts` e `manutencao.spec.ts` |
| CA-9 | `ficha-do-onibus-042.spec.ts` "CA-9" (dois testes); `ProblemasDoOnibusComOSeedTest.d042_rn12_…`; e2e `onibus-042.spec.ts` |
| CA-10 | `ficha-do-onibus-042.spec.ts` "CA-10" (três testes) |
| CA-11 | `ficha-do-onibus-042.spec.ts` "CA-11" e "CA-7: o Edson…"; `ProblemasDoOnibusComOSeedTest.ca11_…` (403); e2e `onibus-042.spec.ts` |
| CA-12 | `ficha-do-onibus-042.spec.ts` "CA-12" (três testes) e "RN-17" |
| CA-13 | `ficha-do-onibus-042.spec.ts` "CA-13" (três testes); e2e `onibus-042.spec.ts` |
| CA-14 | `ProblemasDoOnibusIsolamentoTest.ca12_d042_ca14_…` (A com a ocorrência ligada à OS concluída com custo; B recebe 404 nas duas rotas e a rota dos problemas de B não traz nada de A); o "não encontrado" da ficha vem do 404 da rota do ônibus, como hoje |
| CA-15 | sem teste automatizado (ver débitos) |

<!-- ===== Seções do QA ===== -->

## Resultado do QA
