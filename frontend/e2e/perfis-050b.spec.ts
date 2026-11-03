import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrarComoEquipeNaHml(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await empresas.getByText('Homologação').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('050b CA-2, CA-3, CA-4 e CA-7: a Equipe Movia vê os perfis, cria um e o exclui', async ({ page }) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/plataforma/perfis');
  await expect(page.getByRole('heading', { name: 'Perfis e permissões' })).toBeVisible();
  const nomes = page.locator('tbody tr td.nome');
  await expect(nomes.first()).toHaveText('Administrador');
  await expect(nomes.nth(3)).toHaveText('Tráfego');

  // CA-4: marcar "Gerar OS" marca o acesso à Manutenção.
  await page.getByRole('button', { name: 'Novo perfil' }).click();
  const painel = page.getByRole('dialog', { name: 'Novo perfil' });
  await painel.getByRole('textbox', { name: 'Nome' }).fill('Encarregado e2e');
  await painel.getByRole('checkbox', { name: /Gerar OS/ }).check();
  await expect(painel.getByRole('checkbox', { name: /Acessar manutenção/ })).toBeChecked();
  await painel.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Encarregado e2e' })).toContainText('Criado pela equipe Movia');

  // CA-7: sem vínculo, sai da lista.
  await page.locator('tbody tr', { hasText: 'Encarregado e2e' }).click();
  const editar = page.getByRole('dialog', { name: 'Encarregado e2e' });
  await editar.getByRole('button', { name: 'Excluir', exact: true }).click();
  await editar.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Encarregado e2e' })).toHaveCount(0);
});

test('050b CA-1: a Marcela (Administrador) não abre Perfis', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('marcela.bastos@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.goto('/plataforma/perfis');
  await expect(page.getByText('Seu perfil não tem permissão para acessar esta área.')).toBeVisible();
});
