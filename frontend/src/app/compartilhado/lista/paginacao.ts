import { Component, input, output } from '@angular/core';

import { Pagina } from './lista';

const MILHAR = new Intl.NumberFormat('pt-BR');

/**
 * Rodapé de paginação do padrão de listas: "Mostrando A–B de N", Anterior, Página X de Y, Próxima,
 * com separador de milhar.
 */
@Component({
  selector: 'mv-paginacao',
  template: `
    <nav class="rodape" aria-label="Paginação">
      <span class="mostrando">
        @if (pagina().total) {
          {{ prefixo() }}{{ numero(pagina().primeiro) }}–{{ numero(pagina().ultimo) }} de
          {{ numero(pagina().total) }}
        } @else {
          {{ textoDoVazio() }}
        }
      </span>
      <button
        type="button"
        [disabled]="pagina().indice === 0"
        (click)="ir.emit(pagina().indice - 1)"
      >
        ‹ Anterior
      </button>
      <span
        >Página {{ numero(pagina().indice + 1) }} de
        {{ numero(pagina().quantidadeDePaginas) }}</span
      >
      <button
        type="button"
        [disabled]="pagina().indice >= pagina().quantidadeDePaginas - 1"
        (click)="ir.emit(pagina().indice + 1)"
      >
        Próxima ›
      </button>
    </nav>
  `,
  styles: `
    .rodape {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding: 14px 20px;
      border-top: 1px solid var(--mv-lista-divisor);
      font: 400 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .mostrando {
      margin-right: auto;
    }
    button {
      padding: 7px 12px;
      border: 0;
      border-radius: 999px;
      background: var(--mv-casca-fundo);
      color: var(--mv-lista-texto);
      font: 600 14px/1 var(--mv-fonte);
      cursor: pointer;
    }
    button:disabled {
      color: var(--mv-lista-desabilitado);
      cursor: default;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class Paginacao<T> {
  readonly pagina = input.required<Pagina<T>>();
  /** O começo do texto: "Mostrando " no padrão; Viagens usa "" ("1–20 de 282", 032a). */
  readonly prefixo = input('Mostrando ');
  /** Sem itens: "Nada para mostrar" no padrão; Viagens usa "0 viagens" (032a). */
  readonly textoDoVazio = input('Nada para mostrar');
  readonly ir = output<number>();

  /** Com o separador de milhar: "de 1.362". */
  protected numero(n: number): string {
    return MILHAR.format(n);
  }
}
