import { HttpClient, HttpErrorResponse, HttpXsrfTokenExtractor } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';

export interface OpcaoDeEmpresa {
  id: string;
  codigo: string;
  nome: string;
}

export interface Sessao {
  usuario: { nome: string };
  empresa: OpcaoDeEmpresa | null;
  perfil: { codigo: string; rotulo: string; acessaGestao: boolean } | null;
  empresas: OpcaoDeEmpresa[];
  contato: string | null;
}

export interface DadosDoInicio {
  empresa: { codigo: string; nome: string };
}

/** Corpo de erro da API (ProblemDetail). */
export interface Problema {
  title?: string;
  detail?: string;
  status?: number;
}

/** Marca que houve sessão neste navegador, para avisar "Sua sessão terminou" depois. */
const CHAVE_TEVE_SESSAO = 'movia.teveSessao';

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private readonly xsrf = inject(HttpXsrfTokenExtractor);
  private readonly estado = signal<Sessao | null>(null);

  readonly sessao = this.estado.asReadonly();
  readonly temEmpresa = computed(() => !!this.estado()?.empresa);
  /**
   * Administradores (o da empresa e o do sistema, que entra com o perfil administrador) cadastram,
   * editam, desativam e reativam (demanda 006). Os demais perfis da gestão só consultam.
   */
  readonly podeAdministrar = computed(() => this.estado()?.perfil?.codigo === 'administrador');

  /** Lê a sessão atual. Devolve null se não houver sessão (401). */
  carregar(): Observable<Sessao | null> {
    return this.http.get<Sessao>('/api/sessao').pipe(
      tap((s) => this.definir(s)),
      catchError((erro: HttpErrorResponse) => {
        if (erro.status === 401) {
          this.estado.set(null);
          return of(null);
        }
        throw erro;
      }),
    );
  }

  entrar(email: string, senha: string, lembrar: boolean): Observable<Sessao> {
    return this.garantirTokenCsrf().pipe(
      switchMap(() => this.http.post<Sessao>('/api/sessao/entrar', { email, senha, lembrar })),
      tap((s) => this.definir(s)),
    );
  }

  escolherEmpresa(empresaId: string): Observable<Sessao> {
    return this.http
      .post<Sessao>('/api/sessao/empresa', { empresaId })
      .pipe(tap((s) => this.definir(s)));
  }

  /** Dados iniciais da empresa, carregados na tela de carregamento. */
  carregarInicio(): Observable<DadosDoInicio | null> {
    const sessao = this.estado();
    if (!sessao?.perfil?.acessaGestao) {
      return of(null);
    }
    return this.http.get<DadosDoInicio>('/api/inicio');
  }

  sair(): Observable<void> {
    return this.http.post<void>('/api/sessao/sair', {}).pipe(
      catchError(() => of(undefined)),
      map(() => this.esquecer()),
    );
  }

  /** A sessão terminou no servidor: limpa o estado local. Devolve se havia sessão antes. */
  terminou(): boolean {
    const tinha = this.estado() !== null || lerMarca();
    this.esquecer();
    return tinha;
  }

  /**
   * O POST de entrar precisa do cookie XSRF-TOKEN, que chega com a leitura inicial da sessão.
   * Se o clique vier antes dela (backend lento), lê a sessão de novo só para receber o cookie.
   */
  private garantirTokenCsrf(): Observable<unknown> {
    if (this.xsrf.getToken()) {
      return of(null);
    }
    return this.http.get('/api/sessao').pipe(catchError(() => of(null)));
  }

  private definir(sessao: Sessao): void {
    this.estado.set(sessao);
    gravarMarca(true);
  }

  private esquecer(): void {
    this.estado.set(null);
    gravarMarca(false);
  }
}

function lerMarca(): boolean {
  try {
    return sessionStorage.getItem(CHAVE_TEVE_SESSAO) === '1';
  } catch {
    return false;
  }
}

function gravarMarca(valor: boolean): void {
  try {
    if (valor) {
      sessionStorage.setItem(CHAVE_TEVE_SESSAO, '1');
    } else {
      sessionStorage.removeItem(CHAVE_TEVE_SESSAO);
    }
  } catch {
    // Sem armazenamento disponível: só perde o aviso de sessão terminada.
  }
}
