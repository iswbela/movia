import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { Cliente, MAXIMO_DO_MOTIVO_DA_INATIVACAO, PlataformaService } from './plataforma-api';

/**
 * Modal "Inativar Expresso Vale Sereno?" (050d, RN-4), no padrão do modal com motivo da 010: o motivo é
 * obrigatório, em texto livre, até 200 caracteres, e "Inativar" (vermelho) só habilita com ele. Ao confirmar, fecha
 * com o cliente como ficou.
 */
@Component({
  selector: 'mv-modal-inativar-cliente',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-inativar-cliente">Inativar {{ cliente.nome }}?</h2>
      <p class="sub">Ninguém deste cliente vai conseguir entrar até ele ser reativado. Os dados ficam guardados.</p>
      <label class="campo">
        Motivo
        <textarea
          rows="3"
          placeholder="Ex.: Contrato encerrado"
          [attr.maxlength]="maximo"
          [value]="motivo()"
          [attr.aria-invalid]="!!erro()"
          (input)="digitou($event)"
        ></textarea>
      </label>
      @if (erro(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" [disabled]="enviando()" (click)="dialogo.close()">Cancelar</button>
        <button
          type="button"
          class="principal"
          [disabled]="!temMotivo() || enviando()"
          [attr.aria-busy]="enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? 'Inativando…' : 'Inativar' }}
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
      outline: none;
    }
    textarea:focus {
      border-color: var(--mv-cor-marca);
      box-shadow: 0 0 0 4px var(--mv-cor-marca-halo);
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
      height: 44px;
      padding: 0 20px;
      border: 0;
      border-radius: var(--mv-raio);
      font: 600 15px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .secundario {
      background: var(--mv-cor-branco);
      box-shadow: inset 0 0 0 1px var(--mv-lista-borda-chip);
      color: var(--mv-lista-texto);
    }
    .principal {
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
    }
    .principal:disabled {
      background: var(--mv-lista-desabilitado);
      cursor: not-allowed;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalInativarCliente {
  protected readonly cliente = inject<Cliente>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<Cliente>>(DialogRef);
  private readonly servico = inject(PlataformaService);

  protected readonly maximo = MAXIMO_DO_MOTIVO_DA_INATIVACAO;
  protected readonly motivo = signal('');
  protected readonly temMotivo = computed(() => this.motivo().trim() !== '');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected digitou(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
    this.erro.set(null);
  }

  protected confirmar(): void {
    const motivo = this.motivo().trim();
    if (!motivo || this.enviando()) {
      return;
    }
    if (motivo.length > MAXIMO_DO_MOTIVO_DA_INATIVACAO) {
      this.erro.set('Use no máximo 200 caracteres.');
      return;
    }
    this.enviando.set(true);
    this.servico.inativar(this.cliente.id, motivo).subscribe({
      next: (c) => this.dialogo.close(c),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.erro.set(
          titulo && e.status >= 400 && e.status < 500
            ? titulo
            : 'Não foi possível inativar agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }
}
