import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrarComoEquipeNaHml(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: /Selecione (a empresa|o cliente)/ });
  await empresas.getByText('Homologação').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function reativarSeInativa(page: Page, nome: string) {
  await page.goto('/plataforma/clientes');
  await page.getByRole('row', { name: `Abrir ${nome}` }).click();
  // Espera o cadastro carregar: aparece "Inativar cliente" ou "Reativar cliente".
  await expect(page.getByRole('button', { name: /^(Inativar|Reativar) cliente$/ })).toBeVisible();
  const reativar = page.getByRole('button', { name: 'Reativar cliente' });
  if (await reativar.isVisible().catch(() => false)) {
    await reativar.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Reativar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Inativar cliente' })).toBeVisible();
  }
}

test.describe.configure({ timeout: 180_000 });

// Se o teste parar no meio, a Translago volta a ficar ativa para os outros testes.
test.afterEach(async ({ page }) => {
  await reativarSeInativa(page, 'Translago Fretamento').catch(() => undefined);
});

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('050d CA-2, CA-3, CA-5, CA-6 e CA-8: a Equipe Movia busca, filtra, inativa e reativa a Translago', async ({
  page,
}) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/plataforma/clientes');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clientes do Movia');
  await expect(page.locator('.total')).toHaveText('8 clientes');

  // CA-2: busca por trecho, sem acento.
  const busca = page.getByLabel('Buscar por nome ou sigla');
  await busca.fill('ipe');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Viação Ipê Dourado');
  await busca.fill('IML');
  await expect(page.locator('tbody tr')).toContainText('Irmãos Lessa');
  await busca.fill('');

  // CA-5: no cliente em que está, não inativa.
  await page.getByRole('row', { name: 'Abrir Homologação' }).click();
  await expect(page.getByRole('button', { name: 'Inativar cliente' })).toBeDisabled();
  await expect(page.locator('.dica-do-botao')).toHaveText('Entre em outro cliente para inativar este.');

  await page.goto('/plataforma/clientes');
  await page.getByRole('row', { name: 'Abrir Translago Fretamento' }).click();
  // CA-6: "Inativar" só com o motivo.
  await page.getByRole('button', { name: 'Inativar cliente' }).click();
  const modal = page.getByRole('dialog', { name: 'Inativar Translago Fretamento?' });
  await expect(modal.getByRole('button', { name: 'Inativar', exact: true })).toBeDisabled();
  await modal.getByLabel('Motivo').fill('Contrato encerrado');
  await modal.getByRole('button', { name: 'Inativar', exact: true }).click();

  // CA-8: só leitura, com o aviso.
  await expect(page.locator('.aviso-do-inativo')).toContainText('por Equipe Movia: Contrato encerrado.');
  await expect(page.getByLabel('Nome', { exact: true }).first()).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Salvar' })).toHaveCount(0);

  // CA-2 e CA-3: na lista, "Inativo desde <hoje>" e o filtro Situação = Inativo.
  await page.goto('/plataforma/clientes');
  await page.locator('mv-chip-de-filtro').getByRole('button', { name: /Situação/ }).click();
  await page.locator('.cdk-overlay-container label.opcao', { hasText: 'Inativo' }).locator('input').check();
  await page.keyboard.press('Escape');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('.total')).toHaveText('1 cliente de 8');
  const hoje = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  await expect(page.locator('tbody tr')).toContainText(`Inativo desde ${hoje}`);
  // CA-8: "Reativar cliente" com confirmação; o cadastro volta a ser editável.
  await reativarSeInativa(page, 'Translago Fretamento');
  await expect(page.locator('.aviso-do-inativo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeVisible();
});
