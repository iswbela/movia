import { Component, computed, input, signal } from '@angular/core';

import { Marca } from '../inicio-api';

/** A faixa vai das 04h de hoje à 01h de amanhã (design A1 e prompts-design B4). */
const INICIO_MIN = 4 * 60;
const DURACAO_MIN = 21 * 60;
/** Os marcos do design, cada um na sua hora (o 01h é o fim da faixa). */
const MARCOS = ['04h', '08h', '12h', '16h', '20h', '01h'];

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
 * prevista, com a cor da severidade (verde, azul, cinza mais baixa ou vermelha), e a marca "agora ·
 * HH:MM" pela hora da resposta, que some fora da faixa (RN-8). Viagens do mesmo horário se empilham,
 * 6 px acima da anterior. Ao passar o mouse numa barra, um balão mostra o nº da viagem, a
 * hora e a situação.
 */
@Component({
  selector: 'mv-linha-do-tempo',
  template: `
    <div class="faixa" role="img" [attr.aria-label]="descricao()" (mouseleave)="ativa.set(null)">
      @for (b of barras(); track $index) {
        <span
          class="barra"
          [class]="'barra sev-' + b.severidade"
          [class.ativa]="ativa() === $index"
          [style.left.%]="b.esquerda"
          [style.bottom.px]="b.pilha * 6"
          (mouseenter)="ativa.set($index)"
        ></span>
      }
      @if (agora(); as a) {
        <span class="agora" [style.left.%]="a.esquerda">
          <span class="rotulo-agora">agora · {{ a.hora }}</span>
        </span>
      }
      @if (balao(); as b) {
        <span
          class="balao"
          [class.no-comeco]="b.esquerda < 12"
          [class.no-fim]="b.esquerda > 88"
          [style.left.%]="b.esquerda"
          [style.bottom.px]="b.pilha * 6 + 30"
          >{{ b.texto }}</span
        >
      }
    </div>
    <div class="marcos" aria-hidden="true">
      @for (m of marcos; track m.rotulo) {
        <span [style.left.%]="m.esquerda" [class.fim]="$last" [class.comeco]="$first">{{
          m.rotulo
        }}</span>
      }
    </div>
    <p class="legenda">
      Barras vermelhas: viagens com atraso acima da tolerância. Toque em qualquer número para ver a
      lista.
    </p>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 12px;
    }
    .faixa {
      position: relative;
      height: 56px;
      margin-top: 14px;
    }
    .faixa::before {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      border-radius: 2px;
      background: #eceae9;
    }
    .barra {
      position: absolute;
      bottom: 0;
      width: 5px;
      height: 22px;
      margin-left: -2px;
      border-radius: 3px;
      cursor: default;
    }
    .barra.ativa {
      outline: 2px solid var(--mv-lista-grafite);
      outline-offset: 1px;
    }
    .sev-POSITIVO {
      background: var(--mv-viagem-barra-verde);
    }
    .sev-INFORMATIVO {
      background: var(--mv-viagem-barra-azul);
    }
    .sev-NEUTRO {
      height: 14px;
      background: var(--mv-viagem-barra-cinza);
    }
    .sev-BLOQUEANTE,
    .sev-CRITICO {
      background: var(--mv-viagem-barra-vermelha);
    }
    .agora {
      position: absolute;
      top: 0;
      bottom: -6px;
      width: 2px;
      margin-left: -1px;
      border-radius: 2px;
      background: #ec3013;
    }
    .rotulo-agora {
      position: absolute;
      top: -4px;
      left: 8px;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
      background: #ffe5df;
      color: #ae1800;
      font: 700 12px/1.4 var(--mv-fonte);
    }
    .balao {
      position: absolute;
      z-index: 1;
      transform: translateX(-50%);
      padding: 4px 10px;
      border-radius: 8px;
      white-space: nowrap;
      pointer-events: none;
      background: var(--mv-lista-grafite);
      color: #ffffff;
      font: 600 12px/1.4 var(--mv-fonte);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
    }
    .balao.no-comeco {
      transform: translateX(-8px);
    }
    .balao.no-fim {
      transform: translateX(calc(-100% + 8px));
    }
    .marcos {
      position: relative;
      height: 18px;
      margin-top: 8px;
      font: 400 13px/1 var(--mv-fonte);
      color: #9b9797;
    }
    .marcos span {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
    }
    .marcos span.comeco {
      transform: none;
    }
    .marcos span.fim {
      transform: translateX(-100%);
    }
    .legenda {
      margin: 6px 0 0;
      font: 400 13px/1.4 var(--mv-fonte);
      color: #9b9797;
    }
  `,
})
export class LinhaDoTempo {
  readonly marcas = input.required<readonly Marca[]>();
  /** Instante ISO da resposta (`atualizadoEm`). */
  readonly atualizadoEm = input.required<string>();
  protected readonly marcos = MARCOS.map((rotulo) => ({
    rotulo,
    esquerda: (posicaoNaFaixa(rotulo.replace('h', ':00')) ?? 0) * 100,
  }));
  /** A barra com o mouse em cima (índice em `barras`). */
  protected readonly ativa = signal<number | null>(null);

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

  protected readonly balao = computed(() => {
    const i = this.ativa();
    return i === null ? null : (this.barras()[i] ?? null);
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
