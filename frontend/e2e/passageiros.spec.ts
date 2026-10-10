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

test('022 CA-1 e CA-2: o tráfego vê os 103 passageiros da linha 101 e filtra por turno', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/cadastros/linhas');
  await page.getByRole('row', { name: 'Abrir a linha 101' }).click();
  await page.getByRole('button', { name: 'Passageiros' }).click();
  await expect(page).toHaveURL(/aba=passageiros/);

  const contador = page.locator('mv-passageiros-da-linha .contador');
  await expect(contador).toHaveText('103 passageiros');
  await expect(page.locator('mv-passageiros-da-linha tbody tr')).toHaveCount(103);

  await page.getByRole('button', { name: /^Turno A,/ }).click();
  await expect(contador).toContainText('passageiros de 103');
  await expect(page.locator('mv-passageiros-da-linha tbody tr').first()).toContainText('A');

  await page.getByLabel('Buscar por nome ou matrícula').fill('33225');
  await expect(page.locator('mv-passageiros-da-linha tbody tr')).toHaveCount(1);
});

test('022 CA-3: no CT-2024-007, a aba Passageiros soma 436 nas linhas 101 a 104', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/cadastros/clientes');
  await page.locator('tbody tr', { hasText: 'CT-2024-007' }).click();
  await page.getByRole('button', { name: 'Passageiros' }).click();
  await expect(page).toHaveURL(/aba=passageiros/);

  await expect(page.locator('mv-passageiros-do-contrato .contador')).toHaveText('436 passageiros');
  await expect(page.locator('mv-passageiros-do-contrato tbody tr')).toHaveCount(4);
  await page.getByRole('row', { name: 'Abrir os passageiros da linha 102' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Linha 102');
  await expect(page.locator('mv-passageiros-da-linha .contador')).toHaveText('113 passageiros');
});
