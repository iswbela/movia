import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Linha da lista (GET /api/linhas), demanda 014b. */
export interface ResumoDaLinha {
  id: string;
  codigo: string;
  nome: string;
  contratoId: string;
  contrato: string;
  cliente: string;
  turnos: string[];
  pontos: number;
  kmPorViagem: number | null;
  duracaoMin: number | null;
}

export interface PontoDeEmbarque {
  ordem: number;
  nome: string;
  minutosAntesDaChegada: number;
  latitude: number | null;
  longitude: number | null;
}

/** Um turno do contrato com o veículo (prefixo) e o motorista padrão, nulos se não definidos. */
export interface EscalaDoTurno {
  turnoId: string;
  turno: string;
  inicio: string;
  fim: string;
  veiculoId: string | null;
  veiculo: string | null;
  motoristaId: string | null;
  motorista: string | null;
}

/** Ficha (GET /api/linhas/{id}). */
export interface Linha {
  id: string;
  codigo: string;
  nome: string;
  contratoId: string;
  contrato: string;
  cliente: string;
  kmPorViagem: number | null;
  duracaoMin: number | null;
  pontos: PontoDeEmbarque[];
  escalaPadrao: EscalaDoTurno[];
}

@Injectable({ providedIn: 'root' })
export class LinhasService {
  private readonly http = inject(HttpClient);

  /** Com {@code contrato}, só as linhas dele. */
  listar(contrato?: string): Observable<ResumoDaLinha[]> {
    const params = contrato ? new HttpParams().set('contrato', contrato) : undefined;
    return this.http.get<ResumoDaLinha[]>('/api/linhas', { params });
  }

  buscar(id: string): Observable<Linha> {
    return this.http.get<Linha>(`/api/linhas/${id}`);
  }
}

const KM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** 62 vira "62 km"; sem valor, "—". */
export function textoDoKm(km: number | null): string {
  return km == null ? '—' : `${KM.format(km)} km`;
}

/** 75 vira "75 min"; sem valor, "—". */
export function textoDaDuracao(minutos: number | null): string {
  return minutos == null ? '—' : `${minutos} min`;
}
