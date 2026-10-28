import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { textoDaData } from './motorista';
import { Permissoes, tem } from '../nucleo/permissoes';

/** Folga, férias ou afastamento (034, RN-1). */
export type TipoDeAusencia = 'folga' | 'ferias' | 'afastamento';

/** Calculada na leitura pelo dia de hoje em São Paulo (RN-5). */
export type SituacaoDaAusencia = 'EM_CURSO' | 'MARCADA' | 'ENCERRADA' | 'CANCELADA';

/** Uma linha da aba Ausências, como a API devolve (GET /api/motoristas/{id}/ausencias). */
export interface Ausencia {
  id: string;
  tipo: TipoDeAusencia;
  /** "Folga", "Férias", "Afastamento". */
  rotulo: string;
  /** aaaa-mm-dd. */
  inicio: string;
  fim: string;
  dias: number;
  observacao: string | null;
  situacao: SituacaoDaAusencia;
  /** O nome de quem registrou, ou "Sistema". */
  registradaPor: string;
  registradaEm: string | null;
  cancelamento: { por: string; em: string; motivo: string } | null;
  versao: number;
}

/** O chip do alto da ficha (RN-14): "Folga hoje", "Férias até 20/10/2026". */
export interface AusenciaDeHoje {
  tipo: TipoDeAusencia;
  fim: string;
  texto: string;
}

/** As viagens programadas do motorista no período (RN-12), com o aviso pronto. */
export interface AvisoDasViagens {
  viagens: { id: string; numero: string; data: string; saida: string }[];
  texto: string | null;
}

/** O que o painel envia. Datas aaaa-mm-dd. */
export interface PedidoDeAusencia {
  tipo: TipoDeAusencia;
  inicio: string | null;
  fim: string | null;
  observacao: string | null;
}

export const TIPOS_DE_AUSENCIA: { valor: TipoDeAusencia; rotulo: string }[] = [
  { valor: 'folga', rotulo: 'Folga' },
  { valor: 'ferias', rotulo: 'Férias' },
  { valor: 'afastamento', rotulo: 'Afastamento' },
];

/** Registram, editam e cancelam (RN-15): quem tem `registrar_ausencias` (050a); o administrativo só consulta. */
export function podeAlterarAusencias(permissoes: Permissoes): boolean {
  return tem(permissoes, 'registrar_ausencias');
}

/** "21/09/2026 a 20/10/2026 · 30 dias"; um dia só, "06/10/2026" (RN-13). */
export function periodoDaAusencia(a: Pick<Ausencia, 'inicio' | 'fim' | 'dias'>): string {
  if (a.inicio === a.fim) {
    return textoDaData(a.inicio);
  }
  return `${textoDaData(a.inicio)} a ${textoDaData(a.fim)} · ${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`;
}

/** "Em curso", "Marcada · começa em 10/10/2026", "Encerrada", "Cancelada" (RN-5). */
export function situacaoDaAusencia(a: Pick<Ausencia, 'situacao' | 'inicio'>): string {
  switch (a.situacao) {
    case 'EM_CURSO':
      return 'Em curso';
    case 'MARCADA':
      return `Marcada · começa em ${textoDaData(a.inicio)}`;
    case 'ENCERRADA':
      return 'Encerrada';
    default:
      return 'Cancelada';
  }
}

/** "Cancelada por Júlio Ramos em 06/10/2026: Trocou com Luiz Batista" (RN-7). */
export function notaDoCancelamento(a: Ausencia): string | null {
  const c = a.cancelamento;
  return c ? `Cancelada por ${c.por} em ${textoDaData(c.em)}: ${c.motivo}` : null;
}

/** "a folga", "as férias", "o afastamento". */
function comArtigo(tipo: TipoDeAusencia): string {
  return tipo === 'ferias' ? 'as férias' : tipo === 'afastamento' ? 'o afastamento' : 'a folga';
}

/**
 * "Cancelar a folga de Thiago Santos em 06/10/2026?"; com período, "Cancelar as férias de Rafael Freitas
 * de 21/09/2026 a 20/10/2026?" (RN-7).
 */
export function perguntaDoCancelamento(a: Ausencia, nome: string): string {
  const periodo =
    a.inicio === a.fim
      ? `em ${textoDaData(a.inicio)}`
      : `de ${textoDaData(a.inicio)} a ${textoDaData(a.fim)}`;
  return `Cancelar ${comArtigo(a.tipo)} de ${nome} ${periodo}?`;
}

/** Só a marcada e a em curso podem ser editadas e canceladas (RN-6 e RN-7). */
export function alteravel(a: Ausencia): boolean {
  return a.situacao === 'EM_CURSO' || a.situacao === 'MARCADA';
}

@Injectable({ providedIn: 'root' })
export class AusenciasService {
  private readonly http = inject(HttpClient);

  listar(motorista: string): Observable<Ausencia[]> {
    return this.http.get<Ausencia[]>(`/api/motoristas/${motorista}/ausencias`);
  }

  /** As viagens programadas do motorista no período, para o aviso antes de gravar (RN-12). */
  aviso(motorista: string, inicio: string, fim: string): Observable<AvisoDasViagens> {
    return this.http.get<AvisoDasViagens>(`/api/motoristas/${motorista}/ausencias/viagens`, {
      params: { inicio, fim },
    });
  }

  registrar(motorista: string, pedido: PedidoDeAusencia): Observable<Ausencia> {
    return this.http.post<Ausencia>(`/api/motoristas/${motorista}/ausencias`, pedido);
  }

  editar(motorista: string, ausencia: Ausencia, pedido: PedidoDeAusencia): Observable<Ausencia> {
    return this.http.put<Ausencia>(`/api/motoristas/${motorista}/ausencias/${ausencia.id}`, {
      versao: ausencia.versao,
      ...pedido,
    });
  }

  cancelar(motorista: string, ausencia: Ausencia, motivo: string): Observable<Ausencia> {
    return this.http.post<Ausencia>(`/api/motoristas/${motorista}/ausencias/${ausencia.id}/cancelar`, {
      versao: ausencia.versao,
      motivo,
    });
  }
}
