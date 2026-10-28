import { Page, expect, test } from '@playwright/test';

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

const secao = (page: Page, titulo: string) =>
  page.locator('section.secao', { has: page.getByRole('heading', { name: titulo }) });
const lista = (page: Page) => page.getByRole('navigation', { name: 'Seções das configurações' });
const itemDaLista = (page: Page, titulo: string) => lista(page).getByRole('link', { name: new RegExp(titulo) });
const pergunta = (page: Page) => page.locator('mv-confirmar-descarte');

async function salvarPrazos(page: Page) {
  const resposta = page.waitForResponse(
    (r) => r.url().includes('/api/configuracoes/prazos') && r.request().method() === 'PUT',
  );
  await secao(page, 'Prazos dos documentos').getByRole('button', { name: 'Salvar' }).click();
  return resposta;
}

/** Volta os prazos da massa (15 e 30), para os outros testes. */
async function voltarPrazos(page: Page) {
  await page.goto('/configuracoes?secao=prazos');
  const prazos = secao(page, 'Prazos dos documentos');
  await prazos.getByLabel('Crítico a partir de').fill('15');
  await prazos.getByLabel('Atenção a partir de').fill('30');
  if (await prazos.getByRole('button', { name: 'Salvar' }).isEnabled()) {
    expect((await salvarPrazos(page)).status()).toBe(200);
  }
}

// Cada teste entra uma ou mais vezes, e a entrada sozinha pode levar 30 s.
test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('056: Configurações redesenhada (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-2 e CA-9: a lista das 4 seções com Prazos aberta, a seção no endereço e a engrenagem no menu', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    // CA-9: o item do menu lateral usa a engrenagem.
    await expect(page.locator('aside nav a.item[href="/configuracoes"] path.engrenagem')).toBeVisible();
    await page.locator('aside nav a.item', { hasText: 'Configurações' }).click();
    await expect(lista(page).locator('.item-secao')).toHaveCount(4);
    await expect(lista(page).locator('.titulo-do-item')).toHaveText([
      'Prazos dos documentos',
      'Manutenção preventiva',
      'Jornada dos motoristas',
      'Histórico de alterações',
    ]);
    await expect(page.locator('section.secao h2')).toHaveText(['Prazos dos documentos']);

    await itemDaLista(page, 'Jornada dos motoristas').click();
    await expect(page).toHaveURL(/\/configuracoes\?secao=jornada$/);
    await expect(page.locator('section.secao h2')).toHaveText(['Jornada dos motoristas']);

    await page.goto('/configuracoes?secao=preventiva');
    await expect(page.locator('section.secao h2')).toHaveText(['Manutenção preventiva']);
  });

  test('CA-3 e CA-6: salvar mostra o aviso, desabilita os botões, vale no Alertas e entra no histórico', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes?secao=prazos');
    const prazos = secao(page, 'Prazos dos documentos');
    const salvar = prazos.getByRole('button', { name: 'Salvar' });
    const descartar = prazos.getByRole('button', { name: 'Descartar' });
    try {
      await expect(salvar).toBeDisabled();
      await expect(descartar).toBeDisabled();
      await prazos.getByLabel('Crítico a partir de').fill('10');
      await expect(prazos.getByText('Alterações não salvas')).toBeVisible();
      await expect(salvar).toBeEnabled();
      await expect(descartar).toBeEnabled();
      // Botões do revamp: canto de 10 px; "Salvar" vermelho.
      expect(await salvar.evaluate((e) => getComputedStyle(e).borderRadius)).toBe('10px');
      expect(await salvar.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(225, 29, 46)');

      expect((await salvarPrazos(page)).status()).toBe(200);
      await expect(page.locator('mv-avisos .aviso')).toContainText('Prazos dos documentos salva.');
      await expect(salvar).toBeDisabled();
      await expect(descartar).toBeDisabled();

      // CA-6: a primeira entrada do histórico.
      await itemDaLista(page, 'Histórico de alterações').click();
      const primeira = secao(page, 'Histórico de alterações').locator('.entrada').first();
      await expect(primeira.locator('.secao-da-entrada')).toHaveText('Prazos dos documentos');
      await expect(primeira.locator('.quem')).toContainText('Marcela Bastos');
      await expect(primeira.locator('.o-que')).toHaveText('Crítico a partir de: 15 → 10 dias');

      // O Alertas passa a usar 10 dias.
      await page.goto('/alertas');
      await expect(page.locator('.cartao-resumo.critico .sub')).toHaveText('até 10 dias');
    } finally {
      await voltarPrazos(page);
    }
  });

  test('CA-4: "Descartar" volta a 15; sair com mudança pergunta, "Continuar editando" fica, "Descartar" sai', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes?secao=prazos');
    const prazos = secao(page, 'Prazos dos documentos');
    const critico = prazos.getByLabel('Crítico a partir de');

    await critico.fill('10');
    await prazos.getByRole('button', { name: 'Descartar' }).click();
    await expect(critico).toHaveValue('15');

    // Outra seção.
    await critico.fill('12');
    await itemDaLista(page, 'Manutenção preventiva').click();
    await expect(pergunta(page)).toContainText('Descartar as alterações de Prazos dos documentos?');
    await pergunta(page).getByRole('button', { name: 'Continuar editando' }).click();
    await expect(pergunta(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/configuracoes\?secao=prazos$/);
    await expect(critico).toHaveValue('12');

    // Outra tela do menu.
    await page.locator('aside nav a.item', { hasText: 'Ônibus' }).click();
    await expect(pergunta(page)).toContainText('Descartar as alterações de Prazos dos documentos?');
    await pergunta(page).getByRole('button', { name: 'Descartar' }).click();
    await expect(page).toHaveURL(/\/onibus$/);

    // Nada foi gravado.
    await page.goto('/configuracoes?secao=prazos');
    await expect(secao(page, 'Prazos dos documentos').getByLabel('Crítico a partir de')).toHaveValue('15');
  });

  test('CA-5: a mensagem de campo da 035 sem gravar; com duas abas, o 409 com "Recarregar"', async ({ page, context }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes?secao=prazos');
    const prazos = secao(page, 'Prazos dos documentos');
    let gravou = false;
    page.on('request', (r) => {
      if (r.url().includes('/api/configuracoes/prazos') && r.method() === 'PUT') {
        gravou = true;
      }
    });
    await prazos.getByLabel('Crítico a partir de').fill('40');
    await prazos.getByRole('button', { name: 'Salvar' }).click();
    await expect(prazos.locator('.erro-do-campo')).toHaveText('O prazo crítico precisa ser menor que o de atenção.');
    expect(gravou).toBe(false);
    await prazos.getByRole('button', { name: 'Descartar' }).click();

    const outra = await context.newPage();
    try {
      await outra.goto('/configuracoes?secao=prazos');
      const naOutra = secao(outra, 'Prazos dos documentos');
      await expect(naOutra.getByLabel('Crítico a partir de')).toHaveValue('15');

      await prazos.getByLabel('Crítico a partir de').fill('12');
      expect((await salvarPrazos(page)).status()).toBe(200);

      await naOutra.getByLabel('Crítico a partir de').fill('11');
      expect((await salvarPrazos(outra)).status()).toBe(409);
      await expect(naOutra.locator('.falha')).toContainText('alteradas por outra pessoa');
      await naOutra.getByRole('button', { name: 'Recarregar' }).click();
      await expect(naOutra.getByLabel('Crítico a partir de')).toHaveValue('12');
    } finally {
      await outra.close();
      await voltarPrazos(page);
    }
  });

  test('CA-8: o diretor vê "Acesso não autorizado" e a API responde 403', async ({ page }) => {
    await entrar(page, 'diretor.lessa@exemplo.com.br');
    await page.goto('/configuracoes');
    await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
    expect((await page.request.get('/api/configuracoes')).status()).toBe(403);
  });

  test('CA-8: a equipe Movia acessa', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
    await page.getByLabel('Senha', { exact: true }).fill(SENHA);
    await page.getByRole('button', { name: 'Entrar' }).click();
    const empresas = page.getByRole('dialog', { name: 'Selecione a empresa' });
    await empresas.getByText('Homologação').click();
    await empresas.getByRole('button', { name: 'Acessar' }).click();
    await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
    await page.goto('/configuracoes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Configurações');
    await expect(lista(page).locator('.item-secao')).toHaveCount(4);
  });
});

test.describe('056 CA-7: celular (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a lista primeiro; a seção abre com "Voltar" e os botões à vista no pé', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes');
    await expect(lista(page)).toBeVisible();
    await expect(page.locator('section.secao')).toBeHidden();

    await itemDaLista(page, 'Jornada dos motoristas').click();
    await expect(page).toHaveURL(/\?secao=jornada$/);
    await expect(secao(page, 'Jornada dos motoristas')).toBeVisible();
    await expect(lista(page)).toBeHidden();
    await expect(page.getByRole('link', { name: 'Voltar' })).toBeVisible();
    const salvar = secao(page, 'Jornada dos motoristas').getByRole('button', { name: 'Salvar' });
    await expect(salvar).toBeInViewport();
    // Acima da barra inferior do celular.
    const barra = (await page.getByRole('navigation', { name: 'Menu do celular' }).boundingBox())!;
    const botao = (await salvar.boundingBox())!;
    expect(botao.y + botao.height).toBeLessThanOrEqual(barra.y);

    await page.getByRole('link', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(/\/configuracoes$/);
    await expect(lista(page)).toBeVisible();
  });
});
