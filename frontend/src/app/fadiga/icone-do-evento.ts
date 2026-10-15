import { Component, input } from '@angular/core';

import { TipoDeEvento } from './fadiga-api';

/** O ícone de cada tipo de evento da Fadiga (045), em traço, na cor do texto. */
@Component({
  selector: 'mv-icone-do-evento',
  template: `
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (tipo()) {
        @case ('cochilo') {
          <path
            d="M3 12c2.5 3 5.5 4.5 9 4.5s6.5-1.5 9-4.5M6 15.5l-1.5 2M12 16.5V19M18 15.5l1.5 2"
          />
        }
        @case ('celular') {
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path d="M11 18h2" />
        }
        @case ('bocejo') {
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="15" rx="2.5" ry="3" />
          <path d="M8 9.5h2M14 9.5h2" />
        }
        @case ('freada') {
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M2 12h1.5M20.5 12H22" />
        }
        @default {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 18px;
      height: 18px;
      flex: none;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class IconeDoEvento {
  readonly tipo = input.required<TipoDeEvento>();
}
