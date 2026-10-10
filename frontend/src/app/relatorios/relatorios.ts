import { A11yModule } from '@angular/cdk/a11y';
import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import { rotuloDoTipo, seloDoStatus, textoDoQuando } from '../ocorrencias/ocorrencia';
import {
  LinhaDoCliente,
  Relatorio,
  RelatoriosService,
  SEM_CLIENTE,
  diaEMes,
  inteiro,
  MARCAS_DO_EIXO,
  larguraDaBarra,
  linhaTurnoSentido,
  mesesDoSeletor,
  nomeDoMes,
  percentual,
  plural,
  podeVerRelatorios,
  rotuloDoMes,
  textoDaFalha,
} from './relatorio';

/**
 * Relatório do mês por cliente, só para ver (demanda 029): resumo, pontualidade e ocorrências por
 * cliente, falhas por motivo e o painel do cliente. O mês e o cliente ficam no endereço
 * (`?mes=2026-09&cliente=<id>`); sem mês, a API devolve o anterior ao de hoje.
 */
@Component({
  selector: 'mv-relatorios',
  imports: [SemPermissao, RouterLink, A11yModule],
  templateUrl: './relatorios.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './relatorios.scss'],
  host: { '(document:keydown.escape)': 'fecharPainel()' },
})
export class Relatorios implements OnInit {
  private readonly servico = inject(RelatoriosService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerRelatorios(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly relatorio = signal<Relatorio | null>(null);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  private readonly mesPedido = computed(() => this.parametros().get('mes'));
  private readonly clientePedido = computed(() => this.parametros().get('cliente'));

  protected readonly SEM_CLIENTE = SEM_CLIENTE;
  protected readonly inteiro = inteiro;
  protected readonly percentual = percentual;
  protected readonly larguraDaBarra = larguraDaBarra;
  protected readonly marcasDoEixo = MARCAS_DO_EIXO;
  protected readonly diaEMes = diaEMes;
  protected readonly textoDaFalha = textoDaFalha;
  protected readonly linhaTurnoSentido = linhaTurnoSentido;
  protected readonly plural = plural;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly textoDoQuando = textoDoQuando;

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

  /** "Como foi a operação em setembro". */
  protected readonly subtitulo = computed(() => {
    const r = this.relatorio();
    return r
      ? `Como foi a operação em ${nomeDoMes(r.mes, r.mesAtual)}`
      : 'Como foi a operação no mês';
  });

  protected readonly nomeDoMes = computed(() => {
    const r = this.relatorio();
    return r ? nomeDoMes(r.mes, r.mesAtual) : '';
  });

  protected readonly semViagens = computed(() => (this.relatorio()?.resumo.previstas ?? 0) === 0);

  /** Quantidade da maior barra do quadro por motivo: as outras são proporcionais. */
  private readonly maiorMotivo = computed(() =>
    Math.max(1, ...(this.relatorio()?.motivos ?? []).map((m) => m.total)),
  );

  protected readonly totalDeFalhas = computed(() =>
    (this.relatorio()?.motivos ?? []).reduce((t, m) => t + m.total, 0),
  );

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
    this.servico.doMes(this.mesPedido()).subscribe({
      next: (r) => {
        this.relatorio.set(r);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected escolherMes(mes: string): void {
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
