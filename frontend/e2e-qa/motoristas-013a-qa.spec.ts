import { expect, test } from '@playwright/test';

import {
  EVS,
  HOJE,
  IML,
  ROGERIO,
  abrirMotoristas,
  api,
  contarHistorico,
  criarUsuario,
  entrar,
  idDoMotorista,
  nomesDaPagina,
  sql,
} from './apoio';

/**
 * QA da demanda 013a (lista, ficha, máscaras e "Mostrar" registrado), no seed local novo, com o
 * diretor Sr. Lessa, salvo quando o critério pede outro perfil.
 */

test('013a CA-1: pelo menu, Motoristas abre com o grupo aberto e o item como página atual', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.getByText('Cadastros · Motoristas')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Motoristas', exact: true })).toBeVisible();
  await expect(page.getByText('dados de exemplo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cadastros' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Motoristas' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: /Clientes e linhas/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('link', { name: 'Ônibus' })).not.toHaveAttribute('aria-current', 'page');
});

test('013a CA-4: contadores, total, página 1 e rodapé', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await expect(page.locator('.contadores')).toContainText('31 motoristas');
  // 011b: o contador "não pode dirigir" entra logo depois de "N motoristas".
  expect((await page.locator('.contadores .contador').allTextContents()).map((t) => t.trim())).toEqual([
    '31 motoristas',
    '1 não pode dirigir',
    '23 com CNH D',
    '8 com CNH E',
  ]);
  await expect(page.getByRole('heading', { name: 'Motoristas cadastrados' })).toBeVisible();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('31 motoristas');
  expect(await nomesDaPagina(page)).toEqual([
    'Ademir Pereira',
    'Adriano Gomes',
    'Anderson Rodrigues',
    'Bruno Carvalho',
    'Caio Barros',
    'Cícero Valadares',
    'Elaine Fonseca',
    'Fernando Martins',
    'Gustavo Araújo',
    'Hélio Correia',
    'Joaquim Nascimento',
    'José Rezende',
  ]);
  await expect(page.getByText('Mostrando 1–12 de 31')).toBeVisible();
  await expect(page.getByText('Página 1 de 3')).toBeVisible();
  // Só as colunas da RN-16 (+ Situação da 013b e o "⋯").
  expect((await page.locator('thead th').allTextContents()).map((t) => t.replace(/[↕↑↓]/g, '').trim())).toEqual([
    'Nome',
    'Telefone',
    'CNH',
    'Admissão',
    'Situação',
    'Ações',
  ]);
});

test('013a CA-5: a linha de Rogério Campos e a resposta da lista, sem CPF nem CNH', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('Rogério');
  const linha = page.locator('tbody tr');
  await expect(linha).toHaveCount(1);
  await expect(linha.locator('td.nome')).toHaveText('Rogério Campos');
  await expect(linha.locator('td.telefone')).toHaveText('(31) 90000-1009');
  await expect(linha.locator('td.categoria')).toHaveText('D');
  await expect(linha.locator('td.admissao')).toHaveText('24/09/2012');
  await expect(page.locator('tbody')).not.toContainText('339.907');
  await expect(page.locator('tbody')).not.toContainText('4535');

  const resposta = await api(page, 'GET', '/api/motoristas');
  expect(resposta.status()).toBe(200);
  const corpo = await resposta.text();
  for (const proibido of ['009.339.907-31', '00933990731', '00000094535', '***.', '*******']) {
    expect(corpo).not.toContain(proibido);
  }
  const itens = JSON.parse(corpo) as Record<string, unknown>[];
  expect(itens).toHaveLength(31);
  for (const chave of Object.keys(itens[0])) {
    expect(chave.toLowerCase()).not.toMatch(/cpf|cnhnumero|numero/);
  }
});

test('013a CA-6: busca por nome sem acento, por trecho e por telefone; sem resultado', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  const busca = page.getByLabel('Buscar por nome ou telefone');

  await busca.fill('jose');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(await nomesDaPagina(page)).toEqual(['José Rezende']);

  await busca.fill('FERNAND');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  expect(await nomesDaPagina(page)).toEqual(['Fernando Martins', 'Leandro Fernandes']);
  await expect(page.locator('.contadores')).toContainText('2 motoristas');
  await expect(page.locator('.contadores')).toContainText('2 com CNH D');
  await expect(page.locator('.contadores')).toContainText('0 com CNH E');

  await busca.fill('1009');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(await nomesDaPagina(page)).toEqual(['Rogério Campos']);

  // Telefone digitado com pontuação também acha (só os dígitos contam).
  await busca.fill('(31) 90000-1009');
  await expect(page.locator('tbody tr')).toHaveCount(1);

  await busca.fill('xyz');
  await expect(page.getByText('Nenhum motorista com esses filtros')).toBeVisible();
  await page.locator('.sem-resultado').getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(busca).toHaveValue('');
  await expect(page.locator('.contadores')).toContainText('31 motoristas');
});

test('013a CA-7: filtro CNH pelo chip e pelos contadores', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.locator('.chips').getByRole('button', { name: 'CNH' }).click();
  const menu = page.getByRole('dialog', { name: 'Filtro CNH' });
  const opcao = (rotulo: string) =>
    menu.locator('label.opcao').filter({ has: page.locator('.rotulo-opcao', { hasText: new RegExp(`^${rotulo}$`) }) });
  await expect(opcao('D').locator('.quantidade')).toHaveText('23');
  await expect(opcao('E').locator('.quantidade')).toHaveText('8');
  await opcao('E').click();
  await menu.getByRole('button', { name: 'Pronto' }).click();

  expect(await nomesDaPagina(page)).toEqual([
    'Caio Barros',
    'Cícero Valadares',
    'Elaine Fonseca',
    'Gustavo Araújo',
    'Márcio Costa',
    'Sabrina Silva',
    'Thiago Santos',
    'Valdir Machado',
  ]);
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('8 motoristas de 31');
  await expect(page.locator('.selo-filtros')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Remover filtro CNH: E' })).toHaveText('CNH: E×');

  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('31 motoristas');
  const contadorD = page.getByRole('button', { name: '23 com CNH D' });
  await contadorD.click();
  await expect(contadorD).toHaveAttribute('aria-pressed', 'true');
  await expect(contadorD).toHaveClass(/ativo/);
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('23 motoristas de 31');
  // Clicar de novo tira o filtro.
  await contadorD.click();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('31 motoristas');
  // Clicar em "motoristas" também tira.
  await page.getByRole('button', { name: '8 com CNH E' }).click();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('8 motoristas de 31');
  await page.getByRole('button', { name: '8 motoristas' }).click();
  await expect(page.locator('.titulo-da-tabela .total')).toHaveText('31 motoristas');
  await expect(page.getByRole('button', { name: '8 com CNH E' })).toHaveAttribute('aria-pressed', 'false');
});

test('013a CA-8: ordem com acento, por admissão e por CNH', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByRole('button', { name: 'Próxima ›' }).click();
  const pagina2 = await nomesDaPagina(page);
  expect(pagina2.indexOf('Márcio Costa')).toBe(3); // 16º
  expect(pagina2.indexOf('Marcos Nogueira')).toBe(4); // 17º

  const admissao = page.locator('thead th', { hasText: 'Admissão' });
  await admissao.getByRole('button').click();
  await expect(page.getByText('Página 1 de 3')).toBeVisible();
  expect((await nomesDaPagina(page)).slice(0, 4)).toEqual([
    'Ricardo Vieira',
    'Thiago Santos',
    'Gustavo Araújo',
    'Rafael Freitas',
  ]);
  await expect(admissao).toHaveAttribute('aria-sort', 'ascending');
  await admissao.getByRole('button').click();
  expect((await nomesDaPagina(page))[0]).toBe('Caio Barros');
  await expect(admissao).toHaveAttribute('aria-sort', 'descending');
  await expect(admissao.locator('.seta-ordem')).toHaveText('↓');

  const cnh = page.locator('thead th', { hasText: 'CNH' });
  await cnh.getByRole('button').click();
  await cnh.getByRole('button').click();
  await expect(cnh).toHaveAttribute('aria-sort', 'descending');
  expect((await nomesDaPagina(page)).slice(0, 9)).toEqual([
    'Caio Barros',
    'Cícero Valadares',
    'Elaine Fonseca',
    'Gustavo Araújo',
    'Márcio Costa',
    'Sabrina Silva',
    'Thiago Santos',
    'Valdir Machado',
    'Ademir Pereira',
  ]);
});

test('013a CA-9: paginação até a página 3 e volta à 1 com filtro', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  const proxima = page.getByRole('button', { name: 'Próxima ›' });
  await proxima.click();
  await expect(page.getByText('Página 2 de 3')).toBeVisible();
  await proxima.click();
  await expect(page.getByText('Página 3 de 3')).toBeVisible();
  expect(await nomesDaPagina(page)).toEqual([
    'Ronaldo Cavalcante',
    'Sabrina Silva',
    'Sérgio Quintino',
    'Thiago Santos',
    'Valdir Machado',
    'Vinícius Lima',
    'Wellington Teixeira',
  ]);
  await expect(page.getByText('Mostrando 25–31 de 31')).toBeVisible();
  await expect(proxima).toBeDisabled();
  await page.getByRole('button', { name: '23 com CNH D' }).click();
  await expect(page.getByText('Página 1 de 2')).toBeVisible();
});

test('013a CA-10: abrir pela linha e pelo Enter; Voltar mantém filtro, ordem e página; ⋯ só com Ver ficha', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByRole('button', { name: '23 com CNH D' }).click();
  await page.locator('thead th', { hasText: 'Admissão' }).getByRole('button').click();
  await page.getByRole('button', { name: 'Próxima ›' }).click();
  const primeira = page.locator('tbody tr').first();
  await expect(primeira.locator('td.nome')).toHaveText('Hélio Correia');
  await expect(primeira.locator('td.admissao')).toHaveText('20/11/2020');

  await primeira.click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Hélio Correia' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await expect(page.locator('tbody tr').first().locator('td.nome')).toHaveText('Hélio Correia');
  await expect(page.getByRole('button', { name: '23 com CNH D' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('thead th', { hasText: 'Admissão' })).toHaveAttribute('aria-sort', 'ascending');

  await page.locator('tbody tr').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Hélio Correia' })).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();

  await page.getByRole('button', { name: 'Ações de Hélio Correia' }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(1);
  await expect(page.getByRole('menuitem', { name: 'Ver ficha' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { name: 'Hélio Correia' })).toBeVisible();
});

test('013a CA-11: empresa sem motoristas mostra o cartão vazio, sem contadores, busca nem filtros', async ({ page }) => {
  await entrar(page, 'equipe.movia@exemplo.com.br', 'Expresso Vale Sereno');
  await abrirMotoristas(page);
  await expect(page.getByText('Nenhum motorista cadastrado ainda.')).toBeVisible();
  await expect(page.locator('.icone-vazio svg')).toBeVisible();
  await expect(page.locator('.contadores')).toHaveCount(0);
  await expect(page.getByLabel('Buscar por nome ou telefone')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Filtros/ })).toHaveCount(0);
  await expect(page.getByText('Vamos montar esta parte juntos')).toHaveCount(0);
  await expect(page.getByText('Ver cadastro de ônibus')).toHaveCount(0);
});

test('013a CA-2: manutenção, cliente e motorista sem acesso (menu, link direto e API 403 pt-BR)', async ({ page, browser }) => {
  const leiturasAntes = contarHistorico(ROGERIO, 'leitura');
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page.getByRole('button', { name: 'Cadastros' }).click();
  await expect(page.getByRole('link', { name: 'Ônibus' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Clientes e linhas/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Motoristas' })).toHaveCount(0);

  await page.goto('/cadastros/motoristas');
  await expect(page.getByText('Seu perfil não tem permissão para acessar esta área.')).toBeVisible();
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  await expect(page.getByText('Seu perfil não tem permissão para acessar esta área.')).toBeVisible();
  await expect(page.getByText('***.339.907-**')).toHaveCount(0);

  criarUsuario('Motorista QA', 'motorista.qa@exemplo.com.br', IML, 'motorista');
  const usuarios = ['edson.pires@exemplo.com.br', 'renata.duarte@exemplo.com.br', 'motorista.qa@exemplo.com.br'];
  for (const email of usuarios) {
    const contexto = await browser.newContext();
    const p = await contexto.newPage();
    await entrar(p, email);
    for (const [metodo, caminho] of [
      ['GET', '/api/motoristas'],
      ['GET', `/api/motoristas/${ROGERIO}`],
      ['POST', `/api/motoristas/${ROGERIO}/mostrar/cpf`],
      ['POST', `/api/motoristas/${ROGERIO}/mostrar/cnh`],
    ] as const) {
      const r = await api(p, metodo, caminho, metodo === 'POST' ? {} : undefined);
      expect(r.status(), `${email} ${metodo} ${caminho}`).toBe(403);
      expect(r.headers()['content-type']).toContain('application/problem+json');
      const corpo = await r.json();
      expect(`${corpo.title} ${corpo.detail ?? ''}`).toMatch(/[áéíóúãõçê]|permiss|acesso/i);
      expect(JSON.stringify(corpo)).not.toContain('00933990731');
    }
    await contexto.close();
  }
  expect(contarHistorico(ROGERIO, 'leitura')).toBe(leiturasAntes);
});

test('013a CA-13 (com a 011b): conteúdo da ficha de Rogério Campos, com o estado dos documentos; Rafael Freitas sem "férias"', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const resposta = page.waitForResponse((r) => r.url().endsWith(`/api/motoristas/${ROGERIO}`));
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  const corpo = await (await resposta).json();
  await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText(/Cadastros\s*›\s*Motoristas\s*›\s*Rogério Campos/);
  await expect(page.locator('.identidade .rotulo')).toHaveText('Motorista');
  await expect(page.getByRole('heading', { level: 1, name: 'Rogério Campos' })).toBeVisible();
  await expect(page.locator('.identidade .linha')).toHaveText('CNH categoria D · admissão em 24/09/2012');
  // 011b (RN-3): o texto neutro da 013a (RN-23) deu lugar ao estado calculado pelos documentos.
  await expect(page.locator('.quadro')).toHaveText(
    /Não pode dirigir por documento vencido: exame toxicológico \(venceu em 05\/10\/2026\)\./,
  );
  await expect(page.locator('.topo .situacao')).toHaveText('■Não pode dirigir');
  const dados = page.locator('dl.dados');
  const valor = (rotulo: string) => dados.locator('div', { has: page.locator('dt', { hasText: new RegExp(`^${rotulo}$`) }) }).locator('dd');
  await expect(valor('Nome')).toHaveText('Rogério Campos');
  await expect(valor('CPF').locator('.valor')).toHaveText('***.339.907-**');
  await expect(valor('Telefone')).toHaveText('(31) 90000-1009');
  await expect(valor('Número da CNH').locator('.valor')).toHaveText('*******4535');
  await expect(valor('Categoria da CNH')).toHaveText('D');
  await expect(valor('Admissão')).toHaveText('24/09/2012');
  // Ordem da grade (RN-24).
  expect((await dados.locator('dt').allTextContents()).map((t) => t.trim())).toEqual([
    'Nome',
    'CPF',
    'Telefone',
    'Número da CNH',
    'Categoria da CNH',
    'Admissão',
  ]);
  const texto = (await page.locator('main').textContent()) ?? '';
  // 011b: "Não pode ser escalado" foi trocado por "Não pode dirigir" (P-1); a validade fica na aba Documentos.
  for (const proibido of ['Não pode ser escalado', 'Validade', 'validade:']) {
    expect(texto).not.toContain(proibido);
  }
  expect(JSON.stringify(corpo)).not.toMatch(/00933990731|009\.339\.907-31|00000094535/);
  expect(Object.keys(corpo).sort()).toEqual(
    [
      'admissao',
      'ativo',
      'cnhCategoria',
      'cnhNumeroMascarado',
      'cpfMascarado',
      'desativadoEm',
      'id',
      'motivoDesativacao',
      'nome',
      'situacaoDocumental',
      'telefone',
      'versao',
    ].sort(),
  );

  const rafael = idDoMotorista('Rafael Freitas');
  await page.goto(`/cadastros/motoristas/${rafael}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Rafael Freitas' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/férias/i);
});

test('013a CA-14: link direto em aba nova; id inexistente e id malformado', async ({ page, context }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  const aba = await context.newPage();
  await aba.goto(`/cadastros/motoristas/${ROGERIO}`);
  await expect(aba.getByRole('heading', { level: 1, name: 'Rogério Campos' })).toBeVisible();

  await aba.goto('/cadastros/motoristas/00000000-0000-0000-0000-000000000000');
  await expect(aba.getByText('Motorista não encontrado.')).toBeVisible();
  await expect(aba.getByRole('button', { name: 'Voltar para motoristas' })).toBeVisible();
  const r = await api(aba, 'GET', '/api/motoristas/00000000-0000-0000-0000-000000000000');
  expect(r.status()).toBe(404);
  expect((await r.json()).title).toBe('Motorista não encontrado.');
  await aba.getByRole('button', { name: 'Voltar para motoristas' }).click();
  await expect(aba).toHaveURL(/\/cadastros\/motoristas$/);
});

test('013a CA-16 e CA-20: o diretor mostra o CPF; cada "Mostrar" registra uma leitura sem valor; no-store', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  const antes = contarHistorico(ROGERIO, 'leitura');

  const resposta = page.waitForResponse((r) => r.url().endsWith('/mostrar/cpf'));
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  const r = await resposta;
  expect(r.headers()['cache-control']).toContain('no-store');
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ocultar CPF' })).toHaveText('Ocultar');
  expect(contarHistorico(ROGERIO, 'leitura')).toBe(antes + 1);
  const [autor, quando, campo, motivo] = sql(`
    select autor_nome, to_char(ocorrido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'), alteracoes::text,
           coalesce(motivo, '')
      from movia.historico where registro_id = '${ROGERIO}' and operacao = 'leitura'
     order by sequencia desc limit 1`).split('|');
  expect(autor).toBe('Sr. Lessa');
  expect(quando).toBe(HOJE);
  expect(JSON.parse(campo)).toEqual([{ campo: 'cpf', antes: null, depois: null, sensivel: true }]);
  expect(motivo).toBe('');

  await page.getByRole('button', { name: 'Ocultar CPF' }).click();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await page.waitForTimeout(1000);
  expect(contarHistorico(ROGERIO, 'leitura')).toBe(antes + 1);

  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  expect(contarHistorico(ROGERIO, 'leitura')).toBe(antes + 2);
});

test('013a CA-17: a administrativa mostra o número da CNH', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  await page.getByRole('button', { name: 'Mostrar número da CNH' }).click();
  await expect(page.getByText('00000094535')).toBeVisible();
  const [autor, campo] = sql(`
    select autor_nome, alteracoes::text from movia.historico
     where registro_id = '${ROGERIO}' and operacao = 'leitura' order by sequencia desc limit 1`).split('|');
  expect(autor).toBe('Patrícia Moura');
  expect(JSON.parse(campo)[0]).toMatchObject({ campo: 'cnhNumero', sensivel: true, antes: null, depois: null });
});

test('013a CA-18: o tráfego vê a ficha e mostra o CPF, com a leitura registrada', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await abrirMotoristas(page);
  await page.getByLabel('Buscar por nome ou telefone').fill('1009');
  await page.locator('tbody tr').first().click();
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('009.339.907-31')).toBeVisible();
  expect(
    sql(`select autor_nome from movia.historico where registro_id = '${ROGERIO}' and operacao = 'leitura'
          order by sequencia desc limit 1`),
  ).toBe('Júlio Ramos');
});

test('013a CA-19 (tela): se o "mostrar" falha, o campo continua mascarado e aparece a mensagem', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  await page.route('**/mostrar/cpf', (rota) => rota.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'Mostrar CPF' }).click();
  await expect(page.getByText('Não foi possível mostrar agora. Tente de novo.')).toBeVisible();
  await expect(page.getByText('***.339.907-**')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mostrar CPF' })).toBeVisible();
});

test('013a CA-20: nenhuma entrada do histórico contém CPF ou CNH completos', async () => {
  const achados = sql(`
    select count(*) from movia.historico
     where alteracoes::text ~ '00933990731|009\\.339\\.907-31|00000094535'
        or coalesce(detalhe::text, '') ~ '00933990731|00000094535'
        or coalesce(motivo, '') ~ '00933990731|00000094535'`);
  expect(achados).toBe('0');
});

test('013a isolamento: um admin na Expresso Vale Sereno não lê, não lista e não mostra motoristas da Irmãos Lessa', async ({ page }) => {
  const leiturasAntes = Number(sql(`select count(*) from movia.historico where operacao = 'leitura'`));
  await entrar(page, 'equipe.movia@exemplo.com.br', 'Expresso Vale Sereno');
  const lista = await api(page, 'GET', '/api/motoristas');
  expect(lista.status()).toBe(200);
  expect(await lista.json()).toEqual([]);
  for (const [metodo, caminho] of [
    ['GET', `/api/motoristas/${ROGERIO}`],
    ['POST', `/api/motoristas/${ROGERIO}/mostrar/cpf`],
    ['POST', `/api/motoristas/${ROGERIO}/mostrar/cnh`],
  ] as const) {
    const r = await api(page, metodo, caminho, metodo === 'POST' ? {} : undefined);
    expect(r.status(), caminho).toBe(404);
    expect(await r.text()).not.toContain('Rogério');
  }
  await page.goto(`/cadastros/motoristas/${ROGERIO}`);
  await expect(page.getByText('Motorista não encontrado.')).toBeVisible();
  expect(Number(sql(`select count(*) from movia.historico where operacao = 'leitura'`))).toBe(leiturasAntes);
  expect(sql(`select count(*) from movia.historico where empresa_id = '${EVS}' and entidade = 'motorista'`)).toBe('0');
});
