import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { reais } from '../contratos/contrato';

/**
 * Uma linha da tabela (GET /api/rentabilidade). Custos estimados gravados (028, RN-4); a receita é o valor
 * da medição, lido na hora (RN-2); custo total, margem e margem % calculados no backend (RN-3).
 */
export interface LinhaDaRentabilidade {
  contratoId: string;
  /** "CT-2024-007". */
  contrato: string;
  cliente: string;
  /** A medição do contrato na competência, para o link da receita; null sem medição. */
  medicaoId: string | null;
  /** null sem medição. */
  receita: number | null;
  combustivel: number;
  motoristas: number;
  motoristasAlocados: number;
  manutencao: number;
  /** Seguro e depreciação. */
  veiculos: number;
  kmEstimado: number;
  custoTotal: number;
  /** null sem receita. */
  margem: number | null;
  /** -18.5; null sem receita. */
  margemPercentual: number | null;
}

/** A linha de total: receita e margem só dos contratos com medição [HIPÓTESE]. */
export interface TotalDaRentabilidade {
  receita: number | null;
  combustivel: number;
  motoristas: number;
  motoristasAlocados: number;
  manutencao: number;
  veiculos: number;
  custoTotal: number;
  margem: number | null;
  margemPercentual: number | null;
}

export interface TabelaDeRentabilidade {
  /** "2026-09". */
  competencia: string;
  /** As que têm custo, da mais recente para a mais antiga. */
  competencias: string[];
  contratos: LinhaDaRentabilidade[];
  /** null quando o mês não tem custo. */
  total: TotalDaRentabilidade | null;
}

@Injectable({ providedIn: 'root' })
export class RentabilidadeService {
  private readonly http = inject(HttpClient);

  /** Sem competência, a do mês anterior. */
  tabela(competencia?: string | null): Observable<TabelaDeRentabilidade> {
    const params = competencia ? new HttpParams().set('competencia', competencia) : undefined;
    return this.http.get<TabelaDeRentabilidade>('/api/rentabilidade', { params });
  }
}

/** Quem vê Rentabilidade (RN-5): administrador, diretor e administrativo. */
export const VEEM_RENTABILIDADE: readonly string[] = ['administrador', 'diretor', 'administrativo'];

export function podeVerRentabilidade(perfil: string | undefined): boolean {
  return !!perfil && VEEM_RENTABILIDADE.includes(perfil);
}

/** O sinal de menos tipográfico, como no design: "−R$ 4.123,00". */
const MENOS = '−';

/** Valor com sinal: -4123 vira "−R$ 4.123,00"; null vira "—". */
export function reaisComSinal(valor: number | null): string {
  if (valor == null) {
    return '—';
  }
  return valor < 0 ? `${MENOS}${reais(-valor)}` : reais(valor);
}

/** -18.5 vira "−18,5%"; null vira "—". */
export function percentualComSinal(valor: number | null): string {
  if (valor == null) {
    return '—';
  }
  const texto = Math.abs(valor).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return valor < 0 ? `${MENOS}${texto}%` : `${texto}%`;
}

/** "R$ 74.200,00 (14 mot.)". */
export function custoDosMotoristas(valor: number, alocados: number): string {
  return `${reais(valor)} (${alocados} mot.)`;
}

/** Margem abaixo de zero: vermelha, com ícone e "prejuízo". */
export function emPrejuizo(margem: number | null): boolean {
  return margem != null && margem < 0;
}
