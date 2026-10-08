import { defineConfig, devices } from '@playwright/test';

/**
 * Fluxos de ponta a ponta (CA-36 da demanda 002). Precisam do backend no perfil local, com o
 * seed, em http://localhost:8090, e da senha do seed em MOVIA_SEED_SENHA.
 * Localmente usa o Chrome instalado; no CI, o Chromium baixado pelo Playwright.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  // Um teste por vez: vários usam os mesmos usuários do seed e o servidor de desenvolvimento.
  workers: 1,
  expect: { timeout: 10_000 },
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4200',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        channel: process.env['CI'] ? undefined : 'chrome',
      },
    },
  ],
  webServer: {
    // Sem o pré-empacotamento do Vite, que recarrega a página na primeira visita a uma tela nova.
    command: 'npx ng serve --prebundle=false',
    url: 'http://localhost:4200',
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
