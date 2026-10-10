import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, WritableSignal, inject, signal } from '@angular/core';

import {
  FALHA_AO_SALVAR,
  ManutencaoService,
  OrdemDeServico,
  ResultadoDaEdicao,
  lerReais,
  reaisNoCampo,
} from './manutencao';
import { problemaDaApi } from './modal-concluir-os';

type Campo = 'custoPecas' | 'custoMaoObra' | 'motivo';

const VALOR_MAXIMO = 999_999.99;
const VALOR_FORA_DA_FAIXA = 'Informe um valor entre R$ 0,00 e R$ 999.999,99';
const MOTIVO_MINIMO = 3;
const MOTIVO_MAXIMO = 300;

/**
 * Modal "Corrigir custos da OS-0235" (024c RN-8): peças e mão de obra de uma OS concluída, com os
 * valores gravados já preenchidos, e o motivo obrigatório (3 a 300 caracteres). Km na conclusão e
 * plano não se corrigem aqui. Valores com as regras da conclusão (024b RN-8). Sem rede, o modal
 * continua aberto com o que foi digitado.
 */
@Component({
  selector: 'mv-modal-custos-os',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-custos">Corrigir custos da {{ os.numero }}</h2>
      <p class="sub">
        Os valores corrigidos e o motivo ficam no histórico da OS. Km na conclusão e plano
        preventivo não mudam aqui.
      </p>
      <div class="campos">
        <div class="campo" [class.invalido]="erros()['custoPecas']">
          <label for="mv-custo-pecas">Peças (R$)</label>
          <input
            id="mv-custo-pecas"
            inputmode="decimal"
            autocomplete="off"
            [value]="pecas()"
            [attr.aria-invalid]="!!erros()['custoPecas']"
            (input)="pecas.set(valorDe($event))"
            (blur)="formatar(pecas)"
          />
          @if (erros()['custoPecas']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="erros()['custoMaoObra']">
          <label for="mv-custo-mao-de-obra">Mão de obra (R$)</label>
          <input
            id="mv-custo-mao-de-obra"
            inputmode="decimal"
            autocomplete="off"
            [value]="maoDeObra()"
            [attr.aria-invalid]="!!erros()['custoMaoObra']"
            (input)="maoDeObra.set(valorDe($event))"
            (blur)="formatar(maoDeObra)"
          />
          @if (erros()['custoMaoObra']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
        <div class="campo largo" [class.invalido]="erros()['motivo']">
          <label for="mv-motivo-custos">Motivo</label>
          <textarea
            id="mv-motivo-custos"
            [attr.maxlength]="motivoMaximo"
            placeholder="Ex.: Nota da peça chegou com outro valor."
            [value]="motivo()"
            [attr.aria-invalid]="!!erros()['motivo']"
            (input)="motivo.set(valorDe($event))"
          ></textarea>
          @if (erros()['motivo']; as erro) {
            <p class="erro" role="alert">{{ erro }}</p>
          }
        </div>
      </div>
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="corrigir()">
          {{ enviando() ? 'Salvando…' : 'Corrigir custos' }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-da-os.scss',
})
export class ModalCustosOs {
  protected readonly os = inject<OrdemDeServico>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDaEdicao>>(DialogRef);
  private readonly servico = inject(ManutencaoService);

  protected readonly motivoMaximo = MOTIVO_MAXIMO;
  protected readonly pecas = signal(reaisNoCampo(this.os.custoPecas));
  protected readonly maoDeObra = signal(reaisNoCampo(this.os.custoMaoObra));
  protected readonly motivo = signal('');
  protected readonly erros = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected formatar(campo: WritableSignal<string>): void {
    const valor = lerReais(campo());
    if (valor != null && !Number.isNaN(valor)) {
      campo.set(reaisNoCampo(valor));
    }
  }

  protected corrigir(): void {
    if (this.enviando()) {
      return;
    }
    const pecas = lerReais(this.pecas());
    const maoDeObra = lerReais(this.maoDeObra());
    const motivo = this.motivo().trim();
    const erros: Partial<Record<Campo, string>> = {};
    const valor = (campo: Campo, v: number | null, vazio: string) => {
      if (v == null) {
        erros[campo] = vazio;
      } else if (Number.isNaN(v) || v < 0 || v > VALOR_MAXIMO) {
        erros[campo] = VALOR_FORA_DA_FAIXA;
      }
    };
    valor('custoPecas', pecas, 'Informe o custo de peças');
    valor('custoMaoObra', maoDeObra, 'Informe o custo de mão de obra');
    if (!motivo) {
      erros.motivo = 'Informe o motivo.';
    } else if (motivo.length < MOTIVO_MINIMO || motivo.length > MOTIVO_MAXIMO) {
      erros.motivo = 'Escreva o motivo com 3 a 300 caracteres.';
    }
    this.erros.set(erros);
    this.falha.set(null);
    if (Object.keys(erros).length) {
      return;
    }
    this.enviando.set(true);
    this.servico
      .corrigirCustos(this.os.id, {
        versao: this.os.versao,
        custoPecas: pecas!,
        custoMaoObra: maoDeObra!,
        motivo,
      })
      .subscribe({
        next: (resultado) => this.dialogo.close(resultado),
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && Object.keys(problema.erros).length) {
            this.erros.set(problema.erros);
          } else if (e.status === 422 && problema.titulo) {
            this.erros.set({ motivo: problema.titulo });
          } else if (
            (e.status === 409 || e.status === 403 || e.status === 404) &&
            problema.titulo
          ) {
            this.falha.set(problema.titulo);
          } else {
            this.falha.set(FALHA_AO_SALVAR);
          }
        },
      });
  }
}
