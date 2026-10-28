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

async function salvar(page: Page, titulo: string) {
  const resposta = page.waitForResponse((r) => r.url().includes('/api/configuracoes/') && r.request().method() !== 'GET');
  await secao(page, titulo).getByRole('button', { name: 'Salvar' }).click();
  expect((await resposta).status()).toBe(200);
}

// Cada teste entra uma ou mais vezes, e a entrada sozinha pode levar 30 s.
test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

// 035 CA-2 e CA-4 (nome, telefone e logo) foram para o cadastro do cliente, do admin do sistema: e2e/plataforma.spec.ts.

test('035 CA-1 e CA-5: ?secao=prazos rola até os prazos, e as faixas 7 e 20 valem na tela Alertas', async ({ page }) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/alertas');
  await page.getByRole('link', { name: 'Configurar avisos' }).click();
  await expect(page).toHaveURL(/\/configuracoes\?secao=prazos$/);
  const prazos = secao(page, 'Prazos dos documentos');
  await expect(prazos).toBeInViewport();
  await expect(prazos.getByLabel('Crítico a partir de')).toHaveValue('15');
  await expect(prazos.getByLabel('Atenção a partir de')).toHaveValue('30');

  try {
    await prazos.getByLabel('Crítico a partir de').fill('7');
    await prazos.getByLabel('Atenção a partir de').fill('20');
    await expect(prazos.locator('.faixa.critico')).toHaveText('Crítico — vence em até 7 dias.');
    await salvar(page, 'Prazos dos documentos');
    // 056: o histórico é uma seção da lista.
    await page.getByRole('navigation', { name: 'Seções das configurações' }).getByRole('link', { name: /Histórico de alterações/ }).click();
    await expect(secao(page, 'Histórico de alterações').locator('.entrada').first()).toContainText(
      'Crítico a partir de: 15 → 7 dias',
    );

    await page.goto('/alertas');
    await expect(page.locator('.cartao-resumo.critico .sub')).toHaveText('até 7 dias');
    // As validades dos documentos da massa são datas fixas: qual documento muda de faixa depende do dia em que o
    // teste roda. O efeito em cada documento está em ConfiguracoesComOSeedTest (CA-5), com o relógio da massa.
    await expect(page.locator('.cartao-resumo.atencao .sub')).toHaveText('até 20 dias');
  } finally {
    await page.goto('/configuracoes?secao=prazos');
    const volta = secao(page, 'Prazos dos documentos');
    await volta.getByLabel('Crítico a partir de').fill('15');
    await volta.getByLabel('Atenção a partir de').fill('30');
    if (await volta.getByRole('button', { name: 'Salvar' }).isEnabled()) {
      await salvar(page, 'Prazos dos documentos');
    }
  }
});

test('035 CA-7: o diretor não vê Configurações nem "Configurar avisos", e o endereço mostra "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page.locator('aside nav')).not.toContainText('Configurações');
  await page.goto('/alertas');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('O que vence e o que precisa de atenção');
  await expect(page.getByRole('link', { name: 'Configurar avisos' })).toHaveCount(0);
  await page.goto('/configuracoes');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});

test('046 (056 RN-2): sem os dados da empresa; a lista das seções e a seção aberta lado a lado, alinhadas no topo e na base', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/configuracoes');
  await expect(secao(page, 'Prazos dos documentos')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dados da empresa' })).toHaveCount(0);
  const [lista, prazos] = await Promise.all([
    page.getByRole('navigation', { name: 'Seções das configurações' }).boundingBox(),
    secao(page, 'Prazos dos documentos').boundingBox(),
  ]);
  expect(Math.abs(lista!.y - prazos!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(lista!.y + lista!.height - (prazos!.y + prazos!.height))).toBeLessThanOrEqual(1);
  expect(lista!.x + lista!.width).toBeLessThanOrEqual(prazos!.x);
});

test.describe('035 CA-10: no celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a lista das seções vem primeiro, uma embaixo da outra (056: a seção abre em seguida)', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes');
    const itens = page.locator('.lista-de-secoes .item-secao');
    await expect(itens).toHaveCount(4);
    const caixas = await Promise.all([0, 1].map((i) => itens.nth(i).boundingBox()));
    expect(caixas[0]!.y + caixas[0]!.height).toBeLessThanOrEqual(caixas[1]!.y);
    for (const c of caixas) {
      expect(c!.width).toBeLessThanOrEqual(390);
    }
  });
});
