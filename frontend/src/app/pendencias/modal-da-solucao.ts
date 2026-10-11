import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { EscolhaDoResponsavel } from './escolha-do-responsavel';
import { Escolha, Pendencia, local, noComeco, problemaDaApi } from './pendencia';
import {
  Aplicada,
  Escolhas,
  NADA_MARCADO,
  Solucao,
  SolucaoService,
  escolhasIniciais,
  falhaAoAplicar,
  temOpcao,
  viagensDoPedido,
} from './solucao';
import { SolucaoAplicada } from './solucao-aplicada';
import { SolucaoSugerida } from './solucao-sugerida';

/**
 * "Ver solução sugerida" no painel de um aviso aberto (016c, RN-1): a mesma solução do fechamento do
 * "Avisar um problema", com "Quem cuida?" e o prazo do aviso. "Resolver agora" troca quem cuida se mudou,
 * com a versão que o painel mostrava, e faz o que está marcado, numa transação. Fecha com o que foi feito.
 */
@Component({
  selector: 'mv-modal-da-solucao',
  imports: [EscolhaDoResponsavel, SolucaoSugerida, SolucaoAplicada],
  template: `
    <div class="modal" role="document">
      <header class="cabeca">
        <span class="rotulo-do-modal">{{ titulo }}</span>
        <h2 id="mv-titulo-da-solucao-do-aviso">
          {{ aplicada() ? 'Solução aplicada' : 'Solução sugerida' }}
        </h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">×</button>
      </header>

      @if (aplicada(); as r) {
        <mv-solucao-aplicada [aplicada]="r" />
      } @else {
        <mv-solucao-sugerida
          [estado]="estado()"
          [solucao]="solucao()"
          [escolhas]="escolhas()"
          (mudou)="escolhas.set($event)"
          (tentarDeNovo)="carregar()"
        />
        @for (v of [versaoDaEscolha()]; track v) {
          <mv-escolha-do-responsavel
            [inicial]="escolha()"
            [erros]="erros()"
            (mudou)="escolha.set($event)"
          />
        }
        @if (falha(); as mensagem) {
          <p class="falha" role="alert">{{ mensagem }}</p>
        }
      }

      <div class="acoes">
        <button type="button" [class]="podeResolver() ? 'secundario' : 'principal'" (click)="fechar()">
          Fechar
        </button>
        @if (podeResolver()) {
          <button
            type="button"
            class="principal"
            [disabled]="enviando() || !algoMarcado()"
            (click)="resolverAgora()"
          >
            {{ enviando() ? 'Aplicando…' : 'Resolver agora' }}
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './modal-avisar.scss',
})
export class ModalDaSolucao implements OnInit {
  protected readonly pendencia = inject<Pendencia>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<Aplicada>>(DialogRef);
  private readonly servico = inject(SolucaoService);

  protected readonly titulo = `${noComeco(this.pendencia.alvo.rotulo)} · ${this.pendencia.nomeDaCategoria}`;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly solucao = signal<Solucao | null>(null);
  protected readonly escolhas = signal<Escolhas>(NADA_MARCADO);
  protected readonly escolha = signal<Escolha>(this.escolhaAtual());
  protected readonly versaoDaEscolha = signal(0);
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly aplicada = signal<Aplicada | null>(null);

  protected readonly podeResolver = computed(() => {
    const s = this.solucao();
    return !this.aplicada() && this.estado() === 'pronto' && !!s && temOpcao(s);
  });
  protected readonly algoMarcado = computed(() => this.escolhas().trocar || this.escolhas().abrirConserto);

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.doAviso(this.pendencia.id).subscribe({
      next: (s) => {
        this.solucao.set(s);
        this.escolhas.set(escolhasIniciais(s));
        if (s.prazoSugerido && !this.escolha().prazo) {
          this.escolha.set({ ...this.escolha(), prazo: s.prazoSugerido });
          this.versaoDaEscolha.update((v) => v + 1);
        }
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) => {
        this.solucao.set(null);
        this.escolhas.set(NADA_MARCADO);
        this.estado.set('erro');
        if (e.status === 409) {
          this.falha.set(problemaDaApi(e).title ?? null);
        }
      },
    });
  }

  protected resolverAgora(): void {
    const s = this.solucao();
    if (!s || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const escolhas = this.escolhas();
    const escolha = this.escolha();
    const mudou = JSON.stringify(escolha) !== JSON.stringify(this.escolhaAtual());
    this.servico
      .aplicar({
        pendenciaId: this.pendencia.id,
        quemCuida: mudou ? { versao: this.pendencia.versao, ...escolha } : null,
        ...escolhas,
        viagens: escolhas.trocar ? viagensDoPedido(s) : [],
      })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          this.aplicada.set(r);
          if (r.motoristas.length + r.clientes.length === 0) {
            this.dialogo.close(r);
          }
        },
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && problema.erros) {
            this.erros.set(problema.erros);
          }
          this.falha.set(falhaAoAplicar(e));
          if (e.status === 409) {
            this.carregar();
          }
        },
      });
  }

  protected fechar(): void {
    this.dialogo.close(this.aplicada() ?? undefined);
  }

  /** Quem cuida hoje, como a escolha da tela. */
  private escolhaAtual(): Escolha {
    const p = this.pendencia;
    return {
      eu: false,
      papel: p.responsavel.papel,
      pessoaId: p.responsavel.pessoaId,
      prazo: p.prazo ? local(new Date(p.prazo)) : null,
    };
  }
}
