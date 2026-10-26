import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Um CPF fora do cadastro na importação: só mascarado (047a, RN-2 e RN-9). */
export interface NaoReconhecido {
  cpf: string;
  batidas: number;
}

/** O resultado da prévia ou da importação de um AFD. */
export interface ResultadoDaImportacao {
  arquivo: string;
  lidas: number;
  novas: number;
  repetidas: number;
  naoReconhecidas: number;
  naoReconhecidos: NaoReconhecido[];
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
}

export interface MesDoPonto {
  /** "2026-09". */
  mes: string;
  temBatidas: boolean;
  ultimaImportacao: UltimaImportacao | null;
  regras: RegrasNaTela;
  motoristas: TotaisDoMotorista[];
}

/** `minuto`: desde a meia-noite do dia (passa de 1440 depois da meia-noite). */
export interface BatidaNaTela {
  hora: string;
  minuto: number;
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
}

export interface Espelho {
  mes: string;
  regras: RegrasNaTela;
  totais: TotaisDoMotorista;
  dias: DiaDoEspelho[];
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

  previa(arquivo: File): Observable<ResultadoDaImportacao> {
    return this.http.post<ResultadoDaImportacao>('/api/ponto/importacoes/previa', formulario(arquivo));
  }

  importar(arquivo: File): Observable<ResultadoDaImportacao> {
    return this.http.post<ResultadoDaImportacao>('/api/ponto/importacoes', formulario(arquivo));
  }
}

function formulario(arquivo: File): FormData {
  const dados = new FormData();
  dados.append('arquivo', arquivo, arquivo.name);
  return dados;
}

const VEEM = ['administrador', 'diretor', 'administrativo'];
const IMPORTAM = ['administrador', 'administrativo'];

/** Quem vê o Ponto (RN-8): o tráfego não. */
export function podeVerPonto(perfil: string | undefined): boolean {
  return !!perfil && VEEM.includes(perfil);
}

/** Quem importa (RN-8): o diretor só vê. */
export function podeImportarPonto(perfil: string | undefined): boolean {
  return !!perfil && IMPORTAM.includes(perfil);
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
