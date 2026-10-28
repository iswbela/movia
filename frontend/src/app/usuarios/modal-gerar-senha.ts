import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { SessaoService } from '../nucleo/sessao';
import { NovaSenhaProvisoria, PessoaDaEmpresa, UsuariosService, empresaDaLinha } from './usuarios';

/**
 * Confirmação "Gerar nova senha provisória para Edson Pires?" (RN-9 da 009), com o resumo do
 * impacto. "Gerar senha" chama a API e fecha com a senha gerada; "Cancelar" fecha sem mudar nada.
 */
@Component({
  selector: 'mv-modal-gerar-senha',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-gerar-senha">Gerar nova senha provisória para {{ pessoa.nome }}?</h2>
      <p class="sub">
        A senha atual deixa de valer agora, e a pessoa sai do Movia em todos os aparelhos. No
        próximo acesso, ela cria uma senha nova.
      </p>
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" [disabled]="enviando()" (click)="dialogo.close()">
          Cancelar
        </button>
        <button
          type="button"
          class="principal"
          [disabled]="enviando()"
          [attr.aria-busy]="enviando()"
          (click)="gerar()"
        >
          {{ enviando() ? 'Gerando…' : 'Gerar senha' }}
        </button>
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
      margin: 0;
      font: 600 22px/1.25 var(--mv-fonte);
      letter-spacing: -0.01em;
      color: var(--mv-lista-texto);
    }
    .sub {
      margin: 8px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .falha {
      margin: 14px 0 0;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-aviso-campo);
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
    button:disabled {
      cursor: progress;
      opacity: 0.7;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalGerarSenha {
  protected readonly pessoa = inject<PessoaDaEmpresa>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<NovaSenhaProvisoria>>(DialogRef);
  private readonly servico = inject(UsuariosService);
  /** No cliente da linha (050c, RN-8). */
  private readonly empresa = empresaDaLinha(
    this.pessoa,
    inject(SessaoService).sessao()?.empresa?.id,
  );

  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected gerar(): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.servico.gerarSenhaProvisoria(this.pessoa.id, this.empresa).subscribe({
      next: (gerada) => this.dialogo.close(gerada),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.falha.set(
          e.status === 403 || e.status === 404
            ? (titulo ?? 'Não foi possível gerar a senha.')
            : 'Não foi possível gerar a senha agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }
}
