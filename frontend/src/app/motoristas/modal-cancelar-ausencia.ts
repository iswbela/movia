import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { Ausencia, AusenciasService, perguntaDoCancelamento } from './ausencia';

export interface DadosDoCancelamento {
  motorista: { id: string; nome: string };
  ausencia: Ausencia;
}

/**
 * Confirmação "Cancelar a folga de Thiago Santos em 06/10/2026?" (034, RN-7): o motivo do cancelamento é
 * obrigatório (3 a 200 caracteres). A ausência não é apagada: fica na lista, cancelada.
 */
@Component({
  selector: 'mv-modal-cancelar-ausencia',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-cancelar-ausencia">{{ pergunta }}</h2>
      <p class="sub">A ausência continua na lista, marcada como cancelada, e deixa de contar na escala.</p>
      <label class="campo">
        Motivo do cancelamento
        <textarea
          rows="3"
          maxlength="200"
          [value]="motivo()"
          [attr.aria-invalid]="!!erro()"
          (input)="digitou($any($event.target).value)"
        ></textarea>
      </label>
      @if (erro(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Voltar</button>
        <button
          type="button"
          class="principal"
          [disabled]="enviando()"
          [attr.aria-busy]="enviando()"
          (click)="confirmar()"
        >
          Cancelar ausência
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(560px, calc(100vw - 32px));
      box-sizing: border-box;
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
      margin: 6px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 16px;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    textarea {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 12px;
      background: var(--mv-casca-fundo);
      font: 500 15px/1.4 var(--mv-fonte);
      color: var(--mv-lista-texto);
      resize: vertical;
    }
    textarea[aria-invalid='true'] {
      border-color: var(--mv-aviso-campo);
    }
    .falha {
      margin: 10px 0 0;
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
    .principal:disabled {
      cursor: progress;
      opacity: 0.8;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalCancelarAusencia {
  private readonly dados = inject<DadosDoCancelamento>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<Ausencia>>(DialogRef);
  private readonly servico = inject(AusenciasService);

  protected readonly pergunta = perguntaDoCancelamento(this.dados.ausencia, this.dados.motorista.nome);
  protected readonly motivo = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected digitou(valor: string): void {
    this.motivo.set(valor);
    this.erro.set(null);
  }

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.erro.set('Informe o motivo.');
      return;
    }
    if (motivo.length < 3) {
      this.erro.set('O motivo precisa ter pelo menos 3 caracteres.');
      return;
    }
    this.enviando.set(true);
    this.servico.cancelar(this.dados.motorista.id, this.dados.ausencia, motivo).subscribe({
      next: (a) => this.dialogo.close(a),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.erro.set(
          (e.error as { title?: string } | null)?.title ??
            'Não foi possível cancelar agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }
}
