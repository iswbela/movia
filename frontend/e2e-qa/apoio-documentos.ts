import { APIResponse, Locator, Page, expect } from '@playwright/test';

import { IML, sql } from './apoio';

/** Pasta dos prints do QA (QA_PRINTS), fora de test-results, que o Playwright limpa a cada execução. */
export const PRINTS = process.env['QA_PRINTS'] ?? 'test-results';

/** Hoje em São Paulo, aaaa-mm-dd (o backend usa o relógio real no ambiente local). */
export const HOJE_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
  new Date(),
);

/** "2026-10-08" vira "08/10/2026". */
export function br(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Dias de hoje até a data (negativo se já passou). */
export function diasAte(iso: string): number {
  return Math.round((Date.parse(iso) - Date.parse(HOJE_ISO)) / 86_400_000);
}

/** Data a N dias de hoje, aaaa-mm-dd. */
export function daquiA(dias: number): string {
  const d = new Date(Date.parse(HOJE_ISO) + dias * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Hoje + N anos, aaaa-mm-dd (mesmo dia e mês). */
export function daquiAnos(anos: number): string {
  const [a, m, d] = HOJE_ISO.split('-');
  return `${Number(a) + anos}-${m}-${d}`;
}

/** Texto do chip de situação esperado para uma validade, nas faixas padrão 15/30. */
export function situacaoEsperada(iso: string): string {
  const n = diasAte(iso);
  if (n < 0) return `vencido há ${-n} ${n === -1 ? 'dia' : 'dias'}`;
  if (n === 0) return 'vence hoje';
  if (n === 1) return 'vence amanhã';
  if (n <= 30) return `vence em ${n} dias`;
  return 'em dia';
}

export function idDoOnibus(prefixo: string, empresa = IML): string {
  return sql(
    `select id from movia.veiculo where prefixo = '${prefixo}' and empresa_id = '${empresa}'`,
  );
}

export function idDoTipo(nome: string, empresa = IML): string {
  return sql(
    `select id from movia.tipo_documento where nome = '${nome}' and dono_tipo = 'veiculo' and empresa_id = '${empresa}'`,
  );
}

/** Documento atual de um tipo no ônibus: id|validade|arquivo_chave|arquivo_nome. */
export function documentoAtual(prefixo: string, tipo: string, empresa = IML): string {
  return sql(`
    select d.id || '|' || d.validade || '|' || coalesce(d.arquivo_chave, '') || '|' || coalesce(d.arquivo_nome, '')
      from movia.documento d
     where d.atual and d.dono_id = '${idDoOnibus(prefixo, empresa)}' and d.tipo_id = '${idDoTipo(tipo, empresa)}'`);
}

export function entradasDoOnibus(prefixo: string, empresa = IML): number {
  return Number(
    sql(
      `select count(*) from movia.historico where registro_id = '${idDoOnibus(prefixo, empresa)}'`,
    ),
  );
}

export function leiturasDoDocumento(documento: string): string[] {
  const r = sql(`
    select h.autor_nome || '|' || h.entidade || '|' || h.alteracoes::text
      from movia.historico h
     where h.registro_id = '${documento}' and h.operacao = 'leitura' order by h.ocorrido_em`);
  return r ? r.split('\n') : [];
}

/** Abre a ficha direto pelo endereço (a aba Documentos com `?aba=documentos`). */
export async function abrirFicha(page: Page, prefixo: string, aba?: 'documentos', empresa = IML) {
  const id = idDoOnibus(prefixo, empresa);
  await page.goto(`/cadastros/onibus/${id}${aba ? '?aba=documentos' : ''}`);
  // Na aba Documentos o título grande fica só no Resumo (como no design): confere pela trilha.
  await expect(page.locator('b[aria-current="page"]')).toHaveText(prefixo);
  if (aba) {
    await expect(page.locator('mv-aba-documentos tbody tr').first()).toBeVisible();
  }
}

export async function abrirListaDeOnibus(page: Page) {
  await page.goto('/cadastros/onibus');
  await expect(page.locator('tbody tr').first()).toBeVisible();
}

export function linhaDoDocumento(page: Page, tipo: string): Locator {
  return page.locator('mv-aba-documentos tbody tr', { hasText: tipo });
}

export async function cores(l: Locator): Promise<{ fundo: string; texto: string }> {
  return l.evaluate((e) => {
    const s = getComputedStyle(e);
    return { fundo: s.backgroundColor, texto: s.color };
  });
}

/** Envio multipart direto à API, com a sessão e o CSRF da página. */
export async function registrarPelaApi(
  page: Page,
  onibus: string,
  campos: Record<string, string>,
  arquivo?: { name: string; mimeType: string; buffer: Buffer },
): Promise<APIResponse> {
  const xsrf = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
  const multipart: Record<string, string | { name: string; mimeType: string; buffer: Buffer }> = {
    ...campos,
  };
  if (arquivo) {
    multipart['arquivo'] = arquivo;
  }
  return page.request.post(`/api/onibus/${onibus}/documentos`, {
    headers: { 'X-XSRF-TOKEN': xsrf },
    multipart,
  });
}

/** PDF válido com o tamanho pedido (cabeçalho e fim de PDF, recheio em comentário). */
export function pdf(tamanho: number, marca = 'QA'): Buffer {
  const cabeca = Buffer.from(`%PDF-1.4\n% ${marca}\n1 0 obj<<>>endobj\ntrailer<<>>\n`);
  const fim = Buffer.from('\n%%EOF\n');
  const recheio = Buffer.alloc(Math.max(0, tamanho - cabeca.length - fim.length), 0x20);
  return Buffer.concat([cabeca, recheio, fim]);
}

/** JPG mínimo válido (1×1, cinza). */
export const JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);

// ===== Motorista (011b) =====

export function idDoTipoDeMotorista(nome: string, empresa = IML): string {
  return sql(
    `select id from movia.tipo_documento where nome = '${nome}' and dono_tipo = 'motorista' and empresa_id = '${empresa}'`,
  );
}

/** Documento atual de um tipo no motorista: id|validade|arquivo_chave|arquivo_nome. */
export function documentoDoMotorista(motorista: string, tipo: string, empresa = IML): string {
  return sql(`
    select d.id || '|' || d.validade || '|' || coalesce(d.arquivo_chave, '') || '|' || coalesce(d.arquivo_nome, '')
      from movia.documento d
     where d.atual and d.dono_id = '${motorista}' and d.tipo_id = '${idDoTipoDeMotorista(tipo, empresa)}'`);
}

/** Abre a ficha do motorista pelo endereço (a aba Documentos com `?aba=documentos`). */
export async function abrirFichaDoMotorista(page: Page, id: string, nome: string, aba?: 'documentos') {
  await page.goto(`/cadastros/motoristas/${id}${aba ? '?aba=documentos' : ''}`);
  await expect(page.locator('b[aria-current="page"]')).toHaveText(nome);
  if (aba) {
    await expect(page.locator('mv-aba-documentos tbody tr').first()).toBeVisible();
  } else {
    await expect(page.locator('.quadro')).toBeVisible();
  }
}

export async function abrirListaDeMotoristas(page: Page) {
  await page.goto('/cadastros/motoristas');
  await expect(page.locator('tbody tr').first()).toBeVisible();
}

/** Envio multipart direto à API do motorista, com a sessão e o CSRF da página. */
export async function registrarNoMotorista(
  page: Page,
  motorista: string,
  campos: Record<string, string>,
  arquivo?: { name: string; mimeType: string; buffer: Buffer },
): Promise<APIResponse> {
  const xsrf = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
  const multipart: Record<string, string | { name: string; mimeType: string; buffer: Buffer }> = {
    ...campos,
  };
  if (arquivo) {
    multipart['arquivo'] = arquivo;
  }
  return page.request.post(`/api/motoristas/${motorista}/documentos`, {
    headers: { 'X-XSRF-TOKEN': xsrf },
    multipart,
  });
}
