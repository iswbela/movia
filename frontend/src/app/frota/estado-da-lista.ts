import { Injectable, signal } from '@angular/core';

import { Direcao, Selecao } from '../compartilhado/lista/lista';

export type ColunaDaFrota =
  'prefixo' | 'placa' | 'tipo' | 'modelo' | 'ano' | 'lugares' | 'km' | 'situacao' | 'preventiva';

/**
 * Busca, filtros, ordenação e página da lista de ônibus, guardados fora da tela: o "Voltar" da
 * ficha devolve a lista exatamente como estava (RN-6 da demanda 006).
 */
@Injectable({ providedIn: 'root' })
export class EstadoDaListaDeOnibus {
  readonly busca = signal('');
  readonly filtrosAbertos = signal(false);
  readonly selecao = signal<Selecao>({});
  readonly ordem = signal<{ coluna: ColunaDaFrota; direcao: Direcao }>({ coluna: 'prefixo', direcao: 'asc' });
  readonly pagina = signal(0);
}
