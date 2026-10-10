import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ItemDoPlano } from '../manutencao/manutencao';

/** Grupos da tela, na ordem do resumo (design Alertas). */
export type SeveridadeDoAlerta = 'vencido' | 'critico' | 'atencao' | 'planejamento';

export const SEVERIDADES: readonly SeveridadeDoAlerta[] = ['vencido', 'critico', 'atencao', 'planejamento'];

/** Um alerta de documento (016a) ou de preventiva (017a), calculado na hora pelo backend. */
export interface Alerta {
  severidade: SeveridadeDoAlerta;
  categoria: 'documento' | 'preventiva';
  /** "Licença de fretamento — ônibus 1011", "Alinhamento e balanceamento — ônibus 1003". */
  texto: string;
  /** "vencido há 6 dias", "vence em 9 dias", "sem data — completar", "vencida há 1.200 km". */
  prazo: string;
  /** aaaa-mm-dd embaixo do prazo (a validade; na preventiva, o próximo); nulo em "sem data". */
  validade: string | null;
  /** O texto embaixo do prazo quando não há data: "por km" na preventiva só por km. */
  complemento?: string | null;
  donoTipo: 'veiculo' | 'motorista';
  donoId: string;
  /** Na preventiva, o item do plano com a OS aberta (024c), para os atalhos; nulo no documento. */
  detalhe?: ItemDoPlano | null;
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
