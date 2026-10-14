import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function abrirOnibus(page: Page) {
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await page.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(page).toHaveURL(/\/cadastros\/onibus$/);
}

/** Prefixo e placa que não se repetem entre execuções (o banco local guarda o que os testes criam). */
function identidadeNova() {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letra = () => letras[Math.floor(Math.random() * letras.length)];
  const digito = () => String(Math.floor(Math.random() * 10));
  return {
    prefixo: `E2E-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    placa: `${letra()}${letra()}${letra()}${digito()}${letra()}${digito()}${digito()}`,
  };
}

test('006 CA-32: a admin da empresa entra, vê "Novo ônibus" com o prefixo sugerido e abre a ficha', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await expect(page.locator('.avatar')).toHaveText('MB');
  // 007 CA-10: o perfil administrador por vínculo aparece como "Admin da empresa".
  await expect(page.locator('header')).toContainText('Admin da empresa');
  await abrirOnibus(page);

  await page.getByRole('button', { name: 'Novo ônibus' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Novo ônibus' })).toBeVisible();
  await expect(painel.getByRole('textbox', { name: /^Prefixo/ })).toHaveValue('1019');
  await painel.getByRole('button', { name: 'Cancelar' }).click();
  await expect(painel).toHaveCount(0);

  await page.locator('tbody tr', { hasText: '1009' }).click();
  await expect(page).toHaveURL(/\/cadastros\/onibus\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1009');
  await expect(page.locator('.identidade .linha')).toContainText('2017 (9 anos) · 46 lugares · 778.310 km');
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible();

  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page).toHaveURL(/\/cadastros\/onibus$/);
});

test('006 CA-29: o diretor só consulta', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirOnibus(page);
  await expect(page.getByRole('button', { name: 'Novo ônibus' })).toHaveCount(0);

  await page.locator('tbody tr', { hasText: '1009' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1009');
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mais ações' })).toHaveCount(0);
});

test('006 CA-9, 16, 21, 24 e 25: cadastrar, editar, desativar e reativar, com histórico', async ({
  page,
}) => {
  const { prefixo, placa } = identidadeNova();
  await entrar(page, 'equipe.movia@exemplo.com.br');
  const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
  await modal.getByText('Viação Ipê Dourado').click();
  await modal.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await abrirOnibus(page);

  // Cadastrar
  await page.getByRole('button', { name: 'Novo ônibus' }).first().click();
  const painel = page.getByRole('dialog');
  await painel.getByRole('textbox', { name: /^Prefixo/ }).fill(prefixo);
  await painel.getByRole('textbox', { name: /^Placa/ }).fill(placa.toLowerCase());
  await painel.getByRole('button', { name: 'Micro' }).click();
  await painel.getByRole('textbox', { name: /^Modelo/ }).fill('Volare W9 Fly');
  await painel.getByRole('textbox', { name: /^Ano/ }).fill('2025');
  await painel.getByRole('textbox', { name: /^Lugares/ }).fill('30');
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await painel.getByRole('button', { name: 'Salvar ônibus' }).click();

  const aviso = page.getByRole('status');
  await expect(aviso).toContainText(`O ${prefixo} foi cadastrado.`);
  await aviso.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);
  await expect(page.locator('.placa')).toHaveText(placa);
  const historico = page.locator('.historico');
  await expect(historico).toContainText('Cadastrou o ônibus');
  // 007 CA-13 e P-2: a equipe Movia aparece só pelo nome, sem "(admin do sistema)".
  await expect(historico).toContainText('Equipe Movia');
  await expect(historico).not.toContainText('(admin do sistema)');

  // Editar
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(painel.getByRole('textbox', { name: /^Prefixo/ })).toHaveAttribute('readonly', '');
  await painel.getByRole('textbox', { name: /^Km atual/ }).fill('12.500');
  // 011c: o painel tem dois passos; "Continuar" leva ao passo Documentos.
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(aviso).toContainText(
    `Alterações do ${prefixo} salvas e registradas no histórico (1 mudança).`,
  );
  await expect(historico).toContainText('Km atual: — → 12.500');

  // Desativar
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  const confirmar = page.getByRole('dialog');
  await expect(confirmar.getByRole('button', { name: 'Desativar' })).toBeDisabled();
  await confirmar.getByRole('button', { name: 'Sucata' }).click();
  await confirmar.getByRole('button', { name: 'Desativar' }).click();
  await expect(aviso).toContainText(`O ${prefixo} foi desativado (sucata).`);
  await expect(page.getByText(/^Desativado em \d{2}\/\d{2}\/\d{4} — sucata\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await expect(historico).toContainText('Desativou o ônibus (sucata)');

  // Reativar
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Reativar' }).click();
  await expect(aviso).toContainText(`O ${prefixo} voltou para a frota.`);
  await expect(historico).toContainText('Reativou o ônibus');
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible();

  // De volta à lista, o ônibus aparece pronto para rodar (037a)
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByLabel('Buscar por prefixo, placa ou modelo').fill(prefixo);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Pronto para rodar');
});
