import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import {
  FuncionalidadeDoCatalogo,
  PerfilDaPlataforma,
  PerfisService,
  marcarFuncionalidade,
  marcarPermissao,
  textoDasPermissoes,
} from './perfis-api';

type Erros = Record<string, string | undefined>;

/**
 * Plataforma › Perfis (demanda 050b): o admin Movia monta os perfis do conjunto padrão, igual em todos os clientes.
 * Lista no padrão de Plataforma › Clientes (046) e painel lateral no padrão do painel do usuário (008).
 */
@Component({
  selector: 'mv-perfis-da-plataforma',
  imports: [SemPermissao],
  template: `
    @if (!adminDoSistema()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <header class="cabecalho">
          <div class="titulos">
            <span class="subtitulo">Plataforma · Perfis</span>
            <h1>Perfis e permissões</h1>
          </div>
          @if (estado() === 'pronto') {
            <button type="button" class="botao" (click)="novo()">Novo perfil</button>
          }
        </header>

        <section class="cartao secao" aria-label="Perfis">
          @switch (estado()) {
            @case ('carregando') {
              <div class="esqueleto" aria-busy="true"><span></span><span></span><span></span></div>
            }
            @case ('erro') {
              <p class="vazio" role="alert">
                Não foi possível carregar os perfis.
                <button type="button" class="botao secundario pequeno" (click)="carregar()">Tentar de novo</button>
              </p>
            }
            @default {
              <div class="rolagem">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Nome</th>
                      <th scope="col">Permissões</th>
                      <th scope="col">Usuários</th>
                      <th scope="col" class="esconde-no-celular">Tipo</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of perfis(); track p.codigo) {
                      <tr class="linha-do-perfil" tabindex="0" (click)="abrir(p)" (keydown.enter)="abrir(p)">
                        <td class="nome">{{ p.nome }}</td>
                        <td>{{ permissoesDe(p) }}</td>
                        <td>{{ p.usuarios }}</td>
                        <td class="secundario-texto esconde-no-celular">
                          {{ p.padrao ? 'Padrão' : 'Criado pela equipe Movia' }}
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

      @if (painel(); as aberto) {
        <div class="veu" (click)="fechar()" aria-hidden="true"></div>
        <aside class="painel" role="dialog" aria-modal="true" [attr.aria-label]="aberto.titulo" (keydown.escape)="fechar()">
          <header class="painel-cabecalho">
            <h2>{{ aberto.titulo }}</h2>
            <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">×</button>
          </header>
          <div class="painel-corpo">
            @if (aberto.perfil?.administrador) {
              <p class="nome-fixo">Administrador</p>
              <p class="ajuda">Tem todas as permissões do plano do cliente.</p>
            } @else {
              <div class="campo">
                <span class="rotulo" id="rotulo-do-nome">Nome</span>
                @if (aberto.perfil?.padrao) {
                  <span class="nome-fixo">{{ aberto.perfil?.nome }}</span>
                } @else {
                  <input type="text" maxlength="40" aria-labelledby="rotulo-do-nome" [value]="nome()"
                    (input)="nome.set($any($event.target).value)" [attr.aria-invalid]="!!erros()['nome']" />
                }
                @if (erros()['nome']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </div>
              <label class="campo">
                <span class="rotulo">Descrição</span>
                <textarea maxlength="200" rows="2" [value]="descricao()" (input)="descricao.set($any($event.target).value)"></textarea>
                @if (erros()['descricao']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
              <fieldset class="permissoes">
                <legend class="rotulo">Permissões</legend>
                @for (f of catalogo(); track f.codigo) {
                  <div class="funcionalidade">
                    <div class="funcionalidade-titulo">
                      <span>{{ f.rotulo }}</span>
                      <button type="button" class="botao secundario pequeno" (click)="marcarTodas(f)">Marcar todas</button>
                    </div>
                    @for (p of f.permissoes; track p.codigo) {
                      <label class="permissao">
                        <input type="checkbox" [checked]="marcadas().has(p.codigo)" (change)="marcar(p.codigo, $any($event.target).checked)" />
                        <span>
                          <span class="permissao-rotulo">{{ p.rotulo }}</span>
                          <span class="permissao-descricao">{{ p.descricao }}</span>
                        </span>
                      </label>
                    }
                  </div>
                }
                @if (erros()['permissoes']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </fieldset>
            }
            @if (mensagem(); as m) {
              <p class="falha" role="alert">{{ m }}</p>
            }
          </div>
          <footer class="painel-rodape">
            @if (podeExcluir()) {
              @if (confirmandoExclusao()) {
                <span class="confirmacao" role="alertdialog">
                  Excluir o perfil {{ aberto.perfil?.nome }}? Ele sai de todos os clientes.
                  <button type="button" class="botao secundario pequeno" (click)="confirmandoExclusao.set(false)">Voltar</button>
                  <button type="button" class="botao pequeno" [disabled]="salvando()" (click)="excluir()">Excluir</button>
                </span>
              } @else {
                <button type="button" class="botao secundario" (click)="confirmandoExclusao.set(true)">Excluir</button>
              }
            }
            <span class="espaco"></span>
            <button type="button" class="botao secundario" (click)="fechar()">Cancelar</button>
            @if (!aberto.perfil?.administrador) {
              <button type="button" class="botao" [disabled]="salvando()" (click)="salvar()">
                {{ salvando() ? 'Salvando…' : 'Salvar perfil' }}
              </button>
            }
          </footer>
        </aside>
      }
    }
  `,
  styleUrl: './plataforma.scss',
  styles: `
    .linha-do-perfil { cursor: pointer; }
    .veu { position: fixed; inset: 0; background: rgb(0 0 0 / 25%); z-index: 40; }
    .painel {
      position: fixed; top: 0; right: 0; bottom: 0; width: min(520px, 100%); z-index: 41;
      display: flex; flex-direction: column; background: var(--mv-fundo-cartao, #fff);
      box-shadow: -8px 0 24px rgb(0 0 0 / 12%);
    }
    .painel-cabecalho, .painel-rodape { display: flex; align-items: center; gap: 8px; padding: 16px 20px; }
    .painel-cabecalho { justify-content: space-between; border-bottom: 1px solid var(--mv-borda, #e5e5e5); }
    .painel-cabecalho h2 { margin: 0; font-size: 18px; }
    .fechar { border: 0; background: none; font-size: 22px; cursor: pointer; }
    .painel-corpo { flex: 1; overflow: auto; padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; }
    .painel-rodape { border-top: 1px solid var(--mv-borda, #e5e5e5); }
    .espaco { flex: 1; }
    .campo { display: flex; flex-direction: column; gap: 4px; }
    .campo input, .campo textarea { font: inherit; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--mv-borda, #d9d9d9); }
    .nome-fixo { font-weight: 600; margin: 0; }
    .permissoes { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
    .funcionalidade { border: 1px solid var(--mv-borda, #e5e5e5); border-radius: 10px; padding: 10px 12px; }
    .funcionalidade-titulo { display: flex; justify-content: space-between; align-items: center; font-weight: 600; margin-bottom: 6px; }
    .permissao { display: flex; gap: 8px; align-items: flex-start; padding: 4px 0; font-size: 14px; }
    .permissao-rotulo { display: block; }
    .permissao-descricao { display: block; color: var(--mv-texto-secundario, #666); font-size: 14px; }
    .confirmacao { display: inline-flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 14px; }
  `,
})
export class PerfisDaPlataforma implements OnInit {
  private readonly servico = inject(PerfisService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);

  protected readonly adminDoSistema = this.sessaoService.adminDoSistema;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly perfis = signal<PerfilDaPlataforma[]>([]);
  protected readonly catalogo = signal<FuncionalidadeDoCatalogo[]>([]);
  private readonly totalDoCatalogo = computed(() =>
    this.catalogo().reduce((n, f) => n + f.permissoes.length, 0),
  );
  protected readonly painel = signal<{ titulo: string; perfil: PerfilDaPlataforma | null } | null>(null);
  protected readonly nome = signal('');
  protected readonly descricao = signal('');
  protected readonly marcadas = signal<ReadonlySet<string>>(new Set());
  protected readonly erros = signal<Erros>({});
  protected readonly mensagem = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly confirmandoExclusao = signal(false);
  protected readonly podeExcluir = computed(() => {
    const p = this.painel()?.perfil;
    return !!p && !p.padrao && !p.administrador;
  });

  ngOnInit(): void {
    if (this.adminDoSistema()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.catalogo().subscribe({
      next: (c) => {
        this.catalogo.set(c);
        this.servico.listar().subscribe({
          next: (lista) => {
            this.perfis.set(lista);
            this.estado.set('pronto');
          },
          error: () => this.estado.set('erro'),
        });
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected permissoesDe(p: PerfilDaPlataforma): string {
    return textoDasPermissoes(p, this.totalDoCatalogo());
  }

  protected novo(): void {
    this.abrirPainel('Novo perfil', null);
  }

  protected abrir(p: PerfilDaPlataforma): void {
    this.abrirPainel(p.nome, p);
  }

  private abrirPainel(titulo: string, perfil: PerfilDaPlataforma | null): void {
    this.nome.set(perfil?.nome ?? '');
    this.descricao.set(perfil?.descricao ?? '');
    this.marcadas.set(new Set(perfil?.permissoes ?? []));
    this.erros.set({});
    this.mensagem.set(null);
    this.confirmandoExclusao.set(false);
    this.painel.set({ titulo, perfil });
  }

  protected fechar(): void {
    this.painel.set(null);
  }

  protected marcar(codigo: string, marcar: boolean): void {
    this.marcadas.set(marcarPermissao(this.catalogo(), this.marcadas(), codigo, marcar));
  }

  protected marcarTodas(f: FuncionalidadeDoCatalogo): void {
    this.marcadas.set(marcarFuncionalidade(f, this.marcadas()));
  }

  protected salvar(): void {
    const aberto = this.painel();
    if (!aberto) {
      return;
    }
    const nome = this.nome().trim();
    const erros: Erros = {};
    if (!aberto.perfil?.padrao && !nome) {
      erros['nome'] = 'Informe o nome';
    }
    if (this.marcadas().size === 0) {
      erros['permissoes'] = 'Escolha pelo menos uma permissão.';
    }
    this.erros.set(erros);
    if (Object.keys(erros).length > 0) {
      return;
    }
    const ordem = this.catalogo().flatMap((f) => f.permissoes.map((p) => p.codigo));
    const pedido = {
      nome: aberto.perfil?.padrao ? aberto.perfil.nome : nome,
      descricao: this.descricao().trim(),
      permissoes: ordem.filter((c) => this.marcadas().has(c)),
      versao: aberto.perfil?.versao,
    };
    this.salvando.set(true);
    const chamada = aberto.perfil
      ? this.servico.alterar(aberto.perfil.codigo, pedido)
      : this.servico.criar(pedido);
    chamada.subscribe({
      next: (p) => {
        this.salvando.set(false);
        this.painel.set(null);
        this.avisos.mostrar({ texto: aberto.perfil ? `Perfil ${p.nome} salvo.` : `Perfil ${p.nome} criado.` });
        this.carregar();
      },
      error: (e: HttpErrorResponse) => this.falhou(e),
    });
  }

  protected excluir(): void {
    const perfil = this.painel()?.perfil;
    if (!perfil) {
      return;
    }
    this.salvando.set(true);
    this.servico.excluir(perfil.codigo).subscribe({
      next: () => {
        this.salvando.set(false);
        this.painel.set(null);
        this.avisos.mostrar({ texto: `Perfil ${perfil.nome} excluído.` });
        this.carregar();
      },
      error: (e: HttpErrorResponse) => {
        this.confirmandoExclusao.set(false);
        this.falhou(e);
      },
    });
  }

  private falhou(e: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = e.error as { title?: string; erros?: Erros } | null;
    if (e.status === 422 && corpo?.erros && Object.keys(corpo.erros).length > 0) {
      this.erros.set(corpo.erros);
      return;
    }
    this.mensagem.set(
      corpo?.title ?? (e.status === 0 ? 'Sem conexão. Tente de novo.' : 'Não foi possível salvar o perfil.'),
    );
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
