import { Page, expect, test } from '@playwright/test';
import { join } from 'node:path';

const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

const AFD = join(__dirname, '..', '..', 'backend', 'src', 'test', 'resources', 'ponto', 'AFD-ficticio-setembro.txt');

/**
 * Demanda 047c, ponta a ponta com o seed. O AFD fictício tem as batidas de setembro de 2026 (o descanso curto de 9:50
 * do Paulo Barbosa em 30/09 sai só das batidas, então vale com o seed de hoje). Para os Alertas, que mostram os últimos
 * 7 dias, a administrativa lança ontem duas batidas do Paulo (05:00 e 15:30: 10:30 sem intervalo), vê as infrações nos
 * Alertas, abre o espelho no dia pelo link e desfaz os dois ajustes: as infrações somem. O dia termina como começou.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** Ontem em São Paulo: "2026-10-25". */
function ontem(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

test('047c CA-1, CA-5 a CA-7: infrações no ponto, nos Alertas e o ajuste que as desfaz', async ({ page }) => {
  test.setTimeout(180_000);
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/ponto?mes=2026-09');
  await page.getByRole('button', { name: 'Importar arquivo do relógio' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Importar arquivo do relógio' });
  await modal.locator('input[type=file]').setInputFiles(AFD);
  await expect(modal.locator('.contas')).toContainText('***.***.*89-00', { timeout: ENTRADA });
  await modal.locator('footer').getByRole('button', { name: /^Importar/ }).click();
  await expect(modal.getByRole('status')).toContainText('CPF não reconhecido', { timeout: ENTRADA });
  await modal.getByRole('button', { name: 'Fechar' }).click();

  // CA-5: o cartão "Infrações" filtra a lista; o selo vermelho na linha.
  const paulo = page.locator('tbody tr', { hasText: 'Paulo Barbosa' });
  await expect(paulo.locator('.selo.grave')).toContainText('infraç');
  await page.locator('.cartao-do-resumo', { hasText: 'Infrações' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Cícero Valadares' })).toHaveCount(0);
  await expect(paulo).toBeVisible();
  await page.getByRole('button', { name: 'Só com infração' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Cícero Valadares' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Só com infração' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Cícero Valadares' })).toHaveCount(0);

  // CA-1: o descanso curto de 30/09, com o selo e a frase na gaveta.
  await paulo.getByRole('link', { name: 'Paulo Barbosa' }).click();
  await expect(page).toHaveURL(/\/ponto\/[0-9a-f-]+\?mes=2026-09$/);
  const idDoPaulo = new URL(page.url()).pathname.split('/').pop()!;
  const dia30 = page.locator('.dia.clicavel', { hasText: '30/09' });
  await expect(dia30.locator('.selo.grave')).toHaveText('Descanso curto');
  await dia30.click();
  const gaveta30 = page.getByRole('dialog', { name: /30\/09\/2026/ });
  await expect(gaveta30.locator('.aviso-box.grave')).toHaveText(
    'Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de 29/09 às 07:10). Mínimo: 11:00.',
  );
  await gaveta30.getByRole('button', { name: 'Fechar' }).click();

  // CA-6: duas batidas ontem (10:30 sem intervalo) viram infrações nos Alertas.
  const dia = ontem();
  const mes = dia.slice(0, 7);
  const ddmm = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  await page.goto(`/ponto/${idDoPaulo}?mes=${mes}`);
  await page.locator('.dia.clicavel', { hasText: ddmm }).click();
  const gaveta = page.getByRole('dialog', { name: new RegExp(`${ddmm}/${dia.slice(0, 4)}`) });
  for (const hora of ['05:00', '15:30']) {
    await gaveta.getByRole('button', { name: '+ Incluir batida' }).click();
    await gaveta.getByLabel('Horário').fill(hora);
    await gaveta.getByLabel('Motivo').selectOption('Papeleta');
    await gaveta.getByRole('button', { name: 'Salvar ajuste' }).click();
    await expect(gaveta.getByRole('status')).toContainText('Ajuste salvo.');
  }
  await expect(gaveta.locator('.aviso-box.grave')).toHaveText([
    'Intervalo curto: nenhum intervalo numa jornada de 10:30. Mínimo: 1:00.',
    'Fez 2:30 de extra no dia. Limite: 2:00.',
  ]);

  await page.goto('/alertas');
  await page.locator('.categorias').getByRole('button', { name: 'jornada', exact: true }).click();
  const linhas = page.locator('.alerta', { hasText: `em ${ddmm} — Paulo Barbosa` });
  await expect(linhas).toHaveCount(2);
  await expect(linhas.first().locator('.chip-categoria')).toHaveText('jornada');
  await linhas.first().getByRole('link', { name: 'Ver espelho' }).click();
  await expect(page).toHaveURL(new RegExp(`/ponto/${idDoPaulo}\\?mes=${mes}&dia=${dia}$`));
  const doLink = page.getByRole('dialog', { name: new RegExp(`${ddmm}/${dia.slice(0, 4)}`) });
  await expect(doLink.locator('.aviso-box.grave')).toHaveCount(2);

  // CA-7: desfazer a batida das 15:30 tira as infrações do espelho e dos Alertas; desfazer a das 05:00 limpa o dia.
  for (const hora of ['15:30', '05:00']) {
    const lancada = doLink.locator('.lista-bt li', { hasText: hora }).filter({ hasText: 'Ajuste · ' }).last();
    await lancada.getByRole('button', { name: 'Desfazer' }).click();
    await doLink.getByLabel('Motivo').selectOption('Batida duplicada');
    await doLink.getByRole('button', { name: 'Salvar ajuste' }).click();
    await expect(doLink.getByRole('status')).toContainText('Ajuste salvo.');
  }
  await expect(doLink.locator('.aviso-box.grave')).toHaveCount(0);

  await page.goto('/alertas');
  await page.locator('.categorias').getByRole('button', { name: 'jornada', exact: true }).click();
  await expect(page.locator('.alerta', { hasText: `em ${ddmm} — Paulo Barbosa` })).toHaveCount(0);
});

test('047c CA-8: o tráfego não vê as infrações nos Alertas', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('h1')).toHaveText('O que vence e o que precisa de atenção');
  await expect(page.locator('.chip-categoria', { hasText: 'jornada' })).toHaveCount(0);
});
