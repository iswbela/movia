import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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
}

@Injectable({ providedIn: 'root' })
export class RelatoriosService {
  private readonly http = inject(HttpClient);

  /** Sem mês, o anterior ao de hoje. */
  doMes(mes?: string | null): Observable<Relatorio> {
    const params = mes ? new HttpParams().set('mes', mes) : undefined;
    return this.http.get<Relatorio>('/api/relatorios', { params });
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

/** Rótulo do seletor: "setembro de 2026"; o mês atual, "outubro (até hoje)". */
export function rotuloDoMes(mes: string, mesAtual: string): string {
  return mes === mesAtual
    ? nomeDoMes(mes, mesAtual)
    : `${nomeDoMes(mes, mesAtual)} de ${mes.split('-')[0]}`;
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
