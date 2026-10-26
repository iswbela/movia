import { expect, test } from '@playwright/test';

import { IML, ROGERIO, api, criarUsuario, entrar, idDoMotorista, sql, todosOsNomes } from './apoio';
import {
  PRINTS,
  abrirFichaDoMotorista,
  abrirListaDeMotoristas,
  cores,
  daquiAnos,
  documentoDoMotorista,
  idDoTipoDeMotorista,
  linhaDoDocumento,
  registrarNoMotorista,
  situacaoEsperada,
} from './apoio-documentos';

/**
 * QA da demanda 011b, só leitura: aba Documentos do motorista, "Pode dirigir" / "Não pode dirigir"
 * na ficha e na lista, permissões e estados, no seed local novo. O backend usa o relógio real: os
 * dias são calculados a partir de hoje (o critério fala em 06/10/2026, o relógio da demo). Os
 * horários exatos do CA-6 estão no teste de backend `QaDocumentosDoMotoristaTest`.
 */

const VERMELHO = { fundo: 'rgb(253, 236, 234)', texto: 'rgb(179, 38, 26)' };
const LARANJA = { fundo: 'rgb(255, 240, 227)', texto: 'rgb(163, 71, 10)' };
const VERDE = { fundo: 'rgb(234, 246, 239)', texto: 'rgb(27, 107, 51)' };
const SELO_VERMELHO = 'rgb(226, 58, 43)';
const SELO_LARANJA = 'rgb(224, 112, 42)';
const DIRETOR = 'diretor.lessa@exemplo.com.br';
const SABRINA = () => idDoMotorista('Sabrina Silva');
const THIAGO = () => idDoMotorista('Thiago Santos');
const HELIO = () => idDoMotorista('Hélio Correia');
const NOTA =
  'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o motorista da escala.';

test('011b CA-2: aba de Rogério, Sabrina, Thiago e Hélio, na ordem do catálogo, sem arquivo', async ({
  page,
}) => {
  await entrar(page, DIRETOR);

  await abrirFichaDoMotorista(page, ROGERIO, 'Rogério Campos', 'documentos');
  const ordem = (await page.locator('mv-aba-documentos tbody td.documento').allTextContents()).map(
    (t) => t.trim(),
  );
  expect(ordem).toEqual(['CNH', 'Curso de transporte coletivo', 'Exame toxicológico']);
  await expect(linhaDoDocumento(page, 'CNH').locator('td.validade')).toHaveText('11/02/2030');
  await expect(linhaDoDocumento(page, 'CNH').locator('.situacao')).toHaveText('✓em dia');
  expect(await cores(linhaDoDocumento(page, 'CNH').locator('.situacao'))).toEqual(VERDE);
  await expect(linhaDoDocumento(page, 'Curso').locator('td.validade')).toHaveText('19/09/2028');
  await expect(linhaDoDocumento(page, 'Curso').locator('.situacao')).toHaveText('✓em dia');
  const exame = linhaDoDocumento(page, 'Exame toxicológico');
  await expect(exame.locator('td.validade')).toHaveText('05/10/2026');
  await expect(exame.locator('.situacao')).toHaveText(`×${situacaoEsperada('2026-10-05')}`);
  expect(await cores(exame.locator('.situacao'))).toEqual(VERMELHO);
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_VERMELHO);
  expect(await page.locator('mv-aba-documentos .sem-arquivo').count()).toBe(3);
  await expect(page.locator('mv-aba-documentos tbody')).toContainText('nenhum arquivo');
  await expect(page.locator('mv-aba-documentos .nota')).toHaveText(NOTA);
  await expect(page.locator('mv-aba-documentos thead th')).toHaveText([
    'Documento',
    'Validade',
    'Situação',
    'Arquivo',
  ]);

  await abrirFichaDoMotorista(page, SABRINA(), 'Sabrina Silva', 'documentos');
  const cnh = linhaDoDocumento(page, 'CNH');
  await expect(cnh.locator('td.validade')).toHaveText('20/10/2026');
  await expect(cnh.locator('.situacao')).toHaveText(`!${situacaoEsperada('2026-10-20')}`);
  expect(await cores(cnh.locator('.situacao'))).toEqual(LARANJA);
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_LARANJA);

  await abrirFichaDoMotorista(page, THIAGO(), 'Thiago Santos', 'documentos');
  const curso = linhaDoDocumento(page, 'Curso de transporte coletivo');
  await expect(curso.locator('td.validade')).toHaveText('03/11/2026');
  await expect(curso.locator('.situacao')).toHaveText(`!${situacaoEsperada('2026-11-03')}`);
  await expect(curso.locator('.situacao')).toHaveClass(/atencao/);
  await expect(page.locator('.abas .selo')).toContainText('1');
  expect((await cores(page.locator('.abas .selo'))).fundo).toBe(SELO_LARANJA);

  await abrirFichaDoMotorista(page, HELIO(), 'Hélio Correia', 'documentos');
  for (const chip of await page.locator('mv-aba-documentos tbody .situacao').all()) {
    await expect(chip).toHaveText('✓em dia');
  }
  await expect(page.locator('.abas .selo')).toHaveCount(0);
});

test('011b CA-2 (endereço): a aba Documentos abre direto numa aba nova; "Resumo" e "Voltar"', async ({
  page,
  context,
}) => {
  await entrar(page, DIRETOR);
  const nova = await context.newPage();
  await nova.goto(`/cadastros/motoristas/${ROGERIO}?aba=documentos`);
  await expect(nova.locator('.aba.atual')).toContainText('Documentos');
  await expect(nova.locator('.aba.atual')).toHaveAttribute('aria-current', 'page');
  await expect(linhaDoDocumento(nova, 'Exame toxicológico')).toBeVisible();
  await nova.getByRole('button', { name: 'Resumo' }).click();
  await expect(nova).toHaveURL(new RegExp(`/cadastros/motoristas/${ROGERIO}$`));
  await expect(nova.locator('.historico')).toBeVisible();
  await expect(nova.getByRole('button', { name: 'Mostrar CPF' })).toBeVisible();
  await nova.goBack();
  await expect(nova).toHaveURL(/aba=documentos/);
  await expect(nova.locator('.aba.atual')).toContainText('Documentos');
});

test('011b CA-4: chip e quadro de Rogério (não pode), Sabrina (crítica) e Hélio; a ficha não traz nome de arquivo', async ({
  page,
}) => {
  await entrar(page, DIRETOR);
  const resposta = page.waitForResponse((r) => r.url().endsWith(`/api/motoristas/${ROGERIO}`));
  await abrirFichaDoMotorista(page, ROGERIO, 'Rogério Campos');
  const corpo = (await (await resposta).json()) as Record<string, unknown>;
  await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');
  expect(await cores(page.locator('.topo .situacao'))).toEqual(VERMELHO);
  await expect(page.locator('.quadro')).toHaveText(
    /^\s*■?\s*Não pode dirigir por documento vencido: exame toxicológico \(venceu em 05\/10\/2026\)\.\s*$/,
  );
  await expect(page.locator('.quadro')).toHaveClass(/parado/);
  expect(corpo['situacaoDocumental']).toEqual({
    indisponivel: true,
    vencidos: [{ tipo: 'Exame toxicológico', validade: '2026-10-05' }],
    semData: [],
  });
  expect(JSON.stringify(corpo)).not.toMatch(/arquivo|\.pdf|\.jpg/i);

  for (const [id, nome] of [
    [SABRINA(), 'Sabrina Silva'],
    [HELIO(), 'Hélio Correia'],
  ]) {
    await abrirFichaDoMotorista(page, id, nome);
    await expect(page.locator('.topo .situacao')).toHaveText('✓Pode dirigir');
    expect(await cores(page.locator('.topo .situacao'))).toEqual(VERDE);
    await expect(page.locator('.quadro')).toContainText('Pode dirigir: documentos obrigatórios em dia.');
    await expect(page.locator('.quadro')).toHaveClass(/neutro/);
  }
});

test('011b CA-7: contadores, chip e nota na lista; contador e filtro Situação; ordenação; contagem depois da busca', async ({
  page,
}) => {
  await entrar(page, DIRETOR);
  await abrirListaDeMotoristas(page);
  expect((await page.locator('.contadores .contador').allTextContents()).map((t) => t.trim())).toEqual([
    '31 motoristas',
    '1 não pode dirigir',
    '23 com CNH D',
    '8 com CNH E',
  ]);
  const bloqueados = page.locator('.contador.parados');
  expect((await cores(bloqueados)).texto).toBe(VERMELHO.texto);

  // Todas as linhas, em todas as páginas: só Rogério não pode dirigir
  const situacoes: string[] = [];
  const rodape = page.locator('mv-paginacao span', { hasText: /^Página \d+ de \d+$/ });
  for (;;) {
    situacoes.push(
      ...(await page.locator('tbody tr').evaluateAll((trs) =>
        trs.map(
          (tr) =>
            `${tr.querySelector('td.nome')?.textContent?.trim()}|${tr.querySelector('.situacao')?.textContent?.trim()}`,
        ),
      )),
    );
    const proxima = page.getByRole('button', { name: 'Próxima ›' });
    if (await proxima.isDisabled()) break;
    const antes = (await rodape.textContent()) ?? '';
    await proxima.click();
    await expect(rodape).not.toHaveText(antes);
  }
  expect(situacoes).toHaveLength(31);
  expect(situacoes.filter((s) => s.endsWith('|■Não pode dirigir'))).toEqual(['Rogério Campos|■Não pode dirigir']);
  expect(situacoes.filter((s) => s.endsWith('|✓Pode dirigir'))).toHaveLength(30);

  await page.getByLabel('Buscar por nome ou telefone').fill('Rogério');
  const linha = page.locator('tbody tr', { hasText: 'Rogério Campos' });
  await expect(linha.locator('.nota.parado')).toHaveText('exame toxicológico venceu em 05/10');
  expect((await cores(linha.locator('.nota.parado'))).texto).toBe(VERMELHO.texto);
  expect(await cores(linha.locator('.situacao'))).toEqual(VERMELHO);

  // Conta depois da busca: "Sabrina" deixa 0, em cinza
  await page.getByLabel('Buscar por nome ou telefone').fill('Sabrina');
  await expect(bloqueados).toHaveText('0 não podem dirigir');
  await expect(bloqueados).not.toHaveClass(/com-parado/);
  expect((await cores(bloqueados)).texto).not.toBe(VERMELHO.texto);
  await page.getByLabel('Buscar por nome ou telefone').fill('');
  await expect(bloqueados).toHaveText('1 não pode dirigir');

  // Clicar no contador filtra; clicar de novo ou em "motoristas" tira
  await bloqueados.click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Rogério Campos');
  await expect(bloqueados).toHaveAttribute('aria-pressed', 'true');
  await expect(bloqueados).toHaveClass(/ativo/);
  await expect(page.locator('.ativos')).toContainText('Situação: Não pode dirigir');
  await expect(
    page.getByRole('button', { name: /Remover filtro Situação: Não pode dirigir/ }),
  ).toBeVisible();
  await bloqueados.click();
  await expect(bloqueados).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.ativos')).toHaveCount(0);
  await bloqueados.click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.locator('.contador.todos').click();
  await expect(bloqueados).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('tbody tr')).not.toHaveCount(1);

  // Filtro Situação: opções e quantidades
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  const opcao = (rotulo: RegExp) =>
    menu.locator('label.opcao').filter({ has: page.locator('.rotulo-opcao', { hasText: rotulo }) });
  expect((await menu.locator('.rotulo-opcao').allTextContents()).map((t) => t.trim())).toEqual([
    'Pode dirigir',
    'Não pode dirigir',
    'Desativados',
  ]);
  await expect(opcao(/^Pode dirigir$/).locator('.quantidade')).toHaveText('30');
  await expect(opcao(/^Não pode dirigir$/).locator('.quantidade')).toHaveText('1');
  await expect(opcao(/^Desativados$/).locator('.quantidade')).toHaveText('0');
  await page.keyboard.press('Escape');

  // Ordenação por Situação, crescente: Rogério primeiro
  const ordenar = page.locator('button.ordenar', { hasText: 'Situação' });
  await ordenar.click();
  const th = page.locator('th', { has: ordenar });
  if ((await th.getAttribute('aria-sort')) !== 'ascending') {
    await ordenar.click();
  }
  await expect(th).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.locator('tbody tr').first()).toContainText('Rogério Campos');
  expect(await todosOsNomes(page)).toHaveLength(31);
});

test('011b CA-15 (tela): diretor, administrativo e tráfego veem a aba, o chip e o quadro, sem "Informar" nem "Anexar renovado"', async ({
  page,
}) => {
  for (const email of [DIRETOR, 'patricia.moura@exemplo.com.br', 'julio.ramos@exemplo.com.br']) {
    await page.context().clearCookies();
    await entrar(page, email);
    await abrirFichaDoMotorista(page, ROGERIO, 'Rogério Campos', 'documentos');
    await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');
    await expect(linhaDoDocumento(page, 'Exame toxicológico')).toContainText('vencido há');
    await expect(page.getByRole('button', { name: 'Anexar renovado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Informar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Resumo' }).click();
    await expect(page.locator('.quadro')).toContainText('Não pode dirigir por documento vencido');
    await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  }
});

test('011b CA-15 (API): diretor, administrativo e tráfego recebem 403 ao informar e renovar; nada muda', async ({
  page,
}) => {
  const antes = sql(
    `select string_agg(id::text || validade::text || atual::text, ',' order by id) from movia.documento where dono_id = '${ROGERIO}'`,
  );
  const [exame] = documentoDoMotorista(ROGERIO, 'Exame toxicológico').split('|');
  const historico = sql(`select count(*) from movia.historico where registro_id = '${ROGERIO}'`);
  for (const email of [DIRETOR, 'patricia.moura@exemplo.com.br', 'julio.ramos@exemplo.com.br']) {
    await page.context().clearCookies();
    await entrar(page, email);
    const renovar = await registrarNoMotorista(page, ROGERIO, {
      tipoId: idDoTipoDeMotorista('Exame toxicológico'),
      documentoAtual: exame,
      validade: daquiAnos(1),
    });
    expect(renovar.status(), email).toBe(403);
    expect(renovar.headers()['content-type']).toContain('application/problem+json');
    const corpo = (await renovar.json()) as { title?: string; detail?: string };
    expect(`${corpo.title ?? ''} ${corpo.detail ?? ''}`).not.toMatch(/Forbidden|Access Denied/i);
    // Informar num tipo sem documento: um motorista sem a CNH não existe no seed; usa o tipo da CNH
    // como "primeiro registro" (sem documentoAtual), que a API também recusa pelo perfil.
    const informar = await registrarNoMotorista(page, ROGERIO, {
      tipoId: idDoTipoDeMotorista('CNH'),
      validade: daquiAnos(1),
    });
    expect(informar.status(), email).toBe(403);
  }
  expect(
    sql(
      `select string_agg(id::text || validade::text || atual::text, ',' order by id) from movia.documento where dono_id = '${ROGERIO}'`,
    ),
  ).toBe(antes);
  expect(sql(`select count(*) from movia.historico where registro_id = '${ROGERIO}'`)).toBe(historico);
});

test('011b CA-15 (sem acesso): manutenção, cliente e motorista recebem 403 em tudo; link direto mostra "Acesso não autorizado"', async ({
  page,
}) => {
  criarUsuario('Motorista QA Documentos 011b', 'motorista.qa011b@exemplo.com.br', IML, 'motorista');
  const [exame] = documentoDoMotorista(ROGERIO, 'Exame toxicológico').split('|');
  for (const email of [
    'edson.pires@exemplo.com.br',
    'renata.duarte@exemplo.com.br',
    'motorista.qa011b@exemplo.com.br',
  ]) {
    await page.context().clearCookies();
    await entrar(page, email);
    for (const caminho of [
      `/api/motoristas/${ROGERIO}/documentos`,
      `/api/motoristas/${ROGERIO}/documentos/${exame}/arquivo`,
    ]) {
      const r = await api(page, 'GET', caminho);
      expect(r.status(), `${email} ${caminho}`).toBe(403);
      expect(r.headers()['content-type']).toContain('application/problem+json');
    }
    const informar = await registrarNoMotorista(page, ROGERIO, {
      tipoId: idDoTipoDeMotorista('Exame toxicológico'),
      documentoAtual: exame,
      validade: daquiAnos(1),
    });
    expect(informar.status(), email).toBe(403);
    await page.goto(`/cadastros/motoristas/${ROGERIO}?aba=documentos`);
    await expect(page.getByRole('heading', { name: 'Acesso não autorizado' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Exame toxicológico');
  }
});

test('011b CA-3: esqueleto, erro só da aba com "Tentar de novo" e o Resumo funcionando; empresa sem tipos', async ({
  page,
}) => {
  await entrar(page, DIRETOR);
  await page.route('**/api/motoristas/*/documentos', async (r) => {
    await new Promise((ok) => setTimeout(ok, 2500));
    await r.continue();
  });
  await page.goto(`/cadastros/motoristas/${ROGERIO}?aba=documentos`);
  await expect(page.locator('mv-aba-documentos .esqueleto')).toBeVisible();
  await expect(linhaDoDocumento(page, 'Exame toxicológico')).toBeVisible();
  await page.unroute('**/api/motoristas/*/documentos');

  // Só a consulta dos documentos falha (sem conexão)
  await page.route('**/api/motoristas/*/documentos', (r) => r.abort('internetdisconnected'));
  await page.reload();
  await expect(page.locator('mv-aba-documentos [role="alert"]')).toContainText(
    'Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.',
  );
  await expect(page.locator('b[aria-current="page"]')).toHaveText('Rogério Campos');
  // Sem a aba, o chip vem da ficha
  await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');
  await page.getByRole('button', { name: 'Resumo' }).click();
  await expect(page.locator('.historico')).toBeVisible();
  await expect(page.locator('.quadro')).toContainText('Não pode dirigir por documento vencido');
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  await page.getByRole('button', { name: /^Documentos/ }).click();
  await page.unroute('**/api/motoristas/*/documentos');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(linhaDoDocumento(page, 'Exame toxicológico')).toBeVisible();

  // Erro 500
  await page.route('**/api/motoristas/*/documentos', (r) =>
    r.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"title":"x"}' }),
  );
  await page.reload();
  await expect(page.locator('mv-aba-documentos [role="alert"]')).toContainText(
    'Não foi possível carregar os documentos.',
  );
  await page.unroute('**/api/motoristas/*/documentos');

  // Empresa sem tipo ativo de motorista (simulada na resposta)
  await page.route('**/api/motoristas/*/documentos', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ linhas: [], situacao: { indisponivel: false, vencidos: [], semData: [] } }),
    }),
  );
  await page.reload();
  await expect(page.locator('mv-aba-documentos')).toContainText(
    'Nenhum tipo de documento configurado para motoristas nesta empresa.',
  );
});

test('011b responsivo e pt-BR: ficha, aba e lista em 1440 px sem rolagem lateral; 390 px registrado', async ({
  page,
}) => {
  await entrar(page, DIRETOR);
  for (const largura of [1440, 390]) {
    await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
    await abrirFichaDoMotorista(page, ROGERIO, 'Rogério Campos', 'documentos');
    await page.screenshot({ path: `${PRINTS}/qa011b-aba-rogerio-${largura}.png`, fullPage: true });
    const larguraDaAba = await page.evaluate(() => document.documentElement.scrollWidth);
    await abrirFichaDoMotorista(page, ROGERIO, 'Rogério Campos');
    await page.screenshot({ path: `${PRINTS}/qa011b-resumo-rogerio-${largura}.png`, fullPage: true });
    const larguraDoResumo = await page.evaluate(() => document.documentElement.scrollWidth);
    await abrirListaDeMotoristas(page);
    await page.screenshot({ path: `${PRINTS}/qa011b-lista-${largura}.png`, fullPage: true });
    const larguraDaLista = await page.evaluate(() => document.documentElement.scrollWidth);
    test.info().annotations.push({
      type: `largura ${largura}`,
      description: `aba=${larguraDaAba} resumo=${larguraDoResumo} lista=${larguraDaLista}`,
    });
    if (largura === 1440) {
      expect(larguraDaAba).toBeLessThanOrEqual(largura + 1);
      expect(larguraDoResumo).toBeLessThanOrEqual(largura + 1);
      expect(larguraDaLista).toBeLessThanOrEqual(largura + 1);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const caminho of [`/cadastros/motoristas/${ROGERIO}?aba=documentos`, `/cadastros/motoristas/${ROGERIO}`, '/cadastros/motoristas']) {
    await page.goto(caminho);
    await expect(page.locator('main .quadro, main tbody tr').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText(
      /undefined|null|NaN|INDISPONIVEL|EM_DIA|SEM_DATA|VENCIDO|CRITICO|ATENCAO|situacaoDocumental/,
    );
  }
  // Fonte Poppins nos elementos novos
  await page.goto(`/cadastros/motoristas/${ROGERIO}?aba=documentos`);
  for (const seletor of ['.aba.atual', '.topo .situacao', 'mv-aba-documentos td.documento']) {
    const fonte = await page.locator(seletor).first().evaluate((e) => getComputedStyle(e).fontFamily);
    expect(fonte, seletor).toContain('Poppins');
  }
});
