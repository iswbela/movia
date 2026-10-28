import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { PessoaDaEmpresa, UsuariosService } from './usuarios';

export interface DadosDoModalDesativar {
  pessoa: PessoaDaEmpresa;
  empresa: string;
  /** O cliente da linha, quando não é o da sessão (050c, RN-8). */
  empresaId?: string | null;
}

/** Limite do motivo (RN-13 da 010), o mesmo do servidor. */
export const MAXIMO_DO_MOTIVO = 200;

/**
 * Modal "Desativar o acesso de Edson Pires à Irmãos Lessa?" (demanda 010, RN-12 e RN-13), no
 * padrão do modal "Desativar" da 006, com o motivo em texto livre. "Desativar acesso" só habilita
 * com motivo; ao confirmar, fecha com o nome da pessoa.
 */
@Component({
  selector: 'mv-modal-desativar-acesso',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-desativar-acesso">
        Desativar o acesso de {{ dados.pessoa.nome }} à {{ dados.empresa }}?
      </h2>
      <p class="sub">
        A pessoa deixa de entrar nesta empresa. O cadastro e o histórico continuam, e o acesso pode
        ser reativado.
      </p>
      <label class="campo">
        Motivo
        <input
          autocomplete="off"
          placeholder="Ex.: Saiu da empresa"
          [attr.maxlength]="maximo"
          [value]="motivo()"
          [attr.aria-invalid]="!!erro()"
          (input)="digitou($event)"
        />
      </label>
      @if (erro(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" [disabled]="enviando()" (click)="dialogo.close()">
          Cancelar
        </button>
        <button
          type="button"
          class="principal"
          [disabled]="!temMotivo() || enviando()"
          [attr.aria-busy]="enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? 'Desativando…' : 'Desativar acesso' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(600px, calc(100vw - 48px));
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
    input {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 12px;
      background: var(--mv-casca-fundo);
      font: 600 15px/1.3 var(--mv-fonte);
      color: var(--mv-lista-texto);
      outline: none;
    }
    input:focus {
      border-color: var(--mv-cor-marca);
      box-shadow: 0 0 0 4px var(--mv-cor-marca-halo);
    }
    input[aria-invalid='true'] {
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
      background: var(--mv-lista-borda-caixa);
      cursor: not-allowed;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalDesativarAcesso {
  protected readonly dados = inject<DadosDoModalDesativar>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<string>>(DialogRef);
  private readonly servico = inject(UsuariosService);

  protected readonly maximo = MAXIMO_DO_MOTIVO;
  protected readonly motivo = signal('');
  protected readonly temMotivo = computed(() => this.motivo().trim() !== '');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected digitou(evento: Event): void {
    this.motivo.set((evento.target as HTMLInputElement).value);
    this.erro.set(null);
  }

  protected confirmar(): void {
    const motivo = this.motivo().trim();
    if (!motivo || this.enviando()) {
      return;
    }
    if (motivo.length > MAXIMO_DO_MOTIVO) {
      this.erro.set('Use no máximo 200 caracteres.');
      return;
    }
    this.enviando.set(true);
    this.servico.desativar(this.dados.pessoa.id, motivo, this.dados.empresaId).subscribe({
      next: (r) => this.dialogo.close(r.nome),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.erro.set(
          titulo && e.status >= 400 && e.status < 500
            ? titulo
            : 'Não foi possível desativar agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }
}
