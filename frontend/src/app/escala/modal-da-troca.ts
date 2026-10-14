import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { AfastarDoConflito, Candidato, CampoDaTroca, EscalaService } from './escala-api';
import {
  NOTA_DA_TROCA,
  TrocaNaTela,
  ViagemDaTroca,
  avisoDaTroca,
  pedidoDaTroca,
  tituloDaTroca,
  viagensDaTroca,
} from './troca';

/**
 * O que abre o modal (015b):
 * - "lista": "Trocar veículo" ou "Trocar motorista" na viagem selecionada, com quem pode substituir
 *   (RN-5) e, ao escolher, a confirmação;
 * - "confirmar": "Aplicar sugestão" (RN-6), direto na confirmação;
 * - "afastar": "Afastar após a chegada" (RN-8).
 *
 * {@code recarregar} atualiza a escala quando a API recusa (409 ou 422), com o modal aberto (CA-10).
 */
export type DadosDaTroca =
  | { modo: 'lista'; campo: CampoDaTroca; viagem: ViagemDaTroca; recarregar: () => void }
  | { modo: 'confirmar'; troca: TrocaNaTela; recarregar: () => void }
  | { modo: 'afastar'; afastar: AfastarDoConflito; recarregar: () => void };

/** A ação foi gravada; {@code aviso} vai para o rodapé. */
export interface ResultadoDaTroca {
  aviso: string;
}

const FALHA = 'Não foi possível salvar. Nada foi alterado. Verifique sua conexão e tente de novo.';
const MAXIMO = 300;

@Component({
  selector: 'mv-modal-da-troca',
  template: `
    <div class="modal" role="document">
      @if (dados.modo === 'afastar') {
        <h2 id="mv-titulo-troca">Afastar {{ dados.afastar.motorista }} após a chegada?</h2>
        <p class="sub">
          A viagem {{ dados.afastar.numero }} segue até o destino (chegada prevista
          {{ dados.afastar.chegada ?? '—' }}). Depois disso ele não entra em nenhuma viagem até
          regularizar a documentação.
        </p>
      } @else if (troca(); as t) {
        <h2 id="mv-titulo-troca">{{ titulo() }}</h2>
        <p class="sub">{{ descricao() }}</p>
        @if (t.naoAtende) {
          <p class="nao-atende" role="note">
            <span aria-hidden="true">!</span> Não atende: {{ t.naoAtende }}
          </p>
        }
        @if (!t.conflito) {
          <label class="campo">
            <span>Motivo (opcional)</span>
            <textarea
              rows="2"
              [attr.maxlength]="maximo"
              [value]="motivo()"
              (input)="motivo.set($any($event.target).value)"
              placeholder="Ex.: pedido do cliente"
            ></textarea>
          </label>
        }
        <p class="sub">{{ nota }}</p>
      } @else {
        <h2 id="mv-titulo-troca">{{ tituloDaLista }}</h2>
        <p class="sub">{{ resumoDaViagem }}</p>
        @switch (estado()) {
          @case ('carregando') {
            <ul class="candidatos" aria-busy="true" aria-label="Carregando quem pode substituir">
              @for (i of [1, 2, 3, 4]; track i) {
                <li class="esqueleto"><span></span><span></span></li>
              }
            </ul>
          }
          @case ('erro') {
            <div class="erro" role="alert">
              <p>Não foi possível carregar quem pode substituir. Verifique sua conexão.</p>
              <button type="button" class="secundario" (click)="carregar()">Tentar de novo</button>
            </div>
          }
          @default {
            @if (aptos().length > 0) {
              <h3>Podem substituir</h3>
              <ul class="candidatos" aria-label="Podem substituir">
                @for (c of aptos(); track c.id) {
                  <li>
                    <button type="button" class="candidato" (click)="escolher(c)">
                      <b>{{ c.rotulo }}</b>
                      <span class="descricao">{{ c.descricao }}</span>
                      @if (c.sugerido) {
                        <span class="selo">Sugerido</span>
                      }
                    </button>
                  </li>
                }
              </ul>
            }
            @if (naoAtendem().length > 0) {
              <h3>Não atendem ao contrato</h3>
              <ul class="candidatos" aria-label="Não atendem ao contrato">
                @for (c of naoAtendem(); track c.id) {
                  <li>
                    <button type="button" class="candidato aviso" (click)="escolher(c)">
                      <b>{{ c.rotulo }}</b>
                      <span class="descricao">{{ c.descricao }}</span>
                      <span class="motivo">Não atende: {{ c.motivo }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
            @if (naoPodem().length > 0) {
              <h3>Não podem</h3>
              <ul class="candidatos" aria-label="Não podem">
                @for (c of naoPodem(); track c.id) {
                  <li class="candidato bloqueado" aria-disabled="true" [attr.title]="c.motivo">
                    <b>{{ c.rotulo }}</b>
                    <span class="descricao">{{ c.descricao }}</span>
                    <span class="motivo">{{ c.motivo }}</span>
                  </li>
                }
              </ul>
            }
            @if (candidatos().length === 0) {
              <p class="sub" role="status">Nenhum {{ campoNoTexto }} ativo para trocar.</p>
            }
          }
        }
      }

      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="voltar()">
          {{ dados.modo === 'lista' && troca() ? 'Voltar' : 'Cancelar' }}
        </button>
        @if (dados.modo === 'afastar' || troca()) {
          <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
            {{ dados.modo === 'afastar' ? 'Confirmar afastamento' : 'Confirmar troca' }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(520px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      box-sizing: border-box;
      overflow: auto;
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
      overflow-wrap: anywhere;
    }
    h3 {
      margin: 18px 0 6px;
      font: 700 14px/1.2 var(--mv-fonte);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mv-lista-apoio);
    }
    .sub {
      margin: 10px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .nao-atende {
      margin: 14px 0 0;
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--mv-alerta-critico-fundo);
      color: var(--mv-alerta-critico-texto);
      font: 600 15px/1.45 var(--mv-fonte);
    }
    .candidatos {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .candidato {
      display: grid;
      grid-template-columns: auto 1fr auto;
      gap: 2px 10px;
      align-items: center;
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border: 0;
      border-top: 1px solid var(--mv-lista-divisor);
      background: transparent;
      text-align: left;
      font: 400 14px/1.35 var(--mv-fonte);
      color: var(--mv-lista-texto);
      cursor: pointer;
    }
    button.candidato:hover {
      background: var(--mv-lista-linha-hover);
    }
    .candidato b {
      min-width: 52px;
    }
    .descricao {
      color: var(--mv-lista-apoio);
    }
    .motivo {
      grid-column: 2 / -1;
      font-weight: 600;
      color: var(--mv-alerta-critico-texto);
    }
    .bloqueado {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .bloqueado .motivo {
      color: var(--mv-viagem-nao-realizada-texto);
    }
    .selo {
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--mv-viagem-no-horario-fundo);
      color: var(--mv-viagem-no-horario-texto);
      font: 700 14px/1.4 var(--mv-fonte);
      white-space: nowrap;
    }
    .esqueleto {
      display: grid;
      grid-template-columns: 60px 1fr;
      gap: 12px;
      padding: 12px;
      border-top: 1px solid var(--mv-lista-divisor);
    }
    .esqueleto span {
      height: 18px;
      border-radius: 6px;
      background: var(--mv-lista-esqueleto);
    }
    .erro {
      margin-top: 14px;
      font: 400 15px/1.45 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .campo {
      display: flex;
      flex-direction: column;
      margin-top: 14px;
    }
    .campo > span {
      margin-bottom: 6px;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    textarea {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-caixa);
      border-radius: 12px;
      font: 400 15px/1.45 var(--mv-fonte);
      color: var(--mv-lista-texto);
      resize: vertical;
    }
    .falha {
      margin: 14px 0 0;
      font: 600 14px/1.4 var(--mv-fonte);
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
      border: 0;
      border-radius: 999px;
      font: 600 15px/1.5 var(--mv-fonte);
      cursor: pointer;
    }
    .secundario {
      padding: 12px 20px;
      background: var(--mv-lista-chip-neutro);
      color: var(--mv-lista-texto);
    }
    .principal {
      padding: 12px 22px;
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
      font-weight: 700;
    }
    .principal:hover:not(:disabled) {
      background: var(--mv-cor-marca-hover);
    }
    .principal:disabled {
      background: var(--mv-lista-borda-caixa);
      cursor: not-allowed;
    }
    button:focus-visible,
    textarea:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
    @media (max-width: 480px) {
      .modal {
        padding: 20px 18px;
      }
      .candidato {
        grid-template-columns: auto 1fr;
      }
      .acoes button {
        flex: 1 1 auto;
      }
    }
  `,
})
export class ModalDaTroca implements OnInit {
  protected readonly dados = inject<DadosDaTroca>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDaTroca>>(DialogRef);
  private readonly servico = inject(EscalaService);

  protected readonly nota = NOTA_DA_TROCA;
  protected readonly maximo = MAXIMO;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly candidatos = signal<Candidato[]>([]);
  protected readonly troca = signal<TrocaNaTela | null>(
    this.dados.modo === 'confirmar' ? this.dados.troca : null,
  );
  protected readonly motivo = signal('');
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected readonly aptos = computed(() => this.candidatos().filter((c) => c.grupo === 'APTO'));
  protected readonly naoAtendem = computed(() =>
    this.candidatos().filter((c) => c.grupo === 'NAO_ATENDE'),
  );
  protected readonly naoPodem = computed(() =>
    this.candidatos().filter((c) => c.grupo === 'NAO_PODE'),
  );
  protected readonly titulo = computed(() => {
    const t = this.troca();
    return t ? tituloDaTroca(t) : '';
  });
  protected readonly descricao = computed(() => {
    const t = this.troca();
    return t ? viagensDaTroca(t) : '';
  });

  protected readonly campoNoTexto =
    this.dados.modo === 'lista' && this.dados.campo === 'motorista' ? 'motorista' : 'veículo';
  /** "Quem pode substituir o 1012 na viagem 015". */
  protected readonly tituloDaLista =
    this.dados.modo === 'lista'
      ? `Quem pode substituir ${
          this.dados.campo === 'veiculo'
            ? `o ${this.dados.viagem.bloco.veiculo ?? 'veículo'}`
            : (this.dados.viagem.bloco.motorista ?? 'o motorista')
        } na viagem ${this.dados.viagem.bloco.numero}`
      : '';
  protected readonly resumoDaViagem =
    this.dados.modo === 'lista'
      ? `Linha ${this.dados.viagem.linha.codigo} — ${this.dados.viagem.bloco.saida}${
          this.dados.viagem.bloco.chegada ? `–${this.dados.viagem.bloco.chegada}` : ''
        }, ${this.dados.campo === 'veiculo' ? (this.dados.viagem.bloco.motorista ?? 'sem motorista') : (this.dados.viagem.bloco.veiculo ?? 'sem veículo')}.`
      : '';

  ngOnInit(): void {
    if (this.dados.modo === 'lista') {
      this.carregar();
    }
  }

  protected carregar(): void {
    if (this.dados.modo !== 'lista') {
      return;
    }
    this.estado.set('carregando');
    this.servico.candidatos(this.dados.campo, [this.dados.viagem.bloco.id]).subscribe({
      next: (lista) => {
        this.candidatos.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Só os aptos e os que não atendem ao contrato podem ser escolhidos (RN-2 a RN-4). */
  protected escolher(c: Candidato): void {
    if (this.dados.modo !== 'lista' || c.grupo === 'NAO_PODE') {
      return;
    }
    const escolhido = { id: c.id, rotulo: c.rotulo, tipo: c.tipo };
    this.falha.set(null);
    this.troca.set({
      viagens: [this.dados.viagem],
      veiculo: this.dados.campo === 'veiculo' ? escolhido : null,
      motorista: this.dados.campo === 'motorista' ? escolhido : null,
      conflito: null,
      naoAtende: c.grupo === 'NAO_ATENDE' ? c.motivo : null,
    });
  }

  protected voltar(): void {
    if (this.dados.modo === 'lista' && this.troca()) {
      this.troca.set(null);
      this.falha.set(null);
      return;
    }
    this.dialogo.close();
  }

  protected confirmar(): void {
    if (this.enviando()) {
      return;
    }
    const t = this.troca();
    let chamada: Observable<unknown>;
    let aviso: string;
    if (this.dados.modo === 'afastar') {
      const a = this.dados.afastar;
      chamada = this.servico.afastar(a.motoristaId, a.viagemId);
      aviso = `${a.motorista} afastado após a chegada da viagem ${a.numero}.`;
    } else if (t) {
      chamada = this.servico.trocar(pedidoDaTroca(t, this.motivo().slice(0, MAXIMO)));
      aviso = avisoDaTroca(t);
    } else {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    chamada.subscribe({
      next: () => this.dialogo.close({ aviso }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        if ([403, 404, 409, 422].includes(e.status) && titulo) {
          this.falha.set(titulo);
          // A escala mudou ou a regra recusou: a tela de trás mostra o estado atual (CA-10).
          this.dados.recarregar();
        } else {
          this.falha.set(FALHA);
        }
      },
    });
  }
}
