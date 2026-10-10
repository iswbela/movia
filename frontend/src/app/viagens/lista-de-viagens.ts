import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Direcao,
  Selecao,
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
  atalhosDoFuturo,
  atalhosDoPassado,
  diaEmSaoPaulo,
  intervalo,
} from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { normalizar } from '../compartilhado/texto';
import { LinhaDoTempo } from '../inicio/cartoes/linha-do-tempo';
import { Marca } from '../inicio/inicio-api';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDasViagens } from './acoes-da-viagem';
import {
  Aba,
  AcoesDaViagem,
  ResumoDaViagem,
  acoesDaViagem,
  edicaoDaViagem,
  podeCriarViagem,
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
/** "Já aconteceram" começa no mês anterior, o "Setembro/2026" do bloco B de prompts-design. */
const PERIODO_INICIAL = 'mes-anterior';
/** Em "Já aconteceram", sem período depois de tirar o inicial. */
const SEM_PERIODO = 'tudo';

export type ColunaDasViagens =
  | 'numero'
  | 'data'
  | 'saida'
  | 'cliente'
  | 'turno'
  | 'onibus'
  | 'motorista'
  | 'passageiros'
  | 'status'
  | 'atraso';

const COLUNAS: { chave: ColunaDasViagens; rotulo: string }[] = [
  { chave: 'numero', rotulo: 'Nº' },
  { chave: 'data', rotulo: 'Data' },
  { chave: 'saida', rotulo: 'Saída prevista → real' },
  { chave: 'cliente', rotulo: 'Cliente / Linha' },
  { chave: 'turno', rotulo: 'Turno e sentido' },
  { chave: 'onibus', rotulo: 'Ônibus' },
  { chave: 'motorista', rotulo: 'Motorista' },
  { chave: 'passageiros', rotulo: 'Passageiros' },
  { chave: 'status', rotulo: 'Status' },
  { chave: 'atraso', rotulo: 'Atraso' },
];

function valorDaColuna(v: ResumoDaViagem, coluna: ColunaDasViagens): string | number | null {
  switch (coluna) {
    case 'numero':
      return v.numero;
    case 'data':
      return `${v.data} ${v.saidaPrevista ?? ''}`;
    case 'saida':
      return v.saidaPrevista;
    case 'cliente':
      return `${v.cliente} ${v.linha}`;
    case 'turno':
      return `${v.turno} ${v.sentido}`;
    case 'onibus':
      return v.veiculo;
    case 'motorista':
      return v.motorista;
    case 'passageiros':
      return v.passageirosEmbarcados;
    case 'status':
      return statusNaTela(v).texto;
    case 'atraso':
      return v.atrasoMin;
  }
}

/** A barra da viagem na faixa do dia, com a cor e o texto do Início (ViagensNoInicio). */
function marcaDa(v: ResumoDaViagem): Marca | null {
  // 018b, RN-17: a cancelada não tem barra.
  if (!v.saidaPrevista || v.status === 'cancelada') {
    return null;
  }
  const severidade = temProblema(v)
    ? 'BLOQUEANTE'
    : v.status === 'concluida'
      ? 'POSITIVO'
      : v.status === 'em_andamento'
        ? 'INFORMATIVO'
        : 'NEUTRO';
  const status =
    v.status === 'concluida'
      ? v.acimaDaTolerancia
        ? 'concluída com atraso'
        : 'concluída'
      : statusNaTela(v).texto.toLowerCase();
  return {
    hora: v.saidaPrevista,
    severidade,
    texto: `${v.numero} · ${v.saidaPrevista} · ${status}`,
  };
}

/** O que o endereço guarda: aba, busca, chips, problema e período (018a). */
interface Filtros {
  aba: Aba;
  busca: string;
  selecao: Selecao;
  /** "sim": atraso acima da tolerância ou não realizada; "atraso": só o atraso (link do Início). */
  problema: '' | 'sim' | 'atraso';
  /** Chave do atalho de período; nulo sem período. */
  periodo: string | null;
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
  const de = comPeriodo ? (p.get('de') ?? '') : '';
  const ate = comPeriodo ? (p.get('ate') ?? '') : '';
  // `de` e `ate` sem atalho valem como período personalizado.
  let periodo = p.get('periodo') ?? (de || ate ? PERSONALIZADO : null);
  if (periodo === null && aba === 'aconteceram') {
    periodo = PERIODO_INICIAL;
  }
  return {
    aba,
    busca: p.get('q') ?? '',
    selecao,
    problema: problema === 'sim' || problema === 'atraso' ? problema : '',
    periodo: comPeriodo && periodo !== SEM_PERIODO ? periodo : null,
    de,
    ate,
  };
}

/**
 * Viagens só para ver (demanda 018a): as abas Já aconteceram, Hoje e Marcadas, com busca, chips
 * (Cliente, Linha, Status), "Só com problema", período com atalhos e, em Hoje, os indicadores e a
 * faixa do dia, tudo no endereço, no padrão de listas (ADR-008). O detalhe abre no painel lateral, na
 * rota filha `/viagens/:id`, que continua aberto quando um filtro muda.
 */
@Component({
  selector: 'mv-lista-de-viagens',
  imports: [
    ChipDeFiltro,
    Paginacao,
    Periodo,
    SemPermissao,
    RouterOutlet,
    LinhaDoTempo,
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
  ],
  templateUrl: './lista-de-viagens.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './viagens.scss'],
})
export class ListaDeViagens implements OnInit {
  private readonly servico = inject(ViagensService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly destroy = inject(DestroyRef);
  private readonly relogio = inject(Relogio);
  private readonly acoes = inject(AcoesDasViagens);
  private ultimaMudanca = this.acoes.mudou();

  protected readonly abas = ABAS;
  protected readonly colunas = COLUNAS;
  protected readonly permitido = computed(() =>
    podeVerViagens(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly viagens = signal<ResumoDaViagem[]>([]);
  private abaCarregada: Aba | null = null;
  protected readonly filtrosAbertos = signal(true);
  protected readonly indiceDaPagina = signal(0);
  /** Sem coluna escolhida, vale a ordem da API (data e saída). */
  protected readonly ordem = signal<{ coluna: ColunaDasViagens; direcao: Direcao } | null>(null);
  /** Hora da última carga, para a marca "agora" da faixa do dia. */
  protected readonly carregadaEm = signal(new Date().toISOString());

  protected readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly aba = computed(() => this.filtros().aba);
  protected readonly vazioDaAba = computed(() => VAZIO_DA_ABA[this.aba()]);

  /** Os atalhos da aba: os do passado em Já aconteceram, os do futuro em Marcadas. */
  protected readonly atalhos = computed(() => {
    const hoje = diaEmSaoPaulo(this.relogio.agora());
    return this.aba() === 'marcadas' ? atalhosDoFuturo(hoje) : atalhosDoPassado(hoje, false);
  });
  private readonly atalho = computed(() =>
    this.atalhos().find((a) => a.chave === this.filtros().periodo),
  );
  private readonly intervalo = computed(() =>
    intervalo(this.atalho(), this.filtros().de, this.filtros().ate),
  );
  protected readonly periodoMarcado = computed(() => this.atalho()?.chave ?? null);

  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo);
  private readonly hoje = computed(() => diaEmSaoPaulo(this.relogio.agora()));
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
    const { de, ate } = this.intervalo();
    const termo = normalizar(f.busca);
    return this.viagens().filter(
      (v) =>
        (!termo ||
          [v.numero, v.linha, v.motorista, v.veiculo].some(
            (c) => c != null && normalizar(c).includes(termo),
          )) &&
        (f.problema === '' || (f.problema === 'atraso' ? v.acimaDaTolerancia : temProblema(v))) &&
        (!de || v.data >= de) &&
        (!ate || v.data <= ate),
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
    const atalho = this.atalho();
    if (atalho?.chave === PERSONALIZADO) {
      if (f.de) {
        ativos.push({ chave: 'de', texto: `De: ${textoDaData(f.de)}` });
      }
      if (f.ate) {
        ativos.push({ chave: 'ate', texto: `Até: ${textoDaData(f.ate)}` });
      }
    } else if (atalho) {
      ativos.push({ chave: 'periodo', texto: `Período: ${atalho.rotulo}` });
    }
    return ativos;
  });
  protected readonly temBuscaOuFiltro = computed(
    () => this.filtros().busca.trim() !== '' || this.filtrosAtivos().length > 0,
  );

  /**
   * "53 viagens · 10 concluídas · 4 em andamento · 38 programadas · 1 cancelada · 2 atrasadas", com os
   * filtros. Cancelada e não realizada só aparecem quando há (018b, RN-17).
   */
  protected readonly indicadores = computed(() => {
    const l = this.filtradas();
    const conta = (s: string) => l.filter((v) => v.status === s).length;
    const atrasadas = l.filter((v) => v.acimaDaTolerancia).length;
    const canceladas = conta('cancelada');
    const naoRealizadas = conta('nao_realizada');
    return [
      { texto: plural(l.length, 'viagem', 'viagens'), classe: 'todos' },
      { texto: plural(conta('concluida'), 'concluída', 'concluídas'), classe: 'no-horario' },
      { texto: `${conta('em_andamento')} em andamento`, classe: 'em-andamento' },
      { texto: plural(conta('programada'), 'programada', 'programadas'), classe: 'programada' },
      ...(canceladas > 0
        ? [{ texto: plural(canceladas, 'cancelada', 'canceladas'), classe: 'cancelada' }]
        : []),
      ...(naoRealizadas > 0
        ? [
            {
              texto: plural(naoRealizadas, 'não realizada', 'não realizadas'),
              classe: 'nao-realizada',
            },
          ]
        : []),
      {
        texto: plural(atrasadas, 'atrasada', 'atrasadas'),
        classe: atrasadas > 0 ? 'atrasada' : 'programada',
      },
    ];
  });
  /** Faixa do dia da aba Hoje (prompts-design B4): uma barra por viagem que passa nos filtros. */
  protected readonly marcas = computed(() =>
    this.filtradas()
      .map(marcaDa)
      .filter((m): m is Marca => m !== null),
  );
  protected readonly rotuloDoTotal = computed(() => {
    const texto = plural(this.filtradas().length, 'viagem', 'viagens');
    return this.temBuscaOuFiltro() ? `${texto} de ${milhar(this.viagens().length)}` : texto;
  });
  protected readonly pagina = computed(() => {
    const ordem = this.ordem();
    const lista = ordem
      ? ordenar(
          this.filtradas(),
          (v) => valorDaColuna(v, ordem.coluna),
          ordem.direcao,
          (v) => `${v.data} ${v.saidaPrevista ?? ''} ${v.numero}`,
        )
      : this.filtradas();
    return paginar(lista, this.indiceDaPagina(), POR_PAGINA);
  });

  constructor() {
    // 018b: depois de uma ação (no "⋯", no painel ou no "Desfazer"), a lista recarrega sem o esqueleto.
    effect(() => {
      const n = this.acoes.mudou();
      if (n !== this.ultimaMudanca) {
        this.ultimaMudanca = n;
        untracked(() => this.carregar(this.aba(), true));
      }
    });
  }

  /** As ações do "⋯" para a viagem e o perfil (018b, RN-2, RN-13 e RN-16). */
  protected acoesDa(v: ResumoDaViagem): AcoesDaViagem {
    return acoesDaViagem(v, this.hoje(), this.perfil());
  }

  /** "Nova viagem" no cabeçalho (018d, RN-1 e RN-15). */
  protected readonly podeCriar = computed(() => podeCriarViagem(this.perfil()));

  /** "Editar" na marcada ou "Corrigir" na concluída, logo depois de "Ver viagem" (018d, RN-17). */
  protected edicaoDa(v: ResumoDaViagem): 'editar' | 'corrigir' | null {
    return edicaoDaViagem(v, this.hoje(), this.perfil());
  }

  protected nova(): void {
    void this.acoes.nova();
  }

  protected editar(v: ResumoDaViagem): void {
    void (this.edicaoDa(v) === 'corrigir' ? this.acoes.corrigir(v) : this.acoes.editar(v));
  }

  protected cancelar(v: ResumoDaViagem): void {
    void this.acoes.cancelar(v);
  }

  protected naoRealizada(v: ResumoDaViagem): void {
    void this.acoes.naoRealizada(v);
  }

  protected excluir(v: ResumoDaViagem): void {
    void this.acoes.excluir(v, this.acoesDa(v));
  }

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

  /** {@code silencioso}: recarrega sem trocar a tabela pelo esqueleto (depois de uma ação, 018b). */
  protected carregar(aba: Aba = this.aba(), silencioso = false): void {
    this.abaCarregada = aba;
    if (!silencioso) {
      this.estado.set('carregando');
    }
    this.servico.listar(aba).subscribe({
      next: (lista) => {
        if (aba === this.abaCarregada) {
          this.carregadaEm.set(this.relogio.agora().toISOString());
          this.viagens.set(lista);
          this.estado.set('pronto');
        }
      },
      error: () => this.estado.set('erro'),
    });
  }

  /**
   * Troca de aba: a busca e os chips continuam e o período volta ao inicial da aba. O painel fecha,
   * porque a viagem aberta é de outra aba.
   */
  protected abrirAba(aba: Aba): void {
    this.indiceDaPagina.set(0);
    void this.router.navigate(['/viagens'], {
      queryParams: { aba, periodo: null, de: null, ate: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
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

  /** Um atalho de período; nulo tira o período. */
  protected escolherPeriodo(chave: string | null): void {
    this.mudarEndereco({ periodo: chave ?? this.semPeriodo(), de: null, ate: null });
  }

  protected mudarDatas(evento: { chave: 'de' | 'ate'; valor: string }): void {
    this.mudarEndereco({ periodo: PERSONALIZADO, [evento.chave]: evento.valor || null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco(chave === 'periodo' ? { periodo: this.semPeriodo() } : { [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({
      q: null,
      cliente: null,
      linha: null,
      status: null,
      problema: null,
      periodo: this.semPeriodo(),
      de: null,
      ate: null,
    });
  }

  /** Clicar na coluna ordena do menor para o maior; de novo, do maior para o menor. */
  protected ordenarPor(coluna: ColunaDasViagens): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual?.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: ColunaDasViagens): string {
    const atual = this.ordem();
    return atual?.coluna !== coluna ? '↕' : atual.direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDasViagens): 'ascending' | 'descending' | 'none' {
    const atual = this.ordem();
    return atual?.coluna !== coluna ? 'none' : atual.direcao === 'asc' ? 'ascending' : 'descending';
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

  /** Sem período: "tudo" em Já aconteceram, que tem um período inicial; nada nas outras abas. */
  private semPeriodo(): string | null {
    return this.aba() === 'aconteceram' ? SEM_PERIODO : null;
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
