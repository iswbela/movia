import { Locator, Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function entrarComoEquipeNaHml(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await empresas.getByText('Homologação').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function estilo(local: Locator, propriedade: string): Promise<string> {
  return local.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), propriedade);
}

/** "0.18s, 0.18s, 0s" → o maior valor em milissegundos. */
function maiorDuracao(valor: string): number {
  return Math.max(...valor.split(',').map((v) => parseFloat(v) * (v.trim().endsWith('ms') ? 1 : 1000)));
}

const grupo = (page: Page, rotulo: string) => page.locator('aside nav button.grupo', { hasText: rotulo });
const painel = (page: Page) => page.locator('#painel-do-grupo');
const subitem = (page: Page, rotulo: string) => painel(page).getByRole('link', { name: rotulo, exact: true });
const menuDoSino = (page: Page) => page.locator('.menu-do-sino');

// Cada teste entra uma ou mais vezes, e a entrada sozinha pode levar 30 s.
test.describe.configure({ timeout: 150_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('057: submenus flutuantes (1440 × 900)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-1, CA-2, CA-3, CA-5 e CA-6: o painel do grupo abre ao lado, anima, fecha e anda pelo teclado', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    const operacao = grupo(page, 'Operação');
    const viagens = page.locator('aside nav a.item', { hasText: 'Viagens' });

    // CA-1: o painel à direita do menu, com o título e os subitens; Viagens não sai do lugar.
    const antes = (await viagens.boundingBox())!.y;
    await expect(painel(page)).toBeHidden();
    await operacao.click();
    await expect(painel(page)).toBeVisible();
    await expect(painel(page).locator('.titulo-do-painel')).toHaveText('Operação');
    await expect(painel(page).locator('a.subitem')).toHaveText(['Escala do dia', 'Fadiga', 'Ocorrências']);
    expect((await viagens.boundingBox())!.y).toBe(antes);
    const lateral = (await page.locator('aside.lateral').boundingBox())!;
    const caixa = (await painel(page).boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(lateral.x + lateral.width);
    expect(Math.abs(caixa.y - (await operacao.boundingBox())!.y)).toBeLessThan(1);

    // CA-2: a transição de abertura dura entre 150 e 200 ms.
    const duracao = maiorDuracao(await estilo(painel(page), 'transition-duration'));
    expect(duracao).toBeGreaterThanOrEqual(150);
    expect(duracao).toBeLessThanOrEqual(200);
    expect(await estilo(painel(page), 'transition-property')).toContain('transform');

    // CA-3: escolher "Escala do dia" navega e fecha.
    await subitem(page, 'Escala do dia').click();
    await expect(page).toHaveURL(/\/escala$/);
    await expect(painel(page)).toBeHidden();

    // CA-3: Esc fecha e devolve o foco a "Operação".
    await operacao.click();
    await expect(painel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(painel(page)).toBeHidden();
    await expect(operacao).toBeFocused();

    // CA-3: clicar fora fecha.
    await operacao.click();
    await expect(painel(page)).toBeVisible();
    await page.locator('main.conteudo').click({ position: { x: 600, y: 400 } });
    await expect(painel(page)).toBeHidden();

    // CA-5: Enter leva o foco a "Escala do dia"; seta para baixo a "Fadiga"; Tab fecha.
    await operacao.focus();
    await page.keyboard.press('Enter');
    await expect(subitem(page, 'Escala do dia')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(subitem(page, 'Fadiga')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(painel(page)).toBeHidden();
    await expect(operacao).toHaveAttribute('aria-expanded', 'false');

    // CA-6: em /fadiga, "Operação" fica destacado e "Fadiga" aparece marcado no painel.
    await page.goto('/fadiga');
    await expect(operacao).toHaveClass(/com-atual/);
    expect(await estilo(operacao, 'font-weight')).toBe('600');
    await operacao.click();
    await expect(subitem(page, 'Fadiga')).toHaveAttribute('aria-current', 'page');
  });

  test('CA-2: com "reduzir movimento", o painel abre sem deslocamento', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    expect(await estilo(painel(page), 'transform')).toBe('none');
    await grupo(page, 'Operação').click();
    await expect(painel(page)).toBeVisible();
    expect(await estilo(painel(page), 'transform')).toBe('none');
  });

  test('CA-4: com "Operação" aberto, "Plataforma" fecha um e abre o outro', async ({ page }) => {
    await entrarComoEquipeNaHml(page);
    await grupo(page, 'Operação').click();
    await expect(painel(page).locator('.titulo-do-painel')).toHaveText('Operação');
    await grupo(page, 'Plataforma').click();
    await expect(grupo(page, 'Operação')).toHaveAttribute('aria-expanded', 'false');
    await expect(grupo(page, 'Plataforma')).toHaveAttribute('aria-expanded', 'true');
    await expect(painel(page).locator('.titulo-do-painel')).toHaveText('Plataforma');
    await expect(painel(page).locator('a.subitem')).toHaveText(['Clientes', 'Perfis', 'Admins do sistema']);
  });
});

test.describe('057 CA-7: celular (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('o menu lateral não aparece e "Mais" continua listando os grupos', async ({ page }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await expect(page.locator('aside.lateral')).toBeHidden();
    await expect(painel(page)).toBeHidden();
    await page.getByRole('button', { name: 'Mais' }).click();
    const mais = page.getByRole('dialog', { name: 'Mais' });
    await expect(mais.locator('.grupo-mais', { hasText: 'Operação' })).toBeVisible();
    await expect(mais.getByRole('link', { name: 'Ocorrências' })).toBeVisible();
  });
});

test.describe('057 CA-8: respiro do logo', () => {
  test('na janela baixa, 32 px entre o último item e o logo; na alta, o logo no pé do menu', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await entrarComoEquipeNaHml(page);
    const lateral = page.locator('aside.lateral');
    await lateral.evaluate((e) => e.scrollTo(0, e.scrollHeight));
    const ultimo = (await page.locator('aside.lateral > nav > :last-child').boundingBox())!;
    const logo = (await page.locator('aside.lateral img.marca').boundingBox())!;
    expect(logo.y - (ultimo.y + ultimo.height)).toBeGreaterThanOrEqual(32);

    await page.setViewportSize({ width: 1440, height: 1200 });
    await lateral.evaluate((e) => e.scrollTo(0, 0));
    const caixa = (await lateral.boundingBox())!;
    const logoAlto = (await page.locator('aside.lateral img.marca').boundingBox())!;
    // No pé: só o respiro de baixo do menu (24 px) entre o logo e o fim da janela.
    expect(Math.round(caixa.y + caixa.height - (logoAlto.y + logoAlto.height))).toBe(24);
  });
});

test.describe('057: menu do sino', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-9, CA-11 e CA-14: abre sem navegar, mostra as mais urgentes, leva ao destino e anda pelo teclado', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    const sino = page.locator('header button.sino');
    await expect(sino).toHaveAttribute('aria-label', /Alertas: \d+/);
    const numero = (await sino.getAttribute('aria-label'))!.replace('Alertas: ', '');

    // CA-9: continua no Início, com "Notificações", o total do sino, até 10 linhas e o rodapé.
    await sino.click();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(menuDoSino(page)).toBeVisible();
    await expect(menuDoSino(page).locator('.titulo-do-sino')).toHaveText('Notificações');
    await expect(menuDoSino(page).locator('.total-do-sino')).toHaveText(numero);
    const linhas = menuDoSino(page).locator('.notificacao');
    await expect(linhas.first()).toBeVisible();
    expect(await linhas.count()).toBeLessThanOrEqual(10);
    await expect(linhas.first()).toHaveClass(/vencido/);
    await expect(linhas.first().locator('.selo-da-notificacao')).toHaveText(/^Venceu /);
    await expect(menuDoSino(page).locator('.rodape-do-sino').getByRole('menuitem', { name: 'Acessar notificações' })).toBeVisible();

    // CA-11: a linha de documento vencido de ônibus abre a ficha na aba Documentos e fecha o menu.
    const doOnibus = menuDoSino(page).locator('a.notificacao.vencido[href*="/onibus/"][href*="aba=documentos"]').first();
    const destino = (await doOnibus.getAttribute('href'))!;
    await doOnibus.click();
    await expect(page).toHaveURL(new RegExp(destino.replace(/[?]/g, '\\?') + '$'));
    await expect(menuDoSino(page)).toBeHidden();
    await expect(
      page.getByRole('navigation', { name: 'Seções da ficha' }).locator('[aria-current="page"]'),
    ).toContainText('Documentos');

    // CA-11: "Acessar notificações" abre /alertas.
    await sino.click();
    await menuDoSino(page).getByRole('menuitem', { name: 'Acessar notificações' }).click();
    await expect(page).toHaveURL(/\/alertas$/);
    await expect(menuDoSino(page)).toBeHidden();

    // CA-14: Enter no sino abre; Esc fecha e devolve o foco ao sino.
    await sino.focus();
    await page.keyboard.press('Enter');
    await expect(menuDoSino(page)).toBeVisible();
    await expect(linhas.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(linhas.nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menuDoSino(page)).toBeHidden();
    await expect(sino).toBeFocused();
  });

  test('CA-10: numa janela de 600 px, só a lista rola; cabeçalho e rodapé à vista', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.locator('header button.sino').click();
    const lista = menuDoSino(page).locator('.lista-do-sino');
    await expect(menuDoSino(page).locator('.notificacao')).toHaveCount(10);
    const rolagem = await lista.evaluate((e) => ({ total: e.scrollHeight, visivel: e.clientHeight }));
    expect(rolagem.total).toBeGreaterThan(rolagem.visivel);
    const menu = (await menuDoSino(page).boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual(600);
    await lista.evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await expect(menuDoSino(page).locator('.titulo-do-sino')).toBeInViewport();
    await expect(menuDoSino(page).getByRole('menuitem', { name: 'Acessar notificações' })).toBeInViewport();
  });

  test('CA-12: com a API falhando, a mensagem, "Tentar de novo" e o rodapé; sem alertas, "Nenhuma notificação agora."', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.route('**/api/alertas', (r) => r.fulfill({ status: 500, body: '{}' }));
    await page.locator('header button.sino').click();
    await expect(menuDoSino(page).getByText('Não foi possível carregar as notificações.')).toBeVisible();
    await expect(menuDoSino(page).getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await expect(menuDoSino(page).getByRole('menuitem', { name: 'Acessar notificações' })).toBeVisible();

    // Uma empresa sem alertas: a mesma resposta vazia que o servidor daria.
    await page.unroute('**/api/alertas');
    await page.route('**/api/alertas', (r) =>
      r.fulfill({ json: { criticoDias: 15, atencaoDias: 30, alertas: [] } }),
    );
    await menuDoSino(page).getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(menuDoSino(page).getByText('Nenhuma notificação agora.')).toBeVisible();
    await expect(menuDoSino(page).getByRole('menuitem', { name: 'Acessar notificações' })).toBeVisible();
  });

  test('CA-13: a manutenção não vê linha de documento de motorista', async ({ page }) => {
    await entrar(page, 'edson.pires@exemplo.com.br');
    await page.locator('header button.sino').click();
    await expect(menuDoSino(page).locator('.notificacao').first()).toBeVisible();
    await expect(menuDoSino(page).locator('a.notificacao[href*="/motoristas/"]')).toHaveCount(0);
  });
});
