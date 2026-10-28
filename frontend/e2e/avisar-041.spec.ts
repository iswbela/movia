import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** O aviso do 1009 do seed (016c, RN-12). */
const AVISO_DO_1009 = '3bc341af-d265-5fcb-b141-cbcc0ff6ce11';

/**
 * Demanda 041, ponta a ponta com o seed: o "Reportar um problema" e a "Solução sugerida" iguais ao design. O
 * relógio é o de verdade (a massa acompanha o dia), então os horários exatos ficam nos testes do backend; aqui
 * vale o caminho e o que não depende da hora. Nada é gravado: o modal fecha pelo "×".
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('041 CA-1 a CA-4: os três passos e a solução do micro 1014, como no design', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.locator('header button.avisar').click();
  const modal = page.getByRole('dialog');

  // CA-1: passo 1.
  await expect(modal.locator('.rotulo-do-modal')).toHaveText('Reportar um problema · passo 1 de 3');
  await expect(modal.locator('.barra span.feito')).toHaveCount(1);
  await expect(modal.locator('.nome-da-categoria')).toHaveText([
    'Pneu furado',
    'Quebrou / não liga',
    'Ar-condicionado',
    'Motorista faltou',
    'Acidente',
    'Precisa abastecer',
    'Outro',
  ]);
  await expect(modal.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await expect(modal).not.toContainText('Cenários da demo');
  await modal.locator('.categoria', { hasText: 'Pneu furado' }).click();

  // CA-2: passo 2, com a busca em foco e as situações de quem não roda hoje.
  await expect(modal.locator('.rotulo-do-modal')).toHaveText('Reportar um problema · passo 2 de 3');
  const busca = modal.getByPlaceholder('Prefixo do ônibus ou nome do motorista');
  await expect(busca).toBeFocused();
  await expect(modal.locator('.titulo-da-lista')).toHaveText('Ônibus da escala de hoje · por horário');
  await expect(modal.locator('.alvo').first()).toBeVisible();
  expect(await modal.locator('.alvo').count()).toBeLessThanOrEqual(8);
  await busca.fill('1015');
  await expect(modal.locator('.titulo-da-lista')).toHaveText('Resultados na escala de hoje');
  await expect(modal.locator('.alvo .descricao')).toHaveText(['na oficina (OS-0238)']);
  await busca.fill('1010');
  await expect(modal.locator('.alvo .descricao')).toHaveText(['reserva · na garagem']);
  await busca.fill('zzz');
  await expect(modal.locator('.vazio')).toHaveText(
    'Nada encontrado na escala de hoje. Confira o prefixo ou o nome.',
  );
  await busca.fill('1014');
  await expect(modal.locator('.alvo .descricao')).toHaveText([/^linha 202 · /]);
  await modal.locator('.alvo', { hasText: 'Micro 1014' }).click();

  // CA-3: passo 3.
  await expect(modal.locator('.rotulo-do-modal')).toHaveText('Reportar um problema · passo 3 de 3');
  await expect(modal.locator('.chip')).toHaveText(['Pneu furado', 'Micro 1014']);
  await expect(modal.getByRole('heading', { name: 'Dá para rodar?' })).toBeVisible();
  await expect(modal).not.toContainText('Adicionar foto');
  const ver = modal.getByRole('button', { name: 'Ver solução sugerida' });
  await expect(ver).toBeDisabled();
  await modal.locator('.resposta', { hasText: 'precisa parar' }).click();
  await ver.click();

  // CA-4: a solução sugerida, com a linha e o cliente do micro 1014.
  await expect(modal.getByRole('heading', { name: 'Solução sugerida' })).toBeVisible({ timeout: 30_000 });
  await expect(modal.locator('.rotulo-do-modal')).toHaveText(
    /^Reportar um problema · cruzado com a escala de hoje às \d\d:\d\d$/,
  );
  await expect(modal.locator('.linha-do-alvo')).toHaveText(
    'Pneu furado · Micro 1014 · linha 202 · Laticínios Vertente',
  );
  await expect(modal.locator('.titulo-do-cartao').first()).toHaveText('Viagens afetadas hoje');
  const pendencia = modal.locator('.abrir-pendencia');
  await expect(pendencia.locator('.tarefa')).toHaveText('Trocar o pneu do micro 1014');
  await expect(pendencia.locator('.opcao[aria-checked="true"]')).toHaveText('Oficina');
  await expect(pendencia.locator('.quem-cuida')).toHaveText('qualquer pessoa da Oficina');
  await expect(modal.getByRole('button', { name: '← Voltar' })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Só registrar' })).toBeEnabled();

  // Fecha sem gravar.
  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(modal).toHaveCount(0);
});

test('041 CA-5: a solução do aviso do 1009 pelo painel, sem os passos e sem "← Voltar"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto(`/pendencias/${AVISO_DO_1009}`);
  await page.getByRole('button', { name: 'Ver solução sugerida' }).click();
  const modal = page.getByRole('dialog', { name: 'Solução sugerida' });

  await expect(modal.locator('.linha-do-alvo')).toHaveText(
    'Quebrou / não liga · Ônibus 1009 · linha 302 · Metalúrgica Ferrovale',
    { timeout: 30_000 },
  );
  await expect(modal.locator('.barra')).toHaveCount(0);
  await expect(modal.getByRole('button', { name: '← Voltar' })).toHaveCount(0);
  await expect(modal.locator('.conserto-aberto')).toContainText('Conserto já aberto: OS-0241');
  const pendencia = modal.locator('.abrir-pendencia');
  await expect(pendencia.locator('.tarefa')).toHaveText('Consertar o ônibus 1009 (não liga)');
  await expect(pendencia.locator('.opcao[aria-checked="true"]')).toHaveText('Tráfego');
  await expect(pendencia.locator('.quem-cuida')).toHaveText('Júlio Ramos, tráfego');

  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(modal).toHaveCount(0);
});
