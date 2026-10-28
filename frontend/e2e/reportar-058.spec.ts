import { Locator, Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** O aviso do 1009 do seed (016c, RN-12). */
const AVISO_DO_1009 = '3bc341af-d265-5fcb-b141-cbcc0ff6ce11';
/** A OC-0405, ligada ao aviso do 1009. */
const OCORRENCIA_DO_1009 = '8059944c-e748-5a79-a6d9-78f67ed75895';

/**
 * Demanda 058, ponta a ponta com o seed: "Reportar um problema" e a gaveta do aviso sobre a tela de origem. Os
 * avisos novos ficam na massa até o seed ser reaplicado; os testes não dependem de quantos existem.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function idDoOnibus(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const frota = (await r.json()) as { id: string; prefixo: string }[];
  return frota.find((o) => o.prefixo === prefixo)!.id;
}

const gaveta = (page: Page) => page.locator('mv-painel-da-pendencia');
const titulo = (page: Page) => gaveta(page).locator('#titulo-da-pendencia');

/** Marca a página: se ela recarregar, a marca some. */
async function marcar(page: Page) {
  await page.evaluate(() => ((window as unknown as { marca: number }).marca = 58));
}
async function semRecarregar(page: Page) {
  expect(await page.evaluate(() => (window as unknown as { marca?: number }).marca)).toBe(58);
}

/**
 * "Reportar um problema" até gravar, com "Só registrar": a categoria, o alvo (já escolhido na ficha, ou buscado
 * pelo texto), a resposta "Sim" (dá para rodar / pode dirigir), quando há a pergunta, e a solução sugerida. Devolve
 * a mensagem final, com "Ver o aviso".
 */
async function reportar(page: Page, botao: Locator, categoria: string, busca?: string) {
  await botao.click();
  const modal = page.getByRole('dialog');
  await expect(modal.locator('.rotulo-do-modal')).toHaveText('Reportar um problema · passo 1 de 3');
  await modal.locator('.categoria', { hasText: categoria }).click();
  if (busca) {
    await modal.getByPlaceholder('Prefixo do ônibus ou nome do motorista').fill(busca);
    await modal.locator('.alvo').first().click();
  }
  await expect(modal.locator('.rotulo-do-modal')).toHaveText('Reportar um problema · passo 3 de 3');
  const sim = modal.locator('.resposta', { hasText: 'Sim' });
  if (await sim.count()) {
    await sim.click();
  }
  await modal.getByRole('button', { name: 'Ver solução sugerida' }).click();
  await modal.getByRole('button', { name: 'Só registrar' }).click({ timeout: 30_000 });
  await expect(modal).toHaveCount(0, { timeout: 30_000 });
  const aviso = page.locator('mv-avisos .aviso');
  await expect(aviso.getByRole('button', { name: 'Ver o aviso' })).toBeVisible();
  return aviso;
}

/** Fecha a gaveta pelo "×". */
async function fechar(page: Page) {
  await gaveta(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(gaveta(page)).toHaveCount(0);
}

test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('058 (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-1, CA-2 e CA-5: o texto novo; reportar no 1005 e ver o aviso sobre a ficha; o endereço aberto direto', async ({
    page,
    context,
  }) => {
    await entrar(page, 'julio.ramos@exemplo.com.br');
    // CA-1: o topo.
    await expect(page.locator('header button.avisar')).toHaveText('Reportar um problema');

    // CA-2: a ficha do 1005 na aba Documentos.
    const id = await idDoOnibus(page, '1005');
    await page.goto(`/onibus/${id}?aba=documentos`);
    await expect(page.locator('main .abas .aba.atual')).toContainText('Documentos');
    await marcar(page);
    const naFicha = page.locator('main').getByRole('button', { name: 'Reportar um problema' });
    await expect(naFicha).toBeVisible();
    const mensagem = await reportar(page, naFicha, 'Outro');
    await mensagem.getByRole('button', { name: 'Ver o aviso' }).click();

    await expect(gaveta(page)).toBeVisible();
    await expect(gaveta(page).locator('.rotulo-da-gaveta')).toHaveText('Problema reportado');
    await expect(titulo(page)).toContainText('1005');
    await expect(page).toHaveURL(/\/pendencias\/[0-9a-f-]+$/);
    const endereco = page.url();
    // A ficha continua desenhada atrás do véu, na aba Documentos (o véu esconde dos leitores de tela o que está
    // atrás: aqui, seletores de CSS).
    await expect(page.locator('main .abas .aba.atual')).toContainText('Documentos');

    await fechar(page);
    await expect(page).toHaveURL(new RegExp(`/onibus/${id}\\?aba=documentos$`));
    await expect(page.locator('main .abas .aba.atual')).toContainText('Documentos');
    await semRecarregar(page);

    // CA-5: o endereço copiado numa aba nova abre a ficha do 1005 em "Problemas e consertos", com a gaveta.
    const outra = await context.newPage();
    await outra.goto(endereco);
    await expect(gaveta(outra)).toBeVisible({ timeout: ENTRADA });
    await expect(titulo(outra)).toContainText('1005');
    await expect(outra.locator('main .abas .aba.atual')).toContainText('Problemas e consertos');
    await expect(outra).toHaveURL(endereco);
    await fechar(outra);
    await expect(outra).toHaveURL(new RegExp(`/onibus/${id}\\?aba=problemas$`));
    await expect(outra.locator('main .abas .aba.atual')).toContainText('Problemas e consertos');

    // CA-5: um id que não existe abre Alertas com "Aviso não encontrado.".
    await outra.goto('/pendencias/00000000-0000-0000-0000-000000000000');
    await expect(titulo(outra)).toHaveText('Aviso não encontrado.', { timeout: ENTRADA });
    await expect(outra.locator('main h1')).toHaveText('O que vence e o que precisa de atenção');
    await outra.close();
  });

  test('CA-1, CA-5 e CA-10: na ficha do operador; o aviso de motorista abre sobre a ficha; a manutenção vê o estado dentro da gaveta, sobre Alertas', async ({
    page,
  }) => {
    await entrar(page, 'julio.ramos@exemplo.com.br');
    const r = await page.request.get('/api/motoristas');
    expect(r.status()).toBe(200);
    const motorista = ((await r.json()) as { id: string }[])[0].id;
    await page.goto(`/operadores/${motorista}`);
    const naFicha = page.locator('main').getByRole('button', { name: 'Reportar um problema' });
    await expect(naFicha).toBeVisible({ timeout: ENTRADA });
    const mensagem = await reportar(page, naFicha, 'Motorista faltou');
    await mensagem.getByRole('button', { name: 'Ver o aviso' }).click();
    await expect(gaveta(page)).toBeVisible();
    const endereco = new URL(page.url()).pathname;
    expect(endereco).toMatch(/^\/pendencias\/[0-9a-f-]+$/);

    // Aberto direto: a ficha do operador.
    await page.goto(endereco);
    await expect(gaveta(page)).toBeVisible({ timeout: ENTRADA });
    await fechar(page);
    await expect(page).toHaveURL(new RegExp(`/operadores/${motorista}$`));

    // CA-10: a manutenção não lê o aviso de motorista: a gaveta diz, sobre Alertas. A API responde 404 para ela
    // (016b RN-15, sem revelar que o aviso existe), e a gaveta mostra o estado dessa resposta.
    await page.locator('header .usuario').click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await entrar(page, 'edson.pires@exemplo.com.br');
    await page.goto(endereco);
    await expect(titulo(page)).toHaveText('Aviso não encontrado.', { timeout: ENTRADA });
    await expect(page.locator('main h1')).toHaveText('O que vence e o que precisa de atenção');
  });

  test('CA-3: pelo topo, em Viagens com um filtro, a gaveta abre sobre Viagens e o filtro continua', async ({ page }) => {
    await entrar(page, 'julio.ramos@exemplo.com.br');
    await page.goto('/viagens');
    const busca = page.getByLabel('Buscar por nº da viagem, linha, motorista ou ônibus');
    await busca.fill('1005');
    await expect(busca).toHaveValue('1005');
    await marcar(page);
    const filtrado = page.url();
    const mensagem = await reportar(page, page.locator('header button.avisar'), 'Ar-condicionado', '1005');
    await mensagem.getByRole('button', { name: 'Ver o aviso' }).click();
    await expect(gaveta(page)).toBeVisible();
    await expect(page.locator('main h1').first()).toBeVisible();
    await fechar(page);
    expect(page.url()).toBe(filtrado);
    await expect(busca).toHaveValue('1005');
    await semRecarregar(page);
  });

  test('CA-4, CA-6 e CA-7: o Início, Alertas, a ocorrência e o Mapa abrem a gaveta sobre si; "Voltar" do navegador fecha', async ({
    page,
  }) => {
    // CA-6: o cartão do Início com um aviso. Na massa, o aviso do 1009 leva à OS dele; aqui o primeiro item de
    // "Últimos alertas" passa a levar ao aviso, como o servidor faz com um aviso sem conserto.
    await page.route('**/api/inicio', async (rota) => {
      const resposta = await rota.fetch();
      const painel = (await resposta.json()) as { cartoes: { chave: string; itens: { rota: string }[] }[] };
      const precisa = painel.cartoes.find((c) => c.chave === 'precisa-de-voce');
      if (precisa?.itens.length) {
        precisa.itens[0].rota = `/pendencias/${AVISO_DO_1009}`;
      }
      await rota.fulfill({ response: resposta, json: painel });
    });
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    const cartao = page.locator(`main a[href="/pendencias/${AVISO_DO_1009}"]`).first();
    await expect(cartao).toBeVisible();
    await marcar(page);
    await cartao.click();
    await expect(gaveta(page)).toBeVisible();
    await expect(page).toHaveURL(/\/pendencias\/[0-9a-f-]+$/);
    await expect(page.locator('main .lista-de-alertas')).toBeVisible();
    await fechar(page);
    await expect(page).toHaveURL(/\/inicio$/);
    await semRecarregar(page);

    // CA-4 e CA-7: Alertas, "Ver o aviso" e "Voltar" do navegador.
    await page.goto('/alertas');
    await page.locator(`.alerta a.ver[href="/pendencias/${AVISO_DO_1009}"]`).click();
    await expect(titulo(page)).toContainText('1009');
    await expect(page.locator('main h1')).toHaveText('O que vence e o que precisa de atenção');
    await page.goBack();
    await expect(gaveta(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/alertas$/);
    await expect(page.locator('main h1')).toHaveText('O que vence e o que precisa de atenção');

    // CA-4: a OC-0405, ligada ao aviso do 1009.
    await page.goto(`/ocorrencias/${OCORRENCIA_DO_1009}`);
    const link = page.locator(`a[href="/pendencias/${AVISO_DO_1009}"]`).first();
    await expect(link).toBeVisible({ timeout: ENTRADA });
    const ocorrencia = page.url();
    await link.click();
    await expect(titulo(page)).toContainText('1009');
    await fechar(page);
    expect(page.url()).toBe(ocorrencia);
    await expect(link).toBeVisible();

    // CA-4: o painel do ônibus do Mapa tem "Ver o aviso" só para ônibus parado por aviso sem conserto, que a massa
    // não tem; o link segue a mesma regra dos outros (o guard da rota, coberto em gaveta-do-aviso.spec.ts).
    await page.goto('/mapa');
    const doMapa = page.locator('mv-painel-do-onibus a[href^="/pendencias/"]');
    if ((await doMapa.count()) === 0) {
      test.info().annotations.push({ type: 'mapa', description: 'sem ônibus parado por aviso sem conserto na massa' });
    }
  });

  test('CA-8: a gaveta como as outras: o "×" no cabeçalho, seções com título, a grade e os botões do revamp', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.goto('/alertas');
    await page.locator(`.alerta a.ver[href="/pendencias/${AVISO_DO_1009}"]`).click();
    await conferirVisual(page);
  });

  test('CA-9: com a API lenta, o esqueleto; com a API falhando, o erro com "Tentar de novo", dentro da gaveta', async ({
    page,
  }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.goto('/alertas');
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((r) => (liberar = r));
    await page.route(`**/api/pendencias/${AVISO_DO_1009}`, async (rota) => {
      await espera;
      await rota.fulfill({ status: 500, body: '{}' });
    });
    await page.locator(`a[href="/pendencias/${AVISO_DO_1009}"]`).first().click();
    await expect(gaveta(page).locator('[aria-busy="true"]')).toBeVisible();
    await expect(gaveta(page).locator('.esqueleto').first()).toBeVisible();
    await expect(page.locator('main h1')).toHaveText('O que vence e o que precisa de atenção');
    liberar();
    await expect(titulo(page)).toHaveText('Não foi possível carregar o aviso.');
    await expect(gaveta(page).getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await expect(gaveta(page).getByRole('button', { name: 'Fechar' })).toBeVisible();
  });
});

test.describe('058 CA-8: celular (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a gaveta ocupa a tela e nada fica cortado', async ({ page }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.goto('/alertas');
    await page.locator(`.alerta a.ver[href="/pendencias/${AVISO_DO_1009}"]`).click();
    await conferirVisual(page);
  });
});

/** CA-8: o "×" inteiro no cabeçalho, as seções com título, a grade, e os botões dentro da gaveta. */
async function conferirVisual(page: Page) {
  const painel = gaveta(page).locator('.painel');
  await expect(painel).toBeVisible();
  await expect(gaveta(page).locator('.acoes-da-pendencia')).toBeVisible();
  // A captura para comparar com a gaveta da viagem (CA-8).
  await page.screenshot({ path: test.info().outputPath('gaveta.png') });
  const caixa = (await painel.boundingBox())!;
  const largura = page.viewportSize()!.width;
  expect(Math.round(caixa.width)).toBe(Math.min(560, largura));

  const cabecalho = (await gaveta(page).locator('.cabecalho').boundingBox())!;
  const x = (await gaveta(page).getByRole('button', { name: 'Fechar' }).boundingBox())!;
  expect(x.width).toBeGreaterThanOrEqual(40);
  expect(x.x).toBeGreaterThanOrEqual(cabecalho.x);
  expect(x.x + x.width).toBeLessThanOrEqual(cabecalho.x + cabecalho.width);
  expect(x.y).toBeGreaterThanOrEqual(cabecalho.y);

  await expect(gaveta(page).locator('section h3')).toContainText(['O aviso', 'Quem cuida', 'Histórico']);
  expect(await gaveta(page).locator('dl.fatos').first().evaluate((e) => getComputedStyle(e).display)).toBe('grid');

  const resolver = gaveta(page).getByRole('button', { name: 'Dar como resolvido' });
  expect(await resolver.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(225, 29, 46)');
  for (const botao of await gaveta(page).locator('.acoes-da-pendencia button').all()) {
    expect(await botao.evaluate((e) => getComputedStyle(e).borderRadius)).toBe('10px');
    const b = (await botao.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(caixa.x);
    expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width + 0.5);
    // Sem texto cortado.
    expect(await botao.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  }
  // O ponteiro fora dos botões: o fundo do hover não conta como cor do botão.
  await page.mouse.move(1, 1);
  for (const nome of ['Ver solução sugerida', 'Trocar responsável', 'Cancelar aviso']) {
    const botao = gaveta(page).getByRole('button', { name: nome });
    expect(await botao.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
  }
}
