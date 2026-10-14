import { A11yModule } from '@angular/cdk/a11y';
import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { Selo, podeVerMedicoes, seloDoStatus as seloDaMedicao } from '../medicoes/medicao';
import { SessaoService } from '../nucleo/sessao';
import { rotuloDoTipo, seloDoStatus, textoDoQuando } from '../ocorrencias/ocorrencia';
import {
  DinheiroDoMes,
  LinhaDoCliente,
  Relatorio,
  RelatoriosService,
  SEM_CLIENTE,
  corDaMargem,
  custoTotal,
  diaEMes,
  emMil,
  fatiasDaRosca,
  fimDeSemana,
  inteiro,
  larguraDaBarra,
  larguraDaMargem,
  linhaTurnoSentido,
  linhasDosMotivos,
  MARCAS_DO_EIXO,
  marcasDaEscala,
  mesComAno,
  mesesDoSeletor,
  milReais,
  nomeDoMes,
  percentual,
  periodo,
  plural,
  podeVerRelatorios,
  porcento,
  rotuloDoMes,
  tetoDaEscala,
  textoDaFalha,
  tituloDoDia,
  umaCasa,
} from './relatorio';

/** A margem de uma linha do resultado (RN-10). */
interface Margem {
  texto: string;
  cor: ReturnType<typeof corDaMargem>;
  largura: number;
}

/** Uma linha de "Resultado por contrato" (RN-10). */
interface LinhaDoResultado {
  clienteId: string;
  cliente: string;
  contratos: string;
  viagens: string;
  pontualidade: string;
  faturamento: string;
  custo: string;
  margem: Margem | null;
  medicoes: { id: string; selo: Selo }[];
}

/** Uma barra de "Viagens por dia" (RN-7). */
interface BarraDoDia {
  data: string;
  numero: number;
  altura: number;
  realizadas: number;
  naoRealizadas: number;
  extras: number;
  fimDeSemana: boolean;
  titulo: string;
  dica: { rotulo: string; valor: string }[];
  motivos: string[];
  descricao: string;
  /** Posição da dica, como no design: presa à esquerda nos primeiros dias e à direita nos últimos. */
  ancora: number;
}

/**
 * Relatórios (demanda 029, levada ao design na 039): o mês em indicadores, faturamento por cliente,
 * pontualidade, falhas por motivo, viagens por dia e o resultado por contrato. O mês e o cliente ficam no
 * endereço (`?mes=2026-09&cliente=<id>`); sem mês, a API devolve o anterior ao de hoje. O dinheiro vem de
 * Medições (026) e Rentabilidade (028), só para quem vê o Financeiro (RN-8).
 */
@Component({
  selector: 'mv-relatorios',
  imports: [SemPermissao, RouterLink, A11yModule],
  templateUrl: './relatorios.html',
  styleUrls: [
    './relatorios.scss',
    './graficos-do-relatorio.scss',
    './tabela-do-relatorio.scss',
    './estados-do-relatorio.scss',
  ],
  host: {
    '(document:keydown.escape)': 'fecharTudo()',
    '(document:click)': 'cliqueFora($event)',
  },
})
export class Relatorios implements OnInit {
  private readonly servico = inject(RelatoriosService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo);
  protected readonly permitido = computed(() => podeVerRelatorios(this.perfil()));
  /** RN-8: o tráfego vê a tela sem dinheiro. */
  protected readonly comDinheiro = computed(() => podeVerMedicoes(this.perfil()));

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly relatorio = signal<Relatorio | null>(null);
  protected readonly estadoDoDinheiro = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dinheiro = signal<DinheiroDoMes | null>(null);

  protected readonly menuDoMes = signal(false);
  protected readonly fatiaEmFoco = signal<number | null>(null);
  protected readonly diaEmFoco = signal<number | null>(null);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  private readonly mesPedido = computed(() => this.parametros().get('mes'));
  private readonly clientePedido = computed(() => this.parametros().get('cliente'));

  protected readonly SEM_CLIENTE = SEM_CLIENTE;
  protected readonly inteiro = inteiro;
  protected readonly percentual = percentual;
  protected readonly porcento = porcento;
  protected readonly larguraDaBarra = larguraDaBarra;
  protected readonly marcasDoEixo = MARCAS_DO_EIXO;
  protected readonly diaEMes = diaEMes;
  protected readonly textoDaFalha = textoDaFalha;
  protected readonly linhaTurnoSentido = linhaTurnoSentido;
  protected readonly plural = plural;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly textoDoQuando = textoDoQuando;
  protected readonly emMil = emMil;
  protected readonly milReais = milReais;
  protected readonly umaCasa = umaCasa;

  protected readonly mesAtual = computed(() => {
    const r = this.relatorio();
    return !!r && r.mes === r.mesAtual;
  });

  protected readonly meses = computed(() => {
    const r = this.relatorio();
    if (!r) {
      return [];
    }
    const meses = mesesDoSeletor(r.mesAtual);
    return (meses.includes(r.mes) ? meses : [r.mes, ...meses]).map((m) => ({
      valor: m,
      rotulo: rotuloDoMes(m, r.mesAtual),
    }));
  });

  protected readonly rotuloDoMes = computed(() => {
    const r = this.relatorio();
    return r ? rotuloDoMes(r.mes, r.mesAtual) : '';
  });

  /** "Setembro 2026", sem o "(até hoje)". */
  protected readonly mesComAno = computed(() => {
    const r = this.relatorio();
    return r ? mesComAno(r.mes) : '';
  });

  /** "setembro": o nome do mês nos textos. */
  protected readonly nomeCurto = computed(() => {
    const r = this.relatorio();
    return r ? nomeDoMes(r.mes, '') : '';
  });

  /** O nome do mês do painel do cliente (029): "setembro" ou "outubro (até hoje)". */
  protected readonly nomeDoMes = computed(() => {
    const r = this.relatorio();
    return r ? nomeDoMes(r.mes, r.mesAtual) : '';
  });

  /** RN-4: "Como foi a operação em setembro"; no mês atual, "Como está a operação em outubro". */
  protected readonly titulo = computed(() => {
    if (!this.relatorio()) {
      return 'Como foi a operação no mês';
    }
    return `Como ${this.mesAtual() ? 'está' : 'foi'} a operação em ${this.nomeCurto()}`;
  });

  /** RN-4: "1º a 30/09/2026 · 5 contratos · 16 veículos"; no mês atual, "1º a 06/10/2026 · até agora · …". */
  protected readonly linhaDoPeriodo = computed(() => {
    const r = this.relatorio();
    if (!r) {
      return '';
    }
    const ultimo = this.mesAtual() && r.dias.length > 0 ? r.dias[r.dias.length - 1].data : null;
    return [
      periodo(r.mes, ultimo),
      ...(this.mesAtual() ? ['até agora'] : []),
      plural(this.totalDeContratos(), 'contrato', 'contratos'),
      plural(r.veiculos, 'veículo', 'veículos'),
    ].join(' · ');
  });

  protected readonly semViagens = computed(() => (this.relatorio()?.resumo.previstas ?? 0) === 0);

  protected readonly totalDeContratos = computed(
    () => new Set((this.relatorio()?.clientes ?? []).flatMap((c) => c.contratos)).size,
  );

  // --- dinheiro (RN-2 e RN-3) ---

  private readonly medicoes = computed(() => this.dinheiro()?.medicoes ?? []);
  private readonly custos = computed(() => this.dinheiro()?.custos ?? []);

  /** Soma das medições da competência; nula sem medição. */
  protected readonly faturamento = computed(() => {
    const m = this.medicoes();
    return m.length ? m.reduce((t, x) => t + x.valor, 0) : null;
  });

  /** "R$ 298" de "média de R$ 298 por viagem" (RN-3). */
  protected readonly mediaPorViagem = computed(() => {
    const f = this.faturamento();
    const realizadas = this.relatorio()?.resumo.realizadas ?? 0;
    if (f == null || !realizadas) {
      return null;
    }
    return `R$ ${Math.round(f / realizadas).toLocaleString('pt-BR')}`;
  });

  /** Soma dos custos estimados da competência; nula sem custo. */
  protected readonly custo = computed(() => {
    const k = this.custos();
    return k.length ? k.reduce((t, c) => t + custoTotal(c), 0) : null;
  });

  /** Receita − custo e a margem %, dos contratos com medição e custo (028, RN-3); nulo sem os dois. */
  protected readonly resultado = computed(() => {
    const medicaoPorContrato = new Map(this.medicoes().map((m) => [m.contratoId, m.valor]));
    let receita = 0;
    let custo = 0;
    for (const c of this.custos()) {
      const valor = medicaoPorContrato.get(c.contratoId);
      if (valor != null) {
        receita += valor;
        custo += custoTotal(c);
      }
    }
    if (!receita) {
      return null;
    }
    const margem = ((receita - custo) / receita) * 100;
    return {
      valor: receita - custo,
      margem,
      texto: `${umaCasa(margem)}%`,
      cor: corDaMargem(margem),
      largura: larguraDaMargem(margem),
    };
  });

  /** O texto embaixo da margem quando falta dado (CA-6). */
  protected readonly faltaParaAMargem = computed(() =>
    this.custos().length === 0
      ? `Sem custos estimados de ${this.nomeCurto()}`
      : `Sem medição de ${this.nomeCurto()}`,
  );

  protected readonly fatias = computed(() => fatiasDaRosca(this.medicoes()));

  protected readonly centroDaRosca = computed(() => {
    const i = this.fatiaEmFoco();
    const fatia = i == null ? null : this.fatias()[i];
    if (fatia) {
      return { grande: `${umaCasa(fatia.participacao)}%`, pequeno: fatia.cliente };
    }
    return { grande: emMil(this.faturamento() ?? 0), pequeno: 'R$ mil no mês' };
  });

  // --- operação ---

  /** RN-12: o último da ordem da API, que vai da maior pontualidade para a menor. */
  protected readonly menorPontualidade = computed(() => {
    const comPontualidade = (this.relatorio()?.clientes ?? []).filter(
      (c) => c.totais.pontualidade != null,
    );
    const c = comPontualidade[comPontualidade.length - 1];
    if (!c) {
      return null;
    }
    const atrasos = plural(c.totais.atrasos, 'atraso', 'atrasos');
    const viagens = plural(c.totais.realizadas, 'viagem', 'viagens');
    return `Menor pontualidade: ${c.cliente}, ${atrasos} em ${viagens}.`;
  });

  protected readonly linhasDosMotivos = computed(() =>
    linhasDosMotivos(this.relatorio()?.motivos ?? []),
  );

  /** Quantidade da maior linha do quadro por motivo: as outras são proporcionais. */
  private readonly maiorMotivo = computed(() =>
    Math.max(1, ...this.linhasDosMotivos().map((m) => m.total)),
  );

  protected readonly totalDeFalhas = computed(() =>
    (this.relatorio()?.motivos ?? []).reduce((t, m) => t + m.total, 0),
  );

  protected readonly marcasDaEscala = computed(() => {
    const teto = tetoDaEscala(this.relatorio()?.dias ?? []);
    return marcasDaEscala(teto).map((valor) => ({ valor, posicao: (valor / teto) * 100 }));
  });

  protected readonly barras = computed<BarraDoDia[]>(() => {
    const dias = this.relatorio()?.dias ?? [];
    const teto = tetoDaEscala(dias);
    return dias.map((d, i) => {
      const dica = [
        { rotulo: 'Previstas', valor: inteiro(d.previstas) },
        { rotulo: 'Realizadas', valor: inteiro(d.realizadas) },
        ...(d.naoRealizadas ? [{ rotulo: 'Não realizadas', valor: inteiro(d.naoRealizadas) }] : []),
        ...(d.extras ? [{ rotulo: 'Extras', valor: inteiro(d.extras) }] : []),
      ];
      const titulo = tituloDoDia(d.data);
      return {
        data: d.data,
        numero: Number(d.data.split('-')[2]),
        altura: ((d.previstas + d.extras) / teto) * 100,
        realizadas: d.realizadas,
        naoRealizadas: d.naoRealizadas,
        extras: d.extras,
        fimDeSemana: fimDeSemana(d.data),
        titulo,
        dica,
        motivos: d.motivos,
        descricao: `${titulo}: ${dica.map((x) => `${x.rotulo} ${x.valor}`).join(', ')}`,
        ancora: i < 3 ? 0 : i > dias.length - 4 ? 100 : 50,
      };
    });
  });

  /** RN-10: das mais previstas para as menos previstas; no empate, pelo nome. */
  protected readonly linhasDoResultado = computed<LinhaDoResultado[]>(() => {
    const r = this.relatorio();
    if (!r) {
      return [];
    }
    return [...r.clientes]
      .sort(
        (a, b) =>
          b.totais.previstas - a.totais.previstas || a.cliente.localeCompare(b.cliente, 'pt-BR'),
      )
      .map((c) => {
        const medicoes = this.medicoes().filter((m) => c.contratos.includes(m.contrato));
        const custos = this.custos().filter((k) => !!k.numero && c.contratos.includes(k.numero));
        const faturamento = medicoes.length ? medicoes.reduce((t, m) => t + m.valor, 0) : null;
        const custo = custos.length ? custos.reduce((t, k) => t + custoTotal(k), 0) : null;
        const margem =
          faturamento && custo != null ? ((faturamento - custo) / faturamento) * 100 : null;
        return {
          clienteId: c.clienteId,
          cliente: c.cliente,
          contratos: c.contratos.join(', '),
          viagens: `${inteiro(c.totais.realizadas)} / ${inteiro(c.totais.previstas)}`,
          pontualidade: percentual(c.totais.pontualidade),
          faturamento: faturamento == null ? '—' : milReais(faturamento),
          custo: custo == null ? '—' : milReais(custo),
          margem:
            margem == null
              ? null
              : {
                  texto: `${umaCasa(margem)}%`,
                  cor: corDaMargem(margem),
                  largura: larguraDaMargem(margem),
                },
          medicoes: medicoes.map((m) => ({ id: m.id, selo: seloDaMedicao(m) })),
        };
      });
  });

  protected readonly clienteAberto = computed<LinhaDoCliente | null>(() => {
    const id = this.clientePedido();
    const r = this.relatorio();
    if (!id || !r || id === SEM_CLIENTE) {
      return null;
    }
    return r.clientes.find((c) => c.clienteId === id) ?? null;
  });

  protected readonly semClienteAberto = computed(
    () => this.clientePedido() === SEM_CLIENTE && (this.relatorio()?.semCliente.length ?? 0) > 0,
  );

  constructor() {
    // Trocar o mês no endereço carrega o relatório de novo.
    effect(() => {
      const pedido = this.mesPedido();
      untracked(() => {
        const atual = this.relatorio()?.mes;
        if (this.permitido() && this.estado() !== 'carregando' && pedido && pedido !== atual) {
          this.carregar();
        }
      });
    });
  }

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.dinheiro.set(null);
    this.estadoDoDinheiro.set('carregando');
    this.fatiaEmFoco.set(null);
    this.diaEmFoco.set(null);
    this.servico.doMes(this.mesPedido()).subscribe({
      next: (r) => {
        this.relatorio.set(r);
        this.estado.set('pronto');
        if (this.comDinheiro()) {
          this.carregarDinheiro();
        }
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** RN-2: Medições e Rentabilidade da competência; se falharem, os quadros de operação continuam. */
  protected carregarDinheiro(): void {
    const mes = this.relatorio()?.mes;
    if (!mes) {
      return;
    }
    this.estadoDoDinheiro.set('carregando');
    this.servico.dinheiro(mes).subscribe({
      next: (d) => {
        this.dinheiro.set(d);
        this.estadoDoDinheiro.set('pronto');
      },
      error: () => this.estadoDoDinheiro.set('erro'),
    });
  }

  protected alternarMenu(evento: Event): void {
    evento.stopPropagation();
    this.menuDoMes.update((aberto) => !aberto);
  }

  protected escolherMes(mes: string): void {
    this.menuDoMes.set(false);
    this.mudarEndereco({ mes, cliente: null });
  }

  protected abrir(clienteId: string): void {
    this.mudarEndereco({ cliente: clienteId });
  }

  protected fecharPainel(): void {
    if (this.clientePedido()) {
      this.mudarEndereco({ cliente: null });
    }
  }

  protected fecharTudo(): void {
    if (this.menuDoMes()) {
      this.menuDoMes.set(false);
      return;
    }
    this.fecharPainel();
  }

  protected cliqueFora(evento: Event): void {
    const alvo = evento.target as Element | null;
    if (this.menuDoMes() && !alvo?.closest?.('.seletor-do-mes')) {
      this.menuDoMes.set(false);
    }
  }

  protected larguraDoMotivo(n: number): number {
    return Math.round((n / this.maiorMotivo()) * 1000) / 10;
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/relatorios'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
