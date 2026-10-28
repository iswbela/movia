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

async function abrirOnibus(page: Page) {
  await page.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(page).toHaveURL(/\/onibus$/);
}

/** Prefixo e placa que não se repetem entre execuções (o banco local guarda o que os testes criam). */
function identidadeNova() {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letra = () => letras[Math.floor(Math.random() * letras.length)];
  const digito = () => String(Math.floor(Math.random() * 10));
  return {
    prefixo: `DOC-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    placa: `${letra()}${letra()}${letra()}${digito()}${letra()}${digito()}${digito()}`,
  };
}

/** Um PDF mínimo: o servidor confere o conteúdo, não só a extensão. */
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('011a CA-9, CA-11 e CA-6: o 1011 parado na lista e na ficha; a aba tem endereço próprio', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirOnibus(page);

  await expect(page.locator('.contadores')).toContainText('1 parado por documento');
  const linha = page.getByRole('row', { name: 'Abrir a ficha do 1011' });
  await expect(linha).toContainText('Parado (documento)');
  await expect(linha).toContainText(/licença de fretamento venceu há \d+ dias?/);

  await page.locator('.contador.parados').click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByText('Situação: Parado (documento)')).toBeVisible();

  await linha.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1011');
  await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');
  await expect(page.locator('.quadro')).toContainText(
    `Parado por documento vencido: licença de fretamento (venceu em ${data(-6)}). Não pode entrar na escala.`,
  );

  // CA-6: o endereço da aba abre direto nela
  await page.goto(page.url() + '?aba=documentos');
  await expect(page.locator('.aba.atual')).toContainText('Documentos');
  const licenca = page.locator('tbody tr', { hasText: 'Licença de fretamento' });
  await expect(licenca).toContainText(data(-6));
  await expect(licenca).toContainText('vencido há');
  // CA-23: o diretor só consulta
  await expect(page.getByRole('button', { name: 'Anexar renovado' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page).not.toHaveURL(/aba=documentos/);
  await expect(page.locator('.historico')).toBeVisible();
});

test('011a CA-7, CA-15 e CA-21: ônibus novo sem documentos; informar com arquivo e abrir o protegido', async ({
  page,
}) => {
  const { prefixo, placa } = identidadeNova();
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const empresas = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await empresas.getByText('Viação Ipê Dourado').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirOnibus(page);

  await page.getByRole('button', { name: 'Novo ônibus' }).first().click();
  const painel = page.getByRole('dialog');
  await painel.getByRole('textbox', { name: /^Prefixo/ }).fill(prefixo);
  await painel.getByRole('textbox', { name: /^Placa/ }).fill(placa);
  await painel.getByRole('button', { name: 'Micro' }).click();
  await painel.getByRole('textbox', { name: /^Modelo/ }).fill('Volare W9 Fly');
  await painel.getByRole('textbox', { name: /^Ano/ }).fill('2025');
  await painel.getByRole('textbox', { name: /^Lugares/ }).fill('30');
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await painel.getByRole('button', { name: 'Salvar ônibus' }).click();
  await page.getByRole('status').getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);

  // CA-7 (037b CA-10): sem documentos, aviso no quadro e selo 4
  await expect(page.locator('.quadro')).toContainText(
    'Pronto para rodar — reserva livre agora. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
  );
  await expect(page.locator('.abas .selo')).toContainText('4');

  // CA-15: informar o CRLV com arquivo
  await page.getByRole('button', { name: /^Documentos/ }).click();
  await expect(page).toHaveURL(/aba=documentos/);
  const crlv = page.locator('tbody tr', { hasText: 'CRLV' });
  await expect(crlv).toContainText('sem data — completar');
  await crlv.getByRole('button', { name: 'Informar' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Informar documento' })).toBeVisible();
  await expect(modal).toContainText(`CRLV do ${prefixo} · ainda sem validade.`);
  await modal.locator('input[type="file"]').setInputFiles({
    name: 'crlv-novo.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await expect(modal).toContainText('crlv-novo.pdf');
  await modal.getByRole('textbox', { name: 'Validade' }).fill('10/03/2027');
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Validade de CRLV informada.');
  await expect(crlv).toContainText('10/03/2027');
  await expect(crlv).toContainText('em dia');
  await expect(crlv).toContainText('Arquivo protegido');
  await expect(crlv).not.toContainText('crlv-novo.pdf');
  await expect(page.locator('.abas .selo')).toContainText('3');

  // CA-21: abrir o arquivo protegido busca o PDF pela API (com a leitura registrada) e abre uma aba nova.
  // Sem interface, o Chromium não tem visualizador de PDF e trata o conteúdo como download; por isso
  // o teste confere a resposta, e não o endereço da aba.
  const [novaAba, resposta] = await Promise.all([
    page.context().waitForEvent('page'),
    page.waitForResponse((r) => /\/documentos\/[0-9a-f-]+\/arquivo$/.test(r.url())),
    crlv.getByRole('button', { name: /^Abrir/ }).click(),
  ]);
  expect(resposta.status()).toBe(200);
  expect(resposta.headers()['content-type']).toContain('application/pdf');
  expect(resposta.headers()['cache-control']).toContain('no-store');
  await expect(crlv).not.toContainText('Não foi possível abrir o arquivo agora.');
  await novaAba.close();

  // RN-20: informar com data passada deixa o ônibus parado
  const licenca = page.locator('tbody tr', { hasText: 'Licença de fretamento' });
  await licenca.getByRole('button', { name: 'Informar' }).click();
  await modal.getByRole('textbox', { name: 'Validade' }).fill('01/09/2026');
  await expect(modal).toContainText(
    `Essa validade já passou: o ${prefixo} vai ficar parado por documento.`,
  );
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(
    `Validade de licença de fretamento informada. O ${prefixo} está parado por documento.`,
  );
  await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');

  // RN-29: as entradas aparecem no histórico do ônibus
  await page.getByRole('button', { name: 'Resumo' }).click();
  const historico = page.locator('.historico');
  await expect(historico).toContainText('CRLV — validade informada: 10/03/2027');
  await expect(historico).toContainText('CRLV — arquivo anexado');
  await expect(historico).toContainText('Licença de fretamento — validade informada: 01/09/2026');
});
