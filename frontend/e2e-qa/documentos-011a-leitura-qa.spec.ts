import { expect, test } from '@playwright/test';

import { api, criarUsuario, entrar, IML } from './apoio';
import {
  PRINTS,
  abrirFicha,
  abrirListaDeOnibus,
  br,
  cores,
  diasAte,
  idDoOnibus,
  idDoTipo,
  documentoAtual,
  linhaDoDocumento,
  registrarPelaApi,
  situacaoEsperada,
  daquiAnos,
} from './apoio-documentos';

/**
 * QA da demanda 011a, só leitura: aba Documentos, "Parado (documento)" na ficha e na lista,
 * permissões e estados, no seed local novo. O backend usa o relógio real: os dias são calculados
 * a partir de hoje (o critério fala em 06/10/2026, o relógio da demo).
 */

const VERMELHO = { fundo: 'rgb(253, 236, 234)', texto: 'rgb(179, 38, 26)' };
const LARANJA = { fundo: 'rgb(255, 240, 227)', texto: 'rgb(163, 71, 10)' };
const VERDE = { fundo: 'rgb(234, 246, 239)', texto: 'rgb(27, 107, 51)' };
const SELO_VERMELHO = 'rgb(226, 58, 43)';
const SELO_LARANJA = 'rgb(224, 112, 42)';

test('011a CA-5: conteúdo da aba do 1003, 1006, 1011 e 1009, na ordem do catálogo, sem arquivo', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');

  await abrirFicha(page, '1003', 'documentos');
  const ordem = (await page.locator('mv-aba-documentos tbody td.documento').allTextContents()).map(
    (t) => t.trim(),
  );
  expect(ordem).toEqual([
    'CRLV',
    'Seguro APP/RC',
    'Licença de fretamento',
    'Aferição do cronotacógrafo',
  ]);
  const seguro = linhaDoDocumento(page, 'Seguro APP/RC');
  await expect(seguro.locator('td.validade')).toHaveText('15/10/2026');
  await expect(seguro.locator('.situacao')).toHaveText(`!${situacaoEsperada('2026-10-15')}`);
  if (diasAte('2026-10-15') <= 15 && diasAte('2026-10-15') >= 0) {
    expect(await cores(seguro.locator('.situacao'))).toEqual(LARANJA);
  }
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_LARANJA);
  await expect(page.locator('mv-aba-documentos tbody')).not.toContainText(/\.pdf|\.jpg/);
  expect(await page.locator('mv-aba-documentos .sem-arquivo').count()).toBe(4);

  await abrirFicha(page, '1006', 'documentos');
  const afericao = linhaDoDocumento(page, 'Aferição do cronotacógrafo');
  await expect(afericao.locator('td.validade')).toHaveText('28/10/2026');
  await expect(afericao.locator('.situacao')).toHaveText(`!${situacaoEsperada('2026-10-28')}`);
  await expect(afericao.locator('.situacao')).toHaveClass(/atencao/);
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_LARANJA);

  await abrirFicha(page, '1011', 'documentos');
  const licenca = linhaDoDocumento(page, 'Licença de fretamento');
  await expect(licenca.locator('td.validade')).toHaveText('30/09/2026');
  await expect(licenca.locator('.situacao')).toHaveText(`×${situacaoEsperada('2026-09-30')}`);
  expect(await cores(licenca.locator('.situacao'))).toEqual(VERMELHO);
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_VERMELHO);
  await expect(page.locator('mv-aba-documentos .nota')).toHaveText(
    'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o ônibus da escala.',
  );

  await abrirFicha(page, '1009', 'documentos');
  const validades = (
    await page.locator('mv-aba-documentos tbody td.validade').allTextContents()
  ).map((t) => t.trim());
  expect(validades).toEqual(['01/04/2027', '15/05/2027', '15/07/2027', '28/08/2028']);
  for (const chip of await page.locator('mv-aba-documentos tbody .situacao').all()) {
    await expect(chip).toHaveText('✓em dia');
    expect(await cores(chip)).toEqual(VERDE);
  }
  await expect(page.locator('.abas .selo')).toHaveCount(0);
});

test('011a CA-6: o endereço da aba abre direto numa aba nova; "Resumo" muda o endereço e mostra o histórico', async ({
  page,
  context,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const nova = await context.newPage();
  await nova.goto(`/cadastros/onibus/${idDoOnibus('1011')}?aba=documentos`);
  await expect(nova.locator('.aba.atual')).toContainText('Documentos');
  await expect(nova.locator('.aba.atual')).toHaveAttribute('aria-current', 'page');
  await expect(linhaDoDocumento(nova, 'Licença de fretamento')).toBeVisible();
  await nova.getByRole('button', { name: 'Resumo' }).click();
  await expect(nova).toHaveURL(new RegExp(`/cadastros/onibus/${idDoOnibus('1011')}$`));
  await expect(nova.locator('.historico')).toBeVisible();
  // Voltar do navegador volta para a aba Documentos.
  await nova.goBack();
  await expect(nova).toHaveURL(/aba=documentos/);
  await expect(nova.locator('.aba.atual')).toContainText('Documentos');
});

test('011a CA-9: chip e quadro do 1011 (parado) e do 1009 (em dia); nenhuma ficha mostra situação de escala', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirFicha(page, '1011');
  await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');
  expect(await cores(page.locator('.topo .situacao'))).toEqual(VERMELHO);
  await expect(page.locator('.quadro')).toHaveText(
    /Parado por documento vencido: licença de fretamento \(venceu em 30\/09\/2026\)\. Não pode entrar na escala\./,
  );
  await expect(page.locator('.quadro')).toHaveClass(/parado/);

  await abrirFicha(page, '1009');
  await expect(page.locator('.topo .situacao')).toHaveText('●Na frota');
  await expect(page.locator('.quadro')).toContainText(
    'Na frota, com os documentos obrigatórios em dia. Viagem e oficina vão aparecer aqui quando a escala e a manutenção estiverem no sistema.',
  );
  for (const p of ['1011', '1009', '1003']) {
    await abrirFicha(page, p);
    await expect(page.locator('main')).not.toContainText(/Pronto para rodar|Em viagem|Na oficina/);
  }
});

test('011a CA-11: contadores, chip e nota na lista; contador e filtro Situação; ordenação', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirListaDeOnibus(page);
  const contadores = page.locator('.contadores');
  await expect(contadores).toContainText('18 na frota');
  await expect(contadores).toContainText('1 parado por documento');
  await expect(contadores).toContainText('11 ônibus');
  await expect(contadores).toContainText('4 micros');
  await expect(contadores).toContainText('3 vans');
  const parados = page.locator('.contador.parados');
  expect((await cores(parados)).texto).toBe(VERMELHO.texto);

  // Todas as linhas, páginas inclusive
  const linha1011 = page.locator('tbody tr', { hasText: '1011' });
  await expect(linha1011).toContainText('■Parado (documento)');
  await expect(linha1011.locator('.nota.parado')).toHaveText(
    'licença de fretamento venceu em 30/09',
  );
  expect((await cores(linha1011.locator('.nota.parado'))).texto).toBe(VERMELHO.texto);

  await parados.click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('1011');
  await expect(parados).toHaveAttribute('aria-pressed', 'true');
  await expect(parados).toHaveClass(/ativo/);
  await expect(
    page.getByRole('button', { name: /Remover filtro Situação: Parado \(documento\)/ }),
  ).toBeVisible();
  await expect(page.locator('.ativos')).toContainText('Situação: Parado (documento)');

  // Clicar de novo tira o filtro
  await parados.click();
  await expect(parados).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.ativos')).toHaveCount(0);

  // Clicar em "na frota" também tira
  await parados.click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.locator('.contador.todos').click();
  await expect(parados).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('tbody tr')).not.toHaveCount(1);

  // Filtro Situação: opções e quantidades
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  const opcao = (rotulo: string) =>
    menu.locator('label.opcao').filter({ has: page.locator('.rotulo-opcao', { hasText: rotulo }) });
  await expect(opcao('Na frota').locator('.quantidade')).toHaveText('18');
  await expect(opcao('Parado (documento)').locator('.quantidade')).toHaveText('1');
  await expect(opcao('Desativados').locator('.quantidade')).toHaveText('0');
  await page.keyboard.press('Escape');

  // Ordenação por Situação, crescente: o 1011 primeiro
  const ordenar = page.locator('button.ordenar', { hasText: 'Situação' });
  await ordenar.click();
  const th = page.locator('th', { has: ordenar });
  if ((await th.getAttribute('aria-sort')) !== 'ascending') {
    await ordenar.click();
  }
  await expect(th).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.locator('tbody tr').first()).toContainText('1011');
});

test('011a CA-23 (tela): diretor, administrativo, tráfego e manutenção veem a aba sem "Informar" nem "Anexar renovado"', async ({
  page,
}) => {
  for (const email of [
    'diretor.lessa@exemplo.com.br',
    'patricia.moura@exemplo.com.br',
    'julio.ramos@exemplo.com.br',
    'edson.pires@exemplo.com.br',
  ]) {
    await page.context().clearCookies();
    await entrar(page, email);
    await abrirFicha(page, '1011', 'documentos');
    await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');
    await expect(linhaDoDocumento(page, 'Licença de fretamento')).toContainText('vencido há');
    await expect(page.getByRole('button', { name: 'Anexar renovado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Informar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Resumo' }).click();
    await expect(page.locator('.quadro')).toContainText('Parado por documento vencido');
  }
});

test('011a CA-23 (API): os quatro perfis recebem 403 ao informar e renovar; nada muda', async ({
  page,
}) => {
  const onibus = idDoOnibus('1011');
  const antes = documentoAtual('1011', 'Licença de fretamento');
  const [docId] = antes.split('|');
  for (const email of [
    'diretor.lessa@exemplo.com.br',
    'patricia.moura@exemplo.com.br',
    'julio.ramos@exemplo.com.br',
    'edson.pires@exemplo.com.br',
  ]) {
    await page.context().clearCookies();
    await entrar(page, email);
    const renovar = await registrarPelaApi(page, onibus, {
      tipoId: idDoTipo('Licença de fretamento'),
      documentoAtual: docId,
      validade: daquiAnos(1),
    });
    expect(renovar.status(), email).toBe(403);
    expect(renovar.headers()['content-type']).toContain('application/problem+json');
    const corpo = (await renovar.json()) as { title?: string; detail?: string };
    expect(`${corpo.title ?? ''} ${corpo.detail ?? ''}`).not.toMatch(/Forbidden|Access Denied/i);
    const informar = await registrarPelaApi(page, idDoOnibus('1009'), {
      tipoId: idDoTipo('CRLV'),
      validade: daquiAnos(1),
    });
    expect(informar.status(), email).toBe(403);
  }
  expect(documentoAtual('1011', 'Licença de fretamento')).toBe(antes);
});

test('011a CA-23 (cliente e motorista): 403 na lista de documentos e no arquivo; link direto mostra "sem permissão"', async ({
  page,
}) => {
  criarUsuario('Motorista QA Documentos', 'motorista.qa011a@exemplo.com.br', IML, 'motorista');
  const onibus = idDoOnibus('1011');
  const [docId] = documentoAtual('1011', 'Licença de fretamento').split('|');
  for (const email of ['renata.duarte@exemplo.com.br', 'motorista.qa011a@exemplo.com.br']) {
    await page.context().clearCookies();
    await entrar(page, email);
    const lista = await api(page, 'GET', `/api/onibus/${onibus}/documentos`);
    expect(lista.status(), email).toBe(403);
    expect(lista.headers()['content-type']).toContain('application/problem+json');
    const arquivo = await api(page, 'GET', `/api/onibus/${onibus}/documentos/${docId}/arquivo`);
    expect(arquivo.status(), email).toBe(403);
    await page.goto(`/cadastros/onibus/${onibus}?aba=documentos`);
    await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Licença de fretamento');
  }
});

test('011a CA-8 e RN-16: esqueleto, erro só da aba com "Tentar de novo" e o Resumo funcionando', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // Resposta lenta: linhas-esqueleto
  await page.route('**/api/onibus/*/documentos', async (r) => {
    await new Promise((ok) => setTimeout(ok, 2500));
    await r.continue();
  });
  await page.goto(`/cadastros/onibus/${idDoOnibus('1011')}?aba=documentos`);
  await expect(page.locator('mv-aba-documentos .esqueleto')).toBeVisible();
  await expect(page.locator('mv-aba-documentos .linha-esqueleto')).toHaveCount(4);
  await expect(linhaDoDocumento(page, 'Licença de fretamento')).toBeVisible();
  await page.unroute('**/api/onibus/*/documentos');

  // Só a consulta dos documentos falha (sem conexão)
  await page.route('**/api/onibus/*/documentos', (r) => r.abort('internetdisconnected'));
  await page.reload();
  await expect(page.locator('mv-aba-documentos [role="alert"]')).toContainText(
    'Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.',
  );
  await expect(page.locator('b[aria-current="page"]')).toHaveText('1011');
  // Sem a aba, o chip vem da ficha
  await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');
  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.historico')).toBeVisible();
  await expect(page.locator('.quadro')).toContainText('Parado por documento vencido');
  await page.getByRole('button', { name: /^Documentos/ }).click();
  await page.unroute('**/api/onibus/*/documentos');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(linhaDoDocumento(page, 'Licença de fretamento')).toBeVisible();

  // Erro 500 do servidor também mostra o erro
  await page.route('**/api/onibus/*/documentos', (r) =>
    r.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"title":"x"}' }),
  );
  await page.reload();
  await expect(page.locator('mv-aba-documentos [role="alert"]')).toContainText(
    'Não foi possível carregar os documentos.',
  );
  await page.unroute('**/api/onibus/*/documentos');

  // Empresa sem tipo ativo de veículo (simulada na resposta)
  await page.route('**/api/onibus/*/documentos', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        linhas: [],
        situacao: { indisponivel: false, vencidos: [], semData: [] },
      }),
    }),
  );
  await page.reload();
  await expect(page.locator('mv-aba-documentos')).toContainText(
    'Nenhum tipo de documento configurado para ônibus nesta empresa.',
  );
});

test('011a responsivo e pt-BR: aba e lista em 1440 px sem rolagem lateral; 390 px só registrado (versão de celular fora do escopo)', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  for (const largura of [1440, 390]) {
    await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
    await abrirFicha(page, '1011', 'documentos');
    await page.screenshot({ path: `${PRINTS}/qa011a-aba-1011-${largura}.png`, fullPage: true });
    const larguraDaPagina = await page.evaluate(() => document.documentElement.scrollWidth);
    if (largura === 1440) {
      expect(larguraDaPagina, `ficha ${largura}`).toBeLessThanOrEqual(largura + 1);
    }
    await abrirFicha(page, '1011');
    await page.screenshot({ path: `${PRINTS}/qa011a-resumo-1011-${largura}.png`, fullPage: true });
    await abrirListaDeOnibus(page);
    await page.screenshot({ path: `${PRINTS}/qa011a-lista-${largura}.png`, fullPage: true });
    const larguraDaLista = await page.evaluate(() => document.documentElement.scrollWidth);
    if (largura === 1440) {
      expect(larguraDaLista, `lista ${largura}`).toBeLessThanOrEqual(largura + 1);
    }
  }
  await expect(page.locator('body')).not.toContainText(
    /undefined|null|NaN|INDISPONIVEL|EM_DIA|SEM_DATA/,
  );
  expect(br('2026-09-30')).toBe('30/09/2026');
});
