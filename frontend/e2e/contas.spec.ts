import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 027, ponta a ponta com o seed: as datas das contas são relativas ao dia de hoje (plano
 * acelerado, seção 4), então os textos ("vencida há 6 dias", "vence amanhã") e os totais são os
 * mesmos em qualquer dia; as datas em si não são fixadas aqui.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('027 CA-6, CA-1 e CA-2: do cartão do Início ao em atraso, ao resumo e à aba A pagar com o filtro Frota', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const cartao = page.locator('.cartao[data-chave="proximos-30-dias"]');
  // Os 4 valores grandes, sem os centavos, como no A1 (polimento do Início).
  await expect(cartao.locator('.quadro')).toHaveText([
    /A receber\s+R\$ 410\.618\s+\+ R\$ 24\.200 em atraso/,
    /A pagar\s+R\$ 303\.230/,
    /Saldo hoje\s+R\$ 248\.400/,
    /Saldo previsto\s+R\$ 355\.788\s+se tudo for pago e recebido/,
  ]);

  await cartao.getByRole('link', { name: /em atraso/ }).click();
  await expect(page).toHaveURL(/\/financeiro\/contas\?aba=receber&situacao=em_atraso$/);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('NF 1.282');
  await expect(page.locator('tbody tr')).toContainText('vencida há 6 dias');

  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  const resumo = page.locator('.resumo-contas');
  await expect(resumo).toContainText('R$ 410.618,00');
  await expect(resumo).toContainText('+ R$ 24.200,00 em atraso');
  await expect(resumo).toContainText('R$ 303.230,00');
  await expect(resumo).toContainText('R$ 248.400,00');
  await expect(resumo).toContainText('R$ 355.788,00');
  await expect(page.locator('details[data-situacao="a_vencer"] tbody tr')).toHaveCount(5);
  await expect(page.locator('details[data-situacao="quitada"]')).toContainText('NF 1.276');

  await page.getByRole('tab', { name: 'A pagar' }).click();
  await expect(page).toHaveURL(/aba=pagar/);
  await expect(page.locator('details[data-situacao="em_atraso"]')).toHaveCount(0);
  const aVencer = page.locator('details[data-situacao="a_vencer"] tbody tr');
  await expect(aVencer).toHaveCount(10);
  await expect(aVencer.first()).toContainText('R$ 143.900,00');
  await expect(aVencer.first()).toContainText('vence amanhã');

  await page.goto('/financeiro/contas?aba=pagar&categoria=Frota');
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('3 contas · R$ 23.790,00');
  await expect(page.locator('.filtro-ativo')).toHaveText(/Categoria: Frota\s*×/);
});

test('027 CA-4: o tráfego não vê Financeiro no menu e recebe "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).not.toContainText(
    'Financeiro',
  );
  await page.goto('/financeiro/contas');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
