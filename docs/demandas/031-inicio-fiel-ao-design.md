---
id: 031
titulo: Deixar o Início igual ao design atual (Home v2), com a foto, os 4 cartões, "Agora na operação", as notificações e os atalhos
status: em_revisao
prioridade: MVP
depende_de: [019a, 016b, 018a, 015a, 016a, 024]
telas: ["docs/design/atual/Home v2.dc.html (Início; substitui o Painel v2.dc.html, que é a versão antiga)", "docs/design/atual/LEIA-ME.md"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 031 — Deixar o Início igual ao design atual (Home v2)

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O Início de hoje (019a, com o polimento registrado no ADR-027) segue o `Painel v2.dc.html`, que é o design antigo. O design atual do Início é o `docs/design/atual/Home v2.dc.html` (LEIA-ME da pasta: "Início → Home v2; o Painel v2 é a versão antiga"). Pela ADR-011, o design manda em layout, estrutura, textos e comportamento. Esta demanda leva a tela ao Home v2 **sem quebrar** as regras que já existem: quem vê o quê (perfis), o isolamento, as fontes dos números e as ações dos itens de "Precisa de você agora".

**Divisão.** A tela inteira não cabe em ~3 dias. Ficou assim:
- **031 (esta):** a estrutura do Home v2 com tudo o que já tem dado: a foto com a saudação, os 4 cartões, "Agora na operação", as notificações e os atalhos rápidos. "Diário de hoje" entra no lugar do design, mas mostra "Em breve";
- **031b** (`031b-inicio-diario-de-hoje.md`): a lista "Diário de hoje", que precisa de uma fonte nova em vários módulos (ocorrências, OS, viagens com atraso, avisos e trocas do dia).

### O que muda em relação ao Início de hoje

| Hoje (019a + polimento) | Home v2 | Nesta demanda |
|---|---|---|
| Título "Bom dia, Sr. Lessa" e "Terça-feira, 06/10/2026 · atualizado às 06:40 · atualiza sozinho" | Foto do ônibus com a saudação "Bom dia, Ronaldo Lessa.", "Terça-feira, 06 de outubro · 06:40" e a linha-resumo | Muda (RN-2 a RN-4). A tela continua se atualizando sozinha a cada minuto, mas o texto "atualiza sozinho" sai |
| Faixa "Precisa de você agora" com os itens, o rótulo e a ação | Cartão "Precisa de atenção" (quantos e quais) e a caixa "Notificações" | Os mesmos itens, na mesma ordem, viram as linhas de "Notificações". Cada linha continua levando à ação de hoje (RN-6, RN-10) |
| Cartão "Viagens de hoje" com o total, os chips por status e a linha do tempo | Cartão "Viagens de hoje": "10 de 53 feitas" e "4 em andamento · 2 chegaram atrasadas" | Muda (RN-7). A linha do tempo e os chips saem do Início. Continuam na tela Viagens, aba Hoje |
| Cartão "Em viagem agora" com o mini mapa e a lista de veículos | Só o número "4 em viagem" em "Agora na operação" | O mini mapa e a lista saem do Início. O mapa continua no item **Mapa** do menu (`/mapa`, 025) |
| Cartões "Frota" e "Motoristas", cada número com link para a lista filtrada | Cartão "Frota" ("15 de 18 prontos", "3 parados: …"), que leva à Escala. Sem cartão de motoristas | Muda (RN-8). Os números de motoristas (31 / 30 podem / 1 não pode) saem do Início. Quem não pode dirigir continua nas notificações. As listas filtradas por `?situacao=` continuam funcionando pela URL e pelos filtros das listas |
| Cartão "Alertas e ocorrências" com vencidos, críticos, atenção, os 3 mais urgentes, "ocorrências abertas" e "avisos · Em breve" | Cartão "Vencimentos": "4 vencidos" e "2 vencem em até 15 dias" | Muda (RN-9). Os 3 mais urgentes, "atenção", "ocorrências abertas" e "avisos" saem do Início. Continuam em **Alertas** (`/alertas`) e em **Ocorrências** (`/ocorrencias`). As ocorrências de hoje voltam ao Início no "Diário de hoje" (031b) |
| Cartão "Setembro" (valor medido, pontualidade, faixa das medições) | Não existe | Sai do Início. O valor medido e as medições ficam no **Financeiro** (tela "Como está o dinheiro", `Financeiro.dc.html`, hoje `/financeiro/medicoes`). A pontualidade do mês fica em **Relatórios** (029) |
| Cartão "Próximos 30 dias" (a receber, em atraso, a pagar, saldo) | Não existe | Sai do Início. Fica no **Financeiro** ("Caixa projetado · próximos 30 dias", `Financeiro.dc.html`; hoje `/financeiro/contas`) |
| — | "Agora na operação" (4 quadros) | Novo (RN-11) |
| — | "Diário de hoje" | O lugar entra com "Em breve" (RN-12). A lista é da 031b |
| — | "Atalhos rápidos" | Novo (RN-13) |

## Objetivo
Quem abre o Início vê a tela do Home v2: a foto com a saudação e um resumo de uma linha, os 4 cartões com os números verdadeiros, "Agora na operação", as notificações que levam à ação e os atalhos. Nenhum número é inventado, e cada perfil vê só o que já via.

## Histórias
- Como diretor, às 06:40, quero bater o olho e ler "5 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos", para saber se o dia está sob controle.
- Como tráfego, quero ver quantos estão em viagem, quantas atrasaram, quantos ônibus estão parados e quantos motoristas de reserva tenho livres, para decidir uma troca.
- Como diretor, quero clicar numa notificação e cair direto onde resolvo, como já acontece hoje.
- Como manutenção, quero ver a frota e as notificações dos ônibus sem ver nada de motorista, como hoje.

## Regras de negócio

**Estrutura e aparência**
- **RN-1** **Layout do Home v2**, na ordem do design (1440 px): (1) a foto do topo, na largura toda; (2) a coluna central, com os 4 cartões em grade (`auto-fit`, mínimo 220 px), seguidos do quadro branco com "Agora na operação" e "Diário de hoje"; (3) a coluna da direita (320 a 380 px), com "Notificações" e "Atalhos rápidos". Medidas, cantos, sombras, cores de fundo dos ícones, tamanhos de fonte e espaçamentos vêm do `Home v2.dc.html`. Exceções fixas (ADR-011): fonte **Poppins**; os vermelhos do design (`#e23a2b`, `#c6281a`, `#b3261a`) viram o vermelho da marca **#E11D2E** (hover **#C8152A**), e os fundos rosados (`#fdecea`) ficam como estão; o nome é Movia; o "Reiniciar demo" e os "dados de exemplo" do protótipo não entram. O menu lateral e o topo (busca, "Avisar um problema", sino, avatar) são da casca e não mudam nesta demanda. _(fonte: design Home v2; ADR-011; LEIA-ME)_

**Topo (foto e saudação)**
- **RN-2** **Foto:** a imagem do ônibus do design (`assets/onibus-lessa.png`, exportada do editor de design para os arquivos do frontend), espelhada e enquadrada como no design (`object-position: 28% 62%`, `scaleX(-1)`), com o degradê branco da esquerda para a direita. O texto alternativo é "Ônibus na estrada ao amanhecer", sem o nome de uma empresa. Se a imagem não carregar, fica o fundo `#dfe3e8` do design, com o texto legível. A mesma imagem vale para todas as empresas [HIPÓTESE, P-1]. _(fonte: design Home v2; ADR-012)_
- **RN-3** **Saudação e data:** "Bom dia, Sr. Lessa." (com ponto final; o nome é o do usuário da sessão; sem nome, só "Bom dia."). As faixas de horário são as de hoje: "Bom dia" das 04:00 às 11:59, "Boa tarde" até 17:59 e "Boa noite" até 03:59. Acima, a data e a hora da resposta, em `America/Sao_Paulo`: "Terça-feira, 06 de outubro · 06:40" (dia da semana com inicial maiúscula, dia com dois dígitos, mês por extenso em minúsculas, sem o ano). A hora muda a cada atualização automática. _(fonte: design Home v2; saudação: `inicio-api.ts`, 019a)_
- **RN-4** **Linha-resumo:** "{pontos} · {viagens} viagens hoje · {prontos} de {total} ônibus prontos", em que:
  - {pontos} é um link em vermelho e sublinhado que rola a tela até o cartão "Precisa de atenção" (âncora `#atencao`): "Nada precisa de atenção", "1 ponto precisa de atenção" ou "N pontos precisam de atenção". N é o número do cartão (RN-5);
  - {viagens} é o total de viagens de hoje (o mesmo número do cartão Viagens de hoje, RN-7). Com 1 viagem, "1 viagem hoje";
  - {prontos} e {total} são os do cartão Frota (RN-8). "ônibus" vale também para micro e van, como nos outros textos do Início.

  _(fonte: design Home v2, `attnLabel`, `vTotal`, `prontos`)_

**Os 4 cartões** (cada um é um link inteiro, com a seta "→" ao lado do título e a sombra maior no hover, como no design)
- **RN-5** **Precisa de atenção** (ícone de alerta, fundo rosado, `id="atencao"`):
  - número em vermelho = quantos itens de "Precisa de você agora" o perfil recebe, **depois** de juntar os itens do mesmo assunto (ADR-027, polimento). É a mesma lista que vira as notificações (RN-10);
  - descrição = o **resumo** de cada item (RN-6), na ordem dos itens, separados por " · ". Sem itens, o número é "0" e a descrição é "Nada precisa de atenção";
  - leva à **Escala do dia** (`/escala`), como no design. Para a manutenção, que não abre a Escala (015a, RN-8), leva às notificações da própria página (`#notificacoes`).

  _(fonte: design Home v2, `attn`, `attnDesc`, `href="Escala.dc.html"`; 015a RN-8)_
- **RN-6** **Resumo do item (backend):** cada item de "Precisa de você agora" ganha um campo novo, `resumo`: uma frase curta em minúsculas, sem ponto final, escrita pelo módulo que contribui com o item. Os textos, ordem e ações dos itens não mudam. No item juntado, vale o resumo do primeiro, como já acontece com o rótulo. Textos:

  | Módulo | Item | Resumo |
  |---|---|---|
  | frota | ônibus parado por documento | "1011 parado por documento" |
  | motoristas | motorista que não pode dirigir | "Rogério Campos não pode dirigir" |
  | escala | veículo indisponível escalado | "1009 escalado e na oficina" (pela causa do conflito: "parado por documento", "na oficina" ou "sem rodar" para o problema avisado da 016b) |
  | escala | motorista indisponível escalado | "Thiago Santos escalado e faltou" (aviso da 016b) ou "… escalado e não pode dirigir" (documento) |
  | escala | sobreposição de horário | "viagem extra em conflito" quando uma das viagens é extra; senão, "viagens em conflito de horário" |
  | ocorrências | quebra ou acidente não resolvido | "1009 quebrou" ou "acidente com o 1009" (sem veículo: "ônibus quebrou", "acidente sem ônibus informado") |
  | pendências | problema avisado (016b) | ônibus: "{prefixo} {frase da categoria}", ex.: "1014 com pneu furado"; motorista: "{nome} {frase}", ex.: "Thiago Santos faltou" |

  _(fonte: design Home v2, `attnDesc` com "1009 escalado e na oficina", "motorista com exame vencido", "viagem extra em conflito"; demais textos: [HIPÓTESE] no mesmo estilo)_
- **RN-7** **Viagens de hoje** (ícone de ônibus, fundo azul claro): número = viagens **concluídas** hoje; ao lado, menor e cinza, "de {total} feitas" ("de 1 feita" com total 1). Descrição: "{em andamento} em andamento · {atrasadas} chegaram atrasadas" ("1 chegou atrasada"; "0 chegaram atrasadas"). Os números são os da 018a (status gravados; "atrasadas" é a mesma contagem "acima da tolerância" de hoje). Leva a `/viagens?aba=hoje`; para a manutenção, o cartão não é link e não tem a seta (018a, RN-6). _(fonte: design Home v2, `vFeitas`, `vTotal`, `vSub`; 018a)_
- **RN-8** **Frota** (ícone de chave, fundo laranja claro):
  - número = ônibus **prontos**; ao lado, "de {total} prontos". Prontos = os "aptos" de hoje: ativos, sem documento obrigatório vencido, fora da oficina (OS da 024) e sem problema avisado que impede rodar (016b). Desativados ficam fora do total;
  - descrição: "{N} parados: " seguido de cada parado com o motivo entre parênteses, separados por vírgula: "3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)". Motivos: OS **corretiva** → "oficina"; OS **preventiva** → "revisão"; documento obrigatório vencido → "documento vencido"; problema avisado que impede rodar → "não roda". Cada ônibus aparece uma vez, com a prioridade de hoje (documento antes da oficina, 024 RN-3; oficina antes do aviso, 016b RN-13). Ordem: os da oficina (por prefixo), depois os de documento (por prefixo), depois os de aviso (por prefixo). Com 1, "1 parado: …"; sem nenhum, "Nenhum parado";
  - leva à **Escala do dia** (`/escala`), como no design. Para a manutenção, a `/cadastros/onibus`.

  _(fonte: design Home v2, `prontos`, `frotaDesc`, `href="Escala.dc.html"`; contagem: 019a RN-4, 024 RN-3, 016b RN-13; "documento vencido" no lugar de "licença vencida": o nome do tipo é configurável e não dá para concordar o gênero, mesma decisão da 011a; motivos por tipo de OS: [HIPÓTESE] a partir do design, "1015 (revisão)")_
- **RN-9** **Vencimentos** (ícone de calendário, fundo lilás): número = **vencidos** (mesma contagem do grupo "vencido" de Alertas, 016a, para o perfil); ao lado, "vencidos" ("vencido" com 1). Descrição: "{críticos} vencem em até {dias} dias" ("1 vence em até 15 dias"), em que {críticos} é o grupo "crítico" de Alertas e {dias} é o limite da faixa crítica dos documentos da empresa (hoje 15, `FaixasDeSeveridade`; com a 035, o valor configurado). Leva a `/alertas`, para todos os perfis da gestão. _(fonte: design Home v2, "4 vencidos", "5 vencem em até 15 dias"; 016a; 035)_

**Notificações**
- **RN-10** **Notificações** (coluna da direita, ícone de sino, `id="notificacoes"`): uma linha por item de "Precisa de você agora" que o perfil recebe, na **ordem de hoje** (severidade, depois `desde`, com os itens juntados; ADR-027). Cada linha tem:
  - a bolinha da cor da severidade: vermelha (**#E11D2E**) para bloqueante, laranja (`#e0702a`) para crítico, amarela (a mesma cor de "atenção" do app) para atenção;
  - em negrito, o resumo (RN-6) com a primeira letra maiúscula: "Viagem extra em conflito";
  - embaixo, em cinza, o texto do item como é hoje ("Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.").

  A linha inteira é um link para a rota de hoje do item ("Ver documentos", "Resolver na escala", "Ver na escala", "Ver ocorrência", "Ver o aviso"), e o texto da ação vai no `title` e no nome acessível do link ("Ver documentos: Ônibus 1011 está parado…"). A bolinha vermelha ao lado do título aparece quando há pelo menos uma notificação. Sem itens: "Nenhuma notificação." [HIPÓTESE no texto], sem a bolinha do título. _(fonte: design Home v2, seção Notificações; ordem, rotas e ações: 019a, 015a/015b, 016b RN-14, 023; cor amarela: 016b CA-13)_

**Agora na operação**
- **RN-11** Quatro quadros coloridos, nesta ordem, cada um com o ícone do design, o número grande e o rótulo (os quadros não são links, como no design):

  | Quadro | Fundo | Número | Rótulo (singular / plural) | Fonte |
  |---|---|---|---|---|
  | em viagem | azul `#eef3fc` | viagens com status "em andamento" agora | "em viagem" | viagens (018a): a mesma contagem do "em andamento" do cartão Viagens |
  | atrasadas | laranja `#fff5ea` | viagens de hoje acima da tolerância | "atrasada hoje" / "atrasadas hoje" | viagens (018a): o mesmo número de "chegaram atrasadas" |
  | parados | rosa `#fdecea` | ônibus parados | "ônibus parado" / "ônibus parados" | frota: o mesmo {N} da descrição do cartão Frota (RN-8) |
  | reserva | verde `#eaf6ef` | motoristas de reserva livres | "motorista de reserva livre" / "motoristas de reserva livres" | escala (015a RN-5): motoristas **ativos**, sem viagem programada ou em andamento hoje, sem ausência hoje e que podem dirigir (a lista "Livres" da Escala, sem os esmaecidos) |

  A manutenção não vê o quadro "reserva" (não vê motoristas, 013a RN-11), e a grade se reorganiza com 3 quadros. _(fonte: design Home v2, "4 em viagem", "2 atrasadas hoje", `parados`, `reservaLivres` com os folguistas Adriano Gomes e Anderson Rodrigues; 015a CA-4)_

**Diário de hoje**
- **RN-12** Abaixo de "Agora na operação", no mesmo quadro branco, o título "Diário de hoje" com o selo "Em breve", no estilo dos "Em breve" de hoje, e nenhuma linha, nenhum número e nenhum "Ver todas →". A lista é da 031b. _(fonte: design Home v2; regra "nada de dado inventado")_

**Atalhos rápidos**
- **RN-13** Abaixo das notificações, "Atalhos rápidos" (ícone de raio laranja), com as 4 linhas do design, cada uma com o ícone, o texto e "›":

  | Atalho | O que faz | Quem vê |
  |---|---|---|
  | Avisar um problema | abre o mesmo modal do botão do topo (016b), com as mesmas regras por perfil (a manutenção só ônibus) | administrador, diretor, administrativo, trafego, manutencao |
  | Trocar ônibus ou motorista | abre a Escala do dia (`/escala`) | quem troca na escala (015b): administrador, diretor, trafego |
  | Lançar abastecimento | não leva a lugar nenhum: a linha fica esmaecida (opacidade .5, cursor padrão, `aria-disabled="true"`, como o "Configurações" do menu no design), com o selo "Em breve" | administrador, diretor, administrativo, trafego, manutencao |
  | Mandar a escala no WhatsApp | igual a "Lançar abastecimento": esmaecido, com "Em breve" | administrador, diretor, administrativo, trafego |

  _(fonte: design Home v2, seção Atalhos rápidos; "Em breve": brief da coordenação; o abastecimento não existe no produto; a 015c manda só as **alterações** da escala, não a escala inteira, então o atalho não é ligado a ela [HIPÓTESE, P-2])_

**Contrato do Início (backend)**
- **RN-14** O `GET /api/inicio` continua sendo uma chamada só, montada pelo `inicio` com as contribuições dos módulos (ADR-027), e passa a trazer os lugares do Home v2: Precisa de atenção (os itens, agora com `resumo`), Viagens de hoje, Frota, Vencimentos, Agora na operação (4 blocos de um número: em viagem, atrasadas, parados e reserva) e Diário de hoje (`emBreve`). Saem da resposta: Motoristas (o bloco; os itens de motorista continuam), "Em viagem agora" com mini mapa e lista, os 3 mais urgentes, atenção, ocorrências abertas, avisos, Setembro e Próximos 30 dias. As regras de montagem continuam: lugar ou bloco que o perfil não vê **não vem**; bloco sem dono vem "em breve", sem número; cada bloco tem um dono só. O formato exato dos blocos e as chaves são decisão do dev, registrada como ampliação do ADR-027. O campo `empresa` e a conferência da sessão continuam iguais. _(fonte: ADR-027; brief)_
- **RN-15** **Perfis e isolamento:** nada muda em quem vê o quê. Cliente e motorista continuam com 403 (tela "Acesso não autorizado"). A manutenção continua sem nada de motorista (nem quadro, nem item, nem nome), sem a Escala e sem o link da lista de viagens. Os números são calculados na empresa da sessão (RLS). _(fonte: 019a RN-3; 013a RN-11; 015a RN-8; 018a RN-6; ADR-001)_
- **RN-16** **Estados:** carregando = esqueleto no desenho do Home v2 (o bloco da foto, 4 cartões, o quadro de "Agora na operação" e as duas caixas da direita); erro ou sem conexão = "Não foi possível carregar o Início. Verifique sua conexão e tente de novo." com "Tentar de novo" (como hoje); 403 = "Acesso não autorizado" (como hoje). A atualização automática a cada minuto, sem esqueleto e só com a aba visível, continua (ADR-027). _(fonte: 019a CA-8; ADR-027, polimento)_
- **RN-17** **Formatos pt-BR:** data e hora em `America/Sao_Paulo`, 24 h; números inteiros com separador de milhar (`1.384`); prefixo do ônibus sem a placa. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed da IML sem alterações (sem pendências), como na 019a, 018a e 016b.

**Diretor, caminho principal**
- **CA-1** (topo) Dado `diretor.lessa@exemplo.com.br`, Quando abre o Início, Então vê a foto com "Terça-feira, 06 de outubro · 06:40", "Bom dia, Sr. Lessa." e "5 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos". Quando clica em "5 pontos precisam de atenção", Então a tela rola até o cartão "Precisa de atenção". Às 14:00, a saudação é "Boa tarde, Sr. Lessa."; às 03:59, "Boa noite, Sr. Lessa.".
- **CA-2** (4 cartões) Dado o mesmo diretor, Então os cartões aparecem nesta ordem, com:
  - **Precisa de atenção:** "5" em vermelho e "1011 parado por documento · Rogério Campos não pode dirigir · 1009 escalado e na oficina · viagem extra em conflito · 1009 quebrou"; leva a `/escala`;
  - **Viagens de hoje:** "10 de 53 feitas" e "4 em andamento · 2 chegaram atrasadas"; leva a `/viagens?aba=hoje`;
  - **Frota:** "15 de 18 prontos" e "3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)"; leva a `/escala`;
  - **Vencimentos:** "4 vencidos" e "2 vencem em até 15 dias"; leva a `/alertas`.
- **CA-3** (Agora na operação) Dado o mesmo diretor, Então "Agora na operação" mostra, nesta ordem, "4 em viagem", "2 atrasadas hoje", "3 ônibus parados" e "2 motoristas de reserva livres", e nenhum quadro é link.
- **CA-4** (notificações) Dado o mesmo diretor, Então "Notificações" tem a bolinha vermelha no título e 5 linhas, nesta ordem:
  1. vermelha, "1011 parado por documento" / "Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.", que leva à aba Documentos da ficha do 1011;
  2. vermelha, "Rogério Campos não pode dirigir" / "Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026. Está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).", que leva a `/escala`;
  3. vermelha, "1009 escalado e na oficina" / "Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).", que leva a `/escala`;
  4. vermelha, "Viagem extra em conflito" / "Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).", que leva a `/escala`;
  5. laranja, "1009 quebrou" / "Ônibus 1009 quebrou na linha 302 às 05:28.", que leva à ocorrência OC-0405.

  O nome acessível da primeira linha começa com "Ver documentos:".
- **CA-5** (Diário em breve) Dado o mesmo diretor, Então "Diário de hoje" aparece abaixo de "Agora na operação" com o selo "Em breve", sem nenhuma linha e sem "Ver todas →", e a resposta da API traz esse lugar com `emBreve: true` e sem número.
- **CA-6** (atalhos) Dado o mesmo diretor, Então "Atalhos rápidos" mostra "Avisar um problema", "Trocar ônibus ou motorista", "Lançar abastecimento" e "Mandar a escala no WhatsApp". Quando clica em "Avisar um problema", Então abre o modal da 016b no passo 1 ("O que aconteceu?"). Quando clica em "Trocar ônibus ou motorista", Então abre `/escala`. "Lançar abastecimento" e "Mandar a escala no WhatsApp" aparecem esmaecidos, com "Em breve", e o clique não muda a tela nem a URL.
- **CA-7** (o que saiu) Dado o mesmo diretor, Então o Início **não** mostra: a faixa "Precisa de você agora" com rótulos e botões de ação; os cartões "Em viagem agora" (mini mapa e lista), "Motoristas", "Alertas e ocorrências", "Setembro" e "Próximos 30 dias"; a linha do tempo das viagens; o texto "atualiza sozinho". A resposta de `GET /api/inicio` não traz esses lugares nem os blocos de motoristas, de medições e de contas.

**Problema avisado (016b) e o tempo passando**
- **CA-8** (aviso que impede rodar) Dado o aviso da 016b CA-1 (micro 1014, pneu furado, não roda, Oficina, até 12:15), Quando o diretor abre o Início, Então vê "7 pontos precisam de atenção · 53 viagens hoje · 14 de 18 ônibus prontos" (os 5 de antes, o aviso e o conflito novo da escala, que continuam separados, 016b RN-14); a Frota mostra "14 de 18 prontos" e "4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)"; "Agora na operação" mostra "4 ônibus parados"; a descrição de "Precisa de atenção" inclui "1014 escalado e sem rodar" e "1014 com pneu furado"; as notificações ganham uma linha vermelha "1014 escalado e sem rodar" (leva a `/escala`) e uma linha laranja "1014 com pneu furado" / "Micro 1014 com pneu furado, não roda. Quem cuida: Oficina, até 12:15." (leva a `/pendencias/<id>`), cada uma no lugar da ordem de hoje. Dado também um aviso "Ar-condicionado" no 1003 com "Sim" (roda), Então ele vira uma linha **amarela** e não muda a Frota.
- **CA-9** (o tempo passa) Dado o relógio em 16/10/2026, 00:00, sem mudar nenhum dado, Quando o diretor abre o Início, Então a Frota mostra "14 de 18 prontos" e "4 parados: 1009 (oficina), 1015 (revisão), 1003 (documento vencido), 1011 (documento vencido)".

**Perfis**
- **CA-10** (manutenção) Dado `edson.pires@exemplo.com.br`, Quando abre o Início, Então vê "2 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos"; "Precisa de atenção" com "2" e "1011 parado por documento · 1009 quebrou", levando a `#notificacoes`; "Viagens de hoje" com "10 de 53 feitas", sem link e sem seta; "Frota" levando a `/cadastros/onibus`; "Vencimentos" com "3 vencidos" e "1 vence em até 15 dias"; "Agora na operação" com 3 quadros (sem o de reserva); 2 notificações; e, nos atalhos, só "Avisar um problema" e "Lançar abastecimento" (Em breve). Nem a tela nem a resposta da API trazem "Rogério", "Paulo Barbosa", "reserva" ou qualquer nome de motorista.
- **CA-11** (administrativo e tráfego) Dado `patricia.moura@exemplo.com.br` (administrativo), Então vê os números do CA-2 e do CA-3, mas os atalhos não têm "Trocar ônibus ou motorista", e a notificação do 1009 na escala leva a `/escala` (ação "Ver na escala"). Dado `julio.ramos@exemplo.com.br` (tráfego), Então vê a tela do diretor, com os 4 atalhos.
- **CA-12** (fora da gestão) Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Quando chamam `GET /api/inicio`, Então recebem 403, e a tela mostra "Acesso não autorizado".

**Isolamento**
- **CA-13** Dado as empresas A e B criadas no teste, A com um ônibus parado por documento, um motorista que não pode dirigir, uma viagem concluída com atraso hoje e um motorista livre, Quando um usuário `diretor` de B abre o Início, Então nenhum número, resumo, notificação, prefixo ou nome de A aparece, e os números de B não contam nada de A. Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, Então vê "Nada precisa de atenção · 0 viagens hoje · 0 de 0 ônibus prontos", os cartões com "0" ("Nada precisa de atenção", "0 de 0 feitas" com "0 em andamento · 0 chegaram atrasadas", "0 de 0 prontos" com "Nenhum parado", "0 vencidos" com "0 vencem em até 15 dias"), os 4 quadros com 0, "Nenhuma notificação." e nenhum nome ou prefixo da IML.

**Estados**
- **CA-14** (estados) Dado uma resposta lenta, Então aparece o esqueleto com o desenho do Home v2 (foto, 4 cartões, quadro, duas caixas à direita). Dado que a API falha ou a rede cai, Então aparece "Não foi possível carregar o Início. Verifique sua conexão e tente de novo." com "Tentar de novo", que repete a carga. Dado a tela pronta e um minuto depois, Então a tela se atualiza sem o esqueleto, e a hora do topo passa para a da nova resposta (`06:41`). _(testes de componente)_

**Comparação visual**
- **CA-15** (visual, 1440 px) Dado o app com o seed às 06:40 e o `Home v2.dc.html` aberto a partir de `docs/design/atual/` com a imagem exportada, Quando as duas capturas da área de conteúdo (sem o menu e o topo da casca) em 1440 px são colocadas lado a lado, Então posição, ordem, tamanhos, cantos, sombras, cores de fundo dos ícones e quadros, tamanhos de fonte e espaçamentos são iguais. **Diferenças aceitas:**
  - fonte Poppins no lugar da Manrope, e o vermelho #E11D2E no lugar dos vermelhos do design;
  - o nome do usuário ("Sr. Lessa" no lugar de "Ronaldo Lessa") e os números e textos que vêm da massa: 5 pontos (o design tem 3), a descrição de "Precisa de atenção", "2 vencem em até 15 dias" (o design tem 5), as 5 notificações (o design tem 4 de exemplo);
  - "Diário de hoje" com "Em breve" no lugar das linhas (031b);
  - "Lançar abastecimento" e "Mandar a escala no WhatsApp" esmaecidos com "Em breve";
  - a cor amarela das notificações de atenção, que o design não tem;
  - o menu lateral e o topo, que são da casca.

  A captura do app e a do design ficam anexadas ao PR. O design não tem versão de celular para o Início: em 375 px, só se confere que a tela fica em uma coluna, sem rolagem lateral (foto, cartões, Agora na operação, Diário, Notificações, Atalhos).

**Não se aplica:** auditoria (o Início só lê; nada é gravado); sem conexão no app do motorista (fase 2); moeda e placa (o Início desta demanda não mostra nenhuma das duas).

## Dados de teste
Seed da IML, carregado pelas demandas anteriores (`docs/design/dados-ficticios.json`); relógio 06/10/2026, 06:40.

| Registro | Situação às 06:40 | Usado em |
|---|---|---|
| ônibus 1011 | parado por documento (licença de fretamento vencida em 30/09/2026) | CA-2, CA-4, CA-9, CA-10 |
| ônibus 1009 | na oficina pela OS-0241 (**corretiva**, em diagnóstico); CF-1 nas viagens 031, 034 e 051; quebra OC-0405 às 05:28 | CA-2, CA-4, CA-10 |
| ônibus 1015 | na oficina pela OS-0238 (**preventiva**, em execução) | CA-2 ("revisão") |
| ônibus 1003 | seguro APP/RC vence em 9 dias (crítico); vence em 15/10/2026 | CA-9 (parado em 16/10), CA-8 (aviso que roda) |
| micro 1014 | pronto; viagens 019, 025 e 045 | CA-8 |
| Rogério Campos | não pode dirigir (toxicológico vencido em 05/10/2026); CF-2 em 012 e 042 | CA-2, CA-4 |
| Paulo Barbosa e van 1016 | sobreposição 053 (extra) e 037 | CA-2, CA-4 |
| Adriano Gomes e Anderson Rodrigues | folguistas, sem viagem hoje, podem dirigir | CA-3 |
| Viagens de hoje | 53: 10 concluídas, 4 em andamento, 39 programadas, 2 acima da tolerância (004 e 007) | CA-1, CA-2, CA-3 |
| Alertas | diretor: 4 vencidos, 2 críticos; manutenção: 3 vencidos, 1 crítico | CA-2, CA-10 |
| Expresso Vale Sereno (EVS) | sem ônibus, motoristas nem viagens | CA-13 |

Usuários do seed: `diretor.lessa@exemplo.com.br` (diretor, "Sr. Lessa"), `julio.ramos@exemplo.com.br` (tráfego), `edson.pires@exemplo.com.br` (manutenção), `patricia.moura@exemplo.com.br` (administrativo), `renata.duarte@exemplo.com.br` (cliente), `equipe.movia@exemplo.com.br` (equipe Movia, para a EVS). Criados no teste: um motorista, as empresas A e B.

## Fora do escopo
- A lista "Diário de hoje" e o "Ver todas →": **031b**.
- Menu lateral e topo da casca (busca "Buscar no sistema…", avatar com o nome, "Precisa de ajuda?", item "Configurações"): ficam como estão; a fidelidade da casca é outra demanda.
- Foto por empresa (envio pela tela de Configurações): demanda futura, se a P-1 pedir.
- Lançar abastecimento e mandar a escala inteira no WhatsApp (os atalhos ficam "Em breve").
- Novas telas ou mudanças nas telas para onde os números saíram (Viagens, Mapa, Alertas, Ocorrências, Financeiro, Relatórios). O Financeiro "Como está o dinheiro" é da demanda de fidelidade do Financeiro.
- Versão de celular fiel (o design não tem): só o "não quebra" do CA-15.
- Qualquer número novo além dos listados: avisos de planejamento, "escalados, folga e férias" dos motoristas e ocorrências abertas não voltam ao Início nesta demanda.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) A foto do ônibus no topo do Início é a mesma para todas as empresas, ou cada empresa deve poder pôr a sua (como o logo da 035)? — quem responde: Isabela. **Recomendação:** a mesma imagem para todas agora, sem o nome da empresa no texto alternativo; foto por empresa só se algum cliente pedir.
- [ ] **P-2** (bloqueante? não) Os atalhos "Lançar abastecimento" e "Mandar a escala no WhatsApp" ficam visíveis como "Em breve", ou somem até existirem? — quem responde: Isabela. **Recomendação:** "Em breve", para a tela seguir o design e mostrar o que vem.

## Notas do analista
- **Divisão:** 031 (esta, ~3 dias) e 031b (Diário de hoje, ~2 dias). A 031 é usável sozinha: o Início fica fiel ao design, com o "Diário de hoje" em breve, no lugar certo.
- **Comportamento que muda de propósito (fidelidade):** os números da Frota e dos Motoristas deixam de levar às listas filtradas (019a RN-7, CA-3), porque o design faz o cartão inteiro levar à Escala. O filtro `?situacao=` das listas continua existindo e testado nas listas. Os testes da 019a (CA-1 a CA-5), 018a CA-7, 025 CA-6, 026 CA-6, 027 CA-6, 023 CA-7 e 016b CA-13 que conferem o Início mudam de lado: os números passam a ser conferidos pelos textos desta demanda. Regras de cálculo (aptos, alertas, oficina, aviso), permissões e isolamento **não** mudam.
- **Para o dev (não é decisão de stack):**
  - O motivo "oficina" ou "revisão" precisa do tipo da OS (corretiva ou preventiva) na API pública `manutencao.OnibusNaOficina` (a `Passagem` não tem o tipo hoje).
  - Os motoristas de reserva livres já são calculados na Escala ("Livres", 015a RN-5). A contribuição nova é da `escala`, que já contribui com o Início.
  - `MedicoesNoInicio`, `ContasNoInicio` e o mini mapa do `MapaNoInicio` deixam de ter lugar no Início. Remover as contribuições ou deixá-las sem lugar é escolha do dev, desde que a resposta não traga esses blocos (CA-7). As ampliações do ADR-027 que só eles usavam (`MiniMapa`, `Faixa`, `apoio`, a linha do tempo) podem ficar no contrato sem uso; registrar no ADR.
  - A descrição de "Precisa de atenção" pode ficar longa com muitos itens. O design junta todos; se pesar na tela, o corte (por exemplo, "e mais N") vai para `docs/polimento.md`, não para esta demanda.
- **Riscos:** muitos testes de outros módulos conferem o Início pelos textos antigos; o dev deve listá-los no PR. A imagem do topo não veio no download (LEIA-ME: arquivos acima de 256 KB); é preciso exportá-la do editor de design.
- **Ligação:** 031b (Diário de hoje), demanda de fidelidade do Financeiro (para onde vão Setembro e Próximos 30 dias), 035 (faixa crítica configurável, usada no "vencem em até N dias").

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Contrato (ADR-027, ampliado):** o `GET /api/inicio` continua com `empresa`, `atualizadoEm` e `cartoes`, e o catálogo passa a ter os 6 lugares do Home v2: `precisa-de-voce` (os itens, agora com `resumo`; o link do cartão é `/escala`, ou `#notificacoes` para a manutenção), `viagens-de-hoje` (bloco `viagens`), `frota` (bloco `frota`), `vencimentos` (bloco `vencimentos`), `agora-na-operacao` (blocos `em-viagem`, `atrasadas`, `parados` e `reserva`, este sem a manutenção) e `diario-de-hoje` (bloco `diario`, sem dono, `emBreve`). Saem os lugares "Em viagem agora", "Frota e motoristas", "Alertas e ocorrências", o mês anterior e os próximos 30 dias, e os blocos `motoristas`, `avisos`, `ocorrencias`, `medicoes` e `contas`.
- **Módulos:** `ViagensNoInicio` (feitas de total, em andamento e atrasadas; em viagem e atrasadas em "Agora"); `FrotaNoInicio` (prontos de total, parados com o motivo e o quadro "parados"; resumo do item); `AlertasNoInicio` (vencidos e "vencem em até N dias" com a faixa crítica da empresa); `EscalaNoInicio` (resumo dos conflitos e o quadro "reserva", pela lista de motoristas livres do dia); `MotoristasNoInicio`, `OcorrenciasNoInicio` e `PendenciasNoInicio` (só os itens, com o resumo). Saem as contribuições `MapaNoInicio`, `MedicoesNoInicio` e `ContasNoInicio` (o formato em reais das medições, usado no histórico, fica num utilitário do próprio módulo).
- **Manutenção:** `OnibusNaOficina.Passagem` ganha o `tipo` da OS (corretiva ou preventiva), para "oficina" ou "revisão".
- **Escala:** `VeiculosIndisponiveis.Motivo` ganha o trecho curto do resumo ("na oficina", "parado por documento", "sem rodar") e o conflito ganha o `resumo`.
- **Tela:** `frontend/src/app/inicio/` reescrita no desenho do Home v2 (foto com degradê, 4 cartões, "Agora na operação", "Diário de hoje · Em breve", Notificações e Atalhos); a foto vem de um token configurável (`FOTO_DO_INICIO`), com o fundo `#dfe3e8` quando não há imagem. Os componentes `cartoes/linha-do-tempo` (usado pela lista de Viagens) ficam; o `cartoes/mapa` sai.
- **Migração:** nenhuma.
- **Riscos:** muitos testes de outros módulos conferem o Início pelo formato antigo (Viagens, Contas, Medições, Escala, ponta a ponta); mudam junto. Conflito previsível com a 030a/030b (links do Financeiro nos cartões que saem).
## Notas do dev
Branch: `demanda/031-inicio-fiel-ao-design`. Migração: nenhuma.

**Como testar manualmente.** Suba o ambiente com o seed (perfil local, relógio em 06/10/2026 06:40) e entre como `diretor.lessa@exemplo.com.br`: o Início mostra a faixa do topo, os 4 cartões, "Agora na operação" com "Diário de hoje · Em breve", as Notificações e os Atalhos. Clique em "5 pontos precisam de atenção" (rola até o cartão), numa notificação (vai para a ação), em "Avisar um problema" dos atalhos (abre o modal da 016b) e nos atalhos "Em breve" (nada acontece). Repita com `edson.pires` (manutenção: 3 quadros, "Precisa de atenção" rola até as Notificações, Frota leva à lista de ônibus) e `patricia.moura` (sem "Trocar ônibus ou motorista").

**Foto do topo.** A `assets/onibus-lessa.png` não está no repositório (o download do editor de design corta arquivos acima de 256 KB). O topo tem o mesmo espaço (260 px, cantos de 20 px) e o mesmo degradê do design, sobre o fundo neutro `#dfe3e8`. O caminho é configurável pelo token `FOTO_DO_INICIO` (`frontend/src/app/inicio/foto-do-inicio.ts`, hoje `null`): quando a Isabela exportar a imagem, basta colocá-la em `frontend/public/inicio/onibus.png` e trocar o valor para `'/inicio/onibus.png'`. A imagem entra espelhada e enquadrada como no design (`object-position: 28% 62%`, `scaleX(-1)`), com o texto alternativo "Ônibus na estrada ao amanhecer"; se não carregar, volta o fundo neutro (teste de componente).

**Decisões.**
- Contrato (ampliação do ADR-027 em `docs/decisoes.md`): os 6 lugares do Home v2; `Item.resumo`; o `apoio` do número de Viagens e de Frota leva o trecho da linha-resumo do topo. Saíram `MapaNoInicio`, `MedicoesNoInicio` e `ContasNoInicio` e os blocos de motoristas, avisos e ocorrências abertas. `Reais` (medições) ficou com o formato em reais usado no histórico. Os campos `mapa`, `faixa`, `linhaDoTempo` e `Linha.percentual` ficam no contrato, sem uso.
- `OnibusNaOficina.Passagem` ganhou o `tipo` da OS (corretiva → "oficina", preventiva → "revisão"); `VeiculosIndisponiveis.Motivo` ganhou o trecho curto do resumo ("na oficina", "parado por documento", "sem rodar"; "parada" para a van).
- Resumos que a demanda não listou: motorista ausente (034) → "Thiago Santos escalado e de folga" ("de férias", "em afastamento"); motorista avisado com outra categoria que não "faltou" → "… escalado e não vai dirigir".
- "Viagens de hoje": como no design (`vTotal`), a cancelada não conta no total ("de 52 feitas" depois de cancelar a 053); a não realizada conta.
- Reserva livre: motorista ativo, sem viagem programada ou em andamento no dia, sem ausência e que pode dirigir (`ServicoDaEscala.reservaLivres`).
- Atalhos por perfil: "Avisar um problema" segue `podeAvisar` (016b); "Trocar" para administrador, diretor e tráfego; "Mandar a escala no WhatsApp" sem a manutenção.

**Diferenças em relação à demanda, por causa da massa de hoje (016c e 017a, que vieram depois da escrita dos CAs).**
- O 5º item é a quebra do 1009 ligada ao aviso e à OS-0241 (016c): o texto termina com "Conserto: OS-0241, em diagnóstico." e leva à OS ("Ver ordem de serviço"), e não à OC-0405. O resumo é "1009 quebrou", como na demanda.
- Vencimentos: o diretor tem **5** vencidos (a demanda diz 4) e a manutenção **4** (a demanda diz 3), porque o grupo "vencido" de Alertas passou a contar as preventivas (017a) e o aviso do 1009 (016c). O número é o mesmo da tela de Alertas, como pede a RN-9.

**Comparação visual (CA-15).** `docs/qa/capturas/031/design.png` (o `Home v2.dc.html` servido da pasta `docs/design/atual/`, 1440 px) e `docs/qa/capturas/031/app.png` (a tela com as respostas da massa às 06:40, 1440 px). Posição, ordem, tamanhos, cantos, sombras e cores batem. Diferenças que sobraram, todas na lista das aceitas ou da massa: Poppins e #E11D2E; "Sr. Lessa" no lugar de "Ronaldo Lessa"; 5 pontos e 5 vencidos; as notificações com o texto inteiro do item (o design tem 4 de exemplo, com frases curtas); "Diário de hoje · Em breve"; os dois atalhos esmaecidos com "Em breve" (o do WhatsApp quebra em duas linhas por causa do selo); o menu e o topo da casca; a foto, que ainda não existe (fundo neutro). Em 375 px, a tela fica em uma coluna, sem rolagem lateral (`scrollWidth` = 375).

**Testes que mudaram de lado** (conferiam o Início antigo e agora conferem os textos desta demanda, ou que o cartão saiu): backend `InicioComOSeedTest`, `InicioIsolamentoTest`, `JuntarItensDoInicioTest`, `CalculoDosConflitosTest`, `DisponibilidadeNaEscalaTest`, `SolucaoSugeridaComOSeedTest`, `PendenciasComOSeedTest`, `AlertasComOSeedTest`, `ContasApiTest`, `ContasComOSeedTest`, `MedicoesApiTest`, `MedicoesComOSeedTest`, `AcoesNaMedicaoComOSeedTest`, `RespostaDoClienteENotaFiscalComOSeedTest`, `MapaApiTest`, `MapaComOSeedTest`, `OcorrenciasApiTest`, `OcorrenciasComOSeedTest`, `ViagensApiTest`, `ViagensComOSeedTest`, `AcoesNasViagensComOSeedTest`, `CriarEditarCorrigirComOSeedTest`, `AberturaDaOsComOSeedTest`, `AcoesNaOsComOSeedTest`, `ManutencaoComOSeedTest`, `PreventivasNosAlertasTest`, `PreventivasNosAlertasComOSeedTest`; frontend `inicio.spec.ts` (o `cartoes/mapa` saiu); ponta a ponta `inicio`, `alertas`, `contas`, `escala`, `manutencao`, `mapa`, `medicoes`, `ocorrencias`, `viagens` e `zz-fluxo-4-faturamento` (não rodados aqui; a verificação completa é do coordenador).

**Débitos.**
- A descrição de "Precisa de atenção" fica longa com muitos itens (o design junta todos); o corte ("e mais N") vai para o `docs/polimento.md` se pesar.
- A foto do topo (ver acima).
- Os campos sem uso do contrato (`mapa`, `faixa`, `linhaDoTempo`) podem sair numa limpeza.
- Conflito previsível com a 030a/030b (links do Financeiro nos cartões que saíram): se entrarem antes, o merge fica com a versão desta demanda (os cartões não existem mais).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/031-inicio-fiel-ao-design.md`.
