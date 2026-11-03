import { Browser, Page, expect, semSugestaoDeDoisFatores, test } from './fixtures';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 010: trocar o perfil, desativar e reativar o acesso, com o histórico. A pessoa é criada
 * pelo teste, com e-mail único, para o teste poder ser repetido no mesmo banco sem mudar as pessoas
 * do seed.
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

async function abrirUsuarios(page: Page) {
  await page.getByRole('link', { name: 'Usuários' }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
}

async function cadastrar(page: Page, nome: string, email: string, perfil: string) {
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByLabel('Nome').fill(nome);
  await painel.getByLabel('E-mail').fill(email);
  await painel.getByLabel(`${perfil} em Homologação`, { exact: true }).check();
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  const modal = page.getByRole('dialog', { name: 'Usuário cadastrado' });
  const senha = (await modal.locator('code').textContent())!.trim();
  await modal.getByRole('button', { name: 'Fechar' }).click();
  return senha;
}

async function proximaAcaoVaiAoLogin(page: Page) {
  await page.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(page.getByText('Sua sessão terminou. Entre novamente.')).toBeVisible();
}

async function novaPagina(browser: Browser) {
  const contexto = await browser.newContext({
    locale: 'pt-BR',
    viewport: { width: 1920, height: 1080 },
  });
  await semSugestaoDeDoisFatores(contexto);
  return contexto.newPage();
}

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('010 CA-2, CA-3, CA-11, CA-12 e CA-14: trocar o perfil, desativar e reativar o acesso', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const marca = Date.now().toString(36);
  const nome = `Rafael Toledo ${marca}`;
  const email = `rafael.010.${Date.now()}@exemplo.com.br`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirUsuarios(page);
  const provisoria = await cadastrar(page, nome, email, 'Tráfego');

  // A pessoa cria a senha em outro navegador e fica com a sessão aberta.
  const dele = await novaPagina(browser);
  await entrar(dele, email, provisoria);
  await dele.getByLabel('Nova senha', { exact: true }).fill('frota2026');
  await dele.getByLabel('Repita a nova senha').fill('frota2026');
  await dele.getByRole('button', { name: 'Salvar e entrar' }).click();
  await expect(dele).toHaveURL(/\/inicio$/, { timeout: ENTRADA });

  // CA-2: o menu da linha.
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  const linha = page.locator('tbody tr', { hasText: nome });
  await linha.getByRole('button', { name: `Mais ações de ${nome}` }).click();
  await expect(page.getByRole('menuitem')).toHaveText([
    'Editar',
    'Gerar nova senha provisória',
    'Desativar acesso',
  ]);
  await page.keyboard.press('Escape');

  // CA-3: clicar na linha abre "Editar"; troca de Tráfego para Manutenção.
  await linha.click();
  const painel = page.getByRole('dialog', { name: `Editar ${nome}` });
  await expect(painel.getByLabel('E-mail')).toHaveValue(email);
  await expect(painel).toContainText('O e-mail não muda por aqui.');
  await expect(painel.locator('.historico')).toContainText(
    'Cadastrou o usuário com o perfil Tráfego',
  );
  // 050b: os perfis são caixas; trocar é desmarcar um e marcar o outro.
  await painel.getByLabel('Tráfego em Homologação', { exact: true }).uncheck();
  await painel.getByLabel('Manutenção em Homologação', { exact: true }).check();
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    page.getByText(`Alterações de ${nome} salvas e registradas no histórico (1 mudança).`),
  ).toBeVisible();
  await expect(linha).toContainText('Manutenção');
  await linha.click();
  const primeira = painel.locator('.historico .entrada').first();
  await expect(primeira).toContainText('Marcela Bastos · ');
  await expect(primeira).toContainText('Perfil: Tráfego → Manutenção');
  await page.keyboard.press('Escape');
  await expect(painel).toHaveCount(0);

  // A próxima ação dele leva ao login; ao entrar de novo, o topo mostra "Manutenção".
  await proximaAcaoVaiAoLogin(dele);
  await entrar(dele, email, 'frota2026');
  await expect(dele).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(dele.locator('header')).toContainText('Manutenção');

  // CA-11 e CA-12: desativar com motivo.
  await linha.getByRole('button', { name: `Mais ações de ${nome}` }).click();
  await page.getByRole('menuitem', { name: 'Desativar acesso' }).click();
  const modal = page.getByRole('dialog', {
    name: `Desativar o acesso de ${nome} à Homologação?`,
  });
  await expect(modal.getByRole('button', { name: 'Desativar acesso' })).toBeDisabled();
  await modal.getByLabel('Motivo').fill('Saiu da empresa');
  await modal.getByRole('button', { name: 'Desativar acesso' }).click();
  await expect(page.getByText(`O acesso de ${nome} foi desativado.`)).toBeVisible();
  await expect(linha).toHaveCount(0);

  // CA-1: com Situação = Desativados, a linha aparece esmaecida, com a data.
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  await page.getByRole('dialog', { name: 'Filtro Situação' }).getByText('Desativados').click();
  await page.getByRole('button', { name: 'Pronto', exact: true }).click();
  await expect(linha).toContainText('Desativado');
  await expect(linha).toContainText(/desde \d{2}\/\d{2}\/\d{4}/);
  await expect(linha).toHaveClass(/desativado/);

  await proximaAcaoVaiAoLogin(dele);
  await entrar(dele, email, 'frota2026');
  await expect(dele.getByText('Sua conta não tem acesso a nenhuma empresa.')).toBeVisible();

  // CA-14: reativar, com o mesmo perfil.
  await linha.getByRole('button', { name: `Mais ações de ${nome}` }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Reativar acesso']);
  await page.getByRole('menuitem', { name: 'Reativar acesso' }).click();
  await expect(page.getByText(`O acesso de ${nome} foi reativado.`)).toBeVisible();
  await expect(linha).toHaveCount(0);
  await page.getByRole('button', { name: 'Limpar filtros' }).first().click();
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  await expect(linha).toContainText('Manutenção');
  await expect(linha).toContainText('Ativo');

  await entrar(dele, email, 'frota2026');
  await expect(dele).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(dele.locator('header')).toContainText('Manutenção');
  await dele.context().close();
});
