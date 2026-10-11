import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 023, ponta a ponta com o seed: as ocorrências entram com as datas relativas a hoje (plano
 * acelerado, seção 4), então os números são os da massa em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('023 CA-7, CA-1 e CA-3: a quebra nas Notificações, as abertas e o painel da OC-0405 com o histórico', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // 031, RN-10: a quebra é uma linha laranja das Notificações, com o resumo "1009 quebrou".
  const quebra = page.locator('#notificacoes a.notificacao', { hasText: '1009 quebrou' });
  await expect(quebra).toContainText('Ônibus 1009 quebrou na linha 302 às 05:28.');
  // 016c, CA-1: a quebra ligada ao aviso e à OS-0241 aparece uma vez só, com o conserto.
  await expect(quebra).toHaveCount(1);
  await expect(quebra).toContainText('Conserto: OS-0241, em diagnóstico.');
  await expect(quebra).toHaveAttribute('title', 'Ver ordem de serviço');

  // O número de ocorrências abertas saiu do Início (031); a lista abre pela rota.
  await page.goto('/ocorrencias?status=aberta,em_tratamento');
  await expect(page).toHaveURL(/\/ocorrencias\?status=aberta(,|%2C)em_tratamento$/);
  await expect(page.locator('tbody .numero')).toHaveText(['OC-0406', 'OC-0405', 'OC-0404']);

  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('.total')).toHaveText('6 ocorrências · 3 abertas');

  await page.getByRole('row', { name: 'Abrir a ocorrência OC-0405' }).click();
  await expect(page).toHaveURL(/\/ocorrencias\/[0-9a-f-]{36}$/);
  const painel = page.locator('.painel');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Quebra');
  await expect(painel).toContainText('007 · linha 302 · 1º ida');
  await expect(painel).toContainText('Vinícius Lima');
  await expect(painel).toContainText('OS-0241');
  await expect(painel.locator('.historico li')).toHaveCount(4);

  // O endereço abre o painel direto.
  await page.goto(page.url());
  await expect(page.locator('.painel .historico li').last()).toContainText(
    'Passageiros transferidos para o 1007',
  );
});
