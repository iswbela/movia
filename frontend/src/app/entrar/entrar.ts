import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  CadastroDeDoisFatores,
  OpcaoDeEmpresa,
  Problema,
  Sessao,
  SessaoService,
} from '../nucleo/sessao';
import { Carregamento } from './carregamento';
import { SelecaoDeEmpresa } from './selecao-de-empresa';

type Etapa =
  | 'formulario'
  | 'enviando'
  | 'criando-senha'
  | 'salvando-senha'
  | 'informando-codigo'
  | 'conferindo-codigo'
  | 'sugerindo-dois-fatores'
  | 'cadastrando-dois-fatores'
  | 'ativando-dois-fatores'
  | 'selecionando'
  | 'carregando'
  | 'falha-carregamento';

interface Alerta {
  tipo: 'erro' | 'aviso';
  titulo: string;
  detalhe?: string;
}

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Regras da nova senha (009, RN-3), as mesmas da API. */
export const MENSAGENS_DA_SENHA = {
  vazia: 'Informe a nova senha',
  fraca: 'Use pelo menos 8 caracteres, com letras e números.',
  longa: 'Use no máximo 128 caracteres.',
  diferentes: 'As senhas não são iguais.',
} as const;

const SEM_CONEXAO_AO_SALVAR =
  'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

/** Mensagens do código do aplicativo autenticador (SCRUM-7). */
export const MENSAGENS_DO_CODIGO = {
  vazio: 'Informe o código.',
  invalido: 'O código tem 6 dígitos.',
} as const;

/** A recusa do código digitado, antes de enviar; null se ele tem 6 dígitos (espaços não contam). */
export function recusaDoCodigo(codigo: string): string | null {
  const digitos = codigo.replace(/\s/g, '');
  if (!digitos) {
    return MENSAGENS_DO_CODIGO.vazio;
  }
  return /^\d{6}$/.test(digitos) ? null : MENSAGENS_DO_CODIGO.invalido;
}

/** A chave em grupos de 4, mais fácil de digitar no aplicativo. */
export function chaveEmGrupos(chave: string): string {
  return chave.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Na hospedagem gratuita, o backend dorme sem uso e leva uns 4 minutos para voltar. A entrada espera por
 * ele (o nginx aguarda até 300 s); passado este tempo, a tela avisa que o servidor está iniciando.
 */
export const AVISO_DE_SERVIDOR_INICIANDO_MS = 8_000;

const SERVIDOR_INICIANDO: Alerta = {
  tipo: 'aviso',
  titulo: 'O Movia está iniciando.',
  detalhe: 'Depois de um tempo sem uso, o servidor leva alguns minutos para voltar. Aguarde nesta tela.',
};

/** A primeira regra que a nova senha e a repetição não cumprem, e em qual campo; null se cumprem. */
export function recusaDaSenha(
  nova: string,
  repeticao: string,
): { campo: 'nova' | 'repeticao'; mensagem: string } | null {
  if (!nova) {
    return { campo: 'nova', mensagem: MENSAGENS_DA_SENHA.vazia };
  }
  if (nova.length > 128) {
    return { campo: 'nova', mensagem: MENSAGENS_DA_SENHA.longa };
  }
  if (nova.length < 8 || !/\p{L}/u.test(nova) || !/\p{Nd}/u.test(nova)) {
    return { campo: 'nova', mensagem: MENSAGENS_DA_SENHA.fraca };
  }
  if (nova !== repeticao) {
    return { campo: 'repeticao', mensagem: MENSAGENS_DA_SENHA.diferentes };
  }
  return null;
}

/**
 * Login (design 1a) e o caminho até a empresa: código do aplicativo e sugestão da verificação em duas etapas
 * (SCRUM-7), "Crie sua senha" no primeiro acesso (009), seleção (3a) e carregamento (2a).
 */
@Component({
  selector: 'mv-entrar',
  imports: [ReactiveFormsModule, SelecaoDeEmpresa, Carregamento],
  templateUrl: './entrar.html',
  styleUrl: './entrar.scss',
})
export class Entrar implements OnInit {
  private readonly sessao = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private leituraInicial?: Subscription;

  protected readonly ano = new Date().getFullYear();
  protected readonly etapa = signal<Etapa>('formulario');
  protected readonly alerta = signal<Alerta | null>(null);
  protected readonly erroEmail = signal<string | null>(null);
  protected readonly erroSenha = signal<string | null>(null);
  protected readonly senhaIncorreta = signal(false);
  protected readonly mostrarSenha = signal(false);
  protected readonly empresas = signal<OpcaoDeEmpresa[]>([]);
  protected readonly empresaCarregando = signal('');
  protected readonly erroNova = signal<string | null>(null);
  protected readonly erroRepeticao = signal<string | null>(null);
  protected readonly mostrarNova = signal(false);
  protected readonly mostrarRepeticao = signal(false);
  protected readonly criandoSenha = computed(
    () => this.etapa() === 'criando-senha' || this.etapa() === 'salvando-senha',
  );
  protected readonly informandoCodigo = computed(
    () => this.etapa() === 'informando-codigo' || this.etapa() === 'conferindo-codigo',
  );
  protected readonly cadastrandoDoisFatores = computed(
    () => this.etapa() === 'cadastrando-dois-fatores' || this.etapa() === 'ativando-dois-fatores',
  );
  protected readonly erroCodigo = signal<string | null>(null);
  protected readonly cadastro = signal<CadastroDeDoisFatores | null>(null);
  protected readonly preparandoCadastro = signal(false);
  protected readonly chaveEmGrupos = chaveEmGrupos;
  /** A sessão da entrada, guardada enquanto a tela sugere a verificação em duas etapas (SCRUM-7). */
  private depoisDaSugestao: Sessao | null = null;

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: '',
    senha: '',
    lembrar: true,
  });

  protected readonly formSenha = inject(NonNullableFormBuilder).group({ nova: '', repeticao: '' });

  protected readonly formCodigo = inject(NonNullableFormBuilder).group({ codigo: '' });

  ngOnInit(): void {
    if (this.rota.snapshot.queryParamMap.get('sessao') === 'terminou') {
      this.alerta.set({ tipo: 'aviso', titulo: 'Sua sessão terminou. Entre novamente.' });
    }
    this.leituraInicial = this.sessao.carregar().subscribe({
      next: (s) => {
        if (s) {
          this.seguir(s);
        }
      },
      error: () => undefined,
    });
  }

  protected entrar(): void {
    if (this.etapa() === 'enviando') {
      return;
    }
    const { email, senha, lembrar } = this.form.getRawValue();
    const erroEmail = !email.trim()
      ? 'Informe seu e-mail.'
      : EMAIL_VALIDO.test(email.trim())
        ? null
        : 'Informe um e-mail válido.';
    const erroSenha = senha ? null : 'Informe sua senha.';
    this.erroEmail.set(erroEmail);
    this.erroSenha.set(erroSenha);
    if (erroEmail || erroSenha) {
      return;
    }

    // Uma leitura inicial ainda pendente não pode voltar depois do login e apagar a sessão nova.
    this.leituraInicial?.unsubscribe();
    this.alerta.set(null);
    this.senhaIncorreta.set(false);
    this.etapa.set('enviando');
    this.form.disable();
    const aviso = setTimeout(() => this.alerta.set(SERVIDOR_INICIANDO), AVISO_DE_SERVIDOR_INICIANDO_MS);
    this.sessao.entrar(email.trim(), senha, lembrar).subscribe({
      next: (s) => {
        clearTimeout(aviso);
        this.alerta.set(null);
        this.form.enable();
        this.seguir(s);
      },
      error: (erro: HttpErrorResponse) => {
        clearTimeout(aviso);
        this.form.enable();
        this.etapa.set('formulario');
        this.mostrarErroDeEntrada(erro);
      },
    });
  }

  /** "Salvar e entrar" (009, RN-3 e RN-5): confere as regras antes de enviar. */
  protected salvarSenha(): void {
    if (this.etapa() === 'salvando-senha') {
      return;
    }
    const { nova, repeticao } = this.formSenha.getRawValue();
    const recusa = recusaDaSenha(nova, repeticao);
    this.erroNova.set(recusa?.campo === 'nova' ? recusa.mensagem : null);
    this.erroRepeticao.set(recusa?.campo === 'repeticao' ? recusa.mensagem : null);
    if (recusa) {
      return;
    }
    this.alerta.set(null);
    this.etapa.set('salvando-senha');
    this.formSenha.disable();
    this.sessao.criarSenha(nova, repeticao).subscribe({
      next: (s) => {
        this.formSenha.enable();
        this.formSenha.reset({ nova: '', repeticao: '' });
        this.seguir(s);
      },
      error: (erro: HttpErrorResponse) => {
        this.formSenha.enable();
        this.mostrarErroDaSenha(erro);
      },
    });
  }

  /** "Confirmar" do código do aplicativo depois da senha (SCRUM-7). */
  protected confirmarCodigo(): void {
    if (this.etapa() === 'conferindo-codigo') {
      return;
    }
    const codigo = this.formCodigo.getRawValue().codigo;
    const recusa = recusaDoCodigo(codigo);
    this.erroCodigo.set(recusa);
    if (recusa) {
      return;
    }
    this.alerta.set(null);
    this.etapa.set('conferindo-codigo');
    this.formCodigo.disable();
    this.sessao.informarCodigo(codigo.replace(/\s/g, '')).subscribe({
      next: (s) => {
        this.formCodigo.enable();
        this.formCodigo.reset({ codigo: '' });
        this.seguir(s);
      },
      error: (erro: HttpErrorResponse) => {
        this.formCodigo.enable();
        this.formCodigo.reset({ codigo: '' });
        this.mostrarErroDoCodigo(erro, 'informando-codigo');
      },
    });
  }

  /** "Ativar agora" da sugestão: pede a chave e o QR code (SCRUM-7). */
  protected ativarDoisFatores(): void {
    if (this.preparandoCadastro()) {
      return;
    }
    this.alerta.set(null);
    this.preparandoCadastro.set(true);
    this.sessao.iniciarDoisFatores().subscribe({
      next: (c) => {
        this.preparandoCadastro.set(false);
        this.cadastro.set(c);
        this.formCodigo.reset({ codigo: '' });
        this.erroCodigo.set(null);
        this.etapa.set('cadastrando-dois-fatores');
      },
      error: (erro: HttpErrorResponse) => {
        this.preparandoCadastro.set(false);
        this.mostrarErroDoCadastro(erro);
      },
    });
  }

  /** "Ativar e entrar": confirma o cadastro com o primeiro código e segue para a empresa (SCRUM-7). */
  protected confirmarCadastro(): void {
    if (this.etapa() === 'ativando-dois-fatores') {
      return;
    }
    const codigo = this.formCodigo.getRawValue().codigo;
    const recusa = recusaDoCodigo(codigo);
    this.erroCodigo.set(recusa);
    if (recusa) {
      return;
    }
    this.alerta.set(null);
    this.etapa.set('ativando-dois-fatores');
    this.formCodigo.disable();
    this.sessao.confirmarDoisFatores(codigo.replace(/\s/g, '')).subscribe({
      next: () => {
        this.formCodigo.enable();
        this.formCodigo.reset({ codigo: '' });
        this.cadastro.set(null);
        this.seguirDepoisDaSugestao();
      },
      error: (erro: HttpErrorResponse) => {
        this.formCodigo.enable();
        this.formCodigo.reset({ codigo: '' });
        if (erro.status === 409) {
          // Já ativa (por outra aba) ou o cadastro se perdeu: segue sem insistir.
          this.cadastro.set(null);
          this.seguirDepoisDaSugestao();
          return;
        }
        this.mostrarErroDoCodigo(erro, 'cadastrando-dois-fatores');
      },
    });
  }

  /** "Agora não": segue sem a verificação; a sugestão volta no próximo login (SCRUM-7). */
  protected agoraNao(evento: Event): void {
    evento.preventDefault();
    this.alerta.set(null);
    this.cadastro.set(null);
    this.seguirDepoisDaSugestao();
  }

  protected digitouCodigo(): void {
    this.erroCodigo.set(null);
  }

  /** "Sair" da tela "Crie sua senha": encerra a sessão e volta ao login. */
  protected sairDaTroca(evento: Event): void {
    evento.preventDefault();
    this.sair();
  }

  protected digitouEmail(): void {
    this.erroEmail.set(null);
    this.limparErroDeEntrada();
  }

  protected digitouSenha(): void {
    this.erroSenha.set(null);
    this.limparErroDeEntrada();
  }

  protected esqueciASenha(evento: Event): void {
    evento.preventDefault();
    this.alerta.set({
      tipo: 'aviso',
      titulo:
        'Para redefinir sua senha, fale com o responsável pela sua empresa ou com o suporte Movia.',
    });
  }

  protected acessar(empresa: OpcaoDeEmpresa): void {
    this.sessao.escolherEmpresa(empresa.id).subscribe({
      next: (s) => this.seguir(s),
      error: (erro: HttpErrorResponse) => {
        const problema = erro.error as Problema | null;
        this.alerta.set({
          tipo: 'erro',
          titulo: problema?.title ?? 'Não foi possível acessar a empresa.',
          detalhe: problema?.detail,
        });
        // 050f, RN-6: o cliente inativado ou o vínculo desativado no meio do caminho some da lista.
        if (erro.status === 403) {
          this.sessao.carregar().subscribe({
            next: (s) => {
              if (s && !s.empresa && !s.criarSenha) {
                this.empresas.set(s.empresas);
              }
            },
            error: () => undefined,
          });
        }
      },
    });
  }

  protected carregarDeNovo(): void {
    this.carregar(this.empresaCarregando());
  }

  protected sair(): void {
    this.sessao.sair().subscribe(() => {
      this.etapa.set('formulario');
      this.empresas.set([]);
      this.alerta.set(null);
      this.senhaIncorreta.set(false);
      this.form.reset({ email: '', senha: '', lembrar: true });
      this.limparTroca();
      this.limparCodigo();
    });
  }

  private seguir(sessao: Sessao): void {
    if (sessao.informarCodigo) {
      this.limparCodigo();
      this.etapa.set('informando-codigo');
      return;
    }
    if (sessao.criarSenha) {
      this.limparTroca();
      this.etapa.set('criando-senha');
      return;
    }
    if (sessao.sugerirDoisFatores) {
      this.depoisDaSugestao = { ...sessao, sugerirDoisFatores: false };
      this.limparCodigo();
      this.etapa.set('sugerindo-dois-fatores');
      return;
    }
    if (sessao.empresa) {
      this.carregar(sessao.empresa.nome);
      return;
    }
    this.empresas.set(sessao.empresas);
    this.etapa.set('selecionando');
  }

  private carregar(nomeDaEmpresa: string): void {
    this.empresaCarregando.set(nomeDaEmpresa);
    this.etapa.set('carregando');
    this.sessao.carregarInicio().subscribe({
      next: () => void this.router.navigate(['/inicio']),
      error: () => this.etapa.set('falha-carregamento'),
    });
  }

  private mostrarErroDeEntrada(erro: HttpErrorResponse): void {
    const problema = erro.error as Problema | null;
    // 429: entrada bloqueada por tentativas (021). Usa o mesmo alerta, sem marcar a senha, e o
    // alerta fica na tela enquanto a pessoa digita.
    if (erro.status === 401 || erro.status === 403 || erro.status === 429) {
      this.senhaIncorreta.set(erro.status === 401);
      this.alerta.set({ tipo: 'erro', titulo: problema?.title ?? '', detalhe: problema?.detail });
      return;
    }
    // 502, 503 e 504: a hospedagem respondeu, mas o backend ainda não subiu.
    if (erro.status >= 502 && erro.status <= 504) {
      this.alerta.set({
        tipo: 'erro',
        titulo: 'O Movia ainda está iniciando.',
        detalhe: 'Aguarde um minuto e tente de novo.',
      });
      return;
    }
    this.alerta.set({
      tipo: 'erro',
      titulo: 'Não foi possível entrar agora.',
      detalhe: 'Verifique sua conexão e tente novamente.',
    });
  }

  private seguirDepoisDaSugestao(): void {
    const sessao = this.depoisDaSugestao;
    this.depoisDaSugestao = null;
    if (sessao) {
      this.seguir(sessao);
    }
  }

  private limparCodigo(): void {
    this.formCodigo.reset({ codigo: '' });
    this.erroCodigo.set(null);
    this.cadastro.set(null);
  }

  /** Erro do código, na tela do login ou na do cadastro (SCRUM-7). */
  private mostrarErroDoCodigo(erro: HttpErrorResponse, volta: Etapa): void {
    const problema = erro.error as Problema | null;
    if (erro.status === 401 || erro.status === 429) {
      // A sessão terminou, ou os códigos errados bloquearam a entrada: volta ao login com o aviso.
      this.sessao.terminou();
      this.limparCodigo();
      this.form.reset({ email: '', senha: '', lembrar: true });
      this.etapa.set('formulario');
      this.alerta.set(
        erro.status === 429 && problema?.title
          ? { tipo: 'erro', titulo: problema.title, detalhe: problema.detail }
          : { tipo: 'aviso', titulo: 'Sua sessão terminou. Entre novamente.' },
      );
      return;
    }
    this.etapa.set(volta);
    if (erro.status === 422 && problema?.title) {
      this.erroCodigo.set(problema.title);
      return;
    }
    this.alerta.set({
      tipo: 'erro',
      titulo: problema?.title ?? 'Não foi possível conferir o código agora.',
      detalhe: problema?.title ? problema.detail : 'Verifique sua conexão e tente de novo.',
    });
  }

  private mostrarErroDoCadastro(erro: HttpErrorResponse): void {
    if (erro.status === 409) {
      this.seguirDepoisDaSugestao();
      return;
    }
    if (erro.status === 401) {
      this.mostrarErroDoCodigo(erro, 'sugerindo-dois-fatores');
      return;
    }
    this.alerta.set({
      tipo: 'erro',
      titulo: 'Não foi possível começar a ativação agora.',
      detalhe: 'Verifique sua conexão e tente de novo.',
    });
  }

  private limparTroca(): void {
    this.formSenha.reset({ nova: '', repeticao: '' });
    this.erroNova.set(null);
    this.erroRepeticao.set(null);
    this.mostrarNova.set(false);
    this.mostrarRepeticao.set(false);
  }

  private mostrarErroDaSenha(erro: HttpErrorResponse): void {
    const problema = erro.error as Problema | null;
    if (erro.status === 422 && problema?.title) {
      // A API confere de novo, inclusive a senha igual à provisória (RN-3).
      this.etapa.set('criando-senha');
      if (problema.title === MENSAGENS_DA_SENHA.diferentes) {
        this.erroRepeticao.set(problema.title);
      } else {
        this.erroNova.set(problema.title);
      }
      return;
    }
    if (erro.status === 401) {
      // A sessão terminou (por exemplo, o administrador gerou outra senha): volta ao login.
      this.sessao.terminou();
      this.limparTroca();
      this.form.reset({ email: '', senha: '', lembrar: true });
      this.etapa.set('formulario');
      this.alerta.set({ tipo: 'aviso', titulo: 'Sua sessão terminou. Entre novamente.' });
      return;
    }
    this.etapa.set('criando-senha');
    if (erro.status === 403 && problema?.title) {
      this.alerta.set({ tipo: 'erro', titulo: problema.title, detalhe: problema.detail });
      return;
    }
    // Sem conexão ou falha do servidor: os campos continuam preenchidos (RN-5).
    this.alerta.set({ tipo: 'erro', titulo: SEM_CONEXAO_AO_SALVAR });
  }

  private limparErroDeEntrada(): void {
    if (this.senhaIncorreta()) {
      this.senhaIncorreta.set(false);
      this.alerta.set(null);
    }
  }
}
