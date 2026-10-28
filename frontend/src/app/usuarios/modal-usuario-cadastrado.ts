import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, OnDestroy, inject, signal } from '@angular/core';

import { ROTULO_DO_PERFIL, ResultadoDoCadastro } from './usuarios';

/**
 * Modal "Usuário cadastrado" (RN-16 da 008): mostra a senha provisória uma única vez. Não fecha
 * por clique fora; só em "Fechar".
 */
@Component({
  selector: 'mv-modal-usuario-cadastrado',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-cadastrado">Usuário cadastrado</h2>
      <p class="quem">
        <strong>{{ resultado.nome }}</strong>
        <span>{{ resultado.email }}</span>
      </p>
      <ul class="acessos">
        @if (resultado.adminMovia) {
          <!-- 050c, RN-6: sem vínculo, com acesso a todos os clientes. -->
          <li>Admin Movia · todos os clientes</li>
        }
        @for (a of resultado.acessos; track a.empresaId) {
          <li>{{ a.codigo }} · {{ a.nome }} — {{ rotuloDoPerfil[a.perfil] }}</li>
        }
      </ul>
      <div class="senha">
        <span class="rotulo">Senha provisória</span>
        <div class="valor">
          <code>{{ resultado.senhaProvisoria }}</code>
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
export class ModalUsuarioCadastrado implements OnDestroy {
  protected readonly resultado = inject<ResultadoDoCadastro>(DIALOG_DATA);
  protected readonly dialogo = inject(DialogRef);
  protected readonly rotuloDoPerfil = ROTULO_DO_PERFIL;
  protected readonly copiada = signal(false);
  private espera?: ReturnType<typeof setTimeout>;

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.resultado.senhaProvisoria ?? '');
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
