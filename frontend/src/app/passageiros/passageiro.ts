import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Passageiro da linha (GET /api/passageiros?linha=), demanda 022. Só nome, matrícula e ponto (LGPD). */
export interface Passageiro {
  id: string;
  nome: string;
  matricula: string;
  turno: string;
  pontoOrdem: number;
  ponto: string;
}

export interface ContagemDoTurno {
  turno: string;
  total: number;
}

/** Uma linha do contrato com o total de cada turno (GET /api/passageiros/contagem?contrato=). */
export interface ContagemDaLinha {
  linhaId: string;
  codigo: string;
  nome: string;
  turnos: ContagemDoTurno[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class PassageirosService {
  private readonly http = inject(HttpClient);

  daLinha(linha: string): Observable<Passageiro[]> {
    return this.http.get<Passageiro[]>('/api/passageiros', {
      params: new HttpParams().set('linha', linha),
    });
  }

  contagemDoContrato(contrato: string): Observable<ContagemDaLinha[]> {
    return this.http.get<ContagemDaLinha[]>('/api/passageiros/contagem', {
      params: new HttpParams().set('contrato', contrato),
    });
  }
}

/** 1 vira "1 passageiro"; o resto, "N passageiros". */
export function textoDePassageiros(n: number): string {
  return `${n} ${n === 1 ? 'passageiro' : 'passageiros'}`;
}
