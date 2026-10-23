import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Gravidade, TipoDaOcorrencia } from '../ocorrencias/ocorrencia';

/** A situação do problema (037c, RN-2). */
export type SituacaoDoProblema = 'aberto' | 'andamento' | 'resolvido';

/** Um problema do ônibus (GET /api/onibus/{id}/problemas): as ocorrências e os avisos dos últimos 90 dias. */
export interface ProblemaDoOnibus {
  origem: 'ocorrencia' | 'aviso';
  id: string;
  /** "2026-10-06", no horário de Brasília. */
  data: string;
  /** "05:28". */
  hora: string;
  /** Só na ocorrência. */
  tipo: TipoDaOcorrencia | null;
  /** "OC-0405"; só na ocorrência. */
  numero: string | null;
  /** "Pneu furado"; só no aviso. */
  categoria: string | null;
  descricao: string | null;
  situacao: SituacaoDoProblema;
  /**
   * A OS ligada (042, RN-12): a da ocorrência; sem ela, a do aviso ligado à ocorrência; no aviso, a dele.
   * Nula sem.
   */
  os: string | null;
  /** Só na ocorrência (042, RN-11). */
  gravidade: Gravidade | null;
}

@Injectable({ providedIn: 'root' })
export class ProblemasDoOnibusService {
  private readonly http = inject(HttpClient);

  listar(onibus: string): Observable<ProblemaDoOnibus[]> {
    return this.http.get<ProblemaDoOnibus[]>(`/api/onibus/${onibus}/problemas`);
  }
}
