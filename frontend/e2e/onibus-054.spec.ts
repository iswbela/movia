import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** Um PNG fictício de 1×1 (gerado aqui; nenhuma foto real no repositório), com enchimento depois do fim. */
function png(tamanho = 0): Buffer {
  const imagem = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  return tamanho > imagem.length ? Buffer.concat([imagem, Buffer.alloc(tamanho - imagem.length)]) : imagem;
}

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function abrirFicha(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const id = ((await r.json()) as { id: string; prefixo: string }[]).find((o) => o.prefixo === prefixo)!.id;
  await page.goto(`/onibus/${id}`);
  await expect(page.locator('main h1')).toHaveText(prefixo);
  return id;
}

const quadro = (page: Page, posicao: string) => page.locator(`.galeria .foto[data-posicao="${posicao}"]`);
const linhaDaFoto = (page: Page, posicao: string) =>
  page.getByRole('dialog').locator(`.linha-da-foto[data-posicao="${posicao}"]`);

/** O painel Editar no passo Fotos (054, RN-2). */
async function passoFotos(page: Page) {
  await page.locator('.acoes').getByRole('button', { name: 'Editar' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByRole('button', { name: '3. Fotos' }).click();
  await expect(linhaDaFoto(page, 'frente')).toBeVisible();
  return painel;
}

async function enviarFoto(page: Page, posicao: string, nome: string, conteudo: Buffer, mimeType = 'image/png') {
  const linha = linhaDaFoto(page, posicao);
  await linha.getByRole('button', { name: /^(Enviar foto|Trocar a foto)/ }).click();
  await expect(linha.locator('.area-da-foto')).toContainText('Arraste a foto aqui, ou escolha um arquivo');
  await linha.locator('input[type="file"]').setInputFiles({ name: nome, mimeType, buffer: conteudo });
}

async function salvar(page: Page) {
  const resposta = page.waitForResponse((r) => /\/api\/onibus\/[^/]+\/cadastro$/.test(r.url()));
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar alterações' }).click();
  expect((await resposta).status()).toBe(200);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.describe.configure({ timeout: 180_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('054: fotos do ônibus (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('CA-6, CA-4, CA-3, CA-1 e CA-2: Novo sem fotos; recusa; cancelar não muda; enviar, trocar e excluir', async ({
    page,
  }) => {
    await entrar(page, 'marcela.bastos@exemplo.com.br');

    // CA-6: o "Novo ônibus" não tem o passo Fotos.
    await page.goto('/onibus');
    await page.getByRole('button', { name: 'Novo ônibus' }).first().click();
    await expect(page.getByRole('dialog').getByRole('button', { name: '2. Documentos' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: '3. Fotos' })).toHaveCount(0);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

    await abrirFicha(page, '1005');

    // CA-4: PDF e foto de 12 MB recusados na tela.
    await passoFotos(page);
    await enviarFoto(page, 'frente', 'documento.pdf', Buffer.from('%PDF-1.4 teste'), 'application/pdf');
    await expect(linhaDaFoto(page, 'frente').locator('.erro')).toHaveText('Envie uma foto (JPG ou PNG).');
    await linhaDaFoto(page, 'frente')
      .locator('input[type="file"]')
      .setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: png(12 * 1024 * 1024) });
    await expect(linhaDaFoto(page, 'frente').locator('.erro')).toHaveText(
      'O arquivo passa de 10 MB. Envie um arquivo menor.',
    );

    // CA-3: a foto nova fica "Nova" e não vale com "Cancelar".
    await enviarFoto(page, 'lateral', 'lateral.png', png(1024));
    await expect(linhaDaFoto(page, 'lateral').locator('.selo-da-foto')).toHaveText('Nova');
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(quadro(page, 'lateral')).toContainText('Sem foto');

    // CA-1: a foto da frente (2 MB) e a da lateral; a do interior continua sem foto.
    await passoFotos(page);
    await enviarFoto(page, 'frente', 'frente.png', png(2 * 1024 * 1024));
    await enviarFoto(page, 'lateral', 'lateral.png', png(4096));
    await salvar(page);
    await expect(page.locator('section.historico')).toContainText('Foto da lateral enviada');
    await expect(quadro(page, 'frente').locator('img')).toBeVisible();
    await expect(quadro(page, 'lateral').locator('img')).toBeVisible();
    await expect(quadro(page, 'interior')).toContainText('Sem foto');
    const frenteAntiga = await quadro(page, 'frente').locator('img').getAttribute('src');

    // CA-2: troca a frente e exclui a lateral; o histórico diz quem fez.
    await passoFotos(page);
    await enviarFoto(page, 'frente', 'frente-nova.png', png(8192));
    await linhaDaFoto(page, 'lateral').getByRole('button', { name: 'Excluir a foto: Lateral' }).click();
    await expect(linhaDaFoto(page, 'lateral').locator('.selo-da-foto')).toHaveText('Será excluída');
    await salvar(page);
    // A ficha recarrega depois de salvar: a foto nova tem outro endereço.
    await expect(quadro(page, 'frente').locator('img')).not.toHaveAttribute('src', frenteAntiga!);
    await expect(quadro(page, 'frente').locator('img')).toBeVisible();
    await expect(quadro(page, 'lateral')).toContainText('Sem foto');
    const historico = page.locator('section.historico');
    await expect(historico).toContainText('Foto da frente trocada');
    await expect(historico).toContainText('Foto da lateral excluída');
    await expect(historico.locator('.entrada').first()).toContainText('Marcela Bastos');
  });

  test('CA-7 e CA-8: o tráfego amplia a foto, sem o painel; a foto que não carrega volta a "Sem foto"', async ({
    page,
  }) => {
    await entrar(page, 'julio.ramos@exemplo.com.br');
    await abrirFicha(page, '1005');
    await expect(page.locator('.acoes').getByRole('button', { name: 'Editar' })).toHaveCount(0);
    await quadro(page, 'frente').getByRole('button', { name: 'Ampliar a foto: Frente' }).click();
    const modal = page.getByRole('dialog', { name: 'Foto · Frente · ônibus 1005' });
    await expect(modal).toBeVisible();
    await expect(modal.locator('img')).toBeVisible();
    await expect(modal).toContainText(/Enviada por Marcela Bastos em \d{2}\/\d{2}\/\d{4}/);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    // CA-8: a imagem indisponível.
    await page.route('**/api/onibus/*/fotos/*', (r) => r.fulfill({ status: 503, body: '' }));
    await page.reload();
    await expect(page.locator('main h1')).toHaveText('1005');
    await expect(quadro(page, 'frente')).toContainText('Sem foto');
    await expect(page.locator('section.historico')).toBeVisible();
  });
});
