---
id: 056
titulo: Redesenhar a tela de Configurações, com proposta de design salva no repositório, e trocar o ícone do menu por uma engrenagem
status: concluida
prioridade: MVP
depende_de: [035, 046, 047a]
telas: ["Configurações (035, 046): sem design no editor; o dev desenha a proposta e salva em docs/design/atual/", "Menu lateral: ícone de Configurações (038)"]
perfis: [administrador, admin Movia]
criada_em: 2026-10-27
---

# 056 — Configurações: redesenho e ícone de engrenagem

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026): "Tela atual está ruim: redesign (proposta de design + implementação). Ícone da sidebar vira engrenagem." Na orientação do pacote, a proposta é feita pelo dev, salva em `docs/design/atual/` e implementada.

Hoje a tela (035, 046, 047) é uma pilha de cartões: "Prazos dos documentos", "Manutenção preventiva", "Jornada dos motoristas" (o cartão mais longo, com cerca de 13 campos) e "Histórico de alterações". Cada cartão salva sozinho, com versão (409) e histórico (ADR-032). Não há design dessa tela no editor de design.

## Objetivo
A tela de Configurações fica fácil de percorrer: uma seção por vez, com o que cada configuração afeta explicado, salvar e descartar claros, a proposta de design guardada no repositório, e o item do menu com a engrenagem.

## Histórias
- Como administrador, quero achar rápido a configuração que preciso e entender o que ela muda antes de salvar.
- Como Isabela, quero ver a proposta de design no repositório, para comparar com o que foi feito.

## Regras de negócio
**Proposta de design**
- **RN-1** **Entregável de design.** Antes de implementar, o dev salva a proposta em `docs/design/atual/Configuracoes.html` (página estática, abre no navegador sem o sistema), com: computador (1440 px) e celular (390 px); a seção aberta sem mudança, com mudança não salva, com erro de campo e salva; e o Histórico. Acrescenta a linha "Configurações" na tabela de `docs/design/atual/LEIA-ME.md`, dizendo que a proposta é do dev e não veio do editor de design. Poppins, paleta Movia e tokens de `styles.scss` (ADR-011). _(fonte: pedido da Isabela)_
- **RN-2** **A proposta segue o revamp:** botões com canto de 10 px (vermelho para salvar, contorno para descartar e navegar), colunas lado a lado alinhadas no topo e na base, largura toda da área de conteúdo, textos em pt-BR. _(fonte: padrões do revamp, decisões da Isabela)_

**Estrutura mínima (a proposta pode refinar o visual, não estes comportamentos)**
- **RN-3** **Navegação por seção.** No computador, à esquerda, a lista das seções (Prazos dos documentos, Manutenção preventiva, Jornada dos motoristas, Histórico de alterações), cada uma com uma frase do que afeta; à direita, só a seção escolhida. A seção fica no endereço (`/configuracoes?secao=prazos|preventiva|jornada|historico`, mantendo os endereços da 035); sem parâmetro, abre Prazos. No celular, a lista das seções é a primeira tela, e a seção abre em seguida com "Voltar". _(fonte: [HIPÓTESE] desenho; 035)_
- **RN-4** **Cada seção** tem título, uma explicação de uma ou duas linhas do que muda no sistema (ex.: "Define quando um documento aparece como Crítico ou Atenção em Alertas e no Início."), os campos agrupados com rótulo, unidade e ajuda curta, e, onde já existe, a prévia (as faixas dos prazos, 035). Na Jornada, os campos ficam em grupos com subtítulo (ex.: horas extras, horário noturno, limites da jornada), sem mudar nenhum campo. _(fonte: [HIPÓTESE])_
- **RN-5** **Salvar e descartar.** No pé da seção, "Descartar" (contorno) e "Salvar" (vermelho), os dois desabilitados enquanto nada mudou; com mudança, aparece "Alterações não salvas". "Salvar" mostra "Salvando…" e, ao terminar, o aviso "<Seção> salva." e volta ao estado sem mudança. "Descartar" volta aos valores salvos. Erro de campo aparece sob o campo, e o 409 de versão (035) mostra a mensagem que já existe com "Recarregar". _(fonte: 035; [HIPÓTESE] textos)_
- **RN-6** **Sair com mudança não salva** (outra seção, outra tela do menu ou fechar a aba): pergunta "Descartar as alterações de <Seção>?" com "Continuar editando" e "Descartar". Ao fechar a aba, o aviso do navegador. _(fonte: [HIPÓTESE])_
- **RN-7** **Histórico de alterações** vira uma seção: a mesma lista e paginação da 035, cada entrada com o nome da seção, autor, quando e antes → depois. _(fonte: 035)_
- **RN-8** **Nada muda nas regras:** os mesmos campos, validações, mensagens, versões, rotas e histórico da 035, da 046 e da 047; só o Administrador e o admin Movia acessam (050a RN-3); os outros veem "Acesso não autorizado". _(fonte: 035; ADR-032)_
- **RN-9** **Estados:** carregando (esqueleto da lista e da seção), erro ao carregar com "Tentar de novo", sem permissão. _(fonte: 035)_

**Ícone**
- **RN-10** O item "Configurações" do menu lateral (e da gaveta "Mais" do celular) usa o ícone de **engrenagem**, no mesmo traço, tamanho e cor dos outros ícones do menu. _(fonte: pedido da Isabela)_

## Critérios de aceite
- **CA-1** (proposta) Dado o PR, Então existe `docs/design/atual/Configuracoes.html`, que abre no navegador e mostra computador e celular, os estados da RN-1 e o Histórico; o `LEIA-ME.md` da pasta tem a linha nova. O PR traz capturas da tela pronta lado a lado com a proposta.
- **CA-2** (navegação) Dado a Marcela (Administrador) numa janela de 1440 px, Quando abre Configurações, Então vê a lista das 4 seções com Prazos aberta; Quando clica em "Jornada dos motoristas", Então o endereço passa a `?secao=jornada` e só a Jornada aparece; Quando abre `/configuracoes?secao=preventiva` direto, Então a Preventiva abre.
- **CA-3** (salvar) Dado Prazos aberta, Quando a Marcela muda "Crítico a partir de" de 15 para 10, Então aparece "Alterações não salvas" e "Salvar" e "Descartar" se habilitam; Quando salva, Então vê "Prazos dos documentos salva.", os botões se desabilitam, e o Alertas passa a usar 10 dias.
- **CA-4** (descartar e sair) Dado a mudança não salva, Quando clica em "Descartar", Então volta 15. Dado outra mudança não salva, Quando clica em "Manutenção preventiva" ou em "Ônibus" no menu, Então vê "Descartar as alterações de Prazos dos documentos?"; "Continuar editando" fica na seção com o valor digitado.
- **CA-5** (validação e versão) Dado "Atenção a partir de" menor que "Crítico", Então aparece a mensagem de campo da 035, e nada é gravado. Dado duas abas, Quando a segunda salva com a versão velha, Então vê a mensagem do 409 com "Recarregar".
- **CA-6** (histórico) Dado o CA-3, Quando abre "Histórico de alterações", Então a primeira entrada mostra a seção "Prazos dos documentos", o autor "Marcela Bastos", quando, e o antes → depois do crítico (15 → 10), com o texto que a 035 já usa.
- **CA-7** (celular) Dado 390 px, Quando a Marcela abre Configurações, Então vê a lista das seções; Quando toca em "Jornada dos motoristas", Então vê a seção com "Voltar"; os botões de salvar ficam à vista no pé.
- **CA-8** (permissão) Dado o Sr. Lessa (Diretor), Quando abre `/configuracoes`, Então vê "Acesso não autorizado"; a API responde 403. Dado a Equipe Movia, Então acessa.
- **CA-9** (ícone) Dado qualquer usuário que vê Configurações, Então o item do menu lateral e o da gaveta "Mais" mostram a engrenagem (teste de componente pelo ícone `configuracoes`).
- **CA-10** (sem regressão) Os testes de `configuracoes.spec.ts` (unitários e ponta a ponta) das 035, 046 e 047 continuam passando, ajustados só nos seletores da tela nova.

## Dados de teste
Seed local: Marcela Bastos (Administrador da HML), Sr. Lessa (Diretor), Equipe Movia; os valores padrão das faixas (15/30), da preventiva (1.000 km e 15 dias) e da jornada (047a).

## Fora do escopo
- Configurações novas (ex.: cargos, 051a; plano, 050e); esconder seções fora do plano (depois da 050e).
- Os dados da empresa (nome, sigla, telefone e logo ficam no cadastro do cliente, 046).
- Levar a proposta ao editor de design.

## Perguntas em aberto
- [x] (não bloqueante) A Isabela aprova a proposta antes da implementação? — [DECISÃO] não há parada: o pedido manda o dev propor e implementar. A Isabela revê a proposta e a tela no PR (CA-1).

## Notas do analista
- **Tamanho:** 3 dias (proposta ~1, implementação ~2).
- **Arquivos:** `configuracoes/*` e `casca/icone-do-menu.ts`. A 050a só troca `podeAdministrar` nesta tela; ninguém mais mexe nela no pacote.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Proposta de design** em `docs/design/atual/Configuracoes.html` (página estática com os tokens de `styles.scss`) e a linha nova no `LEIA-ME.md` da pasta.
- **Frontend, só `configuracoes/*`:** a tela vira duas colunas (lista das seções com a frase de cada uma, e só a seção escolhida), com a seção no endereço (`?secao=prazos|preventiva|jornada|historico`; sem ele, Prazos no computador e a lista no celular). Explicação por seção, campos com rótulo, unidade e ajuda curta, a Jornada em quatro grupos (dados em `GRUPOS_DA_JORNADA`, sem mudar campo). Pé da seção fixo com o estado ("Nenhuma alteração", "Alterações não salvas", "Salvando…"), "Descartar" (contorno) e "Salvar" (vermelho); aviso "<Seção> salva."; o 409 com "Recarregar". Histórico como seção, com o nome da seção de cada entrada tirado da primeira linha (o servidor não muda).
- **Sair com mudança não salva:** `canDeactivate` na rota com `runGuardsAndResolvers: 'paramsOrQueryParamsChange'` (o guard roda também na troca do `?secao=`), num arquivo próprio para não carregar a tela antes da hora; a pergunta é um diálogo do CDK ("Continuar editando" / "Descartar"); `beforeunload` para fechar a aba.
- **Ícone:** engrenagem no `case 'configuracoes'` de `casca/icone-do-menu.ts`.
- **Sem backend e sem migração.** Regras, mensagens, versões e histórico continuam os da 035, 046 e 047.
- **Testes:** `configuracoes.spec.ts` (unitário) refeito para a tela nova, com os testes da 035/047 mantidos; `icone-do-menu.spec.ts`; e2e `configuracoes.spec.ts` ajustado nos seletores e `configuracoes-056.spec.ts` novo; `plataforma.spec.ts` abre o histórico pela seção.
- **Riscos:** a 050a troca o `podeAdministrar` desta tela (conflito pequeno no merge).
## Notas do dev
**Como testar à mão** (seed local): entrar como `marcela.bastos@exemplo.com.br` e abrir Configurações (engrenagem no menu). À esquerda, as 4 seções; Prazos aberta. Mudar "Crítico a partir de" para 10: "Alterações não salvas", "Descartar" e "Salvar" habilitados; clicar em "Manutenção preventiva" ou em "Ônibus" pergunta "Descartar as alterações de Prazos dos documentos?". Salvar mostra "Prazos dos documentos salva." e a entrada aparece em "Histórico de alterações". Numa janela de 390 px, a lista vem primeiro e a seção abre com "Voltar". A proposta está em `docs/design/atual/Configuracoes.html` (abre direto no navegador).

**Testes por CA**
- CA-1: `docs/design/atual/Configuracoes.html` (computador e celular; sem mudança, com mudança não salva, erro de campo, salva, 409, a pergunta ao sair, a Jornada em grupos, o Histórico e o carregando) e a linha nova no `LEIA-ME.md`. Sem PR (decisão da Isabela), as capturas lado a lado não foram anexadas; a proposta e a tela podem ser comparadas abrindo as duas.
- CA-2: unitários `configuracoes.spec.ts` "056 CA-2/RN-3 …" e "056 CA-2: /configuracoes?secao=preventiva …"; e2e `configuracoes-056.spec.ts` "CA-2 e CA-9 …".
- CA-3: unitário "056 CA-3/RN-5 …"; e2e "CA-3 e CA-6 …" (o Alertas passa a "até 10 dias").
- CA-4: unitários "056 CA-4/RN-5 …", "056 CA-4/RN-6: trocar de seção …" e "… outra tela do menu …"; e2e "CA-4 …".
- CA-5: unitários "035 CA-5 (056 CA-5) …" e "035 CA-9 (056 CA-5/RN-5) …" (409 com "Recarregar"); e2e "CA-5 …" (duas abas).
- CA-6: unitário "056 CA-6/RN-7 …"; e2e "CA-3 e CA-6 …".
- CA-7: unitário "056 CA-7/RN-3 …"; e2e "056 CA-7: celular (390 px)" (o "Salvar" fica acima da barra inferior).
- CA-8: unitários "035 CA-7 (056 CA-8) …" e "056 CA-8: a API respondendo 403 …"; e2e "CA-8: o diretor …" (API 403) e "CA-8: a equipe Movia acessa".
- CA-9: `casca/icone-do-menu.spec.ts` (o ícone `configuracoes` é a engrenagem, no traço dos outros; lateral e "Mais" usam o ícone); e2e "CA-2 e CA-9 …".
- CA-10: os testes da 035, 046 e 047 continuam em `configuracoes.spec.ts` (unitário e e2e) e em `plataforma.spec.ts`, ajustados só na navegação entre seções e nos seletores (o histórico agora é seção; Prazos e a lista lado a lado no lugar de Prazos e Preventiva).

**Decisões**
- [DECISÃO] A Isabela revê a proposta junto com a tela (demanda); não houve parada para aprovação.
- [DECISÃO] Sem `?secao=` o computador abre Prazos e o celular mostra a lista; "Voltar" leva a `/configuracoes`.
- [DECISÃO] A pergunta ao sair é um diálogo ("Continuar editando" em contorno, com o foco; "Descartar" em vermelho). Trocar de seção passa pelo mesmo guard da rota (`runGuardsAndResolvers: 'paramsOrQueryParamsChange'`), o que também cobre "Voltar" do navegador entre seções.
- [DECISÃO] O pé da seção mostra "Nenhuma alteração" sem mudança, além do "Alterações não salvas" pedido, e a lista marca com um ponto a seção com mudança.
- [DECISÃO] A seção de cada entrada do histórico é deduzida no frontend pela primeira linha (cada gravação é de uma seção); as linhas dos dados da empresa (046) aparecem como "Dados da empresa". O servidor não muda.
- [DECISÃO] Textos novos de ajuda e de explicação (ex.: "Faltando até este número de dias, o documento fica Crítico.") descrevem o que cada campo já fazia; as mensagens de erro são as da 035/047.
- [DECISÃO] Na Preventiva, os rótulos visíveis passam a "Quilômetros" e "Dias", sob o grupo "Próxima quando faltarem até".

**Débitos**
- Nenhum. Quando a 050a trocar `podeAdministrar` por permissão, o `Configuracoes` acompanha (uma linha).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Lint, testes unitários, build e os e2e das telas tocadas (`configuracoes`, `configuracoes-056`, `plataforma`, `usuarios`) verdes na branch.
