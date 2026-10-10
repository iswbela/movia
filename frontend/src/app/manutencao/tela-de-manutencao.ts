import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  comparar,
  contarOpcao,
  filtrar,
} from '../compartilhado/lista/lista';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDaOs } from './acoes-da-os';
import {
  ABERTOS,
  COLUNAS,
  ItemDoPlano,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_TIPO_DA_OS,
  SituacaoDoPlano,
  StatusDaOs,
  pedeDados,
  plural,
  podeGerarOs,
  podeMexerNaOs,
  podeVerManutencao,
  quando,
  recusaDaTransicao,
  textoDoFaltam,
  textoDoIntervalo,
  textoDoParado,
  textoDoProximo,
  textoDoUltimo,
} from './manutencao';

type Aba = 'os' | 'plano';

/** Indicadores do mês (A8): ainda não calculados, aparecem "Em breve", sem número. */
const INDICADORES = ['MKBF', 'MTTR', 'Disponibilidade', 'Retrabalho', 'Custo por km'];

const SITUACOES: { valor: SituacaoDoPlano; rotulo: string }[] = [
  { valor: 'vencida', rotulo: 'Vencida' },
  { valor: 'proxima', rotulo: 'Próxima' },
  { valor: 'em_dia', rotulo: 'Em dia' },
];
const CHAVES_DOS_CHIPS = ['situacao', 'onibus'] as const;

interface Filtros {
  aba: Aba;
  canceladas: boolean;
  selecao: Selecao;
}

function lerFiltros(p: ParamMap): Filtros {
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES_DOS_CHIPS) {
    const valor = p.get(chave);
    if (valor) {
      selecao[chave] = valor.split(',');
    }
  }
  return {
    aba: p.get('aba') === 'plano' ? 'plano' : 'os',
    canceladas: p.get('canceladas') === 'sim',
    selecao,
  };
}

/** A recusa no alto do kanban some sozinha depois de 10 segundos (024b RN-3). */
const DURACAO_DA_RECUSA_MS = 10_000;

/**
 * Manutenção (demandas 024, 024b e 024c): a aba Ordens de serviço, em kanban por status, e a aba
 * Plano preventivo, com filtros por situação e por ônibus, cada uma com endereço próprio (`?aba=os` e
 * `?aba=plano`). O detalhe da OS abre no painel lateral, na rota filha `/manutencao/os/:id`. Quem
 * mexe na OS (024b RN-15) arrasta o cartão para outra coluna: a transição é conferida na tela antes
 * de ir à API (RN-2), e a recusa aparece no alto do kanban (RN-3). Quem mexe também abre OS: "Nova
 * OS" no cabeçalho e "Gerar OS" nas linhas vencidas ou próximas do plano (024c RN-1).
 */
@Component({
  selector: 'mv-tela-de-manutencao',
  imports: [
    ChipDeFiltro,
    SemPermissao,
    RouterOutlet,
    RouterLink,
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
  ],
  templateUrl: './tela-de-manutencao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', '../viagens/viagens.scss', './manutencao.scss'],
})
export class TelaDeManutencao implements OnInit {
  private readonly servico = inject(ManutencaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly acoes = inject(AcoesDaOs);

  protected readonly permitido = computed(() =>
    podeVerManutencao(this.sessaoService.sessao()?.perfil?.codigo),
  );
  /** Arrasta o cartão quem pode mover a OS (024b RN-15). */
  protected readonly podeMexer = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  /** OS sendo gravadas: o cartão fica esmaecido e não arrasta (RN-2). */
  protected readonly salvando = signal<ReadonlySet<string>>(new Set());
  /** Mensagem de transição recusada ou de falha, no alto do kanban (RN-3, CA-18). */
  protected readonly recusa = signal<string | null>(null);
  private temporizadorDaRecusa: ReturnType<typeof setTimeout> | undefined;
  private readonly ordens = signal<OrdemDeServico[]>([]);
  private readonly plano = signal<ItemDoPlano[]>([]);
  /** Uma OS mudou ou foi aberta: o plano (OS aberta de cada item, próximo km) precisa vir de novo. */
  private readonly planoDesatualizado = signal(false);

  protected readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly aba = computed(() => this.filtros().aba);
  protected readonly indicadores = INDICADORES;
  protected readonly rotuloDoTipo = ROTULO_DO_TIPO_DA_OS;
  protected readonly rotuloDaSituacao = ROTULO_DA_SITUACAO;
  protected readonly quando = quando;
  protected readonly textoDoParado = textoDoParado;
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly textoDoIntervalo = textoDoIntervalo;
  protected readonly textoDoUltimo = textoDoUltimo;
  protected readonly textoDoProximo = textoDoProximo;
  protected readonly podeGerarOs = podeGerarOs;

  /** "5 OS abertas", calculado da lista. */
  protected readonly abertas = computed(() => {
    const n = this.ordens().filter((o) => ABERTOS.includes(o.status)).length;
    return `${n} ${n === 1 ? 'OS aberta' : 'OS abertas'}`;
  });

  protected readonly colunas = computed(() => {
    const lista = this.ordens();
    const colunas = COLUNAS.map((c) => ({
      ...c,
      ordens: lista.filter((o) => o.status === c.status),
    }));
    if (this.filtros().canceladas) {
      colunas.push({
        status: 'cancelada',
        rotulo: 'Cancelada',
        ordens: lista.filter((o) => o.status === 'cancelada'),
      });
    }
    return colunas;
  });

  protected readonly definicoes = computed<DefinicaoDeFiltro<ItemDoPlano>[]>(() => {
    const onibus = [...new Set(this.plano().map((p) => p.veiculo))].sort(comparar);
    return [
      {
        chave: 'situacao',
        rotulo: 'Situação',
        opcoes: SITUACOES,
        valoresDo: (p) => (p.situacao ? [p.situacao] : []),
      },
      {
        chave: 'onibus',
        rotulo: 'Ônibus',
        opcoes: onibus.map((o) => ({ valor: o, rotulo: o })),
        valoresDo: (p) => [p.veiculo],
      },
    ];
  });

  protected readonly planoFiltrado = computed(() =>
    filtrar(this.plano(), this.definicoes(), this.filtros().selecao),
  );

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.filtros().selecao[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.plano(),
          this.definicoes(),
          this.filtros().selecao,
          d.chave,
          o.valor,
        ),
      })),
    })),
  );

  protected readonly temFiltro = computed(() =>
    Object.values(this.filtros().selecao).some((v) => v.length > 0),
  );

  protected readonly rotuloDoPlano = computed(() => {
    const texto = plural(this.planoFiltrado().length, 'item', 'itens');
    return this.temFiltro() ? `${texto} de ${this.plano().length}` : texto;
  });

  constructor() {
    // A OS que mudou pelo painel (ou pelo arrastar) troca o cartão, sem pedir a lista de novo.
    // A OS aberta entra no quadro, em primeiro (abertura mais recente, 024 RN-4). A última OS de
    // uma visita anterior à tela não conta.
    let anterior = this.acoes.mudou();
    effect(() => {
      const mudou = this.acoes.mudou();
      if (mudou && mudou !== anterior) {
        anterior = mudou;
        untracked(() => {
          this.ordens.update((l) =>
            l.some((o) => o.id === mudou.id)
              ? l.map((o) => (o.id === mudou.id ? mudou : o))
              : [mudou, ...l],
          );
          this.planoDesatualizado.set(true);
        });
      }
    });
    // O plano vem de novo quando a aba dele está na tela (024c CA-2: "OS-0242 aberta" na linha).
    effect(() => {
      if (this.planoDesatualizado() && this.aba() === 'plano' && this.estado() === 'pronto') {
        untracked(() => this.recarregarPlano());
      }
    });
    // Outra pessoa mudou o status (RN-5): o quadro recarrega.
    let recargas = this.acoes.desatualizou();
    effect(() => {
      const agora = this.acoes.desatualizou();
      if (agora !== recargas) {
        recargas = agora;
        untracked(() => this.recarregarOrdens());
      }
    });
  }

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  /** Soltar o cartão noutra coluna (RN-2). */
  protected soltar(evento: CdkDragDrop<StatusDaOs, StatusDaOs, OrdemDeServico>): void {
    if (evento.previousContainer === evento.container) {
      return;
    }
    void this.levar(evento.item.data, evento.container.data);
  }

  /**
   * Leva a OS para outro status. Sem dados a pedir, o cartão muda de coluna na hora e volta se a
   * gravação falhar; com modal (concluir, cancelar, reabrir), só muda depois de confirmado.
   */
  async levar(os: OrdemDeServico, para: StatusDaOs): Promise<void> {
    if (this.salvando().has(os.id)) {
      return;
    }
    this.fecharRecusa();
    const naHora = !pedeDados(os.status, para) && recusaDaTransicao(os.status, para) === null;
    this.marcarGravando(os.id, true);
    if (naHora) {
      this.ordens.update((l) => l.map((o) => (o.id === os.id ? { ...o, status: para } : o)));
    }
    try {
      const desfecho = await this.acoes.levar(os, para);
      if (desfecho.tipo !== 'mudou' && naHora) {
        this.ordens.update((l) => l.map((o) => (o.id === os.id ? os : o)));
      }
      if (
        desfecho.tipo === 'recusada' ||
        desfecho.tipo === 'falha' ||
        desfecho.tipo === 'desatualizada'
      ) {
        this.mostrarRecusa(desfecho.mensagem);
      }
    } finally {
      this.marcarGravando(os.id, false);
    }
  }

  protected fecharRecusa(): void {
    clearTimeout(this.temporizadorDaRecusa);
    this.recusa.set(null);
  }

  private mostrarRecusa(mensagem: string): void {
    clearTimeout(this.temporizadorDaRecusa);
    this.recusa.set(mensagem);
    this.temporizadorDaRecusa = setTimeout(() => this.recusa.set(null), DURACAO_DA_RECUSA_MS);
  }

  private marcarGravando(id: string, gravando: boolean): void {
    this.salvando.update((atual) => {
      const novo = new Set(atual);
      if (gravando) {
        novo.add(id);
      } else {
        novo.delete(id);
      }
      return novo;
    });
  }

  /** "Nova OS" no cabeçalho (024c RN-1). */
  protected novaOs(): void {
    void this.acoes.abrirNova();
  }

  /** "Gerar OS" na linha do plano (024c RN-4). */
  protected gerarOs(item: ItemDoPlano): void {
    void this.acoes.abrirNova({ item });
  }

  private recarregarPlano(): void {
    this.planoDesatualizado.set(false);
    this.servico.plano().subscribe({
      next: (l) => this.plano.set(l),
      error: () => this.planoDesatualizado.set(true),
    });
  }

  /** Só a lista das OS, sem o esqueleto: o quadro continua na tela enquanto recarrega (RN-5). */
  private recarregarOrdens(): void {
    this.servico.kanban().subscribe({
      next: (l) => this.ordens.set(l),
      error: () => this.mostrarRecusa('Não foi possível atualizar o quadro. Recarregue a página.'),
    });
  }

  /** As duas listas de uma vez: a tela tem só 9 OS e 88 itens na massa. */
  protected carregar(): void {
    this.estado.set('carregando');
    let faltam = 2;
    const pronto = () => {
      faltam--;
      if (faltam === 0 && this.estado() !== 'erro') {
        this.estado.set('pronto');
      }
    };
    const erro = () => this.estado.set('erro');
    this.servico.kanban().subscribe({
      next: (l) => {
        this.ordens.set(l);
        pronto();
      },
      error: erro,
    });
    this.servico.plano().subscribe({
      next: (l) => {
        this.plano.set(l);
        pronto();
      },
      error: erro,
    });
  }

  protected abrirAba(aba: Aba): void {
    this.mudarEndereco({ aba });
  }

  protected alternarCanceladas(): void {
    this.mudarEndereco({ canceladas: this.filtros().canceladas ? null : 'sim' });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected limparFiltros(): void {
    this.mudarEndereco({ situacao: null, onibus: null });
  }

  protected abrir(os: OrdemDeServico): void {
    void this.router.navigate(['/manutencao/os', os.id], { queryParamsHandling: 'preserve' });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/manutencao'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
