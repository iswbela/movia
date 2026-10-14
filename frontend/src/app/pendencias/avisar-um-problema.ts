import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { DadosDoAviso, FimDoAviso, ModalAvisar } from './modal-avisar';
import { Alvo } from './pendencia';
import { DURACAO_DA_MENSAGEM_FINAL } from './textos-do-aviso';

/**
 * Abre o "Avisar um problema" (016b, RN-18): do topo da casca, sem alvo, ou da ficha do ônibus ou do
 * motorista, com o alvo. Ao gravar, mostra a mensagem final (041, RN-10: "✓ Pronto — …" ou "Problema
 * registrado. Fica nos alertas até alguém decidir.") por 12 segundos, com "Ver o aviso", e devolve o id e a
 * mensagem.
 */
@Injectable({ providedIn: 'root' })
export class AvisarUmProblema {
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);

  async abrir(alvo?: Alvo): Promise<FimDoAviso | null> {
    const ref = this.dialogo.open<FimDoAviso, DadosDoAviso>(ModalAvisar, {
      data: { alvo },
      ariaLabelledBy: 'mv-titulo-avisar',
      backdropClass: 'mv-veu-modal-claro',
    });
    const fim = (await firstValueFrom(ref.closed)) ?? null;
    if (fim) {
      this.avisos.mostrar({
        texto: fim.mensagem,
        acao: { rotulo: 'Ver o aviso', rota: ['/pendencias', fim.id] },
        duracaoMs: DURACAO_DA_MENSAGEM_FINAL,
      });
    }
    return fim;
  }
}
