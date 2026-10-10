import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import {
  ContratoDaNova,
  HorarioDaViagem,
  OpcaoDeEscolha,
  Viagem,
  ViagensService,
  somarMinutos,
  textoDaData,
} from './viagem';

export type ModoDoPainel = 'nova' | 'editar' | 'corrigir';

export interface DadosDoPainelDeEdicao {
  modo: ModoDoPainel;
  /** A viagem em edição ou correção; ausente na nova. */
  viagem?: Viagem;
}

export type ResultadoDoPainelDeEdicao =
  | { tipo: 'criada'; id: string; numero: string; data: string }
  | { tipo: 'editada'; mudou: boolean; numero: string; data: string }
  | { tipo: 'corrigida'; mudou: boolean; numero: string };

type EstadoDaLista = 'aguardando' | 'carregando' | 'pronto' | 'erro';

/** Os campos que podem ter erro, com o nome que o servidor manda em `campo` (422). */
type Campo =
  | 'tipo'
  | 'contrato'
  | 'linha'
  | 'data'
  | 'saidaPrevista'
  | 'chegadaPrevista'
  | 'turno'
  | 'sentido'
  | 'passageirosPrevistos'
  | 'veiculo'
  | 'motorista'
  | 'observacao'
  | 'saidaReal'
  | 'chegadaReal'
  | 'passageirosEmbarcados'
  | 'kmInicial'
  | 'kmFinal'
  | 'motivo';

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;
const INTEIRO = /^\d+$/;
export const FALHA_AO_SALVAR = 'Não foi possível salvar. Nada foi alterado. Tente de novo.';
export const FALHA_NAS_SUGESTOES = 'Não foi possível carregar as sugestões.';
const TRECHOS = 'Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui.';

/** "7:05" vira "07:05"; o que não é horário fica como está. */
function hhmm(texto: string): string {
  const t = texto.trim();
  return HORA.test(t) ? t.padStart(5, '0') : t;
}

function inteiroOuNulo(texto: string): number | null {
  const t = texto.trim();
  return INTEIRO.test(t) ? Number(t) : null;
}

/** A vigência do contrato inclui a data (RN-1). */
export function vigenteEm(c: ContratoDaNova, data: string): boolean {
  return (
    (!c.vigenciaInicio || c.vigenciaInicio <= data) && (!c.vigenciaFim || c.vigenciaFim >= data)
  );
}

/**
 * Painel lateral da viagem (demanda 018d), no padrão do painel do ônibus: "Nova viagem" (RN-1 a RN-5),
 * "Editar a viagem NNN" na marcada (RN-6 e RN-7) e "Corrigir a viagem NNN" na concluída (RN-8 a
 * RN-10, com o motivo e o aviso de medição, RN-13). As listas de ônibus e motorista vêm do servidor com
 * os sugeridos primeiro e os indisponíveis esmaecidos, com o motivo (RN-3). O servidor confere tudo de
 * novo; um erro dele aparece no campo, e uma falha de gravação mantém o painel aberto com o que foi
 * preenchido.
 */
@Component({
  selector: 'mv-painel-de-edicao',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-de-edicao.html',
  styleUrls: ['../frota/painel-do-onibus.scss', './painel-de-edicao.scss'],
})
export class PainelDeEdicao {
  private readonly dados = inject<DadosDoPainelDeEdicao>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDoPainelDeEdicao>>(DialogRef);
  private readonly servico = inject(ViagensService);
  private readonly relogio = inject(Relogio);
  private readonly destroy = inject(DestroyRef);

  protected readonly modo = this.dados.modo;
  protected readonly viagem = this.dados.viagem ?? null;
  private readonly resumo = this.viagem?.resumo ?? null;
  protected readonly hoje = diaEmSaoPaulo(this.relogio.agora());
  protected readonly titulo =
    this.modo === 'nova'
      ? 'Nova viagem'
      : `${this.modo === 'editar' ? 'Editar' : 'Corrigir'} a viagem ${this.resumo?.numero ?? ''}`;
  protected readonly textoDaData = textoDaData;
  /** RN-10: com trechos, ônibus e km ficam só leitura. */
  protected readonly comTrechos = (this.viagem?.trechos.length ?? 0) > 0;
  protected readonly notaDosTrechos = TRECHOS;
  protected readonly falhaNasSugestoes = FALHA_NAS_SUGESTOES;

  protected readonly form = inject(NonNullableFormBuilder).group({
    tipo: (this.resumo?.tipo ?? 'extra') as 'extra' | 'regular',
    contratoId: this.resumo?.contratoId ?? '',
    linhaId: this.resumo?.linhaId ?? '',
    data: this.resumo?.data ?? '',
    saida: this.resumo?.saidaPrevista ?? '',
    chegada: this.viagem?.chegadaPrevista ?? '',
    turnoId: this.viagem?.turnoId ?? '',
    sentido: (this.resumo?.sentido ?? 'ida') as 'ida' | 'volta',
    passageiros:
      this.resumo?.passageirosPrevistos != null ? String(this.resumo.passageirosPrevistos) : '',
    veiculoId: this.resumo?.veiculoId ?? '',
    motoristaId: this.resumo?.motoristaId ?? '',
    observacao: this.viagem?.observacao ?? '',
    saidaReal: this.resumo?.saidaReal ?? '',
    chegadaReal: this.viagem?.chegadaReal ?? '',
    embarcados:
      this.resumo?.passageirosEmbarcados != null ? String(this.resumo.passageirosEmbarcados) : '',
    kmInicial: this.viagem?.kmInicial != null ? String(this.viagem.kmInicial) : '',
    kmFinal: this.viagem?.kmFinal != null ? String(this.viagem.kmFinal) : '',
    motivo: '',
    ciente: false,
  });
  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  private readonly v = computed(() => ({ ...this.form.getRawValue(), ...this.valores() }));

  // --- contratos, linhas e turnos (nova e editar) ---

  protected readonly estadoDasOpcoes = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly contratos = signal<ContratoDaNova[]>([]);
  /** RN-1: só os vigentes na data (sem data, todos os que não terminaram). */
  protected readonly contratosNaData = computed(() => {
    const data = this.v().data;
    return this.contratos().filter((c) => !data || vigenteEm(c, data));
  });
  protected readonly contrato = computed(
    () => this.contratos().find((c) => c.id === this.v().contratoId) ?? null,
  );
  protected readonly linhas = computed(() => this.contrato()?.linhas ?? []);
  protected readonly turnos = computed(() => this.contrato()?.turnos ?? []);
  protected readonly linha = computed(
    () => this.linhas().find((l) => l.id === this.v().linhaId) ?? null,
  );
  /** Com a duração da linha, a chegada é calculada e não se edita (RN-1). */
  protected readonly comDuracao = computed(() => this.linha()?.duracaoMin != null);
  protected readonly chegada = computed(() => {
    const v = this.v();
    const linha = this.linha();
    if (linha?.duracaoMin == null) {
      return HORA.test(v.chegada.trim()) ? hhmm(v.chegada) : null;
    }
    const saida = hhmm(v.saida);
    if (!HORA.test(saida)) {
      return null;
    }
    // Na edição, sem mudar a saída nem a linha, a chegada gravada fica (como no servidor).
    if (
      this.modo === 'editar' &&
      saida === this.resumo?.saidaPrevista &&
      linha.id === this.resumo?.linhaId &&
      this.viagem?.chegadaPrevista
    ) {
      return this.viagem.chegadaPrevista;
    }
    return somarMinutos(saida, linha.duracaoMin);
  });

  // --- ônibus e motorista (RN-3) ---

  protected readonly estadoDosVeiculos = signal<EstadoDaLista>('aguardando');
  protected readonly estadoDosMotoristas = signal<EstadoDaLista>('aguardando');
  protected readonly veiculos = signal<OpcaoDeEscolha[]>([]);
  protected readonly motoristas = signal<OpcaoDeEscolha[]>([]);
  private pedidos = new Subscription();
  private ultimoHorario = '';

  /** O horário completo para as sugestões; nulo enquanto falta algo. */
  private readonly horario = computed<HorarioDaViagem | null>(() => {
    const v = this.v();
    if (this.modo === 'corrigir') {
      const r = this.resumo!;
      return {
        data: r.data,
        saida: r.saidaPrevista ?? '00:00',
        chegada: this.viagem?.chegadaPrevista ?? r.saidaPrevista ?? '00:01',
        passageiros: null,
        linha: r.linhaId,
        turno: this.viagem?.turnoId ?? null,
        viagem: r.id,
      };
    }
    const saida = hhmm(v.saida);
    const chegada = this.chegada();
    if (!v.data || !HORA.test(saida) || !chegada) {
      return null;
    }
    return {
      data: v.data,
      saida,
      chegada,
      passageiros: inteiroOuNulo(v.passageiros),
      linha: v.linhaId || null,
      turno: v.turnoId || null,
      viagem: this.resumo?.id ?? null,
    };
  });

  protected readonly sugeridosDeVeiculo = computed(() => this.doGrupo(this.veiculos(), 'SUGERIDO'));
  protected readonly outrosVeiculos = computed(() => this.doGrupo(this.veiculos(), 'OUTRO'));
  protected readonly veiculosIndisponiveis = computed(() =>
    this.doGrupo(this.veiculos(), 'INDISPONIVEL'),
  );
  protected readonly sugeridosDeMotorista = computed(() =>
    this.doGrupo(this.motoristas(), 'SUGERIDO'),
  );
  protected readonly motoristasIndisponiveis = computed(() =>
    this.doGrupo(this.motoristas(), 'INDISPONIVEL'),
  );
  /** RN-4: "O 1016 tem 16 lugares para 20 passageiros previstos." (não bloqueia). */
  protected readonly avisoDeLugares = computed(() => {
    const escolhido = this.veiculos().find((o) => o.id === this.v().veiculoId);
    return escolhido?.grupo === 'OUTRO' ? escolhido.motivo : null;
  });

  // --- correção: aviso de medição (RN-13) ---

  protected readonly estadoDoAviso = signal<'carregando' | 'pronto' | 'erro'>('pronto');
  protected readonly avisoDeMedicao = signal<string | null>(null);

  // --- erros e gravação ---

  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const v = this.v();
    const e: Partial<Record<Campo, string>> = {};
    if (this.modo === 'corrigir') {
      if (v.saidaReal.trim() && !HORA.test(v.saidaReal.trim())) {
        e.saidaReal = 'Informe a saída real em HH:mm.';
      }
      if (v.chegadaReal.trim() && !HORA.test(v.chegadaReal.trim())) {
        e.chegadaReal = 'Informe a chegada real em HH:mm.';
      }
      const embarcados = v.embarcados.trim();
      if (embarcados && (!INTEIRO.test(embarcados) || Number(embarcados) > 999)) {
        e.passageirosEmbarcados = 'Informe de 0 a 999 passageiros.';
      }
      for (const campo of ['kmInicial', 'kmFinal'] as const) {
        if (v[campo].trim() && !INTEIRO.test(v[campo].trim())) {
          e[campo] = 'Informe o km só com números.';
        }
      }
      const ini = inteiroOuNulo(v.kmInicial);
      const fim = inteiroOuNulo(v.kmFinal);
      if (ini != null && fim != null && fim < ini) {
        e.kmFinal = 'O km final precisa ser maior ou igual ao inicial.';
      }
      const motivo = v.motivo.trim();
      if (!motivo) {
        e.motivo = 'Informe o motivo.';
      } else if (motivo.length < 3) {
        e.motivo = 'Escreva o motivo com pelo menos 3 caracteres.';
      } else if (motivo.length > 300) {
        e.motivo = 'O motivo tem no máximo 300 caracteres.';
      }
    } else {
      if (!v.contratoId) {
        e.contrato = 'Escolha o cliente e o contrato.';
      }
      if (!v.linhaId) {
        e.linha = 'Escolha uma linha do contrato.';
      }
      if (!v.data) {
        e.data = 'Informe a data.';
      } else if (v.data < this.hoje) {
        e.data = 'A data precisa ser de hoje em diante.';
      }
      if (!HORA.test(v.saida.trim())) {
        e.saidaPrevista = 'Informe a saída em HH:mm.';
      }
      if (!this.comDuracao() && !HORA.test(v.chegada.trim())) {
        e.chegadaPrevista = 'Informe a chegada em HH:mm.';
      }
      if (!v.turnoId) {
        e.turno = 'Escolha um turno do contrato.';
      }
      const passageiros = inteiroOuNulo(v.passageiros);
      if (passageiros == null || passageiros < 1 || passageiros > 99) {
        e.passageirosPrevistos = 'Informe de 1 a 99 passageiros previstos.';
      }
    }
    if (v.observacao.length > 500) {
      e.observacao = 'A observação tem no máximo 500 caracteres.';
    }
    return e;
  });
  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  /**
   * "Salvar" fica desabilitado com as listas carregando (CA-14), sem o motivo na correção (CA-9) e sem
   * "Estou ciente" no aviso de medição (CA-10).
   */
  protected readonly salvarDesabilitado = computed(() => {
    if (this.salvando()) {
      return true;
    }
    if (this.modo === 'corrigir') {
      return (
        !this.v().motivo.trim() ||
        this.estadoDoAviso() === 'carregando' ||
        (this.avisoDeMedicao() !== null && !this.v().ciente)
      );
    }
    return (
      this.estadoDosVeiculos() === 'carregando' ||
      this.estadoDosMotoristas() === 'carregando' ||
      this.estadoDasOpcoes() === 'carregando'
    );
  });

  constructor() {
    this.destroy.onDestroy(() => this.pedidos.unsubscribe());
    if (this.modo === 'corrigir') {
      this.carregarAviso();
    } else {
      this.carregarOpcoes();
    }
    // As listas recarregam quando o horário muda (data, saída, chegada, passageiros, linha ou turno).
    effect(() => {
      const h = this.horario();
      untracked(() => {
        const chave = JSON.stringify(h);
        if (chave !== this.ultimoHorario) {
          this.ultimoHorario = chave;
          this.carregarSugestoes(h);
        }
      });
    });
    // RN-1: com um só contrato vigente na data, ele vem escolhido.
    effect(() => {
      const lista = this.contratosNaData();
      untracked(() => {
        if (this.modo === 'nova' && lista.length === 1 && !this.form.controls.contratoId.value) {
          this.escolherContrato(lista[0].id);
        }
      });
    });
  }

  protected carregarOpcoes(): void {
    this.estadoDasOpcoes.set('carregando');
    this.servico.opcoesDaNova().subscribe({
      next: (lista) => {
        this.contratos.set(lista);
        this.estadoDasOpcoes.set('pronto');
      },
      error: () => this.estadoDasOpcoes.set('erro'),
    });
  }

  protected carregarAviso(): void {
    if (!this.resumo) {
      return;
    }
    this.estadoDoAviso.set('carregando');
    this.servico.avisoDeMedicao(this.resumo.id).subscribe({
      next: (a) => {
        this.avisoDeMedicao.set(a.texto);
        this.estadoDoAviso.set('pronto');
      },
      error: () => this.estadoDoAviso.set('erro'),
    });
  }

  /** "Tentar de novo" das listas. */
  protected recarregarSugestoes(): void {
    this.carregarSugestoes(this.horario());
  }

  private carregarSugestoes(h: HorarioDaViagem | null): void {
    this.pedidos.unsubscribe();
    this.pedidos = new Subscription();
    if (!h) {
      this.estadoDosVeiculos.set('aguardando');
      this.estadoDosMotoristas.set('aguardando');
      return;
    }
    this.estadoDosVeiculos.set('carregando');
    this.estadoDosMotoristas.set('carregando');
    this.pedidos.add(
      this.servico.sugestoes('veiculo', h).subscribe({
        next: (lista) => {
          this.veiculos.set(lista);
          this.estadoDosVeiculos.set('pronto');
        },
        error: () => this.estadoDosVeiculos.set('erro'),
      }),
    );
    this.pedidos.add(
      this.servico.sugestoes('motorista', h).subscribe({
        next: (lista) => {
          this.motoristas.set(lista);
          this.estadoDosMotoristas.set('pronto');
        },
        error: () => this.estadoDosMotoristas.set('erro'),
      }),
    );
  }

  private doGrupo(lista: OpcaoDeEscolha[], grupo: OpcaoDeEscolha['grupo']): OpcaoDeEscolha[] {
    return lista.filter((o) => o.grupo === grupo);
  }

  protected escolherTipo(tipo: 'extra' | 'regular'): void {
    this.form.controls.tipo.setValue(tipo);
  }

  protected escolherSentido(sentido: 'ida' | 'volta'): void {
    this.form.controls.sentido.setValue(sentido);
  }

  /** Trocar o contrato limpa a linha e o turno, que são do contrato. */
  protected escolherContrato(id: string): void {
    this.form.patchValue({ contratoId: id, linhaId: '', turnoId: '' });
    const c = this.contratos().find((x) => x.id === id);
    if (c?.linhas.length === 1) {
      this.form.controls.linhaId.setValue(c.linhas[0].id);
    }
    if (c?.turnos.length === 1) {
      this.form.controls.turnoId.setValue(c.turnos[0].id);
    }
    this.digitou('contrato');
  }

  /** "Usar 1018": aplica a sugestão ao lado do conflito (RN-4). */
  protected usar(campo: 'veiculo' | 'motorista', o: OpcaoDeEscolha): void {
    if (campo === 'veiculo') {
      this.form.controls.veiculoId.setValue(o.id);
    } else {
      this.form.controls.motoristaId.setValue(o.id);
    }
    this.digitou(campo);
  }

  protected tocou(campo: Campo): void {
    this.tocados.update((s) => new Set(s).add(campo));
  }

  /** Digitar de novo apaga o erro que o servidor deu no campo. */
  protected digitou(campo: Campo): void {
    this.falha.set(null);
    if (this.errosDoServidor()[campo]) {
      this.errosDoServidor.update((e) => ({ ...e, [campo]: undefined }));
    }
  }

  protected erroDe(campo: Campo): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    if (!this.tentouSalvar() && !this.tocados().has(campo)) {
      return null;
    }
    return this.erros()[campo] ?? null;
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    this.tentouSalvar.set(true);
    this.falha.set(null);
    if (this.temErro() || this.salvarDesabilitado()) {
      return;
    }
    this.salvando.set(true);
    const v = this.v();
    const erro = (e: HttpErrorResponse) => this.recusado(e);
    if (this.modo === 'nova') {
      this.servico
        .criar({
          tipo: v.tipo,
          contratoId: v.contratoId,
          linhaId: v.linhaId,
          data: v.data,
          saidaPrevista: hhmm(v.saida),
          chegadaPrevista: this.chegada(),
          turnoId: v.turnoId,
          sentido: v.sentido,
          passageirosPrevistos: inteiroOuNulo(v.passageiros),
          veiculoId: v.veiculoId || null,
          motoristaId: v.motoristaId || null,
          observacao: v.observacao.trim() || null,
        })
        .subscribe({
          next: (r) => this.dialogo.close({ tipo: 'criada', ...r }),
          error: erro,
        });
    } else if (this.modo === 'editar') {
      this.servico
        .editar(this.resumo!.id, {
          versao: this.viagem?.versao ?? 0,
          linhaId: v.linhaId,
          turnoId: v.turnoId,
          sentido: v.sentido,
          data: v.data,
          saidaPrevista: hhmm(v.saida),
          chegadaPrevista: this.chegada(),
          passageirosPrevistos: inteiroOuNulo(v.passageiros),
          veiculoId: v.veiculoId || null,
          motoristaId: v.motoristaId || null,
          observacao: v.observacao.trim() || null,
        })
        .subscribe({
          next: (r) => this.dialogo.close({ tipo: 'editada', ...r }),
          error: erro,
        });
    } else {
      this.servico
        .corrigir(this.resumo!.id, {
          versao: this.viagem?.versao ?? 0,
          saidaReal: v.saidaReal.trim() ? hhmm(v.saidaReal) : null,
          chegadaReal: v.chegadaReal.trim() ? hhmm(v.chegadaReal) : null,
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
          next: (r) =>
            this.dialogo.close({ tipo: 'corrigida', mudou: r.mudou, numero: this.resumo!.numero }),
          error: erro,
        });
    }
  }

  /** 422 com o campo vai para o campo; 409 e 403 mostram a frase do servidor; o resto, a falha (CA-14). */
  private recusado(e: HttpErrorResponse): void {
    this.salvando.set(false);
    const titulo: string | undefined = e.error?.title;
    const campo: Campo | undefined = e.error?.campo;
    if (e.status === 422 && campo && titulo) {
      this.errosDoServidor.update((atual) => ({ ...atual, [campo]: titulo }));
      this.falha.set('Corrija os campos marcados para continuar.');
      return;
    }
    if ((e.status === 422 || e.status === 409 || e.status === 403) && titulo) {
      this.falha.set(titulo);
      return;
    }
    this.falha.set(FALHA_AO_SALVAR);
  }
}
