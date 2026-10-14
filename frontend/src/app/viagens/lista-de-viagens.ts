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
import { ChipDeFiltro } from '../compartilhado/lista/chip-de-filtro';
import { paginar } from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import {
  Atalho,
  PERSONALIZADO,
  atalhosDoFuturo,
  atalhosDoPassado,
  diaEmSaoPaulo,
  mesAnterior,
  somarDias,
} from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDasViagens } from './acoes-da-viagem';
import {
  CHIPS,
  COLUNAS,
  ChaveDoChip,
  ColunaDasViagens,
  Direcao,
  Indicador,
  achado,
  direcaoInicial,
  indicadores,
  linhaDaTabela,
  marcadasPorDia,
  minutosDoDia,
  opcoesDoChip,
  ordemInicial,
  ordenarViagens,
  pontualidadePorCliente,
  porMotivo,
  posicaoNoDia,
  rotuloDaPilula,
  textoDoPeriodo,
  tracosDoDia,
  valorNoChip,
  viagensPorDia,
} from './contas-da-lista';
import {
  Aba,
  ResumoDaViagem,
  ViagensService,
  milhar,
  podeCriarViagem,
  podeVerViagens,
  temProblema,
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
const TITULO_DA_ABA: Record<Aba, string> = {
  aconteceram: 'Viagens que já aconteceram',
  hoje: 'Viagens de hoje',
  marcadas: 'Viagens marcadas',
};
/** O período inicial de cada aba (RN-4). */
const PERIODO_INICIAL: Record<Aba, string | null> = {
  aconteceram: '7-dias',
  hoje: null,
  marcadas: 'proximos-7',
};
/** As horas do gráfico do dia (RN-14). */
const HORAS_DO_DIA = [4, 7, 10, 13, 16, 19, 22, 25].map((h) => ({
  rotulo: `${String(h % 24).padStart(2, '0')}h`,
  esquerda: posicaoNoDia(h * 60),
}));
const CHAVES = CHIPS.map((c) => c.chave);

/** O que o endereço guarda: aba, busca, os 8 chips, problema e período (RN-7). */
interface Filtros {
  aba: Aba;
  busca: string;
  selecao: Partial<Record<ChaveDoChip, string[]>>;
  /** "sim": "Só com problema"; "atraso": só o atraso acima da tolerância (link do Início). */
  problema: '' | 'sim' | 'atraso';
  periodo: string | null;
  de: string;
  ate: string;
}

function lerFiltros(p: ParamMap): Filtros {
  const aba = (ABAS.find((a) => a.chave === p.get('aba'))?.chave ?? 'aconteceram') as Aba;
  const selecao: Partial<Record<ChaveDoChip, string[]>> = {};
  for (const chave of CHAVES) {
    const valor = p.get(chave);
    if (valor) {
      let valores = valor.split(',');
      // RN-7: o endereço antigo "status=concluida" vale como "no horário" mais "atrasada".
      if (chave === 'status' && valores.includes('concluida')) {
        valores = [
          ...new Set(
            valores.flatMap((v) => (v === 'concluida' ? ['no_horario', 'atrasada'] : [v])),
          ),
        ];
      }
      selecao[chave] = valores;
    }
  }
  const problema = p.get('problema');
  const comPeriodo = aba !== 'hoje';
  const de = comPeriodo ? (p.get('de') ?? '') : '';
  const ate = comPeriodo ? (p.get('ate') ?? '') : '';
  // `de` e `ate` sem atalho valem como período personalizado.
  const periodo = comPeriodo
    ? (p.get('periodo') ?? (de || ate ? PERSONALIZADO : PERIODO_INICIAL[aba]))
    : null;
  return {
    aba,
    busca: p.get('q') ?? '',
    selecao,
    problema: problema === 'sim' || problema === 'atraso' ? problema : '',
    periodo,
    de,
    ate,
  };
}

/**
 * Viagens (demandas 018a e 032a), no design 1b: as abas Já aconteceram, Hoje e Marcadas, a faixa com a
 * busca, o período e o botão "Filtros" (8 chips e "Só com problema"), os filtros ativos, os indicadores
 * e o gráfico de cada aba, e a tabela com ordenação e paginação. Os filtros ficam no endereço (ADR-008);
 * o detalhe abre no painel lateral, na rota filha `/viagens/:id`.
 */
@Component({
  selector: 'mv-lista-de-viagens',
  imports: [ChipDeFiltro, Paginacao, SemPermissao, RouterOutlet],
  templateUrl: './lista-de-viagens.html',
  styleUrls: ['./lista-de-viagens.scss', './graficos-da-lista.scss', './tabela-da-lista.scss'],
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
  protected readonly horasDoDia = HORAS_DO_DIA;
  protected readonly permitido = computed(() =>
    podeVerViagens(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly viagens = signal<ResumoDaViagem[]>([]);
  private abaCarregada: Aba | null = null;
  /** Os filtros começam fechados (RN-5). */
  protected readonly filtrosAbertos = signal(false);
  protected readonly indiceDaPagina = signal(0);
  protected readonly ordem = signal<{ coluna: ColunaDasViagens; direcao: Direcao }>(
    ordemInicial('aconteceram'),
  );

  protected readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly aba = computed(() => this.filtros().aba);
  protected readonly vazioDaAba = computed(() => VAZIO_DA_ABA[this.aba()]);
  protected readonly tituloDaAba = computed(() => TITULO_DA_ABA[this.aba()]);
  protected readonly hoje = computed(() => diaEmSaoPaulo(this.relogio.agora()));
  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo);

  /** "Hoje", "Ontem", "Últimos 7 dias", "Setembro/2026" e "Personalizado"; em Marcadas, os do futuro. */
  protected readonly atalhos = computed<Atalho[]>(() =>
    this.aba() === 'marcadas' ? atalhosDoFuturo(this.hoje()) : atalhosDoPassado(this.hoje(), true),
  );
  protected readonly periodoMarcado = computed(() => {
    const chave = this.filtros().periodo;
    return this.atalhos().some((a) => a.chave === chave) ? chave : PERIODO_INICIAL[this.aba()];
  });
  protected readonly personalizado = computed(
    () => this.aba() !== 'hoje' && this.periodoMarcado() === PERSONALIZADO,
  );

  /** O intervalo em vigor, sempre com as duas pontas (para o total e os gráficos). */
  protected readonly intervalo = computed(() => {
    const hoje = this.hoje();
    const f = this.filtros();
    if (this.aba() === 'hoje') {
      return { de: hoje, ate: hoje };
    }
    const atalho = this.atalhos().find((a) => a.chave === this.periodoMarcado())!;
    if (atalho.chave !== PERSONALIZADO) {
      return { de: atalho.de, ate: atalho.ate };
    }
    return this.aba() === 'aconteceram'
      ? { de: f.de || mesAnterior(hoje).de, ate: f.ate || hoje }
      : { de: f.de || somarDias(hoje, 1), ate: f.ate || somarDias(hoje, 30) };
  });

  /** As viagens da aba no período (RN-3 e RN-4), ainda com as excluídas. */
  private readonly noPeriodo = computed(() => {
    const { de, ate } = this.intervalo();
    return this.viagens().filter((v) => v.data >= de && v.data <= ate);
  });

  private readonly nomesDasLinhas = computed(
    () => new Map(this.viagens().map((v) => [v.linha, v.linhaNome ?? ''])),
  );

  protected readonly filtradas = computed(() => {
    const f = this.filtros();
    const termo = normalizar(f.busca);
    return this.noPeriodo().filter((v) => passa(v, f, termo));
  });

  protected readonly chips = computed(() => {
    const selecao = this.filtros().selecao;
    return CHIPS.map((c) => ({
      ...c,
      selecionados: selecao[c.chave] ?? [],
      opcoes: opcoesDoChip(
        this.noPeriodo(),
        c.chave,
        selecao[c.chave] ?? [],
        this.nomesDasLinhas(),
      ),
    }));
  });

  /** Uma pílula por valor de chip, "Só com problema" e a busca; o período não vira pílula (RN-8). */
  protected readonly filtrosAtivos = computed(() => {
    const f = this.filtros();
    const ativos: { chave: string; valor?: string; texto: string }[] = [];
    for (const chave of CHAVES) {
      for (const valor of f.selecao[chave] ?? []) {
        ativos.push({ chave, valor, texto: rotuloDaPilula(chave, valor) });
      }
    }
    if (f.problema === 'sim') {
      ativos.push({ chave: 'problema', texto: 'Só com problema' });
    } else if (f.problema === 'atraso') {
      ativos.push({ chave: 'problema', texto: 'Atraso acima da tolerância' });
    }
    if (f.busca.trim()) {
      ativos.push({ chave: 'q', texto: `Busca: “${f.busca.trim()}”` });
    }
    return ativos;
  });

  protected readonly indicadores = computed(() =>
    indicadores(this.aba(), this.filtradas(), {
      ...this.intervalo(),
      agora: this.horaAgora(),
    }),
  );
  protected readonly achado = computed(() =>
    this.aba() === 'aconteceram' && !(this.filtros().selecao.linha ?? []).length
      ? achado(this.filtradas())
      : null,
  );
  protected readonly porDia = computed(() =>
    viagensPorDia(this.filtradas(), this.intervalo().de, this.intervalo().ate),
  );
  protected readonly espacoDasColunas = computed(() => (this.porDia().length > 20 ? 3 : 10));
  protected readonly pontualidade = computed(() => pontualidadePorCliente(this.filtradas()));
  protected readonly motivos = computed(() => porMotivo(this.filtradas()));
  protected readonly tracos = computed(() => tracosDoDia(this.filtradas()));
  /** A marca "agora", que some fora das 04h à 01h (018a, RN-8). */
  protected readonly agora = computed(() => {
    const hora = this.horaAgora();
    const m = minutosDoDia(hora);
    return m >= 240 && m <= 1500 ? { hora, esquerda: posicaoNoDia(m) } : null;
  });
  /** Marcadas por dia: as da aba, com os filtros, sem o período (os dias fora dele esmaecem). */
  protected readonly marcadasPorDia = computed(() => {
    const f = this.filtros();
    const termo = normalizar(f.busca);
    return marcadasPorDia(
      this.viagens().filter((v) => passa(v, f, termo)),
      this.hoje(),
      this.intervalo().de,
      this.intervalo().ate,
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtradas().length;
    const { de, ate } = this.intervalo();
    return `${milhar(n)} ${n === 1 ? 'viagem' : 'viagens'} · ${textoDoPeriodo(de, ate)}`;
  });

  private readonly ordenadas = computed(() =>
    ordenarViagens(this.filtradas(), this.ordem().coluna, this.ordem().direcao),
  );
  /** RN-21: a viagem destacada leva a página para a dela. */
  protected readonly destaque = this.acoes.destaque;
  protected readonly pagina = computed(() => {
    const lista = this.ordenadas();
    const destaque = this.destaque();
    const i = destaque ? lista.findIndex((v) => v.id === destaque) : -1;
    const indice = i >= 0 ? Math.floor(i / POR_PAGINA) : this.indiceDaPagina();
    const p = paginar(lista, indice, POR_PAGINA);
    return { ...p, linhas: p.itens.map(linhaDaTabela) };
  });

  /** "Nova viagem" no cabeçalho (018d, RN-1 e RN-15). */
  protected readonly podeCriar = computed(() => podeCriarViagem(this.perfil()));

  constructor() {
    // 018b: depois de uma ação (no painel ou no "Desfazer"), a lista recarrega sem o esqueleto.
    effect(() => {
      const n = this.acoes.mudou();
      if (n !== this.ultimaMudanca) {
        this.ultimaMudanca = n;
        untracked(() => this.carregar(this.aba(), true));
      }
    });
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
          this.ordem.set(ordemInicial(aba));
          this.carregar(aba);
        }
      });
  }

  /** {@code silencioso}: recarrega sem trocar a tela pelo esqueleto (depois de uma ação, 018b). */
  protected carregar(aba: Aba = this.aba(), silencioso = false): void {
    this.abaCarregada = aba;
    if (!silencioso) {
      this.estado.set('carregando');
    }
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

  /**
   * Troca de aba: o período e a ordem voltam aos iniciais da aba e o Status é limpo; a busca e os
   * outros filtros continuam (RN-4). O painel fecha, porque a viagem aberta é de outra aba.
   */
  protected abrirAba(aba: Aba): void {
    this.indiceDaPagina.set(0);
    this.destaque.set(null);
    void this.router.navigate(['/viagens'], {
      queryParams: { aba, periodo: null, de: null, ate: null, status: null },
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

  /** Um atalho; "Personalizado" começa com o intervalo que estava valendo, como no design. */
  protected escolherPeriodo(chave: string): void {
    if (chave === PERSONALIZADO) {
      const { de, ate } = this.intervalo();
      this.mudarEndereco({ periodo: PERSONALIZADO, de, ate });
    } else {
      this.mudarEndereco({ periodo: chave, de: null, ate: null });
    }
  }

  protected mudarData(chave: 'de' | 'ate', evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.mudarEndereco({ periodo: PERSONALIZADO, ...this.intervalo(), [chave]: valor || null });
  }

  /** Clicar numa coluna do gráfico mostra aquele dia (RN-13 e RN-15). */
  protected verDia(data: string): void {
    this.mudarEndereco({ periodo: PERSONALIZADO, de: data, ate: data });
  }

  protected remover(ativo: { chave: string; valor?: string }): void {
    if (ativo.valor !== undefined) {
      const restantes = (this.filtros().selecao[ativo.chave as ChaveDoChip] ?? []).filter(
        (v) => v !== ativo.valor,
      );
      this.marcar(ativo.chave, restantes);
    } else {
      this.mudarEndereco({ [ativo.chave]: null });
    }
  }

  /** Tira chips, busca e "Só com problema"; o período fica (RN-8). */
  protected limparTudo(): void {
    this.mudarEndereco({
      q: null,
      problema: null,
      ...Object.fromEntries(CHAVES.map((c) => [c, null])),
    });
  }

  /** O cartão que filtra marca o filtro; clicar de novo tira (RN-10). */
  protected marcado(i: Indicador): boolean {
    const marcados = i.filtro ? (this.filtros().selecao[i.filtro.chave] ?? []) : [];
    return marcados.length === 1 && marcados[0] === i.filtro!.valor;
  }

  protected filtrarPeloIndicador(i: Indicador): void {
    if (i.filtro) {
      this.marcar(i.filtro.chave, this.marcado(i) ? [] : [i.filtro.valor]);
    }
  }

  /** "Ver essas viagens →": Linha e Status: atrasada (RN-11). */
  protected verAchado(linha: string): void {
    this.mudarEndereco({ linha, status: 'atrasada' });
  }

  protected filtrarCliente(cliente: string): void {
    this.marcar('cliente', [cliente]);
  }

  /** Clicar na coluna ativa inverte; em outra, começa pela direção dela (RN-18). */
  protected ordenarPor(coluna: ColunaDasViagens): void {
    const atual = this.ordem();
    this.ordem.set(
      atual.coluna === coluna
        ? { coluna, direcao: atual.direcao === 'asc' ? 'desc' : 'asc' }
        : { coluna, direcao: direcaoInicial(coluna) },
    );
    this.irParaPagina(0);
  }

  protected setaDa(coluna: ColunaDasViagens): string {
    const atual = this.ordem();
    return atual.coluna !== coluna ? '↕' : atual.direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDasViagens): 'ascending' | 'descending' | 'none' {
    const atual = this.ordem();
    return atual.coluna !== coluna ? 'none' : atual.direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.destaque.set(null);
    this.indiceDaPagina.set(indice);
  }

  protected abrir(v: ResumoDaViagem): void {
    void this.router.navigate(['/viagens', v.id], { queryParamsHandling: 'preserve' });
  }

  protected nova(): void {
    void this.acoes.nova();
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private horaAgora(): string {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(this.relogio.agora());
  }

  /** Muda os filtros sem sair da rota atual: com o painel aberto, ele continua aberto. */
  private mudarEndereco(parametros: Record<string, string | null>): void {
    this.irParaPagina(0);
    void this.router.navigate([], {
      relativeTo: this.rota.firstChild ?? this.rota,
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/** Busca (nº, linha, motorista ou ônibus, como na 018a), problema e chips; a excluída só com o Status (RN-9). */
function passa(v: ResumoDaViagem, f: Filtros, termo: string): boolean {
  const verExcluidas = (f.selecao.status ?? []).includes('excluida');
  if (v.excluida && !verExcluidas) {
    return false;
  }
  if (f.problema === 'sim' && !temProblema(v)) {
    return false;
  }
  if (f.problema === 'atraso' && !v.acimaDaTolerancia) {
    return false;
  }
  for (const chave of CHAVES) {
    const marcados = f.selecao[chave] ?? [];
    if (marcados.length && !marcados.includes(valorNoChip(v, chave))) {
      return false;
    }
  }
  return (
    !termo ||
    [v.numero, v.linha, v.motorista, v.veiculo].some(
      (c) => c != null && normalizar(c).includes(termo),
    )
  );
}
