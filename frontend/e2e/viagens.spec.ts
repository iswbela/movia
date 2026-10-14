import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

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
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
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

test('018a CA-7 e 031 RN-7: o cartão "Viagens de hoje" leva à aba Hoje; as atrasadas são a 004 e a 007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const cartao = page.locator('.cartao[data-chave="viagens"]');
  await expect(cartao.locator('.numero')).toHaveText(/10\s*de 53 feitas/);
  await expect(cartao.locator('.descricao')).toHaveText('4 em andamento · 2 chegaram atrasadas');
  await cartao.click();
  await expect(page).toHaveURL(/\/viagens\?aba=hoje$/);
  await page.goto('/viagens?aba=hoje&problema=atraso');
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
    'Editar',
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

test('018d CA-2, CA-3 e CA-5: o tráfego cria uma extra para amanhã sem motorista e desfaz no aviso', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/viagens?aba=marcadas');
  await page.getByRole('button', { name: 'Nova viagem' }).click();

  const painel = page.locator('mv-painel-de-edicao');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Nova viagem');
  const amanha = new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  await painel.getByLabel('Data').fill(amanha);
  const contrato = painel.getByLabel('Cliente e contrato');
  const atlas = await contrato.locator('option', { hasText: 'Atlas Log' }).first().textContent();
  await contrato.selectOption({ label: atlas!.trim() });
  await painel.getByLabel('Linha').selectOption({ index: 1 });
  await painel.getByLabel('Turno').selectOption({ index: 1 });
  await painel.getByLabel('Saída prevista').fill('17:50');
  await painel.getByLabel('Passageiros previstos').fill('12');
  await painel.getByRole('button', { name: 'Volta' }).click();
  await expect(painel.getByRole('combobox', { name: 'Motorista' })).toBeEnabled();
  await painel.getByRole('button', { name: 'Salvar' }).click();

  const aviso = page.locator('mv-avisos .aviso');
  await expect(aviso).toContainText(/Viagem \d{3} de \d{2}\/\d{2}\/\d{4} criada\./);
  const numero = (await aviso.textContent())!.match(/Viagem (\d{3})/)![1];
  await page.getByRole('searchbox', { name: /Buscar por nº/ }).fill(numero);
  const nova = page.getByRole('row', { name: `Abrir a viagem ${numero}` });
  await expect(nova).toContainText('Nova');
  await expect(nova).toContainText('Motorista a definir');

  // CA-3: "Desfazer" exclui como criada por engano, e a demonstração continua igual.
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect(nova).toHaveCount(0);
});
