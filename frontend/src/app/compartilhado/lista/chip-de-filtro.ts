import { A11yModule } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, computed, input, output, signal } from '@angular/core';

import { normalizar } from '../texto';

const MILHAR = new Intl.NumberFormat('pt-BR');

export interface OpcaoComContagem {
  valor: string;
  rotulo: string;
  quantidade: number;
}

/**
 * Chip de filtro com menu de seleção múltipla (design Cadastros-Onibus, padrão do sistema):
 * busca dentro do menu, caixas de seleção com a contagem de cada opção, "Limpar" e "Pronto".
 * Fecha ao clicar fora ou com Esc.
 */
@Component({
  selector: 'mv-chip-de-filtro',
  imports: [A11yModule, CdkOverlayOrigin, CdkConnectedOverlay],
  template: `
    <button
      type="button"
      class="chip"
      [class.com-selecao]="selecionados().length > 0"
      [class.aberto]="aberto()"
      cdkOverlayOrigin
      #origem="cdkOverlayOrigin"
      [attr.aria-expanded]="aberto()"
      aria-haspopup="dialog"
      (click)="alternar()"
    >
      {{ rotulo() }}
      @if (selecionados().length > 0) {
        <span class="quantos">{{ selecionados().length }}</span>
      }
      <span class="seta" aria-hidden="true">▾</span>
    </button>

    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origem"
      [cdkConnectedOverlayOpen]="aberto()"
      [cdkConnectedOverlayPositions]="posicoes"
      [cdkConnectedOverlayHasBackdrop]="true"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="fechar()"
      (detach)="fechar()"
      (overlayKeydown)="teclou($event)"
    >
      <div
        class="menu"
        role="dialog"
        [attr.aria-label]="'Filtro ' + rotulo()"
        cdkTrapFocus
        [cdkTrapFocusAutoCapture]="true"
      >
        <input
          type="search"
          class="busca"
          [placeholder]="'Buscar ' + rotulo().toLowerCase()"
          [attr.aria-label]="'Buscar ' + rotulo().toLowerCase()"
          [value]="busca()"
          (input)="busca.set($any($event.target).value)"
          cdkFocusInitial
        />
        <div class="opcoes">
          @for (opcao of visiveis(); track opcao.valor) {
            <label class="opcao">
              <input
                type="checkbox"
                [checked]="selecionados().includes(opcao.valor)"
                (change)="alternarOpcao(opcao.valor)"
              />
              <span class="caixa" aria-hidden="true">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M2.5 6.2l2.3 2.3 4.7-5" />
                </svg>
              </span>
              <span class="rotulo-opcao">{{ opcao.rotulo }}</span>
              <span class="quantidade">{{ milhar(opcao.quantidade) }}</span>
            </label>
          } @empty {
            <p class="nada">Nada encontrado.</p>
          }
        </div>
        <div class="acoes">
          <button type="button" class="limpar" (click)="mudou.emit([])">Limpar</button>
          <button type="button" class="pronto" (click)="fechar()">Pronto</button>
        </div>
      </div>
    </ng-template>
  `,
  styleUrl: './chip-de-filtro.scss',
})
export class ChipDeFiltro {
  /** Com o separador de milhar: "1.366" (Viagens, 032a). */
  protected readonly milhar = (n: number) => MILHAR.format(n);
  readonly rotulo = input.required<string>();
  readonly opcoes = input.required<readonly OpcaoComContagem[]>();
  readonly selecionados = input.required<readonly string[]>();
  readonly mudou = output<string[]>();

  protected readonly aberto = signal(false);
  protected readonly busca = signal('');
  protected readonly posicoes: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
  ];

  protected readonly visiveis = computed(() => {
    const termo = normalizar(this.busca());
    return this.opcoes().filter((o) => !termo || normalizar(o.rotulo).includes(termo));
  });

  protected alternar(): void {
    if (this.aberto()) {
      this.fechar();
    } else {
      this.busca.set('');
      this.aberto.set(true);
    }
  }

  protected fechar(): void {
    this.aberto.set(false);
  }

  protected teclou(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.fechar();
    }
  }

  protected alternarOpcao(valor: string): void {
    const atuais = this.selecionados();
    this.mudou.emit(
      atuais.includes(valor) ? atuais.filter((v) => v !== valor) : [...atuais, valor],
    );
  }
}
