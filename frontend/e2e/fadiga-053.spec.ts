import { Locator, Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 053, ponta a ponta com o seed da fadiga (045): o respiro dos botões dos cartões "Para tratar", a largura toda
 * da lista, do evento e do descanso curto, e o layout de uma coluna que continua em 1024 e 390 px.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** A borda direita e a esquerda do primeiro elemento. */
async function bordas(locator: Locator): Promise<{ esquerda: number; direita: number }> {
  const caixa = await locator.first().boundingBox();
  expect(caixa).not.toBeNull();
  return { esquerda: caixa!.x, direita: caixa!.x + caixa!.width };
}

/** As bordas do cabeçalho da lista de Ônibus, a referência das margens (RN-2). */
async function margensDosOnibus(page: Page) {
  await page.goto('/onibus');
  await expect(page.locator('h1')).toBeVisible();
  return bordas(page.locator('.cabecalho'));
}

async function semRolagemLateral(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

test('053 CA-1: em 1280 px, "Ver vídeo e mapa" numa linha, com 16 px de cada lado, a altura de "Tratar" e canto de 10 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/fadiga?periodo=7');
  const cartao = page.locator('.linhas-para-tratar > li', { hasText: 'Freada brusca · Paulo Barbosa' });
  const ver = cartao.getByRole('link', { name: 'Ver vídeo e mapa' });
  const tratar = cartao.getByRole('link', { name: 'Tratar' });
  await expect(ver).toBeVisible();
  const estilo = await ver.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      esquerda: parseFloat(s.paddingLeft),
      direita: parseFloat(s.paddingRight),
      canto: s.borderTopLeftRadius,
      quebra: s.whiteSpace,
      cabe: el.scrollWidth <= el.clientWidth,
    };
  });
  expect(estilo.esquerda).toBeGreaterThanOrEqual(16);
  expect(estilo.direita).toBeGreaterThanOrEqual(16);
  expect(estilo.canto).toBe('10px');
  expect(estilo.quebra).toBe('nowrap');
  expect(estilo.cabe).toBe(true);
  const caixaVer = await ver.boundingBox();
  const caixaTratar = await tratar.boundingBox();
  expect(Math.abs(caixaVer!.height - caixaTratar!.height)).toBeLessThanOrEqual(0.5);
  expect(caixaVer!.height).toBeLessThan(48);
  expect(await tratar.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('10px');
});

test('053 CA-2, CA-3 e CA-4: em 1920 px, a lista, a freada, o cochilo e o descanso usam a largura toda', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await entrar(page, 'julio.ramos@exemplo.com.br');
  const onibus = await margensDosOnibus(page);

  await page.goto('/fadiga?periodo=7');
  await expect(page.locator('.linhas-para-tratar > li').first()).toBeVisible();
  const lista = await bordas(page.locator('.cabecalho'));
  expect(Math.abs(lista.direita - onibus.direita)).toBeLessThanOrEqual(1);
  expect(Math.abs(lista.esquerda - onibus.esquerda)).toBeLessThanOrEqual(1);

  for (const evento of ['Freada brusca · Paulo Barbosa', 'Cochilo ao volante · Reginaldo Tavares']) {
    await page.goto('/fadiga?periodo=7');
    await page
      .locator('.linhas-para-tratar > li', { hasText: evento })
      .getByRole('link', { name: 'Tratar' })
      .click();
    await expect(page.locator('h1')).toHaveText(evento);
    const grade = await bordas(page.locator('.grade'));
    expect(Math.abs(grade.direita - onibus.direita), evento).toBeLessThanOrEqual(1);
    // Lado a lado, alinhados no topo e na base.
    const player = await page.locator('.grade > .player').boundingBox();
    const lateral = await page.locator('.grade > .lateral').boundingBox();
    expect(Math.abs(player!.y - lateral!.y), evento).toBeLessThanOrEqual(1);
    expect(Math.abs(player!.y + player!.height - (lateral!.y + lateral!.height)), evento).toBeLessThanOrEqual(1);
    expect(lateral!.x + lateral!.width).toBeCloseTo(grade.direita, 0);
    // O vídeo mantém 16:9.
    const video = await page.locator('.video').first().boundingBox();
    expect(video!.width / video!.height, evento).toBeCloseTo(16 / 9, 1);
  }

  await page.goto('/fadiga?periodo=7');
  await page.locator('.para-tratar.descanso a').first().click();
  await expect(page.locator('h1')).toContainText('Descanso curto');
  const descanso = await bordas(page.locator('.grade'));
  expect(Math.abs(descanso.direita - onibus.direita)).toBeLessThanOrEqual(1);
});

test('053 CA-5: em 1024 e 390 px, a lista e o evento não passam da largura da tela', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  for (const largura of [1024, 390]) {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto('/fadiga?periodo=7');
    await expect(page.locator('.linhas-para-tratar > li').first()).toBeVisible();
    await semRolagemLateral(page);
    await page.locator('.linhas-para-tratar > li').first().getByRole('link', { name: 'Tratar' }).click();
    await expect(page.locator('h1')).toBeVisible();
    await semRolagemLateral(page);
    // Abaixo de 1.080 px, uma coluna: a lateral vem embaixo do player.
    const player = await page.locator('.grade > .player').boundingBox();
    const lateral = await page.locator('.grade > .lateral').boundingBox();
    expect(lateral!.y).toBeGreaterThanOrEqual(player!.y + player!.height - 1);
  }
});
