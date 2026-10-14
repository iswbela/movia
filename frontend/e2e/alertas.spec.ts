import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

// A entrada sozinha pode levar os 30 s do padrão do teste: cada teste tem o dobro.
test.describe.configure({ timeout: 2 * ENTRADA });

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

  // CA-6: o número de vencidos do cartão do Início leva ao grupo Vencido.
  const vencidosNoInicio = page
    .locator('.cartao[data-chave="alertas-e-ocorrencias"]')
    .getByRole('link', {
      name: /vencidos?$/,
    });
  const quantosVencidos = Number((await vencidosNoInicio.textContent())!.trim().split(' ')[0]);
  await vencidosNoInicio.click();
  await expect(page).toHaveURL(/\/alertas\?severidade=vencido$/);
  await expect(page.locator('.grupo-de-alertas h2')).toHaveText(['Vencido']);
  await expect(page.locator('.grupo-de-alertas .alerta')).toHaveCount(quantosVencidos);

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

test('033a CA-1 e CA-6: o diretor vê o mesmo total no sino e no menu, "Exportar" indisponível e nenhum "Anexar"', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  const total = (await numerosDoResumo(page)).reduce((a, b) => a + b, 0);

  await expect(page.locator('.sino')).toHaveAttribute('aria-label', `Alertas: ${total}`);
  const itemDoMenu = page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', {
    name: `Alertas, ${total} ${total === 1 ? 'alerta' : 'alertas'}`,
  });
  await expect(itemDoMenu.locator('.numero-do-menu')).toHaveText(String(total));
  await expect(page.locator('.cabecalho')).not.toContainText('Configurar avisos');
  await expect(page.getByRole('button', { name: 'Exportar (em breve)' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('button.anexar')).toHaveCount(0);
  await expect(page.locator('.como-funciona')).toContainText(
    'Anexar o documento renovado atualiza a validade e encerra o alerta.',
  );
});

test('033a CA-3 e CA-4: a administradora anexa a aferição do 1006 pela linha e o alerta sai sem recarregar', async ({
  page,
}) => {
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/alertas');
  await expect(page.locator('.cartao-resumo')).toHaveCount(4);
  // "Anexar" só nas linhas de documento.
  await expect(page.locator('.alerta', { hasText: 'preventiva' }).locator('button.anexar')).toHaveCount(0);
  const documentos = await page.locator('.alerta .chip-categoria', { hasText: /^documento$/ }).count();
  await expect(page.locator('button.anexar')).toHaveCount(documentos);

  const texto = 'Aferição do cronotacógrafo — ônibus 1006';
  const anexar = page.getByRole('button', { name: `Anexar: ${texto}` });

  // Cancelar não grava e devolve o foco ao botão da linha.
  await anexar.click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Anexar documento renovado' })).toBeVisible();
  await expect(modal).toContainText(texto);
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(anexar).toBeFocused();

  const total = (await numerosDoResumo(page)).reduce((a, b) => a + b, 0);
  await anexar.click();
  const daqui = new Date();
  const umAno = `${String(daqui.getDate()).padStart(2, '0')}/${String(daqui.getMonth() + 1).padStart(2, '0')}/${daqui.getFullYear() + 1}`;
  await modal.getByLabel('Nova validade').fill(umAno);
  await modal.locator('input[type="file"]').setInputFiles({
    name: 'afericao-1006.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n' + ' '.repeat(2048)),
  });
  await modal.getByRole('button', { name: 'Salvar e encerrar alerta' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Alerta encerrado.' })).toHaveText(
    /✓ Documento anexado e validade atualizada\. Alerta encerrado\./,
  );
  await expect(page.locator('.alerta', { hasText: texto })).toHaveCount(0);
  await expect(page.locator('.sino')).toHaveAttribute('aria-label', `Alertas: ${total - 1}`);
  await expect(page.locator('.numero-do-menu')).toHaveText(String(total - 1));
  expect((await numerosDoResumo(page)).reduce((a, b) => a + b, 0)).toBe(total - 1);
});
