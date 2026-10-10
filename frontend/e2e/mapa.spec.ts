import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 025, ponta a ponta com o seed. As viagens em andamento são as da massa (010, 011, 012 e
 * 014), com o status gravado; a posição e o percentual mudam com o relógio real, então o teste não
 * confere os números da estimativa (os testes de unidade e de API conferem às 06:40).
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('025 CA-6, CA-1 e CA-3: do cartão Em viagem agora ao Mapa, com o filtro e o painel do 1001', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const cartao = page.locator('.cartao[data-chave="em-viagem-agora"]');
  await expect(cartao.locator('.trajetos li')).toHaveCount(4);
  await expect(cartao.locator('mv-mini-mapa .prefixo')).toHaveText([
    '1001',
    '1002',
    '1003',
    '1017',
  ]);
  await expect(cartao.locator('.cabeca .legenda-do-titulo')).toHaveText(
    /posição estimada às \d{2}:\d{2}/,
  );

  await cartao.locator('mv-mini-mapa a.caixa').click();
  await expect(page).toHaveURL(/\/mapa$/);
  await expect(page.locator('.aviso-estimado')).toHaveText(
    /Posição estimada às \d{2}:\d{2} — sem rastreador/,
  );
  await expect(page.locator('.titulo-da-lista')).toHaveText('Em viagem agora (4)');
  await expect(page.locator('.mv-veiculo-no-mapa')).toHaveCount(4);
  // As 12 portarias viram uma por cliente, com o nome dele (polimento do Mapa).
  await expect(page.locator('.mv-ponto-de-chegada')).toHaveCount(5);
  await expect(page.locator('.mv-rotulo-da-portaria')).toContainText(['Mineração Pedra Alta']);
  await expect(page.locator('.leaflet-control-attribution')).toContainText('© OpenStreetMap');

  await page.goto('/mapa?linha=101');
  await expect(page.locator('.filtro-ativo')).toContainText('Linha: 101');
  await expect(page.locator('.titulo-da-lista')).toHaveText('Em viagem agora (1)');
  await page.locator('.em-viagem .veiculo', { hasText: '1001' }).click();
  const painel = page.locator('.painel-do-veiculo');
  await expect(painel).toContainText('Fernando Martins');
  await expect(painel).toContainText('06:08 → 07:23');
  await expect(painel).toContainText('Posição estimada pelo horário, sem rastreador');
  await painel.getByRole('link', { name: 'Viagem 010' }).click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}\?aba=hoje$/);
});

test('025 CA-4: a manutenção não vê o item Mapa e a tela diz "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).not.toContainText('Mapa');
  await expect(page.locator('.cartao[data-chave="em-viagem-agora"] .trajetos li')).toHaveCount(4);
  await expect(page.locator('.cartao[data-chave="em-viagem-agora"] mv-mini-mapa a')).toHaveCount(0);
  await page.goto('/mapa');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
});
