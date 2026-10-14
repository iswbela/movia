---
id: 035
titulo: Configurar os dados da empresa (nome, logo e telefone) e os prazos de aviso de documentos e preventiva
status: concluida
prioridade: MVP
depende_de: [004, 007, 011a, 016a, 024]
telas: ["Menu lateral, item 'Configurações' (hoje 'Em breve', 004 RN-2)", "docs/design/prototipo/Alertas.dc.html (modal 'Configurar avisos': 'Crítico a partir de 15 dias', 'Atenção a partir de 30 dias'; quadro 'Como funciona'; 'Os prazos são configuráveis.')", "PROMPT-DESIGN A9 ('configurar antecedência dos avisos … só um modal simples'), A8 (plano preventivo: em dia, próxima, vencida) e §3 ('nome e logo do cliente-piloto no topo')"]
perfis: [administrador]
criada_em: 2026-10-10
---

# 035 — Configurar os dados da empresa (nome, logo e telefone) e os prazos de aviso de documentos e preventiva

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
"Configurações" é o último item do menu ainda "Em breve" (004, RN-2; `casca/menu.ts`). Várias demandas deixaram para ela o que hoje só a equipe Movia muda direto no banco, ou que nem existe:
- **Logo por empresa:** o alto do menu mostra o selo com o código e o nome ("IML · Irmãos Lessa") porque não há upload de logo (004, RN-5 e P-1; HANDOFF §12 "upload de logo por empresa"; 026b deixou o logo fora do PDF).
- **Telefone da empresa:** a mensagem da escala para os motoristas saiu sem rodapé de contato, porque a empresa não tem telefone cadastrado (015c, RN-4 e P-2; o design traz "Dúvidas: tráfego (31) 90000-0001").
- **Faixas dos prazos:** "As faixas são configuráveis por empresa" (HANDOFF §6, regra 1). A tabela `faixa_severidade` existe desde a 011a (V16, crítico 15 e atenção 30 dias), mas "não há tela de configuração nesta fase: a equipe Movia muda direto no banco" (ADR-025).
- **"Próxima" da preventiva:** os limites de 1.000 km e 15 dias estão em constantes (024, RN-2 e "Decisões"); a 024b os registrou como demanda futura sem número.

Cada empresa trabalha de um jeito (a Irmãos Lessa é piloto, não molde: regras.md, ADR-002), e mudar isso no banco não escala para a segunda empresa.

## Objetivo
O admin da empresa abre "Configurações" e muda, sem depender da equipe Movia, o nome, o logo e o telefone da empresa e os prazos que definem quando um documento fica crítico ou em atenção e quando uma preventiva fica "próxima". Cada mudança vale na hora em todas as telas e fica no histórico.

## Histórias
- Como admin da empresa, quero pôr o logo da minha empresa no sistema, para a equipe reconhecer que está no lugar certo.
- Como admin da empresa, quero cadastrar o telefone de contato, para a mensagem da escala dizer ao motorista para onde ligar.
- Como admin da empresa, quero ser avisado de um documento com mais antecedência (ou menos), porque o despachante da minha cidade demora mais (ou menos).
- Como admin da empresa, quero decidir com quantos km de antecedência a preventiva aparece como "próxima", porque a oficina precisa agendar.
- Como diretor, quero saber quem mudou essas regras e quando.

## Regras de negócio

**Acesso e tela**
- **RN-1 Quem acessa.** Só o perfil `administrador`: o admin da empresa e o admin do sistema, que entra com esse perfil (ADR-021). Para os outros perfis, o item "Configurações" **não aparece** no menu (deixa de ser "Em breve" para todos), `/configuracoes` mostra a tela "Acesso não autorizado" (007) e a API responde 403. _(fonte: pedido da Isabela "só administradores"; mesmo padrão de Usuários, ADR-009 revisto; ver P-1)_
- **RN-2 Tela.** Rota `/configuracoes`, título "Configurações", subtítulo com o nome da empresa da sessão. Três seções, cada uma num cartão com o próprio botão "Salvar" (grafite), habilitado só quando há mudança, e "Descartar":
  1. **Dados da empresa** (RN-3 a RN-6);
  2. **Prazos dos documentos** (RN-7 e RN-8);
  3. **Manutenção preventiva** (RN-9).

  Abaixo das três, o **"Histórico de alterações"** (RN-12).

  Cada seção tem endereço próprio (`/configuracoes?secao=empresa|prazos|preventiva`) que rola até ela [HIPÓTESE]. Sempre vale a empresa da sessão: a rota não recebe id de empresa. _(fonte: [HIPÓTESE]; não há tela de Configurações no design; o modal "Configurar avisos" do Alertas.dc.html dá os rótulos dos prazos)_

**Dados da empresa**
- **RN-3 Nome.** Obrigatório, de 2 a 120 caracteres, sem espaços nas pontas ("Informe o nome da empresa.", "Use até 120 caracteres."). É o nome que aparece no alto do menu, na seleção de empresa (002), no cabeçalho das mensagens da escala (015c) e no resumo diário (020). O **código** de 3 letras ("IML") aparece só para leitura, com a nota "O código é fixo. Para mudar, fale com o suporte do Movia." [HIPÓTESE]. _(fonte: V1, `empresa.nome varchar(120)`; código fixo: [HIPÓTESE])_
- **RN-4 Telefone de contato.** Opcional. Fixo ou celular com DDD (10 ou 11 dígitos), formatado ao digitar: "(31) 3333-4444" ou "(31) 99999-9999"; guarda só os dígitos ("Informe o telefone com DDD." para tamanho errado). Rótulo "Telefone para dúvidas dos motoristas", com a ajuda "Aparece no fim das mensagens da escala." [HIPÓTESE]. _(fonte: 015c, P-2; formato: 013b, telefone do motorista)_
- **RN-5 Telefone na mensagem da escala.** Com telefone cadastrado, a mensagem de "Enviar alterações" (015c, RN-4) ganha, como última linha, "Dúvidas: (31) 3333-4444." — no texto completo e no texto de cada motorista do "Abrir no WhatsApp". Sem telefone, a mensagem continua como na 015c. Se a 015c ainda não estiver na `main`, ela já entra com este rodapé (combinar na ordem dos PRs). _(fonte: 015c, RN-4 e "Fora do escopo"; design Escala.dc.html "Dúvidas: …"; texto: [HIPÓTESE])_
- **RN-6 Logo.**
  - **Envio:** PNG ou JPG, até **1 MB**, tipo conferido pelo **conteúdo** e não pela extensão (ADR-024). SVG, PDF e outros são recusados: "Envie uma imagem PNG ou JPG de até 1 MB.". A tela mostra a prévia antes de salvar.
  - **Guarda:** no object storage, como os anexos (ADR-024: bucket privado, chave gerada pela aplicação com o `empresa_id`, sem o nome do arquivo); só sai pela API, depois de conferir a empresa da sessão, com `Cache-Control` privado e `X-Content-Type-Options: nosniff`.
  - **Onde aparece:** no alto do menu lateral, no lugar do selo com o código, com o nome ao lado; altura máxima de 40 px, proporção mantida [HIPÓTESE]. Sem logo, volta o selo da 004 (RN-5). Todos os perfis da gestão da empresa veem o logo no menu.
  - **Trocar e remover:** "Trocar logo" e "Remover logo" (com confirmação "Remover o logo? O menu volta a mostrar o código da empresa."). O arquivo anterior **não é apagado** do storage (ADR-024, "nada se apaga"); só deixa de ser o atual.

  _(fonte: 004 RN-5 e P-1; PROMPT-DESIGN §3; HANDOFF §12; limites: [HIPÓTESE])_

**Prazos dos documentos**
- **RN-7 Faixas.** Dois campos inteiros, em dias, com os rótulos do design: **"Crítico a partir de"** (padrão 15) e **"Atenção a partir de"** (padrão 30). Regra do banco (V16): 0 ≤ crítico < atenção ≤ 365. Mensagens: "Use um número de 0 a 365 dias." e "O prazo crítico precisa ser menor que o de atenção.". Abaixo, a explicação com os valores digitados, atualizada ao digitar, nas cores e ícones das severidades:
  - "Vencido — depois da validade."
  - "Crítico — vence em até 15 dias."
  - "Atenção — vence em até 30 dias."
  - "Planejamento — mais de 30 dias ou sem data."

  _(fonte: HANDOFF §6, regra 1; Alertas.dc.html, modal "Configurar avisos" e quadro "Como funciona"; ADR-025)_
- **RN-8 Efeito imediato.** A situação dos documentos é calculada na leitura (ADR-025): depois de salvar, Alertas (016a), o sino, o cartão Alertas do Início (019a), a aba Documentos das fichas e "Precisa de você" usam as faixas novas na próxima leitura, sem tarefa agendada e sem mudar nenhum documento. "Parado (documento)" e "Não pode dirigir" **não** mudam, porque dependem só de vencido. A tela Alertas ganha, no cabeçalho, o botão "Configurar avisos", **só para o administrador**, que leva a `/configuracoes?secao=prazos` [HIPÓTESE: o design abre um modal; aqui leva à tela]. _(fonte: ADR-025; 016a, "Fora do escopo": "Configurar avisos")_

**Manutenção preventiva**
- **RN-9 "Próxima".** Dois campos inteiros: **"Próxima quando faltarem até"** N **km** (padrão 1.000; de 100 a 20.000) e N **dias** (padrão 15; de 1 a 90) [HIPÓTESE nos limites]. Mensagens: "Use de 100 a 20.000 km." e "Use de 1 a 90 dias.". Abaixo: "Vencida — passou do km ou da data. Próxima — faltam até 1.000 km ou 15 dias. Em dia — o resto." com os valores digitados. A regra de cálculo continua a da 024 (RN-2: com km e dias, vale a pior das duas), só os limites passam a ser da empresa; sem valor gravado, valem 1.000 km e 15 dias. Efeito imediato na aba Plano preventivo, na aba Manutenção da ficha do ônibus e onde mais a situação do plano for lida (`manutencao.ProximaPreventiva`). _(fonte: 024, RN-2 e "Decisões"; 024b e 024c, "Fora do escopo")_

**Gravação, isolamento e histórico**
- **RN-10 Gravação.** Cada seção salva sozinha. Cada uma leva a versão que a tela mostrava; se outro administrador salvou a mesma seção depois, a API responde 409 "Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo." e nada muda. Salvar sem mudança não grava nada nem entra no histórico. _(fonte: padrão da 006 e da 013b)_
- **RN-11 Isolamento.** Tudo é da empresa da sessão: o nome muda só a linha da própria empresa (a tabela `empresa` continua fechada para inserir e apagar; ver Notas); faixas, limites da preventiva, telefone e logo ficam em tabelas com `empresa_id`, RLS forçado e índice começando por `empresa_id`. Nenhuma rota recebe id de empresa. _(fonte: regras.md; ADR-001; ADR-015)_
- **RN-12 Histórico.** Cada mudança grava no histórico da **empresa** (ADR-019, `RegistroDeHistorico`, na mesma transação): quem, quando e uma linha por campo, antes → depois:
  - "Nome: Irmãos Lessa → Irmãos Lessa Transportes";
  - "Telefone: — → (31) 3333-4444";
  - "Logo: enviado", "Logo: trocado", "Logo: removido" (sem o nome do arquivo);
  - "Crítico a partir de: 15 → 7 dias", "Atenção a partir de: 30 → 20 dias";
  - "Preventiva próxima: 1.000 → 500 km", "Preventiva próxima: 15 → 10 dias".

  A seção "Histórico de alterações" da tela mostra só essas entradas, da mais recente para a mais antiga, 10 por vez, com "Ver mais antigas", no formato da 013b (RN-8): "<nome> · dd/mm/aaaa, HH:mm" e as linhas. O admin do sistema aparece como "Equipe Movia" (ADR-021). Vazio: "Nenhuma alteração registrada." [HIPÓTESE]. _(fonte: HANDOFF §6, regra 13; 013b, RN-8 a RN-10)_

## Critérios de aceite
Relógio: 06/10/2026, 06:40 (`America/Sao_Paulo`), seed do perfil local.

- **CA-1** (abrir) Dado `marcela.bastos@exemplo.com.br` (administrador da IML), Quando clica em "Configurações" no menu (sem "Em breve"), Então abre `/configuracoes` com: nome "Irmãos Lessa", código "IML" só para leitura, telefone vazio, sem logo (o menu mostra o selo "IML"), "Crítico a partir de 15", "Atenção a partir de 30", "Próxima quando faltarem até 1.000 km" e "15 dias", e "Nenhuma alteração registrada.". `/configuracoes?secao=prazos` abre rolado até "Prazos dos documentos".
- **CA-2** (nome e telefone) Dado a Marcela, Quando muda o nome para "Irmãos Lessa Transportes" e o telefone para "(31) 3333-4444" e salva, Então o alto do menu mostra o nome novo sem recarregar a página, o histórico tem "Nome: Irmãos Lessa → Irmãos Lessa Transportes" e "Telefone: — → (31) 3333-4444" com Marcela Bastos e a hora, e um nome vazio, com 121 caracteres ou um telefone com 9 dígitos são recusados com as mensagens da RN-3 e da RN-4, sem gravar nada.
- **CA-3** (telefone na mensagem) Dado o telefone do CA-2 e a prévia de "Enviar alterações" da 015c (CA-1 dela), Então o texto completo e o texto do "Abrir no WhatsApp" de cada motorista terminam com "Dúvidas: (31) 3333-4444."; o cabeçalho usa o nome da empresa vigente. Dado o telefone removido, Então a mensagem volta a ser a da 015c, sem essa linha.
- **CA-4** (logo) Dado a Marcela, Quando envia um PNG de 200 KB, vê a prévia e salva, Então o menu lateral mostra o logo no lugar do selo, para ela e para `julio.ramos@exemplo.com.br` (tráfego) na mesma empresa, e o histórico tem "Logo: enviado". Quando envia um SVG, um PDF renomeado para `.png` ou um JPG de 1,5 MB, Então recebe "Envie uma imagem PNG ou JPG de até 1 MB." e nada muda. Quando remove o logo e confirma, Então o menu volta ao selo "IML", o histórico tem "Logo: removido", e o arquivo anterior continua no storage. Dado o storage fora do ar, Então o envio responde 503 com "Não foi possível guardar a imagem agora. Tente de novo." [HIPÓTESE no texto] e nada muda no banco.
- **CA-5** (faixas dos documentos) Dado o diretor no Início e em Alertas antes da mudança (seguro APP/RC do ônibus 1003 vence em 9 dias, "Crítico"; curso de Thiago Santos vence em 28 dias, "Atenção"), Quando a Marcela salva crítico 7 e atenção 20, Então, na próxima leitura, o seguro do 1003 aparece em "Atenção", o curso de Thiago Santos sai dos alertas (em dia), os números do cartão Alertas do Início são iguais aos dos cartões da tela Alertas, o subtítulo do Crítico diz "até 7 dias", e o 1011 continua "Parado (documento)". Crítico 30 com atenção 20, crítico 20 com atenção 20, ou atenção 400 são recusados com as mensagens da RN-7. O histórico tem "Crítico a partir de: 15 → 7 dias" e "Atenção a partir de: 30 → 20 dias".
- **CA-6** (preventiva) Dado a aba Plano preventivo com o 1005 troca de óleo "faltam 420 km" (próxima), Quando a Marcela salva 400 km, Então o item passa a "em dia" e o filtro de situação "Próxima" fica vazio; quando volta para 1.000 km, Então ele volta a "próxima". Valores 50 km e 0 dias são recusados com as mensagens da RN-9. O histórico tem "Preventiva próxima: 1.000 → 400 km".
- **CA-7** (perfis) Dado `diretor.lessa@exemplo.com.br`, `patricia.moura@exemplo.com.br`, `julio.ramos@exemplo.com.br` e `edson.pires@exemplo.com.br`, Então o item "Configurações" não aparece no menu, `/configuracoes` mostra "Acesso não autorizado", as rotas de leitura e gravação das configurações respondem 403, e a tela Alertas não tem "Configurar avisos". O logo do menu continua aparecendo para eles. Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então 403. Dado `equipe.movia@exemplo.com.br` (admin do sistema) na EVS, Então abre as Configurações da EVS, muda o telefone dela, e o histórico mostra "Equipe Movia".
- **CA-8** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um administrador, Quando o administrador de B muda nome, telefone, logo, faixas e preventiva, Então nada muda em A: o nome, o logo (a rota do logo, chamada na sessão de A, devolve o de A ou nenhum), os alertas e o plano preventivo de A continuam com os valores dela, e o histórico de A não tem as entradas de B. Um corpo de requisição com `empresaId` de A é ignorado. As tabelas novas passam no `CatalogoRlsTest`.
- **CA-9** (concorrência e sem mudança) Dado dois administradores com a tela aberta, Quando o primeiro salva os prazos e depois o segundo salva os prazos, Então o segundo recebe a mensagem da RN-10 e só a mudança do primeiro fica; o segundo ainda consegue salvar a seção Dados da empresa. Dado "Salvar" sem nenhuma mudança (pela API), Então nada é gravado e o histórico não ganha linha.
- **CA-10** (estados) Dado a tela demorando, Então aparece o esqueleto das seções; dado que a API falha ou está sem conexão, Então "Não foi possível carregar as configurações." com "Tentar de novo"; dado que salvar uma seção falha, Então os valores digitados continuam na tela com a mensagem; dado a tela a 390 px, Então as seções ficam uma embaixo da outra e funcionam. _(teste de componente)_

## Dados de teste
Seeds do perfil local e massa `docs/design/dados-ficticios.json` (D = 06/10/2026):
- **CA-1 a CA-6, CA-9:** `marcela.bastos@exemplo.com.br` (administrador da IML); empresa IML, "Irmãos Lessa" (`R__empresas_ficticias.sql`); faixas padrão 15/30 da V16.
- **CA-3:** prévia da 015c depois da troca 1009 → 1007 (viagens 031, 034 e 051; Bruno Carvalho e Vinícius Lima).
- **CA-5:** seguro APP/RC do ônibus 1003 (vence em 15/10/2026, 9 dias; 019a), licença do 1011 (vencida em 30/09/2026), curso de transporte coletivo de Thiago Santos (vence em 03/11/2026, 28 dias).
- **CA-6:** plano preventivo do 1005, troca de óleo, "faltam 420 km" (024, CA-3).
- **CA-7:** `diretor.lessa@`, `patricia.moura@`, `julio.ramos@`, `edson.pires@`, `renata.duarte@`, `equipe.movia@exemplo.com.br`; empresa EVS.
- **CA-4:** um PNG de 200 KB, um SVG, um PDF renomeado e um JPG de 1,5 MB, todos fictícios, gerados no próprio teste (nenhum logo real no repositório).
- **CA-8:** empresas A e B criadas no próprio teste.

## Fora do escopo
- Usuários (continua em Cadastros, ADR-009 revisto) e perfis.
- Mudar o código da empresa, criar, ativar ou desativar empresas (equipe Movia, no banco).
- Logo no PDF da medição (026b), no e-mail do resumo (020), na tela de login e no modal de seleção de empresa (o logo só sai com sessão na empresa).
- "Quem recebe os avisos" e canais (sistema, e-mail, WhatsApp) do modal "Configurar avisos" do design; horário do resumo diário (020).
- Catálogo de tipos de documento (criar, renomear, tornar obrigatório): continua no banco pela equipe Movia (ADR-025).
- Itens e intervalos do plano preventivo (024c, "Fora do escopo"); limite de jornada, tolerância de atraso e idade máxima (são do contrato ou da fase 2).
- Telefone do tráfego diferente do da empresa, ou um telefone por motorista na mensagem.
- Recorte, redimensionamento ou editor de imagem para o logo.

## Perguntas em aberto
- [x] **P-1** (bloqueante? não) O diretor (perfil `diretor`) também deve mudar essas configurações, ou só o admin da empresa? — quem responde: Isabela. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** só o administrador, como pedido e como em Usuários (RN-1). Se o diretor do piloto precisar, ele recebe também o perfil de administrador.
- [x] **P-2** (bloqueante? não) No fim da mensagem para os motoristas, que telefone o motorista deve chamar se tiver dúvida? — quem responde: diretor do cliente-piloto (é a P-2 da 015c). **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** um telefone da empresa, cadastrado aqui (RN-4 e RN-5); o diretor escolhe qual número pôr.
- [x] **P-3** (bloqueante? não) Com quantos km de antecedência a oficina quer saber que a preventiva está chegando? — quem responde: diretor do cliente-piloto. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** o padrão continua 1.000 km e 15 dias (024), e cada empresa muda aqui (RN-9).
- [x] **P-4** (bloqueante? não) O nome da empresa pode ser mudado pelo próprio admin? Ele aparece no modal de seleção de empresa da equipe Movia. — quem responde: Isabela. **Resposta adotada pela coordenação (10/10/2026, pela recomendação):** sim, com histórico; o código continua fixo e é o que a equipe Movia usa para reconhecer a empresa (RN-3).

## Notas do analista
- **Tamanho:** cerca de 2 dias: a tela com três seções e o histórico, o logo (envio, guarda, rota e menu), as duas configurações de prazo (uma já tem tabela) e o rodapé da 015c. Se passar, o corte natural é dividir em 035a (dados da empresa e logo) e 035b (prazos dos documentos e da preventiva); as duas metades são usáveis sozinhas.
- **Nome na tabela `empresa`:** a V1 tirou `INSERT`, `UPDATE` e `DELETE` da aplicação ("cadastro de empresas não é da aplicação"). Mudar só o nome da própria empresa pede uma exceção pequena e explícita (por exemplo, permissão de `UPDATE` só na coluna `nome`, com a política do RLS que já limita à empresa atual, ou uma função fechada). É decisão do dev, com ADR novo; o importante é não abrir o resto da tabela.
- **Quem é dono de cada configuração:** as faixas são do módulo `documentos` (`FaixasDeSeveridade`, ADR-025), os limites da preventiva do `manutencao` (`RegrasDoPlano`), o nome e o telefone do `empresas`. A tela pode ser um módulo novo `configuracoes` que só chama APIs públicas de cada um, para nenhum módulo depender da tela. O dev registra a escolha.
- **Telefone e a 015c:** a 015c está `pronta`, ainda sem código. Se ela entrar antes, esta demanda acrescenta o rodapé (RN-5); se entrar depois, a 015c já lê o telefone. A dependência fica na ordem dos PRs, não no `depende_de`.
- **Migração:** a tabela dos limites da preventiva e os campos de telefone e logo da empresa (com `empresa_id`, RLS forçado e índice começando por `empresa_id`) usam a próxima livre na `main` no momento do PR (a maior hoje é a V39).
- **HANDOFF §12:** sai da lista de "demandas futuras sem número" o "upload de logo por empresa" (agora 035).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V54** (`V54__configuracoes_da_empresa.sql`): `GRANT UPDATE (nome) ON movia.empresa` à aplicação (só a coluna; a política do RLS já limita à empresa do contexto; inserir e apagar continuam fechados; ADR-032); tabelas `empresa_dados` (telefone e logo atual, com `versao`) e `empresa_logo` (todo logo enviado, sem apagar), donas do módulo `empresas`; coluna `versao` em `faixa_severidade`; tabela `preventiva_limite` (km e dias da "próxima", com `versao`), dona do módulo `manutencao`. Todas com `empresa_id`, RLS forçado e índice começando por `empresa_id`. Reversão comentada no fim do arquivo.
- **Donos de cada configuração** (APIs públicas, sem acesso a internals): `empresas.DadosDaEmpresa` (nome, telefone e logo atual), `documentos.FaixasDosPrazos` (faixas) e `documentos.ArquivosDaEmpresa` (guardar e ler o logo no object storage da ADR-024), `manutencao.LimitesDaPreventiva` (limites da "próxima"). Cada gravação confere a versão da seção e devolve "conflito" sem gravar.
- **Módulo novo `configuracoes`**: só a tela. `ConfiguracoesController` (`/api/configuracoes`, `/empresa`, `/prazos`, `/preventiva`, `/historico` só para o administrador; `/logo` para a gestão), orquestra numa transação a gravação no dono e o histórico (`RegistroDeHistorico`, entidade `configuracoes`, registro = id da empresa). Ninguém depende dele.
- **Leitura com os valores da empresa**: `RegrasDoPlano` recebe os limites (padrão 1.000 km e 15 dias); as faixas já eram lidas da tabela. Sessão (`GET /api/sessao`) passa a trazer o nome vigente e o id do logo atual, para o menu.
- **Escala (015c)**: `CalculoDoEnvio.mensagem` ganha o rodapé "Dúvidas: (31) 3333-4444." no texto completo e no link de cada motorista; a solução sugerida (029) usa o mesmo rodapé.
- **Frontend**: rota `/configuracoes` (tela com três cartões, histórico e `?secao=`), item do menu só para o administrador, logo no alto do menu (36 px), botão "Configurar avisos" em Alertas só para o administrador.
- **Riscos**: conflito com PRs paralelos na casca e no menu (mudança pequena); o nome da sessão era fixo no login (agora é relido a cada `GET /api/sessao`).

## Notas do dev
Branch: `demanda/035-configuracoes-da-empresa`. Migração **V54** (`V54__configuracoes_da_empresa.sql`). ADR-032.

**Como testar manualmente** (perfil local, seed, relógio de 06/10/2026):
1. Entre como `marcela.bastos@exemplo.com.br`: "Configurações" está no menu (sem "Em breve") e abre `/configuracoes` com "Irmãos Lessa", código "IML" só para leitura, telefone vazio, sem logo, 15 e 30 dias, 1.000 km e 15 dias e "Nenhuma alteração registrada.".
2. Mude o nome para "Irmãos Lessa Transportes" e o telefone para "(31) 3333-4444" e salve: o alto do menu muda na hora e o histórico mostra as duas linhas. Nome vazio, com 121 caracteres ou telefone com 9 dígitos mostram as mensagens da RN-3 e da RN-4.
3. Envie um PNG ou JPG de até 1 MB: aparece a prévia; ao salvar, o menu mostra só o logo (36 px). Como `julio.ramos@` (tráfego), o logo também está no menu. "Remover logo" pede confirmação e volta o selo "IML".
4. Em Alertas, "Configurar avisos" (só para o administrador) leva a `/configuracoes?secao=prazos`. Salve 7 e 20: o seguro do 1003 passa a "Atenção", o curso do Thiago Santos sai e o subtítulo do Crítico diz "até 7 dias".
5. Salve 400 km na preventiva: no Plano preventivo, a troca de óleo do 1005 passa a "em dia"; volte para 1.000.
6. Com o telefone cadastrado, faça a troca 1009 → 1007 na Escala e abra "Enviar alterações": o texto e o link de cada motorista terminam com "Dúvidas: (31) 3333-4444.".
7. Como `diretor.lessa@`, `patricia.moura@`, `julio.ramos@` ou `edson.pires@`: sem "Configurações" no menu, `/configuracoes` mostra "Acesso não autorizado" e Alertas não tem "Configurar avisos".

**CAs e testes**
- CA-1: `ConfiguracoesComOSeedTest.ca1_marcelaAbreAsConfiguracoesDaIml_comOsValoresDaMassa`; `configuracoes.spec.ts` "CA-1: abre com…" e "CA-1: ?secao=prazos rola…"; e2e `e2e/configuracoes.spec.ts`.
- CA-2: `ConfiguracoesApiTest.ca2_nomeETelefone_mudamNaSessaoENoHistorico_eOsInvalidosSaoRecusadosSemGravar`; `configuracoes.spec.ts` "CA-2: …" (2 testes); e2e.
- CA-3: `CalculoDoEnvioTest.ca3_035_comTelefoneDaEmpresa_oTextoEOWhatsAppDeCadaMotoristaTerminamComDuvidas`; `EnvioDasAlteracoesComOSeedTest.ca3_035_comTelefoneDaEmpresa_aPreviaEOWhatsAppTerminamComDuvidas_eSemTelefoneVoltaA015c`.
- CA-4: `ConfiguracoesApiTest.ca4_logo_enviaRecusaERemove_eOArquivoAnteriorContinuaNoStorage`; `LogoComStorageForaDoArTest.ca4_storageForaDoAr_503ENadaMudaNoBanco`; `configuracoes.spec.ts` "CA-4: …"; `casca.spec.ts` "035 CA-4: com logo…"; e2e.
- CA-5: `ConfiguracoesComOSeedTest.ca5_faixas7e20_mudamOsAlertasNaProximaLeitura_eOInicioBateComAlertas`; `configuracoes.spec.ts` "CA-5: …"; e2e.
- CA-6: `ConfiguracoesComOSeedTest.ca6_preventiva400km_o1005FicaEmDia_eVoltaAProximaCom1000`; `RegrasDoPlanoTest.ca6_035_comOsLimitesDaEmpresa_420kmFicaEmDiaCom400EProximaCom1000`; `configuracoes.spec.ts` "CA-6: …".
- CA-7: `ConfiguracoesApiTest.ca7_soOAdministradorLeEGrava_osOutrosRecebem403_eOLogoSaiParaAGestao` e `ca7_adminDoSistemaMudaOTelefone_eOHistoricoMostraEquipeMovia`; `ConfiguracoesComOSeedTest.ca7_osOutrosPerfisDaMassaRecebem403_eAEquipeMoviaMudaOTelefoneDaEvs`; `configuracoes.spec.ts` "CA-7: …"; `alertas.spec.ts` "035 RN-8 e CA-7: …"; `casca.spec.ts` "008 CA-1 … 035 CA-7"; e2e.
- CA-8: `ConfiguracoesApiTest.ca8_oAdministradorDeBMudaTudo_eNadaMudaEmA`; `CatalogoRlsTest` (com `empresa_dados`, `empresa_logo` e `preventiva_limite`).
- CA-9: `ConfiguracoesApiTest.ca9_quemSalvaDepoisComATelaVelhaRecebe409_masSalvaOutraSecao_eSemMudancaNadaGrava`; `configuracoes.spec.ts` "CA-9: …".
- CA-10: `configuracoes.spec.ts` "CA-10: …" (2 testes); e2e "035 CA-10: no celular" (390 px).

**Decisões**
- Módulos (nota do analista): cada configuração fica no dono, com API pública (`empresas.DadosDaEmpresa`, `documentos.FaixasDosPrazos`, `documentos.ArquivosDaEmpresa`, `manutencao.LimitesDaPreventiva`); a tela fica num módulo novo `configuracoes`, sem tabelas, de que ninguém depende (ADR-032).
- Nome da empresa: `GRANT UPDATE (nome)` só na coluna, com a política do RLS existente limitando à própria empresa (ADR-032). `GET /api/sessao` passa a ler o nome e o logo vigentes a cada chamada.
- Histórico: entidade `configuracoes`, registro = id da empresa; uma entrada por gravação de seção, uma linha por campo; o texto é montado na leitura.
- Nome com 1 caractere: "Use pelo menos 2 caracteres." (a RN-3 pede de 2 a 120 sem dar a mensagem).
- Validação com 422 e a mensagem de cada campo (padrão de Usuários); 409 para a versão velha; 503 para o storage fora do ar.
- "Dados da empresa" sai por `POST /api/configuracoes/empresa` em multipart (dados + arquivo), como o cadastro com documentos; prazos e preventiva por `PUT` JSON.
- "Remover logo" pede confirmação na própria seção, sem modal; a remoção vale ao salvar a seção. Se o logo não carregar, o menu volta ao selo.
- A solução sugerida da Escala, que reaproveita a mensagem da 015c, também ganha o rodapé, para o texto mostrado e o link do WhatsApp serem iguais.
- README: as faixas saem do "a equipe Movia muda no banco"; HANDOFF §12: "upload de logo por empresa" sai das demandas futuras.

**Verificação (14/10/2026)**
- Backend: `./mvnw verify` completo, 750 testes, sem falhas (BUILD SUCCESS).
- Frontend: `npm run lint`, `npm test` (850 testes) e `npm run build` ok.
- Ponta a ponta: `scripts/verificar.sh --so-e2e e2e/configuracoes.spec.ts` (portas 5462/9064/8162/4262), 4 testes passaram. Na primeira rodada, o CA-5 do ponta a ponta esperava o curso do Thiago Santos fora dos alertas, mas as validades da massa são datas fixas e, em 14/10, ele vence em 20 dias (ainda "Atenção" com 20). O teste passou a conferir os subtítulos "até 7 dias" e "até 20 dias"; o efeito em cada documento continua coberto por `ConfiguracoesComOSeedTest` (CA-5), com o relógio da massa.

**Débitos técnicos**
- Os logos antigos ficam no storage e registrados em `empresa_logo`, sem tela para vê-los.
- `faixa_severidade` continua mapeada como entidade JPA sem a coluna `versao` (lida e gravada por SQL em `FaixasDosPrazosJdbc`).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

> **Nota da coordenação (10/10/2026):** com o logo cadastrado, o alto do menu mostra **só o logo, com 36 px de altura**, como no design atual e na 038 (RN-1). Sem logo, continua o selo com o código e o nome.

Sem QA, por decisão da Isabela.
