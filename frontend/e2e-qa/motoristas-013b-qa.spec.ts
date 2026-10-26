import { Page, expect, test } from '@playwright/test';

import {
  EVS,
  HOJE,
  IML,
  ROGERIO,
  abrirMotoristas,
  api,
  contarHistorico,
  cpfCom,
  criarUsuario,
  entrar,
  idDoMotorista,
  sql,
  todosOsNomes,
} from './apoio';

/**
 * QA da demanda 013b (novo, editar, desativar, reativar e histórico). Os testes seguem uma ordem:
 * desativam e reativam Leandro Fernandes, cadastram Lívia Moreira e editam Hélio Correia. "O
 * admin" é a Marcela Bastos (admin da empresa no seed da 006), como a demanda permite.
 */

const ADMIN = 'marcela.bastos@exemplo.com.br';
const DIRETOR = 'diretor.lessa@exemplo.com.br';
const LEANDRO = () => idDoMotorista('Leandro Fernandes');
const HELIO = () => idDoMotorista('Hélio Correia');

/** "Marcela Bastos · 08/10/2026, 15:52": a hora vem do relógio do servidor. */
function quemHoje(autor: string): RegExp {
  return new RegExp(`^${autor} · ${HOJE}, [0-9]{2}:[0-9]{2}$`);
}

async function abrirFicha(page: Page, id: string, nome: string) {
  await page.goto(`/cadastros/motoristas/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
  await expect(page.locator('.historico .entrada.esqueleto')).toHaveCount(0);
}

function valorNaFicha(page: Page, rotulo: string) {
  return page
    .locator('dl.dados div', { has: page.locator('dt', { hasText: new RegExp(`^${rotulo}$`) }) })
    .locator('dd');
}

async function novoMotorista(page: Page) {
  await page.getByRole('button', { name: 'Novo motorista' }).first().click();
  return page.getByRole('dialog', { name: 'Novo motorista' });
}

test('013b CA-4: o painel Novo motorista abre vazio, com os seis campos em ordem', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  const painel = await novoMotorista(page);
  const rotulos = await painel.locator('.corpo').evaluate((corpo) =>
    Array.from(corpo.querySelectorAll('label.campo, .campo > label, legend')).map((e) =>
      (e.childNodes[0]?.textContent ?? '').trim(),
    ),
  );
  expect(rotulos).toEqual(['Nome completo', 'CPF', 'Telefone', 'Número da CNH', 'Categoria da CNH', 'Admissão']);
  for (const campo of ['Nome completo', 'CPF', 'Telefone', 'Número da CNH', 'Admissão']) {
    await expect(painel.getByLabel(campo, { exact: true })).toHaveValue('');
  }
  await expect(painel.getByRole('button', { name: 'D', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(painel.getByRole('button', { name: 'E', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(painel.getByRole('button', { name: 'Salvar motorista' })).toBeVisible();
  await expect(painel.getByText('O número de registro da CNH, com 11 números.')).toBeVisible();
  await expect(painel.locator('.progresso, [role="progressbar"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(painel).toHaveCount(0);
});

test('013b CA-6: salvar vazio mostra os obrigatórios e não envia nada', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  let enviados = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/motoristas')) enviados++;
  });
  const painel = await novoMotorista(page);
  await painel.getByRole('button', { name: 'Salvar motorista' }).click();
  for (const msg of [
    'Informe o nome',
    'Informe o CPF',
    'Informe o telefone',
    'Informe o número da CNH',
    'Escolha a categoria da CNH',
    'Corrija os campos marcados para continuar.',
  ]) {
    await expect(painel.getByText(msg, { exact: true })).toBeVisible();
  }
  await page.waitForTimeout(500);
  expect(enviados).toBe(0);
});

test('013b CA-7: formatos ao sair do campo e máscara do telefone ao digitar e colar', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  const painel = await novoMotorista(page);
  const casos: [string, string, string][] = [
    ['CPF', '123.456.789-00', 'CPF inválido. Confira os números.'],
    ['CPF', '111.111.111-11', 'CPF inválido. Confira os números.'],
    ['CPF', '1234567890', 'CPF inválido. Confira os números.'],
    ['Telefone', '98877-6655', 'Telefone com DDD, ex.: (31) 91234-5678'],
    ['Número da CNH', '1234', 'A CNH tem 11 números'],
    ['Admissão', '09/10/2026', 'A admissão não pode ser depois de hoje'],
    ['Admissão', '31/02/2026', 'Informe uma data válida (dd/mm/aaaa)'],
  ];
  // Pelo formcontrolname: o nome acessível do campo dentro do <label> muda com o valor e o erro.
  const controle: Record<string, string> = {
    CPF: 'cpf',
    Telefone: 'telefone',
    'Número da CNH': 'cnhNumero',
    Admissão: 'admissao',
  };
  for (const [campo, valor, mensagem] of casos) {
    const entrada = painel.locator(`input[formcontrolname="${controle[campo]}"]`);
    await entrada.fill(valor);
    await entrada.blur();
    await expect(painel.getByText(mensagem, { exact: true }), `${campo} ${valor}`).toBeVisible();
  }
  await painel.locator('input[formcontrolname="cpf"]').fill('123.456.789-09');
  await painel.locator('input[formcontrolname="cpf"]').blur();
  await expect(painel.getByText('CPF inválido. Confira os números.')).toHaveCount(0);

  const telefone = painel.locator('input[formcontrolname="telefone"]');
  await telefone.fill('');
  await telefone.pressSequentially('31988776655');
  await expect(telefone).toHaveValue('(31) 98877-6655');
  await telefone.fill('');
  // Colar: o valor inteiro chega de uma vez no evento de entrada.
  await telefone.focus();
  await page.evaluate(() => {
    const campo = document.activeElement as HTMLInputElement;
    campo.value = '3133334444';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  });
  await expect(telefone).toHaveValue('(31) 3333-4444');
  await telefone.blur();
  await expect(painel.getByText('Telefone com DDD, ex.: (31) 91234-5678')).toHaveCount(0);
  await telefone.fill('(31) 3333-4444');
  await expect(telefone).toHaveValue('(31) 3333-4444');
});

test('013b CA-17: o admin desativa Leandro Fernandes pela ficha', async ({ page }) => {
  await entrar(page, ADMIN);
  const leandro = LEANDRO();
  await abrirFicha(page, leandro, 'Leandro Fernandes');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  const modal = page.getByRole('dialog', { name: 'Desativar o cadastro de Leandro Fernandes?' });
  await expect(modal).toContainText(
    'O motorista sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Cadastro com histórico não é apagado.',
  );
  await modal.getByRole('button', { name: 'Saiu da empresa' }).click();
  await modal.getByRole('button', { name: 'Desativar' }).click();
  await expect(
    page.getByText(
      'O cadastro de Leandro Fernandes foi desativado (saiu da empresa). A ficha continua em Situação › Desativados.',
    ),
  ).toBeVisible();
  await expect(page.locator('.topo .situacao')).toHaveText('–Desativado');
  await expect(page.locator('.quadro')).toHaveText(
    /Desativado em 08\/10\/2026 — saiu da empresa\. Não entra na escala; a ficha e o histórico continuam aqui\./,
  );
  const topo = page.locator('.historico .entrada').first();
  await expect(topo.locator('.quem')).toHaveText(quemHoje('Marcela Bastos'));
  await expect(topo).toContainText('Desativou o cadastro (saiu da empresa)');
  expect(
    sql(`select motivo from movia.historico where registro_id = '${leandro}' and operacao = 'desativacao'
          order by sequencia desc limit 1`),
  ).toBe('Saiu da empresa');

  await abrirMotoristas(page);
  expect(await todosOsNomes(page)).not.toContain('Leandro Fernandes');
});

test('013b CA-1: desativado fora da lista, dos contadores e do total; filtro Situação', async ({ page }) => {
  await entrar(page, DIRETOR);
  await abrirMotoristas(page);
  await expect(page.locator('.contadores')).toContainText('30 motoristas');
  await expect(page.locator('.contadores')).toContainText('22 com CNH D');
  await expect(page.locator('.contadores')).toContainText('8 com CNH E');
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('30 motoristas');
  // 011b: o chip "Ativo" virou o estado calculado ("✓ Pode dirigir" para Ademir Pereira).
  await expect(page.locator('tbody td.situacao-da-linha').first()).toHaveText('✓Pode dirigir');
  await expect(page.locator('tbody td.situacao-da-linha', { hasText: 'Desativado' })).toHaveCount(0);

  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  await menu.locator('label.opcao', { hasText: 'Desativados' }).click();
  await menu.getByRole('button', { name: 'Pronto' }).click();
  const linhas = page.locator('tbody tr');
  await expect(linhas).toHaveCount(1);
  await expect(linhas.first().locator('td.nome')).toHaveText('Leandro Fernandes');
  await expect(linhas.first()).toHaveClass(/desativado/);
  await expect(linhas.first().locator('.situacao')).toHaveText('–Desativado');
  await expect(linhas.first().locator('.nota')).toHaveText(/^saiu da empresa em\s+08\/10$/);
  const opacidade = await linhas.first().evaluate((tr) => getComputedStyle(tr).opacity);
  const corDoNome = await linhas.first().locator('td.nome').evaluate((td) => getComputedStyle(td).color);
  test.info().annotations.push({ type: 'esmaecido', description: `opacity=${opacidade} cor=${corDoNome}` });

  // 011b: a opção "Ativos" virou "Pode dirigir" e "Não pode dirigir".
  await page.locator('.chips').getByRole('button', { name: /Situação/ }).click();
  for (const rotulo of [/^Pode dirigir$/, /^Não pode dirigir$/]) {
    await menu.locator('label.opcao').filter({ has: page.locator('.rotulo-opcao', { hasText: rotulo }) }).click();
  }
  await menu.getByRole('button', { name: 'Pronto' }).click();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText(/^31 motoristas/);
  expect(await todosOsNomes(page)).toHaveLength(31);
});

test('013b CA-2: menu ⋯ por perfil e situação', async ({ page, browser }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('Hélio');
  await page.getByRole('button', { name: 'Ações de Hélio Correia' }).click();
  expect((await page.getByRole('menuitem').allTextContents()).map((t) => t.trim())).toEqual([
    'Ver ficha',
    'Editar',
    'Desativar',
  ]);
  await page.keyboard.press('Escape');
  await page.getByLabel('Buscar por nome ou telefone').fill('Leandro');
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  await menu.locator('label.opcao', { hasText: 'Desativados' }).click();
  await menu.getByRole('button', { name: 'Pronto' }).click();
  await page.getByRole('button', { name: 'Ações de Leandro Fernandes' }).click();
  expect((await page.getByRole('menuitem').allTextContents()).map((t) => t.trim())).toEqual([
    'Ver ficha',
    'Reativar',
  ]);

  const contexto = await browser.newContext();
  const diretor = await contexto.newPage();
  await entrar(diretor, DIRETOR);
  await abrirMotoristas(diretor);
  await diretor.getByLabel('Buscar por nome ou telefone').fill('Hélio');
  await diretor.getByRole('button', { name: 'Ações de Hélio Correia' }).click();
  expect((await diretor.getByRole('menuitem').allTextContents()).map((t) => t.trim())).toEqual(['Ver ficha']);
  await diretor.keyboard.press('Escape');
  await diretor.getByLabel('Buscar por nome ou telefone').fill('Leandro');
  await diretor.getByRole('button', { name: /^Filtros/ }).click();
  await diretor.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menuDiretor = diretor.getByRole('dialog', { name: 'Filtro Situação' });
  await menuDiretor.locator('label.opcao', { hasText: 'Desativados' }).click();
  await menuDiretor.getByRole('button', { name: 'Pronto' }).click();
  await diretor.getByRole('button', { name: 'Ações de Leandro Fernandes' }).click();
  expect((await diretor.getByRole('menuitem').allTextContents()).map((t) => t.trim())).toEqual(['Ver ficha']);
  await contexto.close();
});

test('013b CA-16 e CA-19: desativado não edita, mas mostra; desativar de novo é 409', async ({ page }) => {
  await entrar(page, ADMIN);
  const leandro = LEANDRO();
  await abrirFicha(page, leandro, 'Leandro Fernandes');
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('016.730.225-61')).toBeVisible();

  const ficha = await (await api(page, 'GET', `/api/motoristas/${leandro}`)).json();
  const antes = contarHistorico(leandro);
  const edicao = await api(page, 'PUT', `/api/motoristas/${leandro}`, {
    versao: ficha.versao,
    nome: 'Leandro Fernandes',
    telefone: '31911112222',
    cnhCategoria: 'D',
    admissao: ficha.admissao,
  });
  expect(edicao.status()).toBe(409);
  expect((await edicao.json()).title).toBe('Cadastro desativado não pode ser editado. Reative antes.');

  const deNovo = await api(page, 'POST', `/api/motoristas/${leandro}/desativar`, { motivo: 'saiu_da_empresa' });
  expect(deNovo.status()).toBe(409);
  expect((await deNovo.json()).title).toBe('Este cadastro já está desativado.');
  expect(contarHistorico(leandro)).toBe(antes);
  expect(sql(`select telefone || '|' || motivo_desativacao from movia.motorista where id = '${leandro}'`)).toBe(
    `${ficha.telefone}|saiu_da_empresa`,
  );
});

test('013b CA-20: o admin reativa pelo ⋯ da lista; segunda reativação é 409', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'Situação' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro Situação' });
  await menu.locator('label.opcao', { hasText: 'Desativados' }).click();
  await menu.getByRole('button', { name: 'Pronto' }).click();
  await page.getByRole('button', { name: 'Ações de Leandro Fernandes' }).click();
  await page.getByRole('menuitem', { name: 'Reativar' }).click();
  await expect(page.getByText('O cadastro de Leandro Fernandes foi reativado.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).first().click();
  expect(await todosOsNomes(page)).toContain('Leandro Fernandes');

  const leandro = LEANDRO();
  await abrirFicha(page, leandro, 'Leandro Fernandes');
  await expect(page.locator('.topo .situacao')).toHaveText('✓Pode dirigir');
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
  await expect(page.locator('.historico .entrada').first()).toContainText('Reativou o cadastro');

  const deNovo = await api(page, 'POST', `/api/motoristas/${leandro}/reativar`, {});
  expect(deNovo.status()).toBe(409);
  expect((await deNovo.json()).title).toBe('Este cadastro já está ativo.');
});

test('013b CA-5: o admin cadastra Lívia Moreira', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  const painel = await novoMotorista(page);
  await painel.getByLabel('Nome completo').fill('Lívia Moreira');
  await painel.getByLabel('CPF', { exact: true }).fill('12345678909');
  await painel.getByLabel('Telefone', { exact: true }).fill('31 98877-6655');
  await painel.getByLabel('Número da CNH', { exact: true }).fill('12345678900');
  await painel.getByRole('button', { name: 'D', exact: true }).click();
  await painel.getByLabel('Admissão').fill('01/10/2026');
  await painel.getByRole('button', { name: 'Salvar motorista' }).click();
  await expect(painel).toHaveCount(0);
  await expect(page.getByText('O cadastro de Lívia Moreira foi salvo.')).toBeVisible();

  await expect(page.locator('.contadores')).toContainText('32 motoristas');
  await expect(page.locator('.contadores')).toContainText('24 com CNH D');
  await page.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lívia Moreira' })).toBeVisible();
  await expect(valorNaFicha(page, 'CPF').locator('.valor')).toHaveText('***.456.789-**');
  await expect(valorNaFicha(page, 'Número da CNH').locator('.valor')).toHaveText('*******8900');
  const topo = page.locator('.historico .entrada').first();
  await expect(topo.locator('.quem')).toHaveText(quemHoje('Marcela Bastos'));
  await expect(topo).toContainText('Fez o cadastro');

  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  const nomes = await todosOsNomes(page);
  const i = nomes.indexOf('Lívia Moreira');
  expect(nomes.slice(i - 1, i + 2)).toEqual(['Leandro Fernandes', 'Lívia Moreira', 'Luiz Batista']);
  await page.getByLabel('Buscar por nome ou telefone').fill('Lívia');
  const linha = page.locator('tbody tr', { hasText: 'Lívia Moreira' });
  await expect(linha.locator('td.telefone')).toHaveText('(31) 98877-6655');
  await expect(linha.locator('td.categoria')).toHaveText('D');
  await expect(linha.locator('td.admissao')).toHaveText('01/10/2026');
  await expect(linha.locator('.situacao')).toHaveText('✓Pode dirigir');

  const livia = idDoMotorista('Lívia Moreira');
  const criacao = sql(`select alteracoes::text from movia.historico where registro_id = '${livia}' and operacao = 'criacao'`);
  expect(criacao).not.toContain('12345678909');
  expect(criacao).not.toContain('12345678900');
  const alteracoes = JSON.parse(criacao) as { campo: string; sensivel: boolean; depois: string | null }[];
  expect(alteracoes.find((a) => a.campo === 'cpf')).toMatchObject({ sensivel: true, depois: null });
  expect(alteracoes.find((a) => a.campo === 'cnhNumero')).toMatchObject({ sensivel: true, depois: null });
});

test('013b CA-8: CPF e CNH repetidos só depois de salvar, com o nome de quem já tem', async ({ page }) => {
  await entrar(page, ADMIN);
  const r = await api(page, 'POST', `/api/motoristas/${LEANDRO()}/desativar`, { motivo: 'saiu_da_empresa' });
  expect(r.status()).toBe(200);
  const total = sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`);

  await abrirMotoristas(page);
  const painel = await novoMotorista(page);
  await painel.getByLabel('Nome completo').fill('Teste Duplicado');
  await painel.getByLabel('CPF', { exact: true }).fill(cpfCom('555666777'));
  await painel.getByLabel('Telefone', { exact: true }).fill('31977776666');
  await painel.getByLabel('Número da CNH', { exact: true }).fill('00000094535');
  await painel.getByRole('button', { name: 'E', exact: true }).click();
  await painel.getByLabel('Número da CNH', { exact: true }).blur();
  await expect(painel.getByText('Esta CNH já é de Rogério Campos.')).toHaveCount(0);
  await painel.getByRole('button', { name: 'Salvar motorista' }).click();
  await expect(painel.getByText('Esta CNH já é de Rogério Campos.')).toBeVisible();
  await expect(painel).toBeVisible();

  await painel.getByLabel('Número da CNH', { exact: true }).fill('55566677788');
  await painel.getByLabel('CPF', { exact: true }).fill('016.730.225-61');
  await painel.getByRole('button', { name: 'Salvar motorista' }).click();
  await expect(painel.getByText('Este CPF já é de Leandro Fernandes (desativado).')).toBeVisible();

  await painel.getByLabel('CPF', { exact: true }).fill('123.456.789-09');
  await painel.getByRole('button', { name: 'Salvar motorista' }).click();
  await expect(painel.getByText('Este CPF já é de Lívia Moreira.')).toBeVisible();
  expect(sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`)).toBe(total);
});

test('013b CA-9: a API valida de novo, sem repetir CPF nem CNH, e não duplica em cadastros simultâneos', async ({ page }) => {
  await entrar(page, ADMIN);
  const total = sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`);
  const invalido = await api(page, 'POST', '/api/motoristas', {
    nome: 'Teste API',
    cpf: '12345678900',
    telefone: '988776655',
    cnhNumero: '1234567890',
    cnhCategoria: 'D',
    admissao: null,
  });
  expect(invalido.status()).toBe(422);
  expect(invalido.headers()['content-type']).toContain('application/problem+json');
  const corpo = await invalido.text();
  expect(JSON.parse(corpo).erros).toEqual({
    cpf: 'CPF inválido. Confira os números.',
    telefone: 'Telefone com DDD, ex.: (31) 91234-5678',
    cnhNumero: 'A CNH tem 11 números',
  });
  expect(corpo).not.toContain('12345678900');
  expect(corpo).not.toContain('1234567890');

  const cpf = cpfCom('246813579');
  const corpoNovo = (cnh: string) => ({
    nome: 'Teste Simultâneo',
    cpf,
    telefone: '31966665555',
    cnhNumero: cnh,
    cnhCategoria: 'D',
    admissao: null,
  });
  const respostas = await Promise.all([
    api(page, 'POST', '/api/motoristas', corpoNovo('24681357901')),
    api(page, 'POST', '/api/motoristas', corpoNovo('24681357902')),
  ]);
  const status = respostas.map((r) => r.status()).sort();
  expect(status).toEqual([201, 422]);
  const recusada = respostas.find((r) => r.status() === 422)!;
  expect((await recusada.json()).erros.cpf).toBe('Este CPF já é de Teste Simultâneo.');
  expect(sql(`select count(*) from movia.motorista where cpf = '${cpf}'`)).toBe('1');
  expect(Number(sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`))).toBe(Number(total) + 1);
});

test('013b CA-10 e CA-27/28: na EVS o mesmo CPF e CNH são aceitos; o admin da EVS recebe 404 nos motoristas da IML', async ({ page }) => {
  await entrar(page, 'equipe.movia@exemplo.com.br', 'Expresso Vale Sereno');
  const r = await api(page, 'POST', '/api/motoristas', {
    nome: 'Motorista da EVS',
    cpf: '12345678909',
    telefone: '31955554444',
    cnhNumero: '12345678900',
    cnhCategoria: 'E',
    admissao: '2026-10-01',
  });
  expect(r.status()).toBe(201);
  expect(await r.text()).not.toContain('Lívia');

  const helio = HELIO();
  const antesHelio = contarHistorico(helio);
  const linhaAntes = sql(`select nome, telefone, cnh_categoria, ativo, versao from movia.motorista where id = '${helio}'`);
  for (const [metodo, caminho, corpo] of [
    ['PUT', `/api/motoristas/${helio}`, { versao: 0, nome: 'Invasor', telefone: '31911110000', cnhCategoria: 'E', admissao: null }],
    ['POST', `/api/motoristas/${helio}/desativar`, { motivo: 'saiu_da_empresa' }],
    ['POST', `/api/motoristas/${helio}/reativar`, {}],
    ['GET', `/api/motoristas/${helio}/historico`, undefined],
  ] as const) {
    const resposta = await api(page, metodo, caminho, corpo);
    expect(resposta.status(), `${metodo} ${caminho}`).toBe(404);
    expect(await resposta.text()).not.toContain('Hélio');
  }
  expect(contarHistorico(helio)).toBe(antesHelio);
  expect(sql(`select nome, telefone, cnh_categoria, ativo, versao from movia.motorista where id = '${helio}'`)).toBe(linhaAntes);

  // CA-28: o histórico do motorista da EVS só traz entradas da EVS.
  const evs = idDoMotorista('Motorista da EVS', EVS);
  const h = await (await api(page, 'GET', `/api/motoristas/${evs}/historico`)).json();
  expect(h.total).toBe(1);
  expect(h.itens[0].operacao).toBe('criacao');
  expect(sql(`select distinct empresa_id from movia.historico where registro_id = '${evs}'`)).toBe(EVS);

  // Pela tela, a lista da EVS só tem o dela.
  await abrirMotoristas(page);
  expect(await todosOsNomes(page)).toEqual(['Motorista da EVS']);
});

test('013b CA-11: duplo clique envia uma vez e mostra "Salvando…"; sem conexão o painel fica aberto', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  let enviados = 0;
  await page.route('**/api/motoristas', async (rota) => {
    if (rota.request().method() !== 'POST') return rota.fallback();
    enviados++;
    await new Promise((r) => setTimeout(r, 1500));
    return rota.abort('internetdisconnected');
  });
  const painel = await novoMotorista(page);
  await painel.getByLabel('Nome completo').fill('Teste Sem Rede');
  await painel.getByLabel('CPF', { exact: true }).fill(cpfCom('135792468'));
  await painel.getByLabel('Telefone', { exact: true }).fill('31944443333');
  await painel.getByLabel('Número da CNH', { exact: true }).fill('13579246800');
  await painel.getByRole('button', { name: 'D', exact: true }).click();
  const salvar = painel.locator('button[type="submit"]');
  await salvar.dblclick();
  await expect(salvar).toHaveText('Salvando…');
  await expect(
    painel.getByText('Não foi possível salvar agora. Verifique sua conexão e tente de novo.'),
  ).toBeVisible();
  expect(enviados).toBe(1);
  await expect(painel.getByLabel('Nome completo')).toHaveValue('Teste Sem Rede');
  await expect(salvar).toHaveText('Salvar motorista');
});

test('013b CA-12: o admin edita telefone, categoria e CPF de Hélio Correia', async ({ page }) => {
  await entrar(page, ADMIN);
  const helio = HELIO();
  const cpfAntigo = sql(`select cpf from movia.motorista where id = '${helio}'`);
  await abrirFicha(page, helio, 'Hélio Correia');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const painel = page.getByRole('dialog', { name: 'Editar o cadastro de Hélio Correia' });
  await expect(painel.getByLabel('Telefone', { exact: true })).toHaveValue('(31) 90000-1025');
  await painel.getByLabel('Telefone', { exact: true }).fill('(31) 98765-1025');
  await painel.getByRole('button', { name: 'E', exact: true }).click();
  await painel.locator('.campo', { has: page.locator('#mv-campo-cpf') }).getByRole('button', { name: 'Trocar' }).click();
  await painel.getByLabel('CPF', { exact: true }).fill('987.654.321-00');
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    page.getByText('Alterações de Hélio Correia salvas e registradas no histórico (3 mudanças).'),
  ).toBeVisible();
  await expect(valorNaFicha(page, 'Telefone')).toHaveText('(31) 98765-1025');
  await expect(valorNaFicha(page, 'Categoria da CNH')).toHaveText('E');
  await expect(valorNaFicha(page, 'CPF').locator('.valor')).toHaveText('***.654.321-**');
  const topo = page.locator('.historico .entrada').first();
  await expect(topo.locator('.quem')).toHaveText(quemHoje('Marcela Bastos'));
  await expect(topo).toContainText('Telefone: (31) 90000-1025 → (31) 98765-1025');
  await expect(topo).toContainText('Categoria da CNH: D → E');
  await expect(topo).toContainText('CPF: valor alterado');
  const gravada = sql(`select alteracoes::text from movia.historico where registro_id = '${helio}' order by sequencia desc limit 1`);
  expect(gravada).not.toContain(cpfAntigo);
  expect(gravada).not.toContain('98765432100');
});

test('013b CA-13: no editar, CPF e CNH mascarados, sem leitura; Trocar e Manter o atual; salvar outra mudança mantém os dois', async ({ page }) => {
  await entrar(page, ADMIN);
  const helio = HELIO();
  const [cpf, cnh] = sql(`select cpf, cnh_numero from movia.motorista where id = '${helio}'`).split('|');
  const leituras = contarHistorico(helio, 'leitura');
  await abrirFicha(page, helio, 'Hélio Correia');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const painel = page.getByRole('dialog', { name: 'Editar o cadastro de Hélio Correia' });
  const campoCpf = painel.getByLabel('CPF', { exact: true });
  const campoCnh = painel.getByLabel('Número da CNH', { exact: true });
  await expect(campoCpf).toHaveValue('***.654.321-**');
  await expect(campoCpf).toHaveAttribute('readonly', '');
  await expect(campoCnh).toHaveValue(/^\*{7}\d{4}$/);
  await expect(campoCnh).toHaveAttribute('readonly', '');
  await expect(painel.getByRole('button', { name: 'Trocar' })).toHaveCount(2);
  expect(await painel.textContent()).not.toContain(cpf);
  expect(contarHistorico(helio, 'leitura')).toBe(leituras);

  const trocarCpf = painel.locator('.campo', { has: page.locator('#mv-campo-cpf') }).getByRole('button');
  await trocarCpf.click();
  await expect(campoCpf).toHaveValue('');
  await expect(campoCpf).not.toHaveAttribute('readonly', '');
  await expect(trocarCpf).toHaveText('Manter o atual');
  await trocarCpf.click();
  await expect(campoCpf).toHaveValue('***.654.321-**');

  await painel.getByLabel('Admissão').fill('21/11/2020');
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    page.getByText('Alterações de Hélio Correia salvas e registradas no histórico (1 mudança).'),
  ).toBeVisible();
  expect(sql(`select cpf, cnh_numero from movia.motorista where id = '${helio}'`)).toBe(`${cpf}|${cnh}`);
  expect(contarHistorico(helio, 'leitura')).toBe(leituras);
});

test('013b CA-14: salvar sem mudar nada não grava histórico', async ({ page }) => {
  await entrar(page, ADMIN);
  const helio = HELIO();
  const antes = contarHistorico(helio);
  await abrirFicha(page, helio, 'Hélio Correia');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Nada mudou no cadastro de Hélio Correia.')).toBeVisible();
  expect(contarHistorico(helio)).toBe(antes);
});

test('013b CA-15: edição simultânea pela tela recebe a mensagem da RN-18', async ({ page, browser }) => {
  const helio = HELIO();
  await entrar(page, ADMIN);
  await abrirFicha(page, helio, 'Hélio Correia');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const painelAdmin = page.getByRole('dialog', { name: 'Editar o cadastro de Hélio Correia' });

  const contexto = await browser.newContext();
  const outro = await contexto.newPage();
  await entrar(outro, 'equipe.movia@exemplo.com.br', 'Irmãos Lessa');
  await abrirFicha(outro, helio, 'Hélio Correia');
  await outro.getByRole('button', { name: 'Editar', exact: true }).click();
  const painelOutro = outro.getByRole('dialog', { name: 'Editar o cadastro de Hélio Correia' });
  await painelOutro.getByLabel('Telefone', { exact: true }).fill('31911112222');
  await painelOutro.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(outro.getByText(/Alterações de Hélio Correia salvas/)).toBeVisible();
  await contexto.close();

  const antes = contarHistorico(helio);
  await painelAdmin.getByLabel('Telefone', { exact: true }).fill('31933334444');
  await painelAdmin.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    painelAdmin.getByText(
      'Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.',
    ),
  ).toBeVisible();
  expect(sql(`select telefone from movia.motorista where id = '${helio}'`)).toBe('31911112222');
  expect(contarHistorico(helio)).toBe(antes);
  expect(
    sql(`select autor_nome from movia.historico where registro_id = '${helio}' order by sequencia desc limit 1`),
  ).toBe('Equipe Movia');
});

test('013b CA-18: o modal exige um dos quatro motivos; a API recusa sem motivo ou fora da lista', async ({ page }) => {
  await entrar(page, ADMIN);
  const helio = HELIO();
  await abrirFicha(page, helio, 'Hélio Correia');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Desativar' }).click();
  const modal = page.getByRole('dialog', { name: 'Desativar o cadastro de Hélio Correia?' });
  await expect(modal.getByRole('button', { name: 'Desativar', exact: true })).toBeDisabled();
  expect((await modal.locator('.motivos button').allTextContents()).map((t) => t.trim())).toEqual([
    'Saiu da empresa',
    'Mudou de função',
    'Cadastro por engano',
    'Outros',
  ]);
  await modal.getByRole('button', { name: 'Outros' }).click();
  await expect(modal.locator('input, textarea')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Cancelar' }).click();

  const antes = contarHistorico(helio);
  for (const corpo of [undefined, { motivo: '   ' }]) {
    const r = await api(page, 'POST', `/api/motoristas/${helio}/desativar`, corpo);
    expect(r.status()).toBe(422);
    expect((await r.json()).title).toBe('Informe o motivo.');
  }
  const fora = await api(page, 'POST', `/api/motoristas/${helio}/desativar`, { motivo: 'Aposentou' });
  expect(fora.status()).toBe(422);
  expect((await fora.json()).title).toBe(
    'Escolha o motivo: saiu da empresa, mudou de função, cadastro por engano ou outros.',
  );
  expect(sql(`select ativo from movia.motorista where id = '${helio}'`)).toBe('t');
  expect(contarHistorico(helio)).toBe(antes);
});

test('013b CA-21 e CA-23: a leitura do diretor fica gravada, mas não aparece na ficha nem na rota', async ({ page }) => {
  await entrar(page, DIRETOR);
  const leituras = contarHistorico(ROGERIO, 'leitura');
  await abrirFicha(page, ROGERIO, 'Rogério Campos');
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  expect(contarHistorico(ROGERIO, 'leitura')).toBe(leituras + 1);

  for (const email of [DIRETOR, 'patricia.moura@exemplo.com.br', 'julio.ramos@exemplo.com.br', ADMIN]) {
    const p = email === DIRETOR ? page : await (await page.context().browser()!.newContext()).newPage();
    if (p !== page) await entrar(p, email);
    await abrirFicha(p, ROGERIO, 'Rogério Campos');
    await expect(p.getByRole('heading', { name: 'Histórico de alterações' })).toBeVisible();
    await expect(p.locator('.historico')).toContainText('Nenhuma alteração registrada desde o cadastro.');
    await expect(p.locator('.historico')).not.toContainText(/viu|CPF|leitura/i);
    const h = await (await api(p, 'GET', `/api/motoristas/${ROGERIO}/historico`)).json();
    expect(h).toMatchObject({ itens: [], total: 0, temMais: false });
    if (p !== page) await p.context().close();
  }
});

test('013b CA-22: 12 entradas mostram 10 e "Ver mais antigas" traz as 2 restantes', async ({ page }) => {
  await entrar(page, ADMIN);
  const livia = idDoMotorista('Lívia Moreira');
  expect(contarHistorico(livia) - contarHistorico(livia, 'leitura')).toBe(1);
  for (let i = 0; i < 11; i++) {
    const f = await (await api(page, 'GET', `/api/motoristas/${livia}`)).json();
    const r = await api(page, 'PUT', `/api/motoristas/${livia}`, {
      versao: f.versao,
      nome: f.nome,
      telefone: `319880000${10 + i}`,
      cnhCategoria: f.cnhCategoria,
      admissao: f.admissao,
    });
    expect(r.status()).toBe(200);
  }
  await abrirFicha(page, livia, 'Lívia Moreira');
  const entradas = page.locator('.historico .entrada');
  await expect(entradas).toHaveCount(10);
  await expect(entradas.first()).toContainText('Telefone: (31) 98800-0019 → (31) 98800-0020');
  const ver = page.getByRole('button', { name: 'Ver mais antigas' });
  await ver.click();
  await expect(entradas).toHaveCount(12);
  await expect(entradas.last()).toContainText('Fez o cadastro');
  await expect(entradas.nth(10)).toContainText('Telefone: (31) 98877-6655 → (31) 98800-0010');
  await expect(ver).toHaveCount(0);
});

test('013b CA-24: erro só no histórico não derruba a ficha', async ({ page }) => {
  await entrar(page, DIRETOR);
  await page.route('**/historico**', (rota) => rota.fulfill({ status: 500, body: '' }));
  await page.goto(`/cadastros/motoristas/${HELIO()}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hélio Correia' })).toBeVisible();
  await expect(valorNaFicha(page, 'Telefone')).toHaveText('(31) 91111-2222');
  await expect(page.getByText('Não foi possível carregar o histórico.')).toBeVisible();
  await page.unroute('**/historico**');
  await page.locator('.historico').getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('.historico .entrada').first()).toContainText('Telefone');
});

test('013b CA-25: rota do histórico por perfil, ordem e 404 de outra empresa', async ({ page, browser }) => {
  const livia = idDoMotorista('Lívia Moreira');
  for (const email of [DIRETOR, 'julio.ramos@exemplo.com.br']) {
    const contexto = await browser.newContext();
    const p = await contexto.newPage();
    await entrar(p, email);
    const h = await (await api(p, 'GET', `/api/motoristas/${livia}/historico`)).json();
    expect(h.itens).toHaveLength(10);
    expect(h.total).toBe(12);
    expect(h.temMais).toBe(true);
    const datas = h.itens.map((e: { ocorridoEm: string }) => Date.parse(e.ocorridoEm));
    expect([...datas].sort((a, b) => b - a)).toEqual(datas);
    const h1 = await (await api(p, 'GET', `/api/motoristas/${livia}/historico?pagina=1`)).json();
    expect(h1.itens.map((e: { operacao: string }) => e.operacao)).toEqual(['alteracao', 'criacao']);
    const evs = idDoMotorista('Motorista da EVS', EVS);
    expect((await api(p, 'GET', `/api/motoristas/${evs}/historico`)).status()).toBe(404);
    await contexto.close();
  }
  for (const email of ['edson.pires@exemplo.com.br', 'renata.duarte@exemplo.com.br']) {
    const contexto = await browser.newContext();
    const p = await contexto.newPage();
    await entrar(p, email);
    const r = await api(p, 'GET', `/api/motoristas/${livia}/historico`);
    expect(r.status(), email).toBe(403);
    expect(r.headers()['content-type']).toContain('application/problem+json');
    await contexto.close();
  }
});

test('013b CA-26: diretor, administrativo e tráfego só consultam (tela e API)', async ({ browser }) => {
  const helio = HELIO();
  const linhaAntes = sql(`select nome, telefone, cnh_categoria, ativo, versao from movia.motorista where id = '${helio}'`);
  const total = sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`);
  const antes = contarHistorico(helio);
  for (const email of [DIRETOR, 'patricia.moura@exemplo.com.br', 'julio.ramos@exemplo.com.br']) {
    const contexto = await browser.newContext();
    const p = await contexto.newPage();
    await entrar(p, email);
    await abrirMotoristas(p);
    await expect(p.getByRole('button', { name: 'Novo motorista' })).toHaveCount(0);
    await p.getByLabel('Buscar por nome ou telefone').fill('Hélio');
    await p.getByRole('button', { name: 'Ações de Hélio Correia' }).click();
    expect((await p.getByRole('menuitem').allTextContents()).map((t) => t.trim())).toEqual(['Ver ficha']);
    await p.getByRole('menuitem', { name: 'Ver ficha' }).click();
    await expect(p.getByRole('heading', { level: 1, name: 'Hélio Correia' })).toBeVisible();
    await expect(p.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
    await expect(p.getByRole('button', { name: 'Mais ações' })).toHaveCount(0);
    await expect(p.locator('.historico .entrada').first()).toContainText(/Telefone|Admissão/);

    for (const [metodo, caminho, corpo] of [
      ['POST', '/api/motoristas', { nome: 'X', cpf: cpfCom('864213579'), telefone: '31900000000', cnhNumero: '86421357900', cnhCategoria: 'D' }],
      ['PUT', `/api/motoristas/${helio}`, { versao: 99, nome: 'X', telefone: '31900000000', cnhCategoria: 'D', admissao: null }],
      ['POST', `/api/motoristas/${helio}/desativar`, { motivo: 'outros' }],
      ['POST', `/api/motoristas/${helio}/reativar`, {}],
    ] as const) {
      const r = await api(p, metodo, caminho, corpo);
      expect(r.status(), `${email} ${metodo} ${caminho}`).toBe(403);
      expect(r.headers()['content-type']).toContain('application/problem+json');
    }
    await contexto.close();
  }
  expect(sql(`select nome, telefone, cnh_categoria, ativo, versao from movia.motorista where id = '${helio}'`)).toBe(linhaAntes);
  expect(sql(`select count(*) from movia.motorista where empresa_id = '${IML}'`)).toBe(total);
  expect(contarHistorico(helio)).toBe(antes);
});

test('013b CA-3: empresa sem motoristas, com diretor, mostra a mensagem sem o botão; o admin vê o botão', async ({ page, browser }) => {
  // A EVS já tem um motorista (CA-10); a Rota Quaresmeira (RQT) não tem nenhum.
  criarUsuario('Diretor RQT', 'diretor.rqt@exemplo.com.br', '6f1c2a40-1e55-4a7a-9c1d-000000000004', 'diretor');
  await entrar(page, 'diretor.rqt@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.getByText('Nenhum motorista cadastrado ainda.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo motorista' })).toHaveCount(0);

  const contexto = await browser.newContext();
  const admin = await contexto.newPage();
  await entrar(admin, 'equipe.movia@exemplo.com.br', 'Rota Quaresmeira');
  await abrirMotoristas(admin);
  await expect(admin.getByText('Nenhum motorista cadastrado ainda.')).toBeVisible();
  await expect(admin.locator('.vazio').getByRole('button', { name: 'Novo motorista' })).toBeVisible();
  await contexto.close();
});

test('013b QA D-1: depois de trocar o CPF no Editar, a ficha volta à máscara do CPF novo', async ({ page }) => {
  await entrar(page, ADMIN);
  const livia = idDoMotorista('Lívia Moreira');
  const cpfAtual = sql(`select cpf from movia.motorista where id = '${livia}'`);
  await abrirFicha(page, livia, 'Lívia Moreira');
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(valorNaFicha(page, 'CPF').locator('.valor')).toHaveText(
    `${cpfAtual.slice(0, 3)}.${cpfAtual.slice(3, 6)}.${cpfAtual.slice(6, 9)}-${cpfAtual.slice(9)}`,
  );
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const painel = page.getByRole('dialog', { name: 'Editar o cadastro de Lívia Moreira' });
  await painel.locator('.campo', { has: page.locator('#mv-campo-cpf') }).getByRole('button', { name: 'Trocar' }).click();
  const novo = cpfCom('321654987');
  await painel.locator('input[formcontrolname="cpf"]').fill(novo);
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText(/Alterações de Lívia Moreira salvas/)).toBeVisible();
  await expect(valorNaFicha(page, 'CPF').locator('.valor')).toHaveText(`***.${novo.slice(3, 6)}.${novo.slice(6, 9)}-**`);
  await expect(page.getByRole('button', { name: 'Mostrar CPF' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(
    `${cpfAtual.slice(0, 3)}.${cpfAtual.slice(3, 6)}.${cpfAtual.slice(6, 9)}-${cpfAtual.slice(9)}`,
  );
});

test('013b QA D-3: "Editar" pela lista avisa quando a ficha não carrega e não abre o painel', async ({ page }) => {
  await entrar(page, ADMIN);
  await abrirMotoristas(page);
  const helio = HELIO();
  await page.route(`**/api/motoristas/${helio}`, (rota) => rota.abort('internetdisconnected'));
  await page.getByLabel('Buscar por nome ou telefone').fill('Hélio');
  await page.getByRole('button', { name: 'Ações de Hélio Correia' }).click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await expect(
    page.getByText('Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.'),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
