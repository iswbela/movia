import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Direcao,
  Selecao,
  buscar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
  quantosFiltrosAtivos,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { Relogio } from '../compartilhado/relogio';
import {
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  TipoDeVeiculo,
  idade,
  textoDaIdade,
  textoDoKm,
} from './onibus';

const POR_PAGINA = 12;

type Coluna = 'prefixo' | 'placa' | 'tipo' | 'modelo' | 'ano' | 'lugares' | 'km';

interface Linha {
  onibus: Onibus;
  idade: number;
}

/**
 * Cadastros › Ônibus: a frota com busca, filtros, ordenação e paginação (demanda 005). Mostra só o
 * que o sistema já sabe de verdade; situação do dia, linha, vencimentos e preventiva entram com as
 * demandas que têm esses dados.
 */
@Component({
  selector: 'mv-lista-de-onibus',
  imports: [ChipDeFiltro, Paginacao],
  templateUrl: './lista-de-onibus.html',
  styleUrl: './lista-de-onibus.scss',
})
export class ListaDeOnibus implements OnInit {
  private readonly servico = inject(OnibusService);
  private readonly anoAtual = inject(Relogio).anoAtual();

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly frota = signal<Linha[]>([]);
  protected readonly busca = signal('');
  protected readonly filtrosAbertos = signal(false);
  protected readonly selecao = signal<Selecao>({});
  protected readonly ordem = signal<{ coluna: Coluna; direcao: Direcao }>({
    coluna: 'prefixo',
    direcao: 'asc',
  });
  private readonly indiceDaPagina = signal(0);

  protected readonly rotuloDoTipo = ROTULO_DO_TIPO;
  protected readonly textoDaIdade = textoDaIdade;
  protected readonly textoDoKm = textoDoKm;
  protected readonly colunas: { chave: Coluna; rotulo: string }[] = [
    { chave: 'prefixo', rotulo: 'Prefixo' },
    { chave: 'placa', rotulo: 'Placa' },
    { chave: 'tipo', rotulo: 'Tipo' },
    { chave: 'modelo', rotulo: 'Modelo / carroceria' },
    { chave: 'ano', rotulo: 'Ano' },
    { chave: 'lugares', rotulo: 'Lugares' },
    { chave: 'km', rotulo: 'Km atual' },
  ];

  protected readonly filtros: DefinicaoDeFiltro<Linha>[] = [
    {
      chave: 'tipo',
      rotulo: 'Tipo',
      opcoes: [
        { valor: 'onibus', rotulo: 'Ônibus' },
        { valor: 'micro', rotulo: 'Micro' },
        { valor: 'van', rotulo: 'Van' },
      ],
      valoresDo: (l) => [l.onibus.tipo],
    },
    {
      chave: 'idade',
      rotulo: 'Idade',
      opcoes: [
        { valor: 'ate5', rotulo: 'Até 5 anos' },
        { valor: '6a8', rotulo: '6 a 8 anos' },
        { valor: 'mais8', rotulo: 'Mais de 8 anos' },
      ],
      valoresDo: (l) => [l.idade <= 5 ? 'ate5' : l.idade <= 8 ? '6a8' : 'mais8'],
    },
    {
      chave: 'ar',
      rotulo: 'Ar-condicionado',
      opcoes: [
        { valor: 'com', rotulo: 'Com' },
        { valor: 'sem', rotulo: 'Sem' },
      ],
      valoresDo: (l) => [l.onibus.arCondicionado ? 'com' : 'sem'],
    },
  ];

  /** Os que estão na frota (desativar entra na demanda 006). */
  private readonly naFrota = computed(() => this.frota().filter((l) => l.onibus.ativo));
  private readonly buscados = computed(() =>
    buscar(this.naFrota(), this.busca(), (l) => [
      l.onibus.prefixo,
      l.onibus.placa,
      l.onibus.modelo,
      l.onibus.carroceria,
    ]),
  );
  protected readonly filtrados = computed(() =>
    filtrar(this.buscados(), this.filtros, this.selecao()),
  );
  protected readonly frotaVazia = computed(() => this.naFrota().length === 0);
  protected readonly totalNaFrota = computed(() => this.naFrota().length);

  protected readonly contadores = computed(() => {
    const itens = this.filtrados();
    const tipoMarcado = this.selecao()['tipo'] ?? [];
    const contar = (tipo: TipoDeVeiculo) => itens.filter((l) => l.onibus.tipo === tipo).length;
    const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
    return [
      { tipo: 'onibus' as const, texto: plural(contar('onibus'), 'ônibus', 'ônibus') },
      { tipo: 'micro' as const, texto: plural(contar('micro'), 'micro', 'micros') },
      { tipo: 'van' as const, texto: plural(contar('van'), 'van', 'vans') },
    ].map((c) => ({ ...c, ativo: tipoMarcado.length === 1 && tipoMarcado[0] === c.tipo }));
  });

  protected readonly chips = computed(() =>
    this.filtros.map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(this.buscados(), this.filtros, this.selecao(), f.chave, o.valor),
      })),
    })),
  );

  protected readonly filtrosAtivos = computed(() =>
    this.filtros
      .filter((f) => (this.selecao()[f.chave] ?? []).length > 0)
      .map((f) => ({
        chave: f.chave,
        texto: `${f.rotulo}: ${f.opcoes
          .filter((o) => this.selecao()[f.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      })),
  );
  protected readonly quantosFiltros = computed(() => quantosFiltrosAtivos(this.selecao()));
  protected readonly temBuscaOuFiltro = computed(
    () => this.busca().trim() !== '' || this.quantosFiltros() > 0,
  );

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    return this.temBuscaOuFiltro() ? `${n} ônibus de ${this.totalNaFrota()}` : `${n} ônibus`;
  });

  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const ordenados = ordenar(
      this.filtrados(),
      (l) => valorDaColuna(l, coluna),
      direcao,
      (l) => l.onibus.prefixo,
    );
    return paginar(ordenados, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.frota.set(
          lista.map((onibus) => ({ onibus, idade: idade(onibus.ano, this.anoAtual) })),
        );
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.indiceDaPagina.set(0);
  }

  protected marcar(chave: string, valores: string[]): void {
    this.selecao.set({ ...this.selecao(), [chave]: valores });
    this.indiceDaPagina.set(0);
  }

  /** Clicar num tipo filtra só ele; clicar de novo, ou em "na frota", tira o filtro. */
  protected clicarNoContador(tipo: TipoDeVeiculo | null): void {
    const ativo = tipo !== null && this.contadores().find((c) => c.tipo === tipo)?.ativo;
    this.marcar('tipo', tipo === null || ativo ? [] : [tipo]);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.selecao.set({});
    this.indiceDaPagina.set(0);
  }

  protected ordenarPor(coluna: Coluna): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: Coluna): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: Coluna): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }
}

function valorDaColuna(l: Linha, coluna: Coluna): string | number | null {
  const o = l.onibus;
  switch (coluna) {
    case 'prefixo':
      return o.prefixo;
    case 'placa':
      return o.placa;
    case 'tipo':
      return ROTULO_DO_TIPO[o.tipo];
    case 'modelo':
      return `${o.modelo} ${o.carroceria ?? ''}`;
    case 'ano':
      return o.ano;
    case 'lugares':
      return o.lugares;
    case 'km':
      return o.kmAtual;
  }
}
