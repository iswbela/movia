# QA da demanda 013a: lista e ficha de motoristas, com CPF e CNH mascarados e "Mostrar" registrado

- **Demanda:** `docs/demandas/013a-motoristas-lista-ficha-e-dados-sensiveis.md`
- **Código verificado:** `main` no commit `cd677c1` (PR #9 da 013a e PR #11 da 013b, já mergeados sem QA a pedido da Isabela). Branch do QA: `qa/013-motoristas`.
- **Data:** 08/10/2026
- **Veredito:** **aprovada com ressalvas** (nenhum defeito bloqueante, alto ou médio; 2 baixos, listados abaixo)

## Como foi verificado

1. **Leitura do código e dos testes** contra as RN-1 a RN-29 e os CA-1 a CA-24, com as decisões de 08/10/2026 (leituras fora da ficha, "Mostrar" para todos que veem motoristas). Diff `4d14001..cd677c1`: migrações V9 e V10, módulo `motoristas`, `LeiturasSensiveis` e `RegistroDeLeituras` na auditoria, seed e script, telas em `frontend/src/app/motoristas/` e testes.
2. **Suítes do zero, nesta máquina:**
   - backend `./mvnw -B -q clean verify`: 120 testes, nenhuma falha (`MotoristasApiTest` 15, `CadastroDeMotoristasTest` 16, `SeedLocalTest` 3, `CatalogoRlsTest` 3, `IsolamentoEntreEmpresasTest` 6, `ModulosTest` 1);
   - frontend: `npm run lint` sem erro, `npm test` com 139 testes em 17 arquivos e `npm run build` sem aviso.
3. **Ponta a ponta do QA** (`frontend/e2e-qa/motoristas-013a-qa.spec.ts`, 18 testes, todos passando na 1ª rodada; na rodada final, num banco novo junto com a 013b, 17 de 18, e o CA-11 passou ao rodar de novo depois de corrigir uma corrida no helper do menu do próprio teste), com banco local novo (`docker compose -p movia-motoristas down -v`), backend na 8091 e frontend na 4201. Os testes conferem o banco direto (como superusuário, só para leitura) para ver o que a tela não mostra: leituras gravadas, autor, campo e ausência do valor.
4. **Regressão:** a suíte `frontend/e2e/` do repositório rodou inteira num banco novo: 19 de 19.
5. **Sondas manuais** (Playwright descartável, fora do repositório): id malformado, estado da lista entre usuários, responsivo em 390 e 1440 px.
6. **Seed:** `scripts/gerar_seed_motoristas.py` rodado de novo: arquivo idêntico (MD5 `32bffedc…`). Os 31 motoristas do banco conferidos contra `docs/design/dados-ficticios.json` por script: nomes, telefones, categorias, admissões, máscaras de CPF e 4 últimos dígitos da CNH iguais aos da massa, CPF com verificador válido, nenhum CPF ou CNH repetido.

Os testes do QA ficam em `frontend/e2e-qa/`, e não em `frontend/e2e/`, porque cadastram, editam e desativam motoristas e consultam o banco pelo contêiner local. No `e2e/` eles quebrariam as contagens dos testes do dev e o CI, que não tem o contêiner. Como rodar: cabeçalho de `frontend/e2e-qa/playwright.qa.config.ts`.

## Critérios de aceite

| CA | Resultado | Evidência |
|---|---|---|
| CA-1 | passou | e2e QA "013a CA-1": caminho e título, sem "dados de exemplo", grupo Cadastros com `aria-expanded="true"`, Motoristas com `aria-current="page"`, "Clientes e linhas" com `aria-disabled="true"`. |
| CA-2 | passou | e2e QA "013a CA-2": manutenção vê Ônibus e Clientes e linhas, sem Motoristas; lista e ficha por link direto mostram "Acesso não autorizado". Pela API, lista, ficha, "mostrar" CPF e "mostrar" CNH dão 403 `application/problem+json` em pt-BR para manutenção, cliente e um usuário de perfil motorista criado no teste. Nenhuma leitura foi gravada. |
| CA-3 | passou, com ressalva | Prints em 1440 px da lista, da ficha e do painel: mesmas peças e estilos da lista e da ficha do ônibus (`styleUrls` dos SCSS da frota), Poppins, só as colunas da RN-16 (mais Situação, da 013b). **Ressalva:** não houve comparação lado a lado com o editor de design nesta sessão; a referência usada foi a tela do ônibus já aprovada. |
| CA-4 | passou | e2e QA "013a CA-4": 31 / 23 com CNH D / 8 com CNH E, "31 motoristas" ao lado do título, os 12 nomes da página 1 na ordem, "Mostrando 1–12 de 31" e "Página 1 de 3". |
| CA-5 | passou | e2e QA "013a CA-5": linha de Rogério Campos com "(31) 90000-1009", "D" e "24/09/2012". A resposta de `GET /api/motoristas` não tem `009.339.907-31`, `00933990731`, `00000094535` nem máscaras, e nenhuma chave com CPF ou número da CNH. |
| CA-6 | passou | e2e QA "013a CA-6": "jose", "FERNAND" (2 / 2 D / 0 E), "1009", "(31) 90000-1009" e "xyz" com "Limpar filtros", que apaga a busca e volta aos 31. |
| CA-7 | passou | e2e QA "013a CA-7": chip CNH com D 23 e E 8; E dá os 8 nomes na ordem, "8 motoristas de 31", selo "1" e "CNH: E×". Contador "23 com CNH D" aplica o filtro com contorno (`aria-pressed`); clicar de novo, ou em "motoristas", tira. |
| CA-8 | passou | e2e QA "013a CA-8": Márcio Costa 16º e Marcos Nogueira 17º; Admissão crescente começa por Ricardo Vieira, Thiago Santos, Gustavo Araújo e Rafael Freitas; decrescente começa por Caio Barros, com ↓ e `aria-sort="descending"`; CNH decrescente traz os 8 de E em ordem de nome e depois Ademir Pereira. |
| CA-9 | passou | e2e QA "013a CA-9": página 3 com os 7 nomes, "Mostrando 25–31 de 31", "Próxima ›" desabilitado; aplicar filtro volta à página 1. |
| CA-10 | passou | e2e QA "013a CA-10": CNH D, Admissão crescente, página 2 começa por Hélio Correia (20/11/2020); clique e Enter abrem a ficha; "Voltar" devolve filtro, ordem e página; o "⋯" do diretor tem só "Ver ficha". |
| CA-11 | passou | e2e QA "013a CA-11": Expresso Vale Sereno com o cartão e o ícone de pessoa, "Nenhum motorista cadastrado ainda.", sem contadores, busca, filtros, "Vamos montar esta parte juntos" nem "Ver cadastro de ônibus". O botão "Novo motorista" para o admin é da 013b (RN-4) e foi conferido lá. |
| CA-12 | passou | Teste de componente `lista-de-motoristas.spec` CA-12 (esqueleto, erro e "Tentar de novo"), na suíte do frontend. |
| CA-13 | passou | e2e QA "013a CA-13": caminho, "Motorista", nome, "CNH categoria D · admissão em 24/09/2012", texto da RN-23 no quadro, grade na ordem da RN-24 com as máscaras; nenhum "Pode dirigir", "Não pode ser escalado", "toxicológico vencido" nem validade; Rafael Freitas sem "férias". A resposta da ficha tem exatamente as chaves `id, nome, cpfMascarado, telefone, cnhNumeroMascarado, cnhCategoria, admissao, ativo, desativadoEm, motivoDesativacao, versao`, sem campo de estado. |
| CA-14 | passou | e2e QA "013a CA-14": ficha aberta em aba nova pelo endereço; id inexistente mostra "Motorista não encontrado." com "Voltar para motoristas", e a API responde 404 com o mesmo título. Veja o D-1 para id malformado. |
| CA-15 | passou | Teste de componente `ficha-do-motorista.spec` CA-15. |
| CA-16 | passou | e2e QA "013a CA-16 e CA-20": `009.339.907-31` e "Ocultar"; uma linha nova em `movia.historico` com `operacao = 'leitura'`, autor "Sr. Lessa", data de hoje e `alteracoes = [{"campo":"cpf","antes":null,"depois":null,"sensivel":true}]`, sem motivo; "Ocultar" não grava; o segundo "Mostrar" grava a segunda. A hora é a do relógio do servidor, não 10:20 (débito registrado pelo dev). |
| CA-17 | passou | e2e QA "013a CA-17": `00000094535`, leitura com autora "Patrícia Moura" e campo `cnhNumero` sensível, sem valor. |
| CA-18 | passou | e2e QA "013a CA-18": tráfego vê a ficha, "Mostrar" revela o CPF e a leitura fica com "Júlio Ramos". O 403 dos demais perfis está no CA-2. |
| CA-19 | passou | Backend `MotoristasApiTest.ca19_…` (o papel da aplicação perde o `INSERT` no histórico: erro, valor não sai, nada gravado). Tela: e2e QA "013a CA-19 (tela)" com o "mostrar" respondendo 500: campo continua mascarado e aparece "Não foi possível mostrar agora. Tente de novo.". |
| CA-20 | passou | `Cache-Control: no-store` na resposta do "mostrar" (e2e QA). Nenhuma linha do histórico contém os valores (e2e QA "013a CA-20"). O log do backend da rodada (`grep`) não tem `00933990731`, `009.339.907-31` nem `00000094535`. |
| CA-21 | passou | `MotoristasApiTest.ca21_…`. Pela tela: e2e QA "013a isolamento" (abaixo). |
| CA-22 | passou | `CatalogoRlsTest` (tabela `motorista` na lista) e `MotoristasApiTest.ca22_…`. Na V9: `ENABLE` e `FORCE ROW LEVEL SECURITY`, política por `empresa_atual()` e índices únicos `(empresa_id, cpf)` e `(empresa_id, cnh_numero)`. |
| CA-23 | passou | `SeedLocalTest` e a conferência por script descrita em "Como foi verificado", item 6. |
| CA-24 | passou | ADR-020 em `docs/decisoes.md`: o que é gravado, falha fechada e como a 011 usa. |

**Itens gerais do QA**
- **Isolamento entre empresas:** passou. Com a equipe Movia na Expresso Vale Sereno, `GET /api/motoristas` devolve `[]`; ficha, "mostrar" CPF e "mostrar" CNH de Rogério Campos (Irmãos Lessa) devolvem 404 sem citar o nome; a ficha pelo link mostra "Motorista não encontrado."; nenhuma leitura é gravada em nenhuma das duas empresas (e2e QA "013a isolamento"). No backend, `ca21_…` cobre repositório e query nativa. Não há exportação nesta demanda.
- **Permissões:** passou (CA-2, CA-16 a CA-18). Também conferido: `POST …/mostrar/cpf` sem o cabeçalho do CSRF recebe 403 "Requisição recusada."; campo desconhecido (`…/mostrar/telefone`) recebe 404 "Campo não encontrado.".
- **Estados:** vazio, carregando, erro e não encontrado conferidos (CA-11, CA-12, CA-14, CA-15). Sem conexão: o erro da lista e o da ficha são os mesmos da falha de rede. App do motorista: não se aplica.
- **Auditoria:** não há alteração nesta demanda; as leituras saem com quem, quando, entidade, registro e campo, sem valor (CA-16 a CA-20).
- **pt-BR:** datas `dd/mm/aaaa`, telefone `(31) 90000-1009`, textos sem termo técnico. Exceção no D-1.
- **Responsivo:** 1440 px sem rolagem lateral. Em 390 px a lista estoura 447 px e a ficha 110 px na horizontal, mas a **versão de celular está fora do escopo** da demanda; fica como observação, não como defeito.
- **Regressão:** backend 120/120, frontend 139/139, ponta a ponta do repositório 19/19.

## Defeitos

### D-1 (baixa): id malformado na ficha mostra "erro de conexão", e a API responde 400 em inglês

- **Passos:** entrar como `diretor.lessa@exemplo.com.br` e abrir `/cadastros/motoristas/abc`. Pela API: `GET /api/motoristas/abc`.
- **Esperado:** "Motorista não encontrado." com "Voltar para motoristas" (RN-25: id que não existe), e erro em `ProblemDetail` pt-BR.
- **Obtido:** a tela mostra "Não foi possível carregar o motorista. Verifique sua conexão e tente de novo." com "Tentar de novo", que nunca resolve. A API responde `400 {"title":"Bad Request","detail":"Failed to convert 'id' with value: 'abc'"}`, em inglês.
- **Causa provável:** o `ErrosDaApi` trata `MethodArgumentNotValidException` e `HttpMessageNotReadableException`, mas não `MethodArgumentTypeMismatchException`; a ficha só trata 404 como "não encontrado". O mesmo vale para a ficha do ônibus (padrão herdado).
- **Efeito:** só links digitados ou cortados; não há vazamento.

### D-2 (baixa): busca, filtros, ordem e página da lista passam para o próximo usuário na mesma aba

- **Passos:** como diretor, abrir Motoristas, buscar "Rogério" e clicar em "23 com CNH D"; sair pelo menu do usuário; na mesma aba, entrar como `julio.ramos@exemplo.com.br` e abrir Motoristas.
- **Esperado:** lista no estado inicial (RN-19 guarda o estado só para o "Voltar" da ficha).
- **Obtido:** a busca "Rogério" e o filtro continuam aplicados para o Júlio. O mesmo acontece ao trocar de empresa (admin do sistema).
- **Causa:** `EstadoDaListaDeMotoristas` é `providedIn: 'root'` e nada o limpa ao sair ou trocar de empresa. A lista de ônibus (`frota/estado-da-lista.ts`) tem o mesmo padrão.
- **Efeito:** confunde (a lista parece incompleta); não mostra dado de outra empresa, porque a lista é recarregada da API.

## Observações (não reprovam)

- **O-1:** a hora das leituras vem do relógio real; os CAs com "10:20" foram conferidos pela data de hoje e pelo formato.
- **O-2:** os registros de leitura usam `Instant.now()` direto (`RegistroDeLeituras`), e não o `Clock` injetável. Já está nos débitos do dev.
- **O-3:** responsivo em 390 px fora do escopo (ver itens gerais).

## Testes do QA acrescentados

- `frontend/e2e-qa/motoristas-013a-qa.spec.ts` (18 testes), com `apoio.ts` e `playwright.qa.config.ts`.
