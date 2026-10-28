import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 052, ponta a ponta com o seed: lançar o ponto à mão no mês de hoje, o arquivo de exemplo da importação e a
 * largura toda da tela. O minuto das batidas muda a cada execução, para a repetição do teste não dar "Já há uma batida".
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('052 CA-1 e RN-5: a Patrícia lança 4 batidas do Caio Barros e vai ao espelho pelo aviso', async ({ page }) => {
  const minuto = String(10 + Math.floor(Math.random() * 50));
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/ponto');
  await page.locator('.cabecalho').getByRole('button', { name: 'Lançar ponto' }).click();
  const painel = page.getByRole('dialog', { name: 'Lançar ponto' });
  await painel.getByLabel('Motorista', { exact: true }).fill('caio');
  await painel.getByRole('button', { name: /Caio Barros/ }).click();
  const horas = painel.locator('input[type=time]');
  for (const [i, h] of ['07', '11', '12', '16'].entries()) {
    await horas.nth(i).fill(`${h}:${minuto}`);
  }
  await painel.getByLabel('Motivo', { exact: true }).selectOption('Papeleta');
  await painel.getByRole('button', { name: 'Lançar 4 batidas' }).click();
  await expect(painel).toHaveCount(0);
  const aviso = page.getByText(/^Ponto lançado: 4 batidas de Caio Barros em \d{2}\/\d{2}\.$/);
  await expect(aviso).toBeVisible();
  await page.getByRole('button', { name: 'Ver espelho' }).click();
  await expect(page).toHaveURL(/\/ponto\/[0-9a-f-]+\?mes=\d{4}-\d{2}$/);
  await expect(page.locator('h1')).toHaveText('Caio Barros');
});

test('052 CA-9: o modal de importação baixa o arquivo de exemplo', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/ponto');
  await page.locator('.cabecalho').getByRole('button', { name: 'Importar arquivo do relógio' }).click();
  const modal = page.getByRole('dialog', { name: 'Importar arquivo do relógio' });
  await expect(modal).toContainText('O exemplo mostra o formato. Os CPFs são fictícios e não serão reconhecidos.');
  const baixou = page.waitForEvent('download');
  await modal.getByRole('link', { name: 'Baixar arquivo de exemplo' }).click();
  const arquivo = await baixou;
  expect(arquivo.suggestedFilename()).toBe('exemplo-arquivo-do-relogio.txt');
});

test('052 CA-10: em 1920 px, a lista do mês termina onde termina a lista de Ônibus', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/onibus');
  const onibus = await page.locator('.cabecalho').first().boundingBox();
  await page.goto('/ponto');
  await expect(page.locator('h1')).toHaveText('Ponto dos motoristas');
  const ponto = await page.locator('.cabecalho').first().boundingBox();
  expect(onibus).not.toBeNull();
  expect(ponto).not.toBeNull();
  expect(Math.abs(ponto!.x + ponto!.width - (onibus!.x + onibus!.width))).toBeLessThanOrEqual(1);
  expect(Math.abs(ponto!.x - onibus!.x)).toBeLessThanOrEqual(1);
  // Em 1280 px e no celular, nada passa da largura da tela.
  for (const largura of [1280, 390]) {
    await page.setViewportSize({ width: largura, height: 900 });
    const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(rolagem).toBeLessThanOrEqual(0);
  }
});
