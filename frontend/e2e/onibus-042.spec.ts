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

/** O id do ônibus pelo prefixo, pela API da lista (a sessão é a da página). */
async function idDoOnibus(page: Page, prefixo: string): Promise<string> {
  const r = await page.request.get('/api/onibus');
  expect(r.status()).toBe(200);
  const frota = (await r.json()) as { id: string; prefixo: string }[];
  return frota.find((o) => o.prefixo === prefixo)!.id;
}

/** O id da OS pelo número, pela manutenção do ônibus. */
async function idDaOs(page: Page, onibus: string, numero: string): Promise<string> {
  const r = await page.request.get(`/api/manutencao/onibus/${onibus}`);
  expect(r.status()).toBe(200);
  const { os } = (await r.json()) as { os: { id: string; numero: string }[] };
  return os.find((o) => o.numero === numero)!.id;
}

const aba = (page: Page) => page.locator('mv-aba-problemas-e-consertos');

test.beforeAll(() => {
  if (!SENHA) {
    throw new Error('Defina MOVIA_SEED_SENHA com a senha do seed local.');
  }
});

// O seed é compartilhado pelos testes: aqui só se lê e navega, sem gravar nada.

test('042 CA-4 e CA-6: os endereços antigos levam aos novos, com os parâmetros e sem voltar para o antigo', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const i1011 = await idDoOnibus(page, '1011');
  const i1009 = await idDoOnibus(page, '1009');
  const os0241 = await idDaOs(page, i1009, 'OS-0241');

  await page.goto('/cadastros/onibus?situacao=parado');
  await expect(page).toHaveURL(/\/onibus\?situacao=parado$/);
  await expect(page.locator('.subtitulo')).toHaveText('Ônibus');

  await page.goto(`/cadastros/onibus/${i1011}?aba=documentos`);
  await expect(page).toHaveURL(new RegExp(`/onibus/${i1011}\\?aba=documentos$`));
  await expect(page.locator('mv-aba-documentos')).toBeVisible();

  await page.goto(`/cadastros/onibus/${i1009}/os/${os0241}?aba=manutencao`);
  await expect(page).toHaveURL(new RegExp(`/onibus/${i1009}/os/${os0241}\\?aba=problemas$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'OS-0241' })).toBeVisible();
  await expect(aba(page)).toBeVisible();

  // O "Voltar" do navegador não passa pelo endereço antigo.
  await page.goto('/inicio');
  await page.goto('/cadastros/usuarios');
  await expect(page).toHaveURL(/\/usuarios$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/inicio$/);

  // Endereço antigo de um ônibus que não existe: o "não encontrado" de hoje.
  await page.goto('/cadastros/onibus/00000000-0000-0000-0000-000000000000');
  await expect(page).toHaveURL(/\/onibus\/00000000-0000-0000-0000-000000000000$/);
  await expect(page.getByText('Ônibus não encontrado.')).toBeVisible();

  // CA-6: a migalha "Ônibus › 1009", que leva à lista.
  await page.goto(`/onibus/${i1009}`);
  await expect(page.locator('.caminho')).toHaveText(/^\s*Ônibus\s*›\s*1009\s*$/);
  await page.locator('.caminho').getByRole('button', { name: 'Ônibus' }).click();
  await expect(page).toHaveURL(/\/onibus$/);
  await expect(page.locator('body')).not.toContainText('Cadastros');
});

test('042 CA-1, CA-3 e CA-5: menu sem "Cadastros", item marcado e nenhum link para /cadastros', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await expect(page.locator('aside nav .item .rotulo')).toHaveText([
    'Início',
    'Operação',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    'Motoristas',
    'Ponto',
    'Clientes e linhas',
    'Financeiro',
    'Relatórios',
  ]);
  await expect(page.locator('a[href^="/cadastros"]')).toHaveCount(0);

  const i1009 = await idDoOnibus(page, '1009');
  await page.goto(`/onibus/${i1009}?aba=problemas`);
  await expect(page.locator('aside a.item[aria-current=page] .rotulo')).toHaveText('Ônibus');
  await expect(page.locator('a[href^="/cadastros"]')).toHaveCount(0);

  await page.goto('/linhas');
  await page.locator('tbody tr').first().click();
  await expect(page).toHaveURL(/\/linhas\/[0-9a-f-]{36}$/);
  await expect(page.locator('aside a.item[aria-current=page] .rotulo')).toHaveText('Clientes e linhas');

  await page.goto('/alertas');
  await expect(page.locator('.alerta').first()).toBeVisible();
  await expect(page.locator('a[href^="/cadastros"]')).toHaveCount(0);
});

test('042 CA-7 e CA-8: o Edson no 1009 vê a quebra com o conserto, as preventivas e abre a OS sobre a ficha', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  const i1009 = await idDoOnibus(page, '1009');
  await page.goto(`/onibus/${i1009}?aba=manutencao`);
  await expect(page).toHaveURL(/\?aba=problemas$/);
  await expect(page.locator('.abas .aba')).toHaveText([
    'Resumo',
    /^\s*Documentos/,
    /^\s*Problemas e consertos/,
    'Custos',
  ]);
  await expect(page.locator('.acoes').getByRole('button', { name: 'Abrir conserto' })).toBeVisible();

  await expect(aba(page).locator('.titulo-da-aba .resumo')).toHaveText('1 conserto aberto');
  const quebra = aba(page).locator('.agora .item');
  await expect(quebra).toHaveCount(1);
  await expect(quebra.locator('.titulo')).toHaveText('Quebra');
  await expect(quebra.locator('.meta')).toHaveText(/^\d{2}\/\d{2} · 05:28 · OC-0405 · gravidade alta$/);
  await expect(quebra.locator('.pilula')).toHaveText('Em tratamento');
  await expect(quebra.locator('.texto-do-conserto')).toHaveText(
    /^Conserto: OS-0241, em diagnóstico com Edson Pires · previsão \d{2}\/\d{2}, 12:00$/,
  );
  await expect(aba(page).locator('.linha-do-plano')).toHaveCount(5);
  await expect(aba(page).locator('.linha-do-plano .acao-do-plano')).toHaveText(['—', '—', '—', '—', '—']);
  await expect(aba(page).locator('.historico .vazio')).toHaveText('Nada nos últimos 90 dias.');

  await quebra.getByRole('button', { name: 'Ver OS-0241' }).click();
  await expect(page).toHaveURL(/\/os\/[^/?]+\?aba=problemas$/);
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'OS-0241' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await expect(page).toHaveURL(new RegExp(`/onibus/${i1009}\\?aba=problemas$`));

  await quebra.getByRole('link', { name: 'Ver ocorrência' }).click();
  await expect(page).toHaveURL(/\/ocorrencias\/[0-9a-f-]{36}$/);
});

test('042 CA-9, CA-11 e CA-13: o histórico do 1006 com o custo, os Custos do 1009 e o cliente sem acesso', async ({
  page,
}) => {
  // Três entradas seguidas: cada uma pode levar até ENTRADA numa máquina ocupada.
  test.setTimeout(4 * ENTRADA);
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const i1006 = await idDoOnibus(page, '1006');
  await page.goto(`/onibus/${i1006}?aba=problemas`);
  // Nenhum conserto aberto. "Agora" pode ter o aviso de documento que a conferência de prazos (017b) abre
  // para a aferição do 1006, conforme a hora em que ela rodou.
  await expect(aba(page).locator('.titulo-da-aba .resumo')).toHaveText('Nada em aberto');
  await expect(aba(page).locator('.agora .item.de-os')).toHaveCount(0);
  await expect(
    aba(page).locator('.agora .texto-do-conserto').filter({ hasNotText: 'nenhum aberto' }),
  ).toHaveCount(0);
  await expect(aba(page).locator('.historico .titulo-da-secao .resumo')).toHaveText('1 conserto · R$ 800,00');
  const avaria = aba(page).locator('.historico .item', { hasText: 'OC-0402' });
  await expect(avaria.locator('.meta')).toHaveText(/^\d{2}\/\d{2} · OC-0402 → OS-0235$/);
  await expect(avaria.locator('.conserto-do-historico')).toHaveText(
    /^Conserto: Troca do retrovisor direito · concluído em \d{2}\/\d{2} · R\$ 800,00$/,
  );
  await expect(avaria.locator('.pilula')).toHaveText('Resolvido');

  const i1009 = await idDoOnibus(page, '1009');
  await page.goto(`/onibus/${i1009}?aba=custos`);
  const custos = page.locator('mv-aba-custos-do-onibus');
  await expect(custos.locator('h2')).toHaveText(/^Custos de [a-zç]+\/\d{4}$/);
  await expect(custos.locator('.subtitulo')).toHaveText('Só oficina · fora o conserto aberto (OS-0241)');
  await expect(custos.locator('.quadro .rotulo')).toHaveText(['Oficina no mês', 'Oficina no ano']);
  await expect(custos.locator('.nota')).toHaveText(
    'Diesel e custo por km entram quando o sistema registrar o abastecimento.',
  );

  // O tráfego vê a aba inteira, sem "Abrir conserto" (CA-11).
  await page.context().clearCookies();
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto(`/onibus/${i1009}?aba=problemas`);
  await expect(aba(page).locator('.linha-do-plano')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Abrir conserto' })).toHaveCount(0);

  // O cliente: "Acesso não autorizado" na tela e 403 nas rotas da ficha.
  await page.context().clearCookies();
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('renata.duarte@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible({ timeout: ENTRADA });
  await page.goto(`/onibus/${i1009}`);
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
  expect((await page.request.get(`/api/onibus/${i1009}/problemas`)).status()).toBe(403);
});
