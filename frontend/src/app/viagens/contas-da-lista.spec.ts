import {
  OUTROS_MOTIVOS,
  SEM_MOTIVO,
  achado,
  indicadores,
  linhaDaTabela,
  marcadasPorDia,
  opcoesDoChip,
  ordenarViagens,
  pontualidadePorCliente,
  porMotivo,
  porcentagem,
  situacaoDa,
  textoDoPeriodo,
  tracosDoDia,
  viagensPorDia,
} from './contas-da-lista';
import { ResumoDaViagem } from './viagem';

function v(numero: string, extra: Partial<ResumoDaViagem> = {}): ResumoDaViagem {
  return {
    id: `v${numero}-${extra.data ?? '2026-10-06'}`,
    numero,
    codigo: `V-20261006-${numero}`,
    data: '2026-10-06',
    saidaPrevista: '05:10',
    saidaReal: '05:10',
    contratoId: 'ct',
    contrato: 'CT',
    clienteId: 'c',
    cliente: 'Metalúrgica Ferrovale',
    linhaId: 'l302',
    linha: '302',
    linhaNome: 'Contagem (Cidade Industrial) → Ferrovale',
    turno: '1º',
    sentido: 'ida',
    tipo: 'regular',
    veiculoId: 'o',
    veiculo: '1007',
    motoristaId: 'm',
    motorista: 'Vinícius Lima',
    passageirosEmbarcados: 32,
    passageirosPrevistos: 36,
    status: 'concluida',
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    ...extra,
  };
}

const atrasada = (numero: string, extra: Partial<ResumoDaViagem> = {}) =>
  v(numero, { atrasoMin: 20, acimaDaTolerancia: true, ...extra });

describe('Contas da lista de Viagens (demanda 032a)', () => {
  it('RN-12: a situação na tela, com a excluída e a concluída dividida pela tolerância', () => {
    expect(situacaoDa(v('1'))).toBe('no_horario');
    expect(situacaoDa(atrasada('2'))).toBe('atrasada');
    expect(situacaoDa(v('3', { status: 'cancelada' }))).toBe('cancelada');
    expect(situacaoDa(v('4', { excluida: true }))).toBe('excluida');
  });

  it('RN-10: porcentagem com uma casa, "100%" sem casa e "—" sem conta', () => {
    expect(porcentagem(278 / 282)).toBe('98,6%');
    expect(porcentagem(1)).toBe('100%');
    expect(porcentagem(0 / 0)).toBe('—');
    expect(textoDoPeriodo('2026-09-30', '2026-10-06')).toBe('30/09 a 06/10');
    expect(textoDoPeriodo('2026-09-30', '2026-09-30')).toBe('qua 30/09');
  });

  it('RN-10: os indicadores contam sem as canceladas e as excluídas; Hoje mostra a cancelada no apoio', () => {
    const lista = [
      v('1'),
      atrasada('2'),
      v('3', { status: 'cancelada' }),
      v('4', { excluida: true }),
      v('5', { status: 'nao_realizada' }),
    ];
    const ctx = { de: '2026-10-06', ate: '2026-10-06', agora: '06:40' };
    expect(indicadores('aconteceram', lista, ctx).map((i) => [i.valor, i.apoio])).toEqual([
      ['2', 'de 3 (66,7%)'],
      ['50,0%', 'pela tolerância de cada contrato'],
      ['1', 'na chegada, pela tolerância do contrato'],
      ['1', 'entram como falta na medição'],
      ['0', 'fora da escala regular'],
    ]);
    const hoje = indicadores('hoje', lista, ctx);
    expect(hoje[0].apoio).toBe('ter 06/10 · 1 cancelada');
    expect(hoje[1].apoio).toBe('1 não realizada');
    expect(indicadores('hoje', [v('1')], ctx)[1].apoio).toBe('até as 06:40');
    const vazio = indicadores('aconteceram', [], ctx);
    expect(vazio.map((i) => i.valor)).toEqual(['0', '—', '0', '0', '0']);
  });

  it('RN-11: o achado com 3 atrasos numa linha; com todos na mesma hora, o complemento', () => {
    const tres = [
      atrasada('1', { linha: '104', saidaPrevista: '05:10' }),
      atrasada('2', { linha: '104', saidaPrevista: '13:10' }),
      atrasada('3', { linha: '104', saidaPrevista: '21:20' }),
      atrasada('4', { linha: '202' }),
    ];
    expect(achado(tres)).toEqual({ texto: '3 dos 4 atrasos foram na linha 104', linha: '104' });
    const mesmaHora = tres.map((x) => (x.linha === '104' ? { ...x, saidaPrevista: '05:40' } : x));
    expect(achado(mesmaHora)?.texto).toBe(
      '3 dos 4 atrasos foram na linha 104, todos na saída das 05h',
    );
    // Todos os atrasos na mesma linha, ou menos de 3: sem achado.
    expect(achado(tres.slice(0, 3))).toBeNull();
    expect(achado([tres[0], tres[1], tres[3]])).toBeNull();
  });

  it('RN-13: viagens por dia, com a dica sem os trechos zerados e só o dia com mais de 10 dias', () => {
    const lista = [v('1', { data: '2026-09-30' }), atrasada('2', { data: '2026-09-30' })];
    const sete = viagensPorDia(lista, '2026-09-30', '2026-10-06');
    expect(sete).toHaveLength(7);
    expect([sete[0].rotulo, sete[0].rotulo2, sete[0].comFalha]).toEqual(['qua', '30', true]);
    expect(sete[0].dica).toBe(
      'qua 30/09: 2 viagens · 1 no horário · 1 atrasada · clique para ver o dia',
    );
    expect(sete[1].dica).toBe('qui 01/10: 0 viagens · clique para ver o dia');
    expect(sete[0].noHorario + sete[0].atrasadas).toBe(100);
    const mes = viagensPorDia(lista, '2026-09-01', '2026-09-30');
    expect(mes).toHaveLength(30);
    expect(mes.map((d) => d.rotulo).slice(0, 4)).toEqual(['01', '', '', '04']);
    expect(mes[0].rotulo2).toBe('');
    expect(viagensPorDia([], '2026-01-01', '2026-12-31')).toHaveLength(62);
  });

  it('RN-13: pontualidade por cliente em ordem alfabética, na escala de 97% a 100%, verde com 99% ou mais', () => {
    const lista = [
      ...Array.from({ length: 83 }, (_, i) => v(`f${i}`)),
      atrasada('fa'),
      v('a1', { cliente: 'Atlas Log' }),
      v('n1', { cliente: 'Atlas Log', status: 'nao_realizada' }),
    ];
    const { clientes, minimo } = pontualidadePorCliente(lista);
    expect(minimo).toBe(97);
    expect(clientes.map((c) => [c.cliente, c.valor, c.bom])).toEqual([
      ['Atlas Log', '100%', true],
      ['Metalúrgica Ferrovale', '98,8%', false],
    ]);
    expect(clientes[0].largura).toBe(100);
    expect(Math.round(clientes[1].largura)).toBe(60);
    // Abaixo de 97%, a escala desce.
    expect(pontualidadePorCliente([v('1'), atrasada('2')]).minimo).toBe(49);
  });

  it('RN-13: motivos pelo texto gravado, "Sem motivo informado" e o resto em "Outros motivos"', () => {
    const motivos = ['A', 'A', 'A', 'B', 'B', 'C', 'D', 'E', 'F', 'G'];
    const lista = [
      ...motivos.map((m, i) => atrasada(`${i}`, { motivo: m })),
      v('x', { status: 'nao_realizada' }),
    ];
    const r = porMotivo(lista);
    expect(r.subtitulo).toBe('11 ocorrências · 10 atrasos e 1 não realizada');
    expect(r.motivos.map((m) => [m.motivo, m.quantidade])).toEqual([
      ['A', 3],
      ['B', 2],
      ['C', 1],
      ['D', 1],
      ['E', 1],
      [OUTROS_MOTIVOS, 3],
    ]);
    expect(porMotivo([v('x', { status: 'nao_realizada' })]).motivos[0].motivo).toBe(SEM_MOTIVO);
    expect(porMotivo([atrasada('1')]).subtitulo).toBe('1 ocorrência · 1 atraso e 0 não realizadas');
  });

  it('RN-14: um traço por viagem, empilhado na mesma faixa de 10 minutos, sem a cancelada', () => {
    const t = tracosDoDia([
      atrasada('007', { saidaPrevista: '05:10' }),
      v('008', { saidaPrevista: '05:12', motorista: null }),
      v('009', { status: 'cancelada' }),
      v('010', { saidaPrevista: '00:30', status: 'programada' }),
    ]);
    expect(t.map((x) => [x.viagem.numero, x.baixo, x.classe])).toEqual([
      ['007', 28, 'atrasada'],
      ['008', 39, 'no-horario'],
      ['010', 28, 'programada'],
    ]);
    expect(t[0].dica).toBe('007 · 05:10 · linha 302 · Vinícius Lima · atrasada');
    expect(t[1].dica).toContain('motorista a definir');
    // 00:30 fica depois das 23h, perto da 01h.
    expect(Math.round(t[2].esquerda)).toBe(98);
  });

  it('RN-15: marcadas por dia, de D+1 a D+14, com os dias fora do período esmaecidos', () => {
    const lista = [
      v('1', { data: '2026-10-07', status: 'programada' }),
      v('2', { data: '2026-10-07', status: 'programada', tipo: 'extra' }),
      v('3', { data: '2026-10-08', status: 'cancelada' }),
    ];
    const dias = marcadasPorDia(lista, '2026-10-06', '2026-10-07', '2026-10-13');
    expect(dias).toHaveLength(14);
    expect(dias[0]).toMatchObject({ total: 2, rotulo: 'qua', rotulo2: '07', noPeriodo: true });
    expect(dias[0].dica).toBe('qua 07/10: 1 regular, 1 extra · clique para ver o dia');
    expect(dias[1].total).toBe(0);
    expect(dias[7].noPeriodo).toBe(false);
  });

  it('RN-6: opções do chip com a quantidade no período; Status na ordem do design; "A definir"', () => {
    const lista = [
      v('1'),
      atrasada('2', { motorista: null }),
      v('3', { excluida: true }),
      v('4', { status: 'programada' }),
    ];
    const nomes = new Map([['302', 'Contagem (Cidade Industrial) → Ferrovale']]);
    expect(opcoesDoChip(lista, 'status', [], nomes).map((o) => [o.rotulo, o.quantidade])).toEqual([
      ['atrasada', 1],
      ['no horário', 1],
      ['programada', 1],
      ['excluída', 1],
    ]);
    expect(opcoesDoChip(lista, 'motorista', [], nomes).map((o) => o.rotulo)).toEqual([
      'A definir',
      'Vinícius Lima',
    ]);
    expect(
      opcoesDoChip(lista, 'linha', ['104'], nomes).map((o) => [o.rotulo, o.quantidade]),
    ).toEqual([
      ['104', 0],
      ['302 · Contagem (Cidade Industrial) → Ferrovale', 3],
    ]);
  });

  it('RN-16 e RN-18: os textos da linha e a ordem por Status e Atraso, com desempate', () => {
    const l = linhaDaTabela(
      atrasada('007', {
        atrasoMin: 41,
        veiculosDosTrechos: ['1009', '1007'],
        motivo: null,
      }),
    );
    expect([l.dia, l.semana, l.prevista, l.real, l.linha, l.turno, l.onibus]).toEqual([
      '06/10',
      'ter',
      '05:10',
      '05:10',
      '302 · Contagem (Cidade Industrial) → Ferrovale',
      '1º · ida',
      '1009 → 1007',
    ]);
    expect([l.passageiros, l.situacao.rotulo, l.atraso, l.atrasoAcima, l.problema]).toEqual([
      '32 / 36',
      'atrasada',
      '+41 min',
      true,
      'Atraso de 41 min',
    ]);
    const extra = linhaDaTabela(
      v('053', {
        tipo: 'extra',
        turno: 'ADM',
        status: 'programada',
        saidaReal: null,
        passageirosEmbarcados: null,
        veiculo: null,
      }),
    );
    expect([extra.turno, extra.passageiros, extra.atraso, extra.onibus, extra.real]).toEqual([
      'ADM · ida · extra',
      '— / 36',
      '—',
      null,
      '—',
    ]);
    expect(linhaDaTabela(v('1', { saidaReal: '05:16' })).realAtrasada).toBe(true);
    expect(linhaDaTabela(v('1', { saidaReal: '05:15' })).realAtrasada).toBe(false);
    expect(linhaDaTabela(v('1', { status: 'nao_realizada', motivo: 'Pneu furado' })).problema).toBe(
      'Pneu furado',
    );

    const lista = [
      v('003'),
      atrasada('002', { atrasoMin: 14 }),
      atrasada('001', { atrasoMin: 41 }),
    ];
    expect(ordenarViagens(lista, 'atraso', 'desc').map((x) => x.numero)).toEqual([
      '001',
      '002',
      '003',
    ]);
    expect(ordenarViagens(lista, 'status', 'asc').map((x) => x.numero)).toEqual([
      '001',
      '002',
      '003',
    ]);
  });
});
