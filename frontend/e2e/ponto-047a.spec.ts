import { Page, expect, test } from '@playwright/test';
import { join } from 'node:path';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** O AFD fictício de setembro (scripts/gerar_afd_ficticio.py), o mesmo dos testes do backend. */
const AFD = join(__dirname, '..', '..', 'backend', 'src', 'test', 'resources', 'ponto', 'AFD-ficticio-setembro.txt');

/**
 * Demanda 047a, ponta a ponta com o seed. As batidas do AFD têm datas fixas de setembro de 2026; as viagens do seed
 * andam com o dia de hoje, então aqui só se conferem os casos que dependem das batidas (dia incompleto e jornada
 * noturna), não a "Viagem fora do ponto". A importação pode já ter rodado neste banco: as novas viram repetidas.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('047a CA-1, CA-3, CA-5 e CA-6: o administrativo importa o AFD de setembro e confere o espelho', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.locator('aside nav').getByRole('link', { name: 'Ponto' }).click();
  await expect(page).toHaveURL(/\/ponto$/);
  await page.goto('/ponto?mes=2026-09');
  await expect(page.locator('.mes strong')).toHaveText('Setembro de 2026');

  await page.getByRole('button', { name: 'Importar arquivo do relógio' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Importar arquivo do relógio' });
  await modal.locator('input[type=file]').setInputFiles(AFD);
  // A primeira leitura do arquivo compila a tela e aquece o backend: numa máquina ocupada passa de 10 s.
  await expect(modal.locator('.contas')).toContainText('***.***.*89-00', { timeout: ENTRADA });
  await modal.locator('footer').getByRole('button', { name: /^Importar/ }).click();
  // A importação grava as quase 2.800 batidas uma a uma: também pode passar de 10 s.
  await expect(modal.getByRole('status')).toContainText(
    /[\d.]+ batidas? novas? · [\d.]+ repetidas? · 1 CPF não reconhecido \(44 batidas\)/,
    { timeout: ENTRADA },
  );
  await modal.getByRole('button', { name: 'Fechar' }).click();

  await expect(page.locator('.importacao')).toContainText('por Patrícia Moura');
  const caio = page.locator('tbody tr', { hasText: 'Caio Barros' });
  await expect(caio).toContainText('1 incompleto');
  await page.locator('input.busca').fill('caio');
  await expect(page.locator('tbody tr')).toHaveCount(1);

  await caio.getByRole('link', { name: 'Caio Barros' }).click();
  await expect(page).toHaveURL(/\/ponto\/[0-9a-f-]+\?mes=2026-09$/);
  await expect(page.locator('h1')).toHaveText('Caio Barros');
  const dia5 = page.locator('.dia', { hasText: '05/09' });
  await expect(dia5.locator('.selos')).toContainText('Incompleto');
  await expect(dia5.locator('.bt')).toHaveCount(4);

  await page.getByRole('link', { name: '‹ Ponto dos motoristas' }).click();
  await page.locator('tbody tr', { hasText: 'Bruno Carvalho' }).getByRole('link').click();
  const noturna = page.locator('.dia', { hasText: '05/09' });
  await expect(noturna.locator('.bt')).toHaveText(['21:00', '05:30']);
  await expect(noturna.locator('.forte')).toHaveText('8:30');
});

test('047a CA-8: o diretor vê sem "Importar"; o tráfego não tem o item no menu nem a tela', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/ponto?mes=2026-09');
  await expect(page.locator('h1')).toHaveText('Ponto dos motoristas');
  await expect(page.locator('.barra-mes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importar arquivo do relógio' })).toHaveCount(0);

  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await expect(page.locator('aside nav').getByRole('link', { name: 'Ponto' })).toHaveCount(0);
  await page.goto('/ponto');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
