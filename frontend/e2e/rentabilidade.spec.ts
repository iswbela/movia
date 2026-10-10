import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 028, ponta a ponta com o seed: os custos estimados entram na competência do mês anterior ao de
 * hoje, como as medições (026), então os números são os mesmos em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('028 CA-1 e CA-2: Financeiro › Rentabilidade com o aviso, as 5 linhas, o total, o Vida Plena em vermelho e a receita que abre a medição', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.getByRole('button', { name: 'Financeiro' }).click();
  await page.getByRole('link', { name: 'Rentabilidade' }).click();
  await expect(page).toHaveURL(/\/financeiro\/rentabilidade$/);

  await expect(page.locator('h1')).toHaveText('Rentabilidade por contrato');
  await expect(page.locator('.aviso-estimativa')).toContainText(
    'Custos estimados — regras de rateio a confirmar',
  );
  await expect(page.locator('tbody tr')).toHaveCount(5);
  const total = page.locator('tfoot');
  await expect(total).toContainText('R$ 410.535,00');
  await expect(total).toContainText('R$ 159.000,00 (30 mot.)');
  await expect(total).toContainText('R$ 30.293,92');
  await expect(total).toContainText('7,4%');

  const vidaPlena = page.locator('tbody tr', { hasText: 'CT-2026-001' });
  await expect(vidaPlena.locator('.margem')).toContainText('−R$ 4.123,00');
  await expect(vidaPlena.locator('.margem')).toContainText('prejuízo');
  await expect(vidaPlena.locator('.margem-percentual')).toHaveText('−18,5%');
  await expect(page.locator('.prejuizo')).toHaveCount(1);

  await page
    .locator('tbody tr', { hasText: 'CT-2024-007' })
    .getByRole('link', { name: /Abrir a medição do CT-2024-007/ })
    .click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes\/[0-9a-f-]{36}$/);
  await expect(page.locator('.total-a-faturar')).toContainText('R$ 233.020,00');
});

test('028 CA-4: o tráfego recebe "Acesso não autorizado" em Rentabilidade', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/financeiro/rentabilidade');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
