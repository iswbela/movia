import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Permissoes, tem } from '../nucleo/permissoes';

/** Situação da linha na lista (014d, RN-17). */
export type SituacaoDaLinha = 'ativa' | 'sem_horarios' | 'desativada';

/** Linha da lista (GET /api/linhas), demanda 014b. */
export interface ResumoDaLinha {
  id: string;
  codigo: string;
  nome: string;
  contratoId: string;
  contrato: string;
  cliente: string;
  /** Os turnos que a linha atende (os da escala padrão). */
  turnos: string[];
  pontos: number;
  kmPorViagem: number | null;
  duracaoMin: number | null;
  /** 014d: ausentes nas respostas de antes. */
  ativa?: boolean;
  situacao?: SituacaoDaLinha;
}

export interface PontoDeEmbarque {
  /** 014d: para editar a lista; ausente nas respostas de antes. */
  id?: string;
  ordem: number;
  nome: string;
  minutosAntesDaChegada: number;
  latitude: number | null;
  longitude: number | null;
}

/** Um horário do turno (014d, RN-10): a chegada é a saída + a duração, com "(+1)" depois da meia-noite. */
export interface HorarioDoTurno {
  sentido: 'ida' | 'volta';
  saida: string;
  chegada: string | null;
  chegaNoDiaSeguinte: boolean;
  /** De 1 (segunda) a 7 (domingo). */
  dias: number[];
}

/** Um turno da linha com o veículo (prefixo) e o motorista padrão, nulos se não definidos. */
export interface EscalaDoTurno {
  turnoId: string;
  turno: string;
  inicio: string;
  fim: string;
  veiculoId: string | null;
  veiculo: string | null;
  motoristaId: string | null;
  motorista: string | null;
  /** 014d: ida antes da volta. */
  horarios?: HorarioDoTurno[];
}

export interface TurnoDoContrato {
  id: string;
  codigo: string;
  inicio: string;
  fim: string;
}

/** Ficha (GET /api/linhas/{id}). Os campos opcionais vieram na 014d. */
export interface Linha {
  id: string;
  codigo: string;
  nome: string;
  contratoId: string;
  contrato: string;
  cliente: string;
  kmPorViagem: number | null;
  duracaoMin: number | null;
  pontos: PontoDeEmbarque[];
  escalaPadrao: EscalaDoTurno[];
  /** aaaa-mm-dd. */
  valeDe?: string | null;
  valeAte?: string | null;
  vigenciaDoContratoInicio?: string | null;
  vigenciaDoContratoFim?: string | null;
  diasDeOperacao?: string | null;
  turnosDoContrato?: TurnoDoContrato[];
  ativa?: boolean;
  desativadaEm?: string | null;
  motivoDesativacao?: string | null;
  ultimaViagemEm?: string | null;
  versao?: number;
}

/** O que o painel da linha manda (RN-1 e RN-3). */
export interface DadosDaLinha {
  contratoId?: string | null;
  codigo: string;
  nome: string;
  kmPorViagem: number | null;
  duracaoMin: number | null;
  valeDe: string | null;
  valeAte: string | null;
  versao?: number;
}

/** Resposta de toda gravação: o aviso das viagens já marcadas (RN-13), quando houver. */
export interface LinhaGravada {
  id: string;
  mudou: boolean;
  versao: number;
  aviso: string | null;
}

export interface PontoEditado {
  id: string | null;
  nome: string;
  minutosAntesDaChegada: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface HorarioEditado {
  sentido: 'ida' | 'volta';
  saida: string;
  dias: number[];
}

export interface TurnoEditado {
  versao: number;
  veiculoId: string | null;
  motoristaId: string | null;
  horarios: HorarioEditado[];
}

export interface ContratoDaOpcao {
  id: string;
  numero: string;
  cliente: string;
  vigenciaInicio: string;
  vigenciaFim: string;
  diasDeOperacao: string;
  turnos: number;
}

/** Ônibus ou motorista ativo, com o impedimento de hoje (RN-9), que não bloqueia a escolha. */
export interface Escolha {
  id: string;
  rotulo: string;
  aviso: string | null;
}

export interface OpcoesDasLinhas {
  contratos: ContratoDaOpcao[];
  veiculos: Escolha[];
  motoristas: Escolha[];
}

export interface AlteracaoDaLinha {
  campo: string;
  antes: string | null;
  depois: string | null;
}

export interface EntradaDoHistoricoDaLinha {
  ocorridoEm: string;
  autorNome: string;
  operacao: string;
  alteracoes: AlteracaoDaLinha[];
  motivo: string | null;
}

export interface PaginaDoHistoricoDaLinha {
  itens: EntradaDoHistoricoDaLinha[];
  pagina: number;
  total: number;
  temMais: boolean;
}

@Injectable({ providedIn: 'root' })
export class LinhasService {
  private readonly http = inject(HttpClient);

  /** Com {@code contrato}, só as linhas dele. */
  listar(contrato?: string): Observable<ResumoDaLinha[]> {
    const params = contrato ? new HttpParams().set('contrato', contrato) : undefined;
    return this.http.get<ResumoDaLinha[]>('/api/linhas', { params });
  }

  buscar(id: string): Observable<Linha> {
    return this.http.get<Linha>(`/api/linhas/${id}`);
  }

  opcoes(): Observable<OpcoesDasLinhas> {
    return this.http.get<OpcoesDasLinhas>('/api/linhas/opcoes');
  }

  criar(dados: DadosDaLinha): Observable<LinhaGravada> {
    return this.http.post<LinhaGravada>('/api/linhas', dados);
  }

  editar(id: string, dados: DadosDaLinha): Observable<LinhaGravada> {
    return this.http.put<LinhaGravada>(`/api/linhas/${id}`, dados);
  }

  salvarPontos(id: string, versao: number, pontos: PontoEditado[]): Observable<LinhaGravada> {
    return this.http.put<LinhaGravada>(`/api/linhas/${id}/pontos`, { versao, pontos });
  }

  salvarTurno(id: string, turno: string, editado: TurnoEditado): Observable<LinhaGravada> {
    return this.http.put<LinhaGravada>(`/api/linhas/${id}/turnos/${turno}`, editado);
  }

  removerTurno(id: string, turno: string, versao: number): Observable<LinhaGravada> {
    return this.http.post<LinhaGravada>(`/api/linhas/${id}/turnos/${turno}/remover`, { versao });
  }

  marcadasDepois(id: string, dia: string): Observable<{ marcadas: number }> {
    return this.http.get<{ marcadas: number }>(`/api/linhas/${id}/programadas-depois`, {
      params: new HttpParams().set('dia', dia),
    });
  }

  desativar(
    id: string,
    versao: number,
    motivo: string,
    ultimaViagemEm: string,
  ): Observable<LinhaGravada> {
    return this.http.post<LinhaGravada>(`/api/linhas/${id}/desativar`, {
      versao,
      motivo,
      ultimaViagemEm,
    });
  }

  reativar(id: string, versao: number): Observable<LinhaGravada> {
    return this.http.post<LinhaGravada>(`/api/linhas/${id}/reativar`, { versao });
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistoricoDaLinha> {
    return this.http.get<PaginaDoHistoricoDaLinha>(`/api/linhas/${id}/historico`, {
      params: new HttpParams().set('pagina', pagina),
    });
  }
}

const KM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** 62 vira "62 km"; sem valor, "—". */
export function textoDoKm(km: number | null): string {
  return km == null ? '—' : `${KM.format(km)} km`;
}

/** 75 vira "75 min"; sem valor, "—". */
export function textoDaDuracao(minutos: number | null): string {
  return minutos == null ? '—' : `${minutos} min`;
}

/** Quem cria e edita linhas (014d, RN-19): quem tem `editar_linhas` (050a); o administrativo só vê. */
export function podeEditarLinhas(permissoes: Permissoes): boolean {
  return tem(permissoes, 'editar_linhas');
}

/** "2026-10-15" vira "15/10/2026"; sem valor, "—". */
export function textoDaDataDaLinha(data: string | null | undefined): string {
  if (!data) {
    return '—';
  }
  const [ano, mes, dia] = data.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** O dia de um instante em São Paulo: "2026-10-06T13:00:00Z" vira "06/10/2026"; sem valor, "—". */
export function textoDoDiaDoInstante(instante: string | null | undefined): string {
  if (!instante) {
    return '—';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(instante));
}

/** "15/10/2026" vira "2026-10-15"; inválida, nulo. */
export function dataDigitadaDaLinha(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) {
    return null;
  }
  const [, dia, mes, ano] = m;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (data.getUTCDate() !== Number(dia) || data.getUTCMonth() !== Number(mes) - 1) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}

/** "Vale de 15/10/2026 até o fim do contrato" (CA-1). */
export function textoDaVigencia(
  valeDe: string | null | undefined,
  valeAte: string | null | undefined,
): string {
  const fim = valeAte ? `até ${textoDaDataDaLinha(valeAte)}` : 'até o fim do contrato';
  return `Vale de ${textoDaDataDaLinha(valeDe)} ${fim}`;
}

export const DIAS_DA_SEMANA: { dia: number; curto: string; nome: string }[] = [
  { dia: 1, curto: 'seg', nome: 'segunda' },
  { dia: 2, curto: 'ter', nome: 'terça' },
  { dia: 3, curto: 'qua', nome: 'quarta' },
  { dia: 4, curto: 'qui', nome: 'quinta' },
  { dia: 5, curto: 'sex', nome: 'sexta' },
  { dia: 6, curto: 'sáb', nome: 'sábado' },
  { dia: 7, curto: 'dom', nome: 'domingo' },
];

/**
 * Os dias de um horário novo pelos dias de operação do contrato (RN-10): "todos os dias", "segunda a
 * sábado" e "segunda a sexta"; com outro texto, nenhum.
 */
export function diasDoContrato(diasDeOperacao: string | null | undefined): number[] {
  switch ((diasDeOperacao ?? '').trim().toLowerCase()) {
    case 'todos os dias':
      return [1, 2, 3, 4, 5, 6, 7];
    case 'segunda a sábado':
      return [1, 2, 3, 4, 5, 6];
    case 'segunda a sexta':
      return [1, 2, 3, 4, 5];
    default:
      return [];
  }
}

/** "todos os dias", "seg a sex", "seg, qua e sex" — o mesmo texto do histórico. */
export function textoDosDias(dias: number[]): string {
  const lista = [...new Set(dias)].sort((a, b) => a - b);
  if (lista.length === 7) {
    return 'todos os dias';
  }
  if (lista.length === 0) {
    return 'nenhum dia';
  }
  const curto = (d: number) => DIAS_DA_SEMANA[d - 1].curto;
  if (lista.length >= 3 && lista[lista.length - 1] - lista[0] === lista.length - 1) {
    return `${curto(lista[0])} a ${curto(lista[lista.length - 1])}`;
  }
  const nomes = lista.map(curto);
  return nomes.length === 1
    ? nomes[0]
    : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** "07:10" vira 430; inválido, nulo. */
export function minutosDaHora(texto: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(texto.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
    return null;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

/** A chegada prevista (RN-10): "08:00", ou "00:45 (+1)" quando passa da meia-noite; sem saída, nulo. */
export function textoDaChegada(saida: string, duracaoMin: number | null): string | null {
  const minutos = minutosDaHora(saida);
  if (minutos == null || duracaoMin == null) {
    return null;
  }
  const total = minutos + duracaoMin;
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const texto = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return total >= 1440 ? `${texto} (+1)` : texto;
}

/** "Sr. Lessa · 08/10/2026, 10:20". */
export function quemEQuandoNaLinha(entrada: EntradaDoHistoricoDaLinha): string {
  const quando = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(entrada.ocorridoEm));
  return `${entrada.autorNome} · ${quando}`;
}

const OPERACOES: Record<string, string> = {
  criacao: 'Cadastrou a linha',
  desativacao: 'Desativou a linha',
  reativacao: 'Reativou a linha',
};

/** As linhas de cada entrada do histórico da linha (RN-20): "campo: antes → depois". */
export function linhasDaEntradaDaLinha(entrada: EntradaDoHistoricoDaLinha): string[] {
  const linhas: string[] = [];
  const titulo = OPERACOES[entrada.operacao];
  if (titulo) {
    linhas.push(titulo);
  }
  for (const a of entrada.alteracoes) {
    if (entrada.operacao === 'criacao' || a.antes == null) {
      linhas.push(`${a.campo}: ${a.depois ?? '—'}`);
    } else if (a.depois == null) {
      linhas.push(`${a.campo}: ${a.antes}`);
    } else {
      linhas.push(`${a.campo}: ${a.antes} → ${a.depois}`);
    }
  }
  if (entrada.motivo) {
    linhas.push(`Motivo: ${entrada.motivo}`);
  }
  return linhas;
}

/** A frase da recusa da API (ProblemDetail), ou a de falha de rede (CA-14). */
export const FALHA_AO_SALVAR = 'Não foi possível salvar. Tente de novo.';
