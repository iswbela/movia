import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 030c, ponta a ponta com o seed: os custos, a frota e as premissas entram na competência do mês
 * anterior ao de hoje, como as medições (026), então os números são os mesmos em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('030c CA-1, CA-2, CA-6 e CA-8: o endereço antigo abre a seção; a premissa muda a estimativa; a gaveta do Vida Plena', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/financeiro/rentabilidade');
  await expect(page).toHaveURL(/\/financeiro\?ver=rentabilidade$/);

  const secao = page.locator('#fin-rent');
  await expect(
    secao.getByRole('heading', { name: 'Os contratos parecem rentáveis?' }),
  ).toBeVisible();
  const vidaPlena = secao.locator('.linha.contrato', { hasText: 'CT-2026-001' });
  await expect(vidaPlena).toContainText('≈ −R$ 4.123');
  await expect(vidaPlena).toContainText('parece dar prejuízo');
  await expect(secao.locator('.linha.total')).toContainText('≈ 7,4%');

  await secao.getByLabel('Motoristas: Por motorista').fill('6.000');
  await expect(vidaPlena).toContainText('≈ −R$ 6.923');
  await expect(secao.locator('.linha.total')).toContainText('com as premissas de setembro: ≈ 7,4%');
  await secao.getByRole('button', { name: 'Voltar às premissas de setembro' }).click();
  await expect(vidaPlena).toContainText('≈ −R$ 4.123');

  await vidaPlena.click();
  const gaveta = page.getByRole('dialog', { name: 'Hospital Vida Plena' });
  await expect(gaveta).toContainText('R$ 180 por viagem (extra também R$ 180)');
  // A data acompanha o dia da massa (ADR-030): confere só o número da viagem.
  await expect(gaveta).toContainText(/V-\d{8}-025/);
  await page.keyboard.press('Escape');
  await expect(gaveta).toBeHidden();
});

test('030c CA-9: o tráfego recebe "Acesso não autorizado" no endereço antigo da Rentabilidade', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/financeiro/rentabilidade');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
