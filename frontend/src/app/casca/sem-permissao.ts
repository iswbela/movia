import { Component, computed, inject, output } from '@angular/core';
import { Router } from '@angular/router';

import { FORA_DO_PLANO, funcionalidadeDaTela } from '../nucleo/funcionalidades';
import { SessaoService } from '../nucleo/sessao';

/**
 * Estado "sem permissão" (RN-25 da demanda 002): perfis sem acesso à gestão o veem no lugar da
 * casca, sem menu, com o botão "Sair". O texto não indica nenhuma pessoa da empresa (P-4 da 007).
 * Na tela de uma funcionalidade que o plano do cliente não libera, diz isso (050e, RN-14).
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
        @if (foraDoPlano()) {
          <h1>{{ textos.titulo }}</h1>
          <p class="ajuda">{{ textos.ajuda }}</p>
        } @else {
          <h1>Acesso não autorizado</h1>
          <p>Seu perfil não tem permissão para acessar esta área.</p>
          <p class="ajuda">Se você acha que deveria ter acesso, fale com o suporte Movia para revisar suas permissões.</p>
        }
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
      margin: 0 0 8px;
      font: 400 15px/1.5 var(--mv-fonte);
      color: var(--mv-texto-apoio);
    }
    .ajuda {
      margin-bottom: 24px;
      font-size: 14px;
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
  private readonly sessao = inject(SessaoService);
  private readonly router = inject(Router);

  readonly sair = output<void>();

  protected readonly textos = FORA_DO_PLANO;

  /** A tela é de uma funcionalidade fora do plano do cliente, para quem entra na gestão (050e, RN-14). */
  protected readonly foraDoPlano = computed(() => {
    if (!this.sessao.sessao()?.perfil?.acessaGestao) {
      return false;
    }
    const funcionalidade = funcionalidadeDaTela(this.router.url);
    return !!funcionalidade && !this.sessao.noPlano(funcionalidade);
  });
}
