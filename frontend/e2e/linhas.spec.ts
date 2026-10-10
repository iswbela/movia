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

test('014b CA-1 e CA-2: o diretor vê as 12 linhas e abre a 101 com os pontos e a escala', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/cadastros/clientes');
  await page.getByRole('link', { name: 'Linhas', exact: true }).click();
  await expect(page).toHaveURL(/\/cadastros\/linhas$/);
  await expect(page.locator('.total')).toHaveText('12 linhas');

  const linha = page.locator('tbody tr', { hasText: 'Mina Pedra Alta' }).first();
  await expect(linha).toContainText('CT-2024-007');
  await page.getByRole('row', { name: 'Abrir a linha 101' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Linha 101');
  const pontos = page.locator('.pontos li');
  await expect(pontos).toHaveCount(5);
  await expect(pontos.first()).toContainText('Praça do Eldorado');
  await expect(pontos.first()).toContainText('75 min antes da chegada');
  await expect(pontos.last()).toContainText('Chegada');
  const escala = page.locator('.escala > div');
  await expect(escala).toHaveCount(3);
  await expect(escala.first()).toContainText('Ônibus 1001');
});

test('014b CA-3: no CT-2024-007, a aba Linhas e pontos lista as linhas 101 a 104', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/cadastros/clientes');
  await page.locator('tbody tr', { hasText: 'CT-2024-007' }).click();
  await page.getByRole('button', { name: 'Linhas e pontos' }).click();
  await expect(page).toHaveURL(/aba=linhas/);

  const linhas = page.locator('.linhas-do-contrato li');
  await expect(linhas).toHaveCount(4);
  await expect(linhas.first()).toContainText('101');
  await expect(linhas.last()).toContainText('104');
  await page.getByRole('button', { name: 'Abrir a linha 102' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Linha 102');
});
