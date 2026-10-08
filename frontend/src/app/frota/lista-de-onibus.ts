import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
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
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import { ColunaDaFrota, EstadoDaListaDeOnibus } from './estado-da-lista';
import {
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  TipoDeVeiculo,
  diaEMes,
  idade,
  textoDaIdade,
  textoDoKm,
} from './onibus';

const POR_PAGINA = 12;

interface Linha {
  onibus: Onibus;
  idade: number;
}

/**
 * Cadastros › Ônibus: a frota com busca, filtros, ordenação e paginação (demanda 005), situação,
 * ficha, novo, editar, desativar e reativar (demanda 006). Mostra só o que o sistema já sabe de
 * verdade; situação do dia, linha, vencimentos e preventiva entram com as demandas desses dados.
 */
@Component({
  selector: 'mv-lista-de-onibus',
  imports: [ChipDeFiltro, Paginacao, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './lista-de-onibus.html',
  styleUrl: './lista-de-onibus.scss',
})
export class ListaDeOnibus implements OnInit {
  private readonly servico = inject(OnibusService);
  private readonly acoes = inject(AcoesDoOnibus);
  private readonly router = inject(Router);
  private readonly anoAtual = inject(Relogio).anoAtual();
  protected readonly podeAdministrar = inject(SessaoService).podeAdministrar;
  private readonly lista = inject(EstadoDaListaDeOnibus);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly frota = signal<Linha[]>([]);
  protected readonly busca = this.lista.busca;
  protected readonly filtrosAbertos = this.lista.filtrosAbertos;
  protected readonly selecao = this.lista.selecao;
  protected readonly ordem = this.lista.ordem;
  private readonly indiceDaPagina = this.lista.pagina;

  protected readonly rotuloDoTipo = ROTULO_DO_TIPO;
  protected readonly textoDaIdade = textoDaIdade;
  protected readonly textoDoKm = textoDoKm;
  protected readonly diaEMes = diaEMes;
  protected readonly colunas: { chave: ColunaDaFrota; rotulo: string }[] = [
    { chave: 'prefixo', rotulo: 'Prefixo' },
    { chave: 'placa', rotulo: 'Placa' },
    { chave: 'tipo', rotulo: 'Tipo' },
    { chave: 'modelo', rotulo: 'Modelo / carroceria' },
    { chave: 'ano', rotulo: 'Ano' },
    { chave: 'lugares', rotulo: 'Lugares' },
    { chave: 'km', rotulo: 'Km atual' },
    { chave: 'situacao', rotulo: 'Situação' },
  ];

  protected readonly filtros: DefinicaoDeFiltro<Linha>[] = [
    {
      chave: 'situacao',
      rotulo: 'Situação',
      opcoes: [
        { valor: 'frota', rotulo: 'Na frota' },
        { valor: 'desativado', rotulo: 'Desativados' },
      ],
      valoresDo: (l) => [l.onibus.ativo ? 'frota' : 'desativado'],
    },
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

  /** Sem o filtro Situação, os desativados ficam de fora (RN-2 da demanda 006). */
  private readonly selecaoEfetiva = computed<Selecao>(() => {
    const s = this.selecao();
    return (s['situacao'] ?? []).length ? s : { ...s, situacao: ['frota'] };
  });
  private readonly naFrota = computed(() => this.frota().filter((l) => l.onibus.ativo));
  private readonly buscados = computed(() =>
    buscar(this.frota(), this.busca(), (l) => [
      l.onibus.prefixo,
      l.onibus.placa,
      l.onibus.modelo,
      l.onibus.carroceria,
    ]),
  );
  protected readonly filtrados = computed(() =>
    filtrar(this.buscados(), this.filtros, this.selecaoEfetiva()),
  );
  protected readonly frotaVazia = computed(() => this.frota().length === 0);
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
  protected readonly quantosNaFrota = computed(() => this.filtrados().filter((l) => l.onibus.ativo).length);

  protected readonly chips = computed(() =>
    this.filtros.map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map(
        (o): OpcaoComContagem => ({
          ...o,
          quantidade: contarOpcao(this.buscados(), this.filtros, this.selecaoEfetiva(), f.chave, o.valor),
        }),
      ),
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
    if (this.frota().length === 0) {
      this.estado.set('carregando');
    }
    this.servico.listar().subscribe({
      next: (lista) => {
        this.frota.set(lista.map((onibus) => ({ onibus, idade: idade(onibus.ano, this.anoAtual) })));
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

  protected ordenarPor(coluna: ColunaDaFrota): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: ColunaDaFrota): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDaFrota): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  protected abrirFicha(onibus: Onibus): void {
    void this.router.navigate(['/cadastros/onibus', onibus.id]);
  }

  protected async novo(): Promise<void> {
    if (await this.acoes.novo(this.frota().map((l) => l.onibus))) {
      this.carregar();
    }
  }

  protected async editar(onibus: Onibus): Promise<void> {
    if (await this.acoes.editar(onibus, this.frota().map((l) => l.onibus))) {
      this.carregar();
    }
  }

  protected async desativar(onibus: Onibus): Promise<void> {
    if (await this.acoes.desativar(onibus)) {
      this.carregar();
    }
  }

  protected async reativar(onibus: Onibus): Promise<void> {
    if (await this.acoes.reativar(onibus)) {
      this.carregar();
    }
  }
}

function valorDaColuna(l: Linha, coluna: ColunaDaFrota): string | number | null {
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
    case 'situacao':
      return o.ativo ? 0 : 1;
  }
}
