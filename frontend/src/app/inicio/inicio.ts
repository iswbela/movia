import { Component, OnInit, inject } from '@angular/core';

import { SessaoService } from '../nucleo/sessao';

/**
 * Início provisório, dentro da casca (RN-8 da demanda 004): só "Início", sem número nem dado
 * inventado, até a Home (demanda 015).
 */
@Component({
  selector: 'mv-inicio',
  template: `<h1>Início</h1>`,
  styles: `
    h1 {
      margin: 0;
      font: 600 26px/1.15 var(--mv-fonte);
      letter-spacing: -0.02em;
      color: var(--mv-texto);
    }
  `,
})
export class Inicio implements OnInit {
  private readonly sessao = inject(SessaoService);

  ngOnInit(): void {
    // Dados iniciais da empresa: também confere a sessão ao abrir a página.
    this.sessao.carregarInicio().subscribe({ error: () => undefined });
  }
}
