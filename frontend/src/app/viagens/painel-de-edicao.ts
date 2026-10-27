import { A11yModule } from '@angular/cdk/a11y';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { diaEMes } from './contas-da-lista';
import {
  descricaoDaLinha,
  descricaoDoCartaoDeMotorista,
  descricaoDoCartaoDeOnibus,
  diaCurto,
  dicaDaData,
  dicaDoQueFalta,
  linhaDoIndisponivel,
  rotuloDoCartaoDeOnibus,
  rotulosDosClientes,
  textoDaChegada,
} from './formulario-no-design';
import {
  ContratoDaNova,
  HorarioDaViagem,
  OpcaoDeEscolha,
  Viagem,
  ViagensService,
  somarMinutos,
} from './viagem';

export type ModoDoPainel = 'nova' | 'editar';

export interface DadosDoPainelDeEdicao {
  modo: ModoDoPainel;
  /** A viagem em edição; ausente na nova. */
  viagem?: Viagem;
}

export type ResultadoDoPainelDeEdicao =
  | { tipo: 'criada'; id: string; numero: string; data: string }
  | { tipo: 'editada'; mudou: boolean; numero: string; data: string; mudancas: number };

type EstadoDaLista = 'aguardando' | 'carregando' | 'pronto' | 'erro';
type Campo = 'veiculo' | 'motorista';

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;
const INTEIRO = /^\d+$/;
export const FALHA_AO_SALVAR = 'Não foi possível salvar. Nada foi alterado. Tente de novo.';
export const FALHA_NAS_SUGESTOES = 'Não foi possível carregar as sugestões.';
const HORA_AGORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "7:05" vira "07:05"; o que não é horário fica como está. */
function hhmm(texto: string): string {
  const t = texto.trim();
  return HORA.test(t) ? t.padStart(5, '0') : t;
}

function inteiroOuNulo(texto: string | number | null): number | null {
  const t = String(texto ?? '').trim();
  return INTEIRO.test(t) ? Number(t) : null;
}

/** A vigência do contrato inclui a data (018d, RN-1). */
export function vigenteEm(c: ContratoDaNova, data: string): boolean {
  return (
    (!c.vigenciaInicio || c.vigenciaInicio <= data) && (!c.vigenciaFim || c.vigenciaFim >= data)
  );
}

/** Um cartão de sugestão (RN-11). */
export interface CartaoDeSugestao {
  id: string;
  rotulo: string;
  descricao: string;
  marcado: boolean;
}

/** Uma linha do modal de confirmação da edição: "Motorista: Paulo Barbosa → Anderson Rodrigues". */
interface Mudanca {
  campo: string;
  antes: string;
  depois: string;
}

/**
 * Painel lateral "Nova viagem" e "Editar a viagem NNN" (018d) no design 1b (032b, RN-10 a RN-13): botões em
 * pílula para tipo, cliente, linha, sentido e turno; cartões de sugestão de ônibus e motorista, com os
 * indisponíveis em cinza e a lista completa; a dica no rodapé, que desabilita o salvar; e o modal de
 * confirmação. O servidor confere tudo de novo: a recusa de ônibus ou motorista vira a caixa do conflito
 * com "Usar ..."; a falha mantém o painel e o modal abertos com o que foi preenchido.
 */
@Component({
  selector: 'mv-painel-de-edicao',
  imports: [ReactiveFormsModule, A11yModule],
  templateUrl: './painel-de-edicao.html',
  styleUrl: './painel-de-edicao.scss',
  host: { '(keydown.escape)': 'escapar($event)' },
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
    this.modo === 'nova' ? 'Nova viagem' : `Editar a viagem ${this.resumo?.numero ?? ''}`;
  protected readonly apoio =
    this.modo === 'nova'
      ? 'Os ônibus e motoristas sugeridos já estão livres no horário escolhido.'
      : 'Viagem marcada: tipo e cliente não mudam. Toda mudança entra no histórico.';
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
  });
  private readonly original = this.form.getRawValue();
  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  protected readonly v = computed(() => ({ ...this.form.getRawValue(), ...this.valores() }));

  // --- contratos, linhas e turnos ---

  protected readonly estadoDasOpcoes = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly contratos = signal<ContratoDaNova[]>([]);
  /** RN-10: uma pílula por contrato vigente na data; na edição, só a da viagem. */
  protected readonly pilulasDeCliente = computed(() => {
    const data = this.v().data;
    const lista =
      this.modo === 'editar'
        ? this.contratos().filter((c) => c.id === this.resumo?.contratoId)
        : this.contratos().filter((c) => !data || vigenteEm(c, data));
    const rotulos = rotulosDosClientes(lista);
    return lista.map((c) => ({ id: c.id, rotulo: rotulos.get(c.id) ?? c.cliente }));
  });
  protected readonly contrato = computed(
    () => this.contratos().find((c) => c.id === this.v().contratoId) ?? null,
  );
  /** 014d, RN-15: a linha desativada sai da escolha, menos a da própria viagem na edição. */
  protected readonly linhas = computed(() =>
    (this.contrato()?.linhas ?? []).filter(
      (l) => l.ativa !== false || l.id === this.resumo?.linhaId,
    ),
  );
  protected readonly turnos = computed(() => this.contrato()?.turnos ?? []);
  protected readonly linha = computed(
    () => this.linhas().find((l) => l.id === this.v().linhaId) ?? null,
  );
  protected readonly descricaoDaLinha = computed(() => descricaoDaLinha(this.linha()));
  /** Com a duração da linha, a chegada é calculada; sem ela, aparece o campo (018d, RN-1). */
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
  protected readonly textoDaChegada = computed(() => {
    const linha = this.linha();
    const chegada = this.chegada();
    return linha?.duracaoMin != null && chegada
      ? textoDaChegada(chegada, linha, this.v().data)
      : null;
  });

  // --- ônibus e motorista (RN-11) ---

  protected readonly estadoDosVeiculos = signal<EstadoDaLista>('aguardando');
  protected readonly estadoDosMotoristas = signal<EstadoDaLista>('aguardando');
  protected readonly veiculos = signal<OpcaoDeEscolha[]>([]);
  protected readonly motoristas = signal<OpcaoDeEscolha[]>([]);
  protected readonly todosOsVeiculos = signal(false);
  protected readonly todosOsMotoristas = signal(false);
  private pedidos = new Subscription();
  private ultimoHorario = '';

  /** O horário completo para as sugestões; nulo enquanto falta algo. */
  private readonly horario = computed<HorarioDaViagem | null>(() => {
    const v = this.v();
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

  protected readonly cartoesDeOnibus = computed(() =>
    this.cartoes(this.veiculos(), this.v().veiculoId, rotuloDoCartaoDeOnibus, (o) =>
      o.grupo === 'SUGERIDO' ? descricaoDoCartaoDeOnibus(o) : (o.motivo ?? ''),
    ),
  );
  protected readonly cartoesDeMotorista = computed(() =>
    this.cartoes(
      this.motoristas(),
      this.v().motoristaId,
      (o) => o.rotulo,
      (o) => (o.grupo === 'SUGERIDO' ? descricaoDoCartaoDeMotorista(o) : (o.motivo ?? '')),
    ),
  );
  protected readonly veiculosIndisponiveis = computed(() =>
    this.veiculos()
      .filter((o) => o.grupo === 'INDISPONIVEL')
      .map(linhaDoIndisponivel),
  );
  protected readonly motoristasIndisponiveis = computed(() =>
    this.motoristas()
      .filter((o) => o.grupo === 'INDISPONIVEL')
      .map(linhaDoIndisponivel),
  );
  /** "Ver todos": os que podem ser escolhidos; os com menos lugares em laranja (RN-11). */
  protected readonly listaDeVeiculos = computed(() =>
    this.veiculos()
      .filter((o) => o.grupo !== 'INDISPONIVEL')
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR', { numeric: true })),
  );
  protected readonly listaDeMotoristas = computed(() =>
    this.motoristas().filter((o) => o.grupo !== 'INDISPONIVEL'),
  );
  /** O aviso de lugares do escolhido com menos lugares (018d, RN-4): não bloqueia. */
  protected readonly avisoDeLugares = computed(() => {
    const escolhido = this.veiculos().find((o) => o.id === this.v().veiculoId);
    return escolhido?.grupo === 'OUTRO' ? escolhido.motivo : null;
  });

  /** A recusa do servidor ao salvar (018d, RN-4), por campo, até a pessoa trocar a escolha. */
  private readonly recusas = signal<Partial<Record<Campo, string>>>({});
  protected readonly conflitoDoOnibus = computed(() =>
    this.conflito('veiculo', this.veiculos(), this.v().veiculoId),
  );
  protected readonly conflitoDoMotorista = computed(() =>
    this.conflito('motorista', this.motoristas(), this.v().motoristaId),
  );

  // --- dica, confirmação e gravação (RN-12) ---

  /** Os campos mudados na edição, com os nomes da tela. */
  protected readonly mudancas = computed<Mudanca[]>(() => {
    if (this.modo !== 'editar' || !this.resumo) {
      return [];
    }
    const v = this.v();
    const o = this.original;
    const r = this.resumo;
    const lista: Mudanca[] = [];
    const comparar = (campo: string, antes: string, depois: string) => {
      if (antes !== depois) {
        lista.push({ campo, antes, depois });
      }
    };
    const linha = (id: string) =>
      id === r.linhaId ? r.linha : (this.linhas().find((l) => l.id === id)?.codigo ?? '—');
    comparar('Linha', linha(o.linhaId), linha(v.linhaId));
    comparar('Data', o.data ? diaEMes(o.data) : '—', v.data ? diaEMes(v.data) : '—');
    comparar('Saída', hhmm(o.saida), hhmm(v.saida));
    if (!this.comDuracao()) {
      comparar('Chegada prevista', hhmm(o.chegada), hhmm(v.chegada));
    }
    comparar('Sentido', nomeDoSentido(o.sentido), nomeDoSentido(v.sentido));
    const turno = (id: string) => this.turnos().find((t) => t.id === id)?.codigo ?? r.turno;
    comparar('Turno', turno(o.turnoId), turno(v.turnoId));
    comparar('Passageiros previstos', o.passageiros.trim(), String(v.passageiros ?? '').trim());
    comparar('Ônibus', this.nomeDoOnibus(o.veiculoId), this.nomeDoOnibus(v.veiculoId));
    comparar('Motorista', this.nomeDoMotorista(o.motoristaId), this.nomeDoMotorista(v.motoristaId));
    comparar('Observação', o.observacao.trim() || '—', v.observacao.trim() || '—');
    return lista;
  });

  /** A dica do rodapé: enquanto há dica, o salvar fica desabilitado (RN-12). */
  protected readonly dica = computed<string | null>(() => {
    const v = this.v();
    const falta = dicaDoQueFalta(v);
    if (falta) {
      return falta;
    }
    const mudouOHorario =
      this.modo === 'nova' ||
      v.data !== this.original.data ||
      hhmm(v.saida) !== hhmm(this.original.saida);
    if (mudouOHorario) {
      const data = dicaDaData(
        v.data,
        hhmm(v.saida),
        this.hoje,
        HORA_AGORA.format(this.relogio.agora()),
      );
      if (data) {
        return data;
      }
    }
    if (!this.comDuracao() && !HORA.test(v.chegada.trim())) {
      return 'Falta a chegada prevista.';
    }
    if (!v.turnoId) {
      return 'Falta o turno.';
    }
    const passageiros = inteiroOuNulo(v.passageiros);
    if (passageiros == null) {
      return 'Faltam os passageiros previstos.';
    }
    if (passageiros < 1 || passageiros > 99) {
      return 'Informe de 1 a 99 passageiros previstos.';
    }
    if (v.observacao.length > 500) {
      return 'A observação tem no máximo 500 caracteres.';
    }
    if (this.conflitoDoOnibus() || this.conflitoDoMotorista()) {
      return 'Resolva o conflito de ônibus ou motorista.';
    }
    if (this.modo === 'editar' && this.mudancas().length === 0) {
      return 'Nada foi alterado.';
    }
    return null;
  });

  protected readonly carregando = computed(
    () =>
      this.estadoDasOpcoes() === 'carregando' ||
      this.estadoDosVeiculos() === 'carregando' ||
      this.estadoDosMotoristas() === 'carregando',
  );
  protected readonly salvarDesabilitado = computed(
    () => !!this.dica() || this.carregando() || this.salvando(),
  );

  protected readonly confirmando = signal(false);
  protected readonly salvando = signal(false);
  /** A frase do servidor (409, 403 ou 422 de outro campo) ou a falha de gravação, no modal. */
  protected readonly falha = signal<string | null>(null);

  /** O modal "Marcar a viagem extra?" ou "Salvar as alterações da viagem 037?" (RN-12). */
  protected readonly confirmacao = computed(() => {
    const v = this.v();
    if (this.modo === 'editar') {
      return {
        titulo: `Salvar as alterações da viagem ${this.resumo?.numero ?? ''}?`,
        linhas: this.mudancas().map((m) => `${m.campo}: ${m.antes} → ${m.depois}`),
        confirmar: 'Salvar alterações',
      };
    }
    const c = this.contrato();
    const l = this.linha();
    const onibus = v.veiculoId ? this.nomeDoOnibus(v.veiculoId) : 'ônibus a definir';
    const motorista = v.motoristaId ? this.nomeDoMotorista(v.motoristaId) : 'motorista a definir';
    return {
      titulo: v.tipo === 'extra' ? 'Marcar a viagem extra?' : 'Marcar a viagem avulsa?',
      linhas: [
        `${c?.cliente ?? ''} · linha ${l?.codigo ?? ''} · ${l?.nome ?? ''} · ${v.data ? diaCurto(v.data) : ''}, ${hhmm(v.saida)} → ${this.chegada() ?? '—'} · ${onibus} · ${motorista}`,
        v.data === this.hoje
          ? 'Ela entra em Marcadas com o selo "nova" e já aparece na Escala de hoje.'
          : 'Ela entra em Marcadas com o selo "nova".',
      ],
      confirmar: 'Confirmar e salvar',
    };
  });

  constructor() {
    this.destroy.onDestroy(() => this.pedidos.unsubscribe());
    this.carregarOpcoes();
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

  /**
   * Até 4 cartões dos sugeridos, na ordem do servidor (o padrão da linha primeiro); o escolhido que não
   * está entre eles entra na frente, marcado (RN-11).
   */
  private cartoes(
    lista: OpcaoDeEscolha[],
    escolhido: string,
    rotulo: (o: OpcaoDeEscolha) => string,
    descricao: (o: OpcaoDeEscolha) => string,
  ): CartaoDeSugestao[] {
    const cartao = (o: OpcaoDeEscolha): CartaoDeSugestao => ({
      id: o.id,
      rotulo: rotulo(o),
      descricao: descricao(o),
      marcado: o.id === escolhido,
    });
    const sugeridos = lista.filter((o) => o.grupo === 'SUGERIDO').slice(0, 4);
    if (escolhido && !sugeridos.some((o) => o.id === escolhido)) {
      const o = lista.find((x) => x.id === escolhido);
      if (o) {
        return [cartao(o), ...sugeridos.slice(0, 3).map(cartao)];
      }
    }
    return sugeridos.map(cartao);
  }

  /** A frase do conflito e o primeiro sugerido para "Usar ..." (RN-11). */
  private conflito(
    campo: Campo,
    lista: OpcaoDeEscolha[],
    escolhido: string,
  ): { texto: string; alternativa: OpcaoDeEscolha | null } | null {
    if (!escolhido) {
      return null;
    }
    const opcao = lista.find((o) => o.id === escolhido);
    const texto =
      this.recusas()[campo] ??
      (opcao?.grupo === 'INDISPONIVEL' ? (opcao.recusa ?? linhaDoIndisponivel(opcao)) : null);
    if (!texto) {
      return null;
    }
    const alternativa = lista.find((o) => o.grupo === 'SUGERIDO' && o.id !== escolhido) ?? null;
    return { texto, alternativa };
  }

  private nomeDoOnibus(id: string): string {
    if (!id) {
      return 'a definir';
    }
    return (
      this.veiculos().find((o) => o.id === id)?.rotulo ??
      (id === this.resumo?.veiculoId ? (this.resumo.veiculo ?? '—') : '—')
    );
  }

  private nomeDoMotorista(id: string): string {
    if (!id) {
      return 'a definir';
    }
    return (
      this.motoristas().find((o) => o.id === id)?.rotulo ??
      (id === this.resumo?.motoristaId ? (this.resumo.motorista ?? '—') : '—')
    );
  }

  // --- escolhas ---

  protected escolherTipo(tipo: 'extra' | 'regular'): void {
    this.form.controls.tipo.setValue(tipo);
  }

  protected escolherSentido(sentido: 'ida' | 'volta'): void {
    this.form.controls.sentido.setValue(sentido);
  }

  /** RN-10: escolher o cliente limpa a linha e marca o primeiro turno do contrato. */
  protected escolherCliente(id: string): void {
    if (this.modo === 'editar') {
      return;
    }
    const c = this.contratos().find((x) => x.id === id);
    this.form.patchValue({ contratoId: id, linhaId: '', turnoId: c?.turnos[0]?.id ?? '' });
  }

  protected escolherLinha(id: string): void {
    this.form.controls.linhaId.setValue(id);
  }

  protected escolherTurno(id: string): void {
    this.form.controls.turnoId.setValue(id);
  }

  /** Clicar no cartão marcado desmarca: fica "a definir" (RN-11). */
  protected alternar(campo: Campo, id: string): void {
    const controle =
      campo === 'veiculo' ? this.form.controls.veiculoId : this.form.controls.motoristaId;
    controle.setValue(controle.value === id ? '' : id);
    this.limparRecusa(campo);
  }

  /** A pílula da lista completa e o "Usar ..." do conflito escolhem, sem desmarcar. */
  protected usar(campo: Campo, id: string): void {
    (campo === 'veiculo' ? this.form.controls.veiculoId : this.form.controls.motoristaId).setValue(
      id,
    );
    this.limparRecusa(campo);
  }

  private limparRecusa(campo: Campo): void {
    if (this.recusas()[campo]) {
      this.recusas.update((r) => ({ ...r, [campo]: undefined }));
    }
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  /** "Salvar viagem" ou "Salvar alterações" abre a confirmação (RN-12). */
  protected pedirConfirmacao(): void {
    if (this.salvarDesabilitado()) {
      return;
    }
    this.falha.set(null);
    this.confirmando.set(true);
  }

  /** Esc com o modal de confirmação aberto volta ao painel, sem fechar tudo. */
  protected escapar(evento: Event): void {
    if (this.confirmando()) {
      evento.stopPropagation();
      this.voltar();
    }
  }

  protected voltar(): void {
    if (!this.salvando()) {
      this.confirmando.set(false);
      this.falha.set(null);
    }
  }

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    const v = this.v();
    const comuns = {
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
    };
    const erro = (e: HttpErrorResponse) => this.recusado(e);
    if (this.modo === 'nova') {
      this.servico.criar({ tipo: v.tipo, contratoId: v.contratoId, ...comuns }).subscribe({
        next: (r) => this.dialogo.close({ tipo: 'criada', ...r }),
        error: erro,
      });
    } else {
      const mudancas = this.mudancas().length;
      this.servico
        .editar(this.resumo!.id, { versao: this.viagem?.versao ?? 0, ...comuns })
        .subscribe({
          next: (r) => this.dialogo.close({ tipo: 'editada', ...r, mudancas }),
          error: erro,
        });
    }
  }

  /**
   * A recusa de ônibus ou motorista fecha o modal e vira a caixa do conflito, com as listas de novo
   * (CA-8); as outras frases do servidor e a falha ficam no modal, com o painel como estava (CA-18).
   */
  private recusado(e: HttpErrorResponse): void {
    this.salvando.set(false);
    const titulo: string | undefined = e.error?.title;
    const campo: string | undefined = e.error?.campo;
    if (e.status === 422 && titulo && (campo === 'veiculo' || campo === 'motorista')) {
      this.recusas.update((r) => ({ ...r, [campo]: titulo }));
      this.confirmando.set(false);
      this.recarregarSugestoes();
      return;
    }
    this.falha.set([403, 409, 422].includes(e.status) && titulo ? titulo : FALHA_AO_SALVAR);
  }
}

function nomeDoSentido(s: string): string {
  return s === 'volta' ? 'Volta' : 'Ida';
}
