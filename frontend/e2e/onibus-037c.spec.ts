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
  await page.goto(`/cadastros/onibus/${id}${aba ? `?aba=${aba}` : ''}`);
  // O número grande só aparece no Resumo; nas outras abas, o caminho do topo.
  await expect(page.locator('.caminho [aria-current=page]')).toHaveText(prefixo);
  if (!aba) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);
  }
  return id;
}

/** O item da linha do tempo pelo título ("Quebra · OC-0405"). */
const itemDaAba = (page: Page, titulo: string) =>
  page.locator('mv-aba-problemas-do-onibus li', { has: page.locator('.titulo', { hasText: titulo }) });

// O seed é compartilhado pelos testes: aqui só se lê, abre e cancela, sem gravar nada.

test('037c CA-1, CA-2, CA-4 e CA-11: a aba Problemas do 1009, do 1006 e do 1010; a OC-0405 abre', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirFicha(page, '1009', 'problemas');
  await expect(page.getByRole('button', { name: /^Problemas/ })).toContainText('1');
  const oc = itemDaAba(page, 'Quebra · OC-0405');
  await expect(oc.locator('.quando')).toHaveText(/^\d{2}\/\d{2} · 05:28$/);
  await expect(oc).toContainText('Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2');
  await expect(oc.locator('.pilula')).toHaveText('em andamento');
  await oc.locator('a').click();
  await expect(page).toHaveURL(/\/ocorrencias\/[^/]+$/);

  await abrirFicha(page, '1006', 'problemas');
  await expect(itemDaAba(page, 'Avaria · OC-0402').locator('.pilula')).toHaveText('resolvido');
  await expect(itemDaAba(page, 'Avaria · OC-0402').locator('.quando')).toHaveText(/ · 14:12$/);

  await abrirFicha(page, '1010', 'problemas');
  await expect(page.locator('mv-aba-problemas-do-onibus')).toHaveText('Nenhum problema nos últimos 90 dias.');

  // CA-11: o tráfego e a manutenção veem a mesma aba.
  for (const email of ['julio.ramos@exemplo.com.br', 'edson.pires@exemplo.com.br']) {
    await page.context().clearCookies();
    await entrar(page, email);
    await abrirFicha(page, '1009', 'problemas');
    await expect(itemDaAba(page, 'Quebra · OC-0405').locator('.pilula')).toHaveText('em andamento');
  }
});

test('037c CA-5 e CA-6: a aba Manutenção do 1009 e do 1006; "Abrir conserto" abre a "Nova OS"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await abrirFicha(page, '1009', 'manutencao');
  await expect(page.locator('mv-aba-manutencao h3')).toHaveText([
    'Plano preventivo',
    'Consertos abertos',
    'Histórico de consertos',
  ]);
  await expect(page.locator('.item-do-plano')).toHaveCount(5);
  await expect(page.locator('.item-do-plano .apoio').first()).toHaveText(/^a cada /);
  await expect(page.locator('.item-do-plano [role=progressbar]')).toHaveCount(5);
  const cartao = page.locator('.cartao-da-os', { hasText: 'OS-0241' });
  await expect(cartao).toContainText('impede de rodar');
  await expect(cartao).toContainText('Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa.');
  await expect(cartao).toContainText('Própria · Edson Pires');
  await expect(cartao).toContainText(/Aberto \d{2}\/\d{2} 05:40 · previsão \d{2}\/\d{2} 12:00/);
  await expect(page.locator('mv-aba-manutencao')).toContainText('Nenhum conserto registrado ainda.');

  await page.getByRole('button', { name: 'Abrir conserto' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Nova OS' })).toBeVisible();
  await expect(painel).toContainText('1009');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await abrirFicha(page, '1006', 'manutencao');
  await expect(page.locator('mv-aba-manutencao')).toContainText('Nenhum conserto aberto.');
  const conserto = page.locator('.linha-do-historico', { hasText: 'Troca do retrovisor direito.' });
  await expect(conserto.locator('.custo')).toHaveText('R$ 800,00');

  await abrirFicha(page, '1012', 'manutencao');
  await expect(page.locator('mv-aba-manutencao')).not.toContainText('OS-0230');

  await page.context().clearCookies();
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await abrirFicha(page, '1009', 'manutencao');
  await expect(page.locator('.item-do-plano').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir conserto' })).toHaveCount(0);
});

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
  await page.goto('/cadastros/onibus');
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
  await page.goto('/cadastros/onibus');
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
