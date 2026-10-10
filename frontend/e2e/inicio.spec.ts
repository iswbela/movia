import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 019a, ponta a ponta com o seed. O relógio é o de verdade e as datas dos documentos são
 * fixas (plano acelerado, seção 4): os números mudam com o tempo, então o teste confere que cada
 * número leva à lista com a mesma quantidade, e não um valor fixo.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

const cartao = (page: Page, chave: string) => page.locator(`.cartao[data-chave="${chave}"]`);

test('019a CA-1, CA-2 e CA-3: o diretor vê o Início e os números levam às listas filtradas', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /^(Bom dia|Boa tarde|Boa noite), Sr\. Lessa$/,
  );
  await expect(page.locator('.saudacao .data')).toHaveText(
    /^[A-ZÀ-Ú][a-zà-ú]+(-feira)?, \d{2}\/\d{2}\/\d{4} · atualizado às \d{2}:\d{2} · atualiza sozinho$/,
  );
  await expect(page.locator('.grade h2')).toHaveText(
    [
      'Viagens de hoje',
      'Em viagem agora',
      'Frota',
      'Motoristas',
      'Alertas e ocorrências',
      'Setembro',
      'Próximos 30 dias',
    ].map((t) => (t === 'Setembro' ? /^[A-ZÇ][a-zç]+$/ : t)),
  );

  // CA-2: sem dono, "Em breve" e nenhum número. Viagens de hoje acendeu com a 018a, o mês
  // anterior com a 026, Em viagem agora com a 025 e os próximos 30 dias com a 027.
  await expect(cartao(page, 'viagens-de-hoje').locator('.numero-do-titulo')).toHaveText('53');
  await expect(cartao(page, 'mes-anterior').locator('.grande').first()).toHaveText(
    /R\$ 410\.535,00\s+valor medido/,
  );
  await expect(cartao(page, 'em-viagem-agora').locator('.trajetos li')).toHaveCount(4);
  await expect(cartao(page, 'proximos-30-dias').locator('.quadro').first()).toHaveText(
    /A receber\s+R\$ 410\.618/,
  );
  // Links no título, como no design (polimento).
  await expect(cartao(page, 'alertas-e-ocorrencias').locator('.link-do-titulo')).toHaveText(
    'ver todos',
  );
  await expect(cartao(page, 'alertas-e-ocorrencias')).toContainText('Avisos · Em breve');
  // Ocorrências abertas acendeu com a 023.
  await expect(cartao(page, 'alertas-e-ocorrencias')).toContainText('3 ocorrências abertas');

  // "Precisa de você agora": o 1011 está parado desde 30/09/2026.
  await expect(page.locator('.precisa .item').first()).toContainText(
    'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
  );

  // CA-3: "N parado(s) por documento" abre a lista só com os parados, com o chip.
  const parados = cartao(page, 'frota').getByRole('link', { name: /parados? por documento/ });
  const quantosParados = Number((await parados.textContent())!.trim().split(' ')[0]);
  await parados.click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\?situacao=parado$/);
  await expect(page.locator('tbody tr')).toHaveCount(quantosParados);
  await expect(page.locator('tbody')).toContainText('1011');
  await expect(page.locator('.filtro-ativo')).toHaveText(/Situação: Parado \(documento\)\s*×/);

  await page.goBack();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  const naoPodem = cartao(page, 'motoristas').getByRole('link', { name: /não podem? dirigir/ });
  const quantosNaoPodem = Number((await naoPodem.textContent())!.trim().split(' ')[0]);
  await naoPodem.click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas\?situacao=nao-pode$/);
  await expect(page.locator('tbody tr')).toHaveCount(quantosNaoPodem);
  await expect(page.locator('tbody')).toContainText('Rogério Campos');
  await expect(page.locator('.filtro-ativo')).toHaveText(/Situação: Não pode dirigir\s*×/);
});

test('019a CA-4 e CA-5: a manutenção não vê Motoristas nem os cartões de dinheiro', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');

  await expect(cartao(page, 'frota')).toBeVisible();
  await expect(cartao(page, 'motoristas')).toHaveCount(0);
  await expect(cartao(page, 'mes-anterior')).toHaveCount(0);
  await expect(cartao(page, 'proximos-30-dias')).toHaveCount(0);
  await expect(page.locator('.pagina')).not.toContainText('Rogério Campos');
});
