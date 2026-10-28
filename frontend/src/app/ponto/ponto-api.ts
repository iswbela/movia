import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Permissoes, tem } from '../nucleo/permissoes';

/** Um CPF fora do cadastro na importação: só mascarado (047a, RN-2 e RN-9). */
export interface NaoReconhecido {
  cpf: string;
  batidas: number;
  /** O CPF é de um operador com outro cargo, e não de um motorista (051b, RN-5). */
  outroCargo?: boolean;
}

/** O resultado da prévia ou da importação de um AFD. */
export interface ResultadoDaImportacao {
  arquivo: string;
  lidas: number;
  novas: number;
  repetidas: number;
  naoReconhecidas: number;
  naoReconhecidos: NaoReconhecido[];
  /** Batidas novas de um mês fechado, recusadas (047d, RN-2). */
  emMesFechado?: number;
}

/** A situação do mês (047d): aberto para ajustes ou fechado, com quem e quando fechou. */
export interface SituacaoDoMes {
  fechado: boolean;
  /** ISO, em UTC; nulo no mês aberto. */
  fechadoEm: string | null;
  fechadoPor: string | null;
}

export interface UltimaImportacao {
  /** ISO, em UTC. */
  quando: string;
  autor: string;
  arquivo: string;
  lidas: number;
  novas: number;
  repetidas: number;
  naoReconhecidos: NaoReconhecido[];
}

/** As regras de jornada na tela (047a, RN-5). */
export interface RegrasNaTela {
  jornadaDiaria: number;
  extraUtil: number;
  extraDomingo: number;
  /** "22:00". */
  noturnoInicio: string;
  noturnoFim: string;
  /** "52:30". */
  horaNoturna: string;
}

/** Uma linha da lista do mês, ou os totais do espelho. Minutos. */
export interface TotaisDoMotorista {
  id: string;
  nome: string;
  /** "***.***.*41-07". */
  cpf: string;
  dias: number;
  trabalhado: number;
  extraUtil: number;
  extraDomingo: number;
  noturno: number;
  incompletos: number;
  foraDoPonto: number;
  /** Quantas infrações da jornada no mês (047c), somando as de cada dia. */
  infracoes: number;
}

/** Uma infração da jornada num dia (047c): o selo e a frase com os números (RN-7). */
export interface InfracaoNaTela {
  tipo: 'descanso' | 'direcao' | 'intervalo' | 'extra';
  /** "Descanso curto", "Direção contínua", "Intervalo curto", "Extra acima de 2 h". */
  selo: string;
  /** "Dirigiu 4:35 sem pausa de 30 min (das 05:10 às 09:45). Limite: 4:00." */
  frase: string;
}

export interface MesDoPonto {
  /** "2026-09". */
  mes: string;
  temBatidas: boolean;
  ultimaImportacao: UltimaImportacao | null;
  regras: RegrasNaTela;
  motoristas: TotaisDoMotorista[];
  /** Aberto ou fechado (047d). */
  situacao?: SituacaoDoMes;
}

/** `minuto`: desde a meia-noite do dia (passa de 1440 depois da meia-noite). */
export interface BatidaNaTela {
  hora: string;
  minuto: number;
  /** Veio de um ajuste (047b), não do relógio. */
  ajuste: boolean;
}

export interface ParNaTela {
  entrada: number;
  saida: number;
}

export interface ViagemNaTela {
  id: string;
  numero: string;
  linha: string | null;
  saida: string;
  chegada: string;
  inicio: number;
  fim: number;
  fora: boolean;
  /**
   * Por que está fora do ponto, com as horas (047c): "A viagem das 06:05 às 08:55 termina depois da saída batida às
   * 08:10." Nulo quando não está.
   */
  motivo?: string | null;
}

export interface DiaDoEspelho {
  /** "2026-09-01". */
  data: string;
  batidas: BatidaNaTela[];
  pares: ParNaTela[];
  incompleto: boolean;
  /** Nulo no dia incompleto e no dia sem batida. */
  trabalhado: number | null;
  extraUtil: number;
  extraDomingo: number;
  noturno: number;
  viagens: ViagemNaTela[];
  foraDoPonto: boolean;
  /** As horas das batidas corrigidas, desconsideradas ou desfeitas neste dia (047b). */
  riscadas: string[];
  /** As infrações da jornada do dia (047c), na ordem das regras. */
  infracoes: InfracaoNaTela[];
}

/** Uma batida na gaveta do dia (047b, RN-3), válida ou riscada. */
export interface LancamentoNaTela {
  /** "B:id" (relógio) ou "A:id" (ajuste): o alvo de Corrigir e Desconsiderar. */
  chave: string;
  hora: string;
  minuto: number;
  origem: 'relogio' | 'ajuste';
  nsr: number | null;
  autor: string | null;
  motivo: string | null;
  feitoEm: string | null;
  situacao: 'valida' | 'corrigida' | 'desconsiderada' | 'desfeita';
  corrigidaPara: string | null;
  riscadaPor: string | null;
  motivoDoRisco: string | null;
  /** O ajuste que "Desfazer" anula a partir desta linha. */
  desfazer: string | null;
}

export interface EntradaDoHistorico {
  quando: string;
  autor: string;
  texto: string;
}

/** A gaveta do dia (047b). */
export interface DiaDetalhado {
  motorista: string;
  nome: string;
  dia: DiaDoEspelho;
  lancamentos: LancamentoNaTela[];
  historico: EntradaDoHistorico[];
  /** Falso em mês fechado (047d). */
  podeAjustar: boolean;
}

/** Uma opção do campo Motorista do painel "Lançar ponto" (052): o CPF só mascarado. */
export interface MotoristaParaLancar {
  id: string;
  nome: string;
  cpf: string;
}

/** O painel "Lançar ponto" (052, RN-2): as batidas de um motorista num dia, de uma vez. */
export interface PedidoDeLancamento {
  motoristaId: string;
  /** "2026-09-05". */
  dia: string;
  batidas: { hora: string; diaSeguinte: boolean }[];
  motivo: string;
  texto: string | null;
}

/** O que foi lançado, para o aviso "Ponto lançado: 4 batidas de Caio Barros em 05/09." (RN-5). */
export interface Lancado {
  motoristaId: string;
  nome: string;
  dia: string;
  batidas: number;
}

export type TipoDeAjuste = 'inclusao' | 'correcao' | 'desconsideracao' | 'desfazer';

export interface PedidoDeAjuste {
  tipo: TipoDeAjuste;
  dia?: string;
  hora?: string;
  diaSeguinte?: boolean;
  alvo?: string;
  ajuste?: string;
  motivo: string;
  texto?: string;
}

/** RN-2: a lista fixa de motivos; "Outro" pede o texto. */
export const MOTIVOS_DO_AJUSTE = [
  'Esqueceu de bater',
  'Relógio com defeito',
  'Papeleta',
  'Batida duplicada',
  'Outro',
] as const;

export const LIMITE_DO_MOTIVO = 200;

/** CA-4: "Salvar" só com motivo, texto em "Outro" e horário quando o ajuste pede. */
export function ajusteValido(
  tipo: TipoDeAjuste,
  motivo: string,
  texto: string,
  hora: string,
): boolean {
  if (!motivo) {
    return false;
  }
  if (motivo === 'Outro' && (!texto.trim() || texto.trim().length > LIMITE_DO_MOTIVO)) {
    return false;
  }
  if ((tipo === 'inclusao' || tipo === 'correcao') && !/^\d{2}:\d{2}$/.test(hora)) {
    return false;
  }
  return true;
}

export interface Espelho {
  mes: string;
  regras: RegrasNaTela;
  totais: TotaisDoMotorista;
  dias: DiaDoEspelho[];
  /** Aberto ou fechado (047d). */
  situacao?: SituacaoDoMes;
}

@Injectable({ providedIn: 'root' })
export class PontoService {
  private readonly http = inject(HttpClient);

  mes(mes: string): Observable<MesDoPonto> {
    return this.http.get<MesDoPonto>('/api/ponto', { params: { mes } });
  }

  espelho(motorista: string, mes: string): Observable<Espelho> {
    return this.http.get<Espelho>(`/api/ponto/motoristas/${encodeURIComponent(motorista)}`, {
      params: { mes },
    });
  }

  dia(motorista: string, data: string): Observable<DiaDetalhado> {
    return this.http.get<DiaDetalhado>(
      `/api/ponto/motoristas/${encodeURIComponent(motorista)}/dias/${encodeURIComponent(data)}`,
    );
  }

  /** O campo Motorista do painel "Lançar ponto" (052): por nome ou pelos números do CPF. */
  motoristasParaLancar(busca: string): Observable<MotoristaParaLancar[]> {
    return this.http.get<MotoristaParaLancar[]>('/api/ponto/lancamentos/motoristas', {
      params: { busca },
    });
  }

  /** Lança as batidas de um dia à mão (052): tudo ou nada. */
  lancar(pedido: PedidoDeLancamento): Observable<Lancado> {
    return this.http.post<Lancado>('/api/ponto/lancamentos', pedido);
  }

  ajustar(motorista: string, pedido: PedidoDeAjuste): Observable<DiaDetalhado> {
    return this.http.post<DiaDetalhado>(
      `/api/ponto/motoristas/${encodeURIComponent(motorista)}/ajustes`,
      pedido,
    );
  }

  previa(arquivo: File): Observable<ResultadoDaImportacao> {
    return this.http.post<ResultadoDaImportacao>('/api/ponto/importacoes/previa', formulario(arquivo));
  }

  importar(arquivo: File): Observable<ResultadoDaImportacao> {
    return this.http.post<ResultadoDaImportacao>('/api/ponto/importacoes', formulario(arquivo));
  }

  /** Fecha o mês (047d, RN-1): 422 com o número de dias incompletos. */
  fechar(mes: string): Observable<SituacaoDoMes> {
    return this.http.post<SituacaoDoMes>(
      `/api/ponto/meses/${encodeURIComponent(mes)}/fechamento`,
      null,
    );
  }

  /** Reabre o mês com motivo (047d, RN-3): só o administrador. */
  reabrir(mes: string, motivo: string): Observable<SituacaoDoMes> {
    return this.http.post<SituacaoDoMes>(`/api/ponto/meses/${encodeURIComponent(mes)}/reabertura`, {
      motivo,
    });
  }

  /** A planilha .xlsx do mês (047d, RN-4), com o nome do arquivo no cabeçalho da resposta. */
  planilha(mes: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`/api/ponto/meses/${encodeURIComponent(mes)}/planilha`, {
      observe: 'response',
      responseType: 'blob',
    });
  }
}

function formulario(arquivo: File): FormData {
  const dados = new FormData();
  dados.append('arquivo', arquivo, arquivo.name);
  return dados;
}

/** Quem vê o Ponto (RN-8): quem tem `acessar_ponto` (050a); o tráfego não. */
export function podeVerPonto(permissoes: Permissoes): boolean {
  return tem(permissoes, 'acessar_ponto');
}

/** Quem importa e ajusta batidas (RN-8 da 047a, RN-4 da 047b): quem tem `ajustar_ponto` (050a). */
export function podeImportarPonto(permissoes: Permissoes): boolean {
  return tem(permissoes, 'ajustar_ponto');
}

/** Quem fecha o mês (047d, RN-1 e RN-5): quem tem `fechar_mes_do_ponto` (050a); o diretor só exporta. */
export function podeFecharPonto(permissoes: Permissoes): boolean {
  return tem(permissoes, 'fechar_mes_do_ponto');
}

/** Quem reabre o mês (047d, RN-3): quem tem `reabrir_mes_do_ponto` (050a; só o Administrador no padrão). */
export function podeReabrirPonto(permissoes: Permissoes): boolean {
  return tem(permissoes, 'reabrir_mes_do_ponto');
}

/** "Fechado em 05/10 por Patrícia Moura" (047d, RN-2). */
export function seloDoFechamento(situacao: SituacaoDoMes): string {
  const quando = situacao.fechadoEm
    ? ` em ${new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
      }).format(new Date(situacao.fechadoEm))}`
    : '';
  return `Fechado${quando}${situacao.fechadoPor ? ` por ${situacao.fechadoPor}` : ''}`;
}

/** "ponto-2026-09.xlsx", ou "ponto-2026-09-PREVIA.xlsx" no mês aberto (047d, CA-5). */
export function nomeDaPlanilha(mes: string, fechado: boolean): string {
  return `ponto-${mes}${fechado ? '' : '-PREVIA'}.xlsx`;
}

/** O nome do arquivo de `attachment; filename="ponto-2026-09.xlsx"`, ou null. */
export function nomeDoAnexo(cabecalho: string | null): string | null {
  const achado = cabecalho?.match(/filename="?([^";]+)"?/i);
  return achado ? achado[1] : null;
}

/** "Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar." (047d, RN-1). */
export function incompletosNaFrase(n: number): string {
  return `Ainda há ${n} ${n === 1 ? 'dia incompleto' : 'dias incompletos'}. Complete ou desconsidere antes de fechar.`;
}

/** Salva o arquivo baixado com o nome dado, por um link temporário. */
export function salvarArquivo(conteudo: Blob, nome: string): void {
  if (typeof URL.createObjectURL !== 'function') {
    return;
  }
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 400 vira "6:40"; 0 vira "0:00". */
export function horas(minutos: number): string {
  const m = Math.max(0, Math.round(minutos));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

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

/** "2026-09" vira "setembro". */
export function nomeDoMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
}

/** "2026-09" vira "Setembro de 2026". */
export function tituloDoMes(mes: string): string {
  const nome = nomeDoMes(mes);
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${mes.slice(0, 4)}`;
}

/** "2026-09" e -1 viram "2026-08". */
export function outroMes(mes: string, passo: number): string {
  const ano = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7)) - 1 + passo;
  const d = new Date(Date.UTC(ano, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** O mês de hoje em São Paulo: "2026-10". */
export function mesDe(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(agora);
}

/** "2026-09" (ou "2026-9", ou lixo) vira um mês válido, ou null. */
export function mesValido(texto: string | null): string | null {
  return texto && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto) ? texto : null;
}

/** "2026-09-30" num dia do mês dado (047c: o link dos Alertas abre o espelho no dia), ou null. */
export function diaValido(texto: string | null, mes: string): string | null {
  return texto && /^\d{4}-\d{2}-\d{2}$/.test(texto) && texto.startsWith(`${mes}-`) ? texto : null;
}

/** "1 infração", "3 infrações". */
export function infracoes(n: number): string {
  return `${n} ${n === 1 ? 'infração' : 'infrações'}`;
}

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-09-06" vira "dom". */
export function diaDaSemana(data: string): string {
  return SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()];
}

export function domingo(data: string): boolean {
  return new Date(`${data}T12:00:00Z`).getUTCDay() === 0;
}

/** "2026-09-06" vira "06/09". */
export function diaEMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** "03/10 às 08:12", no horário de Brasília. */
export function quandoCurto(iso: string): string {
  const d = new Date(iso);
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d);
  return `${data} às ${hora}`;
}

/** 1284 vira "1.284". */
export function milhar(n: number): string {
  return n.toLocaleString('pt-BR');
}

/** "Paulo Barbosa" vira "PB". */
export function iniciaisDe(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** Um pedaço da régua de 24 h, em % (047a, CA-4). */
export interface PedacoDaRegua {
  tipo: 'trabalho' | 'intervalo' | 'trabalho-depois' | 'viagem' | 'viagem-fora' | 'batida-solta';
  esquerda: number;
  largura: number;
  titulo: string;
}

const pct = (minuto: number) => Math.max(0, Math.min(100, (minuto / 1440) * 100));

/**
 * A régua do dia: os pares (trabalhado), os intervalos entre eles e as viagens. O que passa da meia-noite volta
 * para o começo da régua, mais claro. No dia incompleto, as batidas aparecem como marcas soltas.
 */
export function regua(dia: DiaDoEspelho): PedacoDaRegua[] {
  const pedacos: PedacoDaRegua[] = [];
  const faixa = (
    tipo: PedacoDaRegua['tipo'],
    de: number,
    ate: number,
    titulo: string,
  ): void => {
    if (de < 1440) {
      const fim = Math.min(ate, 1440);
      pedacos.push({ tipo, esquerda: pct(de), largura: pct(fim) - pct(de), titulo });
    }
    if (ate > 1440) {
      const inicio = Math.max(de, 1440) - 1440;
      const depois = tipo === 'trabalho' ? 'trabalho-depois' : tipo;
      pedacos.push({
        tipo: depois,
        esquerda: pct(inicio),
        largura: pct(ate - 1440) - pct(inicio),
        titulo,
      });
    }
  };
  dia.pares.forEach((p, i) => {
    faixa('trabalho', p.entrada, p.saida, `Trabalhado ${horas(p.saida - p.entrada)}`);
    const seguinte = dia.pares[i + 1];
    if (seguinte) {
      faixa('intervalo', p.saida, seguinte.entrada, `Intervalo ${horas(seguinte.entrada - p.saida)}`);
    }
  });
  if (dia.incompleto) {
    for (const b of dia.batidas) {
      pedacos.push({
        tipo: 'batida-solta',
        esquerda: pct(b.minuto % 1440),
        largura: 0.8,
        titulo: `Batida ${b.hora}`,
      });
    }
  }
  for (const v of dia.viagens) {
    faixa(
      v.fora ? 'viagem-fora' : 'viagem',
      v.inicio,
      Math.max(v.fim, v.inicio + 1),
      `Viagem ${v.numero}${v.linha ? ` · ${v.linha}` : ''}, ${v.saida}–${v.chegada}${v.fora ? ' · fora do ponto' : ''}`,
    );
  }
  return pedacos;
}

/** A faixa noturna da régua em %: [[início, fim], ...] (22:00 às 05:00 vira duas faixas). */
export function faixasNoturnas(regras: RegrasNaTela): [number, number][] {
  const minuto = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const de = minuto(regras.noturnoInicio);
  const ate = minuto(regras.noturnoFim);
  return de > ate
    ? [
        [0, pct(ate)],
        [pct(de), 100],
      ]
    : [[pct(de), pct(ate)]];
}
