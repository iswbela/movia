import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';

import type { ContratoDaRentabilidade, Rentabilidade } from '../financeiro/rentabilidade';
import type { RespostaDaLista, ResumoDaMedicao } from '../medicoes/medicao';
import { StatusDaOcorrencia, TipoDaOcorrencia } from '../ocorrencias/ocorrencia';

/** Contas do mês (RN-2): só as viagens regulares já terminadas. */
export interface Totais {
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  atrasos: number;
  /** 99.1; null sem viagem realizada. */
  pontualidade: number | null;
}

export interface FalhaDoCliente {
  viagemId: string;
  /** "007". */
  numero: string;
  /** "V-20260916-007". */
  codigo: string;
  /** "2026-09-16". */
  data: string;
  linha: string;
  turno: string;
  sentido: string;
  tipo: 'atraso' | 'nao_realizada';
  atrasoMin: number;
  motivo: string | null;
}

export interface OcorrenciaDoRelatorio {
  id: string;
  /** "OC-0405". */
  numero: string;
  data: string;
  hora: string;
  tipo: TipoDaOcorrencia;
  status: StatusDaOcorrencia;
}

export interface LinhaDoCliente {
  clienteId: string;
  cliente: string;
  /** ["CT-2024-007"]. */
  contratos: string[];
  totais: Totais;
  falhas: FalhaDoCliente[];
  ocorrencias: OcorrenciaDoRelatorio[];
}

export interface Motivo {
  /** O texto da viagem, sem categorias. */
  motivo: string;
  atrasos: number;
  naoRealizadas: number;
  total: number;
}

/** GET /api/relatorios?mes=2026-09. */
export interface Relatorio {
  /** "2026-09". */
  mes: string;
  /** O mês de hoje, que aparece "até hoje". */
  mesAtual: string;
  resumo: Totais;
  /** Da maior pontualidade para a menor, pelo valor sem arredondar. */
  clientes: LinhaDoCliente[];
  /** Ocorrências sem viagem (RN-3). */
  semCliente: OcorrenciaDoRelatorio[];
  motivos: Motivo[];
  /** Viagens extras concluídas no mês (039, RN-5). */
  extras: number;
  /** Veículos distintos das viagens concluídas do mês (039, RN-4). */
  veiculos: number;
  /** Um por dia do mês; no mês atual, só até hoje (039, RN-7). */
  dias: DiaDoRelatorio[];
}

/** Um dia do mês, com a contagem da 029 (RN-2). */
export interface DiaDoRelatorio {
  /** "2026-09-01". */
  data: string;
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  /** O motivo de cada não realizada do dia. */
  motivos: string[];
}

/** O dinheiro do mês (039, RN-2): as medições (026) e os custos estimados (028) da competência. */
export interface DinheiroDoMes {
  medicoes: ResumoDaMedicao[];
  custos: ContratoDaRentabilidade[];
}

@Injectable({ providedIn: 'root' })
export class RelatoriosService {
  private readonly http = inject(HttpClient);

  /** Sem mês, o anterior ao de hoje. */
  doMes(mes?: string | null): Observable<Relatorio> {
    const params = mes ? new HttpParams().set('mes', mes) : undefined;
    return this.http.get<Relatorio>('/api/relatorios', { params });
  }

  /**
   * O dinheiro da competência (039, RN-2), só para quem vê o Financeiro (RN-8). Uma resposta de outra
   * competência não conta: vira lista vazia.
   */
  dinheiro(mes: string): Observable<DinheiroDoMes> {
    const params = new HttpParams().set('competencia', mes);
    return forkJoin({
      medicoes: this.http.get<RespostaDaLista>('/api/medicoes', { params }),
      rentabilidade: this.http.get<Rentabilidade>('/api/rentabilidade', { params }),
    }).pipe(
      map(({ medicoes, rentabilidade }) => ({
        medicoes: medicoes.competencia === mes ? medicoes.medicoes : [],
        custos: rentabilidade.competencia === mes ? rentabilidade.contratos : [],
      })),
    );
  }
}

/** Quem vê Relatórios (RN-4): operação, sem valores; a manutenção não. */
export const VEEM_RELATORIOS: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
];

export function podeVerRelatorios(perfil: string | undefined): boolean {
  return !!perfil && VEEM_RELATORIOS.includes(perfil);
}

/** O valor de `?cliente=` para a linha das ocorrências sem viagem. */
export const SEM_CLIENTE = 'sem-cliente';

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** "2026-09" vira "setembro"; o mês atual, "outubro (até hoje)". */
export function nomeDoMes(mes: string, mesAtual: string): string {
  const nome = MESES[Number(mes.split('-')[1]) - 1];
  return mes === mesAtual ? `${nome} (até hoje)` : nome;
}

/** "2026-09" vira "Setembro 2026" (039, RN-4). */
export function mesComAno(mes: string): string {
  const nome = MESES[Number(mes.split('-')[1]) - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} ${mes.split('-')[0]}`;
}

/** Rótulo do botão do mês (039, RN-4): "Setembro 2026"; o mês atual, "Outubro 2026 (até hoje)". */
export function rotuloDoMes(mes: string, mesAtual: string): string {
  return mes === mesAtual ? `${mesComAno(mes)} (até hoje)` : mesComAno(mes);
}

/** O mês atual e os 11 anteriores, do mais recente para o mais antigo [HIPÓTESE]. */
export function mesesDoSeletor(mesAtual: string, quantos = 12): string[] {
  const [ano, mes] = mesAtual.split('-').map(Number);
  return Array.from({ length: quantos }, (_, i) => {
    const total = ano * 12 + (mes - 1) - i;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  });
}

/** 1384 vira "1.384". */
export function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

/** 99.1 vira "99,1%"; null vira "—". */
export function percentual(n: number | null): string {
  return n == null
    ? '—'
    : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Eixo da barra de pontualidade, como no design: de 97% a 100%. */
export const EIXO_MINIMO = 97;

/** Largura da barra em %: 98,8% vira 60%; abaixo de 97%, a barra fica vazia. */
export function larguraDaBarra(pontualidade: number | null): number {
  if (pontualidade == null) {
    return 0;
  }
  const largura = ((pontualidade - EIXO_MINIMO) / (100 - EIXO_MINIMO)) * 100;
  return Math.round(Math.min(100, Math.max(0, largura)) * 10) / 10;
}

/** As marcas embaixo do cartão "Pontualidade por contrato": 97%, 98%, 99% e 100%, com a posição em %. */
export const MARCAS_DO_EIXO: { valor: number; posicao: number }[] = [97, 98, 99, 100].map(
  (valor) => ({ valor, posicao: larguraDaBarra(valor) }),
);

/** "2026-09-16" vira "16/09". */
export function diaEMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** "Não realizada" ou "Atraso de 39 min". */
export function textoDaFalha(f: Pick<FalhaDoCliente, 'tipo' | 'atrasoMin'>): string {
  return f.tipo === 'nao_realizada' ? 'Não realizada' : `Atraso de ${f.atrasoMin} min`;
}

/** "302 · turno 1º · ida". */
export function linhaTurnoSentido(f: Pick<FalhaDoCliente, 'linha' | 'turno' | 'sentido'>): string {
  return `${f.linha} · turno ${f.turno} · ${f.sentido}`;
}

/** "N atraso/atrasos". */
export function plural(n: number, singular: string, pluralDe: string): string {
  return `${inteiro(n)} ${n === 1 ? singular : pluralDe}`;
}

// ---------------------------------------------------------------------------------------------------------
// Demanda 039: a apresentação do design (contas da RN-3, todas meia para cima)
// ---------------------------------------------------------------------------------------------------------

/** Meia para cima com `casas` casas, também no negativo (−18,45 vira −18,5). */
export function arredondar(n: number, casas = 1): number {
  const f = 10 ** casas;
  return (Math.sign(n) * Math.round(Math.abs(n) * f + 1e-9)) / f;
}

/** 99.6 vira "99,6"; −18.5 vira "−18,5". */
export function umaCasa(n: number): string {
  const v = arredondar(n);
  const texto = Math.abs(v).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${v < 0 ? '−' : ''}${texto}`;
}

/** 410535 vira "410,5" (mil reais, uma casa). */
export function emMil(valor: number): string {
  return umaCasa(valor / 1000);
}

/** 410535 vira "R$ 410,5 mil"; −4123 vira "−R$ 4,1 mil". */
export function milReais(valor: number): string {
  const texto = emMil(Math.abs(valor));
  return `${valor < 0 && texto !== '0,0' ? '−' : ''}R$ ${texto} mil`;
}

/** Parte ÷ todo em %, com uma casa: 1379 de 1384 vira "99,6%"; sem todo, "—". */
export function porcento(parte: number, todo: number): string {
  return todo ? `${umaCasa((parte / todo) * 100)}%` : '—';
}

/** "1º a 30/09/2026" ou, até hoje, "1º a 06/10/2026". */
export function periodo(mes: string, ultimoDia: string | null): string {
  const [ano, m] = mes.split('-').map(Number);
  const fim =
    ultimoDia ?? `${mes}-${String(new Date(Date.UTC(ano, m, 0)).getUTCDate()).padStart(2, '0')}`;
  const [, mm, dd] = fim.split('-');
  return `1º a ${dd}/${mm}/${ano}`;
}

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** 0 é domingo e 6 é sábado. */
export function diaDaSemana(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** "2026-09-01" vira "ter, 01/09". */
export function tituloDoDia(iso: string): string {
  return `${DIAS_DA_SEMANA[diaDaSemana(iso)]}, ${diaEMes(iso)}`;
}

/** Sábado e domingo; feriado não é reconhecido (RN-7). */
export function fimDeSemana(iso: string): boolean {
  const d = diaDaSemana(iso);
  return d === 0 || d === 6;
}

/** RN-7: o primeiro múltiplo de 20 acima do maior dia (52 vira 60); no mínimo 20. */
export function tetoDaEscala(dias: DiaDoRelatorio[]): number {
  const maior = Math.max(0, ...dias.map((d) => d.previstas + d.extras));
  return Math.max(20, (Math.floor(maior / 20) + 1) * 20);
}

/** As marcas da escala: 0 · 20 · 40 · 60. */
export function marcasDaEscala(teto: number): number[] {
  return Array.from({ length: teto / 20 + 1 }, (_, i) => i * 20);
}

/** Linha do quadro "Atrasos e viagens perdidas". */
export type LinhaDoMotivo = Motivo & { outros: boolean };

export const OUTROS_MOTIVOS = 'Outros motivos';

/**
 * RN-6: no máximo 6 linhas. Até 6 motivos, todos; acima disso, os 5 com mais falhas (no empate, pela ordem
 * alfabética) e "Outros motivos" com a soma dos demais.
 */
export function linhasDosMotivos(motivos: Motivo[]): LinhaDoMotivo[] {
  const ordem = [...motivos].sort(
    (a, b) => b.total - a.total || a.motivo.localeCompare(b.motivo, 'pt-BR'),
  );
  if (ordem.length <= 6) {
    return ordem.map((m) => ({ ...m, outros: false }));
  }
  const resto = ordem.slice(5);
  const soma = (k: 'atrasos' | 'naoRealizadas' | 'total') => resto.reduce((t, m) => t + m[k], 0);
  return [
    ...ordem.slice(0, 5).map((m) => ({ ...m, outros: false })),
    {
      motivo: OUTROS_MOTIVOS,
      atrasos: soma('atrasos'),
      naoRealizadas: soma('naoRealizadas'),
      total: soma('total'),
      outros: true,
    },
  ];
}

/** As cores da rosca, na ordem do design (RN-11): azul, roxo, laranja, verde e amarelo. */
export const CORES_DA_ROSCA = ['azul', 'roxo', 'laranja', 'verde', 'amarelo'] as const;

export interface FatiaDaRosca {
  cliente: string;
  valor: number;
  /** Em %, sem arredondar. */
  participacao: number;
  cor: (typeof CORES_DA_ROSCA)[number];
  /** "comprimento resto" no círculo de perímetro 100, com um respiro entre as fatias, como no design. */
  traco: string;
  deslocamento: number;
}

/** RN-11: uma fatia por cliente, do maior valor para o menor. */
export function fatiasDaRosca(medicoes: ResumoDaMedicao[]): FatiaDaRosca[] {
  const porCliente = new Map<string, number>();
  for (const m of medicoes) {
    porCliente.set(m.cliente, (porCliente.get(m.cliente) ?? 0) + m.valor);
  }
  const total = [...porCliente.values()].reduce((t, v) => t + v, 0);
  if (!total) {
    return [];
  }
  let acumulado = 0;
  return [...porCliente.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
    .map(([cliente, valor], i) => {
      const participacao = (valor / total) * 100;
      const comprimento = Math.max(participacao - 0.8, 0.2);
      const fatia: FatiaDaRosca = {
        cliente,
        valor,
        participacao,
        cor: CORES_DA_ROSCA[i % CORES_DA_ROSCA.length],
        traco: `${comprimento} ${100 - comprimento}`,
        deslocamento: -acumulado,
      };
      acumulado += participacao;
      return fatia;
    });
}

/** Soma dos 4 custos estimados (028, RN-2). */
export function custoTotal(c: ContratoDaRentabilidade): number {
  const k = c.custos;
  return k.combustivel + k.motoristas + k.manutencao + k.veiculos;
}

/** A cor da margem (RN-10): verde a partir de 20%, amarelo de 12% a 20%, laranja abaixo; vermelho no negativo. */
export function corDaMargem(margem: number): 'verde' | 'amarelo' | 'laranja' | 'negativa' {
  const m = arredondar(margem);
  if (m < 0) return 'negativa';
  if (m >= 20) return 'verde';
  if (m >= 12) return 'amarelo';
  return 'laranja';
}

/** Largura da barra da margem, de 0% a 30% (RN-10). */
export function larguraDaMargem(margem: number): number {
  return Math.round((Math.min(30, Math.max(0, margem)) / 30) * 1000) / 10;
}
