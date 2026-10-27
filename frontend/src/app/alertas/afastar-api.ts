import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Alerta, documentoDoAlerta } from './alertas-api';

/**
 * A situação de hoje do motorista na linha de Alertas (demanda 044, RN-1, RN-2 e RN-9), calculada pela Escala.
 * Só vem para o motorista com documento obrigatório vencido que tem algo a mostrar.
 */
export interface SituacaoNoAlerta {
  motoristaId: string;
  /** "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05"; nulo sem nada. */
  contexto: string | null;
  /** A linha ganha "Afastar" (e o perfil afasta). */
  afastar: boolean;
  /** O selo "Afastado após a chegada". */
  afastado: boolean;
}

/** A viagem em andamento da faixa laranja (RN-5). */
export interface EmViagem {
  id: string;
  numero: string;
  /** O código da linha ("103"). */
  linha: string;
  chegada: string | null;
}

/** Uma viagem de hoje do motorista, depois de agora (RN-6). */
export interface ViagemDeHoje {
  id: string;
  numero: string;
  saida: string;
  linha: string | null;
  sentido: string | null;
  turno: string | null;
  veiculoAtual: string | null;
  motoristaAtual: string | null;
  /** O sugerido; nulo em "Sem substituto". */
  substituto: { id: string; nome: string } | null;
}

/** Resposta de `GET /api/escala/afastar-pelo-alerta/{motorista}`: o modal (RN-4 a RN-8). */
export interface PreviaDoAfastamento {
  motoristaId: string;
  motorista: string;
  /** "O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado." */
  documento: string;
  emViagem: EmViagem | null;
  viagens: ViagemDeHoje[];
  /** "Nenhum motorista livre atende estas viagens. Troque pela Escala."; nulo com substituto. */
  semSubstituto: string | null;
  /** "Nenhuma outra viagem hoje."; nulo com viagens. */
  nenhuma: string | null;
  /** O texto da 015c para o afastado; nulo sem substituto. */
  mensagem: string | null;
  substitutos: string[];
  /** "Afastar e trocar a viagem", "Trocar as 3 viagens", "Afastar após a chegada". */
  botao: string;
  podeConfirmar: boolean;
}

/** Resposta da confirmação (RN-8 e RN-9). */
export interface AfastamentoFeito {
  acoes: string[];
  /** "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala." */
  aviso: string;
  situacao: SituacaoNoAlerta;
}

export const ESCALA_MUDOU = 'A escala mudou enquanto você decidia. As trocas foram atualizadas.';
export const NAO_DA_PARA_DESFAZER =
  'Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala.';

@Injectable({ providedIn: 'root' })
export class AfastarService {
  private readonly http = inject(HttpClient);

  situacoes(motoristas: string[]): Observable<SituacaoNoAlerta[]> {
    return this.http.get<SituacaoNoAlerta[]>('/api/escala/afastar-pelo-alerta', {
      params: { motoristas: motoristas.join(',') },
    });
  }

  previa(motorista: string): Observable<PreviaDoAfastamento> {
    return this.http.get<PreviaDoAfastamento>(
      `/api/escala/afastar-pelo-alerta/${encodeURIComponent(motorista)}`,
    );
  }

  confirmar(p: PreviaDoAfastamento): Observable<AfastamentoFeito> {
    return this.http.post<AfastamentoFeito>(
      `/api/escala/afastar-pelo-alerta/${encodeURIComponent(p.motoristaId)}`,
      {
        emAndamento: p.emViagem?.id ?? null,
        viagens: p.viagens.map((v) => ({
          id: v.id,
          veiculoAtual: v.veiculoAtual,
          motoristaAtual: v.motoristaAtual,
          substituto: v.substituto?.id ?? null,
        })),
      },
    );
  }

  desfazer(motorista: string, acoes: string[]): Observable<SituacaoNoAlerta> {
    return this.http.post<SituacaoNoAlerta>(
      `/api/escala/afastar-pelo-alerta/${encodeURIComponent(motorista)}/desfazer`,
      { acoes },
    );
  }
}

/**
 * RN-1: as linhas que pedem a situação à Escala, uma por motorista (a primeira dele na ordem da tela): documento
 * obrigatório de motorista, no grupo Vencido. A Escala confere o resto (motorista ativo, documento vencido de
 * verdade, viagem em andamento ou programada).
 */
export function linhasDeAfastar(alertas: readonly Alerta[]): Map<string, Alerta> {
  const linhas = new Map<string, Alerta>();
  for (const a of alertas) {
    if (
      a.categoria === 'documento' &&
      a.donoTipo === 'motorista' &&
      a.severidade === 'vencido' &&
      documentoDoAlerta(a)?.obrigatorio &&
      !linhas.has(a.donoId)
    ) {
      linhas.set(a.donoId, a);
    }
  }
  return linhas;
}

/** "Linha 103 · ida · turno C" (RN-6). */
export function descricaoDaViagem(v: ViagemDeHoje): string {
  return [v.linha ? `Linha ${v.linha}` : null, v.sentido, v.turno ? `turno ${v.turno}` : null]
    .filter((p) => !!p)
    .join(' · ');
}

/** "a, b e c". */
export function emLista(itens: readonly string[]): string {
  if (itens.length <= 1) {
    return itens.join('');
  }
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** RN-7: "Adriano Gomes recebe a viagem nova na mensagem da Escala. …" com o nome de todos os substitutos. */
export function notaDasMensagens(p: PreviaDoAfastamento): string {
  const quem = emLista(p.substitutos);
  const recebe =
    p.substitutos.length > 1
      ? `${quem} recebem as viagens novas na mensagem da Escala.`
      : `${quem} recebe ${p.viagens.length > 1 ? 'as viagens novas' : 'a viagem nova'} na mensagem da Escala.`;
  return `${p.substitutos.length ? recebe + ' ' : ''}As mensagens saem em "Enviar alterações", como numa troca.`;
}
