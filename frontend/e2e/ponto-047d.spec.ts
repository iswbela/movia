import { Page, expect, test } from '@playwright/test';
import { join } from 'node:path';

const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

const AFD = join(
  __dirname,
  '..',
  '..',
  'backend',
  'src',
  'test',
  'resources',
  'ponto',
  'AFD-ficticio-setembro.txt',
);

/**
 * Demanda 047d, ponta a ponta com o seed e o AFD fictício de setembro (um dia incompleto: Caio Barros, 05/09). A
 * administrativa tenta fechar (a mensagem da RN-1), desconsidera a batida que sobra no dia do Caio, fecha o mês (o selo
 * aparece, a importação desliga e a gaveta perde os botões), baixa a planilha e não vê "Reabrir". O administrador
 * reabre com motivo e desfaz a desconsideração: o mês termina como começou, aberto e com o dia incompleto, então o
 * teste pode rodar de novo no mesmo banco e não atrapalha os outros do ponto.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

async function sair(page: Page) {
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
}

test('047d CA-1, CA-2, CA-4, CA-5 e CA-6: fechar com pendência, fechar, exportar e reabrir com motivo', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/ponto?mes=2026-09');
  await page.getByRole('button', { name: 'Importar arquivo do relógio' }).first().click();
  const importar = page.getByRole('dialog', { name: 'Importar arquivo do relógio' });
  await importar.locator('input[type=file]').setInputFiles(AFD);
  await expect(importar.locator('.contas')).toContainText('em mês fechado', { timeout: ENTRADA });
  await importar
    .locator('footer')
    .getByRole('button', { name: /^Importar/ })
    .click();
  await expect(importar.getByRole('status')).toContainText('CPF não reconhecido', {
    timeout: ENTRADA,
  });
  await importar.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.locator('.situacao-do-mes')).toHaveText('Aberto para ajustes');

  // CA-1: com o dia incompleto, não fecha.
  await page.getByRole('button', { name: 'Fechar o mês' }).click();
  const pendente = page.getByRole('dialog', { name: 'Ainda não dá para fechar setembro' });
  await expect(pendente.getByRole('alert')).toHaveText(
    'Ainda há 1 dia incompleto. Complete ou desconsidere antes de fechar.',
  );
  await pendente.getByRole('button', { name: 'Voltar' }).click();

  // Completa o dia do Caio: desconsidera a última batida.
  await page.locator('tbody tr', { hasText: 'Caio Barros' }).getByRole('link').click();
  // Espera o espelho abrir: a URL lida antes da navegação seria a da lista.
  await expect(page).toHaveURL(/\/ponto\/[^/?]+/);
  const espelho = page.url();
  await page.locator('.dia.clicavel', { hasText: '05/09' }).click();
  const gaveta = page.getByRole('dialog', { name: /05\/09\/2026/ });
  await expect(gaveta).toContainText('Dia incompleto.');
  // Só a lista das batidas: a das viagens realizadas também usa .lista-bt.
  await gaveta
    .getByRole('region', { name: 'Batidas' })
    .locator('li')
    .last()
    .getByRole('button', { name: 'Desconsiderar' })
    .click();
  await gaveta.getByLabel('Motivo').selectOption('Batida duplicada');
  await gaveta.getByRole('button', { name: 'Salvar ajuste' }).click();
  await expect(gaveta.getByRole('status')).toContainText('Ajuste salvo.');
  await expect(gaveta).not.toContainText('Dia incompleto.');
  await gaveta.getByRole('button', { name: 'Fechar' }).click();

  // CA-2: fecha; o selo aparece, a importação desliga, e o administrativo não reabre (CA-6).
  await page.goto('/ponto?mes=2026-09');
  await page.getByRole('button', { name: 'Fechar o mês' }).click();
  const confirmar = page.getByRole('dialog', { name: 'Fechar setembro de 2026?' });
  await confirmar.getByRole('button', { name: 'Fechar o mês' }).click();
  await expect(page.locator('.situacao-do-mes')).toHaveText(
    /^\s*Fechado em \d{2}\/\d{2} por Patrícia Moura\s*$/,
  );
  await expect(page.getByRole('button', { name: 'Importar arquivo do relógio' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Fechar o mês' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reabrir mês' })).toHaveCount(0);

  // CA-5: a planilha do mês fechado sai sem "PREVIA".
  await page.getByRole('button', { name: 'Exportar planilha' }).click();
  const exportar = page.getByRole('dialog', { name: 'Exportar planilha' });
  await expect(exportar).toContainText('ponto-2026-09.xlsx');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportar.getByRole('button', { name: 'Baixar planilha' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('ponto-2026-09.xlsx');

  // CA-2: na gaveta, os botões de ajuste somem.
  await page.goto(espelho);
  await expect(page.locator('.situacao-do-mes')).toContainText('Fechado em');
  await page.locator('.dia.clicavel', { hasText: '05/09' }).click();
  const fechada = page.getByRole('dialog', { name: /05\/09\/2026/ });
  await expect(fechada).toContainText(
    'O mês está fechado. Para ajustar, o administrador precisa reabrir.',
  );
  await expect(fechada.getByRole('button', { name: 'Desconsiderar' })).toHaveCount(0);
  await expect(fechada.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await fechada.getByRole('button', { name: 'Fechar' }).click();

  // CA-4: o administrador reabre; sem motivo, o botão fica bloqueado.
  await sair(page);
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/ponto?mes=2026-09');
  await page.getByRole('button', { name: 'Reabrir mês' }).click();
  const reabrir = page.getByRole('dialog', { name: 'Reabrir setembro de 2026' });
  await expect(reabrir.getByRole('button', { name: 'Reabrir' })).toBeDisabled();
  await reabrir.getByLabel('Motivo').fill('A contabilidade pediu a correção de um dia');
  await reabrir.getByRole('button', { name: 'Reabrir' }).click();
  await expect(page.locator('.situacao-do-mes')).toHaveText('Aberto para ajustes');
  await expect(page.getByRole('button', { name: 'Fechar o mês' })).toBeVisible();

  // Volta a aceitar ajustes: desfaz a desconsideração, e o dia do Caio volta a ficar incompleto.
  await page.goto(espelho);
  await page.locator('.dia.clicavel', { hasText: '05/09' }).click();
  const aberta = page.getByRole('dialog', { name: /05\/09\/2026/ });
  await aberta
    .locator('.lista-bt li.riscada', { hasText: 'Desconsiderada' })
    .last()
    .getByRole('button', { name: 'Desfazer' })
    .click();
  await aberta.getByLabel('Motivo').selectOption('Outro');
  await aberta.getByLabel('Descreva o motivo').fill('Volta ao estado do teste');
  await aberta.getByRole('button', { name: 'Salvar ajuste' }).click();
  await expect(aberta).toContainText('Dia incompleto.');
});
