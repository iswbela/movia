import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { EscolhaDoResponsavel } from './escolha-do-responsavel';
import {
  Escolha,
  FALHA_AO_SALVAR,
  Pendencia,
  PendenciasService,
  local,
  noComeco,
  problemaDaApi,
} from './pendencia';

/** Como o modal termina: gravado, alterado por outra pessoa (409) ou fechado (nulo). */
export type FimDaTroca =
  { tipo: 'trocado'; pendencia: Pendencia } | { tipo: 'desatualizada'; mensagem: string };

/**
 * "Trocar responsável" (016b, RN-9 e RN-10): a mesma escolha do fechamento do aviso, já com quem cuida
 * e o prazo de agora, com a versão que o painel mostrava.
 */
@Component({
  selector: 'mv-modal-trocar-responsavel',
  imports: [EscolhaDoResponsavel],
  template: `
    <div class="modal" role="document">
      <header class="cabeca">
        <span class="rotulo-do-modal">{{ titulo }}</span>
        <h2 id="mv-titulo-trocar">Trocar responsável</h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="dialogo.close()">
          ×
        </button>
      </header>
      <mv-escolha-do-responsavel
        [inicial]="inicial"
        [erros]="erros()"
        (mudou)="escolha.set($event)"
      />
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Voltar</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
          {{ enviando() ? 'Salvando…' : 'Confirmar' }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-avisar.scss',
})
export class ModalTrocarResponsavel {
  protected readonly pendencia = inject<Pendencia>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<FimDaTroca>>(DialogRef);
  private readonly servico = inject(PendenciasService);

  protected readonly titulo = `${noComeco(this.pendencia.alvo.rotulo)} · ${this.pendencia.nomeDaCategoria}`;
  protected readonly inicial: Escolha = {
    eu: false,
    papel: this.pendencia.responsavel.papel,
    pessoaId: this.pendencia.responsavel.pessoaId,
    prazo: this.pendencia.prazo ? local(new Date(this.pendencia.prazo)) : null,
  };
  protected readonly escolha = signal<Escolha>(this.inicial);
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.erros.set({});
    this.falha.set(null);
    this.servico.trocar(this.pendencia, this.escolha()).subscribe({
      next: (p) => this.dialogo.close({ tipo: 'trocado', pendencia: p }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const problema = problemaDaApi(e);
        if (e.status === 409) {
          this.dialogo.close({
            tipo: 'desatualizada',
            mensagem: problema.title ?? FALHA_AO_SALVAR,
          });
        } else if (e.status === 422 && problema.erros) {
          this.erros.set(problema.erros);
        } else if ((e.status === 404 || e.status === 403) && problema.title) {
          this.falha.set(problema.title);
        } else {
          this.falha.set(FALHA_AO_SALVAR);
        }
      },
    });
  }
}
