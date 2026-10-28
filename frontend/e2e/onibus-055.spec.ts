import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function abrirCustos(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const id = ((await r.json()) as { id: string; prefixo: string }[]).find((o) => o.prefixo === prefixo)!.id;
  await page.goto(`/onibus/${id}?aba=custos`);
  await expect(page.locator('mv-aba-custos-do-onibus h2')).toBeVisible({ timeout: ENTRADA });
  return id;
}

test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('055: gráficos da aba Custos (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-10 e CA-9: o 1003 da massa mostra a OS-0233 (R$ 4.750,00), corretiva e própria, com títulos e resumos', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await abrirCustos(page, '1003');
    const aba = page.locator('mv-aba-custos-do-onibus');
    await expect(aba.locator('.barras .coluna')).toHaveCount(12);
    await expect(aba.locator('.barras .coluna').last()).toHaveClass(/parcial/);
    // O mês da conclusão (o atual ou o anterior) tem os R$ 4.750,00 no detalhe.
    const colunas = await aba.locator('.barras .coluna').evaluateAll((els) =>
      els.map((e) => e.getAttribute('aria-label') ?? ''),
    );
    expect(colunas.slice(-2).some((d) => d.includes('peças R$ 4.600,00') && d.includes('mão de obra R$ 150,00'))).toBe(
      true,
    );
    const caro = aba.locator('.caros li', { hasText: 'OS-0233' });
    await expect(caro).toContainText('R$ 4.750,00');
    await expect(caro).toContainText('Corretiva');
    await expect(aba.locator('.fatias li', { hasText: 'Corretiva' })).toBeVisible();
    await expect(aba.locator('.fatias li', { hasText: 'Própria' })).toBeVisible();
    // CA-9: cada gráfico tem título e um resumo em texto para leitor de tela.
    await expect(aba.getByRole('heading', { name: 'Gasto por mês' })).toBeVisible();
    await expect(aba.getByRole('heading', { name: 'Para onde foi' })).toBeVisible();
    await expect(aba.locator('.grafico .mv-somente-leitor').first()).toContainText('Maior gasto em');

    // RN-3: focar a barra mostra o detalhe.
    await aba.locator('.barras .coluna').last().focus();
    await expect(aba.locator('.dica')).toBeVisible();
  });

  test('CA-6: a manutenção abre a OS mais cara sobre a ficha', async ({ page }) => {
    await entrar(page, 'edson.pires@exemplo.com.br');
    const id = await abrirCustos(page, '1003');
    await page.locator('mv-aba-custos-do-onibus .caros a').first().click();
    await expect(page).toHaveURL(new RegExp(`/onibus/${id}/os/[0-9a-f-]+`));
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
