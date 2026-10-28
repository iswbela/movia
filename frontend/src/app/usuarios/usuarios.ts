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
  administrador: 'Administrador',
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

/** Um perfil que os painéis oferecem (050b, RN-9): os da gestão do conjunto, na ordem da lista de perfis. */
export interface PerfilDoCadastro {
  codigo: string;
  nome: string;
  administrador: boolean;
}

/** Os perfis padrão, enquanto a resposta da API não traz a lista (ou sem ela, nos testes antigos). */
export const PERFIS_PADRAO_DO_CADASTRO: readonly PerfilDoCadastro[] = PERFIS_DO_CADASTRO.map((codigo) => ({
  codigo,
  nome: ROTULO_DO_PERFIL[codigo],
  administrador: codigo === 'administrador',
}));

/** Os perfis marcados numa empresa vão juntos, separados por vírgula ('' = nenhum). */
export function temPerfil(marcados: string, codigo: string): boolean {
  return marcados.split(',').includes(codigo);
}

/**
 * Marca ou desmarca um perfil (050b, RN-10): marcar o Administrador deixa só ele; desmarcá-lo deixa os outros
 * vazios.
 */
export function marcarPerfil(marcados: string, codigo: string, marcar: boolean): string {
  if (codigo === 'administrador') {
    return marcar ? 'administrador' : '';
  }
  const atuais = marcados.split(',').filter((c) => c && c !== 'administrador' && c !== codigo);
  return (marcar ? [...atuais, codigo] : atuais).join(',');
}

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
  /** Os perfis na empresa da sessão (050b, RN-12); ausente nas respostas de antes. */
  perfis?: string[];
  voce: boolean;
  /** A senha ainda é provisória: selo "Aguardando primeiro acesso" (009, RN-6). */
  aguardandoPrimeiroAcesso: boolean;
  gerarSenha: GerarSenha;
  /** Acesso ativo à empresa da sessão; senão, desativado desde `desativadoEm` (010, RN-2). */
  ativo: boolean;
  desativadoEm: string | null;
  /** "Desativar acesso" e a troca de perfil: não na própria linha (010, RN-9). */
  podeDesativar: boolean;
}

/** Dica do e-mail só para leitura e título do 422 da API (010, RN-5 e RN-10). */
export const DICA_DO_EMAIL = 'O e-mail não muda por aqui.';

/** Dica do nome só para leitura e título do 403 da API (010, RN-8), sem dizer o motivo. */
export const DICA_NOME_SO_PELO_SUPORTE =
  'Para mudar o nome desta pessoa, fale com o suporte Movia.';

/** Uma empresa no painel "Editar" (010, RN-6 e RN-7). */
export interface AcessoDoPainel {
  empresaId: string;
  codigo: string;
  nome: string;
  situacao: 'ativo' | 'desativado' | 'sem_acesso';
  perfil: CodigoDoPerfil | null;
  versao: number | null;
  /** Os perfis do vínculo (050b). */
  perfis?: string[];
}

/**
 * Dados do painel "Editar" (010). Para o admin da empresa, `acessos` tem só a empresa da sessão;
 * `escolhe` é o admin do sistema, que vê todas as empresas ativas (RN-7).
 */
export interface PainelDeEdicao {
  id: string;
  nome: string;
  email: string;
  versao: number;
  nomeEditavel: boolean;
  perfilEditavel: boolean;
  escolhe: boolean;
  acessos: AcessoDoPainel[];
  /** Os perfis que o painel oferece (050b, RN-9). */
  perfis?: PerfilDoCadastro[];
}

export interface PedidoDeEdicao {
  versao: number;
  nome: string;
  acessos: { empresaId: string; perfil: string; perfis?: string[]; versao: number | null }[];
}

export interface ResultadoDaEdicao {
  mudancas: number;
  nome: string;
}

export interface AlteracaoDoHistorico {
  campo: string;
  antes: string | null;
  depois: string | null;
  sensivel: boolean;
}

/** Uma entrada do "Histórico de alterações" (010, RN-18): o autor só pelo nome. */
export interface EntradaDoHistorico {
  ocorridoEm: string;
  autorNome: string;
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  motivo: string | null;
  detalhe: Record<string, string> | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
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
  /** Os perfis que o painel oferece (050b, RN-9). */
  perfis?: PerfilDoCadastro[];
}

export interface PedidoDeCadastro {
  nome: string;
  email: string;
  acessos: { empresaId: string; perfil: string; perfis?: string[] }[];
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

  painel(id: string): Observable<PainelDeEdicao> {
    return this.http.get<PainelDeEdicao>(`/api/usuarios/${id}`);
  }

  editar(id: string, pedido: PedidoDeEdicao): Observable<ResultadoDaEdicao> {
    return this.http.put<ResultadoDaEdicao>(`/api/usuarios/${id}`, pedido);
  }

  desativar(id: string, motivo: string): Observable<{ nome: string }> {
    return this.http.post<{ nome: string }>(`/api/usuarios/${id}/desativar`, { motivo });
  }

  reativar(id: string): Observable<{ nome: string }> {
    return this.http.post<{ nome: string }>(`/api/usuarios/${id}/reativar`, {});
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/usuarios/${id}/historico`, {
      params: { pagina },
    });
  }
}

/** Mesma regra do servidor e do login (002): algo@algo.algo, sem espaços. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EVENTOS: Record<string, string> = {
  'cadastrou o usuário': 'Cadastrou o usuário',
  'deu acesso a um usuário que já tinha conta': 'Deu acesso',
  'criou a própria senha': 'Criou a própria senha',
  'gerou nova senha provisória': 'Gerou nova senha provisória',
};

/** "Tráfego" ou, com vários, "Tráfego · Manutenção" (050b, RN-12); os códigos vêm separados por vírgula. */
export function rotuloDosPerfis(codigos: string | null | undefined, perfis?: readonly PerfilDoCadastro[]): string {
  if (!codigos) {
    return '—';
  }
  return codigos
    .split(',')
    .map((c) => perfis?.find((p) => p.codigo === c)?.nome ?? ROTULO_DO_PERFIL[c as CodigoDoPerfil] ?? c)
    .join(' · ');
}

function rotuloDoPerfil(codigo: string | null | undefined): string {
  return rotuloDosPerfis(codigo);
}

/**
 * O que aparece em cada entrada do "Histórico de alterações" (010, RN-17 e RN-18), inclusive as da
 * 008 (cadastro e acesso) e da 009 (senha), sem a senha e sem citar outra empresa.
 */
export function linhasDaEntrada(entrada: EntradaDoHistorico): string[] {
  const evento = entrada.detalhe?.['evento'];
  switch (entrada.operacao) {
    case 'criacao': {
      const perfil = rotuloDoPerfil(entrada.detalhe?.['perfil']);
      return [`${EVENTOS[evento ?? ''] ?? 'Deu acesso'} com o perfil ${perfil}`];
    }
    case 'desativacao':
      return [`Desativou o acesso (motivo: ${entrada.motivo ?? ''})`];
    case 'reativacao':
      return ['Reativou o acesso'];
    default: {
      if (evento && EVENTOS[evento]) {
        return [EVENTOS[evento]];
      }
      return entrada.alteracoes
        .filter((a) => a.campo === 'nome' || a.campo === 'perfil')
        .map((a) =>
          a.campo === 'nome'
            ? `Nome: ${a.antes ?? '—'} → ${a.depois ?? '—'}`
            : `${(a.antes ?? '').includes(',') || (a.depois ?? '').includes(',') ? 'Perfis' : 'Perfil'}: ${rotuloDoPerfil(a.antes)} → ${rotuloDoPerfil(a.depois)}`,
        );
    }
  }
}
