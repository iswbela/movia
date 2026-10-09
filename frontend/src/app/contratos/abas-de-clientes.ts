import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Abas "Contratos" e "Linhas" no alto de Cadastros › Clientes e linhas (014b), cada uma com o seu
 * endereço.
 */
@Component({
  selector: 'mv-abas-de-clientes',
  imports: [RouterLink],
  template: `
    <nav class="abas" aria-label="Clientes e linhas">
      <a
        class="aba"
        routerLink="/cadastros/clientes"
        [class.atual]="atual() === 'contratos'"
        [attr.aria-current]="atual() === 'contratos' ? 'page' : null"
        >Contratos</a
      >
      <a
        class="aba"
        routerLink="/cadastros/linhas"
        [class.atual]="atual() === 'linhas'"
        [attr.aria-current]="atual() === 'linhas' ? 'page' : null"
        >Linhas</a
      >
    </nav>
  `,
  styles: `
    .abas {
      display: inline-flex;
      padding: 4px;
      border-radius: 999px;
      background: var(--mv-cor-branco);
      box-shadow: var(--mv-sombra-secao);
    }
    .aba {
      padding: 9px 18px;
      border-radius: 999px;
      color: var(--mv-lista-secundario);
      font: 700 14px/1.2 var(--mv-fonte);
      text-decoration: none;
    }
    .aba.atual {
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
    }
    .aba:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class AbasDeClientes {
  readonly atual = input.required<'contratos' | 'linhas'>();
}
