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
  styles: `
    .modal {
      width: min(560px, calc(100vw - 48px));
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
    }
    h2 {
      margin: 0 0 12px;
      font: 600 22px/1.25 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .quem {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font: 400 15px/1.45 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .quem strong {
      font-weight: 600;
      color: var(--mv-lista-texto);
    }
    .acessos {
      margin: 12px 0 0;
      padding-left: 18px;
      font: 500 15px/1.6 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .senha {
      margin-top: 18px;
      padding: 14px 16px;
      border-radius: 14px;
      background: var(--mv-casca-fundo);
    }
    .rotulo {
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .valor {
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    code {
      font:
        600 20px/1.3 ui-monospace,
        'Cascadia Mono',
        Consolas,
        monospace;
      letter-spacing: 0.08em;
      color: var(--mv-lista-texto);
    }
    .copiar {
      height: 38px;
      padding: 0 16px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 12px;
      background: var(--mv-cor-branco);
      font: 600 14px/1 var(--mv-fonte);
      color: var(--mv-lista-texto);
      cursor: pointer;
    }
    .aviso {
      margin: 14px 0 0;
      font: 400 14px/1.5 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .acoes {
      margin-top: 22px;
      display: flex;
      justify-content: flex-end;
    }
    .principal {
      height: 46px;
      padding: 0 28px;
      border: 0;
      border-radius: var(--mv-raio);
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
      font: 600 15px/1 var(--mv-fonte);
      cursor: pointer;
    }
    button:focus-visible {
      outline: none;
      box-shadow: 0 0 0 4px var(--mv-cor-marca-halo);
    }
  `,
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
