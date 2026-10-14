import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

/**
 * Demanda 015a, ponta a ponta com o seed: as viagens e as ausências entram com as datas relativas a
 * hoje (plano acelerado, seção 4); os documentos têm datas fixas, então outros conflitos podem surgir
 * com o passar dos dias (ex.: o seguro do 1003 a partir de 16/10/2026). Por isso o teste confere os
 * conflitos da massa sem contar o total.
 */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

test('015a CA-7, CA-1, CA-2 e CA-4: do Início à escala, a 012 selecionada e os livres', async ({
  page,
}) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  // 031, RN-10: a sobreposição vira uma linha das Notificações.
  const horario = page.locator('#notificacoes a.notificacao', {
    hasText: 'Viagem extra em conflito',
  });
  await expect(horario).toContainText(
    'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo',
  );

  // 015b, RN-13: quem troca vê "Resolver na escala".
  await expect(horario).toHaveAttribute('title', 'Resolver na escala');
  await horario.click();
  await expect(page).toHaveURL(/\/escala$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem dirige o quê hoje');
  await expect(page.locator('.bloco')).toHaveCount(53);
  await expect(page.locator('.fileira')).toHaveCount(12);
  await expect(page.locator('.contador').first()).toHaveText('53 viagens');

  const alertas = page.locator('.alerta-da-escala');
  await expect(alertas.filter({ hasText: 'Rogério Campos não pode dirigir' })).toContainText(
    '012 (06:05, em andamento) e 042 (21:05)',
  );
  await expect(alertas.filter({ hasText: 'Paulo Barbosa' })).toContainText(
    '053 (extra, 17:40–18:20) e 037 (18:05–18:30)',
  );
  await expect(page.locator('.bloco[data-numero="053"]')).toHaveClass(/conflito/);

  await page.locator('.bloco[data-numero="012"]').click();
  const selecionada = page.locator('.selecionada');
  await expect(selecionada).toContainText('Motorista Rogério Campos · Veículo 1003');

  const livres = page.locator('[aria-label="Livres agora"]');
  await expect(livres).toContainText('Adriano Gomes');
  await expect(page.locator('[aria-label="Fora hoje"]')).toContainText('Rafael Freitas');

  await selecionada.getByRole('link', { name: 'Ver viagem' }).click();
  await expect(page).toHaveURL(/\/viagens\/[0-9a-f-]{36}$/);
});

test('015a CA-5: a manutenção não vê o item Escala do dia e a tela diz "Acesso não autorizado"', async ({
  page,
}) => {
  await entrar(page, 'edson.pires@exemplo.com.br');
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('button', { name: /Operação/ })
    .click();
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Ocorrências' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Menu principal' })
      .getByRole('link', { name: 'Escala do dia' }),
  ).toHaveCount(0);

  await page.goto('/escala');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acesso não autorizado');
});

test('015b CA-1 e CA-4: a sugestão do 1009 com a confirmação e a lista de quem pode substituir na 042', async ({
  page,
}) => {
  // Sem confirmar nada: as trocas ficam gravadas até a virada do dia e mudariam os outros testes.
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/escala');
  const do1009 = page.locator('.alerta-da-escala', { hasText: 'Ônibus 1009 está na oficina' });
  await expect(do1009.locator('.sugestao')).toContainText('Trocar pelo ônibus 1007');
  await do1009.getByRole('button', { name: 'Aplicar sugestão nas 3 viagens' }).click();
  const modal = page.locator('mv-modal-da-troca');
  await expect(modal.getByRole('heading', { level: 2 })).toHaveText(
    'Trocar o 1009 pelo 1007 nas 3 viagens?',
  );
  await expect(modal).toContainText('031 (14:10, Bruno Carvalho)');
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);

  await page.locator('.bloco[data-numero="042"]').click();
  await page.locator('.selecionada').getByRole('button', { name: 'Trocar motorista' }).click();
  await expect(modal.getByLabel('Podem substituir').locator('.candidato').first()).toContainText(
    'Adriano Gomes',
  );
  await expect(modal.getByLabel('Podem substituir').locator('.selo').first()).toHaveText(
    'Sugerido',
  );
  await expect(modal.getByLabel('Não podem')).toContainText('Folga');
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.bloco[data-numero="031"]')).toContainText('1009');
});

test('015b CA-7: o administrativo vê a sugestão sem "Aplicar sugestão"', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/escala');
  const do1009 = page.locator('.alerta-da-escala', { hasText: 'Ônibus 1009 está na oficina' });
  // 036 CA-6: sem ação, o cartão é cinza e a sugestão vai no rodapé.
  await expect(do1009).toHaveClass(/sem-acao/);
  await expect(do1009.locator('.rodape-do-alerta')).toContainText('Trocar pelo ônibus 1007');
  await expect(page.getByRole('button', { name: /Aplicar sugestão/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Livres agora' })).toBeVisible();
});

test('015c CA-9: sem alteração, "Enviar alterações" fica desabilitado com a dica', async ({
  page,
}) => {
  // Sem trocar nem marcar nada: o envio não se desfaz e mudaria os outros testes do dia.
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/escala');
  const enviar = page.getByRole('button', { name: 'Enviar alterações' });
  await expect(enviar).toHaveAttribute('aria-disabled', 'true');
  await expect(enviar).toHaveAttribute('title', 'Nenhuma alteração para enviar');
  await expect(page.locator('.nao-enviadas')).toHaveCount(0);
});

test('015c CA-7: o administrativo não vê "Enviar alterações"', async ({ page }) => {
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/escala');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem dirige o quê hoje');
  await expect(page.getByRole('button', { name: /Enviar alterações/ })).toHaveCount(0);
});

test('036 CA-1, CA-2, CA-5 e CA-9: cabeçalho, chips, blocos, balão, legenda, alertas e Livres agora como no design', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/escala');

  // CA-1
  await expect(page.locator('.subtitulo')).toHaveText('Operação · Escala do dia');
  await expect(page.locator('.capsula-do-dia .dia')).toHaveText(/^Hoje · \S{3} \d\d\/\d\d$/);
  const enviar = page.getByRole('button', { name: 'Enviar alterações' });
  await expect(enviar).toHaveAttribute('aria-disabled', 'true');
  await expect(enviar).toHaveCSS('background-color', 'rgb(240, 241, 243)');
  await expect(enviar).toHaveCSS('color', 'rgb(176, 175, 173)');
  await expect(page.locator('.contador').first()).toHaveText('53 viagens');
  await expect(page.locator('.contador.alertas')).toHaveText(/^\d+ alertas?$/);
  await expect(page.locator('.contador.alertas')).toHaveCSS(
    'background-color',
    'rgb(255, 245, 234)',
  );
  await expect(page.locator('main')).not.toContainText('Amanhã');
  await expect(page.locator('main')).not.toContainText('bloqueantes');

  // CA-2
  await expect(page.locator('.fileira').first()).toHaveCSS('height', '50px');
  await expect(page.locator('.bloco').first()).toHaveCSS('height', '32px');
  await expect(page.locator('.bloco').first()).toHaveCSS('font-size', '11px');
  await expect(page.locator('.agora-rotulo')).toHaveText(/^agora \d\d:\d\d$/);
  const v007 = page.locator('.bloco[data-numero="007"]');
  await expect(v007.locator('.linha-1')).toHaveText('+41min 1007');
  await expect(v007.locator('.linha-2')).toHaveText('ida 1º');
  const v012 = page.locator('.bloco[data-numero="012"]');
  await expect(v012.locator('.linha-1')).toHaveText('! 1003');
  await expect(v012.locator('.linha-2')).toHaveText('volta C');
  await expect(v012).toHaveAttribute(
    'title',
    'Viagem 012 · linha 103 · volta C\n06:05–06:50\nRogério Campos · 1003\nvencido · documento',
  );
  const v053 = page.locator('.bloco[data-numero="053"]');
  await expect(v053.locator('.linha-1')).toHaveText('! 1016');
  // Na massa, a extra 053 é de volta (no design, "E · ida").
  await expect(v053.locator('.linha-2')).toHaveText('E · volta');
  await expect(page.locator('.bloco .linha-2', { hasText: 'Diu.' }).first()).toBeVisible();
  await expect(page.locator('.legenda > span:not(.dica)')).toHaveText([
    'concluída',
    'em andamento',
    'programada',
    'alerta',
    'alterado, não enviado',
  ]);
  await expect(page.locator('.legenda .dica')).toHaveText(
    'E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes e trocar',
  );

  // CA-5
  const alertas = page.locator('.alerta-da-escala');
  const doRogerio = alertas.filter({ hasText: 'Rogério Campos não pode dirigir' });
  await expect(doRogerio.locator('.rotulo-do-alerta')).toHaveText('Vencido · documento');
  await expect(doRogerio).toHaveClass(/com-acao/);
  await expect(doRogerio.locator('.texto-do-alerta b')).toHaveText(['Rogério Campos', '2 viagens']);
  await expect(doRogerio.locator('.sugestao')).toHaveText(
    'Sugestão — Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.',
  );
  await expect(doRogerio.getByRole('button', { name: 'Afastar após a chegada' })).toBeVisible();
  const do1009 = alertas.filter({ hasText: 'Ônibus 1009 está na oficina' });
  await expect(do1009.locator('.rotulo-do-alerta')).toHaveText('Alerta · veículo indisponível');
  await expect(do1009.locator('.texto-do-alerta .numero-da-viagem')).toHaveText([
    '031',
    '034',
    '051',
  ]);
  await expect(do1009.locator('.aplicar')).toHaveText('Aplicar sugestão nas 3 viagens');
  await expect(do1009.locator('.aplicar')).toHaveCSS('background-color', 'rgb(225, 29, 46)');
  const doPaulo = alertas.filter({ hasText: 'Paulo Barbosa e a van 1016' });
  await expect(doPaulo.locator('.rotulo-do-alerta')).toHaveText('Alerta · sobreposição de horário');
  await expect(page.locator('.viagens-do-alerta')).toHaveCount(0);
  await do1009.getByRole('button', { name: 'Mostrar a viagem 034 no quadro' }).click();
  await expect(page.locator('.bloco[data-numero="034"]')).toHaveClass(/selecionado/);

  // CA-4: a 042 com as três pílulas, sem texto de conflito.
  await page.locator('.bloco[data-numero="042"]').click();
  const selecionada = page.locator('.selecionada');
  await expect(selecionada.locator('.titulo-da-viagem')).toHaveText('Viagem 042 · ida · turno C');
  await expect(selecionada.locator('.dados-da-viagem')).toContainText(
    'Linha 103 — Nova Lima (Centro) → Mina',
  );
  await expect(selecionada.locator('.dados-da-viagem')).toContainText('21:05 → 21:50');
  await expect(selecionada.locator('.botao-pilula')).toHaveText([
    'Trocar motorista',
    'Trocar veículo',
    'Ver viagem',
  ]);

  // CA-9
  await expect(page.locator('.contagem-dos-livres')).toHaveText(/^11 veículos · \d+ motoristas$/);
  const livres = page.locator('[aria-label="Livres agora"] > li');
  await expect(livres.nth(0)).toContainText('1007');
  await expect(livres.nth(0)).toContainText('ônibus · 46 lug. · 2023 · reserva');
  await expect(livres.nth(0).locator('.selo')).toHaveText('substitui o 1009');
  await expect(livres.nth(3)).toContainText('1018');
  await expect(livres.nth(3)).toContainText('van · 16 lug. · 2024 · reserva');
  await expect(livres.nth(3).locator('.selo')).toHaveText('faz a extra 053');
  await expect(livres.nth(4)).toHaveText('Ver os 7 entre viagens');
  await expect(livres.nth(5)).toContainText('Adriano Gomes');
  await expect(livres.nth(5)).toContainText('folguista');
  const naoPodem = page.locator('[aria-label="Livres agora"] .livre.indisponivel');
  await expect(naoPodem.locator('b')).toHaveText(['1009', '1015', '1011']);
  await expect(naoPodem.nth(0)).toHaveAttribute(
    'title',
    'Não pode entrar em nova viagem: Na oficina',
  );
  await expect(naoPodem.nth(2).locator('.selo')).toHaveText('Parado (documento)');
  await expect(page.locator('[aria-label="Livres agora"]')).not.toContainText('Apto');
  await expect(page.locator('[aria-label="Fora hoje"] b')).toHaveText([
    'Luiz Batista',
    'Sérgio Quintino',
    'Rafael Freitas',
  ]);
});

test('036 CA-10: o administrativo não vê trocar, aplicar, afastar nem desfazer; a legenda termina em "ver detalhes"', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/escala');
  await expect(page.locator('.legenda .dica')).toHaveText(
    'E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes',
  );
  await expect(page.locator('.alerta-da-escala.com-acao')).toHaveCount(0);
  await page.locator('.bloco[data-numero="042"]').click();
  await expect(page.locator('.selecionada .botao-pilula')).toHaveText(['Ver viagem']);
  for (const nome of [/Trocar/, /Aplicar/, /Afastar/, /Desfazer/, /Enviar alterações/]) {
    await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  }
});

test.describe('036 CA-12: no celular (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('o tráfego vê os alertas no topo no formato novo, sem rolagem lateral, e abre a 042', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await entrar(page, 'julio.ramos@exemplo.com.br');
    await page.goto('/escala');
    await expect(page.locator('.corpo-celular > section h2').first()).toHaveText('Alertas de hoje');
    const do1009 = page.locator('.alerta-da-escala', { hasText: 'Ônibus 1009 está na oficina' });
    await expect(do1009).toHaveClass(/com-acao/);
    await expect(do1009.locator('.aplicar')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const larguras = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      tela: document.documentElement.clientWidth,
    }));
    expect(larguras.pagina).toBeLessThanOrEqual(larguras.tela);

    await page.locator('.viagem-celular', { hasText: '042 · linha 103' }).click();
    await expect(page.locator('.selecionada .titulo-da-viagem')).toHaveText(
      'Viagem 042 · ida · turno C',
    );
    // A confirmação cabe na largura e pode ser cancelada.
    await do1009.getByRole('button', { name: 'Aplicar sugestão nas 3 viagens' }).click();
    const modal = page.locator('mv-modal-da-troca .modal');
    await expect(modal).toContainText(
      'Os motoristas serão avisados quando você clicar em "Enviar alterações". A troca entra no histórico de cada viagem.',
    );
    const caixa = await modal.boundingBox();
    expect(caixa!.width).toBeLessThanOrEqual(375);
    await modal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(modal).toHaveCount(0);
  });
});
