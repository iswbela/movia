import type { Caixa } from '../financeiro/caixa';
import type { ContaDoFinanceiro, PainelDoFinanceiro } from '../financeiro/financeiro';
import type { ResumoDaViagem } from '../viagens/viagem';
import { resumoDaReceita, resumoDasViagens, resumoDoCaixa, rotaDoDestino } from './painel-da-home';

const receita = (
  id: string,
  clienteId: string,
  competencia: string,
  valor: number,
  quitadaEm: string | null = null,
): ContaDoFinanceiro => ({
  id,
  tipo: 'receber',
  numero: id,
  descricao: `NF ${id}`,
  categoria: 'Medição',
  clienteId,
  contrato: null,
  competenciaDaMedicao: competencia,
  valor,
  vencimento: '2026-10-10',
  quitadaEm,
  ultimaCobranca: null,
});

const cliente = (id: string, nome: string) => ({
  id,
  nome,
  contatoNome: null,
  contatoCargo: null,
  contatoTelefone: null,
});

function painel(contas: ContaDoFinanceiro[]): PainelDoFinanceiro {
  return {
    hoje: '2026-10-22',
    hora: '10:32',
    clientes: ['A', 'B', 'C', 'D', 'E', 'F'].map((l) => cliente(l, `Cliente ${l} — Unidade`)),
    contratos: [],
    contas,
    competenciaAnterior: '2026-09',
    medicoesNaoEnviadas: [],
  };
}

describe('Resumos do Início', () => {
  it('receita da última competência: total, recebido, variação e a fatia de cada cliente', () => {
    const r = resumoDaReceita(
      painel([
        receita('1', 'A', '2026-09', 40_000, '2026-10-10'),
        receita('2', 'B', '2026-09', 30_000, '2026-10-10'),
        receita('3', 'C', '2026-09', 15_000, '2026-10-10'),
        receita('4', 'D', '2026-09', 10_000),
        receita('5', 'E', '2026-09', 3_000, '2026-10-10'),
        receita('6', 'F', '2026-09', 2_000, '2026-10-10'),
        receita('7', 'A', '2026-08', 80_000, '2026-09-10'),
      ]),
    )!;
    expect(r.competencia).toBe('Setembro/2026');
    expect(r.total.replace(/\s/g, ' ')).toBe('R$ 100.000,00');
    expect(r.recebimento).toBe('90,0%');
    expect(r.recebido).toBe(90);
    expect(r.variacao).toBe('+25%');
    expect(r.clientes.map((c) => `${c.nome} ${c.percentual}`)).toEqual([
      'Cliente A 40%',
      'Cliente B 30%',
      'Cliente C 15%',
      'Cliente D 10%',
      'Outros 5%',
    ]);
  });

  it('sem receita na competência, nada', () => {
    expect(resumoDaReceita(painel([receita('1', 'A', '2026-08', 1_000)]))).toBeNull();
  });

  it('as viagens canceladas e excluídas não contam; a coluna das 05:00 junta as de 05:00 a 05:29', () => {
    const v = (id: string, saida: string, status: ResumoDaViagem['status'], excluida = false) =>
      ({
        id,
        saidaPrevista: saida,
        saidaReal: null,
        status,
        excluida,
        linha: id,
      }) as ResumoDaViagem;
    const r = resumoDasViagens([
      v('1', '05:00', 'concluida'),
      v('2', '05:29', 'programada'),
      v('3', '05:30', 'cancelada'),
      v('4', '05:10', 'programada', true),
    ]);
    expect([r.concluidas, r.emAndamento, r.programadas]).toEqual([1, 0, 1]);
    const cinco = r.colunas.find((c) => c.hora === '05:00')!;
    expect(cinco.altura).toBe(100);
    expect(cinco.dica).toBe('05:00 · 1 concluída, 1 programada');
    expect(r.colunas.find((c) => c.hora === '05:30')!.altura).toBe(0);
  });

  it('fluxo de caixa: o saldo do último dia e as colunas entre o menor e o maior saldo', () => {
    const lancamento = (tipo: 'receber' | 'pagar', valor: number) => ({
      tipo,
      numero: 'X',
      descricao: 'X',
      cliente: null,
      valor,
      vencimento: '2026-10-22',
      deslocada: false,
    });
    const dia = (data: string, lancamentos: ReturnType<typeof lancamento>[]) => ({
      data,
      feriado: null,
      fimDeSemana: false,
      entradas: 0,
      saidas: 0,
      saldo: 0,
      lancamentos,
    });
    const caixa: Caixa = {
      hoje: '2026-10-22',
      saldoHoje: 1_000,
      dias: [
        dia('2026-10-22', []),
        dia('2026-10-23', [lancamento('pagar', 500)]),
        dia('2026-10-24', [lancamento('receber', 1_500)]),
      ],
      simulacao: null,
    };
    const r = resumoDoCaixa(caixa)!;
    expect(r.saldo.replace(/\s/g, ' ')).toBe('R$ 2.000,00');
    expect(r.colunas.map((c) => c.altura)).toEqual([43, 15, 100]);
    expect(resumoDoCaixa({ ...caixa, saldoHoje: null })).toBeNull();
  });

  it('o "Ver" do Financeiro leva à lista, às medições ou à rentabilidade', () => {
    expect(rotaDoDestino({ tipo: 'medicoes', competencia: '2026-09' })).toBe(
      '/financeiro/medicoes',
    );
    expect(rotaDoDestino({ tipo: 'contrato', contratoId: 'c1' })).toBe('/financeiro/rentabilidade');
    expect(rotaDoDestino({ tipo: 'cobrar', contaId: 'x' })).toBe('/financeiro/contas');
    expect(rotaDoDestino({ tipo: 'caixa', dia: '2026-10-22' })).toBe('/financeiro');
  });
});
