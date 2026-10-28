import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** O id do ônibus pelo prefixo, pela API da lista (a sessão é a da página). */
async function idDoOnibus(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const frota = (await r.json()) as { id: string; prefixo: string }[];
  return frota.find((o) => o.prefixo === prefixo)!.id;
}

/** Os rótulos das abas, com o texto do selo para leitor de tela. */
async function rotulosDasAbas(page: Page): Promise<string[]> {
  await expect(page.locator('.abas .aba').first()).toBeVisible();
  return (await page.locator('.abas .aba').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
}

async function abrirFicha(page: Page, prefixo: string, aba?: string) {
  const id = await idDoOnibus(page, prefixo);
  await page.goto(`/onibus/${id}${aba ? `?aba=${aba}` : ''}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);
  return id;
}

test('037b CA-3 e CA-12: o diretor vê o 1004 pronto, a próxima saída e as viagens, e abre a 023', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirFicha(page, '1004');

  await expect(page.locator('.topo .situacao')).toHaveText('✓Pronto para rodar');
  await expect(page.locator('.quadro')).toHaveText('✓Pronto para rodar — próxima saída hoje às 13:20 (linha 104)');
  await expect(page.locator('.identidade .linha')).toHaveText(
    'Linha padrão 104 — Mineração Pedra Alta · 2022 (4 anos) · 46 lugares · 340.578 km',
  );
  await expect(page.locator('.exigencias')).toContainText('idade máxima 8 anos — atende até 2030');
  await expect(page.locator('.galeria .foto')).toHaveCount(3);

  await page.getByRole('button', { name: 'Viagens' }).click();
  await expect(page).toHaveURL(/\?aba=viagens$/);
  const proximas = page.getByRole('table', { name: 'Próximas viagens' }).locator('.linha.viagem');
  await expect(proximas.first()).toContainText('023');
  await expect(proximas.first()).toContainText('hoje');
  await expect(proximas.first()).toContainText('13:20');
  await expect(proximas.first()).toContainText('Linha 104 · Itabirito (Centro) → Mina Pedra Alta');
  await expect(proximas.first()).toContainText('B · ida');
  await expect(proximas.first()).toContainText('Rodrigo Pinto');
  await expect(proximas.first()).toContainText('○programada');
  const ultimas = page.getByRole('table', { name: 'Últimas viagens' }).locator('.linha.viagem');
  await expect(ultimas.first()).toContainText('06:05');
  await expect(ultimas.first()).toContainText('✓no horário');
  await expect(ultimas.nth(1)).toContainText('05:20');
  await expect(page.getByRole('link', { name: 'Ver todas em Viagens →' })).toHaveAttribute('href', '/viagens');

  await proximas.first().click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]+$/);
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Viagem 023' })).toBeVisible();
});

test('037b CA-1 e CA-5 (042 CA-7): a admin no 1009 vê as abas, as ações e o quadro da oficina', async ({ page }) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  const id = await abrirFicha(page, '1009');

  await expect(page.locator('.topo .situacao')).toHaveText('◔Na oficina');
  // 042: o selo da OC-0405 com a OS-0241, contados uma vez.
  await expect(page.locator('.abas .aba', { hasText: 'Problemas e consertos' }).locator('.selo')).toBeVisible();
  expect(await rotulosDasAbas(page)).toEqual([
    'Resumo',
    'Documentos',
    'Problemas e consertos 1 em aberto ou perto de vencer',
    'Viagens',
    'Custos',
  ]);
  await expect(page.locator('.acoes').getByRole('button', { name: 'Editar' })).toBeVisible();
  await expect(page.locator('.acoes').getByRole('button', { name: 'Abrir conserto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reportar um problema' }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Editar', 'Desativar']);
  await page.keyboard.press('Escape');

  // O acréscimo e o link dependem de quantas viagens programadas de hoje ainda estão com ele (a Escala
  // pode tê-las trocado antes, em outro teste).
  const ficha = await (await page.request.get(`/api/onibus/${id}`)).json();
  const deHoje = ficha.ficha.viagensProgramadasDeHoje as number;
  const quadro = page.locator('.quadro');
  await expect(quadro).toContainText('Na oficina pela OS-0241');
  if (deHoje > 0) {
    await expect(quadro).toContainText(`${deHoje} viagens de hoje ainda estão com ele.`);
    await expect(quadro.getByRole('link', { name: 'Trocar na Escala →' })).toHaveAttribute('href', '/escala');
  } else {
    await expect(quadro).not.toContainText('viagens de hoje');
    await expect(quadro.getByRole('link', { name: 'Trocar na Escala →' })).toHaveCount(0);
  }
});

test('037b CA-2 e CA-11 (042 CA-7): a manutenção não tem a aba Viagens, nem linha padrão, nem exigências', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  const id = await abrirFicha(page, '1004', 'viagens');

  await expect(page.locator('.historico')).toBeVisible();
  expect((await rotulosDasAbas(page)).map((r) => r.split(' ')[0])).toEqual([
    'Resumo',
    'Documentos',
    'Problemas',
    'Custos',
  ]);
  await expect(page.locator('.identidade .linha')).toHaveText('2022 (4 anos) · 46 lugares · 340.578 km');
  await expect(page.locator('.exigencias')).toHaveCount(0);
  await expect(page.locator('.dados')).not.toContainText('Linha padrão');
  expect((await page.request.get(`/api/onibus/${id}/viagens`)).status()).toBe(403);
});
