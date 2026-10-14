#!/usr/bin/env bash
# Roda localmente as mesmas checagens do CI (.github/workflows/ci.yml), que agora só roda à mão:
#   1. nenhum teste desligado;
#   2. backend: ./mvnw verify (build, testes, isolamento entre empresas e módulos);
#   3. frontend: lint, testes e build;
#   4. ponta a ponta: banco e MinIO descartáveis, backend no perfil local com o seed e Playwright.
#
# O ponta a ponta tenta de novo uma vez o teste que falhar, como o CI.
#
# Uso, na raiz do repositório (Git Bash no Windows ou bash no Linux/macOS):
#   scripts/verificar.sh            # tudo
#   scripts/verificar.sh --sem-e2e  # só 1 a 3
#   scripts/verificar.sh --so-e2e   # só o 4
#   scripts/verificar.sh --so-e2e e2e/escala.spec.ts   # só o 4, com estes arquivos
#
# Portas próprias (padrão abaixo) para rodar ao lado do ambiente do README; troque pelas variáveis
# VERIFICAR_PORTA_BANCO, VERIFICAR_PORTA_MINIO, VERIFICAR_PORTA_BACKEND e VERIFICAR_PORTA_FRONT.
# Precisa de Docker, Java 25 (JAVA_HOME), Node 24 no PATH e o Google Chrome (o Playwright usa o
# Chrome instalado fora do CI). Rode um verificador por vez na máquina.
set -euo pipefail

RAIZ="$(git rev-parse --show-toplevel)"
cd "$RAIZ"

SEM_E2E=0
SO_E2E=0
[ "${1:-}" = "--sem-e2e" ] && SEM_E2E=1
[ "${1:-}" = "--so-e2e" ] && SO_E2E=1
[ "$SO_E2E" = 1 ] && shift

PORTA_BANCO="${VERIFICAR_PORTA_BANCO:-5460}"
PORTA_MINIO="${VERIFICAR_PORTA_MINIO:-9060}"
PORTA_MINIO_CONSOLE="$((PORTA_MINIO + 1))"
PORTA_BACKEND="${VERIFICAR_PORTA_BACKEND:-8160}"
PORTA_FRONT="${VERIFICAR_PORTA_FRONT:-4260}"
PROJETO="movia-verificar"
TEMP="$(mktemp -d)"
# No Git Bash, o Node do Windows não entende /tmp: passe o caminho no formato C:/...
command -v cygpath >/dev/null && TEMP="$(cygpath -m "$TEMP")"

etapa() { printf '\n==> %s\n' "$1"; }

# Mesmos valores fictícios do CI.
export MOVIA_DB_ADMIN_PASSWORD=ci-admin
export MOVIA_DB_OWNER_PASSWORD=ci-owner
export MOVIA_DB_APP_PASSWORD=ci-app
export MOVIA_SEED_SENHA=ci-seed
export MOVIA_LOGIN_SEGREDO=ci-segredo-ficticio-do-login-0000000000
export MOVIA_RESUMO_SEGREDO=ci-segredo-ficticio-do-resumo-000000000
export MINIO_ROOT_USER=movia-ci
export MINIO_ROOT_PASSWORD=ci-minio-senha

if [ "$SO_E2E" = 0 ]; then
etapa "1/4 Nenhum teste desligado"
if grep -rnE '@Disabled|@Ignore\b|Assumptions\.assume|assumeTrue|assumeFalse|@EnabledIf|@DisabledIf' backend/src/test; then
  echo "ERRO: há teste desligado ou condicional no backend."; exit 1
fi
if grep -rnE '\b(xit|xdescribe|it\.skip|describe\.skip|test\.skip)\(' frontend/src; then
  echo "ERRO: há teste desligado no frontend."; exit 1
fi
echo "ok"

etapa "2/4 Backend: ./mvnw verify"
# Os testes conferem a falta dos segredos; no CI eles não estão definidos neste job.
(cd backend && env -u MOVIA_LOGIN_SEGREDO -u MOVIA_RESUMO_SEGREDO ./mvnw -B -q verify)
echo "ok"

etapa "3/4 Frontend: npm ci, lint, testes e build"
(cd frontend && npm ci --no-audit --no-fund >/dev/null && npm run lint && npm test && npm run build >/dev/null)
echo "ok"
fi

if [ "$SEM_E2E" = 1 ]; then
  etapa "Ponta a ponta pulado (--sem-e2e)"
  exit 0
fi

etapa "4/4 Ponta a ponta"
PID_BACKEND=""
limpar() {
  [ -n "$PID_BACKEND" ] && kill "$PID_BACKEND" 2>/dev/null || true
  MOVIA_DB_PORT="$PORTA_BANCO" MINIO_API_PORT="$PORTA_MINIO" MINIO_CONSOLE_PORT="$PORTA_MINIO_CONSOLE" \
    docker compose -p "$PROJETO" down -v >/dev/null 2>&1 || true
  rm -rf "$TEMP"
}
trap limpar EXIT

MOVIA_DB_PORT="$PORTA_BANCO" MINIO_API_PORT="$PORTA_MINIO" MINIO_CONSOLE_PORT="$PORTA_MINIO_CONSOLE" \
  docker compose -p "$PROJETO" up -d --wait postgres minio

(cd backend && ./mvnw -B -q -DskipTests package)
JAR="$(ls backend/target/movia-backend-*.jar | head -1)"
MOVIA_DB_URL="jdbc:postgresql://localhost:${PORTA_BANCO}/movia" \
MOVIA_BACKEND_PORT="$PORTA_BACKEND" \
MOVIA_FRONT_ORIGEM="http://localhost:${PORTA_FRONT}" \
MOVIA_ARQUIVOS_ENDERECO="http://localhost:${PORTA_MINIO}" \
  java -jar "$JAR" --spring.profiles.active=local > "$TEMP/backend.log" 2>&1 &
PID_BACKEND=$!

for _ in $(seq 1 90); do
  curl -sf "http://localhost:${PORTA_BACKEND}/actuator/health" >/dev/null && break
  sleep 2
done
if ! curl -sf "http://localhost:${PORTA_BACKEND}/actuator/health" >/dev/null; then
  echo "ERRO: o backend não subiu."; tail -50 "$TEMP/backend.log"; exit 1
fi

printf '{ "/api": { "target": "http://localhost:%s", "secure": false } }\n' "$PORTA_BACKEND" > "$TEMP/proxy.json"
(cd frontend && MOVIA_E2E_PORTA_FRONT="$PORTA_FRONT" MOVIA_E2E_PROXY="$TEMP/proxy.json" npx playwright test --retries=1 "$@") || {
  echo "ERRO: ponta a ponta falhou. Fim do log do backend:"; tail -40 "$TEMP/backend.log"; exit 1; }

etapa "Tudo verde"
