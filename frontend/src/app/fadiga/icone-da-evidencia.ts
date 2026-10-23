import { Component, input } from '@angular/core';

import { Evidencia } from './fadiga-api';

/** O ícone de cada evidência da Fadiga (045c, RN-7), em traço, na cor do texto. */
@Component({
  selector: 'mv-icone-da-evidencia',
  template: `
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (evidencia()) {
        @case ('cabine') {
          <rect x="3" y="6" width="12" height="12" rx="1.5" />
          <path d="M15 10.5 21 7v10l-6-3.5" />
        }
        @case ('frontal') {
          <path d="M8 3 4 21M16 3l4 18M12 4v2M12 10v3M12 17v3" />
        }
        @case ('mapa') {
          <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        }
        @case ('velocidade') {
          <path d="M3 3v18h18M7 14l4-4 3 3 5-6" />
        }
        @default {
          <rect x="4" y="5" width="16" height="15" rx="1.5" />
          <path d="M8 3v4M16 3v4M4 10h16" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 15px;
      height: 15px;
      flex: none;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class IconeDaEvidencia {
  readonly evidencia = input.required<Evidencia>();
}
