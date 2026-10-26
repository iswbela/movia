import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string, senha = SENHA) {
  // A primeira resposta da API traz o cookie do CSRF; sem ele, "Entrar" é recusado.
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function abrirUsuarios(page: Page) {
  await page.getByRole('link', { name: 'Usuários' }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
}

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('008 CA-1 e CA-3 (042 CA-2): a Marcela abre Usuários, depois do separador, e vê quem acessa a Irmãos Lessa', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('.lateral nav .item .rotulo')).toHaveText([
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
    'Usuários',
    'Configurações',
  ]);
  await page.getByRole('link', { name: 'Usuários' }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
  await expect(page.getByRole('link', { name: 'Usuários' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Quem acessa o Movia' })).toBeVisible();
  await expect(page.locator('.subtitulo', { hasText: 'Usuários' })).toBeVisible();
  await expect(page.getByText('Cadastros')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toContainText(
    'Configurações',
  );

  const tabela = page.locator('tbody');
  for (const [nome, perfil] of [
    ['Edson Pires', 'Manutenção'],
    ['Júlio Ramos', 'Tráfego'],
    ['Marcela Bastos', 'Admin da empresa'],
    ['Patrícia Moura', 'Administrativo'],
    ['Renata Duarte', 'Cliente'],
    ['Sr. Lessa', 'Diretor'],
  ]) {
    await expect(tabela.locator('tr', { hasText: nome })).toContainText(perfil);
  }
  await expect(tabela.locator('tr', { hasText: 'Marcela Bastos' }).locator('.voce')).toHaveText(
    'você',
  );
  await expect(tabela).not.toContainText('Equipe Movia');

  await page.getByLabel('Buscar por nome ou e-mail').fill('PATRICIA');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Patrícia Moura');
});

test('008 CA-1 e CA-2 (042 CA-1): o diretor não vê Usuários e, pelo endereço, vê "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('.lateral nav .item .rotulo')).toHaveText([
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

  await page.goto('/usuarios');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
  await expect(
    page.getByText('Seu perfil não tem permissão para acessar esta área.'),
  ).toBeVisible();
  await expect(page.locator('tbody')).toHaveCount(0);
});

test('008 CA-8: a Marcela cadastra o Rafael, que entra com a senha provisória e cria a dele', async ({
  page,
}) => {
  // E-mail único: o teste pode ser repetido no mesmo banco.
  const email = `rafael.toledo.${Date.now()}@exemplo.com.br`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  const total = page.locator('.titulo-da-tabela .total');
  await expect(total).toHaveText(/^\d+ usuários$/);
  const antes = Number((await total.textContent())!.split(' ')[0]);

  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Novo usuário' })).toBeVisible();
  await expect(painel.locator('li.empresa')).toHaveCount(1);
  await expect(painel.locator('li.empresa')).toContainText('IML');
  await expect(painel.getByRole('checkbox')).toHaveCount(0);

  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  await expect(painel.getByText('Informe o nome')).toBeVisible();
  await expect(painel.getByText('Corrija os campos marcados para continuar.')).toBeVisible();

  await painel.getByLabel('Nome').fill('Rafael Toledo');
  await painel.getByLabel('E-mail').fill(`  ${email.replace('rafael', 'Rafael')}  `);
  await painel.getByLabel('Perfil em Irmãos Lessa').selectOption({ label: 'Tráfego' });
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();

  const modal = page.getByRole('dialog', { name: 'Usuário cadastrado' });
  await expect(modal).toContainText('Rafael Toledo');
  await expect(modal).toContainText(email);
  await expect(modal).toContainText('IML · Irmãos Lessa — Tráfego');
  const senha = (await modal.locator('code').textContent())!.trim();
  expect(senha).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(total).toHaveText(`${antes + 1} usuários`);
  // Pelo e-mail: os testes da 009 também cadastram pessoas com o nome Rafael Toledo.
  await expect(page.locator('tbody tr', { hasText: email })).toContainText('Rafael Toledo');
  await expect(page.locator('tbody tr', { hasText: email })).toContainText('Tráfego');

  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  // Com a senha provisória, a 009 pede a senha própria antes de entrar (e2e/usuarios-009.spec.ts).
  await entrar(page, email, senha);
  await expect(page.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();
});
