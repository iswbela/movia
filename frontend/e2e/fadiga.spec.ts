import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 045, ponta a ponta com o seed: os eventos de fadiga entram com as datas relativas a hoje, e Paulo
 * Barbosa cobriu a volta 046 de ontem, então a lista é a mesma em qualquer dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('045c CA-1 a CA-5 e CA-8: o resumo, "Para tratar agora", todos por dia, a freada do Paulo no player e o descanso curto', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/fadiga');
  await page.getByRole('button', { name: '7 dias' }).click();
  await expect(page).toHaveURL(/\/fadiga\?periodo=7$/);

  const resumo = page.locator('.cartao-do-resumo');
  await expect(resumo.nth(0)).toContainText(/Para tratar\s*4/);
  await expect(resumo.nth(0)).toContainText('2 graves entre eles');
  await expect(resumo.nth(1)).toContainText(/Em análise\s*1/);
  await expect(resumo.nth(2)).toContainText(/Tratados\s*2/);
  await expect(resumo.nth(3)).toContainText(/Descanso curto\s*1/);

  const paraTratar = page.locator('.linhas-para-tratar > li');
  await expect(paraTratar).toHaveCount(3);
  await expect(paraTratar.nth(0)).toContainText('Freada brusca · Paulo Barbosa');
  await expect(paraTratar.nth(0)).toContainText(
    'O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g).',
  );
  await expect(paraTratar.nth(1)).toContainText('Cochilo ao volante · Reginaldo Tavares');
  await expect(paraTratar.nth(1)).toContainText(
    'É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36.',
  );
  await expect(paraTratar.nth(2)).toContainText('Freada brusca · Robson Bittencourt');
  await expect(page.locator('.para-tratar.descanso')).toContainText(
    'Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00.',
  );

  const todos = page.locator('a.linha.evento');
  await expect(todos).toHaveCount(8);
  await expect(page.locator('h3.dia')).toHaveCount(3);
  await page.locator('.chip', { hasText: 'Freada' }).click();
  await expect(page).toHaveURL(/tipo=freada/);
  await expect(todos).toHaveCount(3);
  await resumo.nth(2).click();
  await expect(page).toHaveURL(/situacao=tratado/);
  await expect(todos).toHaveCount(1);
  await page.getByRole('button', { name: 'Só tratados: tirar o filtro' }).click();
  await expect(todos).toHaveCount(3);

  await paraTratar.nth(0).getByRole('link', { name: 'Tratar' }).click();
  await expect(page.locator('h1')).toHaveText('Freada brusca · Paulo Barbosa');
  await expect(page.locator('.o-que-houve .principal')).toHaveText(
    'O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,70 g).',
  );
  await expect(page.locator('.regua-de-g')).toContainText('Onde 0,70 g fica');
  await expect(
    page.locator('.mapa-do-trecho .leaflet-container, .mapa-do-trecho.leaflet-container'),
  ).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(2);
  await expect(page.locator('.tempo')).toHaveText('00:07,0 de 00:20,0');
  await page.getByRole('button', { name: 'Ir para a freada' }).click();
  await expect(page.locator('.tempo')).toHaveText('00:09,5 de 00:20,0');
  await expect(
    page.getByRole('link', { name: /Próximo para tratar: cochilo de Reginaldo/ }),
  ).toBeVisible();
  await expect(page.locator('.outros-sinais')).toContainText('Descanso curto hoje');

  await page.locator('.outros-sinais a', { hasText: 'Descanso curto' }).click();
  await expect(page.locator('h1')).toHaveText('Descanso curto · Paulo Barbosa');
  await expect(page.locator('.o-que-houve .principal')).toHaveText(
    'Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00.',
  );
  await expect(page.locator('.faltou')).toContainText('Faltou 1:10 de descanso');
  await expect(page.getByRole('link', { name: 'Abrir a escala do dia' })).toHaveAttribute(
    'href',
    '/escala',
  );
});

test('045 CA-7: a manutenção não vê a Fadiga', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('link', { name: 'Fadiga' })).toHaveCount(0);
  await page.goto('/fadiga');
  await expect(page.locator('h1')).toHaveText('Acesso não autorizado');
});
