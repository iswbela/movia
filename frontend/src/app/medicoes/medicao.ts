import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ModeloDeCobranca, ROTULO_DO_MODELO, reais } from '../contratos/contrato';

export type StatusDaMedicao =
  'rascunho' | 'em_conferencia' | 'enviada_ao_cliente' | 'aprovada' | 'faturada' | 'contestada';

/** Linha da lista (GET /api/medicoes). Totais gravados (RN-2); pontualidade calculada (RN-3). */
export interface ResumoDaMedicao {
  id: string;
  /** "2026-09". */
  competencia: string;
  contratoId: string;
  /** "CT-2024-007". */
  contrato: string;
  cliente: string;
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  /** Atrasos acima da tolerância do contrato. */
  atrasos: number;
  /** A tolerância de atraso do contrato ("> 10 min"); null se o contrato não está visível. */
  toleranciaMin: number | null;
  /** 99.0; null sem viagem realizada. */
  pontualidade: number | null;
  valor: number;
  status: StatusDaMedicao;
  /** "NF 1.284" quando faturada. */
  notaFiscal: string | null;
}

export interface RespostaDaLista {
  /** A competência da lista: "2026-09". */
  competencia: string;
  /** As que têm medição, da mais recente para a mais antiga. */
  competencias: string[];
  medicoes: ResumoDaMedicao[];
}

export interface RegrasDoContrato {
  modelo: ModeloDeCobranca | null;
  toleranciaMin: number;
  glosaNaoRealizada: number | null;
  glosaAtraso: number | null;
}

export interface ItemDoCalculo {
  /** Com a contagem cobrada: "Glosa — 6 atrasos acima da tolerância × R$ 150,00". */
  descricao: string;
  /** A glosa vem negativa. */
  valor: number;
  /** "1 abonado" ou "2 abonadas" quando há falha abonada do tipo do item (026b, RN-6); null sem abono. */
  abono: string | null;
}

export interface FalhaDaMedicao {
  id: string;
  viagemId: string;
  /** "V-20260908-010". */
  viagem: string | null;
  /** "2026-09-08". */
  data: string | null;
  linha: string | null;
  turno: string | null;
  sentido: string | null;
  tipo: 'nao_realizada' | 'atraso';
  atrasoMin: number | null;
  motivo: string;
  glosa: number;
  /** "pode ser abonada". */
  abonavel: boolean;
  /** Já abonada (026b, RN-6), com a justificativa. */
  abonada: boolean;
  justificativa: string | null;
}

export interface EventoDaMedicao {
  data: string;
  hora: string;
  quem: string;
  oQue: string;
}

/** O contato do cliente no cadastro (014a). */
export interface ContatoDoCliente {
  nome: string | null;
  cargo: string | null;
  email: string | null;
  telefone: string | null;
}

/** Quando e para quem foi marcada como enviada (026b, RN-10). */
export interface EnvioDaMedicao {
  /** "2026-10-06". */
  data: string;
  /** "06:41". */
  hora: string;
  para: string | null;
}

/** A resposta do cliente registrada pelo financeiro (026c, RN-2 e RN-3). */
export interface RespostaDoCliente {
  /** "2026-10-06". */
  data: string;
  hora: string;
  /** Quem registrou: "Patrícia Moura". */
  quem: string;
  /** "e-mail da Renata Duarte em 06/10". */
  texto: string;
}

/** A nota da medição faturada (026c, RN-4 e RN-6). */
export interface FaturamentoDaMedicao {
  /** "NF 1.285". */
  notaFiscal: string | null;
  /** "2026-11-10"; null se não foi informado. */
  vencimento: string | null;
  /** "CR-1285", a conta lançada pela medição; null se não há. */
  contaReceber: string | null;
}

/** Detalhe (GET /api/medicoes/{id}). */
export interface Medicao {
  resumo: ResumoDaMedicao;
  versao: number;
  diasDeOperacao: number;
  kmEmLinha: number;
  regras: RegrasDoContrato | null;
  itens: ItemDoCalculo[];
  falhas: FalhaDaMedicao[];
  /** A linha mais recente no topo (026b, RN-12). */
  historico: EventoDaMedicao[];
  /** A prévia da versão atual foi conferida (026b, RN-9). */
  previaConferida: boolean;
  envio: EnvioDaMedicao | null;
  contato: ContatoDoCliente | null;
  /** Null se a aprovação não foi registrada no Movia (e na aprovada que veio da massa). */
  aprovacao: RespostaDoCliente | null;
  /** Só na contestada. */
  contestacao: RespostaDoCliente | null;
  /** Só na faturada. */
  faturamento: FaturamentoDaMedicao | null;
  /** Só na aprovada: a maior NF da empresa + 1 (1285); null sem NF anterior (026c, RN-4). */
  proximaNotaFiscal: number | null;
}

/** O que cada ação leva: a versão e o status que o usuário viu (026b, RN-13). */
interface PedidoDeAcao {
  versao: number;
  status: StatusDaMedicao;
  justificativa?: string;
  /** Aprovação ou contestação (026c). */
  texto?: string;
  /** Nota fiscal (026c): "1.285" e "2026-11-10". */
  numero?: string;
  vencimento?: string;
}

function pedido(m: Medicao, extra: Omit<PedidoDeAcao, 'versao' | 'status'> = {}): PedidoDeAcao {
  return { versao: m.versao, status: m.resumo.status, ...extra };
}

@Injectable({ providedIn: 'root' })
export class MedicoesService {
  private readonly http = inject(HttpClient);

  /** Sem competência, a do mês anterior. */
  listar(competencia?: string | null): Observable<RespostaDaLista> {
    const params = competencia ? new HttpParams().set('competencia', competencia) : undefined;
    return this.http.get<RespostaDaLista>('/api/medicoes', { params });
  }

  buscar(id: string): Observable<Medicao> {
    return this.http.get<Medicao>(`/api/medicoes/${id}`);
  }

  /** Rascunho → Em conferência (026b, RN-3). */
  iniciarConferencia(m: Medicao): Observable<Medicao> {
    return this.http.post<Medicao>(`/api/medicoes/${m.resumo.id}/iniciar-conferencia`, pedido(m));
  }

  /** Abona a glosa da falha, com a justificativa (026b, RN-5 e RN-6). */
  abonar(m: Medicao, falha: FalhaDaMedicao, justificativa: string): Observable<Medicao> {
    return this.http.post<Medicao>(
      `/api/medicoes/${m.resumo.id}/glosas/${falha.id}/abonar`,
      pedido(m, { justificativa }),
    );
  }

  /** Registra que a prévia da versão atual foi conferida (026b, RN-9). */
  confirmarPrevia(m: Medicao): Observable<Medicao> {
    return this.http.post<Medicao>(`/api/medicoes/${m.resumo.id}/confirmar-previa`, pedido(m));
  }

  /** Em conferência → Enviada ao cliente (026b, RN-10): nada é enviado pelo Movia. */
  marcarComoEnviada(m: Medicao): Observable<Medicao> {
    return this.http.post<Medicao>(`/api/medicoes/${m.resumo.id}/enviar`, pedido(m));
  }

  /** Enviada ao cliente → Aprovada pelo cliente, com como o cliente aprovou (026c, RN-2). */
  registrarAprovacao(m: Medicao, texto: string): Observable<Medicao> {
    return this.http.post<Medicao>(`/api/medicoes/${m.resumo.id}/aprovacao`, pedido(m, { texto }));
  }

  /** Enviada ao cliente → Contestada pelo cliente, com o que o cliente contestou (026c, RN-3). */
  registrarContestacao(m: Medicao, texto: string): Observable<Medicao> {
    return this.http.post<Medicao>(
      `/api/medicoes/${m.resumo.id}/contestacao`,
      pedido(m, { texto }),
    );
  }

  /** Contestada pelo cliente → Em conferência, sem mudar a versão (026c, RN-3). */
  retomarConferencia(m: Medicao): Observable<Medicao> {
    return this.http.post<Medicao>(`/api/medicoes/${m.resumo.id}/retomar-conferencia`, pedido(m));
  }

  /** Aprovada pelo cliente → Faturada, lançando a conta a receber (026c, RN-4 a RN-6). */
  registrarNotaFiscal(m: Medicao, numero: string, vencimento: string): Observable<Medicao> {
    return this.http.post<Medicao>(
      `/api/medicoes/${m.resumo.id}/nota-fiscal`,
      pedido(m, { numero, vencimento }),
    );
  }
}

/** Mensagens das ações (026b). */
export const FALHA_NA_ACAO = 'Não foi possível concluir. Tente de novo.';
export const MEDICAO_MUDOU =
  'A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.';
export const CONFIRA_A_PREVIA = 'Confira a prévia da versão atual antes de enviar.';

/** O botão "Abonar" (026b, RN-4): em conferência, na glosa marcada, maior que zero e ainda não abonada. */
export function podeAbonar(m: Medicao, f: FalhaDaMedicao): boolean {
  return m.resumo.status === 'em_conferencia' && f.abonavel && f.glosa > 0 && !f.abonada;
}

/** Atrasos cobrados (026b, RN-7): os abonados saem da conta; sem abono, null. */
export function atrasosCobrados(m: Medicao): number | null {
  const abonados = m.falhas.filter((f) => f.tipo === 'atraso' && f.abonada).length;
  return abonados > 0 ? m.resumo.atrasos - abonados : null;
}

/** "30/09/2026 — V-20260930-043 — linha 104, turno C, ida — atraso de 26 min." (026b, RN-5). */
export function textoDaViagemAbonada(f: FalhaDaMedicao): string {
  const partes = [dataBr(f.data), f.viagem ?? 'viagem'];
  if (f.linha) {
    partes.push(`linha ${f.linha}, turno ${f.turno}, ${f.sentido}`);
  }
  partes.push(f.tipo === 'atraso' ? `atraso de ${f.atrasoMin} min.` : 'não realizada.');
  return partes.join(' — ');
}

/**
 * A mensagem pronta para o cliente (026b, RN-10), com o primeiro nome do contato, a competência, o
 * contrato, o total, as viagens, as extras, a pontualidade e quem envia.
 */
export function mensagemAoCliente(m: Medicao, empresa: string, usuario: string): string {
  const primeiroNome = m.contato?.nome?.trim().split(/\s+/)[0];
  const r = m.resumo;
  return (
    `${primeiroNome ? `Olá, ${primeiroNome}.` : 'Olá.'} Segue a medição de *${mesPorExtenso(r.competencia)}* ` +
    `do contrato ${r.contrato}: *${reais(r.valor)}* (${inteiro(r.realizadas)} de ${inteiro(r.previstas)} ` +
    `viagens, ${inteiro(r.extras)} ${r.extras === 1 ? 'extra' : 'extras'}, pontualidade ${percentual(r.pontualidade)}).\n` +
    `${empresa} — ${usuario}`
  );
}

/** "▶ Enviada em 06/10/2026 às 06:41 para Renata Duarte. Aguardando a resposta do cliente." */
export function textoDoEnvio(m: Medicao): string {
  const e = m.envio;
  if (!e) {
    return '▶ Enviada ao cliente. Aguardando a resposta do cliente.';
  }
  return `▶ Enviada em ${dataBr(e.data)} às ${e.hora}${e.para ? ` para ${e.para}` : ''}. Aguardando a resposta do cliente.`;
}

/**
 * "✓ Aprovação do cliente registrada por Patrícia Moura em 06/10/2026: "e-mail da Renata Duarte em
 * 06/10"" (026c, RN-2); sem o registro no Movia (a aprovada da massa), "✓ Aprovada pelo cliente." [HIPÓTESE].
 */
export function textoDaAprovacao(m: Medicao): string {
  const a = m.aprovacao;
  return a
    ? `✓ Aprovação do cliente registrada por ${a.quem} em ${dataBr(a.data)}: "${a.texto}"`
    : '✓ Aprovada pelo cliente.';
}

/** "Contestada pelo cliente em 06/10/2026: "..."" (026c, RN-3); sem o registro, só o status [HIPÓTESE]. */
export function textoDaContestacao(m: Medicao): string {
  const c = m.contestacao;
  return c
    ? `Contestada pelo cliente em ${dataBr(c.data)}: "${c.texto}"`
    : 'Contestada pelo cliente.';
}

/**
 * "✓ Faturada — NF 1.285 de R$ 233.170,00, vencimento 10/11/2026." e a conta a receber, que a tela mostra
 * em seguida como "Entrou em Contas a receber (CR-1285)." com o link para Contas (026c, RN-4).
 */
export function textoDoFaturamento(m: Medicao): { texto: string; conta: string | null } {
  const f = m.faturamento;
  const nf = f?.notaFiscal ?? m.resumo.notaFiscal;
  const vencimento = f?.vencimento ? `, vencimento ${dataBr(f.vencimento)}` : '';
  return {
    texto: `✓ Faturada${nf ? ` — ${nf}` : ''} de ${reais(m.resumo.valor)}${vencimento}.`,
    conta: f?.contaReceber ?? null,
  };
}

/** 1285 vira "1.285"; null vira "" (026c, RN-4). */
export function numeroDaNf(n: number | null): string {
  return n == null ? '' : n.toLocaleString('pt-BR');
}

/** Mensagens das recusas da nota fiscal (026c, RN-5) que a tela também confere antes de chamar. */
export const INFORME_O_NUMERO_DA_NF = 'Informe o número da NF.';
export const INFORME_O_VENCIMENTO = 'Informe o vencimento.';

/** Quem vê Medições (RN-6): só quem vê financeiro. */
export const VEEM_MEDICOES: readonly string[] = ['administrador', 'diretor', 'administrativo'];

export function podeVerMedicoes(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MEDICOES.includes(perfil);
}

export const STATUS: { valor: StatusDaMedicao; rotulo: string }[] = [
  { valor: 'rascunho', rotulo: 'Rascunho' },
  { valor: 'em_conferencia', rotulo: 'Em conferência' },
  { valor: 'enviada_ao_cliente', rotulo: 'Enviada ao cliente' },
  { valor: 'aprovada', rotulo: 'Aprovada pelo cliente' },
  { valor: 'faturada', rotulo: 'Faturada' },
  { valor: 'contestada', rotulo: 'Contestada pelo cliente' },
];

/** Cor, ícone e texto (status sempre com os três, RN-4). */
export interface Selo {
  classe: string;
  icone: string;
  texto: string;
}

export function seloDoStatus(m: Pick<ResumoDaMedicao, 'status' | 'notaFiscal'>): Selo {
  switch (m.status) {
    case 'rascunho':
      return { classe: 'rascunho', icone: '○', texto: 'Rascunho' };
    case 'em_conferencia':
      return { classe: 'em-conferencia', icone: '◐', texto: 'Em conferência' };
    case 'enviada_ao_cliente':
      return { classe: 'enviada', icone: '▶', texto: 'Enviada ao cliente' };
    case 'aprovada':
      return { classe: 'aprovada', icone: '✓', texto: 'Aprovada pelo cliente' };
    case 'faturada':
      return {
        classe: 'faturada',
        icone: '✓',
        texto: m.notaFiscal ? `Faturada · ${m.notaFiscal}` : 'Faturada',
      };
    default:
      return { classe: 'contestada', icone: '!', texto: 'Contestada pelo cliente' };
  }
}

/**
 * A legenda do ciclo da medição, abaixo da lista (como no design): os passos na ordem, com o ícone e as
 * cores do selo de cada status.
 */
export const CICLO: Selo[] = [
  { classe: 'rascunho', icone: '○', texto: 'Rascunho' },
  { classe: 'em-conferencia', icone: '◐', texto: 'Em conferência' },
  { classe: 'enviada', icone: '▶', texto: 'Enviada ao cliente' },
  { classe: 'aprovada', icone: '✓', texto: 'Aprovada' },
  { classe: 'faturada', icone: '✓', texto: 'Faturada (nº da NF)' },
];

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** "2026-09" vira "setembro/2026". */
export function mesPorExtenso(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return `${MESES[Number(mes) - 1]}/${ano}`;
}

/** "2026-09" vira "Setembro/2026". */
export function rotuloDaCompetencia(competencia: string): string {
  const texto = mesPorExtenso(competencia);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** 1384 vira "1.384". */
export function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

/** 99 vira "99,0%"; null vira "—". */
export function percentual(n: number | null): string {
  return n == null
    ? '—'
    : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Valor com sinal: -2600 vira "− R$ 2.600,00". */
export function valorDoItem(valor: number): string {
  return valor < 0 ? `− ${reais(-valor)}` : reais(valor);
}

/** "2026-09-08" vira "08/09/2026". */
export function dataBr(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "Não realizada" ou "Atraso de 39 min". */
export function textoDaFalha(f: Pick<FalhaDaMedicao, 'tipo' | 'atrasoMin'>): string {
  return f.tipo === 'nao_realizada' ? 'Não realizada' : `Atraso de ${f.atrasoMin} min`;
}

/** "101 · turno C · volta". */
export function linhaTurnoSentido(f: Pick<FalhaDaMedicao, 'linha' | 'turno' | 'sentido'>): string {
  if (!f.linha) {
    return '—';
  }
  return `${f.linha} · turno ${f.turno} · ${f.sentido}`;
}

/** Glosa zero: "sem glosa no contrato" [HIPÓTESE]. */
export function textoDaGlosa(glosa: number): string {
  return glosa > 0 ? reais(glosa) : 'sem glosa no contrato';
}

/**
 * "Fixo mensal por veículo · tolerância 10 min · glosa R$ 650,00 por viagem não realizada e R$ 150,00
 * por atraso · 30 dias de operação · 27.861 km em linha".
 */
export function resumoDoContrato(m: Medicao): string {
  const partes: string[] = [];
  const r = m.regras;
  if (r) {
    if (r.modelo) {
      partes.push(ROTULO_DO_MODELO[r.modelo]);
    }
    partes.push(`tolerância ${r.toleranciaMin} min`);
    const glosas = [
      r.glosaNaoRealizada ? `${reais(r.glosaNaoRealizada)} por viagem não realizada` : null,
      r.glosaAtraso ? `${reais(r.glosaAtraso)} por atraso` : null,
    ].filter((g): g is string => !!g);
    partes.push(glosas.length > 0 ? `glosa ${glosas.join(' e ')}` : 'sem glosa no contrato');
  }
  partes.push(`${inteiro(m.diasDeOperacao)} dias de operação`);
  partes.push(`${inteiro(m.kmEmLinha)} km em linha`);
  return partes.join(' · ');
}

/** "> 10 min": os atrasos da linha contam acima da tolerância do contrato. */
export function textoDaTolerancia(toleranciaMin: number | null): string {
  return toleranciaMin == null ? '' : `> ${toleranciaMin} min`;
}

/**
 * O resumo acima da tabela, como no design: "Total medido: R$ 410.535,00 · 1 de 5 faturada". Com filtro,
 * a conta é das medições filtradas e diz de quantas: "1 medição de 5 · Total medido: ...".
 */
export function resumoDaLista(
  filtradas: ResumoDaMedicao[],
  todas: number,
  comFiltro: boolean,
): { prefixo: string; total: string; faturadas: string } {
  const n = filtradas.length;
  const faturadas = filtradas.filter((m) => m.status === 'faturada').length;
  return {
    prefixo: comFiltro ? `${n} ${n === 1 ? 'medição' : 'medições'} de ${todas} · ` : '',
    total: reais(totais(filtradas).valor),
    faturadas: `${faturadas} de ${n} ${faturadas === 1 ? 'faturada' : 'faturadas'}`,
  };
}

export interface Totais {
  previstas: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  atrasos: number;
  pontualidade: number | null;
  valor: number;
}

/**
 * A linha de total das medições na tela. A pontualidade do total segue a RN-3 sobre as somas
 * (realizadas - atrasos) / realizadas, com uma casa, como o backend faz no cartão do Início.
 */
export function totais(lista: ResumoDaMedicao[]): Totais {
  const soma = (de: (m: ResumoDaMedicao) => number) => lista.reduce((t, m) => t + de(m), 0);
  const realizadas = soma((m) => m.realizadas);
  const atrasos = soma((m) => m.atrasos);
  return {
    previstas: soma((m) => m.previstas),
    realizadas,
    naoRealizadas: soma((m) => m.naoRealizadas),
    extras: soma((m) => m.extras),
    atrasos,
    pontualidade:
      realizadas > 0 ? Math.round(((realizadas - atrasos) * 1000) / realizadas) / 10 : null,
    // Em centavos, para a soma não acumular erro de ponto flutuante.
    valor: Math.round(soma((m) => Math.round(m.valor * 100))) / 100,
  };
}
