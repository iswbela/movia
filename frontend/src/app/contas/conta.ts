import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { dataBr } from '../contratos/contrato';

/** Calculada na leitura, não gravada (RN-2). */
export type Situacao = 'em_atraso' | 'a_vencer' | 'quitada';

export interface Conta {
  id: string;
  /** "CR-1279", "CP-0901". */
  numero: string;
  /** "2026-10-10". */
  vencimento: string;
  /** Só na conta a receber. */
  cliente: string | null;
  /** "NF 1.279 — medição ago/2026"; na conta a pagar, o fornecedor. */
  descricao: string;
  /** Só na conta a pagar ("Frota"). */
  categoria: string | null;
  valor: number;
  /** Data do recebimento ou do pagamento. */
  quitadaEm: string | null;
  situacao: Situacao;
}

export interface Saldo {
  data: string;
  valor: number;
  observacao: string | null;
}

export interface Resumo {
  /** A vencer em até 30 dias, sem o em atraso. */
  aReceber: number;
  emAtraso: number;
  aPagar: number;
  /** Nulo se a empresa não informou saldo. */
  saldo: Saldo | null;
  /** Saldo + a receber - a pagar (RN-3); nulo sem saldo. */
  saldoPrevisto: number | null;
}

/** GET /api/contas: as contas da janela de 30 dias das duas abas. */
export interface PainelDeContas {
  /** O dia das contas: "2026-10-06". */
  hoje: string;
  resumo: Resumo;
  receber: Conta[];
  pagar: Conta[];
}

@Injectable({ providedIn: 'root' })
export class ContasService {
  private readonly http = inject(HttpClient);

  consultar(): Observable<PainelDeContas> {
    return this.http.get<PainelDeContas>('/api/contas');
  }
}

/** Quem vê Contas (RN-5): só quem vê financeiro. */
export const VEEM_CONTAS: readonly string[] = ['administrador', 'diretor', 'administrativo'];

export function podeVerContas(perfil: string | undefined): boolean {
  return !!perfil && VEEM_CONTAS.includes(perfil);
}

export type Aba = 'receber' | 'pagar';

export const SITUACOES: { valor: Situacao; rotulo: string }[] = [
  { valor: 'em_atraso', rotulo: 'Em atraso' },
  { valor: 'a_vencer', rotulo: 'A vencer' },
  { valor: 'quitada', rotulo: 'Quitada' },
];

/** Dias de {@code de} até {@code ate}, as duas no formato "2026-10-06". */
export function diasEntre(de: string, ate: string): number {
  const utc = (iso: string) => {
    const [a, m, d] = iso.split('-').map(Number);
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((utc(ate) - utc(de)) / 86_400_000);
}

/**
 * O texto da coluna Situação: "vencida há 6 dias", "vence hoje", "vence amanhã", "vence em 4 dias",
 * "recebida em 10/09/2026" ou "paga em 23/09/2026".
 */
export function textoDaSituacao(c: Conta, hoje: string, aba: Aba): string {
  if (c.quitadaEm) {
    return `${aba === 'receber' ? 'recebida' : 'paga'} em ${dataBr(c.quitadaEm)}`;
  }
  const dias = diasEntre(hoje, c.vencimento);
  if (dias < 0) {
    return dias === -1 ? 'vencida há 1 dia' : `vencida há ${-dias} dias`;
  }
  if (dias === 0) {
    return 'vence hoje';
  }
  return dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`;
}

/** Soma em centavos, para não acumular erro de ponto flutuante. */
export function somar(contas: readonly Conta[]): number {
  return Math.round(contas.reduce((t, c) => t + Math.round(c.valor * 100), 0)) / 100;
}

/** Um dia do gráfico do saldo previsto. */
export interface DiaDoSaldo {
  /** "2026-10-08". */
  data: string;
  saldo: number;
}

/** "2026-10-06" mais 2 dias vira "2026-10-08". */
export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/**
 * O saldo previsto dia a dia (PROMPT-DESIGN B2), de hoje até o fim da janela de 30 dias: parte do saldo
 * informado e, a cada dia, soma o que vence a receber e tira o que vence a pagar. Como o saldo previsto do
 * resumo (RN-3), conta só o "a vencer": o em atraso fica de fora. O último dia bate com o saldo previsto.
 * Nulo sem saldo informado.
 */
export function saldoDiaADia(painel: PainelDeContas, dias = 30): DiaDoSaldo[] | null {
  const saldo = painel.resumo.saldo;
  if (!saldo) {
    return null;
  }
  const centavos = new Map<string, number>();
  const somar = (contas: Conta[], sinal: number) => {
    for (const c of contas) {
      if (c.situacao === 'a_vencer') {
        centavos.set(
          c.vencimento,
          (centavos.get(c.vencimento) ?? 0) + sinal * Math.round(c.valor * 100),
        );
      }
    }
  };
  somar(painel.receber, 1);
  somar(painel.pagar, -1);
  let atual = Math.round(saldo.valor * 100);
  return Array.from({ length: dias + 1 }, (_, i) => {
    const data = somarDias(painel.hoje, i);
    atual += centavos.get(data) ?? 0;
    return { data, saldo: atual / 100 };
  });
}
