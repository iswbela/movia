import { Page, expect, test } from '@playwright/test';

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 015a, ponta a ponta com o seed: as viagens e as ausências entram com as datas relativas a
 * hoje (plano acelerado, seção 4); os documentos têm datas fixas, então outros conflitos podem surgir
 * com o passar dos dias (ex.: o seguro do 1003 a partir de 16/10/2026). Por isso o teste confere os
 * conflitos da massa sem contar o total.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

test('015a CA-7, CA-1, CA-2 e CA-4: do Início à escala, a 012 selecionada e os livres', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const horario = page.locator('.precisa .item', { hasText: 'Bloqueante · horário' });
  await expect(horario).toContainText(
    'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo',
  );

  await horario.getByRole('link', { name: 'Ver na escala' }).click();
  await expect(page).toHaveURL(/\/escala$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem dirige o quê hoje');
  await expect(page.locator('.bloco')).toHaveCount(53);
  await expect(page.locator('.fileira')).toHaveCount(12);
  await expect(page.locator('.contador').first()).toHaveText('53 viagens');

  const alertas = page.locator('.alerta-da-escala');
  await expect(alertas.filter({ hasText: 'Rogério Campos não pode dirigir' })).toContainText(
    '012 (06:05, em andamento) e 042 (21:05)',
  );
  await expect(alertas.filter({ hasText: 'Paulo Barbosa' })).toContainText(
    '053 (extra, 17:40–18:20) e 037 (18:05–18:30)',
  );
  await expect(page.locator('.bloco[data-numero="053"]')).toHaveClass(/conflito/);

  await page.locator('.bloco[data-numero="012"]').click();
  const selecionada = page.locator('.selecionada');
  await expect(selecionada).toContainText('Motorista Rogério Campos · Veículo 1003');

  const livres = page.locator('[aria-label="Motoristas livres"]');
  await expect(livres).toContainText('Adriano Gomes');
  await expect(page.locator('[aria-label="Fora hoje"]')).toContainText('Rafael Freitas');

  await selecionada.getByRole('link', { name: 'Ver viagem' }).click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}$/);
});

test('015a CA-5: a manutenção não vê o item Escala do dia e a tela diz "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('button', { name: /Operação/ })
    .click();
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Ocorrências' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Escala do dia' }),
  ).toHaveCount(0);

  await page.goto('/escala');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acesso não autorizado');
});
