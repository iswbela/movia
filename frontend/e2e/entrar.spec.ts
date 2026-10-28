import { Page, Request, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** Entra com um usuário do seed e espera a página Início. */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/** "Sair" fica no menu do usuário, no topo (demanda 004). */
async function sair(page: Page) {
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
}

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('CA-36a: o diretor entra direto na Homologação', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { name: 'Bem-vindo(a) ao Movia' })).toBeVisible();

  await page.getByLabel('E-mail').fill('diretor.lessa@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('aside .empresa')).toContainText('HML');
  await expect(page.locator('aside .empresa')).toContainText('Homologação');
  await expect(page.locator('header')).toContainText('Sr. Lessa');
  await expect(page.locator('header')).toContainText('Diretor');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await sair(page);
});

test('entra mesmo clicando antes de a leitura inicial da sessão voltar (cookie CSRF)', async ({
  page,
}) => {
  // Segura a primeira leitura da sessão, como acontece com o backend recém-iniciado: o cookie
  // XSRF-TOKEN ainda não chegou quando a pessoa clica em "Entrar".
  let liberar = () => {};
  const liberada = new Promise<void>((resolver) => (liberar = resolver));
  const seguradas: Request[] = [];
  await page.route('**/api/sessao', async (rota) => {
    if (seguradas.length === 0) {
      seguradas.push(rota.request());
      await liberada;
    }
    await rota.continue().catch(() => undefined);
  });

  try {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  } finally {
    liberar();
  }
  // A leitura atrasada, se ainda chegar, não pode apagar a sessão nova.
  await seguradas[0]?.response().catch(() => null);
  await page.evaluate(() => new Promise((resolver) => setTimeout(resolver, 200)));
  await expect(page.locator('header')).toContainText('Sr. Lessa');
  await expect(page.getByText('Requisição recusada')).toHaveCount(0);
  await sair(page);
});

test('CA-36b: a equipe Movia busca e escolhe a Expresso Vale Sereno', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();

  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('radio')).toHaveCount(8);
  // 007 CA-1: admin do sistema, sem vínculo, vê as 8 empresas ativas em ordem alfabética.
  await expect(modal.locator('label.item .nome')).toHaveText([
    /Caminhos do Norte Viagens/,
    /Expresso Vale Sereno/,
    /Fretamentos Pedra Clara/,
    /Homologação/,
    /Irmãos Lessa/,
    /Rota Quaresmeira/,
    /Translago Fretamento/,
    /Viação Ipê Dourado/,
  ]);
  await expect(modal.getByRole('button', { name: 'Acessar' })).toBeDisabled();

  await modal.getByLabel('Buscar empresa por nome ou código').fill('vale');
  await modal.getByText('Expresso Vale Sereno').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();

  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('aside .empresa')).toContainText('Expresso Vale Sereno');
  await expect(page.locator('header')).toContainText('Equipe Movia');
  await expect(page.locator('header')).toContainText('Admin do sistema');
  await expect(page.getByText('Homologação')).toHaveCount(0);

  await sair(page);
});

test('CA-11: no celular a foto some, não há rolagem lateral e nenhum texto tem menos de 14 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { name: 'Bem-vindo(a) ao Movia' })).toBeVisible();

  await expect(page.locator('.hero')).toBeHidden();
  const larguraDaPagina = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(larguraDaPagina).toBeLessThanOrEqual(390);
  const menorFonte = await page.evaluate(() =>
    Math.min(
      ...[...document.querySelectorAll<HTMLElement>('body *')]
        .filter(
          (e) =>
            e.offsetParent &&
            [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()),
        )
        .map((e) => parseFloat(getComputedStyle(e).fontSize)),
    ),
  );
  expect(menorFonte).toBeGreaterThanOrEqual(14);
});

test('004 CA-12: em 1280 px não há rolagem lateral e o menu fica visível ao rolar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const menu = await page.locator('aside.lateral').boundingBox();
  // Menos de 1 px: o navegador arredonda a rolagem em meio pixel.
  expect(Math.abs(menu?.y ?? 99)).toBeLessThan(1);
  await sair(page);
});

test('004 CA-13: só com o teclado, alcança o menu na ordem, o usuário no topo e "Sair"', async ({
  page,
}) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.locator('body').click({ position: { x: 1, y: 1 } });

  const ordem: string[] = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    ordem.push(((await page.evaluate(() => document.activeElement?.textContent)) ?? '').trim());
  }
  expect(
    ordem.slice(0, 12).map((t) => t.split(' (em breve)')[0].replace('Em breve', '').replace(/\d+$/, '').trim()),
  ).toEqual([
    'Início',
    'Operação',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    'Motoristas',
    'Ponto',
    'Clientes e linhas',
    'Financeiro',
    'Relatórios',
  ]);
  // 016b: "Reportar um problema" vem primeiro no topo; 016a: depois o sino dos alertas e o usuário.
  expect(ordem[12]).toContain('Reportar um problema');
  expect(ordem[13]).toMatch(/^\d*$/);
  expect(ordem[14]).toContain('Patrícia Moura');

  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/entrar$/);
});
