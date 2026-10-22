import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { textoDoTelefone } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import { Cliente, PlataformaService, enderecoDoLogoDoCliente } from './plataforma-api';

/**
 * Plataforma › Clientes (046): as empresas que usam o Movia, com logo, nome, sigla, telefone para dúvidas e
 * situação. Só o admin do sistema; os outros perfis veem "Acesso não autorizado". A linha abre o cadastro.
 */
@Component({
  selector: 'mv-lista-de-clientes',
  imports: [RouterLink, SemPermissao],
  template: `
    @if (!adminDoSistema()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <header class="cabecalho">
          <div class="titulos">
            <span class="subtitulo">Plataforma · Clientes</span>
            <h1>Clientes do Movia</h1>
          </div>
          <a class="botao" routerLink="/plataforma/clientes/novo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Novo cliente
          </a>
        </header>

        @switch (estado()) {
          @case ('carregando') {
            <section class="cartao secao esqueleto" aria-busy="true" aria-label="Carregando os clientes">
              @for (i of [1, 2, 3, 4]; track i) {
                <span></span>
              }
            </section>
          }
          @case ('erro') {
            <section class="cartao estado" role="alert">
              <p class="estado-titulo">Não foi possível carregar os clientes. Verifique sua conexão e tente de novo.</p>
              <button type="button" class="botao" (click)="carregar()">Tentar de novo</button>
            </section>
          }
          @default {
            <section class="cartao secao">
              <div class="titulo-da-secao">
                <h2>Clientes</h2>
                <span class="total">{{ clientes().length }} {{ clientes().length === 1 ? 'cliente' : 'clientes' }}</span>
              </div>
              <div class="rolagem">
                <table>
                  <thead>
                    <tr>
                      <th scope="col"><span class="mv-somente-leitor">Logo</span></th>
                      <th scope="col">Nome</th>
                      <th scope="col">Sigla</th>
                      <th scope="col" class="esconde-no-celular">Telefone para dúvidas</th>
                      <th scope="col">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of clientes(); track c.id) {
                      <tr
                        class="clicavel"
                        tabindex="0"
                        [attr.aria-label]="'Abrir ' + c.nome"
                        (click)="abrir(c)"
                        (keydown.enter)="abrir(c)"
                      >
                        <td>
                          <span class="marca">
                            @if (c.logo && logoQueFalhou() !== c.logo) {
                              <img [src]="enderecoDoLogo(c.id, c.logo)" alt="" (error)="logoQueFalhou.set(c.logo)" />
                            } @else {
                              <span class="selo" aria-hidden="true">{{ c.sigla }}</span>
                            }
                          </span>
                        </td>
                        <td class="nome">
                          {{ c.nome }}
                          @if (c.id === empresaDaSessao()) {
                            <span class="voce">você está aqui</span>
                          }
                        </td>
                        <td class="sigla">{{ c.sigla }}</td>
                        <td class="secundario-texto esconde-no-celular">{{ c.telefone ? telefone(c.telefone) : '—' }}</td>
                        <td>
                          <span class="situacao" [class.ativo]="c.ativo" [class.inativo]="!c.ativo">
                            {{ c.ativo ? 'Ativo' : 'Inativo' }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }
        }
      </div>
    }
  `,
  styleUrl: './plataforma.scss',
})
export class ListaDeClientes implements OnInit {
  private readonly servico = inject(PlataformaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);

  protected readonly adminDoSistema = this.sessaoService.adminDoSistema;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly logoQueFalhou = signal<string | null>(null);
  protected readonly enderecoDoLogo = enderecoDoLogoDoCliente;
  protected readonly telefone = textoDoTelefone;

  protected empresaDaSessao(): string | undefined {
    return this.sessaoService.sessao()?.empresa?.id;
  }

  ngOnInit(): void {
    if (this.adminDoSistema()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.clientes().subscribe({
      next: (lista) => {
        this.clientes.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected abrir(cliente: Cliente): void {
    void this.router.navigate(['/plataforma/clientes', cliente.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
