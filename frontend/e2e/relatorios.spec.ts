import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demandas 029 e 039, ponta a ponta com o seed. As viagens entram relativas a hoje (plano acelerado, seção 4):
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

test('029 CA-1 a CA-3 e 039 CA-1 a CA-6: o diretor abre Relatórios, o painel de um cliente e o mês atual', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Relatórios', exact: true })
    .click();
  await expect(page).toHaveURL(/\/relatorios$/);
  await expect(page.locator('.rotulo-da-tela')).toHaveText('Relatórios');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Como foi a operação em [a-zç]+$/,
  );
  await expect(page.locator('.periodo')).toHaveText(
    /^1º a \d\d\/\d\d\/\d{4} · \d+ contratos? · \d+ veículos?$/,
  );
  await expect(page.locator('.pilula-do-mes')).toHaveText(/^[A-ZÇ][a-zç]+ \d{4}$/);
  await expect(page.locator('.botao-exportar')).toBeDisabled();

  // O mês anterior aberto: os 4 cartões, o dinheiro das medições e os 5 contratos da massa.
  await expect(page.locator('.indicador .rotulo')).toHaveText([
    'Faturamento',
    'Margem operacional',
    'Viagens realizadas',
    'Pontualidade',
  ]);
  await expect(page.locator('.cartao-faturamento .valor')).toHaveText(/^R\$ [\d.]+,\d mil$/);
  await expect(page.locator('.cartao-viagens .valor')).toHaveText(/^[\d.]+ \/ [\d.]+$/);
  await expect(page.locator('.cartao-pontualidade .valor')).toHaveText(/^\d+,\d%$/);
  await expect(page.locator('.clientes-da-rosca li')).toHaveCount(5);
  await expect(page.getByRole('heading', { name: 'Atrasos e viagens perdidas' })).toBeVisible();
  await expect(page.locator('.lista-de-motivos li').first()).toBeVisible();
  expect(await page.locator('.lista-de-motivos li').count()).toBeLessThanOrEqual(6);
  await expect(page.locator('.viagens-por-dia .coluna')).toHaveCount(
    await page.locator('.dias-do-mes span').count(),
  );
  await expect(page.locator('.tabela-resultado tbody tr:not(.sem-cliente)')).toHaveCount(5);
  await expect(page.locator('.tabela-resultado tbody .selo-medicao')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Ir para medições →' })).toHaveAttribute(
    'href',
    /\/financeiro\/medicoes\?competencia=\d{4}-\d{2}$/,
  );

  // A dica do dia aparece ao passar o mouse numa barra.
  await page.locator('.viagens-por-dia .coluna').nth(10).hover();
  await expect(page.locator('.dica-do-dia')).toContainText('Previstas');

  await page.getByRole('row', { name: 'Abrir o relatório de Metalúrgica Ferrovale' }).click();
  await expect(page).toHaveURL(/cliente=/);
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Metalúrgica Ferrovale');
  await expect(painel).toContainText('Viagens com falha');
  await expect(painel).toContainText('Ocorrências');
  await painel.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // O mês atual é a primeira opção do botão do mês.
  await page.locator('.pilula-do-mes').click();
  const primeiro = page.locator('.menu-do-mes button').first();
  await expect(primeiro).toContainText('(até hoje)');
  await primeiro.click();
  await expect(page).toHaveURL(/mes=\d{4}-\d{2}/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^Como está a operação em [a-zç]+$/,
  );
  await expect(page.locator('.pilula-do-mes')).toContainText('(até hoje)');
  await expect(page.locator('.periodo')).toContainText('até agora');
  await expect(page.locator('.cartao-viagens .valor')).toHaveText(/^[\d.]+ \/ [\d.]+$/);
});

test('039 CA-7: o tráfego vê Relatórios sem dinheiro e sem chamar Medições nem Rentabilidade', async ({
  page,
}) => {
  const doFinanceiro: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/(medicoes|rentabilidade)/.test(r.url())) doFinanceiro.push(r.url());
  });
  await entrar(page, 'julio.ramos@exemplo.com.br');
  // Conta só o que sai depois de abrir Relatórios.
  doFinanceiro.length = 0;
  await page.goto('/relatorios');
  await expect(page.locator('.indicador .rotulo')).toHaveText([
    'Viagens realizadas',
    'Pontualidade',
  ]);
  await expect(page.locator('.tabela-resultado thead th')).toHaveText([
    'Contrato',
    'Viagens',
    'Pontualidade',
  ]);
  await expect(page.getByRole('heading', { name: 'Faturamento por cliente' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ir para medições →' })).toHaveCount(0);
  expect(doFinanceiro).toEqual([]);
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
