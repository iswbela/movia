import { Browser, Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 009: criar a própria senha no primeiro acesso e gerar uma nova senha provisória. As
 * pessoas são criadas pelo teste, com e-mail único, para o teste poder ser repetido no mesmo banco
 * sem mudar a senha das pessoas do seed.
 */

async function entrar(page: Page, email: string, senha = SENHA) {
  // A primeira resposta da API traz o cookie do CSRF; sem ele, "Entrar" é recusado.
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function sair(page: Page) {
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
}

async function abrirUsuarios(page: Page) {
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await page.getByRole('link', { name: 'Usuários' }).click();
  await expect(page).toHaveURL(/\/cadastros\/usuarios$/);
}

/** A Marcela cadastra a pessoa na Irmãos Lessa e devolve a senha provisória. */
async function cadastrar(page: Page, nome: string, email: string, perfil: string) {
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByLabel('Nome').fill(nome);
  await painel.getByLabel('E-mail').fill(email);
  await painel.getByLabel('Perfil em Irmãos Lessa').selectOption({ label: perfil });
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  const modal = page.getByRole('dialog', { name: 'Usuário cadastrado' });
  const senha = (await modal.locator('code').textContent())!.trim();
  await modal.getByRole('button', { name: 'Fechar' }).click();
  return senha;
}

async function criarSenha(page: Page, nova: string, repeticao = nova) {
  await page.getByLabel('Nova senha', { exact: true }).fill(nova);
  await page.getByLabel('Repita a nova senha').fill(repeticao);
  await page.getByRole('button', { name: 'Salvar e entrar' }).click();
}

function linha(page: Page, nome: string) {
  return page.locator('tbody tr', { hasText: nome });
}

async function novaPagina(browser: Browser) {
  const contexto = await browser.newContext({
    locale: 'pt-BR',
    viewport: { width: 1920, height: 1080 },
  });
  return contexto.newPage();
}

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('009 CA-1 a CA-3, CA-8: o Rafael cria a própria senha no primeiro acesso', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const email = `rafael.toledo.${Date.now()}@exemplo.com.br`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  const provisoria = await cadastrar(page, 'Rafael Toledo', email, 'Tráfego');
  // CA-8: o selo aparece enquanto ele não cria a senha.
  await expect(linha(page, 'Rafael Toledo').first()).toContainText('Aguardando primeiro acesso');
  await sair(page);

  // CA-1: vê "Crie sua senha", e não o Início.
  await entrar(page, email, provisoria);
  await expect(page.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();
  await expect(
    page.getByText('Você entrou com uma senha provisória. Para continuar, crie uma senha só sua.'),
  ).toBeVisible();
  await expect(page.getByText('Pelo menos 8 caracteres, com letras e números.')).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
  // Pelo endereço, o Início também não abre.
  await page.goto('/inicio');
  await expect(page.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();

  // CA-2: as regras na tela, sem enviar.
  await criarSenha(page, 'abcdefgh');
  await expect(
    page.getByText('Use pelo menos 8 caracteres, com letras e números.').first(),
  ).toBeVisible();
  await criarSenha(page, 'frota2026', 'frota2025');
  await expect(page.getByText('As senhas não são iguais.')).toBeVisible();

  // CA-3: entra direto na Irmãos Lessa, como Rafael Toledo e Tráfego.
  await criarSenha(page, 'frota2026');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('header')).toContainText('Rafael Toledo');
  await expect(page.locator('header')).toContainText('Tráfego');
  await sair(page);

  await entrar(page, email, 'frota2026');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await sair(page);
  await entrar(page, email, provisoria);
  await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();

  // CA-8: depois do primeiro acesso, o selo some.
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  await expect(linha(page, 'Rafael Toledo')).toHaveCount(1);
  await expect(linha(page, 'Rafael Toledo')).not.toContainText('Aguardando primeiro acesso');
});

test('009 CA-5 e CA-7: "Sair" volta ao login; no celular, sem a foto e sem rolagem de lado', async ({
  page,
}) => {
  const email = `rafael.celular.${Date.now()}@exemplo.com.br`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  const provisoria = await cadastrar(page, 'Rafael Toledo', email, 'Tráfego');
  await sair(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await entrar(page, email, provisoria);
  await expect(page.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();
  await expect(page.locator('.hero')).toBeHidden();
  const larguras = await page.evaluate(() => ({
    pagina: document.documentElement.scrollWidth,
    tela: document.documentElement.clientWidth,
  }));
  expect(larguras.pagina).toBeLessThanOrEqual(larguras.tela);

  await page.getByRole('link', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Bem-vindo(a) ao Movia' })).toBeVisible();
  const status = await page.evaluate(async () => (await fetch('/api/sessao')).status);
  expect(status).toBe(401);
});

test('009 CA-9, CA-10 e CA-12: a Marcela gera nova senha, e a sessão aberta da pessoa termina', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const email = `edson.teste.${Date.now()}@exemplo.com.br`;
  const nome = `Edson Teste ${Date.now().toString(36)}`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  const provisoria = await cadastrar(page, nome, email, 'Manutenção');

  // A pessoa entra em outro navegador, cria a senha e fica com a sessão aberta.
  const dele = await novaPagina(browser);
  await entrar(dele, email, provisoria);
  await criarSenha(dele, 'oficina2026');
  await expect(dele).toHaveURL(/\/inicio$/, { timeout: ENTRADA });

  // A lista é lida de novo: a pessoa já criou a senha, e o selo saiu.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Quem acessa o Movia' })).toBeVisible();

  // CA-12: o menu da linha da Marcela não tem o item (com a 010, ele tem só "Editar").
  await page.getByLabel('Buscar por nome ou e-mail').fill('marcela');
  await linha(page, 'Marcela Bastos')
    .getByRole('button', { name: 'Mais ações de Marcela Bastos' })
    .click();
  await expect(page.getByRole('menuitem')).toHaveText(['Editar']);
  await page.keyboard.press('Escape');

  // CA-10: "Cancelar" não muda nada.
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  await linha(page, nome)
    .getByRole('button', { name: `Mais ações de ${nome}` })
    .click();
  await page.getByRole('menuitem', { name: 'Gerar nova senha provisória' }).click();
  const confirmacao = page.getByRole('dialog', {
    name: `Gerar nova senha provisória para ${nome}?`,
  });
  await expect(confirmacao).toContainText(
    'A senha atual deixa de valer agora, e a pessoa sai do Movia em todos os aparelhos.',
  );
  await confirmacao.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmacao).toHaveCount(0);
  await expect(linha(page, nome)).not.toContainText('Aguardando primeiro acesso');
  await dele.reload();
  await expect(dele).toHaveURL(/\/inicio$/, { timeout: ENTRADA });

  // CA-9: gera, vê a senha de 12 caracteres, e a linha ganha o selo.
  await linha(page, nome)
    .getByRole('button', { name: `Mais ações de ${nome}` })
    .click();
  await page.getByRole('menuitem', { name: 'Gerar nova senha provisória' }).click();
  await page.getByRole('button', { name: 'Gerar senha' }).click();
  const modal = page.getByRole('dialog', { name: 'Nova senha provisória' });
  await expect(modal).toContainText(nome);
  const nova = (await modal.locator('code').textContent())!.trim();
  expect(nova).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(linha(page, nome)).toContainText('Aguardando primeiro acesso');

  // A próxima ação dele leva ao login com o aviso.
  await dele.getByRole('button', { name: 'Cadastros' }).click();
  await dele.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(dele.getByText('Sua sessão terminou. Entre novamente.')).toBeVisible();
  await entrar(dele, email, 'oficina2026');
  await expect(dele.getByText('E-mail ou senha incorretos.')).toBeVisible();
  await entrar(dele, email, nova);
  await expect(dele.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();
  await dele.context().close();
});

test('009 CA-11: conta de mais de uma empresa, item desabilitado com a dica', async ({ page }) => {
  test.setTimeout(90_000);
  const email = `conta.dupla.${Date.now()}@exemplo.com.br`;
  const nome = `Conta Dupla ${Date.now().toString(36)}`;
  // A equipe Movia cadastra a pessoa na Irmãos Lessa e na Expresso Vale Sereno.
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await empresas.getByText('Irmãos Lessa').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByLabel('Nome', { exact: true }).fill(nome);
  await painel.getByLabel('E-mail', { exact: true }).fill(email);
  for (const empresa of ['Irmãos Lessa', 'Expresso Vale Sereno']) {
    await painel.locator('li.empresa', { hasText: empresa }).getByRole('checkbox').check();
    await painel.getByLabel(`Perfil em ${empresa}`).selectOption({ label: 'Administrativo' });
  }
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  await page
    .getByRole('dialog', { name: 'Usuário cadastrado' })
    .getByRole('button', { name: 'Fechar' })
    .click();
  await sair(page);

  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  await linha(page, nome)
    .getByRole('button', { name: `Mais ações de ${nome}` })
    .click();
  const item = page.getByRole('menuitem', { name: /Gerar nova senha provisória/ });
  await expect(item).toHaveAttribute('aria-disabled', 'true');
  await expect(item).toContainText('Peça a nova senha desta pessoa ao suporte Movia.');
  await expect(page.locator('body')).not.toContainText('Expresso Vale Sereno');
  await item.click({ force: true });
  await expect(page.getByRole('dialog', { name: /Gerar nova senha provisória/ })).toHaveCount(0);
});
