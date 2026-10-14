import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ItemDoPlano } from '../manutencao/manutencao';

/** Grupos da tela, na ordem do resumo (design Alertas). */
export type SeveridadeDoAlerta = 'vencido' | 'critico' | 'atencao' | 'planejamento';

export const SEVERIDADES: readonly SeveridadeDoAlerta[] = ['vencido', 'critico', 'atencao', 'planejamento'];

/** Um alerta de documento (016a), de preventiva (017a) ou um aviso de problema (016c), calculado na hora. */
export interface Alerta {
  severidade: SeveridadeDoAlerta;
  categoria: 'documento' | 'preventiva' | 'problema';
  /** "Licença de fretamento — ônibus 1011", "Alinhamento e balanceamento — ônibus 1003". */
  texto: string;
  /**
   * "vencido há 6 dias", "vence em 9 dias", "sem data — completar", "vencida há 1.200 km"; no aviso,
   * "Em andamento · Júlio Ramos (tráfego)".
   */
  prazo: string;
  /** aaaa-mm-dd embaixo do prazo (a validade; na preventiva, o próximo); nulo em "sem data". */
  validade: string | null;
  /** O texto embaixo do prazo quando não há data: "por km" na preventiva só por km; "avisado às 05:29". */
  complemento?: string | null;
  donoTipo: 'veiculo' | 'motorista';
  donoId: string;
  /**
   * Na preventiva, o item do plano com a OS aberta (024c), para os atalhos. No aviso, `{ pendencia }`
   * (016c): leia com {@link idDoAviso}. No documento, o tipo e o documento atual (033a): leia com
   * {@link documentoDoAlerta}.
   */
  detalhe?: ItemDoPlano | null;
}

/**
 * O `detalhe` de uma linha de documento (033a, RN-8 e RN-14): o que "Anexar" precisa para abrir o modal
 * da 011a sem ler a aba do dono.
 */
export interface DocumentoDoAlerta {
  tipoId: string;
  /** O documento atual; nulo no "sem data — completar" (modo "Informar documento"). */
  documentoId: string | null;
  /** "Seguro APP/RC". */
  tipo: string;
  obrigatorio: boolean;
  /** Como o dono aparece no texto: "ônibus 1003", "Rogério Campos". */
  dono: string;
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

  /**
   * O total do sino e do número ao lado de "Alertas" no menu (016a; 033a, RN-13): um valor só, de uma
   * consulta por navegação. Nulo enquanto não chega ou se a consulta falhar (sem número). A tela de
   * Alertas o atualiza depois de anexar, sem recarregar a página.
   */
  readonly totalNoTopo = signal<number | null>(null);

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

/** O id do aviso de uma linha "problema", para "Ver o aviso" (016c, RN-16); nulo nas outras. */
export function idDoAviso(a: Alerta): string | null {
  if (a.categoria !== 'problema') {
    return null;
  }
  const detalhe = a.detalhe as unknown as { pendencia?: string } | null | undefined;
  return detalhe?.pendencia ?? null;
}

/** Ficha do dono na aba Documentos (011a, RN-13; 011b, RN-5). */
export function rotaDoDono(a: Alerta): string {
  const base = a.donoTipo === 'veiculo' ? '/cadastros/onibus/' : '/cadastros/motoristas/';
  return base + a.donoId;
}

/** O tipo e o documento atual de uma linha de documento (033a); nulo nas outras categorias. */
export function documentoDoAlerta(a: Alerta): DocumentoDoAlerta | null {
  if (a.categoria !== 'documento' || !a.detalhe) {
    return null;
  }
  const detalhe = a.detalhe as unknown as Partial<DocumentoDoAlerta>;
  return detalhe.tipoId ? (detalhe as DocumentoDoAlerta) : null;
}
