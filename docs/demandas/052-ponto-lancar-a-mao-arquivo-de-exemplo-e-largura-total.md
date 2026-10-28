---
id: 052
titulo: Lançar o ponto de um dia à mão, baixar o arquivo de exemplo do relógio e usar a largura toda da tela no Ponto
status: concluida
prioridade: MVP
depende_de: [047a, 047b, 047d, 051b]
telas: ["Ponto.html (lista do mês e espelho, 047a)", "Sem design: painel 'Lançar ponto' no padrão da gaveta do dia (047b)"]
perfis: [administrador, administrativo, diretor]
criada_em: 2026-10-27
---

# 052 — Ponto: lançar à mão, arquivo de exemplo e largura total

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026), sobre o Ponto:
- "Lançamento manual de ponto."
- "Botão para baixar o arquivo de exemplo da importação do relógio."
- "Ocupar 100% da largura como as demais telas (hoje sobra espaço à direita)."

Hoje dá para incluir batidas uma a uma, dentro da gaveta de um dia do espelho (047b), e só depois de o motorista aparecer na lista do mês, que vem das batidas importadas. Quem não tem relógio (047b, história "lançar o dia inteiro à mão") precisa de um caminho direto. A importação só explica o formato em texto. A página tem largura máxima de 1.400 px (`ponto.scss`), e o resto da tela fica vazio em monitores largos.

## Objetivo
O RH lança, de uma vez, as batidas de um motorista num dia a partir da lista do mês, mesmo sem nenhuma importação; baixa um arquivo de exemplo para ver o formato aceito; e o Ponto ocupa a largura toda, como as outras telas.

## Histórias
- Como administrativo, quero lançar as 4 batidas do dia de um motorista a partir da papeleta, sem abrir o espelho dele.
- Como administrativo, quero baixar um arquivo de exemplo, para mostrar ao fornecedor do relógio o formato que o Movia lê.

## Regras de negócio
**Lançar ponto**
- **RN-1** **Onde.** Botão **"Lançar ponto"** no cabeçalho do Ponto, ao lado de "Importar arquivo do relógio", e também no estado vazio do mês, cujo texto passa a "Nenhuma batida em <mês>. Importe o arquivo do relógio ou lance o ponto à mão." Só para quem ajusta o ponto (constante `IMPORTAM` do módulo; `ajustar_ponto` depois da 050a). No mês fechado, desabilitado com a dica "O mês está fechado. Para lançar, o administrador precisa reabrir." _(fonte: pedido da Isabela; 047b RN-4; 047d)_
- **RN-2** **Painel "Lançar ponto"**, no padrão da gaveta do dia (047b):

  | Campo | Regra |
  |---|---|
  | Motorista | obrigatório; busca por nome ou CPF entre os operadores ativos com cargo Motorista (051b) |
  | Dia | obrigatório, dd/mm/aaaa; padrão: hoje se o mês mostrado é o atual, senão o primeiro dia do mês mostrado; não pode ser futuro ("Não dá para lançar ponto de um dia que ainda não chegou.") nem de mês fechado |
  | Batidas | de 1 a 8 horários HH:MM; abre com 4 linhas vazias ("+ Incluir horário" e "Remover" em cada); cada uma com "Na madrugada do dia seguinte" (047b RN-5) |
  | Motivo | obrigatório, da lista da 047b (RN-2); "Outro" pede o texto, até 200 caracteres |

  Linhas vazias são ignoradas; pelo menos um horário. "Cancelar" e "Lançar N batidas" (o número acompanha os horários preenchidos). _(fonte: pedido da Isabela; 047b)_
- **RN-3** **Dia que já tem batidas:** ao escolher motorista e dia, o painel mostra as batidas válidas do dia (só leitura, com a origem da 047b RN-3) e a frase "As batidas lançadas aqui se somam a estas." Um horário igual (mesmo minuto) a uma batida válida do dia é recusado na linha: "Já há uma batida às 07:00 neste dia." Horários repetidos no próprio painel também. _(fonte: [HIPÓTESE])_
- **RN-4** **O que grava.** Cada horário vira uma **inclusão** da 047b (registro de ajuste com motivo, quem e quando), todas numa transação só: se uma for recusada, nenhuma fica. Os cálculos do dia e do mês usam as batidas novas como as do relógio (047b CA-5). O motorista passa a aparecer na lista do mês. _(fonte: 047b RN-1)_
- **RN-5** **Depois de lançar:** o painel fecha, a lista do mês recarrega e aparece o aviso "Ponto lançado: 4 batidas de Caio Barros em 05/09." com "Ver espelho". Falha ou sem conexão: o painel continua aberto com o que foi digitado e mostra "Não foi possível lançar agora. Verifique sua conexão e tente de novo." Enquanto salva, o botão mostra "Lançando…" e não aceita segundo clique. _(fonte: padrão da 008 RN-17)_

**Arquivo de exemplo**
- **RN-6** **Onde.** No modal "Importar arquivo do relógio", o link **"Baixar arquivo de exemplo"**, ao lado do texto que explica o AFD. Quem vê o modal baixa. _(fonte: pedido da Isabela)_
- **RN-7** **O que vem.** Um `.txt` no mesmo formato que a importação aceita (047a), com cabeçalho, as batidas de um dia de dois trabalhadores fictícios e o trailer, nome `exemplo-arquivo-do-relogio.txt`. Os CPFs são fictícios e não são de nenhum motorista da massa: importado, o arquivo passa na leitura e mostra as batidas como não reconhecidas, sem gravar nada. O modal explica: "O exemplo mostra o formato. Os CPFs são fictícios e não serão reconhecidos." _(fonte: [DECISÃO], para o exemplo nunca gravar batida em ninguém; regras.md, só dados fictícios)_

**Largura**
- **RN-8** A lista do mês e o espelho do motorista ocupam a largura toda da área de conteúdo, com as mesmas margens da lista de Ônibus; a tabela continua rolando na horizontal quando não cabe. _(fonte: pedido da Isabela)_

**Auditoria**
- **RN-9** Cada inclusão vai para o histórico como na 047b (CA-8), com o detalhe "lançamento manual" para separar do ajuste feito na gaveta. Baixar o exemplo não é registrado. _(fonte: 047b; 003)_

## Critérios de aceite
Relógio dos testes como na 047a; AFD fictício de setembro importado na HML.
- **CA-1** (lançar num dia vazio) Dado a Patrícia (Administrativo) no Ponto de setembro, Quando lança para o Caio Barros, num dia sem batida dele, 07:00, 11:00, 12:00 e 16:00 com "Papeleta", Então aparece "Ponto lançado: 4 batidas de Caio Barros em <dia>." com "Ver espelho", e o dia fica completo, com 8:00 trabalhadas, as batidas marcadas "Ajuste · Patrícia Moura · Papeleta".
- **CA-2** (mês sem importação) Dado outubro sem nenhuma batida, Quando a Patrícia abre o Ponto, Então vê "Nenhuma batida em outubro. Importe o arquivo do relógio ou lance o ponto à mão." com os dois botões; Quando lança o dia de hoje de um motorista, Então a lista mostra esse motorista.
- **CA-3** (dia com batidas) Dado o dia incompleto de 05/09 do Caio (047b CA-1), Quando a Patrícia escolhe o Caio e 05/09, Então vê as 3 batidas do relógio; Quando tenta lançar um horário igual a uma delas, Então vê "Já há uma batida às HH:MM neste dia." na linha; Quando lança só a que falta, Então o dia fica completo.
- **CA-4** (validações) Dado o painel, Quando lança sem motorista, sem motivo, sem nenhum horário, com "Outro" sem texto ou com um dia futuro, Então aparecem as mensagens dos campos e nada é enviado. Pela API, as mesmas recusas são 422.
- **CA-5** (tudo ou nada) Dado 3 horários em que o terceiro repete uma batida do dia (enviado direto pela API), Então a resposta é 422 e nenhuma das três batidas é gravada.
- **CA-6** (mês fechado) Dado setembro fechado (047d), Então "Lançar ponto" fica desabilitado com a dica da RN-1; pela API, 409 com a mensagem do mês fechado.
- **CA-7** (permissão) Dado o Sr. Lessa (Diretor), Quando abre o Ponto, Então não vê "Lançar ponto"; pela API, 403. Dado o Júlio (Tráfego), Então não vê o Ponto.
- **CA-8** (só motoristas) Dado o mecânico "Rui Teixeira" (051a), Quando a Patrícia busca "Rui" no campo Motorista, Então nada aparece; pela API, lançar para o Rui recebe 422 "Escolha um motorista.".
- **CA-9** (exemplo) Dado o modal de importação, Quando a Patrícia clica em "Baixar arquivo de exemplo", Então baixa `exemplo-arquivo-do-relogio.txt`; Quando importa esse mesmo arquivo, Então a prévia lê as batidas sem erro de formato e mostra os dois CPFs como não reconhecidos, e nada é gravado.
- **CA-10** (largura) Dado uma janela de 1920 × 1080, Quando a Patrícia abre a lista do mês e o espelho do Caio, Então a borda direita do conteúdo fica à mesma distância da borda da janela que na lista de Ônibus, sem faixa vazia à direita. Em 1280 px e no celular, nada se sobrepõe.
- **CA-11** (isolamento) Dado as empresas A e B, Quando o administrativo de B lança ponto para um motorista de A pela API, Então recebe 404, e nada é gravado.
- **CA-12** (auditoria) Dado o CA-1, Quando se abre a gaveta do dia, Então o histórico mostra as 4 inclusões com quem, quando, o motivo e o detalhe "lançamento manual".

## Dados de teste
- Massa da HML: Caio Barros (dia incompleto de 05/09 do AFD fictício da 047a), Patrícia Moura (Administrativo), Sr. Lessa (Diretor), Júlio Ramos (Tráfego).
- `backend/src/test/resources/ponto/AFD-ficticio-setembro.txt` (047a).
- "Rui Teixeira" (051a), mês fechado e empresas A e B: montados nos testes.

## Fora do escopo
- Lançar vários dias ou vários motoristas de uma vez; importar planilha de papeleta.
- Ponto de outros cargos (051b).
- Gerar o arquivo de exemplo com os motoristas do próprio cliente.

## Perguntas em aberto
- [x] (não bloqueante) O exemplo deve trazer os motoristas do cliente? — [DECISÃO] não (RN-7): é só o formato, com CPFs fictícios, para nunca gravar batida de verdade.

## Notas do analista
- **Tamanho:** 2,5 dias.
- **Ligação:** reaproveita a inclusão da 047b e a `TravaDoMes` da 047d; depende da lista de motoristas da 051b. O exemplo pode sair do `scripts/gerar_afd_ficticio.py` (047a), com CPFs fora da massa.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração V75** (renumerada depois da 050a): `ponto_ajuste.lancamento_manual` (o histórico separa o lançamento do ajuste da gaveta, RN-9).
- **Backend `ponto`:** `POST /api/ponto/lancamentos` (permissão `ajustar_ponto`, 050a): valida motorista, dia (não futuro), de 1 a 8 horários (sem repetir) e motivo, com as mensagens por campo (422); na transação, a trava do mês (409 no mês fechado), o cargo Motorista (051b), as batidas válidas do dia (horário igual: 422 na linha) e cada horário como uma inclusão da 047b, tudo ou nada. `GET /api/ponto/lancamentos/motoristas?busca=` para o campo Motorista (nome ou números do CPF, CPF mascarado). `ProblemaDoPonto` ganha os erros por campo.
- **Arquivo de exemplo:** `scripts/gerar_exemplo_do_relogio.py` gera `frontend/public/exemplo-arquivo-do-relogio.txt` (layout do AFD da 047a, dois CPFs fictícios fora da massa); o modal de importação tem o link "Baixar arquivo de exemplo".
- **Frontend `ponto`:** painel "Lançar ponto" no padrão da gaveta do dia; botão no cabeçalho e no estado vazio; aviso com "Ver espelho"; `.pagina` sem largura máxima nem margem própria.
- **Riscos:** a regra de "batida válida do dia" precisa ser a mesma da gaveta (jornada que passa da meia-noite): reaproveita `validasDoDia`.
## Notas do dev
**Como testar à mão** (perfil local, HML, com o AFD fictício de setembro importado):
1. Patrícia, Ponto de setembro: "Lançar ponto" no cabeçalho, ao lado de "Importar arquivo do relógio". No painel, buscar "caio" (ou números do CPF), escolher o dia, preencher 07:00, 11:00, 12:00 e 16:00, motivo "Papeleta" e "Lançar 4 batidas": o aviso "Ponto lançado: 4 batidas de Caio Barros em dd/mm." com "Ver espelho"; na gaveta do dia, as batidas "Ajuste · Patrícia Moura · Papeleta" e o histórico "incluiu 07:00 · lançamento manual (Papeleta)".
2. Caio, 05/09: o painel mostra as 3 batidas do relógio e "As batidas lançadas aqui se somam a estas."; um horário igual a uma delas dá "Já há uma batida às HH:MM neste dia." na linha.
3. Mês sem batida: a frase "Nenhuma batida em <mês>. Importe o arquivo do relógio ou lance o ponto à mão." com os dois botões. Mês fechado: "Lançar ponto" desabilitado com a dica.
4. "Importar arquivo do relógio": o link "Baixar arquivo de exemplo" baixa `exemplo-arquivo-do-relogio.txt`; importado, mostra 2 CPFs não reconhecidos e não grava nada.
5. Em 1920 px, a lista do mês e o espelho vão até a mesma margem da lista de Ônibus.

**Testes por CA**
- CA-1: `LancamentoDoPontoComOSeedTest.ca01_...`; `painel-de-lancamento.spec.ts` "CA-1 e RN-5"; e2e `ponto-052.spec.ts` "052 CA-1 e RN-5".
- CA-2: `LancamentoDoPontoComOSeedTest.ca02_...` (agosto, porque o AFD de setembro tem uma jornada noturna que termina em 01/10); `ponto.spec.ts` "052 CA-2" (frase, os dois botões e o dia de hoje no painel).
- CA-3: `LancamentoDoPontoComOSeedTest.ca03_...`; `painel-de-lancamento.spec.ts` "CA-3".
- CA-4: `LancamentoDoPontoComOSeedTest.ca04_...` (422 com cada campo); `painel-de-lancamento.spec.ts` "CA-4".
- CA-5: `LancamentoDoPontoComOSeedTest.ca05_...` (nenhuma das três gravada).
- CA-6: `LancamentoDoPontoComOSeedTest.ca06_...` (409); `ponto.spec.ts` "052 CA-6".
- CA-7: `LancamentoDoPontoComOSeedTest.ca07_...` (403 do diretor; tráfego sem o Ponto); `ponto.spec.ts` "052 CA-7".
- CA-8: `LancamentoDoPontoComOSeedTest.ca08_...` (a busca não traz o Rui, 422 "Escolha um motorista."); `painel-de-lancamento.spec.ts` "CA-8".
- CA-9: `LancamentoDoPontoComOSeedTest.ca09_...` (o arquivo de `frontend/public` passa na leitura, 2 CPFs não reconhecidos, nada gravado); `ponto.spec.ts` "052 CA-9"; e2e "052 CA-9" (o download com o nome).
- CA-10: e2e "052 CA-10" (a borda direita igual à da lista de Ônibus em 1920 px; sem rolagem lateral em 1280 e 390 px).
- CA-11: `LancamentoDoPontoComOSeedTest.ca11_...` (404 e nada gravado).
- CA-12: `LancamentoDoPontoComOSeedTest.ca01_...` (o histórico da gaveta e o registro com `lancamento = manual`).

**Decisões**
- [DECISÃO] O campo Motorista busca no servidor (`GET /api/ponto/lancamentos/motoristas?busca=`), pelo nome ou pelos números do CPF (a partir de 3), e o CPF volta mascarado: a lista de operadores não tem CPF, e o CPF inteiro não sai do servidor.
- [DECISÃO] O lançamento grava cada horário como uma inclusão da 047b, com `lancamento_manual` (V75) para o histórico da gaveta dizer "lançamento manual", e o registro do histórico tem o detalhe `lancamento: manual`.
- [DECISÃO] Horário repetido no próprio painel: "Este horário já está no lançamento."; dia em formato errado: "Informe uma data válida (dd/mm/aaaa).". O "batida igual" compara com as batidas válidas do dia como a gaveta as mostra (a jornada que passa da meia-noite entra).
- [DECISÃO] O arquivo de exemplo é estático (`frontend/public/exemplo-arquivo-do-relogio.txt`), gerado por `scripts/gerar_exemplo_do_relogio.py` com o mesmo layout do gerador da 047a, outro nº de série de relógio e os CPFs 700.000.001-59 e 700.000.002-30, fora da massa.
- [DECISÃO] Largura: a página do Ponto ficou sem largura máxima e sem margem própria, com as margens da casca, como a lista de Ônibus.

**Débitos**
- Uma batida lançada de manhã cedo pode fechar a jornada que ficou aberta na véspera (regra da 047a/047b): o painel mostra as batidas do dia escolhido, mas não avisa disso.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela. Verificado pelo dev: `./mvnw verify` completo, lint, testes e build do front e os e2e do Ponto na branch atualizada com a `main`.
