import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { atrasoCalculado, diaCurto, textoDoAtrasoCalculado } from './formulario-no-design';
import { FALHA_AO_SALVAR, FALHA_NAS_SUGESTOES } from './painel-de-edicao';
import { OpcaoDeEscolha, Viagem, ViagensService } from './viagem';

/** {@code mudou}: a correção foi gravada. */
export interface ResultadoDaCorrecao {
  mudou: boolean;
}

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;
const INTEIRO = /^\d+$/;
const TRECHOS = 'Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui.';

function hhmm(texto: string): string {
  const t = texto.trim();
  return HORA.test(t) ? t.padStart(5, '0') : t;
}

function texto(valor: string | number | null | undefined): string {
  return String(valor ?? '').trim();
}

function inteiroOuNulo(valor: string | number | null): number | null {
  const t = texto(valor);
  return INTEIRO.test(t) ? Number(t) : null;
}

/**
 * Painel "Corrigir a viagem NNN" (018d, RN-8 a RN-10 e RN-13) no design 1b (032b, RN-14): o aviso de
 * medição com "Estou ciente", o resumo, os horários reais com o atraso calculado enquanto se digita, os
 * passageiros, ônibus e motorista em listas de escolha, km, observação e o motivo obrigatório. A dica do
 * rodapé desabilita o salvar; a falha mantém o painel aberto com o que foi preenchido.
 */
@Component({
  selector: 'mv-painel-de-correcao',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-de-correcao.html',
  styleUrl: './painel-de-edicao.scss',
})
export class PainelDeCorrecao {
  protected readonly viagem = inject<Viagem>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDaCorrecao>>(DialogRef);
  private readonly servico = inject(ViagensService);
  private readonly destroy = inject(DestroyRef);

  protected readonly r = this.viagem.resumo;
  protected readonly titulo = `Corrigir a viagem ${this.r.numero} · ${diaCurto(this.r.data)}`;
  protected readonly resumo = [
    `Linha ${this.r.linha}`,
    this.viagem.linhaNome,
    `prevista ${this.r.saidaPrevista ?? '—'} → ${this.viagem.chegadaPrevista ?? '—'}`,
    this.r.passageirosPrevistos != null
      ? `${this.r.passageirosPrevistos} passageiros previstos`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  /** Com trechos, ônibus e km ficam só leitura (018d, RN-10). */
  protected readonly comTrechos = this.viagem.trechos.length > 0;
  protected readonly notaDosTrechos = TRECHOS;
  protected readonly falhaNasSugestoes = FALHA_NAS_SUGESTOES;

  protected readonly form = inject(NonNullableFormBuilder).group({
    saidaReal: this.r.saidaReal ?? '',
    chegadaReal: this.viagem.chegadaReal ?? '',
    embarcados: this.r.passageirosEmbarcados != null ? String(this.r.passageirosEmbarcados) : '',
    veiculoId: this.r.veiculoId ?? '',
    motoristaId: this.r.motoristaId ?? '',
    kmInicial: this.viagem.kmInicial != null ? String(this.viagem.kmInicial) : '',
    kmFinal: this.viagem.kmFinal != null ? String(this.viagem.kmFinal) : '',
    observacao: this.viagem.observacao ?? '',
    motivo: '',
    ciente: false,
  });
  private readonly original = this.form.getRawValue();
  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  private readonly v = computed(() => ({ ...this.form.getRawValue(), ...this.valores() }));

  /** "Atraso calculado: 8 min (dentro da tolerância)", enquanto se digita (RN-14). */
  protected readonly atraso = computed(() => {
    const v = this.v();
    const chegada = hhmm(v.chegadaReal);
    const prevista = this.viagem.chegadaPrevista;
    if (!HORA.test(chegada) || !prevista) {
      return null;
    }
    const saida = hhmm(v.saidaReal);
    const a = atrasoCalculado(
      this.r.saidaPrevista,
      prevista,
      HORA.test(saida) ? saida : null,
      chegada,
    );
    return textoDoAtrasoCalculado(a, this.viagem.toleranciaAtrasoMin);
  });

  // --- listas de ônibus e motorista ---

  protected readonly estadoDasListas = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly veiculos = signal<OpcaoDeEscolha[]>([]);
  protected readonly motoristas = signal<OpcaoDeEscolha[]>([]);
  private pedidos = new Subscription();

  // --- aviso de medição (018d, RN-13) ---

  protected readonly estadoDoAviso = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly avisoDeMedicao = signal<string | null>(null);

  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);

  private readonly mudou = computed(() => {
    const v = this.v();
    const o = this.original;
    return (
      hhmm(v.saidaReal) !== hhmm(o.saidaReal) ||
      hhmm(v.chegadaReal) !== hhmm(o.chegadaReal) ||
      texto(v.embarcados) !== texto(o.embarcados) ||
      v.veiculoId !== o.veiculoId ||
      v.motoristaId !== o.motoristaId ||
      texto(v.kmInicial) !== texto(o.kmInicial) ||
      texto(v.kmFinal) !== texto(o.kmFinal) ||
      v.observacao.trim() !== o.observacao.trim()
    );
  });

  /** A dica do rodapé; enquanto há dica, "Salvar correção" fica desabilitado (RN-14). */
  protected readonly dica = computed<string | null>(() => {
    const v = this.v();
    if (!this.mudou()) {
      return 'Nada foi alterado.';
    }
    const motivo = v.motivo.trim();
    if (!motivo) {
      return 'O motivo da correção é obrigatório.';
    }
    if (motivo.length < 3) {
      return 'Escreva o motivo com pelo menos 3 caracteres.';
    }
    if (this.avisoDeMedicao() && !v.ciente) {
      return 'Marque "Estou ciente" para salvar.';
    }
    if (texto(v.saidaReal) && !HORA.test(texto(v.saidaReal))) {
      return 'Informe a saída real em HH:mm.';
    }
    if (texto(v.chegadaReal) && !HORA.test(texto(v.chegadaReal))) {
      return 'Informe a chegada real em HH:mm.';
    }
    const embarcados = texto(v.embarcados);
    if (embarcados && (!INTEIRO.test(embarcados) || Number(embarcados) > 999)) {
      return 'Informe de 0 a 999 passageiros.';
    }
    for (const campo of ['kmInicial', 'kmFinal'] as const) {
      if (texto(v[campo]) && !INTEIRO.test(texto(v[campo]))) {
        return 'Informe o km só com números.';
      }
    }
    const ini = inteiroOuNulo(v.kmInicial);
    const fim = inteiroOuNulo(v.kmFinal);
    if (ini != null && fim != null && fim < ini) {
      return 'O km final precisa ser maior ou igual ao inicial.';
    }
    if (v.observacao.length > 500) {
      return 'A observação tem no máximo 500 caracteres.';
    }
    return null;
  });

  protected readonly salvarDesabilitado = computed(
    () => !!this.dica() || this.salvando() || this.estadoDoAviso() !== 'pronto',
  );

  constructor() {
    this.destroy.onDestroy(() => this.pedidos.unsubscribe());
    this.carregarAviso();
    this.carregarListas();
  }

  protected carregarAviso(): void {
    this.estadoDoAviso.set('carregando');
    this.servico.avisoDeMedicao(this.r.id).subscribe({
      next: (a) => {
        this.avisoDeMedicao.set(a.texto);
        this.estadoDoAviso.set('pronto');
      },
      error: () => this.estadoDoAviso.set('erro'),
    });
  }

  protected carregarListas(): void {
    this.pedidos.unsubscribe();
    this.pedidos = new Subscription();
    this.estadoDasListas.set('carregando');
    const h = {
      data: this.r.data,
      saida: this.r.saidaPrevista ?? '00:00',
      chegada: this.viagem.chegadaPrevista ?? this.r.saidaPrevista ?? '00:01',
      passageiros: null,
      linha: this.r.linhaId,
      turno: this.viagem.turnoId ?? null,
      viagem: this.r.id,
    };
    let prontas = 0;
    const pronta = () => {
      prontas += 1;
      if (prontas === 2) {
        this.estadoDasListas.set('pronto');
      }
    };
    this.pedidos.add(
      this.servico.sugestoes('veiculo', h).subscribe({
        next: (lista) => {
          this.veiculos.set(lista);
          pronta();
        },
        error: () => this.estadoDasListas.set('erro'),
      }),
    );
    this.pedidos.add(
      this.servico.sugestoes('motorista', h).subscribe({
        next: (lista) => {
          this.motoristas.set(lista);
          pronta();
        },
        error: () => this.estadoDasListas.set('erro'),
      }),
    );
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    if (this.salvarDesabilitado()) {
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    const v = this.v();
    this.servico
      .corrigir(this.r.id, {
        versao: this.viagem.versao ?? 0,
        saidaReal: texto(v.saidaReal) ? hhmm(v.saidaReal) : null,
        chegadaReal: texto(v.chegadaReal) ? hhmm(v.chegadaReal) : null,
        passageirosEmbarcados: inteiroOuNulo(v.embarcados),
        veiculoId: v.veiculoId || null,
        motoristaId: v.motoristaId || null,
        kmInicial: inteiroOuNulo(v.kmInicial),
        kmFinal: inteiroOuNulo(v.kmFinal),
        observacao: v.observacao.trim() || null,
        motivo: v.motivo.trim(),
        cienteDaMedicao: v.ciente,
      })
      .subscribe({
        next: (r) => this.dialogo.close({ mudou: r.mudou }),
        error: (e: HttpErrorResponse) => {
          this.salvando.set(false);
          const titulo: string | undefined = e.error?.title;
          this.falha.set([403, 409, 422].includes(e.status) && titulo ? titulo : FALHA_AO_SALVAR);
        },
      });
  }
}
