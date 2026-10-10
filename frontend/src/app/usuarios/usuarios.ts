import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Perfil de um usuário numa empresa (002 RN-3), com os rótulos da 007 (RN-9). */
export type CodigoDoPerfil =
  | 'administrador'
  | 'diretor'
  | 'administrativo'
  | 'trafego'
  | 'manutencao'
  | 'motorista'
  | 'cliente';

export const ROTULO_DO_PERFIL: Record<CodigoDoPerfil, string> = {
  administrador: 'Admin da empresa',
  diretor: 'Diretor',
  administrativo: 'Administrativo',
  trafego: 'Tráfego',
  manutencao: 'Manutenção',
  motorista: 'Motorista',
  cliente: 'Cliente',
};

/** Perfis que o cadastro oferece (RN-10 da 008): Motorista e Cliente entram com as demandas deles. */
export const PERFIS_DO_CADASTRO: readonly CodigoDoPerfil[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
  'manutencao',
];

/**
 * O item "Gerar nova senha provisória" na linha (009): liberado; `suporte`, desabilitado com a dica
 * (RN-8, sem dizer por quê); ou `nao`, na linha de quem está logado (RN-7).
 */
export type GerarSenha = 'liberado' | 'suporte' | 'nao';

/** Dica do item desabilitado e título do 403 da API (009, RN-8). */
export const DICA_SO_PELO_SUPORTE = 'Peça a nova senha desta pessoa ao suporte Movia.';

/** Uma pessoa com acesso à empresa da sessão: só o perfil nela, nada das outras (RN-2). */
export interface PessoaDaEmpresa {
  id: string;
  nome: string;
  email: string;
  perfil: CodigoDoPerfil;
  voce: boolean;
  /** A senha ainda é provisória: selo "Aguardando primeiro acesso" (009, RN-6). */
  aguardandoPrimeiroAcesso: boolean;
  gerarSenha: GerarSenha;
}

/** Resposta da nova senha provisória (009, RN-10): a senha só aparece aqui. */
export interface NovaSenhaProvisoria {
  nome: string;
  senhaProvisoria: string;
}

export interface EmpresaParaCadastro {
  id: string;
  codigo: string;
  nome: string;
}

/** `escolhe`: admin do sistema, com caixa de seleção em cada empresa e a busca (RN-9). */
export interface EmpresasParaCadastro {
  escolhe: boolean;
  empresas: EmpresaParaCadastro[];
}

export interface PedidoDeCadastro {
  nome: string;
  email: string;
  acessos: { empresaId: string; perfil: string }[];
}

export interface ResultadoDoCadastro {
  contaNova: boolean;
  nome: string;
  email: string;
  /** Só as empresas marcadas no cadastro (RN-2). */
  acessos: { empresaId: string; codigo: string; nome: string; perfil: CodigoDoPerfil }[];
  /** Só para conta nova, e só nesta resposta (RN-15). */
  senhaProvisoria: string | null;
}

@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly http = inject(HttpClient);

  listar(): Observable<PessoaDaEmpresa[]> {
    return this.http.get<PessoaDaEmpresa[]>('/api/usuarios');
  }

  empresas(): Observable<EmpresasParaCadastro> {
    return this.http.get<EmpresasParaCadastro>('/api/usuarios/empresas');
  }

  cadastrar(pedido: PedidoDeCadastro): Observable<ResultadoDoCadastro> {
    return this.http.post<ResultadoDoCadastro>('/api/usuarios', pedido);
  }

  gerarSenhaProvisoria(id: string): Observable<NovaSenhaProvisoria> {
    return this.http.post<NovaSenhaProvisoria>(`/api/usuarios/${id}/senha-provisoria`, {});
  }
}

/** Mesma regra do servidor e do login (002): algo@algo.algo, sem espaços. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
