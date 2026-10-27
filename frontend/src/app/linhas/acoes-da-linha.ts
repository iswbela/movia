import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { EscalaDoTurno, Linha, LinhaGravada } from './linha';
import { ConfirmacaoDaLinha, ModalDeConfirmacaoDaLinha } from './modal-de-confirmacao-da-linha';
import { ModalDesativarLinha } from './modal-desativar-linha';
import { DadosDoPainelDaLinha, PainelDaLinha } from './painel-da-linha';
import { DadosDoPainelDoTurno, PainelDoTurno } from './painel-do-turno';

/**
 * Abre os painéis e modais da linha (014d), comuns à lista e à ficha. Cada um devolve o que foi gravado
 * (com o aviso das viagens já marcadas, RN-13), ou nada quando a pessoa cancela.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDaLinha {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);

  nova(): Promise<LinhaGravada | undefined> {
    return this.painel(PainelDaLinha, {} satisfies DadosDoPainelDaLinha);
  }

  editar(linha: Linha): Promise<LinhaGravada | undefined> {
    return this.painel(PainelDaLinha, { linha } satisfies DadosDoPainelDaLinha);
  }

  turno(linha: Linha, turno?: EscalaDoTurno): Promise<LinhaGravada | undefined> {
    return this.painel(PainelDoTurno, { linha, turno } satisfies DadosDoPainelDoTurno);
  }

  desativar(linha: Linha): Promise<LinhaGravada | undefined> {
    const ref = this.dialogo.open<LinhaGravada, Linha>(ModalDesativarLinha, {
      data: linha,
      ariaLabelledBy: 'mv-titulo-desativar',
      backdropClass: 'mv-veu-modal-claro',
    });
    return firstValueFrom(ref.closed);
  }

  async confirmar(dados: ConfirmacaoDaLinha): Promise<boolean> {
    const ref = this.dialogo.open<boolean, ConfirmacaoDaLinha>(ModalDeConfirmacaoDaLinha, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-confirmacao',
      backdropClass: 'mv-veu-modal-claro',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }

  private painel<D>(
    componente: ComponentType<unknown>,
    dados: D,
  ): Promise<LinhaGravada | undefined> {
    const ref = this.dialogo.open<LinhaGravada, D>(componente, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(620px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    return firstValueFrom(ref.closed);
  }
}
