import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import { normalizar } from '../compartilhado/texto';
import { Onibus, OnibusService } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import {
  CodigoDaOrigem,
  FALHA_AO_SALVAR,
  ItemDoPlano,
  ManutencaoService,
  ORIGENS,
  OrdemDeServico,
  PedidoDeEdicao,
  PedidoDeNovaOs,
  TipoDeOficina,
  lerPrevisao,
  origemDaOs,
  previsaoNoCampo,
  textoDoFaltam,
} from './manutencao';
import { problemaDaApi } from './modal-concluir-os';

/**
 * Como o painel abre (024c RN-1, RN-4 e RN-6):
 * - `os`: "Editar a OS-0241", sem ônibus e tipo;
 * - `onibus`: "Nova OS" pela ficha, com o ônibus já escolhido;
 * - `item`: "Gerar OS" pelo plano, com ônibus, tipo, item, descrição e origem preenchidos.
 */
export interface DadosDaNovaOs {
  os?: OrdemDeServico;
  onibus?: { id: string; prefixo: string };
  item?: ItemDoPlano;
}

export type FimDaNovaOs =
  | { tipo: 'aberta'; os: OrdemDeServico }
  | { tipo: 'editada'; os: OrdemDeServico; mudancas: number };

type Campo =
  | 'onibus'
  | 'tipo'
  | 'itensDoPlano'
  | 'descricao'
  | 'origem'
  | 'ocorrencia'
  | 'origemOutra'
  | 'impedeRodar'
  | 'oficina'
  | 'oficinaNome'
  | 'responsavel'
  | 'previsao';

const DESCRICAO_MAXIMA = 1000;
const OCORRENCIA_MAXIMA = 20;
const TEXTO_MAXIMO = 120;
/** Quantos ônibus a busca mostra de cada vez. */
const SUGESTOES = 8;

/**
 * Painel lateral "Nova OS" / "Editar a OS-0241" (024c RN-2 e RN-6), no padrão do painel do ônibus
 * (006). Valida ao sair de cada campo e ao salvar, com as mesmas mensagens da API, que valida tudo de
 * novo; com erro, nada é enviado. Tipo e "Impede rodar" começam sem escolha, para ninguém salvar "não
 * impede" sem perceber. Sem rede, o painel continua aberto com o que foi digitado (RN-9).
 */
@Component({
  selector: 'mv-painel-da-nova-os',
  templateUrl: './painel-da-nova-os.html',
  styleUrls: ['../frota/painel-do-onibus.scss', './painel-da-nova-os.scss'],
})
export class PainelDaNovaOs {
  private readonly dados = inject<DadosDaNovaOs>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<FimDaNovaOs>>(DialogRef);
  private readonly servico = inject(ManutencaoService);
  private readonly frotaService = inject(OnibusService);
  private readonly relogio = inject(Relogio);
  private readonly sessao = inject(SessaoService);

  protected readonly edicao = this.dados.os ?? null;
  protected readonly titulo = this.edicao ? `Editar a ${this.edicao.numero}` : 'Nova OS';
  protected readonly origens = ORIGENS;
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly limiteDaDescricao = DESCRICAO_MAXIMA;

  private readonly origemInicial = this.edicao ? origemDaOs(this.edicao.origem) : null;
  private readonly previsaoInicial = previsaoNoCampo(this.edicao?.previsao ?? null);

  protected readonly onibus = signal<{ id: string; prefixo: string; placa?: string } | null>(
    this.dados.onibus ??
      (this.dados.item
        ? { id: this.dados.item.veiculoId, prefixo: this.dados.item.veiculo }
        : this.edicao
          ? { id: this.edicao.veiculoId, prefixo: this.edicao.veiculo }
          : null),
  );
  protected readonly busca = signal('');
  protected readonly frota = signal<Onibus[] | null>(null);
  protected readonly estadoDaFrota = signal<'ocioso' | 'carregando' | 'pronto' | 'erro'>('ocioso');

  protected readonly tipo = signal<OrdemDeServico['tipo'] | null>(
    this.edicao?.tipo ?? (this.dados.item ? 'preventiva' : null),
  );
  protected readonly plano = signal<ItemDoPlano[] | null>(null);
  protected readonly estadoDoPlano = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private planoDe: string | null = null;
  protected readonly itens = signal<ReadonlySet<string>>(
    new Set(
      this.edicao
        ? (this.edicao.itensDoPlano ?? []).map((p) => p.id)
        : this.dados.item
          ? [this.dados.item.id]
          : [],
    ),
  );

  protected readonly descricao = signal(this.edicao?.descricao ?? this.dados.item?.item ?? '');
  protected readonly origem = signal<CodigoDaOrigem | null>(
    this.origemInicial?.origem ?? (this.dados.item ? 'plano' : null),
  );
  protected readonly ocorrencia = signal(this.origemInicial?.ocorrencia ?? '');
  protected readonly origemOutra = signal(this.origemInicial?.outra ?? '');
  /** Na edição, a origem só vai à API se o usuário mexeu nela (o texto gravado fica como está). */
  private readonly origemMexida = signal(false);
  protected readonly impedeRodar = signal<boolean | null>(this.edicao?.impedeRodar ?? null);
  protected readonly oficina = signal<TipoDeOficina>(this.edicao?.oficinaTipo ?? 'propria');
  protected readonly oficinaNome = signal(this.edicao?.oficinaNome ?? '');
  protected readonly responsavel = signal(
    this.edicao ? (this.edicao.responsavel ?? '') : (this.sessao.sessao()?.usuario.nome ?? ''),
  );
  protected readonly previsao = signal(this.previsaoInicial);

  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  private readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});

  /** Os ônibus ativos que batem com a busca, por prefixo ou placa (RN-2). */
  protected readonly sugestoes = computed(() => {
    const termo = normalizar(this.busca()).replace(/[\s-]/g, '');
    const frota = this.frota() ?? [];
    if (!termo) {
      return [];
    }
    return frota
      .filter((o) => o.ativo)
      .filter(
        (o) =>
          normalizar(o.prefixo).includes(termo) ||
          normalizar(o.placa).replace(/[\s-]/g, '').includes(termo),
      )
      .slice(0, SUGESTOES);
  });

  /** A seção "Itens do plano" aparece só para Preventiva, com o ônibus escolhido. */
  protected readonly mostraItens = computed(() => this.tipo() === 'preventiva' && !!this.onibus());

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const erros: Partial<Record<Campo, string>> = {};
    if (!this.edicao) {
      if (!this.onibus()) {
        erros.onibus = 'Escolha o ônibus';
      }
      if (!this.tipo()) {
        erros.tipo = 'Escolha o tipo';
      }
    }
    const descricao = this.descricao().trim();
    if (!descricao) {
      erros.descricao = 'Descreva o serviço';
    } else if (descricao.length > DESCRICAO_MAXIMA) {
      erros.descricao = 'Use até 1.000 caracteres';
    }
    const origem = this.origem();
    if (!origem) {
      erros.origem = 'Escolha a origem';
    } else if (origem === 'ocorrencia') {
      const numero = this.ocorrencia().trim();
      if (!numero) {
        erros.ocorrencia = 'Informe o número da ocorrência';
      } else if (numero.length > OCORRENCIA_MAXIMA) {
        erros.ocorrencia = 'Use até 20 caracteres';
      }
    } else if (origem === 'outra') {
      const texto = this.origemOutra().trim();
      if (!texto) {
        erros.origemOutra = 'Descreva a origem';
      } else if (texto.length > TEXTO_MAXIMO) {
        erros.origemOutra = 'Use até 120 caracteres';
      }
    }
    if (this.impedeRodar() === null) {
      erros.impedeRodar = 'Diga se o ônibus pode rodar';
    }
    if (this.oficina() === 'terceirizada') {
      const nome = this.oficinaNome().trim();
      if (!nome) {
        erros.oficinaNome = 'Informe o nome da oficina';
      } else if (nome.length > TEXTO_MAXIMO) {
        erros.oficinaNome = 'Use até 120 caracteres';
      }
    }
    if (this.responsavel().trim().length > TEXTO_MAXIMO) {
      erros.responsavel = 'Use até 120 caracteres';
    }
    const previsao = lerPrevisao(this.previsao());
    if (previsao === 'invalida') {
      erros.previsao = 'Use o formato dd/mm/aaaa HH:MM';
    } else if (
      previsao &&
      this.previsao().trim() !== this.previsaoInicial &&
      new Date(previsao).getTime() < this.relogio.agora().getTime()
    ) {
      erros.previsao = 'A previsão não pode ser antes de agora';
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  constructor() {
    if (this.mostraItens()) {
      this.carregarPlano();
    }
  }

  protected erroDe(campo: Campo): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    return this.tentouSalvar() || this.tocados().has(campo) ? (this.erros()[campo] ?? null) : null;
  }

  protected tocou(campo: Campo): void {
    this.tocados.set(new Set([...this.tocados(), campo]));
  }

  /** Cada mudança limpa o erro do servidor daquele campo e a falha de rede. */
  private mexeu(campo: Campo): void {
    if (this.errosDoServidor()[campo]) {
      const resto = { ...this.errosDoServidor() };
      delete resto[campo];
      this.errosDoServidor.set(resto);
    }
    this.falha.set(null);
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected digitou(campo: Campo, valor: string): void {
    const sinais: Partial<Record<Campo, { set(v: string): void }>> = {
      descricao: this.descricao,
      ocorrencia: this.ocorrencia,
      origemOutra: this.origemOutra,
      oficinaNome: this.oficinaNome,
      responsavel: this.responsavel,
      previsao: this.previsao,
    };
    sinais[campo]?.set(valor);
    if (campo === 'ocorrencia' || campo === 'origemOutra') {
      this.origemMexida.set(true);
    }
    this.mexeu(campo);
  }

  // --- ônibus ---

  /** A frota vem na primeira vez que se digita na busca (GET /api/onibus, todos os perfis da gestão). */
  protected buscar(valor: string): void {
    this.busca.set(valor);
    this.mexeu('onibus');
    if (this.estadoDaFrota() === 'ocioso' || this.estadoDaFrota() === 'erro') {
      this.carregarFrota();
    }
  }

  protected carregarFrota(): void {
    this.estadoDaFrota.set('carregando');
    this.frotaService.listar().subscribe({
      next: (frota) => {
        this.frota.set(frota);
        this.estadoDaFrota.set('pronto');
      },
      error: () => this.estadoDaFrota.set('erro'),
    });
  }

  protected escolherOnibus(o: Onibus): void {
    this.onibus.set({ id: o.id, prefixo: o.prefixo, placa: o.placa });
    this.busca.set('');
    this.itens.set(new Set());
    this.tocou('onibus');
    this.mexeu('onibus');
    this.mexeu('itensDoPlano');
    if (this.mostraItens()) {
      this.carregarPlano();
    }
  }

  protected trocarOnibus(): void {
    this.onibus.set(null);
    this.itens.set(new Set());
  }

  // --- tipo e itens ---

  protected escolherTipo(tipo: OrdemDeServico['tipo']): void {
    this.tipo.set(tipo);
    this.tocou('tipo');
    this.mexeu('tipo');
    if (this.mostraItens()) {
      this.carregarPlano();
    }
  }

  /** O plano do ônibus escolhido, com a situação e a OS aberta de cada item (RN-2 e RN-4). */
  protected carregarPlano(): void {
    const onibus = this.onibus();
    if (!onibus || (this.planoDe === onibus.id && this.estadoDoPlano() === 'pronto')) {
      return;
    }
    this.planoDe = onibus.id;
    this.estadoDoPlano.set('carregando');
    this.servico.doOnibus(onibus.id).subscribe({
      next: (d) => {
        if (this.planoDe !== onibus.id) {
          return;
        }
        this.plano.set(d.plano);
        this.estadoDoPlano.set('pronto');
      },
      error: () => this.estadoDoPlano.set('erro'),
    });
  }

  /** O item já está noutra OS aberta (RN-4): desabilitado, com "já está na OS-0240". */
  protected emOutraOs(p: ItemDoPlano): string | null {
    return p.osAberta && p.osAberta.id !== this.edicao?.id ? p.osAberta.numero : null;
  }

  protected marcarItem(p: ItemDoPlano, marcado: boolean): void {
    const novo = new Set(this.itens());
    if (marcado) {
      novo.add(p.id);
    } else {
      novo.delete(p.id);
    }
    this.itens.set(novo);
    this.mexeu('itensDoPlano');
  }

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  // --- escolhas ---

  protected escolherOrigem(origem: CodigoDaOrigem): void {
    this.origem.set(origem);
    this.origemMexida.set(true);
    this.tocou('origem');
    this.mexeu('origem');
  }

  protected escolherImpede(valor: boolean): void {
    this.impedeRodar.set(valor);
    this.tocou('impedeRodar');
    this.mexeu('impedeRodar');
  }

  protected escolherOficina(tipo: TipoDeOficina): void {
    this.oficina.set(tipo);
    this.mexeu('oficina');
  }

  // --- salvar ---

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    const previsaoLida = lerPrevisao(this.previsao());
    const previsao =
      this.edicao && this.previsao().trim() === this.previsaoInicial
        ? this.edicao.previsao
        : previsaoLida === 'invalida'
          ? null
          : previsaoLida;
    const origem = this.origem();
    const comuns = {
      descricao: this.descricao().trim(),
      ocorrencia: origem === 'ocorrencia' ? this.ocorrencia().trim() : null,
      origemOutra: origem === 'outra' ? this.origemOutra().trim() : null,
      impedeRodar: this.impedeRodar(),
      oficina: this.oficina(),
      oficinaNome: this.oficina() === 'terceirizada' ? this.oficinaNome().trim() : null,
      responsavel: this.responsavel().trim() || null,
      previsao,
    };
    // Itens marcados que não estão mais no plano carregado (ex.: trocou o ônibus) não vão.
    const plano = this.plano();
    const itens = [...this.itens()].filter((id) => !plano || plano.some((p) => p.id === id));
    this.salvando.set(true);
    this.falha.set(null);
    const edicao = this.edicao;
    if (edicao) {
      const pedido: PedidoDeEdicao = {
        ...comuns,
        versao: edicao.versao,
        origem: this.origemMexida() ? origem : null,
        itensDoPlano: edicao.tipo === 'preventiva' ? itens : null,
      };
      this.servico.editar(edicao.id, pedido).subscribe({
        next: (r) => this.dialogo.close({ tipo: 'editada', os: r.os, mudancas: r.mudancas }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
      return;
    }
    const pedido: PedidoDeNovaOs = {
      ...comuns,
      onibus: this.onibus()?.id ?? null,
      tipo: this.tipo(),
      origem,
      itensDoPlano: this.tipo() === 'preventiva' ? itens : [],
    };
    this.servico.abrir(pedido).subscribe({
      next: (os) => this.dialogo.close({ tipo: 'aberta', os }),
      error: (e: HttpErrorResponse) => this.recusado(e),
    });
  }

  private recusado(e: HttpErrorResponse): void {
    this.salvando.set(false);
    const problema = problemaDaApi(e);
    if (e.status === 422 && Object.keys(problema.erros).length) {
      this.errosDoServidor.set(problema.erros as Partial<Record<Campo, string>>);
      return;
    }
    if (
      (e.status === 409 || e.status === 403 || e.status === 404 || e.status === 422) &&
      problema.titulo
    ) {
      this.falha.set(problema.titulo);
      return;
    }
    this.falha.set(FALHA_AO_SALVAR);
  }

  /** "Corrija os campos marcados para continuar." também quando o erro veio da API. */
  protected readonly comErroNaTela = computed(
    () => (this.tentouSalvar() && this.temErro()) || Object.keys(this.errosDoServidor()).length > 0,
  );
}
