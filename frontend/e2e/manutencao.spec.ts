import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 024, ponta a ponta com o seed. As datas das OS e do plano são relativas a hoje (RN-8), e
 * "parado há" depende da hora: o teste confere os textos que não mudam com o relógio.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('024 CA-5, CA-1 e CA-2: a Frota do Início mostra a oficina, e a OS-0241 abre no painel', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // 031, RN-8: o cartão Frota mostra os parados com o motivo e leva à Escala.
  await expect(page.locator('.cartao[data-chave="frota"] .descricao')).toContainText(
    '1009 (oficina), 1015 (revisão)',
  );
  await page.goto('/manutencao?aba=os');
  await expect(page).toHaveURL(/\/manutencao\?aba=os$/);

  await expect(page.locator('.abertas')).toHaveText('5 OS abertas');
  const coluna = (rotulo: string) =>
    page.locator('.coluna', { has: page.getByRole('heading', { name: rotulo }) });
  await expect(coluna('Aberta').locator('.contagem')).toHaveText('2');
  await expect(coluna('Em diagnóstico').locator('.numero-os')).toHaveText(['OS-0241']);
  await expect(coluna('Concluída').locator('.numero-os')).toHaveText([
    'OS-0235',
    'OS-0233',
    'OS-0231',
  ]);
  await expect(page.getByRole('button', { name: 'Abrir a OS-0231' })).toContainText('RETRABALHO');
  await expect(page.getByRole('button', { name: 'Abrir a OS-0241' })).toContainText('Impede rodar');
  await expect(page.getByRole('button', { name: 'Abrir a OS-0241' })).toContainText(
    /parado há \d+ h/,
  );

  await page.getByRole('switch').check();
  await expect(coluna('Cancelada').locator('.numero-os')).toHaveText(['OS-0230']);

  await page.getByRole('button', { name: 'Abrir a OS-0241' }).click();
  await expect(page).toHaveURL(/\/manutencao\/os\/[0-9a-f-]+/);
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'OS-0241' })).toBeVisible();
  await expect(painel).toContainText('Ocorrência OC-0405 (quebra em viagem)');
  await expect(painel).toContainText('Edson Pires');

  // O endereço do painel abre direto.
  await page.reload();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'OS-0241' })).toBeVisible();
});

test('024 CA-3 e CA-4: plano com o filtro "Vencida" e a ficha do 1009 na oficina', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.goto('/manutencao?aba=plano');
  await expect(page.locator('.tabela-plano tbody tr')).toHaveCount(88);
  await expect(page.locator('.tabela-plano tbody tr').first()).toContainText('vencida há 1.200 km');
  await page.goto('/manutencao?aba=plano&situacao=vencida');
  await expect(page.locator('.tabela-plano tbody tr')).toHaveCount(2);

  await page.goto('/onibus');
  await page.locator('tbody tr', { hasText: '1009' }).click();
  await expect(page.locator('.topo .situacao')).toHaveText('◔Na oficina');
  await expect(page.locator('.quadro')).toContainText('Na oficina pela OS-0241 (em diagnóstico)');
  // 042: a aba "Problemas e consertos" tem o selo "1" (a OC-0405 com a OS-0241), no nome acessível.
  await page.getByRole('button', { name: /^Problemas e consertos/ }).click();
  await expect(page).toHaveURL(/\?aba=problemas$/);
  // A quebra com a faixa do conserto e o plano em linhas com barra.
  await expect(page.locator('.agora .faixa')).toContainText('OS-0241');
  await expect(page.locator('.linha-do-plano')).toHaveCount(5);

  // A OS abre sobre a ficha e, ao fechar, volta para "Problemas e consertos" (042 RN-15).
  await page.getByRole('button', { name: 'Ver OS-0241' }).click();
  await expect(page).toHaveURL(/\/os\/[^/?]+\?aba=problemas$/);
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'OS-0241' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await expect(page).toHaveURL(/\/onibus\/[^/]+\?aba=problemas$/);
  await expect(page.locator('.agora .faixa')).toContainText('OS-0241');

  // Polimento: "2 na oficina" na lista de ônibus filtra o 1009 e o 1015.
  await page.goto('/onibus');
  await page.locator('.contador.oficina').click();
  await expect(page.locator('tbody td.prefixo')).toHaveText(['1009', '1015']);
});

/** Arrasta o cartão até a coluna como o mouse faria (o CDK começa a arrastar depois de 5 px). */
async function arrastar(page: Page, numero: string, coluna: string) {
  const cartao = await page.getByRole('button', { name: `Abrir a ${numero}` }).boundingBox();
  const destino = await page
    .locator('.coluna', { has: page.getByRole('heading', { name: coluna, exact: true }) })
    .boundingBox();
  if (!cartao || !destino) {
    throw new Error(`Cartão ${numero} ou coluna ${coluna} fora da tela`);
  }
  await page.mouse.move(cartao.x + cartao.width / 2, cartao.y + cartao.height / 2);
  await page.mouse.down();
  await page.mouse.move(cartao.x + cartao.width / 2 + 12, cartao.y + cartao.height / 2 + 12, {
    steps: 4,
  });
  await page.mouse.move(destino.x + destino.width / 2, destino.y + 80, { steps: 20 });
  await page.mouse.up();
}

test('024b CA-1, CA-4 e CA-15: arrastar para uma coluna proibida não muda nada; o detalhe tem "Mudar status" e o histórico', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.goto('/manutencao?aba=os');
  const coluna = (rotulo: string) =>
    page.locator('.coluna', { has: page.getByRole('heading', { name: rotulo, exact: true }) });
  await expect(coluna('Aberta').locator('.contagem')).toHaveText('2');
  let enviou = false;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/manutencao/')) {
      enviou = true;
    }
  });

  await arrastar(page, 'OS-0240', 'Concluída');

  await expect(page.locator('.recusa')).toContainText(
    'Antes de concluir, a OS precisa passar por Em execução.',
  );
  await expect(coluna('Aberta').locator('.numero-os')).toHaveText(['OS-0239', 'OS-0240']);
  await expect(page.locator('.coluna .contagem')).toHaveText(['2', '1', '1', '1', '3']);
  expect(enviou).toBe(false);

  await page.getByRole('button', { name: 'Abrir a OS-0241' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.locator('.botao-status')).toHaveText([
    'Aguardando peça',
    'Em execução',
    'Cancelar OS',
  ]);
  await expect(painel.locator('.historico-da-os')).toBeVisible();
});

test('024b CA-19: administrativo vê o detalhe e o histórico, sem arrastar e sem "Mudar status"', async ({
  page,
}) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/manutencao?aba=os');
  await expect(page.locator('.cartao-os').first()).toBeVisible();
  await expect(page.locator('.cartao-os.arrastavel')).toHaveCount(0);

  await page.getByRole('button', { name: 'Abrir a OS-0241' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'OS-0241' })).toBeVisible();
  await expect(painel.locator('.historico-da-os')).toBeVisible();
  await expect(painel.locator('.mudar-status')).toHaveCount(0);
});

// 024c: só as validações e o que aparece na tela, sem gravar (o seed é compartilhado pelos outros
// testes); abrir, editar e corrigir custos estão cobertos pela API com o seed limpo em cada teste.
test('024c CA-5, CA-3 e CA-12: "Nova OS" vazio não envia nada; "Gerar OS" e a OS aberta no plano', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.goto('/manutencao?aba=os');
  await page.getByRole('button', { name: 'Nova OS' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Nova OS' })).toBeVisible();
  await expect(painel.getByLabel('Responsável')).toHaveValue('Edson Pires');

  let enviou = false;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/manutencao/os')) {
      enviou = true;
    }
  });
  await painel.getByRole('button', { name: 'Abrir OS' }).click();
  for (const erro of [
    'Escolha o ônibus',
    'Escolha o tipo',
    'Descreva o serviço',
    'Escolha a origem',
    'Diga se o ônibus pode rodar',
  ]) {
    await expect(painel).toContainText(erro);
  }
  await expect(painel).toContainText('Corrija os campos marcados para continuar.');
  expect(enviou).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/manutencao?aba=plano');
  const linha = (prefixo: string, item: string) =>
    page.locator('.tabela-plano tbody tr', { hasText: item }).filter({
      has: page.locator('td.prefixo', { hasText: prefixo }),
    });
  await expect(linha('1005', 'Troca de óleo do motor e filtros')).toContainText('OS-0240 aberta');
  await expect(
    linha('1003', 'Alinhamento e balanceamento').getByRole('button', { name: 'Gerar OS' }),
  ).toBeVisible();
});

test('024c CA-12: tráfego não vê "Nova OS" nem "Gerar OS"', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/manutencao?aba=plano');
  await expect(page.locator('.tabela-plano')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova OS' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gerar OS' })).toHaveCount(0);
});
