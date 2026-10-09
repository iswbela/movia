import { Page, Response, expect, test } from '@playwright/test';

/** Hora HH:MM em Brasília do instante dado mais 15 minutos, arredondada para cima (RN-7 da 021). */
function horaDoDesbloqueio(instante: number): string {
  const fim = new Date(Math.ceil((instante + 15 * 60_000) / 60_000) * 60_000);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fim);
}

async function tentar(page: Page, senha: string): Promise<Response> {
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  const resposta = page.waitForResponse((r) => r.url().endsWith('/api/sessao/entrar'));
  await page.getByRole('button', { name: 'Entrar' }).click();
  return resposta;
}

// Usa um e-mail sem conta, diferente a cada execução: não bloqueia nenhum usuário do seed.
test('021 CA-17 e 021b CA-15: a 5ª senha errada seguida bloqueia o e-mail e a tela diz a hora para tentar de novo', async ({
  page,
}) => {
  const email = `ninguem+${Date.now()}@exemplo.com.br`;
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);

  for (let i = 1; i <= 4; i++) {
    const resposta = await tentar(page, `errada-${i}`);
    expect(resposta.status()).toBe(401);
    await expect(page.getByRole('alert')).toContainText('E-mail ou senha incorretos.');
  }

  const antes = Date.now();
  const resposta = await tentar(page, 'errada-5');
  const depois = Date.now();

  expect(resposta.status()).toBe(429);
  const segundos = Number(resposta.headers()['retry-after']);
  expect(segundos).toBeGreaterThanOrEqual(1);
  expect(segundos).toBeLessThanOrEqual(900);

  const alerta = page.getByRole('alert');
  await expect(alerta).toContainText('Muitas tentativas de entrada.');
  await expect(alerta).toContainText(
    'Se esqueceu a senha, peça uma nova ao responsável da sua empresa.',
  );
  const hora = (await alerta.textContent())?.match(
    /Tente novamente às (\d{2}:\d{2}) \(horário de Brasília\)\./,
  )?.[1];
  expect([horaDoDesbloqueio(antes), horaDoDesbloqueio(depois)]).toContain(hora);
  await expect(page.locator('#mv-senha')).not.toHaveClass(/com-erro/);
  await expect(page.getByLabel('E-mail')).toHaveValue(email);
});
