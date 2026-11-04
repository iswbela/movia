import { Page, expect, test } from './fixtures';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

const PERDE_VIP =
  'Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo.';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function entrarComoEquipeNaHml(page: Page) {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const empresas = page.getByRole('dialog', { name: /Selecione (a empresa|o cliente)/ });
  await empresas.getByText('Homologação').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** Muda o plano do cliente pelo cadastro (RN-12), confirmando se funcionalidades saem. */
async function mudarPlano(page: Page, cliente: string, plano: string) {
  await page.goto('/plataforma/clientes');
  await page.getByRole('row', { name: `Abrir ${cliente}` }).click();
  const campo = page.getByRole('combobox', { name: 'Plano' });
  await expect(campo.locator('option', { hasText: plano })).toHaveCount(1);
  if ((await campo.locator('option:checked').textContent())?.trim() === plano) {
    return;
  }
  await campo.selectOption({ label: plano });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  const confirmar = page.getByRole('button', { name: 'Mudar o plano' });
  const salvos = page.getByText('Dados do cliente salvos.');
  // O aviso de quem perde funcionalidades chega depois do clique: espera ele ou a gravação.
  await expect(confirmar.or(salvos)).toBeVisible();
  if (await confirmar.isVisible()) {
    await confirmar.click();
  }
  await expect(salvos).toBeVisible();
}

test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed.');
  }
});

// Se o teste parar no meio, a HML e a VIP voltam para o Completo, como no seed.
test.afterEach(async ({ page }) => {
  await page.context().clearCookies();
  await entrarComoEquipeNaHml(page).catch(() => undefined);
  await mudarPlano(page, 'Viação Ipê Dourado', 'Completo').catch(() => undefined);
  await mudarPlano(page, 'Homologação', 'Completo').catch(() => undefined);
});

test('050e CA-1: a Marcela (Administrador) não abre Planos', async ({ page }) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.goto('/plataforma/planos');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});

test('050e CA-2: a Equipe Movia vê a carga inicial em Plataforma › Planos', async ({ page }) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/plataforma/planos');
  await expect(page.getByRole('heading', { name: 'Planos e funcionalidades' })).toBeVisible();
  const linha = (nome: string) => page.locator('tr.linha-do-plano', { hasText: nome });
  await expect(linha('Essencial')).toContainText('R$ 25,00 por ônibus/mês');
  await expect(linha('Essencial')).toContainText('10 ônibus');
  await expect(linha('Profissional')).toContainText('Principal');
  await expect(linha('Profissional')).toContainText('R$ 45,00 por ônibus/mês');
  await expect(linha('Completo')).toContainText('R$ 65,00 por ônibus/mês');
  await expect(linha('Grupo')).toContainText('Sob consulta');
  await expect(linha('Completo').locator('td').nth(4)).toHaveText('8');
  await expect(page.locator('tr.linha-da-funcionalidade')).toHaveCount(18);
});

test('050e CA-7 e CA-10: a VIP vai para o Profissional com o aviso de quem perde, e o filtro Plano acha só ela', async ({
  page,
}) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/plataforma/clientes');
  await page.getByRole('row', { name: 'Abrir Viação Ipê Dourado' }).click();
  await page.getByRole('combobox', { name: 'Plano' }).selectOption({ label: 'Profissional' });
  await expect(page.locator('.aviso-do-plano')).toHaveText(PERDE_VIP);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText(PERDE_VIP);
  await page.getByRole('button', { name: 'Mudar o plano' }).click();
  await expect(page.getByText('Dados do cliente salvos.')).toBeVisible();

  await page.goto('/plataforma/clientes');
  await expect(page.getByRole('row', { name: 'Abrir Viação Ipê Dourado' })).toContainText('Profissional');
  await page.locator('mv-chip-de-filtro', { hasText: 'Plano' }).locator('button.chip').click();
  await page.locator('label.opcao', { hasText: 'Profissional' }).locator('input').check();
  await page.getByRole('button', { name: 'Pronto' }).click();
  await expect(page.locator('tbody td.nome')).toHaveText(['Viação Ipê Dourado']);
  await expect(page.locator('.total')).toHaveText('1 cliente de 8');
});

test('050e CA-4: com a HML no Profissional, a Patrícia vê Medições e não vê Financeiro nem Ponto', async ({ page }) => {
  await entrarComoEquipeNaHml(page);
  await mudarPlano(page, 'Homologação', 'Profissional');
  await page.context().clearCookies();

  await entrar(page, 'patricia.moura@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  const menu = page.locator('aside nav');
  await expect(menu.getByRole('link', { name: 'Medições', exact: true })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Financeiro', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Ponto', exact: true })).toHaveCount(0);
  await menu.getByRole('link', { name: 'Medições', exact: true }).click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes/);

  await page.goto('/ponto');
  await expect(
    page.getByRole('heading', { name: 'Esta funcionalidade não faz parte do plano do seu cliente.' }),
  ).toBeVisible({ timeout: ENTRADA });
  await expect(page.getByText('Fale com a equipe Movia para mudar de plano.')).toBeVisible();
});
