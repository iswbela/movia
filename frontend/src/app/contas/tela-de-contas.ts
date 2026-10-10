import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { DefinicaoDeFiltro, Selecao, contarOpcao, filtrar } from '../compartilhado/lista/lista';
import { dataBr, reais } from '../contratos/contrato';
import { SessaoService } from '../nucleo/sessao';
import {
  Aba,
  Conta,
  ContasService,
  PainelDeContas,
  SITUACOES,
  Situacao,
  podeVerContas,
  saldoDiaADia,
  somar,
  textoDaSituacao,
} from './conta';
import { GraficoDoSaldo } from './grafico-do-saldo';

interface Filtros {
  aba: Aba;
  selecao: Selecao;
}

const CHAVES = ['situacao', 'categoria'];

function lerFiltros(p: ParamMap): Filtros {
  const aba: Aba = p.get('aba') === 'pagar' ? 'pagar' : 'receber';
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES) {
    const valor = p.get(chave);
    if (valor && (chave !== 'categoria' || aba === 'pagar')) {
      selecao[chave] = valor.split(',');
    }
  }
  return { aba, selecao };
}

interface Grupo {
  situacao: Situacao;
  titulo: string;
  contas: Conta[];
  total: number;
}

/**
 * Contas a pagar e a receber só para ver (demanda 027; PROMPT-DESIGN B2): o resumo dos próximos 30 dias e
 * as abas A receber e A pagar, cada uma em três grupos (em atraso, a vencer e quitadas nos últimos 30
 * dias, recolhido). Aba e filtros no endereço (`?aba=pagar&categoria=Frota`). Uma chamada só traz as duas
 * abas; trocar de aba não chama a API de novo.
 */
@Component({
  selector: 'mv-tela-de-contas',
  imports: [ChipDeFiltro, GraficoDoSaldo, SemPermissao],
  templateUrl: './tela-de-contas.html',
  styleUrls: ['../frota/lista-de-onibus.scss', '../viagens/viagens.scss', './contas.scss'],
})
export class TelaDeContas implements OnInit {
  private readonly servico = inject(ContasService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerContas(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly painel = signal<PainelDeContas | null>(null);

  private readonly filtros = toSignal(this.rota.queryParamMap.pipe(map(lerFiltros)), {
    initialValue: lerFiltros(this.rota.snapshot.queryParamMap),
  });
  protected readonly aba = computed(() => this.filtros().aba);
  protected readonly selecao = computed(() => this.filtros().selecao);

  protected readonly abas: { chave: Aba; rotulo: string }[] = [
    { chave: 'receber', rotulo: 'A receber' },
    { chave: 'pagar', rotulo: 'A pagar' },
  ];

  protected readonly reais = reais;
  protected readonly dataBr = dataBr;

  /** O gráfico do saldo previsto dia a dia (B2); nulo sem saldo informado. */
  protected readonly saldoDiario = computed(() => {
    const p = this.painel();
    return p ? saldoDiaADia(p) : null;
  });

  private readonly contasDaAba = computed(() => {
    const p = this.painel();
    return p ? (this.aba() === 'receber' ? p.receber : p.pagar) : [];
  });

  private readonly definicoes = computed((): DefinicaoDeFiltro<Conta>[] => {
    const situacao: DefinicaoDeFiltro<Conta> = {
      chave: 'situacao',
      rotulo: 'Situação',
      opcoes: SITUACOES,
      valoresDo: (c) => [c.situacao],
    };
    if (this.aba() === 'receber') {
      return [situacao];
    }
    const categorias = [...new Set(this.contasDaAba().map((c) => c.categoria ?? ''))]
      .filter((c) => !!c)
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return [
      situacao,
      {
        chave: 'categoria',
        rotulo: 'Categoria',
        opcoes: categorias.map((c) => ({ valor: c, rotulo: c })),
        valoresDo: (c) => (c.categoria ? [c.categoria] : []),
      },
    ];
  });

  protected readonly filtradas = computed(() =>
    filtrar(this.contasDaAba(), this.definicoes(), this.selecao()),
  );

  protected readonly grupos = computed((): Grupo[] => {
    const receber = this.aba() === 'receber';
    const titulos: Record<Situacao, string> = {
      em_atraso: 'Em atraso',
      a_vencer: 'A vencer em até 30 dias',
      quitada: receber ? 'Recebidas nos últimos 30 dias' : 'Pagas nos últimos 30 dias',
    };
    return (['em_atraso', 'a_vencer', 'quitada'] as Situacao[])
      .map((situacao) => {
        const contas = this.filtradas().filter((c) => c.situacao === situacao);
        return { situacao, titulo: titulos[situacao], contas, total: somar(contas) };
      })
      .filter((g) => g.contas.length > 0);
  });

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.selecao()[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.contasDaAba(),
          this.definicoes(),
          this.selecao(),
          d.chave,
          o.valor,
        ),
      })),
    })),
  );

  /** "Categoria: Frota ×". */
  protected readonly filtrosAtivos = computed(() => {
    const s = this.selecao();
    return this.definicoes()
      .filter((d) => (s[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => s[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      }));
  });

  /** "3 contas · R$ 23.790,00". */
  protected readonly contador = computed(() => {
    const l = this.filtradas();
    return `${l.length} ${l.length === 1 ? 'conta' : 'contas'} · ${reais(somar(l))}`;
  });

  /** O grupo das quitadas vem recolhido, salvo com o filtro "Quitada". */
  protected readonly quitadaNoFiltro = computed(() =>
    (this.selecao()['situacao'] ?? []).includes('quitada'),
  );

  protected readonly vazioDaAba = computed(() =>
    this.aba() === 'receber'
      ? 'Nenhuma conta a receber nos próximos 30 dias.'
      : 'Nenhuma conta a pagar nos próximos 30 dias.',
  );

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.consultar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected situacao(c: Conta): string {
    return textoDaSituacao(c, this.painel()!.hoje, this.aba());
  }

  protected abrirAba(aba: Aba): void {
    this.mudarEndereco({ aba, categoria: null });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({ situacao: null, categoria: null });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/financeiro/contas'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
