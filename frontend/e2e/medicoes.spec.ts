import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 026, ponta a ponta com o seed: as medições entram na competência do mês anterior ao de hoje,
 * com os totais gravados da massa (RN-2), então os números são os mesmos em qualquer dia. As datas e
 * os códigos das viagens com falha mudam com o dia (notas do analista), por isso o teste não os fixa.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('026 CA-6, CA-1, CA-3 e CA-2: do cartão do Início à lista, ao filtro e ao detalhe do CT-2024-007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const cartao = page.locator('.cartao[data-chave="mes-anterior"]');
  await expect(cartao.locator('.grande')).toHaveText([
    /R\$ 410\.535,00\s+valor medido/,
    /99,1%\s+pontualidade/,
  ]);
  await expect(cartao.locator('.faixa .segmento.cheio')).toHaveCount(1);
  await expect(cartao).toContainText('Só 1 de 5 medições foi faturada');

  await cartao.locator('.grande').first().click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes$/);
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await expect(page.locator('tfoot')).toContainText('1.384');
  await expect(page.locator('tfoot')).toContainText('99,1%');
  await expect(page.locator('tfoot')).toContainText('R$ 410.535,00');

  await page.goto('/financeiro/medicoes?status=faturada');
  await expect(page.locator('tbody .contrato')).toHaveText(['CT-2025-009']);
  await expect(page.locator('tbody')).toContainText('Faturada · NF 1.284');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(5);

  // Na ordem das linhas dos contratos, como no design; "Abrir →" em cada linha.
  await expect(page.locator('tbody .contrato')).toHaveText([
    'CT-2024-007',
    'CT-2025-002',
    'CT-2023-011',
    'CT-2025-009',
    'CT-2026-001',
  ]);
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText(
    'Total medido: R$ 410.535,00 · 1 de 5 faturada',
  );
  await page.getByRole('button', { name: 'Abrir a medição do CT-2024-007' }).click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes\/[0-9a-f-]{36}$/);
  await expect(page.locator('h1')).toHaveText(/^Mineração Pedra Alta — /);
  await expect(page.locator('.cabecalho-medicao')).toContainText('Em conferência');
  await expect(page.locator('.versao')).toHaveText('versão 1');
  await expect(page.locator('.total-a-faturar')).toContainText('R$ 233.020,00');
  await expect(page.locator('.tabela-falhas tbody tr')).toHaveCount(11);
  await expect(page.locator('.abonavel')).toHaveCount(1);
  // 026b: só a falha que pode ser abonada tem o botão, e o Próximo passo começa pela prévia.
  await expect(page.getByRole('button', { name: 'Abonar', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Gerar PDF para o cliente' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar ao cliente' })).toBeDisabled();

  const quebra = page.locator('.tabela-falhas tbody tr', {
    hasText: 'Quebra do veículo sem reserva disponível a tempo',
  });
  await quebra.getByRole('link').click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}$/);
  const painel = page.locator('.painel');
  // 032b: a pílula do painel em minúscula, como na lista (032a, RN-12).
  await expect(painel).toContainText('não realizada');
  await expect(painel).toContainText('Quebra do veículo sem reserva disponível a tempo');
});

test('026 CA-4: o tráfego não vê Financeiro no menu e recebe "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).not.toContainText(
    'Financeiro',
  );
  await page.goto('/financeiro/medicoes');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
