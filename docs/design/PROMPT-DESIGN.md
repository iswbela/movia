# Prompt de design — Movia (protótipo de descoberta)

> **Como usar (para a Isabela, não faz parte do prompt)**
> - Copie tudo a partir de "INÍCIO DO PROMPT", cole na ferramenta de design e anexe o `dados-ficticios-design.json` (versão reduzida).
> - Se a ferramenta tiver limite de tamanho, mande primeiro as seções 1–6 e 10–14 (contexto, fluxos, dados, regras e entregáveis). Depois peça as telas em blocos: A1–A5, A6–A10, M1–M6, B1–B9.
> - Este arquivo é gerado. Não edite o `PROMPT-DESIGN.md`: edite o `prompt-design.base.md` e rode `python3 scripts/montar_prompt_design.py`.

---

## INÍCIO DO PROMPT

## 1. Seu papel e o objetivo

Você é designer de produto sênior, com experiência em sistemas de gestão operacional (B2B) usados por gente não técnica.

Desenhe o **protótipo navegável do Movia**: um SaaS multiempresa para empresas de **fretamento contínuo**, que transportam os funcionários de empresas clientes entre a cidade e o local de trabalho, todos os dias e sob contrato.

O protótipo será mostrado ao diretor da primeira empresa cliente (a **Irmãos Lessa**, cliente-piloto) **antes de qualquer linha de código**. Esse diretor:

- cuida de tudo sozinho: operação, manutenção, finanças e contratos;
- hoje trabalha com planilha, papel e WhatsApp;
- não é técnico e usa muito o celular.

**Objetivo desta rodada: descoberta.** O diretor deve olhar e dizer "isso eu faço todo dia", "isso não existe aqui" ou "está faltando tal coisa". Por isso:

- os dados parecem reais e as telas contam histórias concretas da manhã de hoje;
- a fidelidade varia por tela: **ALTA** nas telas que são candidatas ao primeiro produto e **MÉDIA** no resto (veja a marcação em cada tela). Média fidelidade significa layout e conteúdo reais, sem acabamento fino nem todos os estados;
- cada tela tem uma **hipótese**. Ela vai **só nas anotações**, nunca visível na tela, para não influenciar a reação do diretor;
- não invente funcionalidades além do descrito. Se achar que falta algo importante, liste como sugestão na entrega.

**Fontes de dados.** A seção 11 prevalece sobre o JSON anexo. Onde faltar dado, invente algo coerente com o resto e marque "ilustrativo" na anotação.

## 2. Glossário do negócio (use estes termos na interface)

- **Cliente**: empresa que contrata o transporte (mineradora, fábrica, hospital…).
- **Contrato**: acordo com o cliente. Define turnos, dias de operação, forma de cobrança, tolerância de atraso, idade máxima dos veículos e reajuste anual.
- **Linha**: trajeto fixo de um bairro ou cidade até o cliente, com **pontos de embarque** em ordem e horários.
- **Turno**: horário de trabalho dos funcionários do cliente (ex.: A 06:00–14:00). Cada turno gera viagens.
- **Viagem**: um deslocamento numa data. **Ida** leva quem entra no turno (embarque nos pontos, desembarque na portaria); **volta** traz quem sai (embarque na portaria, desembarque nos pontos). Pode ser **regular** ou **extra** (pedida à parte pelo cliente).
- **Escala**: quem dirige e qual veículo faz cada viagem do dia.
- **Prefixo**: número interno do veículo (ex.: 1009). Na garagem, todos chamam o ônibus pelo prefixo, não pela placa.
- **Ocorrência**: algo que aconteceu numa viagem ou com um veículo (atraso, quebra, acidente, passageiro, avaria, objeto esquecido).
- **OS (ordem de serviço)**: registro de manutenção **preventiva** (por km ou por tempo) ou **corretiva**.
- **Medição**: fechamento mensal por contrato. Junta viagens previstas, realizadas, não realizadas, extras, atrasos e **glosas** e calcula o valor a faturar.
- **Glosa**: desconto previsto em contrato por viagem não realizada ou por atraso acima da tolerância. Pode ser **abonada** com justificativa (ex.: atraso autorizado pelo cliente).
- **Vencimentos**: documentos com validade, do veículo (CRLV, seguro, licença de fretamento, aferição do cronotacógrafo), do motorista (CNH, curso de transporte coletivo, exame toxicológico) e da empresa (certidões, alvará, licença).

## 3. Quem usa e o que cada perfil vê

| Perfil | Onde usa | Principal necessidade | O que vê |
|---|---|---|---|
| **Diretor** (usuário principal do protótipo) | Celular e notebook | Saber em 30 segundos se o dia está sob controle, e o que está vencendo ou dando prejuízo | Tudo |
| **Administrativo/financeiro** | Notebook | Medição, faturamento, contas e documentos | Tudo, menos edição de escala e de OS |
| **Tráfego/programação** | Notebook (de madrugada) e celular | Montar e ajustar a escala, tratar ocorrências | Operação, frota (leitura), motoristas, alertas operacionais. Sem financeiro |
| **Manutenção** | Celular e notebook da oficina | OS, plano preventivo e disponibilidade da frota | Frota, manutenção e ocorrências de veículo. Sem financeiro e sem contratos |
| **Motorista** | App no celular | Saber sua escala, fazer o checklist, registrar embarque, ocorrências e km | Só a própria escala e as próprias viagens |
| **Cliente** (hipótese) | Navegador | Relatório do mês, pontualidade e aprovação da medição | Só os próprios contratos |
| **Passageiro** (hipótese) | Link no celular, sem login | Onde está o ônibus e quanto falta para chegar ao ponto dele | Só a própria linha e o próprio ponto |

Mostre que o sistema é **multiempresa**: nome e logo do cliente-piloto ("Irmãos Lessa") no topo, e a marca Movia discreta. Um usuário nunca vê dados de outra empresa. Não é preciso desenhar a troca de empresa.

## 4. Princípios de design (obrigatórios)

1. **Mais fácil que planilha + WhatsApp.** As cinco tarefas mais frequentes (ver o dia, trocar motorista ou veículo, registrar ocorrência, ver o que vence, fechar a medição) devem levar no máximo 3 toques ou cliques a partir do painel.
2. **Linguagem do dono, não de sistema.** "Ônibus 1009 quebrou na linha 302", e não "Evento de indisponibilidade de ativo". Indicadores técnicos viram frases ("1 quebra a cada 18.400 km").
3. **Celular primeiro** para diretor e motorista; **notebook primeiro** para tráfego e administrativo (tabelas densas, filtros).
4. **Status sempre com cor + ícone + texto.** Nunca só cor (acessibilidade e sol forte na garagem).
5. **Toda lista exporta** (Excel e PDF), e o que precisa ir para alguém tem **"Enviar por WhatsApp"** (no protótipo: modal com a prévia da mensagem ou do PDF).
6. **Nada se perde.** Viagens iniciadas, OS e medições nunca são apagadas, só canceladas ou corrigidas com motivo, e com histórico de quem fez o quê e quando.
7. **O sistema avisa antes de virar problema.** Conflitos e vencimentos aparecem onde a decisão é tomada (na escala, no cadastro, no painel), não só numa tela de relatórios.
8. **Formato brasileiro:** dd/mm/aaaa, 24h, R$ 1.234,56, placas Mercosul, km com ponto de milhar.

## 5. Direção visual

- Sóbria, utilitária e confiável: é ferramenta de trabalho de garagem e escritório, não painel decorativo. Alto contraste, tipografia legível (sem serifa, números tabulares nas tabelas).
- Proponha uma identidade simples para a marca **Movia** (logotipo tipográfico e uma cor de destaque) e reserve espaço para o logo do cliente.
- Cores semânticas fixas:
  - verde: ok / concluída;
  - azul: em andamento;
  - cinza: programada;
  - cinza-azulado: aviso de planejamento;
  - amarelo: atenção (≤30 dias);
  - laranja: crítico (≤15 dias);
  - vermelho: vencido / bloqueante / atraso acima da tolerância.
- Tema claro na gestão. **App do motorista com tema escuro automático entre 18h e 6h** (ele dirige de madrugada; tela clara ofusca).
- Área de toque mínima de 48 px no app do motorista; botões principais largos, embaixo, para usar com uma mão.

## 6. Navegação

**Gestão (web, responsiva).** Menu lateral recolhível no desktop. No celular, barra inferior com **Painel · Escala · Alertas · Viagens · Mais**.

- **Painel**
- **Operação**: Escala do dia · Viagens · Ocorrências
- **Contratos**: Clientes e contratos · Linhas e pontos · Passageiros
- **Frota**: Veículos · Manutenção · Multas
- **Motoristas**
- **Financeiro**: Medições · Contas · Rentabilidade
- **Vencimentos e alertas** (também pelo sino no topo, com contador)
- **Configurações**: Usuários e perfis

No topo: busca global (prefixo, placa, motorista, linha, nº de viagem, OS) com resultados agrupados por tipo num menu suspenso, sino de alertas, nome do usuário e perfil.

**App do motorista.** Abas: Hoje · Semana · Ocorrências · Perfil.

**Telas citadas, mas fora do desenho desta rodada** (basta o item de menu): listas "Clientes e contratos" e "Linhas e pontos" (o detalhe de contrato A5 cobre o conteúdo); abas Semana, Ocorrências e Perfil do app (só um rascunho de Semana, se der tempo).

## 7. Telas da gestão

Para cada tela: fidelidade, objetivo, conteúdo, ações, regras e hipótese (só nas anotações). Use os dados da seção 11.

### A1. Painel do dia — ALTA (celular 390 e desktop 1440)

- **Objetivo:** em 30 segundos o diretor sabe se o dia está sob controle.
- **Conteúdo, em ordem de importância.** Use exatamente os rótulos e números do bloco "Painel do dia" da seção 11.
  1. Faixa "**Precisa de você agora**": os 3 conflitos bloqueantes da escala e a ocorrência de quebra (OC-0405), cada um com o botão da ação ("Resolver na escala", "Ver OS").
  2. Viagens de hoje, com mini linha do tempo do dia (04h–01h) e a marca do "agora" às 06:40.
  3. Mapa com os 4 veículos em viagem (linha, percentual do trajeto e horário previsto de chegada), com a legenda "posição do rastreador às 06:39".
  4. Frota e motoristas.
  5. Ocorrências abertas e alertas por severidade, com os 3 mais urgentes listados.
  6. Setembro/2026: valor medido (deixe claro que só 1 de 5 medições foi faturada) e pontualidade.
  7. Próximos 30 dias: a receber, em atraso, a pagar e saldo de hoje.
- **Ações:** tocar em qualquer número leva à lista já filtrada.
- **Regras:** o painel se atualiza sozinho. Mostre "atualizado às 06:40" e o estado sem conexão.
- **Hipótese:** o diretor abre isto todo dia antes das 6h. Se não abrir, o primeiro produto é a escala, e o painel fica para depois.

### A2. Escala do dia — ALTA (desktop 1440 e celular 390)

- **Objetivo:** ver e ajustar quem dirige o quê hoje, com o sistema apontando os erros.
- **Desktop:** quadro com uma linha por **linha de ônibus** (agrupada por contrato) e colunas por horário (04h–01h). Cada viagem é um bloco com sentido, turno, motorista, veículo e status. Painel lateral com os **veículos e motoristas livres**, já indicando quem pode substituir quem (tipo de veículo compatível, documentos em dia, sem sobreposição de horário).
- **Celular:** lista de conflitos no topo; abaixo, as viagens do dia agrupadas por horário. Ao tocar numa viagem: trocar motorista ou veículo com a sugestão em destaque.
- **Conflitos de hoje (textos na seção 11):**
  - **CF-1** ônibus 1009 em manutenção e ainda escalado em 3 viagens;
  - **CF-2** Rogério Campos com toxicológico vencido, dirigindo agora e escalado às 21:05. Para a viagem em curso, a ação é "Afastar após a chegada" (não se troca motorista no meio do trajeto). Para a das 21:05, trocar pelo folguista Adriano Gomes;
  - **CF-3** viagem extra sobreposta à volta regular (mesmo motorista e mesma van). Sugestão: van 1018 com o folguista Anderson Rodrigues;
  - **CF-4** aviso de idade do ônibus 1002.
- **Ações:**
  - arrastar motorista ou veículo para uma viagem (desktop), ou usar "Trocar";
  - "Aplicar sugestão" (troca de 1 clique);
  - "Copiar escala de hoje para amanhã";
  - **"Enviar alterações"** (dia em curso) e **"Publicar escala de amanhã"**. Os dois notificam os motoristas afetados no app e geram a prévia da mensagem de WhatsApp.
- **Regras:**
  - A escala de hoje já foi publicada ontem. Durante o dia, cada troca é enviada aos motoristas afetados por "Enviar alterações", e um conflito pendente não impede enviar as outras trocas.
  - A **escala de amanhã** só pode ser publicada sem conflito bloqueante.
  - Bloco com conflito bloqueante fica vermelho; aviso fica cinza-azulado e não bloqueia nada.
  - Motorista ou veículo com documento obrigatório vencido não pode ser colocado em nova viagem (cursor de proibido e tooltip com o motivo). As viagens em que ele já estava viram conflito.
  - Ao resolver um conflito, ele some da faixa do painel (A1).
  - Toda troca pede uma confirmação curta e entra no histórico da viagem.
- **Estados:** dia sem viagens (domingo para contratos de segunda a sexta), alterações não enviadas, tudo enviado.
- **Hipótese:** a escala hoje é feita no papel ou numa planilha e mandada por WhatsApp. Este é o candidato número 1 a primeiro produto.

### A3. Viagens (lista) — MÉDIA (desktop)

- **Objetivo:** consultar viagens passadas e futuras, criar extras, corrigir e exportar.
- **Conteúdo:** tabela com nº, data, contrato/cliente, linha, turno, sentido, tipo (regular/extra), saída e chegada previstas e reais, veículo, motorista, passageiros (embarcados/previstos), atraso, status e ícone de ocorrência.
- **Filtros:** período, cliente, contrato, linha, turno, sentido, status, motorista, veículo, "só com ocorrência", "só com atraso". Filtros salvos.
- **Ações:**
  - **Nova viagem extra** (contrato, linha ou trajeto livre, data e hora, passageiros previstos; o sistema sugere veículo e motorista livres);
  - editar;
  - **cancelar com motivo**;
  - marcar como **não realizada com motivo** (entra na medição como glosa);
  - exportar Excel/PDF;
  - ações em lote (trocar motorista, cancelar).
- **Regras:**
  - Viagem programada só pode ser excluída se foi criada por engano (confirmação dupla).
  - Viagem iniciada ou concluída nunca é excluída: só corrigida, com motivo e histórico.
  - Editar viagem de um mês cuja medição já foi enviada mostra o aviso "isso altera a medição de setembro".
- **Estados:** desenhe aqui os estados carregando (skeleton), vazio com filtro ("nenhuma viagem com esses filtros — limpar filtros"), erro e sem permissão.

### A4. Viagem (detalhe) — MÉDIA (desktop)

- **Use a viagem 007 da linha 302.** Ela deve contar sozinha a história da quebra: começou no 1009, que quebrou no ponto 2 às 05:28, e terminou no 1007, com 41 min de atraso. No JSON ela tem `trechos`, `pontos_previstos`, `lista_passageiros`, `checklist` e `historico`.
- **Conteúdo:**
  - cabeçalho com status e atraso;
  - linha do tempo (checklist → saída → pontos → quebra → troca de veículo → chegada);
  - mapa do trajeto com os pontos e o local da quebra;
  - os dois trechos, cada um com veículo e km;
  - passageiros previstos × embarcados, com o ponto de cada um e o meio de embarque (QR ou lista);
  - ocorrências vinculadas;
  - histórico de alterações.
- **Ações:** editar, registrar ocorrência, trocar veículo ou motorista, abrir a OS vinculada, exportar comprovante da viagem.

### A5. Contrato (detalhe) — MÉDIA (desktop)

- **Use o CT-2024-007 (Mineração Pedra Alta).**
- **Abas:**
  - **Resumo**: vigência, cobrança, tolerância, glosas, reajuste com contagem regressiva e exigências, com destaque para a idade máxima dos veículos e o aviso do 1002;
  - **Linhas e pontos**: mapa e lista ordenada de pontos com horários; editar a ordem arrastando;
  - **Turnos e dias**;
  - **Passageiros por linha e turno**;
  - **Medições** (histórico mensal);
  - **Documentos** (contrato assinado, aditivos);
  - **Histórico**.
- **Ações:** editar contrato (gera nova versão, com histórico), adicionar linha, duplicar linha, importar lista de passageiros (ver B4).
- **Hipótese:** as regras de cobrança e glosa variam por cliente. Esta tela testa se capturamos a variedade certa (fixo por veículo, por viagem, por km com mínimo).

### A6. Frota (lista) e Veículo (detalhe) — MÉDIA (desktop)

- **Lista:** prefixo, placa, tipo, modelo, ano, idade × idade máxima do contrato atendido, lugares, km atual, consumo de 30 dias, status, linha padrão, próximo vencimento e próxima preventiva. Filtros por status e tipo. Destaques: **1011 parado por documento vencido**, **1009 em manutenção** e o **consumo do 1004 caindo 18%** (ícone de alerta na coluna de consumo).
- **Detalhe (use o 1009):**
  - **Resumo**: foto, dados, status, linha, rastreador;
  - **Documentos**: cada um com validade, situação e arquivo anexo; upload por foto do celular;
  - **Manutenção**: OS do veículo e plano preventivo com barra de "faltam X km";
  - **Consumo**: km/l dos últimos 30 dias × referência (o do 1009 está normal);
  - **Viagens**: inclui o trecho da viagem 007;
  - **Multas**;
  - **Custos** (hipótese).
- **Regra:** documento obrigatório vencido coloca o veículo em "Parado — documento vencido": ele não pode entrar em nova viagem, e as viagens em que já estava viram conflito na escala.

### A7. Motoristas (lista) e Motorista (detalhe) — MÉDIA (desktop)

- **Lista:** nome, status (escalado hoje, reserva, folga, férias), CNH (categoria e validade), curso, toxicológico, horas na semana × limite e próximo vencimento. Destaques: **Rogério Campos** (toxicológico vencido), **Sabrina Silva** (CNH vence em 14 dias) e **Paulo Barbosa** (acima do limite de horas na semana).
- **Detalhe (use Rogério Campos):**
  - dados com CPF mascarado;
  - documentos com validade e anexo;
  - escala da semana;
  - **jornada** (horas da semana × limite configurado, com alerta);
  - ocorrências;
  - multas indicadas a ele.
- **Regras:**
  - Dados pessoais mascarados por padrão; tocar em "mostrar" fica registrado (LGPD).
  - Motorista com documento obrigatório vencido recebe o selo "Não pode ser escalado". A regra é a mesma do veículo (A6).

### A8. Manutenção — MÉDIA (desktop)

**Kanban de OS**

- **Colunas:** Aberta · Em diagnóstico · Aguardando peça · Em execução · Concluída. Canceladas ficam num filtro à parte. Uma OS reaberta volta para "Em diagnóstico" com o selo **RETRABALHO**.
- **Cartão:** nº da OS, prefixo, tipo (preventiva/corretiva), origem (plano, ocorrência, checklist, tráfego), oficina (própria ou terceirizada), tempo parado e selo "impede rodar". A OS-0231 (concluída) mostra o selo RETRABALHO.
- **Transições permitidas (validar ao arrastar):**
  - Aberta → Em diagnóstico, Em execução ou Cancelada;
  - Em diagnóstico → Aguardando peça, Em execução ou Cancelada;
  - Aguardando peça → Em execução ou Cancelada;
  - Em execução → Aguardando peça ou Concluída;
  - Concluída → Em diagnóstico (reabrir, marca retrabalho).
- **Mensagens de bloqueio:**
  - transição não permitida: o cartão volta ao lugar com "Antes de concluir, a OS precisa passar por Em execução" (ou o equivalente para cada caso);
  - concluir sem os dados: "Para concluir, informe custo de peças, mão de obra e o km do veículo".
- **Regra:** OS com "impede rodar" aberta, ou qualquer OS em execução, deixa o veículo "Em manutenção". As viagens dele viram conflito na escala.

**Detalhe da OS** (painel lateral): descrição, fotos, peças, custos, oficina, responsável, previsão, histórico e vínculo com a ocorrência de origem.

**Plano preventivo:** tabela por veículo e item (troca de óleo a cada 15.000 km, freios a cada 30.000 km, ar-condicionado a cada 180 dias…), com faltam km/dias e situação (em dia, próxima, vencida). Botão "Gerar OS". Destaques: **1005 faltam 420 km** e **1003 alinhamento vencido há 1.200 km**.

**Indicadores:** três frases de setembro/2026 (seção 11), com "ver mais" para os demais, e o número de OS abertas agora.

### A9. Vencimentos e alertas — ALTA (desktop 1440 e celular 390)

- **Objetivo:** nada vencer sem alguém saber antes.
- **Conteúdo:** os 18 alertas da seção 11, agrupados por severidade (vencido, crítico ≤15 dias, atenção ≤30 dias, aviso de planejamento) e filtráveis por categoria (documento, preventiva, jornada, contrato, frota, consumo, multa).
- **Ações:**
  - marcar como "em andamento" com responsável;
  - anexar o documento renovado (atualiza a validade e tira o alerta);
  - adiar lembrete;
  - configurar antecedência dos avisos e quem recebe (app, e-mail, WhatsApp): só um modal simples.
- **Hipótese:** hoje os vencimentos ficam na cabeça do diretor ou num caderno. Uma multa ou um ônibus parado por documento já custou dinheiro.

### A10. Medições (lista do mês e detalhe) — ALTA (desktop 1440)

- **Lista (setembro/2026):** 5 contratos com previstas, realizadas, não realizadas, extras, atrasos, pontualidade, valor e status.
- **Status:** Rascunho → Em conferência → Enviada ao cliente → Aprovada → Faturada (com nº da NF). "Contestada pelo cliente" volta para Em conferência.
- **Detalhe (use o CT-2024-007, em conferência):**
  - itens do cálculo (valor fixo, extras, glosas);
  - lista das 4 viagens não realizadas e dos 7 atrasos, com data, linha, motivo e glosa, e um link "ver viagem";
  - **o abono é feito nesta lista**: "Abonar" com justificativa obrigatória, só nas glosas marcadas como "pode ser abonada";
  - total recalculado na hora.
- **Ações:** "Gerar PDF para o cliente" (prévia: logo, período, resumo, tabela de viagens e pontualidade), "Enviar ao cliente" (e-mail/WhatsApp), "Marcar como aprovada" e "Registrar nota fiscal".
- **Regras:**
  - A medição nasce automaticamente das viagens do mês.
  - Alterar uma viagem depois de "Enviada" exige confirmação e gera uma nova versão da medição.
  - O painel (A1) não precisa refletir as mudanças feitas no protótipo.
- **Hipótese:** fechar o mês hoje leva dias de planilha e é onde se perde dinheiro (extra não cobrada, glosa errada). Candidato forte a primeiro produto, junto com a escala.

## 8. App do motorista (celular 390)

O personagem é **Thiago Santos**: linha 401, viagem 015 às 07:05, micro 1012. Às 06:40 ele ainda não começou. No JSON, a viagem dele tem `pontos_previstos`, `lista_passageiros` e `checklist`.

- **M6. Login — MÉDIA:** CPF + código enviado por SMS/WhatsApp. Sem senha complexa.
- **M1. Hoje — ALTA:** próximas viagens do dia em cartões grandes (horário, linha, sentido, veículo, primeiro ponto, passageiros previstos). Aviso: "Seu curso de transporte coletivo vence em 03/11 — fale com o escritório".
- **M2. Checklist e início — ALTA:**
  - Itens com "OK / Problema" e foto obrigatória quando é problema.
  - Itens **graves** (pneus, freios, luzes, portas/saída de emergência, extintor) **bloqueiam "Iniciar viagem"**: o app avisa o tráfego e mostra "Aguarde a liberação ou a troca de veículo".
  - Itens não graves (cintos, limpeza, ar-condicionado, documentos a bordo) só abrem uma OS e deixam seguir.
  - Depois: km inicial (digitar ou foto do odômetro) e o botão grande **Iniciar viagem**.
- **M3. Viagem em andamento — ALTA (duas variações):**
  - **Ida:** pontos em ordem, com horário previsto. Em cada ponto, embarque por **QR code do crachá** ou marcação na lista; contador de embarcados.
  - **Volta:** embarque de todos na portaria (uma única lista de conferência); os pontos viram desembarques.
  - **Sem internet:** banner "Sem internet — 3 registros aguardando envio". O QR é conferido contra a lista da linha baixada no início da viagem, e tudo sincroniza depois, sem duplicar.
  - **Segurança:** com o veículo em movimento, só ficam ativos 4 botões grandes de **ocorrência rápida** (Atraso, Quebra, Acidente, Passageiro), que registram tipo, local e hora com um toque. Foto, áudio e texto só com o veículo parado ("Pare o veículo para completar").
- **M4. Ocorrência (veículo parado) — MÉDIA:** tipo em ícones grandes, foto e **áudio** em vez de texto; completa a ocorrência rápida ou cria uma nova; envio imediato para o tráfego.
- **M5. Finalizar — MÉDIA:** km final, resumo (duração, embarcados, ocorrências) e confirmação.
- **Hipótese:** os motoristas têm celular com internet e aceitam usar um app. Precisamos saber se é viável, e se é melhor app ou link.

## 9. Telas B — MÉDIA (uma tela cada, para provocar a conversa)

- **B1. Rentabilidade por contrato** (setembro): receita × custos (combustível, motoristas, manutenção, veículos) e margem, com os números da seção 11. Destaque: o **Hospital Vida Plena com margem negativa**. Aviso bem visível: "custos estimados — regras de rateio a confirmar".
- **B2. Contas a pagar e a receber:** listas dos próximos 30 dias separando "em atraso" de "a vencer", e gráfico simples de saldo previsto dia a dia, partindo do saldo de hoje. Destaque: a NF em atraso da Atlas Log.
- **B3. Ocorrências (lista):** filtros por tipo, gravidade, status, veículo e linha; responsável e histórico de cada uma.
- **B4. Passageiros da linha:** lista por linha e turno com matrícula e ponto. **Importar planilha do cliente**: arrastar o Excel → prévia → mapear colunas → mostrar quem entrou, quem saiu, quem mudou de ponto e quem ficou com ponto não reconhecido (dados na seção 11).
- **B5. Portal do cliente** (usuária Renata Duarte, Mineração Pedra Alta): relatório do mês (viagens, pontualidade, ocupação por linha, ocorrências) e "Aprovar medição" / "Contestar com comentário". **O trecho "Aprovar" é ALTA fidelidade**, porque faz parte do fluxo 4.
- **B6. Link do passageiro** ("Onde está meu fretado"):
  - **Link individual por passageiro**, enviado pela empresa ou pelo RH do cliente por WhatsApp/SMS. Abre sem login e mostra só a linha e o ponto dele.
  - Use a linha 401, ponto "Av. Cristiano Machado, 7000", em dois estados: **antes da saída** (06:40: ônibus 1012 ainda na garagem, sai às 07:05, previsão no seu ponto) e **a caminho** (ilustrativo: mapa, tempo até o ponto, aviso de atraso).
- **B7. Multas:** lista com prazo para indicar o condutor e o **motorista sugerido automaticamente pela escala** (regra na seção 11); ação "Confirmar indicação".
- **B8. Usuários e perfis:** lista de usuários, convite e matriz de permissões por perfil (seção 3).
- **B9. Login da gestão** e recuperação de acesso.

## 10. Fluxos para deixar clicáveis

Cada fluxo começa do estado inicial da seção 11 (os fluxos são independentes). **Essenciais: 1, 2 e 4. Desejáveis: 3 e 5.**

1. **06:40, diretor no celular:** Painel → faixa "Precisa de você" → CF-1 → escala no celular com as 3 viagens do 1009 em vermelho → "Aplicar sugestão" (1007) → "Enviar alterações" → prévia da mensagem aos motoristas → volta ao painel com 2 conflitos bloqueantes restantes.
2. **Documento vencido:** alerta do toxicológico (A9) → Rogério Campos (A7) → selo "Não pode ser escalado" → escala → viagem em curso: "Afastar após a chegada" → viagem das 21:05: trocar por Adriano Gomes → "Enviar alterações".
3. **Motorista Thiago Santos:** login → Hoje (com o aviso do curso) → checklist com problema não grave (ar-condicionado) e foto → iniciar sem internet → embarque por QR em 2 pontos → em movimento, toque em "Atraso" → parado no ponto seguinte, completa com áudio → internet volta e sincroniza → finalizar.
4. **Fechamento do mês:** Medições de setembro → CT-2024-007 em conferência → abrir a glosa marcada como "pode ser abonada" → "ver viagem" e voltar → abonar com justificativa → total recalculado (valor na seção 11) → gerar PDF → enviar ao cliente → portal do cliente (B5) aprova → registrar a NF 1.285 → status "Faturada".
5. **Manutenção:** Kanban → tentar arrastar a OS-0240 de Aberta para Concluída (bloqueado, com a mensagem de transição) → abrir a OS-0238 (micro 1015, em execução) → "Concluir" sem custos (bloqueado, com a mensagem de campos) → preencher custos e km → concluir → o 1015 volta a "Disponível" (frota: 16 de 18 aptos) e o plano preventivo recalcula o próximo km.

## 11. Dados fictícios (use exatamente estes; a massa completa está no JSON anexo)

### Relógio da demonstração

Terça-feira, **06/10/2026, 06:40**. Todas as telas refletem esse momento.

### Painel do dia — rótulos e números exatos

- **Viagens hoje:** 53 — 10 concluídas · 4 em andamento · 39 programadas · 2 com atraso acima da tolerância
- **Escala:** 4 conflitos (3 bloqueantes, 1 aviso)
- **Frota:** 15 de 18 aptos (4 em viagem, 11 livres agora) · 2 em manutenção · 1 parado por documento
- **Motoristas:** 31 — 26 escalados · 2 reserva · 2 folga · 1 férias
- **Ocorrências abertas:** 3
- **Alertas:** 4 vencidos · 5 críticos · 6 atenção · 3 avisos
- **Setembro/2026:** valor medido R$ 410.535,00 (1 de 5 medições faturada) · pontualidade 99,1%
- **Próximos 30 dias:** a receber R$ 410.618,00 (+ R$ 24.200,00 em atraso) · a pagar R$ 303.230,00 · saldo hoje R$ 248.400,00

### Clientes e contratos

| Contrato | Cliente | Turnos | Dias | Cobrança | Tolerância | Idade máx. | Vigência | Reajuste |
|---|---|---|---|---|---|---|---|---|
| CT-2024-007 | Mineração Pedra Alta | A 06:00–14:00, B 14:00–22:00, C 22:00–06:00 | todos os dias | Fixo mensal por veículo: R$ 58.500,00; extra R$ 890,00; glosa R$ 650,00/viagem não realizada e R$ 150,00/atraso | 10 min | 8 anos | 01/03/2024 a 28/02/2027 | IPCA em 01/03 |
| CT-2025-002 | Laticínios Vertente | 1º 05:00–13:20, 2º 13:20–21:40 | segunda a sábado | Por viagem: R$ 215,00 | 15 min | 10 anos | 15/01/2025 a 31/12/2026 | INPC em 01/01 |
| CT-2023-011 | Metalúrgica Ferrovale | 1º 06:00–15:00, 2º 15:00–23:48 | segunda a sexta | Por km: R$ 13,60/km, mínimo R$ 80.000,00/mês | 10 min | 10 anos | 01/07/2023 a 30/06/2028 | IPCA em 01/07 |
| CT-2025-009 | Atlas Log — Centro de Distribuição | ADM 08:00–18:00 | segunda a sexta | Fixo mensal: micro R$ 13.800,00 / van R$ 10.400,00; extra R$ 380,00 | 15 min | 6 anos | 01/11/2025 a 31/10/2027 | IPCA em 01/11 |
| CT-2026-001 | Hospital Vida Plena | Diurno 07:00–19:00, Noturno 19:00–07:00 | todos os dias | Por viagem: R$ 180,00 | 10 min | 7 anos | 01/02/2026 a 31/01/2027 | IPCA em 01/02 |

### Linhas

| Linha | Nome | Contrato | km | Duração | Veículo padrão | Pontos (+ portaria) | Motorista por turno |
|---|---|---|---|---|---|---|---|
| 101 | Contagem (Eldorado) → Mina Pedra Alta | CT-2024-007 | 62 | 75 min | 1001 | 4 | A: Ademir Pereira; B: Cícero Valadares; C: Fernando Martins |
| 102 | BH (Barreiro) → Mina Pedra Alta | CT-2024-007 | 48 | 65 min | 1002 | 4 | A: Gustavo Araújo; B: Reginaldo Tavares; C: Elaine Fonseca |
| 103 | Nova Lima (Centro) → Mina Pedra Alta | CT-2024-007 | 31 | 45 min | 1003 | 3 | A: José Rezende; B: Joaquim Nascimento; C: Rogério Campos |
| 104 | Itabirito (Centro) → Mina Pedra Alta | CT-2024-007 | 14 | 30 min | 1004 | 3 | A: Ricardo Vieira; B: Rodrigo Pinto; C: Marcos Nogueira |
| 201 | Sete Lagoas (Centro) → Fábrica Vertente | CT-2025-002 | 12 | 30 min | 1013 | 3 | 1º: Kátia Dias; 2º: Caio Barros |
| 202 | Prudente de Morais → Fábrica Vertente | CT-2025-002 | 22 | 35 min | 1014 | 3 | 1º: Robson Bittencourt; 2º: Leandro Fernandes |
| 301 | Betim (Centro) → Ferrovale | CT-2023-011 | 28 | 40 min | 1005 | 3 | 1º: Márcio Costa; 2º: Sabrina Silva |
| 302 | Contagem (Cidade Industrial) → Ferrovale | CT-2023-011 | 22 | 40 min | 1009 | 4 | 1º: Vinícius Lima; 2º: Bruno Carvalho |
| 303 | Igarapé → Ferrovale | CT-2023-011 | 25 | 40 min | 1006 | 3 | 1º: Ronaldo Cavalcante; 2º: Valdir Machado |
| 401 | BH (Estação Vilarinho) → CD Atlas | CT-2025-009 | 24 | 45 min | 1012 | 3 | ADM: Thiago Santos |
| 402 | Contagem (Centro) → CD Atlas | CT-2025-009 | 11 | 25 min | 1016 | 2 | ADM: Paulo Barbosa |
| 501 | BH (Estação Central) → Hospital Vida Plena | CT-2026-001 | 10 | 35 min | 1017 | 3 | Diurno: Hélio Correia; Noturno: Wellington Teixeira |

### Frota (18 veículos)

| Prefixo | Placa | Tipo | Modelo | Ano | Lugares | km atual | Consumo 30d (km/l) | Status agora | Linha padrão |
|---|---|---|---|---|---|---|---|---|---|
| 1001 | GWK4R35 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2019 | 44 | 664.567 | 2,6 | Em viagem | 101 |
| 1002 | RSZ0D11 | onibus | Mercedes-Benz O-500 U / Caio Millennium | 2018 | 46 | 652.086 | 2,65 | Em viagem | 102 |
| 1003 | QOM3A20 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2021 | 44 | 420.046 | 2,54 | Em viagem | 103 |
| 1004 | RVP0A95 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2022 | 46 | 340.578 | 2,13 | Disponível | 104 |
| 1005 | GNQ3F55 | onibus | Volkswagen 17.230 OD / Marcopolo Torino | 2020 | 44 | 501.869 | 2,68 | Disponível | 301 |
| 1006 | RWH3D25 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2019 | 46 | 689.096 | 2,6 | Disponível | 303 |
| 1007 | GOX9M96 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2023 | 46 | 270.377 | 2,67 | Disponível | reserva |
| 1008 | GKK7F82 | onibus | Mercedes-Benz O-500 U / Caio Millennium | 2016 | 46 | 858.833 | 2,61 | Disponível | reserva |
| 1009 | HDP0R23 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2017 | 46 | 778.310 | 2,6 | Em manutenção | 302 |
| 1010 | QCC1Y66 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2024 | 46 | 241.086 | 2,66 | Disponível | reserva |
| 1011 | PFG9J23 | onibus | Mercedes-Benz OF-1721 / Caio Apache Vip | 2018 | 46 | 721.312 | 2,62 | Parado — documento vencido | reserva |
| 1012 | PXF0N11 | micro | Volare W9 Fly | 2022 | 30 | 279.491 | 4,07 | Disponível | 401 |
| 1013 | ROF5Q39 | micro | Volare W9 Fly | 2019 | 30 | 466.762 | 4,17 | Disponível | 201 |
| 1014 | RVM0Z47 | micro | Volare V8L | 2020 | 32 | 428.390 | 4,1 | Disponível | 202 |
| 1015 | QSR9C94 | micro | Volare W9 Fly | 2021 | 30 | 333.629 | 4,23 | Em manutenção | reserva |
| 1016 | PDP2Q11 | van | Renault Master Executive | 2023 | 16 | 218.195 | 7,47 | Disponível | 402 |
| 1017 | PMX1X30 | van | Renault Master Executive | 2021 | 16 | 287.853 | 7,74 | Em viagem | 501 |
| 1018 | GJK8Y81 | van | Renault Master Executive | 2024 | 16 | 143.263 | 7,35 | Disponível | reserva |

### Motoristas fora da escala de hoje

- Luiz Batista — folga (Equipe 12x36 do Hospital Vida Plena — folga hoje)
- Sérgio Quintino — folga (Equipe 12x36 do Hospital Vida Plena — folga hoje)
- Adriano Gomes — ativo (Folguista / reserva — sem escala fixa)
- Anderson Rodrigues — ativo (Folguista / reserva — sem escala fixa)
- Rafael Freitas — ferias (Férias de 21/09 a 20/10/2026)

Personagens: **Thiago Santos** é o motorista do app (linha 401, viagem 015 às 07:05, micro 1012; curso de transporte coletivo vence em 03/11/2026). **Paulo Barbosa** está com 47 h na semana (limite 44 h).

### Viagens de hoje que já começaram ou têm problema

| Viagem | Linha | Turno | Sentido | Saída prev. | Chegada prev. | Real | Veículo | Motorista | Status | Pass. | Observação |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 001 | 202 | 1º | ida | 04:15 | 04:50 | 04:18→04:50 | 1014 | Robson Bittencourt | Concluída | 25/28 |  |
| 002 | 201 | 1º | ida | 04:20 | 04:50 | 04:21→04:50 | 1013 | Kátia Dias | Concluída | 26/27 |  |
| 003 | 101 | A | ida | 04:35 | 05:50 | 04:33→05:50 | 1001 | Ademir Pereira | Concluída | 32/35 |  |
| 004 | 102 | A | ida | 04:45 | 05:50 | 04:45→06:04 | 1002 | Gustavo Araújo | Concluída | 32/35 | atraso 14 min |
| 005 | 103 | A | ida | 05:05 | 05:50 | 05:07→05:47 | 1003 | José Rezende | Concluída | 34/37 |  |
| 006 | 301 | 1º | ida | 05:10 | 05:50 | 05:10→05:52 | 1005 | Márcio Costa | Concluída | 37/39 |  |
| 007 | 302 | 1º | ida | 05:10 | 05:50 | 05:10→06:31 | 1007 | Vinícius Lima | Concluída | 32/36 | atraso 41 min; começou no 1009, terminou no 1007 |
| 008 | 303 | 1º | ida | 05:10 | 05:50 | 05:11→05:54 | 1006 | Ronaldo Cavalcante | Concluída | 34/34 |  |
| 009 | 104 | A | ida | 05:20 | 05:50 | 05:21→05:47 | 1004 | Ricardo Vieira | Concluída | 33/33 |  |
| 010 | 101 | C | volta | 06:05 | 07:20 | 06:08→— | 1001 | Fernando Martins | Em andamento | 34/35 | 44% do trajeto, chega às 07:24 |
| 011 | 102 | C | volta | 06:05 | 07:10 | 06:06→— | 1002 | Elaine Fonseca | Em andamento | 37/40 | 53% do trajeto, chega às 07:14 |
| 012 | 103 | C | volta | 06:05 | 06:50 | 06:05→— | 1003 | Rogério Campos | Em andamento | 37/38 | conflito CF-2; 78% do trajeto, chega às 06:52 |
| 013 | 104 | C | volta | 06:05 | 06:35 | 06:03→06:39 | 1004 | Marcos Nogueira | Concluída | 35/35 |  |
| 014 | 501 | Diurno | ida | 06:15 | 06:50 | 06:16→— | 1017 | Hélio Correia | Em andamento | 10/12 | 71% do trajeto, chega às 06:54 |
| 015 | 401 | ADM | ida | 07:05 | 07:50 | — | 1012 | Thiago Santos | Programada | —/25 | viagem do app do motorista |
| 031 | 302 | 2º | ida | 14:10 | 14:50 | — | 1009 | Bruno Carvalho | Programada | —/40 | conflito CF-1 |
| 034 | 302 | 1º | volta | 15:05 | 15:45 | — | 1009 | Vinícius Lima | Programada | —/36 | conflito CF-1 |
| 037 | 402 | ADM | volta | 18:05 | 18:30 | — | 1016 | Paulo Barbosa | Programada | —/13 | conflito CF-3 |
| 042 | 103 | C | ida | 21:05 | 21:50 | — | 1003 | Rogério Campos | Programada | —/38 | conflito CF-2 |
| 051 | 302 | 2º | volta | 23:53 | 00:33 | — | 1009 | Bruno Carvalho | Programada | —/40 | conflito CF-1 |
| 053 | 402 | ADM | volta | 17:40 | 18:20 | — | 1016 | Paulo Barbosa | Programada | —/12 | conflito CF-3; EXTRA |

As demais 32 viagens de hoje estão programadas e sem problema (lista completa no JSON).

Viagem 007 em dois trechos: 1009 de 05:10 a 05:28 (7 km, quebrou no ponto 2); 1007 de 06:05 a 06:31 (16 km). Aparece no histórico dos dois veículos.

### Conflitos da escala de hoje

- **CF-1 — veiculo_indisponivel (bloqueante)**: Ônibus 1009 está em manutenção (OS-0241) e continua escalado em 3 viagens da linha 302. Sugestão do sistema: Trocar para o ônibus 1007 (reserva, 46 lugares, 2023 — atende a idade máxima de 10 anos do contrato).
- **CF-2 — documento_vencido (bloqueante)**: Rogério Campos está com o exame toxicológico vencido desde 05/10/2026, está dirigindo agora (volta do turno C, linha 103, chegada prevista às 06:52) e está escalado hoje às 21:05. Sugestão do sistema: Viagem em curso: não dá para trocar no meio do trajeto — confirmar a chegada e afastar até o exame. Viagem das 21:05: escalar o folguista Adriano Gomes.
- **CF-3 — sobreposicao (bloqueante)**: Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: a extra das 17:40–18:20 e a volta regular das 18:05. Sugestão do sistema: Fazer a extra com a van 1018 (reserva) e o folguista Anderson Rodrigues.
- **CF-4 — idade_veiculo (aviso)**: Ônibus 1002 (2018) completa 8 anos — limite do contrato CT-2024-007 (Mineração Pedra Alta). Planejar substituição até 31/12/2026 (regra a confirmar no contrato). Sugestão do sistema: Avaliar o 1010 (2024) para a linha 102.

### Ocorrências

| Nº | Quando | Tipo | Gravidade | Veículo | Status | Descrição |
|---|---|---|---|---|---|---|
| OC-0406 | 06/10 06:04 | atraso | media | 1002 | aberta | Trânsito intenso no Anel Rodoviário (acidente na pista). Chegada 14 min após o previsto — acima da tolerância do contrato (10 min). |
| OC-0405 | 06/10 05:28 | quebra | alta | 1009 | em_tratamento | Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 (Av. Babita Camargos, 800). 21 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados nos pontos 3 e 4. Guincho acionado. |
| OC-0404 | 06/10 04:31 | passageiro | baixa | 1013 | aberta | Passageiro da lista não estava no ponto Bairro Progresso. Motorista aguardou 3 min e seguiu. |
| OC-0403 | 05/10 22:41 | objeto_esquecido | baixa | 1003 | resolvida | Mochila preta esquecida no ônibus 1003 (linha 103). Guardada na garagem. |
| OC-0402 | 03/10 14:12 | avaria | media | 1006 | resolvida | Retrovisor direito quebrado em manobra no pátio do cliente (Ferrovale). |
| OC-0401 | 01/10 06:18 | atraso | media | 1001 | resolvida | Chuva forte na BR-040, atraso de 22 min (linha 101). |

### Alertas (central de vencimentos)

| Severidade | Alerta | Vence em | Dias |
|---|---|---|---|
| Vencido | Licença/vistoria de fretamento (órgão estadual — a confirmar) — Veículo 1011 | 30/09/2026 | -6 |
| Vencido | Exame toxicológico — Rogério Campos | 05/10/2026 | -1 |
| Vencido | Alinhamento e balanceamento — veículo 1003 (vencida há 1.200 km) | — | — |
| Vencido | Revisão de freios — veículo 1015 (vencida há 150 km) | — | — |
| Crítico (≤15 dias) | Indicar condutor da multa MUL-030 (veículo 1013) | 09/10/2026 | 3 |
| Crítico (≤15 dias) | Seguro APP/RC — Veículo 1003 | 15/10/2026 | 9 |
| Crítico (≤15 dias) | Certidão de regularidade do FGTS (CRF) — Empresa | 18/10/2026 | 12 |
| Crítico (≤15 dias) | CNH — Sabrina Silva | 20/10/2026 | 14 |
| Crítico (≤15 dias) | Indicar condutor da multa MUL-031 (veículo 1004) | 20/10/2026 | 14 |
| Atenção (≤30 dias) | Aferição do cronotacógrafo — Veículo 1006 | 28/10/2026 | 22 |
| Atenção (≤30 dias) | CRLV (licenciamento 2026) — Veículo 1014 | 31/10/2026 | 25 |
| Atenção (≤30 dias) | Reajuste anual (IPCA) do contrato CT-2025-009 — Atlas Log | 01/11/2026 | 26 |
| Atenção (≤30 dias) | Curso de transporte coletivo de passageiros — Thiago Santos | 03/11/2026 | 28 |
| Atenção (≤30 dias) | Troca de óleo do motor e filtros — veículo 1005 (faltam 420 km) | — | — |
| Atenção (≤30 dias) | Jornada de Paulo Barbosa: 47 h na semana (limite 44 h) e intervalo curto entre jornadas | — | — |
| Aviso (planejamento) | Contrato CT-2025-002 — Laticínios Vertente vence: iniciar renovação | 31/12/2026 | 86 |
| Aviso (planejamento) | Ônibus 1002 atinge a idade máxima do contrato CT-2024-007 (8 anos) | 31/12/2026 | 86 |
| Aviso (planejamento) | Consumo do ônibus 1004 caiu 18% nos últimos 30 dias (2,13 km/l; referência 2,6) | — | — |

### Ordens de serviço (manutenção)

| OS | Veículo | Tipo | Status | Impede rodar | Oficina | Abertura | Previsão | Descrição |
|---|---|---|---|---|---|---|---|---|
| OS-0241 | 1009 | corretiva | em_diagnostico | sim | Própria | 06/10 05:40 | 07/10 12:00 | Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa. |
| OS-0240 | 1005 | preventiva | aberta | não | Própria | 05/10 16:10 | 08/10 09:00 | Troca de óleo do motor e filtros (15.000 km). Agendada para quinta, sem viagens do 1005 no horário. |
| OS-0239 | 1017 | corretiva | aberta | não | Terceirizada — Refrigeração Frio Bom (fictícia) | 05/10 19:55 | 09/10 18:00 | Ar-condicionado do salão gelando pouco. |
| OS-0238 | 1015 | preventiva | em_execucao | sim | Própria | 05/10 08:00 | 06/10 17:00 | Revisão de freios + lubrificação geral. |
| OS-0236 | 1008 | corretiva | aguardando_peca | não | Terceirizada — Oficina Diesel Forte (fictícia) | 02/10 10:20 | 09/10 18:00 | Ruído na suspensão traseira (não impede rodar). Bucha da barra estabilizadora. |
| OS-0235 | 1006 | corretiva | concluida | não | Própria | 03/10 15:00 | 04/10 12:00 | Troca do retrovisor direito. |
| OS-0233 | 1003 | corretiva | concluida | não | Própria | 01/10 07:30 | 01/10 15:00 | Pneu dianteiro esquerdo com desgaste irregular — troca de 2 pneus. |
| OS-0231 | 1008 | corretiva | concluida (RETRABALHO) | sim | Terceirizada — Oficina Diesel Forte (fictícia) | 26/09 09:00 | 27/09 18:00 | Freio traseiro chiando — reaberta 2 dias após a conclusão. |
| OS-0230 | 1012 | preventiva | cancelada | não | Própria | 25/09 08:00 | — | Lubrificação geral. |

Indicadores de manutenção de **setembro/2026** (mostrar como frases): 1 quebra a cada 18.400 km rodados; cada conserto deixou o veículo parado 7,2 h em média; 86% das preventivas feitas no prazo. Em "ver mais": disponibilidade física 93,8%, retrabalho 4,8%, custo R$ 29.251,24 (R$ 0,56/km). Agora: 5 OS abertas.

### Medição de setembro/2026

| Contrato | Cliente | Previstas | Realizadas | Não realiz. | Extras | Atrasos | Pontualidade | Valor | Status |
|---|---|---|---|---|---|---|---|---|---|
| CT-2024-007 | Mineração Pedra Alta | 720 | 716 | 4 | 3 | 7 | 99,0% | R$ 233.020,00 | Em conferência |
| CT-2025-002 | Laticínios Vertente | 208 | 207 | 1 | 2 | 2 | 99,0% | R$ 44.935,00 | Enviada ao cliente |
| CT-2023-011 | Metalúrgica Ferrovale | 252 | 252 | 0 | 0 | 3 | 98,8% | R$ 85.680,00 | Aprovada pelo cliente |
| CT-2025-009 | Atlas Log — Centro de Distribuição | 84 | 84 | 0 | 1 | 0 | 100,0% | R$ 24.580,00 | Faturada (NF 1.284) |
| CT-2026-001 | Hospital Vida Plena | 120 | 120 | 0 | 4 | 1 | 99,2% | R$ 22.320,00 | Rascunho |

Detalhe da medição CT-2024-007 (em conferência):

- Valor mensal — 4 veículos × R$ 58.500,00: R$ 234.000,00
- Viagens extras — 3 × R$ 890,00: R$ 2.670,00
- Glosa — 4 viagens não realizadas × R$ 650,00: -R$ 2.600,00
- Glosa — 7 atrasos acima da tolerância × R$ 150,00: -R$ 1.050,00
- **Total: R$ 233.020,00**

Viagens que geraram glosa (clicáveis no detalhe):

- 02/09/2026 — V-20260902-028 — linha 103, turno A, volta — não realizada — Via interditada pela polícia (manifestação) — glosa R$ 650,00
- 05/09/2026 — V-20260905-006 — linha 104, turno A, ida — não realizada — Pneu furado na saída da garagem — glosa R$ 650,00
- 08/09/2026 — V-20260908-010 — linha 101, turno C, volta — não realizada — Quebra do veículo sem reserva disponível a tempo — glosa R$ 650,00
- 09/09/2026 — V-20260909-023 — linha 104, turno B, ida — atraso de 39 min — Chuva forte — glosa R$ 150,00
- 12/09/2026 — V-20260912-029 — linha 103, turno C, ida — atraso de 23 min — Saída atrasada da garagem — glosa R$ 150,00
- 17/09/2026 — V-20260917-009 — linha 104, turno A, ida — não realizada — Motorista faltou sem aviso — glosa R$ 650,00
- 18/09/2026 — V-20260918-040 — linha 101, turno C, ida — atraso de 22 min — Desvio por obra — glosa R$ 150,00
- 20/09/2026 — V-20260920-005 — linha 101, turno C, volta — atraso de 29 min — Trânsito intenso — glosa R$ 150,00
- 24/09/2026 — V-20260924-013 — linha 104, turno C, volta — atraso de 38 min — Acidente na via — glosa R$ 150,00
- 29/09/2026 — V-20260929-048 — linha 103, turno B, volta — atraso de 23 min — Passageiro passou mal no trajeto — glosa R$ 150,00
- 30/09/2026 — V-20260930-043 — linha 104, turno C, ida — atraso de 26 min — Bloqueio na via (obra) autorizado pelo cliente — glosa R$ 150,00 — **pode ser abonada**

No fluxo 4, abone a glosa de 30/09/2026: o total passa de R$ 233.020,00 para **R$ 233.170,00**. A próxima nota fiscal é a **NF 1.285**.

### Rentabilidade por contrato — setembro/2026 (custos estimados, tudo fictício)

| Contrato | Receita | Combustível | Motoristas | Manutenção | Veículos | Margem | Margem % |
|---|---|---|---|---|---|---|---|
| CT-2024-007 — Mineração Pedra Alta | R$ 233.020,00 | R$ 86.229,79 | R$ 74.200,00 (14 mot.) | R$ 21.007,19 | R$ 31.200,00 | R$ 20.383,02 | 8,7% |
| CT-2025-002 — Laticínios Vertente | R$ 44.935,00 | R$ 6.807,38 | R$ 21.200,00 (4 mot.) | R$ 2.078,51 | R$ 9.800,00 | R$ 5.049,11 | 11,2% |
| CT-2023-011 — Metalúrgica Ferrovale | R$ 85.680,00 | R$ 19.498,50 | R$ 31.800,00 (6 mot.) | R$ 4.750,20 | R$ 23.400,00 | R$ 6.231,30 | 7,3% |
| CT-2025-009 — Atlas Log — Centro de Distribuição | R$ 24.580,00 | R$ 2.223,73 | R$ 10.600,00 (2 mot.) | R$ 802,78 | R$ 8.200,00 | R$ 2.753,49 | 11,2% |
| CT-2026-001 — Hospital Vida Plena | R$ 22.320,00 | R$ 1.330,44 | R$ 21.200,00 (4 mot.) | R$ 612,56 | R$ 3.300,00 | -R$ 4.123,00 | -18,5% |

Custo de motorista usado: R$ 5.300,00/mês com encargos. A rentabilidade rateia 30 dos 31 motoristas (R$ 159.000,00); o motorista de férias fica no custo geral. A folha + FGTS + INSS das contas a pagar inclui também escritório e oficina.

### Multas aguardando indicação de condutor

- MUL-031 — veículo 1004, 18/09/2026 13:22, Velocidade até 20% acima da máxima, R$ 130,16, 4 pontos. Sugerido pela escala: **Rodrigo Pinto** (Escala de 18/09: ida do turno B da linha 104 (13:20–13:50) com o 1004). Prazo: 20/10/2026.
- MUL-030 — veículo 1013, 09/09/2026 04:41, Avançar sinal vermelho, R$ 293,47, 7 pontos. Sugerido pela escala: **Kátia Dias** (Escala de 09/09: ida do 1º turno da linha 201 (04:20–04:50) com o 1013). Prazo: 09/10/2026.

Regra da sugestão: Motorista escalado no veículo entre 30 min antes da saída e 30 min depois da chegada da viagem.

### Contas

Saldo em conta hoje: R$ 248.400,00.

A receber:

- NF 1.279 — medição ago/2026 — Mineração Pedra Alta — R$ 233.730,00 — vence 10/10/2026
- NF 1.280 — medição ago/2026 — Metalúrgica Ferrovale — R$ 84.048,00 — vence 15/10/2026
- NF 1.281 — medição ago/2026 — Laticínios Vertente — R$ 45.580,00 — vence 20/10/2026
- NF 1.282 — medição ago/2026 — Atlas Log — Centro de Distribuição — R$ 24.200,00 — vence 30/09/2026 — **EM ATRASO**
- NF 1.283 — medição ago/2026 — Hospital Vida Plena — R$ 22.680,00 — vence 12/10/2026
- NF 1.284 — medição set/2026 — Atlas Log — Centro de Distribuição — R$ 24.580,00 — vence 31/10/2026

A pagar:

- Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina) (Pessoal) — R$ 143.900,00 — vence 07/10/2026
- FGTS — setembro (Encargos) — R$ 13.700,00 — vence 07/10/2026
- Distribuidora de diesel (fictícia) (Combustível) — R$ 59.800,00 — vence 08/10/2026
- Rastreamento — mensalidade 18 veículos (Frota) — R$ 1.620,00 — vence 10/10/2026
- Escritório de contabilidade (fictício) (Administrativo) — R$ 2.800,00 — vence 10/10/2026
- Financiamento ônibus 1010 — parcela 14/48 (Frota) — R$ 9.870,00 — vence 15/10/2026
- INSS — setembro (Encargos) — R$ 42.600,00 — vence 20/10/2026
- Seguro da frota — parcela 7/12 (Frota) — R$ 12.300,00 — vence 20/10/2026
- Oficina Diesel Forte (fictícia) — OS-0231 e OS-0236 (Manutenção) — R$ 2.840,00 — vence 25/10/2026
- Pneus — 6 unidades (fictício) (Manutenção) — R$ 13.800,00 — vence 30/10/2026

### Importação de lista de passageiros (B4)

Planilha "lista_ADM_outubro_AtlasLog.xlsx" (linha 401, turno ADM): 3 novos, 2 saíram, 4 mudaram de ponto, 1 com ponto não reconhecido ("perto da padaria do Zé").

## 12. Comportamentos transversais (anote no protótipo)

- **Status da viagem:** Programada → Em andamento → Concluída. Programada → Cancelada (motivo obrigatório) ou Não realizada (motivo obrigatório; vira glosa se o contrato prevê). Atraso é um selo sobre o status, não um status.
- **Severidade dos alertas:**
  - **vencido** (vermelho);
  - **crítico**, até 15 dias (laranja);
  - **atenção**, até 30 dias, preventiva próxima ou jornada acima do limite (amarelo);
  - **aviso de planejamento**, mais de 30 dias ou sem data, como renovação de contrato, idade de veículo e consumo (cinza-azulado).

  As faixas serão configuráveis.
- **Indisponibilidade:** veículo com documento obrigatório vencido, ou com OS que impede rodar, e motorista com documento obrigatório vencido não entram em nova viagem. As viagens em que já estavam viram conflito bloqueante na escala.
- **Confirmações:** ações destrutivas ou que mudam dinheiro (cancelar viagem, abonar glosa, enviar medição) pedem confirmação com o resumo do impacto. Ações rotineiras usam "Desfazer" por 10 segundos, em vez de modal.
- **Histórico/auditoria:** viagem, OS, contrato e medição têm uma seção "Histórico" (quem, quando, o que mudou, valor anterior → novo).
- **Permissões:** o que um perfil não pode fazer não aparece. Se ele chegar por link direto, vê o estado "sem permissão" com o nome de quem procurar.
- **Estados obrigatórios na biblioteca:** carregando, vazio, erro com "tentar de novo", sem conexão e sem permissão. Aplicados pelo menos em A3 e M1.
- **Notificações:** sino na gestão; push no app do motorista ("Sua escala de amanhã foi publicada", "Viagem das 21:05 alterada").
- **LGPD:** CPF e CNH mascarados; passageiro aparece com nome e matrícula, nunca com documento; o link do passageiro não mostra dados de outras pessoas.

## 13. Fora do escopo deste design

- site de vendas, cadastro de uma nova empresa no SaaS e cobrança da assinatura;
- telas de integração (rastreador, nota fiscal, banco) além do que já aparece;
- relatórios analíticos avançados;
- cadastros não listados acima (fornecedores, peças em estoque, pneus).

## 14. O que entregar

1. Mapa de navegação.
2. Guia visual: tokens de cor (com as cores semânticas da seção 5), tipografia, espaçamentos, ícones e tema escuro do app.
3. Biblioteca de componentes, com nomes consistentes:
   - selo de status;
   - cartão de alerta;
   - tabela com filtros;
   - bloco de viagem da escala;
   - cartão de Kanban;
   - linha do tempo;
   - modal de confirmação com motivo;
   - banner sem conexão;
   - botões de ocorrência rápida;
   - os estados da seção 12.
4. Telas na fidelidade e nas resoluções indicadas em cada uma:
   - **ALTA:** A1, A2, A9, A10, M1, M2 e M3;
   - **MÉDIA:** o resto.
5. Protótipo clicável dos fluxos essenciais (1, 2 e 4) e, se possível, dos desejáveis (3 e 5).
6. Anotações junto às telas: regras, transições, validações e a hipótese de cada tela.
7. Lista curta das decisões que você tomou, dos dados marcados como "ilustrativo" e das dúvidas que ficaram.

Se a ferramenta gerar código, use componentes simples e sem lógica de negócio, com os dados vindos do JSON anexo, e nomes de componentes iguais aos da biblioteca.

## FIM DO PROMPT
