---
id: 020
titulo: Receber às 05:00 o resumo do dia por e-mail e compartilhá-lo no WhatsApp por um link que expira
status: concluida
prioridade: MVP
depende_de: [008, 019a, 015a, 023]
telas: ["prompts-design.md A4 'Resumo do dia no WhatsApp' (mensagem das 05:00, 'Abrir o painel →', 'Horário e assuntos são configuráveis')", "PROMPT-DESIGN A1 Painel do dia (faixa 'Precisa de você agora' e cartões) e A9 ('quem recebe (app, e-mail, WhatsApp)')", "docs/design/prototipo/Alertas.dc.html (quadro 'Quem recebe os avisos': Ronaldo Lessa 'sistema · e-mail · WhatsApp', Júlio Ramos 'sistema', Edson Pires 'sistema · só frota')"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 020 — Receber às 05:00 o resumo do dia por e-mail e compartilhá-lo no WhatsApp por um link que expira

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
O diretor começa o dia antes das 6h e usa muito o celular (PROMPT-DESIGN §1 e A1, hipótese "o diretor abre isto todo dia antes das 6h"). Hoje ele só sabe o que precisa de atenção se abrir o Movia. O HANDOFF põe no MVP, como desejável, o "Resumo diário: e-mail às 05:00 + link para compartilhar no WhatsApp (sem API)" (§7), e o roteiro da demo termina com "o resumo das 05:00 na moldura do WhatsApp" (§10, item 8). O design (prompts-design A4) mostra a mensagem: "Bom dia, Ronaldo! Resumo de terça, 06/10: • 53 viagens hoje… Abrir o painel →".

O conteúdo já existe: é o Início (019a, ADR-027), com "Precisa de você agora" (documento vencido, conflitos da escala, quebra, pendências) e os cartões. Esta demanda **não cria regra nova de atenção**: ela fotografa o Início de cada perfil às 05:00 e o entrega por e-mail, com um link público, assinado e com prazo, que a pessoa pode mandar no WhatsApp.

O Movia não tem API de WhatsApp (HANDOFF §7, Futuro). Como na 015c, o sistema monta o texto e o link, e a pessoa escolhe o contato e envia.

## Objetivo
Às 05:00, quem tem o resumo ligado recebe por e-mail o que precisa de atenção na empresa dele hoje, com os mesmos números do Início. Pelo botão "Compartilhar no WhatsApp", ele manda esse resumo a outra pessoa por um link que abre sem login e vale até o fim do dia.

## Histórias
- Como diretor, quero receber às 5h um e-mail com o que precisa de mim hoje, para saber se o dia está sob controle antes de sair de casa.
- Como diretor, quero mandar esse resumo no WhatsApp para o meu sócio ou para o tráfego sem copiar nada à mão.
- Como tráfego, quero ligar o resumo para mim, porque trabalho de madrugada e quero ver os conflitos da escala antes de chegar.
- Como qualquer pessoa da equipe, quero desligar o resumo quando não me serve, sem pedir a ninguém.

## Regras de negócio
"D" é o dia de hoje em `America/Sao_Paulo`. Horários em 24 h e datas em dd/mm/aaaa (ou "terça, 06/10" no assunto e no título).

**Quem recebe**
- **RN-1 Destinatários.** Recebe o resumo de uma empresa quem tem **vínculo ativo** nela, com perfil da gestão (administrador, diretor, administrativo, tráfego, manutenção) e com o resumo **ligado** nessa empresa. O e-mail é o da conta (o mesmo do login). Não recebem nunca:
  - motorista e cliente (não entram na gestão, `Perfil.acessaGestao`);
  - o admin do sistema (equipe Movia), que entra pela marca e não tem vínculo (ADR-021);
  - quem tem vínculo inativo (010) e empresa inativa (o job só percorre as ativas, `ExecutorPorEmpresa`).

  Quem tem vínculo em duas empresas recebe um e-mail por empresa, cada um com a sua escolha. _(fonte: 008, ADR-016, ADR-021; perfis: PROMPT-DESIGN §3)_
- **RN-2 Ligado por padrão.** O resumo começa **ligado** para administrador e diretor e **desligado** para administrativo, tráfego e manutenção. Cada pessoa liga ou desliga para si mesma (RN-3). _(fonte: Alertas.dc.html, "Quem recebe os avisos": só o diretor recebe por e-mail; administrador: [HIPÓTESE]; ver P-1)_
- **RN-3 Ligar e desligar.** O menu do usuário no topo da casca (004) ganha o item "Resumo diário por e-mail" com um interruptor, que vale para a empresa da sessão. Abaixo dele: "Às 05:00, com o que precisa de atenção hoje." Ao mudar, aparece o aviso "Resumo diário ligado." ou "Resumo diário desligado.". A escolha:
  - é da própria pessoa: ninguém liga ou desliga o resumo de outra pessoa, nem o administrador [HIPÓTESE];
  - fica gravada por pessoa e empresa, isolada por empresa (RLS);
  - entra no histórico da empresa (RN-13).

  O rodapé do e-mail diz: "Não quer mais receber? No Movia, abra o menu com o seu nome e desligue 'Resumo diário por e-mail'." com o link para o Início. _(fonte: pedido da Isabela "com opção de sair"; texto: [HIPÓTESE])_

**O que vai no resumo**
- **RN-4 Fotografia do Início.** Às 05:00, para cada empresa ativa e cada perfil que tem pelo menos um destinatário, o sistema monta o Início **daquele perfil** (as mesmas contribuições do `GET /api/inicio`, ADR-027) e guarda essa fotografia do dia. O resumo tem, nesta ordem:
  1. **Precisa de você agora:** todos os itens que o perfil vê, na mesma ordem e com os mesmos rótulos e textos do Início (com a exceção da RN-6). Sem itens: "Nada precisa de você agora." [HIPÓTESE];
  2. **Hoje:** o número principal e os detalhes dos cartões **Viagens de hoje**, **Frota**, **Motoristas** e **Alertas** que o perfil vê, cada um numa linha com o título e os números escritos como no Início (ex.: "Frota: 15 de 18 aptos · 2 na oficina · 1 parado por documento").

  Ficam fora: cartões "Em breve", "Em viagem agora" (às 05:00 não diz nada) e os cartões de dinheiro (Mês anterior e Próximos 30 dias), mesmo para quem os vê, porque o e-mail e o link saem do sistema [HIPÓTESE; ver P-3]. Os números são os do instante da fotografia: um único número em todas as telas (HANDOFF §8, "pendências de consistência"). _(fonte: prompts-design A4; ADR-027; HANDOFF §8)_
- **RN-5 Perfil manda no conteúdo.** Cada pessoa recebe a fotografia do perfil dela: a manutenção não recebe a parte de Motoristas nem os itens de motorista (019a, RN-3); o tráfego não recebe dinheiro (já está fora pela RN-4). _(fonte: 019a, RN-3; Alertas.dc.html, "Edson Pires · só frota")_
- **RN-6 Dado sensível fora do resumo.** No e-mail e no link, o item de motorista com documento vencido **não cita o tipo do documento** quando o tipo é de "abertura registrada" (o exame toxicológico, ADR-024): "Rogério Campos não pode dirigir: documento obrigatório venceu em 05/10/2026.". Os outros tipos continuam com o nome ("Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026."). _(fonte: HANDOFF §6, regra 12; mesma decisão da 015c, RN-4; ver P-2)_

**O e-mail**
- **RN-7 Envio.** Sai por um servidor SMTP configurável (endereço, porta, usuário, senha, segurança da conexão e remetente), lidos de variáveis de ambiente, sem valor real no repositório. Formato:
  - **assunto:** "Resumo de terça, 06/10 — Irmãos Lessa" (dia da semana por extenso, em minúsculas; nome da empresa);
  - **corpo**, em HTML com a alternativa em texto puro: "Bom dia, Sr. Lessa!" (nome da conta), "Resumo de terça, 06/10/2026, às 05:00.", as duas partes da RN-4, e três ações: "Abrir o Início" (endereço do frontend + `/inicio`), "Ver no navegador" (o link público, RN-9) e "Compartilhar no WhatsApp" (RN-11);
  - **rodapé:** o texto da RN-3 e "Este link vale até 23:59 de hoje." Sem logo nesta demanda (a 035 traz o logo).

  _(fonte: prompts-design A4; HANDOFF §7; textos: [HIPÓTESE])_
- **RN-8 Hora, repetição e falha.** O resumo é gerado e enviado às **05:00** de `America/Sao_Paulo`, todos os dias, inclusive sábado, domingo e feriado [HIPÓTESE]. O horário é uma configuração do servidor (padrão 05:00), igual para todas as empresas. Regras:
  - **uma vez por pessoa, empresa e dia:** reiniciar o servidor ou rodar o job de novo não manda outro e-mail; cada envio fica registrado (pessoa, empresa, dia, situação, tentativas, hora do envio);
  - **falha no SMTP:** o envio fica pendente e o job tenta de novo a cada 15 minutos até as 07:00, sempre com a mesma fotografia; depois disso, fica como "falhou", e o log registra a empresa e o e-mail mascarado (`di***@exemplo.com.br`), nunca o conteúdo [HIPÓTESE];
  - **falha numa empresa** não impede as outras (`ExecutorPorEmpresa`);
  - **sem SMTP configurado:** a aplicação sobe normalmente, o job não gera nem envia nada e registra no log, uma vez na subida, "Resumo diário desligado: servidor de e-mail não configurado." [HIPÓTESE].

  _(fonte: HANDOFF §7 "e-mail às 05:00"; HANDOFF §11 "monitoramento do agendador"; PROMPT-DEV §agendador)_

**O link público**
- **RN-9 Link assinado.** Cada fotografia tem um link público `<frontend>/resumo/<código>`, que abre **sem login**. O código:
  - é assinado pelo servidor com um segredo próprio, só em variável de ambiente, com 32 caracteres ou mais, sem valor padrão (como o `MOVIA_LOGIN_SEGREDO`, ADR-023), com valores fictícios para o ambiente local, os testes e o CI;
  - identifica a fotografia e a empresa dela e traz a hora em que expira; mudar qualquer caractere invalida o código;
  - não contém nome, e-mail nem dado da empresa legível.

  A empresa da consulta vem **só** do código conferido, nunca da requisição, e a leitura respeita o RLS dessa empresa. _(fonte: pedido da Isabela "público, assinado e expira"; ADR-001, ADR-015)_
- **RN-10 Validade e respostas.** O link vale **até 23:59:59 do dia do resumo** (`America/Sao_Paulo`) [HIPÓTESE; ver P-4]. A página pública mostra:
  - **válido:** cabeçalho com a marca Movia e o nome da empresa, "Resumo de terça, 06/10/2026, gerado às 05:00", o aviso "Pode estar desatualizado. Para ver agora, entre no Movia." com o botão "Entrar no Movia" (tela de login), e as partes da RN-4 — sem o nome de quem recebeu;
  - **expirado:** "Este link expirou. Os resumos valem só até o fim do dia." (a API responde 410);
  - **inválido, adulterado ou inexistente:** "Link inválido." (a API responde 404, a mesma resposta para os três, para não revelar se o resumo existe).

  A resposta da API do link público leva `Cache-Control: no-store`, `X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer`, e a página não carrega a casca, o menu nem nenhuma outra chamada da gestão. Cada abertura vai para o log com o id da fotografia, sem o código. _(fonte: [HIPÓTESE], LGPD: o link circula fora do sistema)_
- **RN-11 Compartilhar no WhatsApp.** O botão do e-mail abre `https://wa.me/?text=<texto codificado para endereço>` (sem número: a pessoa escolhe o contato ou o grupo no WhatsApp). O texto, no formato do WhatsApp (asterisco = negrito):
  ```
  *Irmãos Lessa — resumo de terça, 06/10 (05:00)*
  • <até 3 itens de "Precisa de você agora", com o texto do item>
  • e mais N pontos de atenção          (só se houver mais de 3)
  • <a linha de Viagens de hoje e a linha de Frota da RN-4>
  Ver o resumo completo (vale até 23:59 de hoje): <link público>
  ```
  Sem itens: "• Nada precisa de você agora.". O texto segue a RN-6. _(fonte: HANDOFF §7 "link para compartilhar no WhatsApp (sem API)"; formato da 015c, RN-4; textos: [HIPÓTESE])_

**Isolamento, perfis e auditoria**
- **RN-12 Isolamento.** As tabelas novas (fotografias, envios e escolhas de quem recebe) têm `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`. O job monta cada empresa no contexto dela. Os e-mails dos destinatários saem da função fechada que já lista as pessoas da empresa do contexto (ADR-029, `pessoas_da_empresa`), sem abrir a tabela de usuários (ADR-016). _(fonte: regras.md; ADR-016; ADR-029)_
- **RN-13 Histórico.** Ligar ou desligar o resumo grava no histórico da empresa (ADR-019, registro explícito): quem, quando, "Resumo diário por e-mail: desligado → ligado". O envio diário **não** vai para o histórico (seriam linhas todo dia); fica no registro de envios da RN-8. _(fonte: HANDOFF §6, regra 13; [HIPÓTESE] no que não entra)_
- **RN-14 Perfis.** O interruptor aparece para os cinco perfis da gestão; motorista e cliente não entram na gestão. A API da escolha só lê e grava a escolha da própria sessão; não há rota para listar quem recebe [HIPÓTESE: a tela "Quem recebe os avisos" fica para depois].

## Critérios de aceite
Relógio dos testes: 06/10/2026, 05:00 (`America/Sao_Paulo`), seed do perfil local, e um servidor SMTP de teste que guarda as mensagens recebidas.

- **CA-1** (envio às 05:00) Dado o seed da IML sem nenhuma escolha gravada, Quando o job do resumo roda às 05:00, Então o servidor de teste recebe exatamente 2 e-mails da IML: para `diretor.lessa@exemplo.com.br` e para `marcela.bastos@exemplo.com.br` (administrador), com o assunto "Resumo de terça, 06/10 — Irmãos Lessa", "Bom dia, Sr. Lessa!" (e "Bom dia, Marcela Bastos!"), as três ações da RN-7 e o rodapé. Ninguém mais da IML recebe.
- **CA-2** (mesmo conteúdo do Início) Dado o mesmo instante, Quando o teste compara o e-mail do diretor com `GET /api/inicio` do diretor no mesmo relógio, Então "Precisa de você agora" tem os mesmos itens, na mesma ordem e com os mesmos textos (com a troca da RN-6), e a parte "Hoje" tem os mesmos números de Viagens de hoje, Frota, Motoristas e Alertas. Os cartões de dinheiro e "Em viagem agora" não aparecem. Dado `edson.pires@exemplo.com.br` com o resumo ligado, Então o e-mail dele não tem a linha Motoristas nem nenhum item de motorista (só o 1011 e o que a manutenção vê).
- **CA-3** (dado sensível) Dado o item de Rogério Campos (exame toxicológico vencido, 011b), Então o e-mail, o texto do WhatsApp e a página pública dizem "Rogério Campos não pode dirigir: documento obrigatório venceu em 05/10/2026." e a palavra "toxicológico" não aparece em nenhum dos três; o item do 1011 continua com "licença de fretamento".
- **CA-4** (ligar e desligar) Dado `julio.ramos@exemplo.com.br` (tráfego), Quando abre o menu do topo, Então vê "Resumo diário por e-mail" desligado. Quando liga, Então aparece "Resumo diário ligado." e o histórico da IML tem Júlio Ramos, a hora e "Resumo diário por e-mail: desligado → ligado". Dado o diretor, Quando desliga, Então no job seguinte ele não recebe, e Júlio recebe. Dado uma pessoa com vínculo na IML e na EVS que desliga na IML, Então continua recebendo o da EVS (se ligado lá). Dado uma chamada à API que tenta mudar a escolha de outra pessoa (outro id no corpo), Então o id é ignorado e só a escolha da sessão muda.
- **CA-5** (quem nunca recebe) Dado `renata.duarte@exemplo.com.br` (cliente), um motorista com conta criado no teste, `equipe.movia@exemplo.com.br` (admin do sistema), uma pessoa com vínculo inativo e uma empresa inativa com um diretor, Quando o job roda, Então nenhum deles recebe e-mail, e cliente e motorista não veem o interruptor (não entram na gestão).
- **CA-6** (uma vez só e nova tentativa) Dado o job já rodado às 05:00, Quando roda de novo às 05:15 ou depois de reiniciar a aplicação, Então nenhum e-mail novo sai. Dado o SMTP fora do ar às 05:00 e de volta às 05:30, Então o diretor recebe um e-mail só, às 05:30, com a mesma fotografia das 05:00 (mesmo "gerado às 05:00"); dado o SMTP fora até depois das 07:00, Então o envio fica "falhou", o log tem o e-mail mascarado e nenhum conteúdo do resumo. Dado uma falha forçada na IML, Então a EVS recebe normalmente.
- **CA-7** (link público) Dado o link do e-mail do diretor, Quando é aberto numa janela anônima (sem sessão), Então a página mostra "Irmãos Lessa", "Resumo de terça, 06/10/2026, gerado às 05:00", o aviso de desatualizado, "Entrar no Movia" e o mesmo conteúdo do e-mail, sem "Sr. Lessa"; a resposta tem `Cache-Control: no-store`, `X-Robots-Tag: noindex` e `Referrer-Policy: no-referrer`. Dado o relógio às 23:59 de 06/10, Então ainda abre; dado 07/10 às 00:00, Então mostra "Este link expirou…" e a API responde 410. Dado o código com um caractere trocado, um código bem formado de fotografia inexistente e um código assinado com outro segredo, Então os três mostram "Link inválido." e a API responde 404 igual.
- **CA-8** (WhatsApp) Dado o e-mail do diretor, Então "Compartilhar no WhatsApp" aponta para `https://wa.me/?text=` sem número, e o texto decodificado começa com "*Irmãos Lessa — resumo de terça, 06/10 (05:00)*", tem no máximo 3 itens, "• e mais N pontos de atenção" quando há mais, a linha de Viagens de hoje e a de Frota, e termina com "Ver o resumo completo (vale até 23:59 de hoje): " seguido do mesmo link público do e-mail.
- **CA-9** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um diretor, um ônibus parado e o resumo gerado, Então o e-mail e a página de B não têm nome, número nem item de A. Dado o código do link de A com a empresa trocada para B (sem refazer a assinatura), Então "Link inválido.". Dado que o diretor de B desliga o resumo, Então o diretor de A continua recebendo. `CatalogoRlsTest` cobre as tabelas novas.
- **CA-10** (configuração e ambiente local) Dado a aplicação sem endereço de SMTP, Quando sobe, Então sobe normalmente, o log diz "Resumo diário desligado: servidor de e-mail não configurado." e o job não grava fotografia nem envio. Dado a aplicação sem o segredo do link (ou com menos de 32 caracteres), Então não sobe e a mensagem cita a variável. Dado o ambiente local (`docker compose up -d`), Então há um servidor de e-mail de teste com uma tela para ler as mensagens, e o README diz como disparar o resumo fora do horário para testar [HIPÓTESE no disparo: uma propriedade só do perfil local].
- **CA-11** (estados) Dado a página pública demorando, Então aparece o esqueleto; dado que a API falha ou está sem conexão, Então "Não foi possível abrir o resumo. Verifique sua conexão e tente de novo." com "Tentar de novo"; dado a tela a 390 px, Então o resumo cabe sem rolagem lateral. Dado que gravar o interruptor falha, Então ele volta à posição anterior e aparece "Não foi possível salvar. Tente de novo.". _(teste de componente)_

## Dados de teste
Massa `docs/design/dados-ficticios.json` e seeds do perfil local (D = 06/10/2026):
- **CA-1, CA-2, CA-4, CA-5:** usuários de `R__usuarios_ficticios.sql`: Sr. Lessa (`diretor.lessa@`, diretor), Marcela Bastos (`marcela.bastos@`, administrador), Patrícia Moura (administrativo), Júlio Ramos (tráfego), Edson Pires (manutenção), Renata Duarte (cliente) e Equipe Movia (admin do sistema), todos `@exemplo.com.br`.
- **CA-2, CA-3:** itens do Início da IML: ônibus 1011 parado (licença de fretamento vencida em 30/09/2026, 011a), Rogério Campos (exame toxicológico vencido em 05/10/2026, 011b), conflitos da escala (015a/015b) e a quebra do 1009 (OC-0405, 023); cartões Frota, Motoristas, Alertas e Viagens de hoje (53 viagens).
- **CA-5:** empresa EVS (Expresso Vale Sereno) para o vínculo em duas empresas; empresa inativa, vínculo inativo e motorista com conta criados no teste.
- **CA-9:** empresas A e B criadas no próprio teste.

## Fora do escopo
- Envio automático por WhatsApp, SMS ou push, e qualquer API de WhatsApp (HANDOFF §7, Futuro).
- Os avisos fora do horário ("só é chamado quando algo precisa de uma decisão sua", as mensagens das 05:29 e 05:34 do design A4): ficam para o agendador de prazos e as pendências (016, 017).
- Horário e assuntos configuráveis por empresa ou por pessoa (design A4 "Horário e assuntos são configuráveis"); aqui o horário é do servidor.
- O quadro "Quem recebe os avisos" e o modal "Configurar avisos" da tela Alertas, e um administrador ligar ou desligar o resumo de outra pessoa.
- Botão "Ver como chega no seu WhatsApp" ou "Compartilhar" no próprio Início (o design A4 põe um botão ao lado da saudação): só pelo e-mail nesta demanda.
- Cartões de dinheiro no resumo (RN-4, P-3), logo da empresa no e-mail (035), link de descadastro com um clique sem login (`List-Unsubscribe`).
- Limpeza das fotografias e dos envios antigos (retenção) e uma tela com o histórico dos envios.
- Escolha do provedor de e-mail de produção e configuração de domínio (SPF, DKIM): é implantação, não esta demanda.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) Quem da sua equipe deve receber o resumo às 5h da manhã: só o senhor, ou também quem cuida da escala e da oficina? — quem responde: diretor do cliente-piloto. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** ligado por padrão para diretor e administrador; os outros perfis ligam se quiserem (RN-2). Revisar depois da conversa com o diretor.
- [x] **P-2** (bloqueante? não) O resumo pode sair do sistema (e-mail encaminhado, link no WhatsApp). Ele deve citar o exame toxicológico vencido de um motorista? — quem responde: Isabela (LGPD). **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** não; o tipo de documento de "abertura registrada" vira "documento obrigatório" no e-mail e no link (RN-6), como na mensagem da escala (015c).
- [x] **P-3** (bloqueante? não) O resumo deve trazer números de dinheiro (a receber, em atraso, medição do mês)? — quem responde: diretor do cliente-piloto. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** não nesta demanda; o link é público e o e-mail pode ser encaminhado (RN-4). Se o diretor pedir, entra numa demanda própria, só no e-mail e só para quem vê o financeiro.
- [x] **P-4** (bloqueante? não) Por quanto tempo o link compartilhado deve funcionar? — quem responde: Isabela. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** até 23:59 do dia do resumo (RN-10); no dia seguinte já há outro resumo.

## Notas do analista
- **Tamanho:** cerca de 2 dias. O que mais pesa: o job com o registro de envios e a nova tentativa, o servidor de e-mail no compose, o código assinado com a página pública e o interruptor no menu do topo. Para caber, ficaram de fora o botão no Início, a configuração do horário e qualquer tela de "quem recebe". Se apertar, o primeiro corte é o texto do WhatsApp com os itens (RN-11): o texto pode ser só o cabeçalho e o link.
- **Reaproveitar o Início, não recalcular:** a fotografia usa as mesmas contribuições do `GET /api/inicio` (ADR-027). O módulo `inicio` precisa expor a montagem para um perfil e um instante, sem sessão (hoje ela parte da sessão). Isso garante o "um único número em todas as telas" e faz cada demanda nova que acender um cartão aparecer no resumo sem mexer nele.
- **Troca do texto sensível (RN-6):** o item de documento de motorista é montado no módulo `motoristas`/`documentos`. O dev decide se o `Item` ganha um texto alternativo "para fora do sistema" (ampliação do ADR-027, registrar lá) ou se o módulo do resumo pede essa variante.
- **E-mails dos destinatários:** a tabela `usuario` é fechada (ADR-016). A função `pessoas_da_empresa` (ADR-029) já devolve nome, e-mail e perfil dos vínculos ativos da empresa do contexto, mas hoje só o módulo `usuarios` a chama. O resumo precisa de uma API pública do `usuarios` para isso (registrar a ampliação no ADR-029).
- **Servidor de e-mail local** [HIPÓTESE]: o pedido sugere o Mailpit no `compose.yaml`; a escolha da imagem e da biblioteca de envio é do dev, registrada em `docs/decisoes.md` (ADR novo: e-mail, segredo do link e página pública).
- **Riscos:** (1) o link público é a primeira rota sem login que mostra dado de empresa; o isolamento depende de a empresa vir só do código conferido. Merece um teste dedicado e a revisão da Isabela. (2) Um alerta que falha pode gerar multa ou ônibus parado (HANDOFF §11): o log da falha (RN-8) é o mínimo; monitoramento fica para a implantação. (3) O resumo das 05:00 da IML depende do seed do dia (ADR-030): no ambiente local, o seed é reaplicado na primeira subida do dia, que pode ser depois das 05:00.
- **Migração:** as tabelas novas usam a próxima livre na `main` no momento do PR (a maior hoje é a V39).
- **HANDOFF §12:** a linha "020 Resumo diário por e-mail + link de WhatsApp" passa a apontar para este arquivo.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Módulo novo `notificacoes`** (PROMPT-DEV §5): escolha de quem recebe, fotografia do dia, registro de envios, montagem do e-mail e do texto do WhatsApp, código assinado do link e a rota pública. Depende só de APIs públicas: `inicio` (fotografia do Início para um perfil), `usuarios` (pessoas da empresa do contexto), `empresas` (`ExecutorPorEmpresa`, `EmpresaContexto`, `DadosDaEmpresa`) e `auditoria` (`RegistroDeHistorico`).
- **`inicio`:** API pública nova `FotografiaDoInicio` (monta o Início de um perfil num instante, sem sessão, pelas mesmas contribuições do `GET /api/inicio`) e `PedidoDoInicio.foraDoSistema` (ampliação da ADR-027): com ele, `MotoristasNoInicio` e `FrotaNoInicio` escrevem "documento obrigatório" no lugar do tipo com abertura registrada (RN-6). `DocumentosDosDonos.Vencido` ganha `aberturaRegistrada`.
- **`usuarios`:** API pública `PessoasDaEmpresa` (nome, e-mail e perfil dos vínculos ativos, pela função `pessoas_da_empresa`, ADR-029).
- **Migração V60** (reversível no comentário): `resumo_escolha` (pessoa × empresa), `resumo_fotografia` (empresa × dia × perfil, conteúdo em JSON já com a troca da RN-6) e `resumo_envio` (pessoa × empresa × dia, situação, tentativas, próxima tentativa, hora do envio), com `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`.
- **Job:** `@Scheduled` a cada minuto (desligável por propriedade) que só age a partir das 05:00 (`movia.resumo.hora`): prepara fotografias e envios por empresa (`ExecutorPorEmpresa`), envia os pendentes (cada envio marcado na própria transação), tenta de novo a cada 15 min e marca "falhou" às 07:00. Unicidade (empresa, pessoa, dia) no banco garante um e-mail só.
- **E-mail:** `spring-boot-starter-mail` com `JavaMailSenderImpl` próprio montado das variáveis `MOVIA_SMTP_*`; sem endereço, o job fica desligado (log na subida). Local: Mailpit no `compose.yaml`; testes: GreenMail em memória (nada sai da máquina).
- **Link público:** `GET /api/publico/resumos/{codigo}` liberado sem login; código = carga (empresa, fotografia, expiração) + HMAC-SHA256 com `MOVIA_RESUMO_SEGREDO` (obrigatório, 32+ caracteres). 404 igual para inválido, adulterado e inexistente; 410 expirado; `no-store`, `noindex`, `no-referrer`.
- **Frontend:** interruptor "Resumo diário por e-mail" no menu do usuário da casca (`GET/PUT /api/resumo-diario/escolha`) e a página pública `/resumo/:codigo`, fora da casca, com esqueleto, erro com "Tentar de novo", expirado e inválido.
- **Riscos:** a primeira rota sem login com dado de empresa (a empresa vem só do código conferido; teste dedicado); variável obrigatória nova (`MOVIA_RESUMO_SEGREDO`) no `.env`, CI e `scripts/verificar.sh`; o Início mudou com a 031 (sem cartões Motoristas e Alertas): ver Notas do dev.
## Notas do dev
Branch: `demanda/020-resumo-diario-por-email`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela.
