import { Page, expect, test } from '@playwright/test';
import { join } from 'node:path';

const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

const AFD = join(__dirname, '..', '..', 'backend', 'src', 'test', 'resources', 'ponto', 'AFD-ficticio-setembro.txt');

/**
 * Demanda 047b, ponta a ponta com o seed: na dupla pegada do Cícero Valadares (01/09), a administrativa inclui uma
 * batida (o dia fica incompleto) e depois desfaz a inclusão com motivo (o dia volta a fechar). O dia termina como
 * começou, então o teste pode rodar de novo no mesmo banco. Importa o AFD antes (repetido, se já importado).
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('047b CA-1, CA-4, CA-6 e CA-9: incluir uma batida com motivo e desfazer a inclusão', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/ponto?mes=2026-09');
  await page.getByRole('button', { name: 'Importar arquivo do relógio' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Importar arquivo do relógio' });
  await modal.locator('input[type=file]').setInputFiles(AFD);
  await expect(modal.locator('.contas')).toContainText('***.***.*89-00', { timeout: ENTRADA });
  await modal.locator('footer').getByRole('button', { name: /^Importar/ }).click();
  await expect(modal.getByRole('status')).toContainText('CPF não reconhecido', { timeout: ENTRADA });
  await modal.getByRole('button', { name: 'Fechar' }).click();

  await page.locator('tbody tr', { hasText: 'Cícero Valadares' }).getByRole('link').click();
  const dia1 = page.locator('.dia.clicavel', { hasText: '01/09' });
  const total = await dia1.locator('.forte').innerText();
  await dia1.click();

  const gaveta = page.getByRole('dialog', { name: /01\/09\/2026/ });
  await expect(gaveta.locator('.lista-bt').first()).toContainText('Relógio · NSR');
  await gaveta.getByRole('button', { name: '+ Incluir batida' }).click();
  const salvar = gaveta.getByRole('button', { name: 'Salvar ajuste' });
  await expect(salvar).toBeDisabled();
  await gaveta.getByLabel('Horário').fill('12:00');
  await gaveta.getByLabel('Motivo').selectOption('Outro');
  await expect(salvar).toBeDisabled();
  await gaveta.getByLabel('Descreva o motivo').fill('Conferência da papeleta');
  await salvar.click();

  await expect(gaveta.getByRole('status')).toContainText('Ajuste salvo.');
  await expect(gaveta).toContainText('Dia incompleto.');
  const incluida = gaveta.locator('.lista-bt li', { hasText: 'Conferência da papeleta' }).last();
  await expect(incluida).toContainText('Ajuste · Patrícia Moura · Conferência da papeleta');
  await expect(dia1.locator('.selos')).toContainText('Incompleto');

  await incluida.getByRole('button', { name: 'Desfazer' }).click();
  await gaveta.getByLabel('Motivo').selectOption('Batida duplicada');
  await gaveta.getByRole('button', { name: 'Salvar ajuste' }).click();
  await expect(gaveta.locator('.lista-bt li.riscada', { hasText: 'Ajuste desfeito' }).last()).toBeVisible();
  await expect(gaveta.locator('.hist')).toContainText('desfez: incluiu 12:00 (Batida duplicada)');
  await expect(dia1.locator('.forte')).toHaveText(total);

  await gaveta.getByRole('button', { name: 'Fechar' }).click();

  // O diretor vê o ajuste, sem os botões.
  const url = page.url();
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto(url);
  await page.locator('.dia.clicavel', { hasText: '01/09' }).click();
  const doDiretor = page.getByRole('dialog', { name: /01\/09\/2026/ });
  await expect(doDiretor.locator('.hist')).toContainText('incluiu 12:00');
  await expect(doDiretor.getByRole('button', { name: '+ Incluir batida' })).toHaveCount(0);
  await expect(doDiretor.getByRole('button', { name: 'Corrigir' })).toHaveCount(0);
});
