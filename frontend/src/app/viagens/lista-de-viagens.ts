import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  comparar,
  contarOpcao,
  filtrar,
  paginar,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import {
  Aba,
  ResumoDaViagem,
  ViagensService,
  milhar,
  plural,
  podeVerViagens,
  statusNaTela,
  temProblema,
  textoDaData,
  textoDaSaida,
  textoDosPassageiros,
} from './viagem';

const POR_PAGINA = 20;
const ABAS: { chave: Aba; rotulo: string }[] = [
  { chave: 'aconteceram', rotulo: 'Já aconteceram' },
  { chave: 'hoje', rotulo: 'Hoje' },
  { chave: 'marcadas', rotulo: 'Marcadas' },
];
const VAZIO_DA_ABA: Record<Aba, string> = {
  aconteceram: 'Nenhuma viagem registrada.',
  hoje: 'Nenhuma viagem hoje.',
  marcadas: 'Nenhuma viagem marcada.',
};
const STATUS: { valor: string; rotulo: string }[] = [
  { valor: 'programada', rotulo: 'Programada' },
  { valor: 'em_andamento', rotulo: 'Em andamento' },
  { valor: 'concluida', rotulo: 'Concluída' },
  { valor: 'cancelada', rotulo: 'Cancelada' },
  { valor: 'nao_realizada', rotulo: 'Não realizada' },
];
/** Filtros de chip guardados no endereço, separados por vírgula. */
const CHAVES_DOS_CHIPS = ['cliente', 'linha', 'status'] as const;

/** O que o endereço guarda: aba, busca, chips, problema e período (018a). */
interface Filtros {
  aba: Aba;
  busca: string;
  selecao: Selecao;
  /** "sim": atraso acima da tolerância ou não realizada; "atraso": só o atraso (link do Início). */
  problema: '' | 'sim' | 'atraso';
  de: string;
  ate: string;
}

function lerFiltros(p: ParamMap): Filtros {
  const aba = (ABAS.find((a) => a.chave === p.get('aba'))?.chave ?? 'aconteceram') as Aba;
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES_DOS_CHIPS) {
    const valor = p.get(chave);
    if (valor) {
      selecao[chave] = valor.split(',');
    }
  }
  const problema = p.get('problema');
  const comPeriodo = aba !== 'hoje';
  return {
    aba,
    busca: p.get('q') ?? '',
    selecao,
    problema: problema === 'sim' || problema === 'atraso' ? problema : '',
    de: comPeriodo ? (p.get('de') ?? '') : '',
    ate: comPeriodo ? (p.get('ate') ?? '') : '',
  };
}

/**
 * Viagens só para ver (demanda 018a): as abas Já aconteceram, Hoje e Marcadas, com busca, chips
 * (Cliente, Linha, Status), "Só com problema", período e os indicadores de Hoje, tudo no endereço,
 * no padrão de listas (ADR-008). O detalhe abre no painel lateral, na rota filha `/viagens/:id`.
 */
@Component({
  selector: 'mv-lista-de-viagens',
  imports: [ChipDeFiltro, Paginacao, SemPermissao, RouterOutlet],
  templateUrl: './lista-de-viagens.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './viagens.scss'],
})
export class ListaDeViagens implements OnInit {
  private readonly servico = inject(ViagensService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly destroy = inject(DestroyRef);

  protected readonly abas = ABAS;
  protected readonly permitido = computed(() =>
    podeVerViagens(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly viagens = signal<ResumoDaViagem[]>([]);
  private abaCarregada: Aba | null = null;
  protected readonly filtrosAbertos = signal(true);
  protected readonly indiceDaPagina = signal(0);

  protected readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly aba = computed(() => this.filtros().aba);
  protected readonly vazioDaAba = computed(() => VAZIO_DA_ABA[this.aba()]);

  protected readonly statusNaTela = statusNaTela;
  protected readonly temProblema = temProblema;
  protected readonly textoDaData = textoDaData;
  protected readonly textoDaSaida = textoDaSaida;
  protected readonly textoDosPassageiros = textoDosPassageiros;

  /** Cliente e Linha com as opções da aba carregada; Status com os 5 status gravados. */
  protected readonly definicoes = computed<DefinicaoDeFiltro<ResumoDaViagem>[]>(() => {
    const lista = this.viagens();
    const clientes = [...new Set(lista.map((v) => v.cliente))].sort(comparar);
    const linhas = [...new Set(lista.map((v) => v.linha))].sort(comparar);
    return [
      {
        chave: 'cliente',
        rotulo: 'Cliente',
        opcoes: clientes.map((c) => ({ valor: c, rotulo: c })),
        valoresDo: (v) => [v.cliente],
      },
      {
        chave: 'linha',
        rotulo: 'Linha',
        opcoes: linhas.map((l) => ({ valor: l, rotulo: l })),
        valoresDo: (v) => [v.linha],
      },
      { chave: 'status', rotulo: 'Status', opcoes: STATUS, valoresDo: (v) => [v.status] },
    ];
  });

  /** Busca por nº, linha, motorista ou ônibus da viagem (não olha os trechos), problema e período. */
  private readonly antesDosChips = computed(() => {
    const f = this.filtros();
    const termo = normalizar(f.busca);
    return this.viagens().filter(
      (v) =>
        (!termo ||
          [v.numero, v.linha, v.motorista, v.veiculo].some(
            (c) => c != null && normalizar(c).includes(termo),
          )) &&
        (f.problema === '' || (f.problema === 'atraso' ? v.acimaDaTolerancia : temProblema(v))) &&
        (!f.de || v.data >= f.de) &&
        (!f.ate || v.data <= f.ate),
    );
  });
  protected readonly filtradas = computed(() =>
    filtrar(this.antesDosChips(), this.definicoes(), this.filtros().selecao),
  );

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.filtros().selecao[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.antesDosChips(),
          this.definicoes(),
          this.filtros().selecao,
          d.chave,
          o.valor,
        ),
      })),
    })),
  );

  /** "Cliente: Mineração Pedra Alta ×", o problema e o período, cada um removível. */
  protected readonly filtrosAtivos = computed(() => {
    const f = this.filtros();
    const ativos: { chave: string; texto: string }[] = this.definicoes()
      .filter((d) => (f.selecao[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => f.selecao[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      }));
    if (f.problema === 'sim') {
      ativos.push({ chave: 'problema', texto: 'Só com problema' });
    } else if (f.problema === 'atraso') {
      ativos.push({ chave: 'problema', texto: 'Atraso acima da tolerância' });
    }
    if (f.de) {
      ativos.push({ chave: 'de', texto: `De: ${textoDaData(f.de)}` });
    }
    if (f.ate) {
      ativos.push({ chave: 'ate', texto: `Até: ${textoDaData(f.ate)}` });
    }
    return ativos;
  });
  protected readonly temBuscaOuFiltro = computed(
    () => this.filtros().busca.trim() !== '' || this.filtrosAtivos().length > 0,
  );

  /** "53 viagens · 10 concluídas · 4 em andamento · 39 programadas · 2 atrasadas", com os filtros. */
  protected readonly indicadores = computed(() => {
    const l = this.filtradas();
    const conta = (s: string) => l.filter((v) => v.status === s).length;
    return [
      plural(l.length, 'viagem', 'viagens'),
      plural(conta('concluida'), 'concluída', 'concluídas'),
      `${conta('em_andamento')} em andamento`,
      plural(conta('programada'), 'programada', 'programadas'),
      plural(l.filter((v) => v.acimaDaTolerancia).length, 'atrasada', 'atrasadas'),
    ];
  });
  protected readonly rotuloDoTotal = computed(() => {
    const texto = plural(this.filtradas().length, 'viagem', 'viagens');
    return this.temBuscaOuFiltro() ? `${texto} de ${milhar(this.viagens().length)}` : texto;
  });
  protected readonly pagina = computed(() =>
    paginar(this.filtradas(), this.indiceDaPagina(), POR_PAGINA),
  );

  ngOnInit(): void {
    if (!this.permitido()) {
      return;
    }
    this.rota.queryParamMap
      .pipe(
        map((p) => lerFiltros(p).aba),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((aba) => {
        if (aba !== this.abaCarregada) {
          this.indiceDaPagina.set(0);
          this.carregar(aba);
        }
      });
  }

  protected carregar(aba: Aba = this.aba()): void {
    this.abaCarregada = aba;
    this.estado.set('carregando');
    this.servico.listar(aba).subscribe({
      next: (lista) => {
        if (aba === this.abaCarregada) {
          this.viagens.set(lista);
          this.estado.set('pronto');
        }
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Troca de aba: a busca e os chips continuam; o período só vale em Já aconteceram e Marcadas. */
  protected abrirAba(aba: Aba): void {
    this.mudarEndereco({ aba, de: null, ate: null });
  }

  protected buscar(evento: Event): void {
    this.mudarEndereco({ q: (evento.target as HTMLInputElement).value || null });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected alternarProblema(): void {
    this.mudarEndereco({ problema: this.filtros().problema ? null : 'sim' });
  }

  protected mudarPeriodo(chave: 'de' | 'ate', evento: Event): void {
    this.mudarEndereco({ [chave]: (evento.target as HTMLInputElement).value || null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({
      q: null,
      cliente: null,
      linha: null,
      status: null,
      problema: null,
      de: null,
      ate: null,
    });
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  protected abrir(v: ResumoDaViagem): void {
    void this.router.navigate(['/viagens', v.id], { queryParamsHandling: 'preserve' });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    this.indiceDaPagina.set(0);
    void this.router.navigate(['/viagens'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
