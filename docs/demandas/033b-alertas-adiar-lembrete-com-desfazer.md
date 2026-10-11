---
id: 033b
titulo: Adiar por 7 dias o lembrete de um alerta em Alertas, com "Desfazer"
status: pronta
prioridade: MVP
depende_de: [003, 016a, 017a, 033a]
telas: ["docs/design/atual/Alertas.dc.html (versão 1a): botão 'Adiar' (title 'Adiar lembrete') na linha do alerta; toast 'Lembrete adiado por 7 dias: <alerta>' com 'Desfazer'; sino e resumo descontando os adiados (`bell`, `adiados`)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-10
---

# 033b — Adiar por 7 dias o lembrete de um alerta em Alertas, com "Desfazer"

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
No design de Alertas (1a, adotada na 033a), cada linha tem **"Adiar"** (dica "Adiar lembrete"). Ao clicar, a linha sai da lista, o resumo e o sino descontam o item, e aparece no rodapé "Lembrete adiado por 7 dias: <alerta>" com **"Desfazer"** (script do design: `adiar`, `undo`, `bell`). Serve para o que já está encaminhado e só "polui" a lista (o seguro já foi pedido à corretora, o curso já está marcado).

Hoje o backend **não tem onde guardar** um adiamento: os alertas são calculados na leitura (ADR-025; 016a RN-1; 017a RN-1) e nada é gravado. O protótipo guarda no navegador, o que não serve: cada pessoa veria um número diferente no sino, e o cartão do Início não bateria com a tela (016a, "mesma contagem").

Terceira parte da série 033 (ver a divisão na 033a). Não depende da 017b: o adiamento é do **alerta** (do documento ou do item do plano), e não da pendência de prazo.

## Objetivo
Quem está na gestão adia por 7 dias o lembrete de um alerta que ainda não venceu; a linha sai de Alertas, do sino, do menu e do cartão do Início para toda a empresa, volta sozinha depois de 7 dias (ou antes, se vencer), e o adiamento pode ser desfeito na hora.

## Histórias
- Como administrativo, quero adiar o lembrete do seguro do 1003, que já pedi à corretora, para a lista mostrar só o que ainda precisa de mim.
- Como diretor, quero que um documento que venceu volte para a lista mesmo adiado, para nada vencer escondido.
- Como qualquer um da gestão, quero desfazer um adiamento feito por engano logo depois do clique.

## Regras de negócio
- **RN-1** **O que se adia:** uma **linha de Alertas** de documento (016a) ou de preventiva (017a) dos grupos **Crítico**, **Atenção** ou **Planejamento**. Linha do grupo **Vencido não tem "Adiar"**: o design mostra o botão também no vencido, mas esconder um documento vencido ou uma revisão vencida contraria o próprio quadro "Como funciona" ("não entra em nova viagem") e o objetivo da tela. Linhas de problema (016c), se existirem, também não têm. _(fonte: design 1a; vencido sem adiar: [HIPÓTESE], P-1)_
- **RN-2** **A chave do adiamento** é a **fonte** do alerta: o **documento** (pelo id) ou o **item do plano** (pelo id). Renovar o documento cria um documento novo (ADR-025), então o adiamento do anterior deixa de valer sem nenhuma ação. _(fonte: ADR-025; 017b RN-7, mesma noção de fonte)_
- **RN-3** **Duração:** **7 dias corridos**. A linha fica escondida enquanto `hoje < dia do adiamento + 7`, em `America/Sao_Paulo`; no 7º dia ela volta sozinha, pelo cálculo na leitura, sem tarefa agendada. Adiada em 06/10/2026, volta em **13/10/2026**. _(fonte: design "Lembrete adiado por 7 dias"; cálculo na leitura: ADR-025)_
- **RN-4** **Volta antes se vencer:** se a fonte passar para **Vencido** durante o adiamento (documento que venceu, preventiva que passou do km ou da data), a linha **volta na hora**, e o adiamento deixa de valer. Mudar entre Atenção e Crítico **não** faz voltar. _(fonte: [HIPÓTESE], P-1)_
- **RN-5** **Vale para a empresa inteira:** o adiamento esconde a linha **para todos os usuários da empresa**, e não só para quem adiou, porque o sino, o número do menu, o resumo e o cartão 4 do Início usam a mesma contagem (016a; 017a RN-8). A manutenção só adia o que vê (linhas de ônibus). _(fonte: 016a "mesma contagem"; [HIPÓTESE], P-2)_
- **RN-6** **Contagem:** a linha adiada sai do resumo, do grupo, do sino, do número do menu (033a RN-13) e dos números do cartão 4 do Início. Nada mais muda: o documento continua com a mesma situação na ficha (aba Documentos, "Parado (documento)"), na Escala e em "Precisa de você agora"; a pendência de prazo da 017b, se existir, continua aberta. _(fonte: design `bell` (desconta os adiados); 016a; 017b)_
- **RN-7** **Botão e aviso**, como no design:
  - "Adiar": texto cinza (#8a8986), 13 px, 600, sem fundo, fundo cinza claro ao passar o mouse, sempre o **último** botão da linha; nome acessível "Adiar lembrete: <texto da linha>";
  - ao clicar, a linha sai **na hora** e aparece o toast "Lembrete adiado por 7 dias: Seguro APP/RC — ônibus 1003" com **"Desfazer"** (texto em vermelho claro, 700). O toast fica **10 segundos** [HIPÓTESE: o design não fecha sozinho] ou até o próximo toast, e "Desfazer" é alcançável pelo teclado;
  - dois cliques seguidos gravam um adiamento só.

  _(fonte: design 1a, linhas 87 e 151–153; `adiar`; tempo do toast: [HIPÓTESE])_
- **RN-8** **"Desfazer":** encerra o adiamento na hora, e a linha volta para o lugar dela, com o resumo, o sino e o menu atualizados sem recarregar. Depois que o toast some, não há tela para desfazer: a linha volta sozinha em 7 dias (RN-3) [HIPÓTESE: o design não tem lista de adiados; P-3]. Nada é apagado: o adiamento desfeito fica gravado como desfeito, com quem e quando (ADR-010). _(fonte: design `undo`; ADR-010)_
- **RN-9** **Gravação** (migração: próxima livre na `main` no momento do PR): uma tabela de adiamentos com `empresa_id`, RLS forçado, política por `movia.empresa_atual()` e índice começando por `empresa_id`, com: a categoria (documento ou preventiva), a fonte, o dia do adiamento, até quando vale, quem adiou e quando, e, se desfeito, quem desfez e quando. O banco garante:
  - **no máximo um adiamento ativo** por fonte;
  - a fonte é da **mesma empresa** do adiamento (recusa ligar a um documento ou item de outra empresa).

  _(fonte: regras.md (RLS); ADR-015; padrão da 017b RN-8)_
- **RN-10** **API** (o dev escolhe os caminhos e registra nas notas):
  - adiar: recebe a categoria e a fonte; confere que a linha existe **hoje** para o perfil, pelo mesmo cálculo da tela. Respostas: 404 para fonte de outra empresa, inexistente ou que o perfil não vê (manutenção e documento de motorista); 409 "Alerta vencido não pode ser adiado." (RN-1); 409 "Este lembrete já foi adiado." (RN-9); 422 "Este item não está mais nos alertas." quando a fonte está em dia;
  - desfazer: pelo id do adiamento; 409 "Este adiamento já foi desfeito." na segunda vez; 404 de outra empresa;
  - `motorista` e `cliente`: 403 em `ProblemDetail` pt-BR (já vem da regra de `/api/**`).
  - O alerta passa a trazer a **fonte** (categoria e id), para a tela pedir o adiamento.

  _(fonte: 016a RN-5; 017a RN-9; textos: [HIPÓTESE])_
- **RN-11** **Histórico** (003; ADR-019, na mesma transação), no **dono** do alerta (ônibus ou motorista), com o autor da sessão:
  - "Lembrete adiado até 13/10/2026: Seguro APP/RC (vence em 15/10/2026)"; na preventiva: "Lembrete adiado até 13/10/2026: Troca de óleo do motor e filtros (faltam 420 km)";
  - "Adiamento desfeito: Seguro APP/RC".

  A volta automática (RN-3 e RN-4) não grava nada, porque é calculada. _(fonte: HANDOFF §6, regra 13; 011a RN-29 (entradas do documento no histórico do dono); textos: [HIPÓTESE])_
- **RN-12** **Quem adia e desfaz:** `administrador`, `diretor`, `administrativo`, `trafego` e `manutencao`, nas linhas que veem (016a RN-5; a manutenção só ônibus). Qualquer um desfaz o adiamento de outra pessoa pela API [HIPÓTESE]; na tela, só o toast de quem adiou oferece "Desfazer". _(fonte: 016a RN-5; [HIPÓTESE], P-2)_
- **RN-13** Formatos pt-BR: dd/mm/aaaa, km com ponto de milhar, o veículo pelo tipo e pelo prefixo. _(fonte: HANDOFF §6, regra 14)_

## Critérios de aceite
Relógio: **06/10/2026, 06:40** (`America/Sao_Paulo`), seed local da IML, com a 033a na `main`. Números da 017a (diretor 4 · 2 · 4 · 0, sino 10; Edson 3 · 1 · 3 · 0, sino 7), sem o aviso da 016c.

- **CA-1** (adiar) Dado `patricia.moura@exemplo.com.br` em Alertas, Quando clica em "Adiar" na linha "Seguro APP/RC — ônibus 1003", Então a linha some na hora, aparece "Lembrete adiado por 7 dias: Seguro APP/RC — ônibus 1003" com "Desfazer", o resumo passa a **4 · 1 · 4 · 0**, e o sino e o número do menu passam a **9**. Quando o diretor abre Alertas e o Início, Então também vê 4 · 1 · 4 · 0, sino 9, e o cartão 4 com 4 vencidos, 1 crítico e 4 em atenção. O histórico do 1003 tem "Lembrete adiado até 13/10/2026: Seguro APP/RC (vence em 15/10/2026)" com Patrícia Moura e a hora. A ficha do 1003 continua mostrando o seguro "vence em 9 dias".
- **CA-2** (desfazer) Dado o CA-1, Quando a Patrícia clica em "Desfazer" no toast, Então a linha volta em Crítico, com "9 dias", o resumo volta a 4 · 2 · 4 · 0, e o sino e o menu a 10, sem recarregar. O histórico do 1003 ganha "Adiamento desfeito: Seguro APP/RC". Pela API, desfazer de novo responde 409 "Este adiamento já foi desfeito.". Dado o toast aberto, Então "Desfazer" é alcançável pelo Tab e acionável pelo Enter; depois de 10 segundos, o toast some.
- **CA-3** (volta em 7 dias) Dado o seguro do 1003 adiado em 06/10/2026, Quando o relógio está em **12/10/2026, 23:59**, Então a linha continua escondida. Quando está em **13/10/2026, 00:00**, Então a linha volta em Crítico com "2 dias", o sino conta de novo, e nenhuma entrada de histórico é criada.
- **CA-4** (volta se vencer) Dado o relógio em **10/10/2026** e o seguro do 1003 adiado nesse dia (vale até 17/10/2026), Quando o relógio passa para **16/10/2026**, Então a linha aparece em **Vencido**, com "venceu ontem", sem esperar o dia 17. Dado a aferição do cronotacógrafo do 1006 (28/10/2026) adiada em **07/10/2026** (Atenção, "21 dias"; vale até 14/10/2026), Quando o relógio passa para **13/10/2026** (15 dias, Crítico), Então a linha **continua escondida** (mudar de faixa não faz voltar), e, em **14/10/2026**, ela volta em Crítico com "14 dias".
- **CA-5** (vencido não adia) Dado o diretor, Então as 4 linhas de Vencido não têm "Adiar", e as de Crítico, Atenção e Planejamento têm. Pela API, adiar a licença do 1011 responde 409 "Alerta vencido não pode ser adiado.", e nada é gravado. Adiar um documento em dia (um documento com validade daqui a 200 dias, criado no teste) responde 422 "Este item não está mais nos alertas.".
- **CA-6** (preventiva e manutenção) Dado `edson.pires@exemplo.com.br`, Quando adia "Troca de óleo do motor e filtros — ônibus 1005" (Atenção, "faltam 420 km"), Então ele vê **3 · 1 · 2 · 0** e sino 6, o diretor vê **4 · 2 · 3 · 0** e sino 9, e o histórico do 1005 tem "Lembrete adiado até 13/10/2026: Troca de óleo do motor e filtros (faltam 420 km)". A OS-0240 e a aba Plano preventivo não mudam. Quando o Edson pede pela API o adiamento do curso de Thiago Santos, Então recebe 404.
- **CA-7** (duplicidade) Dado duas sessões com a linha do seguro do 1003 na tela, Quando as duas clicam em "Adiar", Então só um adiamento fica gravado, a segunda recebe "Este lembrete já foi adiado." e a linha some para as duas. Dois cliques seguidos na mesma tela gravam um adiamento só. Uma inserção direta de um segundo adiamento ativo para o mesmo documento é recusada pelo banco.
- **CA-8** (renovação) Dado o seguro do 1003 adiado, Quando `marcela.bastos@exemplo.com.br` o renova pela ficha com validade em 20/10/2026 (documento novo, ainda Crítico), Então a linha **volta** em Crítico, porque o adiamento era do documento anterior (RN-2).
- **CA-9** (perfis) Dado `renata.duarte@exemplo.com.br` (cliente) e um motorista criado no teste, Então adiar e desfazer respondem 403 em `ProblemDetail` pt-BR. Dado `julio.ramos@exemplo.com.br` (tráfego), Então adia e desfaz normalmente.
- **CA-10** (isolamento) Dado as empresas A e B criadas no teste, cada uma com um seguro em Crítico, Quando um usuário de B adia o seguro de B, Então em A nada muda (o sino de A continua contando o seguro de A). Quando o usuário de B pede o adiamento do documento de A, ou desfaz um adiamento de A pelo id, Então recebe 404, e nada de A muda. Um adiamento de B apontando para um documento de A é recusado pelo banco. A tabela nova passa no `CatalogoRlsTest`.
- **CA-11** (estados) Dado que o pedido de adiar falha ou a rede cai, Então a linha volta para o lugar, e aparece "Não foi possível adiar agora. Tente de novo." [HIPÓTESE]. Dado que o "Desfazer" falha, Então a linha continua escondida e aparece "Não foi possível desfazer agora. Tente de novo." [HIPÓTESE]. Dado o último alerta da empresa adiado, Então aparece "Nenhum documento vencido ou perto de vencer." (o estado vazio da 016a). _(testes de componente)_
- **CA-12** (comparação visual) Dado a tela em 1440 px com o toast aberto, Quando se compara com `Alertas.dc.html` (clicar em "Adiar" numa linha do protótipo), Então o botão "Adiar" e o toast batem com o design, com estas diferenças aceitas: Poppins e o vermelho da marca; sem "Adiar" nas linhas de Vencido (RN-1); o toast some em 10 segundos; as diferenças já aceitas na 033a.

**Não se aplica:** sem conexão no app do motorista (fase 2); moeda; placa.

## Dados de teste
Seed local da IML, relógio em 06/10/2026, 06:40:

| Registro | Situação | Usado em |
|---|---|---|
| Seguro APP/RC do 1003 (15/10/2026) | Crítico, "9 dias" | CA-1 a CA-4, CA-7, CA-8 |
| Aferição do cronotacógrafo do 1006 (28/10/2026) | Atenção; Crítico a partir de 13/10/2026 | CA-4 |
| Licença de fretamento do 1011 (30/09/2026) | Vencido | CA-5 |
| Troca de óleo do 1005 (OS-0240) | Atenção, "faltam 420 km" | CA-6 |
| Curso de Thiago Santos (03/11/2026) | Atenção; a manutenção não vê | CA-6 |

Usuários do seed: `patricia.moura@`, `diretor.lessa@`, `edson.pires@`, `julio.ramos@`, `marcela.bastos@`, `renata.duarte@exemplo.com.br`. Criados no teste: as empresas A e B, um motorista.

## Fora do escopo
- Lista ou filtro de "adiados" e escolha de outro prazo além de 7 dias.
- Adiar linha de Vencido e linha de problema (016c).
- O adiamento mexer na pendência de prazo da 017b, na Escala, na ficha ou em "Precisa de você agora".
- O resumo diário (020) e qualquer mensagem: se a 020 contar alertas, ela deve usar o mesmo cálculo (registrado nas notas).
- "Em andamento": **033c**.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) "Se um documento ou uma revisão já venceu, o senhor quer poder esconder o aviso por uns dias, ou ele tem de ficar na lista até ser resolvido?" — quem responde: diretor do cliente-piloto. **Até a resposta:** vencido não se adia, e o adiado volta ao vencer (RN-1 e RN-4).
- [ ] **P-2** (bloqueante? não) "Quando alguém do escritório adia um aviso, ele deve sumir para todo mundo ou só para quem adiou?" — quem responde: diretor do cliente-piloto. **Até a resposta:** some para todos, para o sino e o Início baterem com a tela (RN-5).
- [ ] **P-3** (bloqueante? não) Precisa de um jeito de ver os lembretes adiados antes dos 7 dias (um filtro "Adiados")? — quem responde: Isabela. **Recomendação:** não agora; o histórico do ônibus ou do motorista mostra quem adiou e até quando.

## Notas do analista
- **Tamanho estimado:** P/M (1,5 a 2 dias): migração, duas rotas, o filtro no cálculo único (`PainelDeAlertas`), o histórico no dono, o botão e o toast com "Desfazer".
- **Onde o filtro entra:** no cálculo único da 016a/017a, que serve a tela, o sino e o cartão 4 do Início. Não filtrar só na tela, ou os números deixam de bater.
- **Testes que mudam de lado:** nenhum com o seed (o seed não tem adiamento).
- **Para a 020:** se o resumo diário listar alertas, deve ler o mesmo cálculo (com os adiados fora) ou deixar claro que mostra tudo. Decidir na 020.
- **Ligação:** 033a (linha e toast), 016a/017a (cálculo), 011a e 013b (histórico do dono), 017b (pendência não muda), 033c.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
## Notas do dev
Como testar manualmente, decisões, débitos técnicos. Branch: `demanda/033b-alertas-adiar-lembrete-com-desfazer`.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/033b-alertas-adiar-lembrete-com-desfazer.md`.
