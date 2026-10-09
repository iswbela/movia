import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { OpcaoDeEmpresa, Problema, Sessao, SessaoService } from '../nucleo/sessao';
import { Carregamento } from './carregamento';
import { SelecaoDeEmpresa } from './selecao-de-empresa';

type Etapa = 'formulario' | 'enviando' | 'selecionando' | 'carregando' | 'falha-carregamento';

interface Alerta {
  tipo: 'erro' | 'aviso';
  titulo: string;
  detalhe?: string;
}

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Login (design 1a) e o caminho até a empresa: seleção (3a) e carregamento (2a). */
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

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: '',
    senha: '',
    lembrar: true,
  });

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
    this.sessao.entrar(email.trim(), senha, lembrar).subscribe({
      next: (s) => {
        this.form.enable();
        this.seguir(s);
      },
      error: (erro: HttpErrorResponse) => {
        this.form.enable();
        this.etapa.set('formulario');
        this.mostrarErroDeEntrada(erro);
      },
    });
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
    });
  }

  private seguir(sessao: Sessao): void {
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
    this.alerta.set({
      tipo: 'erro',
      titulo: 'Não foi possível entrar agora.',
      detalhe: 'Verifique sua conexão e tente novamente.',
    });
  }

  private limparErroDeEntrada(): void {
    if (this.senhaIncorreta()) {
      this.senhaIncorreta.set(false);
      this.alerta.set(null);
    }
  }
}
