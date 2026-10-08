import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type TipoDeVeiculo = 'onibus' | 'micro' | 'van';

/** Ônibus como a API devolve (GET /api/onibus). */
export interface Onibus {
  id: string;
  prefixo: string;
  placa: string;
  tipo: TipoDeVeiculo;
  modelo: string;
  carroceria: string | null;
  ano: number;
  lugares: number;
  kmAtual: number | null;
  arCondicionado: boolean;
  acessibilidade: boolean;
  ativo: boolean;
}

export const ROTULO_DO_TIPO: Record<TipoDeVeiculo, string> = {
  onibus: 'Ônibus',
  micro: 'Micro',
  van: 'Van',
};

@Injectable({ providedIn: 'root' })
export class OnibusService {
  private readonly http = inject(HttpClient);

  listar(): Observable<Onibus[]> {
    return this.http.get<Onibus[]>('/api/onibus');
  }
}

/** Idade em anos a partir do ano corrente, nunca menor que zero (RN-4 da demanda 005). */
export function idade(ano: number, anoAtual: number): number {
  return Math.max(0, anoAtual - ano);
}

export function textoDaIdade(anos: number): string {
  if (anos === 0) {
    return 'menos de 1 ano';
  }
  return anos === 1 ? '1 ano' : `${anos} anos`;
}

const MILHAR = new Intl.NumberFormat('pt-BR');

export function textoDoKm(km: number | null): string {
  return km == null ? '—' : MILHAR.format(km);
}
