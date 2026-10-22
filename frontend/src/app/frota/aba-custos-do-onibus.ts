import { Component, computed, inject, input, output } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import { ManutencaoDoOnibus } from '../manutencao/manutencao';
import { custosDaOficina } from './problemas-e-consertos';

/**
 * A aba Custos da ficha do ônibus (demanda 042, RN-17): só a oficina, com o mês anterior (fechado) e o ano
 * até ele, a partir da manutenção do ônibus que a ficha já carrega (sem rota nova). Diesel e custo por km
 * entram quando o sistema registrar o abastecimento.
 */
@Component({
  selector: 'mv-aba-custos-do-onibus',
  template: `
    @switch (estado()) {
      @case ('carregando') {
        <div class="esqueleto" aria-busy="true" aria-label="Carregando os custos">
          <span class="barra curta"></span>
          <span class="barra"></span>
        </div>
      }
      @case ('erro') {
        <div class="erro" role="alert">
          <p>Não foi possível carregar. Verifique sua conexão e tente de novo.</p>
          <button type="button" class="tentar" (click)="tentarDeNovo.emit()">Tentar de novo</button>
        </div>
      }
      @default {
        @if (custos(); as c) {
          <div class="titulo-da-aba">
            <h2>{{ c.titulo }}</h2>
            <span class="subtitulo">{{ c.subtitulo }}</span>
          </div>
          <div class="quadros">
            <div class="quadro">
              <span class="rotulo">Oficina no mês</span>
              <span class="valor">{{ c.noMes }}</span>
              <span class="apoio">{{ c.apoioDoMes }}</span>
            </div>
            <div class="quadro">
              <span class="rotulo">Oficina no ano</span>
              <span class="valor">{{ c.noAno }}</span>
              <span class="apoio">{{ c.apoioDoAno }}</span>
            </div>
          </div>
          <span class="nota">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8h.01M11 12h1v5h1" />
            </svg>
            Diesel e custo por km entram quando o sistema registrar o abastecimento.
          </span>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      font: 400 14px/1.5 var(--mv-fonte);
      color: var(--mv-texto);
    }

    .titulo-da-aba {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }

    h2 {
      margin: 0;
      font: 600 18px/1.3 var(--mv-fonte);
    }

    .subtitulo,
    .apoio,
    .nota {
      font-size: 13px;
      color: var(--mv-texto-apoio);
    }

    .quadros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
    }

    .quadro {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 18px 20px;
      border: 1px solid var(--mv-pc-quadro-borda);
      border-radius: 16px;
    }

    .rotulo {
      font-weight: 500;
      color: var(--mv-texto-apoio);
    }

    .valor {
      font-size: 28px;
      font-weight: 600;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }

    .nota {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .esqueleto {
      display: flex;
      flex-direction: column;
      gap: 10px;

      .barra {
        display: block;
        height: 96px;
        border-radius: 16px;
        background: var(--mv-lista-esqueleto);

        &.curta {
          width: 40%;
          height: 24px;
        }
      }
    }

    .erro {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;

      p {
        margin: 0;
        color: var(--mv-texto-secundario);
      }
    }

    .tentar {
      height: 40px;
      padding: 0 14px;
      border: 1px solid var(--mv-borda);
      border-radius: 10px;
      background: var(--mv-cor-branco);
      font: 500 14px/1 var(--mv-fonte);
      color: var(--mv-texto);
      cursor: pointer;
    }
  `,
})
export class AbaCustosDoOnibus {
  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly manutencao = input<ManutencaoDoOnibus | null>(null);
  readonly tentarDeNovo = output<void>();

  private readonly relogio = inject(Relogio);

  protected readonly custos = computed(() => {
    const m = this.manutencao();
    return m ? custosDaOficina(m, this.relogio.agora()) : null;
  });
}
