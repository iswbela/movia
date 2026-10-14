import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Versão de celular (polimento; PROMPT-DESIGN §6 e demanda 004, P-2), ponta a ponta com o seed, num
 * celular de 375 px: nenhuma tela rola de lado e a barra inferior navega.
 */
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** A página não rola de lado: só o que tem rolagem própria (tabelas, quadro) pode ser mais largo. */
async function semRolagemDeLado(page: Page) {
  await page.waitForLoadState('networkidle');
  const larguras = await page.evaluate(() => ({
    pagina: document.documentElement.scrollWidth,
    tela: document.documentElement.clientWidth,
  }));
  expect(larguras.pagina, `rolagem horizontal em ${page.url()}`).toBeLessThanOrEqual(larguras.tela);
}

const TELAS = [
  '/inicio',
  '/escala',
  '/alertas',
  '/viagens',
  '/ocorrencias',
  '/mapa',
  '/financeiro/medicoes',
  '/financeiro',
  '/relatorios',
  '/cadastros/onibus',
  '/cadastros/motoristas',
  '/cadastros/clientes',
  '/cadastros/linhas',
  '/manutencao',
];

test('celular: as telas principais não rolam de lado em 375 px', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // Sem o menu lateral: a barra inferior no lugar.
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Menu do celular' })).toBeVisible();

  for (const tela of TELAS) {
    await page.goto(tela);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await semRolagemDeLado(page);
  }
});

test('celular: a barra inferior navega e "Mais" abre o resto do menu', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const barra = page.getByRole('navigation', { name: 'Menu do celular' });

  await barra.getByRole('link', { name: 'Escala' }).click();
  await expect(page).toHaveURL(/\/escala$/);
  // A2 no celular: os conflitos no topo e as viagens por horário, sem o quadro.
  await expect(page.locator('.corpo-celular h2').first()).toHaveText('Alertas de hoje');
  await expect(page.locator('.viagem-celular')).toHaveCount(53);
  await expect(page.locator('.bloco')).toHaveCount(0);

  await barra.getByRole('link', { name: 'Alertas' }).click();
  await expect(page).toHaveURL(/\/alertas$/);
  await expect(barra.getByRole('link', { name: 'Alertas' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await barra.getByRole('link', { name: 'Viagens' }).click();
  await expect(page).toHaveURL(/\/viagens/);

  await barra.getByRole('link', { name: 'Início' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });

  await barra.getByRole('button', { name: 'Mais' }).click();
  const mais = page.getByRole('dialog', { name: 'Mais' });
  await expect(mais).toBeVisible();
  await mais.getByRole('link', { name: 'Mapa' }).click();
  await expect(page).toHaveURL(/\/mapa/);
  await expect(mais).toBeHidden();

  // Mapa no celular (040, RN-12): a lista some e o painel ocupa a largura do mapa menos 32 px.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Onde está cada ônibus');
  await expect(page.locator('.lista')).toBeHidden();
  await page.goto('/mapa?onibus=1001');
  const gaveta = page.locator('.gaveta');
  await expect(gaveta.locator('mv-painel-do-onibus')).toContainText('1001');
  const caixa = await page.locator('.caixa-do-mapa').boundingBox();
  const painel = await gaveta.boundingBox();
  expect(Math.round(painel!.width)).toBe(Math.round(caixa!.width - 32));
});
