import { InjectionToken } from '@angular/core';

/**
 * Caminho da foto do topo do Início (031, RN-2): o ônibus na estrada ao amanhecer, exportado do editor de
 * design. A mesma imagem vale para todas as empresas.
 *
 * Enquanto o arquivo não está no repositório, o valor é `null` e o topo mostra só o fundo neutro do
 * design, com o mesmo degradê e o mesmo espaço. Quando a imagem chegar, coloque-a em
 * `frontend/public/inicio/onibus.png` e troque o valor abaixo por `'/inicio/onibus.png'` (ou forneça este
 * token em `app.config.ts`).
 */
export const FOTO_DO_INICIO = new InjectionToken<string | null>('FOTO_DO_INICIO', {
  providedIn: 'root',
  factory: () => null,
});
