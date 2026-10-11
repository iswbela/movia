import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type StatusDaViagemNaEscala =
  'programada' | 'em_andamento' | 'concluida' | 'cancelada' | 'nao_realizada';

/** Uma viagem de hoje no quadro: um bloco da saída à chegada prevista. */
export interface BlocoDaEscala {
  id: string;
  /** "012". */
  numero: string;
  /** "06:05". */
  saida: string;
  /** "06:50"; pode passar da meia-noite ("00:33"). */
  chegada: string | null;
  turno: string;
  sentido: 'ida' | 'volta';
  tipo: 'regular' | 'extra';
  status: StatusDaViagemNaEscala;
  atrasoMin: number;
  veiculo: string | null;
  motorista: string | null;
  /** Ids dos conflitos bloqueantes em que a viagem está. */
  conflitos: string[];
  /** O que a tela mostrava, para a troca (015b, RN-11). */
  veiculoId: string | null;
  motoristaId: string | null;
  /** Trocada hoje e ainda não enviada aos motoristas (015b, RN-9): tracejado e "↻". */
  alterada: boolean;
}

export interface FileiraDaEscala {
  id: string;
  codigo: string;
  nome: string;
  /** Veículo padrão da linha (escala padrão, 014b). */
  veiculo: string | null;
  viagens: BlocoDaEscala[];
}

export interface GrupoDaEscala {
  cliente: string;
  /** "A 06:00–14:00 · B 14:00–22:00 · C 22:00–06:00". */
  turnos: string;
  linhas: FileiraDaEscala[];
}

export type TipoDoConflito =
  | 'VEICULO_INDISPONIVEL'
  | 'MOTORISTA_NAO_PODE_DIRIGIR'
  | 'MOTORISTA_AUSENTE'
  | 'SOBREPOSICAO';

/** Quem entra na troca: o veículo (com o tipo) ou o motorista (tipo nulo). */
export interface Escolhido {
  id: string;
  /** "1007" ou "Adriano Gomes". */
  rotulo: string;
  tipo: 'onibus' | 'micro' | 'van' | null;
}

/** A sugestão do sistema para um conflito (015b, RN-6). */
export interface SugestaoDoConflito {
  /** O motivo, ou "Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher.". */
  texto: string;
  /** "Aplicar sugestão nas 3 viagens"; nulo quando não há candidato. */
  botao: string | null;
  /** Ids das viagens que a sugestão troca. */
  viagens: string[];
  veiculo: Escolhido | null;
  motorista: Escolhido | null;
}

/** "Afastar após a chegada" (015b, RN-8). */
export interface AfastarDoConflito {
  motoristaId: string;
  motorista: string;
  viagemId: string;
  numero: string;
  /** "06:50". */
  chegada: string | null;
}

export interface ConflitoDaEscala {
  id: string;
  tipo: TipoDoConflito;
  /** "Bloqueante · sobreposição de horário". */
  rotulo: string;
  texto: string;
  viagens: { id: string; numero: string }[];
  sugestao: SugestaoDoConflito | null;
  afastar: AfastarDoConflito | null;
}

/** Onde o livre fica em "Livres agora" (015b, RN-12). */
export type QuandoLivre = 'DIA_TODO' | 'ENTRE_VIAGENS' | 'NAO_PODE';

export interface VeiculoLivre {
  id: string;
  prefixo: string;
  tipo: 'onibus' | 'micro' | 'van';
  lugares: number;
  ano: number;
  /** "apto", "parado_documento" ou "na_oficina". */
  situacao: string;
  /** "Apto", "Parado (documento)". */
  rotulo: string;
  disponivel: boolean;
  quando: QuandoLivre;
  /** "livre o dia todo", "próxima viagem às 07:25", "sem mais viagens hoje" ou o motivo. */
  texto: string;
  /** "Sugerido: substitui o 1009", ou nulo. */
  sugerido: string | null;
}

export interface MotoristaLivre {
  id: string;
  nome: string;
  podeDirigir: boolean;
  quando: QuandoLivre;
  texto: string;
  sugerido: string | null;
}

export interface Ausente {
  id: string;
  nome: string;
  tipo: 'folga' | 'ferias' | 'afastamento';
  fim: string;
  /** "Folga", "Férias até 20/10/2026". */
  texto: string;
}

/** GET /api/escala: a escala de hoje (015a). */
export interface EscalaDoDia {
  /** "2026-10-06". */
  dia: string;
  /** "06:40", no horário de Brasília. */
  agora: string;
  resumo: {
    viagens: number;
    concluidas: number;
    emAndamento: number;
    programadas: number;
    bloqueantes: number;
  };
  grupos: GrupoDaEscala[];
  conflitos: ConflitoDaEscala[];
  livres: {
    veiculos: VeiculoLivre[];
    motoristas: MotoristaLivre[];
    foraHoje: Ausente[];
    /** A contagem do cabeçalho de "Livres agora", sem os que não podem. */
    veiculosLivres: number;
    motoristasLivres: number;
  };
  /**
   * Viagens com veículo ou motorista diferente do último envio mais afastamentos de hoje ainda não
   * enviados aos motoristas (015b, RN-9; 015c, RN-1 e RN-3).
   */
  naoEnviadas: number;
  /** As ações ainda não enviadas, para "✓ Resolvido — … Desfazer" (015c, RN-7). */
  acoes: AcaoPendente[];
  /** O último "Marcar como enviadas" de hoje, ou nulo (015c, RN-2). */
  ultimoEnvio: UltimoEnvio | null;
}

/** Uma ação da 015b ainda não enviada (015c, RN-7). */
export interface AcaoPendente {
  id: string;
  /** "1009 → 1007 nas viagens 031, 034 e 051". */
  texto: string;
}

export interface UltimoEnvio {
  quantidade: number;
  /** "06:43". */
  hora: string;
}

/** Um motorista afetado na prévia (015c, RN-5). */
export interface MotoristaAfetado {
  id: string;
  nome: string;
  /** "(31) 99999-9999", ou nulo sem telefone no cadastro. */
  telefone: string | null;
  /** O link `wa.me` com o cabeçalho e a linha dele, ou nulo sem telefone. */
  whatsapp: string | null;
}

/** GET /api/escala/previa (015c, RN-5). */
export interface PreviaDoEnvio {
  /** Viagens alteradas mais afastamentos. */
  quantidade: number;
  /** A mensagem completa, para colar num grupo. */
  texto: string;
  motoristas: MotoristaAfetado[];
  /** Os conflitos que continuam pendentes. */
  alertas: number;
  /** O que "Marcar como enviadas" marca: as alterações desta prévia. */
  alteracoes: string[];
}

/** POST /api/escala/envios (015c, RN-6). */
export interface EnvioMarcado {
  quantidade: number;
  motoristas: string[];
  /** "06:43". */
  hora: string;
  alertas: number;
}

export type CampoDaTroca = 'veiculo' | 'motorista';

/** Quem pode substituir (015b, RN-5), na ordem: aptos, não atendem ao contrato e não podem. */
export interface Candidato {
  id: string;
  rotulo: string;
  tipo: 'onibus' | 'micro' | 'van' | null;
  grupo: 'APTO' | 'NAO_ATENDE' | 'NAO_PODE';
  /** "46 lugares · 2023 · livre o dia todo". */
  descricao: string;
  /** Por que não atende ou não pode; nulo no apto. */
  motivo: string | null;
  sugerido: boolean;
  reserva: boolean;
}

/** POST /api/escala/trocas. */
export interface PedidoDeTroca {
  viagens: { id: string; veiculoAtual: string | null; motoristaAtual: string | null }[];
  veiculo: string | null;
  motorista: string | null;
  /** Na sugestão, o tipo do conflito: o motivo no histórico é o rótulo dele (RN-10). */
  conflito: TipoDoConflito | null;
  /** Na troca manual, opcional. */
  motivo: string | null;
}

@Injectable({ providedIn: 'root' })
export class EscalaService {
  private readonly http = inject(HttpClient);

  hoje(): Observable<EscalaDoDia> {
    return this.http.get<EscalaDoDia>('/api/escala');
  }

  candidatos(campo: CampoDaTroca, viagens: string[]): Observable<Candidato[]> {
    return this.http.get<Candidato[]>('/api/escala/candidatos', {
      params: { campo, viagens: viagens.join(',') },
    });
  }

  trocar(pedido: PedidoDeTroca): Observable<{ acao: string }> {
    return this.http.post<{ acao: string }>('/api/escala/trocas', pedido);
  }

  afastar(motorista: string, viagem: string): Observable<void> {
    return this.http.post<void>('/api/escala/afastamentos', { motorista, viagem });
  }

  previa(): Observable<PreviaDoEnvio> {
    return this.http.get<PreviaDoEnvio>('/api/escala/previa');
  }

  marcarComoEnviadas(alteracoes: string[]): Observable<EnvioMarcado> {
    return this.http.post<EnvioMarcado>('/api/escala/envios', { alteracoes });
  }

  desfazer(acao: string): Observable<void> {
    return this.http.post<void>(`/api/escala/acoes/${encodeURIComponent(acao)}/desfazer`, {});
  }
}

/**
 * Quem troca, aplica a sugestão e afasta (015b, RN-13) e quem envia as alterações e desfaz (015c, RN-9):
 * o administrativo só vê.
 */
const TROCAM_ESCALA: readonly string[] = ['administrador', 'diretor', 'trafego'];

export function podeTrocarEscala(perfil: string | undefined): boolean {
  return !!perfil && TROCAM_ESCALA.includes(perfil);
}

/** Quem vê a Escala do dia (RN-8). */
export const VEEM_ESCALA: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
];

export function podeVerEscala(perfil: string | undefined): boolean {
  return !!perfil && VEEM_ESCALA.includes(perfil);
}

/** O quadro vai das 04h de hoje à 01h de amanhã, 80 px por hora (design Escala). */
export const HORA_PX = 80;
const INICIO_MIN = 4 * 60;
const MARGEM_PX = 12;
export const LARGURA_DA_FAIXA = 21 * HORA_PX + 2 * MARGEM_PX;

/** Os marcos de hora do cabeçalho: 04h, 05h, …, 00h, 01h. */
export const MARCOS: { rotulo: string; esquerda: number }[] = Array.from(
  { length: 22 },
  (_, i) => ({
    rotulo: `${String((4 + i) % 24).padStart(2, '0')}h`,
    esquerda: MARGEM_PX + i * HORA_PX,
  }),
);

/** "06:05" em minutos desde 0h; antes das 04h conta no dia seguinte. */
export function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  const total = h * 60 + m;
  return total < INICIO_MIN ? total + 24 * 60 : total;
}

/** Posição em px no quadro. */
export function posicao(hora: string): number {
  return MARGEM_PX + ((minutos(hora) - INICIO_MIN) / 60) * HORA_PX;
}

/**
 * Esquerda e largura do bloco, da saída à chegada prevista com o atraso somado, como no design
 * (mínimo de 72 px para caber o texto).
 */
export function geometria(b: Pick<BlocoDaEscala, 'saida' | 'chegada'> & { atrasoMin?: number }): {
  esquerda: number;
  largura: number;
} {
  const esquerda = posicao(b.saida);
  const atraso = ((b.atrasoMin ?? 0) / 60) * HORA_PX;
  const fim = (b.chegada ? posicao(b.chegada) : esquerda) + atraso;
  return { esquerda, largura: Math.max(72, fim - esquerda - 2) };
}

/** Largura média de um caractere do bloco (14 px, peso 500), para escolher o texto que cabe. */
const PX_POR_CARACTERE = 8.5;
/** Folga do bloco: 6 px de cada lado e a borda. */
const FOLGA_DO_BLOCO = 16;

/** "Diurno" vira "Diu."; turnos de até 3 letras ("A", "1º", "ADM") ficam como estão. */
export function turnoCurto(turno: string): string {
  return turno.length > 3 ? `${turno.slice(0, 3)}.` : turno;
}

/** A segunda linha do bloco em partes: o atraso, o "E" da extra e o sentido com o turno. */
export interface RotuloDoBloco {
  /** "+41 min". */
  atraso: string | null;
  extra: boolean;
  /** "ida ADM", "ida" ou vazio. */
  texto: string;
}

/**
 * A segunda linha do bloco ("+41 min · ida 1º", "E · volta ADM"), encurtada até caber na largura em
 * vez de cortar no meio ("ida AD…"): primeiro o turno abreviado, depois sem o turno e, no fim, sem
 * o sentido. O atraso e o "E" ficam sempre. O texto completo continua no balão e na descrição para
 * leitor de tela.
 */
export function rotuloDoBloco(
  b: Pick<BlocoDaEscala, 'sentido' | 'turno' | 'tipo' | 'atrasoMin'>,
  largura: number,
): RotuloDoBloco {
  const atraso = b.atrasoMin > 0 ? `+${b.atrasoMin} min` : null;
  const extra = b.tipo === 'extra';
  const cabe = Math.floor((largura - FOLGA_DO_BLOCO) / PX_POR_CARACTERE);
  const opcoes = [`${b.sentido} ${b.turno}`, `${b.sentido} ${turnoCurto(b.turno)}`, b.sentido];
  if (atraso || extra) {
    opcoes.push('');
  }
  const tamanho = (texto: string) =>
    [atraso, extra ? 'E' : null, texto || null].filter((p) => p !== null).join(' · ').length;
  const texto = opcoes.find((o) => tamanho(o) <= cabe) ?? opcoes[opcoes.length - 1];
  return { atraso, extra, texto };
}

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-10-06" vira "Hoje · ter 06/10". */
export function textoDoDia(dia: string): string {
  const [ano, mes, d] = dia.split('-').map(Number);
  const semana = DIAS_DA_SEMANA[new Date(Date.UTC(ano, mes - 1, d)).getUTCDay()];
  return `Hoje · ${semana} ${String(d).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

/** Cor + ícone + texto do bloco: laranja com "!" quando está num conflito bloqueante (design Escala). */
export function seloDoBloco(b: Pick<BlocoDaEscala, 'status' | 'conflitos'>): {
  classe: string;
  icone: string;
  texto: string;
} {
  const status = textoDoStatus(b.status);
  if (b.conflitos.length > 0) {
    return { classe: 'conflito', icone: '!', texto: `${status}, com conflito bloqueante` };
  }
  switch (b.status) {
    case 'concluida':
      return { classe: 'concluida', icone: '✓', texto: status };
    case 'em_andamento':
      return { classe: 'em-andamento', icone: '▶', texto: status };
    default:
      return { classe: 'programada', icone: '', texto: status };
  }
}

export function textoDoStatus(status: StatusDaViagemNaEscala): string {
  switch (status) {
    case 'concluida':
      return 'concluída';
    case 'em_andamento':
      return 'em andamento';
    case 'cancelada':
      return 'cancelada';
    case 'nao_realizada':
      return 'não realizada';
    default:
      return 'programada';
  }
}

/** "ônibus · 46 lug. · 2023". */
export function descricaoDoVeiculo(v: Pick<VeiculoLivre, 'tipo' | 'lugares' | 'ano'>): string {
  const tipo = v.tipo === 'onibus' ? 'ônibus' : v.tipo;
  return `${tipo} · ${v.lugares} lug. · ${v.ano}`;
}

/** "N singular/plural". */
export function plural(n: number, singular: string, pluralDe: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? singular : pluralDe}`;
}

/** Uma viagem na lista do celular, com a linha dela. */
export interface ViagemNaLista {
  bloco: BlocoDaEscala;
  linha: FileiraDaEscala;
}

/**
 * Escala no celular (A2): as viagens do dia agrupadas pela hora da saída ("05h", "06h"…), na ordem do
 * dia operacional (das 04h à 01h do dia seguinte) e, na mesma hora, pela saída.
 */
export function viagensPorHorario(
  grupos: readonly GrupoDaEscala[],
): { hora: string; viagens: ViagemNaLista[] }[] {
  const todas: ViagemNaLista[] = [];
  for (const g of grupos) {
    for (const linha of g.linhas) {
      for (const bloco of linha.viagens) {
        todas.push({ bloco, linha });
      }
    }
  }
  todas.sort(
    (a, b) =>
      minutos(a.bloco.saida) - minutos(b.bloco.saida) ||
      a.bloco.numero.localeCompare(b.bloco.numero),
  );
  const horas: { hora: string; viagens: ViagemNaLista[] }[] = [];
  for (const v of todas) {
    const hora = `${v.bloco.saida.slice(0, 2)}h`;
    const ultima = horas[horas.length - 1];
    if (ultima?.hora === hora) {
      ultima.viagens.push(v);
    } else {
      horas.push({ hora, viagens: [v] });
    }
  }
  return horas;
}
