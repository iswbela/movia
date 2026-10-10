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

test('014a CA-1 e CA-2: pelo menu, o diretor vê os 5 contratos e abre o CT-2024-007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await page.getByRole('link', { name: 'Clientes e linhas' }).click();
  await expect(page).toHaveURL(/\/cadastros\/clientes$/);
  await expect(page.locator('.total')).toHaveText('5 contratos');

  const linha = page.locator('tbody tr', { hasText: 'CT-2024-007' });
  await expect(linha).toContainText('Mineração Pedra Alta');
  await expect(linha).toContainText('A 06:00–14:00, B 14:00–22:00, C 22:00–06:00');
  await expect(linha).toContainText('Vigente');
  await linha.click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CT-2024-007');
  const dados = page.locator('.cartao.principal');
  await expect(dados).toContainText('Renata Duarte');
  await expect(dados).toContainText('R$ 58.500,00');
  await expect(dados).toContainText('IPCA em 01/03/2027');

  await page.getByRole('button', { name: 'Turnos e dias' }).click();
  await expect(page).toHaveURL(/aba=turnos/);
  await expect(dados).toContainText('22:00–06:00');
});

test('014a CA-3 e CA-4: o tráfego vê sem valores; a manutenção não vê o item', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/cadastros/clientes');
  await page.locator('tbody tr', { hasText: 'CT-2024-007' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CT-2024-007');
  await expect(page.locator('.dados').first()).toContainText('Renata Duarte');
  await expect(page.locator('.cartao.principal')).not.toContainText('R$');

  await page.goto('/entrar');
  await page.context().clearCookies();
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await expect(page.getByRole('link', { name: 'Clientes e linhas' })).toHaveCount(0);
});
