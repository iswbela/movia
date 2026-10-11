import { Component, computed, input, model, output, signal } from '@angular/core';

import { Caixa, vistaDoCaixa } from './caixa';

/**
 * O cartão "Caixa projetado" do Financeiro (demanda 030b; design `Financeiro.dc.html`, `#fin-caixa`): os três
 * números, o gráfico diário com as entradas e as saídas, a caixa do dia escolhido, a simulação e a regra. A
 * simulação é só estado da tela: nada é gravado e ela volta desligada ao recarregar (RN-9).
 */
@Component({
  selector: 'mv-cartao-do-caixa',
  templateUrl: './cartao-do-caixa.html',
  styleUrl: './cartao-do-caixa.scss',
})
export class CartaoDoCaixa {
  readonly caixa = input<Caixa | null>(null);
  readonly estado = input<'carregando' | 'pronto' | 'erro'>('carregando');
  /** O dia escolhido; nulo é o primeiro dia do menor saldo (RN-8). */
  readonly dia = model<string | null>(null);
  readonly tentarDeNovo = output<void>();

  protected readonly simulando = signal(false);

  protected readonly vista = computed(() => {
    const c = this.caixa();
    return c ? vistaDoCaixa(c, this.simulando(), this.dia()) : null;
  });

  protected escolher(data: string): void {
    if (this.dia() !== data) {
      this.dia.set(data);
    }
  }
}
