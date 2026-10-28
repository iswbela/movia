import { CanDeactivateFn } from '@angular/router';

/** O que a tela de Configurações oferece ao guard (056 RN-6), sem o guard carregar a tela. */
export interface TelaComMudancas {
  podeSair(destino: string): Promise<boolean> | boolean;
}

/**
 * Sair com mudança não salva (056 RN-6): para outra seção (a rota roda os guards também na troca do `?secao=`) ou
 * para outra tela do menu, a tela pergunta antes de descartar.
 */
export const sairDasConfiguracoes: CanDeactivateFn<TelaComMudancas> = (tela, _rota, _atual, proximo) =>
  tela.podeSair(proximo.url);
