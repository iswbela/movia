import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { quandoBrasileiro } from '../configuracoes/configuracoes-api';
import { SessaoService } from '../nucleo/sessao';
import { ModalUsuarioCadastrado } from '../usuarios/modal-usuario-cadastrado';
import { AdminDoSistema, PlataformaService } from './plataforma-api';

type Erros = Record<string, string | undefined>;

/**
 * Plataforma › Admins do sistema (046): quem tem a marca vê todos os clientes do Movia. Um admin do sistema dá a
 * marca a outra pessoa pelo e-mail (conta nova recebe senha provisória) e retira a de outra pessoa, com
 * confirmação; a própria linha não tem "Retirar". Só o admin do sistema.
 */
@Component({
  selector: 'mv-admins-do-sistema',
  imports: [ReactiveFormsModule, SemPermissao],
  template: `
    @if (!adminDoSistema()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <header class="cabecalho">
          <div class="titulos">
            <span class="subtitulo">Plataforma · Admins do sistema</span>
            <h1>Admins do sistema</h1>
          </div>
        </header>

        <section class="cartao secao" aria-labelledby="titulo-novo-admin">
          <h2 id="titulo-novo-admin">Novo admin do sistema</h2>
          <form [formGroup]="formulario" (ngSubmit)="cadastrar()" novalidate>
            <div class="campos">
              <label class="campo">
                <span class="rotulo">Nome</span>
                <input type="text" formControlName="nome" maxlength="120" autocomplete="off" [attr.aria-invalid]="!!erros()['nome']" />
                @if (erros()['nome']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
              <label class="campo">
                <span class="rotulo">E-mail</span>
                <input type="email" formControlName="email" maxlength="254" autocomplete="off" [attr.aria-invalid]="!!erros()['email']" />
                @if (erros()['email']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
            </div>
            <p class="ajuda">
              O admin do sistema entra em todos os clientes como admin da empresa, cadastra clientes e outros admins.
              E-mail que já tem conta no Movia mantém o nome e a senha.
            </p>
            @if (mensagem(); as m) {
              <p class="falha" role="alert">{{ m }}</p>
            }
            <div class="acoes">
              <button type="submit" class="botao" [disabled]="salvando()">
                {{ salvando() ? 'Cadastrando…' : 'Cadastrar admin' }}
              </button>
            </div>
          </form>
        </section>

        <section class="cartao secao" aria-labelledby="titulo-admins">
          <div class="titulo-da-secao">
            <h2 id="titulo-admins">Quem tem a marca</h2>
            @if (estado() === 'pronto') {
              <span class="total">{{ admins().length }} {{ admins().length === 1 ? 'pessoa' : 'pessoas' }}</span>
            }
          </div>
          @switch (estado()) {
            @case ('carregando') {
              <div class="esqueleto" aria-busy="true"><span></span><span></span></div>
            }
            @case ('erro') {
              <p class="vazio" role="alert">
                Não foi possível carregar os admins.
                <button type="button" class="botao secundario pequeno" (click)="carregar()">Tentar de novo</button>
              </p>
            }
            @default {
              <div class="rolagem">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Nome</th>
                      <th scope="col" class="esconde-no-celular">E-mail</th>
                      <th scope="col" class="esconde-no-celular">Desde</th>
                      <th scope="col"><span class="mv-somente-leitor">Ações</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (a of admins(); track a.id) {
                      <tr>
                        <td class="nome">
                          {{ a.nome }}
                          @if (a.voce) {
                            <span class="voce">você</span>
                          }
                          @if (a.aguardandoPrimeiroAcesso) {
                            <span class="aguardando">Aguardando primeiro acesso</span>
                          }
                          @if (!a.ativo) {
                            <span class="situacao inativo">Conta desativada</span>
                          }
                        </td>
                        <td class="secundario-texto esconde-no-celular">{{ a.email }}</td>
                        <td class="secundario-texto esconde-no-celular">{{ a.desde ? quando(a.desde) : '—' }}</td>
                        <td class="direita">
                          @if (!a.voce) {
                            @if (confirmando() === a.id) {
                              <span class="confirmacao-linha" role="alertdialog" [attr.aria-label]="'Retirar a marca de ' + a.nome">
                                <button type="button" class="botao secundario pequeno" (click)="confirmando.set(null)">Cancelar</button>
                                <button type="button" class="botao pequeno" [disabled]="retirando()" (click)="retirar(a)">Retirar</button>
                              </span>
                            } @else {
                              <button type="button" class="botao secundario pequeno" (click)="confirmando.set(a.id)">
                                Retirar marca
                              </button>
                            }
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        </section>
      </div>
    }
  `,
  styleUrl: './plataforma.scss',
  styles: `
    .confirmacao-linha {
      display: inline-flex;
      gap: 6px;
    }
  `,
})
export class AdminsDoSistema implements OnInit {
  private readonly servico = inject(PlataformaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);

  protected readonly adminDoSistema = this.sessaoService.adminDoSistema;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly admins = signal<AdminDoSistema[]>([]);
  protected readonly formulario = this.fb.group({ nome: '', email: '' });
  protected readonly erros = signal<Erros>({});
  protected readonly mensagem = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly confirmando = signal<string | null>(null);
  protected readonly retirando = signal(false);
  protected readonly quando = quandoBrasileiro;

  ngOnInit(): void {
    if (this.adminDoSistema()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.admins().subscribe({
      next: (lista) => {
        this.admins.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected cadastrar(): void {
    if (this.salvando()) {
      return;
    }
    const v = this.formulario.getRawValue();
    const erros: Erros = {};
    if (!v.nome.trim()) {
      erros['nome'] = 'Informe o nome';
    }
    if (!v.email.trim()) {
      erros['email'] = 'Informe o e-mail';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
      erros['email'] = 'Informe um e-mail válido.';
    }
    this.erros.set(erros);
    this.mensagem.set(null);
    if (Object.keys(erros).length > 0) {
      return;
    }
    this.salvando.set(true);
    this.servico.cadastrarAdmin(v).subscribe({
      next: (r) => {
        this.salvando.set(false);
        this.formulario.setValue({ nome: '', email: '' });
        this.carregar();
        if (r.contaNova) {
          this.dialogo.open(ModalUsuarioCadastrado, {
            data: { ...r, acessos: [] },
            ariaLabelledBy: 'mv-titulo-cadastrado',
            backdropClass: 'mv-veu-modal-claro',
            disableClose: true,
          });
        } else {
          this.avisos.mostrar({ texto: `${r.nome} agora é admin do sistema, a partir da próxima entrada.` });
        }
      },
      error: (e: HttpErrorResponse) => {
        this.salvando.set(false);
        const corpo = (e.error ?? {}) as { title?: string; erros?: Erros };
        if (e.status === 422 && corpo.erros) {
          this.erros.set(corpo.erros);
        } else {
          this.mensagem.set(corpo.title ?? 'Não foi possível cadastrar. Verifique sua conexão e tente de novo.');
        }
      },
    });
  }

  protected retirar(admin: AdminDoSistema): void {
    this.retirando.set(true);
    this.servico.retirarAdmin(admin.id).subscribe({
      next: (r) => {
        this.retirando.set(false);
        this.confirmando.set(null);
        this.avisos.mostrar({ texto: `${r.nome} não é mais admin do sistema. As sessões abertas terminaram.` });
        this.carregar();
      },
      error: (e: HttpErrorResponse) => {
        this.retirando.set(false);
        this.confirmando.set(null);
        const corpo = (e.error ?? {}) as { title?: string };
        this.avisos.mostrar({ texto: corpo.title ?? 'Não foi possível retirar a marca. Tente de novo.' });
        this.carregar();
      },
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
