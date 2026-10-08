import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SituacaoDocumental, dataBr } from '../documentos/documento';

export type TipoDeVeiculo = 'onibus' | 'micro' | 'van';
export type MotivoDeDesativacao = 'vendido' | 'sucata' | 'devolvido';

/** Ônibus como a API devolve (GET /api/onibus e /api/onibus/{id}). */
export interface Onibus {
  id: string;
  prefixo: string;
  placa: string;
  tipo: TipoDeVeiculo;
  modelo: string;
  carroceria: string | null;
  ano: number;
  lugares: number;
  kmAtual: number | null;
  arCondicionado: boolean;
  acessibilidade: boolean;
  ativo: boolean;
  desativadoEm?: string | null;
  motivoDesativacao?: MotivoDeDesativacao | null;
  versao?: number;
  /** Calculada na leitura pelos documentos obrigatórios (demanda 011a, RN-9 e RN-10). */
  situacaoDocumental: SituacaoDocumental;
}

/** Dados do painel "Novo ônibus" / "Editar". */
export interface DadosDoOnibus {
  prefixo: string;
  placa: string;
  tipo: TipoDeVeiculo;
  modelo: string;
  carroceria: string | null;
  ano: number | null;
  lugares: number | null;
  kmAtual: number | null;
  arCondicionado: boolean;
  acessibilidade: boolean;
}

export interface AlteracaoDoHistorico {
  campo: string;
  antes: string | null;
  depois: string | null;
  sensivel: boolean;
}

export interface EntradaDoHistorico {
  ocorridoEm: string;
  autorNome: string;
  /** Feita por um admin do sistema (demanda 007, RN-12). Gravado, mas não exibido (P-2 da 007). */
  autorAdminDoSistema: boolean;
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  motivo: string | null;
  /** Entradas de documento (011a, RN-29): o nome do tipo em "documento". */
  detalhe?: Record<string, string> | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
}

export const ROTULO_DO_TIPO: Record<TipoDeVeiculo, string> = {
  onibus: 'Ônibus',
  micro: 'Micro',
  van: 'Van',
};

export const ROTULO_DO_MOTIVO: Record<MotivoDeDesativacao, string> = {
  vendido: 'Vendido',
  sucata: 'Sucata',
  devolvido: 'Devolvido',
};

@Injectable({ providedIn: 'root' })
export class OnibusService {
  private readonly http = inject(HttpClient);

  listar(): Observable<Onibus[]> {
    return this.http.get<Onibus[]>('/api/onibus');
  }

  buscar(id: string): Observable<Onibus> {
    return this.http.get<Onibus>(`/api/onibus/${id}`);
  }

  cadastrar(dados: DadosDoOnibus): Observable<Onibus> {
    return this.http.post<Onibus>('/api/onibus', dados);
  }

  editar(id: string, versao: number, dados: DadosDoOnibus): Observable<{ mudancas: number; onibus: Onibus }> {
    return this.http.put<{ mudancas: number; onibus: Onibus }>(`/api/onibus/${id}`, { ...dados, versao });
  }

  desativar(id: string, motivo: MotivoDeDesativacao): Observable<{ motivo: string }> {
    return this.http.post<{ motivo: string }>(`/api/onibus/${id}/desativar`, { motivo });
  }

  reativar(id: string): Observable<void> {
    return this.http.post<void>(`/api/onibus/${id}/reativar`, {});
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/onibus/${id}/historico`, {
      params: new HttpParams().set('pagina', pagina).set('tamanho', 10),
    });
  }
}

/** Idade em anos a partir do ano corrente, nunca menor que zero (RN-4 da demanda 005). */
export function idade(ano: number, anoAtual: number): number {
  return Math.max(0, anoAtual - ano);
}

export function textoDaIdade(anos: number): string {
  if (anos === 0) {
    return 'menos de 1 ano';
  }
  return anos === 1 ? '1 ano' : `${anos} anos`;
}

const MILHAR = new Intl.NumberFormat('pt-BR');

export function textoDoKm(km: number | null): string {
  return km == null ? '—' : MILHAR.format(km);
}

const DIA_MES = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});
const DATA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "07/10" no fuso de São Paulo. */
export function diaEMes(instante: string): string {
  return DIA_MES.format(new Date(instante));
}

/** "07/10/2026" no fuso de São Paulo. */
export function data(instante: string): string {
  return DATA.format(new Date(instante));
}

/** "07/10/2026, 14:32" no fuso de São Paulo. */
export function dataEHora(instante: string): string {
  const quando = new Date(instante);
  return `${DATA.format(quando)}, ${HORA.format(quando)}`;
}

/** Rótulos e valores dos campos do ônibus no histórico (RN-13 da demanda 006). */
const CAMPOS: Record<string, { rotulo: string; valor: (v: string) => string }> = {
  placa: { rotulo: 'Placa', valor: (v) => v },
  tipo: { rotulo: 'Tipo', valor: (v) => ROTULO_DO_TIPO[v as TipoDeVeiculo] ?? v },
  modelo: { rotulo: 'Modelo', valor: (v) => v },
  carroceria: { rotulo: 'Carroceria', valor: (v) => v },
  ano: { rotulo: 'Ano', valor: (v) => v },
  lugares: { rotulo: 'Lugares', valor: (v) => v },
  kmAtual: { rotulo: 'Km atual', valor: (v) => MILHAR.format(Number(v)) },
  arCondicionado: { rotulo: 'Ar-condicionado', valor: (v) => (v === 'true' ? 'com' : 'sem') },
  acessibilidade: {
    rotulo: 'Acessibilidade',
    valor: (v) => (v === 'true' ? 'com elevador' : 'sem elevador'),
  },
};

/** Entrada de documento do ônibus (011a, RN-29): validade informada ou renovada e arquivo anexado. */
function linhasDoDocumento(tipo: string, entrada: EntradaDoHistorico): string[] {
  const linhas: string[] = [];
  const validade = entrada.alteracoes.find((a) => a.campo === 'validade');
  if (validade?.depois) {
    linhas.push(
      validade.antes
        ? `${tipo} — renovação: validade ${dataBr(validade.antes)} → ${dataBr(validade.depois)}`
        : `${tipo} — validade informada: ${dataBr(validade.depois)}`,
    );
  }
  if (entrada.alteracoes.some((a) => a.campo === 'arquivo')) {
    linhas.push(`${tipo} — arquivo anexado`);
  }
  return linhas;
}

/** O que aparece em cada entrada do "Histórico de alterações". */
export function linhasDaEntrada(entrada: EntradaDoHistorico): string[] {
  const documento = entrada.detalhe?.['documento'];
  if (documento) {
    return linhasDoDocumento(documento, entrada);
  }
  switch (entrada.operacao) {
    case 'criacao':
      return ['Cadastrou o ônibus'];
    case 'desativacao':
      return [`Desativou o ônibus (${(entrada.motivo ?? '').toLowerCase()})`];
    case 'reativacao':
      return ['Reativou o ônibus'];
    default:
      return entrada.alteracoes
        .filter((a) => CAMPOS[a.campo])
        .map((a) => {
          const campo = CAMPOS[a.campo];
          const valor = (v: string | null) => (v == null || v === '' ? '—' : campo.valor(v));
          return `${campo.rotulo}: ${valor(a.antes)} → ${valor(a.depois)}`;
        });
  }
}
