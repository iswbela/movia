import { Page, expect, test } from './fixtures';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed.');
  }
});

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function entrarComoEquipeNaHml(page: Page) {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const clientes = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await expect(clientes.getByLabel('Buscar cliente por nome ou sigla')).toBeVisible();
  await clientes.getByText('Homologação').click();
  await clientes.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('.topo-selo')).toHaveText('HML');
}

async function abrirTroca(page: Page) {
  await page.locator('header.topo .usuario').click();
  await page.getByRole('menuitem', { name: 'Trocar de cliente' }).click();
  return page.getByRole('dialog', { name: 'Selecione o cliente' });
}

async function trocarPara(page: Page, nome: string, sigla: string) {
  const modal = await abrirTroca(page);
  await modal.getByText(nome).click();
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page.locator('.topo-selo')).toHaveText(sigla, { timeout: ENTRADA });
  await expect(page).toHaveURL(/\/inicio$/);
}

test('050f CA-1: com um cliente só, o Sr. Lessa entra direto e o menu do nome não oferece a troca', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.locator('header.topo .usuario').click();
  const menu = page.locator('.menu-usuario');
  await expect(menu.locator('.menu-empresa')).toContainText('Cliente');
  await expect(menu.locator('.menu-empresa')).toContainText('HML · Homologação');
  await expect(menu.getByRole('menuitem', { name: 'Trocar de cliente' })).toHaveCount(0);
});

test('050f CA-4 e CA-6: a Equipe Movia troca de cliente pelo menu do nome, e Esc ou "Cancelar" não trocam', async ({
  page,
}) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/onibus');

  // CA-6: Esc e "Cancelar" fecham sem mudar de tela nem de cliente.
  let modal = await abrirTroca(page);
  await expect(modal.locator('.item.atual')).toContainText('Homologação');
  await expect(modal.locator('.item.atual .selo-atual')).toHaveText('Atual');
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  modal = await abrirTroca(page);
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page).toHaveURL(/\/onibus$/);
  await expect(page.locator('.topo-selo')).toHaveText('HML');

  // CA-4: escolher a EVS mostra o carregamento e cai no Início da EVS.
  modal = await abrirTroca(page);
  await modal.getByText('Expresso Vale Sereno').click();
  // "Carregando Expresso Vale Sereno…" dura só até o Início responder (coberto no teste da casca).
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page.locator('.topo-selo')).toHaveText('EVS', { timeout: ENTRADA });
  await expect(page).toHaveURL(/\/inicio$/);
  await page.locator('header.topo .usuario').click();
  await expect(page.locator('.menu-usuario .menu-empresa')).toContainText('Expresso Vale Sereno');
});

test('050f CA-8: a aba que ainda mostra o cliente anterior recebe o aviso com "Recarregar"', async ({ page, context }) => {
  await entrarComoEquipeNaHml(page);
  const outra = await context.newPage();
  await outra.goto('/inicio');
  await expect(outra.locator('.topo-selo')).toHaveText('HML', { timeout: ENTRADA });

  await trocarPara(page, 'Expresso Vale Sereno', 'EVS');

  await outra.bringToFront();
  await outra.locator('aside.lateral nav').getByRole('link', { name: 'Ônibus' }).click();
  const aviso = outra.locator('mv-avisos .aviso');
  await expect(aviso).toContainText('Você trocou de cliente em outra aba.');
  await aviso.getByRole('button', { name: 'Recarregar' }).click();
  await expect(outra.locator('.topo-selo')).toHaveText('EVS', { timeout: ENTRADA });
});

test('050f CA-9: no celular, o avatar do topo abre o mesmo menu, com "Trocar de cliente"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarComoEquipeNaHml(page);
  await page.locator('header.topo .usuario').click();
  await expect(page.locator('.menu-usuario .menu-empresa')).toContainText('Homologação');
  await expect(page.getByRole('menuitem', { name: 'Trocar de cliente' })).toBeVisible();
});
