import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { reais } from '../contratos/contrato';

/** Um plano do Movia (050e, RN-4 e RN-5). Preços e regras comerciais só são registrados: nada é cobrado. */
export interface Plano {
  id: string;
  nome: string;
  /** Null = "Sob consulta". */
  precoPorOnibus: number | null;
  /** Null = sem mínimo ("—"). */
  minimoDeOnibus: number | null;
  principal: boolean;
  ativo: boolean;
  observacoes: string | null;
  /** Códigos das funcionalidades, na ordem do catálogo; sempre com o Início. */
  funcionalidades: string[];
  /** Quantos clientes, ativos e inativos, estão no plano. */
  clientes: number;
  versao: number;
}

/** Uma funcionalidade do catálogo, com o nome exibido e a descrição (RN-1). */
export interface FuncionalidadeDoPlano {
  codigo: string;
  nome: string;
  descricao: string | null;
  /** O Início: sempre incluído, não se desmarca. */
  fixa: boolean;
  versao: number;
}

export interface PedidoDoPlano {
  nome: string;
  precoPorOnibus: number | null;
  minimoDeOnibus: number | null;
  principal: boolean;
  funcionalidades: string[];
  observacoes: string;
  ativo: boolean;
  versao?: number;
}

/** O código do Início, que todo plano inclui (RN-1). */
export const INICIO = 'inicio';

/** As mesmas mensagens do servidor (RN-5). */
export const MENSAGENS_DO_PLANO = {
  nomeVazio: 'Informe o nome',
  nomeTamanho: 'Use de 2 a 40 caracteres',
  nomeRepetido: 'Já existe um plano com este nome.',
  preco: 'Informe um preço maior que zero.',
  minimo: 'Use um número inteiro de 1 a 999.',
  funcionalidades: 'Escolha pelo menos uma funcionalidade além do Início.',
  observacoes: 'Use até 1.000 caracteres.',
  principalInativo: 'O plano principal precisa estar ativo.',
  nomeDaFuncionalidade: 'Use de 2 a 60 caracteres',
  descricao: 'Use até 200 caracteres',
} as const;

/** Plataforma › Planos (050e): só para o admin Movia. */
@Injectable({ providedIn: 'root' })
export class PlanosService {
  private readonly http = inject(HttpClient);

  listar(): Observable<Plano[]> {
    return this.http.get<Plano[]>('/api/plataforma/planos');
  }

  funcionalidades(): Observable<FuncionalidadeDoPlano[]> {
    return this.http.get<FuncionalidadeDoPlano[]>('/api/plataforma/planos/funcionalidades');
  }

  criar(pedido: PedidoDoPlano): Observable<Plano> {
    return this.http.post<Plano>('/api/plataforma/planos', pedido);
  }

  alterar(id: string, pedido: PedidoDoPlano): Observable<Plano> {
    return this.http.put<Plano>(`/api/plataforma/planos/${id}`, pedido);
  }

  alterarFuncionalidade(
    codigo: string,
    pedido: { nome: string; descricao: string; versao: number },
  ): Observable<FuncionalidadeDoPlano> {
    return this.http.put<FuncionalidadeDoPlano>(
      `/api/plataforma/planos/funcionalidades/${encodeURIComponent(codigo)}`,
      pedido,
    );
  }
}

/** "R$ 45,00 por ônibus/mês" ou "Sob consulta" (RN-4). */
export function textoDoPreco(preco: number | null): string {
  return preco == null ? 'Sob consulta' : `${reais(preco)} por ônibus/mês`;
}

/** "10 ônibus" ou "—" (RN-4). */
export function textoDoMinimo(minimo: number | null): string {
  return minimo == null ? '—' : `${minimo} ônibus`;
}

/** As funcionalidades que saem de um conjunto para o outro, na ordem do catálogo, pelo nome exibido. */
export function funcionalidadesQueSaem(
  catalogo: readonly FuncionalidadeDoPlano[],
  antes: readonly string[],
  depois: readonly string[],
): string[] {
  return catalogo
    .filter((f) => antes.includes(f.codigo) && !depois.includes(f.codigo))
    .map((f) => f.nome);
}

/** "8 clientes usam este plano. Eles perdem: Fadiga." (RN-6); null se nada sai ou ninguém usa. */
export function avisoDoPlanoComClientes(clientes: number, perdem: readonly string[]): string | null {
  if (clientes === 0 || perdem.length === 0) {
    return null;
  }
  const quem =
    clientes === 1
      ? '1 cliente usa este plano. Ele perde'
      : `${clientes} clientes usam este plano. Eles perdem`;
  return `${quem}: ${perdem.join(', ')}.`;
}

/** "Viação Ipê Dourado perde: Fadiga, Ponto. Os dados …" (RN-12); null se nada sai. */
export function avisoDaTrocaDePlano(cliente: string, perdem: readonly string[]): string | null {
  if (perdem.length === 0) {
    return null;
  }
  return `${cliente} perde: ${perdem.join(', ')}. Os dados ficam guardados e voltam se o plano mudar de novo.`;
}
