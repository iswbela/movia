---
id: 003
titulo: Registrar quem fez o quê, quando e por quê, com histórico imutável por empresa
status: em_revisao
prioridade: MVP
depende_de: [001, 002]
telas: []
perfis: [diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-07
---

# 003 — Registrar quem fez o quê, quando e por quê, com histórico imutável por empresa

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
"Nada se apaga em silêncio" é regra do produto (docs/regras.md, ADR-010). Viagem, OS, pendência, contrato, veículo e medição registram quem, quando, antes → depois e **motivo** (HANDOFF §6, regra 13; PROMPT-DEV §7.1). Na fase de descoberta, o protótipo mostrou uma seção "Histórico" nessas entidades (PROMPT-DESIGN §12). Hoje o diretor não tem rastro de quem mudou o quê: depende da memória e do WhatsApp.

Esta demanda entrega o **mecanismo** de auditoria, pronto para o cadastro de ônibus (004) e as demandas seguintes usarem. Os primeiros eventos reais registrados são os de acesso da 002 (entrar, escolher empresa, sair).

## Objetivo
Toda alteração em entidade auditável e todo acesso à empresa ficam registrados, de forma imutável e isolada por empresa, com quem, quando, o que mudou (antes → depois) e o motivo, quando ele for exigido.

## Histórias
- Como diretor, quero saber quem mudou um dado, quando, de quanto para quanto e por quê, para confiar no sistema e cobrar quando algo der errado.
- Como diretor, quero saber quem entrou no sistema da minha empresa e quando, inclusive a equipe Movia.
- Como desenvolvedora, quero um jeito único de tornar uma entidade auditável e de exigir motivo numa operação, para não reimplementar histórico em cada módulo.

## Regras de negócio
- **RN-1** O dev propõe, **antes de implementar**, entre Hibernate Envers com revisão customizada (usuário + motivo) e uma tabela própria, e registra a escolha numa ADR. A proposta precisa atender a todas as regras abaixo. _(fonte: PROMPT-DEV §7.1)_
- **RN-2** Cada registro de histórico tem:
  - empresa;
  - quem (id e nome do usuário, ou "Sistema" com o nome do job);
  - quando (`timestamptz`);
  - entidade e id do registro;
  - operação (criação, alteração, desativação/cancelamento, exclusão);
  - para cada campo alterado: campo, valor anterior e valor novo;
  - motivo, quando informado.

  _(fonte: HANDOFF §5 "Historico/Auditoria"; HANDOFF §6, regra 13)_
- **RN-3** **Motivo obrigatório:** o mecanismo permite marcar uma operação como "exige motivo". Sem motivo (vazio ou só espaços), a operação é recusada com 422 em `ProblemDetail` e a mensagem "Informe o motivo.", e nada é alterado. Quais operações exigem motivo é definido em cada demanda (ex.: desativar ônibus, cancelar viagem). _(fonte: docs/regras.md "Nada se apaga em silêncio"; ADR-010; texto da mensagem: [HIPÓTESE])_
- **RN-4** **Imutável:** o papel de banco da aplicação só consegue **inserir** e **ler** histórico; não consegue alterar nem excluir. _(fonte: docs/regras.md "Nada se apaga em silêncio"; imposição por permissão de banco: decisão desta demanda)_
- **RN-5** **Atômico:** o histórico é gravado na **mesma transação** da alteração. Se a alteração for desfeita, o histórico também; se a gravação do histórico falhar, a alteração é desfeita. _(fonte: consequência de RN-2 e RN-4; [HIPÓTESE] para a forma)_
- **RN-6** **Isolado por empresa:** as tabelas de histórico têm `empresa_id` e RLS, conforme a RN-3 da 001. _(fonte: PROMPT-DEV §6)_
- **RN-7** **Quem:** vem sempre da sessão autenticada (002), nunca de um campo enviado pelo cliente. Em jobs, o registro diz "Sistema" e o nome do job. _(fonte: PROMPT-DEV §6)_
- **RN-8** **Campos sensíveis:** um campo marcado como sensível (ex.: hash de senha; depois CPF, CNH e exame toxicológico, HANDOFF §6, regra 12) aparece no histórico como "valor alterado", **sem** o valor anterior nem o novo. _(fonte: HANDOFF §6, regra 12, LGPD)_
- **RN-9** **Eventos de acesso**, registrados no histórico da empresa acessada:
  - **entrada** (com a empresa e o perfil);
  - **escolha de empresa**;
  - **saída**;
  - **sessão expirada**, registrada no próximo acesso em que for detectada.

  Tentativas de login com falha **não** vão para o histórico de nenhuma empresa, porque não há empresa definida. Vão para o log da aplicação, sem a senha e com o e-mail mascarado (ex.: `di***@exemplo.com.br`). _(fonte: ADR-012; tratamento das falhas e máscara: [HIPÓTESE])_
- **RN-10** **Uso por outros módulos:** um módulo grava e consulta histórico só pela API pública do módulo `auditoria` (ou por eventos), sem acessar as tabelas internas dele. O `ApplicationModules.verify()` continua passando. _(fonte: PROMPT-DEV §5)_
- **RN-11** **Consulta:** a API pública do módulo devolve o histórico de um registro (entidade + id), do mais recente para o mais antigo, paginado. A rota REST e a seção "Histórico" na tela entram com a primeira entidade que tiver tela (004). _(fonte: PROMPT-DESIGN §12 "Histórico"; corte de escopo)_

## Critérios de aceite
- **CA-1** (decisão) Dado o início da implementação, Quando se abre `docs/decisoes.md`, Então há uma ADR com a escolha entre Envers e tabela própria, mostrando como cada regra RN-2 a RN-9 é atendida e os prós e contras.
- **CA-2** (alteração registrada) Dado uma entidade auditável de teste da empresa A, Quando o usuário Sr. Lessa altera dois campos dela com o motivo "Correção de cadastro", Então o histórico desse registro tem uma entrada com:
  - empresa A;
  - Sr. Lessa como autor;
  - data e hora da alteração;
  - operação "alteração";
  - os dois campos com o valor anterior e o novo;
  - o motivo "Correção de cadastro".
- **CA-3** (criação e campo não alterado) Dado a mesma entidade, Quando ela é criada e, depois, salva sem nenhuma mudança, Então há uma entrada de "criação" com os valores iniciais e nenhuma entrada para o salvamento sem mudança.
- **CA-4** (motivo obrigatório) Dado uma operação marcada como "exige motivo", Quando ela é chamada sem motivo ou com motivo só de espaços, Então a resposta é 422 em `ProblemDetail` com "Informe o motivo.", a entidade continua igual e nenhum histórico é gravado.
- **CA-5** (imutável) Dado registros de histórico existentes, Quando o papel de banco da aplicação tenta alterar ou excluir um deles, inclusive por query nativa, Então o banco recusa a operação.
- **CA-6** (atômico) Dado uma alteração que falha depois de gravar o histórico na mesma transação, Quando a transação é desfeita, Então nem a alteração nem o histórico ficam gravados. E Dado que a gravação do histórico falha, Então a alteração também é desfeita.
- **CA-7** (isolamento) Dado histórico das empresas A e B, Quando a aplicação, no contexto de B, consulta o histórico pela API do módulo e por query nativa sem filtro, Então só vê registros de B. As tabelas de histórico passam no teste de catálogo da 001 (CA-5) e entram no teste A/B.
- **CA-8** (quem vem da sessão) Dado um usuário autenticado em A, Quando ele faz uma alteração enviando, no corpo da requisição, outro usuário como autor, Então o histórico registra o usuário da sessão.
- **CA-9** (job) Dado o executor de jobs da 001, Quando uma tarefa de teste altera uma entidade auditável na empresa A, Então o histórico registra "Sistema" com o nome da tarefa e fica só na empresa A.
- **CA-10** (campo sensível) Dado um campo marcado como sensível, Quando ele é alterado, Então o histórico mostra o campo como "valor alterado", sem o valor anterior nem o novo, e esses valores também não aparecem no log da aplicação.
- **CA-11** (acesso: entrada direta) Dado o Sr. Lessa, Quando ele entra (002, CA-12), Então o histórico da Irmãos Lessa ganha uma entrada "entrada" com Sr. Lessa, data e hora e o perfil Diretor. Quando ele sai, Então ganha uma entrada "saída".
- **CA-12** (acesso: equipe Movia) Dado `equipe.movia@exemplo.com.br`, Quando entra e escolhe a Expresso Vale Sereno, Então a entrada fica no histórico **da Expresso Vale Sereno**, e não no da Irmãos Lessa nem no de outra empresa.
- **CA-13** (falha de login) Dado uma tentativa com senha errada para `diretor.lessa@exemplo.com.br`, Quando ela acontece, Então nenhuma empresa ganha registro de histórico, e o log da aplicação tem a tentativa com o e-mail mascarado e sem a senha.
- **CA-14** (consulta) Dado um registro com cinco alterações, Quando se consulta o histórico dele com páginas de 2, Então vêm 3 páginas, da mais recente para a mais antiga.
- **CA-15** (fronteiras) Dado o módulo `auditoria` e um módulo que o usa, Quando o `ApplicationModules.verify()` roda no CI, Então passa, e nenhum outro módulo referencia as classes internas da auditoria.

**Não se aplica nesta demanda:** estados de tela e formatos pt-BR, porque não há tela (a seção "Histórico" entra na 004). As permissões de quem pode ver o histórico também ficam para a demanda de cada entidade.

## Dados de teste
- **Sr. Lessa** (`usr_dir`, `diretor.lessa@exemplo.com.br`, seed da 002): autor no CA-2 e eventos de acesso no CA-11 e no CA-13.
- **Equipe Movia** (`equipe.movia@exemplo.com.br`, seed da 002) e a empresa **EVS · Expresso Vale Sereno**: CA-12.
- **Empresas A e B**, criadas no teste: CA-7 e CA-9.
- **Entidade auditável de teste:** criada só no ambiente de teste, com um campo comum, um campo numérico e um campo marcado como sensível. Motivo: ainda não existe entidade de negócio editável; a primeira é o ônibus (004).

## Fora do escopo
- Tela ou seção "Histórico" e rota REST de consulta (entram na 004, com a primeira entidade que tem tela).
- Tela de "Acessos" ou relatório de quem entrou na empresa.
- Registro de **leitura** de dado sensível ("mostrar CPF", HANDOFF §6, regra 12): entra com a demanda de Motoristas.
- Retenção, expurgo e exportação do histórico.
- Tornar auditáveis as entidades de negócio (cada demanda liga a auditoria nas suas).
- Desfazer uma alteração a partir do histórico.

## Perguntas em aberto
- [ ] (bloqueante? não) Por quanto tempo o histórico e os registros de acesso devem ser guardados? Até decidir, nada é apagado. — quem responde: Isabela
- [ ] (bloqueante? não) O diretor da empresa deve ver os acessos da equipe Movia à empresa dele (transparência de suporte)? Isso define uma tela futura, não esta demanda. — quem responde: Isabela

## Notas do analista
- **Tamanho estimado:** M (2 dias). Se apertar, o corte é o CA-14 (paginação): a consulta pode devolver a lista inteira e a paginação entra na 004.
- **Ordem:** depende da 002, porque o "quem" vem da sessão e os eventos de acesso são da 002. Se a 002 atrasar, os CA-1 a CA-10 e CA-14 a CA-15 podem ser feitos com um usuário simulado no teste, e os CA-11 a CA-13 entram quando a 002 for concluída.
- **Ligação:** a 004 (cadastro de ônibus) é a primeira a usar o mecanismo, com motivo obrigatório para desativar (ADR-010) e a seção "Histórico" na ficha.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Decisão (CA-1):** tabela própria, não Envers (ADR-019).
- **Módulo novo `auditoria`:**
  - API pública: `@Auditavel`, `@Sensivel`, `Auditoria` (`exigirMotivo` e `comMotivo`), `Operacao`, `HistoricoDeRegistros` (consulta paginada) e `MotivoObrigatorioException`;
  - interno: ouvinte do Hibernate (inserção, alteração e exclusão), gravador JDBC, ouvinte dos eventos de acesso, consulta e erro 422.
- **Migração `V4__historico`:** tabela `historico` com `empresa_id`, RLS forçado, `sequencia` para ordem estável e alterações em `jsonb`. O papel da aplicação perde `UPDATE`, `DELETE` e `TRUNCATE` nela.
- **Mudanças no módulo `empresas`:**
  - eventos `AcessoNaEmpresa` (entrada, escolha de empresa, saída, sessão expirada);
  - nome da tarefa no `ExecutorPorEmpresa`;
  - log da falha de login com o e-mail mascarado;
  - `LimpezaDeSessoes` no lugar da limpeza padrão do Spring Session.
- **Dependência entre módulos:** `auditoria` depende de `empresas` (sessão, contexto, eventos). `empresas` não depende de `auditoria`, então não há ciclo.

## Notas do dev
Branch: `demanda/003-auditoria`.

**CA → teste**

| CA | Teste |
|---|---|
| CA-1 | ADR-019 em `docs/decisoes.md` |
| CA-2 | `HistoricoTest.ca2_*` |
| CA-3 | `HistoricoTest.ca3_*` |
| CA-4 | `HistoricoTest.ca4_*` (sem motivo, vazio e só espaços, pela API) |
| CA-5 | `HistoricoTest.ca5_*` (update e delete nativos recusados) |
| CA-6 | `HistoricoTest.ca6_*` (falha depois do histórico; falha no histórico) |
| CA-7 | `HistoricoTest.ca7_*` + `CatalogoRlsTest` (historico e amostra_auditavel no catálogo) |
| CA-8 | `HistoricoTest.ca8_*` (campo `autor` no corpo ignorado) |
| CA-9 | `HistoricoTest.ca9_*` |
| CA-10 | `HistoricoTest.ca10_*` (nem no histórico nem no log) |
| CA-11, CA-12, CA-13 | `AcessosNoHistoricoTest` |
| CA-14 | `HistoricoTest.ca14_*` (6 entradas, páginas de 2, da mais recente para a mais antiga) |
| CA-15 | `ModulosTest` (o módulo `auditoria` entrou na verificação) |
| Sessão expirada (RN-9) | `AcessosNoHistoricoTest.sessaoExpirada*` |

Também verifiquei no ambiente local, depois dos testes de ponta a ponta: o histórico da IML ficou com entrada e saída do Sr. Lessa (perfil diretor), e o da EVS com escolha de empresa e saída da Equipe Movia (perfil administrador).

**Como usar numa entidade (a partir da 004)**
1. Anotar a entidade com `@Auditavel("onibus")` e os campos sensíveis com `@Sensivel`.
2. Numa operação que exige motivo: `String motivo = Auditoria.exigirMotivo(pedido.motivo());`, antes de qualquer alteração.
3. Fazer a alteração dentro de `auditoria.comMotivo(motivo, Operacao.DESATIVACAO, () -> ...)`, com a transação já aberta.
4. Ler o histórico com `historicoDeRegistros.consultar("onibus", id, pagina, tamanho)`, numa transação com a empresa no contexto.

**Decisões**
- **Sessão expirada:** é registrada pela limpeza de sessões (a cada minuto), e não "no próximo acesso", como diz a RN-9. O resultado é mais completo, porque registra até quem nunca mais volta. Para isso, a coluna `principal_name` da sessão passou a guardar `usuario:empresa`.
- **Acessos:** a entidade é `acesso` e o registro é o id do usuário. O perfil fica em `detalhe`.
- **Autor sem sessão nem job** (ex.: seed): aparece como "Sistema", sem tarefa.
- **Valores:** gravados como texto. Números sem zeros à direita (`150.50` vira `150.5`).

**Débitos e avisos**
- Alterações feitas fora da JPA (SQL direto, `update` em lote por JPQL) não passam pelo ouvinte e não são auditadas. Toda alteração de entidade auditável deve passar por entidade gerenciada (ADR-019).
- O motivo precisa envolver a alteração com a transação já aberta: `comMotivo` força o envio ao banco antes de sair.
- Retenção do histórico e transparência dos acessos da equipe Movia continuam como perguntas em aberto.

<!-- ===== Seções do QA ===== -->

## Resultado do QA
Veredito e link para `docs/qa/003-auditoria.md`.
