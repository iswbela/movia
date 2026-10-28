import { DIALOG_DATA, Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { ROTULO_DO_STATUS as ROTULO_DO_STATUS_DA_OS, StatusDaOs } from '../manutencao/manutencao';
import { GavetaDoAviso } from './gaveta-do-aviso';
import { FimDaSolucao, ModalDaSolucao } from './modal-da-solucao';
import { DadosDoEncerramento, FimDoEncerramento, ModalEncerrar } from './modal-encerrar';
import { FimDaTroca, ModalTrocarResponsavel } from './modal-trocar-responsavel';
import {
  EntradaDoHistorico,
  FALHA_AO_SALVAR,
  Pendencia,
  PendenciasService,
  ROTULO_DO_STATUS,
  SituacaoDaFonte,
  dataEHora,
  linhasDoHistorico,
  noComeco,
  problemaDaApi,
  textoDoPrazo,
  textoDoRoda,
} from './pendencia';
import { DURACAO_DA_MENSAGEM_FINAL } from './textos-do-aviso';

/** O que a gaveta recebe (058): o id do aviso. */
export interface DadosDaGaveta {
  id: string;
}

/**
 * O painel da pendência (016b, RN-9), aberto como gaveta sobre a tela de origem (058: {@link GavetaDoAviso}, que
 * cuida do endereço `/pendencias/:id`, do véu e do Esc), no padrão das outras gavetas: o que aconteceu, com o
 * ônibus ou o motorista e o link para a ficha, quem reportou, quem cuida e o prazo, "Trocar responsável",
 * "Assumir" e o histórico, carregado à parte: se ele falhar, o resto do painel continua. Montado numa rota (nos
 * testes), lê o id do endereço.
 *
 * 016c: "Ver solução sugerida", "Dar como resolvido" e "Cancelar aviso" no aviso aberto; no resolvido ou
 * cancelado, quem encerrou, quando e o texto, sem botões (RN-10); a ocorrência e o conserto ligados, com
 * os links (RN-14).
 *
 * 017b: a pendência de prazo usa o mesmo painel, com o título da linha de Alertas, o selo "Prazo", "Aberto
 * pelo sistema", a situação agora da fonte (carregada à parte: se falhar, "Situação indisponível agora." e
 * os botões continuam), o atalho para a ficha ou a OS, só "Trocar responsável" e "Assumir", e o
 * encerramento pelo sistema.
 */
@Component({
  selector: 'mv-painel-da-pendencia',
  imports: [RouterLink],
  templateUrl: './painel-da-pendencia.html',
  styleUrl: './painel-da-pendencia.scss',
})
export class PainelDaPendencia implements OnInit {
  private readonly servico = inject(PendenciasService);
  private readonly dialogo = inject(Dialog);
  private readonly rota = inject(ActivatedRoute, { optional: true });
  private readonly gaveta = inject(GavetaDoAviso);
  private readonly dadosDaGaveta = inject<DadosDaGaveta | null>(DIALOG_DATA, { optional: true });
  private readonly relogio = inject(Relogio);
  private readonly destroy = inject(DestroyRef);
  private readonly avisos = inject(AvisosService);

  protected readonly estado = signal<
    'carregando' | 'pronto' | 'erro' | 'nao-encontrada' | 'sem-permissao'
  >('carregando');
  protected readonly pendencia = signal<Pendencia | null>(null);
  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly mudando = signal(false);
  protected readonly mensagem = signal<string | null>(null);

  protected readonly rotuloDoStatus = ROTULO_DO_STATUS;
  protected readonly dataEHora = dataEHora;

  /** "Problema reportado" ou "Prazo" no alto da gaveta (058 RN-1 e RN-6); "Aviso" enquanto não carrega. */
  protected readonly rotuloDaGaveta = computed(() => {
    const p = this.pendencia();
    if (this.estado() !== 'pronto' || !p) {
      return 'Aviso';
    }
    return p.tipo === 'prazo' ? 'Prazo' : 'Problema reportado';
  });

  /** A pendência de prazo (017b), aberta e encerrada pela conferência. */
  protected readonly ehPrazo = computed(() => this.pendencia()?.tipo === 'prazo');
  /** A situação agora da fonte do prazo (RN-13). */
  protected readonly situacao = signal<SituacaoDaFonte | null>(null);
  protected readonly estadoDaSituacao = signal<'carregando' | 'pronto' | 'erro'>('carregando');

  protected readonly titulo = computed(() => {
    const p = this.pendencia();
    if (p?.fonte) {
      return p.fonte.titulo;
    }
    return p ? `${noComeco(p.alvo.rotulo)} · ${p.nomeDaCategoria}` : '';
  });
  protected readonly roda = computed(() => {
    const p = this.pendencia();
    return p ? textoDoRoda(p.alvo.tipo, p.impedeRodar) : '';
  });
  protected readonly prazo = computed(() => {
    const p = this.pendencia();
    return p ? textoDoPrazo(p, this.relogio.agora()) : null;
  });
  /** Aberta ou Em andamento: com as ações (RN-10). */
  protected readonly aberta = computed(() => {
    const s = this.pendencia()?.status;
    return s === 'aberta' || s === 'em_andamento';
  });
  /** "Resolvido por Edson Pires · 06/10/2026, 09:45: …" ou "Cancelado por … · Motivo: …" (RN-10). */
  protected readonly encerramento = computed(() => {
    const p = this.pendencia();
    const e = p?.encerramento;
    if (!p || !e) {
      return null;
    }
    if (p.tipo === 'prazo') {
      return `Encerrado pelo sistema · ${dataEHora(e.em)}: ${e.texto}`;
    }
    return p.status === 'resolvida'
      ? `Resolvido por ${e.por} · ${dataEHora(e.em)}: ${e.texto}`
      : `Cancelado por ${e.por} · ${dataEHora(e.em)} · Motivo: ${e.texto}`;
  });

  protected statusDaOs(status: string): string {
    return ROTULO_DO_STATUS_DA_OS[status as StatusDaOs] ?? status;
  }

  /**
   * O atalho para a fonte do prazo (RN-13): a ficha na aba Documentos ("Ver veículo" ou "Ver motorista") ou,
   * na preventiva, a OS aberta do item ou o plano do ônibus.
   */
  protected readonly atalho = computed(() => {
    const p = this.pendencia();
    if (!p?.fonte) {
      return null;
    }
    if (p.fonte.categoria === 'preventiva') {
      const os = this.situacao()?.detalhe?.osAberta;
      return os
        ? { texto: `Ver ${os.numero}`, rota: ['/manutencao/os', os.id], query: null }
        : { texto: 'Ver plano', rota: ['/onibus', p.alvo.id], query: { aba: 'problemas' } };
    }
    return p.alvo.tipo === 'veiculo'
      ? { texto: 'Ver veículo', rota: ['/onibus', p.alvo.id], query: { aba: 'documentos' } }
      : { texto: 'Ver motorista', rota: ['/motoristas', p.alvo.id], query: { aba: 'documentos' } };
  });

  /** "vence em 9 dias · 15/10/2026" ou "vencida há 1.200 km · por km", como a linha de Alertas (RN-13). */
  protected textoDaSituacao(s: SituacaoDaFonte): string {
    if (s.complemento) {
      return `${s.prazo} · ${s.complemento}`;
    }
    if (!s.data) {
      return s.prazo;
    }
    const [a, m, d] = s.data.split('-');
    return `${s.prazo} · ${d}/${m}/${a}`;
  }

  protected readonly ficha = computed(() => {
    const p = this.pendencia();
    if (!p) {
      return null;
    }
    return p.alvo.tipo === 'veiculo'
      ? ['/onibus', p.alvo.id]
      : ['/motoristas', p.alvo.id];
  });

  private id = '';

  ngOnInit(): void {
    if (this.dadosDaGaveta) {
      this.id = this.dadosDaGaveta.id;
      this.carregar();
      return;
    }
    this.rota?.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      this.id = p.get('id') ?? '';
      this.mensagem.set(null);
      this.carregar();
    });
  }

  protected linhas(e: EntradaDoHistorico): string[] {
    const p = this.pendencia();
    return p ? linhasDoHistorico(e, p.alvo.tipo, this.relogio.agora()) : [];
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id).subscribe({
      next: (p) => {
        this.pendencia.set(p);
        this.estado.set('pronto');
        this.carregarHistorico();
        this.carregarSituacao();
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(
          e.status === 404 || e.status === 400
            ? 'nao-encontrada'
            : e.status === 403
              ? 'sem-permissao'
              : 'erro',
        ),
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

  /** A situação agora da fonte do prazo (017b, RN-13), à parte: a falha não derruba o painel. */
  protected carregarSituacao(): void {
    const p = this.pendencia();
    this.situacao.set(null);
    if (!p || p.tipo !== 'prazo') {
      return;
    }
    this.estadoDaSituacao.set('carregando');
    this.servico.situacao(p.id).subscribe({
      next: (s) => {
        this.situacao.set(s);
        this.estadoDaSituacao.set('pronto');
      },
      error: () => this.estadoDaSituacao.set('erro'),
    });
  }

  /** "Assumir" (RN-9): a pessoa da sessão passa a cuidar, Em andamento. */
  protected assumir(): void {
    const p = this.pendencia();
    if (!p || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    this.servico.assumir(p).subscribe({
      next: (nova) => {
        this.mudando.set(false);
        this.pendencia.set(nova);
        this.carregarHistorico();
      },
      error: (e: HttpErrorResponse) => {
        this.mudando.set(false);
        if (e.status === 409) {
          this.desatualizada(problemaDaApi(e).title ?? FALHA_AO_SALVAR);
        } else {
          this.mensagem.set(problemaDaApi(e).title ?? FALHA_AO_SALVAR);
        }
      },
    });
  }

  /** "Trocar responsável" (RN-9 e RN-10). */
  protected async trocar(): Promise<void> {
    const p = this.pendencia();
    if (!p || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    try {
      const ref = this.dialogo.open<FimDaTroca, Pendencia>(ModalTrocarResponsavel, {
        data: p,
        ariaLabelledBy: 'mv-titulo-trocar',
        backdropClass: 'mv-veu-modal-claro',
      });
      const fim = await firstValueFrom(ref.closed);
      if (fim?.tipo === 'trocado') {
        this.pendencia.set(fim.pendencia);
        this.carregarHistorico();
      } else if (fim?.tipo === 'desatualizada') {
        this.desatualizada(fim.mensagem);
      }
    } finally {
      // O Esc que fechou o modal chega aqui depois: o painel só fecha no próximo.
      setTimeout(() => this.mudando.set(false));
    }
  }

  /** "Ver solução sugerida" (016c, RN-1). */
  protected async verSolucao(): Promise<void> {
    const p = this.pendencia();
    if (!p || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    try {
      const ref = this.dialogo.open<FimDaSolucao, Pendencia>(ModalDaSolucao, {
        data: p,
        ariaLabelledBy: 'mv-titulo-da-solucao-do-aviso',
        backdropClass: 'mv-veu-modal-claro',
      });
      const fim = await firstValueFrom(ref.closed);
      if (fim) {
        // A mensagem final do design (041, RN-10), com "Ver o aviso".
        this.avisos.mostrar({
          texto: fim.mensagem,
          acao: { rotulo: 'Ver o aviso', rota: ['/pendencias', p.id] },
          duracaoMs: DURACAO_DA_MENSAGEM_FINAL,
        });
        if (fim.mudou) {
          this.recarregar();
        }
      }
    } finally {
      setTimeout(() => this.mudando.set(false));
    }
  }

  /** "Dar como resolvido" e "Cancelar aviso" (016c, RN-8 e RN-9). */
  protected async encerrar(tipo: 'resolver' | 'cancelar'): Promise<void> {
    const p = this.pendencia();
    if (!p || this.mudando()) {
      return;
    }
    this.mudando.set(true);
    this.mensagem.set(null);
    try {
      const ref = this.dialogo.open<FimDoEncerramento, DadosDoEncerramento>(ModalEncerrar, {
        data: { pendencia: p, tipo },
        ariaLabelledBy: 'mv-titulo-encerrar',
        backdropClass: 'mv-veu-modal-claro',
      });
      const fim = await firstValueFrom(ref.closed);
      if (fim) {
        this.pendencia.set(fim.pendencia);
        this.avisos.mostrar({ texto: fim.mensagem });
        this.carregarHistorico();
      }
    } finally {
      setTimeout(() => this.mudando.set(false));
    }
  }

  /** "×", Esc ou o véu (058 RN-2): volta à tela de baixo; não fecha no meio de uma ação. */
  fechar(): void {
    if (this.mudando()) {
      return;
    }
    this.gaveta.fechar();
  }

  /** Lê o aviso de novo, depois de uma ação fora do painel. */
  private recarregar(): void {
    this.servico.buscar(this.id).subscribe({
      next: (p) => {
        this.pendencia.set(p);
        this.carregarHistorico();
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** RN-9: "Este aviso foi alterado por outra pessoa." e o painel recarrega com o que está gravado. */
  private desatualizada(mensagem: string): void {
    this.mensagem.set(mensagem);
    this.servico.buscar(this.id).subscribe({
      next: (p) => {
        this.pendencia.set(p);
        this.carregarHistorico();
      },
      error: () => this.estado.set('erro'),
    });
  }
}
