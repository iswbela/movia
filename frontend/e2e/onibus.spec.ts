import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function abrirOnibus(page: Page) {
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await page.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(page).toHaveURL(/\/cadastros\/onibus$/);
}

test('005 CA-1 e CA-3: pelo menu, o diretor vê a frota da Irmãos Lessa', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirOnibus(page);

  await expect(page.getByRole('heading', { name: 'Sua frota' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ônibus', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.contadores')).toContainText('18 ônibus');
  await expect(page.locator('.contadores')).toContainText('1 parado por documento');
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await expect(page.locator('tbody tr').first()).toContainText('1001');
  await expect(page.getByText('Mostrando 1–12 de 18')).toBeVisible();

  await page.getByLabel('Buscar por prefixo, placa ou modelo').fill('torino');
  await expect(page.locator('tbody tr')).toHaveCount(3);
});

test('005 CA-18: a Expresso Vale Sereno não tem ônibus', async ({ page }) => {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await modal.getByText('Expresso Vale Sereno').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirOnibus(page);

  await expect(page.getByText('Nenhum ônibus cadastrado ainda.')).toBeVisible();
  await expect(page.locator('.contadores')).toHaveCount(0);
});
