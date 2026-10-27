import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';

export interface ConfirmacaoDaLinha {
  titulo: string;
  texto: string;
  botao: string;
}

/** Confirmação simples da ficha da linha (014d): "Remover turno" (RN-11) e "Reativar linha" (RN-16). */
@Component({
  selector: 'mv-modal-de-confirmacao-da-linha',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-confirmacao">{{ dados.titulo }}</h2>
      <p class="sub">{{ dados.texto }}</p>
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close(false)">Cancelar</button>
        <button type="button" class="principal" (click)="dialogo.close(true)">
          {{ dados.botao }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(520px, calc(100vw - 32px));
      padding: 26px 28px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
    }
    h2 {
      margin: 0;
      font: 600 21px/1.25 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .sub {
      margin: 8px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 22px;
    }
    .secundario,
    .principal {
      padding: 12px 22px;
      border: 0;
      border-radius: 999px;
      font: 600 15px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .secundario {
      background: var(--mv-lista-divisor);
      color: var(--mv-lista-texto);
    }
    .principal {
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
    }
  `,
})
export class ModalDeConfirmacaoDaLinha {
  protected readonly dados = inject<ConfirmacaoDaLinha>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<boolean>>(DialogRef);
}
