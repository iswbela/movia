import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AcoesDaOs } from './acoes-da-os';
import {
  EntradaDoHistoricoDaOs,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DO_STATUS,
  ROTULO_DO_TIPO_DA_OS,
  StatusDaOs,
  TRANSICOES,
  km,
  linhasDoHistoricoDaOs,
  podeEditarAOs,
  podeMexerNaOs,
  quando,
  reais,
  rotaDaOrigem,
  rotuloDaAcao,
  textoDoFaltam,
  textoDoParado,
} from './manutencao';

/** O que ainda não existe no detalhe, sem número (plano acelerado: nada de dado inventado). */
const EM_BREVE = ['Fotos', 'Lista de peças'];

/**
 * Detalhe da OS no painel lateral (024), na rota `/manutencao/os/:id`, sobre o kanban, ou na rota
 * `/cadastros/onibus/:id/os/:os`, sobre a ficha do ônibus, para onde volta ao fechar. O endereço
 * abre direto numa aba nova (CA-2). A origem é texto, sem link (RN-5). Fecha com "Fechar", Esc ou
 * clique fora, mantendo a aba e os filtros.
 *
 * A 024b acrescenta os custos, os itens do plano, a reabertura, a seção "Mudar status" (para quem
 * mexe na OS, com um botão por transição permitida: o caminho pelo teclado e no celular) e o
 * histórico, carregado à parte: se ele falhar, o resto do painel continua (CA-17).
 *
 * A 024c acrescenta "Editar" (OS em andamento) e "Corrigir custos" (OS concluída), para quem mexe na
 * OS; OS cancelada não tem nenhum dos dois.
 */
@Component({
  selector: 'mv-painel-da-os',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-os.html',
  styleUrls: ['../viagens/painel-da-viagem.scss', './manutencao.scss'],
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaOs implements OnInit {
  private readonly servico = inject(ManutencaoService);
  private readonly acoes = inject(AcoesDaOs);
  private readonly sessaoService = inject(SessaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly os = signal<OrdemDeServico | null>(null);
  protected readonly historico = signal<EntradaDoHistoricoDaOs[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly mudando = signal(false);
  protected readonly mensagem = signal<string | null>(null);

  protected readonly emBreve = EM_BREVE;
  protected readonly rotuloDoStatus = ROTULO_DO_STATUS;
  protected readonly rotaDaOrigem = rotaDaOrigem;
  protected readonly rotuloDoTipo = ROTULO_DO_TIPO_DA_OS;
  protected readonly quando = quando;
  protected readonly km = km;
  protected readonly textoDoParado = textoDoParado;
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly linhasDoHistorico = linhasDoHistoricoDaOs;

  /** Os botões da seção "Mudar status" (RN-4): só as transições permitidas, para quem pode mexer. */
  protected readonly botoes = computed(() => {
    const os = this.os();
    if (!os || !podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo)) {
      return [];
    }
    return TRANSICOES[os.status].map((para) => ({ para, rotulo: rotuloDaAcao(os.status, para) }));
  });

  private readonly podeMexer = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo),
  );
  /** "Editar" só em OS aberta, em diagnóstico, aguardando peça ou em execução (024c RN-6). */
  protected readonly podeEditar = computed(() => {
    const os = this.os();
    return !!os && this.podeMexer() && podeEditarAOs(os);
  });
  /** "Corrigir custos" só em OS concluída (024c RN-8). */
  protected readonly podeCorrigir = computed(
    () => this.podeMexer() && this.os()?.status === 'concluida',
  );

  /** "Peças R$ 1.840,00 · Mão de obra — · Total R$ 1.840,00" (RN-14). */
  protected readonly custos = computed(() => {
    const os = this.os();
    if (!os || (os.custoPecas == null && os.custoMaoObra == null)) {
      return null;
    }
    const total = (os.custoPecas ?? 0) + (os.custoMaoObra ?? 0);
    return `Peças ${reais(os.custoPecas)} · Mão de obra ${reais(os.custoMaoObra)} · Total ${reais(total)}`;
  });

  private id = '';

  ngOnInit(): void {
    this.rota.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      this.id = p.get('os') ?? p.get('id') ?? '';
      this.mensagem.set(null);
      this.carregar();
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id).subscribe({
      next: (os) => {
        this.os.set(os);
        this.estado.set('pronto');
        this.carregarHistorico();
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 || e.status === 400 ? 'nao-encontrada' : 'erro'),
    });
  }

  protected carregarHistorico(): void {
    this.estadoDoHistorico.set('carregando');
    this.servico.historico(this.id).subscribe({
      next: (p) => {
        this.historico.set(p.itens);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  /** Os botões fazem o mesmo que arrastar (RN-4). */
  protected async mudar(para: StatusDaOs): Promise<void> {
    const os = this.os();
    if (!os || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    try {
      const desfecho = await this.acoes.levar(os, para);
      if (desfecho.tipo === 'mudou') {
        this.os.set(desfecho.os);
        this.carregarHistorico();
      } else if (desfecho.tipo !== 'nada') {
        this.mensagem.set(desfecho.mensagem);
        if (desfecho.tipo === 'desatualizada') {
          this.recarregarOs();
        }
      }
    } finally {
      this.mudando.set(false);
    }
  }

  /** "Editar a OS-0241" (024c RN-6). */
  protected async editar(): Promise<void> {
    await this.comPainelAberto((os) => this.acoes.editar(os));
  }

  /** "Corrigir custos" (024c RN-8). */
  protected async corrigirCustos(): Promise<void> {
    await this.comPainelAberto((os) => this.acoes.corrigirCustos(os));
  }

  /** Enquanto o painel ou o modal está aberto, o Esc fecha só ele, não o detalhe. */
  private async comPainelAberto(
    acao: (os: OrdemDeServico) => Promise<OrdemDeServico | null>,
  ): Promise<void> {
    const os = this.os();
    if (!os || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    try {
      const nova = await acao(os);
      if (nova) {
        this.os.set(nova);
        this.carregarHistorico();
      }
    } finally {
      // O Esc que fechou o painel chega aqui depois: o detalhe só fecha no próximo.
      setTimeout(() => this.mudando.set(false));
    }
  }

  /** Depois da RN-5: mostra o status gravado sem tirar a mensagem da tela. */
  private recarregarOs(): void {
    this.servico.buscar(this.id).subscribe({
      next: (os) => {
        this.os.set(os);
        this.carregarHistorico();
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected fechar(): void {
    // Com um modal da OS aberto, o Esc fecha só o modal.
    if (this.mudando()) {
      return;
    }
    const ficha = this.rota.snapshot.data['voltaParaAFicha']
      ? this.rota.parent?.snapshot.paramMap.get('id')
      : null;
    if (ficha) {
      void this.router.navigate(['/cadastros/onibus', ficha], { queryParamsHandling: 'preserve' });
      return;
    }
    void this.router.navigate(['/manutencao'], { queryParamsHandling: 'preserve' });
  }
}
