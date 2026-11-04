import { Page, expect, test } from './fixtures';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/** dd/mm/aaaa em São Paulo, {dias} dias a partir de hoje: as validades do seed são relativas a hoje (D). */
function data(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d);
}

/**
 * Demandas 025 e 040, ponta a ponta com o seed. As situações vêm do que está gravado (viagens em
 * andamento e concluídas, OS, documento) e as datas do seed são relativas ao dia de hoje; a posição,
 * o percentual e as horas estimadas mudam com o relógio real, então o teste não confere esses números
 * (os testes de unidade e de API conferem às 06:40).
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/**
 * Quantos ônibus estão desenhados no mapa: as pílulas soltas mais os números das pílulas de local e das
 * bolhas (as pílulas que se encostam viram uma só, RN-6, e isso muda com a hora estimada).
 */
async function noMapa(page: Page): Promise<number> {
  const soltos = await page.locator('.mv-pilula-do-onibus').count();
  const juntos = await page
    .locator('.mv-pilula-do-local .numero')
    .evaluateAll((els) => els.reduce((soma, e) => soma + Number(e.textContent), 0));
  return soltos + juntos;
}

const prefixos = (page: Page) =>
  page.locator('.itens .item').evaluateAll((els) => els.map((e) => e.getAttribute('data-prefixo')));

test('025 CA-1 e 040 CA-1 a CA-3: do Início ao Mapa pelo menu, com a frota, os chips, a lista e a busca', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // 031: o mini mapa saiu do Início; "Agora na operação" mostra só o número, e o Mapa fica no menu.
  await expect(page.locator('.cartao[data-chave="viagens"]')).toHaveText(
    /Viagens\s*4\s*em andamento/,
  );
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Mapa' })
    .click();
  await expect(page).toHaveURL(/\/mapa$/);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Onde está cada ônibus');
  await expect(page.locator('.estimada')).toHaveText(
    /Posição estimada às \d{2}:\d{2} — sem rastreador/,
  );
  await expect(page.locator('.chips .chip')).toHaveText([
    '18 ônibus',
    '4 em viagem',
    '6 aguardando no destino',
    '5 na garagem',
    '2 na oficina',
    '1 parado por documento',
  ]);
  await expect(page.locator('.itens .grupo')).toHaveText([
    /Em viagem\s*4/,
    /Aguardando no destino\s*6/,
    /Na garagem\s*5/,
    /Na oficina\s*2/,
    /Parado por documento\s*1/,
  ]);
  expect(await prefixos(page)).toEqual([
    '1001',
    '1002',
    '1003',
    '1017',
    '1004',
    '1005',
    '1006',
    '1007',
    '1013',
    '1014',
    '1008',
    '1010',
    '1012',
    '1016',
    '1018',
    '1009',
    '1015',
    '1011',
  ]);
  const resumo = (p: string) => page.locator(`.item[data-prefixo="${p}"] .item-resumo`);
  await expect(resumo('1001')).toHaveText(/^Linha 101 · volta · chega \d{2}:\d{2}$/);
  await expect(resumo('1014')).toHaveText('Portaria — Laticínios Vertente · desde 04:50');
  await expect(resumo('1004')).toHaveText(/^Rodoviária de Itabirito · desde \d{2}:\d{2}$/);
  await expect(resumo('1009')).toHaveText(/^OS-0241 · desde \d{2}:\d{2}$/);
  await expect(resumo('1015')).toHaveText(/^OS-0238 · desde ontem, \d{2}:\d{2}$/);
  await expect(resumo('1011')).toHaveText('Licença de fretamento vencida');
  await expect(resumo('1012')).toHaveText('Sai 07:05 · linha 401');
  await expect(resumo('1016')).toHaveText('Sai 07:25 · linha 402');
  for (const p of ['1008', '1010', '1018']) {
    await expect(resumo(p)).toHaveText('Reserva livre');
  }
  await expect(page.locator('main')).not.toContainText(/ao vivo|dados de exemplo/i);
  // Nenhuma linha desenhada o tempo todo; os ônibus em viagem como pílulas com seta.
  await expect(page.locator('path.mv-traco-da-linha')).toHaveCount(0);
  await expect.poll(() => noMapa(page)).toBe(18);
  await expect(page.locator('.leaflet-control-attribution')).toContainText(
    '© OpenStreetMap contributors',
  );
  await expect(page.locator('.leaflet-control-zoom')).toBeVisible();

  // CA-3: o chip filtra a lista e o mapa.
  await page.locator('.chips .chip', { hasText: 'na oficina' }).click();
  await expect.poll(() => prefixos(page)).toEqual(['1009', '1015']);
  await expect(page.locator('.chips .chip.marcado')).toHaveText('2 na oficina');
  await expect.poll(() => noMapa(page)).toBe(2);
  await expect(page.locator('.mv-pilula-do-onibus.em-viagem')).toHaveCount(0);

  await page.locator('.chips .chip', { hasText: 'ônibus' }).first().click();
  const busca = page.getByPlaceholder('Prefixo, placa, linha ou motorista');
  await busca.fill('thiago');
  await expect(page.locator('.itens .item')).toHaveCount(1);
  expect(await prefixos(page)).toEqual(['1012']);
  await busca.fill('HDP');
  await expect(page.locator('.itens .item')).toHaveCount(1);
  expect(await prefixos(page)).toEqual(['1009']);
  await busca.fill('zzz');
  await expect(page.locator('.itens .vazio')).toContainText('Nenhum ônibus com esse filtro.');
  await page.getByRole('button', { name: 'Limpar busca e filtro' }).click();
  await expect(busca).toHaveValue('');
  await expect(page.locator('.itens .item')).toHaveCount(18);
});

test('040 CA-4 a CA-6: pílulas por local, o painel do 1001 com o trajeto, os painéis parados e o do local', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/mapa');
  await expect(page.locator('.itens .item')).toHaveCount(18);
  // CA-4: os parados viram pílulas por local; aproximando, a Ferrovale fica com 3 e a garagem com 8.
  await expect(page.locator('.mv-pilula-do-local').first()).toBeVisible();
  const ferrovale = page.locator('.mv-pilula-do-local', { hasText: 'Ferrovale' });
  for (let i = 0; i < 4 && !(await ferrovale.isVisible()); i++) {
    await page.getByRole('button', { name: 'Aproximar' }).click();
    await page.waitForTimeout(600);
  }
  await expect(ferrovale.locator('.numero')).toHaveText('3');
  await expect(ferrovale.locator('.nome')).toHaveText('Portaria — Metalúrgica Ferrovale');
  // A garagem tem 8 parados (5 na garagem, 2 na oficina e 1 por documento). Um ônibus em viagem perto dela
  // pode encostar e virar uma bolha só, sem nome (RN-6, muda com a hora estimada): aí a bolha tem 8 ou mais.
  const garagem = page.locator('.mv-pilula-do-local', { hasText: 'Garagem Homologação' });
  if (await garagem.isVisible()) {
    await expect(garagem.locator('.numero')).toHaveText('8');
  } else {
    const bolhas = await page.locator('.mv-pilula-do-local.bolha .numero').allTextContents();
    expect(Math.max(...bolhas.map(Number))).toBeGreaterThanOrEqual(8);
  }

  // CA-6: a pílula da Ferrovale abre o painel do local.
  await ferrovale.click();
  const local = page.locator('mv-painel-do-local');
  await expect(local.locator('.sobretitulo')).toHaveText('Local');
  await expect(local.getByRole('heading', { level: 2 })).toHaveText(
    'Portaria — Metalúrgica Ferrovale',
  );
  await expect(local.locator('.ficha')).toHaveText('Metalúrgica Ferrovale');
  await expect(local.locator('.secao-titulo')).toHaveText('3 ônibus aqui agora');
  await expect(local.locator('.onibus-nome')).toContainText(['1005', '1006', '1007']);
  await local.locator('.onibus-do-local', { hasText: '1007' }).click();
  const painel = page.locator('mv-painel-do-onibus');
  await expect(painel.locator('.cartao-agora .texto')).toHaveText(
    /Cobriu a linha 302 no lugar do 1009 — chegou com 41 min de atraso\./,
  );
  await expect(painel.locator('.operador')).toContainText('Vinícius Lima');
  await expect(painel.locator('.operador .papel')).toContainText('Motorista · aguardando');

  // CA-5: o painel do 1001, com o trajeto no mapa; Esc fecha.
  await page.locator('.item[data-prefixo="1001"]').click();
  await expect(page).toHaveURL(/\/mapa\?onibus=1001$/);
  await expect(painel.locator('.sobretitulo')).toHaveText(/^ônibus · linha 101$/i);
  await expect(painel.getByRole('heading', { level: 2 })).toContainText('1001');
  await expect(painel.locator('.ficha')).toHaveText(
    'Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar',
  );
  await expect(painel.locator('.selo')).toHaveText('Em viagem');
  await expect(painel.locator('.rota')).toHaveText('Mina Pedra Alta → Contagem (Eldorado)');
  await expect(painel.locator('.cartao-agora .sub')).toHaveText(
    'Mineração Pedra Alta · volta do turno C',
  );
  await expect(painel.locator('.previsao')).toHaveText(
    /Previsão de chegada \d{2}:\d{2} em \d+ min/,
  );
  await expect(painel.locator('.barra-legenda')).toHaveText(/Saiu 06:08 \d+% do trajeto/);
  await expect(painel.getByRole('link', { name: 'Viagem 010' })).toBeVisible();
  await expect(painel.locator('.quadro').nth(1)).toHaveText(/^Faltam (~\d+ km|—)$/);
  await expect(painel.locator('.quadro').nth(2)).toHaveText('Posição estimada');
  await expect(painel.locator('.operador .nome')).toHaveText('Fernando Martins');
  await expect(painel.locator('.operador .papel')).toHaveText('Motorista · (31) 90000-1003');
  await expect(painel.getByRole('link', { name: 'Ligar' })).toHaveAttribute(
    'href',
    'tel:+5531900001003',
  );
  await expect(painel.getByRole('link', { name: 'Mandar no WhatsApp' })).toHaveAttribute(
    'href',
    'https://wa.me/5531900001003',
  );
  await expect(painel.locator('.secao-titulo').nth(1)).toHaveText(/Itinerário/);
  await expect(painel.locator('.viagem .hora')).toHaveText(['12:35', '14:05', '20:35', '22:05']);
  await expect(painel.getByRole('link', { name: 'Abrir ficha do ônibus' })).toBeVisible();
  await expect(painel.getByRole('link', { name: 'Ver na escala' })).toHaveAttribute(
    'href',
    '/escala',
  );
  // O trajeto do 1001: a parte feita e a que falta (quanto de cada uma depende da hora).
  const trajeto = page.locator('path.mv-trajeto-feito, path.mv-trajeto-falta');
  await expect.poll(() => trajeto.count()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(painel).toHaveCount(0);
  await expect(trajeto).toHaveCount(0);
  await expect(page).toHaveURL(/\/mapa$/);

  // CA-6: oficina, documento, reserva e próxima saída.
  await page.locator('.item[data-prefixo="1009"]').click();
  await expect(painel.locator('.selo')).toHaveText('Na oficina');
  await expect(painel.locator('.rota')).toHaveText(/Na oficina desde \d{2}:\d{2}/);
  await expect(painel.getByRole('link', { name: 'OS-0241' })).toBeVisible();
  await expect(painel.locator('.aviso-da-escala')).toHaveText(
    'Estas viagens ainda estão com o 1009. Escolha um reserva na Escala.',
  );
  await expect(painel.locator('.viagem .hora')).toHaveText(['14:10', '15:05', '23:53']);

  await page.locator('.item[data-prefixo="1011"]').click();
  await expect(painel.locator('.rota')).toHaveText('Parado na garagem');
  await expect(painel.locator('.cartao-agora .texto')).toHaveText(
    `Licença de fretamento vencida desde ${data(-6)}. Não pode entrar na escala até renovar.`,
  );
  await expect(painel).not.toContainText('Próximas viagens de hoje');

  await page.locator('.item[data-prefixo="1010"]').click();
  await expect(painel.locator('.rota')).toHaveText('Garagem Homologação');
  await expect(painel.locator('.cartao-agora .texto')).toHaveText(
    'Pronto para rodar, sem viagem marcada.',
  );
  await expect(painel.locator('.texto-livre')).toHaveText(
    'Nenhuma viagem marcada hoje. Pode cobrir qualquer linha que precise de um reserva.',
  );

  await page.locator('.item[data-prefixo="1012"]').click();
  await expect(painel.locator('.previsao')).toContainText('Próxima saída 07:05');
  await expect(painel.locator('.secao-titulo').first()).toHaveText('Motorista da próxima saída');
  await expect(painel.locator('.operador .nome')).toHaveText('Thiago Santos');
});

test('040 CA-7: trajetos em andamento, ver toda a frota, ?onibus= e Ver no mapa da linha 101', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/mapa?onibus=1009');
  const painel = page.locator('mv-painel-do-onibus');
  await expect(painel.getByRole('heading', { level: 2 })).toContainText('1009');
  await expect(page.locator('.item[data-prefixo="1009"]')).toHaveClass(/marcado/);
  await page.getByRole('button', { name: 'Fechar o painel' }).click();
  await expect(painel).toHaveCount(0);

  await page.getByRole('button', { name: 'Ver toda a frota' }).click();
  await expect.poll(() => noMapa(page)).toBe(18);
  const trajetos = page.getByRole('button', { name: 'Trajetos em andamento' });
  await trajetos.click();
  await expect(trajetos).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('path.mv-trajeto-em-andamento')).toHaveCount(4);
  await trajetos.click();
  await expect(page.locator('path.mv-trajeto-em-andamento')).toHaveCount(0);

  await page.goto('/linhas');
  await page.getByRole('row', { name: 'Abrir a linha 101' }).click();
  await page.getByRole('link', { name: 'Ver no mapa' }).click();
  await expect(page).toHaveURL(/\/mapa\?linha=101$/);
  await expect(page.locator('path.mv-traco-da-linha')).toHaveCount(1);
  await expect(page.locator('path.mv-ponto-da-linha')).toHaveCount(5);
  const chip = page.getByRole('button', { name: 'Tirar a linha 101 do mapa' });
  await expect(chip).toContainText('Linha: 101');
  await chip.click();
  await expect(page).toHaveURL(/\/mapa$/);
  await expect(page.locator('path.mv-traco-da-linha')).toHaveCount(0);
});

test('040 CA-8: tráfego e administrativo veem os telefones; manutenção e cliente recebem 403', async ({
  page,
}) => {
  // Quatro entradas seguidas: cada uma pode levar até ENTRADA numa máquina ocupada.
  test.setTimeout(5 * ENTRADA);
  for (const email of ['julio.ramos@exemplo.com.br', 'patricia.moura@exemplo.com.br']) {
    await entrar(page, email);
    await page.goto('/mapa?onibus=1001');
    await expect(page.locator('mv-painel-do-onibus .operador .papel')).toHaveText(
      'Motorista · (31) 90000-1003',
    );
    await page.context().clearCookies();
  }

  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).not.toContainText('Mapa');
  await expect(page.locator('.cartao[data-chave="viagens"]')).toHaveText(
    /Viagens\s*4\s*em andamento/,
  );
  await expect(page.locator('.quadros a')).toHaveCount(0);
  expect((await page.request.get('/api/mapa')).status()).toBe(403);
  await page.goto('/mapa');
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
  await page.context().clearCookies();

  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('renata.duarte@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible({
    timeout: ENTRADA,
  });
  expect((await page.request.get('/api/mapa')).status()).toBe(403);
});
