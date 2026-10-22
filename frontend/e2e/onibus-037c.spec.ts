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

/** O id do ônibus pelo prefixo, pela API da lista (a sessão é a da página). */
async function idDoOnibus(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const frota = (await r.json()) as { id: string; prefixo: string }[];
  return frota.find((o) => o.prefixo === prefixo)!.id;
}

async function abrirFicha(page: Page, prefixo: string, aba?: string) {
  const id = await idDoOnibus(page, prefixo);
  await page.goto(`/onibus/${id}${aba ? `?aba=${aba}` : ''}`);
  // O número grande só aparece no Resumo; nas outras abas, o caminho do topo.
  await expect(page.locator('.caminho [aria-current=page]')).toHaveText(prefixo);
  if (!aba) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);
  }
  return id;
}

// As abas Problemas e Manutenção da 037c viraram "Problemas e consertos" na 042 (onibus-042.spec.ts).

// O seed é compartilhado pelos testes: aqui só se lê, abre e cancela, sem gravar nada.

test('037c CA-7, CA-8 e CA-9: Documentos do 1011, o painel "Novo ônibus" e o "Desativar" do 1009 e do 1010', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');

  // CA-7: a licença vencida com o botão grafite e o modal no padrão.
  await abrirFicha(page, '1011', 'documentos');
  const licenca = page.locator('mv-aba-documentos tbody tr', { hasText: 'Licença de fretamento' });
  await expect(licenca.locator('.botao-linha')).toHaveText('Anexar renovado');
  await expect(licenca.locator('.botao-linha')).not.toHaveClass(/claro/);
  await licenca.getByRole('button', { name: 'Anexar renovado' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Anexar documento renovado' })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Salvar e atualizar validade' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Cancelar' }).click();

  // CA-9: com linha padrão, o aviso laranja; a Reserva sem ele.
  await abrirFicha(page, '1009');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  const confirmar = page.getByRole('dialog');
  await expect(confirmar.getByRole('heading', { name: 'Desativar o ônibus 1009?' })).toBeVisible();
  await expect(confirmar.locator('.opcao')).toHaveText(['Vendido', 'Sucata', 'Devolvido']);
  await expect(confirmar.locator('.aviso')).toHaveText(
    'As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala.',
  );
  await expect(confirmar.getByRole('button', { name: 'Desativar' })).toBeDisabled();
  await confirmar.getByRole('button', { name: 'Cancelar' }).click();
  await abrirFicha(page, '1010');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Desativar o ônibus 1010?' })).toBeVisible();
  await expect(page.getByRole('dialog').locator('.aviso')).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

  // CA-8: o painel de 620 px, o título e o "Continuar" cinza enquanto o passo Dados tem erro.
  await page.goto('/onibus');
  await page.getByRole('button', { name: 'Novo ônibus' }).first().click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Novo ônibus' })).toBeVisible();
  const largura = await painel.evaluate((e) => e.getBoundingClientRect().width);
  expect(Math.round(largura)).toBe(620);
  await expect(painel.locator('.passos .passo')).toHaveText(['1. Dados', '2. Documentos']);
  await expect(painel.getByRole('button', { name: 'Continuar' })).toHaveClass(/com-erro/);
  await painel.getByRole('button', { name: 'Cancelar' }).click();
});

test('037c CA-10: a importação sem barra de passos, com "Colunas encontradas" e o resumo em faixas', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/onibus');
  await page.getByRole('button', { name: 'Importar planilha' }).first().click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Importar planilha da frota' })).toBeVisible();
  await expect(modal.locator('.passo')).toHaveCount(0);
  await expect(modal).toContainText('Arraste a planilha do Excel aqui');
  await expect(modal).toContainText('ou escolha um arquivo (.xlsx ou .csv)');
  await expect(modal).toContainText('Você não precisa digitar tudo: o sistema lê a planilha que você já usa.');

  const csv = ['Prefixo;Placa;Modelo;Ano;Lugares', '9101;TST9A01;Modelo de teste;2024;44', '9102;XX;Modelo de teste;2024;44'];
  await modal.getByLabel('Escolher a planilha').setInputFiles({
    name: 'frota-037c.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.join('\n'), 'utf-8'),
  });
  await expect(modal.locator('.faixa-do-arquivo')).toHaveText(/frota-037c\.csv\s*· 2 linhas/);
  await expect(modal).toContainText('Colunas encontradas');
  await expect(modal.locator('.coluna-encontrada .titulo-da-coluna')).toHaveText([
    'Prefixo',
    'Placa',
    'Modelo',
    'Ano',
    'Lugares',
  ]);
  await expect(modal.locator('.coluna-encontrada .exemplo').first()).toHaveText('ex.: 9101');
  await modal.getByRole('button', { name: 'Continuar' }).click();

  await expect(modal.locator('.faixa').first()).toHaveText(/^1\s*ônibus novo · 9101$/);
  await expect(modal.locator('.faixa.erros')).toHaveText(/^1\s*linha com erro · fica de fora$/);
  await expect(modal.getByRole('button', { name: 'Importar 1 ônibus' })).toBeEnabled();
  await modal.getByRole('button', { name: 'Voltar' }).click();
  await modal.getByRole('button', { name: 'Voltar' }).click();
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
