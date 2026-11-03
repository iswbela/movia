import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demandas 018a e 032a, ponta a ponta com o seed: as viagens entram com as datas relativas a hoje
 * (plano acelerado, seção 4), então os números são os da massa em qualquer dia, e as datas mudam.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

// Telas mais pesadas que as outras (gráficos e 1.614 viagens na aba): mais tempo numa máquina ocupada.
test.describe.configure({ timeout: 90_000 });

const linhas = (page: Page) => page.locator('.linha.clicavel');
const valoresDosIndicadores = (page: Page) => page.locator('.valor-do-indicador');
const busca = (page: Page) => page.getByRole('searchbox', { name: /Buscar por nº/ });

test('032a CA-1, CA-2 e CA-5: o diretor abre Viagens em "Últimos 7 dias", com os indicadores, o gráfico e a tabela', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Viagens', exact: true })
    .click();
  await expect(page).toHaveURL(/\/viagens$/);
  await expect(page.locator('.aba.ativa')).toHaveText('Já aconteceram');
  await expect(page.locator('.atalho.marcado')).toHaveText('Últimos 7 dias');
  await expect(page.locator('.botao-filtros')).toHaveText(/^\s*Filtros\s*▾\s*$/);
  // CA-5: as 272 de D−6 a D−1 mais as 10 concluídas de hoje.
  await expect(valoresDosIndicadores(page)).toHaveText(['282', '98,6%', '4', '0', '0']);
  await expect(page.locator('.apoio-do-indicador').first()).toHaveText('de 282 (100%)');
  await expect(page.locator('.titulo-da-tabela h2')).toHaveText('Viagens que já aconteceram');
  await expect(page.locator('.total')).toHaveText(/^282 viagens · \d{2}\/\d{2} a \d{2}\/\d{2}$/);
  await expect(page.locator('mv-paginacao')).toContainText('1–20 de 282');
  await expect(page.locator('mv-paginacao')).toContainText('Página 1 de 15');
  await expect(page.locator('.achado')).toHaveCount(0);
  // A primeira linha é uma das concluídas de hoje, sem o "⋯" (RN-17).
  const hoje = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
  });
  await expect(linhas(page).first().locator('.data')).toContainText(hoje);
  await expect(linhas(page).first().locator('.mais')).toHaveCount(0);

  // CA-2: 7 colunas; a de D−6 tem 52 viagens, 2 atrasadas; clicar mostra só aquele dia.
  const colunas = page.locator('.por-dia .coluna');
  await expect(colunas).toHaveCount(7);
  await expect(colunas.first()).toHaveAttribute(
    'title',
    /^\S+ \d{2}\/\d{2}: 52 viagens · 50 no horário · 2 atrasadas · clique para ver o dia$/,
  );
  await expect(colunas.last()).toHaveAttribute(
    'title',
    /: 10 viagens · 8 no horário · 2 atrasadas · /,
  );
  await expect(page.locator('.por-dia .rotulo-da-coluna').first()).toHaveClass(/com-falha/);
  await colunas.first().click();
  await expect(page).toHaveURL(/periodo=personalizado/);
  await expect(page.locator('.atalho.marcado')).toHaveText('Personalizado');
  await expect(page.locator('.total')).toHaveText(/^52 viagens · \S+ \d{2}\/\d{2}$/);
  await expect(page.locator('.datas input')).toHaveCount(2);
});

test('032a CA-6 e CA-7: Hoje com os indicadores, os 53 traços, a linha da 007 e o traço que abre a viagem', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/viagens?aba=hoje');
  await expect(valoresDosIndicadores(page)).toHaveText(['53', '10', '4', '39', '2']);
  await expect(page.locator('.periodo')).toHaveCount(0);
  await expect(page.locator('.total')).toHaveText(/^53 viagens · \S+ \d{2}\/\d{2}$/);
  await expect(page.locator('.traco')).toHaveCount(53);
  await expect(page.locator('.traco.no-horario')).toHaveCount(8);
  await expect(page.locator('.traco.atrasada')).toHaveCount(2);
  await expect(page.locator('.traco.em-andamento')).toHaveCount(4);
  await expect(page.locator('.traco.programada')).toHaveCount(39);
  const t007 = page.locator('.traco[title^="007 "]');
  await expect(t007).toHaveAttribute('title', '007 · 05:10 · linha 302 · Vinícius Lima · atrasada');

  const v007 = page.getByRole('row', { name: 'Abrir a viagem 007' });
  await expect(v007.locator('[role="cell"]')).toHaveText([
    '007',
    /^\d{2}\/\d{2}\s*\S+$/,
    '05:10 → 05:10',
    /^Metalúrgica Ferrovale\s*302 · .+$/,
    '1º · ida',
    '1009 → 1007',
    'Vinícius Lima',
    '32 / 36',
    '!atrasada',
    '+41 min',
    '',
  ]);
  await expect(v007.locator('.icone-problema')).toHaveCount(1);

  await t007.click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}\?aba=hoje$/);
  const painel = page.locator('.painel');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Viagem 007');
  // 032b: os trechos viram cartões, e os pontos, etapas da linha do tempo.
  await expect(painel.locator('.cartao')).toHaveCount(3);
  await expect(painel.locator('.cartao').first()).toContainText('Quebrou no ponto 2');
  await expect(painel.locator('.etapa')).toHaveCount(7);
  await painel.getByRole('button', { name: 'Fechar' }).click();
  await expect(page).toHaveURL(/\/viagens\?aba=hoje$/);

  await page.getByRole('button', { name: /^Em andamento/ }).click();
  await expect(linhas(page)).toHaveCount(4);
  await expect(page.locator('.filtro-ativo')).toHaveText(['Status: em andamento×']);
});

test('032a CA-9: Marcadas em "Próximos 7 dias", com 308 viagens e 14 colunas', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/viagens?aba=marcadas');
  await expect(page.locator('.atalho.marcado')).toHaveText('Próximos 7 dias');
  await expect(valoresDosIndicadores(page)).toHaveText(['308', '0', '0']);
  await expect(page.locator('.apoio-do-indicador').last()).toHaveText('tudo definido');
  await expect(page.locator('.colunas.marcadas .coluna')).toHaveCount(14);
  await expect(page.locator('.colunas.marcadas .coluna.fora')).toHaveCount(7);
  await expect(page.locator('.colunas.marcadas .total-da-coluna')).toHaveText([
    '52',
    '52',
    '52',
    '36',
    '28',
    '36',
    '52',
    '0',
    '0',
    '0',
    '0',
    '0',
    '0',
    '0',
  ]);
  await expect(page.locator('.total')).toHaveText(/^308 viagens · /);
  const primeira = linhas(page).first();
  await expect(primeira.locator('.numero')).toHaveText('001');
  await expect(primeira.locator('.saida')).toHaveText('04:15 → —');
  await expect(primeira.locator('.nome-da-linha')).toHaveText(/^202 · /);
  await expect(primeira.locator('.turno')).toHaveText('1º · ida');
  await expect(primeira.locator('.status-viagem')).toHaveText('○programada');
});

test('032a CA-11, CA-12, CA-13 e CA-15: filtros, pílulas, busca, endereço e ordenação na aba Hoje', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/viagens?aba=hoje');
  await expect(valoresDosIndicadores(page).first()).toHaveText('53');

  await page.locator('.botao-filtros').click();
  await expect(page.locator('.botao-filtros')).toHaveText(/Filtros\s*▴/);
  await expect(page.locator('mv-chip-de-filtro .chip')).toHaveText([
    /Cliente/,
    /Linha/,
    /Turno/,
    /Sentido/,
    /Tipo/,
    /Status/,
    /Motorista/,
    /Ônibus/,
  ]);
  await page.locator('mv-chip-de-filtro .chip', { hasText: 'Cliente' }).click();
  await page.locator('.cdk-overlay-container .opcao', { hasText: 'Mineração Pedra Alta' }).click();
  await page.locator('.cdk-overlay-container').getByRole('button', { name: 'Pronto' }).click();
  await page.getByRole('switch', { name: 'Só com problema' }).click();
  await expect(page.locator('.filtro-ativo')).toHaveText([
    'Cliente: Mineração Pedra Alta×',
    'Só com problema×',
  ]);
  await expect(page.locator('.botao-filtros')).toHaveText(/Filtros\s*2\s*▴/);
  await expect(linhas(page).locator('.numero')).toHaveText(['004']);
  await page.locator('.botao-filtros').click();
  await expect(page.locator('.filtro-ativo')).toHaveCount(2);
  await page.locator('.ativos').getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('.total')).toHaveText(/^53 viagens/);

  // CA-12: a busca não olha os trechos (a 007 passou pelo 1009, mas terminou no 1007).
  await busca(page).fill('1009');
  await expect(linhas(page).locator('.numero')).toHaveText(['031', '034', '051']);
  await expect(page.locator('.filtro-ativo')).toHaveText(['Busca: “1009”×']);
  await busca(page).fill('9999');
  await expect(page.locator('.sem-resultado p')).toHaveText('Nenhuma viagem com esses filtros');
  await page.locator('.sem-resultado').getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('.total')).toHaveText(/^53 viagens/);

  // CA-15
  const atraso = page.getByRole('button', { name: /^Atraso/ });
  await atraso.click();
  await expect(linhas(page).locator('.numero').nth(0)).toHaveText('007');
  await expect(linhas(page).locator('.numero').nth(1)).toHaveText('004');
  await expect(atraso).toHaveText(/Atraso\s*↓/);
  await atraso.click();
  await expect(atraso).toHaveText(/Atraso\s*↑/);
  await expect(linhas(page).locator('.numero').first()).not.toHaveText('007');

  // CA-13
  await page.goto('/viagens?aba=hoje&turno=ADM&sentido=volta');
  await expect(page.locator('.filtro-ativo')).toHaveText(['Turno: ADM×', 'Sentido: volta×']);
});

test('032a CA-16: o administrativo vê a lista inteira, sem "Nova viagem"', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/viagens');
  await expect(valoresDosIndicadores(page)).toHaveText(['282', '98,6%', '4', '0', '0']);
  await expect(page.locator('.por-dia .coluna')).toHaveCount(7);
  await expect(page.locator('.botao-filtros')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova viagem' })).toHaveCount(0);
});

test('032a CA-18: na outra empresa, "Já aconteceram" vazia com os indicadores em 0 e "—"', async ({
  page,
}) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await empresas.getByText('Expresso Vale Sereno').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.goto('/viagens');
  await expect(page.locator('.sem-resultado')).toHaveText('Nenhuma viagem registrada.');
  await expect(valoresDosIndicadores(page)).toHaveText(['0', '—', '0', '0', '0']);
});

test('018a CA-7 e 031 RN-7: o cartão "Viagens" leva às Viagens e o quadro conta as do dia; as atrasadas são a 004 e a 007', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // Início no layout de painel: o cartão mostra as em andamento e o quadro conta as do dia.
  const quadro = page.locator('.quadro', {
    has: page.getByRole('heading', { name: 'Viagens de hoje' }),
  });
  await expect(quadro.locator('.contador')).toContainText(['10 concluídas', '4 em andamento']);
  const cartao = page.locator('.cartao[data-chave="viagens"]');
  await expect(cartao.locator('.numero')).toHaveText('4');
  await expect(cartao.locator('.descricao')).toHaveText('em andamento');
  await cartao.click();
  await expect(page).toHaveURL(/\/viagens$/);
  // 032a CA-13: com a pílula do filtro.
  await page.goto('/viagens?aba=hoje&problema=atraso');
  await expect(page.locator('.linha.clicavel .numero')).toHaveText(['004', '007']);
  await expect(page.locator('.filtro-ativo')).toHaveText(['Atraso acima da tolerância×']);
});

test('018a CA-5: a manutenção não vê o item Viagens', async ({ page }) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toContainText('Início');
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Viagens', exact: true }),
  ).toHaveCount(0);
});

test('018b CA-1 e CA-3, 032a CA-8 e 032b CA-11: o diretor cancela a 053 pelo rodapé do painel, desfaz no aviso, e o histórico registra os dois', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // A 053 fica na 3ª página da aba Hoje: a busca pelo nº a traz para a primeira.
  await page.goto('/viagens?aba=hoje&q=053');
  const v053 = page.getByRole('row', { name: 'Abrir a viagem 053' });
  // A massa grava a 053 na volta (o CA-7 da 032a diz "ida"; vale a massa).
  await expect(v053.locator('.turno')).toHaveText('ADM · volta · extra');
  // 032a, RN-17: sem o "⋯" na linha; as ações ficam no rodapé do painel (032b, RN-8).
  await expect(v053.locator('.mais')).toHaveCount(0);
  await v053.click();
  const acoes = page.locator('.painel .rodape button');
  await expect(acoes).toHaveText([
    'Editar',
    'Cancelar viagem',
    'Marcar como não realizada',
    'Excluir',
  ]);
  await acoes.filter({ hasText: 'Cancelar viagem' }).click();

  const modal = page.locator('mv-modal-da-viagem');
  await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
    /^Cancelar a viagem 053 de \d{2}\/\d{2}\?$/,
  );
  await expect(modal.getByRole('button', { name: 'Cliente cancelou' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await modal.getByRole('button', { name: 'Outro' }).click();
  await expect(modal.getByRole('button', { name: 'Cancelar viagem' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Cliente cancelou' }).click();
  await modal.getByRole('button', { name: 'Cancelar viagem' }).click();

  const aviso = page.locator('mv-avisos .aviso');
  await expect(aviso).toContainText('Viagem 053 cancelada · cliente cancelou · continua na lista');
  await expect(v053.locator('.status-viagem')).toHaveText('⊘cancelada');
  await expect(page.locator('.painel .titulo .pilula').first()).toHaveText('⊘cancelada');
  await expect(page.locator('.painel .rodape')).toHaveCount(0);
  await busca(page).fill('');
  await expect(page.locator('.apoio-do-indicador').first()).toHaveText(/ · 1 cancelada$/);
  await expect(valoresDosIndicadores(page)).toHaveText(['52', '10', '4', '38', '2']);
  await expect(page.locator('.traco')).toHaveCount(52);

  // Desfazer volta a viagem a programada; a demonstração continua igual para os outros testes.
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect(aviso).toHaveText(/Desfeito\./);
  await busca(page).fill('053');
  await expect(v053.locator('.status-viagem')).toHaveText('○programada');

  const historico = page.locator('.painel .historico');
  await expect(historico.locator('.o-que')).toHaveText([
    'Desfez o cancelamento',
    'Cancelou a viagem (Cliente cancelou)',
  ]);
  await expect(historico).toContainText('Status: Cancelada → Programada');
});

test('032b CA-1: o painel da 007 com a linha do tempo, os cartões, os fatos e os problemas', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/viagens?aba=hoje&q=007');
  await page.getByRole('row', { name: 'Abrir a viagem 007' }).click();
  const painel = page.locator('.painel');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Viagem 007');
  await expect(painel.locator('.dia')).toHaveText(/^[A-Z][a-zçá]{2} \d{2}\/\d{2}\/\d{4}$/);
  await expect(painel.locator('.titulo .pilula')).toHaveText(['!atrasada', '41 min de atraso']);
  await expect(painel.locator('.linha-da-viagem')).toHaveText(
    'Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida',
  );
  await expect(painel.locator('.etapa .texto b')).toContainText([
    'Saída',
    'Ônibus 1009 deixou a viagem',
    'Ônibus 1007 assume',
    'Chegada',
  ]);
  await expect(painel.locator('.etapa.ultima .descricao')).toContainText(
    'prevista 05:50, real 06:31 (+41 min)',
  );
  await expect(painel.locator('.cartao').last()).toContainText(
    'Vinícius Lima · CNH D · documentos em dia',
  );
  await expect(painel.locator('.fatos')).toContainText('32 de 36 embarcados');
  await expect(painel.locator('.fatos')).toContainText('23 km (7 no 1009 e 16 no 1007)');
  await expect(painel.locator('.fatos')).toContainText('Sílvia Rangel · Metalúrgica Ferrovale');
  await expect(painel.locator('.caixa-de-problema').first()).toContainText('Atraso de 41 min');
  await expect(painel.locator('.caixa-de-problema.ocorrencia a')).toHaveText(['OC-0405']);
  await expect(painel.locator('.rodape button')).toHaveText([
    'Editar',
    'Marcar como não realizada',
    'Excluir',
  ]);
  await expect(painel).not.toContainText('Contrato e linha');
});

test('032b CA-4 e CA-5, 018d CA-2 e CA-3 e 032a CA-10: o tráfego marca uma extra para amanhã pelos cartões e desfaz no aviso', async ({
  page,
}) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/viagens?aba=hoje');
  await page.getByRole('button', { name: 'Nova viagem' }).click();

  const painel = page.locator('mv-painel-de-edicao');
  await expect(painel.getByRole('heading', { level: 2 })).toHaveText('Nova viagem');
  await expect(painel.locator('.rodape .dica')).toHaveText(
    'Falta o cliente, a linha, a data e o horário.',
  );
  await expect(painel.getByRole('button', { name: 'Salvar viagem' })).toBeDisabled();
  const amanha = new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  const cliente = painel.getByRole('group', { name: 'Cliente' });
  await cliente.getByRole('button', { name: 'Atlas Log' }).first().click();
  await painel.getByRole('group', { name: 'Linha' }).getByRole('button', { name: '402' }).click();
  await expect(painel.locator('[aria-labelledby="mv-rotulo-linha"] .nota')).toHaveText(
    'Contagem (Centro) → CD Atlas · 11 km · 25 min',
  );
  await painel.getByLabel('Data').fill(amanha);
  await painel.getByLabel('Saída').fill('17:50');
  await painel.getByRole('button', { name: 'Volta' }).click();
  await painel.getByLabel('Passageiros previstos').fill('12');
  await expect(painel.locator('.chegada')).toHaveText(
    /^Chega às 18:15 · a linha 402 leva 25 min · /,
  );

  const onibus = painel.getByRole('group', { name: 'Ônibus' });
  const van = onibus.locator('.cartao', { hasText: 'Van 1018' });
  await expect(van).toContainText('16 lug. · 2024 · livre, docs em dia');
  await expect(onibus.locator('.indisponiveis')).toContainText('1009 — na oficina');
  await expect(onibus.locator('.indisponiveis')).toContainText('1016 — já está na volta das 18:05');
  const motorista = painel.getByRole('group', { name: 'Motorista' });
  const anderson = motorista.locator('.cartao', { hasText: 'Anderson Rodrigues' });
  await expect(anderson).toContainText('CNH D · livre neste horário');
  await expect(motorista.locator('.indisponiveis')).toContainText(
    'Rogério Campos — exame toxicológico vencido',
  );
  await van.click();
  // Clicar de novo no cartão marcado desmarca: o motorista fica "a definir".
  await anderson.click();
  await anderson.click();
  await expect(anderson).not.toHaveClass(/marcado/);
  await painel.getByRole('button', { name: 'Salvar viagem' }).click();

  const confirmacao = painel.locator('.confirmacao');
  await expect(confirmacao.getByRole('heading')).toHaveText('Marcar a viagem extra?');
  await expect(confirmacao.locator('.linha').first()).toContainText(
    '· linha 402 · Contagem (Centro) → CD Atlas · ',
  );
  await expect(confirmacao.locator('.linha').first()).toContainText(
    ', 17:50 → 18:15 · 1018 · motorista a definir',
  );
  await confirmacao.getByRole('button', { name: 'Confirmar e salvar' }).click();

  // RN-12: a lista vai para Marcadas, em "Amanhã", sem filtros, com a nova destacada.
  await expect(page).toHaveURL(/\/viagens\?aba=marcadas&periodo=amanha$/);
  const aviso = page.locator('mv-avisos .aviso');
  await expect(aviso).toContainText(/✓ Viagem \d{3} marcada para [a-zá]{3} \d{2}\/\d{2}/);
  const numero = (await aviso.textContent())!.match(/Viagem (\d{3})/)![1];
  const nova = page.getByRole('row', { name: `Abrir a viagem ${numero}` });
  await expect(nova).toHaveClass(/destacada/);
  await expect(nova.locator('.selo-nova')).toHaveText('nova');
  // 032a CA-10: o indicador conta a nova sem motorista.
  const sem = page.getByRole('button', { name: /^Sem motorista ou ônibus definido/ });
  await expect(sem.locator('.valor-do-indicador')).toHaveText('1');

  // 018d CA-3: "Desfazer" exclui como criada por engano, e a demonstração continua igual.
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect(aviso).toHaveText(/Desfeito\./);
  await expect(nova).toHaveCount(0);
});
