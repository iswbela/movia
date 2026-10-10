import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, WritableSignal, inject, signal } from '@angular/core';

import {
  CAMPOS_FALTANDO,
  FALHA_AO_MUDAR,
  ManutencaoService,
  OrdemDeServico,
  ResultadoDaConclusao,
  km,
  kmNoCampo,
  lerKm,
  lerReais,
  reaisNoCampo,
  textoDoFaltam,
} from './manutencao';

/** Como o modal termina: concluída, ou recusada pela API com 409 (o quadro precisa saber). */
export type FimDoModal =
  | { tipo: 'concluida'; resultado: ResultadoDaConclusao }
  | { tipo: 'alterada'; os: OrdemDeServico }
  | { tipo: 'conflito'; mensagem: string; desatualizada: boolean };

type Campo = 'custoPecas' | 'custoMaoObra' | 'km' | 'observacao';

const VALOR_FORA_DA_FAIXA = 'Informe um valor entre R$ 0,00 e R$ 999.999,99';
const VALOR_MAXIMO = 999_999.99;
const KM_MAXIMO = 9_999_999;

/** Lê o 409 e o 422 da API (ProblemDetail): título, erros por campo e o status gravado (RN-5). */
export function problemaDaApi(e: HttpErrorResponse): {
  titulo: string | null;
  erros: Record<string, string>;
  statusAtual: string | null;
} {
  const corpo = (e.error ?? {}) as {
    title?: string;
    erros?: Record<string, string>;
    statusAtual?: string;
  };
  return {
    titulo: corpo.title ?? null,
    erros: corpo.erros ?? {},
    statusAtual: corpo.statusAtual ?? null,
  };
}

/**
 * Modal "Concluir a OS-0238" (024b RN-7 e RN-8): custo de peças e de mão de obra (pré-preenchidos
 * com o que já está na OS), km do ônibus na conclusão (nunca pré-preenchido) e observação; para OS
 * preventiva, os itens do plano que serão atualizados. Valida na tela e de novo na API. Sem rede, o
 * modal continua aberto com o que foi digitado (CA-18).
 */
@Component({
  selector: 'mv-modal-concluir-os',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-concluir">Concluir a {{ os.numero }}</h2>
      <p class="sub">Ônibus {{ os.veiculo }}. Informe os custos e o km do ônibus na conclusão.</p>
      @if (geral(); as mensagem) {
        <p class="geral" role="alert">{{ mensagem }}</p>
      }
      <div class="campos">
        <div class="campo" [class.invalido]="erros()['custoPecas']">
          <label for="mv-pecas">Custo de peças (R$)</label>
          <input
            id="mv-pecas"
            inputmode="decimal"
            autocomplete="off"
            [value]="pecas()"
            [attr.aria-invalid]="!!erros()['custoPecas']"
            (input)="pecas.set(valorDe($event))"
            (blur)="formatarReais(pecas)"
          />
          @if (erros()['custoPecas']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="erros()['custoMaoObra']">
          <label for="mv-mao-de-obra">Custo de mão de obra (R$)</label>
          <input
            id="mv-mao-de-obra"
            inputmode="decimal"
            autocomplete="off"
            [value]="maoDeObra()"
            [attr.aria-invalid]="!!erros()['custoMaoObra']"
            (input)="maoDeObra.set(valorDe($event))"
            (blur)="formatarReais(maoDeObra)"
          />
          @if (erros()['custoMaoObra']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="erros()['km']">
          <label for="mv-km">Km do ônibus na conclusão</label>
          <input
            id="mv-km"
            inputmode="numeric"
            autocomplete="off"
            [value]="kmDigitado()"
            [attr.aria-invalid]="!!erros()['km']"
            (input)="kmDigitado.set(valorDe($event))"
            (blur)="formatarKm()"
          />
          <p class="dica">{{ dicaDoKm }}</p>
          @if (erros()['km']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
        <div class="campo largo" [class.invalido]="erros()['observacao']">
          <label for="mv-observacao">Observação (opcional)</label>
          <textarea
            id="mv-observacao"
            maxlength="500"
            [value]="observacao()"
            (input)="observacao.set(valorDe($event))"
          ></textarea>
          @if (erros()['observacao']; as erro) {
            <p class="erro">{{ erro }}</p>
          }
        </div>
      </div>
      @if (os.tipo === 'preventiva') {
        <section class="itens" aria-labelledby="mv-itens-do-plano">
          <h3 id="mv-itens-do-plano">Itens do plano que serão atualizados</h3>
          @if (os.itensDoPlano?.length) {
            <ul>
              @for (p of os.itensDoPlano; track p.id) {
                <li>{{ p.item }} · {{ textoDoFaltam(p) }}</li>
              }
            </ul>
          } @else {
            <p>Esta OS não está ligada a nenhum item do plano preventivo.</p>
          }
        </section>
      }
      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="concluir()">
          {{ enviando() ? 'Concluindo…' : 'Concluir OS' }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './modal-da-os.scss',
})
export class ModalConcluirOs {
  protected readonly os = inject<OrdemDeServico>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<FimDoModal>>(DialogRef);
  private readonly servico = inject(ManutencaoService);

  protected readonly pecas = signal(reaisNoCampo(this.os.custoPecas));
  protected readonly maoDeObra = signal(reaisNoCampo(this.os.custoMaoObra));
  protected readonly kmDigitado = signal('');
  protected readonly observacao = signal('');
  protected readonly erros = signal<Partial<Record<Campo, string>>>({});
  protected readonly geral = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly dicaDoKm =
    this.os.kmAtual != null
      ? `Km atual no sistema: ${km(this.os.kmAtual)}.`
      : 'Sem km atual no sistema.';

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected formatarReais(campo: WritableSignal<string>): void {
    const valor = lerReais(campo());
    if (valor != null && !Number.isNaN(valor)) {
      campo.set(reaisNoCampo(valor));
    }
  }

  protected formatarKm(): void {
    const valor = lerKm(this.kmDigitado());
    if (valor != null && !Number.isNaN(valor)) {
      this.kmDigitado.set(kmNoCampo(valor));
    }
  }

  protected concluir(): void {
    if (this.enviando()) {
      return;
    }
    const pecas = lerReais(this.pecas());
    const maoDeObra = lerReais(this.maoDeObra());
    const kmInformado = lerKm(this.kmDigitado());
    const erros = this.validar(pecas, maoDeObra, kmInformado);
    const faltando = pecas == null || maoDeObra == null || kmInformado == null;
    this.erros.set(erros);
    this.falha.set(null);
    this.geral.set(
      faltando
        ? CAMPOS_FALTANDO
        : Object.keys(erros).length
          ? 'Corrija os campos marcados para continuar.'
          : null,
    );
    if (Object.keys(erros).length) {
      return;
    }
    this.enviando.set(true);
    const observacao = this.observacao().trim();
    this.servico
      .concluir(this.os.id, {
        de: this.os.status,
        custoPecas: pecas!,
        custoMaoObra: maoDeObra!,
        km: kmInformado!,
        observacao: observacao || null,
      })
      .subscribe({
        next: (resultado) => this.dialogo.close({ tipo: 'concluida', resultado }),
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 409) {
            this.dialogo.close({
              tipo: 'conflito',
              mensagem: problema.titulo ?? FALHA_AO_MUDAR,
              desatualizada: !!problema.statusAtual,
            });
          } else if (e.status === 422) {
            this.erros.set(problema.erros);
            this.geral.set(problema.titulo);
          } else if (e.status === 403 && problema.titulo) {
            this.falha.set(problema.titulo);
          } else {
            this.falha.set(FALHA_AO_MUDAR);
          }
        },
      });
  }

  private validar(
    pecas: number | null,
    maoDeObra: number | null,
    kmInformado: number | null,
  ): Partial<Record<Campo, string>> {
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
    if (kmInformado == null) {
      erros.km = 'Informe o km do ônibus';
    } else if (Number.isNaN(kmInformado) || kmInformado < 0 || kmInformado > KM_MAXIMO) {
      erros.km = 'Km entre 0 e 9.999.999';
    } else if (this.os.kmAtual != null && kmInformado < this.os.kmAtual) {
      erros.km = `O km não pode ser menor que o km atual do ônibus (${km(this.os.kmAtual)}).`;
    }
    return erros;
  }
}
