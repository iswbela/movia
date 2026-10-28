import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';

/** O que a pergunta precisa: o nome da seção com a mudança não salva. */
export interface DadosDoDescarte {
  secao: string;
}

/**
 * "Descartar as alterações de <Seção>?" (056 RN-6): ao sair da seção com mudança não salva, para outra seção ou outra
 * tela. "Continuar editando" fecha sem nada (o foco começa nele); "Descartar" devolve `true`.
 */
@Component({
  selector: 'mv-confirmar-descarte',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-descartar">Descartar as alterações de {{ dados.secao }}?</h2>
      <p class="sub">O que você mudou nesta seção ainda não foi salvo.</p>
      <div class="acoes">
        <button type="button" class="contorno" cdkFocusInitial (click)="dialogo.close(false)">Continuar editando</button>
        <button type="button" class="vermelho" (click)="dialogo.close(true)">Descartar</button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      box-sizing: border-box;
      width: min(460px, calc(100vw - 32px));
      padding: 26px 28px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: var(--mv-sombra-modal);
    }
    h2 {
      margin: 0;
      font: 700 20px/1.3 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .sub {
      margin: 8px 0 0;
      font: 400 15px/1.5 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 22px;
    }
    button {
      height: 42px;
      padding: 0 20px;
      border-radius: 10px;
      font: 600 14px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .contorno {
      border: 1px solid var(--mv-lista-borda-caixa);
      background: var(--mv-cor-branco);
      color: var(--mv-lista-texto);
    }
    .contorno:hover {
      background: var(--mv-menu-hover);
    }
    .vermelho {
      border: 0;
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
    }
    .vermelho:hover {
      background: var(--mv-cor-marca-hover);
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ConfirmarDescarte {
  protected readonly dados = inject<DadosDoDescarte>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<boolean>>(DialogRef);
}
