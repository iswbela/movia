import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Grupos da tela, na ordem do resumo (design Alertas). */
export type SeveridadeDoAlerta = 'vencido' | 'critico' | 'atencao' | 'planejamento';

export const SEVERIDADES: readonly SeveridadeDoAlerta[] = ['vencido', 'critico', 'atencao', 'planejamento'];

/** Um alerta de documento, calculado na hora pelo backend (016a). */
export interface Alerta {
  severidade: SeveridadeDoAlerta;
  categoria: 'documento';
  /** "Licença de fretamento — ônibus 1011". */
  texto: string;
  /** "vencido há 6 dias", "vence em 9 dias", "sem data — completar". */
  prazo: string;
  /** aaaa-mm-dd; nulo em "sem data". */
  validade: string | null;
  donoTipo: 'veiculo' | 'motorista';
  donoId: string;
}

/** Resposta de `GET /api/alertas`: as faixas da empresa e os alertas que o perfil vê. */
export interface PainelDeAlertas {
  criticoDias: number;
  atencaoDias: number;
  alertas: Alerta[];
}

@Injectable({ providedIn: 'root' })
export class AlertasService {
  private readonly http = inject(HttpClient);

  listar(): Observable<PainelDeAlertas> {
    return this.http.get<PainelDeAlertas>('/api/alertas');
  }

  /** O número do sino do topo. */
  total(): Observable<number> {
    return this.http.get<{ total: number }>('/api/alertas/total').pipe(map((r) => r.total));
  }
}

/** "2026-09-30" vira "30/09/2026". */
export function dataBrasileira(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Ficha do dono na aba Documentos (011a, RN-13; 011b, RN-5). */
export function rotaDoDono(a: Alerta): string {
  const base = a.donoTipo === 'veiculo' ? '/cadastros/onibus/' : '/cadastros/motoristas/';
  return base + a.donoId;
}
