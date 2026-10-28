import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AcaoDoLogo } from '../configuracoes/configuracoes-api';
import { CodigoDoPerfil, ResultadoDoCadastro } from '../usuarios/usuarios';

/** Um cliente do Movia: uma empresa que usa o sistema (046). */
export interface Cliente {
  id: string;
  sigla: string;
  nome: string;
  /** Só os dígitos, com DDD; null sem telefone. */
  telefone: string | null;
  /** Id do logo atual (entra no endereço da imagem); null sem logo: a tela mostra o selo com a sigla. */
  logo: string | null;
  ativo: boolean;
  versao: number;
  /** Instante ISO da inativação (050d); null no ativo. */
  inativoDesde?: string | null;
  /** Nome de quem inativou; null no ativo. */
  inativadoPor?: string | null;
  /** Motivo da inativação; null no ativo. */
  motivo?: string | null;
  /** Por que não pode ser inativado agora (050d, RN-5); null se pode. */
  recusaDaInativacao?: string | null;
}

/** Limite do motivo da inativação (050d, RN-4), o mesmo do servidor. */
export const MAXIMO_DO_MOTIVO_DA_INATIVACAO = 200;

export interface DadosDoCliente {
  nome: string;
  sigla: string;
  telefone: string;
}

/** Quem acessa um cliente, no cadastro do cliente (046). */
export interface PessoaDoCliente {
  id: string;
  nome: string;
  email: string;
  perfil: CodigoDoPerfil;
  ativo: boolean;
  aguardandoPrimeiroAcesso: boolean;
}

export interface AdminDoSistema {
  id: string;
  nome: string;
  email: string;
  /** A própria linha: sem "Retirar". */
  voce: boolean;
  ativo: boolean;
  aguardandoPrimeiroAcesso: boolean;
  /** Instante ISO em que recebeu a marca pela tela; null se recebeu direto no banco. */
  desde: string | null;
}

export interface AdminCadastrado {
  contaNova: boolean;
  nome: string;
  email: string;
  /** Só para conta nova, e só nesta resposta. */
  senhaProvisoria: string | null;
}

/** As mesmas mensagens do servidor. */
export const MENSAGENS_DO_CLIENTE = {
  nomeVazio: 'Informe o nome do cliente.',
  nomeCurto: 'Use pelo menos 2 caracteres.',
  nomeLongo: 'Use até 120 caracteres.',
  sigla: 'Use 3 letras, sem acento.',
  telefone: 'Informe o telefone com DDD.',
} as const;

/** Clientes do Movia, usuários de cada cliente e admins do sistema: só para o admin do sistema (046). */
@Injectable({ providedIn: 'root' })
export class PlataformaService {
  private readonly http = inject(HttpClient);

  clientes(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>('/api/plataforma/clientes');
  }

  cliente(id: string): Observable<Cliente> {
    return this.http.get<Cliente>(`/api/plataforma/clientes/${id}`);
  }

  cadastrar(dados: DadosDoCliente, logo: File | null): Observable<Cliente> {
    return this.http.post<Cliente>('/api/plataforma/clientes', corpo(dados, logo));
  }

  salvar(
    id: string,
    dados: DadosDoCliente & { logo: AcaoDoLogo; versao: number },
    arquivo: File | null,
  ): Observable<Cliente> {
    return this.http.post<Cliente>(
      `/api/plataforma/clientes/${id}`,
      corpo(dados, dados.logo === 'trocar' ? arquivo : null),
    );
  }

  /** Inativa o cliente com o motivo (050d, RN-4). */
  inativar(id: string, motivo: string): Observable<Cliente> {
    return this.http.post<Cliente>(`/api/plataforma/clientes/${id}/inativar`, { motivo });
  }

  /** Reativa o cliente como estava (050d, RN-8). */
  reativar(id: string): Observable<Cliente> {
    return this.http.post<Cliente>(`/api/plataforma/clientes/${id}/reativar`, {});
  }

  usuarios(cliente: string): Observable<PessoaDoCliente[]> {
    return this.http.get<PessoaDoCliente[]>(`/api/plataforma/clientes/${cliente}/usuarios`);
  }

  vincular(
    cliente: string,
    pessoa: { nome: string; email: string; perfil: string },
  ): Observable<ResultadoDoCadastro> {
    return this.http.post<ResultadoDoCadastro>(`/api/plataforma/clientes/${cliente}/usuarios`, pessoa);
  }

  admins(): Observable<AdminDoSistema[]> {
    return this.http.get<AdminDoSistema[]>('/api/plataforma/admins');
  }

  cadastrarAdmin(pessoa: { nome: string; email: string }): Observable<AdminCadastrado> {
    return this.http.post<AdminCadastrado>('/api/plataforma/admins', pessoa);
  }

  retirarAdmin(id: string): Observable<{ nome: string }> {
    return this.http.post<{ nome: string }>(`/api/plataforma/admins/${id}/retirar`, {});
  }
}

function corpo(dados: object, arquivo: File | null): FormData {
  const formulario = new FormData();
  formulario.set('dados', new Blob([JSON.stringify(dados)], { type: 'application/json' }));
  if (arquivo) {
    formulario.set('arquivo', arquivo);
  }
  return formulario;
}

/** Endereço do logo de um cliente para o `<img>`: o id do logo no endereço troca a imagem quando ela muda. */
export function enderecoDoLogoDoCliente(cliente: string, logo: string): string {
  return `/api/plataforma/clientes/${cliente}/logo?v=${encodeURIComponent(logo)}`;
}

/** "abc" vira "ABC"; tira o que não é letra e corta em 3. */
export function siglaDigitada(texto: string): string {
  return texto
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
}

/** Erros dos dados do cliente, as mesmas mensagens do servidor. */
export function errosDoCliente(dados: DadosDoCliente): Partial<Record<keyof DadosDoCliente, string>> {
  const erros: Partial<Record<keyof DadosDoCliente, string>> = {};
  const nome = dados.nome.trim();
  if (!nome) {
    erros.nome = MENSAGENS_DO_CLIENTE.nomeVazio;
  } else if (nome.length > 120) {
    erros.nome = MENSAGENS_DO_CLIENTE.nomeLongo;
  } else if (nome.length < 2) {
    erros.nome = MENSAGENS_DO_CLIENTE.nomeCurto;
  }
  if (!/^[A-Z]{3}$/.test(dados.sigla.trim().toUpperCase())) {
    erros.sigla = MENSAGENS_DO_CLIENTE.sigla;
  }
  const digitos = dados.telefone.replace(/\D/g, '');
  if (digitos && !/^[1-9]\d{9,10}$/.test(digitos)) {
    erros.telefone = MENSAGENS_DO_CLIENTE.telefone;
  }
  return erros;
}
