import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

import { FALHA_AO_SALVAR, Pendencia, PendenciasService, problemaDaApi } from './pendencia';

export interface DadosDoEncerramento {
  pendencia: Pendencia;
  tipo: 'resolver' | 'cancelar';
}

/** Como o modal fecha: o aviso encerrado e a mensagem ("Aviso resolvido." ou "Aviso cancelado."). */
export interface FimDoEncerramento {
  pendencia: Pendencia;
  mensagem: string;
}

export const CONTE_O_QUE_FOI_FEITO = 'Conte o que foi feito.';
export const INFORME_O_MOTIVO = 'Informe o motivo.';
export const DE_3_A_300 = 'Use de 3 a 300 caracteres.';

/**
 * "Dar como resolvido" (016c, RN-8: "O que foi feito?", obrigatório) e "Cancelar aviso" (RN-9: o motivo,
 * obrigatório, e o aviso de que trocas e conserto já feitos continuam valendo). De 3 a 300 caracteres. Um
 * envio por vez.
 */
@Component({
  selector: 'mv-modal-encerrar',
  template: `
    <div class="modal" role="document">
      <header class="cabeca">
        <h2 id="mv-titulo-encerrar">
          {{ resolver ? 'Dar como resolvido' : 'Cancelar este aviso?' }}
        </h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="dialogo.close()">×</button>
      </header>
      @if (!resolver) {
        <p class="sub">O aviso sai das listas e fica no histórico, com o motivo. Nada é apagado.</p>
        @if (comSolucao) {
          <p class="repetido" role="note">As trocas e o conserto já feitos continuam valendo.</p>
        }
      }
      <div class="campo largo" [class.invalido]="erro()">
        <label for="mv-texto-do-encerramento">{{ resolver ? 'O que foi feito?' : 'Motivo' }}</label>
        <textarea
          id="mv-texto-do-encerramento"
          maxlength="300"
          [attr.aria-invalid]="!!erro()"
          [placeholder]="resolver ? 'Ex.: Pneu trocado na garagem às 09:40.' : 'Ex.: avisado no ônibus errado.'"
          [value]="texto()"
          (input)="texto.set(valor($event))"
        ></textarea>
        @if (erro(); as e) {
          <p class="erro" role="alert">{{ e }}</p>
        }
      </div>
      @if (falha(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Voltar</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
          {{ resolver ? 'Dar como resolvido' : 'Cancelar aviso' }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-avisar.scss',
})
export class ModalEncerrar {
  private readonly dados = inject<DadosDoEncerramento>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<FimDoEncerramento>>(DialogRef);
  private readonly servico = inject(PendenciasService);

  protected readonly resolver = this.dados.tipo === 'resolver';
  protected readonly comSolucao = !!this.dados.pendencia.solucaoAplicada || !!this.dados.pendencia.os;
  protected readonly texto = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected valor(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    const texto = this.texto().trim();
    if (!texto) {
      this.erro.set(this.resolver ? CONTE_O_QUE_FOI_FEITO : INFORME_O_MOTIVO);
      return;
    }
    if (texto.length < 3 || texto.length > 300) {
      this.erro.set(DE_3_A_300);
      return;
    }
    this.erro.set(null);
    this.falha.set(null);
    this.enviando.set(true);
    const id = this.dados.pendencia.id;
    const pedido: Observable<FimDoEncerramento> = this.resolver
      ? this.servico.resolver(id, texto)
      : this.servico
          .cancelar(id, texto)
          .pipe(map((p) => ({ pendencia: p, mensagem: 'Aviso cancelado.' })));
    pedido.subscribe({
      next: (fim) => this.dialogo.close(fim),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const problema = problemaDaApi(e);
        if (e.status === 422 && problema.title) {
          this.erro.set(problema.title);
        } else {
          this.falha.set(e.status === 0 ? FALHA_AO_SALVAR : (problema.title ?? FALHA_AO_SALVAR));
        }
      },
    });
  }
}
