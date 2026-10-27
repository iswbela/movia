import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import {
  FALHA_AO_SALVAR,
  Linha,
  LinhaGravada,
  LinhasService,
  dataDigitadaDaLinha,
  textoDaDataDaLinha,
} from './linha';

/**
 * Modal "Desativar a linha N?" (014d, RN-14), no padrão do Desativar do ônibus: o motivo é obrigatório (3 a
 * 300 caracteres) e a "Última viagem em" vem com hoje (não pode ser antes). Mostra quantas viagens marcadas
 * a linha tem depois dessa data: elas continuam, e nada é cancelado sozinho.
 */
@Component({
  selector: 'mv-modal-desativar-linha',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-desativar">Desativar a linha {{ linha.codigo }}?</h2>
      <p class="sub">
        A linha deixa de gerar viagens a partir do dia seguinte à última viagem. A ficha, os pontos,
        os turnos e o histórico continuam no filtro “Mostrar desativadas”.
      </p>
      <label class="campo">
        Motivo
        <textarea
          maxlength="300"
          placeholder="Ex.: Cliente encerrou a rota"
          [value]="motivo()"
          [attr.aria-invalid]="tentou() && !motivoValido()"
          (input)="motivo.set(valor($event)); falha.set('')"
        ></textarea>
        @if (tentou() && !motivoValido()) {
          <span class="erro" role="alert">Informe o motivo.</span>
        }
      </label>
      <label class="campo">
        Última viagem em
        <input
          inputmode="numeric"
          placeholder="dd/mm/aaaa"
          [value]="data()"
          [attr.aria-invalid]="!!erroDaData()"
          (input)="mudarData(valor($event))"
        />
        @if (erroDaData(); as erro) {
          <span class="erro" role="alert">{{ erro }}</span>
        }
      </label>
      @if (marcadas() !== null && dataIso(); as dia) {
        <p class="marcadas" role="status">{{ textoDasMarcadas(dia) }}</p>
      }
      @if (falha(); as mensagem) {
        <p class="erro" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
          Desativar linha
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(620px, calc(100vw - 32px));
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    h2 {
      margin: 0;
      font: 600 22px/1.25 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .sub,
    .marcadas {
      margin: 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .marcadas {
      font-weight: 600;
      color: var(--mv-lista-texto);
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font: 700 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    textarea,
    input {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 12px;
      background: var(--mv-casca-fundo);
      font: 600 15px/1.3 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    textarea {
      min-height: 80px;
      resize: vertical;
    }
    [aria-invalid='true'] {
      border-color: var(--mv-aviso-campo);
    }
    .erro {
      margin: 0;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-aviso-campo);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 8px;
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
      opacity: 0.5;
      cursor: default;
    }
  `,
})
export class ModalDesativarLinha implements OnInit {
  protected readonly linha = inject<Linha>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<LinhaGravada>>(DialogRef);
  private readonly servico = inject(LinhasService);
  private readonly hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(inject(Relogio).agora());

  protected readonly motivo = signal('');
  protected readonly data = signal(textoDaDataDaLinha(this.hoje));
  protected readonly marcadas = signal<number | null>(null);
  protected readonly tentou = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal('');
  protected readonly motivoValido = computed(() => this.motivo().trim().length >= 3);
  protected readonly dataIso = computed(() => {
    const iso = dataDigitadaDaLinha(this.data());
    return iso && iso >= this.hoje ? iso : null;
  });
  protected readonly erroDaData = computed(() => {
    const iso = dataDigitadaDaLinha(this.data());
    if (!iso) {
      return 'Informe a data em dd/mm/aaaa.';
    }
    return iso < this.hoje ? 'A última viagem não pode ser antes de hoje.' : null;
  });

  ngOnInit(): void {
    this.contar();
  }

  protected mudarData(texto: string): void {
    this.data.set(texto);
    this.falha.set('');
    this.contar();
  }

  private contar(): void {
    const dia = this.dataIso();
    this.marcadas.set(null);
    if (!dia) {
      return;
    }
    this.servico.marcadasDepois(this.linha.id, dia).subscribe({
      next: (r) => {
        if (this.dataIso() === dia) {
          this.marcadas.set(r.marcadas);
        }
      },
      error: () => this.marcadas.set(null),
    });
  }

  /** "Esta linha tem 8 viagens marcadas depois de 14/10/2026. Elas continuam; ..." (RN-14). */
  protected textoDasMarcadas(dia: string): string {
    const n = this.marcadas() ?? 0;
    const data = textoDaDataDaLinha(dia);
    if (n === 0) {
      return `Esta linha não tem viagens marcadas depois de ${data}.`;
    }
    const viagens = n === 1 ? '1 viagem marcada' : `${n} viagens marcadas`;
    const continuam =
      n === 1
        ? 'Ela continua; cancele em Viagens se não for rodar.'
        : 'Elas continuam; cancele em Viagens as que não vão rodar.';
    return `Esta linha tem ${viagens} depois de ${data}. ${continuam}`;
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected confirmar(): void {
    this.tentou.set(true);
    const dia = this.dataIso();
    if (!this.motivoValido() || !dia) {
      return;
    }
    this.enviando.set(true);
    this.servico
      .desativar(this.linha.id, this.linha.versao ?? 0, this.motivo().trim(), dia)
      .subscribe({
        next: (g) => this.dialogo.close(g),
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const corpo = e.error as { title?: string } | null;
          this.falha.set(
            e.status >= 400 && e.status < 500 && corpo?.title ? corpo.title : FALHA_AO_SALVAR,
          );
        },
      });
  }
}
