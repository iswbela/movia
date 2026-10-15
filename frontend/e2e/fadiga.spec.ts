import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 045, ponta a ponta com o seed: os eventos de fadiga entram com as datas relativas a hoje, e Paulo
 * Barbosa cobriu a volta 046 de ontem, então a lista é a mesma em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('045 CA-1, CA-2 e CA-5: a lista de 7 dias, a freada do Paulo com mapa, gráfico e câmeras, e o descanso curto', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/fadiga');
  await page.getByRole('button', { name: '7 dias' }).click();
  await expect(page).toHaveURL(/\/fadiga\?periodo=7$/);

  const linhas = page.locator('tbody tr');
  await expect(linhas).toHaveCount(8);
  await expect(linhas.nth(0)).toContainText('Descanso curto');
  await expect(linhas.nth(0)).toContainText('Paulo Barbosa');
  await expect(linhas.nth(3)).toContainText('Freada brusca');
  await expect(linhas.nth(3)).toContainText('1001 · 046 · 101 B volta');

  await page.locator('.tipo', { hasText: 'Freada brusca' }).click();
  await expect(page).toHaveURL(/tipo=freada/);
  await expect(linhas).toHaveCount(3);

  await linhas.filter({ hasText: 'Paulo Barbosa' }).click();
  await expect(page.locator('h1')).toHaveText('Freada brusca · Paulo Barbosa');
  await expect(page.locator('.o-que-houve p')).toHaveText(
    'O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,70 g).',
  );
  await expect(
    page.locator('.mapa-do-trecho .leaflet-container, .mapa-do-trecho.leaflet-container'),
  ).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(2);
  await expect(page.locator('.tempo')).toHaveText('0:07 / 0:20');

  await page.getByRole('button', { name: '‹ Todos os eventos' }).click();
  await page.locator('tbody tr', { hasText: 'Descanso curto' }).first().click();
  await expect(page.locator('h1')).toHaveText('Descanso curto · Paulo Barbosa');
  await expect(page.locator('.o-que-houve p')).toHaveText(
    'Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00.',
  );
  await expect(page.getByRole('link', { name: 'Abrir a escala do dia' })).toHaveAttribute(
    'href',
    '/escala',
  );
});

test('045 CA-7: a manutenção não vê a Fadiga', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('link', { name: 'Fadiga' })).toHaveCount(0);
  await page.goto('/fadiga');
  await expect(page.locator('h1')).toHaveText('Acesso não autorizado');
});
