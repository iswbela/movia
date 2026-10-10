import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 029, ponta a ponta com o seed. As viagens entram relativas a hoje (plano acelerado, seção 4):
 * com D diferente de 06/10/2026, os totais de cada mês mudam um pouco (notas do analista), por isso o
 * teste confere a estrutura e não fixa os números da massa (estes ficam no RelatoriosComOSeedTest).
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('029 CA-1, CA-2 e CA-3: o diretor abre Relatórios, o painel de um cliente e o mês atual', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Relatórios', exact: true })
    .click();
  await expect(page).toHaveURL(/\/relatorios$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Relatórios');
  await expect(page.locator('.subtitulo')).toHaveText(/^Como foi a operação em [a-zç]+$/);

  // O mês anterior aberto: os 5 clientes da massa, com a pontualidade em %.
  await expect(page.locator('.tabela-relatorio tbody tr:not(.sem-cliente)')).toHaveCount(5);
  await expect(page.locator('.indicador .valor').first()).toHaveText(/^[\d.]+ \/ [\d.]+$/);
  await expect(page.locator('.indicador .valor').last()).toHaveText(/^\d+,\d%$/);
  await expect(page.getByRole('heading', { name: 'Atrasos e viagens perdidas' })).toBeVisible();

  await page.getByRole('row', { name: 'Abrir o relatório de Metalúrgica Ferrovale' }).click();
  await expect(page).toHaveURL(/cliente=/);
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Metalúrgica Ferrovale');
  await expect(painel).toContainText('Viagens com falha');
  await expect(painel).toContainText('Ocorrências');
  await painel.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // O mês atual é a primeira opção do seletor.
  await expect(page.locator('.mes select option').first()).toContainText('(até hoje)');
  await page.locator('.mes select').selectOption({ index: 0 });
  await expect(page).toHaveURL(/mes=\d{4}-\d{2}/);
  await expect(page.locator('.subtitulo')).toContainText('(até hoje)');
  await expect(page.locator('.indicador .valor').first()).toHaveText(/^[\d.]+ \/ [\d.]+$/);
});

test('029 CA-5: a manutenção não vê Relatórios no menu e recebe "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).not.toContainText(
    'Relatórios',
  );
  await page.goto('/relatorios');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
