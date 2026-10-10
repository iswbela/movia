import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ModeloDeCobranca, ROTULO_DO_MODELO, reais } from '../contratos/contrato';

export type StatusDaMedicao =
  'rascunho' | 'em_conferencia' | 'enviada_ao_cliente' | 'aprovada' | 'faturada' | 'contestada';

/** Linha da lista (GET /api/medicoes). Totais gravados (RN-2); pontualidade calculada (RN-3). */
export interface ResumoDaMedicao {
  id: string;
  /** "2026-09". */
  competencia: string;
  contratoId: string;
  /** "CT-2024-007". */
  contrato: string;
  cliente: string;
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  /** Atrasos acima da tolerância do contrato. */
  atrasos: number;
  /** A tolerância de atraso do contrato ("> 10 min"); null se o contrato não está visível. */
  toleranciaMin: number | null;
  /** 99.0; null sem viagem realizada. */
  pontualidade: number | null;
  valor: number;
  status: StatusDaMedicao;
  /** "NF 1.284" quando faturada. */
  notaFiscal: string | null;
}

export interface RespostaDaLista {
  /** A competência da lista: "2026-09". */
  competencia: string;
  /** As que têm medição, da mais recente para a mais antiga. */
  competencias: string[];
  medicoes: ResumoDaMedicao[];
}

export interface RegrasDoContrato {
  modelo: ModeloDeCobranca | null;
  toleranciaMin: number;
  glosaNaoRealizada: number | null;
  glosaAtraso: number | null;
}

export interface ItemDoCalculo {
  descricao: string;
  /** A glosa vem negativa. */
  valor: number;
}

export interface FalhaDaMedicao {
  viagemId: string;
  /** "V-20260908-010". */
  viagem: string | null;
  /** "2026-09-08". */
  data: string | null;
  linha: string | null;
  turno: string | null;
  sentido: string | null;
  tipo: 'nao_realizada' | 'atraso';
  atrasoMin: number | null;
  motivo: string;
  glosa: number;
  /** "pode ser abonada" (o abono vem na 026b). */
  abonavel: boolean;
}

export interface EventoDaMedicao {
  data: string;
  hora: string;
  quem: string;
  oQue: string;
}

/** Detalhe (GET /api/medicoes/{id}). */
export interface Medicao {
  resumo: ResumoDaMedicao;
  versao: number;
  diasDeOperacao: number;
  kmEmLinha: number;
  regras: RegrasDoContrato | null;
  itens: ItemDoCalculo[];
  falhas: FalhaDaMedicao[];
  historico: EventoDaMedicao[];
}

@Injectable({ providedIn: 'root' })
export class MedicoesService {
  private readonly http = inject(HttpClient);

  /** Sem competência, a do mês anterior. */
  listar(competencia?: string | null): Observable<RespostaDaLista> {
    const params = competencia ? new HttpParams().set('competencia', competencia) : undefined;
    return this.http.get<RespostaDaLista>('/api/medicoes', { params });
  }

  buscar(id: string): Observable<Medicao> {
    return this.http.get<Medicao>(`/api/medicoes/${id}`);
  }
}

/** Quem vê Medições (RN-6): só quem vê financeiro. */
export const VEEM_MEDICOES: readonly string[] = ['administrador', 'diretor', 'administrativo'];

export function podeVerMedicoes(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MEDICOES.includes(perfil);
}

export const STATUS: { valor: StatusDaMedicao; rotulo: string }[] = [
  { valor: 'rascunho', rotulo: 'Rascunho' },
  { valor: 'em_conferencia', rotulo: 'Em conferência' },
  { valor: 'enviada_ao_cliente', rotulo: 'Enviada ao cliente' },
  { valor: 'aprovada', rotulo: 'Aprovada pelo cliente' },
  { valor: 'faturada', rotulo: 'Faturada' },
  { valor: 'contestada', rotulo: 'Contestada pelo cliente' },
];

/** Cor, ícone e texto (status sempre com os três, RN-4). */
export interface Selo {
  classe: string;
  icone: string;
  texto: string;
}

export function seloDoStatus(m: Pick<ResumoDaMedicao, 'status' | 'notaFiscal'>): Selo {
  switch (m.status) {
    case 'rascunho':
      return { classe: 'rascunho', icone: '○', texto: 'Rascunho' };
    case 'em_conferencia':
      return { classe: 'em-conferencia', icone: '◐', texto: 'Em conferência' };
    case 'enviada_ao_cliente':
      return { classe: 'enviada', icone: '▶', texto: 'Enviada ao cliente' };
    case 'aprovada':
      return { classe: 'aprovada', icone: '✓', texto: 'Aprovada pelo cliente' };
    case 'faturada':
      return {
        classe: 'faturada',
        icone: '✓',
        texto: m.notaFiscal ? `Faturada · ${m.notaFiscal}` : 'Faturada',
      };
    default:
      return { classe: 'contestada', icone: '!', texto: 'Contestada pelo cliente' };
  }
}

/**
 * A legenda do ciclo da medição, abaixo da lista (como no design): os passos na ordem, com o ícone e as
 * cores do selo de cada status.
 */
export const CICLO: Selo[] = [
  { classe: 'rascunho', icone: '○', texto: 'Rascunho' },
  { classe: 'em-conferencia', icone: '◐', texto: 'Em conferência' },
  { classe: 'enviada', icone: '▶', texto: 'Enviada ao cliente' },
  { classe: 'aprovada', icone: '✓', texto: 'Aprovada' },
  { classe: 'faturada', icone: '✓', texto: 'Faturada (nº da NF)' },
];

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

/** "2026-09" vira "setembro/2026". */
export function mesPorExtenso(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return `${MESES[Number(mes) - 1]}/${ano}`;
}

/** "2026-09" vira "Setembro/2026". */
export function rotuloDaCompetencia(competencia: string): string {
  const texto = mesPorExtenso(competencia);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** 1384 vira "1.384". */
export function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

/** 99 vira "99,0%"; null vira "—". */
export function percentual(n: number | null): string {
  return n == null
    ? '—'
    : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Valor com sinal: -2600 vira "− R$ 2.600,00". */
export function valorDoItem(valor: number): string {
  return valor < 0 ? `− ${reais(-valor)}` : reais(valor);
}

/** "2026-09-08" vira "08/09/2026". */
export function dataBr(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "Não realizada" ou "Atraso de 39 min". */
export function textoDaFalha(f: Pick<FalhaDaMedicao, 'tipo' | 'atrasoMin'>): string {
  return f.tipo === 'nao_realizada' ? 'Não realizada' : `Atraso de ${f.atrasoMin} min`;
}

/** "101 · turno C · volta". */
export function linhaTurnoSentido(f: Pick<FalhaDaMedicao, 'linha' | 'turno' | 'sentido'>): string {
  if (!f.linha) {
    return '—';
  }
  return `${f.linha} · turno ${f.turno} · ${f.sentido}`;
}

/** Glosa zero: "sem glosa no contrato" [HIPÓTESE]. */
export function textoDaGlosa(glosa: number): string {
  return glosa > 0 ? reais(glosa) : 'sem glosa no contrato';
}

/**
 * "Fixo mensal por veículo · tolerância 10 min · glosa R$ 650,00 por viagem não realizada e R$ 150,00
 * por atraso · 30 dias de operação · 27.861 km em linha".
 */
export function resumoDoContrato(m: Medicao): string {
  const partes: string[] = [];
  const r = m.regras;
  if (r) {
    if (r.modelo) {
      partes.push(ROTULO_DO_MODELO[r.modelo]);
    }
    partes.push(`tolerância ${r.toleranciaMin} min`);
    const glosas = [
      r.glosaNaoRealizada ? `${reais(r.glosaNaoRealizada)} por viagem não realizada` : null,
      r.glosaAtraso ? `${reais(r.glosaAtraso)} por atraso` : null,
    ].filter((g): g is string => !!g);
    partes.push(glosas.length > 0 ? `glosa ${glosas.join(' e ')}` : 'sem glosa no contrato');
  }
  partes.push(`${inteiro(m.diasDeOperacao)} dias de operação`);
  partes.push(`${inteiro(m.kmEmLinha)} km em linha`);
  return partes.join(' · ');
}

/** "> 10 min": os atrasos da linha contam acima da tolerância do contrato. */
export function textoDaTolerancia(toleranciaMin: number | null): string {
  return toleranciaMin == null ? '' : `> ${toleranciaMin} min`;
}

/**
 * O resumo acima da tabela, como no design: "Total medido: R$ 410.535,00 · 1 de 5 faturada". Com filtro,
 * a conta é das medições filtradas e diz de quantas: "1 medição de 5 · Total medido: ...".
 */
export function resumoDaLista(
  filtradas: ResumoDaMedicao[],
  todas: number,
  comFiltro: boolean,
): { prefixo: string; total: string; faturadas: string } {
  const n = filtradas.length;
  const faturadas = filtradas.filter((m) => m.status === 'faturada').length;
  return {
    prefixo: comFiltro ? `${n} ${n === 1 ? 'medição' : 'medições'} de ${todas} · ` : '',
    total: reais(totais(filtradas).valor),
    faturadas: `${faturadas} de ${n} ${faturadas === 1 ? 'faturada' : 'faturadas'}`,
  };
}

export interface Totais {
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  atrasos: number;
  pontualidade: number | null;
  valor: number;
}

/**
 * A linha de total das medições na tela. A pontualidade do total segue a RN-3 sobre as somas
 * (realizadas - atrasos) / realizadas, com uma casa, como o backend faz no cartão do Início.
 */
export function totais(lista: ResumoDaMedicao[]): Totais {
  const soma = (de: (m: ResumoDaMedicao) => number) => lista.reduce((t, m) => t + de(m), 0);
  const realizadas = soma((m) => m.realizadas);
  const atrasos = soma((m) => m.atrasos);
  return {
    previstas: soma((m) => m.previstas),
    realizadas,
    naoRealizadas: soma((m) => m.naoRealizadas),
    extras: soma((m) => m.extras),
    atrasos,
    pontualidade:
      realizadas > 0 ? Math.round(((realizadas - atrasos) * 1000) / realizadas) / 10 : null,
    // Em centavos, para a soma não acumular erro de ponto flutuante.
    valor: Math.round(soma((m) => Math.round(m.valor * 100))) / 100,
  };
}
