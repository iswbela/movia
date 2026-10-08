import base from '../playwright.config';

/**
 * Testes do QA, fora do `e2e/` do CI: eles alteram o seed (cadastram, editam e desativam
 * motoristas) e conferem o histórico direto no banco local, então só rodam num banco novo
 * (`docker compose down -v` antes), com o backend no perfil local e o frontend já no ar.
 *
 * QA_BASE_URL (padrão http://localhost:4201), QA_CONTAINER_DB (padrão movia-motoristas-postgres-1)
 * e MOVIA_SEED_SENHA vêm do ambiente. As consultas usam `docker exec … psql`; se um psql sair com erro,
 * o Postgres do contêiner (processo 1) reinicia e os testes daquele momento falham por conexão.
 * Exemplo, em frontend/:
 *   node node_modules/@playwright/test/cli.js test -c e2e-qa/playwright.qa.config.ts --reporter=list
 */
export default {
  ...base,
  testDir: '.',
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  use: { ...base.use, baseURL: process.env['QA_BASE_URL'] ?? 'http://localhost:4201' },
  webServer: undefined,
};
