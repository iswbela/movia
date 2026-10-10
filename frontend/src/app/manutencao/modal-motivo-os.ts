import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { FALHA_AO_MUDAR, ManutencaoService, OrdemDeServico } from './manutencao';
import { FimDoModal, problemaDaApi } from './modal-concluir-os';

export interface DadosDoModalDeMotivo {
  modo: 'cancelar' | 'reabrir';
  os: OrdemDeServico;
}

const MOTIVO_MINIMO = 3;
const MOTIVO_MAXIMO = 300;

/** Textos de cada modo (024b RN-11 e RN-12). */
const TEXTOS = {
  cancelar: {
    titulo: (numero: string) => `Cancelar a ${numero}?`,
    sub: 'A OS sai do quadro e fica em “Mostrar canceladas”, com o motivo. OS não é apagada.',
    exemplo: 'Ex.: duplicada, feita junto com a OS-0228.',
    voltar: 'Voltar',
    confirmar: 'Cancelar OS',
    enviando: 'Cancelando…',
  },
  reabrir: {
    titulo: (numero: string) => `Reabrir a ${numero} como retrabalho?`,
    sub: 'O serviço volta para Em diagnóstico e a OS fica marcada como RETRABALHO. Os custos já informados ficam guardados.',
    exemplo: 'Ex.: freio voltou a chiar 2 dias depois.',
    voltar: 'Voltar',
    confirmar: 'Reabrir',
    enviando: 'Reabrindo…',
  },
} as const;

/**
 * Modais "Cancelar a OS-0240?" e "Reabrir a OS-0235 como retrabalho?" (024b RN-11 e RN-12): motivo
 * obrigatório, de 3 a 300 caracteres. O botão de confirmar só habilita com motivo.
 */
@Component({
  selector: 'mv-modal-motivo-os',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-motivo">{{ textos.titulo(dados.os.numero) }}</h2>
      <p class="sub">{{ textos.sub }}</p>
      <div class="campos">
        <div class="campo largo" [class.invalido]="erro()">
          <label for="mv-motivo">Motivo</label>
          <textarea
            id="mv-motivo"
            [attr.maxlength]="maximo"
            [placeholder]="textos.exemplo"
            [value]="motivo()"
            [attr.aria-invalid]="!!erro()"
            (input)="motivo.set(valorDe($event))"
          ></textarea>
          <p class="dica">{{ textos.exemplo }}</p>
          @if (erro(); as mensagem) {
            <p class="erro" role="alert">{{ mensagem }}</p>
          }
        </div>
      </div>
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">
          {{ textos.voltar }}
        </button>
        <button
          type="button"
          class="principal"
          [disabled]="!temMotivo() || enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? textos.enviando : textos.confirmar }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-da-os.scss',
})
export class ModalMotivoOs {
  protected readonly dados = inject<DadosDoModalDeMotivo>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<FimDoModal>>(DialogRef);
  private readonly servico = inject(ManutencaoService);

  protected readonly textos = TEXTOS[this.dados.modo];
  protected readonly maximo = MOTIVO_MAXIMO;
  protected readonly motivo = signal('');
  protected readonly temMotivo = computed(() => this.motivo().trim().length > 0);
  protected readonly erro = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  protected confirmar(): void {
    const motivo = this.motivo().trim();
    if (!motivo || this.enviando()) {
      return;
    }
    if (motivo.length < MOTIVO_MINIMO || motivo.length > MOTIVO_MAXIMO) {
      this.erro.set('Escreva o motivo com 3 a 300 caracteres.');
      return;
    }
    this.erro.set(null);
    this.falha.set(null);
    this.enviando.set(true);
    const { os, modo } = this.dados;
    const pedido: Observable<OrdemDeServico> =
      modo === 'cancelar'
        ? this.servico.cancelar(os.id, os.status, motivo)
        : this.servico.reabrir(os.id, os.status, motivo);
    pedido.subscribe({
      next: (alterada) => this.dialogo.close({ tipo: 'alterada', os: alterada }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const problema = problemaDaApi(e);
        if (e.status === 409) {
          this.dialogo.close({
            tipo: 'conflito',
            mensagem: problema.titulo ?? FALHA_AO_MUDAR,
            desatualizada: !!problema.statusAtual,
          });
        } else if (e.status === 422 && problema.titulo) {
          this.erro.set(problema.titulo);
        } else if (e.status === 403 && problema.titulo) {
          this.falha.set(problema.titulo);
        } else {
          this.falha.set(FALHA_AO_MUDAR);
        }
      },
    });
  }
}
