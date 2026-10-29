import { expect, test } from '@playwright/test';

test('SCRUM-6: promover desativa vínculos e retirar exige reativação explícita', async ({
  page,
}) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  const senha = process.env['MOVIA_SEED_SENHA'];
  if (!senha) throw new Error('Defina MOVIA_SEED_SENHA.');
  const email = `bruno.scrum6.${Date.now()}@exemplo.com.br`;
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const empresas = page.getByRole('dialog');
  await empresas.locator('label.item').filter({ hasText: 'Homologação' }).click();
  const escolheu = page.waitForResponse((r) => r.url().endsWith('/api/sessao/empresa'));
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  expect((await escolheu).status()).toBe(200);
  await page.goto('/usuarios');
  const csrf = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')!.value;
  const headers = { 'X-XSRF-TOKEN': decodeURIComponent(csrf) };
  const hml = '6f1c2a40-1e55-4a7a-9c1d-000000000001';
  const evs = '6f1c2a40-1e55-4a7a-9c1d-000000000003';
  const criada = await page.request.post('/api/usuarios', {
    headers,
    data: {
      nome: 'Bruno dos clientes',
      email,
      acessos: [hml, evs].map((empresaId) => ({ empresaId, perfis: ['trafego'] })),
    },
  });
  expect(criada.status()).toBe(201);
  const listar = async () => {
    const resposta = await page.request.get('/api/usuarios');
    expect(resposta.ok()).toBe(true);
    return (
      (await resposta.json()) as { id: string; email: string; tipo: string; ativo: boolean }[]
    ).filter((p) => p.email === email);
  };
  const id = (await listar())[0].id;
  await page.goto('/usuarios');
  await page.getByLabel('Buscar por nome ou e-mail').fill(email);
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.locator('tbody tr').first().getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Tornar admin Movia' }).click();
  const tornar = page.getByRole('dialog');
  await expect(tornar).toContainText('Os vínculos ativos com clientes serão desativados.');
  await tornar.getByRole('button', { name: 'Tornar admin Movia', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Todos os clientes');
  expect((await listar()).map((p) => p.tipo)).toEqual(['admin_movia']);
  expect((await page.request.post(`/api/usuarios/${id}/reativar`, { headers })).status()).toBe(404);
  await page.locator('tbody tr').getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Retirar admin Movia' }).click();
  const retirar = page.getByRole('dialog');
  await expect(retirar).toContainText('Os vínculos anteriores continuam desativados.');
  await retirar.getByRole('button', { name: 'Retirar admin Movia', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(0);
  expect((await listar()).map((p) => p.ativo)).toEqual([false, false]);

  // A caixa do cadastro também promove uma conta existente e desabilita os clientes.
  expect((await page.request.post(`/api/usuarios/${id}/reativar`, { headers })).status()).toBe(200);
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const painel = page.getByRole('dialog');
  await painel.getByLabel('Nome', { exact: true }).fill('Nome ignorado');
  await painel.getByLabel('E-mail', { exact: true }).fill(email);
  await painel.getByLabel('Admin Movia (acesso a todos os clientes)').check();
  await expect(painel.locator('fieldset.empresas')).toHaveAttribute('disabled', '');
  await expect(painel.locator('fieldset.empresas input[type="checkbox"]').first()).toBeDisabled();
  await painel.getByRole('button', { name: 'Salvar usuário' }).click();
  await expect(painel).toHaveCount(0);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect((await listar()).map((p) => p.tipo)).toEqual(['admin_movia']);
  expect(
    (await page.request.post(`/api/plataforma/admins/${id}/retirar`, { headers })).status(),
  ).toBe(200);
  expect((await listar()).map((p) => p.ativo)).toEqual([false, false]);
});
