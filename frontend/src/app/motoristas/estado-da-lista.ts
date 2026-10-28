import { Injectable, signal } from '@angular/core';

import { Direcao, Selecao } from '../compartilhado/lista/lista';

export type ColunaDosMotoristas = 'nome' | 'cargo' | 'cnh' | 'admissao' | 'situacao';

/**
 * Busca, filtros, ordenação e página da lista de operadores, guardados fora da tela: o "Voltar"
 * da ficha devolve a lista exatamente como estava (RN-19 da demanda 013a).
 */
@Injectable({ providedIn: 'root' })
export class EstadoDaListaDeMotoristas {
  readonly busca = signal('');
  readonly filtrosAbertos = signal(false);
  readonly selecao = signal<Selecao>({});
  readonly ordem = signal<{ coluna: ColunaDosMotoristas; direcao: Direcao }>({
    coluna: 'nome',
    direcao: 'asc',
  });
  readonly pagina = signal(0);
}
