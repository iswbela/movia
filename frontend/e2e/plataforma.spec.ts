import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** Um PNG fictício de 1×1 (gerado aqui; nenhum logo real no repositório). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function entrarComoEquipeNaHml(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await empresas.getByText('Homologação').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

const dadosDoCliente = (page: Page) =>
  page.locator('section.secao', { has: page.getByRole('heading', { name: 'Dados do cliente' }) });

async function salvar(page: Page) {
  const resposta = page.waitForResponse(
    (r) => /\/api\/plataforma\/clientes\/[^/]+$/.test(r.url()) && r.request().method() === 'POST',
  );
  await dadosDoCliente(page).getByRole('button', { name: 'Salvar' }).click();
  expect((await resposta).status()).toBe(200);
}

// Cada teste entra uma ou mais vezes, e a entrada sozinha pode levar 30 s.
test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('046: a equipe Movia muda nome, telefone e logo da HML no cadastro do cliente, e o menu acompanha', async ({
  page,
}) => {
  await entrarComoEquipeNaHml(page);
  await page.locator('aside nav').getByRole('button', { name: 'Plataforma' }).click();
  // 057: os subitens ficam no painel flutuante do grupo.
  await page
    .locator('#painel-do-grupo')
    .getByRole('link', { name: 'Clientes', exact: true })
    .click();
  await expect(page).toHaveURL(/\/plataforma\/clientes$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clientes do Movia');
  await expect(page.locator('tbody tr')).toHaveCount(8);
  await page.getByRole('row', { name: 'Abrir Homologação' }).click();

  const dados = dadosDoCliente(page);
  await expect(dados.getByLabel('Nome')).toHaveValue('Homologação');
  await expect(dados.getByLabel('Sigla', { exact: true })).toHaveValue('HML');
  await expect(page.locator('aside .empresa .selo')).toHaveText('HML');

  try {
    // 035 CA-2: nome e telefone; o alto do menu muda sem recarregar.
    await dados.getByLabel('Nome').fill('Homologação Transportes');
    await dados.getByLabel('Telefone para dúvidas').pressSequentially('3133334444');
    await expect(dados.getByLabel('Telefone para dúvidas')).toHaveValue('(31) 3333-4444');
    await salvar(page);
    await expect(page.locator('aside .empresa-nome')).toContainText('Homologação Transportes');

    // 035 CA-4: o logo, com prévia antes de salvar; depois, só o logo no menu.
    await dados
      .locator('input[type="file"]')
      .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await expect(dados.locator('.logo-previa img')).toBeVisible();
    await salvar(page);
    await expect(page.locator('aside .empresa img.logo-da-empresa')).toBeVisible();
    await expect(page.locator('aside .empresa .selo')).toHaveCount(0);

    // Remover, com confirmação: volta o selo.
    await dados.getByRole('button', { name: 'Remover logo' }).click();
    await expect(dados.getByRole('alertdialog')).toContainText(
      'Remover o logo? O menu volta a mostrar a sigla do cliente.',
    );
    await dados.getByRole('button', { name: 'Remover', exact: true }).click();
    await salvar(page);
    await expect(page.locator('aside .empresa .selo')).toHaveText('HML');

    // A administradora da HML vê a mudança no histórico das Configurações, feita pela equipe Movia.
    // 056: o histórico é uma seção, com endereço próprio.
    await page.goto('/configuracoes?secao=historico');
    const historico = page.locator('section.secao', {
      has: page.getByRole('heading', { name: 'Histórico de alterações' }),
    });
    await expect(historico.locator('.entrada').first()).toContainText('Equipe Movia');
    await expect(historico.locator('.entrada').first()).toContainText('Logo: removido');
  } finally {
    // Volta ao que a massa tem, para os outros testes.
    await page.goto('/plataforma/clientes');
    await page.getByRole('row', { name: /^Abrir Homologação/ }).click();
    const volta = dadosDoCliente(page);
    await volta.getByLabel('Nome').fill('Homologação');
    await volta.getByLabel('Telefone para dúvidas').fill('');
    if (await volta.getByRole('button', { name: 'Remover logo' }).isVisible()) {
      await volta.getByRole('button', { name: 'Remover logo' }).click();
      await volta.getByRole('button', { name: 'Remover', exact: true }).click();
    }
    if (await volta.getByRole('button', { name: 'Salvar' }).isEnabled()) {
      await salvar(page);
    }
  }
});

test('050c CA-4: /plataforma/admins abre Usuários com o chip "Admins Movia", e a própria linha não tem "⋯"', async ({
  page,
}) => {
  await entrarComoEquipeNaHml(page);
  await page.goto('/plataforma/admins');
  await expect(page).toHaveURL(/\/usuarios\?filtro=admins-movia$/);
  await expect(page.getByRole('button', { name: 'Admins Movia', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const minhaLinha = page.getByRole('row', { name: /Equipe Movia/ });
  await expect(minhaLinha).toContainText('você');
  await expect(minhaLinha).toContainText('Todos os clientes');
  await expect(minhaLinha).toContainText('Admin Movia');
  await expect(minhaLinha.getByRole('button')).toHaveCount(0);
  await expect(page.locator('aside nav')).not.toContainText('Admins do sistema');
});

test('046: a administradora da empresa não vê a Plataforma, e o endereço mostra "Acesso não autorizado"', async ({
  page,
}) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('marcela.bastos@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('aside nav')).not.toContainText('Plataforma');
  await page.goto('/plataforma/clientes');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
