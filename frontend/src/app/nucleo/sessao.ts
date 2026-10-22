import { HttpClient, HttpErrorResponse, HttpXsrfTokenExtractor } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap, tap } from 'rxjs';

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
  /** Id do logo atual da empresa (035, RN-6); null ou ausente sem logo: o menu mostra o selo com o código. */
  logo?: string | null;
  /** Tem a marca de admin do sistema: o menu mostra os clientes e os admins do sistema (046). */
  adminDoSistema?: boolean;
  /**
   * Entrou com a senha provisória (demanda 009): a sessão só cria a senha e sai, sem empresa. Ausente
   * nas sessões comuns.
   */
  criarSenha?: boolean;
}

export interface DadosDoInicio {
  empresa: { codigo: string; nome: string };
}

/** Corpo de erro da API (ProblemDetail). */
export interface Problema {
  title?: string;
  detail?: string;
  status?: number;
  /** 403 da sessão aberta com a senha provisória: "Crie sua senha para continuar." (009, RN-4). */
  criarSenha?: boolean;
}

/** Sessão aberta com a senha provisória, reconhecida por um 403 da API (009, RN-4). */
function sessaoDeCriarSenha(): Sessao {
  return {
    usuario: { nome: '' },
    empresa: null,
    perfil: null,
    empresas: [],
    contato: null,
    criarSenha: true,
  };
}

/** Marca que houve sessão neste navegador, para avisar "Sua sessão terminou" depois. */
const CHAVE_TEVE_SESSAO = 'movia.teveSessao';

/** Por quanto tempo a resposta de `GET /api/inicio` da carga ou do menu serve para a tela do Início. */
export const VALIDADE_DO_INICIO_MS = 10_000;

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private readonly xsrf = inject(HttpXsrfTokenExtractor);
  private readonly estado = signal<Sessao | null>(null);
  /** A última chamada a `GET /api/inicio` (em andamento ou respondida), para a tela do Início aproveitar. */
  private ultimoInicio: { quando: number; resposta: Observable<DadosDoInicio> } | null = null;

  readonly sessao = this.estado.asReadonly();
  readonly temEmpresa = computed(() => !!this.estado()?.empresa);
  /**
   * Administradores (o da empresa e o do sistema, que entra com o perfil administrador) cadastram,
   * editam, desativam e reativam (demanda 006). Os demais perfis da gestão só consultam.
   */
  readonly podeAdministrar = computed(() => this.estado()?.perfil?.codigo === 'administrador');

  /** Admin do sistema (046): cadastra os clientes do Movia e os outros admins do sistema. */
  readonly adminDoSistema = computed(() => !!this.estado()?.adminDoSistema);

  /**
   * Lê a sessão atual. Devolve null se não houver sessão (401). A sessão aberta com a senha provisória
   * recebe 403 (009, RN-4) e volta como `criarSenha`.
   */
  carregar(): Observable<Sessao | null> {
    return this.http.get<Sessao>('/api/sessao').pipe(
      tap((s) => this.definir(s)),
      catchError((erro: HttpErrorResponse) => {
        if (erro.status === 401) {
          this.estado.set(null);
          return of(null);
        }
        if (erro.status === 403 && (erro.error as Problema | null)?.criarSenha) {
          const restrita = sessaoDeCriarSenha();
          this.definir(restrita);
          return of(restrita);
        }
        throw erro;
      }),
    );
  }

  /** Troca a senha provisória pela própria no primeiro acesso e segue para a empresa (009, RN-5). */
  criarSenha(novaSenha: string, repeticao: string): Observable<Sessao> {
    return this.http
      .post<Sessao>('/api/sessao/senha', { novaSenha, repeticao })
      .pipe(tap((s) => this.definir(s)));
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

  /**
   * Dados iniciais da empresa, carregados na tela de carregamento (e a cada clique no menu, para conferir
   * a sessão). A resposta fica guardada por alguns segundos para a tela do Início não pedir de novo.
   */
  carregarInicio(): Observable<DadosDoInicio | null> {
    const sessao = this.estado();
    if (!sessao?.perfil?.acessaGestao) {
      return of(null);
    }
    const resposta = this.http.get<DadosDoInicio>('/api/inicio').pipe(shareReplay(1));
    this.ultimoInicio = { quando: Date.now(), resposta };
    return resposta;
  }

  /**
   * A chamada a `GET /api/inicio` feita há menos de {@link VALIDADE_DO_INICIO_MS}, uma vez só; null se não
   * há. A tela do Início a usa ao abrir, no lugar de uma segunda chamada.
   */
  aproveitarInicio(): Observable<DadosDoInicio> | null {
    const ultimo = this.ultimoInicio;
    this.ultimoInicio = null;
    return ultimo && Date.now() - ultimo.quando < VALIDADE_DO_INICIO_MS ? ultimo.resposta : null;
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

  /**
   * O admin do sistema mudou o nome, a sigla ou o logo da empresa da sessão no cadastro do cliente (035, CA-2 e
   * CA-4; 046): o alto do menu muda sem recarregar a página.
   */
  atualizarEmpresa(nome: string, logo: string | null, codigo?: string): void {
    this.estado.update((s) =>
      s?.empresa
        ? { ...s, empresa: { ...s.empresa, nome, codigo: codigo ?? s.empresa.codigo }, logo }
        : s,
    );
  }

  private definir(sessao: Sessao): void {
    this.estado.set(sessao);
    gravarMarca(true);
  }

  private esquecer(): void {
    this.estado.set(null);
    this.ultimoInicio = null;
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
