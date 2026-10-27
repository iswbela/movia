import { APIResponse, Page, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

export const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';
const CONTAINER = process.env['QA_CONTAINER_DB'] ?? 'movia-motoristas-postgres-1';

export const HML = '6f1c2a40-1e55-4a7a-9c1d-000000000001';
export const EVS = '6f1c2a40-1e55-4a7a-9c1d-000000000003';
/** Rogério Campos (mot_009) no seed local. */
export const ROGERIO = '9607d0b6-0e22-5623-97a7-b44a42f3c448';
export const HOJE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(
  new Date(),
);

/** Consulta o banco local como superusuário (sem RLS), só para conferir o que a tela não mostra. */
export function sql(comando: string): string {
  return execFileSync(
    'docker',
    ['exec', CONTAINER, 'psql', '-U', 'postgres', '-d', 'movia', '-tA', '-F', '|', '-c', comando],
    { encoding: 'utf8' },
  ).trim();
}

export function idDoMotorista(nome: string, empresa = HML): string {
  return sql(
    `select id from movia.motorista where nome = '${nome}' and empresa_id = '${empresa}'`,
  );
}

export function contarHistorico(registro: string, operacao?: string): number {
  const filtro = operacao ? ` and operacao = '${operacao}'` : '';
  return Number(
    sql(`select count(*) from movia.historico where registro_id = '${registro}'${filtro}`),
  );
}

/** Usuário extra, criado no banco com a senha do seed (CA-2 da 013a e CA-3 da 013b). */
export function criarUsuario(nome: string, email: string, empresa: string, perfil: string): void {
  if (sql(`select count(*) from movia.usuario where email = '${email}'`) !== '0') {
    return;
  }
  sql(`
    with u as (
      insert into movia.usuario (id, nome, email, senha_hash)
      values (gen_random_uuid(), '${nome}', '${email}',
              '{bcrypt}' || public.crypt('${SENHA}', public.gen_salt('bf', 10)))
      returning id)
    insert into movia.vinculo (id, empresa_id, usuario_id, perfil)
    select gen_random_uuid(), '${empresa}', id, '${perfil}' from u`);
}

/** Entra pela tela; para o admin do sistema, escolhe a empresa no modal. */
export async function entrar(page: Page, email: string, empresa?: string): Promise<void> {
  const sessao = page.waitForResponse((r) => r.url().endsWith('/api/sessao'));
  await page.goto('/entrar');
  await sessao;
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  if (empresa) {
    const modal = page.getByRole('dialog', { name: 'Selecione a empresa' });
    await modal.getByText(empresa).click();
    await modal.getByRole('button', { name: 'Acessar' }).click();
  }
  await expect(page).not.toHaveURL(/\/entrar$/);
}

export async function abrirMotoristas(page: Page): Promise<void> {
  // O grupo pode já estar aberto (ex.: vindo de uma ficha); só abre se estiver fechado.
  const grupo = page.getByRole('button', { name: 'Cadastros' });
  await expect(grupo).toBeVisible();
  if ((await grupo.getAttribute('aria-expanded')) !== 'true') {
    await grupo.click();
  }
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Motoristas' }).click();
  await expect(page).toHaveURL(/\/cadastros\/motoristas$/);
  await expect(page.locator('tbody tr, .vazio, .estado').first()).toBeVisible();
}

/** Chamada direta à API com a sessão da página (cookie de sessão e cabeçalho do CSRF). */
export async function api(
  page: Page,
  metodo: 'GET' | 'POST' | 'PUT',
  caminho: string,
  corpo?: unknown,
): Promise<APIResponse> {
  const xsrf = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
  return page.request.fetch(caminho, {
    method: metodo,
    headers: { 'X-XSRF-TOKEN': xsrf, 'Content-Type': 'application/json' },
    data: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

export async function nomesDaPagina(page: Page): Promise<string[]> {
  return (await page.locator('tbody td.nome').allTextContents()).map((n) => n.trim());
}

/** Todos os nomes da lista atual, página por página, a partir da página em que ela está. */
export async function todosOsNomes(page: Page): Promise<string[]> {
  const nomes: string[] = [];
  const rodape = page.locator('mv-paginacao span', { hasText: /^Página \d+ de \d+$/ });
  for (;;) {
    nomes.push(...(await nomesDaPagina(page)));
    const proxima = page.getByRole('button', { name: 'Próxima ›' });
    if (await proxima.isDisabled()) {
      return nomes;
    }
    const antes = (await rodape.textContent()) ?? '';
    await proxima.click();
    await expect(rodape).not.toHaveText(antes);
  }
}

/** CPF fictício válido a partir de 9 dígitos. */
export function cpfCom(nove: string): string {
  const d = nove.split('').map(Number);
  for (const tamanho of [9, 10]) {
    const soma = d.slice(0, tamanho).reduce((t, n, i) => t + n * (tamanho + 1 - i), 0);
    const resto = soma % 11;
    d.push(resto < 2 ? 0 : 11 - resto);
  }
  return d.join('');
}
