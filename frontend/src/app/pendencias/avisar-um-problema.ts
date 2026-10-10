import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { DadosDoAviso, ModalAvisar } from './modal-avisar';
import { Alvo, Pendencia } from './pendencia';

/**
 * Abre o "Avisar um problema" (016b, RN-18): do topo da casca, sem alvo, ou da ficha do ônibus ou do
 * motorista, com o alvo. Ao gravar, mostra "Aviso registrado." com "Ver o aviso" e devolve a pendência.
 */
@Injectable({ providedIn: 'root' })
export class AvisarUmProblema {
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);

  async abrir(alvo?: Alvo): Promise<Pendencia | null> {
    const ref = this.dialogo.open<Pendencia, DadosDoAviso>(ModalAvisar, {
      data: { alvo },
      ariaLabelledBy: 'mv-titulo-avisar',
      backdropClass: 'mv-veu-modal-claro',
    });
    const pendencia = (await firstValueFrom(ref.closed)) ?? null;
    if (pendencia) {
      this.avisos.mostrar({
        texto: 'Aviso registrado.',
        acao: { rotulo: 'Ver o aviso', rota: ['/pendencias', pendencia.id] },
      });
    }
    return pendencia;
  }
}
