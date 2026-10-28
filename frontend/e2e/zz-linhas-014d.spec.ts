import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

// Duas entradas e um fluxo longo (linha, turno, horários e desativação).
test.describe.configure({ timeout: 4 * ENTRADA });

/**
 * Demanda 014d de ponta a ponta com o seed: o tráfego cria a linha 403 no CT-2025-009, inclui o turno ADM
 * com a ida e a volta (dias do contrato, chegada calculada) e o diretor desativa a linha com o motivo. O teste
 * cria uma linha nova na massa, por isso o arquivo tem o nome que o faz rodar depois dos outros fluxos (que
 * contam "12 linhas"); no fim, a 403 fica desativada e some da lista padrão.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('014d CA-1, CA-7 e CA-10: cria a 403, inclui o turno ADM com horários e desativa', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/linhas');
  await expect(page.locator('.total')).toHaveText('12 linhas');
  await page.getByRole('button', { name: 'Nova linha' }).click();

  const painel = page.locator('.painel');
  await painel.getByLabel('Contrato').selectOption({
    label: 'CT-2025-009 — Atlas Log — Centro de Distribuição',
  });
  await painel.getByLabel('Código').fill('403');
  await painel.getByLabel('Km por viagem').fill('38,5');
  await painel.getByLabel('Nome').fill('Betim (Centro) → CD Atlas');
  await painel.getByLabel('Duração (minutos)').fill('50');
  await painel.getByLabel('Vale de').fill('15/10/2026');
  await painel.getByRole('button', { name: 'Salvar linha' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Linha 403');
  await expect(page.locator('.dados')).toContainText('38,5 km');
  await expect(page.locator('.dados')).toContainText('50 min');
  await expect(page.locator('.dados')).toContainText('Vale de 15/10/2026 até o fim do contrato');
  await expect(page.locator('.historico')).toContainText('Cadastrou a linha');

  await page.getByRole('button', { name: 'Adicionar turno' }).click();
  const turno = page.locator('.painel');
  await turno.getByRole('combobox', { name: 'Turno', exact: true }).selectOption({ index: 1 });
  await turno.getByRole('button', { name: 'Incluir horário de ida' }).click();
  await turno.getByRole('button', { name: 'Incluir horário de volta' }).click();
  const saidas = turno.getByLabel('Saída');
  await saidas.nth(0).fill('07:10');
  await saidas.nth(1).fill('17:20');
  await expect(turno.getByLabel('Chegada da ida')).toHaveText('08:00');
  await expect(turno.getByLabel('Chegada da volta')).toHaveText('18:10');
  await expect(turno.locator('.horario').first().locator('label.marcado')).toHaveText([
    'seg',
    'ter',
    'qua',
    'qui',
    'sex',
  ]);
  await turno.getByRole('button', { name: 'Salvar turno' }).click();

  const escala = page.locator('.escala > div');
  await expect(escala).toHaveCount(1);
  await expect(escala.first()).toContainText('Ida 07:10 → 08:00 · seg a sex');
  await expect(escala.first()).not.toContainText('Sem horários');

  await page.goto('/linhas');
  await expect(page.locator('.total')).toHaveText('13 linhas');
  await expect(page.getByRole('row', { name: 'Abrir a linha 403' })).toContainText('Ativa');

  // O diretor desativa a 403 com o motivo; ela some da lista e volta com "Mostrar desativadas".
  await page.context().clearCookies();
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/linhas');
  await page.getByRole('row', { name: 'Abrir a linha 403' }).click();
  await page.getByRole('button', { name: 'Desativar linha' }).click();
  const modal = page.locator('.modal');
  await expect(modal).toContainText('Esta linha não tem viagens marcadas depois de');
  await modal.getByRole('button', { name: 'Desativar linha' }).click();
  await expect(modal).toContainText('Informe o motivo.');
  await modal.getByLabel('Motivo').fill('Cliente desistiu da rota de Betim');
  await modal.getByRole('button', { name: 'Desativar linha' }).click();

  await expect(page.locator('.faixa.desativada')).toContainText(
    'Cliente desistiu da rota de Betim',
  );
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await page.goto('/linhas');
  await expect(page.locator('.total')).toHaveText('12 linhas');
  await page.getByRole('switch', { name: 'Mostrar desativadas' }).click();
  await expect(page.getByRole('row', { name: 'Abrir a linha 403' })).toContainText('Desativada');
});
