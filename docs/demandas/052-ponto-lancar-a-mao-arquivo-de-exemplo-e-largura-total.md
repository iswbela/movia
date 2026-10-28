---
id: 052
titulo: Lançar o ponto de um dia à mão, baixar o arquivo de exemplo do relógio e usar a largura toda da tela no Ponto
status: pronta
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
## Notas do dev

<!-- ===== Seções do QA ===== -->

## Resultado do QA
