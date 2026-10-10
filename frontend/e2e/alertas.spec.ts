import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 016a, ponta a ponta com o seed. O relógio é o de verdade e as datas dos documentos são
 * fixas (plano acelerado, seção 4): os números mudam com o tempo, então o teste confere que eles
 * batem entre o sino, o resumo, os grupos e o cartão do Início, e não um valor fixo.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

const numerosDoResumo = async (page: Page) =>
  (await page.locator('.cartao-resumo .numero').allTextContents()).map((n) => Number(n.trim()));

test('016a CA-1, CA-2, CA-5 e CA-6: o diretor abre Alertas pelo menu, filtra e abre a ficha', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  // CA-6: o número de vencidos do cartão do Início leva ao grupo Vencido.
  const vencidosNoInicio = page
    .locator('.cartao[data-chave="alertas-e-ocorrencias"]')
    .getByRole('link', {
      name: /vencidos?$/,
    });
  const quantosVencidos = Number((await vencidosNoInicio.textContent())!.trim().split(' ')[0]);
  await vencidosNoInicio.click();
  await expect(page).toHaveURL(/\/alertas\?severidade=vencido$/);
  await expect(page.locator('.grupo-de-alertas h2')).toHaveText(['Vencido']);
  await expect(page.locator('.grupo-de-alertas .alerta')).toHaveCount(quantosVencidos);

  // CA-1: pelo menu, todos os grupos; o sino mostra o total do resumo.
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Alertas' })
    .click();
  await expect(page).toHaveURL(/\/alertas$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'O que vence e o que precisa de atenção',
  );
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  const numeros = await numerosDoResumo(page);
  expect(numeros[0]).toBe(quantosVencidos);
  const total = numeros.reduce((a, b) => a + b, 0);
  await expect(page.locator('.grupo-de-alertas .alerta')).toHaveCount(total);
  await expect(page.locator('.sino')).toHaveAttribute('aria-label', `Alertas: ${total}`);
  await expect(page.locator('.grupo-de-alertas').first()).toContainText(
    'Licença de fretamento — ônibus 1011',
  );

  // CA-2: o cartão Vencido filtra e vai para o endereço.
  await page.locator('.cartao-resumo', { hasText: 'Vencido' }).click();
  await expect(page).toHaveURL(/\/alertas\?severidade=vencido$/);
  await expect(page.locator('.grupo-de-alertas h2')).toHaveText(['Vencido']);

  // CA-1: "Ver veículo" abre a ficha na aba Documentos.
  await page
    .locator('.alerta', { hasText: 'ônibus 1011' })
    .getByRole('link', { name: 'Ver veículo' })
    .click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\/[0-9a-f-]{36}\?aba=documentos$/);
});

test('016a CA-4: a manutenção só vê os alertas dos ônibus', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  await expect(page.locator('.alerta').first()).toBeVisible();
  await expect(page.locator('.alerta a.ver', { hasText: 'Ver motorista' })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Rogério Campos');
});
