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
  1. Faixa "**Precisa de você agora**": os 3 conflitos bloqueantes da escala e a ocorrência de quebra ({{OC_QUEBRA}}), cada um com o botão da ação ("Resolver na escala", "Ver OS").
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
  - **CF-2** {{MOT_TOXICO}} com toxicológico vencido, dirigindo agora e escalado às {{HORA_NOITE_TOX}}. Para a viagem em curso, a ação é "Afastar após a chegada" (não se troca motorista no meio do trajeto). Para a das {{HORA_NOITE_TOX}}, trocar pelo folguista {{FOLGUISTA1}};
  - **CF-3** viagem extra sobreposta à volta regular (mesmo motorista e mesma van). Sugestão: van 1018 com o folguista {{FOLGUISTA2}};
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

- **Use a viagem {{VIAGEM_QUEBRA}} da linha 302.** Ela deve contar sozinha a história da quebra: começou no 1009, que quebrou no ponto 2 às 05:28, e terminou no 1007, com 41 min de atraso. No JSON ela tem `trechos`, `pontos_previstos`, `lista_passageiros`, `checklist` e `historico`.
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
  - **Viagens**: inclui o trecho da viagem {{VIAGEM_QUEBRA}};
  - **Multas**;
  - **Custos** (hipótese).
- **Regra:** documento obrigatório vencido coloca o veículo em "Parado — documento vencido": ele não pode entrar em nova viagem, e as viagens em que já estava viram conflito na escala.

### A7. Motoristas (lista) e Motorista (detalhe) — MÉDIA (desktop)

- **Lista:** nome, status (escalado hoje, reserva, folga, férias), CNH (categoria e validade), curso, toxicológico, horas na semana × limite e próximo vencimento. Destaques: **{{MOT_TOXICO}}** (toxicológico vencido), **{{MOT_CNH}}** (CNH vence em 14 dias) e **{{MOT_EXTRA}}** (acima do limite de horas na semana).
- **Detalhe (use {{MOT_TOXICO}}):**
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

O personagem é **{{MOT_APP}}**: linha 401, viagem {{VIAGEM_APP}} às {{HORA_APP}}, micro 1012. Às 06:40 ele ainda não começou. No JSON, a viagem dele tem `pontos_previstos`, `lista_passageiros` e `checklist`.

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
  - Use a linha 401, ponto "Av. Cristiano Machado, 7000", em dois estados: **antes da saída** (06:40: ônibus 1012 ainda na garagem, sai às {{HORA_APP}}, previsão no seu ponto) e **a caminho** (ilustrativo: mapa, tempo até o ponto, aviso de atraso).
- **B7. Multas:** lista com prazo para indicar o condutor e o **motorista sugerido automaticamente pela escala** (regra na seção 11); ação "Confirmar indicação".
- **B8. Usuários e perfis:** lista de usuários, convite e matriz de permissões por perfil (seção 3).
- **B9. Login da gestão** e recuperação de acesso.

## 10. Fluxos para deixar clicáveis

Cada fluxo começa do estado inicial da seção 11 (os fluxos são independentes). **Essenciais: 1, 2 e 4. Desejáveis: 3 e 5.**

1. **06:40, diretor no celular:** Painel → faixa "Precisa de você" → CF-1 → escala no celular com as 3 viagens do 1009 em vermelho → "Aplicar sugestão" (1007) → "Enviar alterações" → prévia da mensagem aos motoristas → volta ao painel com 2 conflitos bloqueantes restantes.
2. **Documento vencido:** alerta do toxicológico (A9) → {{MOT_TOXICO}} (A7) → selo "Não pode ser escalado" → escala → viagem em curso: "Afastar após a chegada" → viagem das {{HORA_NOITE_TOX}}: trocar por {{FOLGUISTA1}} → "Enviar alterações".
3. **Motorista {{MOT_APP}}:** login → Hoje (com o aviso do curso) → checklist com problema não grave (ar-condicionado) e foto → iniciar sem internet → embarque por QR em 2 pontos → em movimento, toque em "Atraso" → parado no ponto seguinte, completa com áudio → internet volta e sincroniza → finalizar.
4. **Fechamento do mês:** Medições de setembro → CT-2024-007 em conferência → abrir a glosa marcada como "pode ser abonada" → "ver viagem" e voltar → abonar com justificativa → total recalculado (valor na seção 11) → gerar PDF → enviar ao cliente → portal do cliente (B5) aprova → registrar a NF 1.285 → status "Faturada".
5. **Manutenção:** Kanban → tentar arrastar a OS-0240 de Aberta para Concluída (bloqueado, com a mensagem de transição) → abrir a OS-0238 (micro 1015, em execução) → "Concluir" sem custos (bloqueado, com a mensagem de campos) → preencher custos e km → concluir → o 1015 volta a "Disponível" (frota: 16 de 18 aptos) e o plano preventivo recalcula o próximo km.

## 11. Dados fictícios (use exatamente estes; a massa completa está no JSON anexo)

{{DADOS}}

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
- **Notificações:** sino na gestão; push no app do motorista ("Sua escala de amanhã foi publicada", "Viagem das {{HORA_NOITE_TOX}} alterada").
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
