import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Os dados da empresa da sessão (035): só para leitura aqui; quem muda é o admin do sistema (046). */
export interface DadosDaEmpresa {
  codigo: string;
  nome: string;
  /** Só os dígitos, com DDD; null sem telefone. */
  telefone: string | null;
  /** Id do logo atual (entra no endereço da imagem); null sem logo. */
  logo: string | null;
  versao: number;
}

export interface PrazosDosDocumentos {
  criticoDias: number;
  atencaoDias: number;
  versao: number;
}

export interface LimitesDaPreventiva {
  km: number;
  dias: number;
  versao: number;
}

/**
 * Regras de jornada dos motoristas (047a, RN-5): minutos, percentuais e a hora noturna em segundos; e os limites
 * das infrações (047c), em minutos.
 */
export interface JornadaDosMotoristas {
  jornadaDiaria: number;
  jornadaSemanal: number;
  extraUtil: number;
  extraDomingo: number;
  noturnoInicio: number;
  noturnoFim: number;
  horaNoturna: number;
  adicionalNoturno: number;
  /** Mais que isto dirigindo sem a pausa é "Direção contínua" (047c, RN-2). */
  direcaoContinua: number;
  /** A pausa entre viagens que zera a conta da direção. */
  pausaDaDirecao: number;
  /** O intervalo que a jornada longa precisa ter (RN-3). */
  intervaloMinimo: number;
  /** Acima disto trabalhado no dia, a jornada precisa do intervalo mínimo. */
  jornadaComIntervalo: number;
  /** Mais que isto de extra no dia é infração (RN-4). */
  extraMaxima: number;
  versao: number;
}

export interface Configuracoes {
  empresa: DadosDaEmpresa;
  prazos: PrazosDosDocumentos;
  preventiva: LimitesDaPreventiva;
  jornada: JornadaDosMotoristas;
}

export interface EntradaDoHistorico {
  /** Instante ISO. */
  quando: string;
  /** Nome de quem mudou, ou "Equipe Movia" (ADR-021). */
  autor: string;
  linhas: string[];
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  temMais: boolean;
}

/** O que fazer com o logo ao salvar o cliente (046; antes, nas Configurações da 035). */
export type AcaoDoLogo = 'manter' | 'trocar' | 'remover';

export const MENSAGENS = {
  nomeVazio: 'Informe o nome da empresa.',
  nomeCurto: 'Use pelo menos 2 caracteres.',
  nomeLongo: 'Use até 120 caracteres.',
  telefone: 'Informe o telefone com DDD.',
  logo: 'Envie uma imagem PNG ou JPG de até 1 MB.',
  prazoFora: 'Use um número de 0 a 365 dias.',
  prazoIncoerente: 'O prazo crítico precisa ser menor que o de atenção.',
  kmFora: 'Use de 100 a 20.000 km.',
  diasFora: 'Use de 1 a 90 dias.',
  jornadaDiariaFora: 'Use de 01:00 a 12:00.',
  jornadaSemanalFora: 'Use de 01:00 a 72:00.',
  percentualFora: 'Use de 0 a 200%.',
  horarioFora: 'Use um horário de 00:00 a 23:59.',
  noturnoIgual: 'O início e o fim do noturno precisam ser diferentes.',
  horaNoturnaFora: 'Use de 30:00 a 60:00.',
  duracaoFora: 'Use de 01:00 a 12:00.',
  pausaFora: 'Use de 00:05 a 04:00.',
  extraMaximaFora: 'Use de 00:00 a 12:00.',
} as const;

/** Tamanho máximo do logo (035, RN-6). */
export const LIMITE_DO_LOGO = 1024 * 1024;

/** Configurações da empresa da sessão (035): só o administrador lê e grava; o logo sai para toda a gestão. */
@Injectable({ providedIn: 'root' })
export class ConfiguracoesService {
  private readonly http = inject(HttpClient);

  ler(): Observable<Configuracoes> {
    return this.http.get<Configuracoes>('/api/configuracoes');
  }

  salvarPrazos(criticoDias: number | null, atencaoDias: number | null, versao: number): Observable<Configuracoes> {
    return this.http.put<Configuracoes>('/api/configuracoes/prazos', { criticoDias, atencaoDias, versao });
  }

  salvarPreventiva(km: number | null, dias: number | null, versao: number): Observable<Configuracoes> {
    return this.http.put<Configuracoes>('/api/configuracoes/preventiva', { km, dias, versao });
  }

  salvarJornada(jornada: Omit<JornadaDosMotoristas, 'versao'>, versao: number): Observable<Configuracoes> {
    return this.http.put<Configuracoes>('/api/configuracoes/jornada', { ...jornada, versao });
  }

  historico(pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>('/api/configuracoes/historico', { params: { pagina } });
  }
}

/** Endereço do logo atual para o `<img>`: o id do logo no endereço troca a imagem quando ela muda. */
export function enderecoDoLogo(logo: string): string {
  return `/api/configuracoes/logo?v=${encodeURIComponent(logo)}`;
}

/** "12" vira 12; vazio ou não inteiro, null. */
export function inteiro(texto: string): number | null {
  const t = texto.trim().replace(/\./g, '');
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** 1000 vira "1.000". */
export function milhar(n: number | null): string {
  return n === null ? '' : n.toLocaleString('pt-BR');
}

/** Erros dos dados da empresa, as mesmas mensagens do servidor (RN-3 e RN-4). */
export function errosDaEmpresa(nome: string, telefone: string): { nome?: string; telefone?: string } {
  const erros: { nome?: string; telefone?: string } = {};
  const n = nome.trim();
  if (!n) {
    erros.nome = MENSAGENS.nomeVazio;
  } else if (n.length > 120) {
    erros.nome = MENSAGENS.nomeLongo;
  } else if (n.length < 2) {
    erros.nome = MENSAGENS.nomeCurto;
  }
  const d = telefone.replace(/\D/g, '');
  if (d && !/^[1-9]\d{9,10}$/.test(d)) {
    erros.telefone = MENSAGENS.telefone;
  }
  return erros;
}

/** Erros dos prazos (RN-7): 0 ≤ crítico < atenção ≤ 365. */
export function errosDosPrazos(
  critico: number | null,
  atencao: number | null,
): { criticoDias?: string; atencaoDias?: string } {
  const erros: { criticoDias?: string; atencaoDias?: string } = {};
  if (critico === null || critico > 365) {
    erros.criticoDias = MENSAGENS.prazoFora;
  }
  if (atencao === null || atencao > 365) {
    erros.atencaoDias = MENSAGENS.prazoFora;
  }
  if (!erros.criticoDias && !erros.atencaoDias && critico! >= atencao!) {
    erros.criticoDias = MENSAGENS.prazoIncoerente;
  }
  return erros;
}

/** Erros dos limites da preventiva (RN-9). */
export function errosDaPreventiva(km: number | null, dias: number | null): { km?: string; dias?: string } {
  const erros: { km?: string; dias?: string } = {};
  if (km === null || km < 100 || km > 20000) {
    erros.km = MENSAGENS.kmFora;
  }
  if (dias === null || dias < 1 || dias > 90) {
    erros.dias = MENSAGENS.diasFora;
  }
  return erros;
}

/** O tipo pelo conteúdo, como no servidor: PNG ou JPG, até 1 MB; senão, null (RN-6). */
export async function tipoDoLogo(arquivo: File): Promise<'image/png' | 'image/jpeg' | null> {
  if (arquivo.size === 0 || arquivo.size > LIMITE_DO_LOGO) {
    return null;
  }
  const inicio = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer());
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((b, i) => inicio[i] === b)) {
    return 'image/png';
  }
  if (inicio[0] === 0xff && inicio[1] === 0xd8 && inicio[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

/** "2026-10-06T09:40:00Z" vira "06/10/2026, 06:40" (horário de Brasília). */
export function quandoBrasileiro(instante: string): string {
  const d = new Date(instante);
  const data = d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const hora = d.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${data}, ${hora}`;
}

/** "08:00" (ou "8:00") vira 480; na hora noturna, "52:30" vira 3150 (minutos e segundos). Inválido: null. */
export function duracao(texto: string): number | null {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(texto.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 480 vira "08:00"; 3150 (segundos) vira "52:30". */
export function emHoras(valor: number): string {
  return `${String(Math.floor(valor / 60)).padStart(2, '0')}:${String(valor % 60).padStart(2, '0')}`;
}

export type CampoDaJornada = Exclude<keyof JornadaDosMotoristas, 'versao'>;

/** Erros da jornada (047a, RN-5), as mesmas mensagens do servidor. */
export function errosDaJornada(
  j: Record<CampoDaJornada, number | null>,
): Partial<Record<CampoDaJornada, string>> {
  const erros: Partial<Record<CampoDaJornada, string>> = {};
  const fora = (v: number | null, min: number, max: number) => v === null || v < min || v > max;
  if (fora(j.jornadaDiaria, 60, 720)) {
    erros.jornadaDiaria = MENSAGENS.jornadaDiariaFora;
  }
  if (fora(j.jornadaSemanal, 60, 4320)) {
    erros.jornadaSemanal = MENSAGENS.jornadaSemanalFora;
  }
  if (fora(j.extraUtil, 0, 200)) {
    erros.extraUtil = MENSAGENS.percentualFora;
  }
  if (fora(j.extraDomingo, 0, 200)) {
    erros.extraDomingo = MENSAGENS.percentualFora;
  }
  if (fora(j.noturnoInicio, 0, 1439)) {
    erros.noturnoInicio = MENSAGENS.horarioFora;
  }
  if (fora(j.noturnoFim, 0, 1439)) {
    erros.noturnoFim = MENSAGENS.horarioFora;
  }
  if (!erros.noturnoInicio && !erros.noturnoFim && j.noturnoInicio === j.noturnoFim) {
    erros.noturnoFim = MENSAGENS.noturnoIgual;
  }
  if (fora(j.horaNoturna, 1800, 3600)) {
    erros.horaNoturna = MENSAGENS.horaNoturnaFora;
  }
  if (fora(j.adicionalNoturno, 0, 200)) {
    erros.adicionalNoturno = MENSAGENS.percentualFora;
  }
  // 047c: os limites das infrações.
  if (fora(j.direcaoContinua, 60, 720)) {
    erros.direcaoContinua = MENSAGENS.duracaoFora;
  }
  if (fora(j.pausaDaDirecao, 5, 240)) {
    erros.pausaDaDirecao = MENSAGENS.pausaFora;
  }
  if (fora(j.intervaloMinimo, 5, 240)) {
    erros.intervaloMinimo = MENSAGENS.pausaFora;
  }
  if (fora(j.jornadaComIntervalo, 60, 720)) {
    erros.jornadaComIntervalo = MENSAGENS.duracaoFora;
  }
  if (fora(j.extraMaxima, 0, 720)) {
    erros.extraMaxima = MENSAGENS.extraMaximaFora;
  }
  return erros;
}

/** As seções da tela (056 RN-3), cada uma com endereço próprio (`?secao=`); a dos formulários e o Histórico. */
export const SECOES_DA_TELA = ['prazos', 'preventiva', 'jornada', 'historico'] as const;
export type SecaoDaTela = (typeof SECOES_DA_TELA)[number];

/** O que a lista mostra e o que a seção explica (056 RN-3 e RN-4). */
export interface DescricaoDaSecao {
  id: SecaoDaTela;
  titulo: string;
  /** A frase da lista: o que a seção afeta. */
  frase: string;
  /** A explicação no alto da seção: o que muda no sistema. */
  explicacao: string;
}

export const DESCRICOES: readonly DescricaoDaSecao[] = [
  {
    id: 'prazos',
    titulo: 'Prazos dos documentos',
    frase: 'Quando um documento fica Crítico ou em Atenção.',
    explicacao:
      'Define quando um documento aparece como Crítico ou Atenção em Alertas, no Início e nas fichas. Vencido é sempre depois da validade.',
  },
  {
    id: 'preventiva',
    titulo: 'Manutenção preventiva',
    frase: 'Quando a preventiva aparece como Próxima.',
    explicacao:
      'Define quando um item do plano preventivo aparece como Próximo na ficha do ônibus, na Manutenção e em Alertas.',
  },
  {
    id: 'jornada',
    titulo: 'Jornada dos motoristas',
    frase: 'Horas extras, noturno e limites do Ponto.',
    explicacao:
      'Usadas no Ponto para as horas extras, as noturnas e as infrações. Valem na próxima vez que o espelho for aberto.',
  },
  {
    id: 'historico',
    titulo: 'Histórico de alterações',
    frase: 'Quem mudou o quê, e quando.',
    explicacao: 'Toda alteração salva nas configurações, da mais recente para a mais antiga.',
  },
];

/** Um campo da Jornada (047a, 047c), com o rótulo, a unidade e a ajuda curta (056 RN-4). */
export interface CampoDoGrupo {
  nome: CampoDaJornada;
  rotulo: string;
  unidade: string | null;
  placeholder: string;
  ajuda: string;
  numerico?: boolean;
}

/** Os campos da Jornada em grupos com subtítulo (056 RN-4), na ordem de antes. Nenhum campo muda. */
export const GRUPOS_DA_JORNADA: readonly { titulo: string; descricao: string; campos: readonly CampoDoGrupo[] }[] = [
  {
    titulo: 'Limites da jornada',
    descricao: 'Acima disso, o tempo trabalhado vira hora extra.',
    campos: [
      { nome: 'jornadaDiaria', rotulo: 'Jornada diária', unidade: 'h', placeholder: '08:00', ajuda: 'Por dia, em horas e minutos.' },
      { nome: 'jornadaSemanal', rotulo: 'Jornada semanal', unidade: 'h', placeholder: '44:00', ajuda: 'Por semana.' },
    ],
  },
  {
    titulo: 'Horas extras',
    descricao: 'O adicional sobre a hora normal.',
    campos: [
      { nome: 'extraUtil', rotulo: 'Extra no dia útil e no sábado', unidade: '%', placeholder: '50', ajuda: 'De 0 a 200%.', numerico: true },
      { nome: 'extraDomingo', rotulo: 'Extra no domingo', unidade: '%', placeholder: '100', ajuda: 'De 0 a 200%.', numerico: true },
    ],
  },
  {
    titulo: 'Horário noturno',
    descricao: 'O período noturno, a hora reduzida e o adicional.',
    campos: [
      { nome: 'noturnoInicio', rotulo: 'Noturno começa às', unidade: null, placeholder: '22:00', ajuda: 'Horário, de 00:00 a 23:59.' },
      { nome: 'noturnoFim', rotulo: 'Noturno termina às', unidade: null, placeholder: '05:00', ajuda: 'Horário, de 00:00 a 23:59.' },
      { nome: 'horaNoturna', rotulo: 'Hora noturna reduzida', unidade: 'min', placeholder: '52:30', ajuda: 'Quanto vale uma hora noturna.' },
      { nome: 'adicionalNoturno', rotulo: 'Adicional noturno', unidade: '%', placeholder: '20', ajuda: 'De 0 a 200%.', numerico: true },
    ],
  },
  {
    titulo: 'Limites que viram infração',
    descricao: 'Limites que viram infração no Ponto. O descanso entre jornadas é o mínimo da Fadiga.',
    campos: [
      { nome: 'direcaoContinua', rotulo: 'Direção contínua (máximo)', unidade: 'h', placeholder: '04:00', ajuda: 'Dirigindo sem a pausa.' },
      { nome: 'pausaDaDirecao', rotulo: 'Pausa que zera a direção', unidade: 'h', placeholder: '00:30', ajuda: 'Entre viagens.' },
      { nome: 'intervaloMinimo', rotulo: 'Intervalo mínimo', unidade: 'h', placeholder: '01:00', ajuda: 'Na jornada longa.' },
      { nome: 'jornadaComIntervalo', rotulo: 'Intervalo obrigatório acima de', unidade: 'h', placeholder: '06:00', ajuda: 'Trabalhado no dia.' },
      { nome: 'extraMaxima', rotulo: 'Extra máxima no dia', unidade: 'h', placeholder: '02:00', ajuda: 'Mais que isso é infração.' },
    ],
  },
];

/**
 * A seção de uma entrada do histórico (056 RN-7), pela primeira linha: cada gravação é de uma seção só. Os dados da
 * empresa vêm do cadastro do cliente (046).
 */
export function secaoDaEntrada(linhas: readonly string[]): string {
  const linha = linhas[0] ?? '';
  if (/^(Crítico|Atenção) a partir de/.test(linha)) {
    return 'Prazos dos documentos';
  }
  if (linha.startsWith('Preventiva próxima')) {
    return 'Manutenção preventiva';
  }
  if (/^(Nome|Telefone|Sigla|Logo):/.test(linha)) {
    return 'Dados da empresa';
  }
  return 'Jornada dos motoristas';
}
