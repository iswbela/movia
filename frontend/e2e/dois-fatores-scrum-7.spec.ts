import { createHmac } from 'node:crypto';

import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * SCRUM-7: verificação em duas etapas no login. Importa direto do Playwright, e não de `./fixtures`, para ver a
 * sugestão "Proteja sua conta". A pessoa que cadastra a verificação é criada pelo teste, com e-mail único: os
 * usuários do seed continuam sem ela.
 */

async function entrar(page: Page, email: string, senha = SENHA) {
  // A primeira resposta da API traz o cookie do CSRF; sem ele, "Entrar" é recusado.
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function sair(page: Page) {
  await page.locator('header .usuario').click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
}

/** A Marcela cadastra a pessoa na Homologação e devolve a senha provisória. */
async function cadastrar(page: Page, nome: string, email: string) {
  await page.getByRole('link', { name: 'Usuários' }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByLabel('Nome').fill(nome);
  await painel.getByLabel('E-mail').fill(email);
  await painel.getByLabel('Tráfego em Homologação', { exact: true }).check();
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  const modal = page.getByRole('dialog', { name: 'Usuário cadastrado' });
  const senha = (await modal.locator('code').textContent())!.trim();
  await modal.getByRole('button', { name: 'Fechar' }).click();
  return senha;
}

function decodificarBase32(texto: string): Uint8Array<ArrayBuffer> {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const c of texto.replace(/\s/g, '')) {
    buffer = (buffer << 5) | alfabeto.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

/** O código do aplicativo (RFC 6238) num passo de 30 s a partir de agora, como o celular calcularia. */
function codigo(chave: string, passosAFrente = 0): string {
  const passo = Math.floor(Date.now() / 30_000) + passosAFrente;
  const contador = new Uint8Array(8);
  new DataView(contador.buffer).setBigUint64(0, BigInt(passo));
  const hash = createHmac('sha1', decodificarBase32(chave)).update(contador).digest();
  const inicio = hash[hash.length - 1] & 0x0f;
  const valor = hash.readUInt32BE(inicio) & 0x7fffffff;
  return String(valor % 1_000_000).padStart(6, '0');
}

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

test('SCRUM-7: sugere a verificação, cadastra pelo QR code e pede o código no login seguinte', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = `bruno.farias.${Date.now()}@exemplo.com.br`;

  // Sem a verificação, a Marcela vê a sugestão e segue com "Agora não".
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page.getByRole('heading', { name: 'Proteja sua conta' })).toBeVisible({ timeout: ENTRADA });
  await page.getByRole('link', { name: 'Agora não' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  const provisoria = await cadastrar(page, 'Bruno Farias', email);
  await sair(page);

  // Primeiro acesso: cria a senha, ativa a verificação e entra.
  await entrar(page, email, provisoria);
  await page.getByLabel('Nova senha', { exact: true }).fill('frota2026');
  await page.getByLabel('Repita a nova senha').fill('frota2026');
  await page.getByRole('button', { name: 'Salvar e entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Proteja sua conta' })).toBeVisible({ timeout: ENTRADA });
  await page.getByRole('button', { name: 'Ativar agora' }).click();
  await expect(page.getByRole('heading', { name: 'Ative a verificação' })).toBeVisible();
  await expect(page.getByAltText('QR code para o aplicativo autenticador')).toBeVisible();
  const chave = (await page.locator('.chave code').textContent())!.replace(/\s/g, '');

  await page.getByLabel('Código do aplicativo').fill('12');
  await page.getByRole('button', { name: 'Ativar e entrar' }).click();
  await expect(page.getByText('O código tem 6 dígitos.')).toBeVisible();
  await page.getByLabel('Código do aplicativo').fill(codigo(chave));
  await page.getByRole('button', { name: 'Ativar e entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('header')).toContainText('Bruno Farias');
  await sair(page);

  // Com a verificação, a senha leva ao código, e o Início não abre antes dele.
  await entrar(page, email, 'frota2026');
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible({
    timeout: ENTRADA,
  });
  await page.goto('/inicio');
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible();

  const errado = codigo(chave) === '000000' ? '111111' : '000000';
  await page.getByLabel('Código', { exact: true }).fill(errado);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Código incorreto.')).toBeVisible();

  // O código do cadastro já foi usado: o do passo seguinte entra.
  await page.getByLabel('Código', { exact: true }).fill(codigo(chave, 1));
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('header')).toContainText('Bruno Farias');
});
