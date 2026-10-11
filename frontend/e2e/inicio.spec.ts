import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demandas 019a e 031 (Home v2), ponta a ponta com o seed. O relógio é o de verdade e as datas dos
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

test('031 CA-1 a CA-6: o diretor vê o Home v2, as notificações levam à ação e os atalhos', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^(Bom dia|Boa tarde|Boa noite), Sr\. Lessa\.$/,
  );
  await expect(page.locator('.hero .data')).toHaveText(
    /^[A-ZÀ-Ú][a-zà-ú]+(-feira)?, \d{2} de [a-zç]+ · \d{2}:\d{2}$/,
  );
  await expect(page.locator('.hero .resumo')).toHaveText(
    /(Nada precisa|\d+ pontos? precisa(m)?) de atenção · \d+ viagens? hoje · \d+ de \d+ ônibus prontos/,
  );
  await expect(page.locator('.cartoes .titulo')).toHaveText([
    'Precisa de atenção',
    'Viagens de hoje',
    'Frota',
    'Vencimentos',
  ]);
  await expect(page.locator('.quadro-branco h2')).toHaveText([
    'Agora na operação',
    'Diário de hoje',
  ]);
  await expect(page.locator('.quadro')).toHaveCount(4);
  // 031b: o "Diário de hoje" com as linhas do dia ("Hoje, HH:MM") ou "Nada registrado hoje.".
  await expect(page.locator('.cabeca-do-diario')).not.toContainText('Em breve');
  await expect(page.locator('.linha-do-diario, .nada-no-diario').first()).toBeVisible();
  await expect(page.locator('.hora-do-diario').first()).toHaveText(/^Hoje, \d{2}:\d{2}$/);
  await expect(page.locator('.pagina')).not.toContainText('atualiza sozinho');

  // CA-2: o número de "Precisa de atenção" é o de notificações.
  const notificacoes = page.locator('#notificacoes a.notificacao');
  const quantas = await notificacoes.count();
  await expect(cartao(page, 'precisa-de-voce').locator('.numero')).toHaveText(String(quantas));
  await expect(cartao(page, 'frota')).toHaveAttribute('href', '/escala');
  await expect(cartao(page, 'vencimentos')).toHaveAttribute('href', '/alertas');

  // CA-6: os 4 atalhos; os "Em breve" não navegam.
  await expect(page.locator('.atalho .texto-do-atalho')).toHaveText([
    'Avisar um problema',
    'Trocar ônibus ou motorista',
    'Lançar abastecimento',
    'Mandar a escala no WhatsApp',
  ]);
  await page.locator('.atalho.indisponivel').first().click();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole('button', { name: 'Avisar um problema' }).last().click();
  await expect(page.getByRole('dialog')).toContainText('O que aconteceu?');
  await page.keyboard.press('Escape');

  // CA-4: a primeira notificação (o 1011 parado por documento) leva à aba Documentos da ficha.
  const primeira = notificacoes.first();
  await expect(primeira).toHaveAttribute('aria-label', /^Ver documentos: Ônibus 1011 está parado/);
  await primeira.click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\/[0-9a-f-]{36}\?aba=documentos$/);
});

test('031 CA-10: a manutenção não vê motoristas nem a Escala', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');

  await expect(cartao(page, 'precisa-de-voce')).toHaveAttribute('href', '#notificacoes');
  await expect(cartao(page, 'frota')).toHaveAttribute('href', '/cadastros/onibus');
  await expect(page.locator('.quadro')).toHaveCount(3);
  await expect(page.locator('.atalho .texto-do-atalho')).toHaveText([
    'Avisar um problema',
    'Lançar abastecimento',
  ]);
  await expect(page.locator('.pagina')).not.toContainText('Rogério Campos');
});

test('031 CA-15: em 375 px, uma coluna e sem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page.locator('.hero')).toBeVisible();
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(375);
});
