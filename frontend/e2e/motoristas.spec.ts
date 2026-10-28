import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  // A primeira resposta da API traz o cookie do CSRF; sem ele, "Entrar" é recusado.
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function abrirMotoristas(page: Page) {
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Operadores' })
    .click();
  await expect(page).toHaveURL(/\/operadores$/);
}

test('013a CA-1, CA-4 e CA-5: pelo menu, o diretor vê os 31 motoristas da Homologação', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirMotoristas(page);

  // 051a (RN-2): a tela virou Operadores, com o cabeçalho "Cadastros · Operadores".
  await expect(page.getByRole('heading', { name: 'Operadores', exact: true })).toBeVisible();
  await expect(page.locator('.subtitulo', { hasText: 'Cadastros · Operadores' })).toBeVisible();
  await expect(page.getByText('dados de exemplo')).toHaveCount(0);
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Operadores' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.contadores')).toContainText('31 operadores');
  await expect(page.locator('.contadores')).toContainText('23 com CNH D');
  await expect(page.locator('.contadores')).toContainText('8 com CNH E');
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await expect(page.locator('tbody tr').first()).toContainText('Ademir Pereira');
  await expect(page.getByText('Mostrando 1–12 de 31')).toBeVisible();

  await page.getByLabel('Buscar por nome ou telefone').fill('1009');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Rogério CamposMotorista(31) 90000-1009D24/09/2012');
  await expect(page.locator('tbody')).not.toContainText('339.907');
});

test('013a CA-10, CA-13 e CA-16: a ficha abre pela linha, mostra o CPF com registro e o "Voltar" mantém a lista', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByRole('button', { name: '8 com CNH E' }).click();
  await page.getByRole('button', { name: /Admissão/ }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Thiago Santos');

  await page.locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/operadores\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Thiago Santos' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.locator('tbody tr').first()).toContainText('Thiago Santos');
  await expect(page.getByText('8 operadores de 31')).toBeVisible();

  await page.getByRole('button', { name: 'Remover filtro CNH: E' }).click();
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().press('Enter');
  await expect(page.getByRole('heading', { name: 'Rogério Campos' })).toBeVisible();
  await expect(page.getByText('CNH categoria D · admissão em 24/09/2012')).toBeVisible();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await expect(page.getByText('*******4535')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Pode dirigir');

  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  await page.getByRole('button', { name: 'Ocultar CPF' }).click();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
});

test('013a CA-17: o administrativo mostra o número da CNH', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().click();
  await page.getByRole('button', { name: 'Mostrar número da CNH' }).click();
  await expect(page.getByText('00000094535')).toBeVisible();
});

test('013a CA-18: o tráfego vê a ficha e também mostra o CPF', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().click();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await expect(page.getByText('(31) 90000-1009')).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
});

test('013a CA-2 (051a CA-8): a manutenção não vê Operadores no menu e, pelo link, vê "sem permissão"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.getByRole('link', { name: 'Ônibus', exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Operadores' }),
  ).toHaveCount(0);

  await page.goto('/operadores');
  await expect(
    page.getByText('Seu perfil não tem permissão para acessar esta área.'),
  ).toBeVisible();
});

test('013a CA-11 e CA-14: a Expresso Vale Sereno não tem motoristas; id inexistente não é encontrado', async ({
  page,
}) => {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await modal.getByText('Expresso Vale Sereno').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirMotoristas(page);

  await expect(page.getByText('Nenhum operador cadastrado ainda.')).toBeVisible();
  await expect(page.locator('.contadores')).toHaveCount(0);

  await page.goto('/operadores/00000000-0000-0000-0000-000000000000');
  await expect(page.getByText('Operador não encontrado.')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para operadores' }).click();
  await expect(page).toHaveURL(/\/operadores$/);
});

// ===== Demanda 013b =====

/** CPF fictício válido, diferente a cada execução (o banco local guarda os cadastros anteriores). */
function cpfFicticio(): string {
  const nove = Array.from({ length: 9 }, (_, i) => (i === 0 ? 9 : Math.floor(Math.random() * 10)));
  for (const tamanho of [9, 10]) {
    const soma = nove.slice(0, tamanho).reduce((t, n, i) => t + n * (tamanho + 1 - i), 0);
    const resto = soma % 11;
    nove.push(resto < 2 ? 0 : 11 - resto);
  }
  return nove.join('');
}

const cnhFicticia = () => String(Math.floor(Math.random() * 1e10)).padStart(11, '9');

test('013b CA-5, CA-12, CA-17 e CA-20: a admin cadastra, edita, desativa e reativa, e tudo vai para o histórico', async ({
  page,
}) => {
  const cpf = cpfFicticio();
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await abrirMotoristas(page);

  await page.getByRole('button', { name: 'Novo operador' }).click();
  const painel = page.getByRole('dialog', { name: 'Novo operador' });
  await painel.getByLabel('Nome completo').fill('Lívia Moreira');
  await painel.getByLabel('Cargo').selectOption({ label: 'Motorista' });
  await painel.getByLabel('CPF').fill(cpf);
  await painel.getByLabel('Telefone').fill('31 98877-6655');
  await painel.getByLabel('Número da CNH').fill(cnhFicticia());
  await painel.getByRole('button', { name: 'D', exact: true }).click();
  await painel.getByLabel('Admissão').fill('01/10/2026');
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await painel.getByRole('button', { name: 'Salvar operador' }).click();
  await expect(page.getByText('O cadastro de Lívia Moreira foi salvo.')).toBeVisible();
  await page.getByRole('button', { name: 'Ver ficha' }).click();

  await expect(page.getByRole('heading', { name: 'Lívia Moreira' })).toBeVisible();
  await expect(page.getByText(`***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`)).toBeVisible();
  await expect(page.locator('.historico')).toContainText('Marcela Bastos');
  await expect(page.locator('.historico')).toContainText('Fez o cadastro');

  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const edicao = page.getByRole('dialog', { name: 'Editar operador' });
  await expect(edicao.getByLabel('CPF')).toHaveValue(
    `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`,
  );
  await edicao.getByLabel('Telefone').fill('(31) 98765-1025');
  await edicao.getByRole('button', { name: 'E', exact: true }).click();
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await edicao.getByRole('button', { name: 'Continuar' }).click();
  await edicao.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    page.getByText('Alterações de Lívia Moreira salvas e registradas no histórico (2 mudanças).'),
  ).toBeVisible();
  await expect(page.locator('.historico .entrada').first()).toContainText(
    'Telefone: (31) 98877-6655 → (31) 98765-1025',
  );
  await expect(page.locator('.historico .entrada').first()).toContainText(
    'Categoria da CNH: D → E',
  );

  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  const modal = page.getByRole('dialog', { name: 'Desativar o cadastro de Lívia Moreira?' });
  await expect(modal.getByRole('button', { name: 'Desativar' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Saiu da empresa' }).click();
  await modal.getByRole('button', { name: 'Desativar' }).click();
  await expect(
    page.getByText(
      'O cadastro de Lívia Moreira foi desativado (saiu da empresa). A ficha continua em Situação › Desativados.',
    ),
  ).toBeVisible();
  await expect(page.locator('.topo .situacao')).toHaveText('–Desativado');
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await expect(page.locator('.historico .entrada').first()).toContainText(
    'Desativou o cadastro (saiu da empresa)',
  );

  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Reativar' }).click();
  await expect(page.getByText('O cadastro de Lívia Moreira foi reativado.')).toBeVisible();
  // 011b: sem documentos, o chip mostra "Pode dirigir" no lugar de "Ativo".
  await expect(page.locator('.topo .situacao')).toHaveText('✓Pode dirigir');
  await expect(page.locator('.historico .entrada').first()).toContainText('Reativou o cadastro');
});

test('013b CA-21 e CA-26: o diretor só consulta, e a leitura do CPF não aparece no histórico da ficha', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.getByRole('button', { name: 'Novo operador' })).toHaveCount(0);
  await page.getByLabel('Buscar por nome ou telefone').fill('rogerio');
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mais ações' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Histórico de alterações' })).toBeVisible();
  // O histórico do Rogério pode ter o afastamento da 044 (que roda antes); a leitura do CPF não entra.
  await expect(page.locator('.historico')).not.toContainText('Viu o CPF');
});

// ===== Demanda 051a =====

test('051a CA-1: o endereço antigo da ficha leva a /operadores, com a aba, e o "Voltar" não volta para /motoristas', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(
    page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Operadores' }),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Motoristas' }),
  ).toHaveCount(0);
  // Ademir Pereira (mot_001), com o mesmo id do seed.
  await page.goto('/motoristas/d7f9f5b4-ee31-5708-b20b-6234960768ad?aba=documentos');
  await expect(page).toHaveURL(/\/operadores\/d7f9f5b4-ee31-5708-b20b-6234960768ad\?aba=documentos$/);
  await expect(page).toHaveTitle('Ficha do operador · Movia');
  await expect(page.getByRole('button', { name: /Documentos/ })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).not.toHaveURL(/\/motoristas/);
});

test('051a CA-2, CA-3, CA-4 e CA-6: a coluna Cargo, e a Marcela cria e exclui um cargo no modal "Cargos"', async ({
  page,
}) => {
  const nome = `Manobrista ${Math.floor(Math.random() * 1e6)}`;
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.getByRole('columnheader', { name: /Cargo/ })).toBeVisible();
  await expect(page.locator('tbody tr').first().locator('td.cargo')).toHaveText('Motorista');

  await page.getByRole('button', { name: 'Cargos', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Cargos' });
  const motorista = modal.locator('li.cargo', { hasText: 'Motorista' }).first();
  await expect(motorista).toContainText('Padrão');
  await expect(motorista.getByRole('button', { name: 'Renomear' })).toHaveCount(0);

  await modal.getByRole('button', { name: '+ Novo cargo' }).click();
  await modal.getByLabel('Nome do cargo').fill('MECÂNICO');
  await modal.getByRole('button', { name: 'Criar cargo' }).click();
  await expect(modal.getByText('Já existe um cargo com este nome.')).toBeVisible();
  await modal.getByLabel('Nome do cargo').fill(nome);
  await modal.getByRole('button', { name: 'Criar cargo' }).click();
  const novo = modal.locator('li.cargo', { hasText: nome });
  await expect(novo).toContainText('nenhum operador ativo');

  await novo.getByRole('button', { name: 'Excluir' }).click();
  await novo.locator('.confirmar').getByRole('button', { name: 'Excluir' }).click();
  await expect(modal.locator('li.cargo', { hasText: nome })).toHaveCount(0);
  await modal.locator('.rodape').getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(modal).toHaveCount(0);
});

test('051a CA-8: o tráfego vê Operadores sem o botão "Cargos"', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cargos', exact: true })).toHaveCount(0);
});
