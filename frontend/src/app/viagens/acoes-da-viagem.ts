import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { AcaoDoModal, DadosDoModal, ModalDaViagem, ResultadoDoModal } from './modal-da-viagem';
import { AcoesDaViagem, ResumoDaViagem, ViagensService, textoDaData } from './viagem';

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

  /** Cresce a cada ação gravada (inclusive o "Desfazer"). */
  readonly mudou = signal(0);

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
