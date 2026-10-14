import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** Um PNG fictício de 1×1 (gerado aqui; nenhum logo real no repositório). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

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

test('035 CA-1, CA-2 e CA-4: a administradora muda nome, telefone e logo, e o menu acompanha', async ({ page }) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.locator('aside nav').getByRole('link', { name: 'Configurações' }).click();
  await expect(page).toHaveURL(/\/configuracoes$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Configurações');
  const empresa = secao(page, 'Dados da empresa');
  await expect(empresa.getByLabel('Nome da empresa')).toHaveValue('Irmãos Lessa');
  await expect(empresa.locator('.somente-leitura')).toHaveText('IML');
  await expect(page.locator('aside .empresa .selo')).toHaveText('IML');

  try {
    // CA-2: nome e telefone; o alto do menu muda sem recarregar.
    await empresa.getByLabel('Nome da empresa').fill('Irmãos Lessa Transportes');
    await empresa.getByLabel('Telefone para dúvidas dos motoristas').pressSequentially('3133334444');
    await expect(empresa.getByLabel('Telefone para dúvidas dos motoristas')).toHaveValue('(31) 3333-4444');
    await salvar(page, 'Dados da empresa');
    await expect(page.locator('aside .empresa-nome')).toContainText('Irmãos Lessa Transportes');
    const historico = secao(page, 'Histórico de alterações');
    await expect(historico.locator('.entrada').first()).toContainText('Marcela Bastos');
    await expect(historico.locator('.entrada').first()).toContainText('Nome: Irmãos Lessa → Irmãos Lessa Transportes');
    await expect(historico.locator('.entrada').first()).toContainText('Telefone: — → (31) 3333-4444');

    // CA-4: o logo, com prévia antes de salvar; depois, só o logo no menu.
    await empresa.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await expect(empresa.locator('.logo-previa img')).toBeVisible();
    await salvar(page, 'Dados da empresa');
    await expect(page.locator('aside .empresa img.logo-da-empresa')).toBeVisible();
    await expect(page.locator('aside .empresa .selo')).toHaveCount(0);
    await expect(historico.locator('.entrada').first()).toContainText('Logo: enviado');

    // Remover, com confirmação: volta o selo.
    await empresa.getByRole('button', { name: 'Remover logo' }).click();
    await expect(empresa.getByRole('alertdialog')).toContainText('Remover o logo? O menu volta a mostrar o código da empresa.');
    await empresa.getByRole('button', { name: 'Remover', exact: true }).click();
    await salvar(page, 'Dados da empresa');
    await expect(page.locator('aside .empresa .selo')).toHaveText('IML');
    await expect(historico.locator('.entrada').first()).toContainText('Logo: removido');
  } finally {
    // Volta ao que a massa tem, para os outros testes.
    await page.goto('/configuracoes');
    const dados = secao(page, 'Dados da empresa');
    await dados.getByLabel('Nome da empresa').fill('Irmãos Lessa');
    await dados.getByLabel('Telefone para dúvidas dos motoristas').fill('');
    if (await dados.getByRole('button', { name: 'Remover logo' }).isVisible()) {
      await dados.getByRole('button', { name: 'Remover logo' }).click();
      await dados.getByRole('button', { name: 'Remover', exact: true }).click();
    }
    if (await dados.getByRole('button', { name: 'Salvar' }).isEnabled()) {
      await salvar(page, 'Dados da empresa');
    }
  }
});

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

test.describe('035 CA-10: no celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('as seções ficam uma embaixo da outra', async ({ page }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');
    await page.goto('/configuracoes');
    const caixas = await Promise.all(
      ['Dados da empresa', 'Prazos dos documentos', 'Manutenção preventiva'].map((t) => secao(page, t).boundingBox()),
    );
    expect(caixas[0]!.y + caixas[0]!.height).toBeLessThanOrEqual(caixas[1]!.y);
    expect(caixas[1]!.y + caixas[1]!.height).toBeLessThanOrEqual(caixas[2]!.y);
    for (const c of caixas) {
      expect(c!.width).toBeLessThanOrEqual(390);
    }
  });
});
