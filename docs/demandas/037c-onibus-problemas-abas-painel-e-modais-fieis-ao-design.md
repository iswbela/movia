---
id: 037c
titulo: Ver os problemas do ônibus numa aba e deixar Documentos, Manutenção, o painel, os modais e a importação iguais ao design
status: em_desenvolvimento
prioridade: MVP
depende_de: [037b, 011a, 011c, 012, 016b, 023, 024, 024c]
telas: ["docs/design/atual/Cadastros-Onibus.dc.html (ficha: abas Problemas, Documentos e Manutenção; painel Novo ônibus / Editar; modais Desativar, Anexar documento renovado e Importar planilha da frota; no <script>: probsOf, PST, docs/DST, plan, osOpen, osHist, form, validate, modal)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
migracao: nenhuma
criada_em: 2026-10-10
---

# 037c — Ver os problemas do ônibus numa aba e deixar Documentos, Manutenção, o painel, os modais e a importação iguais ao design

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Terceira das três demandas da tela de ônibus (ver 037a, "Notas do analista"). A 037b deixa a ficha com o Resumo e a aba Viagens do design. Faltam:
- a **aba Problemas**: hoje, as ocorrências do ônibus (023) e os problemas avisados (016b) só aparecem nas telas deles; a 016b e a 016c deixaram a aba "Problemas" da ficha para depois;
- as abas **Documentos** (011a) e **Manutenção** (024) no desenho do design (a Manutenção do design separa "Consertos abertos" e "Histórico de consertos" e tem o botão "Abrir conserto");
- o **painel** Novo / Editar (006, 011c), os **modais** Desativar (006) e Anexar documento renovado (011a) e a **importação** (012) com as medidas e os textos do design.

O design é `docs/design/atual/Cadastros-Onibus.dc.html` (ADR-011). **Regras que não mudam:** validações, permissões, auditoria, gravação tudo ou nada (011c RN-11), importação (012) e OS (024, 024b, 024c).

## O que muda (comparação com a tela de hoje)
| Parte | Hoje | Design atual (passa a valer) |
|---|---|---|
| Aba Problemas | Não existe | Linha do tempo dos últimos 90 dias, com data, título, descrição e situação |
| Aba Manutenção | Lista de todas as OS e o plano | "Plano preventivo" com barras e "Abrir conserto"; "Consertos abertos" em cartões; "Histórico de consertos" com custo |
| Aba Documentos | Tabela da 011a | A mesma tabela nas medidas do design |
| Painel, passo Documentos | Linhas do componente compartilhado | Cada documento numa faixa cinza com cantos de 14 px, data de 170 px e o botão em pílula |
| Modal Desativar | Sem aviso | Com o aviso laranja "As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala." |
| Importação | Barra de passos e área do arquivo próprias | Título "Importar planilha da frota", área de arrastar do design, "Colunas encontradas" e o resumo em faixas coloridas com o número grande |

## Objetivo
Quem abre a ficha vê, numa aba, os problemas que o ônibus teve nos últimos 90 dias; as abas Documentos e Manutenção, o painel, os modais e a importação ficam iguais ao design em 1440 px, sem mudar o que cada um faz.

## Histórias
- Como diretor, quero ver numa aba os problemas que um ônibus teve, para perceber se ele está dando defeito demais.
- Como manutenção, quero ver na ficha os consertos abertos e o histórico com o custo de cada um, para saber quanto o ônibus já custou na oficina.
- Como admin da empresa, quero que o painel e os modais tenham a cara do design, para reconhecer o que vi na apresentação.

## Regras de negócio

**Aba Problemas**
- **RN-1** **O que entra:** dos **últimos 90 dias**, do mais recente para o mais antigo:
  - as **ocorrências** do ônibus (023, `OcorrenciasDaEmpresa.doOnibus`), seguindo o que cada perfil vê delas (023 RN-4);
  - os **problemas avisados** com o ônibus como alvo (016b), de qualquer situação.

  _(fonte: design, `probsOf`; 016b e 016c "aba Problemas na ficha do ônibus: demanda futura"; 90 dias: design "Nenhum problema nos últimos 90 dias.")_
- **RN-2** **Cada item** (grade `20px 100px 1fr auto`): ponto colorido de 12 px ligado ao próximo por uma linha de 2 px `#ebedf0`; a data "dd/mm · HH:mm" em 700; o título (15 px, 700) e a descrição (`#4b4a48`); à direita, a situação numa pílula:

  | Origem | Título | Situação → pílula |
  |---|---|---|
  | Ocorrência | o tipo como na tela de Ocorrências (023): "Quebra", "Atraso", "Avaria"… e o número ("Quebra · OC-0405") | aberta → "em aberto"; em tratamento → "em andamento"; resolvida → "resolvido" |
  | Problema avisado | a categoria ("Pneu furado") | aberto → "em aberto"; assumido ou em andamento → "em andamento"; resolvido → "resolvido" |

  Cores: "em aberto" fundo `#fff0e3`, texto `#a3470a`, ponto `#e0702a`; "em andamento" `#e8eefb` / `#2456a8` / `#2f6fd6`; "resolvido" `#eaf6ef` / `#1b6b33` / `#2a9d4f`. Clicar no item abre a ocorrência (023) ou o aviso (`/pendencias/<id>`, 016b), se o perfil puder abrir. _(fonte: design, `PST` e a linha do tempo; mapeamento das situações: [HIPÓTESE])_
- **RN-3** **Selo da aba Problemas:** a quantidade de itens que não estão "resolvido", laranja; sem selo com zero. **Vazio:** "Nenhum problema nos últimos 90 dias.". **Erro:** "Não foi possível carregar os problemas. Verifique sua conexão e tente de novo." com "Tentar de novo", sem derrubar o resto da ficha. _(fonte: design, `TABS` e `noProbs`)_
- **RN-4** **Sem custo e sem "O sistema percebeu":** o design mostra o custo de cada problema e um aviso como "3 problemas elétricos em 60 dias". O sistema não liga a ocorrência à OS no banco nem tem regra para esse aviso; os dois ficam fora (ver "Fora do escopo"). _(fonte: V23, a ocorrência não guarda a OS)_

**Aba Manutenção**
- **RN-5** **Plano preventivo** (título 17 px, 800) com o botão **"Abrir conserto"** (grafite, ícone "+") à direita, para os perfis que abrem OS (024c); ele abre o painel "Nova OS" da 024c com o ônibus já escolhido. Cada item do plano numa linha `minmax(200px,260px) 1fr 180px`: nome (15 px, 700) e, abaixo, "a cada 15.000 km" ou "a cada 180 dias"; barra de 10 px (fundo `#f0f1f3`; vermelho da marca vencido, `#e0702a` próximo, `#2a9d4f` em dia); à direita, o texto da 024 em 700 (vermelho vencido, laranja próximo, grafite em dia). _(fonte: design, `fx.plan`; botão: rótulo do design, ação da 024c)_
- **RN-6** **Consertos abertos** (título 17 px, 800): um cartão por OS **não concluída nem cancelada**, em grade `auto-fill minmax(300px,1fr)`, fundo `#fff5ea`, cantos de 16 px, texto `#5c2a06`:
  - "OS-0241" (15 px, 700, `#a3470a`) e a pílula "impede de rodar" quando a OS impede;
  - a descrição (15 px, 700, grafite);
  - a oficina e o responsável ("Própria · Edson Pires");
  - "Aberto 06/10 05:40 · previsão 07/10 12:00" ("previsão a definir" sem previsão).

  O cartão abre a OS (`/manutencao/os/<id>`). Sem nenhum: "Nenhum conserto aberto.". _(fonte: design, `fx.osOpen`)_
- **RN-7** **Histórico de consertos** (título 17 px, 800): uma linha por OS **concluída**, da mais recente para a mais antiga (`70px 1fr 110px`): data da conclusão "dd/mm", descrição, e o custo total (peças + mão de obra) à direita em 700, como "R$ 800,00", ou "—" sem custo. A linha abre a OS. Canceladas não entram. Sem nenhuma: "Nenhum conserto registrado ainda.". Quem vê a aba Manutenção vê o custo, como no detalhe da OS (024c). _(fonte: design, `fx.osHist`; centavos como no detalhe da OS (024c CA-10), e não arredondado como no protótipo, para o mesmo custo não aparecer de dois jeitos)_

**Aba Documentos**
- **RN-8** Mesma tabela e mesmas ações da 011a, nas medidas do design: colunas `minmax(200px,1.3fr) 120px 210px minmax(170px,1fr) 170px`; cabeçalho 14 px, 700, `#4b4a48`; linhas com borda superior `#f0f1f3` e `padding 12px 0`; nome do documento em 15 px, 700; botão "Anexar renovado" (ou "Informar") à direita, em pílula: grafite fora de "em dia", `#f0f1f3` em dia; nota abaixo em cinza 14 px. Os textos e as cores de situação continuam os da 011a (RN-8). _(fonte: design, `fx.docs`)_

**Painel Novo / Editar**
- **RN-9** Painel lateral de `min(620px, 100vw)`, sombra `-24px 0 64px rgba(20,24,40,.18)`, véu `rgba(36,34,31,.35)`; cabeçalho com o título (22 px, 800) e o "×" redondo de 36 px; barra de passos de 6 px (grafite até o passo atual, `#e3e5e9` depois) com "1. Dados" e "2. Documentos" (14 px, 700); campos com rótulo 14 px 700 `#4b4a48`, entrada de 15 px 600, cantos de 12 px, borda `#e3e5e9`, fundo `#f5f6f8`; botões de escolha (Tipo, Ar-condicionado, Acessibilidade) em pílula, grafite quando marcados; mensagens de erro em `#a3470a`; rodapé com a dica em `#a3470a` 600, "Cancelar"/"Voltar" (`#f0f1f3`) e o botão principal (grafite; `#d6d8dc` com texto `#6b6966` enquanto o passo Dados tem erro). Campos, regras e textos continuam os da 006 e da 011c. _(fonte: design, painel `fm`)_
- **RN-10** **Passo Documentos:** cada documento numa faixa `minmax(0,1fr) 170px auto`, `padding 12px 14px`, cantos de 14 px, fundo `#f5f6f8`: nome (15 px, 700), data de validade (fundo branco, cantos de 10 px) e o botão "Anexar arquivo" (pílula branca com contorno) que vira "✓ arquivo anexado" (verde `#eaf6ef` / `#1b6b33`) ou mostra o nome, como a 011c RN-8 já define. O bloco "Do CRLV" (RENAVAM e Chassi, 011c) continua acima, nas mesmas medidas dos campos. O componente é compartilhado com o painel do motorista, que ganha o mesmo desenho. _(fonte: design, passo 2)_

**Modais**
- **RN-11** **Padrão dos modais** (Desativar e Anexar documento renovado): cartão branco centralizado, `min(620px,100%)`, cantos de 22 px, `padding 28px 30px`, véu `rgba(36,34,31,.45)`; título 22 px, 800; subtítulo 15 px `#4b4a48`; aviso em faixa `#fff5ea` / `#a3470a`, 15 px, 700, cantos de 14 px; botões à direita: "Cancelar" (`#f0f1f3`) e o principal (grafite; `#d6d8dc` / `#6b6966` desabilitado). _(fonte: design, `md`)_
- **RN-12** **Desativar** (006 RN-25): mesmos textos e motivos, os motivos em pílulas; quando o ônibus tem linha padrão (037a RN-11), entra o aviso "As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala.". Nada muda no que a desativação grava. _(fonte: design, `m.kind === 'desat'`)_
- **RN-13** **Anexar documento renovado** e **Informar** (011a RN-19): mesmos textos e regras; a área do arquivo com borda tracejada de 2 px `#dcdee2`, cantos de 16 px e `padding 26px` (verde `#2a9d4f` / `#eaf6ef` com o arquivo escolhido); o campo "Nova validade" com 16 px. _(fonte: design, `isAnexar`)_

**Importação**
- **RN-14** O modal da importação (012) fica no padrão da RN-11, com o título **"Importar planilha da frota"** e, no rodapé de todos os passos, "Você não precisa digitar tudo: o sistema lê a planilha que você já usa." (14 px, cinza). A **barra de passos sai**: os passos continuam em sequência, com "Cancelar" no primeiro e "Voltar" nos outros. _(fonte: design, `m.kind === 'imp'`)_
- **RN-15** **Passo do arquivo:** a área tracejada de 2 px `#c9ccd1`, cantos de 18 px, `padding 40px 24px`, com o ícone de planilha de 34 px, "Arraste a planilha do Excel aqui" (700) e "ou **escolha um arquivo** (.xlsx ou .csv)" (14 px; "escolha um arquivo" sublinhado e acessível pelo teclado). Abaixo, a dica de limites e as "Últimas importações" da 012 (RN-4 e RN-21), sem mudança. _(fonte: design, `isImp1`)_
- **RN-16** **Passo das colunas:** no alto, a faixa do arquivo (fundo `#f5f6f8`, cantos de 12 px, ícone verde) com "<nome do arquivo>" em 700 e "· N linhas" em cinza; o título "Colunas encontradas" (14 px, 800); uma linha por coluna da planilha (`1fr 24px 1fr 1fr`): o título da coluna em 700, a seta "→" verde, o seletor "Campo do sistema" da 012 (RN-9, sem mudança de regra) e "ex.: <primeiro valor>" em cinza. _(fonte: design, `isImp2`; seletor: 012 RN-9)_
- **RN-17** **Passo de conferir:** o resumo vira faixas de cantos de 14 px, cada uma com o número em 20 px, 700, e o texto: "**3** **ônibus novos** · 1019, 1020 e 1021" (`#eaf6ef` / `#1b6b33`), "**15** **já cadastrados** · sem mudança" (`#f5f6f8` / `#4b4a48`), "**4** **linhas com erro** · ficam de fora" (`#fdecea` / `#b3261a`), "**3** **sem data de documento** · completar depois" (`#fff5ea` / `#a3470a`) e "**1** **vai entrar parado por documento**" (`#fff5ea` / `#a3470a`). Faixas com zero não aparecem (menos "ônibus novos"). Clicar numa faixa filtra a lista das linhas da 012 (RN-17), que continua abaixo. O botão principal continua "Importar 3 ônibus". O painel de motoristas (012b) usa o mesmo desenho, com os textos dele. _(fonte: design, `isImp3`; faixas de erro e de parado e a lista das linhas: 012, sem mudança de regra)_

**Perfis e visual**
- **RN-18** Permissões como hoje: aba Problemas para todos os perfis da gestão, cada fonte com a sua regra; "Abrir conserto" como a "Nova OS" da 024c; painel, modais e importação só para o administrador (006, 011a, 012). `motorista` e `cliente`: 403.
- **RN-19** O design manda (ADR-011), com Poppins e o vermelho da marca #E11D2E (hover #C8152A) no lugar dos vermelhos de marca do design; cores de estado do design. Celular: o design não tem; painel e modais ocupam a largura toda abaixo de 768 px, como hoje [HIPÓTESE].

**API (leitura, sem migração)**
- **RN-20** Uma rota nova devolve os problemas da aba (`GET /api/onibus/{id}/problemas` ou equivalente), juntando as ocorrências (023) e os problemas avisados (016b) pelas consultas públicas dos módulos; a 016b ganha uma consulta pública dos avisos de um alvo (todas as situações, por período). 404 para ônibus de outra empresa; 403 para `motorista` e `cliente`. A aba Manutenção usa a rota da 024 (`/api/manutencao/onibus/{id}`), que passa a devolver o custo total de cada OS concluída, se ainda não devolve.

## Critérios de aceite
Relógio dos testes: **06/10/2026, 06:40** (`America/Sao_Paulo`). Dados: seed local da IML com as ocorrências (023), as OS e o plano (024). "O diretor" é `diretor.lessa@exemplo.com.br`; "a admin" é `marcela.bastos@exemplo.com.br`.

**Aba Problemas**
- **CA-1** (ocorrência em andamento) Dado o diretor na ficha do 1009, Então a aba "Problemas" tem o selo "1", e a aba mostra "06/10 · 05:28", "Quebra · OC-0405", a descrição da ocorrência ("Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2…") e a pílula azul "em andamento". Ao clicar, Então abre a ocorrência OC-0405.
- **CA-2** (resolvida e mais de uma) Dado a ficha do 1006, Então a aba não tem selo e mostra "03/10 · 14:12", "Avaria · OC-0402" e "resolvido" (verde). Dado a ficha do 1003, Então mostra "05/10 · 22:41", "Objeto esquecido · OC-0403" e "resolvido".
- **CA-3** (problema avisado) Dado um aviso "Pneu furado" no 1004, criado pela admin no teste com "não roda", Quando a ficha do 1004 abre, Então a aba Problemas tem o selo "1" e o item "Pneu furado" com "em aberto" (laranja), no topo. Quando o aviso é resolvido (016b), Então o item fica "resolvido" e o selo some.
- **CA-4** (vazio, 90 dias e erro) Dado a ficha do 1010, Então a aba mostra "Nenhum problema nos últimos 90 dias.". Dado uma ocorrência do 1010 de 91 dias atrás, criada no teste, Então ela não aparece. Dado que a rota dos problemas falha, Então aparece "Não foi possível carregar os problemas. Verifique sua conexão e tente de novo." com "Tentar de novo", e o Resumo continua funcionando. _(o erro: teste de componente)_

**Aba Manutenção**
- **CA-5** (consertos abertos e plano) Dado `edson.pires@exemplo.com.br` na aba Manutenção do 1009, Então:
  - "Plano preventivo" lista os 5 itens do 1009, cada um com "a cada …", a barra e "faltam …";
  - o botão "Abrir conserto" abre o painel "Nova OS" da 024c com o 1009 escolhido;
  - "Consertos abertos" tem o cartão "OS-0241" com "impede de rodar", "Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa.", "Própria · Edson Pires" e "Aberto 06/10 05:40 · previsão 07/10 12:00";
  - "Histórico de consertos" mostra "Nenhum conserto registrado ainda.".
- **CA-6** (histórico com custo) Dado a aba Manutenção do 1006, Então "Consertos abertos" mostra "Nenhum conserto aberto." e "Histórico de consertos" tem "04/10", "Troca do retrovisor direito." e "R$ 800,00". Dado a do 1012, Então a OS-0230 (cancelada) não aparece. Dado `patricia.moura@exemplo.com.br` (administrativo) e `julio.ramos@exemplo.com.br` (tráfego), Então não veem "Abrir conserto" (024c RN-11); o diretor vê.

**Documentos, painel e modais**
- **CA-7** (documentos) Dado a admin na aba Documentos do 1011, Então a tabela, os chips e o botão grafite "Anexar renovado" na linha da licença seguem as medidas da RN-8, e renovar funciona como na 011a (CA-13 de lá), com o modal no padrão da RN-11.
- **CA-8** (painel) Dado a admin em "Novo ônibus", Então o painel tem 620 px, o título "Novo ônibus" em 22 px, a barra "1. Dados" e "2. Documentos" e, enquanto o passo Dados tem erro, o botão "Continuar" cinza. No passo Documentos, cada documento aparece numa faixa cinza com a data e "Anexar arquivo", que vira "✓ arquivo anexado" ao escolher o arquivo. Cadastrar o 1019 da 006 (CA-9 de lá) com o CRLV funciona como na 011c (CA-6 de lá).
- **CA-9** (desativar com linha padrão) Dado a admin no "⋯" do 1009, Quando clica em "Desativar", Então o modal mostra "Desativar o ônibus 1009?", o texto da 006, as pílulas "Vendido", "Sucata" e "Devolvido", o aviso laranja "As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala." e "Desativar" desabilitado até a escolha. Dado o 1010 (Reserva), Então o aviso não aparece.

**Importação**
- **CA-10** (importação) Dado a admin, Quando clica em "Importar planilha", Então o modal "Importar planilha da frota" abre sem barra de passos, com "Arraste a planilha do Excel aqui", "ou escolha um arquivo (.xlsx ou .csv)" e "Você não precisa digitar tudo: o sistema lê a planilha que você já usa.". Com a planilha de exemplo da 012 (com "Seguro" ligado a "Validade: Seguro APP/RC", como no CA-9 de lá), Então o passo das colunas mostra a faixa "frota-lessa-exemplo.xlsx · 22 linhas" e "Colunas encontradas" com uma linha por coluna (Prefixo, Placa, Tipo, Modelo, Ano, Lugares, Km, Vencimento CRLV, Seguro, Observação), cada uma com "→" e "ex.: …"; e o passo de conferir mostra as faixas "3 ônibus novos · 1019, 1020 e 1021", "15 já cadastrados · sem mudança", "4 linhas com erro · ficam de fora", "3 sem data de documento · completar depois" e "1 vai entrar parado por documento", a lista das linhas da 012 abaixo e o botão "Importar 3 ônibus". As regras, as mensagens e o registro da importação são os da 012.

**Perfis e isolamento**
- **CA-11** (perfis) Dado `julio.ramos@exemplo.com.br` (tráfego) e `edson.pires@exemplo.com.br`, Então veem a aba Problemas do 1009 como o diretor. Dado `renata.duarte@exemplo.com.br` e um motorista criado no teste, Então a rota dos problemas responde 403.
- **CA-12** (isolamento) Dado as empresas A e B criadas no teste, A com um ônibus com ocorrência, aviso e OS concluída com custo, Quando um usuário de B chama a rota dos problemas e a da manutenção com o id do ônibus de A, Então recebe 404. A aba Problemas de um ônibus de B não mostra nada de A.

**Visual**
- **CA-13** (comparação visual) Dado 1440×900, Quando as capturas do app são postas ao lado das do design no mesmo estado — aba Problemas do 1009, aba Manutenção do 1009, aba Documentos do 1011, painel Novo ônibus nos dois passos, modal Desativar do 1009, modal Anexar documento renovado do 1011 e a importação nos três passos —, Então seguem o design. **Diferenças aceitas:**
  - Poppins e vermelho da marca #E11D2E;
  - Problemas sem custo e sem "O sistema percebeu"; títulos com o tipo e o número da ocorrência;
  - painel sem o passo "3. Fotos", sem "Pular e completar depois" e sem "Linha padrão" no passo Dados; com o bloco "Do CRLV" (011c);
  - "Abrir conserto" abre o painel "Nova OS" da 024c, e não o modal simples do design;
  - custos com centavos ("R$ 800,00"), como no detalhe da OS;
  - importação com o seletor de campo, a lista de linhas, a faixa de erros e as "Últimas importações" da 012;
  - nenhum "Excluir" e nenhum "Desfazer" nos avisos;
  - números, nomes e textos do seed.

**Não se aplica nesta demanda:** auditoria nova (só leitura e apresentação; as ações que gravam mantêm o histórico de hoje); sem conexão do app do motorista.

## Dados de teste
| Registro | Usado em |
|---|---|
| 1009: OC-0405 (quebra, 06/10 05:28, em tratamento) e OS-0241 (em diagnóstico, impede rodar, aberta 06/10 05:40, previsão 07/10 12:00, Própria, Edson Pires); 5 itens de plano; linha 302 | CA-1, CA-5, CA-9, CA-11 |
| 1006: OC-0402 (avaria, 03/10 14:12, resolvida) e OS-0235 (concluída em 04/10, R$ 680 + R$ 120) | CA-2, CA-6 |
| 1003: OC-0403 (objeto esquecido, 05/10 22:41, resolvida) | CA-2 |
| 1012: OS-0230 cancelada | CA-6 |
| 1011: licença vencida (011a) | CA-7 |
| 1010: Reserva, sem ocorrências | CA-4, CA-9 |
| Aviso "Pneu furado" no 1004 e ocorrência de 91 dias no 1010: criados no teste | CA-3, CA-4 |
| Planilha de exemplo `frota-lessa-exemplo.xlsx`: a da 012, gerada pelo teste | CA-10 |

## Fora do escopo
- **Custo** na aba Problemas e **"O sistema percebeu"** (RN-4).
- **Fotos** e o passo "3. Fotos" do painel, com "Pular e completar depois" (demanda futura de fotos).
- **Linha padrão** no painel e a validação "A Pedra Alta aceita no máximo 8 anos" (depende de editar a escala padrão, 014c).
- **Modal simples "Abrir conserto"** do design (o painel "Nova OS" da 024c continua).
- **Excluir** ônibus (006 P-6) e **Desfazer** nos avisos.
- Mudanças de regra na importação (012).

## Perguntas em aberto
Nenhuma bloqueante. A ligação da ocorrência com a OS (para o custo na aba Problemas) fica registrada em "Notas do analista".

## Notas do analista
- **Tamanho estimado:** M, cerca de 3 dias: aba Problemas com a rota (1 dia), aba Manutenção (0,5), Documentos, painel e modais (0,5), importação (1). Se apertar, cortes nesta ordem, cada um virando demanda própria: (1) a importação (RN-14 a RN-17, CA-10); (2) o aviso do modal Desativar (RN-12).
- **Testes de outras demandas que mudam:** 024 CA-4 (a aba Manutenção vira "Consertos abertos" e "Histórico de consertos"); 012 CA-3 (sem barra de passos; título "Importar planilha da frota"); 012b (mesmo modal); testes de layout do painel (006, 011c).
- **Demanda futura sugerida:** guardar a OS ligada à ocorrência (hoje só no texto da origem da OS), para a aba Problemas mostrar o custo como no design.
- **Ligação:** 037a e 037b (a mesma tela), 024c ("Nova OS"), 016b (avisos), 023 (ocorrências), 012 e 012b (importação).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
Sem migração. Em cima da 037b (PR #86, empilhada sobre a 037a, PR #69).

- **Backend (API pública):** `OcorrenciasDaEmpresa.doOnibusDesde(veiculo, desde, perfil)` com a descrição e o filtro da manutenção (023 RN-4); `AvisosDeProblema.doOnibus(veiculo, desde)` com os avisos do ônibus em todas as situações, a categoria, a observação e a ocorrência ligada.
- **Rota nova** `GET /api/onibus/{id}/problemas` (frota, classe nova `ProblemasDoOnibus`): junta os dois dos últimos 90 dias, do mais recente para o mais antigo, com a situação já traduzida (`aberto`, `andamento`, `resolvido`). 404 para ônibus de outra empresa (RLS); 403 para motorista e cliente. A aba Manutenção continua na rota da 024, que já devolve peças e mão de obra de cada OS (o total é a soma, na tela).
- **Frontend:** componente novo `frota/aba-problemas-do-onibus` (linha do tempo, vazio, carregando, erro); a ficha carrega os problemas junto com os documentos, para o selo da aba. `manutencao/aba-manutencao` refeita (plano com barras e "Abrir conserto", consertos abertos em cartões, histórico com custo). Medidas do design na aba Documentos, no passo Documentos (compartilhado com o motorista), no painel do ônibus, nos modais Desativar e do documento, e no modal da importação (compartilhado com a 012b).
- **Testes:** integração com o seed (relógio 06/10/2026 06:40), isolamento A/B, componente (aba Problemas, Manutenção, painel, modais, importação), ponta a ponta das specs afetadas.
- **Riscos:** testes antigos da 024 (aba Manutenção), 012 e 012b (barra de passos e título) e do painel mudam como a demanda manda; o modal da importação é compartilhado com a 012b (PR #80 aberto mexe nele).
## Notas do dev
Branch: `demanda/037c-onibus-problemas-abas-painel-e-modais`, empilhada sobre a 037b (PR #86), que está sobre a 037a (PR #69). Sem migração e sem ADR novo.

**Como testar manualmente**
1. Suba o ambiente local com o seed e entre como `diretor.lessa@exemplo.com.br`. Abra Cadastros › Ônibus › 1009 › "Problemas" (`?aba=problemas`): selo "1" laranja, a linha do tempo com "dd/mm · 05:28", "Quebra · OC-0405", a descrição e "em andamento" em azul. Clique no item: abre a OC-0405 em Ocorrências.
2. 1006: "Avaria · OC-0402" com "resolvido" em verde e sem selo; 1010: "Nenhum problema nos últimos 90 dias.". Avise um "Pneu furado" no 1004 sem assumir: o item aparece no topo, "em aberto", com o selo "1"; dê o aviso como resolvido: o item fica "resolvido" e o selo some.
3. Entre como `edson.pires@exemplo.com.br` e abra a aba Manutenção do 1009: "Plano preventivo" com as 5 barras e "Abrir conserto" (abre o painel "Nova OS" com o 1009), o cartão da OS-0241 em "Consertos abertos" e "Nenhum conserto registrado ainda.". No 1006: "Nenhum conserto aberto." e "Troca do retrovisor direito." com "R$ 800,00". Como `julio.ramos@exemplo.com.br` ou `patricia.moura@exemplo.com.br`, sem "Abrir conserto".
4. Como `marcela.bastos@exemplo.com.br`: aba Documentos do 1011 (licença com "Anexar renovado" grafite, modal no padrão); "Novo ônibus" (620 px, "Continuar" cinza até os dados estarem certos, cada documento numa faixa cinza e "✓ arquivo anexado"); "⋯" › "Desativar" no 1009 (aviso laranja da linha 302) e no 1010 (sem o aviso); "Importar planilha" (título "Importar planilha da frota", sem barra de passos, "Colunas encontradas" e o resumo em faixas).

**Decisões** (perguntas não bloqueantes decididas pela recomendação do analista)
- **Rota nova** `GET /api/onibus/{id}/problemas` num controller próprio (`frota/internal/ProblemasDoOnibusController`) e a junção em `ProblemasDoOnibus`. As APIs públicas novas são interfaces novas, `ocorrencias.OcorrenciasDoOnibus` (com a descrição e o filtro da manutenção, 023 RN-4, e o status do aviso ligado, 016c RN-13) e `pendencias.AvisosDoOnibus` (todas as situações, por período), com implementações em classes novas: assim não se mexe em `ServicoDeOcorrencias`, `ServicoDePendencias` nem `OnibusController`, que os PRs abertos do Início e da 041 alteram.
- **Aviso ligado a uma ocorrência** que já está na lista não entra de novo: a ocorrência traz o status dele. É o caso do 1009 no seed (o aviso de quebra ligado à OC-0405); sem isso, o selo seria "2" e não "1" (CA-1). Se a ocorrência não aparece para o perfil, o aviso aparece.
- **Aviso cancelado** não entra: a RN-2 não tem pílula para ele, e cancelado é o aviso que não era um problema [HIPÓTESE].
- **90 dias:** do dia de hoje menos 90 em diante, pelo dia em Brasília (a ocorrência de 91 dias atrás fica fora; a de 90 entra).
- **Aba Manutenção:** o custo total (peças + mão de obra) é somado na tela, porque a rota da 024 já devolve as duas partes de cada OS; "—" quando nenhuma das duas foi informada. "a cada …" usa a medida que decide a barra (km ou dias). Os cartões e as linhas do histórico abrem a OS no painel sobre a ficha (o comportamento da 024, que volta para a aba ao fechar), e não em `/manutencao/os/<id>`. "Gerar OS" e "OS-xxxx aberta" (024c RN-4) continuam, discretos, abaixo do texto da direita de cada item do plano: o design não os tem, mas a regra da 024c não muda.
- **Passo Documentos:** o botão vira "✓ arquivo anexado" (verde) e serve para trocar o arquivo; o nome do arquivo fica logo abaixo, em cinza (011c RN-8). O rótulo "Validade" fica só para leitor de tela, como no design.
- **Desativar:** o aviso usa a linha padrão do ônibus (037a); a legenda "Motivo" fica só para leitor de tela.
- **Importação:** o título vem dos textos de cada importação (`titulo`, opcional; sem ele, "Importar planilha"), para a 012b (PR #80) ganhar o desenho com o título dela. As faixas usam os textos que já existiam; "sem data de documento · completar depois" ganhou o rótulo da faixa. As faixas das marcas também filtram a lista (pelas linhas com a marca). Os novos aparecem até 5 na faixa, depois "e mais N". O "×" do cabeçalho saiu (padrão dos modais do design; "Cancelar" e Esc fecham), e a área tracejada não é clicável inteira: o arquivo se escolhe pelo botão "escolha um arquivo", acessível pelo teclado.
- **Tokens novos** em `styles.scss`: o tracejado dos arquivos, o fio da linha do tempo, o texto dos cartões de conserto e o hover dos botões claros.
- **Testes antigos alterados, como a demanda manda:** 024 CA-4 e o polimento (cartões no lugar da tabela de OS), 024c CA-2, CA-4 e CA-12 ("Abrir conserto"), 012 CA-3, CA-6, CA-9 e CA-16 (sem barra, colunas e faixas), 011c RN-10 do passo Documentos, 037b CA-1 (selo em Problemas) e o ponta a ponta do 011c (`cadastro-com-documentos`).

**Comparação visual (CA-13)** — `docs/qa/capturas/037c/`, em 1440×900: `design-*.png` × `app-*.png` para a aba Problemas e a Manutenção do 1009, a aba Documentos e o modal "Anexar documento renovado" do 1011, o painel "Novo ônibus" nos dois passos, o modal "Desativar" do 1009 e a importação nos três passos. O app foi capturado com o seed num dia real, por isso as datas diferem; a importação usou uma planilha CSV pequena, e não a de exemplo da 012. Além das diferenças aceitas, a linha do tempo não tem o custo nem "O sistema percebeu".

**Débitos**
- O PR #80 (012b) e o #82 (033a) mexem no `modal-de-importacao.html` e no `modal-do-documento.scss`: quem mergear depois resolve os conflitos (pequenos; os dois mudam trechos diferentes).
- O SCSS da ficha continua acima do orçamento de aviso do Angular (só aviso no build).

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/037c-onibus-problemas-abas-painel-e-modais-fieis-ao-design.md`.
