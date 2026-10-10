import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** As 3 abas da lista (018a, RN-4): antes de hoje, hoje e depois de hoje. */
export type Aba = 'aconteceram' | 'hoje' | 'marcadas';

export type StatusDaViagem =
  'programada' | 'em_andamento' | 'concluida' | 'cancelada' | 'nao_realizada';

/** Linha da lista (GET /api/viagens?aba=). Horários em "HH:mm"; o que a massa não traz vem nulo. */
export interface ResumoDaViagem {
  id: string;
  /** "007". */
  numero: string;
  /** "V-20261006-007". */
  codigo: string;
  /** "2026-10-06". */
  data: string;
  saidaPrevista: string | null;
  saidaReal: string | null;
  contratoId: string;
  contrato: string;
  clienteId: string;
  cliente: string;
  linhaId: string;
  linha: string;
  turno: string;
  sentido: 'ida' | 'volta';
  tipo: 'regular' | 'extra';
  veiculoId: string | null;
  veiculo: string | null;
  motoristaId: string | null;
  motorista: string | null;
  passageirosEmbarcados: number | null;
  passageirosPrevistos: number | null;
  status: StatusDaViagem;
  atrasoMin: number;
  /** Atraso maior que a tolerância do contrato (RN-3). */
  acimaDaTolerancia: boolean;
  motivo: string | null;
}

export interface TrechoDaViagem {
  ordem: number;
  veiculoId: string | null;
  veiculo: string | null;
  inicio: string | null;
  fim: string | null;
  kmInicial: number | null;
  kmFinal: number | null;
  observacao: string | null;
}

/** Detalhe (GET /api/viagens/{id}). */
export interface Viagem {
  resumo: ResumoDaViagem;
  linhaNome: string;
  toleranciaAtrasoMin: number;
  chegadaPrevista: string | null;
  chegadaReal: string | null;
  kmPrevisto: number | null;
  kmInicial: number | null;
  kmFinal: number | null;
  kmRodado: number | null;
  observacao: string | null;
  trechos: TrechoDaViagem[];
  pontos: { ordem: number; nome: string; minutosAntesDaChegada: number }[];
}

@Injectable({ providedIn: 'root' })
export class ViagensService {
  private readonly http = inject(HttpClient);

  listar(aba: Aba): Observable<ResumoDaViagem[]> {
    return this.http.get<ResumoDaViagem[]>('/api/viagens', {
      params: new HttpParams().set('aba', aba),
    });
  }

  buscar(id: string): Observable<Viagem> {
    return this.http.get<Viagem>(`/api/viagens/${id}`);
  }
}

/** Quem vê Viagens (018a, RN-6): a manutenção, o motorista e o cliente não veem. */
export const VEEM_VIAGENS: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
];

export function podeVerViagens(perfil: string | undefined): boolean {
  return !!perfil && VEEM_VIAGENS.includes(perfil);
}

/** Classe e texto do status na tela: a concluída vira "No horário" ou "Atrasada" (RN-2). */
export interface StatusNaTela {
  classe: 'no-horario' | 'atrasada' | 'nao-realizada' | 'em-andamento' | 'programada' | 'cancelada';
  icone: string;
  texto: string;
}

export function statusNaTela(
  v: Pick<ResumoDaViagem, 'status' | 'acimaDaTolerancia'>,
): StatusNaTela {
  switch (v.status) {
    case 'concluida':
      return v.acimaDaTolerancia
        ? { classe: 'atrasada', icone: '!', texto: 'Atrasada' }
        : { classe: 'no-horario', icone: '✓', texto: 'No horário' };
    case 'nao_realizada':
      return { classe: 'nao-realizada', icone: '✕', texto: 'Não realizada' };
    case 'em_andamento':
      return { classe: 'em-andamento', icone: '▸', texto: 'Em andamento' };
    case 'cancelada':
      return { classe: 'cancelada', icone: '–', texto: 'Cancelada' };
    default:
      return { classe: 'programada', icone: '○', texto: 'Programada' };
  }
}

/** Atraso acima da tolerância ou não realizada (RN-3). */
export function temProblema(v: Pick<ResumoDaViagem, 'status' | 'acimaDaTolerancia'>): boolean {
  return v.acimaDaTolerancia || v.status === 'nao_realizada';
}

/** "2026-10-06" vira "06/10/2026". */
export function textoDaData(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "05:10 → 05:10"; o que falta vira "—". */
export function textoDaSaida(v: Pick<ResumoDaViagem, 'saidaPrevista' | 'saidaReal'>): string {
  return `${v.saidaPrevista ?? '—'} → ${v.saidaReal ?? '—'}`;
}

/** "32/36"; sem os dois números, "—". */
export function textoDosPassageiros(
  v: Pick<ResumoDaViagem, 'passageirosEmbarcados' | 'passageirosPrevistos'>,
): string {
  if (v.passageirosEmbarcados == null && v.passageirosPrevistos == null) {
    return '—';
  }
  return `${v.passageirosEmbarcados ?? '—'}/${v.passageirosPrevistos ?? '—'}`;
}

const KM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** 778303 vira "778.303 km"; sem valor, "—". */
export function textoDoKm(km: number | null): string {
  return km == null ? '—' : `${KM.format(km)} km`;
}

const MILHAR = new Intl.NumberFormat('pt-BR');

/** 1362 vira "1.362". */
export function milhar(n: number): string {
  return MILHAR.format(n);
}

/** "N viagem/viagens", "N concluída/concluídas"..., com o separador de milhar ("1.362 viagens"). */
export function plural(n: number, singular: string, pluralDe: string): string {
  return `${milhar(n)} ${n === 1 ? singular : pluralDe}`;
}

/** "05:50" menos 35 minutos vira "05:15"; passa da meia-noite nos dois sentidos. */
export function somarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(':').map(Number);
  const total = (((h * 60 + m + minutos) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export interface PontoComHorario {
  ordem: number;
  nome: string;
  /** "05:15"; nulo sem o horário de referência. */
  horario: string | null;
}

/**
 * Os pontos na ordem em que a viagem passa, com o horário previsto. Na ida, a chegada prevista menos
 * os minutos antes da chegada (o `pontos_previstos` da massa); na volta, a saída prevista mais esses
 * minutos, com os pontos ao contrário, como na posição estimada do Mapa (025).
 */
export function pontosComHorario(
  v: Pick<Viagem, 'pontos' | 'chegadaPrevista'> & {
    resumo: Pick<ResumoDaViagem, 'sentido' | 'saidaPrevista'>;
  },
): PontoComHorario[] {
  const volta = v.resumo.sentido === 'volta';
  const referencia = volta ? v.resumo.saidaPrevista : v.chegadaPrevista;
  return [...v.pontos]
    .sort((a, b) => (volta ? b.ordem - a.ordem : a.ordem - b.ordem))
    .map((p) => ({
      ordem: p.ordem,
      nome: p.nome,
      horario: referencia
        ? somarMinutos(referencia, volta ? p.minutosAntesDaChegada : -p.minutosAntesDaChegada)
        : null,
    }));
}
