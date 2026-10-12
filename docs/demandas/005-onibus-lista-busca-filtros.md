---
id: 005
titulo: Ver e encontrar os ônibus da frota numa lista com busca, filtros e ordenação
status: concluida
prioridade: MVP
depende_de: [004]
telas: ["Cadastros-Onibus.dc.html (lista: cabeçalho, contadores, busca, filtros e tabela)"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-07
---

# 005 — Ver e encontrar os ônibus da frota numa lista com busca, filtros e ordenação

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Na garagem, todo mundo chama o ônibus pelo **prefixo** (PROMPT-DESIGN §2). Hoje a frota está numa planilha. O cadastro de ônibus é o primeiro módulo do MVP (HANDOFF §7) e a base de documentos, escala, viagens e manutenção.

Esta é a primeira de duas demandas do cadastro de ônibus (ver 004, "Contexto"):
- **005 (esta):** o banco do ônibus, a carga dos dados fictícios e a lista com busca, filtros e ordenação;
- **006:** a ficha, com novo, editar, desativar, reativar e histórico.

A referência é a página "Ônibus" de `Cadastros-Onibus.dc.html`, no projeto do sistema do editor de design (prompt em `docs/design/prompts-design.md`, §C). O componente de busca, filtros e tabela é o **padrão do sistema** (ADR-008), e a tela Viagens (014) vai reaproveitá-lo.

**Rico, mas verdadeiro (HANDOFF §3).** O design mostra situação do dia, linha padrão, próximo vencimento e próxima preventiva. Esses dados dependem de documentos (007), contratos e linhas (010), manutenção e viagens, que ainda não existem. Nesta demanda, a lista mostra **só o que o sistema já sabe de verdade**. Cada demanda seguinte acrescenta a sua coluna e o seu filtro (ver "Notas do analista").

## Objetivo
O usuário abre Cadastros › Ônibus, vê a frota da empresa e encontra um ônibus pelo prefixo, pela placa ou pelo modelo, filtrando por tipo, idade e ar-condicionado e ordenando por qualquer coluna.

## Histórias
- Como diretor, quero ver todos os meus ônibus numa lista, para não depender da planilha.
- Como tráfego, quero achar um ônibus pelo prefixo ou pela placa em segundos, para responder rápido quando alguém pergunta.
- Como diretor, quero filtrar os micros sem ar-condicionado ou os ônibus mais velhos, para planejar trocas.

## Regras de negócio
**Dados**
- **RN-1** Dados do ônibus nesta fase:
  - **prefixo**;
  - **placa**;
  - **tipo**: Ônibus, Micro ou Van;
  - **modelo** (chassi);
  - **carroceria** (opcional);
  - **ano**;
  - **lugares**;
  - **km atual** (opcional);
  - **ar-condicionado** (com ou sem);
  - **acessibilidade** (com ou sem elevador);
  - **situação**: na frota ou desativado.

  Nesta demanda, todos os ônibus estão "na frota". Desativar entra na 006. _(fonte: HANDOFF §5 "Veiculo"; formulário do design, passo 1; linha padrão, consumo, fotos, RENAVAM e chassi ficam para outras demandas)_
- **RN-2** A tabela de ônibus é tabela de negócio: tem `empresa_id`, RLS forçado e índice começando por `empresa_id` (001, RN-3), e entra no teste de catálogo e no teste A/B. _(fonte: docs/regras.md "Multiempresa sempre"; 001)_
- **RN-3** Os três tipos (Ônibus, Micro, Van) são do domínio de fretamento, e não específicos da Irmãos Lessa. Por isso, nesta fase, são uma lista fixa. Se outra empresa precisar de outro tipo, isso vira configuração por empresa numa demanda própria. _(fonte: HANDOFF §5 "tipo ônibus/micro/van"; ADR-002)_
- **RN-4** **Idade** = ano atual − ano do ônibus, com o ano atual no fuso `America/Sao_Paulo`, e nunca menor que zero. Texto: "menos de 1 ano" (0), "1 ano" ou "N anos". _(fonte: design, coluna "Ano (idade)"; texto do zero: [HIPÓTESE])_

**Permissões**
- **RN-5** Veem a lista os perfis `administrador`, `diretor`, `administrativo`, `trafego` e `manutencao`. O item Cadastros › Ônibus do menu (004) fica **disponível** para eles. `motorista` e `cliente` recebem 403 na API e o estado "sem permissão" na tela (002, RN-25). _(fonte: PROMPT-DESIGN §3: diretor "tudo", administrativo "tudo, menos escala e OS", tráfego "frota (leitura)", manutenção "frota"; ADR-012, administrador)_

**Cabeçalho e contadores**
- **RN-6** Cabeçalho: subtítulo "Cadastros · Ônibus" e título "Sua frota". Os botões "Importar planilha" (008) e "Novo ônibus" (006) **não aparecem** nesta demanda. _(fonte: design, cabeçalho)_
- **RN-7** **Contadores**, no estilo de chips do design:
  - "N na frota": no plural e no singular, igual;
  - "N ônibus";
  - "N micro" ou "N micros";
  - "N van" ou "N vans".

  Eles contam os ônibus **depois** da busca e dos filtros, como no design ("tudo é filtrado na hora"). Clicar num tipo aplica o filtro Tipo só com aquele tipo, e o chip fica com contorno. Clicar de novo, ou clicar em "na frota", tira o filtro Tipo. _(fonte: design, contadores; troca dos contadores de situação pelos de tipo: [HIPÓTESE], porque a situação do dia ainda não existe)_

**Busca e filtros (padrão Viagens, ADR-008)**
- **RN-8** **Busca** "Buscar por prefixo, placa ou modelo": filtra enquanto o usuário digita, pelo prefixo, pela placa, pelo modelo e pela carroceria. Trecho em qualquer posição, sem diferenciar maiúsculas, minúsculas e acentos. _(fonte: design, `bm()` no script da demo)_
- **RN-9** **Botão "Filtros"** abre e fecha a linha de filtros. Quando há filtros ativos, o botão mostra a quantidade deles num selo. Ao lado, não há o interruptor "Só com pendência" nesta demanda. _(fonte: design; interruptor fora: depende de pendências)_
- **RN-10** **Filtros nesta demanda**, cada um num chip que abre um menu de seleção múltipla:
  - **Tipo:** Ônibus · Micro · Van;
  - **Idade:** Até 5 anos · 6 a 8 anos · Mais de 8 anos;
  - **Ar-condicionado:** Com · Sem.

  Dentro do mesmo filtro, as opções somam ("Micro ou Van"). Filtros diferentes se combinam ("Micro **e** sem ar"). _(fonte: design, `OPTS` e `mk()`; faixas de idade: design, [HIPÓTESE] de negócio, pergunta P-2)_
- **RN-11** **Menu do chip**, como no design:
  - campo "Buscar <filtro>";
  - opções com caixa de seleção e, à direita, **quantos ônibus aquela opção traria**, considerando a busca e os outros filtros;
  - "Nada encontrado." quando a busca do menu não acha opção;
  - "Limpar" e "Pronto".

  O chip com seleção fica escuro e mostra a quantidade selecionada. Clicar fora do menu, ou apertar Esc, fecha o menu. _(fonte: design; Esc: [HIPÓTESE])_
- **RN-12** **Filtros ativos** aparecem abaixo, como chips removíveis ("Tipo: Micro ×"), seguidos de "Limpar filtros", que limpa filtros e busca. _(fonte: design)_
- **RN-13** **Visões salvas** não entram nesta demanda: as três do design ("Parados agora", "Reservas livres", "Documentos vencendo") dependem de dados que ainda não existem. _(fonte: HANDOFF §3 "rico, mas verdadeiro")_

**Tabela**
- **RN-14** Título "Ônibus cadastrados" e, ao lado, o total: "N ônibus" ou, com busca ou filtro, "N ônibus de T". **Colunas** nesta demanda:

  | Coluna | Conteúdo |
  |---|---|
  | Prefixo | em negrito |
  | Placa | em maiúsculas |
  | Tipo | Ônibus, Micro ou Van |
  | Modelo / carroceria | modelo e, abaixo, a carroceria, ou "—" |
  | Ano | ano e, abaixo, a idade (RN-4) |
  | Lugares | número |
  | Km atual | com ponto de milhar, ou "—" |

  _(fonte: design, colunas; Foto, Linha padrão, Situação, Próximo vencimento, Próxima preventiva e o menu "⋯" ficam para as demandas que têm esses dados)_
- **RN-15** **Ordenação:** todas as colunas ordenam ao clicar no cabeçalho, alternando crescente e decrescente, com a seta ↕/↑/↓ do design e `aria-sort`. O padrão é Prefixo crescente. Prefixo usa ordem natural ("2" antes de "10"). Em empate, desempata pelo prefixo crescente. Mudar a ordenação volta para a página 1. _(fonte: design, `SK` e `cols`; ordem natural: [HIPÓTESE])_
- **RN-16** **Paginação:** 12 linhas por página. Rodapé com "Mostrando A–B de N", "‹ Anterior", "Página X de Y" e "Próxima ›". Os botões ficam desabilitados nas pontas. Mudar a busca ou os filtros volta para a página 1. _(fonte: design, `PER = 12` e rodapé)_
- **RN-17** **Sem seleção múltipla nem exportação** nesta demanda: a exportação para Excel e PDF será uma demanda própria, que vale para todas as listas. _(fonte: corte de escopo; PROMPT-DESIGN §4.5 "toda lista exporta")_

**Estados**
- **RN-18** Estados da tela:

  | Estado | O que aparece |
  |---|---|
  | **Carregando** | linhas-esqueleto na tabela e contadores sem número |
  | **Empresa sem nenhum ônibus** | "Nenhum ônibus cadastrado ainda." (sem filtros nem contadores) |
  | **Busca ou filtros sem resultado** | "Nenhum ônibus com esses filtros", com o botão "Limpar filtros" |
  | **Erro ou sem conexão** | "Não foi possível carregar os ônibus. Verifique sua conexão e tente de novo.", com o botão "Tentar de novo" |
  | **Sem permissão** | o estado da 002 |

  _(fonte: design, texto da busca sem resultado; PROMPT-DESIGN §12 "estados obrigatórios"; demais textos: [HIPÓTESE])_
- **RN-19** **Visual:** o design manda (ADR-011), com Poppins e os tokens da 002 e da 004. Os componentes de busca, chip com menu, chip ativo, contador, tabela ordenável e paginação são construídos uma vez para serem reaproveitados (ADR-018). Os botões principais do design são grafite. _(fonte: ADR-008, ADR-011, ADR-018)_

## Critérios de aceite
Relógio dos testes: **06/10/2026** (fuso `America/Sao_Paulo`). Dados: seed local da Irmãos Lessa (ver "Dados de teste").

**Acesso e layout**
- **CA-1** (menu) Dado o diretor logado, Quando abre o grupo Cadastros e clica em "Ônibus", Então:
  - abre a página "Sua frota";
  - o grupo Cadastros fica aberto, com "Ônibus" destacado e marcado como página atual;
  - "Motoristas" e "Clientes e linhas" continuam indisponíveis (004, RN-2).
- **CA-2** (layout) Dado a página aberta em 1440×900, Quando ela é comparada lado a lado com a lista do design Cadastros-Onibus, Então cabeçalho, contadores, barra de busca, chips de filtro, chips ativos, tabela e paginação seguem o design, com a fonte Poppins e só as colunas da RN-14. _(verificação manual com checklist)_
- **CA-3** (lista inicial) Dado a Irmãos Lessa com os 18 veículos do seed, Quando a página abre, Então:
  - os contadores mostram "18 na frota", "11 ônibus", "4 micros" e "3 vans";
  - o título "Ônibus cadastrados" tem, ao lado, "18 ônibus";
  - a página 1 tem 1001 a 1012 em ordem de prefixo;
  - o rodapé mostra "Mostrando 1–12 de 18" e "Página 1 de 2".
- **CA-4** (formatos) Dado a lista, Quando se olha a linha do 1009, Então aparece:
  - prefixo 1009 e placa HDP0R23;
  - tipo Ônibus;
  - "Mercedes-Benz OF-1721" com "Caio Apache Vip" abaixo;
  - "2017" com "9 anos" abaixo;
  - 46 lugares e "778.310".

  Na linha do 1012, a carroceria aparece como "—" e a idade como "4 anos".

**Busca**
- **CA-5** Dado a lista, Quando o usuário digita "torino", Então ficam só 1001, 1003 e 1005, e os contadores mudam para "3 na frota", "3 ônibus", "0 micros" e "0 vans". Quando digita "VOLARE", Então ficam 1012, 1013, 1014 e 1015. Quando digita "hdp0r23", Então fica só o 1009. Quando digita "1009", Então fica só o 1009.
- **CA-6** Dado a busca "xyz", Quando não há resultado, Então aparece "Nenhum ônibus com esses filtros" com "Limpar filtros". Ao clicar, Então a busca é apagada e os 18 voltam.

**Filtros**
- **CA-7** (abrir) Dado a lista, Quando o usuário clica em "Filtros", Então aparecem os chips Tipo, Idade e Ar-condicionado. Quando clica de novo, Então eles somem, e os filtros ativos continuam valendo.
- **CA-8** (menu com contagem) Dado o filtro Tipo = Micro aplicado, Quando o usuário abre o chip Idade, Então vê "Até 5 anos 2", "6 a 8 anos 2" e "Mais de 8 anos 0". E Quando abre Ar-condicionado, Então vê "Com 2" e "Sem 2".
- **CA-9** (combinação) Dado o filtro Tipo = Micro, Quando o usuário marca Ar-condicionado = Sem, Então ficam só 1013 e 1014, e ao lado do título aparece "2 ônibus de 18". O botão "Filtros" mostra o selo "2", e os chips ativos mostram "Tipo: Micro ×" e "Ar-condicionado: Sem ×".
- **CA-10** (soma no mesmo filtro) Dado Tipo = Micro e Van, Quando a lista é filtrada, Então aparecem 1012 a 1018 (7 ônibus).
- **CA-11** (idade) Dado Idade = Mais de 8 anos, Quando a lista é filtrada, Então ficam 1008 (10 anos) e 1009 (9 anos). Dado Idade = Até 5 anos, Então ficam 9 ônibus: 1003, 1004, 1007, 1010, 1012, 1015, 1016, 1017 e 1018.
- **CA-12** (busca no menu) Dado o menu do chip Tipo aberto, Quando o usuário digita "van" na busca do menu, Então só a opção Van aparece. Quando digita "xyz", Então aparece "Nada encontrado.".
- **CA-13** (remover e limpar) Dado dois filtros ativos, Quando o usuário clica no "×" de um chip ativo, Então só aquele filtro sai. Quando clica em "Limpar filtros", Então todos os filtros e a busca saem e os 18 voltam.
- **CA-14** (contador aplica filtro) Dado a lista sem filtros, Quando o usuário clica em "4 micros", Então o filtro Tipo = Micro é aplicado, a tabela mostra 1012 a 1015 e o contador fica com contorno. Quando clica em "na frota", Então o filtro Tipo sai.

**Ordenação e paginação**
- **CA-15** Dado a lista, Quando o usuário clica em "Km atual" duas vezes (decrescente), Então as primeiras linhas são 1008 (858.833), 1009 (778.310), 1011 (721.312) e 1006 (689.096), e o cabeçalho tem a seta ↓ e `aria-sort="descending"`.
- **CA-16** Dado a lista, Quando o usuário ordena por "Ano" crescente, Então a ordem começa por 1008 (2016), 1009 (2017), 1002 (2018) e 1011 (2018), com o empate desfeito pelo prefixo.
- **CA-17** Dado a página 1, Quando o usuário clica em "Próxima ›", Então vê 1013 a 1018, "Mostrando 13–18 de 18", "Página 2 de 2" e "Próxima ›" desabilitado. Quando aplica qualquer filtro, Então volta para a página 1.

**Estados**
- **CA-18** (vazio) Dado `equipe.movia@exemplo.com.br` na Expresso Vale Sereno, que não tem ônibus, Quando abre a página, Então vê "Nenhum ônibus cadastrado ainda.", sem contadores nem filtros.
- **CA-19** (carregando) Dado uma resposta lenta da API, Quando a página abre, Então aparecem as linhas-esqueleto até os dados chegarem. _(teste de componente com atraso simulado)_
- **CA-20** (erro) Dado que a API falha ou a rede cai, Quando a página abre, Então aparece a mensagem de erro da RN-18 com "Tentar de novo". Ao clicar, Então a carga é repetida e, se der certo, a lista aparece.

**Permissões**
- **CA-21** Dado os usuários do seed com perfil administrativo, tráfego e manutenção, Quando cada um abre Cadastros › Ônibus, Então vê a mesma lista de 18 ônibus.
- **CA-22** Dado `renata.duarte@exemplo.com.br` (cliente), Quando chama a rota de listagem de ônibus da API, Então recebe 403 em `ProblemDetail` pt-BR. O perfil motorista segue a mesma regra (teste automatizado com usuário criado no teste).

**Isolamento**
- **CA-23** Dado as empresas A e B, criadas no teste, cada uma com ônibus, inclusive o mesmo prefixo "1001" nas duas, Quando um usuário de B lista os ônibus pela API, Então só vêm os de B. Quando a aplicação, no contexto de B, lê a tabela por repositório e por query nativa sem filtro, Então só vê linhas de B.
- **CA-24** Dado o banco migrado, Quando o teste de catálogo da 001 (CA-5) roda, Então a tabela de ônibus passa: RLS habilitado e forçado, política por `empresa_atual()` e índice começando por `empresa_id`.

**Não se aplica nesta demanda:** auditoria, porque não há alteração de dado pela aplicação (criar, editar e desativar entram na 006); sem conexão no app do motorista.

## Dados de teste
- **Seed local da Irmãos Lessa (IML):** os 18 itens de `veiculos` de `docs/design/dados-ficticios.json`, só no perfil local, como os seeds da 001 e da 002:
  - `prefixo`, `placa`, `tipo` (`onibus`, `micro`, `van`), `ano_fabricacao` (ano), `capacidade` (lugares), `km_atual` e `ar_condicionado` vão direto;
  - `modelo` vem como "chassi / carroceria" (ex.: "Mercedes-Benz OF-1721 / Caio Apache Vip"). O seed separa no " / ": a parte da esquerda é o modelo e a da direita, a carroceria. Sem " / " (micros e vans), a carroceria fica vazia;
  - `acessibilidade` não existe no JSON. O dev acrescenta o campo ao `scripts/gerar_dados_ficticios.py` de forma **determinística**, sem novo sorteio, para não alterar os demais dados: `true` para 1007, 1010, 1016 e 1018 (como no design) e `false` para os demais. Depois, regera o JSON e roda `scripts/validar_dados.py`;
  - `status`, `linha_padrao_id`, `rastreador` e os consumos não entram nesta demanda.
- **Contas por critério** (relógio em 06/10/2026):

  | Critério | Ônibus |
  |---|---|
  | Tipos (CA-3) | ônibus 1001–1011 (11), micros 1012–1015 (4), vans 1016–1018 (3) |
  | "torino" (CA-5) | 1001, 1003, 1005 |
  | "VOLARE" (CA-5) | 1012–1015 |
  | Sem ar (CA-9) | 1013 e 1014 |
  | Até 5 anos (CA-11) | 1003, 1004, 1007, 1010, 1012, 1015, 1016, 1017, 1018 |
  | 6 a 8 anos | 1001, 1002, 1005, 1006, 1011, 1013, 1014 |
  | Mais de 8 anos (CA-11) | 1008 e 1009 |
  | Km decrescente (CA-15) | 1008, 1009, 1011, 1006 |

- **Expresso Vale Sereno (EVS):** sem ônibus, para o estado vazio (CA-18).
- **Empresas A e B:** criadas pelo próprio teste (CA-23).
- **Usuários:** os do seed da 002 (ver 004, "Dados de teste").

## Fora do escopo
- Ficha do ônibus, clique na linha, menu "⋯", "Novo ônibus", editar, desativar, reativar e histórico (006).
- Coluna e filtro de **Situação** (pronto, em viagem, na oficina, parado, desativado): a situação "na frota / desativado" entra na 006; a situação do dia, com documentos (007), manutenção e viagens.
- **Linha padrão** e filtro **Cliente / linha** (010).
- **Próximo vencimento** e filtro **Documentos** (007).
- **Próxima preventiva** e filtro **Manutenção** (demanda de manutenção, ainda sem número).
- Interruptor **"Só com pendência"** (012) e **visões salvas**.
- Coluna **Foto** e fotos do ônibus.
- **Seleção múltipla e exportação** Excel/PDF.
- "Importar planilha" (008).
- Campos RENAVAM, chassi, consumo de referência e rastreador.
- Versão de celular da lista.

## Perguntas em aberto
- [ ] **P-1** (bloqueante? não) Os ônibus do design (placas, km e alguns modelos, como os do 1012 e do 1017) não batem com `dados-ficticios.json`, que é a massa oficial. O seed segue o JSON, e a comparação visual ignora os valores. Vamos alinhar o design ao JSON no editor de design, para a demo não mostrar números diferentes das telas (HANDOFF §8)? — quem responde: Isabela
- [ ] **P-2** (bloqueante? não) As faixas de idade do filtro (até 5, 6 a 8, mais de 8) vêm do design e combinam com os limites de idade dos contratos fictícios. Quando entrarem os contratos (010), trocamos por "dentro / perto / acima da idade máxima do contrato"? — quem responde: Isabela
- [ ] **P-3** (bloqueante? não) "Quando o senhor fala o ano de um ônibus, é o ano em que ele foi fabricado ou o ano do modelo que vem no documento? Os clientes contam a idade por qual dos dois?" Até a resposta, o ano é o de fabricação, como no JSON. — quem responde: diretor do cliente-piloto

## Notas do analista
- **Tamanho estimado:** M (2,5 a 3 dias). É a primeira tabela com filtros do sistema, e os componentes servem de base para Viagens (014). Se apertar, cortes nesta ordem:
  1. a contagem por opção dentro do menu do chip (RN-11, CA-8);
  2. a busca dentro do menu do chip (CA-12);
  3. o clique no contador aplicando filtro (CA-14).
- **Como a lista vai ficando "rica, mas verdadeira":** cada demanda acrescenta o que é dela:
  - 006: coluna Situação (na frota / desativado), filtro Situação com "Desativados", clique na linha, menu "⋯" e "Novo ônibus";
  - 007: Próximo vencimento, filtro Documentos e a situação "Parado (documento)";
  - 008: "Importar planilha";
  - 010: Linha padrão e filtro Cliente / linha;
  - 012 e a demanda de manutenção: "Na oficina", Próxima preventiva, filtro Manutenção e "Só com pendência";
  - Escala (011) e Viagens (014): "Em viagem" e as visões salvas.
- **Contadores:** o design conta por situação (prontos, em viagem, na oficina, parado). Como a situação ainda não existe, os contadores desta demanda contam por tipo. Eles voltam a ser por situação quando ela existir.
- **Seed:** a acessibilidade entra no gerador em vez de ficar só no seed, para o JSON continuar sendo a única massa oficial (docs/regras.md).

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Módulo novo `frota`:**
  - migração `V5__veiculo`: tabela `veiculo` com `empresa_id`, RLS forçado e únicos por empresa para prefixo e placa;
  - entidade `Veiculo`;
  - `GET /api/onibus` para os perfis da gestão.
- **Lista inteira numa resposta:** a frota de uma empresa de fretamento cabe numa resposta só. A busca, os filtros, a contagem por opção, a ordenação e a paginação são feitos na tela, na hora, como no design.
- **Seed:**
  - `scripts/gerar_seed_veiculos.py` gera `R__veiculos_ficticios.sql` a partir do `dados-ficticios.json`;
  - o gerador da massa ganhou `acessibilidade` fixo (1007, 1010, 1016 e 1018), e o resto do JSON não mudou (conferido por comparação).
- **Frontend:**
  - peças reaproveitáveis do padrão de listas (ADR-008) em `compartilhado/lista/`:
    - `lista.ts`: busca, filtros, contagem por opção, ordem natural e paginação;
    - `ChipDeFiltro`: menu com overlay do CDK, foco preso e Esc;
    - `Paginacao`;
  - `Relogio` injetável para a idade;
  - página `frota/lista-de-onibus`;
  - tokens da lista em `styles.scss`;
  - item Cadastros › Ônibus liberado no menu.

## Notas do dev
Branch: `demanda/005-onibus-lista-busca-filtros`. Ela parte da 004, ainda não mergeada.

**CA → teste**

| CA | Teste |
|---|---|
| CA-1 | e2e `005 CA-1 e CA-3` (menu → página, `aria-current`) + `casca.spec` (Motoristas e Clientes continuam indisponíveis) |
| CA-2 | Comparação por captura em 1440×900 com o design (lista, chips e menu do filtro) |
| CA-3 a CA-20 | `lista-de-onibus.spec` (um teste por CA, com os 18 ônibus do JSON e o relógio em 06/10/2026) |
| CA-3, CA-18 | também e2e (`onibus.spec.ts`) |
| CA-21, CA-22, CA-23 | `OnibusApiTest` (perfis da gestão, 403 para cliente e motorista, isolamento com o mesmo prefixo nas duas empresas, por API, repositório e query nativa) |
| CA-24 | `CatalogoRlsTest` (veiculo no catálogo) |
| Seed | `SeedLocalTest` (18 veículos, 4 micros, 4 com acessibilidade, 7 sem carroceria) |

Peças genéricas da lista testadas em `lista.spec.ts`.

**Como testar manualmente**
1. Reiniciar o backend no perfil local, que aplica a V5 e o seed dos ônibus.
2. Entrar com `diretor.lessa@exemplo.com.br`, abrir Cadastros › Ônibus.
3. Buscar "torino", abrir Filtros, marcar Tipo › Micro e Ar-condicionado › Sem, ordenar por Km atual.
4. Entrar com a equipe Movia na Expresso Vale Sereno: estado vazio.

**Decisões**
- **Contadores:** contam por tipo, como a demanda pede. O "N na frota" tira o filtro de tipo.
- **Chips ativos:** um chip por filtro, com as opções juntas ("Tipo: Micro, Van"). O "×" tira o filtro inteiro.
- **Ordenação por Tipo:** pelo rótulo (Micro, Ônibus, Van). Km vazio fica sempre no fim.
- **Tabela:** semântica (`table`, `th` com `aria-sort`), com o visual do design.
- **Playwright:**
  - os testes rodam um de cada vez (`workers: 1`) e a espera das verificações subiu para 10 s;
  - em paralelo, dois testes entrando com o mesmo usuário no servidor de desenvolvimento local falhavam por lentidão.

**Débitos**
- O alinhamento do design ao JSON (P-1), as faixas de idade por contrato (P-2) e a definição do "ano" (P-3) continuam em aberto.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Sem QA, por decisão da Isabela (09/10/2026): merge com a verificação completa verde.
