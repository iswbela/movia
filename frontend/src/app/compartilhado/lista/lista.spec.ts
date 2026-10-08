import {
  DefinicaoDeFiltro,
  buscar,
  comparar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
  quantosFiltrosAtivos,
} from './lista';

interface Item {
  nome: string;
  cor: string;
  tamanho: string;
}

const ITENS: Item[] = [
  { nome: 'Ipê', cor: 'amarelo', tamanho: 'grande' },
  { nome: 'Quaresmeira', cor: 'roxo', tamanho: 'medio' },
  { nome: 'Manacá', cor: 'roxo', tamanho: 'pequeno' },
  { nome: 'Flamboyant', cor: 'vermelho', tamanho: 'grande' },
];

const FILTROS: DefinicaoDeFiltro<Item>[] = [
  { chave: 'cor', rotulo: 'Cor', opcoes: [], valoresDo: (i) => [i.cor] },
  { chave: 'tamanho', rotulo: 'Tamanho', opcoes: [], valoresDo: (i) => [i.tamanho] },
];

describe('padrão de listas (ADR-008)', () => {
  it('busca por trecho sem acento nem maiúscula', () => {
    expect(buscar(ITENS, 'IPE', (i) => [i.nome]).map((i) => i.nome)).toEqual(['Ipê']);
    expect(buscar(ITENS, 'aca', (i) => [i.nome]).map((i) => i.nome)).toEqual(['Manacá']);
    expect(buscar(ITENS, '  ', (i) => [i.nome])).toHaveLength(4);
  });

  it('opções do mesmo filtro somam; filtros diferentes se combinam', () => {
    expect(filtrar(ITENS, FILTROS, { cor: ['roxo', 'amarelo'] }).map((i) => i.nome)).toEqual([
      'Ipê',
      'Quaresmeira',
      'Manacá',
    ]);
    expect(
      filtrar(ITENS, FILTROS, { cor: ['roxo'], tamanho: ['pequeno'] }).map((i) => i.nome),
    ).toEqual(['Manacá']);
    expect(quantosFiltrosAtivos({ cor: ['roxo'], tamanho: [] })).toBe(1);
  });

  it('a contagem da opção considera os outros filtros e ignora o próprio', () => {
    const selecao = { cor: ['roxo'], tamanho: ['grande'] };
    expect(contarOpcao(ITENS, FILTROS, selecao, 'tamanho', 'medio')).toBe(1);
    expect(contarOpcao(ITENS, FILTROS, selecao, 'cor', 'vermelho')).toBe(1);
  });

  it('ordem natural para texto e numérica para números, com vazios no fim', () => {
    expect(['10', '2', '1'].sort(comparar)).toEqual(['1', '2', '10']);
    expect(comparar(5, 30)).toBeLessThan(0);
    expect(comparar(null, 1)).toBeGreaterThan(0);
    const ordenados = ordenar(
      ITENS,
      (i) => i.tamanho,
      'asc',
      (i) => i.nome,
    );
    expect(ordenados.map((i) => i.nome)).toEqual(['Flamboyant', 'Ipê', 'Quaresmeira', 'Manacá']);
  });

  it('paginação com faixa mostrada e limites', () => {
    const numeros = Array.from({ length: 18 }, (_, i) => i + 1);
    const segunda = paginar(numeros, 1, 12);
    expect(segunda).toMatchObject({
      indice: 1,
      total: 18,
      quantidadeDePaginas: 2,
      primeiro: 13,
      ultimo: 18,
    });
    expect(paginar(numeros, 9, 12).indice).toBe(1);
    expect(paginar([], 0, 12)).toMatchObject({ quantidadeDePaginas: 1, primeiro: 0, ultimo: 0 });
  });
});
