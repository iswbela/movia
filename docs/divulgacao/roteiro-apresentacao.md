# Roteiro da apresentação do Movia (PDF)

Versão 0 · 15/10/2026 · rascunho para revisão da Isabela

Este roteiro é a base do PDF de apresentação. Primeiro valida-se a história, página a página. Só depois vem o design.

Marcadores usados (seguem `docs/regras.md`):

- **[FATO]**: está em `docs/contexto.md`, `docs/decisoes.md` ou já funciona no sistema.
- **[HIPÓTESE]**: ainda não foi confirmado com o cliente. Antes de mostrar a terceiros, confirmar ou reescrever como pergunta.
- **[PREENCHER]**: falta um dado que só a Isabela ou o diretor têm.
- **[DECIDIR]**: falta uma decisão de produto ou comercial.

---

## 1. Para que serve este PDF

| | |
|---|---|
| **Objetivo** | Abrir conversas com donos de empresas de fretamento contínuo e convidar as primeiras empresas a usar o Movia, não fechar venda. |
| **Público** | O dono da empresa, que costuma fazer de tudo (operação, manutenção, finanças), é pouco técnico e usa planilha, papel e WhatsApp. Primeiro a Irmãos Lessa, depois os empresários que o diretor conhece. |
| **Como é usado** | (a) **Apresentado**: na tela do notebook ou numa TV, em 10 a 15 minutos, com conversa. (b) **Enviado**: pelo WhatsApp ou por e-mail depois da conversa, e precisa se entender sem quem apresentou. |
| **Pedido final** | Uma conversa de 30 minutos sobre a operação da pessoa. |
| **O que não fazer** | Prometer funcionalidade que ainda não existe como se existisse; mostrar números que não são reais; parecer "mais um ERP". |

**Decisão de formato:** um único PDF serve aos dois usos. Para isso, o **título de cada página é uma frase completa** que já diz a mensagem (quem lê só os títulos entende a história). O que o apresentador fala fica nas notas deste roteiro, não no PDF.

---

## 2. Especificação do PDF

| Item | Especificação |
|---|---|
| Formato | Paisagem 16:9 (1920 × 1080 px ou 338,7 × 190,5 mm). Funciona em tela, TV e celular deitado. |
| Páginas | 14 páginas principais + 1 de apoio (opcional). |
| Fonte | Poppins (ADR-011), **embutida no PDF**. Título 56–64 px semibold; texto 28–32 px; legenda no mínimo 22 px. Nada abaixo disso: o PDF será lido no celular. |
| Cores | Vermelho #E11D2E só para destaque e para o pedido (uma coisa por página); escuro #1F2937 para texto; cinza #E5E7EB para fundos e divisões; branco. |
| Grade | Margem de 96 px; título sempre no mesmo lugar; no máximo 1 ideia e cerca de 30 palavras por página (fora o título). |
| Rodapé | Logo pequeno do Movia + número da página. Sem data no rodapé (a data fica na capa). |
| Telas do sistema | Capturas do **design atual** (projeto Sistema no editor de design), não das exportações antigas em `docs/design/prototipo/`. Captura em 2×, recortada no trecho que importa, com moldura de navegador ou de celular e o selo "dados de exemplo". |
| Dados nas telas | Só os dados fictícios de `docs/design/dados-ficticios.json` (LGPD). Pessoas, placas e contratos sempre fictícios. |
| Links | Contato e WhatsApp clicáveis; QR code na última página. |
| Tamanho do arquivo | Até 10 MB (cabe no WhatsApp sem perder qualidade). Imagens em JPG de boa qualidade ou PNG otimizado. |
| Metadados | Título "Movia: gestão para empresas de fretamento contínuo"; sem nome de autor. |
| Nome do arquivo | `Movia - Apresentacao - 2026-10.pdf` (a versão no nome evita mandar a errada). |

---

## 3. A história em uma linha por página

Quem ler só esta lista deve entender a proposta.

1. Movia: a operação do fretamento contínuo num lugar só.
2. O dia da empresa de fretamento começa antes das 6h, e quase sempre com um imprevisto.
3. Hoje a operação está espalhada entre caderno, planilha, WhatsApp e a cabeça do dono.
4. Cada esquecimento vira ônibus parado, multa ou dinheiro que não entra.
5. O Movia responde uma pergunta só: o que precisa de atenção hoje?
6. Quando algo quebra, o Movia sugere a solução e avisa quem precisa saber.
7. Nenhum vencimento de documento passa sem aviso.
8. O Movia mostra o que aconteceu na cabine quando o motorista cochila ou freia de repente.
9. O WhatsApp continua sendo o canal, agora com mensagens prontas.
10. Feito para fretamento contínuo, com a linguagem de quem opera.
11. Cada empresa vê só os próprios dados, e tudo fica registrado.
12. O que já funciona e o que vem a seguir.
13. Construído junto com quem vive a operação.
14. Vamos conversar 30 minutos sobre a sua operação?

---

## 4. Página a página

Para cada página: **título** (vai no PDF como está), **conteúdo** (o que mais aparece), **visual**, **fala** (só para quem apresenta) e **base** (de onde vem cada afirmação).

### Página 1 · Capa

- **Título:** Movia
- **Subtítulo:** A operação do fretamento contínuo num lugar só.
- **Conteúdo:** logo do Movia; "Gestão inteligente para empresas de transporte." (slogan, ADR-005); mês e ano: "Outubro de 2026".
- **Visual:** foto de um ônibus de fretamento ao amanhecer, ocupando metade da página; logo e título na outra metade, sobre fundo branco.
- **Fala:** "Quero te mostrar uma ideia e, principalmente, ouvir como funciona na sua empresa."
- **Base:** [FATO] nome e slogans (ADR-005). [DECIDIR] foto: a da Irmãos Lessa só com autorização do diretor para uso fora da empresa; senão, foto de banco de imagens com licença comercial.

### Página 2 · O problema, em cena

- **Título:** O dia começa antes das 6h, e quase sempre com um imprevisto.
- **Conteúdo:** uma linha do tempo curta de uma manhã:
  - 05:00 · escala conferida no papel;
  - 06:10 · motorista avisa que o ônibus não pega;
  - 06:15 · ligações para achar outro ônibus e outro motorista;
  - 06:30 · mensagem para o RH do cliente avisando do atraso.
- **Visual:** linha do tempo horizontal com 4 marcos; ícone de celular tocando no marco das 06:10.
- **Fala:** "Isso acontece com você? Quando foi a última vez?" Parar e ouvir. A resposta vale mais que o resto da apresentação.
- **Base:** [HIPÓTESE] a cena vem do roteiro da demo (HANDOFF §10) e do domínio ("o trabalho de verdade está nas exceções"). [PREENCHER] trocar pela manhã real da Irmãos Lessa depois da conversa com o diretor.

### Página 3 · Onde a operação vive hoje

- **Título:** Hoje a operação está espalhada entre caderno, planilha, WhatsApp e a cabeça do dono.
- **Conteúdo:** quatro blocos, cada um com uma frase:
  - **Caderno:** a escala do dia e os recados;
  - **Planilha:** frota, documentos e cobrança;
  - **WhatsApp:** avisos para motoristas e clientes, que se perdem no meio da conversa;
  - **Cabeça do dono:** quem cobre quem, o que vence quando, qual ônibus já deu problema.
- **Visual:** quatro ícones em linha, ligados por setas a um boneco do dono no centro, sobrecarregado.
- **Fala:** "Não é que esteja errado: funciona. O problema é que tudo depende de uma pessoa lembrar de tudo."
- **Base:** [FATO] o diretor faz tudo (operação, manutenção, finanças e contratos) e usa planilha, papel e WhatsApp. [HIPÓTESE] o que fica em cada lugar: confirmar com a pergunta 3 da rodada 1.

### Página 4 · O custo do esquecimento

- **Título:** Cada esquecimento vira ônibus parado, multa ou dinheiro que não entra.
- **Conteúdo:** três cartões:
  - **Documento vencido:** licença, vistoria ou seguro vencido tira o ônibus de circulação;
  - **Motorista irregular:** CNH, curso ou exame toxicológico vencido gera multa e risco;
  - **Viagem fora da cobrança:** viagem extra que não entrou na medição do mês é receita perdida.
- **Visual:** três cartões brancos, cada um com ícone, uma frase e espaço para um número.
- **Fala:** "Já aconteceu de um documento vencer sem ninguém ver? Quanto custou?"
- **Base:** [HIPÓTESE] tipos de documento e de cobrança (HANDOFF §2). [PREENCHER] um caso real com valor, autorizado pelo diretor (pergunta 4 da rodada 1). **Sem números inventados:** enquanto não houver caso real, os cartões ficam sem valor.

### Página 5 · A proposta

- **Título:** O Movia responde uma pergunta só: o que precisa de atenção hoje?
- **Conteúdo:** captura da tela Início ("pontos que precisam de atenção"), com três chamadas:
  - a fila do dia, do mais urgente ao menos;
  - a situação da frota e das viagens;
  - quem é o responsável por cada pendência.
  - Frase de apoio: "Um assistente da operação, não mais um sistema cheio de menus."
- **Visual:** a tela em moldura de navegador ocupando 2/3 da página; três chamadas numeradas ao lado.
- **Fala:** "Você abre e já sabe o que resolver. Não precisa procurar em módulo nenhum."
- **Base:** [FATO] princípio do produto (HANDOFF §3) e ADR-007. A tela Início está em construção no sistema; a captura vem do design. [DECIDIR] a captura depende de aplicar os prompts 1–4 no design, porque a Home v2 ainda tem conteúdo genérico (HANDOFF §8).

### Página 6 · Quando algo quebra

- **Título:** Quando algo quebra, o Movia sugere a solução e avisa quem precisa saber.
- **Conteúdo:** o caso do ônibus 1009 em 4 passos:
  1. **Avisar:** "1009 · quebrou · não roda", em três toques;
  2. **Sugestão:** usar o 1007 nas 3 viagens dele;
  3. **Avisar todo mundo:** mensagem pronta para os motoristas e para o RH do cliente;
  4. **Lembrar:** "3ª pane elétrica do 1009 em 60 dias", com o histórico.
- **Visual:** quatro capturas pequenas da tela Escala, numeradas, da esquerda para a direita. Selo "dados de exemplo".
- **Fala:** "O que hoje leva meia hora de ligação vira um minuto. E o sistema lembra o histórico que ninguém tem tempo de anotar."
- **Base:** [FATO] fluxo que funciona de ponta a ponta no protótipo (HANDOFF §8) e conceito de Pendência (ADR-006). Dados fictícios (personagens do `dados-ficticios.json`). [HIPÓTESE] "meia hora" é estimativa: trocar pelo tempo que o diretor contar ou tirar.

### Página 7 · Prazos

- **Título:** Nenhum vencimento de documento passa sem aviso.
- **Conteúdo:**
  - os documentos que o Movia acompanha: do ônibus (licenciamento, seguro, vistoria, cronotacógrafo) e do motorista (CNH, curso de transporte coletivo, exame toxicológico);
  - aviso antes de vencer, com responsável;
  - exemplo: "Exame toxicológico do Rogério venceu → afastar após a chegada".
- **Visual:** captura da tela Alertas, com o selo "dados de exemplo"; à esquerda, a lista dos documentos com ícones.
- **Fala:** "O sistema olha os prazos todo dia por você."
- **Base:** [FATO] prazos automáticos estão no núcleo do MVP (HANDOFF §7). [HIPÓTESE] a lista de documentos varia por estado e por contrato: ficar no genérico ou confirmar com o diretor.

### Página 8 · Fadiga do motorista

- **Título:** O Movia mostra o que aconteceu na cabine quando o motorista cochila ou freia de repente.
- **Conteúdo:**
  - uma central de eventos de fadiga e direção: cochilo ao volante, uso do celular, bocejos repetidos, freada brusca e descanso curto entre jornadas;
  - cada evento abre com a evidência: o vídeo da câmera da cabine no cochilo e no celular; na freada, mapa, gráfico de velocidade e as câmeras frontal e da cabine sincronizados numa linha do tempo; no descanso curto, a escala;
  - o dono vê o que aconteceu antes de conversar com o motorista ou responder ao cliente.
- **Visual:** captura do detalhe de uma freada brusca (mapa, velocidade e as duas câmeras na linha do tempo), com o selo "dados de exemplo".
- **Fala:** "Quando o cliente liga reclamando de uma freada, você abre o evento e vê exatamente o que aconteceu."
- **Base:** [HIPÓTESE] protótipo da sessão da demanda 045 (protótipo privado da Isabela). Depende de câmera de cabine e telemetria nos ônibus, com fornecedor ainda não definido; hoje o Movia não tem essa integração, e telemetria estava fora do MVP (HANDOFF §3). **Captura:** `capturas/fadiga-freada.png`; a tela está na `main` desde 16/10 (PR #93). Câmera e telemetria reais ainda dependem de fornecedor; a massa usa vídeos de exemplo. Entrar como o diretor da massa local, abrir `/fadiga/819144c2-c105-523e-9882-89ac1a9657c8` (freada brusca de Paulo Barbosa, ônibus 1001, 58 → 6 km/h em 2,1 s) e arrastar a linha do tempo para 0:10. As câmeras levam o selo "Vídeo de exemplo". A lista está em `/fadiga?periodo=7`.

### Página 9 · WhatsApp

- **Título:** O WhatsApp continua sendo o canal, agora com mensagens prontas.
- **Conteúdo:**
  - resumo do dia às 05:00, pronto para compartilhar;
  - mensagem pronta quando a escala muda;
  - aviso ao cliente sem precisar escrever do zero.
  - Frase de apoio: "Ninguém precisa mudar o jeito de conversar com a equipe."
- **Visual:** celular com a conversa do WhatsApp mostrando o resumo das 05:00 (moldura do protótipo).
- **Fala:** "Não vamos tirar o WhatsApp de ninguém. O Movia prepara a mensagem; você só manda."
- **Base:** [FATO] princípio "o WhatsApp é o canal, não o inimigo" (HANDOFF §3). O resumo diário é "desejável" no MVP e funciona por link de compartilhamento, sem integração oficial. **Não prometer envio automático.**

### Página 10 · Feito para fretamento

- **Título:** Feito para fretamento contínuo, com a linguagem de quem opera.
- **Conteúdo:**
  - organizado como o negócio: cliente → contrato → linha → turno → viagem;
  - fala "linha", "turno", "prefixo", "motorista", não "itinerário" e "operador";
  - cada contrato com a sua regra de cobrança: fixo por ônibus, por viagem, por km com mínimo;
  - em seguida: a medição do mês gerada a partir das viagens.
- **Visual:** diagrama simples da cadeia cliente → contrato → linha → turno → viagem → medição, com "medição" em cinza e a etiqueta "em seguida".
- **Fala:** "Não é um sistema de transporte adaptado. Foi pensado para quem leva funcionário de empresa todo dia."
- **Base:** [FATO] cadeia do negócio (HANDOFF §2) e vocabulário (ADR-009). [HIPÓTESE] formas de cobrança: confirmar com a pergunta 5 da rodada 1. A medição é fase 2.

### Página 11 · Segurança e organização

- **Título:** Cada empresa vê só os próprios dados, e tudo fica registrado.
- **Conteúdo:**
  - **Dados separados:** a separação entre empresas é garantida no banco de dados, não só na tela;
  - **Histórico:** quem fez o quê e quando, com o antes e o depois; nada se apaga em silêncio;
  - **Cada um vê o que precisa:** acesso por perfil (diretor, administrativo, tráfego, oficina);
  - **Sem instalar nada:** funciona no navegador, com acesso por usuário e senha.
- **Visual:** quatro ícones com uma frase cada, em grade 2 × 2.
- **Fala:** "Seus dados de clientes e contratos não se misturam com os de ninguém, inclusive dos concorrentes que também usarem o Movia."
- **Base:** [FATO] isolamento entre empresas no banco (ADR-001, ADR-015), histórico (ADR-019), perfis (ADR-012, ADR-021) e "nada se apaga em silêncio" (ADR-010), já implementados. **Não citar backup, disponibilidade ou suporte 24h** enquanto não houver plano (HANDOFF §11).

### Página 12 · O que já funciona e o que vem

- **Título:** O que já funciona e o que vem a seguir.
- **Conteúdo:** três colunas, sem datas:
  - **Já funciona:** Início; Escala do dia com "avisar um problema" e solução sugerida; Viagens; Alertas de vencimento; ônibus, motoristas, clientes e linhas; manutenção; financeiro e medição; relatórios; importar planilha;
  - **Em seguida:** central de fadiga com vídeo da cabine (demanda 045); resumo diário (020);
  - **Depois:** app do motorista; localização da frota pelo rastreador.
- **Visual:** três colunas; a primeira com marca de "pronto" em vermelho, as outras em cinza.
- **Fala:** "Estou construindo junto com quem opera. O que vem primeiro depende do que mais dói na sua empresa."
- **Base:** [FATO] demandas 001 a 007 entregues e 008 a 010 em andamento; escopo em HANDOFF §7. [DECIDIR] atualizar esta página a cada versão do PDF. **Nunca colocar datas de entrega** sem um plano que caiba na agenda de uma pessoa.

### Página 13 · Quem está por trás

- **Título:** Construído junto com quem vive a operação.
- **Conteúdo:**
  - quem desenvolve: sem nome; uma linha sobre quem acompanha de perto a operação de uma empresa de fretamento;
  - empresa-piloto: Irmãos Lessa, [PREENCHER: frase do diretor, se ele autorizar];
  - **Empresas fundadoras:** as primeiras empresas ajudam a definir o produto e têm [DECIDIR: condição, por exemplo preço especial congelado por um período].
- **Visual:** foto da Isabela (opcional) e logo da Irmãos Lessa; bloco destacado para "Empresas fundadoras".
- **Fala:** "Procuro poucas empresas para construir junto. Quem entra agora decide o que vem primeiro."
- **Base:** [FATO] a Irmãos Lessa é cliente-piloto. [DECIDIR] o acordo de piloto ainda não foi formalizado (ADR-002): **não usar nome, logo ou depoimento da Irmãos Lessa fora da empresa sem autorização do diretor por escrito.** Sem autorização, a página fala de "uma empresa-piloto de fretamento contínuo" [PREENCHER a cidade ou região, se fizer sentido].

### Página 14 · Próximo passo

- **Título:** Vamos conversar 30 minutos sobre a sua operação?
- **Conteúdo:**
  - o que acontece na conversa: "Você conta como é o seu dia, eu mostro o Movia com o seu caso";
  - contato: [PREENCHER nome, WhatsApp, e-mail];
  - QR code que abre a conversa no WhatsApp.
- **Visual:** página com fundo vermelho #E11D2E e texto branco, a única assim no PDF; QR code grande.
- **Fala:** marcar a data ali mesmo, se a pessoa topar.
- **Base:** [PREENCHER] contato comercial. [DECIDIR] e-mail com domínio próprio, que depende do registro do domínio (ADR-005, pendente).

### Página de apoio (opcional) · Perguntas frequentes

Só entra no PDF quando ele é **enviado**. Na apresentação, as respostas são faladas.

| Pergunta | Resposta (status) |
|---|---|
| Quanto custa? | Assinatura mensal [DECIDIR o valor ou a faixa]. Recomendação: não colocar preço nesta versão; falar na conversa, depois de entender o tamanho da empresa. |
| Vou ter que digitar tudo? | A ideia é importar a planilha que você já tem [HIPÓTESE: está no núcleo do MVP, mas ainda não existe]. |
| Funciona no celular? | Pelo navegador, sim [PREENCHER: confirmar no sistema]. O app do motorista vem depois. |
| Preciso trocar de rastreador? | Não. Ligar o Movia ao rastreador é um passo futuro. |
| Quem vê os meus dados? | Só as pessoas da sua empresa que você cadastrar, cada uma com o seu perfil. |
| E se eu quiser parar de usar? | [DECIDIR] exportação dos dados ao sair. |

---

## 5. Antes de mostrar o PDF a alguém de fora

- [ ] Conversa com o diretor feita (HANDOFF §10), com as páginas 2, 3 e 4 reescritas a partir das respostas dele.
- [ ] Autorização por escrito do diretor para usar nome, logo, foto e depoimento da Irmãos Lessa.
- [ ] Registro no INPI, domínio e redes verificados (ADR-005).
- [ ] Prompts 1–4 aplicados no design, para a captura da tela Início não mostrar conteúdo genérico.
- [ ] Todas as capturas com o selo "dados de exemplo" e só dados fictícios.
- [ ] Nenhum [HIPÓTESE], [PREENCHER] ou [DECIDIR] restante no texto final.
- [ ] Página 12 atualizada com o que funciona na data do PDF.
- [ ] Lido no celular, deitado e em pé: todo texto legível sem zoom.

## 6. Como o PDF vai ser produzido

1. **Revisão deste roteiro** pela Isabela: títulos, ordem e o que corta.
2. **Capturas:** tirar as telas do design atual (projeto Sistema) em 2× e recortar.
3. **Montagem:** montar as 14 páginas num deck com a identidade do Movia e exportar em PDF.
4. **Teste com uma pessoa de fora** (de preferência alguém do setor): ler só os títulos e contar o que entendeu. Se não souber dizer o que o Movia faz, o título da página 5 precisa mudar.
5. **Versões:** cada envio leva a data no nome do arquivo; a página 12 é atualizada a cada versão.
