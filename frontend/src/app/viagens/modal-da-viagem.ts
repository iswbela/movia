import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { ResumoDaViagem, ViagensService, textoDaData } from './viagem';

/** Os modais das ações (018b): cancelar (RN-4), não realizada (RN-6) e excluir (RN-8 e RN-9). */
export type AcaoDoModal = 'cancelar' | 'nao-realizada' | 'excluir-marcada' | 'excluir';

export interface DadosDoModal {
  acao: AcaoDoModal;
  viagem: ResumoDaViagem;
  /** "Isso altera a medição de setembro/2026, já enviada à ..." (RN-15), ou nulo. */
  aviso: string | null;
  /** No passo 1 da exclusão, o atalho "Marcar como não realizada" (RN-9), quando a RN-2 permite. */
  podeMarcarNaoRealizada?: boolean;
}

/** "feito": a ação foi gravada; "trocar": o passo 1 da exclusão pediu o modal da não realizada (CA-8). */
export type ResultadoDoModal = { tipo: 'feito' } | { tipo: 'trocar' };

const OUTRO = 'Outro';
const MOTIVOS_DO_CANCELAMENTO = ['Cliente cancelou', 'Feriado', OUTRO];
const MOTIVOS_DA_EXCLUSAO = ['Lançada em duplicidade', OUTRO];
const MAXIMO = 300;
const FALHA = 'Não foi possível salvar. Nada foi alterado. Tente de novo.';

/**
 * O modal de cada ação na viagem, no padrão do modal de desativar (013b): resumo da viagem, motivo
 * quando a regra pede, o aviso de medição com "Estou ciente" e a confirmação. A exclusão da viagem
 * que já aconteceu tem dois passos (RN-9). Se a API falha, o modal continua aberto com o que foi
 * preenchido (CA-16).
 */
@Component({
  selector: 'mv-modal-da-viagem',
  template: `
    <div class="modal" role="document">
      @if (passo() === 2) {
        <h2 id="mv-titulo-acao-viagem">Tem certeza?</h2>
        <p class="sub">
          A viagem {{ v.numero }} de {{ data }} sai das listas, da Escala, da medição e dos
          relatórios. O registro fica no histórico com o seu nome e o motivo.
        </p>
      } @else {
        <h2 id="mv-titulo-acao-viagem">{{ titulo }}</h2>
        <dl class="resumo" aria-label="Resumo da viagem">
          <div>
            <dt>Data</dt>
            <dd>{{ data }}</dd>
          </div>
          <div>
            <dt>Saída prevista</dt>
            <dd>{{ v.saidaPrevista ?? '—' }}</dd>
          </div>
          <div>
            <dt>Cliente / linha</dt>
            <dd>{{ v.cliente }} · {{ v.linha }}</dd>
          </div>
          <div>
            <dt>Turno e sentido</dt>
            <dd>{{ v.turno }} · {{ v.sentido }}</dd>
          </div>
          <div>
            <dt>Ônibus e motorista</dt>
            <dd>{{ v.veiculo ?? '—' }} · {{ v.motorista ?? '—' }}</dd>
          </div>
        </dl>

        @for (t of textos; track $index) {
          <p class="sub">{{ t }}</p>
        }

        @if (dados.acao === 'excluir' && dados.podeMarcarNaoRealizada) {
          <button type="button" class="link" (click)="trocar()">Marcar como não realizada</button>
        }

        @if (opcoes.length > 0) {
          <fieldset class="motivos">
            <legend>Motivo</legend>
            @for (m of opcoes; track m) {
              <button
                type="button"
                class="opcao"
                [class.marcada]="escolha() === m"
                [attr.aria-pressed]="escolha() === m"
                (click)="escolha.set(m)"
              >
                {{ m }}
              </button>
            }
          </fieldset>
        }
        @if (comTexto()) {
          <label class="campo">
            <span>{{ opcoes.length > 0 ? 'Qual o motivo?' : 'Motivo' }}</span>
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

        @if (dados.aviso; as aviso) {
          <div class="aviso-medicao" role="note">
            <p><span aria-hidden="true">!</span> {{ aviso }}</p>
            <label>
              <input type="checkbox" [checked]="ciente()" (change)="ciente.set(!ciente())" />
              Estou ciente
            </label>
          </div>
        }
      }

      @if (falha(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="voltar()">Voltar</button>
        <button
          type="button"
          class="principal"
          [class.destrutivo]="destrutivo()"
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
      width: min(620px, calc(100vw - 48px));
      max-height: calc(100vh - 48px);
      overflow: auto;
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
      margin: 10px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .resumo {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 10px 18px;
      margin: 16px 0 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: var(--mv-aviso-fundo);
    }
    .resumo dt {
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .resumo dd {
      margin: 2px 0 0;
      font: 400 15px/1.4 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .motivos {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin: 16px 0 0;
      padding: 0;
      border: 0;
    }
    legend,
    .campo > span {
      width: 100%;
      margin-bottom: 6px;
      padding: 0;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .opcao {
      padding: 9px 16px;
      border: 0;
      border-radius: 999px;
      background: var(--mv-cor-branco);
      box-shadow: inset 0 0 0 1px var(--mv-lista-borda-chip);
      color: var(--mv-lista-texto);
      font: 600 14px/1.2 var(--mv-fonte);
      cursor: pointer;
    }
    .opcao.marcada {
      background: var(--mv-lista-grafite);
      box-shadow: none;
      color: var(--mv-cor-branco);
    }
    .campo {
      display: flex;
      flex-direction: column;
      margin-top: 14px;
    }
    textarea {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-caixa);
      border-radius: 12px;
      font: 400 15px/1.45 var(--mv-fonte);
      color: var(--mv-lista-texto);
      resize: vertical;
    }
    .contagem {
      align-self: flex-end;
      margin-top: 4px;
      font: 400 14px/1.2 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .aviso-medicao {
      margin-top: 16px;
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--mv-alerta-atencao-fundo);
      color: var(--mv-alerta-atencao-texto);
      font: 400 15px/1.45 var(--mv-fonte);
    }
    .aviso-medicao p {
      margin: 0 0 8px;
      font-weight: 600;
    }
    .aviso-medicao label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    .link {
      margin-top: 12px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--mv-lista-texto);
      font: 600 15px/1.4 var(--mv-fonte);
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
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
    .principal.destrutivo {
      background: var(--mv-alerta-vencido-texto);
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
  `,
})
export class ModalDaViagem {
  protected readonly dados = inject<DadosDoModal>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDoModal>>(DialogRef);
  private readonly servico = inject(ViagensService);

  protected readonly v = this.dados.viagem;
  protected readonly data = textoDaData(this.v.data);
  protected readonly maximo = MAXIMO;
  protected readonly opcoes =
    this.dados.acao === 'cancelar'
      ? MOTIVOS_DO_CANCELAMENTO
      : this.dados.acao === 'excluir'
        ? MOTIVOS_DA_EXCLUSAO
        : [];
  protected readonly titulo = this.tituloDa();
  protected readonly textos = this.textosDa();

  protected readonly passo = signal<1 | 2>(1);
  protected readonly escolha = signal<string | null>(null);
  protected readonly texto = signal('');
  protected readonly ciente = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  /** O texto livre: sempre na não realizada; nas outras, só em "Outro". */
  protected readonly comTexto = computed(
    () => this.dados.acao === 'nao-realizada' || this.escolha() === OUTRO,
  );

  /** O motivo que vai para a API; nulo enquanto não vale (RN-4, RN-6 e RN-9). */
  private readonly motivo = computed<string | null>(() => {
    if (this.dados.acao === 'excluir-marcada') {
      return '';
    }
    if (this.comTexto()) {
      const t = this.texto().trim();
      const minimo = this.dados.acao === 'cancelar' ? 1 : 3;
      return t.length >= minimo && t.length <= MAXIMO ? t : null;
    }
    return this.escolha();
  });

  /** Com o aviso de medição, só depois de "Estou ciente" (RN-15). */
  protected readonly podeConfirmar = computed(
    () => this.motivo() !== null && (!this.dados.aviso || this.ciente()),
  );

  protected readonly destrutivo = computed(
    () =>
      this.dados.acao === 'cancelar' ||
      this.dados.acao === 'excluir-marcada' ||
      (this.dados.acao === 'excluir' && this.passo() === 2),
  );

  protected readonly rotuloDoConfirmar = computed(() => {
    switch (this.dados.acao) {
      case 'cancelar':
        return 'Cancelar viagem';
      case 'nao-realizada':
        return 'Marcar como não realizada';
      case 'excluir-marcada':
        return 'Excluir viagem';
      default:
        return this.passo() === 1 ? 'Continuar' : 'Excluir de vez';
    }
  });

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
      next: () => this.dialogo.close({ tipo: 'feito' }),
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

  private tituloDa(): string {
    switch (this.dados.acao) {
      case 'cancelar':
        return `Cancelar a viagem ${this.v.numero}?`;
      case 'nao-realizada':
        return `Marcar a viagem ${this.v.numero} como não realizada?`;
      default:
        return `Excluir a viagem ${this.v.numero} de ${this.data}?`;
    }
  }

  private textosDa(): string[] {
    switch (this.dados.acao) {
      case 'cancelar':
        return ['A viagem continua na lista como Cancelada e não conta como realizada.'];
      case 'nao-realizada':
        return [
          'Viagens não realizadas entram na medição do mês e nos relatórios do cliente, e podem gerar glosa se o contrato prevê.',
          ...(this.v.status === 'concluida'
            ? [
                'Os dados reais desta viagem (saída e chegada reais, passageiros embarcados, km inicial e final, e atraso) serão apagados da viagem e ficam guardados no histórico.',
              ]
            : []),
        ];
      case 'excluir-marcada':
        return [
          'Use só para viagem criada por engano. Se a viagem não vai acontecer, use Cancelar.',
        ];
      default:
        return ['Viagens que já aconteceram entram na medição e nos relatórios do cliente.'];
    }
  }
}
