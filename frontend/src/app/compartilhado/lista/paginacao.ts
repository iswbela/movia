import { Component, input, output } from '@angular/core';

import { Pagina } from './lista';

/** Rodapé de paginação do padrão de listas: "Mostrando A–B de N", Anterior, Página X de Y, Próxima. */
@Component({
  selector: 'mv-paginacao',
  template: `
    <nav class="rodape" aria-label="Paginação">
      <span class="mostrando">
        @if (pagina().total) {
          Mostrando {{ pagina().primeiro }}–{{ pagina().ultimo }} de {{ pagina().total }}
        } @else {
          Nada para mostrar
        }
      </span>
      <button
        type="button"
        [disabled]="pagina().indice === 0"
        (click)="ir.emit(pagina().indice - 1)"
      >
        ‹ Anterior
      </button>
      <span>Página {{ pagina().indice + 1 }} de {{ pagina().quantidadeDePaginas }}</span>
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
  readonly ir = output<number>();
}
