import { Component, input, output } from '@angular/core';

/**
 * Período com atalhos (bloco B de prompts-design, item 3): "Ontem · Últimos 7 dias · Setembro/2026 ·
 * Personalizado" para o que já aconteceu e "Amanhã · Próximos 7 dias · Próximos 30 dias" para o que
 * está marcado. O atalho vai no endereço (`periodo=`); o personalizado usa `de` e `ate`.
 */
export interface Atalho {
  chave: string;
  rotulo: string;
  /** "2026-09-01"; vazio no personalizado. */
  de: string;
  ate: string;
}

export const PERSONALIZADO = 'personalizado';

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** O dia de hoje em São Paulo, "2026-10-06". */
export function diaEmSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** "2026-10-06" mais 3 dias vira "2026-10-09" (sem fuso: conta só no calendário). */
export function somarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** O mês anterior ao de `hoje`: do dia 1 ao último dia, com o rótulo "Setembro/2026". */
export function mesAnterior(hoje: string): Atalho {
  const [a, m] = hoje.split('-').map(Number);
  const inicio = new Date(Date.UTC(a, m - 2, 1));
  const fim = new Date(Date.UTC(a, m - 1, 0));
  return {
    chave: 'mes-anterior',
    rotulo: `${MESES[inicio.getUTCMonth()]}/${inicio.getUTCFullYear()}`,
    de: inicio.toISOString().slice(0, 10),
    ate: fim.toISOString().slice(0, 10),
  };
}

const personalizado: Atalho = { chave: PERSONALIZADO, rotulo: 'Personalizado', de: '', ate: '' };

/**
 * Atalhos para o que já aconteceu. Com `comHoje` (Ocorrências), "Hoje" entra e os 7 dias terminam
 * hoje; sem ele (aba "Já aconteceram", que só tem dias passados), os 7 dias terminam ontem.
 */
export function atalhosDoPassado(hoje: string, comHoje: boolean): Atalho[] {
  const ontem = somarDias(hoje, -1);
  const fimDos7 = comHoje ? hoje : ontem;
  return [
    ...(comHoje ? [{ chave: 'hoje', rotulo: 'Hoje', de: hoje, ate: hoje }] : []),
    { chave: 'ontem', rotulo: 'Ontem', de: ontem, ate: ontem },
    { chave: '7-dias', rotulo: 'Últimos 7 dias', de: somarDias(fimDos7, -6), ate: fimDos7 },
    mesAnterior(hoje),
    personalizado,
  ];
}

/** Atalhos para o que está marcado (depois de hoje). */
export function atalhosDoFuturo(hoje: string): Atalho[] {
  const amanha = somarDias(hoje, 1);
  return [
    { chave: 'amanha', rotulo: 'Amanhã', de: amanha, ate: amanha },
    { chave: 'proximos-7', rotulo: 'Próximos 7 dias', de: amanha, ate: somarDias(hoje, 7) },
    { chave: 'proximos-30', rotulo: 'Próximos 30 dias', de: amanha, ate: somarDias(hoje, 30) },
    personalizado,
  ];
}

/** O intervalo em vigor: o do atalho ou, no personalizado, o `de` e o `ate` do endereço. */
export function intervalo(
  atalho: Atalho | undefined,
  de: string,
  ate: string,
): { de: string; ate: string } {
  if (!atalho) {
    return { de: '', ate: '' };
  }
  return atalho.chave === PERSONALIZADO ? { de, ate } : { de: atalho.de, ate: atalho.ate };
}

/**
 * Os atalhos como botões de alternar; clicar no atalho marcado tira o período. No personalizado,
 * aparecem os campos "De" e "Até".
 */
@Component({
  selector: 'mv-periodo',
  template: `
    <div class="periodo" role="group" aria-label="Período">
      <span class="rotulo-periodo">Período</span>
      @for (a of atalhos(); track a.chave) {
        <button
          type="button"
          class="atalho"
          [class.marcado]="selecionado() === a.chave"
          [attr.aria-pressed]="selecionado() === a.chave"
          (click)="escolher.emit(selecionado() === a.chave ? null : a.chave)"
        >
          {{ a.rotulo }}
        </button>
      }
      @if (selecionado() === personalizado) {
        <label class="data">
          De
          <input type="date" [value]="de()" (change)="mudar('de', $event)" />
        </label>
        <label class="data">
          Até
          <input type="date" [value]="ate()" (change)="mudar('ate', $event)" />
        </label>
      }
    </div>
  `,
  styles: `
    .periodo {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-left: 6px;
    }
    .rotulo-periodo {
      margin-right: 2px;
      font: 600 14px/1.2 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .atalho {
      padding: 7px 14px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 999px;
      background: var(--mv-cor-branco);
      color: var(--mv-lista-texto);
      font: 600 14px/1.2 var(--mv-fonte);
      cursor: pointer;
    }
    .atalho:hover {
      background: var(--mv-lista-linha-hover);
    }
    .atalho.marcado {
      border-color: var(--mv-lista-grafite);
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
    }
    .atalho:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
    .data {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-left: 4px;
      font: 600 14px/1.2 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .data input {
      padding: 6px 10px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 999px;
      font: 400 14px/1.2 var(--mv-fonte);
    }
  `,
})
export class Periodo {
  readonly atalhos = input.required<readonly Atalho[]>();
  /** A chave do atalho marcado; nulo sem período. */
  readonly selecionado = input<string | null>(null);
  readonly de = input('');
  readonly ate = input('');
  readonly escolher = output<string | null>();
  readonly datas = output<{ chave: 'de' | 'ate'; valor: string }>();
  protected readonly personalizado = PERSONALIZADO;

  protected mudar(chave: 'de' | 'ate', evento: Event): void {
    this.datas.emit({ chave, valor: (evento.target as HTMLInputElement).value });
  }
}
