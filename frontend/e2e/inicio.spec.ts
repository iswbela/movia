import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Início no layout de painel, ponta a ponta com o seed. O relógio é o de verdade e as datas dos
 * documentos são fixas (plano acelerado, seção 4): os números mudam com o tempo, então o teste confere
 * a estrutura, os textos fixos e os destinos, e não os valores.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

const cartao = (page: Page, chave: string) => page.locator(`.cartao[data-chave="${chave}"]`);

test('o diretor vê o painel completo, e os últimos alertas levam à ação', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^(Bom dia|Boa tarde|Boa noite), Sr\. Lessa$/,
  );
  await expect(page.locator('.topo .data')).toHaveText(
    /^[A-ZÀ-Ú][a-zà-ú]+(-feira)?, \d{2} de [a-zç]+ de \d{4} · \d{2}:\d{2}$/,
  );
  await expect(page.locator('.cartoes .titulo')).toHaveText([
    'Alertas',
    'Manutenções',
    'Viagens',
    'Escalas',
  ]);
  await expect(page.locator('.quadro h2')).toContainText([
    'Últimos alertas',
    'Viagens de hoje',
    'Frota',
    'Motoristas',
    'Alertas e ocorrências',
    'Financeiro',
    'O que precisa de atenção',
    'Fluxo de caixa',
    'Composição da receita por cliente',
  ]);
  await expect(cartao(page, 'precisa-de-voce')).toHaveAttribute('href', '/alertas');
  await expect(cartao(page, 'escala')).toHaveAttribute('href', '/escala');
  await expect(cartao(page, 'frota').locator('.grande')).toHaveText(/^\d+ de \d+ prontos$/);

  // A primeira linha de "Últimos alertas" (o 1011 parado por documento) leva à aba Documentos da ficha.
  const primeira = page.locator('#notificacoes a.notificacao').first();
  await expect(primeira).toHaveAttribute('aria-label', /^Ver documentos: Ônibus 1011 está parado/);
  await primeira.click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\/[0-9a-f-]{36}\?aba=documentos$/);
});

test('a manutenção não vê motoristas, a Escala nem o Financeiro', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');

  await expect(page.locator('#notificacoes')).toBeVisible();
  await expect(cartao(page, 'escala')).toHaveCount(0);
  await expect(cartao(page, 'vencimentos')).toHaveAttribute('href', '/alertas');
  await expect(page.locator('[data-chave="motoristas"]')).toHaveCount(0);
  await expect(page.locator('.pagina')).not.toContainText('Fluxo de caixa');
  await expect(page.locator('.pagina')).not.toContainText('Rogério Campos');
});

test('em 375 px, uma coluna e sem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page.locator('mv-inicio .topo')).toBeVisible();
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(375);
});
