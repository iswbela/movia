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
  'VEICULO_INDISPONIVEL' | 'MOTORISTA_NAO_PODE_DIRIGIR' | 'MOTORISTA_AUSENTE' | 'SOBREPOSICAO';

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
  /** "Alerta · sobreposição de horário", "Vencido · documento" (036, RN-11). */
  rotulo: string;
  /** A cor do rótulo: vermelho no documento vencido, laranja nos outros (036, RN-11). */
  nivel: 'vencido' | 'alerta';
  texto: string;
  /** Os trechos do texto em negrito: o prefixo, o nome, "3 viagens" (036, RN-12). */
  destaques: string[];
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
    /** Sem as canceladas; a não realizada conta, mas em nenhum status (036, RN-5). */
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
  /** A soma das alterações marcadas como enviadas hoje (036, RN-4). */
  enviadasHoje: number;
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

/** Larguras aproximadas da 2ª linha do bloco (11 px, peso 500, Poppins), para escolher o texto que cabe. */
const ESTREITOS = ' ·.,:;iljtfrº';
const LARGOS = 'mwMW';
function larguraDoTexto(texto: string): number {
  let px = 0;
  for (const c of texto) {
    px += ESTREITOS.includes(c) ? 3.2 : LARGOS.includes(c) || (c >= 'A' && c <= 'Z') ? 8.5 : 6.4;
  }
  return px;
}
/** Folga do bloco: 6 px de cada lado e a borda. */
const FOLGA_DO_BLOCO = 15;

/** "Diurno" vira "Diu."; turnos de até 3 letras ("A", "1º", "ADM") ficam como estão. */
export function turnoCurto(turno: string): string {
  return turno.length > 3 ? `${turno.slice(0, 3)}.` : turno;
}

/**
 * A segunda linha do bloco, como no design (036, RN-7): "<sentido> <turno>" com o turno curto ("ida 1º",
 * "volta C", "ida Diu."); na extra, "E · <sentido>", sem o turno. Se não cabe na largura (11 px), sai o
 * turno e, na extra, o sentido, em vez de cortar no meio. O texto completo continua no balão e na
 * descrição para leitor de tela.
 */
export function rotuloDoBloco(
  b: Pick<BlocoDaEscala, 'sentido' | 'turno' | 'tipo'>,
  largura: number,
): string {
  const cabe = largura - FOLGA_DO_BLOCO;
  const opcoes =
    b.tipo === 'extra'
      ? [`E · ${b.sentido}`, 'E']
      : [`${b.sentido} ${turnoCurto(b.turno)}`, b.sentido];
  return opcoes.find((o) => larguraDoTexto(o) <= cabe) ?? opcoes[opcoes.length - 1];
}

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-10-06" vira "Hoje · ter 06/10". */
export function textoDoDia(dia: string): string {
  const [ano, mes, d] = dia.split('-').map(Number);
  const semana = DIAS_DA_SEMANA[new Date(Date.UTC(ano, mes - 1, d)).getUTCDay()];
  return `Hoje · ${semana} ${String(d).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

/**
 * Cor + ícone + texto do bloco (036, RN-7), na precedência do design: a cor do status ("✓" concluída, "▶"
 * em andamento, nada na programada); o atraso no lugar do ícone ("+41min"); o alerta, laranja com "!";
 * a alterada e não enviada, branca e tracejada com "↻"; e a cancelada ("⊘") ou não realizada ("×"),
 * cinza, tracejada e riscada. O {@code texto} é o da descrição para leitor de tela (015a).
 */
export function seloDoBloco(
  b: Pick<BlocoDaEscala, 'status' | 'conflitos'> &
    Partial<Pick<BlocoDaEscala, 'atrasoMin' | 'alterada'>>,
): {
  classe: string;
  icone: string;
  texto: string;
} {
  const status = textoDoStatus(b.status);
  if (b.status === 'cancelada' || b.status === 'nao_realizada') {
    return { classe: 'riscada', icone: b.status === 'cancelada' ? '⊘' : '×', texto: status };
  }
  if (b.alterada) {
    return { classe: 'alterada', icone: '↻', texto: status };
  }
  if (b.conflitos.length > 0) {
    return { classe: 'conflito', icone: '!', texto: `${status}, com conflito bloqueante` };
  }
  const atraso = (b.atrasoMin ?? 0) > 0 ? `+${b.atrasoMin}min` : null;
  switch (b.status) {
    case 'concluida':
      return { classe: 'concluida', icone: atraso ?? '✓', texto: status };
    case 'em_andamento':
      return { classe: 'em-andamento', icone: atraso ?? '▶', texto: status };
    default:
      return { classe: 'programada', icone: atraso ?? '', texto: status };
  }
}

const QUEBRA = '\n';

/**
 * O balão do bloco (atributo `title`), em linhas, como o `tip` do design (036, RN-8): "Viagem 012 · linha
 * 103 · volta C", o horário com o atraso, "motorista · veículo" e uma linha por alerta ("vencido ·
 * documento"), mais "alterado, não enviado", "cancelada" ou "não realizada".
 */
export function balaoDoBloco(
  b: BlocoDaEscala,
  linha: Pick<FileiraDaEscala, 'codigo'>,
  conflitos: readonly Pick<ConflitoDaEscala, 'id' | 'rotulo'>[],
): string {
  const turno = b.tipo === 'extra' ? 'extra' : b.turno;
  const horario =
    (b.chegada ? `${b.saida}–${b.chegada}` : b.saida) +
    (b.atrasoMin > 0 ? ` · atraso ${b.atrasoMin} min` : '');
  const linhas = [
    `Viagem ${b.numero} · linha ${linha.codigo} · ${b.sentido} ${turno}`,
    horario,
    `${b.motorista ?? '—'} · ${b.veiculo ?? '—'}`,
    ...conflitos.filter((c) => b.conflitos.includes(c.id)).map((c) => c.rotulo.toLowerCase()),
  ];
  if (b.alterada) {
    linhas.push('alterado, não enviado');
  }
  if (b.status === 'cancelada' || b.status === 'nao_realizada') {
    linhas.push(textoDoStatus(b.status));
  }
  return linhas.join(QUEBRA);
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

/** Um pedaço do texto do alerta: em negrito nos destaques e nos números, clicável no número. */
export interface TrechoDoAlerta {
  texto: string;
  negrito: boolean;
  /** O número de uma viagem citada: leva ao bloco no quadro (015a). */
  viagem: { id: string; numero: string } | null;
}

const DIGITO = /\d/;

/**
 * O texto do alerta em pedaços (036, RN-12): os destaques que a API calcula (o nome, o prefixo, "3
 * viagens") e os números das viagens citadas em negrito, e cada número clicável. Um número só vale
 * inteiro: o "037" não casa dentro de "1037" nem o "1009" dentro de "10090".
 */
export function trechosDoAlerta(
  c: Pick<ConflitoDaEscala, 'texto' | 'destaques' | 'viagens'>,
): TrechoDoAlerta[] {
  const marcas: { texto: string; viagem: { id: string; numero: string } | null }[] = [
    ...c.viagens.map((v) => ({ texto: v.numero, viagem: v })),
    ...(c.destaques ?? []).filter((d) => d.trim()).map((d) => ({ texto: d, viagem: null })),
  ].sort((a, b) => b.texto.length - a.texto.length);
  const inteiro = (i: number, t: string) =>
    !(DIGITO.test(t[0]) && DIGITO.test(c.texto[i - 1] ?? '')) &&
    !(DIGITO.test(t[t.length - 1]) && DIGITO.test(c.texto[i + t.length] ?? ''));

  const trechos: TrechoDoAlerta[] = [];
  let solto = '';
  let i = 0;
  while (i < c.texto.length) {
    const marca = marcas.find((m) => c.texto.startsWith(m.texto, i) && inteiro(i, m.texto));
    if (marca) {
      if (solto) {
        trechos.push({ texto: solto, negrito: false, viagem: null });
        solto = '';
      }
      trechos.push({ texto: marca.texto, negrito: true, viagem: marca.viagem });
      i += marca.texto.length;
    } else {
      solto += c.texto[i];
      i += 1;
    }
  }
  if (solto) {
    trechos.push({ texto: solto, negrito: false, viagem: null });
  }
  return trechos;
}

/** A cor do selo em "Livres agora" (036, RN-13). */
export type CorDoSelo = 'verde' | 'cinza' | 'laranja' | 'vermelho';

/** Uma linha de "Livres agora" ou de "Fora hoje", no formato do design (036, RN-13). */
export interface LinhaLivre {
  id: string;
  nome: string;
  descricao: string;
  selo: string;
  cor: CorDoSelo;
  /** Falso em quem não pode entrar em nova viagem: esmaecido, com a dica. */
  pode: boolean;
  dica: string | null;
}

/** "Sugerido: substitui o 1009" vira "substitui o 1009". */
function semSugerido(sugerido: string): string {
  return sugerido.replace(/^Sugerido:\s*/, '');
}

/** O selo de quem pode: sugerido, o dia todo (verde) ou entre viagens (cinza). */
function seloDeQuemPode(l: {
  quando: QuandoLivre;
  texto: string;
  sugerido: string | null;
}): Pick<LinhaLivre, 'selo' | 'cor'> {
  if (l.sugerido) {
    return { selo: semSugerido(l.sugerido), cor: 'verde' };
  }
  return l.quando === 'DIA_TODO'
    ? { selo: 'livre o dia todo', cor: 'verde' }
    : { selo: l.texto, cor: 'cinza' };
}

/**
 * O veículo: "ônibus · 46 lug. · 2023", mais " · reserva" quando está livre o dia todo. Quem não pode
 * leva o motivo da API: "Parado (documento)" em vermelho e os outros ("Na oficina") em laranja.
 */
export function linhaDoVeiculo(v: VeiculoLivre): LinhaLivre {
  const descricao = descricaoDoVeiculo(v) + (v.quando === 'DIA_TODO' ? ' · reserva' : '');
  if (!v.disponivel) {
    return {
      id: v.id,
      nome: v.prefixo,
      descricao,
      selo: v.texto,
      cor: v.situacao === 'parado_documento' ? 'vermelho' : 'laranja',
      pode: false,
      dica: `Não pode entrar em nova viagem: ${v.texto}`,
    };
  }
  return { id: v.id, nome: v.prefixo, descricao, ...seloDeQuemPode(v), pode: true, dica: null };
}

/**
 * O motorista: "folguista" quando está livre o dia todo e "motorista" nos outros casos [HIPÓTESE]. Quem
 * não pode leva o motivo: "Não pode dirigir" (o documento) em vermelho e o problema avisado em laranja.
 */
export function linhaDoMotorista(m: MotoristaLivre): LinhaLivre {
  const descricao = m.quando === 'DIA_TODO' ? 'folguista' : 'motorista';
  if (!m.podeDirigir) {
    return {
      id: m.id,
      nome: m.nome,
      descricao,
      selo: m.texto,
      cor: m.texto === 'Não pode dirigir' ? 'vermelho' : 'laranja',
      pode: false,
      dica: `Não pode entrar em nova viagem: ${m.texto}`,
    };
  }
  return { id: m.id, nome: m.nome, descricao, ...seloDeQuemPode(m), pode: true, dica: null };
}

/** "Fora hoje", no mesmo formato, com o selo cinza (036, D-7). */
export function linhaDoAusente(a: Ausente): LinhaLivre {
  return {
    id: a.id,
    nome: a.nome,
    descricao: 'motorista',
    selo: a.texto,
    cor: 'cinza',
    pode: true,
    dica: null,
  };
}
