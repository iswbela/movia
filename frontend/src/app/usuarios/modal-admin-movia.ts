import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { PessoaDaEmpresa, UsuariosService } from './usuarios';

export interface DadosDoModalAdminMovia {
  pessoa: PessoaDaEmpresa;
  /** `tornar` dá a marca; `retirar` tira (050c, RN-7). */
  acao: 'tornar' | 'retirar';
}

/**
 * Confirmação de "Tornar admin Movia" e "Retirar admin Movia" (050c, RN-7), no padrão do modal "Gerar nova senha
 * provisória" (009). Ao confirmar, chama a API e fecha com o nome da pessoa; "Cancelar" fecha sem mudar nada.
 */
@Component({
  selector: 'mv-modal-admin-movia',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-admin-movia">
        @if (dados.acao === 'tornar') {
          Tornar {{ dados.pessoa.nome }} admin Movia?
        } @else {
          Retirar {{ dados.pessoa.nome }} de admin Movia?
        }
      </h2>
      <p class="sub">
        @if (dados.acao === 'tornar') {
          A pessoa passa a acessar todos os clientes, com as permissões do Administrador, e sai do
          Movia em todos os aparelhos. Os vínculos ativos com clientes serão desativados.
        } @else {
          A pessoa deixa de acessar todos os clientes e sai do Movia em todos os aparelhos.
          Os vínculos anteriores continuam desativados. Para acessar um cliente, será preciso reativar
          o vínculo ou conceder um novo acesso.
        }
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
          (click)="confirmar()"
        >
          @if (enviando()) {
            Salvando…
          } @else if (dados.acao === 'tornar') {
            Tornar admin Movia
          } @else {
            Retirar admin Movia
          }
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
export class ModalAdminMovia {
  protected readonly dados = inject<DadosDoModalAdminMovia>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<string>>(DialogRef);
  private readonly servico = inject(UsuariosService);

  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const id = this.dados.pessoa.id;
    const pedido =
      this.dados.acao === 'tornar'
        ? this.servico.tornarAdminMovia(id)
        : this.servico.retirarAdminMovia(id);
    pedido.subscribe({
      next: (r) => this.dialogo.close(r.nome),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.falha.set(
          titulo && e.status >= 400 && e.status < 500
            ? titulo
            : 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }
}
