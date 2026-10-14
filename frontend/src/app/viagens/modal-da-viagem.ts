import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { SessaoService } from '../nucleo/sessao';
import { SITUACOES, diaEMes, situacaoDa } from './contas-da-lista';
import { nomeDoMes } from './formulario-no-design';
import { ResumoDaViagem, ViagensService } from './viagem';

/** Os modais das ações (018b): cancelar (RN-4), não realizada (RN-6) e excluir (RN-8 e RN-9). */
export type AcaoDoModal = 'cancelar' | 'nao-realizada' | 'excluir-marcada' | 'excluir';

export interface DadosDoModal {
  acao: AcaoDoModal;
  viagem: ResumoDaViagem;
  /** "Isso altera a medição de setembro/2026, já enviada à ..." (RN-15), ou nulo. */
  aviso: string | null;
  /** No passo 1 da exclusão, o quadro "Prefere marcar como não realizada?" (RN-18), quando a RN-2 permite. */
  podeMarcarNaoRealizada?: boolean;
}

/**
 * "feito": a ação foi gravada, com o motivo (para o aviso do cancelamento, RN-16); "trocar": o passo 1 da
 * exclusão pediu o modal da não realizada (018b, CA-8).
 */
export type ResultadoDoModal = { tipo: 'feito'; motivo: string | null } | { tipo: 'trocar' };

const OUTRO = 'Outro';
const MOTIVOS_DO_CANCELAMENTO = ['Cliente cancelou', 'Feriado', OUTRO];
const MOTIVOS_DA_EXCLUSAO = ['Lançada em duplicidade', 'Lançada na data errada', OUTRO];
const MAXIMO = 300;
const FALHA = 'Não foi possível salvar. Nada foi alterado. Tente de novo.';

function primeiraMinuscula(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

/**
 * O modal de cada ação na viagem no design 1b (032b, RN-15 a RN-19): central, com os motivos em pílulas
 * ("Outro" abre o campo), o aviso de medição com "Estou ciente" e os botões à direita. A exclusão da viagem
 * que já aconteceu tem dois passos. Se a API falha, o modal continua aberto com o que foi preenchido.
 */
@Component({
  selector: 'mv-modal-da-viagem',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-acao-viagem">{{ titulo() }}</h2>
      @for (l of linhas(); track $index) {
        <p class="linha">{{ l }}</p>
      }

      @if (comAviso()) {
        <div class="aviso-medicao" role="note">
          <b>{{ dados.aviso }}</b>
          <label>
            <input type="checkbox" [checked]="ciente()" (change)="ciente.set(!ciente())" />
            Estou ciente
          </label>
        </div>
      }

      @if (opcoes.length > 0 && passo() === 1) {
        <div class="motivos" role="group" aria-label="Motivo">
          @for (m of opcoes; track m) {
            <button
              type="button"
              class="opcao"
              [class.marcada]="escolha() === m"
              [attr.aria-pressed]="escolha() === m"
              (click)="escolher(m)"
            >
              {{ m }}
            </button>
          }
        </div>
        @if (escolha() === outro) {
          <input
            class="outro"
            aria-label="Escreva o motivo"
            placeholder="Escreva o motivo"
            [attr.maxlength]="maximo"
            [value]="texto()"
            (input)="texto.set($any($event.target).value)"
          />
        }
      }

      @if (dados.acao === 'nao-realizada') {
        <label class="campo">
          <span>Motivo</span>
          <textarea
            rows="3"
            [attr.maxlength]="maximo"
            [value]="texto()"
            (input)="texto.set($any($event.target).value)"
            placeholder="Ex.: Motorista faltou sem aviso"
          ></textarea>
          <small class="contagem">{{ texto().length }}/{{ maximo }}</small>
        </label>
      }

      @if (dados.acao === 'excluir' && passo() === 1 && dados.podeMarcarNaoRealizada) {
        <div class="alternativa">
          <b>Prefere marcar como não realizada?</b>
          <p>
            Viagens que já aconteceram entram na medição e nos relatórios do cliente. Se ela não
            aconteceu, marque como não realizada: continua no histórico e aparece como falta na
            medição.
          </p>
          <button type="button" class="grafite pequeno" (click)="trocar()">
            Marcar como não realizada
          </button>
        </div>
      }

      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="voltar()">Voltar</button>
        <button
          type="button"
          class="principal"
          [class.destrutivo]="destrutivo"
          [disabled]="!podeConfirmar() || enviando()"
          (click)="confirmar()"
        >
          {{ rotuloDoConfirmar() }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      box-sizing: border-box;
      width: min(600px, calc(100vw - 48px));
      max-height: calc(100vh - 48px);
      overflow: auto;
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
      color: var(--mv-lista-texto);
      font-family: var(--mv-fonte);
    }
    h2 {
      margin: 0;
      font: 800 22px/1.25 var(--mv-fonte);
      letter-spacing: -0.01em;
    }
    .linha {
      margin: 8px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
      text-wrap: pretty;
    }
    .aviso-medicao {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 14px;
      padding: 12px 16px;
      border-radius: 14px;
      background: #fff5ea;
      color: #a3470a;
      font: 400 15px/1.45 var(--mv-fonte);
    }
    .aviso-medicao label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      cursor: pointer;
    }
    .motivos {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 16px;
    }
    .opcao {
      box-sizing: border-box;
      padding: 9px 16px;
      border: 0;
      border-radius: 999px;
      background: var(--mv-cor-branco);
      box-shadow: inset 0 0 0 1px #d6d8dc;
      color: var(--mv-lista-texto);
      font: 600 14px/1.2 var(--mv-fonte);
      cursor: pointer;
    }
    .opcao.marcada {
      background: var(--mv-lista-grafite);
      box-shadow: none;
      color: var(--mv-cor-branco);
    }
    .outro,
    textarea {
      box-sizing: border-box;
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-chip);
      border-radius: 12px;
      background: #f5f6f8;
      color: var(--mv-lista-texto);
      font: 600 15px/1.45 var(--mv-fonte);
    }
    .outro {
      margin-top: 10px;
    }
    textarea {
      font-weight: 500;
      resize: vertical;
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 16px;
      font: 700 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .contagem {
      align-self: flex-end;
      font: 400 14px/1.2 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .alternativa {
      margin-top: 18px;
      padding: 16px 18px;
      border-radius: 16px;
      background: #f5f6f8;
    }
    .alternativa b {
      font: 800 15px/1.4 var(--mv-fonte);
    }
    .alternativa p {
      margin: 4px 0 0;
      font: 400 14px/1.5 var(--mv-fonte);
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
    .principal,
    .grafite {
      border: 0;
      border-radius: 999px;
      font: 700 15px/1.2 var(--mv-fonte);
      cursor: pointer;
    }
    .secundario {
      padding: 12px 20px;
      background: #f0f1f3;
      color: var(--mv-lista-texto);
      font-weight: 600;
    }
    .secundario:hover {
      background: #e6e8ec;
    }
    .principal {
      padding: 12px 22px;
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
    }
    .principal.destrutivo {
      background: var(--mv-cor-marca);
    }
    .principal.destrutivo:hover:not(:disabled) {
      background: var(--mv-cor-marca-hover);
    }
    .principal:disabled {
      background: #f0f1f3;
      color: #8a8986;
      cursor: not-allowed;
    }
    .grafite {
      margin-top: 12px;
      padding: 9px 16px;
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
      font-size: 14px;
    }
    button:focus-visible,
    input:focus-visible,
    textarea:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalDaViagem {
  protected readonly dados = inject<DadosDoModal>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDoModal>>(DialogRef);
  private readonly servico = inject(ViagensService);
  private readonly sessao = inject(SessaoService);

  protected readonly v = this.dados.viagem;
  protected readonly maximo = MAXIMO;
  protected readonly outro = OUTRO;
  protected readonly opcoes =
    this.dados.acao === 'cancelar'
      ? MOTIVOS_DO_CANCELAMENTO
      : this.dados.acao === 'excluir'
        ? MOTIVOS_DA_EXCLUSAO
        : [];
  /** Vermelho da marca nos destrutivos; grafite na não realizada (RN-15 e RN-19). */
  protected readonly destrutivo = this.dados.acao !== 'nao-realizada';

  protected readonly passo = signal<1 | 2>(1);
  /** RN-16: "Cliente cancelou" vem marcado; na exclusão, nenhum (RN-18). */
  protected readonly escolha = signal<string | null>(
    this.dados.acao === 'cancelar' ? MOTIVOS_DO_CANCELAMENTO[0] : null,
  );
  protected readonly texto = signal('');
  protected readonly ciente = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  /** O motivo que vai para a API; nulo enquanto não vale (018b, RN-4, RN-6 e RN-9). */
  private readonly motivo = computed<string | null>(() => {
    if (this.dados.acao === 'excluir-marcada') {
      return '';
    }
    const comTexto = this.dados.acao === 'nao-realizada' || this.escolha() === OUTRO;
    if (comTexto) {
      const t = this.texto().trim();
      const minimo = this.dados.acao === 'cancelar' ? 1 : 3;
      return t.length >= minimo && t.length <= MAXIMO ? t : null;
    }
    return this.escolha();
  });

  /** O aviso de medição: no passo 2 da exclusão da que já aconteceu e nos outros modais (RN-18 e RN-19). */
  protected readonly comAviso = computed(
    () => !!this.dados.aviso && (this.dados.acao !== 'excluir' || this.passo() === 2),
  );

  protected readonly podeConfirmar = computed(() => {
    if (this.motivo() === null) {
      return false;
    }
    return !this.comAviso() || this.ciente();
  });

  protected readonly titulo = computed(() => {
    const dia = diaEMes(this.v.data);
    switch (this.dados.acao) {
      case 'cancelar':
        return `Cancelar a viagem ${this.v.numero} de ${dia}?`;
      case 'nao-realizada':
        return `Marcar a viagem ${this.v.numero} como não realizada?`;
      default:
        return this.passo() === 2 ? 'Tem certeza?' : `Excluir a viagem ${this.v.numero} de ${dia}?`;
    }
  });

  protected readonly linhas = computed<string[]>(() => {
    const v = this.v;
    switch (this.dados.acao) {
      case 'cancelar':
        return [
          'A viagem continua na lista como "cancelada" e sai da escala. Dá para desfazer logo depois.',
          'Motivo:',
        ];
      case 'nao-realizada':
        return [
          'Viagens não realizadas entram na medição do mês e nos relatórios do cliente, e podem gerar glosa se o contrato prevê.',
          ...(v.status === 'concluida'
            ? [
                'Os dados reais desta viagem (saída e chegada reais, passageiros embarcados, km inicial e final, e atraso) serão apagados da viagem e ficam guardados no histórico.',
              ]
            : []),
        ];
      case 'excluir-marcada':
        return [
          'Use só para viagem criada por engano. Ela sai da lista e da escala.',
          'Se o cliente desistiu, prefira "Cancelar viagem": ela continua registrada.',
        ];
      default:
        if (this.passo() === 1) {
          const partes = [
            `Linha ${v.linha}`,
            v.saidaPrevista,
            v.motorista,
            SITUACOES[situacaoDa(v)].rotulo,
          ].filter(Boolean);
          return [
            `${partes.join(' · ')}. Ela já aconteceu, então a exclusão fica registrada no histórico.`,
            'Motivo (obrigatório):',
          ];
        }
        return [
          this.dados.aviso
            ? `A viagem ${v.numero} sai da medição de ${nomeDoMes(v.data)}, já enviada à ${v.cliente}, e dos relatórios do cliente.`
            : `A viagem ${v.numero} sai da medição de ${nomeDoMes(v.data)} e dos relatórios do cliente.`,
          `Fica registrado: excluída por ${this.sessao.sessao()?.usuario?.nome ?? 'você'} — ${primeiraMinuscula(this.motivo() ?? '')}.`,
        ];
    }
  });

  protected readonly rotuloDoConfirmar = computed(() => {
    switch (this.dados.acao) {
      case 'cancelar':
        return 'Cancelar viagem';
      case 'nao-realizada':
        return 'Marcar como não realizada';
      case 'excluir-marcada':
        return 'Excluir';
      default:
        return this.passo() === 1 ? 'Continuar' : 'Sim, excluir definitivamente';
    }
  });

  protected escolher(m: string): void {
    this.escolha.set(m);
    this.falha.set(null);
  }

  /** No passo 2, volta ao passo 1 com o motivo escolhido (RN-18). */
  protected voltar(): void {
    if (this.passo() === 2) {
      this.passo.set(1);
      this.falha.set(null);
      return;
    }
    this.dialogo.close();
  }

  protected trocar(): void {
    this.dialogo.close({ tipo: 'trocar' });
  }

  protected confirmar(): void {
    const motivo = this.motivo();
    if (motivo === null || this.enviando() || !this.podeConfirmar()) {
      return;
    }
    if (this.dados.acao === 'excluir' && this.passo() === 1) {
      this.passo.set(2);
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.chamada(motivo).subscribe({
      next: () => this.dialogo.close({ tipo: 'feito', motivo: motivo || null }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.falha.set([403, 409, 422].includes(e.status) && titulo ? titulo : FALHA);
      },
    });
  }

  private chamada(motivo: string): Observable<void> {
    const id = this.v.id;
    switch (this.dados.acao) {
      case 'cancelar':
        return this.servico.cancelar(id, motivo);
      case 'nao-realizada':
        return this.servico.marcarComoNaoRealizada(id, motivo, this.ciente());
      case 'excluir-marcada':
        return this.servico.excluir(id, null, this.ciente());
      default:
        return this.servico.excluir(id, motivo, this.ciente());
    }
  }
}
