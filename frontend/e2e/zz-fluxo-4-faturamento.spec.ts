import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 026c, CA-3: o fluxo 4 de ponta a ponta com o seed, do CT-2024-007 em conferência até "Faturada ·
 * NF 1.285" (abono, prévia e envio da 026b; aprovação e nota fiscal da 026c). O teste muda o seed (o valor
 * medido, as faturadas e a Rentabilidade), por isso o arquivo tem o nome que o faz rodar por último: os
 * outros fluxos contam com a massa como está. Para repetir localmente, reaplique o seed das medições (ele
 * volta sozinho na primeira subida de um dia novo ou quando o script muda).
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('026c CA-3: fluxo 4 do CT-2024-007 até Faturada · NF 1.285, com o Início atualizado', async ({
  page,
}) => {
  // O fluxo inteiro tem muitos passos; numa máquina ocupada passa dos 30 s padrão.
  test.setTimeout(120_000);
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/financeiro/medicoes');
  await page.getByRole('button', { name: 'Abrir a medição do CT-2024-007' }).click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes\/[0-9a-f-]{36}$/);
  await expect(page.locator('.cabecalho-medicao')).toContainText('Em conferência');
  await expect(page.locator('.versao')).toHaveText('versão 1');
  const passo = page.locator('.proximo-passo');
  const modal = page.locator('.modal');

  // 026b: abono de 30/09, prévia da versão 2 e envio.
  await page.getByRole('button', { name: 'Abonar', exact: true }).click();
  await modal
    .locator('textarea')
    .fill('Bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)');
  await modal.getByRole('button', { name: 'Abonar e recalcular' }).click();
  await expect(page.locator('.versao')).toHaveText('versão 2');
  await passo.getByRole('button', { name: 'Gerar PDF para o cliente' }).click();
  await modal.getByRole('button', { name: 'Confirmar prévia' }).click();
  await expect(modal).toHaveCount(0);
  await passo.getByRole('button', { name: 'Enviar ao cliente' }).click();
  await modal.getByRole('button', { name: 'Marcar como enviada' }).click();
  await expect(page.locator('.cabecalho-medicao')).toContainText('Enviada ao cliente');

  // 026c: a aprovação registrada pelo financeiro.
  await passo.getByRole('button', { name: 'Registrar aprovação do cliente' }).click();
  await expect(modal).toContainText('Valor: R$ 233.170,00.');
  await expect(modal.getByRole('button', { name: 'Registrar aprovação' })).toBeDisabled();
  await modal.locator('textarea').fill('e-mail da Renata Duarte em 06/10');
  await modal.getByRole('button', { name: 'Registrar aprovação' }).click();
  await expect(page.locator('.cabecalho-medicao')).toContainText('Aprovada pelo cliente');
  await expect(passo.locator('.quadro-aprovada')).toHaveText(
    /^✓ Aprovação do cliente registrada por Patrícia Moura em \d{2}\/\d{2}\/\d{4}: "e-mail da Renata Duarte em 06\/10"$/,
  );
  await expect(page.locator('.historico li').first()).toContainText(
    'Patrícia Moura — registrou a aprovação do cliente: "e-mail da Renata Duarte em 06/10" · Enviada ao cliente → Aprovada pelo cliente',
  );

  // A nota fiscal: 1.285 sugerido, o valor só leitura e o vencimento digitado.
  await passo.getByRole('button', { name: 'Registrar nota fiscal' }).click();
  await expect(modal).toContainText('Medição aprovada de R$ 233.170,00.');
  await expect(modal.getByLabel('Número da NF')).toHaveValue('1.285');
  await expect(modal.getByLabel('Valor')).toHaveValue('R$ 233.170,00');
  await expect(modal.getByLabel('Valor')).not.toBeEditable();
  await modal.getByLabel('Vencimento').fill('10/11/2026');
  await modal.getByRole('button', { name: 'Registrar e marcar como faturada' }).click();

  await expect(page.locator('.cabecalho-medicao .selo-medicao')).toHaveText('✓Faturada · NF 1.285');
  await expect(passo.locator('.quadro-aprovada')).toHaveText(
    '✓ Faturada — NF 1.285 de R$ 233.170,00, vencimento 10/11/2026. Entrou em Contas a receber (CR-1285).',
  );
  await expect(passo.getByRole('button')).toHaveText(['Voltar à lista →']);
  await expect(page.locator('.historico li').first()).toContainText(
    'Patrícia Moura — registrou a NF 1.285 — R$ 233.170,00, vencimento 10/11/2026 · Aprovada pelo cliente → Faturada',
  );

  // Na lista e no Início.
  await passo.getByRole('button', { name: 'Voltar à lista →' }).click();
  await expect(page).toHaveURL(/\/financeiro\/medicoes(\?.*)?$/);
  await expect(page.locator('tbody tr', { hasText: 'CT-2024-007' })).toContainText(
    'Faturada · NF 1.285',
  );
  await page.goto('/inicio');
  const cartao = page.locator('.cartao[data-chave="mes-anterior"]');
  await expect(cartao.locator('.grande').first()).toHaveText(/R\$ 410\.685,00\s+valor medido/);
  await expect(cartao).toContainText('Só 2 de 5 medições foram faturadas');
});
