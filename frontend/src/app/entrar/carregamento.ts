import { Component, input, output } from '@angular/core';

/**
 * Tela de espera (design 2a) enquanto os dados iniciais da empresa carregam, sem atraso
 * artificial. Em erro, oferece "Tentar de novo" e "Sair" (CA-21 da demanda 002).
 */
@Component({
  selector: 'mv-carregamento',
  template: `
    <div class="veu" role="status" aria-live="polite">
      @if (falhou()) {
        <div class="erro">
          <img class="icone" src="imagens/movia-icone.png" alt="Movia" />
          <p class="texto">Não foi possível carregar {{ empresa() }}.</p>
          <div class="acoes">
            <button type="button" class="secundario" (click)="sair.emit()">Sair</button>
            <button type="button" class="principal" (click)="tentarDeNovo.emit()">Tentar de novo</button>
          </div>
        </div>
      } @else {
        <img class="icone pulsando" src="imagens/movia-icone.png" alt="Movia" />
        <div class="barra" aria-hidden="true"><div class="progresso"></div></div>
        <p class="texto">Carregando {{ empresa() }}…</p>
      }
    </div>
  `,
  styles: `
    .veu {
      position: fixed;
      inset: 0;
      z-index: 20;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 28px;
      background: var(--mv-veu-carregando);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
    }
    .icone {
      height: 48px;
      width: auto;
    }
    .pulsando {
      animation: mv-pulso 1.4s ease-in-out infinite;
    }
    .barra {
      width: 120px;
      height: 3px;
      border-radius: 3px;
      background: rgba(26, 32, 43, 0.1);
      overflow: hidden;
      position: relative;
    }
    .progresso {
      position: absolute;
      left: 0;
      top: 0;
      width: 35%;
      height: 100%;
      background: var(--mv-cor-marca);
      border-radius: 3px;
      animation: mv-carga 1.1s ease-in-out infinite;
    }
    .texto {
      margin: 0;
      font: 500 14px/1.4 var(--mv-fonte);
      color: var(--mv-texto-secundario);
    }
    .erro {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
    }
    .acoes {
      display: flex;
      gap: 12px;
    }
    button {
      height: 46px;
      padding: 0 24px;
      border-radius: var(--mv-raio);
      font: 600 15px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .principal {
      border: 0;
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
    }
    .principal:hover {
      background: var(--mv-cor-marca-hover);
    }
    .secundario {
      border: 1px solid var(--mv-borda);
      background: var(--mv-cor-branco);
      color: var(--mv-texto-secundario);
    }
    @keyframes mv-pulso {
      0%,
      100% {
        opacity: 1;
      }
      50% {
        opacity: 0.55;
      }
    }
    @keyframes mv-carga {
      0% {
        transform: translateX(-100%);
      }
      100% {
        transform: translateX(300%);
      }
    }
  `,
})
export class Carregamento {
  readonly empresa = input.required<string>();
  readonly falhou = input(false);
  readonly tentarDeNovo = output<void>();
  readonly sair = output<void>();
}
