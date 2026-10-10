import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { dataEHora } from '../frota/onibus';

export type StatusDaOs =
  'aberta' | 'em_diagnostico' | 'aguardando_peca' | 'em_execucao' | 'concluida' | 'cancelada';

/** Uma OS (GET /api/manutencao/os e /os/{id}). Instantes em ISO; nulos quando a OS não tem. */
export interface OrdemDeServico {
  id: string;
  /** "OS-0241". */
  numero: string;
  veiculoId: string;
  veiculo: string;
  tipo: 'preventiva' | 'corretiva';
  status: StatusDaOs;
  origem: string;
  descricao: string;
  /** "Própria" ou "Terceirizada — <nome>" (RN-5). */
  oficina: string;
  responsavel: string | null;
  abertura: string;
  previsao: string | null;
  conclusao: string | null;
  impedeRodar: boolean;
  retrabalho: boolean;
  observacao: string | null;
  motivoCancelamento: string | null;
  /** A OS deixa o ônibus na oficina agora (RN-3). */
  deixaNaOficina: boolean;
  /** Horas desde a abertura, só quando deixa na oficina (RN-4). */
  paradoHoras: number | null;
}

export type SituacaoDoPlano = 'vencida' | 'proxima' | 'em_dia';

/** Um item do plano preventivo (GET /api/manutencao/plano), com o calculado na leitura (RN-2). */
export interface ItemDoPlano {
  id: string;
  veiculoId: string;
  veiculo: string;
  item: string;
  intervaloKm: number | null;
  intervaloDias: number | null;
  ultimoKm: number | null;
  ultimaData: string | null;
  proximoKm: number | null;
  proximaData: string | null;
  faltamKm: number | null;
  faltamDias: number | null;
  situacao: SituacaoDoPlano | null;
  medida: 'km' | 'dias' | null;
  progresso: number;
}

/** A aba Manutenção da ficha do ônibus. */
export interface ManutencaoDoOnibus {
  os: OrdemDeServico[];
  plano: ItemDoPlano[];
}

/** A OS que deixa o ônibus na oficina (campo `oficina` da ficha do ônibus). */
export interface PassagemPelaOficina {
  os: string;
  numero: string;
  status: StatusDaOs;
  previsao: string | null;
}

@Injectable({ providedIn: 'root' })
export class ManutencaoService {
  private readonly http = inject(HttpClient);

  kanban(): Observable<OrdemDeServico[]> {
    return this.http.get<OrdemDeServico[]>('/api/manutencao/os');
  }

  buscar(id: string): Observable<OrdemDeServico> {
    return this.http.get<OrdemDeServico>(`/api/manutencao/os/${id}`);
  }

  plano(): Observable<ItemDoPlano[]> {
    return this.http.get<ItemDoPlano[]>('/api/manutencao/plano');
  }

  doOnibus(id: string): Observable<ManutencaoDoOnibus> {
    return this.http.get<ManutencaoDoOnibus>(`/api/manutencao/onibus/${id}`);
  }
}

/** Os 5 perfis da gestão veem a manutenção (CA-6); cliente e motorista nem entram na gestão. */
export const VEEM_MANUTENCAO: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
  'manutencao',
];

export function podeVerManutencao(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MANUTENCAO.includes(perfil);
}

/** As colunas do kanban, na ordem do design (A8). Canceladas ficam no filtro à parte. */
export const COLUNAS: readonly { status: StatusDaOs; rotulo: string }[] = [
  { status: 'aberta', rotulo: 'Aberta' },
  { status: 'em_diagnostico', rotulo: 'Em diagnóstico' },
  { status: 'aguardando_peca', rotulo: 'Aguardando peça' },
  { status: 'em_execucao', rotulo: 'Em execução' },
  { status: 'concluida', rotulo: 'Concluída' },
];

export const ROTULO_DO_STATUS: Record<StatusDaOs, string> = {
  aberta: 'Aberta',
  em_diagnostico: 'Em diagnóstico',
  aguardando_peca: 'Aguardando peça',
  em_execucao: 'Em execução',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

/** Status que contam no "N OS abertas". */
export const ABERTOS: readonly StatusDaOs[] = [
  'aberta',
  'em_diagnostico',
  'aguardando_peca',
  'em_execucao',
];

export const ROTULO_DO_TIPO_DA_OS: Record<OrdemDeServico['tipo'], string> = {
  preventiva: 'Preventiva',
  corretiva: 'Corretiva',
};

export const ROTULO_DA_SITUACAO: Record<SituacaoDoPlano, string> = {
  vencida: 'Vencida',
  proxima: 'Próxima',
  em_dia: 'Em dia',
};

const MILHAR = new Intl.NumberFormat('pt-BR');

/** 1200 vira "1.200 km" (RN-6). */
export function km(valor: number | null): string {
  return valor == null ? '—' : `${MILHAR.format(valor)} km`;
}

/** "07/10/2026, 12:00" ou "—". */
export function quando(instante: string | null): string {
  return instante ? dataEHora(instante) : '—';
}

/** "2026-12-02" vira "02/12/2026". */
export function dataCurta(dia: string | null): string {
  if (!dia) {
    return '—';
  }
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

export function plural(n: number, um: string, varios: string): string {
  return `${MILHAR.format(n)} ${n === 1 ? um : varios}`;
}

/** "faltam 420 km", "vencida há 1.200 km", "faltam 15 dias", pela medida que decide (RN-2). */
export function textoDoFaltam(
  p: Pick<ItemDoPlano, 'medida' | 'faltamKm' | 'faltamDias'>,
): string {
  if (p.medida === 'km' && p.faltamKm != null) {
    return p.faltamKm < 0 ? `vencida há ${km(-p.faltamKm)}` : `faltam ${km(p.faltamKm)}`;
  }
  if (p.medida === 'dias' && p.faltamDias != null) {
    const d = p.faltamDias;
    return d < 0
      ? `vencida há ${plural(-d, 'dia', 'dias')}`
      : `${d === 1 ? 'falta' : 'faltam'} ${plural(d, 'dia', 'dias')}`;
  }
  return '—';
}

/** "15.000 km ou 180 dias". */
export function textoDoIntervalo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.intervaloKm != null) {
    partes.push(km(p.intervaloKm));
  }
  if (p.intervaloDias != null) {
    partes.push(plural(p.intervaloDias, 'dia', 'dias'));
  }
  return partes.join(' ou ') || '—';
}

/** "660.934 km · 05/06/2026". */
export function textoDoUltimo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.ultimoKm != null) {
    partes.push(km(p.ultimoKm));
  }
  if (p.ultimaData) {
    partes.push(dataCurta(p.ultimaData));
  }
  return partes.join(' · ') || '—';
}

export function textoDoProximo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.proximoKm != null) {
    partes.push(km(p.proximoKm));
  }
  if (p.proximaData) {
    partes.push(dataCurta(p.proximaData));
  }
  return partes.join(' · ') || '—';
}

/** "parado há 1 h" (RN-4); acima de 48 h, em dias inteiros: "parado há 2 dias". */
export function textoDoParado(os: Pick<OrdemDeServico, 'paradoHoras'>): string | null {
  const horas = os.paradoHoras;
  if (horas == null) {
    return null;
  }
  return horas > 48
    ? `parado há ${plural(Math.floor(horas / 24), 'dia', 'dias')}`
    : `parado há ${MILHAR.format(horas)} h`;
}

/**
 * Quadro da ficha do ônibus na oficina (RN-3, [HIPÓTESE] de texto): "Na oficina pela OS-0241 (em
 * diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala."
 */
export function textoDaOficina(p: PassagemPelaOficina): string {
  const status = ROTULO_DO_STATUS[p.status].toLowerCase();
  const previsao = p.previsao ? `, com previsão de saída em ${dataEHora(p.previsao)}` : '';
  return `Na oficina pela ${p.numero} (${status})${previsao}.`;
}
