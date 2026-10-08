import { normalizar } from '../texto';

/**
 * Peças do padrão de busca, filtros e tabela do sistema (ADR-008), reaproveitadas por todas as
 * listas: Ônibus agora, Viagens depois. Tudo é filtrado na hora, sobre a lista já carregada.
 */

export interface OpcaoDeFiltro {
  valor: string;
  rotulo: string;
}

/** Um filtro de chip: as opções e quais valores cada item tem. */
export interface DefinicaoDeFiltro<T> {
  chave: string;
  rotulo: string;
  opcoes: readonly OpcaoDeFiltro[];
  valoresDo(item: T): readonly string[];
}

/** Valores marcados em cada filtro, pela chave. */
export type Selecao = Readonly<Record<string, readonly string[]>>;

/** Busca por trecho, em qualquer posição, sem diferenciar maiúsculas, minúsculas e acentos. */
export function buscar<T>(
  itens: readonly T[],
  termo: string,
  campos: (item: T) => (string | null | undefined)[],
): T[] {
  const alvo = normalizar(termo);
  if (!alvo) {
    return [...itens];
  }
  return itens.filter((item) =>
    campos(item).some((c) => c != null && normalizar(c).includes(alvo)),
  );
}

/** Dentro do mesmo filtro as opções somam (ou); filtros diferentes se combinam (e). */
export function passaNoFiltro<T>(
  item: T,
  definicao: DefinicaoDeFiltro<T>,
  selecao: Selecao,
): boolean {
  const marcados = selecao[definicao.chave] ?? [];
  return marcados.length === 0 || definicao.valoresDo(item).some((v) => marcados.includes(v));
}

export function filtrar<T>(
  itens: readonly T[],
  definicoes: readonly DefinicaoDeFiltro<T>[],
  selecao: Selecao,
): T[] {
  return itens.filter((item) => definicoes.every((d) => passaNoFiltro(item, d, selecao)));
}

/**
 * Quantos itens a opção traria, considerando os outros filtros (e não o próprio), como no menu do
 * chip do design.
 */
export function contarOpcao<T>(
  itens: readonly T[],
  definicoes: readonly DefinicaoDeFiltro<T>[],
  selecao: Selecao,
  chave: string,
  valor: string,
): number {
  const definicao = definicoes.find((d) => d.chave === chave)!;
  const outros = definicoes.filter((d) => d.chave !== chave);
  return itens.filter(
    (item) =>
      outros.every((d) => passaNoFiltro(item, d, selecao)) &&
      definicao.valoresDo(item).includes(valor),
  ).length;
}

export function quantosFiltrosAtivos(selecao: Selecao): number {
  return Object.values(selecao).filter((valores) => valores.length > 0).length;
}

export type Direcao = 'asc' | 'desc';

const COLACAO = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/** Ordem natural ("2" antes de "10") para texto; numérica para números; vazios por último. */
export function comparar(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): number {
  if (a == null || a === '') {
    return b == null || b === '' ? 0 : 1;
  }
  if (b == null || b === '') {
    return -1;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return COLACAO.compare(String(a), String(b));
}

/** Ordena pela coluna e, no empate, pelo desempate (crescente), sem mudar a lista original. */
export function ordenar<T>(
  itens: readonly T[],
  valor: (item: T) => string | number | null | undefined,
  direcao: Direcao,
  desempate: (item: T) => string | number,
): T[] {
  const sinal = direcao === 'asc' ? 1 : -1;
  return [...itens].sort(
    (x, y) => sinal * comparar(valor(x), valor(y)) || comparar(desempate(x), desempate(y)),
  );
}

export interface Pagina<T> {
  itens: T[];
  /** Começa em 0. */
  indice: number;
  total: number;
  quantidadeDePaginas: number;
  primeiro: number;
  ultimo: number;
}

export function paginar<T>(itens: readonly T[], indice: number, porPagina: number): Pagina<T> {
  const quantidadeDePaginas = Math.max(1, Math.ceil(itens.length / porPagina));
  const atual = Math.min(Math.max(indice, 0), quantidadeDePaginas - 1);
  const inicio = atual * porPagina;
  const pedaco = itens.slice(inicio, inicio + porPagina);
  return {
    itens: pedaco,
    indice: atual,
    total: itens.length,
    quantidadeDePaginas,
    primeiro: pedaco.length ? inicio + 1 : 0,
    ultimo: inicio + pedaco.length,
  };
}
