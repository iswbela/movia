import { expect, test } from '@playwright/test';

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('CA-36a: o diretor entra direto na Irmãos Lessa', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { name: 'Bem-vindo(a) ao Movia' })).toBeVisible();

  await page.getByLabel('E-mail').fill('diretor.lessa@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByText('IML · Irmãos Lessa')).toBeVisible();
  await expect(page.getByText('Sr. Lessa')).toBeVisible();
  await expect(page.getByText('Diretor', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
});

test('CA-36b: a equipe Movia busca e escolhe a Expresso Vale Sereno', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();

  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('radio')).toHaveCount(7);
  await expect(modal.getByRole('button', { name: 'Acessar' })).toBeDisabled();

  await modal.getByLabel('Buscar empresa por nome ou código').fill('vale');
  await modal.getByText('Expresso Vale Sereno').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByText('EVS · Expresso Vale Sereno')).toBeVisible();
  await expect(page.getByText('Administrador', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
});
