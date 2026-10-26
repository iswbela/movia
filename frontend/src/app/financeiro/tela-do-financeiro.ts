import {
  Component,
  HostListener,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import { Caixa, comOItemDoCaixa, itemDoCaixa } from './caixa';
import { CartaoDoCaixa } from './cartao-do-caixa';
import { DadosDaCobranca, avisoDaCobranca, dadosDaCobranca } from './cobranca';
import {
  Barra,
  CampoDaOrdem,
  DestinoDoItem,
  FinanceiroService,
  Filtros,
  ItemDeAtencao,
  PERIODOS,
  PainelDoFinanceiro,
  Periodo,
  SEM_FILTROS,
  Situacao,
  TipoDaConta,
  UltimaCobranca,
  atende,
  avisoDoPeriodoVazio,
  dataMaisAntiga,
  diaMes,
  filtrosAtivos,
  intervalo,
  intervaloPersonalizadoInicial,
  itensDeAtencao,
  lerEstado,
  mesEAno,
  movimentacoes,
  noPeriodo,
  parametrosDosFiltros,
  podeVerOFinanceiro,
  posicao,
  rotuloDoIntervalo,
  rotuloDoPeriodo,
  selecoes,
  textoDeHoje,
  visao,
} from './financeiro';
import { GavetaDaConta } from './gaveta-da-conta';
import { GavetaDoContrato } from './gaveta-do-contrato';
import { ModalDeCobranca } from './modal-de-cobranca';
import {
  Rentabilidade,
  TextosDasPremissas,
  itensDoPrejuizo,
  premissasDaTela,
  textosDe,
} from './rentabilidade';
import { SecaoDeRentabilidade } from './secao-de-rentabilidade';

/**
 * O Financeiro numa tela só, "Como está o dinheiro" (demanda 030a; design `Financeiro.dc.html`): período,
 * filtros, Visão do período, O que precisa de atenção, posição das contas de hoje e Movimentações. Uma
 * chamada traz as contas; período, filtros, aba, busca e ordem ficam no endereço (RN-2) e são contados aqui.
 * O Caixa projetado (030b) vem numa chamada à parte: se ela falhar, o resto da tela continua; `?ver=caixa`
 * (os links de saldo do Início) rola até ele. A rentabilidade (030c) também vem à parte, com as premissas
 * digitadas guardadas só aqui (nada é gravado, RN-7), o item de atenção do prejuízo e a gaveta do contrato;
 * `?ver=rentabilidade` (o endereço antigo da 028) rola até ela. A rolagem espera a seção de destino (e o que
 * fica acima dela) chegar e ser desenhada; antes disso a seção não existe ou ainda muda de lugar. A gaveta da
 * conta (030d) abre pela linha das Movimentações, pelas notas da gaveta do contrato e por "Ver a nota"; as
 * gavetas formam uma pilha ("‹ Voltar"). O modal da cobrança registra a cobrança e abre o WhatsApp; a conta
 * cobrada é atualizada aqui, sem recarregar.
 */
/** Uma gaveta da pilha: a da conta (030d) ou a do contrato (030c). */
interface Gaveta {
  tipo: 'conta' | 'contrato';
  id: string;
}

@Component({
  selector: 'mv-tela-do-financeiro',
  imports: [
    SemPermissao,
    CartaoDoCaixa,
    SecaoDeRentabilidade,
    GavetaDoContrato,
    GavetaDaConta,
    ModalDeCobranca,
  ],
  templateUrl: './tela-do-financeiro.html',
  styleUrls: ['./tela-do-financeiro.scss', './lista-do-financeiro.scss'],
})
export class TelaDoFinanceiro implements OnInit, OnDestroy {
  private readonly servico = inject(FinanceiroService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly injetor = inject(Injector);
  /** A seção de `?ver=`, até as chamadas de que ela depende terminarem. */
  private rolagemPendente: 'fin-caixa' | 'fin-rent' | null = null;

  protected readonly permitido = computed(() =>
    podeVerOFinanceiro(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly painel = signal<PainelDoFinanceiro | null>(null);
  protected readonly filtrosAbertos = signal(false);
  protected readonly caixa = signal<Caixa | null>(null);
  protected readonly estadoDoCaixa = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly diaDoCaixa = signal<string | null>(null);
  protected readonly rentabilidade = signal<Rentabilidade | null>(null);
  protected readonly estadoDaRentabilidade = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  /** As premissas digitadas (RN-6), só na tela (RN-7). */
  protected readonly textosDasPremissas = signal<TextosDasPremissas | null>(null);
  /** As gavetas abertas, a de cima por último (030c, RN-9; 030d, RN-1: "‹ Voltar" volta à anterior). */
  protected readonly gavetas = signal<Gaveta[]>([]);
  protected readonly gavetaAberta = computed(() => this.gavetas().at(-1) ?? null);
  /** A conta do modal da cobrança (030d, RN-6). */
  protected readonly contaACobrar = signal<string | null>(null);
  /** O aviso que some sozinho (030d, RN-7). */
  protected readonly aviso = signal<string | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  /** Os contratos que a gaveta do contrato sabe abrir: os da rentabilidade carregada. */
  protected readonly contratosAbriveis = computed(
    () => new Set((this.rentabilidade()?.contratos ?? []).map((c) => c.contratoId)),
  );

  /** Os dados do modal da cobrança: a conta, o cliente, a sessão e o relógio da tela. */
  protected readonly dadosDaCobranca = computed((): DadosDaCobranca | null => {
    const id = this.contaACobrar();
    const p = this.painel();
    const conta = p?.contas.find((c) => c.id === id);
    if (!p || !conta) return null;
    const sessao = this.sessaoService.sessao();
    return dadosDaCobranca(
      conta,
      p.clientes.find((c) => c.id === conta.clienteId),
      p.hoje,
      p.hora,
      sessao?.usuario.nome ?? '',
      sessao?.empresa?.nome ?? '',
    );
  });

  /** As premissas da conta: as digitadas, com o valor de referência no campo inválido. */
  protected readonly premissas = computed(() => {
    const ref = this.rentabilidade()?.premissas ?? null;
    const textos = this.textosDasPremissas();
    return ref && textos ? premissasDaTela(textos, ref) : ref;
  });

  protected readonly tela = toSignal(this.rota.queryParamMap.pipe(map(lerEstado)), {
    initialValue: lerEstado(this.rota.snapshot.queryParamMap),
  });

  protected readonly periodos = PERIODOS;

  protected readonly hoje = computed(() => {
    const p = this.painel();
    return p ? textoDeHoje(p) : '';
  });

  protected readonly intervalo = computed((): [string, string] => {
    const t = this.tela();
    return intervalo(t.periodo, this.painel()?.hoje ?? '2000-01-01', t.de, t.ate);
  });
  protected readonly rotuloDoIntervalo = computed(() => rotuloDoIntervalo(this.intervalo()));
  protected readonly personalizado = computed(() => {
    const [de, ate] = this.intervalo();
    return { de, ate };
  });

  private readonly doPeriodo = computed(() =>
    noPeriodo(this.painel()?.contas ?? [], this.intervalo()),
  );
  private readonly selecionadas = computed(() => {
    const hoje = this.painel()?.hoje ?? '';
    const f = this.tela().filtros;
    return this.doPeriodo().filter((c) => atende(c, f, hoje));
  });

  protected readonly temDados = computed(() => this.doPeriodo().length > 0);
  protected readonly antesDosDados = computed(() => {
    const p = this.painel();
    if (!p || !this.temDados()) return false;
    const desde = dataMaisAntiga(p.contas);
    return !!desde && this.intervalo()[0] < `${desde.slice(0, 7)}-01`;
  });
  protected readonly avisoDoPeriodo = computed(() => {
    const p = this.painel();
    return p ? avisoDoPeriodoVazio(p, this.tela().periodo, this.intervalo()) : null;
  });
  protected readonly visao = computed(() => {
    const p = this.painel();
    return p ? visao(p, this.selecionadas(), this.tela().filtros) : null;
  });

  protected readonly selecoes = computed(() => {
    const p = this.painel();
    return p ? selecoes(p) : [];
  });
  protected readonly chips = computed(() => {
    const p = this.painel();
    return p ? filtrosAtivos(p, this.tela().filtros) : [];
  });

  protected readonly atencao = computed(() => {
    const p = this.painel();
    if (!p) return [];
    // 030c, RN-8: o prejuízo estimado entra no fim, depois das medições.
    return [
      ...comOItemDoCaixa(itensDeAtencao(p), itemDoCaixa(this.caixa())),
      ...itensDoPrejuizo(this.rentabilidade(), this.premissas()),
    ];
  });
  protected readonly posicao = computed(() => {
    const p = this.painel();
    return p ? posicao(p) : [];
  });

  protected readonly abas = computed(() => {
    const s = this.selecionadas();
    return [
      { chave: 'todas' as const, rotulo: 'Todas', n: s.length },
      {
        chave: 'receber' as const,
        rotulo: 'A receber',
        n: s.filter((c) => c.tipo === 'receber').length,
      },
      { chave: 'pagar' as const, rotulo: 'A pagar', n: s.filter((c) => c.tipo === 'pagar').length },
    ];
  });
  protected readonly linhas = computed(() => {
    const p = this.painel();
    return p ? movimentacoes(p, this.selecionadas(), this.tela()) : [];
  });
  protected readonly contagem = computed(() => {
    const n = this.linhas().length;
    return `${n} ${n === 1 ? 'movimentação' : 'movimentações'}`;
  });
  protected readonly rodape = computed(
    () =>
      `Período: ${rotuloDoPeriodo(this.tela().periodo)} (${this.rotuloDoIntervalo()}) · ordenado por ${
        this.tela().ordem.campo === 'valor' ? 'valor' : 'data'
      } · clique numa linha para ver de onde vem`,
  );
  protected readonly rotuloLongo = computed(
    () => `${rotuloDoPeriodo(this.tela().periodo)} · ${this.rotuloDoIntervalo()}`,
  );
  /** "setembro/2026": o mês da data mais antiga das contas (RN-6). */
  protected readonly dadosDesde = computed(() => {
    const desde = dataMaisAntiga(this.painel()?.contas ?? []);
    return desde ? mesEAno(desde) : '';
  });
  protected readonly diaDeHoje = computed(() => diaMes(this.painel()?.hoje ?? '2000-01-01'));

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  ngOnInit(): void {
    if (this.permitido()) {
      const ver = this.rota.snapshot.queryParamMap.get('ver');
      this.rolagemPendente = ver === 'caixa' ? 'fin-caixa' : ver === 'rentabilidade' ? 'fin-rent' : null;
      this.carregar();
      this.carregarCaixa();
      this.carregarRentabilidade();
    }
  }

  protected carregarRentabilidade(): void {
    this.estadoDaRentabilidade.set('carregando');
    this.servico.rentabilidade().subscribe({
      next: (r) => {
        this.rentabilidade.set(r);
        this.textosDasPremissas.set(r.premissas ? textosDe(r.premissas) : null);
        this.estadoDaRentabilidade.set('pronto');
        this.rolarSePronto();
      },
      error: () => {
        this.estadoDaRentabilidade.set('erro');
        this.rolarSePronto();
      },
    });
  }

  protected carregarCaixa(): void {
    this.estadoDoCaixa.set('carregando');
    this.servico.caixa().subscribe({
      next: (c) => {
        this.caixa.set(c);
        this.estadoDoCaixa.set('pronto');
        this.rolarSePronto();
      },
      error: () => {
        this.estadoDoCaixa.set('erro');
        this.rolarSePronto();
      },
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.consultar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.estado.set('pronto');
        this.rolarSePronto();
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected escolherPeriodo(periodo: Periodo): void {
    if (periodo === 'personalizado') {
      const [de, ate] = intervaloPersonalizadoInicial(this.painel()!.hoje);
      this.mudar({ periodo, de, ate });
    } else {
      this.mudar({ periodo: periodo === 'mes' ? null : periodo, de: null, ate: null });
    }
  }

  /** RN-7: "de" depois de "até" troca as duas. */
  protected mudarData(campo: 'de' | 'ate', valor: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return;
    const atual = this.personalizado();
    let de = campo === 'de' ? valor : atual.de;
    let ate = campo === 'ate' ? valor : atual.ate;
    if (de > ate) [de, ate] = [ate, de];
    this.mudar({ de, ate });
  }

  protected mudarFiltro(chave: keyof Filtros, valor: string): void {
    this.mudar(parametrosDosFiltros({ ...this.tela().filtros, [chave]: valor } as Filtros));
  }

  /** Clicar numa linha dos gráficos liga o filtro; de novo, desliga (RN-9). */
  protected alternar(chave: 'cliente' | 'categoria', barra: Barra): void {
    this.mudarFiltro(chave, this.tela().filtros[chave] === barra.chave ? '' : barra.chave);
  }

  protected limparFiltros(): void {
    this.mudar(parametrosDosFiltros(SEM_FILTROS));
  }

  protected mudarAba(aba: 'todas' | TipoDaConta): void {
    this.mudar({ aba: aba === 'todas' ? null : aba });
  }

  protected buscar(valor: string): void {
    this.mudar({ busca: valor || null });
  }

  /** O primeiro clique ordena crescente; o segundo inverte. */
  protected ordenar(campo: CampoDaOrdem): void {
    const o = this.tela().ordem;
    const direcao = o.campo === campo ? -o.direcao : 1;
    const valor = `${direcao < 0 ? '-' : ''}${campo}`;
    this.mudar({ ordem: valor === 'data' ? null : valor });
  }

  protected limparTudo(): void {
    this.mudar({ ...parametrosDosFiltros(SEM_FILTROS), busca: null, aba: null });
  }

  protected abrirItem(item: ItemDeAtencao): void {
    this.irPara(item.destino);
  }

  /** RN-12: aba do quadro, Este ano, o status do número, sem busca, e rola até a lista. */
  protected abrirPosicao(tipo: TipoDaConta, status: Situacao): void {
    this.irPara({ tipo: 'lista', aba: tipo, periodo: 'ano', status });
  }

  protected aplicarAviso(periodo: Periodo): void {
    this.escolherPeriodo(periodo);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  protected ordemAtiva(campo: CampoDaOrdem): boolean {
    return this.tela().ordem.campo === campo;
  }

  protected seta(campo: CampoDaOrdem): string {
    const o = this.tela().ordem;
    return o.campo === campo && o.direcao < 0 ? '↓' : '↑';
  }

  /** Abre uma gaveta: por cima da aberta (com "‹ Voltar") ou sozinha. */
  protected abrirGaveta(gaveta: Gaveta, porCima = false): void {
    this.gavetas.set(porCima ? [...this.gavetas(), gaveta] : [gaveta]);
  }

  protected voltarGaveta(): void {
    this.gavetas.set(this.gavetas().slice(0, -1));
  }

  protected fecharGavetas(): void {
    this.gavetas.set([]);
  }

  /** RN-1: Esc fecha primeiro o modal, se houver; depois, as gavetas. */
  @HostListener('document:keydown.escape')
  protected aoApertarEsc(): void {
    if (this.contaACobrar()) {
      this.contaACobrar.set(null);
    } else if (this.gavetas().length) {
      this.fecharGavetas();
    }
  }

  /** RN-7 e RN-10: a conta passa a ter a cobrança, o modal fecha e o aviso aparece. */
  protected aoCobrar(cobranca: UltimaCobranca): void {
    const dados = this.dadosDaCobranca();
    const p = this.painel();
    if (p && dados) {
      this.painel.set({
        ...p,
        contas: p.contas.map((c) =>
          c.id === dados.contaId ? { ...c, ultimaCobranca: cobranca } : c,
        ),
      });
      this.mostrarAviso(avisoDaCobranca(dados));
    }
    this.contaACobrar.set(null);
  }

  private mostrarAviso(texto: string): void {
    clearTimeout(this.temporizador);
    this.aviso.set(texto);
    this.temporizador = setTimeout(() => this.aviso.set(null), 4200);
  }

  private irPara(destino: DestinoDoItem): void {
    if (destino.tipo === 'contrato') {
      this.abrirGaveta({ tipo: 'contrato', id: destino.contratoId });
      return;
    }
    if (destino.tipo === 'conta') {
      this.abrirGaveta({ tipo: 'conta', id: destino.contaId });
      return;
    }
    if (destino.tipo === 'cobrar') {
      this.contaACobrar.set(destino.contaId);
      return;
    }
    if (destino.tipo === 'caixa') {
      this.diaDoCaixa.set(destino.dia);
      this.rolarAte('fin-caixa');
      return;
    }
    if (destino.tipo === 'medicoes') {
      void this.router.navigate(['/financeiro/medicoes'], {
        queryParams: { competencia: destino.competencia },
      });
      return;
    }
    void this.router
      .navigate(['/financeiro'], {
        queryParams: {
          periodo: destino.periodo === 'mes' ? null : destino.periodo,
          aba: destino.aba === 'todas' ? null : destino.aba,
          status: destino.status || null,
          ordem: this.rota.snapshot.queryParamMap.get('ordem'),
        },
        replaceUrl: true,
      })
      .then(() => this.rolarAte('fin-contas'));
  }

  /**
   * `?ver=`: as seções só existem depois do painel, e a rentabilidade fica abaixo do Caixa projetado, cuja
   * altura muda quando ele chega. Rola uma vez, depois do desenho, quando o painel, o caixa e (para a
   * rentabilidade) a própria rentabilidade terminaram, com dados ou com erro.
   */
  private rolarSePronto(): void {
    const id = this.rolagemPendente;
    if (!id || this.estado() !== 'pronto' || this.estadoDoCaixa() === 'carregando') return;
    if (id === 'fin-rent' && this.estadoDaRentabilidade() === 'carregando') return;
    this.rolagemPendente = null;
    afterNextRender(() => this.rolarAte(id), { injector: this.injetor });
  }

  /** A barra do período é sticky: a altura dela vai para o `scroll-margin-top` das seções (cresce com chips). */
  private rolarAte(id: string): void {
    const secao = document.getElementById(id);
    const periodo = document.getElementById('fin-periodo');
    if (periodo) {
      periodo.parentElement?.style.setProperty('--mv-fin-altura-do-periodo', `${periodo.offsetHeight}px`);
    }
    if (secao && typeof secao.scrollIntoView === 'function') {
      secao.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  private mudar(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/financeiro'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
