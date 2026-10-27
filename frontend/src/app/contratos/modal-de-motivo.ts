import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { Cliente, Contrato, ContratosService, dataBr } from './contrato';

/** Os três modais com motivo de Clientes e contratos (014c RN-6, RN-15 e RN-16). */
export type DadosDoModalDeMotivo =
  | { tipo: 'desativar'; cliente: Cliente }
  | { tipo: 'encerrar'; contrato: Contrato; hoje: string }
  | { tipo: 'cancelar'; contrato: Contrato };

export const AVISO_DO_ENCERRAMENTO =
  'Depois dessa data, o Movia não gera mais viagens para este contrato. Viagens já marcadas depois dela não são ' +
  'canceladas sozinhas: confira em Viagens.';

/**
 * Modal "Desativar o cliente", "Encerrar o contrato" e "Cancelar o encerramento", no padrão do modal de
 * desativar o ônibus: o motivo é obrigatório (texto livre, até 200 caracteres) e a API confere tudo de novo.
 */
@Component({
  selector: 'mv-modal-de-motivo',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-motivo">{{ titulo }}</h2>
      <p class="sub">{{ subtitulo }}</p>
      @if (dados.tipo === 'encerrar') {
        <p class="aviso">{{ aviso }}</p>
        <label class="campo">
          Data de encerramento
          <input
            type="date"
            [min]="dados.hoje"
            [max]="dados.contrato.vigenciaFim"
            [value]="data()"
            [attr.aria-invalid]="!!erroDaData()"
            (input)="data.set(valor($event)); erroDoServidor.set({})"
          />
          @if (erroDaData(); as erro) {
            <span class="erro" role="alert">{{ erro }}</span>
          }
        </label>
      }
      <label class="campo">
        Motivo
        <input
          maxlength="200"
          [value]="motivo()"
          [attr.aria-invalid]="!!erroDoMotivo()"
          (input)="motivo.set(valor($event)); erroDoServidor.set({})"
        />
        @if (erroDoMotivo(); as erro) {
          <span class="erro" role="alert">{{ erro }}</span>
        }
      </label>
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Voltar</button>
        <button type="button" class="principal" [disabled]="enviando()" [attr.aria-busy]="enviando()" (click)="confirmar()">
          {{ enviando() ? 'Salvando…' : botao }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-de-motivo.scss',
})
export class ModalDeMotivo {
  protected readonly dados = inject<DadosDoModalDeMotivo>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<Cliente | Contrato>>(DialogRef);
  private readonly servico = inject(ContratosService);

  protected readonly aviso = AVISO_DO_ENCERRAMENTO;
  protected readonly titulo =
    this.dados.tipo === 'desativar'
      ? `Desativar o cliente ${this.dados.cliente.nome}?`
      : this.dados.tipo === 'encerrar'
        ? `Encerrar o contrato ${this.dados.contrato.numero}?`
        : `Cancelar o encerramento do ${this.dados.contrato.numero}?`;
  protected readonly subtitulo =
    this.dados.tipo === 'desativar'
      ? 'Ele não aparece mais na hora de lançar coisa nova. Os contratos encerrados, as viagens, as medições e as contas dele continuam onde estão.'
      : this.dados.tipo === 'encerrar'
        ? `O contrato opera até o fim do dia escolhido. Nada é apagado. Fim da vigência: ${dataBr(this.dados.contrato.vigenciaFim)}.`
        : `O fim volta para ${dataBr(this.dados.contrato.vigenciaFim)}, o fim da vigência.`;
  protected readonly botao =
    this.dados.tipo === 'desativar'
      ? 'Desativar'
      : this.dados.tipo === 'encerrar'
        ? 'Encerrar contrato'
        : 'Cancelar encerramento';

  protected readonly data = signal('');
  protected readonly motivo = signal('');
  protected readonly tentou = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly erroDoServidor = signal<Record<string, string>>({});

  protected readonly erroDaData = computed(() => {
    const servidor = this.erroDoServidor()['data'];
    if (servidor || !this.tentou() || this.dados.tipo !== 'encerrar') {
      return servidor ?? null;
    }
    const data = this.data();
    const fim = this.dados.contrato.vigenciaFim;
    if (!data) {
      return 'Informe a data de encerramento.';
    }
    if (data < this.dados.hoje) {
      return 'A data de encerramento não pode ser antes de hoje.';
    }
    if (data > fim) {
      return `A data de encerramento não pode passar do fim da vigência (${dataBr(fim)}).`;
    }
    return null;
  });

  protected readonly erroDoMotivo = computed(() => {
    const servidor = this.erroDoServidor()['motivo'];
    if (servidor) {
      return servidor;
    }
    return this.tentou() && !this.motivo().trim() ? 'Informe o motivo.' : null;
  });

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    this.tentou.set(true);
    if (this.erroDaData() || this.erroDoMotivo()) {
      return;
    }
    const motivo = this.motivo().trim();
    let pedido: Observable<Cliente | Contrato>;
    switch (this.dados.tipo) {
      case 'desativar':
        pedido = this.servico.desativarCliente(this.dados.cliente.id, this.dados.cliente.versao, motivo);
        break;
      case 'encerrar':
        pedido = this.servico.encerrar(this.dados.contrato.id, this.dados.contrato.versao, this.data(), motivo);
        break;
      default:
        pedido = this.servico.cancelarEncerramento(this.dados.contrato.id, this.dados.contrato.versao, motivo);
    }
    this.enviando.set(true);
    this.falha.set(null);
    pedido.subscribe({
      next: (r) => this.dialogo.close(r),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const corpo = e.error as { title?: string; erros?: Record<string, string> } | null;
        if (e.status === 422 && corpo?.erros) {
          this.erroDoServidor.set(corpo.erros);
        } else if (e.status === 0 || e.status >= 500) {
          this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
        } else {
          this.falha.set(corpo?.title ?? 'Não foi possível salvar agora. Tente de novo.');
        }
      },
    });
  }
}
