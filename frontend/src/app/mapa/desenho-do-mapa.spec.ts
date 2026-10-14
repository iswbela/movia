import {
  ENCOSTO,
  Unidade,
  ZOOM_DO_AGRUPAMENTO,
  juntarEncostadas,
  posicaoNaGrade,
} from './desenho-do-mapa';

function unidade(
  nome: string,
  quantos: number,
  x: number,
  y: number,
  selecionada = false,
): Unidade<string> {
  return {
    onibus: Array.from({ length: quantos }, (_, i) => `${nome}${i + 1}`),
    localId: quantos > 1 ? nome : null,
    x,
    y,
    selecionada,
  };
}

describe('Agrupamento das pílulas (040, RN-6)', () => {
  it('o agrupamento por local vale abaixo do zoom 14 e as pílulas se encostam em 84 × 38 px', () => {
    expect(ZOOM_DO_AGRUPAMENTO).toBe(14);
    expect(ENCOSTO).toEqual([84, 38]);
  });

  it('CA-4: locais longe uns dos outros ficam separados (a Ferrovale com 3 e a garagem com 8)', () => {
    const grupos = juntarEncostadas([
      unidade('ferrovale', 3, 100, 300),
      unidade('garagem', 8, 400, 200),
      unidade('1001', 1, 700, 600),
    ]);
    expect(grupos.map((g) => [g.onibus.length, g.unidades.map((u) => u.localId)])).toEqual([
      [8, ['garagem']],
      [3, ['ferrovale']],
      [1, [null]],
    ]);
  });

  it('pílulas que se encostam viram uma bolha, no meio ponderado, e as maiores puxam as menores', () => {
    const grupos = juntarEncostadas([
      unidade('a', 1, 100, 100),
      unidade('b', 3, 150, 120),
      unidade('c', 1, 300, 100),
    ]);
    expect(grupos).toHaveLength(2);
    expect(grupos[0].onibus).toEqual(['b1', 'b2', 'b3', 'a1']);
    expect(grupos[0].x).toBeCloseTo((150 * 3 + 100) / 4, 6);
    expect(grupos[0].y).toBeCloseTo((120 * 3 + 100) / 4, 6);
    expect(grupos[1].onibus).toEqual(['c1']);
  });

  it('a pílula do ônibus aberto nunca se junta, nem recebe outras', () => {
    const grupos = juntarEncostadas([
      unidade('a', 1, 100, 100, true),
      unidade('b', 2, 110, 100),
      unidade('c', 1, 120, 100),
    ]);
    expect(grupos.map((g) => g.onibus)).toEqual([['b1', 'b2', 'c1'], ['a1']]);
  });

  it('a partir do zoom 14, a grade ao redor do ponto: 2 colunas até 4 ônibus, 3 depois', () => {
    expect(posicaoNaGrade(0, 1)).toEqual([0, 0]);
    expect(posicaoNaGrade(0, 2)).toEqual([-37, 0]);
    expect(posicaoNaGrade(1, 2)).toEqual([37, 0]);
    expect(posicaoNaGrade(3, 4)).toEqual([37, 18]);
    expect(posicaoNaGrade(0, 8)).toEqual([-74, -36]);
    expect(posicaoNaGrade(7, 8)).toEqual([0, 36]);
  });
});
