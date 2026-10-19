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

/** Um resumo como a API devolve, para a página pública (a fotografia real sai do job das 05:00). */
const RESUMO = {
  empresa: 'Irmãos Lessa',
  dia: '2026-10-06',
  diaPorExtenso: 'terça, 06/10/2026',
  geradoAs: '05:00',
  precisaDeVoce: [
    {
      rotulo: 'Bloqueante · documento',
      texto:
        'Rogério Campos não pode dirigir: documento obrigatório venceu em 05/10/2026. Está escalado em 2 viagens: a ida das 06:05 da linha 101 e a volta das 21:05 da linha 101.',
      severidade: 'BLOQUEANTE',
    },
    {
      rotulo: 'Bloqueante · documento',
      texto: 'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
      severidade: 'BLOQUEANTE',
    },
  ],
  hoje: [
    {
      chave: 'viagens-de-hoje',
      titulo: 'Viagens de hoje',
      texto: '0 de 53 feitas · 0 em andamento · 0 chegaram atrasadas',
    },
    {
      chave: 'frota',
      titulo: 'Frota',
      texto:
        '15 de 18 prontos · 3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)',
    },
    { chave: 'vencimentos', titulo: 'Vencimentos', texto: '4 vencidos · 5 vencem em até 15 dias' },
  ],
};

const CODIGO = 'A'.repeat(96);

test.describe.configure({ timeout: 120_000 });

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test.describe('020: resumo diário por e-mail', () => {
  test('CA-4: o tráfego liga o resumo no menu do usuário e desliga de novo', async ({ page }) => {
    await entrar(page, 'julio.ramos@exemplo.com.br');
    const usuario = page.locator('header button.usuario');
    const interruptor = page.getByRole('menuitemcheckbox', { name: /Resumo diário por e-mail/ });

    await usuario.click();
    await expect(interruptor).toBeVisible();
    await expect(page.getByText('Às 05:00, com o que precisa de atenção hoje.')).toBeVisible();
    await expect(interruptor).toHaveAttribute('aria-checked', 'false');

    await interruptor.click();
    await expect(page.getByRole('status')).toContainText('Resumo diário ligado.');
    await usuario.click();
    await expect(interruptor).toHaveAttribute('aria-checked', 'true');

    // Volta como estava, para a próxima rodada.
    await interruptor.click();
    await expect(page.getByRole('status')).toContainText('Resumo diário desligado.');
  });

  test('CA-7: sem sessão, um código inválido mostra "Link inválido." sem a casca', async ({
    page,
  }) => {
    await page.goto(`/resumo/${CODIGO}`);
    await expect(page.getByText('Link inválido.')).toBeVisible({ timeout: ENTRADA });
    await expect(page.locator('aside.lateral')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Entrar no Movia' })).toBeVisible();
  });

  test.describe('no celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('CA-11: o resumo cabe sem rolagem lateral; só a chamada do link público', async ({
      page,
    }) => {
      const chamadas: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/api/')) {
          chamadas.push(new URL(r.url()).pathname);
        }
      });
      await page.route('**/api/publico/resumos/**', (rota) =>
        rota.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Cache-Control': 'no-store' },
          body: JSON.stringify(RESUMO),
        }),
      );

      await page.goto(`/resumo/${CODIGO}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Resumo de terça, 06/10/2026, gerado às 05:00',
        { timeout: ENTRADA },
      );
      await expect(page.getByText('Irmãos Lessa', { exact: true })).toBeVisible();
      await expect(
        page.getByText('Pode estar desatualizado. Para ver agora, entre no Movia.'),
      ).toBeVisible();
      await expect(page.getByText(RESUMO.precisaDeVoce[0].texto)).toBeVisible();
      const largura = await page.evaluate(() => ({
        rolagem: document.documentElement.scrollWidth,
        tela: document.documentElement.clientWidth,
      }));
      expect(largura.rolagem).toBeLessThanOrEqual(largura.tela);
      expect(chamadas).toEqual([`/api/publico/resumos/${CODIGO}`]);
    });

    test('CA-7: o link expirado mostra a mensagem do fim do dia', async ({ page }) => {
      await page.route('**/api/publico/resumos/**', (rota) =>
        rota.fulfill({
          status: 410,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 410, detail: 'expirou' }),
        }),
      );
      await page.goto(`/resumo/${CODIGO}`);
      await expect(
        page.getByText('Este link expirou. Os resumos valem só até o fim do dia.'),
      ).toBeVisible({ timeout: ENTRADA });
    });
  });
});
