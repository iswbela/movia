import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** dd/mm/aaaa em São Paulo, {dias} dias a partir de hoje: as validades do seed são relativas a hoje (D). */
function data(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d);
}

test.describe.configure({ timeout: 3 * ENTRADA });

/**
 * Demanda 044, ponta a ponta com o seed: Rogério Campos está com o exame toxicológico vencido (ontem,
 * D - 1) e dirigindo a 012 (em andamento, chega às 06:50); a 042 sai às 21:05. O relógio é o de verdade, então
 * depois das 21:05 a 042 não entra mais ("Nenhuma outra viagem hoje."): o teste confere os dois casos. A confirmação
 * é desfeita no fim pelo "Desfazer", para não mudar os outros testes do dia.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** A 042 (21:05) ainda é "depois de agora" em São Paulo. */
function antesDas2105(): boolean {
  const [h, m] = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date())
    .split(':')
    .map(Number);
  return h * 60 + m < 21 * 60 + 5;
}

const EXAME = 'Exame toxicológico — Rogério Campos';

test('044 CA-1, CA-2, CA-3, CA-4 e CA-12: o tráfego afasta o Rogério pelo alerta e desfaz', async ({
  page,
}) => {
  const com042 = antesDas2105();
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/alertas');
  const linha = page.locator('.alerta', { hasText: EXAME });
  const afastar = linha.getByRole('button', { name: 'Afastar Rogério Campos' });

  // CA-1: o contexto e "Afastar", além de "Ver motorista".
  await expect(afastar).toBeVisible();
  await expect(linha.locator('.contexto-de-hoje')).toHaveText(
    'Dirigindo agora na linha 103, chega às 06:50' + (com042 ? ' · escalado de novo às 21:05' : ''),
  );
  await expect(linha.getByRole('link', { name: 'Ver motorista' })).toBeVisible();
  await expect(linha.locator('.selo-afastado')).toHaveCount(0);

  // CA-2: o modal; Esc fecha sem gravar e o foco volta ao "Afastar".
  await afastar.click();
  const modal = page.locator('mv-modal-do-afastamento');
  await expect(modal.getByRole('heading', { name: 'Afastar Rogério Campos' })).toBeVisible();
  await expect(modal.locator('.sub')).toHaveText(
    `O exame toxicológico venceu em ${data(-1)}. Volta para a escala quando o documento novo for anexado.`,
  );
  await expect(modal.locator('.faixa')).toContainText(
    'Rogério Campos está dirigindo agora na viagem 012 da linha 103, com chegada às 06:50.',
  );
  await expect(modal.locator('.mensagem')).toContainText('Para Rogério Campos:');
  await expect(modal.locator('.mensagem')).toContainText(
    'após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório.',
  );
  const principal = modal.locator('button.principal');
  if (com042) {
    await expect(modal.getByRole('heading', { name: 'Viagens de hoje · 1' })).toBeVisible();
    const viagem = modal.locator('.viagens li');
    await expect(viagem.locator('.quando')).toHaveText('Hoje 21:05');
    await expect(viagem.locator('.descricao')).toHaveText('Linha 103 · ida · turno C');
    await expect(viagem.locator('.pilula')).toHaveText('Adriano Gomes');
    await expect(modal.locator('.mensagem')).toContainText(
      'ocê não faz mais a viagem 042 (21:05), linha 103.',
    );
    await expect(modal).toContainText('Adriano Gomes recebe a viagem nova na mensagem da Escala.');
    await expect(principal).toHaveText('Afastar e trocar a viagem');
  } else {
    await expect(modal.locator('.nenhuma')).toHaveText('Nenhuma outra viagem hoje.');
    await expect(principal).toHaveText('Afastar após a chegada');
  }
  await expect(modal.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(afastar).toBeFocused();

  // CA-12: a 390 px, o modal ocupa a largura com 16 px de margem e os botões descem um embaixo do outro.
  await page.setViewportSize({ width: 390, height: 844 });
  await afastar.click();
  await expect(principal).toBeEnabled();
  // A largura é a da janela menos 32 px (a barra de rolagem do Chrome pode tirar alguns pixels).
  const caixa = (await modal.locator('.modal').boundingBox())!;
  expect(caixa.width).toBeGreaterThan(390 - 32 - 20);
  expect(caixa.width).toBeLessThanOrEqual(390 - 32);
  expect(caixa.x).toBeGreaterThanOrEqual(0);
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
  const cancelar = (await modal.getByRole('button', { name: 'Cancelar' }).boundingBox())!;
  const doPrincipal = (await principal.boundingBox())!;
  expect(cancelar.y).toBeGreaterThan(doPrincipal.y);
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);
  await page.setViewportSize({ width: 1920, height: 1080 });

  // CA-3: confirmar.
  await afastar.click();
  await expect(principal).toBeEnabled();
  await principal.click();
  await expect(modal).toHaveCount(0);
  const aviso = page.getByRole('status').filter({ hasText: 'sai da escala' });
  await expect(aviso).toContainText(
    com042
      ? 'Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala.'
      : 'Rogério Campos sai da escala às 06:50, e a mensagem está pronta para enviar na Escala.',
  );
  await expect(linha.locator('.selo-afastado')).toHaveText('Afastado após a chegada');
  await expect(linha.locator('.contexto-de-hoje')).toContainText('Sai da escala às 06:50');
  if (com042) {
    await expect(linha.locator('.contexto-de-hoje')).toHaveText(
      'Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes',
    );
  }
  await expect(linha.getByRole('button', { name: 'Afastar Rogério Campos' })).toHaveCount(0);

  // CA-4: "Desfazer" volta tudo, e a linha volta ao contexto do CA-1 com "Afastar".
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Desfeito.' })).toBeVisible();
  await expect(linha.locator('.selo-afastado')).toHaveCount(0);
  await expect(linha.locator('.contexto-de-hoje')).toHaveText(
    'Dirigindo agora na linha 103, chega às 06:50' + (com042 ? ' · escalado de novo às 21:05' : ''),
  );
  await expect(afastar).toBeVisible();

  // A Escala sem nenhuma alteração ainda não enviada.
  await page.goto('/escala');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem dirige o quê hoje');
  await expect(page.locator('.nao-enviadas')).toHaveCount(0);
  await expect(
    page.locator('.alerta-da-escala', { hasText: 'Rogério Campos não pode dirigir' }),
  ).toBeVisible();
});

test('044 CA-1 e CA-10: o administrativo vê o contexto sem "Afastar"; a admin tem "Afastar" no lugar de "Anexar"', async ({
  page,
}) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/alertas');
  const linha = page.locator('.alerta', { hasText: EXAME });
  await expect(linha.locator('.contexto-de-hoje')).toContainText(
    'Dirigindo agora na linha 103, chega às 06:50',
  );
  await expect(page.locator('button.afastar')).toHaveCount(0);

  await page.context().clearCookies();
  await entrar(page, 'marcela.bastos@exemplo.com.br');
  await page.goto('/alertas');
  const daAdmin = page.locator('.alerta', { hasText: EXAME });
  await expect(daAdmin.getByRole('button', { name: 'Afastar Rogério Campos' })).toBeVisible();
  await expect(daAdmin.locator('button.anexar')).toHaveCount(0);
  await expect(page.locator('button.anexar').first()).toBeVisible();
});
