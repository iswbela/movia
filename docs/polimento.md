# Polimento

Detalhes visuais, textos finos e casos de borda deixados para depois pela trilha rápida (`docs/plano-acelerado.md`, seção 8).

A rodada de polimento de 10/10/2026 (PRs #33 a #38: Operação, Escala/Manutenção/Alertas, Financeiro e Relatórios, Início, Mapa e celular) resolveu as linhas anteriores. Ficaram as abaixo, que dependem de dado, de regra de negócio, de uma demanda b ou de conferência com o design oficial.

## Depende de conferência com o design oficial

| Tela | O que falta | Origem |
|---|---|---|
| Todas | Conferir contra o `Mapa.html` do editor de design. O polimento usou as exportações de `docs/design/prototipo/`, que são anteriores às rodadas de ajuste; Viagens, Ocorrências, Manutenção, Contas e Rentabilidade não têm tela exportada. Exportar de novo e repassar | 019a a 029 |
| Celular | A barra inferior diz "Início" (nome da tela no produto) e não "Painel" (PROMPT-DESIGN §6); trocar em `casca/menu.ts` se a Isabela preferir | polimento |
| Manutenção | Posição do item no menu (hoje em Cadastros, abaixo de Ônibus) | 024 |
| Rentabilidade | Texto e ícone da margem negativa ("▼ prejuízo") são [HIPÓTESE]; o design não mostra margem negativa | 028 |

## Depende de dado ou de regra de negócio

| Tela | O que falta | Origem |
|---|---|---|
| Início | Cartões Frota e Motoristas: "em viagem", "livres", "escalados", reserva, folga e férias, como no design; não há dado para calcular | 019a |
| Viagens | Destacar o ponto da quebra na 007: o banco só guarda o ponto em texto livre; precisa de campo novo (migração e seed) | 018a |
| Manutenção | Indicadores do mês como frases ("1 quebra a cada 18.400 km rodados"…); hoje "Em breve" | 024 |
| Manutenção | Próxima preventiva na lista de ônibus: escolhida como o item de pior situação, e no empate o que percorreu mais do intervalo [HIPÓTESE] | polimento |
| Medições e Rentabilidade | Ordem das linhas igual ao design pela regra "posição da primeira linha do contrato, depois o número" [HIPÓTESE]; não há campo de ordem | polimento |
| Rentabilidade | Nota "Custo de motorista usado: R$ 5.300,00/mês… 30 dos 31 motoristas" é texto fixo da massa; virar dado com as regras de rateio. Km estimado e custo por km fora da tela | 028 |
| Rentabilidade | As margens do `Relatorios.dc.html` (24,3%, 25,3%…) diferem da §11; vale a §11, que bate com a massa | 028 |
| Relatórios | Meta de pontualidade (99% e barra laranja do design): não há meta cadastrada | 029 |
| Relatórios | "Sem motivo registrado" para falha sem motivo e seletor com o mês atual e os 11 anteriores são [HIPÓTESE] | 029 |

## Depende de outra demanda

| Tela | O que falta | Depende de |
|---|---|---|
| Início | Item da quebra com "Ver ordem de serviço" e resumo do texto: a ocorrência não está ligada à OS | 023b |
| Escala | "Trocar" e "Aplicar sugestão" | 015b |
| Escala | "Livres agora" do design conta quem está entre duas viagens; a 015a segue a RN-5 (sem viagem no dia) | 015b |
| Medições | Frase "a medição nasce sozinha das viagens do mês" na legenda do ciclo e o aviso "alterar uma viagem depois de enviada gera a versão N" no Próximo passo | demanda futura: gerar a medição a partir das viagens |
| Ocorrências | Exportar Excel e PDF (também nas outras listas) | demanda futura "exportar listas" |
| Celular | Filtros das listas começam abertos; só a Escala virou cartões (nas outras telas a tabela rola dentro do cartão) | rodada futura de celular |
