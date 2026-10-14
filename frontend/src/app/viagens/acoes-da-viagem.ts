import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { AcaoDoModal, DadosDoModal, ModalDaViagem, ResultadoDoModal } from './modal-da-viagem';
import {
  DadosDoPainelDeEdicao,
  ModoDoPainel,
  PainelDeEdicao,
  ResultadoDoPainelDeEdicao,
} from './painel-de-edicao';
import { AcoesDaViagem, ResumoDaViagem, Viagem, ViagensService, textoDaData } from './viagem';

/**
 * Ações nas viagens (018b), comuns ao "⋯" da lista e aos botões do painel: buscam o aviso de medição
 * quando a regra pede (RN-15), abrem o modal, mostram o aviso no rodapé e avisam a lista e o painel
 * pelo sinal {@link mudou}, para recarregarem.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDasViagens {
  private readonly dialogo = inject(Dialog);
  private readonly servico = inject(ViagensService);
  private readonly avisos = inject(AvisosService);
  private readonly overlay = inject(Overlay);
  private readonly relogio = inject(Relogio);

  /** Cresce a cada ação gravada (inclusive o "Desfazer"). */
  readonly mudou = signal(0);

  /**
   * A viagem que a lista destaca em verde-claro, na página dela, até a próxima troca de filtro ou de
   * página (032a, RN-21). Quem pede é a 032b, depois de criar.
   */
  readonly destaque = signal<string | null>(null);

  // --- criar, editar e corrigir (018d) ---

  /**
   * "Nova viagem": ao salvar, "Viagem 054 de 07/10/2026 criada." com "Ver viagem" e "Desfazer", que
   * exclui a viagem como "Criada por engano" (RN-5).
   */
  async nova(): Promise<boolean> {
    const r = await this.abrirPainel({ modo: 'nova' });
    if (r?.tipo !== 'criada') {
      return false;
    }
    const aba = r.data === diaEmSaoPaulo(this.relogio.agora()) ? 'hoje' : 'marcadas';
    this.avisos.mostrar({
      texto: `Viagem ${r.numero} de ${textoDaData(r.data)} criada.`,
      acao: { rotulo: 'Ver viagem', rota: ['/viagens', r.id], parametros: { aba } },
      outraAcao: { rotulo: 'Desfazer', executar: () => this.desfazerCriacao(r.id, r.numero) },
    });
    this.mudou.update((n) => n + 1);
    return true;
  }

  /** "Editar" na marcada (RN-6): "Viagem 037 alterada." ou "Nada mudou na viagem 037." (RN-12). */
  editar(v: ResumoDaViagem): Promise<boolean> {
    return this.abrirComADetalhe(v, 'editar');
  }

  /** "Corrigir" na concluída (RN-8). */
  corrigir(v: ResumoDaViagem): Promise<boolean> {
    return this.abrirComADetalhe(v, 'corrigir');
  }

  private async abrirComADetalhe(v: ResumoDaViagem, modo: ModoDoPainel): Promise<boolean> {
    let viagem: Viagem;
    try {
      viagem = await firstValueFrom(this.servico.buscar(v.id));
    } catch {
      this.avisos.mostrar({
        texto: 'Não foi possível carregar a viagem. Verifique sua conexão e tente de novo.',
      });
      return false;
    }
    const r = await this.abrirPainel({ modo, viagem });
    if (r?.tipo !== 'editada' && r?.tipo !== 'corrigida') {
      return false;
    }
    if (!r.mudou) {
      this.avisos.mostrar({ texto: `Nada mudou na viagem ${r.numero}.` });
      return false;
    }
    this.avisos.mostrar({
      texto: `Viagem ${r.numero} ${r.tipo === 'editada' ? 'alterada' : 'corrigida'}.`,
    });
    this.mudou.update((n) => n + 1);
    return true;
  }

  private abrirPainel(
    dados: DadosDoPainelDeEdicao,
  ): Promise<ResultadoDoPainelDeEdicao | undefined> {
    const ref = this.dialogo.open<ResultadoDoPainelDeEdicao, DadosDoPainelDeEdicao>(
      PainelDeEdicao,
      {
        data: dados,
        ariaLabelledBy: 'mv-titulo-painel',
        positionStrategy: this.overlay.position().global().top('0').right('0'),
        width: 'min(620px, 100vw)',
        height: '100vh',
        backdropClass: 'mv-veu-painel',
      },
    );
    return firstValueFrom(ref.closed);
  }

  private desfazerCriacao(id: string, numero: string): void {
    this.servico.excluir(id, null, false).subscribe({
      next: () => this.mudou.update((n) => n + 1),
      error: () =>
        this.avisos.mostrar({
          texto: `Não foi possível desfazer a criação da viagem ${numero}. Tente de novo.`,
        }),
    });
  }

  cancelar(v: ResumoDaViagem): Promise<boolean> {
    return this.abrir('cancelar', v, null).then((ok) => {
      if (ok) {
        this.avisos.mostrar({
          texto: `Viagem ${v.numero} cancelada.`,
          acao: { rotulo: 'Desfazer', executar: () => this.desfazer(v) },
        });
      }
      return ok;
    });
  }

  async naoRealizada(v: ResumoDaViagem): Promise<boolean> {
    const aviso = await this.aviso(v);
    if (aviso === undefined) {
      return false;
    }
    const ok = await this.abrir('nao-realizada', v, aviso);
    if (ok) {
      this.avisos.mostrar({ texto: `Viagem ${v.numero} marcada como não realizada.` });
    }
    return ok;
  }

  /** {@code acoes} decide entre a marcada (RN-8) e a que já aconteceu (RN-9, com o atalho do CA-8). */
  async excluir(v: ResumoDaViagem, acoes: AcoesDaViagem): Promise<boolean> {
    if (!acoes.excluir) {
      return false;
    }
    const aviso = await this.aviso(v);
    if (aviso === undefined) {
      return false;
    }
    const acao: AcaoDoModal = acoes.excluir === 'marcada' ? 'excluir-marcada' : 'excluir';
    const ref = this.dialogo.open<ResultadoDoModal, DadosDoModal>(ModalDaViagem, {
      data: { acao, viagem: v, aviso, podeMarcarNaoRealizada: acoes.naoRealizada },
      ariaLabelledBy: 'mv-titulo-acao-viagem',
      backdropClass: 'mv-veu-modal-claro',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (resultado?.tipo === 'trocar') {
      return this.naoRealizada(v);
    }
    if (resultado?.tipo !== 'feito') {
      return false;
    }
    this.avisos.mostrar({ texto: `Viagem ${v.numero} de ${textoDaData(v.data)} excluída.` });
    this.mudou.update((n) => n + 1);
    return true;
  }

  private async abrir(
    acao: AcaoDoModal,
    v: ResumoDaViagem,
    aviso: string | null,
  ): Promise<boolean> {
    const ref = this.dialogo.open<ResultadoDoModal, DadosDoModal>(ModalDaViagem, {
      data: { acao, viagem: v, aviso },
      ariaLabelledBy: 'mv-titulo-acao-viagem',
      backdropClass: 'mv-veu-modal-claro',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (resultado?.tipo !== 'feito') {
      return false;
    }
    this.mudou.update((n) => n + 1);
    return true;
  }

  /** O texto do aviso, nulo sem aviso, ou undefined se não deu para saber (a ação não abre). */
  private async aviso(v: ResumoDaViagem): Promise<string | null | undefined> {
    try {
      return (await firstValueFrom(this.servico.avisoDeMedicao(v.id))).texto;
    } catch {
      this.avisos.mostrar({
        texto: 'Não foi possível carregar a viagem. Verifique sua conexão e tente de novo.',
      });
      return undefined;
    }
  }

  private desfazer(v: ResumoDaViagem): void {
    this.servico.desfazerCancelamento(v.id).subscribe({
      next: () => this.mudou.update((n) => n + 1),
      error: () =>
        this.avisos.mostrar({
          texto: `Não foi possível desfazer o cancelamento da viagem ${v.numero}. Tente de novo.`,
        }),
    });
  }
}
