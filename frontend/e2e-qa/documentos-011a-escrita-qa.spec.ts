import { Page, expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

import { EVS, IML, api, criarUsuario, entrar, sql } from './apoio';
import {
  HOJE_ISO,
  PRINTS,
  JPG,
  abrirFicha,
  abrirListaDeOnibus,
  br,
  cores,
  daquiA,
  daquiAnos,
  documentoAtual,
  entradasDoOnibus,
  idDoOnibus,
  idDoTipo,
  leiturasDoDocumento,
  linhaDoDocumento,
  pdf,
  registrarPelaApi,
} from './apoio-documentos';

/**
 * QA da demanda 011a, com escrita: informar, renovar, abrir arquivo, storage, permissões e
 * isolamento, no seed local novo e na ordem do arquivo (cada teste parte do estado do anterior).
 * Precisa do MinIO do worktree (QA_CONTAINER_MINIO, padrão movia-motoristas-minio-1, API em
 * QA_MINIO_URL, padrão http://localhost:9004): um teste para e religa o MinIO.
 */

const MINIO = process.env['QA_CONTAINER_MINIO'] ?? 'movia-motoristas-minio-1';
const MINIO_URL = process.env['QA_MINIO_URL'] ?? 'http://localhost:9004';
const ADMIN = 'marcela.bastos@exemplo.com.br';
const RN24 =
  'Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';
const SALVAR_AGORA = 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

/** Registra o que a sondagem achou (no relatório do teste e na saída). */
function sondar(descricao: string): void {
  console.log(`SONDAGEM ${test.info().title}: ${descricao}`);
  test.info().annotations.push({ type: 'sondagem', description: descricao });
}

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim();
}

async function minioNoAr(): Promise<void> {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${MINIO_URL}/minio/health/ready`);
      if (r.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  throw new Error('MinIO não voltou');
}

async function abrirModal(page: Page, tipo: string, botao: 'Anexar renovado' | 'Informar') {
  await linhaDoDocumento(page, tipo).getByRole('button', { name: botao }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  return modal;
}

test('011a CA-11 (busca) e CA-12: contador depois da busca; 1011 desativado sai dos parados, sem renovar', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirListaDeOnibus(page);
  const busca = page.getByLabel('Buscar por prefixo, placa ou modelo');
  await busca.fill('1003');
  await expect(page.locator('.contador.parados')).toHaveText('0 parados por documento');
  await busca.fill('PFG9J23');
  await expect(page.locator('.contador.parados')).toHaveText('1 parado por documento');
  await busca.fill('');

  const onibus = idDoOnibus('1011');
  const desativar = await api(page, 'POST', `/api/onibus/${onibus}/desativar`, {
    motivo: 'sucata',
  });
  expect(desativar.status()).toBe(200);

  await abrirListaDeOnibus(page);
  await expect(page.locator('.contadores')).toContainText('17 na frota');
  const parados = page.locator('.contador.parados');
  await expect(parados).toHaveText('0 parados por documento');
  expect(await cores(parados)).toEqual({
    fundo: 'rgb(240, 241, 243)',
    texto: 'rgb(107, 105, 102)',
  });
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  await menu.locator('label.opcao', { hasText: 'Desativados' }).click();
  await menu.getByRole('button', { name: 'Pronto' }).click();
  const linha = page.locator('tbody tr', { hasText: '1011' });
  await expect(linha).toContainText('–Desativado');
  await expect(linha).not.toContainText('Parado');

  await abrirFicha(page, '1011');
  await expect(page.locator('.topo .situacao')).toHaveText('–Desativado');
  await expect(page.locator('.quadro')).toContainText(
    /Desativado em \d{2}\/\d{2}\/\d{4} — Sucata\. Saiu da escala; a ficha e o histórico continuam aqui\./i,
  );
  await page.getByRole('button', { name: /^Documentos/ }).click();
  await expect(linhaDoDocumento(page, 'Licença de fretamento')).toContainText('vencido há');
  await expect(page.getByRole('button', { name: 'Anexar renovado' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Informar' })).toHaveCount(0);

  const [docId] = documentoAtual('1011', 'Licença de fretamento').split('|');
  const renovar = await registrarPelaApi(page, onibus, {
    tipoId: idDoTipo('Licença de fretamento'),
    documentoAtual: docId,
    validade: '2027-09-30',
  });
  expect(renovar.status()).toBe(409);
  expect(((await renovar.json()) as { title: string }).title).toBe(
    'Ônibus desativado não pode ser editado. Reative antes.',
  );
  expect(documentoAtual('1011', 'Licença de fretamento').split('|')[1]).toBe('2026-09-30');

  expect((await api(page, 'POST', `/api/onibus/${onibus}/reativar`)).status()).toBe(204);
});

test('011a CA-16: validade no modal do CRLV do 1009 e as mesmas mensagens na API (422), sem mudar nada', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1009', 'documentos');
  const modal = await abrirModal(page, 'CRLV', 'Anexar renovado');
  await expect(modal.getByRole('heading', { name: 'Anexar documento renovado' })).toBeVisible();
  await expect(modal).toContainText('CRLV do 1009 · validade atual 01/04/2027.');
  const campo = modal.getByRole('textbox', { name: 'Nova validade' });
  const salvar = modal.getByRole('button', { name: 'Salvar e atualizar validade' });
  await expect(salvar).toBeDisabled();
  const maxima = daquiAnos(10);
  const casos: [string, string][] = [
    [br(HOJE_ISO), `A nova validade precisa ser depois de hoje (${br(HOJE_ISO)}).`],
    ['01/03/2027', 'A nova validade precisa ser depois da validade atual (01/04/2027).'],
    [
      br(daquiA(Math.round((Date.parse(maxima) - Date.parse(HOJE_ISO)) / 86_400_000) + 1)),
      `A validade pode ser no máximo ${br(maxima)}.`,
    ],
    ['31/02/2027', 'Informe uma data válida (dd/mm/aaaa)'],
    ['3/2/2027', 'Informe uma data válida (dd/mm/aaaa)'],
  ];
  for (const [valor, mensagem] of casos) {
    await campo.fill(valor);
    await campo.blur();
    await expect(modal.locator('.erro')).toHaveText(mensagem);
    await expect(salvar).toBeDisabled();
  }
  // Esc fecha como "Cancelar"
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  const antes = documentoAtual('1009', 'CRLV');
  const entradas = entradasDoOnibus('1009');
  const [docId] = antes.split('|');
  const apiCasos: [string, string][] = [
    [HOJE_ISO, `A nova validade precisa ser depois de hoje (${br(HOJE_ISO)}).`],
    ['2027-03-01', 'A nova validade precisa ser depois da validade atual (01/04/2027).'],
    [
      daquiA(Math.round((Date.parse(maxima) - Date.parse(HOJE_ISO)) / 86_400_000) + 1),
      `A validade pode ser no máximo ${br(maxima)}.`,
    ],
    ['2027-02-31', 'Informe uma data válida (dd/mm/aaaa)'],
    ['31/02/2027', 'Informe uma data válida (dd/mm/aaaa)'],
  ];
  for (const [valor, mensagem] of apiCasos) {
    const r = await registrarPelaApi(page, idDoOnibus('1009'), {
      tipoId: idDoTipo('CRLV'),
      documentoAtual: docId,
      validade: valor,
    });
    expect(r.status(), valor).toBe(422);
    expect(r.headers()['content-type']).toContain('application/problem+json');
    expect(((await r.json()) as { erros: { validade: string } }).erros.validade).toBe(mensagem);
  }
  expect(documentoAtual('1009', 'CRLV')).toBe(antes);
  expect(entradasDoOnibus('1009')).toBe(entradas);
});

test('011a CA-17: arquivo no modal do seguro do 1009 e na API; nada fica ligado a documento', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1009', 'documentos');
  const antes = documentoAtual('1009', 'Seguro APP/RC');
  const modal = await abrirModal(page, 'Seguro APP/RC', 'Anexar renovado');
  const arquivo = modal.locator('input[type="file"]');
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill(br(daquiAnos(1)));
  await arquivo.setInputFiles({
    name: 'planilha.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]),
  });
  await expect(modal.locator('.erro .texto')).toHaveText('Envie um PDF ou uma foto (JPG ou PNG).');
  await expect(modal.getByRole('button', { name: 'Salvar e atualizar validade' })).toBeDisabled();
  await arquivo.setInputFiles({
    name: 'grande.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(11 * 1024 * 1024),
  });
  await expect(modal.locator('.erro .texto')).toHaveText(
    'O arquivo passa de 10 MB. Envie um arquivo menor.',
  );
  await expect(modal.getByRole('button', { name: 'Salvar e atualizar validade' })).toBeDisabled();
  // "escolha um arquivo" é botão acessível pelo teclado
  const escolher = modal.getByRole('button', { name: 'escolha um arquivo' });
  await expect(escolher).toBeVisible();
  await escolher.focus();
  const [seletor] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.keyboard.press('Enter'),
  ]);
  expect(seletor.isMultiple()).toBe(false);
  await page.keyboard.press('Escape');

  const [docId] = antes.split('|');
  const campos = {
    tipoId: idDoTipo('Seguro APP/RC'),
    documentoAtual: docId,
    validade: daquiAnos(1),
  };
  const falso = await registrarPelaApi(page, idDoOnibus('1009'), campos, {
    name: 'falso.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('isto é só um texto com extensão de PDF'),
  });
  expect(falso.status()).toBe(422);
  const corpoFalso = (await falso.json()) as { erros: { arquivo: string } };
  expect(corpoFalso.erros.arquivo).toBe('Envie um PDF ou uma foto (JPG ou PNG).');
  expect(JSON.stringify(corpoFalso)).not.toContain('isto é só');
  const onze = await registrarPelaApi(page, idDoOnibus('1009'), campos, {
    name: 'grande.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(11 * 1024 * 1024),
  });
  expect(onze.status()).toBe(422);
  expect(((await onze.json()) as { erros: { arquivo: string } }).erros.arquivo).toBe(
    'O arquivo passa de 10 MB. Envie um arquivo menor.',
  );
  // Acima do limite do servidor (12 MB): a mesma mensagem, em pt-BR
  const vinte = await registrarPelaApi(page, idDoOnibus('1009'), campos, {
    name: 'enorme.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(20 * 1024 * 1024),
  });
  expect(vinte.status()).toBe(422);
  expect(((await vinte.json()) as { erros: { arquivo: string } }).erros.arquivo).toBe(
    'O arquivo passa de 10 MB. Envie um arquivo menor.',
  );
  expect(documentoAtual('1009', 'Seguro APP/RC')).toBe(antes);
  expect(
    sql(
      `select count(*) from movia.documento where arquivo_nome in ('falso.pdf','grande.pdf','enorme.pdf','planilha.xlsx')`,
    ),
  ).toBe('0');
});

test('011a D-2: arquivo recusado ou escolhido pode ser tirado, e salva-se só a validade', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1009', 'documentos');
  const entradas = entradasDoOnibus('1009');
  const modal = await abrirModal(page, 'Seguro APP/RC', 'Anexar renovado');
  const arquivo = modal.locator('input[type="file"]');
  const salvar = modal.getByRole('button', { name: 'Salvar e atualizar validade' });
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('15/05/2028');

  // Recusado: "Continuar sem arquivo" tira a mensagem e libera o botão
  await arquivo.setInputFiles({
    name: 'planilha.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from([0x50, 0x4b, 3, 4]),
  });
  await expect(modal.locator('.erro')).toContainText('Envie um PDF ou uma foto (JPG ou PNG).');
  await expect(salvar).toBeDisabled();
  await modal.getByRole('button', { name: 'Continuar sem arquivo' }).click();
  await expect(modal.locator('.erro')).toHaveCount(0);
  await expect(salvar).toBeEnabled();

  // Escolhido: "Remover arquivo" volta à área vazia
  await arquivo.setInputFiles({
    name: 'seguro-1009.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(2048),
  });
  await expect(modal.locator('.area')).toContainText('✓ seguro-1009.pdf');
  await modal.getByRole('button', { name: 'Remover arquivo' }).click();
  await expect(modal.locator('.area')).not.toContainText('seguro-1009.pdf');
  await expect(modal.locator('.area')).toContainText('Arraste o PDF ou a foto aqui');
  await expect(salvar).toBeEnabled();

  await salvar.click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText(
    'Validade de seguro APP/RC atualizada para 15/05/2028.',
  );
  const seguro = linhaDoDocumento(page, 'Seguro APP/RC');
  await expect(seguro.locator('td.validade')).toHaveText('15/05/2028');
  await expect(seguro).toContainText('nenhum arquivo');
  const [, validade, chave] = documentoAtual('1009', 'Seguro APP/RC').split('|');
  expect(validade).toBe('2028-05-15');
  expect(chave).toBe('');
  expect(entradasDoOnibus('1009')).toBe(entradas + 1);
});

test('011a CA-18: duplo clique manda uma requisição; queda de rede e storage fora do ar mantêm o modal e nada muda', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1009', 'documentos');

  // Queda de rede
  const antesLicenca = documentoAtual('1009', 'Licença de fretamento');
  const entradas = entradasDoOnibus('1009');
  await page.route('**/api/onibus/*/documentos', (r) =>
    r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.continue(),
  );
  let modal = await abrirModal(page, 'Licença de fretamento', 'Anexar renovado');
  await modal
    .locator('input[type="file"]')
    .setInputFiles({ name: 'licenca-1009.pdf', mimeType: 'application/pdf', buffer: pdf(4096) });
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('15/07/2028');
  await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modal.locator('.falha')).toHaveText(SALVAR_AGORA);
  await expect(modal).toContainText('✓ licenca-1009.pdf');
  await expect(modal.getByRole('textbox', { name: 'Nova validade' })).toHaveValue('15/07/2028');
  await page.unroute('**/api/onibus/*/documentos');
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  expect(documentoAtual('1009', 'Licença de fretamento')).toBe(antesLicenca);
  expect(entradasDoOnibus('1009')).toBe(entradas);

  // Storage fora do ar
  docker('stop', MINIO);
  try {
    modal = await abrirModal(page, 'Licença de fretamento', 'Anexar renovado');
    await modal
      .locator('input[type="file"]')
      .setInputFiles({ name: 'licenca-1009.pdf', mimeType: 'application/pdf', buffer: pdf(4096) });
    await modal.getByRole('textbox', { name: 'Nova validade' }).fill('15/07/2028');
    await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
    await expect(modal.locator('.falha')).toHaveText(SALVAR_AGORA, { timeout: 90_000 });
    await expect(modal).toContainText('✓ licenca-1009.pdf');
    await expect(modal.getByRole('textbox', { name: 'Nova validade' })).toHaveValue('15/07/2028');
    await modal.getByRole('button', { name: 'Cancelar' }).click();
  } finally {
    docker('start', MINIO);
    await minioNoAr();
  }
  expect(documentoAtual('1009', 'Licença de fretamento')).toBe(antesLicenca);
  expect(entradasDoOnibus('1009')).toBe(entradas);

  // Duplo clique: uma requisição só, com "Salvando…"
  let posts = 0;
  await page.route('**/api/onibus/*/documentos', async (r) => {
    if (r.request().method() === 'POST') {
      posts++;
      await new Promise((ok) => setTimeout(ok, 1500));
    }
    await r.continue();
  });
  modal = await abrirModal(page, 'Licença de fretamento', 'Anexar renovado');
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('15/07/2028');
  const salvar = modal.getByRole('button', { name: 'Salvar e atualizar validade' });
  await salvar.dblclick();
  await expect(modal.getByRole('button', { name: 'Salvando…' })).toBeDisabled();
  await expect(modal).toHaveCount(0);
  expect(posts).toBe(1);
  await page.unroute('**/api/onibus/*/documentos');
  await expect(linhaDoDocumento(page, 'Licença de fretamento')).toContainText('15/07/2028');
  expect(entradasDoOnibus('1009')).toBe(entradas + 1);
});

test('011a D-3: enquanto salva, Esc, clique fora e "Cancelar" não fecham; depois de um erro, volta a fechar', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1009', 'documentos');
  const entradas = entradasDoOnibus('1009');

  // Erro: o modal volta a fechar com Esc
  await page.route('**/api/onibus/*/documentos', async (r) => {
    if (r.request().method() === 'POST') {
      await new Promise((ok) => setTimeout(ok, 1500));
      await r.abort('internetdisconnected');
      return;
    }
    await r.continue();
  });
  let modal = await abrirModal(page, 'Aferição do cronotacógrafo', 'Anexar renovado');
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('28/08/2029');
  await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modal.getByRole('button', { name: 'Salvando…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  await expect(modal.locator('.falha')).toHaveText(SALVAR_AGORA);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await page.unroute('**/api/onibus/*/documentos');
  expect(entradasDoOnibus('1009')).toBe(entradas);

  // Resposta lenta: nada fecha o modal, e a aba é atualizada no fim
  await page.route('**/api/onibus/*/documentos', async (r) => {
    if (r.request().method() === 'POST') {
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    await r.continue();
  });
  modal = await abrirModal(page, 'Aferição do cronotacógrafo', 'Anexar renovado');
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('28/08/2029');
  await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modal.getByRole('button', { name: 'Salvando…' })).toBeDisabled();
  await expect(modal.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(modal).toBeVisible();
  await expect(modal).toHaveCount(0, { timeout: 15_000 });
  await page.unroute('**/api/onibus/*/documentos');
  await expect(page.getByRole('status')).toContainText(
    'Validade de aferição do cronotacógrafo atualizada para 28/08/2029.',
  );
  await expect(
    linhaDoDocumento(page, 'Aferição do cronotacógrafo').locator('td.validade'),
  ).toHaveText('28/08/2029');
  expect(documentoAtual('1009', 'Aferição do cronotacógrafo').split('|')[1]).toBe('2029-08-28');
  expect(entradasDoOnibus('1009')).toBe(entradas + 1);
});

test('011a CA-13: admin renova a licença do 1011 com PDF; sai de parado; histórico e substituído', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  const antigo = documentoAtual('1011', 'Licença de fretamento').split('|')[0];
  await abrirFicha(page, '1011', 'documentos');
  const modal = await abrirModal(page, 'Licença de fretamento', 'Anexar renovado');
  await expect(modal.getByRole('heading', { name: 'Anexar documento renovado' })).toBeVisible();
  await expect(modal).toContainText('Licença de fretamento do 1011 · validade atual 30/09/2026.');
  await expect(modal).toContainText('Arraste o PDF ou a foto aqui, ou escolha um arquivo');
  await modal.locator('input[type="file"]').setInputFiles({
    name: 'licenca-1011.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(300 * 1024, 'licenca-1011'),
  });
  await expect(modal.locator('.area')).toContainText('✓ licenca-1011.pdf');
  await expect(modal.getByRole('button', { name: 'Trocar arquivo' })).toBeVisible();
  expect((await cores(modal.locator('.area'))).fundo).not.toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({ path: `${PRINTS}/qa011a-modal-1440.png` });
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('30/09/2027');
  await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText(
    'Validade de licença de fretamento atualizada para 30/09/2027. O 1011 não está mais parado por documento.',
  );
  const licenca = linhaDoDocumento(page, 'Licença de fretamento');
  await expect(licenca.locator('td.validade')).toHaveText('30/09/2027');
  await expect(licenca.locator('.situacao')).toHaveText('✓em dia');
  await expect(licenca.getByRole('link', { name: /licenca-1011\.pdf/ })).toBeVisible();
  await expect(page.locator('.abas .selo')).toHaveCount(0);
  await expect(page.locator('.topo .situacao')).toHaveText('●Na frota');
  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.quadro')).toContainText(
    'Na frota, com os documentos obrigatórios em dia e fora da oficina.',
  );
  const topo = page.locator('.historico .entrada').first();
  await expect(topo.locator('.quem')).toHaveText(
    new RegExp(`^Marcela Bastos · ${br(HOJE_ISO)}, \\d{2}:\\d{2}$`),
  );
  await expect(topo.locator('.o-que')).toHaveText([
    'Licença de fretamento — renovação: validade 30/09/2026 → 30/09/2027',
    'Licença de fretamento — arquivo anexado',
  ]);
  expect(
    sql(
      `select atual || '|' || validade || '|' || (substituido_em is not null) from movia.documento where id = '${antigo}'`,
    ),
  ).toBe('false|2026-09-30|true');
  await abrirListaDeOnibus(page);
  await expect(page.locator('.contador.parados')).toHaveText('0 parados por documento');
});

test('011a CA-20: manutenção abre o PDF comum numa aba nova, sem cache e sem leitura', async ({
  page,
  context,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await abrirFicha(page, '1011', 'documentos');
  const link = linhaDoDocumento(page, 'Licença de fretamento').getByRole('link', {
    name: /licenca-1011\.pdf/,
  });
  await expect(link).toHaveAttribute('target', '_blank');
  const resposta = context.waitForEvent('response', (r) => r.url().includes('/arquivo'));
  const [nova] = await Promise.all([context.waitForEvent('page'), link.click()]);
  const r = await resposta;
  expect(r.status()).toBe(200);
  const h = r.headers();
  expect(h['content-type']).toBe('application/pdf');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['cache-control']).toContain('no-store');
  expect(h['content-disposition']).toMatch(/^inline/);
  expect(h['content-disposition']).toContain('licenca-1011.pdf');
  // Abre pela API, com a sessão (D-1): a aba nova recebe o conteúdo como blob
  await expect(nova).toHaveURL(/^blob:/);
  await nova.close();
  await expect(linhaDoDocumento(page, 'Licença de fretamento')).not.toContainText(
    'Não foi possível abrir',
  );
  const [docId] = documentoAtual('1011', 'Licença de fretamento').split('|');
  expect(leiturasDoDocumento(docId)).toEqual([]);
});

test('011a D-1: com o storage fora do ar, o arquivo comum mostra a mensagem na linha, sem página de erro', async ({
  page,
  context,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await abrirFicha(page, '1011', 'documentos');
  const linha = linhaDoDocumento(page, 'Licença de fretamento');
  const link = linha.getByRole('link', { name: /licenca-1011\.pdf/ });
  const [docId] = documentoAtual('1011', 'Licença de fretamento').split('|');
  docker('stop', MINIO);
  try {
    const paginas: Page[] = [];
    context.on('page', (p) => paginas.push(p));
    const resposta = page.waitForResponse((r) => r.url().endsWith(`/documentos/${docId}/arquivo`), {
      timeout: 90_000,
    });
    await link.click();
    const r = await resposta;
    expect(r.status()).toBe(503);
    // O corpo da resposta do clique não fica disponível no navegador: confere pela API
    const direta = await api(page, 'GET', new URL(r.url()).pathname);
    expect(direta.status()).toBe(503);
    expect(((await direta.json()) as { title: string }).title).toBe(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
    await expect(linha).toContainText('Não foi possível abrir o arquivo agora. Tente de novo.');
    // A aba aberta no clique é fechada: nenhuma página de erro fica para trás
    await expect.poll(() => paginas.filter((p) => !p.isClosed()).length).toBe(0);
    await page.screenshot({ path: `${PRINTS}/qa011a-r2-arquivo-comum-storage-fora.png` });
  } finally {
    docker('start', MINIO);
    await minioNoAr();
  }
  // Com o storage de volta, abrir de novo funciona e a mensagem some
  const [nova] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await expect(nova).toHaveURL(/^blob:/);
  await nova.close();
  await expect(linha).not.toContainText('Não foi possível abrir');
});

test('011a CA-22: chave sem dado pessoal, bucket privado e chave do corpo ignorada', async ({
  page,
}) => {
  const [, , chave, nome] = documentoAtual('1011', 'Licença de fretamento').split('|');
  expect(nome).toBe('licenca-1011.pdf');
  expect(chave.startsWith(`${IML}/`)).toBe(true);
  for (const proibido of ['licenca', '1011', 'PFG9J23', 'pdf', 'Lessa']) {
    expect(chave).not.toContain(proibido);
  }
  expect(chave).toMatch(new RegExp(`^${IML}/[0-9a-f-]{36}$`));
  // O objeto existe no MinIO com essa chave
  const destino = test.info().outputPath('bucket');
  docker('cp', `${MINIO}:/data/movia-documentos/${IML}`, destino);
  expect(readdirSync(destino)).toContain(chave.split('/')[1]);
  // Anônimo, direto no MinIO: recusado (objeto e listagem do bucket)
  const objeto = await fetch(`${MINIO_URL}/movia-documentos/${chave}`);
  expect(objeto.status).toBe(403);
  const listagem = await fetch(`${MINIO_URL}/movia-documentos?list-type=2`);
  expect(listagem.status).toBe(403);

  // A chave mandada no corpo é ignorada
  await entrar(page, ADMIN);
  const [crlv] = documentoAtual('1009', 'CRLV').split('|');
  const r = await registrarPelaApi(
    page,
    idDoOnibus('1009'),
    {
      tipoId: idDoTipo('CRLV'),
      documentoAtual: crlv,
      validade: '2027-05-01',
      arquivoChave: `${EVS}/roubo`,
      arquivo_chave: `${EVS}/roubo`,
      chave: `${EVS}/roubo`,
    },
    { name: 'crlv-1009.pdf', mimeType: 'application/pdf', buffer: pdf(2048) },
  );
  expect(r.status()).toBe(200);
  const nova = documentoAtual('1009', 'CRLV').split('|')[2];
  expect(nova.startsWith(`${IML}/`)).toBe(true);
  expect(nova).not.toContain('roubo');
});

test('011a CA-14: renovar o seguro do 1003 sem arquivo', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirFicha(page, '1003', 'documentos');
  const modal = await abrirModal(page, 'Seguro APP/RC', 'Anexar renovado');
  await modal.getByRole('textbox', { name: 'Nova validade' }).fill('15/10/2027');
  await modal.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modal).toHaveCount(0);
  const aviso = page.getByRole('status');
  await expect(aviso).toHaveText(/Validade de seguro APP\/RC atualizada para 15\/10\/2027\./);
  await expect(aviso).not.toContainText('parado');
  const seguro = linhaDoDocumento(page, 'Seguro APP/RC');
  await expect(seguro.locator('.situacao')).toHaveText('✓em dia');
  await expect(seguro).toContainText('nenhum arquivo');
  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.historico .entrada').first().locator('.o-que')).toHaveText([
    'Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027',
  ]);
});

test('011a CA-26: 10 alterações de cadastro depois; "Ver mais antigas" traz a renovação; tráfego não vê a de outro ônibus', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  const onibus = idDoOnibus('1003');
  for (let i = 1; i <= 10; i++) {
    const ficha = (await (await api(page, 'GET', `/api/onibus/${onibus}`)).json()) as Record<
      string,
      unknown
    >;
    const r = await api(page, 'PUT', `/api/onibus/${onibus}`, {
      versao: ficha['versao'],
      prefixo: ficha['prefixo'],
      placa: ficha['placa'],
      tipo: ficha['tipo'],
      modelo: ficha['modelo'],
      carroceria: ficha['carroceria'],
      ano: ficha['ano'],
      lugares: ficha['lugares'],
      kmAtual: 420_046 + i * 10,
      arCondicionado: ficha['arCondicionado'],
      acessibilidade: ficha['acessibilidade'],
    });
    expect(r.status(), `edição ${i}`).toBe(200);
  }
  await abrirFicha(page, '1003');
  const entradas = page.locator('.historico .entrada:not(.esqueleto)');
  await expect(entradas).toHaveCount(10);
  await expect(page.locator('.historico')).not.toContainText('Seguro APP/RC — renovação');
  await page.getByRole('button', { name: 'Ver mais antigas' }).click();
  await expect(entradas.nth(10)).toContainText(
    'Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027',
  );

  await page.context().clearCookies();
  await entrar(page, 'julio.ramos@exemplo.com.br');
  const textos: string[] = [];
  for (let pagina = 0; pagina < 5; pagina++) {
    const r = await api(page, 'GET', `/api/onibus/${onibus}/historico?pagina=${pagina}`);
    expect(r.status()).toBe(200);
    const corpo = (await r.json()) as { itens: unknown[]; temMais: boolean };
    textos.push(JSON.stringify(corpo.itens));
    if (!corpo.temMais) break;
  }
  const tudo = textos.join('');
  expect(tudo).toContain('"documento":"Seguro APP/RC"');
  expect(tudo).not.toContain('Licença de fretamento');
  expect(tudo).not.toContain('licenca-1011');
});

test('011a CA-19: dois administradores renovam o seguro do 1003; o segundo a salvar recebe a RN-24', async ({
  page,
  browser,
}) => {
  criarUsuario('Segundo Admin QA', 'segundo.admin.qa011a@exemplo.com.br', IML, 'administrador');
  await entrar(page, ADMIN);
  await abrirFicha(page, '1003', 'documentos');
  const outro = await (
    await browser.newContext({ baseURL: test.info().project.use.baseURL, locale: 'pt-BR' })
  ).newPage();
  await entrar(outro, 'segundo.admin.qa011a@exemplo.com.br');
  await abrirFicha(outro, '1003', 'documentos');

  const modalA = await abrirModal(page, 'Seguro APP/RC', 'Anexar renovado');
  const modalB = await abrirModal(outro, 'Seguro APP/RC', 'Anexar renovado');
  const entradas = entradasDoOnibus('1003');
  await modalB.getByRole('textbox', { name: 'Nova validade' }).fill('15/10/2028');
  await modalB.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modalB).toHaveCount(0);

  await modalA
    .locator('input[type="file"]')
    .setInputFiles({ name: 'seguro-1003.pdf', mimeType: 'application/pdf', buffer: pdf(2048) });
  await modalA.getByRole('textbox', { name: 'Nova validade' }).fill('15/12/2028');
  await modalA.getByRole('button', { name: 'Salvar e atualizar validade' }).click();
  await expect(modalA.locator('.falha')).toHaveText(RN24);
  await expect(modalA).toBeVisible();
  expect(documentoAtual('1003', 'Seguro APP/RC').split('|')[1]).toBe('2028-10-15');
  expect(entradasDoOnibus('1003')).toBe(entradas + 1);
  expect(
    sql(
      `select autor_nome from movia.historico where registro_id = '${idDoOnibus('1003')}' order by sequencia desc limit 1`,
    ),
  ).toBe('Segundo Admin QA');
  await outro.context().close();
});

test('011a CA-7 e CA-15: o 1019 sem documentos; informar o CRLV protegido e a licença vencida', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  const criar = await api(page, 'POST', '/api/onibus', {
    prefixo: '1019',
    placa: 'RTA4C21',
    tipo: 'micro',
    modelo: 'Volare W9 Fly',
    carroceria: null,
    ano: 2025,
    lugares: 30,
    kmAtual: null,
    arCondicionado: true,
    acessibilidade: false,
  });
  expect(criar.status(), await criar.text()).toBe(201);

  await abrirFicha(page, '1019');
  await expect(page.locator('.topo .situacao')).toHaveText('●Na frota');
  await expect(page.locator('.quadro')).toContainText(
    'Na frota. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
  );
  await expect(page.locator('.quadro')).toHaveClass(/aviso/);
  await expect(page.locator('.abas .selo')).toContainText('4');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe('rgb(224, 112, 42)');
  await page.getByRole('button', { name: /^Documentos/ }).click();
  for (const chip of await page.locator('mv-aba-documentos tbody .situacao').all()) {
    await expect(chip).toHaveText('○sem data — completar');
  }
  expect(
    (await page.locator('mv-aba-documentos tbody td.validade').allTextContents()).map((t) =>
      t.trim(),
    ),
  ).toEqual(['sem data', 'sem data', 'sem data', 'sem data']);

  const modal = await abrirModal(page, 'CRLV', 'Informar');
  await expect(modal.getByRole('heading', { name: 'Informar documento' })).toBeVisible();
  await expect(modal).toContainText('CRLV do 1019 · ainda sem validade.');
  await modal
    .locator('input[type="file"]')
    .setInputFiles({ name: 'crlv-1019.jpg', mimeType: 'image/jpeg', buffer: JPG });
  await modal.getByRole('textbox', { name: 'Validade' }).fill('10/03/2027');
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Validade de CRLV informada.');
  const crlv = linhaDoDocumento(page, 'CRLV');
  await expect(crlv.locator('td.validade')).toHaveText('10/03/2027');
  await expect(crlv.locator('.situacao')).toHaveText('✓em dia');
  await expect(crlv).toContainText('Arquivo protegido');
  await expect(crlv.getByRole('button', { name: /^Abrir/ })).toHaveAttribute(
    'title',
    'A abertura fica registrada.',
  );
  await expect(crlv).not.toContainText('crlv-1019');
  await expect(page.locator('.abas .selo')).toContainText('3');
  const aba = await api(page, 'GET', `/api/onibus/${idDoOnibus('1019')}/documentos`);
  expect(await aba.text()).not.toContain('crlv-1019');

  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.quadro')).toContainText(
    'Na frota. Falta informar a validade de: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
  );
  await expect(page.locator('.historico .entrada').first().locator('.o-que')).toHaveText([
    'CRLV — validade informada: 10/03/2027',
    'CRLV — arquivo anexado',
  ]);
  expect(
    sql(
      `select count(*) from movia.historico where registro_id = '${idDoOnibus('1019')}' and (alteracoes::text || coalesce(detalhe::text,'')) like '%crlv-1019%'`,
    ),
  ).toBe('0');

  await page.getByRole('button', { name: /^Documentos/ }).click();
  const m2 = await abrirModal(page, 'Licença de fretamento', 'Informar');
  await m2.getByRole('textbox', { name: 'Validade' }).fill('01/10/2026');
  await expect(m2.locator('.aviso')).toHaveText(
    'Essa validade já passou: o 1019 vai ficar parado por documento.',
  );
  await m2.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(
    'Validade de licença de fretamento informada. O 1019 está parado por documento.',
  );
  await expect(page.locator('.topo .situacao')).toHaveText('■Parado (documento)');
});

test('011a CA-21: o diretor abre o CRLV protegido; cada abertura é uma leitura; falha fechada', async ({
  page,
  context,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirFicha(page, '1019', 'documentos');
  const [docId] = documentoAtual('1019', 'CRLV').split('|');
  const entradasDaFicha = entradasDoOnibus('1019');
  const base = leiturasDoDocumento(docId).length;
  const abrir = linhaDoDocumento(page, 'CRLV').getByRole('button', { name: /^Abrir/ });
  for (let vez = 1; vez <= 2; vez++) {
    const resposta = page.waitForResponse((r) => r.url().endsWith(`/documentos/${docId}/arquivo`));
    const [nova] = await Promise.all([context.waitForEvent('page'), abrir.click()]);
    const r = await resposta;
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toBe('image/jpeg');
    expect(r.headers()['cache-control']).toContain('no-store');
    // O-4: o nome original não sai no cabeçalho
    expect(r.headers()['content-disposition']).toContain('documento.jpg');
    expect(r.headers()['content-disposition']).not.toContain('crlv-1019');
    await expect(nova).toHaveURL(/^blob:/);
    await nova.close();
    const leituras = leiturasDoDocumento(docId);
    expect(leituras).toHaveLength(base + vez);
    for (const l of leituras) {
      expect(l.startsWith('Sr. Lessa|documento|')).toBe(true);
      expect(l).toContain('arquivo');
      expect(l).not.toContain('crlv-1019');
    }
  }
  // Nenhuma leitura no "Histórico de alterações" da ficha
  expect(entradasDoOnibus('1019')).toBe(entradasDaFicha);
  await page.getByRole('button', { name: 'Resumo' }).click();
  // Cadastro, CRLV e licença: as leituras não entram
  await expect(page.locator('.historico .entrada:not(.esqueleto)')).toHaveCount(3);
  await expect(page.locator('.historico')).not.toContainText(/leitura|abriu|Abrir/i);

  // Falha fechada: a leitura não grava, o arquivo não sai, a linha avisa
  await page.getByRole('button', { name: /^Documentos/ }).click();
  sql('revoke insert on movia.historico from movia_app');
  try {
    const resposta = page.waitForResponse((r) => r.url().endsWith(`/documentos/${docId}/arquivo`));
    await linhaDoDocumento(page, 'CRLV')
      .getByRole('button', { name: /^Abrir/ })
      .click();
    const r = await resposta;
    // Qualquer erro serve ao critério; o 403 (e não 5xx) vem do /error negado pela segurança (ver relatório).
    sondar(
      `status da abertura com a leitura falhando: ${r.status()}; corpo: ${(await r.text()).slice(0, 200)}`,
    );
    expect(r.status()).toBeGreaterThanOrEqual(400);
    expect((await r.body()).subarray(0, 3)).not.toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    await expect(linhaDoDocumento(page, 'CRLV')).toContainText(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
  } finally {
    sql('grant insert on movia.historico to movia_app');
  }
  expect(leiturasDoDocumento(docId)).toHaveLength(base + 2);

  // D-1 no protegido: storage fora do ar dá 503 com a mensagem de abrir, e a leitura não fica gravada
  docker('stop', MINIO);
  try {
    await page.reload();
    const resposta = page.waitForResponse((r) => r.url().endsWith(`/documentos/${docId}/arquivo`), {
      timeout: 90_000,
    });
    await linhaDoDocumento(page, 'CRLV')
      .getByRole('button', { name: /^Abrir/ })
      .click();
    const r = await resposta;
    expect(r.status()).toBe(503);
    // O corpo da resposta do clique não fica disponível no navegador: confere pela API
    const direta = await api(page, 'GET', new URL(r.url()).pathname);
    expect(direta.status()).toBe(503);
    expect(((await direta.json()) as { title: string }).title).toBe(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
    await expect(linhaDoDocumento(page, 'CRLV')).toContainText(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
  } finally {
    docker('start', MINIO);
    await minioNoAr();
  }
  expect(leiturasDoDocumento(docId)).toHaveLength(base + 2);
});

test('011a CA-24 e CA-25: admin de outra empresa recebe 404 em tudo; "crlv.pdf" de cada uma não se mistura', async ({
  page,
}) => {
  criarUsuario('Admin Vale Sereno QA', 'admin.evs.qa011a@exemplo.com.br', EVS, 'administrador');
  // A (IML): crlv.pdf na aferição do 1009
  await entrar(page, ADMIN);
  const [aferA] = documentoAtual('1009', 'Aferição do cronotacógrafo').split('|');
  const regA = await registrarPelaApi(
    page,
    idDoOnibus('1009'),
    {
      tipoId: idDoTipo('Aferição do cronotacógrafo'),
      documentoAtual: aferA,
      validade: '2031-08-28',
    },
    { name: 'crlv.pdf', mimeType: 'application/pdf', buffer: pdf(3000, 'EMPRESA-A') },
  );
  expect(regA.status()).toBe(200);
  const docA = ((await regA.json()) as { linha: { documentoId: string } }).linha.documentoId;

  // B (EVS): um ônibus e crlv.pdf com outro conteúdo
  await page.context().clearCookies();
  await entrar(page, 'admin.evs.qa011a@exemplo.com.br');
  const criar = await api(page, 'POST', '/api/onibus', {
    prefixo: '2001',
    placa: 'QAB1C23',
    tipo: 'onibus',
    modelo: 'Mercedes-Benz OF-1721',
    carroceria: null,
    ano: 2020,
    lugares: 46,
    kmAtual: null,
    arCondicionado: true,
    acessibilidade: false,
  });
  expect(criar.status(), await criar.text()).toBe(201);
  const onibusB = ((await criar.json()) as { id: string }).id;
  const regB = await registrarPelaApi(
    page,
    onibusB,
    { tipoId: idDoTipo('Aferição do cronotacógrafo', EVS), validade: '2027-01-10' },
    { name: 'crlv.pdf', mimeType: 'application/pdf', buffer: pdf(5000, 'EMPRESA-B') },
  );
  expect(regB.status()).toBe(200);
  const docB = ((await regB.json()) as { linha: { documentoId: string } }).linha.documentoId;
  const arqB = await api(page, 'GET', `/api/onibus/${onibusB}/documentos/${docB}/arquivo`);
  expect((await arqB.body()).toString('latin1')).toContain('EMPRESA-B');

  // B tenta tudo com ids de A
  const o1011 = idDoOnibus('1011');
  const o1019 = idDoOnibus('1019');
  const [lic1011] = documentoAtual('1011', 'Licença de fretamento').split('|');
  const [crlv1019] = documentoAtual('1019', 'CRLV').split('|');
  const estadoA = sql(
    `select string_agg(id::text || validade::text || atual::text || coalesce(arquivo_chave,''), ',' order by id) from movia.documento where empresa_id = '${IML}'`,
  );
  const historicoA = sql(`select count(*) from movia.historico where empresa_id = '${IML}'`);
  const historicoB = sql(`select count(*) from movia.historico where empresa_id = '${EVS}'`);
  const leiturasCrlv = leiturasDoDocumento(crlv1019).length;

  expect((await api(page, 'GET', `/api/onibus/${o1011}/documentos`)).status()).toBe(404);
  expect(
    (await api(page, 'GET', `/api/onibus/${o1011}/documentos/${lic1011}/arquivo`)).status(),
  ).toBe(404);
  expect(
    (await api(page, 'GET', `/api/onibus/${o1019}/documentos/${crlv1019}/arquivo`)).status(),
  ).toBe(404);
  expect(
    (await api(page, 'GET', `/api/onibus/${onibusB}/documentos/${crlv1019}/arquivo`)).status(),
  ).toBe(404);
  expect(
    (
      await api(page, 'GET', `/api/onibus/${idDoOnibus('1009')}/documentos/${docA}/arquivo`)
    ).status(),
  ).toBe(404);
  expect(
    (
      await registrarPelaApi(page, o1011, {
        tipoId: idDoTipo('Licença de fretamento'),
        documentoAtual: lic1011,
        validade: '2028-01-01',
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await registrarPelaApi(page, o1011, { tipoId: idDoTipo('CRLV', EVS), validade: '2028-01-01' })
    ).status(),
  ).toBe(404);
  expect(
    (
      await registrarPelaApi(page, onibusB, { tipoId: idDoTipo('CRLV'), validade: '2028-01-01' })
    ).status(),
  ).toBe(404);
  const lista = (await (await api(page, 'GET', '/api/onibus')).json()) as { prefixo: string }[];
  expect(lista.map((o) => o.prefixo)).toEqual(['2001']);
  await page.goto(`/cadastros/onibus/${o1011}?aba=documentos`);
  await expect(page.locator('main')).toContainText(/não encontrado|não existe/i);
  await expect(page.locator('main')).not.toContainText('Licença de fretamento');

  expect(
    sql(
      `select string_agg(id::text || validade::text || atual::text || coalesce(arquivo_chave,''), ',' order by id) from movia.documento where empresa_id = '${IML}'`,
    ),
  ).toBe(estadoA);
  expect(sql(`select count(*) from movia.historico where empresa_id = '${IML}'`)).toBe(historicoA);
  expect(sql(`select count(*) from movia.historico where empresa_id = '${EVS}'`)).toBe(historicoB);
  expect(leiturasDoDocumento(crlv1019)).toHaveLength(leiturasCrlv);

  // A abre o seu crlv.pdf
  await page.context().clearCookies();
  await entrar(page, ADMIN);
  const arqA = await api(
    page,
    'GET',
    `/api/onibus/${idDoOnibus('1009')}/documentos/${docA}/arquivo`,
  );
  expect(arqA.status()).toBe(200);
  const corpoA = (await arqA.body()).toString('latin1');
  expect(corpoA).toContain('EMPRESA-A');
  expect(corpoA).not.toContain('EMPRESA-B');
  const chaves = sql(
    `select arquivo_chave from movia.documento where id in ('${docA}', '${docB}') order by empresa_id`,
  ).split('\n');
  expect(chaves[0].startsWith(`${IML}/`)).toBe(true);
  expect(chaves[1].startsWith(`${EVS}/`)).toBe(true);
});

test('011a CA-2 (tela): faixas 7/20, aferição inativa e "Vistoria do cliente" opcional na Expresso Vale Sereno', async ({
  page,
}) => {
  sql(
    `update movia.faixa_severidade set critico_dias = 7, atencao_dias = 20 where empresa_id = '${EVS}'`,
  );
  sql(
    `update movia.tipo_documento set ativo = false where empresa_id = '${EVS}' and nome = 'Aferição do cronotacógrafo'`,
  );
  sql(`insert into movia.tipo_documento (id, empresa_id, nome, dono_tipo, obrigatorio, abertura_registrada, ordem)
       values (gen_random_uuid(), '${EVS}', 'Vistoria do cliente', 'veiculo', false, false, 5)`);
  await entrar(page, 'admin.evs.qa011a@exemplo.com.br');
  const onibus = idDoOnibus('2001', EVS);
  for (const [tipo, validade] of [
    ['CRLV', daquiAnos(1)],
    ['Seguro APP/RC', daquiA(10)],
    ['Licença de fretamento', daquiAnos(1)],
    ['Vistoria do cliente', daquiA(-3)],
  ]) {
    const r = await registrarPelaApi(page, onibus, { tipoId: idDoTipo(tipo, EVS), validade });
    expect(r.status(), tipo).toBe(200);
  }
  await abrirFicha(page, '2001', 'documentos', EVS);
  expect(
    (await page.locator('mv-aba-documentos tbody td.documento').allTextContents()).map((t) =>
      t.replace(/\s+/g, ' ').trim(),
    ),
  ).toEqual(['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Vistoria do cliente (opcional)']);
  const seguro = linhaDoDocumento(page, 'Seguro APP/RC').locator('.situacao');
  await expect(seguro).toHaveText('!vence em 10 dias');
  await expect(seguro).toHaveClass(/atencao/);
  const vistoria = linhaDoDocumento(page, 'Vistoria do cliente').locator('.situacao');
  await expect(vistoria).toHaveText('×vencido há 3 dias');
  await expect(page.locator('.topo .situacao')).toHaveText('●Na frota');
  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.quadro')).not.toHaveClass(/parado/);
  await expect(page.locator('.quadro')).toContainText(
    'Na frota, com os documentos obrigatórios em dia e fora da oficina.',
  );
});
