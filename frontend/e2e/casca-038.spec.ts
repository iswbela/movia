import { Locator, Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** Cores do design (038), como o navegador as devolve. */
const VERMELHO_CLARO = 'rgb(253, 236, 234)';
// Texto vermelho sobre o vermelho-claro: o tom de hover da marca, #C8152A (contraste AA).
const VERMELHO_DO_TEXTO = 'rgb(200, 21, 42)';
const CINZA_DO_TOPO = 'rgb(245, 246, 248)';
const GRAFITE = 'rgb(36, 34, 31)';
// Menu lateral escuro: texto cinza-claro e o grupo aberto em branco.
const TEXTO_DO_MENU = 'rgb(201, 204, 210)';
const BRANCO = 'rgb(255, 255, 255)';
const SETA = 'rgb(138, 137, 134)';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function estilo(local: Locator, propriedade: string): Promise<string> {
  return local.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), propriedade);
}

const cabecalhoDoGrupo = (page: Page, rotulo: string) =>
  page.locator('aside button.grupo', { hasText: rotulo });

// Cada teste entra uma ou mais vezes, e a entrada sozinha pode levar 30 s.
test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('038: casca fiel ao design (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-1, CA-2, CA-3, CA-4 e CA-7: topo, sino, grupo e usuário como no design', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    const topo = page.locator('header.topo');
    const avisar = topo.locator('button.avisar');
    // 057: o sino virou botão, que abre o menu das notificações.
    const sino = topo.locator('button.sino');
    const usuario = topo.locator('button.usuario');

    // CA-1: pílula vermelho-clara, texto e ícone vermelhos, 700, 44 px; 16 px entre os itens.
    await expect(avisar).toHaveText('Reportar um problema');
    expect(await estilo(avisar, 'background-color')).toBe(VERMELHO_CLARO);
    expect(await estilo(avisar, 'color')).toBe(VERMELHO_DO_TEXTO);
    expect(await estilo(avisar, 'font-weight')).toBe('700');
    expect(await estilo(avisar.locator('svg'), 'color')).toBe(VERMELHO_DO_TEXTO);
    const [a, s, u] = await Promise.all([avisar, sino, usuario].map((l) => l.boundingBox()));
    expect(a!.height).toBe(44);
    expect(Math.round(s!.x - (a!.x + a!.width))).toBe(16);
    expect(Math.round(u!.x - (s!.x + s!.width))).toBe(16);
    await expect(page.getByText('Buscar no sistema')).toHaveCount(0);

    // CA-7: nada de demonstração.
    for (const texto of [
      'Reiniciar demo',
      'Relógio da demo',
      'dados de exemplo',
      'Precisa de ajuda?',
    ]) {
      await expect(page.getByText(texto)).toHaveCount(0);
    }

    // CA-2: sino cinza com o ícone escuro no Início.
    expect(await estilo(sino, 'background-color')).toBe(CINZA_DO_TOPO);
    expect(await estilo(sino.locator('svg'), 'color')).toBe(GRAFITE);

    // CA-4: avatar grafite de 40 px, nome em negrito, perfil abaixo e a seta cinza.
    const avatar = usuario.locator('.avatar');
    await expect(avatar).toHaveText('SL');
    expect(await estilo(avatar, 'background-color')).toBe(GRAFITE);
    expect((await avatar.boundingBox())!.width).toBe(40);
    await expect(usuario.locator('.usuario-nome')).toHaveText('Sr. Lessa');
    expect(await estilo(usuario.locator('.usuario-nome'), 'font-weight')).toBe('700');
    await expect(usuario.locator('.usuario-perfil')).toHaveText('Diretor');
    expect(await estilo(usuario.locator('.usuario-seta'), 'color')).toBe(SETA);

    // CA-3: no Início, Operação fechado e igual aos outros itens (042: sem o grupo "Cadastros").
    const operacao = cabecalhoDoGrupo(page, 'Operação');
    await expect(operacao).toHaveAttribute('aria-expanded', 'false');
    expect(await estilo(operacao, 'font-weight')).toBe('400');
    expect(await estilo(operacao, 'color')).toBe(TEXTO_DO_MENU);

    // Aberto pelo teclado, sem a página atual dentro: continua 400.
    await operacao.focus();
    await page.keyboard.press('Enter');
    await expect(operacao).toHaveAttribute('aria-expanded', 'true');
    expect(await estilo(operacao, 'font-weight')).toBe('400');

    // Em Operação › Ocorrências (057: pelo painel flutuante, que fecha ao navegar): 600 e branco, com
    // "Ocorrências" atual no painel.
    await page.locator('#painel-do-grupo a.subitem', { hasText: 'Ocorrências' }).click();
    await expect(page).toHaveURL(/\/ocorrencias$/);
    await expect(operacao).toHaveAttribute('aria-expanded', 'false');
    expect(await estilo(operacao, 'font-weight')).toBe('600');
    expect(await estilo(operacao, 'color')).toBe(BRANCO);
    await operacao.click();
    await expect(page.locator('#painel-do-grupo a.subitem', { hasText: 'Ocorrências' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.keyboard.press('Escape');
    expect(await estilo(sino, 'background-color')).toBe(CINZA_DO_TOPO);

    // 042 CA-3: Ônibus no primeiro nível, marcado. Menu escuro (out/2026): fundo #C8152A e texto branco.
    await page.locator('aside a.item', { hasText: 'Ônibus' }).click();
    await expect(page).toHaveURL(/\/onibus$/);
    const onibus = page.locator('aside a.item', { hasText: 'Ônibus' });
    await expect(onibus).toHaveAttribute('aria-current', 'page');
    expect(await estilo(onibus, 'background-color')).toBe(VERMELHO_DO_TEXTO);
    expect(await estilo(onibus, 'color')).toBe(BRANCO);

    // CA-2: na tela de Alertas, o sino fica vermelho-claro.
    await page.locator('aside a.item', { hasText: 'Alertas' }).click();
    await expect(page).toHaveURL(/\/alertas$/);
    await expect(sino).toHaveClass(/na-tela/);
    expect(await estilo(sino, 'background-color')).toBe(VERMELHO_CLARO);

    // Volta ao Início: Operação fecha e perde o destaque.
    await page.locator('aside a.item', { hasText: 'Início' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(operacao).toHaveAttribute('aria-expanded', 'false');
    expect(await estilo(operacao, 'font-weight')).toBe('400');

    // CA-1: o clique abre o "Reportar um problema" da 016b.
    await avisar.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#mv-titulo-avisar')).toBeVisible();
  });

  test('CA-4: a administradora vê "MB", "Marcela Bastos" e "Admin da empresa"', async ({
    page,
  }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    const usuario = page.locator('header button.usuario');
    await expect(usuario.locator('.avatar')).toHaveText('MB');
    await expect(usuario.locator('.usuario-nome')).toHaveText('Marcela Bastos');
    await expect(usuario.locator('.usuario-perfil')).toHaveText('Admin da empresa');
    await usuario.click();
    await expect(page.locator('.menu-empresa')).toContainText('HML · Homologação');
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test.describe('038 CA-8: 1280×800 e teclado', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('sem rolagem de lado, menu fixo e foco visível em "Reportar um problema", sino e usuário', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.waitForLoadState('networkidle');
    const larguras = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      tela: document.documentElement.clientWidth,
    }));
    expect(larguras.pagina).toBeLessThanOrEqual(larguras.tela);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    // Menos de 1 px: o navegador arredonda a rolagem em meio pixel.
    expect(Math.abs((await page.locator('aside.lateral').boundingBox())!.y)).toBeLessThan(1);

    // Depois do último item do menu, o Tab passa por "Reportar um problema", o sino e o usuário.
    // O último item do diretor é Relatórios (Configurações é só do administrador, 035; 042).
    await page.locator('aside nav a.item', { hasText: 'Relatórios' }).focus();
    for (const seletor of ['header .avisar', 'header .sino', 'header .usuario']) {
      await page.keyboard.press('Tab');
      const alvo = page.locator(seletor);
      await expect(alvo).toBeFocused();
      expect(await estilo(alvo, 'outline-style')).toBe('solid');
    }
  });
});

test.describe('038 CA-9: celular', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('a barra inferior e o "Mais" continuam; "Reportar um problema" e o sino com as cores do topo', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await expect(page.getByRole('navigation', { name: 'Menu do celular' })).toBeVisible();
    const avisar = page.locator('header .avisar');
    expect(await estilo(avisar, 'background-color')).toBe(VERMELHO_CLARO);
    expect(await estilo(avisar, 'color')).toBe(VERMELHO_DO_TEXTO);
    expect(await estilo(page.locator('header .sino'), 'background-color')).toBe(CINZA_DO_TOPO);

    await page.getByRole('button', { name: 'Mais' }).click();
    await expect(page.getByRole('dialog', { name: 'Mais' })).toBeVisible();
    await page.getByRole('button', { name: 'Fechar' }).click();

    await page
      .getByRole('navigation', { name: 'Menu do celular' })
      .getByRole('link', { name: 'Alertas' })
      .click();
    await expect(page).toHaveURL(/\/alertas$/);
    expect(await estilo(page.locator('header .sino'), 'background-color')).toBe(VERMELHO_CLARO);
  });
});

test('038 CA-6 (042 CA-2): tráfego e manutenção com os itens do perfil; o cliente sem a casca', async ({
  page,
}) => {
  const itens = () =>
    page
      .locator('aside nav > .item')
      .evaluateAll((els) =>
        els.map((e) => (e.querySelector('.rotulo')?.childNodes[0]?.textContent ?? '').trim()),
      );

  await entrar(page, 'julio.ramos@exemplo.com.br');
  expect(await itens()).toEqual([
    'Início',
    'Operação',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    'Operadores',
    'Clientes e linhas',
    'Relatórios',
  ]);
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await entrar(page, 'edson.pires@exemplo.com.br');
  expect(await itens()).toEqual(['Início', 'Operação', 'Alertas', 'Ônibus', 'Manutenção']);
  // Sem separador sobrando no fim (042 CA-2).
  await expect(page.locator('aside nav .separador')).toHaveCount(0);
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel('E-mail').fill('renata.duarte@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible({
    timeout: ENTRADA,
  });
  await expect(page.locator('aside')).toHaveCount(0);
});
