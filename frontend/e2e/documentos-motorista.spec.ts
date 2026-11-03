import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** dd/mm/aaaa em São Paulo, {dias} dias a partir de hoje: as validades do seed são relativas a hoje (D). */
function data(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d);
}

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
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

/** Um PDF mínimo: o servidor confere o conteúdo, não só a extensão. */
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('011b CA-4, CA-7 e CA-2: Rogério Campos não pode dirigir, na lista e na ficha; o diretor só consulta', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);

  await expect(page.locator('.contadores')).toContainText('1 não pode dirigir');
  await page.locator('.contador.parados').click();
  const linha = page.locator('tbody tr', { hasText: 'Rogério Campos' });
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(linha).toContainText('Não pode dirigir');
  await expect(linha).toContainText(`exame toxicológico venceu em ${data(-1).slice(0, 5)}`);

  await linha.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rogério Campos');
  await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');
  await expect(page.locator('.quadro')).toContainText(
    `Não pode dirigir por documento vencido: exame toxicológico (venceu em ${data(-1)}).`,
  );

  await page.goto(page.url() + '?aba=documentos');
  await expect(page.locator('.aba.atual')).toContainText('Documentos');
  const exame = page.locator('tbody tr', { hasText: 'Exame toxicológico' });
  await expect(exame).toContainText(data(-1));
  await expect(exame).toContainText('vencido há');
  await expect(page.getByRole('button', { name: 'Anexar renovado' })).toHaveCount(0);
});

test('011b CA-5, CA-11 e CA-12: motorista novo sem documentos; informar com data passada e o laudo protegido', async ({
  page,
}) => {
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const empresas = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await empresas.getByText('Viação Ipê Dourado').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirMotoristas(page);

  await page.getByRole('button', { name: 'Novo operador' }).first().click();
  const painel = page.getByRole('dialog', { name: 'Novo operador' });
  // 051a: o cargo vem logo depois do nome.
  await painel.getByLabel('Cargo').selectOption({ label: 'Motorista' });
  await painel.getByLabel('Nome completo').fill('Lívia Moreira');
  await painel.getByLabel('CPF').fill(cpfFicticio());
  await painel.getByLabel('Telefone').fill('31 98877-6655');
  await painel.getByLabel('Número da CNH').fill(cnhFicticia());
  await painel.getByRole('button', { name: 'D', exact: true }).click();
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await painel.getByRole('button', { name: 'Salvar operador' }).click();
  await page.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { name: 'Lívia Moreira' })).toBeVisible();

  // CA-5: pode dirigir, com o aviso dos três sem data e o selo 3
  await expect(page.locator('.topo .situacao')).toHaveText('✓Pode dirigir');
  await expect(page.locator('.quadro')).toContainText(
    'Pode dirigir, mas falta informar a validade de: CNH, curso de transporte coletivo e exame toxicológico.',
  );
  await expect(page.locator('.abas .selo')).toContainText('3');

  // CA-11: informar a CNH com data já passada
  await page.getByRole('button', { name: /^Documentos/ }).click();
  await expect(page).toHaveURL(/aba=documentos/);
  const cnh = page.locator('tbody tr', { hasText: 'CNH' });
  await cnh.getByRole('button', { name: 'Informar' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toContainText('CNH de Lívia Moreira · ainda sem validade.');
  await modal.getByRole('textbox', { name: 'Validade' }).fill('01/10/2026');
  await expect(modal).toContainText(
    'Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”.',
  );
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(
    'Validade de CNH informada. O cadastro de Lívia Moreira está como “Não pode dirigir”.',
  );
  await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');

  // CA-12: o laudo do exame é protegido; abrir busca pela API e grava a leitura
  const exame = page.locator('tbody tr', { hasText: 'Exame toxicológico' });
  await exame.getByRole('button', { name: 'Informar' }).click();
  await modal.locator('input[type="file"]').setInputFiles({
    name: 'laudo-livia.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await modal.getByRole('textbox', { name: 'Validade' }).fill('10/09/2028');
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Validade de exame toxicológico informada.');
  await expect(exame).toContainText('Arquivo protegido');
  await expect(exame).not.toContainText('laudo-livia');

  const [novaAba, resposta] = await Promise.all([
    page.context().waitForEvent('page'),
    page.waitForResponse((r) => /\/documentos\/[0-9a-f-]+\/arquivo$/.test(r.url())),
    exame.getByRole('button', { name: /^Abrir/ }).click(),
  ]);
  expect(resposta.status()).toBe(200);
  expect(resposta.headers()['content-type']).toContain('application/pdf');
  expect(resposta.headers()['content-disposition']).not.toContain('laudo-livia');
  await novaAba.close();

  // RN-9: as entradas aparecem no histórico do motorista
  await page.getByRole('button', { name: 'Resumo' }).click();
  const historico = page.locator('.historico');
  await expect(historico).toContainText('CNH — validade informada: 01/10/2026');
  await expect(historico).toContainText('Exame toxicológico — validade informada: 10/09/2028');
  await expect(historico).toContainText('Exame toxicológico — arquivo anexado');
});
