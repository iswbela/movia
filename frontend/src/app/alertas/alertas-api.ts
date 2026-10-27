import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ItemDoPlano } from '../manutencao/manutencao';

/** Grupos da tela, na ordem do resumo (design Alertas). */
export type SeveridadeDoAlerta = 'vencido' | 'critico' | 'atencao' | 'planejamento';

export const SEVERIDADES: readonly SeveridadeDoAlerta[] = ['vencido', 'critico', 'atencao', 'planejamento'];

/**
 * Um alerta de documento (016a), de preventiva (017a), um aviso de problema (016c) ou uma infração da jornada do
 * ponto (047c), calculado na hora.
 */
export interface Alerta {
  severidade: SeveridadeDoAlerta;
  categoria: 'documento' | 'preventiva' | 'problema' | 'jornada';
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
  /**
   * A pendência de prazo aberta da linha (017b, RN-12): o chip "aberta · Escritório" ou "em andamento ·
   * Patrícia Moura", que abre o painel. Nulo na linha sem pendência (Planejamento ou item novo).
   */
  acompanhamento?: Acompanhamento | null;
}

/** O chip do estado da pendência de prazo (017b, RN-12). */
export interface Acompanhamento {
  pendencia: string;
  status: 'aberta' | 'em_andamento';
  rotulo: string;
}

/** A situação da conferência de prazos de hoje (017b, RN-15). */
export type SituacaoDaConferencia = 'em_dia' | 'falhou' | 'atrasada' | 'aguardando';

/** Resposta de `GET /api/prazos/conferencia`. */
export interface ConferenciaDePrazos {
  situacao: SituacaoDaConferencia;
  /** Instante ISO do início da conferência concluída de hoje; nulo sem nenhuma. */
  concluidaHoje: string | null;
  /** Instante ISO do início da última conferência concluída, de qualquer dia. */
  ultimaConcluida: string | null;
  /** "Conferir agora": administrador e diretor (RN-17). */
  podeConferir: boolean;
}

/** Resposta de `POST /api/prazos/conferencia` (RN-17). */
export interface ConferenciaFeita {
  abertas: number;
  encerradas: number;
  mantidas: number;
  /** "Prazos conferidos: 2 abertos, 1 encerrado." ou "Prazos conferidos. Nada mudou." */
  mensagem: string;
}

export const NAO_CONFERIU = 'Não foi possível conferir agora. Tente de novo em alguns minutos.';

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

  /** A situação da conferência de prazos de hoje (017b, RN-15). */
  conferencia(): Observable<ConferenciaDePrazos> {
    return this.http.get<ConferenciaDePrazos>('/api/prazos/conferencia');
  }

  /** "Conferir agora" (017b, RN-17): só a empresa da sessão. */
  conferirAgora(): Observable<ConferenciaFeita> {
    return this.http.post<ConferenciaFeita>('/api/prazos/conferencia', {});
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

const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const DIA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** O instante como "04:30" em São Paulo. */
export function horaDeBrasilia(instante: string): string {
  return HORA.format(new Date(instante));
}

/** O instante como "05/10/2026, 04:30" em São Paulo. */
export function diaEHoraDeBrasilia(instante: string): string {
  return `${DIA.format(new Date(instante))}, ${horaDeBrasilia(instante)}`;
}

/** Ficha do dono na aba Documentos (011a, RN-13; 011b, RN-5). */
export function rotaDoDono(a: Alerta): string {
  const base = a.donoTipo === 'veiculo' ? '/onibus/' : '/motoristas/';
  return base + a.donoId;
}

/** O `detalhe` de uma infração da jornada (047c, RN-6): o espelho no dia e a frase com os números. */
export interface InfracaoDoAlerta {
  motorista: string;
  /** "2026-09". */
  mes: string;
  /** "2026-09-30". */
  dia: string;
  tipo: string;
  frase: string;
}

/** O espelho no dia de uma linha "jornada" (047c, RN-6), para "Ver espelho"; nulo nas outras. */
export function infracaoDoAlerta(a: Alerta): InfracaoDoAlerta | null {
  if (a.categoria !== 'jornada' || !a.detalhe) {
    return null;
  }
  const detalhe = a.detalhe as unknown as Partial<InfracaoDoAlerta>;
  return detalhe.motorista && detalhe.mes && detalhe.dia ? (detalhe as InfracaoDoAlerta) : null;
}

/** O tipo e o documento atual de uma linha de documento (033a); nulo nas outras categorias. */
export function documentoDoAlerta(a: Alerta): DocumentoDoAlerta | null {
  if (a.categoria !== 'documento' || !a.detalhe) {
    return null;
  }
  const detalhe = a.detalhe as unknown as Partial<DocumentoDoAlerta>;
  return detalhe.tipoId ? (detalhe as DocumentoDoAlerta) : null;
}
