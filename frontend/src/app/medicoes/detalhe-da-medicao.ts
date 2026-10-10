import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  CONFIRA_A_PREVIA,
  FALHA_NA_ACAO,
  FalhaDaMedicao,
  MEDICAO_MUDOU,
  Medicao,
  MedicoesService,
  atrasosCobrados,
  dataBr,
  inteiro,
  linhaTurnoSentido,
  mesPorExtenso,
  podeAbonar,
  podeVerMedicoes,
  resumoDoContrato,
  rotuloDaCompetencia,
  seloDoStatus,
  textoDaFalha,
  textoDaAprovacao,
  textoDaContestacao,
  textoDaGlosa,
  textoDoEnvio,
  textoDoFaturamento,
  valorDoItem,
} from './medicao';
import {
  DadosDaNotaFiscal,
  DadosDaPrevia,
  DadosDaResposta,
  DadosDoAbono,
  DadosDoEnvio,
  FimDaAcao,
  ModalAbonar,
  ModalEnviar,
  ModalNotaFiscal,
  ModalPrevia,
  ModalResposta,
} from './modais-da-medicao';

/**
 * Detalhe da medição em página (demanda 026; Fluxo4, A10): resumo do contrato, os 5 números, os itens
 * do cálculo com as glosas em vermelho, as viagens com falha (cada uma ligada à viagem) e, à direita, o
 * "Próximo passo" e o histórico (026b, RN-11 e RN-12). As ações da 026b: iniciar a conferência, abonar a
 * glosa (modal com justificativa), a prévia do PDF e o envio ao cliente (modais), cada uma trocando a
 * medição na tela pela que a API devolve, sem recarregar. As da 026c: registrar a aprovação ou a
 * contestação do cliente (modal com o texto), retomar a conferência (sem modal) e registrar a nota fiscal
 * (modal), que leva a "Faturada" com a conta a receber.
 */
@Component({
  selector: 'mv-detalhe-da-medicao',
  imports: [SemPermissao, RouterLink],
  templateUrl: './detalhe-da-medicao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './medicoes.scss'],
})
export class DetalheDaMedicao {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly servico = inject(MedicoesService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly dialogo = inject(Dialog);

  protected readonly permitido = computed(() =>
    podeVerMedicoes(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly medicao = signal<Medicao | null>(null);
  /** "Iniciar conferência" (026b, RN-11) ou "Retomar conferência" (026c, RN-3) em andamento, sem modal. */
  protected readonly iniciando = signal(false);
  /** Recusa ou falha da ação sem modal, no Próximo passo; com "Abrir de novo" no 409. */
  protected readonly falhaDaAcao = signal<{ mensagem: string; abrirDeNovo: boolean } | null>(null);
  /** "6 de 7" com atraso abonado (RN-7). */
  protected readonly atrasosCobrados = computed(() => {
    const m = this.medicao();
    return m ? atrasosCobrados(m) : null;
  });

  protected readonly resumoDoContrato = computed(() => {
    const m = this.medicao();
    return m ? resumoDoContrato(m) : '';
  });
  /** "4 não realizadas · 7 atrasos". */
  protected readonly contagemDasFalhas = computed(() => {
    const falhas = this.medicao()?.falhas ?? [];
    const nao = falhas.filter((f) => f.tipo === 'nao_realizada').length;
    const atrasos = falhas.length - nao;
    return `${nao} ${nao === 1 ? 'não realizada' : 'não realizadas'} · ${atrasos} ${
      atrasos === 1 ? 'atraso' : 'atrasos'
    }`;
  });

  protected readonly seloDoStatus = seloDoStatus;
  protected readonly rotuloDaCompetencia = rotuloDaCompetencia;
  protected readonly mesPorExtenso = mesPorExtenso;
  protected readonly inteiro = inteiro;
  protected readonly valorDoItem = valorDoItem;
  protected readonly dataBr = dataBr;
  protected readonly textoDaFalha = textoDaFalha;
  protected readonly textoDaGlosa = textoDaGlosa;
  protected readonly linhaTurnoSentido = linhaTurnoSentido;
  protected readonly podeAbonar = podeAbonar;
  protected readonly textoDoEnvio = textoDoEnvio;
  protected readonly textoDaAprovacao = textoDaAprovacao;
  protected readonly textoDaContestacao = textoDaContestacao;
  protected readonly textoDoFaturamento = textoDoFaturamento;
  protected readonly confiraAPrevia = CONFIRA_A_PREVIA;

  constructor() {
    // Carrega ao abrir e de novo quando o endereço troca de medição (o componente é reaproveitado).
    effect(() => {
      this.id();
      untracked(() => {
        if (this.permitido()) {
          this.carregar();
        }
      });
    });
  }

  protected carregar(): void {
    this.falhaDaAcao.set(null);
    this.estado.set('carregando');
    this.servico.buscar(this.id()).subscribe({
      next: (m) => {
        this.medicao.set(m);
        this.estado.set('pronto');
      },
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** Rascunho → Em conferência, sem modal (RN-11): não muda dinheiro. */
  protected iniciarConferencia(m: Medicao): void {
    this.semModal(() => this.servico.iniciarConferencia(m));
  }

  /** Contestada pelo cliente → Em conferência, sem modal e sem mudar a versão (026c, RN-3). */
  protected retomarConferencia(m: Medicao): void {
    this.semModal(() => this.servico.retomarConferencia(m));
  }

  /** A ação sem modal: um clique só, e a recusa no Próximo passo, com "Abrir de novo" no 409. */
  private semModal(chamada: () => Observable<Medicao>): void {
    if (this.iniciando()) {
      return;
    }
    this.iniciando.set(true);
    this.falhaDaAcao.set(null);
    chamada().subscribe({
      next: (atual) => {
        this.iniciando.set(false);
        this.medicao.set(atual);
      },
      error: (e: HttpErrorResponse) => {
        this.iniciando.set(false);
        const corpo = (e.error ?? {}) as { title?: string; codigo?: string };
        this.falhaDaAcao.set(
          e.status === 409
            ? {
                mensagem: corpo.codigo === 'mudou' ? MEDICAO_MUDOU : (corpo.title ?? MEDICAO_MUDOU),
                abrirDeNovo: true,
              }
            : { mensagem: FALHA_NA_ACAO, abrirDeNovo: false },
        );
      },
    });
  }

  protected abonar(m: Medicao, falha: FalhaDaMedicao): void {
    void this.abrir<DadosDoAbono>(ModalAbonar, { medicao: m, falha }, 'mv-titulo-abonar');
  }

  protected verPrevia(m: Medicao): void {
    void this.abrir<DadosDaPrevia>(
      ModalPrevia,
      { medicao: m, empresa: this.empresa() },
      'mv-titulo-previa',
    );
  }

  protected enviar(m: Medicao): void {
    void this.abrir<DadosDoEnvio>(
      ModalEnviar,
      {
        medicao: m,
        empresa: this.empresa(),
        usuario: this.sessaoService.sessao()?.usuario.nome ?? '',
      },
      'mv-titulo-enviar',
    );
  }

  protected registrarResposta(m: Medicao, tipo: DadosDaResposta['tipo']): void {
    void this.abrir<DadosDaResposta>(ModalResposta, { medicao: m, tipo }, 'mv-titulo-resposta');
  }

  protected registrarNotaFiscal(m: Medicao): void {
    void this.abrir<DadosDaNotaFiscal>(ModalNotaFiscal, { medicao: m }, 'mv-titulo-nota-fiscal');
  }

  /** Abre o modal da ação e troca a medição pela que voltou, ou recarrega (RN-13). */
  private async abrir<D>(
    modal:
      | typeof ModalAbonar
      | typeof ModalPrevia
      | typeof ModalEnviar
      | typeof ModalResposta
      | typeof ModalNotaFiscal,
    data: D,
    titulo: string,
  ): Promise<void> {
    this.falhaDaAcao.set(null);
    const ref = this.dialogo.open<FimDaAcao, D>(modal, {
      data,
      ariaLabelledBy: titulo,
      backdropClass: 'mv-veu-modal-claro',
    });
    const fim = await firstValueFrom(ref.closed);
    if (fim?.tipo === 'feito') {
      this.medicao.set(fim.medicao);
    } else if (fim?.tipo === 'recarregar') {
      this.carregar();
    }
  }

  private empresa(): string {
    return this.sessaoService.sessao()?.empresa?.nome ?? '';
  }

  protected voltar(): void {
    const m = this.medicao();
    void this.router.navigate(['/financeiro/medicoes'], {
      queryParams: m ? { competencia: m.resumo.competencia } : {},
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
