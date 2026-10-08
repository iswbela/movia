# QA da demanda 013b: cadastrar, corrigir e desativar motoristas, com histórico de alterações na ficha

- **Demanda:** `docs/demandas/013b-motoristas-novo-editar-desativar-e-historico.md`
- **Código verificado:** `main` no commit `cd677c1` (PR #11, já mergeado sem QA a pedido da Isabela). Branch do QA: `qa/013-motoristas`.
- **Data:** 08/10/2026
- **Veredito:** **aprovada** na 2ª rodada (os 3 defeitos da 1ª rodada foram corrigidos). 1ª rodada: reprovada, com 1 defeito médio e 2 baixos.

## Como foi verificado

1. **Leitura do código e dos testes** contra as RN-1 a RN-25 e os CA-1 a CA-28, com as decisões de 08/10/2026: leituras fora da ficha (P-2), motivo "Outros" sem texto (P-1 e P-4), afastamento fora dos motivos (P-3) e máscara de digitação do telefone (013a, P-2). Arquivos: V10, `ServicoDeMotoristas`, `MotoristasController`, `Motorista`, `ConsultaDeHistorico.consultarAlteracoes`, painel, modal, `AcoesDoMotorista`, lista e ficha.
2. **Suítes do zero, nesta máquina:** backend `clean verify` com 120 testes sem falha (`CadastroDeMotoristasTest` 16); frontend com lint limpo, 139 testes e build.
3. **Ponta a ponta do QA** (`frontend/e2e-qa/motoristas-013b-qa.spec.ts`, 24 testes, todos passando na rodada final), num banco local novo, depois dos 18 da 013a. Os testes seguem uma ordem: desativam e reativam Leandro Fernandes, cadastram Lívia Moreira e editam Hélio Correia. "O admin" é a Marcela Bastos (admin da empresa), como a demanda permite; o autor aparece como "Marcela Bastos".
4. **Teste de backend do QA** `QaCorridasDoCadastroTest` (passa): força, com uma transação do dono do banco que segura a linha, o caminho em que dois cadastros com o mesmo CPF chegam juntos ao índice único.
5. **Sondas** (Playwright e teste de backend descartáveis, fora do repositório) para os defeitos abaixo, e prints em 390 e 1440 px.
6. **Regressão:** ponta a ponta do repositório 19/19 num banco novo.

## Critérios de aceite

| CA | Resultado | Evidência |
|---|---|---|
| CA-1 | passou | e2e QA "013b CA-1": sem filtro, 30 / 22 com CNH D / 8 com CNH E, "30 motoristas", chips "●Ativo", nenhum desativado. Situação = Desativados: só Leandro Fernandes, linha com a classe `desativado`, "–Desativado" e "saiu da empresa em 08/10". Ativos + Desativados: 31. |
| CA-2 | passou | e2e QA "013b CA-2": admin, Hélio = Ver ficha, Editar, Desativar; Leandro desativado = Ver ficha, Reativar. Diretor: só Ver ficha nas duas. |
| CA-3 | passou | e2e QA "013b CA-3": Rota Quaresmeira (sem motoristas) com um diretor criado no teste: mensagem sem botão; equipe Movia na mesma empresa: mensagem com "Novo motorista". |
| CA-4 | passou | e2e QA "013b CA-4": seis campos na ordem da RN-12, todos vazios, D e E com `aria-pressed="false"`, "Salvar motorista", dica da CNH, sem barra de progresso; Esc fecha. |
| CA-5 | passou | e2e QA "013b CA-5": aviso "O cadastro de Lívia Moreira foi salvo." com "Ver ficha"; 32 / 24 com CNH D; Lívia entre Leandro Fernandes e Luiz Batista, com "(31) 98877-6655", "D", "01/10/2026" e "●Ativo"; ficha com `***.456.789-**` e `*******8900`; histórico "Marcela Bastos · 08/10/2026, HH:mm" e "Fez o cadastro". A criação gravada tem `cpf` e `cnhNumero` com `sensivel: true` e sem `12345678909` nem `12345678900`. |
| CA-6 | passou | e2e QA "013b CA-6": as cinco mensagens e "Corrija os campos marcados para continuar."; nenhum `POST /api/motoristas` enviado. |
| CA-7 | passou | e2e QA "013b CA-7": as sete mensagens ao sair do campo; `123.456.789-09` e `(31) 3333-4444` sem erro; digitando `31988776655` o campo mostra `(31) 98877-6655`; colando `3133334444`, `(31) 3333-4444`. |
| CA-8 | passou | e2e QA "013b CA-8": nada aparece ao sair do campo; depois de salvar, "Esta CNH já é de Rogério Campos.", "Este CPF já é de Leandro Fernandes (desativado)." e "Este CPF já é de Lívia Moreira.", com o painel aberto e a contagem de motoristas igual. |
| CA-9 | passou | e2e QA "013b CA-9": 422 `application/problem+json` com `erros` = CPF, telefone e CNH com as mensagens da tela, sem os números enviados; dois `POST` simultâneos com o mesmo CPF dão 201 e 422 ("Este CPF já é de Teste Simultâneo."), e só um fica no banco. Backend: `ca9_…` e `QaCorridasDoCadastroTest` (a corrida que chega ao índice único devolve o 422 certo, e o log tem só "duplicate key value violates unique constraint", sem CPF nem CNH). |
| CA-10 | passou | e2e QA "013b CA-10 e CA-27/28": na Expresso Vale Sereno, o mesmo CPF e a mesma CNH de Lívia são aceitos (201), sem citar "Lívia". Backend `ca10_…`. |
| CA-11 | passou | e2e QA "013b CA-11": duplo clique gera uma requisição só, e o botão mostra "Salvando…"; com a rede caída, o painel continua aberto com os dados e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.". |
| CA-12 | passou | e2e QA "013b CA-12": aviso "(3 mudanças)."; ficha com "(31) 98765-1025", "E" e `***.654.321-**`; topo do histórico com "Marcela Bastos · 08/10/2026, HH:mm", as três linhas e "CPF: valor alterado"; a entrada gravada não tem o CPF antigo nem `98765432100`. **Mas veja o D-1.** |
| CA-13 | passou | e2e QA "013b CA-13": CPF e CNH mascarados, `readonly`, dois "Trocar"; o painel não contém o CPF completo; nenhuma leitura gravada ao abrir; "Trocar" esvazia e libera o campo, "Manter o atual" volta à máscara; salvar só a admissão ("(1 mudança).") mantém CPF e CNH no banco. |
| CA-14 | passou | e2e QA "013b CA-14": "Nada mudou no cadastro de Hélio Correia." e nenhuma entrada nova. |
| CA-15 | passou | e2e QA "013b CA-15": Marcela e a equipe Movia com o painel de Hélio aberto; a equipe salva primeiro; a Marcela recebe a mensagem da RN-18; o telefone fica o da equipe, e o histórico só ganha a entrada dela. Backend `ca15_…`. **Veja o D-2** para o caso em que os dois salvam no mesmo instante. |
| CA-16 | passou | e2e QA "013b CA-16 e CA-19": ficha de Leandro desativado sem "Editar", "Mostrar" revela `016.730.225-61`; `PUT` responde 409 "Cadastro desativado não pode ser editado. Reative antes.". |
| CA-17 | passou | e2e QA "013b CA-17": modal com título e texto da RN-19; aviso da desativação; chip "–Desativado"; quadro "Desativado em 08/10/2026 — saiu da empresa. Não entra na escala; a ficha e o histórico continuam aqui."; histórico "Desativou o cadastro (saiu da empresa)"; motivo gravado "Saiu da empresa"; Leandro some da lista sem filtro. |
| CA-18 | passou | e2e QA "013b CA-18": "Desativar" desabilitado; só "Saiu da empresa", "Mudou de função", "Cadastro por engano" e "Outros"; nenhum campo de texto ao escolher "Outros". API: sem corpo e "   " dão 422 "Informe o motivo."; "Aposentou" dá 422 com a mensagem da RN-20; Hélio continua ativo e o histórico não muda. Backend `ca18_…` cobre "outros". |
| CA-19 | passou | e2e QA "013b CA-16 e CA-19": 409 "Este cadastro já está desativado.", nada muda. |
| CA-20 | passou | e2e QA "013b CA-20": "Reativar" pelo "⋯" da lista; aviso; chip "●Ativo"; "Editar" volta; "Reativou o cadastro"; Leandro volta à lista sem filtro; segunda chamada 409 "Este cadastro já está ativo.". |
| CA-21 | passou | e2e QA "013b CA-21 e CA-23": o "Mostrar" do diretor grava a leitura (conferida no banco), mas a seção e `GET …/historico` não a trazem, para diretor, administrativa, tráfego e admin. |
| CA-22 | passou | e2e QA "013b CA-22": Lívia com a criação e 11 alterações: 10 entradas, a mais nova no topo, "Ver mais antigas" traz as 2 restantes, a última é "Fez o cadastro" e o botão some. |
| CA-23 | passou | e2e QA "013b CA-21 e CA-23": Rogério Campos, mesmo com várias leituras, mostra "Nenhuma alteração registrada desde o cadastro.". |
| CA-24 | passou | e2e QA "013b CA-24": com a rota do histórico em 500, os dados aparecem e a seção mostra "Não foi possível carregar o histórico." com "Tentar de novo", que carrega quando a rota volta. |
| CA-25 | passou | e2e QA "013b CA-25": diretor e tráfego recebem 10 de 12, em ordem decrescente, `temMais` e a página 1 com alteração e criação; manutenção e cliente recebem 403 `problem+json`; id de motorista da EVS recebe 404. |
| CA-26 | passou | e2e QA "013b CA-26": diretor, administrativa e tráfego sem "Novo motorista", "Editar" e "⋯" da ficha; "⋯" da lista só com "Ver ficha"; histórico visível; cadastro, edição, desativação e reativação pela API com 403 `problem+json`; Hélio e a contagem iguais. |
| CA-27 | passou | e2e QA "013b CA-10 e CA-27/28": a equipe Movia na EVS recebe 404 em editar, desativar, reativar e histórico de Hélio (IML), sem citar o nome; Hélio e o histórico dele iguais. Backend `ca27_ca28_…`. |
| CA-28 | passou | Mesmo teste: o histórico do motorista da EVS tem 1 entrada, todas com `empresa_id` da EVS; a lista da EVS só tem ele. |

**Itens gerais do QA**
- **Isolamento entre empresas:** passou (CA-10, CA-27, CA-28 e o isolamento da 013a). Mensagens de duplicidade só citam motoristas da própria empresa. Não há exportação.
- **Permissões:** passou (CA-2, CA-3, CA-25, CA-26). A tela esconde o que o perfil não pode fazer, e a API recusa com 403 pt-BR.
- **Estados:** vazio com e sem botão, carregando, erro do histórico isolado, salvando e sem conexão conferidos. Ver o D-3 para o "Editar" pela lista sem rede.
- **Auditoria:** criação, alteração (só os campos que mudaram, antes → depois), desativação com motivo e reativação aparecem com autor e data; CPF e CNH sempre "valor alterado", sem valor no banco. Admissão apagada aparece como "Admissão: 01/01/1900 → —" (sonda).
- **pt-BR:** datas, telefone, textos e mensagens em pt-BR. Erros de corpo inválido também ("Dados inválidos.").
- **Responsivo:** 1440 px sem rolagem lateral na lista, ficha, painel e modal. Em 390 px o painel e o modal cabem; a lista e a ficha estouram na horizontal, mas a versão de celular está fora do escopo.
- **Regressão:** backend 120/120, frontend 139/139, ponta a ponta do repositório 19/19.

## Defeitos

### D-1 (média): depois de trocar o CPF (ou a CNH) no "Editar", a ficha continua mostrando o número antigo revelado

- **Onde:** `frontend/src/app/motoristas/ficha-do-motorista.ts`. `carregar()` recarrega `motorista` depois de editar, mas não zera `revelados`; o texto do campo usa `r.cpf.valor` sempre que ele existe.
- **Regras afetadas:** RN-13 e RN-7 (o "Mostrar" continua igual depois da edição) e a 013a RN-8 (o valor revelado é o do motorista); o CA-12 espera a ficha com o CPF novo.
- **Passos:**
  1. Entrar como `marcela.bastos@exemplo.com.br` e abrir a ficha de Lívia Moreira (CPF `123.456.789-09`).
  2. Clicar em "Mostrar CPF": aparece `123.456.789-09` e "Ocultar".
  3. "Editar" › "Trocar" no CPF › digitar outro CPF válido (ex.: `321.654.987-91`) › "Salvar alterações".
- **Esperado:** depois de salvar, o CPF volta à máscara do número novo (`***.654.987-**`), ou mostra o número novo.
- **Obtido:** aviso "(1 mudança)." e histórico "CPF: valor alterado", mas a grade continua com `123.456.789-09` e o botão "Ocultar". Print da sonda: o histórico diz que o CPF mudou, e a tela mostra o antigo como se fosse o atual.
- **Efeito:** quem acabou de corrigir o CPF vê o número errado como atual e pode copiá-lo para um documento. Não há vazamento para outra pessoa, mas o dado mostrado é falso. O mesmo vale para a CNH.
- **Sugestão (decisão do dev):** em `carregar()` (ou depois de `editar()`), voltar `revelados` para `OCULTO`. Acrescentar um teste de componente: revelar, editar com troca, conferir a máscara nova.

### D-2 (baixa): duas edições no mesmo instante dão erro 500, e não a mensagem da RN-18

- **Onde:** `ServicoDeMotoristas.editar`. A versão é conferida em memória; quando a outra transação grava entre a leitura e o `UPDATE … where versao = ?`, o Hibernate lança `ObjectOptimisticLockingFailureException`, que nenhum handler converte.
- **Como reproduzir (teste de backend da sonda):** numa transação do dono, `update movia.motorista set telefone = '31911112222', versao = versao + 1 where id = <Hélio>` sem confirmar; chamar `PUT /api/motoristas/<Hélio>` com a versão 0; confirmar a transação do dono.
- **Esperado:** 409 "Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual." (RN-18).
- **Obtido:** `ServletException: Request processing failed: ObjectOptimisticLockingFailureException: Unexpected row count (expected row count 1 but was 0)`, que o servidor devolve como 500; na tela aparece "Não foi possível salvar agora. Verifique sua conexão…".
- **Efeito:** nada é sobrescrito (o bloqueio otimista funciona), só a mensagem é errada. A janela é estreita. O cadastro de ônibus (006) tem o mesmo padrão.
- **Sugestão:** converter `ObjectOptimisticLockingFailureException` em `ProblemaDosMotoristas.conflito(…)` com a mensagem da RN-18.

### D-3 (baixa): "Editar" pela lista não dá retorno quando a ficha não carrega

- **Onde:** `AcoesDoMotorista.editar`: `await firstValueFrom(this.servico.buscar(…))` sem tratamento de erro.
- **Passos:** na lista, com `GET /api/motoristas/<id>` fora do ar (rede caída ou 500), "⋯" › "Editar".
- **Esperado:** um aviso de que não foi possível abrir o cadastro (como o "Reativar", que mostra "Não foi possível reativar…").
- **Obtido:** nada acontece: nenhum painel, nenhum aviso; só um erro não tratado no console.

## Observações (não reprovam)

- **O-1:** a RN-8 ainda fala em "(admin do sistema)" depois do nome do autor, mas a 007 (RN-13, resposta da Isabela à P-2) decidiu mostrar só o nome. A implementação segue a 007, o que está certo; vale ajustar o texto da RN-8 e do parágrafo de "Critérios de aceite".
- **O-2:** a admissão aceita datas muito antigas (ex.: 01/01/1900). A RN-14 não fixa limite inferior; fica para o analista decidir se precisa.
- **O-3:** os campos do painel ficam dentro do `<label>` junto com a mensagem de erro, então o nome acessível do campo passa a incluir o erro (ex.: "Admissão A admissão não pode ser depois de hoje"). Os leitores de tela já anunciam o erro pelo `role="alert"`; não é defeito, mas o ideal é ligar o erro por `aria-describedby`.
- **O-4:** a máscara do telefone joga o cursor para o fim ao editar no meio do número (débito já registrado pelo dev).

## Para voltar ao QA

- Corrigir o D-1 e cobri-lo com teste.
- D-2 e D-3 podem ser corrigidos junto ou registrados como débito.

## Testes do QA acrescentados

- `frontend/e2e-qa/motoristas-013b-qa.spec.ts` (24 testes; 26 na 2ª rodada, com "QA D-1" e "QA D-3").
- `backend/src/test/java/br/com/movia/motoristas/internal/QaCorridasDoCadastroTest.java` (corrida do cadastro até o índice único, sem CPF nem CNH no log).

## 2ª rodada (08/10/2026)

Branch verificada: `ajuste/013b-correcoes-do-qa` (commits `4ea3d18`, `28a543a`, `3dd084a` e `f9bf1ed`, sobre `qa/013-motoristas`).

**Suítes do zero:**
- backend `clean verify`: 122 testes, nenhuma falha. Inclui `QaCorridasDoCadastroTest.qa_d2_edicaoNoMesmoInstanteRecebe409`;
- frontend: lint limpo, 141 testes em 17 arquivos e build sem aviso.

**Ponta a ponta:**
- banco novo, uma spec por vez: `motoristas-013a-qa` com 18 de 18 e `motoristas-013b-qa` com 26 de 26 (os 24 da 1ª rodada mais "QA D-1" e "QA D-3");
- em seguida, outro banco novo com as specs do repositório: `entrar` 6, `motoristas` 8, `onibus-006` 3 e `onibus` 2, total 19 de 19.

| Defeito da 1ª rodada | Resultado | Evidência |
|---|---|---|
| D-1 (média): CPF antigo revelado depois de trocar o CPF no Editar | **corrigido** | `carregar()` volta `revelados` à máscara sempre que a ficha recarrega (`4ea3d18`). Na tela, com os passos do relatório: depois de "Mostrar CPF" e da troca, a ficha mostra a máscara do CPF novo com "Mostrar", e o número antigo não aparece mais (e2e QA "013b QA D-1"). Teste de componente "QA 013b D-1". |
| D-2 (baixa): edição no mesmo instante dava 500 | **corrigido** | `editar` converte `OptimisticLockingFailureException` no 409 da RN-18 (`28a543a`). O teste novo segura a linha numa transação do dono, como a sonda da 1ª rodada, e confere o 409, a mensagem, que o nome da outra pessoa ficou gravado e que o log não tem CPF nem CNH. Com o `ServicoDeMotoristas` da 1ª rodada, o mesmo teste falha com `ObjectOptimisticLockingFailureException`, conferido nesta rodada. |
| D-3 (baixa): "Editar" pela lista sem retorno com a ficha fora do ar | **corrigido** | `AcoesDoMotorista.editar` mostra "Não foi possível carregar o motorista. Verifique sua conexão e tente de novo." e não abre o painel (`3dd084a`). Na tela, com o `GET` da ficha derrubado: aparece o aviso e nenhum diálogo (e2e QA "013b QA D-3"). Teste de componente "QA 013b D-3". |

**Regressão nos pontos tocados:**
- CA-12, CA-13 e CA-15 continuam passando: edição com troca de CPF, máscaras no editar sem leitura e edição simultânea pela tela;
- o CA-15, sequencial, continua com o 409 da conferência de versão;
- o caminho novo só entra quando a gravação perde a corrida.

**Observação:** o cadastro de ônibus (006) tem o mesmo padrão do D-2. Ficou como débito nas notas do dev, fora desta demanda.

**Veredito da 2ª rodada: aprovada.** D-1, D-2 e D-3 foram corrigidos sem regressão. As observações O-1 a O-4 da 1ª rodada continuam como estão e não são defeitos.
