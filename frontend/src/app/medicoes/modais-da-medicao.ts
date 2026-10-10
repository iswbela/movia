import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import {
  FALHA_NA_ACAO,
  FalhaDaMedicao,
  INFORME_O_NUMERO_DA_NF,
  INFORME_O_VENCIMENTO,
  MEDICAO_MUDOU,
  Medicao,
  MedicoesService,
  dataBr,
  inteiro,
  linhaTurnoSentido,
  mensagemAoCliente,
  mesPorExtenso,
  numeroDaNf,
  percentual,
  textoDaFalha,
  textoDaGlosa,
  textoDaViagemAbonada,
  valorDoItem,
} from './medicao';
import { reais } from '../contratos/contrato';
import { dataDigitada } from '../documentos/modal-do-documento';

/** Como o modal terminou: com a medição como ficou, ou pedindo para abrir de novo (RN-13). */
export type FimDaAcao = { tipo: 'feito'; medicao: Medicao } | { tipo: 'recarregar' };

/** A recusa da API em texto para o modal; o 409 oferece "Abrir de novo" (026b, CA-12). */
function recusa(e: HttpErrorResponse): { mensagem: string; abrirDeNovo: boolean } {
  const corpo = (e.error ?? {}) as { title?: string; codigo?: string };
  if (e.status === 409) {
    return {
      mensagem: corpo.codigo === 'mudou' ? MEDICAO_MUDOU : (corpo.title ?? MEDICAO_MUDOU),
      abrirDeNovo: true,
    };
  }
  if ((e.status === 422 || e.status === 403 || e.status === 404) && corpo.title) {
    return { mensagem: corpo.title, abrirDeNovo: false };
  }
  return { mensagem: FALHA_NA_ACAO, abrirDeNovo: false };
}

/**
 * O que os três modais têm em comum: a chamada com o botão desabilitado (um segundo clique não chama de
 * novo) e a mensagem de erro com o modal aberto e o que foi digitado (026b, CA-12).
 */
abstract class ModalDeAcao {
  protected readonly dialogo = inject<DialogRef<FimDaAcao>>(DialogRef);
  protected readonly servico = inject(MedicoesService);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly abrirDeNovo = signal(false);

  protected executar(chamada: () => Observable<Medicao>): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.abrirDeNovo.set(false);
    chamada().subscribe({
      next: (medicao) => this.dialogo.close({ tipo: 'feito', medicao }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        if (this.recusaNoCampo(e)) {
          return;
        }
        const r = recusa(e);
        this.falha.set(r.mensagem);
        this.abrirDeNovo.set(r.abrirDeNovo);
      },
    });
  }

  /** O modal que mostra a recusa junto a um campo (a NF repetida, 026c) devolve true e trata aqui. */
  protected recusaNoCampo(e: HttpErrorResponse): boolean {
    void e;
    return false;
  }

  protected recarregar(): void {
    this.dialogo.close({ tipo: 'recarregar' });
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
}

export interface DadosDoAbono {
  medicao: Medicao;
  falha: FalhaDaMedicao;
}

/** "Abonar glosa de R$ 150,00?" (026b, RN-5): justificativa obrigatória e o impacto no total. */
@Component({
  selector: 'mv-modal-abonar',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-abonar">Abonar glosa de {{ glosa }}?</h2>
      <p class="sub">{{ viagem }}</p>
      <p class="sub">
        <b>Impacto:</b> o total da medição passa de {{ antes }} para <b>{{ depois }}</b
        >. Fica registrado quem abonou e por quê.
      </p>
      <div class="campos">
        <div class="campo largo">
          <label for="mv-justificativa">Justificativa (obrigatória)</label>
          <textarea
            id="mv-justificativa"
            [placeholder]="exemplo"
            [value]="justificativa()"
            (input)="justificativa.set(valorDe($event))"
          ></textarea>
        </div>
      </div>
      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (abrirDeNovo()) {
            <button type="button" class="secundario" (click)="recarregar()">Abrir de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button
          type="button"
          class="principal"
          [disabled]="!temJustificativa() || enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? 'Abonando…' : 'Abonar e recalcular' }}
        </button>
      </div>
    </div>
  `,
  styleUrls: ['../manutencao/modal-da-os.scss', './modais-da-medicao.scss'],
})
export class ModalAbonar extends ModalDeAcao {
  protected readonly dados = inject<DadosDoAbono>(DIALOG_DATA);
  protected readonly glosa = reais(this.dados.falha.glosa);
  protected readonly viagem = textoDaViagemAbonada(this.dados.falha);
  protected readonly antes = reais(this.dados.medicao.resumo.valor);
  protected readonly depois = reais(this.dados.medicao.resumo.valor + this.dados.falha.glosa);
  protected readonly exemplo = `Ex.: bloqueio na via autorizado pela ${this.dados.medicao.resumo.cliente} (e-mail de ${dataBr(this.dados.falha.data).slice(0, 5)})`;
  protected readonly justificativa = signal('');
  protected readonly temJustificativa = computed(() => this.justificativa().trim().length > 0);

  protected confirmar(): void {
    const justificativa = this.justificativa().trim();
    if (!justificativa) {
      return;
    }
    this.executar(() => this.servico.abonar(this.dados.medicao, this.dados.falha, justificativa));
  }
}

export interface DadosDaPrevia {
  medicao: Medicao;
  /** O nome da empresa da sessão ("Irmãos Lessa"). */
  empresa: string;
}

/**
 * "Prévia da medição — setembro/2026" (026b, RN-9): só em tela, sem arquivo. "Confirmar prévia" registra
 * que a prévia desta versão foi conferida; "Fechar" não registra nada.
 */
@Component({
  selector: 'mv-modal-previa',
  template: `
    <div class="modal previa" role="document">
      <h2 id="mv-titulo-previa">Prévia da medição — {{ mes }}</h2>
      <p class="aviso-previa">Prévia: o arquivo PDF ainda não é gerado pelo Movia.</p>
      <article class="documento">
        <header class="topo-do-documento">
          <b class="empresa">{{ dados.empresa }}</b>
          <div class="titulo-do-documento">
            <b>Medição de serviços — {{ mes }}</b>
            <span>Contrato {{ m.resumo.contrato }} · {{ m.resumo.cliente }}</span>
          </div>
        </header>
        <ul class="numeros-da-previa">
          <li>
            <b>{{ inteiro(m.resumo.previstas) }}</b> previstas
          </li>
          <li>
            <b>{{ inteiro(m.resumo.realizadas) }}</b> realizadas
          </li>
          <li>
            <b>{{ inteiro(m.resumo.extras) }}</b> extras
          </li>
          <li>
            <b>{{ percentual(m.resumo.pontualidade) }}</b> pontualidade
          </li>
        </ul>
        <table class="itens-da-previa">
          <tbody>
            @for (item of m.itens; track $index) {
              <tr>
                <td>
                  {{ item.descricao }}
                  @if (item.abono) {
                    <span class="abono">· {{ item.abono }}</span>
                  }
                </td>
                <td class="num">{{ valorDoItem(item.valor) }}</td>
              </tr>
            }
            <tr class="total">
              <td>Total</td>
              <td class="num">{{ valorDoItem(m.resumo.valor) }}</td>
            </tr>
          </tbody>
        </table>
        @if (m.falhas.length > 0) {
          <h3>Viagens com falha</h3>
          <table class="falhas-da-previa">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Viagem</th>
                <th scope="col">Linha / turno / sentido</th>
                <th scope="col">Falha</th>
                <th scope="col">Motivo</th>
                <th scope="col" class="num">Glosa</th>
              </tr>
            </thead>
            <tbody>
              @for (f of m.falhas; track f.id) {
                <tr>
                  <td>{{ dataBr(f.data) }}</td>
                  <td>{{ f.viagem ?? '—' }}</td>
                  <td>{{ linhaTurnoSentido(f) }}</td>
                  <td>{{ textoDaFalha(f) }}</td>
                  <td>{{ f.motivo }}</td>
                  <td class="num">
                    @if (f.abonada) {
                      <s>{{ textoDaGlosa(f.glosa) }}</s> abonada
                    } @else {
                      {{ textoDaGlosa(f.glosa) }}
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </article>
      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (abrirDeNovo()) {
            <button type="button" class="secundario" (click)="recarregar()">Abrir de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Fechar</button>
        @if (podeConfirmar) {
          <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
            {{ enviando() ? 'Confirmando…' : 'Confirmar prévia' }}
          </button>
        }
      </div>
    </div>
  `,
  styleUrls: ['../manutencao/modal-da-os.scss', './modais-da-medicao.scss'],
})
export class ModalPrevia extends ModalDeAcao {
  protected readonly dados = inject<DadosDaPrevia>(DIALOG_DATA);
  protected readonly m = this.dados.medicao;
  protected readonly mes = mesPorExtenso(this.m.resumo.competencia);
  protected readonly podeConfirmar =
    this.m.resumo.status === 'em_conferencia' && !this.m.previaConferida;

  protected readonly inteiro = inteiro;
  protected readonly percentual = percentual;
  protected readonly valorDoItem = valorDoItem;
  protected readonly dataBr = dataBr;
  protected readonly linhaTurnoSentido = linhaTurnoSentido;
  protected readonly textoDaFalha = textoDaFalha;
  protected readonly textoDaGlosa = textoDaGlosa;

  protected confirmar(): void {
    this.executar(() => this.servico.confirmarPrevia(this.m));
  }
}

export interface DadosDoEnvio {
  medicao: Medicao;
  empresa: string;
  /** O nome de quem envia, da sessão. */
  usuario: string;
}

/**
 * "Enviar medição ao cliente?" (026b, RN-10): o Movia ainda não envia; mostra o contato e a mensagem
 * pronta para copiar, e "Marcar como enviada" registra o envio.
 */
@Component({
  selector: 'mv-modal-enviar',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-enviar">Enviar medição ao cliente?</h2>
      <div class="para">
        @if (contato?.nome) {
          <p>
            Para: <b>{{ contato!.nome }}</b>
            @if (contato!.cargo) {
              ({{ contato!.cargo }})
            }
          </p>
          @if (contato!.email || contato!.telefone) {
            <p class="contatos">{{ meiosDeContato }}</p>
          }
        } @else {
          <p>Para: o cliente não tem contato no cadastro.</p>
        }
      </div>
      <p class="aviso-previa">
        O Movia ainda não envia e-mail nem WhatsApp. Copie a mensagem e envie pelo seu e-mail ou
        WhatsApp.
      </p>
      <pre class="mensagem">{{ mensagem }}</pre>
      @if (copiada(); as texto) {
        <p class="copiada" role="status">{{ texto }}</p>
      }
      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (abrirDeNovo()) {
            <button type="button" class="secundario" (click)="recarregar()">Abrir de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Voltar</button>
        <button type="button" class="secundario" (click)="copiar()">Copiar mensagem</button>
        <button type="button" class="principal" [disabled]="enviando()" (click)="confirmar()">
          {{ enviando() ? 'Enviando…' : 'Marcar como enviada' }}
        </button>
      </div>
    </div>
  `,
  styleUrls: ['../manutencao/modal-da-os.scss', './modais-da-medicao.scss'],
})
export class ModalEnviar extends ModalDeAcao {
  protected readonly dados = inject<DadosDoEnvio>(DIALOG_DATA);
  protected readonly contato = this.dados.medicao.contato;
  /** "renata.duarte@pedraalta.exemplo · (31) 90000-0101". */
  protected readonly meiosDeContato = [this.contato?.email, this.contato?.telefone]
    .filter((m) => !!m)
    .join(' · ');
  protected readonly mensagem = mensagemAoCliente(
    this.dados.medicao,
    this.dados.empresa,
    this.dados.usuario,
  );
  protected readonly copiada = signal<string | null>(null);

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.mensagem);
      this.copiada.set('Mensagem copiada.');
    } catch {
      this.copiada.set('Não foi possível copiar. Selecione a mensagem e copie.');
    }
  }

  protected confirmar(): void {
    this.executar(() => this.servico.marcarComoEnviada(this.dados.medicao));
  }
}

export interface DadosDaResposta {
  medicao: Medicao;
  tipo: 'aprovacao' | 'contestacao';
}

/** "06/10", hoje em São Paulo, para o exemplo do campo. */
function hojeDiaEMes(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
}

/**
 * "Registrar a aprovação do cliente?" e "Registrar a contestação do cliente?" (026c, RN-2 e RN-3): o
 * financeiro registra o que o cliente respondeu por e-mail ou WhatsApp (o portal é Fase 2), com o texto
 * obrigatório.
 */
@Component({
  selector: 'mv-modal-resposta',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-resposta">{{ titulo }}</h2>
      @if (aprovacao) {
        <p class="sub">Valor: {{ valor }}.</p>
      }
      <div class="campos">
        <div class="campo largo">
          <label for="mv-texto-da-resposta">{{ rotulo }}</label>
          <textarea
            id="mv-texto-da-resposta"
            [placeholder]="exemplo"
            [value]="texto()"
            (input)="texto.set(valorDe($event))"
          ></textarea>
        </div>
      </div>
      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (abrirDeNovo()) {
            <button type="button" class="secundario" (click)="recarregar()">Abrir de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button
          type="button"
          class="principal"
          [disabled]="!temTexto() || enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? 'Registrando…' : confirmacao }}
        </button>
      </div>
    </div>
  `,
  styleUrls: ['../manutencao/modal-da-os.scss', './modais-da-medicao.scss'],
})
export class ModalResposta extends ModalDeAcao {
  protected readonly dados = inject<DadosDaResposta>(DIALOG_DATA);
  protected readonly aprovacao = this.dados.tipo === 'aprovacao';
  protected readonly titulo = this.aprovacao
    ? 'Registrar a aprovação do cliente?'
    : 'Registrar a contestação do cliente?';
  protected readonly rotulo = this.aprovacao
    ? 'Como o cliente aprovou'
    : 'O que o cliente contestou';
  protected readonly confirmacao = this.aprovacao ? 'Registrar aprovação' : 'Registrar contestação';
  protected readonly valor = reais(this.dados.medicao.resumo.valor);
  /** "Ex.: e-mail da Renata Duarte em 06/10"; na contestação, um exemplo de viagem [HIPÓTESE]. */
  protected readonly exemplo = this.aprovacao
    ? `Ex.: e-mail ${this.dados.medicao.contato?.nome ? `da ${this.dados.medicao.contato.nome}` : 'do cliente'} em ${hojeDiaEMes()}`
    : 'Ex.: a viagem de 07/09 foi feita por outro veículo';
  protected readonly texto = signal('');
  protected readonly temTexto = computed(() => this.texto().trim().length > 0);

  protected confirmar(): void {
    const texto = this.texto().trim();
    if (!texto) {
      return;
    }
    const m = this.dados.medicao;
    this.executar(() =>
      this.aprovacao
        ? this.servico.registrarAprovacao(m, texto)
        : this.servico.registrarContestacao(m, texto),
    );
  }
}

export interface DadosDaNotaFiscal {
  medicao: Medicao;
}

/**
 * "Registrar nota fiscal" (026c, RN-4): o número vem sugerido (a maior NF + 1) e pode ser trocado, porque
 * a nota é emitida fora do Movia; o vencimento é digitado; o valor é o total da medição, só leitura. A NF
 * ou a conta a receber repetida (RN-5) aparece junto ao campo do número.
 */
@Component({
  selector: 'mv-modal-nota-fiscal',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-nota-fiscal">Registrar nota fiscal</h2>
      <p class="sub">Medição aprovada de {{ valor }}.</p>
      <div class="campos">
        <div class="campo" [class.invalido]="erroDoNumero()">
          <label for="mv-numero-da-nf">Número da NF</label>
          <input
            id="mv-numero-da-nf"
            inputmode="numeric"
            [value]="numero()"
            (input)="numero.set(valorDe($event)); erroDoNumero.set(null)"
            [attr.aria-describedby]="erroDoNumero() ? 'mv-erro-numero-da-nf' : null"
            [attr.aria-invalid]="erroDoNumero() ? true : null"
          />
          @if (erroDoNumero(); as erro) {
            <p id="mv-erro-numero-da-nf" class="erro" role="alert">{{ erro }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="erroDoVencimento()">
          <label for="mv-vencimento-da-nf">Vencimento</label>
          <input
            id="mv-vencimento-da-nf"
            inputmode="numeric"
            placeholder="dd/mm/aaaa"
            [value]="vencimento()"
            (input)="vencimento.set(valorDe($event)); erroDoVencimento.set(null)"
            [attr.aria-describedby]="erroDoVencimento() ? 'mv-erro-vencimento-da-nf' : null"
            [attr.aria-invalid]="erroDoVencimento() ? true : null"
          />
          @if (erroDoVencimento(); as erro) {
            <p id="mv-erro-vencimento-da-nf" class="erro" role="alert">{{ erro }}</p>
          }
        </div>
        <div class="campo largo">
          <label for="mv-valor-da-nf">Valor</label>
          <input id="mv-valor-da-nf" [value]="valor" readonly />
        </div>
      </div>
      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (abrirDeNovo()) {
            <button type="button" class="secundario" (click)="recarregar()">Abrir de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button
          type="button"
          class="principal"
          [disabled]="!preenchido() || enviando()"
          (click)="confirmar()"
        >
          {{ enviando() ? 'Registrando…' : 'Registrar e marcar como faturada' }}
        </button>
      </div>
    </div>
  `,
  styleUrls: ['../manutencao/modal-da-os.scss', './modais-da-medicao.scss'],
})
export class ModalNotaFiscal extends ModalDeAcao {
  protected readonly dados = inject<DadosDaNotaFiscal>(DIALOG_DATA);
  protected readonly valor = reais(this.dados.medicao.resumo.valor);
  protected readonly numero = signal(numeroDaNf(this.dados.medicao.proximaNotaFiscal));
  protected readonly vencimento = signal('');
  protected readonly erroDoNumero = signal<string | null>(null);
  protected readonly erroDoVencimento = signal<string | null>(null);
  protected readonly preenchido = computed(
    () => this.numero().trim().length > 0 && this.vencimento().trim().length > 0,
  );

  protected confirmar(): void {
    const numero = this.numero().trim();
    const vencimento = dataDigitada(this.vencimento());
    this.erroDoNumero.set(/^[\d.]+$/.test(numero) ? null : INFORME_O_NUMERO_DA_NF);
    this.erroDoVencimento.set(vencimento ? null : INFORME_O_VENCIMENTO);
    if (this.erroDoNumero() || !vencimento) {
      return;
    }
    this.executar(() => this.servico.registrarNotaFiscal(this.dados.medicao, numero, vencimento));
  }

  /** RN-5: a NF ou a conta repetida, junto ao campo do número; o 422 do número ou do vencimento também. */
  protected override recusaNoCampo(e: HttpErrorResponse): boolean {
    const corpo = (e.error ?? {}) as { title?: string; codigo?: string };
    if (e.status === 409 && corpo.codigo === 'nota_fiscal' && corpo.title) {
      this.erroDoNumero.set(corpo.title);
      return true;
    }
    if (e.status === 422 && corpo.title === INFORME_O_NUMERO_DA_NF) {
      this.erroDoNumero.set(corpo.title);
      return true;
    }
    if (e.status === 422 && corpo.title === INFORME_O_VENCIMENTO) {
      this.erroDoVencimento.set(corpo.title);
      return true;
    }
    return false;
  }
}
