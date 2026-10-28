import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';

/** O que o modal da foto mostra (054 RN-6). */
export interface DadosDaFoto {
  /** "Foto · Frente · ônibus 1005". */
  titulo: string;
  url: string;
  /** "Enviada por Marcela Bastos em 28/10/2026". */
  legenda: string;
}

/** A foto inteira, sem recorte, com quem enviou e quando; "Fechar" e Esc fecham (054 RN-6). */
@Component({
  selector: 'mv-modal-da-foto',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-da-foto">{{ dados.titulo }}</h2>
      <img class="foto-inteira" [src]="dados.url" [alt]="dados.titulo" />
      <div class="pe">
        <span class="legenda">{{ dados.legenda }}</span>
        <button type="button" class="fechar" cdkFocusInitial (click)="dialogo.close()">Fechar</button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: min(960px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      padding: 22px 24px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: var(--mv-sombra-modal);
    }
    h2 {
      margin: 0;
      font: 700 18px/1.3 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .foto-inteira {
      display: block;
      min-height: 0;
      max-width: 100%;
      max-height: calc(100vh - 180px);
      margin: 0 auto;
      object-fit: contain;
      border-radius: 12px;
      background: var(--mv-onibus-foto-fundo);
    }
    .pe {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .legenda {
      font: 400 14px/1.4 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .fechar {
      height: 42px;
      padding: 0 20px;
      border: 1px solid var(--mv-lista-borda-caixa);
      border-radius: 10px;
      background: var(--mv-cor-branco);
      color: var(--mv-lista-texto);
      font: 600 14px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .fechar:hover {
      background: var(--mv-menu-hover);
    }
    .fechar:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalDaFoto {
  protected readonly dados = inject<DadosDaFoto>(DIALOG_DATA);
  protected readonly dialogo = inject(DialogRef);
}
