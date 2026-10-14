import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { TipoDaOcorrencia, rotuloDoTipo } from '../ocorrencias/ocorrencia';

/** A situação da pílula (037c, RN-2). */
export type SituacaoDoProblema = 'aberto' | 'andamento' | 'resolvido';

/** Um item da aba Problemas (GET /api/onibus/{id}/problemas). */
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
}

@Injectable({ providedIn: 'root' })
export class ProblemasDoOnibusService {
  private readonly http = inject(HttpClient);

  listar(onibus: string): Observable<ProblemaDoOnibus[]> {
    return this.http.get<ProblemaDoOnibus[]>(`/api/onibus/${onibus}/problemas`);
  }
}

/** O texto da pílula (RN-2). */
export const ROTULO_DA_SITUACAO_DO_PROBLEMA: Record<SituacaoDoProblema, string> = {
  aberto: 'em aberto',
  andamento: 'em andamento',
  resolvido: 'resolvido',
};

/** Uma linha da linha do tempo, pronta para a tela. */
export interface ItemDaLinhaDoTempo {
  id: string;
  /** "06/10 · 05:28". */
  quando: string;
  /** "Quebra · OC-0405" ou "Pneu furado". */
  titulo: string;
  descricao: string;
  situacao: SituacaoDoProblema;
  rotulo: string;
  /** A ocorrência (023) ou o aviso (016b). */
  rota: string[];
}

export function itemDaLinhaDoTempo(p: ProblemaDoOnibus): ItemDaLinhaDoTempo {
  const [, mes, dia] = p.data.split('-');
  const titulo =
    p.origem === 'ocorrencia'
      ? `${p.tipo ? rotuloDoTipo(p.tipo) : 'Ocorrência'} · ${p.numero ?? ''}`
      : (p.categoria ?? 'Problema avisado');
  return {
    id: p.id,
    quando: `${dia}/${mes} · ${p.hora}`,
    titulo,
    descricao: p.descricao ?? '',
    situacao: p.situacao,
    rotulo: ROTULO_DA_SITUACAO_DO_PROBLEMA[p.situacao],
    rota: p.origem === 'ocorrencia' ? ['/ocorrencias', p.id] : ['/pendencias', p.id],
  };
}

/** O selo da aba: os que não estão "resolvido" (RN-3). */
export function problemasEmAberto(itens: readonly ProblemaDoOnibus[] | null): number {
  return itens ? itens.filter((p) => p.situacao !== 'resolvido').length : 0;
}
