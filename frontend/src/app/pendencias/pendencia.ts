import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** "O que aconteceu?" (016b, RN-3). */
export type CodigoDaCategoria =
  | 'pneu_furado'
  | 'quebrou'
  | 'ar_condicionado'
  | 'motorista_faltou'
  | 'acidente'
  | 'abastecer'
  | 'outro';

export type TipoDoAlvo = 'veiculo' | 'motorista';

/** Os papéis de quem cuida (RN-6); o administrador só pelo "Eu". */
export type CodigoDoPapel =
  'manutencao' | 'trafego' | 'administrativo' | 'diretor' | 'administrador';

export interface Categoria {
  codigo: CodigoDaCategoria;
  nome: string;
  aceita: 'veiculo' | 'motorista' | 'ambos';
}

/** Na ordem do passo 1 (RN-3). Os ícones e as cores do design ficam no modal (041, RN-2). */
export const CATEGORIAS: readonly Categoria[] = [
  { codigo: 'pneu_furado', nome: 'Pneu furado', aceita: 'veiculo' },
  { codigo: 'quebrou', nome: 'Quebrou / não liga', aceita: 'veiculo' },
  { codigo: 'ar_condicionado', nome: 'Ar-condicionado', aceita: 'veiculo' },
  { codigo: 'motorista_faltou', nome: 'Motorista faltou', aceita: 'motorista' },
  { codigo: 'acidente', nome: 'Acidente', aceita: 'ambos' },
  { codigo: 'abastecer', nome: 'Precisa abastecer', aceita: 'veiculo' },
  { codigo: 'outro', nome: 'Outro', aceita: 'ambos' },
];

export function categoria(codigo: string): Categoria | undefined {
  return CATEGORIAS.find((c) => c.codigo === codigo);
}

export function aceita(c: Categoria, tipo: TipoDoAlvo): boolean {
  return c.aceita === 'ambos' || c.aceita === tipo;
}

export const ROTULO_DO_PAPEL: Record<CodigoDoPapel, string> = {
  manutencao: 'Oficina',
  trafego: 'Tráfego',
  administrativo: 'Escritório',
  diretor: 'Diretor',
  administrador: 'Admin da empresa',
};

/** Os papéis de "Outra pessoa" (RN-6). */
export const PAPEIS_DA_ESCOLHA: readonly CodigoDoPapel[] = [
  'manutencao',
  'trafego',
  'administrativo',
  'diretor',
];

/**
 * Quem cuida por padrão (016b RN-6, [HIPÓTESE]): `eu` é a pessoa da sessão. Acidente vem com "Eu", para
 * ônibus e para motorista, como no design (041, RN-9).
 */
export function responsavelPadrao(c: CodigoDaCategoria): 'eu' | CodigoDoPapel {
  switch (c) {
    case 'pneu_furado':
    case 'quebrou':
    case 'ar_condicionado':
      return 'manutencao';
    case 'motorista_faltou':
    case 'abastecer':
      return 'trafego';
    default:
      return 'eu';
  }
}

/** Os perfis que avisam e veem as pendências (RN-15); a manutenção, só as de ônibus. */
const AVISAM: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
  'manutencao',
];

export function podeAvisar(perfil: string | undefined): boolean {
  return !!perfil && AVISAM.includes(perfil);
}

/** O ônibus ou o motorista escolhido (passo 2) ou que já vem da ficha. */
export interface Alvo {
  tipo: TipoDoAlvo;
  id: string;
  /** "micro 1014" ou "Thiago Santos". */
  rotulo: string;
}

/** Uma opção do passo 2 (016b RN-4; 041 RN-3). */
export interface OpcaoDeAlvo extends Alvo {
  tipoDoVeiculo: string | null;
  temViagemHoje: boolean;
  /** "1014"; nulo no motorista. */
  prefixo?: string | null;
  /** "12:35": a próxima saída de hoje depois de agora; nula sem nenhuma. */
  proximaSaida?: string | null;
  /** O código da linha da próxima viagem ou, sem ela, da primeira de hoje; nulo sem viagem hoje. */
  linha?: string | null;
  cliente?: string | null;
  /** Sem viagem hoje: "na oficina (OS-0238)", "reserva · na garagem", "sem viagem hoje · CNH D". */
  situacao?: string | null;
}

export interface PessoaDaEquipe {
  id: string;
  nome: string;
  perfil: CodigoDoPapel;
}

export interface Responsavel {
  papel: CodigoDoPapel;
  pessoaId: string | null;
  pessoa: string | null;
  /** "Oficina", "Tráfego · Júlio Ramos". */
  rotulo: string;
}

export type StatusDaPendencia = 'aberta' | 'em_andamento' | 'resolvida' | 'cancelada';

/** A ocorrência ligada ao aviso (016c, RN-11 e RN-14). */
export interface OcorrenciaLigada {
  id: string;
  /** "OC-0405". */
  numero: string;
  tipo: string;
}

/** O conserto (OS) ligado ao aviso (016c, RN-5 e RN-14). */
export interface ConsertoLigado {
  id: string;
  /** "OS-0241". */
  numero: string;
  /** O código gravado ("em_diagnostico"). */
  status: string;
}

/** Quem deu como resolvido ou cancelou (016c, RN-10). */
export interface Encerramento {
  por: string;
  em: string;
  /** "O que foi feito?" ou o motivo do cancelamento. */
  texto: string;
}

/** A fonte de uma pendência de prazo (017b, RN-10): o documento ou o item do plano. */
export interface FonteDoPrazo {
  categoria: 'documento' | 'preventiva';
  id: string;
  /** "Seguro APP/RC", "Alinhamento e balanceamento". */
  nome: string;
  /** O texto da linha de Alertas: "Seguro APP/RC — ônibus 1003". */
  titulo: string;
}

/** A situação agora da fonte do prazo (017b, RN-13), calculada na hora. */
export interface SituacaoDaFonte {
  naJanela: boolean;
  severidade: 'vencido' | 'critico' | 'atencao' | null;
  /** "vence em 9 dias", "vencida há 1.200 km"; fora da janela, o aviso de "Em dia agora". */
  prazo: string;
  /** aaaa-mm-dd; nula com complemento ou fora da janela. */
  data: string | null;
  complemento: string | null;
  /** Na preventiva, o item do plano com a OS aberta (`osAberta`). */
  detalhe?: { osAberta?: { id: string; numero: string } | null } | null;
}

export interface Pendencia {
  id: string;
  tipo: 'problema' | 'prazo';
  origem: string;
  /** No prazo (017b), `documento` ou `preventiva`. */
  categoria: CodigoDaCategoria | 'documento' | 'preventiva';
  nomeDaCategoria: string;
  alvo: Alvo & { tipoDoVeiculo: string | null; prefixo: string | null; ativo: boolean };
  impedeRodar: boolean;
  observacao: string | null;
  responsavel: Responsavel;
  /** Instante ISO; nulo sem prazo. */
  prazo: string | null;
  status: StatusDaPendencia;
  /** Nulo no prazo, aberto pelo sistema (017b). */
  avisadaPor: string | null;
  avisadaEm: string;
  versao: number;
  podeAssumir: boolean;
  /** 016c: as ligações, o encerramento e se o "Resolver agora" já foi aplicado. */
  ocorrencia?: OcorrenciaLigada | null;
  os?: ConsertoLigado | null;
  encerramento?: Encerramento | null;
  solucaoAplicada?: boolean;
  /** 017b: o documento ou o item do plano do prazo; nulo no problema. */
  fonte?: FonteDoPrazo | null;
}

/** "Dar como resolvido" (016c, RN-8): o aviso e a mensagem. */
export interface Resolvida {
  pendencia: Pendencia;
  mensagem: string;
}

/** Quem cuida, como a tela escolheu: "Eu", um papel ou uma pessoa com o papel. */
export interface Escolha {
  eu: boolean;
  papel: CodigoDoPapel | null;
  pessoaId: string | null;
  /** "aaaa-mm-ddTHH:mm" em São Paulo; nulo sem prazo. */
  prazo: string | null;
}

export interface PedidoDeAviso extends Escolha {
  categoria: CodigoDaCategoria;
  veiculoId: string | null;
  motoristaId: string | null;
  impedeRodar: boolean | null;
  observacao: string | null;
}

export interface AlteracaoDoHistorico {
  campo: string;
  antes: string | null;
  depois: string | null;
}

export interface EntradaDoHistorico {
  ocorridoEm: string;
  autorNome: string;
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  /** O motivo do cancelamento (016c, RN-9). */
  motivo?: string | null;
  /** A tarefa do sistema ("Conferência de prazos", 017b); nula quando o autor é uma pessoa. */
  tarefa?: string | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
}

export interface Repetido {
  id: string;
  texto: string;
}

/** Corpo do 422 e do 409 (ProblemDetail). */
export interface ProblemaDaApi {
  title?: string;
  erros?: Record<string, string>;
}

export const FALHA_AO_AVISAR =
  'Não foi possível avisar agora. Verifique sua conexão e tente de novo.';
export const FALHA_AO_SALVAR =
  'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

export function problemaDaApi(e: HttpErrorResponse): ProblemaDaApi {
  return e.error && typeof e.error === 'object' ? (e.error as ProblemaDaApi) : {};
}

@Injectable({ providedIn: 'root' })
export class PendenciasService {
  private readonly http = inject(HttpClient);

  avisar(pedido: PedidoDeAviso): Observable<Pendencia> {
    return this.http.post<Pendencia>('/api/pendencias', pedido);
  }

  buscar(id: string): Observable<Pendencia> {
    return this.http.get<Pendencia>(`/api/pendencias/${id}`);
  }

  assumir(p: Pendencia): Observable<Pendencia> {
    return this.http.post<Pendencia>(`/api/pendencias/${p.id}/assumir`, { versao: p.versao });
  }

  trocar(p: Pendencia, escolha: Escolha): Observable<Pendencia> {
    return this.http.post<Pendencia>(`/api/pendencias/${p.id}/responsavel`, {
      versao: p.versao,
      ...escolha,
    });
  }

  /** "Dar como resolvido" (016c, RN-8). */
  resolver(id: string, texto: string): Observable<Resolvida> {
    return this.http.post<Resolvida>(`/api/pendencias/${id}/resolver`, { texto });
  }

  /** "Cancelar aviso" (016c, RN-9). */
  cancelar(id: string, motivo: string): Observable<Pendencia> {
    return this.http.post<Pendencia>(`/api/pendencias/${id}/cancelar`, { motivo });
  }

  /** A situação agora da fonte do prazo (017b, RN-13). */
  situacao(id: string): Observable<SituacaoDaFonte> {
    return this.http.get<SituacaoDaFonte>(`/api/pendencias/${id}/situacao`);
  }

  historico(id: string): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/pendencias/${id}/historico`);
  }

  alvos(): Observable<OpcaoDeAlvo[]> {
    return this.http.get<OpcaoDeAlvo[]>('/api/pendencias/alvos');
  }

  equipe(): Observable<PessoaDaEquipe[]> {
    return this.http.get<PessoaDaEquipe[]>('/api/pendencias/equipe');
  }

  /** O aviso aberto igual (RN-8), ou nulo. */
  repetido(c: CodigoDaCategoria, alvo: Alvo): Observable<Repetido | null> {
    const params = new HttpParams()
      .set('categoria', c)
      .set(alvo.tipo === 'veiculo' ? 'veiculoId' : 'motoristaId', alvo.id);
    return this.http
      .get<Repetido | null>('/api/pendencias/repetido', { params, observe: 'response' })
      .pipe(map((r) => (r.status === 200 ? r.body : null)));
  }
}

// --- Textos ---

/** "Micro 1014", "Thiago Santos": a primeira letra em maiúscula. */
export function noComeco(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "Não roda" / "Roda"; para o motorista, "Não vai dirigir" / "Pode dirigir". */
export function textoDoRoda(tipo: TipoDoAlvo, impedeRodar: boolean): string {
  if (tipo === 'motorista') {
    return impedeRodar ? 'Não vai dirigir' : 'Pode dirigir';
  }
  return impedeRodar ? 'Não roda' : 'Roda';
}

/** "Micro 1014 · Pneu furado · Não roda" (RN-6). */
export function resumoDoAviso(alvo: Alvo, c: Categoria, impedeRodar: boolean): string {
  return `${noComeco(alvo.rotulo)} · ${c.nome} · ${textoDoRoda(alvo.tipo, impedeRodar)}`;
}

export const ROTULO_DO_STATUS: Record<StatusDaPendencia, string> = {
  aberta: 'Aberta',
  em_andamento: 'Em andamento',
  resolvida: 'Resolvida',
  cancelada: 'Cancelada',
};

const FUSO = 'America/Sao_Paulo';
const PARTES = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** O instante como "aaaa-mm-ddTHH:mm" em São Paulo. */
export function local(instante: Date): string {
  const p = Object.fromEntries(PARTES.formatToParts(instante).map((x) => [x.type, x.value]));
  return `${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}`;
}

/** "2026-10-06T12:15" vira "hoje, 12:15" ou "07/10/2026, 09:00"; nulo, "sem prazo". */
export function diaEHora(valor: string | null, agora: Date): string {
  if (!valor) {
    return 'sem prazo';
  }
  const [dia, hora] = valor.split('T');
  if (dia === local(agora).slice(0, 10)) {
    return `hoje, ${hora.slice(0, 5)}`;
  }
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}, ${hora.slice(0, 5)}`;
}

/** "06/10/2026, 06:42". */
export function dataEHora(instante: string): string {
  const [dia, hora] = local(new Date(instante)).split('T');
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}, ${hora}`;
}

/**
 * O prazo no painel (RN-9): "até hoje, 12:15", "até 07/10/2026, 09:00" ou "sem prazo"; vencido com a
 * pendência aberta, "venceu às 12:15" (hoje) ou "venceu em 05/10/2026, 12:15".
 */
export function textoDoPrazo(
  p: Pick<Pendencia, 'prazo' | 'status'>,
  agora: Date,
): { texto: string; vencido: boolean } {
  if (!p.prazo) {
    return { texto: 'sem prazo', vencido: false };
  }
  const valor = local(new Date(p.prazo));
  const aberta = p.status === 'aberta' || p.status === 'em_andamento';
  if (aberta && new Date(p.prazo).getTime() <= agora.getTime()) {
    const texto = diaEHora(valor, agora);
    return {
      texto: texto.startsWith('hoje, ') ? `venceu às ${texto.slice(6)}` : `venceu em ${texto}`,
      vencido: true,
    };
  }
  return { texto: `até ${diaEHora(valor, agora)}`, vencido: false };
}

/**
 * As linhas de uma entrada do histórico (RN-16):
 * - aviso: "Problema reportado: pneu furado · não roda · quem cuida: Oficina · prazo: hoje, 12:15";
 * - troca: "Responsável: Oficina → Tráfego · Júlio Ramos", "Prazo: …", "Status: Aberta → Em andamento";
 * - prazo (017b): "Prazo aberto pelo sistema: seguro APP/RC vence em 15/10/2026 · quem cuida: Escritório" e
 *   "Status: Aberta → Resolvida", "Encerramento: Documento renovado: nova validade 30/09/2027.".
 */
export function linhasDoHistorico(e: EntradaDoHistorico, tipo: TipoDoAlvo, agora: Date): string[] {
  const valor = (campo: string) => e.alteracoes.find((a) => a.campo === campo);
  // 017b, RN-19: o prazo aberto pela conferência.
  const prazoAberto = valor('prazoAberto')?.depois;
  if (e.operacao === 'criacao' && prazoAberto) {
    return [`Prazo aberto pelo sistema: ${prazoAberto} · quem cuida: ${valor('responsavel')?.depois ?? '—'}`];
  }
  if (e.operacao === 'criacao') {
    const c = categoria(valor('categoria')?.depois ?? '');
    const partes = [
      `Problema reportado: ${(c?.nome ?? '').toLowerCase()}`,
      textoDoRoda(tipo, valor('impedeRodar')?.depois === 'true').toLowerCase(),
      `quem cuida: ${valor('responsavel')?.depois ?? '—'}`,
    ];
    const prazo = valor('prazo')?.depois;
    if (prazo) {
      partes.push(`prazo: ${diaEHora(prazo, agora)}`);
    }
    return [partes.join(' · ')];
  }
  const status = (s: string | null) => (s ? (ROTULO_DO_STATUS[s as StatusDaPendencia] ?? s) : '—');
  const linhas = e.alteracoes.flatMap((a) => {
    switch (a.campo) {
      case 'responsavel':
        return [`Responsável: ${a.antes ?? '—'} → ${a.depois ?? '—'}`];
      case 'prazo':
        return [`Prazo: ${diaEHora(a.antes, agora)} → ${diaEHora(a.depois, agora)}`];
      case 'status':
        return [`Status: ${status(a.antes)} → ${status(a.depois)}`];
      // 016c, RN-18: a solução aplicada já vem escrita; o que foi feito ao dar como resolvido.
      case 'solucao':
        return a.depois ? [a.depois] : [];
      case 'resolucao':
        return [`O que foi feito: ${a.depois ?? '—'}`];
      // 017b, RN-19: o prazo encerrado pela conferência.
      case 'encerramento':
        return [`Encerramento: ${a.depois ?? '—'}`];
      default:
        return [];
    }
  });
  if (e.operacao === 'cancelamento' && e.motivo) {
    linhas.push(`Motivo: ${e.motivo}`);
  }
  return linhas;
}
