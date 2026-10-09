import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
} from '../compartilhado/lista/lista';
import { SessaoService } from '../nucleo/sessao';
import {
  ABERTOS,
  COLUNAS,
  ItemDoPlano,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_TIPO_DA_OS,
  SituacaoDoPlano,
  plural,
  podeVerManutencao,
  quando,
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

/**
 * Manutenção só para ver (demanda 024): a aba Ordens de serviço, em kanban por status, e a aba Plano
 * preventivo, com filtros por situação e por ônibus, cada uma com endereço próprio (`?aba=os` e
 * `?aba=plano`). O detalhe da OS abre no painel lateral, na rota filha `/manutencao/os/:id`. Sem
 * arrastar e sem ações (024b).
 */
@Component({
  selector: 'mv-tela-de-manutencao',
  imports: [ChipDeFiltro, SemPermissao, RouterOutlet],
  templateUrl: './tela-de-manutencao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', '../viagens/viagens.scss', './manutencao.scss'],
})
export class TelaDeManutencao implements OnInit {
  private readonly servico = inject(ManutencaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerManutencao(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly ordens = signal<OrdemDeServico[]>([]);
  private readonly plano = signal<ItemDoPlano[]>([]);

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

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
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
