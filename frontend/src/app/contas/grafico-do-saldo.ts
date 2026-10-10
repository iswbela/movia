import { Component, computed, input } from '@angular/core';

import { reais } from '../contratos/contrato';
import { DiaDoSaldo } from './conta';

const LARGURA = 760;
const ALTURA = 220;
const MARGEM = { esquerda: 76, direita: 20, topo: 20, base: 30 };

/** "2026-10-08" vira "08/10". */
function diaMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** 250000 vira "R$ 250 mil"; -50000, "−R$ 50 mil". */
export function milReais(valor: number): string {
  const mil = Math.round(Math.abs(valor) / 1000).toLocaleString('pt-BR');
  return `${valor < 0 ? '−' : ''}R$ ${mil} mil`;
}

/** Um passo "redondo" para as linhas de grade: 50 mil, 100 mil... */
function passoDaGrade(amplitude: number): number {
  const bruto = amplitude / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const fator = [1, 2, 2.5, 5, 10].find((f) => f * potencia >= bruto) ?? 10;
  return fator * potencia;
}

/**
 * Gráfico simples do saldo previsto dia a dia (PROMPT-DESIGN B2), em SVG, sem biblioteca: uma linha em
 * degraus que parte do saldo de hoje e muda no dia de cada vencimento, com o menor saldo e o do último
 * dia marcados. Cada dia mostra o valor ao passar o mouse (título do SVG).
 */
@Component({
  selector: 'mv-grafico-do-saldo',
  template: `
    <svg
      class="grafico"
      [attr.viewBox]="'0 0 ' + largura + ' ' + altura"
      role="img"
      [attr.aria-label]="descricao()"
    >
      @for (g of grade(); track g.valor) {
        <line
          [class]="g.valor === 0 ? 'zero' : 'grade'"
          [attr.x1]="margem.esquerda"
          [attr.x2]="largura - margem.direita"
          [attr.y1]="g.y"
          [attr.y2]="g.y"
        />
        <text class="eixo" [attr.x]="margem.esquerda - 8" [attr.y]="g.y + 4" text-anchor="end">
          {{ g.rotulo }}
        </text>
      }
      @for (m of marcasDoEixo(); track m.data) {
        <text class="eixo" [attr.x]="m.x" [attr.y]="altura - 8" [attr.text-anchor]="m.ancora">
          {{ m.rotulo }}
        </text>
      }
      <path class="area" [attr.d]="area()" />
      <path class="linha" [attr.d]="linha()" />
      @if (menor(); as p) {
        <circle class="ponto menor" [attr.cx]="p.x" [attr.cy]="p.y" r="5" />
      }
      @if (ultimo(); as p) {
        <circle class="ponto ultimo" [attr.cx]="p.x" [attr.cy]="p.y" r="5" />
      }
      @for (d of colunas(); track d.data) {
        <rect
          class="dia"
          [attr.x]="d.x"
          [attr.y]="margem.topo"
          [attr.width]="d.largura"
          [attr.height]="alturaUtil"
        >
          <title>{{ d.titulo }}</title>
        </rect>
      }
    </svg>
    <p class="legenda-do-saldo">
      Hoje <b>{{ reais(dias()[0].saldo) }}</b>
      @if (menor(); as p) {
        · menor saldo <b [class.negativo]="p.saldo < 0">{{ reais(p.saldo) }}</b> em {{ p.dia }}
      }
      · em {{ ultimoDia() }} <b [class.negativo]="ultimoSaldo() < 0">{{ reais(ultimoSaldo()) }}</b>
    </p>
  `,
  styles: `
    :host {
      display: block;
    }

    .grafico {
      display: block;
      width: 100%;
      height: auto;
      font: 500 12px/1 var(--mv-fonte);
    }

    .grade {
      stroke: var(--mv-lista-divisor);
    }

    .zero {
      stroke: var(--mv-viagem-nao-realizada-texto);
      stroke-dasharray: 4 4;
    }

    .eixo {
      fill: var(--mv-lista-apoio);
    }

    .area {
      fill: var(--mv-lista-ativo-fundo);
      opacity: 0.6;
    }

    .linha {
      fill: none;
      stroke: var(--mv-lista-ativo-texto);
      stroke-width: 2.5;
      stroke-linejoin: round;
    }

    .ponto {
      stroke: var(--mv-cor-branco);
      stroke-width: 2;
    }

    .ponto.menor {
      fill: var(--mv-alerta-atencao);
    }

    .ponto.ultimo {
      fill: var(--mv-lista-ativo-texto);
    }

    .dia {
      fill: transparent;
    }

    .dia:hover {
      fill: var(--mv-lista-texto);
      opacity: 0.06;
    }

    .legenda-do-saldo {
      margin: 8px 0 0;
      font-size: 14px;
      color: var(--mv-lista-apoio);

      b {
        color: var(--mv-lista-texto);
      }

      b.negativo {
        color: var(--mv-viagem-nao-realizada-texto);
      }
    }
  `,
})
export class GraficoDoSaldo {
  /** Do dia de hoje ao último dia da janela, com pelo menos um dia. */
  readonly dias = input.required<DiaDoSaldo[]>();

  protected readonly largura = LARGURA;
  protected readonly altura = ALTURA;
  protected readonly margem = MARGEM;
  protected readonly alturaUtil = ALTURA - MARGEM.topo - MARGEM.base;
  protected readonly reais = reais;

  private readonly larguraUtil = LARGURA - MARGEM.esquerda - MARGEM.direita;

  /** De quanto a quanto vai o eixo: sempre inclui o zero e fecha em linhas de grade redondas. */
  private readonly escala = computed(() => {
    const valores = this.dias().map((d) => d.saldo);
    const min = Math.min(0, ...valores);
    const max = Math.max(0, ...valores);
    const passo = passoDaGrade(max - min || 1000);
    return {
      passo,
      de: Math.floor(min / passo) * passo,
      ate: Math.max(Math.ceil(max / passo) * passo, Math.floor(min / passo) * passo + passo),
    };
  });

  private x(i: number): number {
    const n = Math.max(1, this.dias().length - 1);
    return MARGEM.esquerda + (i / n) * this.larguraUtil;
  }

  private y(valor: number): number {
    const { de, ate } = this.escala();
    return MARGEM.topo + ((ate - valor) / (ate - de)) * this.alturaUtil;
  }

  protected readonly grade = computed(() => {
    const { de, ate, passo } = this.escala();
    const linhas: { valor: number; y: number; rotulo: string }[] = [];
    for (let v = de; v <= ate + passo / 2; v += passo) {
      const valor = Math.round(v);
      linhas.push({ valor, y: this.y(valor), rotulo: milReais(valor) });
    }
    return linhas;
  });

  /** O primeiro dia, um a cada semana e o último. */
  protected readonly marcasDoEixo = computed(() => {
    const dias = this.dias();
    const ultimo = dias.length - 1;
    return dias
      .map((d, i) => ({ d, i }))
      .filter(({ i }) => i === 0 || i === ultimo || (i % 7 === 0 && ultimo - i >= 4))
      .map(({ d, i }) => ({
        data: d.data,
        x: this.x(i),
        rotulo: i === 0 ? 'hoje' : diaMes(d.data),
        ancora: i === 0 ? 'start' : i === ultimo ? 'end' : 'middle',
      }));
  });

  /** Degraus depois do primeiro ponto: o saldo muda no dia do vencimento e fica igual até o próximo. */
  private readonly degraus = computed(() => {
    const dias = this.dias();
    let d = '';
    for (let i = 1; i < dias.length; i++) {
      d += ` H ${this.x(i)} V ${this.y(dias[i].saldo)}`;
    }
    return d;
  });

  protected readonly linha = computed(
    () => `M ${this.x(0)} ${this.y(this.dias()[0].saldo)}${this.degraus()}`,
  );

  /** A área entre a linha e o zero. */
  protected readonly area = computed(() => {
    const zero = this.y(0);
    return `M ${this.x(0)} ${zero} V ${this.y(this.dias()[0].saldo)}${this.degraus()} V ${zero} Z`;
  });

  /** O dia de menor saldo, se ficar abaixo do de hoje. */
  protected readonly menor = computed(() => {
    const dias = this.dias();
    let i = 0;
    dias.forEach((d, j) => {
      if (d.saldo < dias[i].saldo) {
        i = j;
      }
    });
    if (i === 0) {
      return null;
    }
    return {
      x: this.x(i),
      y: this.y(dias[i].saldo),
      saldo: dias[i].saldo,
      dia: diaMes(dias[i].data),
    };
  });

  protected readonly ultimo = computed(() => {
    const dias = this.dias();
    const i = dias.length - 1;
    return i > 0 ? { x: this.x(i), y: this.y(dias[i].saldo) } : null;
  });

  protected readonly ultimoSaldo = computed(() => this.dias()[this.dias().length - 1].saldo);
  protected readonly ultimoDia = computed(() => diaMes(this.dias()[this.dias().length - 1].data));

  /** Uma faixa por dia, para o valor ao passar o mouse. */
  protected readonly colunas = computed(() => {
    const dias = this.dias();
    const passo = this.larguraUtil / Math.max(1, dias.length - 1);
    return dias.map((d, i) => ({
      data: d.data,
      x: Math.max(MARGEM.esquerda, this.x(i) - passo / 2),
      largura: passo,
      titulo: `${diaMes(d.data)}: ${reais(d.saldo)}`,
    }));
  });

  protected readonly descricao = computed(() => {
    const dias = this.dias();
    const menor = this.menor();
    return (
      `Saldo previsto dia a dia: ${reais(dias[0].saldo)} hoje` +
      (menor ? `, menor saldo ${reais(menor.saldo)} em ${menor.dia}` : '') +
      ` e ${reais(this.ultimoSaldo())} em ${this.ultimoDia()}.`
    );
  });
}
