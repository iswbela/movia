import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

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
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('015a CA-7, CA-1, CA-2 e CA-4: do Início à escala, a 012 selecionada e os livres', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // 031, RN-10: a sobreposição vira uma linha das Notificações.
  const horario = page.locator('#notificacoes a.notificacao', {
    hasText: 'Viagem extra em conflito',
  });
  await expect(horario).toContainText(
    'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo',
  );

  // 015b, RN-13: quem troca vê "Resolver na escala".
  await expect(horario).toHaveAttribute('title', 'Resolver na escala');
  await horario.click();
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

test('015b CA-1 e CA-4: a sugestão do 1009 com a confirmação e a lista de quem pode substituir na 042', async ({
  page,
}) => {
  // Sem confirmar nada: as trocas ficam gravadas até a virada do dia e mudariam os outros testes.
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/escala');
  const do1009 = page.locator('.alerta-da-escala', { hasText: 'Ônibus 1009 está na oficina' });
  await expect(do1009.locator('.sugestao')).toContainText('Trocar pelo ônibus 1007');
  await do1009.getByRole('button', { name: 'Aplicar sugestão nas 3 viagens' }).click();
  const modal = page.locator('mv-modal-da-troca');
  await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
    'Trocar o 1009 pelo 1007 nas 3 viagens?',
  );
  await expect(modal).toContainText('031 (14:10, Bruno Carvalho)');
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);

  await page.locator('.bloco[data-numero="042"]').click();
  await page.locator('.selecionada').getByRole('button', { name: 'Trocar motorista' }).click();
  await expect(modal.getByLabel('Podem substituir').locator('.candidato').first()).toContainText(
    'Adriano Gomes',
  );
  await expect(modal.getByLabel('Podem substituir').locator('.selo').first()).toHaveText(
    'Sugerido',
  );
  await expect(modal.getByLabel('Não podem')).toContainText('Folga');
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.bloco[data-numero="031"]')).toContainText('1009');
});

test('015b CA-7: o administrativo vê a sugestão sem "Aplicar sugestão"', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/escala');
  const do1009 = page.locator('.alerta-da-escala', { hasText: 'Ônibus 1009 está na oficina' });
  await expect(do1009.locator('.sugestao')).toContainText('Trocar pelo ônibus 1007');
  await expect(page.getByRole('button', { name: /Aplicar sugestão/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Livres agora' })).toBeVisible();
});

test('015c CA-9: sem alteração, "Enviar alterações" fica desabilitado com a dica', async ({
  page,
}) => {
  // Sem trocar nem marcar nada: o envio não se desfaz e mudaria os outros testes do dia.
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/escala');
  const enviar = page.getByRole('button', { name: 'Enviar alterações' });
  await expect(enviar).toHaveAttribute('aria-disabled', 'true');
  await expect(enviar).toHaveAttribute('title', 'Nenhuma alteração para enviar');
  await expect(page.locator('.nao-enviadas')).toHaveCount(0);
});

test('015c CA-7: o administrativo não vê "Enviar alterações"', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/escala');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem dirige o quê hoje');
  await expect(page.getByRole('button', { name: /Enviar alterações/ })).toHaveCount(0);
});
