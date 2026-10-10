import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Direcao,
  Selecao,
  buscar,
  comparar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import {
  PERSONALIZADO,
  Periodo,
  atalhosDoPassado,
  diaEmSaoPaulo,
  intervalo,
} from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  GRAVIDADES,
  OcorrenciasService,
  ResumoDaOcorrencia,
  STATUS,
  TIPOS,
  estaAberta,
  plural,
  podeVerOcorrencias,
  rotuloDoTipo,
  seloDaGravidade,
  seloDoStatus,
  textoDoQuando,
} from './ocorrencia';

const POR_PAGINA = 20;
/** Filtros do B3 guardados no endereço, separados por vírgula. */
const CHAVES = ['tipo', 'gravidade', 'status', 'onibus', 'linha'] as const;

export type ColunaDasOcorrencias =
  | 'numero'
  | 'quando'
  | 'tipo'
  | 'gravidade'
  | 'onibus'
  | 'linha'
  | 'viagem'
  | 'status'
  | 'responsavel';

const COLUNAS: { chave: ColunaDasOcorrencias; rotulo: string }[] = [
  { chave: 'numero', rotulo: 'Nº' },
  { chave: 'quando', rotulo: 'Quando' },
  { chave: 'tipo', rotulo: 'Tipo' },
  { chave: 'gravidade', rotulo: 'Gravidade' },
  { chave: 'onibus', rotulo: 'Ônibus' },
  { chave: 'linha', rotulo: 'Linha' },
  { chave: 'viagem', rotulo: 'Viagem' },
  { chave: 'status', rotulo: 'Status' },
  { chave: 'responsavel', rotulo: 'Responsável' },
];

/** Gravidade e status ordenam pelo peso, não pelo texto. */
const PESO_DA_GRAVIDADE = { baixa: 1, media: 2, alta: 3 } as const;
const PESO_DO_STATUS = { aberta: 1, em_tratamento: 2, resolvida: 3 } as const;

function valorDaColuna(
  o: ResumoDaOcorrencia,
  coluna: ColunaDasOcorrencias,
): string | number | null {
  switch (coluna) {
    case 'numero':
      return o.numero;
    case 'quando':
      return `${o.data} ${o.hora}`;
    case 'tipo':
      return rotuloDoTipo(o.tipo);
    case 'gravidade':
      return PESO_DA_GRAVIDADE[o.gravidade];
    case 'onibus':
      return o.veiculo;
    case 'linha':
      return o.linha;
    case 'viagem':
      return o.viagem;
    case 'status':
      return PESO_DO_STATUS[o.status];
    case 'responsavel':
      return o.responsavel;
  }
}

/** O que o endereço guarda: busca, chips e período. */
interface Filtros {
  busca: string;
  selecao: Selecao;
  periodo: string | null;
  de: string;
  ate: string;
}

function lerFiltros(p: ParamMap): Filtros {
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES) {
    const valor = p.get(chave);
    if (valor) {
      selecao[chave] = valor.split(',');
    }
  }
  const de = p.get('de') ?? '';
  const ate = p.get('ate') ?? '';
  return {
    busca: p.get('q') ?? '',
    selecao,
    periodo: p.get('periodo') ?? (de || ate ? PERSONALIZADO : null),
    de,
    ate,
  };
}

/**
 * Ocorrências só para ver (demanda 023): a lista da mais recente para a mais antiga, com a busca, os
 * filtros Tipo, Gravidade, Status, Ônibus e Linha e o período no endereço, e a ordenação por coluna,
 * no padrão de listas (ADR-008). O detalhe abre no painel lateral, na rota filha `/ocorrencias/:id`,
 * que continua aberto quando um filtro muda.
 */
@Component({
  selector: 'mv-lista-de-ocorrencias',
  imports: [ChipDeFiltro, Paginacao, Periodo, SemPermissao, RouterOutlet],
  templateUrl: './lista-de-ocorrencias.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './ocorrencias.scss'],
})
export class ListaDeOcorrencias implements OnInit {
  private readonly servico = inject(OcorrenciasService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly relogio = inject(Relogio);

  protected readonly permitido = computed(() =>
    podeVerOcorrencias(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly ocorrencias = signal<ResumoDaOcorrencia[]>([]);
  protected readonly filtrosAbertos = signal(true);
  protected readonly indiceDaPagina = signal(0);
  /** Sem coluna escolhida, vale a ordem da API (da mais recente para a mais antiga). */
  protected readonly ordem = signal<{ coluna: ColunaDasOcorrencias; direcao: Direcao } | null>(
    null,
  );
  protected readonly colunas = COLUNAS;

  protected readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly selecao = computed(() => this.filtros().selecao);

  /** Hoje, Ontem, Últimos 7 dias (até hoje), o mês anterior e Personalizado. */
  protected readonly atalhos = computed(() =>
    atalhosDoPassado(diaEmSaoPaulo(this.relogio.agora()), true),
  );
  private readonly atalho = computed(() =>
    this.atalhos().find((a) => a.chave === this.filtros().periodo),
  );
  protected readonly periodoMarcado = computed(() => this.atalho()?.chave ?? null);

  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly seloDaGravidade = seloDaGravidade;
  protected readonly textoDoQuando = textoDoQuando;

  /** Tipo, Gravidade e Status com os valores fixos; Ônibus e Linha com os da lista (RN-3). */
  protected readonly definicoes = computed<DefinicaoDeFiltro<ResumoDaOcorrencia>[]>(() => {
    const lista = this.ocorrencias();
    const valores = (de: (o: ResumoDaOcorrencia) => string | null) =>
      [...new Set(lista.map(de).filter((v): v is string => v != null))]
        .sort(comparar)
        .map((v) => ({ valor: v, rotulo: v }));
    return [
      { chave: 'tipo', rotulo: 'Tipo', opcoes: TIPOS, valoresDo: (o) => [o.tipo] },
      {
        chave: 'gravidade',
        rotulo: 'Gravidade',
        opcoes: GRAVIDADES,
        valoresDo: (o) => [o.gravidade],
      },
      { chave: 'status', rotulo: 'Status', opcoes: STATUS, valoresDo: (o) => [o.status] },
      {
        chave: 'onibus',
        rotulo: 'Ônibus',
        opcoes: valores((o) => o.veiculo),
        valoresDo: (o) => (o.veiculo ? [o.veiculo] : []),
      },
      {
        chave: 'linha',
        rotulo: 'Linha',
        opcoes: valores((o) => o.linha),
        valoresDo: (o) => (o.linha ? [o.linha] : []),
      },
    ];
  });

  /** Busca por nº, tipo, ônibus, linha, viagem ou responsável, e o período. */
  private readonly antesDosChips = computed(() => {
    const f = this.filtros();
    const { de, ate } = intervalo(this.atalho(), f.de, f.ate);
    return buscar(this.ocorrencias(), f.busca, (o) => [
      o.numero,
      rotuloDoTipo(o.tipo),
      o.veiculo,
      o.linha,
      o.viagem,
      o.responsavel,
    ]).filter((o) => (!de || o.data >= de) && (!ate || o.data <= ate));
  });

  protected readonly filtradas = computed(() =>
    filtrar(this.antesDosChips(), this.definicoes(), this.selecao()),
  );

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.selecao()[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.antesDosChips(),
          this.definicoes(),
          this.selecao(),
          d.chave,
          o.valor,
        ),
      })),
    })),
  );

  /** "Ônibus: 1009 ×" e o período, cada um removível. */
  protected readonly filtrosAtivos = computed(() => {
    const s = this.selecao();
    const f = this.filtros();
    const ativos = this.definicoes()
      .filter((d) => (s[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => s[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      }));
    const atalho = this.atalho();
    if (atalho?.chave === PERSONALIZADO) {
      if (f.de) {
        ativos.push({ chave: 'de', texto: `De: ${textoDoDia(f.de)}` });
      }
      if (f.ate) {
        ativos.push({ chave: 'ate', texto: `Até: ${textoDoDia(f.ate)}` });
      }
    } else if (atalho) {
      ativos.push({ chave: 'periodo', texto: `Período: ${atalho.rotulo}` });
    }
    return ativos;
  });
  protected readonly temBuscaOuFiltro = computed(
    () => this.filtros().busca.trim() !== '' || this.filtrosAtivos().length > 0,
  );

  /** "6 ocorrências · 3 abertas"; com busca ou filtro, "1 ocorrência de 6 · 1 aberta". */
  protected readonly contador = computed(() => {
    const l = this.filtradas();
    const total = plural(l.length, 'ocorrência', 'ocorrências');
    const de = this.temBuscaOuFiltro() ? ` de ${this.ocorrencias().length}` : '';
    return `${total}${de} · ${plural(l.filter(estaAberta).length, 'aberta', 'abertas')}`;
  });
  protected readonly pagina = computed(() => {
    const ordem = this.ordem();
    const lista = ordem
      ? ordenar(
          this.filtradas(),
          (o) => valorDaColuna(o, ordem.coluna),
          ordem.direcao,
          (o) => o.numero,
        )
      : this.filtradas();
    return paginar(lista, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.ocorrencias.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscarTexto(evento: Event): void {
    this.mudarEndereco({ q: (evento.target as HTMLInputElement).value || null });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  /** Um atalho de período; nulo tira o período. */
  protected escolherPeriodo(chave: string | null): void {
    this.mudarEndereco({ periodo: chave, de: null, ate: null });
  }

  protected mudarDatas(evento: { chave: 'de' | 'ate'; valor: string }): void {
    this.mudarEndereco({ periodo: PERSONALIZADO, [evento.chave]: evento.valor || null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({
      ...Object.fromEntries(CHAVES.map((c) => [c, null])),
      q: null,
      periodo: null,
      de: null,
      ate: null,
    });
  }

  /** Clicar na coluna ordena do menor para o maior; de novo, do maior para o menor. */
  protected ordenarPor(coluna: ColunaDasOcorrencias): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual?.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: ColunaDasOcorrencias): string {
    const atual = this.ordem();
    return atual?.coluna !== coluna ? '↕' : atual.direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDasOcorrencias): 'ascending' | 'descending' | 'none' {
    const atual = this.ordem();
    return atual?.coluna !== coluna ? 'none' : atual.direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  protected abrir(o: ResumoDaOcorrencia): void {
    void this.router.navigate(['/ocorrencias', o.id], { queryParamsHandling: 'preserve' });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  /** Muda os filtros sem sair da rota atual: com o painel aberto, ele continua aberto. */
  private mudarEndereco(parametros: Record<string, string | null>): void {
    this.indiceDaPagina.set(0);
    void this.router.navigate([], {
      relativeTo: this.rota.firstChild ?? this.rota,
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/** "2026-10-06" vira "06/10/2026". */
function textoDoDia(dia: string): string {
  const [ano, mes, d] = dia.split('-');
  return `${d}/${mes}/${ano}`;
}
