import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Um perfil do conjunto padrão (050b, RN-3). */
export interface PerfilDaPlataforma {
  codigo: string;
  nome: string;
  descricao: string | null;
  administrador: boolean;
  padrao: boolean;
  permissoes: string[];
  /** Vínculos ativos com o perfil, somando todos os clientes. */
  usuarios: number;
  /** Vínculos com o perfil, ativos e desativados (impede excluir, RN-6). */
  vinculos: number;
  versao: number;
}

export interface PermissaoDoCatalogo {
  codigo: string;
  rotulo: string;
  descricao: string;
  /** É a de acesso da funcionalidade, da qual as outras dependem (RN-5). */
  acesso: boolean;
  /** A de acesso que esta exige; null para a própria e nas funcionalidades sem uma. */
  exige: string | null;
}

export interface FuncionalidadeDoCatalogo {
  codigo: string;
  rotulo: string;
  permissoes: PermissaoDoCatalogo[];
}

export interface PedidoDoPerfil {
  nome: string;
  descricao: string;
  permissoes: string[];
  versao?: number;
}

@Injectable({ providedIn: 'root' })
export class PerfisService {
  private readonly http = inject(HttpClient);

  listar(): Observable<PerfilDaPlataforma[]> {
    return this.http.get<PerfilDaPlataforma[]>('/api/plataforma/perfis');
  }

  catalogo(): Observable<FuncionalidadeDoCatalogo[]> {
    return this.http.get<FuncionalidadeDoCatalogo[]>('/api/plataforma/perfis/catalogo');
  }

  criar(pedido: PedidoDoPerfil): Observable<PerfilDaPlataforma> {
    return this.http.post<PerfilDaPlataforma>('/api/plataforma/perfis', pedido);
  }

  alterar(codigo: string, pedido: PedidoDoPerfil): Observable<PerfilDaPlataforma> {
    return this.http.put<PerfilDaPlataforma>(`/api/plataforma/perfis/${encodeURIComponent(codigo)}`, pedido);
  }

  excluir(codigo: string): Observable<void> {
    return this.http.delete<void>(`/api/plataforma/perfis/${encodeURIComponent(codigo)}`);
  }
}

/** "Todas" no Administrador; senão "N de T" (RN-3). */
export function textoDasPermissoes(p: PerfilDaPlataforma, total: number): string {
  return p.administrador ? 'Todas' : `${p.permissoes.length} de ${total}`;
}

/**
 * Marcar uma permissão (RN-5): uma ação marca também o acesso da funcionalidade; desmarcar o acesso desmarca as
 * ações dela.
 */
export function marcarPermissao(
  catalogo: readonly FuncionalidadeDoCatalogo[],
  marcadas: ReadonlySet<string>,
  codigo: string,
  marcar: boolean,
): Set<string> {
  const novas = new Set(marcadas);
  const todas = catalogo.flatMap((f) => f.permissoes);
  const permissao = todas.find((p) => p.codigo === codigo);
  if (!permissao) {
    return novas;
  }
  if (marcar) {
    novas.add(codigo);
    if (permissao.exige) {
      novas.add(permissao.exige);
    }
  } else {
    novas.delete(codigo);
    if (permissao.acesso) {
      todas.filter((p) => p.exige === codigo).forEach((p) => novas.delete(p.codigo));
    }
  }
  return novas;
}

/** "Marcar todas" da funcionalidade, ou desmarcar todas se já estavam. */
export function marcarFuncionalidade(
  funcionalidade: FuncionalidadeDoCatalogo,
  marcadas: ReadonlySet<string>,
): Set<string> {
  const novas = new Set(marcadas);
  const todasMarcadas = funcionalidade.permissoes.every((p) => novas.has(p.codigo));
  funcionalidade.permissoes.forEach((p) => (todasMarcadas ? novas.delete(p.codigo) : novas.add(p.codigo)));
  return novas;
}
