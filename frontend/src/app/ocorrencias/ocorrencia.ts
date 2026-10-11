import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type TipoDaOcorrencia =
  'atraso' | 'quebra' | 'acidente' | 'passageiro' | 'avaria' | 'objeto_esquecido';
export type Gravidade = 'baixa' | 'media' | 'alta';
export type StatusDaOcorrencia = 'aberta' | 'em_tratamento' | 'resolvida';

/** Linha da lista (GET /api/ocorrencias). Sem viagem, linha e viagem vêm nulas (RN-3). */
export interface ResumoDaOcorrencia {
  id: string;
  /** "OC-0405". */
  numero: string;
  /** "2026-10-06". */
  data: string;
  /** "05:28". */
  hora: string;
  tipo: TipoDaOcorrencia;
  gravidade: Gravidade;
  status: StatusDaOcorrencia;
  veiculoId: string | null;
  veiculo: string | null;
  linha: string | null;
  /** Nulo sem viagem ou para a manutenção, que não abre Viagens (RN-4). */
  viagemId: string | null;
  /** "007". */
  viagem: string | null;
  responsavel: string | null;
}

export interface EventoDaOcorrencia {
  data: string;
  hora: string;
  quem: string;
  oQue: string;
}

/** Detalhe (GET /api/ocorrencias/{id}). */
export interface Ocorrencia {
  resumo: ResumoDaOcorrencia;
  descricao: string;
  /** "007 · linha 302 · 1º ida". */
  viagemDescricao: string | null;
  /** Nulos para a manutenção (RN-4). */
  motoristaId: string | null;
  motorista: string | null;
  /** "OS-0241", pela referência à OS (016c, RN-11); nulo sem OS. */
  os: string | null;
  /** Para o link do detalhe da OS (016c, RN-13). */
  osId?: string | null;
  /** O status gravado da OS ("em_diagnostico"). */
  osStatus?: string | null;
  /** O aviso ligado (016c, RN-13): "Em andamento · Júlio Ramos (tráfego)", com o link. */
  aviso?: { id: string; texto: string } | null;
  registradaPor: string;
  historico: EventoDaOcorrencia[];
}

@Injectable({ providedIn: 'root' })
export class OcorrenciasService {
  private readonly http = inject(HttpClient);

  listar(): Observable<ResumoDaOcorrencia[]> {
    return this.http.get<ResumoDaOcorrencia[]>('/api/ocorrencias');
  }

  /** As ocorrências de uma viagem, para o painel da viagem (018a). */
  daViagem(viagemId: string): Observable<ResumoDaOcorrencia[]> {
    return this.http.get<ResumoDaOcorrencia[]>('/api/ocorrencias', {
      params: new HttpParams().set('viagem', viagemId),
    });
  }

  buscar(id: string): Observable<Ocorrencia> {
    return this.http.get<Ocorrencia>(`/api/ocorrencias/${id}`);
  }
}

/** Quem vê Ocorrências (RN-4): os 5 perfis da gestão; a manutenção vê só as de veículo. */
export const VEEM_OCORRENCIAS: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
  'manutencao',
];

export function podeVerOcorrencias(perfil: string | undefined): boolean {
  return !!perfil && VEEM_OCORRENCIAS.includes(perfil);
}

export const TIPOS: { valor: TipoDaOcorrencia; rotulo: string }[] = [
  { valor: 'atraso', rotulo: 'Atraso' },
  { valor: 'quebra', rotulo: 'Quebra' },
  { valor: 'acidente', rotulo: 'Acidente' },
  { valor: 'passageiro', rotulo: 'Passageiro' },
  { valor: 'avaria', rotulo: 'Avaria' },
  { valor: 'objeto_esquecido', rotulo: 'Objeto esquecido' },
];

export const GRAVIDADES: { valor: Gravidade; rotulo: string }[] = [
  { valor: 'alta', rotulo: 'Alta' },
  { valor: 'media', rotulo: 'Média' },
  { valor: 'baixa', rotulo: 'Baixa' },
];

export const STATUS: { valor: StatusDaOcorrencia; rotulo: string }[] = [
  { valor: 'aberta', rotulo: 'Aberta' },
  { valor: 'em_tratamento', rotulo: 'Em tratamento' },
  { valor: 'resolvida', rotulo: 'Resolvida' },
];

export function rotuloDoTipo(tipo: TipoDaOcorrencia): string {
  return TIPOS.find((t) => t.valor === tipo)?.rotulo ?? tipo;
}

/** Cor, ícone e texto (status sempre com os três). */
export interface Selo {
  classe: string;
  icone: string;
  texto: string;
}

export function seloDoStatus(status: StatusDaOcorrencia): Selo {
  switch (status) {
    case 'aberta':
      return { classe: 'aberta', icone: '!', texto: 'Aberta' };
    case 'em_tratamento':
      return { classe: 'em-tratamento', icone: '▸', texto: 'Em tratamento' };
    default:
      return { classe: 'resolvida', icone: '✓', texto: 'Resolvida' };
  }
}

export function seloDaGravidade(gravidade: Gravidade): Selo {
  switch (gravidade) {
    case 'alta':
      return { classe: 'alta', icone: '▲', texto: 'Alta' };
    case 'media':
      return { classe: 'media', icone: '■', texto: 'Média' };
    default:
      return { classe: 'baixa', icone: '▼', texto: 'Baixa' };
  }
}

/** "Abertas" = aberta ou em tratamento (RN-2). */
export function estaAberta(o: Pick<ResumoDaOcorrencia, 'status'>): boolean {
  return o.status !== 'resolvida';
}

/** "2026-10-06" e "05:28" viram "06/10/2026 05:28". */
export function textoDoQuando(o: Pick<ResumoDaOcorrencia, 'data' | 'hora'>): string {
  const [ano, mes, dia] = o.data.split('-');
  return `${dia}/${mes}/${ano} ${o.hora}`;
}

/** "N ocorrência/ocorrências". */
export function plural(n: number, singular: string, pluralDe: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? singular : pluralDe}`;
}
