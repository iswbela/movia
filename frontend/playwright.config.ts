import { defineConfig, devices } from '@playwright/test';

// Portas trocáveis para rodar ao lado de outro ambiente (scripts/verificar.sh); o padrão é o do README.
const portaDoFront = process.env['MOVIA_E2E_PORTA_FRONT'] ?? '4200';
const proxy = process.env['MOVIA_E2E_PROXY'];

/**
 * Fluxos de ponta a ponta (CA-36 da demanda 002). Precisam do backend no perfil local, com o
 * seed, em http://localhost:8090, e da senha do seed em MOVIA_SEED_SENHA.
 * Localmente usa o Chrome instalado; no CI, o Chromium baixado pelo Playwright.
 */
export default defineConfig({
  testDir: './e2e',
  // Entra uma vez antes da rodada para compilar as telas e aquecer o backend (e2e/aquecimento.ts).
  globalSetup: './e2e/aquecimento.ts',
  timeout: 30_000,
  // Um teste por vez: vários usam os mesmos usuários do seed e o servidor de desenvolvimento.
  workers: 1,
  expect: { timeout: 10_000 },
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${portaDoFront}`,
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
    command: `npx ng serve --prebundle=false --port ${portaDoFront}${proxy ? ` --proxy-config ${proxy}` : ''}`,
    url: `http://localhost:${portaDoFront}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
