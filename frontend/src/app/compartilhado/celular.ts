import { DOCUMENT } from '@angular/common';
import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** Largura do celular: até 768 px, a casca troca o menu lateral pela barra inferior. */
export const CONSULTA_DO_CELULAR = '(max-width: 768px)';

/**
 * Se a tela é de celular, atualizado quando a largura muda. Para as telas que montam outra estrutura
 * no celular (a Escala troca o quadro pela lista por horário); o resto do ajuste fica no CSS.
 * Sem `matchMedia` (testes), vale o desktop.
 */
export function ehCelular(): Signal<boolean> {
  const janela = inject(DOCUMENT).defaultView;
  const consulta = janela?.matchMedia?.(CONSULTA_DO_CELULAR);
  const celular = signal(consulta?.matches ?? false);
  if (consulta) {
    const mudou = (e: MediaQueryListEvent) => celular.set(e.matches);
    consulta.addEventListener('change', mudou);
    inject(DestroyRef).onDestroy(() => consulta.removeEventListener('change', mudou));
  }
  return celular.asReadonly();
}
