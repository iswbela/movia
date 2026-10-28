import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Direcao,
  Selecao,
  buscar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
  quantosFiltrosAtivos,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { data } from '../frota/onibus';
import { textoDoTelefone } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import { Cliente, PlataformaService, enderecoDoLogoDoCliente } from './plataforma-api';

const POR_PAGINA = 12;

type Coluna = 'nome' | 'sigla' | 'situacao';

/**
 * Plataforma › Clientes (046): as empresas que usam o Movia, com logo, nome, sigla, telefone para dúvidas e
 * situação. Só o admin do sistema; os outros perfis veem "Acesso não autorizado". A linha abre o cadastro. A busca,
 * o chip Situação, a ordenação e a paginação são da 050d, nas peças do padrão de listas (005, 008).
 */
@Component({
  selector: 'mv-lista-de-clientes',
  imports: [RouterLink, SemPermissao, ChipDeFiltro, Paginacao],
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
            <section class="cartao barra">
              <div class="linha-da-busca">
                <label class="busca">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                  <input
                    type="search"
                    placeholder="Buscar por nome ou sigla"
                    aria-label="Buscar por nome ou sigla"
                    [value]="busca()"
                    (input)="buscar($event)"
                  />
                </label>
                <div class="chips">
                  @for (chip of chips(); track chip.chave) {
                    <mv-chip-de-filtro
                      [rotulo]="chip.rotulo"
                      [opcoes]="chip.opcoes"
                      [selecionados]="chip.selecionados"
                      (mudou)="marcar(chip.chave, $event)"
                    />
                  }
                </div>
              </div>
              @if (filtrosAtivos().length > 0) {
                <div class="ativos">
                  @for (ativo of filtrosAtivos(); track ativo.chave) {
                    <button
                      type="button"
                      class="filtro-ativo"
                      [attr.aria-label]="'Remover filtro ' + ativo.texto"
                      (click)="marcar(ativo.chave, [])"
                    >
                      {{ ativo.texto }}<span aria-hidden="true" class="x">×</span>
                    </button>
                  }
                  <button type="button" class="limpar" (click)="limparTudo()">Limpar filtros</button>
                </div>
              }
            </section>

            <section class="cartao secao tabela-cartao">
              <div class="titulo-da-secao">
                <h2>Clientes</h2>
                <span class="total">{{ rotuloDoTotal() }}</span>
              </div>
              @if (filtrados().length === 0) {
                <div class="sem-resultado" role="status">
                  <p>Nenhum cliente com esses filtros</p>
                  <button type="button" class="botao" (click)="limparTudo()">Limpar filtros</button>
                </div>
              } @else {
                <div class="rolagem">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col"><span class="mv-somente-leitor">Logo</span></th>
                        @for (coluna of colunas; track coluna.chave) {
                          <th
                            scope="col"
                            [class.esconde-no-celular]="coluna.chave === 'telefone'"
                            [attr.aria-sort]="coluna.ordena ? ariaSortDa(coluna.chave) : null"
                          >
                            @if (coluna.ordena) {
                              <button
                                type="button"
                                class="ordenar"
                                [class.ordenada]="ariaSortDa(coluna.chave) !== 'none'"
                                (click)="ordenarPor(coluna.chave)"
                              >
                                {{ coluna.rotulo }}<span class="seta-ordem" aria-hidden="true">{{ setaDa(coluna.chave) }}</span>
                              </button>
                            } @else {
                              {{ coluna.rotulo }}
                            }
                          </th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (c of pagina().itens; track c.id) {
                        <tr
                          class="clicavel"
                          [class.inativo]="!c.ativo"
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
                            @if (desde(c); as quando) {
                              <span class="desde">{{ quando }}</span>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mv-paginacao [pagina]="pagina()" (ir)="indiceDaPagina.set($event)" />
              }
            </section>
          }
        }
      </div>
    }
  `,
  // As peças da barra (busca, chips, filtros ativos) vêm do padrão de listas; a tabela e os selos, da Plataforma.
  styleUrls: ['../frota/lista-de-onibus.scss', './plataforma.scss'],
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

  protected readonly busca = signal('');
  protected readonly selecao = signal<Selecao>({});
  protected readonly ordem = signal<{ coluna: Coluna; direcao: Direcao }>({ coluna: 'nome', direcao: 'asc' });
  protected readonly indiceDaPagina = signal(0);

  protected readonly colunas: { chave: Coluna | 'telefone'; rotulo: string; ordena: boolean }[] = [
    { chave: 'nome', rotulo: 'Nome', ordena: true },
    { chave: 'sigla', rotulo: 'Sigla', ordena: true },
    { chave: 'telefone', rotulo: 'Telefone para dúvidas', ordena: false },
    { chave: 'situacao', rotulo: 'Situação', ordena: true },
  ];

  /** Chip Situação (RN-2); o chip Plano entra na 050e. */
  private readonly filtros: DefinicaoDeFiltro<Cliente>[] = [
    {
      chave: 'situacao',
      rotulo: 'Situação',
      opcoes: [
        { valor: 'ativo', rotulo: 'Ativo' },
        { valor: 'inativo', rotulo: 'Inativo' },
      ],
      valoresDo: (c) => [c.ativo ? 'ativo' : 'inativo'],
    },
  ];

  /** Nome ou sigla por trecho, sem diferenciar maiúsculas, minúsculas e acentos (RN-2). */
  private readonly buscados = computed(() => buscar(this.clientes(), this.busca(), (c) => [c.nome, c.sigla]));
  protected readonly filtrados = computed(() => filtrar(this.buscados(), this.filtros, this.selecao()));

  protected readonly chips = computed(() =>
    this.filtros.map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map(
        (o): OpcaoComContagem => ({
          ...o,
          quantidade: contarOpcao(this.buscados(), this.filtros, this.selecao(), f.chave, o.valor),
        }),
      ),
    })),
  );

  protected readonly filtrosAtivos = computed(() =>
    this.filtros
      .filter((f) => (this.selecao()[f.chave] ?? []).length > 0)
      .map((f) => ({
        chave: f.chave,
        texto: `${f.rotulo}: ${f.opcoes
          .filter((o) => this.selecao()[f.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      })),
  );
  private readonly temBuscaOuFiltro = computed(
    () => this.busca().trim() !== '' || quantosFiltrosAtivos(this.selecao()) > 0,
  );

  /** "8 clientes" ou, com busca ou filtro, "1 cliente de 8" (RN-2). */
  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    const texto = `${n} ${n === 1 ? 'cliente' : 'clientes'}`;
    return this.temBuscaOuFiltro() ? `${texto} de ${this.clientes().length}` : texto;
  });

  /** Ordena pela coluna; no empate, pelo nome (RN-2). */
  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const ordenados = ordenar(this.filtrados(), (c) => valorDaColuna(c, coluna), direcao, (c) => c.nome);
    return paginar(ordenados, this.indiceDaPagina(), POR_PAGINA);
  });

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

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.indiceDaPagina.set(0);
  }

  protected marcar(chave: string, valores: string[]): void {
    this.selecao.set({ ...this.selecao(), [chave]: valores });
    this.indiceDaPagina.set(0);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.selecao.set({});
    this.indiceDaPagina.set(0);
  }

  protected ordenarPor(coluna: Coluna | 'telefone'): void {
    if (coluna === 'telefone') {
      return;
    }
    const atual = this.ordem();
    this.ordem.set({ coluna, direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc' });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: Coluna | 'telefone'): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: Coluna | 'telefone'): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  /** "desde 28/10/2026" no inativo (RN-2). */
  protected desde(c: Cliente): string | null {
    return !c.ativo && c.inativoDesde ? `desde ${data(c.inativoDesde)}` : null;
  }

  protected abrir(cliente: Cliente): void {
    void this.router.navigate(['/plataforma/clientes', cliente.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

function valorDaColuna(c: Cliente, coluna: Coluna): string {
  switch (coluna) {
    case 'nome':
      return c.nome;
    case 'sigla':
      return c.sigla;
    case 'situacao':
      // Ativo antes de Inativo.
      return c.ativo ? '0' : '1';
  }
}
