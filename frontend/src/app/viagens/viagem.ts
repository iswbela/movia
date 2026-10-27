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
  /** Criada pela tela há menos de 24 horas: selo "Nova" (018d, RN-5). */
  nova?: boolean;
  /** "Contagem (Cidade Industrial) → Ferrovale": só na lista (032a, RN-23). */
  linhaNome?: string;
  /** Os prefixos dos ônibus dos trechos, em ordem ("1009", "1007"); vazio sem trechos (032a, RN-23). */
  veiculosDosTrechos?: string[];
  /** Excluída (018b, RN-10): só vem na lista pedida com as excluídas (032a, RN-9). */
  excluida?: boolean;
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
  /** A marca da viagem excluída (018b, RN-10); nula na que não foi excluída. */
  exclusao?: ExclusaoDaViagem | null;
  /** O turno do contrato, para o painel de edição (018d). */
  turnoId?: string;
  /** A versão gravada: a edição e a correção mandam a que o painel abriu (018d, RN-14). */
  versao?: number;
  /** O que o painel no design mostra a mais (032b, RN-21). */
  complemento?: ComplementoDaViagem;
}

/** Contato do cliente, ônibus, motorista e a marca de "regular avulsa" (032b, RN-21). */
export interface ComplementoDaViagem {
  /** "Sílvia Rangel"; nulo sem contato no cadastro do cliente. */
  contatoDoCliente: string | null;
  /** O ônibus da viagem e os dos trechos. */
  onibus: OnibusDaViagem[];
  motorista: { id: string; cnh: string | null; situacao: string } | null;
  /** Regular criada à mão (018d): "Regular avulsa". */
  avulsa: boolean;
}

export interface OnibusDaViagem {
  id: string;
  prefixo: string;
  tipo: 'onibus' | 'micro' | 'van' | string;
  lugares: number;
  ano: number;
}

/** Um contrato do painel "Nova viagem" (GET /api/viagens/opcoes-da-nova, 018d, RN-1). */
export interface ContratoDaNova {
  id: string;
  numero: string;
  cliente: string;
  /** "2023-01-01"; nulo sem data. */
  vigenciaInicio: string | null;
  vigenciaFim: string | null;
  turnos: { id: string; codigo: string; inicio: string; fim: string }[];
  /** Sem duração, a chegada é digitada (RN-1). Os km são do cadastro da linha (032b, RN-22). */
  linhas: {
    id: string;
    codigo: string;
    nome: string;
    duracaoMin: number | null;
    km?: number | null;
    /** A desativada (014d, RN-15) não aparece para escolher; só na edição da viagem que já é dela. */
    ativa?: boolean;
  }[];
}

export type GrupoDaOpcao = 'SUGERIDO' | 'OUTRO' | 'INDISPONIVEL';

/** Um ônibus ou motorista na lista de escolha (GET /api/viagens/sugestoes, RN-3). */
export interface OpcaoDeEscolha {
  id: string;
  /** "1016" ou "Paulo Barbosa". */
  rotulo: string;
  grupo: GrupoDaOpcao;
  /** "Van · 16 lugares"; nulo no motorista. */
  descricao: string | null;
  /** "na oficina", "já está na volta das 18:05"; no OUTRO, o aviso de lugares. */
  motivo: string | null;
  /** A frase da recusa ("Paulo Barbosa já está na volta das 18:05 — escolha outro."); nula no livre. */
  recusa?: string | null;
  /** Ônibus (032b, RN-22): "onibus", "micro" ou "van", os lugares e o ano; nulos no motorista. */
  tipo?: string | null;
  lugares?: number | null;
  ano?: number | null;
  /** Motorista (032b): a categoria da CNH; nula no ônibus. */
  cnh?: string | null;
}

/** O horário para as sugestões. */
export interface HorarioDaViagem {
  data: string;
  saida: string;
  chegada: string;
  passageiros: number | null;
  linha: string | null;
  turno: string | null;
  /** A viagem em edição, que não ocupa ninguém. */
  viagem: string | null;
}

export interface PedidoDeNovaViagem {
  tipo: 'extra' | 'regular';
  contratoId: string;
  linhaId: string;
  data: string;
  saidaPrevista: string;
  chegadaPrevista: string | null;
  turnoId: string;
  sentido: 'ida' | 'volta';
  passageirosPrevistos: number | null;
  veiculoId: string | null;
  motoristaId: string | null;
  observacao: string | null;
}

export interface PedidoDeEdicao {
  versao: number;
  linhaId: string;
  turnoId: string;
  sentido: 'ida' | 'volta';
  data: string;
  saidaPrevista: string;
  chegadaPrevista: string | null;
  passageirosPrevistos: number | null;
  veiculoId: string | null;
  motoristaId: string | null;
  observacao: string | null;
}

export interface PedidoDeCorrecao {
  versao: number;
  saidaReal: string | null;
  chegadaReal: string | null;
  passageirosEmbarcados: number | null;
  veiculoId: string | null;
  motoristaId: string | null;
  kmInicial: number | null;
  kmFinal: number | null;
  observacao: string | null;
  motivo: string;
  cienteDaMedicao: boolean;
}

export interface ExclusaoDaViagem {
  /** Instante ISO. */
  em: string;
  por: string;
  motivo: string;
}

/** Uma entrada do "Histórico de alterações" da viagem (018b, RN-11 e RN-12). */
export interface EntradaDoHistoricoDaViagem {
  ocorridoEm: string;
  autorNome: string;
  operacao: string;
  alteracoes: { campo: string; antes: string | null; depois: string | null }[];
  motivo: string | null;
  detalhe: Record<string, string> | null;
}

@Injectable({ providedIn: 'root' })
export class ViagensService {
  private readonly http = inject(HttpClient);

  /**
   * A lista da aba, com as excluídas marcadas (032a, RN-9): a tela só as mostra com o filtro "Status:
   * excluída", mas conta quantas há no menu do chip.
   */
  listar(aba: Aba): Observable<ResumoDaViagem[]> {
    return this.http.get<ResumoDaViagem[]>('/api/viagens', {
      params: new HttpParams().set('aba', aba).set('excluidas', true),
    });
  }

  buscar(id: string): Observable<Viagem> {
    return this.http.get<Viagem>(`/api/viagens/${id}`);
  }

  historico(id: string): Observable<EntradaDoHistoricoDaViagem[]> {
    return this.http.get<EntradaDoHistoricoDaViagem[]>(`/api/viagens/${id}/historico`);
  }

  avisoDeMedicao(id: string): Observable<{ texto: string | null }> {
    return this.http.get<{ texto: string | null }>(`/api/viagens/${id}/aviso-de-medicao`);
  }

  cancelar(id: string, motivo: string): Observable<void> {
    return this.http.post<void>(`/api/viagens/${id}/cancelar`, { motivo });
  }

  desfazerCancelamento(id: string): Observable<void> {
    return this.http.post<void>(`/api/viagens/${id}/desfazer-cancelamento`, {});
  }

  marcarComoNaoRealizada(id: string, motivo: string, cienteDaMedicao: boolean): Observable<void> {
    return this.http.post<void>(`/api/viagens/${id}/nao-realizada`, { motivo, cienteDaMedicao });
  }

  excluir(id: string, motivo: string | null, cienteDaMedicao: boolean): Observable<void> {
    return this.http.post<void>(`/api/viagens/${id}/excluir`, { motivo, cienteDaMedicao });
  }

  opcoesDaNova(): Observable<ContratoDaNova[]> {
    return this.http.get<ContratoDaNova[]>('/api/viagens/opcoes-da-nova');
  }

  sugestoes(campo: 'veiculo' | 'motorista', h: HorarioDaViagem): Observable<OpcaoDeEscolha[]> {
    let params = new HttpParams()
      .set('campo', campo)
      .set('data', h.data)
      .set('saida', h.saida)
      .set('chegada', h.chegada);
    if (h.passageiros != null) {
      params = params.set('passageiros', h.passageiros);
    }
    for (const [chave, valor] of [
      ['linha', h.linha],
      ['turno', h.turno],
      ['viagem', h.viagem],
    ] as const) {
      if (valor) {
        params = params.set(chave, valor);
      }
    }
    return this.http.get<OpcaoDeEscolha[]>('/api/viagens/sugestoes', { params });
  }

  criar(pedido: PedidoDeNovaViagem): Observable<{ id: string; numero: string; data: string }> {
    return this.http.post<{ id: string; numero: string; data: string }>('/api/viagens', pedido);
  }

  editar(
    id: string,
    pedido: PedidoDeEdicao,
  ): Observable<{ mudou: boolean; numero: string; data: string }> {
    return this.http.post<{ mudou: boolean; numero: string; data: string }>(
      `/api/viagens/${id}/editar`,
      pedido,
    );
  }

  corrigir(
    id: string,
    pedido: PedidoDeCorrecao,
  ): Observable<{ mudou: boolean; atrasoMin: number }> {
    return this.http.post<{ mudou: boolean; atrasoMin: number }>(
      `/api/viagens/${id}/corrigir`,
      pedido,
    );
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

/** Quem cancela, desfaz, marca como não realizada e exclui a marcada (018b, RN-16). */
const ALTERAM_VIAGENS: readonly string[] = ['administrador', 'diretor', 'trafego'];
/** Quem exclui a viagem que já aconteceu (018b, RN-16). */
const EXCLUEM_A_QUE_ACONTECEU: readonly string[] = ['administrador', 'diretor'];

/** O que o "⋯" e o painel mostram para a viagem e o perfil (018b, RN-1, RN-2, RN-13 e RN-16). */
export interface AcoesDaViagem {
  cancelar: boolean;
  naoRealizada: boolean;
  /** Nulo sem "Excluir"; "marcada" (criada por engano, RN-8) ou "aconteceu" (confirmação dupla, RN-9). */
  excluir: 'marcada' | 'aconteceu' | null;
}

export const SEM_ACOES: AcoesDaViagem = { cancelar: false, naoRealizada: false, excluir: null };

/**
 * A mesma tabela do servidor (RN-2): marcada é a programada a partir de hoje; já aconteceu é em
 * andamento, concluída, não realizada ou data antes de hoje. O servidor confere de novo (RN-14).
 */
export function acoesDaViagem(
  v: Pick<ResumoDaViagem, 'status' | 'data'>,
  hoje: string,
  perfil: string | undefined,
): AcoesDaViagem {
  if (!perfil || !ALTERAM_VIAGENS.includes(perfil)) {
    return SEM_ACOES;
  }
  const marcada = v.status === 'programada' && v.data >= hoje;
  const naoRealizada = v.status === 'concluida' || (v.status === 'programada' && v.data <= hoje);
  const podeExcluir =
    v.status === 'programada' || v.status === 'concluida' || v.status === 'nao_realizada';
  let excluir: AcoesDaViagem['excluir'] = null;
  if (podeExcluir) {
    excluir = marcada ? 'marcada' : EXCLUEM_A_QUE_ACONTECEU.includes(perfil) ? 'aconteceu' : null;
  }
  return { cancelar: marcada, naoRealizada, excluir };
}

/** Quem cria a viagem, edita a marcada e corrige a concluída (018d, RN-15). */
export function podeCriarViagem(perfil: string | undefined): boolean {
  return !!perfil && ALTERAM_VIAGENS.includes(perfil);
}

/**
 * "Editar" na marcada (programada a partir de hoje, RN-6) ou "Corrigir" na concluída (RN-8); nada nas
 * outras (RN-11) nem para quem não altera (RN-15). O servidor confere de novo.
 */
export function edicaoDaViagem(
  v: Pick<ResumoDaViagem, 'status' | 'data'>,
  hoje: string,
  perfil: string | undefined,
): 'editar' | 'corrigir' | null {
  if (!podeCriarViagem(perfil)) {
    return null;
  }
  if (v.status === 'programada' && v.data >= hoje) {
    return 'editar';
  }
  return v.status === 'concluida' ? 'corrigir' : null;
}

export function temAcao(a: AcoesDaViagem): boolean {
  return a.cancelar || a.naoRealizada || a.excluir !== null;
}

const NOME_DO_STATUS: Record<string, string> = {
  programada: 'Programada',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
  nao_realizada: 'Não realizada',
};

/** Os campos da viagem no histórico, pelo nome da tela (RN-12). */
const CAMPOS_DO_HISTORICO: Record<string, string> = {
  status: 'Status',
  motivo: 'Motivo',
  saidaReal: 'Saída real',
  chegadaReal: 'Chegada real',
  passageirosEmbarcados: 'Passageiros embarcados',
  kmInicial: 'Km inicial',
  kmFinal: 'Km final',
  atrasoMin: 'Atraso',
  // Trocas na escala (015b): o prefixo e o nome, não o id.
  veiculo: 'Veículo',
  motorista: 'Motorista',
  // Criar, editar e corrigir (018d).
  tipo: 'Tipo',
  data: 'Data',
  numero: 'Nº',
  linha: 'Linha',
  turno: 'Turno',
  sentido: 'Sentido',
  saidaPrevista: 'Saída prevista',
  chegadaPrevista: 'Chegada prevista',
  passageirosPrevistos: 'Passageiros previstos',
  observacao: 'Observação',
};

const NOME_DO_TIPO: Record<string, string> = { extra: 'Extra', regular: 'Regular avulsa' };
const NOME_DO_SENTIDO: Record<string, string> = { ida: 'Ida', volta: 'Volta' };

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "06/10/2026, 06:45", em Brasília. */
export function dataEHoraDaViagem(instante: string): string {
  return DATA_E_HORA.format(new Date(instante));
}

/** "Sr. Lessa · 06/10/2026, 06:45". */
export function quemEQuandoNaViagem(e: EntradaDoHistoricoDaViagem): string {
  return `${e.autorNome} · ${dataEHoraDaViagem(e.ocorridoEm)}`;
}

/** "Cancelou a viagem (Cliente cancelou)", "Desfez o cancelamento"... (RN-12). */
export function fraseDaEntrada(e: EntradaDoHistoricoDaViagem): string {
  const acao = e.detalhe?.['acao'];
  let frase: string;
  if (e.operacao === 'criacao') {
    frase = 'Criou a viagem';
  } else if (acao === 'correcao') {
    frase = `Corrigiu a viagem (${e.motivo ?? ''})`;
  } else if (e.operacao === 'cancelamento') {
    frase = `Cancelou a viagem (${e.motivo ?? ''})`;
  } else if (e.operacao === 'exclusao') {
    frase = `Excluiu a viagem (${e.motivo ?? ''})`;
  } else if (acao === 'desfez_cancelamento') {
    frase = 'Desfez o cancelamento';
  } else if (acao === 'nao_realizada') {
    frase = `Marcou como não realizada (${e.motivo ?? ''})`;
  } else if (acao === 'troca_na_escala') {
    frase = e.motivo ? `Trocou na escala (${e.motivo})` : 'Trocou na escala';
  } else if (acao === 'desfez_troca_na_escala') {
    frase = e.motivo ? `Desfez a troca na escala (${e.motivo})` : 'Desfez a troca na escala';
  } else {
    frase = 'Alterou a viagem';
  }
  const medicao = e.detalhe?.['medicao'];
  return medicao ? `${frase} · ${medicao}` : frase;
}

/** "Status: Programada → Cancelada"; o vazio vira "—" e o atraso, "N min" (RN-12). */
export function linhasDaEntradaDaViagem(e: EntradaDoHistoricoDaViagem): string[] {
  return e.alteracoes
    .filter((a) => CAMPOS_DO_HISTORICO[a.campo])
    .map((a) => {
      const valor = (v: string | null): string => {
        if (v == null || v === '') {
          return '—';
        }
        if (a.campo === 'status') {
          return NOME_DO_STATUS[v] ?? v;
        }
        if (a.campo === 'atrasoMin') {
          return v === '0' ? '0' : `${v} min`;
        }
        if (a.campo === 'kmInicial' || a.campo === 'kmFinal') {
          return textoDoKm(Number(v));
        }
        if (a.campo === 'data') {
          return textoDaData(v);
        }
        if (a.campo === 'tipo') {
          return NOME_DO_TIPO[v] ?? v;
        }
        if (a.campo === 'sentido') {
          return NOME_DO_SENTIDO[v] ?? v;
        }

        return v;
      };
      return `${CAMPOS_DO_HISTORICO[a.campo]}: ${valor(a.antes)} → ${valor(a.depois)}`;
    });
}

/** "Excluída por Sr. Lessa em 06/10/2026, 06:45 — Lançada em duplicidade." (RN-10). */
export function faixaDeExcluida(e: ExclusaoDaViagem): string {
  return `Excluída por ${e.por} em ${dataEHoraDaViagem(e.em)} — ${e.motivo}.`;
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
