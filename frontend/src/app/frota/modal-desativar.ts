import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { MotivoDeDesativacao, Onibus, OnibusService, ROTULO_DO_MOTIVO } from './onibus';

/**
 * Modal "Desativar o ônibus N?" (design Cadastros-Onibus). O motivo é obrigatório e vem da lista
 * do design; "Desativar" só habilita depois da escolha (RN-25 e RN-26 da demanda 006). Com linha padrão,
 * o aviso laranja de que as viagens dela ficam sem ônibus (037c, RN-11 e RN-12).
 */
@Component({
  selector: 'mv-modal-desativar',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-desativar">Desativar o ônibus {{ onibus.prefixo }}?</h2>
      <p class="sub">
        Ele sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro
        “Desativados”. Ônibus com histórico não é apagado.
      </p>
      <fieldset class="motivos">
        <legend class="mv-somente-leitor">Motivo</legend>
        @for (m of motivos; track m.valor) {
          <button type="button" class="opcao" [class.marcada]="motivo() === m.valor" [attr.aria-pressed]="motivo() === m.valor" (click)="motivo.set(m.valor)">
            {{ m.rotulo }}
          </button>
        }
      </fieldset>
      @if (onibus.linhaPadrao; as linha) {
        <p class="aviso">
          As viagens da linha {{ linha.codigo }} ficam sem ônibus definido. Escolha outro na Escala.
        </p>
      }
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="button" class="principal" [disabled]="!motivo() || enviando()" (click)="confirmar()">Desativar</button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      box-sizing: border-box;
      width: min(620px, calc(100vw - 48px));
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
    }
    h2 {
      margin: 0;
      font: 800 22px/1.25 var(--mv-fonte);
      letter-spacing: -0.01em;
      color: var(--mv-lista-texto);
    }
    .sub {
      margin: 6px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .motivos {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin: 16px 0 0;
      padding: 0;
      border: 0;
    }
    .opcao {
      padding: 9px 16px;
      border: 0;
      border-radius: 999px;
      background: var(--mv-cor-branco);
      box-shadow: inset 0 0 0 1px var(--mv-lista-borda-chip);
      color: var(--mv-lista-texto);
      font: 600 14px/1.2 var(--mv-fonte);
      cursor: pointer;
    }
    .opcao.marcada {
      background: var(--mv-lista-grafite);
      box-shadow: none;
      color: var(--mv-cor-branco);
    }
    .aviso {
      margin: 14px 0 0;
      padding: 12px 16px;
      border-radius: 14px;
      background: var(--mv-onibus-oficina-contador);
      color: var(--mv-onibus-oficina-texto);
      font: 700 15px/1.45 var(--mv-fonte);
      text-wrap: pretty;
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
    .secundario:hover {
      background: var(--mv-botao-claro-hover);
    }
    .principal {
      font-weight: 700;
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
    }
    .principal:disabled {
      background: var(--mv-lista-interruptor-desligado);
      color: var(--mv-lista-apoio);
      cursor: not-allowed;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalDesativar {
  protected readonly onibus = inject<Onibus>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<string>>(DialogRef);
  private readonly servico = inject(OnibusService);

  protected readonly motivos = (Object.keys(ROTULO_DO_MOTIVO) as MotivoDeDesativacao[]).map((valor) => ({
    valor,
    rotulo: ROTULO_DO_MOTIVO[valor],
  }));
  protected readonly motivo = signal<MotivoDeDesativacao | null>(null);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected confirmar(): void {
    const motivo = this.motivo();
    if (!motivo || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.servico.desativar(this.onibus.id, motivo).subscribe({
      next: (r) => this.dialogo.close(r.motivo),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.falha.set((e.error as { title?: string } | null)?.title ?? 'Não foi possível desativar agora. Tente de novo.');
      },
    });
  }
}
