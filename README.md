# Movia

Plataforma de gestão (SaaS multiempresa) para empresas de **fretamento contínuo**: escala, viagens, frota, manutenção, motoristas, medição mensal e financeiro. Cliente-piloto: Irmãos Lessa.

**Versão:** 1.0.0 (MVP para o cliente-piloto). Telas e ações de cadastros, operação (escala, viagens, ocorrências, alertas, pendências, manutenção, mapa) e financeiro (medições, contas, rentabilidade, relatórios). Andamento por demanda em `docs/demandas/`.

## Por onde começar

> **Comece pelo [`HANDOFF.md`](HANDOFF.md)**: resume tudo o que foi decidido na descoberta e no protótipo.

| Arquivo | Para quê |
|---|---|
| `docs/PROMPT-DEV.md` | Prompt de contexto do agente de desenvolvimento (stack, arquitetura, regras) |
| `docs/design/prototipo/` | Telas do protótipo (editor de design), referência visual |
| `docs/design/PROMPT-DESIGN.md` | Prompt para gerar o protótipo na ferramenta de design |
| `docs/design/prompts-design.md` | Prompts das rodadas de ajuste (Home, Viagens, Cadastros) |
| `docs/design/dados-ficticios-design.json` | Dados reduzidos para anexar junto com o prompt |
| `docs/design/dados-ficticios.json` | Massa completa (mock do front e testes) |
| `docs/contexto.md` | O que sabemos do negócio, hipóteses e perguntas em aberto |
| `docs/decisoes.md` | Decisões tomadas e pendentes |
| `docs/regras.md` | Regras e fluxo de trabalho |
| `docs/suporte.md` | Procedimentos do suporte da plataforma (bloqueio de login: consultar, encerrar, trocar o segredo e casos comuns) |

## Ambiente local

### Subir tudo com um comando

Só precisa de Docker (Docker Desktop no Windows); não precisa de Java nem de Node na máquina.

```bash
cp .env.example .env     # só na primeira vez; troque as senhas se quiser
docker compose up --build
```

O primeiro build baixa as dependências e leva alguns minutos. Quando o log mostrar o frontend no ar, abra `http://localhost:4200` (backend em `http://localhost:8090/actuator/health`). Para parar, `Ctrl+C` (ou `docker compose down`; acrescente `-v` para apagar o banco). Depois de mudar o código, rode `docker compose up --build` de novo.

Para desenvolver com recarga rápida, suba só a infraestrutura e rode backend e frontend na máquina, como descrito abaixo.

### Passo a passo manual

**Pré-requisitos:** Docker (Docker Desktop no Windows), Java 25 e Node 24 (ou 22.22+; a versão está em `frontend/.nvmrc`). Os testes do backend sobem um PostgreSQL real com Testcontainers, então o Docker precisa estar rodando também para os testes.

1. Copie as variáveis de exemplo e, se quiser, troque as senhas:

   ```bash
   cp .env.example .env
   ```

   O backend não sobe sem `MOVIA_LOGIN_SEGREDO` (segredo do resumo dos e-mails no bloqueio de login, com pelo menos 32 caracteres, ADR-023). Quem já tinha um `.env` precisa acrescentar essa linha, copiada do `.env.example`.

2. Suba o banco (PostgreSQL + PostGIS) e o armazenamento de arquivos (MinIO):

   ```bash
   docker compose up -d postgres minio
   ```

   Na primeira vez, o banco leva cerca de um minuto para instalar o PostGIS. O MinIO responde em `http://localhost:9000/minio/health/live` e o console fica em `http://localhost:9001`.

3. Rode o backend no perfil local (aplica as migrações e cria as 7 empresas fictícias):

   ```bash
   cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=local
   ```

   A saúde responde em `http://localhost:8090/actuator/health`. A porta muda com `MOVIA_BACKEND_PORT` no `.env`.

4. Rode o frontend e abra `http://localhost:4200`:

   ```bash
   cd frontend && npm ci && npm start
   ```

   Usuários fictícios do seed, todos com a senha de `MOVIA_SEED_SENHA` no `.env`:
   - `diretor.lessa@exemplo.com.br`: diretor da Irmãos Lessa (entra direto);
   - `equipe.movia@exemplo.com.br`: equipe Movia, escolhe entre as 7 empresas;
   - `patricia.moura@`, `julio.ramos@` e `edson.pires@exemplo.com.br`: administrativo, tráfego e manutenção;
   - `renata.duarte@exemplo.com.br`: cliente, vê "sem permissão".

### Testes

```bash
cd backend && ./mvnw verify                                   # build, testes, isolamento entre empresas e módulos
cd frontend && npm run lint && npm test && npm run build      # lint, testes e build
cd frontend && MOVIA_SEED_SENHA=<senha> npm run e2e           # ponta a ponta (Playwright), com o backend no ar
```

O CI (`.github/workflows/ci.yml`) roda os mesmos comandos em todo PR e push na `main`, e falha se algum teste estiver desligado.

### Como o isolamento entre empresas funciona

- Toda tabela de negócio tem `empresa_id`, RLS habilitado e forçado e uma política por `movia.empresa_atual()`, que lê `app.empresa_id`.
- A aplicação conecta com `movia_app` (sem BYPASSRLS, não é dona de nada). As migrações rodam com `movia_owner`.
- O código define a empresa com `EmpresaContexto.executarComo(id, ...)` **antes** de abrir a transação. O gerenciador de transações repassa ao banco com `set_config('app.empresa_id', id, true)`, que vale só para aquela transação.
- Sem empresa definida, o banco não devolve nem aceita nenhuma linha.
- Jobs usam `ExecutorPorEmpresa`, que roda a tarefa em cada empresa ativa, uma transação por empresa.
- Tabela nova com `empresa_id` sem RLS faz o `CatalogoRlsTest` falhar.

### Histórico (auditoria)

- Entidade com `@Auditavel("nome")` tem criação, alteração (antes → depois) e exclusão gravadas em `movia.historico`, na mesma transação. Campos com `@Sensivel` aparecem só como "valor alterado".
- Operação que exige motivo: `Auditoria.exigirMotivo(...)` (422 "Informe o motivo.") e `auditoria.comMotivo(...)`.
- Entradas, escolhas de empresa, saídas e sessões expiradas ficam no histórico da empresa. A aplicação não consegue alterar nem apagar o histórico.

### Admin do sistema

A marca de admin do sistema dá acesso a todas as empresas ativas (ADR-021). Ela não tem tela nem rota na API: só a equipe Movia a dá ou retira, direto no banco, com o papel dono (`movia_owner`).

```sql
-- Dar a marca
UPDATE movia.usuario SET admin_sistema = true WHERE email = 'pessoa@exemplo.com.br';

-- Retirar a marca (vale a partir da próxima entrada)
UPDATE movia.usuario SET admin_sistema = false WHERE email = 'pessoa@exemplo.com.br';

-- Cortar o acesso na hora: encerra as sessões abertas da pessoa
DELETE FROM movia.spring_session
 WHERE principal_name LIKE (SELECT id::text FROM movia.usuario WHERE email = 'pessoa@exemplo.com.br') || '%';
```

No seed local, `equipe.movia@exemplo.com.br` é admin do sistema.

### Tipos de documento e faixas de aviso

Tipos de documento e faixas de severidade são configuração de cada empresa (ADR-025). Ainda não há tela: a equipe Movia muda direto no banco, com o papel dono (`movia_owner`). Essas mudanças não vão para o histórico. As tabelas têm RLS, então cada comando define a empresa antes, na mesma transação.

```sql
BEGIN;
SELECT set_config('app.empresa_id', '<id da empresa>', true);

-- Catálogo padrão de uma empresa nova (7 tipos e faixas 15/30); não repete o que já existe
SELECT movia.criar_catalogo_de_documentos('<id da empresa>');

-- Mudar as faixas (o banco exige 0 <= crítico < atenção <= 365)
UPDATE movia.faixa_severidade SET critico_dias = 10, atencao_dias = 45;

-- Tipo novo, não obrigatório, para ônibus (dono_tipo: veiculo ou motorista)
INSERT INTO movia.tipo_documento (id, empresa_id, nome, dono_tipo, obrigatorio, abertura_registrada, ordem)
VALUES (gen_random_uuid(), '<id da empresa>', 'Vistoria do cliente', 'veiculo', false, false, 50);

-- Deixar de controlar um tipo (some da aba e não para mais o ônibus; os documentos continuam guardados)
UPDATE movia.tipo_documento SET ativo = false WHERE nome = 'Aferição do cronotacógrafo' AND dono_tipo = 'veiculo';

-- Mudar se o tipo para o ônibus quando vence, ou se abrir o arquivo fica registrado
UPDATE movia.tipo_documento SET obrigatorio = false, abertura_registrada = true WHERE nome = 'Seguro APP/RC';
COMMIT;
```

O id da empresa sai de `SELECT id, nome FROM movia.listar_empresas();`.

## Fluxo de trabalho

Pedido → demanda (`docs/demandas/`) → desenvolvimento na branch `demanda/NNN-slug` → QA (`docs/qa/`) → merge. Detalhes e status em `docs/regras.md`.

## Regenerar dados e prompt

```bash
python3 scripts/montar_prompt_design.py   # gera dados, valida (scripts/validar_dados.py) e monta o prompt
```

Edite `docs/design/prompt-design.base.md` (texto) ou `scripts/gerar_dados_ficticios.py` (dados). Nunca edite o `PROMPT-DESIGN.md` direto.

> Todos os dados do repositório são fictícios. Não versionar dados reais de pessoas, clientes ou contratos.
