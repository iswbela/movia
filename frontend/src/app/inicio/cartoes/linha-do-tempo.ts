import { Component, computed, input } from '@angular/core';

import { Marca } from '../inicio-api';

/** A faixa vai das 04h de hoje à 01h de amanhã (design A1 e prompts-design B4). */
const INICIO_MIN = 4 * 60;
const DURACAO_MIN = 21 * 60;
const MARCOS = ['04h', '08h', '12h', '16h', '20h', '00h'];

/** "05:10" vira a posição na faixa, de 0 a 1; fora da faixa, null. Depois da meia-noite conta no dia seguinte. */
export function posicaoNaFaixa(hora: string): number | null {
  const [h, m] = hora.split(':').map(Number);
  let minutos = h * 60 + m;
  if (minutos < INICIO_MIN) {
    minutos += 24 * 60;
  }
  const p = (minutos - INICIO_MIN) / DURACAO_MIN;
  return p >= 0 && p <= 1 ? p : null;
}

/** "HH:mm" de um instante ISO, no horário de Brasília. */
export function horaEmBrasilia(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

/**
 * Linha do tempo do cartão "Viagens de hoje" (018a, ADR-027): uma barra por viagem na saída
 * prevista, com a cor da severidade (verde, azul, cinza ou vermelha), e a marca "agora · HH:MM" pela
 * hora da resposta, que some fora da faixa (RN-8).
 */
@Component({
  selector: 'mv-linha-do-tempo',
  template: `
    <div class="faixa" role="img" [attr.aria-label]="descricao()">
      @for (b of barras(); track $index) {
        <span
          class="barra"
          [class]="'barra sev-' + b.severidade"
          [style.left.%]="b.esquerda"
          [style.bottom.px]="b.pilha * 6"
          [attr.title]="b.texto"
        ></span>
      }
      @if (agora(); as a) {
        <span class="agora" [style.left.%]="a.esquerda">
          <span class="rotulo-agora">agora · {{ a.hora }}</span>
        </span>
      }
    </div>
    <div class="marcos" aria-hidden="true">
      @for (m of marcos; track m) {
        <span>{{ m }}</span>
      }
    </div>
    <p class="legenda">Barras vermelhas: viagens com atraso acima da tolerância.</p>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 16px;
    }
    .faixa {
      position: relative;
      height: 64px;
      margin-top: 22px;
      border-bottom: 2px solid var(--mv-lista-divisor);
    }
    .barra {
      position: absolute;
      bottom: 0;
      width: 4px;
      height: 18px;
      margin-left: -2px;
      border-radius: 2px;
    }
    .sev-POSITIVO {
      background: var(--mv-viagem-barra-verde);
    }
    .sev-INFORMATIVO {
      background: var(--mv-viagem-barra-azul);
    }
    .sev-NEUTRO {
      background: var(--mv-viagem-barra-cinza);
    }
    .sev-BLOQUEANTE,
    .sev-CRITICO {
      background: var(--mv-viagem-barra-vermelha);
    }
    .agora {
      position: absolute;
      top: -6px;
      bottom: -4px;
      width: 2px;
      background: var(--mv-lista-grafite);
    }
    .rotulo-agora {
      position: absolute;
      top: -20px;
      left: 4px;
      white-space: nowrap;
      font: 600 14px/1 var(--mv-fonte);
      color: var(--mv-lista-grafite);
    }
    .marcos {
      display: flex;
      justify-content: space-between;
      margin-top: 6px;
      font: 400 14px/1 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .legenda {
      margin: 10px 0 0;
      font: 400 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
  `,
})
export class LinhaDoTempo {
  readonly marcas = input.required<readonly Marca[]>();
  /** Instante ISO da resposta (`atualizadoEm`). */
  readonly atualizadoEm = input.required<string>();
  protected readonly marcos = MARCOS;

  protected readonly barras = computed(() => {
    const pilhas = new Map<string, number>();
    return this.marcas()
      .map((m) => ({ m, p: posicaoNaFaixa(m.hora) }))
      .filter((x): x is { m: Marca; p: number } => x.p !== null)
      .map(({ m, p }) => {
        const pilha = pilhas.get(m.hora) ?? 0;
        pilhas.set(m.hora, pilha + 1);
        return { severidade: m.severidade, texto: m.texto, esquerda: p * 100, pilha };
      });
  });

  protected readonly agora = computed(() => {
    const hora = horaEmBrasilia(this.atualizadoEm());
    const p = posicaoNaFaixa(hora);
    return p === null ? null : { hora, esquerda: p * 100 };
  });

  protected readonly descricao = computed(
    () => `Linha do tempo de hoje, das 04h à 01h: ${this.marcas().length} viagens`,
  );
}
