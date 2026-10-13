import { InjectionToken } from '@angular/core';

/**
 * Caminho da foto do topo do Início (031, RN-2): o ônibus na estrada ao amanhecer, com o ônibus na metade
 * direita. A mesma imagem vale para todas as empresas. Com `null`, o topo mostra só o fundo neutro do design.
 */
export const FOTO_DO_INICIO = new InjectionToken<string | null>('FOTO_DO_INICIO', {
  providedIn: 'root',
  factory: () => '/inicio/onibus.webp',
});
