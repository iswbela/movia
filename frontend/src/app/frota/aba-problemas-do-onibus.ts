import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ProblemaDoOnibus, itemDaLinhaDoTempo } from './problemas-do-onibus';

/**
 * A aba Problemas da ficha do ônibus (demanda 037c, RN-1 a RN-3): a linha do tempo das ocorrências e dos
 * problemas avisados dos últimos 90 dias. A ficha carrega a lista (para o selo da aba) e passa o estado;
 * se falhar, só a aba mostra o erro.
 */
@Component({
  selector: 'mv-aba-problemas-do-onibus',
  imports: [RouterLink],
  templateUrl: './aba-problemas-do-onibus.html',
  styleUrl: './aba-problemas-do-onibus.scss',
})
export class AbaProblemasDoOnibus {
  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly problemas = input<readonly ProblemaDoOnibus[] | null>(null);
  readonly tentarDeNovo = output<void>();

  protected readonly itens = computed(() => (this.problemas() ?? []).map(itemDaLinhaDoTempo));
}
