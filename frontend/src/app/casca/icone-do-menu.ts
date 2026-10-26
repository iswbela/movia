import { Component, input } from '@angular/core';

import { Icone } from './menu';

/** Ícones de 20 px do menu lateral, com o traço do design (Ônibus a Usuários: Ficha-nova, 042). */
@Component({
  selector: 'mv-icone-do-menu',
  template: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      @switch (nome()) {
        @case ('inicio') {
          <path d="M3 11 12 3l9 8" />
          <path d="M5 10v10h5v-6h4v6h5V10" />
        }
        @case ('operacao') {
          <rect x="4" y="5" width="16" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M4 10h16" />
        }
        @case ('viagens') {
          <path d="M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
          <circle cx="7" cy="18" r="2" />
          <path d="M9 18h5" />
          <circle cx="16" cy="18" r="2" />
        }
        @case ('mapa') {
          <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        }
        @case ('alertas') {
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4M12 17h.01" />
        }
        @case ('onibus') {
          <rect x="4" y="3" width="16" height="15" rx="3" />
          <path d="M4 11h16M8 21v-3M16 21v-3" />
        }
        @case ('manutencao') {
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z" />
        }
        @case ('motoristas') {
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
        }
        @case ('ponto') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        }
        @case ('clientes') {
          <path d="M3 21h18M5 21V7l7-4 7 4v14" />
          <path d="M9 21v-4h6v4M9 10h.01M15 10h.01M9 14h.01M15 14h.01" />
        }
        @case ('usuarios') {
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a7 7 0 0 1 14 0v1" />
        }
        @case ('financeiro') {
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M3 10h18M15 15h2" />
        }
        @case ('relatorios') {
          <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />
        }
        @case ('configuracoes') {
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
        }
        @case ('plataforma') {
          <path d="M3 21h18M5 21V7l7-4 7 4v14" />
          <path d="M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-3h4v3" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
  `,
})
export class IconeDoMenu {
  readonly nome = input.required<Icone>();
}
