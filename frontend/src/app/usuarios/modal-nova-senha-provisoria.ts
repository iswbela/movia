import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, OnDestroy, inject, signal } from '@angular/core';

import { NovaSenhaProvisoria } from './usuarios';

/**
 * Modal "Nova senha provisória" (RN-10 da 009), igual ao "Usuário cadastrado" da 008: o nome, a
 * senha uma única vez, "Copiar" e "Fechar". Não fecha por clique fora; só em "Fechar".
 */
@Component({
  selector: 'mv-modal-nova-senha-provisoria',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-nova-senha">Nova senha provisória</h2>
      <p class="quem">
        <strong>{{ gerada.nome }}</strong>
      </p>
      <div class="senha">
        <span class="rotulo">Senha provisória</span>
        <div class="valor">
          <code>{{ gerada.senhaProvisoria }}</code>
          <button type="button" class="copiar" (click)="copiar()">
            {{ copiada() ? 'Copiada' : 'Copiar' }}
          </button>
        </div>
      </div>
      <p class="aviso">
        Anote ou copie agora: esta senha não aparece de novo. Passe para a pessoa por um canal
        seguro. No primeiro acesso, ela vai criar a própria senha.
      </p>
      <div class="acoes">
        <button type="button" class="principal" (click)="dialogo.close()">Fechar</button>
      </div>
    </div>
  `,
  styleUrl: './modal-da-senha.scss',
})
export class ModalNovaSenhaProvisoria implements OnDestroy {
  protected readonly gerada = inject<NovaSenhaProvisoria>(DIALOG_DATA);
  protected readonly dialogo = inject(DialogRef);
  protected readonly copiada = signal(false);
  private espera?: ReturnType<typeof setTimeout>;

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.gerada.senhaProvisoria);
      this.copiada.set(true);
      clearTimeout(this.espera);
      this.espera = setTimeout(() => this.copiada.set(false), 2000);
    } catch {
      this.copiada.set(false);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.espera);
  }
}
