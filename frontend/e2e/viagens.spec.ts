import { Page, expect, test } from '@playwright/test';

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 018a, ponta a ponta com o seed: as viagens entram com as datas relativas a hoje (plano
 * acelerado, seção 4), então os números são os da massa em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

test('018a CA-1, CA-2 e CA-4: o diretor entra em Viagens, vê Hoje e abre a 007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Viagens', exact: true })
    .click();
  await expect(page).toHaveURL(/\/viagens$/);
  await expect(page.locator('.aba.ativa')).toHaveText('Já aconteceram');
  // Polimento: começa no mês anterior; sem o período, todas.
  const periodo = page.locator('.filtro-ativo', { hasText: 'Período:' });
  await expect(periodo).toHaveCount(1);
  await periodo.click();
  await expect(page).toHaveURL(/periodo=tudo/);
  // Com a massa de regulares da 018c (CA-7 e CA-8 dela), estendida até 01/09 pela 029: paginada, com o total completo.
  await expect(page.locator('.total')).toHaveText('1.604 viagens');
  await expect(page.locator('mv-paginacao')).toContainText('Mostrando 1–20 de 1.604');

  await page.getByRole('tab', { name: 'Marcadas' }).click();
  await expect(page.locator('.total')).toHaveText('308 viagens');
  await expect(page.locator('tbody tr').first()).toContainText('04:15');
  await expect(page.locator('tbody .numero').first()).toHaveText('001');

  await page.getByRole('tab', { name: 'Hoje' }).click();
  await expect(page).toHaveURL(/aba=hoje/);
  await expect(page.locator('.indicadores .contador')).toHaveText([
    '53 viagens',
    '10 concluídas',
    '4 em andamento',
    '39 programadas',
    '2 atrasadas',
  ]);
  const v007 = page.getByRole('row', { name: 'Abrir a viagem 007' });
  await expect(v007).toContainText('05:10 → 05:10');
  await expect(v007).toContainText('Metalúrgica Ferrovale');
  await expect(v007).toContainText('Vinícius Lima');
  await expect(v007).toContainText('32/36');
  await expect(v007).toContainText('Atrasada');
  await expect(v007).toContainText('41 min');

  await v007.click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}\?aba=hoje$/);
  const painel = page.locator('.painel');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Viagem 007');
  await expect(painel.locator('.trechos li')).toHaveCount(2);
  await expect(painel.locator('.trechos li').first()).toContainText('Quebrou no ponto 2');
  await expect(painel.locator('.pontos li')).toHaveCount(5);
  await painel.getByRole('button', { name: 'Fechar' }).click();
  await expect(page).toHaveURL(/\/viagens\?aba=hoje$/);
});

test('018a CA-7: no Início, "2 atrasadas acima da tolerância" abre Hoje com a 004 e a 007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const cartao = page.locator('.cartao[data-chave="viagens-de-hoje"]');
  await expect(cartao.locator('.numero-do-titulo')).toHaveText('53');
  await expect(cartao.locator('mv-linha-do-tempo .barra')).toHaveCount(53);
  await cartao.getByRole('link', { name: '2 atrasadas acima da tolerância' }).click();
  await expect(page).toHaveURL(/\/viagens\?aba=hoje&problema=atraso$/);
  await expect(page.locator('tbody .numero')).toHaveText(['004', '007']);
});

test('018a CA-5: a manutenção não vê o item Viagens', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toContainText('Início');
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Viagens', exact: true }),
  ).toHaveCount(0);
});

test('018b CA-1 e CA-3: o diretor cancela a 053 pelo "⋯", desfaz no aviso, e o histórico registra os dois', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // A 053 fica na 3ª página da aba Hoje: a busca pelo nº a traz para a primeira.
  await page.goto('/viagens?aba=hoje&q=053');
  const v053 = page.getByRole('row', { name: 'Abrir a viagem 053' });
  await v053.getByRole('button', { name: 'Ações da viagem 053' }).click();
  await expect(page.locator('.menu button')).toHaveText([
    'Ver viagem',
    'Cancelar viagem',
    'Marcar como não realizada',
    'Excluir',
  ]);
  await page.locator('.menu button', { hasText: 'Cancelar viagem' }).click();

  const modal = page.locator('mv-modal-da-viagem');
  await expect(modal.getByRole('heading', { level: 2 })).toHaveText('Cancelar a viagem 053?');
  await modal.getByRole('button', { name: 'Cliente cancelou' }).click();
  await modal.getByRole('button', { name: 'Cancelar viagem' }).click();

  const aviso = page.locator('mv-avisos .aviso');
  await expect(aviso).toContainText('Viagem 053 cancelada.');
  await expect(v053).toContainText('Cancelada');
  await expect(page.locator('.indicadores .contador')).toContainText(['1 cancelada']);

  // Desfazer volta a viagem a Programada; a demonstração continua igual para os outros testes.
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect(v053).toContainText('Programada');

  await v053.click();
  const historico = page.locator('.painel .historico');
  await expect(historico.locator('.o-que')).toHaveText([
    'Desfez o cancelamento',
    'Cancelou a viagem (Cliente cancelou)',
  ]);
  await expect(historico).toContainText('Status: Cancelada → Programada');
});
