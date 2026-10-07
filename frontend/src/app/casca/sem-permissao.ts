import { Component, input, output } from '@angular/core';

/**
 * Estado "sem permissão" (RN-25 da demanda 002): perfis sem acesso à gestão o veem no lugar da
 * casca, sem menu, com o nome de quem procurar e o botão "Sair".
 */
@Component({
  selector: 'mv-sem-permissao',
  template: `
    <main class="fundo">
      <section class="cartao" role="alert">
        <img class="logo" src="imagens/movia-logo.png" alt="Movia" />
        <span class="icone" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </span>
        <h1>Sem permissão</h1>
        <p>
          Seu perfil não tem acesso a esta área.
          @if (contato()) {
            Fale com {{ contato() }}.
          } @else {
            Fale com o suporte Movia.
          }
        </p>
        <button type="button" (click)="sair.emit()">Sair</button>
      </section>
    </main>
  `,
  styles: `
    .fundo {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: var(--mv-fundo);
    }
    .cartao {
      width: 480px;
      max-width: 100%;
      padding: 32px;
      background: var(--mv-cor-branco);
      border-radius: var(--mv-raio-cartao);
      text-align: center;
    }
    .logo {
      height: 28px;
      width: auto;
      margin-bottom: 24px;
    }
    .icone {
      width: 48px;
      height: 48px;
      margin: 0 auto 16px;
      border-radius: 50%;
      background: var(--mv-fundo-selo);
      color: var(--mv-texto-secundario);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    h1 {
      margin: 0 0 8px;
      font: 600 22px/1.25 var(--mv-fonte);
      color: var(--mv-texto);
    }
    p {
      margin: 0 0 24px;
      font: 400 15px/1.5 var(--mv-fonte);
      color: var(--mv-texto-apoio);
    }
    button {
      height: 46px;
      padding: 0 28px;
      border: 0;
      border-radius: var(--mv-raio);
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
      font: 600 15px/1 var(--mv-fonte);
      cursor: pointer;
    }
    button:hover {
      background: var(--mv-cor-marca-hover);
    }
  `,
})
export class SemPermissao {
  readonly contato = input<string | null>(null);
  readonly sair = output<void>();
}
