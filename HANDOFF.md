# Movia — handoff para o desenvolvimento

> Consolida tudo o que foi decidido na fase de descoberta e protótipo (05–06/10/2026).
> Leia junto com: `docs/regras.md` (regras e fluxo), `docs/contexto.md`, `docs/decisoes.md` e `docs/design/prompts-design.md`.
> **Fato** = confirmado pela Isabela. **[HIPÓTESE]** = ainda não validado com o cliente.

---

## 1. Resumo em 10 linhas

1. **Produto:** Movia, sistema de gestão para empresas de **fretamento contínuo**: transporte diário de funcionários de empresas clientes, sob contrato, em linhas fixas e por turno.
2. **Cliente-piloto:** Irmãos Lessa. O diretor, **Ronaldo Lessa**, é mais velho, pouco técnico, faz tudo sozinho com planilha, papel e WhatsApp e **ainda não sabe do projeto**.
3. **Objetivo:** produto vendável, com assinatura recorrente e multiempresa desde o início. Depois do piloto, oferecer a outros donos de fretamento que ele conhece.
4. **Filosofia:** **assistente operacional, não ERP.** A home responde "o que precisa de atenção hoje?".
5. **Conceito central:** a **Pendência**, que é um problema ou um prazo, com responsável, status e histórico. Alertas e Escala são formas diferentes de ver essas pendências.
6. **O que faz largar o papel:** o sistema **sugere a solução** (quem cobre, qual ônibus, que mensagem mandar), **lembra o histórico** ("3ª pane do 1009 em 60 dias") e **avisa por WhatsApp**.
7. **Protótipo:** feito no editor de design. Algumas páginas existem, e outras têm prompts prontos (ver §8).
8. **Ainda não houve conversa com o diretor.** O protótipo serve para abrir essa conversa, e o escopo final do MVP depende dela.
9. **Desenvolvedora:** Isabela, solo, Java/Spring, com emprego e faculdade. Quer consolidar backend com o projeto.
10. **Fluxo de desenvolvimento:** três agentes (`analista` → `dev` → `qa`), descritos em `docs/regras.md`.

---

## 2. Contexto do negócio

### Fatos

- **Fretamento contínuo:** cliente → contrato → linhas (pontos de embarque em ordem) → turnos → viagens (ida leva quem entra no turno; volta traz quem sai).
- **O diretor faz tudo:** operação, manutenção, finanças e contratos.
- **A Irmãos Lessa é piloto, não molde:** o que for específico dela vira configuração por empresa ou contrato.
- **Cobrança recorrente** (assinatura).
- A Isabela tem acesso à empresa, inclusive nos fins de semana, para observar a operação.
- O diretor conhece outros empresários de fretamento.

### O que ainda não sabemos (perguntas da rodada 1, sem resposta)

1. Tamanho: ônibus, micros e vans; motoristas; equipe de escritório e oficina; clientes; cidades; se há linhas intermunicipais ou interestaduais.
2. Como é um dia normal: quem monta a escala, como avisa e o que acontece quando um motorista falta ou um ônibus quebra.
3. Ferramentas que usa hoje (planilha, WhatsApp, algum sistema, contador), se tem rastreador e se os motoristas têm celular com internet.
4. A maior dor e um caso recente de prejuízo.
5. Como cobra os clientes e o que os clientes exigem (relatórios, idade máxima da frota etc.).
6. Contatos de outros donos de fretamento: que sistema usam e se aceitariam conversar.

### Hipóteses de domínio (o protótipo foi montado sobre elas)

- **[HIPÓTESE]** Documentos com validade:
  - do veículo: CRLV, seguro APP/RC, licença/vistoria de fretamento (órgão estadual, ex.: DER-MG; interestadual, ANTT), aferição do cronotacógrafo;
  - do motorista: CNH D/E, curso de transporte coletivo, exame toxicológico;
  - da empresa: certidões (CND, CRF/FGTS, CNDT) e alvará.
- **[HIPÓTESE]** O contrato define: turnos, dias de operação, forma de cobrança (fixo por veículo, por viagem, por km com mínimo), tolerância de atraso, glosas (viagem não realizada, atraso), idade máxima do veículo, ar-condicionado e reajuste anual (IPCA/INPC).
- **[HIPÓTESE]** Na rotina, linha, turno e motorista são quase fixos. **O trabalho de verdade está nas exceções** (falta, quebra, atraso, extra).
- **[HIPÓTESE]** Jornada do motorista conforme a Lei 13.103/2015, com limite semanal configurável.
- **[HIPÓTESE]** Equipe "Júlio Ramos (tráfego)" e "Edson Pires (manutenção)": **foram inventados para o protótipo.** Validar quem realmente ajuda o diretor.
- **[HIPÓTESE]** Tamanho simulado: 18 veículos, cerca de 31 motoristas, 5 clientes, 12 linhas, 53 viagens por dia.

---

## 3. Visão e princípios do produto

- **Responder primeiro "o que precisa de atenção hoje?"**, não "qual módulo você quer abrir?".
- **Esconder a complexidade:** o caminho é "Ônibus 1009 precisa de atenção → por quê? → quebrou → usar o 1007", e não "Manutenção → OS → Veículo → Status".
- **Unificar em vez de multiplicar módulos:** pneu furado, ar-condicionado, motorista faltou, precisa abastecer e documento vencendo são todos **Pendências**.
- **Rico, mas verdadeiro.** O protótipo e o produto não devem ser "secos". A tela pode ser cheia, desde que cada elemento fale da operação dele. É proibido usar conteúdo de outro negócio ou números que se contradizem entre telas.
- **O WhatsApp é o canal, não o inimigo:** prévia de mensagem pronta para motoristas, para o cliente e para o responsável, e resumo diário.
- **Nada se perde:** o que já aconteceu é corrigido ou cancelado com motivo e histórico, nunca apagado em silêncio.
- **Linguagem do dono:** "linha", "turno", "prefixo", "ônibus", "motorista", "problema", "conserto". Evitar "itinerário", "operador" e "OS" sem explicação.
- **Fora do MVP:** GPS, IoT, telemetria, integração contábil, IA complexa e APIs de frota (só como futuro).

---

## 4. Decisões tomadas (detalhe em `docs/decisoes.md`)

| # | Decisão |
|---|---|
| ADR-001 | Multiempresa desde o primeiro dia (`empresa_id` + isolamento no banco) |
| ADR-002 | Irmãos Lessa é piloto, não molde. Pagamento recorrente. Acordo formal ainda pendente |
| ADR-003 | Design antes do código: protótipo no editor de design para a conversa de descoberta |
| ADR-004 | **Stack:** Angular + Spring Modulith + PostgreSQL/RLS + Flutter (fase 2). Ver §9 e `docs/PROMPT-DEV.md` |
| ADR-005 | Nome do produto: Movia (registro no INPI e domínio ainda a verificar) |
| ADR-006 | **A Pendência é a entidade central** (problema ou prazo). Alertas e conflitos da Escala são visões dela |
| ADR-007 | A home mostra a fila "pontos que precisam de atenção". A saudação "Bom dia, Ronaldo Lessa." e a foto do ônibus ficam |
| ADR-008 | Viagens é um módulo próprio, fora do submenu de Operação |
| ADR-009 | Cadastros: Ônibus (completo) · Motoristas · Clientes e linhas. Usuários vai para Configurações |
| ADR-010 | O que tem histórico não é apagado: ônibus é desativado; viagem passada é excluída só com motivo e rastro |
| ADR-011 | Identidade visual Movia (Poppins, vermelho #E11D2E) e design como referência visual |
| ADR-012 | Seleção de empresa após o login só para quem acessa mais de uma; senão, entra direto |
| ADR-013 | Mapa da frota com posições fictícias; sem rastreador no MVP |
| ADR-014 | Maven como ferramenta de build do backend |
| ADR-015 | Contexto de empresa no banco por `movia.empresa_atual()` e listagem privilegiada por função |
| ADR-016 | Identidade global do usuário sem RLS, fechada para a aplicação; acesso por vínculo com RLS |
| ADR-017 | Sessão no servidor com cookie HttpOnly (10 h sem uso; 30 dias com "Lembrar de mim") |
| ADR-018 | Angular CDK com componentes próprios sobre os tokens da marca |
| ADR-019 | Auditoria em tabela própria: histórico imutável por empresa, com motivo e acessos |

---

## 5. Modelo de domínio (conceitual)

Toda entidade de negócio tem `empresa_id` e campos de auditoria.

```
Empresa (tenant)
 ├─ Usuario (perfil: diretor | administrativo | trafego | manutencao | motorista | cliente)
 ├─ Cliente (contato a avisar, exigências)
 │   └─ Contrato (vigência, turnos, dias, cobrança, tolerância, glosas, idade máx., reajuste)
 │       └─ Linha (código, nome, km, duração, pontos ordenados, veículo padrão, motorista padrão por turno)
 │           └─ PontoEmbarque (ordem, nome, minutos antes da chegada, lat/lng opcional)
 ├─ Veiculo (prefixo, placa, tipo ônibus/micro/van, modelo, carroceria, ano, lugares,
 │           ar-condicionado, acessibilidade, km atual, consumo de referência,
 │           status derivado, ativo/desativado, fotos)
 ├─ Motorista (CNH/categoria, status, jornada da semana)
 ├─ Documento (dono: veículo | motorista | empresa | contrato; tipo; validade; arquivo)
 ├─ Viagem (data, linha, turno, sentido, tipo regular/extra, horários previstos e reais,
 │          veículo, motorista, passageiros previstos/embarcados, status, atraso,
 │          trechos[] quando troca de veículo no meio)
 ├─ Pendencia ★ (tipo: problema | prazo; categoria; origem: manual | regra | conflito;
 │               alvo: veículo | motorista | viagem | contrato | empresa; impede rodar?;
 │               responsável (papel/pessoa); prazo; status; histórico)
 ├─ OrdemServico (conserto/preventiva ligada a uma Pendencia; oficina; custos; retrabalho)
 ├─ PlanoPreventivo (item, intervalo em km e/ou dias, último/próximo)
 ├─ Abastecimento (litros, valor, km) → consumo
 ├─ Mensagem (prévia/envio para motorista, cliente ou responsável; canal)
 ├─ Multa (fase 2) · Medicao (fase 2)
 └─ Historico/Auditoria (quem, quando, entidade, campo, antes → depois, motivo)
```

**Status derivados:**

- **Veículo:**
  - `pronto` (disponível);
  - `em_viagem`;
  - `na_oficina`: pendência que impede rodar ou OS em execução;
  - `parado_documento`: documento obrigatório vencido.
- **Motorista:**
  - `pode_dirigir`;
  - `nao_pode_ser_escalado`: documento obrigatório vencido.

---

## 6. Regras de negócio consolidadas

1. **Severidade dos prazos:**
   - **vencido** (vermelho);
   - **crítico** ≤15 dias (laranja);
   - **atenção** ≤30 dias, preventiva próxima ou jornada acima do limite (amarelo);
   - **planejamento** >30 dias ou sem data, como renovação de contrato, idade do veículo e consumo (cinza-azulado).

   As faixas são configuráveis por empresa.
2. **Indisponibilidade:** veículo com documento obrigatório vencido ou com pendência que impede rodar, e motorista com documento obrigatório vencido, **não entram em nova viagem**. As viagens em que já estavam viram **conflito bloqueante** na Escala.
3. **Conflitos da Escala:** veículo indisponível, documento vencido, sobreposição de horário e jornada acima do limite são bloqueantes. Idade do veículo próxima do limite é aviso.
   - Escala de **hoje**: as trocas são enviadas aos afetados com "Enviar alterações". Um conflito pendente não impede enviar as outras trocas.
   - Escala de **amanhã**: só é publicada sem bloqueantes.
4. **Motorista com documento vencido dirigindo agora:** não se troca motorista no meio do trajeto. A ação é "Afastar após a chegada" e trocar as viagens seguintes.
5. **Sugestão de substituto:** livre no horário, tipo compatível (capacidade), documentos em dia, dentro da idade máxima e do ar-condicionado exigidos pelo contrato, e **pronto** (na garagem, abastecido). Mostrar sempre o motivo.
6. **Status da viagem:** Programada → Em andamento → Concluída. Programada → Cancelada (motivo) ou Não realizada (motivo; gera glosa se o contrato prevê). Atraso é um selo sobre o status, não um status. Atraso acima da tolerância do contrato conta para glosa.
7. **Edição e remoção de viagens:**
   - **Marcadas:** edição completa; cancelar com motivo; excluir (criada por engano) com confirmação.
   - **Já aconteceram:** só correções, com motivo. Excluir pede motivo, confirmação dupla e deixa rastro. O sistema sugere "Marcar como não realizada" no lugar.
   - Mudança em mês com medição já enviada mostra aviso.
8. **Transições de OS:**
   - aberta → em_diagnóstico | em_execução | cancelada;
   - em_diagnóstico → aguardando_peça | em_execução | cancelada;
   - aguardando_peça → em_execução | cancelada;
   - em_execução → aguardando_peça | concluída;
   - concluída → em_diagnóstico (reabrir marca **retrabalho**).

   Concluir exige custo de peças, mão de obra e km.
9. **Preventiva** por km e/ou por tempo. O km vem do abastecimento ou da atualização manual. "Faltam X km" e "vencida há X km".
10. **Ônibus:** com histórico, é **desativado** (vendido, sucata, devolvido), nunca excluído. Excluir só se não houver viagem nem manutenção.
11. **Multa (fase 2):** o motorista sugerido é quem estava escalado naquele veículo entre 30 min antes da saída e 30 min depois da chegada.
12. **LGPD:** CPF, CNH, RENAVAM e chassi mascarados por padrão; "mostrar" fica registrado. O passageiro aparece só com nome e matrícula. Exame toxicológico é dado sensível.
13. **Auditoria:** viagem, OS, pendência, contrato, veículo e medição registram quem, quando e antes → depois.
14. **Formatos pt-BR:** dd/mm/aaaa, 24h, R$ 1.234,56, km com ponto de milhar, placa Mercosul.

---

## 7. Escopo priorizado

> O escopo final do MVP depende da conversa com o diretor. Os itens marcados como "núcleo" são seguros em qualquer cenário.

### MVP

| Item | O que faz | Núcleo? |
|---|---|---|
| Multiempresa + login + perfis + auditoria | Base de tudo | Sim |
| **Cadastro de Ônibus** | Lista com filtros, ficha com abas (Resumo, Documentos, Manutenção, Problemas, Viagens, Custos), novo em 3 passos, editar, desativar | Sim |
| **Importar planilha** | Carga inicial sem digitar tudo (resposta a "quem coloca isso no sistema?") | Sim |
| Motoristas (documentos e estado) | É daqui que saem os alertas de CNH, exame e curso | Sim |
| Clientes e linhas (leve) | Contato a avisar, exigências, pontos, turnos, veículo e motorista padrão | Sim |
| **Pendências + "Avisar um problema"** | Avisar em 3 toques → **solução sugerida** → responsável → resolver → histórico | Sim |
| **Prazos automáticos** | Agendador diário gera pendências a partir das validades e do plano preventivo | Sim |
| **Escala do dia** | Gerada a partir da escala padrão das linhas; conflitos; trocar; enviar alterações (prévia do WhatsApp) | Sim |
| **Viagens (CRUD)** | Abas Já aconteceram / Hoje / Marcadas; filtros; criar, ver, editar, cancelar/excluir | Sim |
| **Home "pontos que precisam de atenção"** | Fila do dia, situação, diário de hoje, notificações, atalhos | Sim |
| Resumo diário | E-mail às 05:00 + link para compartilhar no WhatsApp (sem API) | Desejável |
| "O sistema percebeu" | Regras simples: paradas repetidas, consumo fora do normal, atrasos concentrados | Desejável |

### Fase 2

- Medição mensal por contrato (glosas, abono, PDF, status até "faturada"): é o caminho do dinheiro.
- Relatório ao cliente em 1 clique (pontualidade e ocorrências).
- Abastecimento e consumo completos; custo por veículo e por km.
- Link ou app do motorista: checklist, embarque, "avisar problema" com um toque, funcionando sem internet.
- Multas e indicação de condutor; jornada detalhada.
- Portal do cliente (aprovar medição).

### Futuro

- Rastreador/GPS e link "onde está meu fretado".
- WhatsApp como **entrada** (mensagem vira pendência) e API oficial.
- Nota fiscal, integração contábil, rentabilidade por contrato e IA.

---

## 8. Estado do protótipo (editor de design)

**Referência atual (ADR-011):** dois projetos no editor de design, o do sistema e o do login. O design vale sobre esta diretriz em caso de divergência visual. Exportação antiga em `docs/design/prototipo/`.

**Diretriz visual:**

- fonte **Poppins**; paleta da marca Movia (vermelho #E11D2E, escuro #1F2937, cinza #E5E7EB, branco), aplicada como no design;
- fundo cinza-claro e cartões brancos arredondados;
- status sempre com cor + ícone + texto; texto de no mínimo 14 px;
- logo e foto reais da Irmãos Lessa, selo "dados de exemplo";
- **busca, filtros e tabela seguem o padrão da página Viagens em todo o sistema.**

| Página | Situação |
|---|---|
| **Home v2** | Existe. Ainda tem conteúdo genérico (SP→BH, caminhão VW, Cliente ABC), cartões de módulo e números divergentes. **Prompts 1–4** de `prompts-design.md` corrigem: fila de pendências, diário de hoje, notificações reais, "O sistema percebeu" e o resumo no WhatsApp |
| **Alertas** | Boa: linguagem simples, filtros por gravidade, Anexar com nova validade, Adiar e Desfazer. Falta escolher responsável, os links de ação estão mortos e não está no menu |
| **Escala** | Fluxo do 1009 funciona de ponta a ponta (sugestão → confirmar → prévia do WhatsApp → enviar). Outros conflitos são só texto; o quadro de 1.700 px usa 11 px de fonte; o texto do toxicológico diverge da página de Alertas (prompt 1 corrige) |
| **Viagens** | Prompt pronto (§B do arquivo de prompts) |
| **Cadastros / Ônibus** | Prompt pronto (§C). Motoristas e Clientes e linhas ficam com estado vazio "vamos montar juntos" |
| Relatórios, Painel v2, Motorista, Fluxo2, Fluxo4 | Existem, fora do roteiro principal da demo. O prompt 5 adiciona "Enviar relatório ao cliente" |

**Dados fictícios de referência:** `docs/design/dados-ficticios.json` (gerado e validado por script).

- **Relógio:** terça, 06/10/2026, 06:40.
- **Personagens:**
  - 1009 quebrado na linha 302, coberto pelo 1007;
  - Rogério Campos com exame toxicológico vencido;
  - Paulo Barbosa em conflito de horário com a van 1016;
  - Thiago Santos, motorista da linha 401;
  - folguistas Adriano Gomes e Anderson Rodrigues.
- **Setembro/2026:** 1.379 de 1.384 viagens realizadas, pontualidade de 99,1%, 13 atrasos, 10 extras.

**Pendências de consistência** que o desenvolvimento também deve evitar:

- um único número de viagens em andamento em todas as telas;
- o mesmo texto e a mesma cor para documento vencido em todas as telas;
- o contador do sino calculado a partir dos dados.

---

## 9. Arquitetura (ADR-004, decidida)

Angular + Spring Boot (monólito modular com Spring Modulith) + PostgreSQL/PostGIS com RLS + Flutter (app do motorista, fase 2). Os módulos, o isolamento entre empresas, as convenções e o que preparar para a fase 2 estão em **`docs/PROMPT-DEV.md`**: é o prompt de contexto do agente de desenvolvimento.

- **Não fazer agora:** microsserviços, mensageria externa, GPS/rastreamento, IA, integração bancária e emissão fiscal.

---

## 10. Roteiro da demo e da conversa com o diretor

**Antes:**

- avisar que é um rascunho e que você quer a opinião dele, para ele não se sentir avaliado;
- clicar em "Reiniciar demo";
- deixar ele no controle do mouse ou do celular.

**História (5 minutos, às 06:40):**

1. *"O motorista acabou de ligar: o 1009 não pega."*
2. Home: "3 pontos precisam de atenção".
3. "Avisar um problema": 1009 · quebrou · não roda.
4. Solução sugerida: usar o 1007 nas 3 viagens, com prévia do WhatsApp para os motoristas e o RH da Ferrovale → enviar.
5. A Home mostra "Resolvido hoje" e o conserto com a Oficina.
6. "O sistema percebeu": 3ª pane elétrica do 1009 em 60 dias, com o histórico.
7. Um prazo: o exame do Rogério → "Afastar após a chegada".
8. O resumo das 05:00 na moldura do WhatsApp.

**Depois, só perguntar sobre o passado:**

- "Quando foi a última vez que isso aconteceu? Como você soube? Pra quem ligou? Avisou o cliente? Onde anotou?"
- "Quem te ajuda nisso hoje?" (valida os papéis de Tráfego e Oficina)
- "Você usa mais o computador ou o celular?"
- Uma tarefa prática: "O motorista faltou às 5h, o que você faz?"

**Anotar em três colunas:** o que ele reconheceu · o que corrigiu · o que pediu.

**Pedir:** a planilha atual e um print do grupo de WhatsApp da última semana, anonimizados.

**Critério para mudar de rumo:** se a resposta para quase tudo for "resolvo no WhatsApp em 1 minuto", testar a hipótese de **WhatsApp como entrada** antes de construir mais telas.

---

## 11. Riscos e pontos em aberto

- **Feedback gentil:** o cliente é da família. Medir uso real (abriu sozinho por 2 semanas?), não elogio. Validar com 2 a 3 outros donos antes de generalizar.
- **Quem coloca o dado:** sem importar a planilha e sem um "avisar problema" rápido, o sistema nasce vazio.
- **Acordo com o diretor:** piloto, cliente ou sócio; preço; suporte; o que acontece se não der certo. Pendente.
- **Responsabilidade:** um alerta que falha pode gerar multa ou ônibus parado. Backups, monitoramento do agendador e suporte precisam de plano.
- **Capacidade:** dev solo. Manter as demandas em até ~3 dias cada e cortar sem dó.
- **Pesquisa de mercado:** não feita (a busca na web estava indisponível na sessão). Fazer antes de definir preço e posicionamento.

---

## 12. Próximos passos

1. **Antes de codar:** aplicar os prompts do editor de design (ordem em `docs/design/prompts-design.md`) e fazer a conversa com o diretor (§10).
2. **Stack decidida** (ADR-004). Contexto do agente de desenvolvimento: `docs/PROMPT-DEV.md`.
3. **Primeiras demandas** (o agente `analista` escreve cada uma em `docs/demandas/`):

| # | Demanda | Tamanho |
|---|---|---|
| 001 | Esqueleto: backend, frontend, docker compose, multiempresa com RLS, teste de isolamento, Spring Modulith e CI | M |
| 002 | Login e perfis + telas de login, seleção de empresa e carregamento (projeto "Movia Login") | M |
| 003 | Auditoria: histórico imutável por empresa, motivo obrigatório e registro de acessos | M |
| 004 | Casca do sistema: menu lateral e topo | P |
| 005 | Ônibus: lista com busca, filtros e ordenação (+ seed da frota) | M |
| 006 | Ônibus: ficha, novo, editar, desativar/reativar e histórico (só administradores alteram) | M |
| 007 | Admin da empresa e admin do sistema (acesso a todas as empresas ativas) | P |
| 008 | Usuários: lista de quem acessa a empresa e cadastro em uma ou mais empresas, com senha provisória | M |
| 009 | Usuários: troca da senha provisória no primeiro acesso e nova senha provisória | P |
| 010 | Usuários: editar perfil e empresas, desativar e reativar o acesso com motivo e histórico | M |
| 011a | Documentos do ônibus com validade, anexo e "Parado (documento)" | M |
| 011b | Documentos do motorista, laudo protegido e "Pode dirigir" | M |
| 011c | RENAVAM e chassi e passo Documentos no cadastro | M |
| 012 | Importar planilha de ônibus e documentos | P |
| 013 | Motoristas (cadastro e estado) | P |
| 014 | Clientes, contratos (leve) e linhas com escala padrão | M |
| 015 | Escala do dia gerada + conflitos + troca + prévia de mensagem | G |
| 016 | Pendências + "Avisar um problema" + solução sugerida + responsável + histórico | G |
| 017 | Agendador de prazos (vencimentos e preventiva) gerando pendências | M |
| 018 | Viagens: CRUD com abas e filtros | M |
| 019 | Home "pontos que precisam de atenção" | M |
| 020 | Resumo diário por e-mail + link de WhatsApp ([demanda](docs/demandas/020-resumo-diario-por-email-e-link-para-whatsapp.md)) | P |
| 021 | Bloqueio por tentativas erradas de login (5 falhas seguidas no mesmo e-mail bloqueiam por 15 minutos) | P |

Tamanhos: P até 1 dia · M de 2 a 3 dias · G deve ser quebrada em duas demandas.

**Ordem sugerida (08/10/2026):** 006 → 007 → 013 (013a e 013b) → 008 → 009 → 010 → 011 em diante. A Isabela quer seguir com a 006 primeiro. A 007 vem antes dos usuários porque a 008 usa o admin do sistema. A 013 subiu na fila porque os documentos do motorista (011) precisam do motorista cadastrado, e foi dividida em 013a (lista, ficha e dados sensíveis) e 013b (novo, editar, desativar e histórico), M cada. A 008 e a 009 juntas são o mínimo para cadastrar pessoas reais, e o bloqueio por tentativas de login (021, 002 P-3, com a 021-b) entra em paralelo às demais e precisa estar concluído antes do uso real.

O antigo item "001 Esqueleto" passava de 3 dias e foi dividido nas demandas 001 a 003 (07/10/2026). Os demais itens só foram renumerados.

O antigo item "004 Cadastro de ônibus" também passava de 3 dias e foi dividido nas demandas 004 a 006 (07/10/2026). Os itens seguintes subiram dois números. As demandas 001 a 003 citam a numeração anterior: lá, "004" corresponde às demandas 005 e 006 (ônibus e histórico na tela), e "013" corresponde à 019 (Home), já com a renumeração de 08/10/2026.

Em 08/10/2026, entraram as demandas 007 a 010 (administradores e usuários), pedidas pela Isabela, e os itens a partir de Documentos subiram quatro números. A 006 já usa a numeração nova. As demandas 004 e 005 citam a numeração anterior: lá, 007 → 011 (Documentos), 008 → 012 (Importar planilha), 010 → 014 (Clientes e linhas), 011 → 015 (Escala), 012 → 016 (Pendências), 014 → 018 (Viagens) e 015 → 019 (Home).

**Demandas futuras ainda sem número** (registradas nas notas das demandas 004 a 006):
- casca de celular (barra inferior);
- exportar listas em Excel e PDF;
- fotos do ônibus;
- excluir ônibus sem viagem nem manutenção;
- "Desfazer" nos avisos de rotina;
- manutenção (plano preventivo e OS).

**Demandas futuras ainda sem número** (registradas nas notas das demandas 007 a 010):
- bloqueio por tentativas erradas de login (002, P-3): agora é a demanda 021. O desbloqueio manual por um administrador e o aviso por e-mail ao dono da conta ficaram fora dela e continuam sem número (021, P-3 e P-5);
- tela para dar e retirar a marca de admin do sistema (007, P-3);
- tela de "Acessos" para o diretor ver quem entrou na empresa, inclusive a equipe Movia (003);
- convite e redefinição de senha por e-mail (008, P-2);
- "Alterar minha senha" no menu do topo (009, P-3).

---

## 13. Índice de artefatos

| Arquivo | Conteúdo |
|---|---|
| `docs/regras.md` | Regras e fluxo de trabalho |
| `docs/contexto.md` | Fatos, hipóteses e perguntas em aberto |
| `docs/decisoes.md` | ADRs |
| `docs/demandas/_modelo.md`, `000-prototipo-de-design.md` | Modelo de demanda e demanda do protótipo |
| `docs/demandas/001-esqueleto-multiempresa-rls.md`, `002-login-perfis-selecao-empresa.md`, `003-auditoria.md` | Primeiras demandas de desenvolvimento (esqueleto, login e auditoria) |
| `docs/demandas/004-casca-menu-lateral-e-topo.md`, `005-onibus-lista-busca-filtros.md`, `006-onibus-ficha-novo-editar-desativar.md` | Casca do sistema e cadastro de ônibus (lista; ficha, novo, editar, desativar e histórico) |
| `docs/demandas/007-admin-da-empresa-e-admin-do-sistema.md`, `008-usuarios-lista-e-cadastro-em-varias-empresas.md`, `009-usuarios-primeiro-acesso-e-nova-senha-provisoria.md`, `010-usuarios-editar-desativar-reativar-acesso.md` | Administradores (da empresa e do sistema) e cadastro de usuários em Configurações |
| `docs/demandas/021-bloqueio-por-tentativas-de-login.md` | Bloqueio da entrada por tentativas erradas de login (obrigatória antes do uso real) |
| `docs/design/PROMPT-DESIGN.md`, `PROMPT-DESIGN-v1.md` | Prompts originais do protótipo (completo e enxuto) |
| `docs/design/prompts-design.md` | **Prompts das rodadas de ajuste:** Home (1–5), Viagens, Cadastros |
| `docs/design/dados-ficticios.json`, `dados-ficticios-design.json` | Massa de dados fictícios (completa e reduzida) |
| `scripts/gerar_dados_ficticios.py`, `validar_dados.py`, `montar_prompt_design.py` | Geração, validação e montagem |
| `docs/revisao/briefing-conselho-prototipo.md`, `respostas-anonimas-conselho.md` | Revisão do protótipo pelo conselho |
