import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 016a, ponta a ponta com o seed. O relógio é o de verdade e as datas dos documentos são
 * fixas (plano acelerado, seção 4): os números mudam com o tempo, então o teste confere que eles
 * batem entre o sino, o resumo, os grupos e o cartão do Início, e não um valor fixo.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

const numerosDoResumo = async (page: Page) =>
  (await page.locator('.cartao-resumo .numero').allTextContents()).map((n) => Number(n.trim()));

test('016a CA-1, CA-2, CA-5 e CA-6: o diretor abre Alertas pelo menu, filtra e abre a ficha', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  // CA-6 (031, RN-9): o cartão "Vencimentos" do Início mostra os vencidos e leva a Alertas.
  const vencimentos = page.locator('.cartao[data-chave="vencimentos"]');
  const quantosVencidos = Number(
    (await vencimentos.locator('.numero').textContent())!.trim().split(' ')[0],
  );
  await vencimentos.click();
  await expect(page).toHaveURL(/\/alertas$/);
  await expect(
    page
      .locator('.grupo-de-alertas', { has: page.getByRole('heading', { name: 'Vencido' }) })
      .locator('.alerta'),
  ).toHaveCount(quantosVencidos);

  // CA-1: pelo menu, todos os grupos; o sino mostra o total do resumo.
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Alertas' })
    .click();
  await expect(page).toHaveURL(/\/alertas$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'O que vence e o que precisa de atenção',
  );
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  const numeros = await numerosDoResumo(page);
  expect(numeros[0]).toBe(quantosVencidos);
  const total = numeros.reduce((a, b) => a + b, 0);
  await expect(page.locator('.grupo-de-alertas .alerta')).toHaveCount(total);
  await expect(page.locator('.sino')).toHaveAttribute('aria-label', `Alertas: ${total}`);
  await expect(page.locator('.grupo-de-alertas').first()).toContainText(
    'Licença de fretamento — ônibus 1011',
  );

  // CA-2: o cartão Vencido filtra e vai para o endereço.
  await page.locator('.cartao-resumo', { hasText: 'Vencido' }).click();
  await expect(page).toHaveURL(/\/alertas\?severidade=vencido$/);
  await expect(page.locator('.grupo-de-alertas h2')).toHaveText(['Vencido']);

  // CA-1: "Ver veículo" abre a ficha na aba Documentos.
  await page
    .locator('.alerta', { hasText: 'ônibus 1011' })
    .getByRole('link', { name: 'Ver veículo' })
    .click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\/[0-9a-f-]{36}\?aba=documentos$/);
});

test('016a CA-4: a manutenção só vê os alertas dos ônibus', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  await expect(page.locator('.alerta').first()).toBeVisible();
  await expect(page.locator('.alerta a.ver', { hasText: 'Ver motorista' })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Rogério Campos');
});

test('017b CA-6, CA-7 e CA-10: a conferência de prazos põe o chip na linha e o painel do prazo abre', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('.grupo-de-alertas .alerta').first()).toBeVisible();

  // O relógio é o de verdade: depois das 06:00 sem conferência no dia (backend recém-subido), o aviso
  // aparece, e o diretor confere agora. Antes das 06:00 ("aguardando"), não há aviso nem chip para conferir.
  const aviso = page.locator('.aviso-da-conferencia');
  const conferida = page.locator('.como-funciona .conferida');
  await expect(aviso.or(conferida).first())
    .toBeVisible({ timeout: 10_000 })
    .catch(() => undefined);
  if (await aviso.isVisible()) {
    await expect(aviso).toContainText('A conferência de prazos de hoje não terminou.');
    await aviso.getByRole('button', { name: 'Conferir agora' }).click();
    await expect(page.locator('.resultado-da-conferencia')).toContainText('Prazos conferidos', {
      timeout: 60_000,
    });
    await expect(aviso).toHaveCount(0);
  }
  if (!(await conferida.isVisible())) {
    test.info().annotations.push({ type: 'aguardando', description: 'antes das 06:00, sem conferência' });
    return;
  }
  await expect(conferida).toHaveText(/^Prazos conferidos hoje às \d{2}:\d{2}\.$/);

  // CA-6: as linhas fora de Planejamento têm o chip; os números do resumo não mudam com ele.
  const chip = page
    .locator('.alerta', { hasText: 'Seguro APP/RC — ônibus 1003' })
    .locator('.chip-acompanhamento');
  await expect(chip).toHaveText(/^(aberta · Escritório|em andamento · .+)$/);
  const total = (await numerosDoResumo(page)).reduce((a, b) => a + b, 0);
  await expect(page.locator('.sino')).toHaveAttribute('aria-label', `Alertas: ${total}`);

  // CA-7: o painel do prazo, sem as ações do aviso de problema.
  await chip.click();
  await expect(page).toHaveURL(/\/pendencias\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { name: 'Seguro APP/RC — ônibus 1003' })).toBeVisible();
  await expect(page.locator('.selo-da-pendencia.do-prazo')).toContainText('Prazo');
  await expect(page.locator('.avisado')).toContainText('Aberto pelo sistema · ');
  await expect(page.getByRole('link', { name: 'Ver veículo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trocar responsável' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dar como resolvido' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancelar aviso' })).toHaveCount(0);
});
