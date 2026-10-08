import { Page, expect, test } from '@playwright/test';

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  // A primeira resposta da API traz o cookie do CSRF; sem ele, "Entrar" é recusado.
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function abrirMotoristas(page: Page) {
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await page.getByRole('link', { name: 'Motoristas' }).click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas$/);
}

test('013a CA-1, CA-4 e CA-5: pelo menu, o diretor vê os 31 motoristas da Irmãos Lessa', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/);
  await abrirMotoristas(page);

  await expect(page.getByRole('heading', { name: 'Motoristas', exact: true })).toBeVisible();
  await expect(page.getByText('Cadastros · Motoristas')).toBeVisible();
  await expect(page.getByText('dados de exemplo')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Motoristas' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.contadores')).toContainText('31 motoristas');
  await expect(page.locator('.contadores')).toContainText('23 com CNH D');
  await expect(page.locator('.contadores')).toContainText('8 com CNH E');
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await expect(page.locator('tbody tr').first()).toContainText('Ademir Pereira');
  await expect(page.getByText('Mostrando 1–12 de 31')).toBeVisible();

  await page.getByLabel('Buscar por nome ou telefone').fill('1009');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Rogério Campos(31) 90000-1009D24/09/2012');
  await expect(page.locator('tbody')).not.toContainText('339.907');
});

test('013a CA-10, CA-13 e CA-16: a ficha abre pela linha, mostra o CPF com registro e o "Voltar" mantém a lista', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByRole('button', { name: '8 com CNH E' }).click();
  await page.getByRole('button', { name: /Admissão/ }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Thiago Santos');

  await page.locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Thiago Santos' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Thiago Santos');
  await expect(page.getByText('8 motoristas de 31')).toBeVisible();

  await page.getByRole('button', { name: 'Remover filtro CNH: E' }).click();
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().press('Enter');
  await expect(page.getByRole('heading', { name: 'Rogério Campos' })).toBeVisible();
  await expect(page.getByText('CNH categoria D · admissão em 24/09/2012')).toBeVisible();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await expect(page.getByText('*******4535')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Pode dirigir');

  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  await page.getByRole('button', { name: 'Ocultar CPF' }).click();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
});

test('013a CA-17: o administrativo mostra o número da CNH', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().click();
  await page.getByRole('button', { name: 'Mostrar número da CNH' }).click();
  await expect(page.getByText('00000094535')).toBeVisible();
});

test('013a CA-18: o tráfego vê a ficha e também mostra o CPF', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().click();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await expect(page.getByText('(31) 90000-1009')).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
});

test('013a CA-2: a manutenção não vê Motoristas no menu e, pelo link, vê "sem permissão"', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await expect(page.getByRole('link', { name: 'Ônibus' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Motoristas' })).toHaveCount(0);

  await page.goto('/cadastros/motoristas');
  await expect(page.getByText('Seu perfil não tem permissão para acessar esta área.')).toBeVisible();
});

test('013a CA-11 e CA-14: a Expresso Vale Sereno não tem motoristas; id inexistente não é encontrado', async ({ page }) => {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await modal.getByText('Expresso Vale Sereno').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await abrirMotoristas(page);

  await expect(page.getByText('Nenhum motorista cadastrado ainda.')).toBeVisible();
  await expect(page.locator('.contadores')).toHaveCount(0);

  await page.goto('/cadastros/motoristas/00000000-0000-0000-0000-000000000000');
  await expect(page.getByText('Motorista não encontrado.')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para motoristas' }).click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas$/);
});
