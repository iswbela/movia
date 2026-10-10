import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import {
  FALHA_AO_MUDAR,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DO_STATUS,
  StatusDaOs,
  avisoDaConclusao,
  recusaDaTransicao,
} from './manutencao';
import { FimDoModal, ModalConcluirOs, problemaDaApi } from './modal-concluir-os';
import { DadosDoModalDeMotivo, ModalMotivoOs } from './modal-motivo-os';

/**
 * O que aconteceu ao tentar levar a OS para outro status:
 * - `mudou`: gravado, com a OS como ficou;
 * - `nada`: o usuário fechou o modal;
 * - `recusada`: transição não permitida (RN-3), sem chamar a API ou com o 409 dela;
 * - `desatualizada`: outra pessoa mudou o status antes (RN-5); a tela recarrega;
 * - `falha`: rede ou servidor (CA-18).
 */
export type Desfecho =
  | { tipo: 'mudou'; os: OrdemDeServico }
  | { tipo: 'nada' }
  | { tipo: 'recusada' | 'desatualizada' | 'falha'; mensagem: string };

/**
 * As ações sobre a OS (demanda 024b), as mesmas pelo arrastar do kanban e pelos botões do detalhe:
 * confere a transição na tela (nada é enviado quando ela não é permitida), abre o modal quando a
 * transição pede dados (concluir, cancelar, reabrir), chama a API e mostra o aviso. A 024c e a 016c
 * podem usar {@link mudou} para saber que uma OS mudou.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDaOs {
  private readonly dialogo = inject(Dialog);
  private readonly servico = inject(ManutencaoService);
  private readonly avisos = inject(AvisosService);

  private readonly ultima = signal<OrdemDeServico | null>(null);
  private readonly recargas = signal(0);

  /** A última OS que mudou por aqui, como ficou: o kanban troca o cartão sem pedir a lista de novo. */
  readonly mudou = this.ultima.asReadonly();
  /** Conta as vezes em que a tela ficou desatualizada (RN-5): o kanban recarrega a lista. */
  readonly desatualizou = this.recargas.asReadonly();

  async levar(os: OrdemDeServico, para: StatusDaOs): Promise<Desfecho> {
    const recusa = recusaDaTransicao(os.status, para);
    if (recusa) {
      return { tipo: 'recusada', mensagem: recusa };
    }
    if (para === 'concluida') {
      return this.concluir(os);
    }
    if (para === 'cancelada' || os.status === 'concluida') {
      return this.comMotivo(os, para === 'cancelada' ? 'cancelar' : 'reabrir');
    }
    try {
      const movida = await firstValueFrom(this.servico.mover(os.id, os.status, para));
      this.avisos.mostrar({ texto: `${os.numero} movida para ${ROTULO_DO_STATUS[para]}.` });
      return this.registrar(movida);
    } catch (e) {
      return this.erro(e as HttpErrorResponse);
    }
  }

  private async concluir(os: OrdemDeServico): Promise<Desfecho> {
    let detalhe = os;
    if (os.itensDoPlano == null) {
      // O cartão do kanban não traz os itens do plano: o modal precisa deles (RN-7).
      try {
        detalhe = await firstValueFrom(this.servico.buscar(os.id));
      } catch (e) {
        return this.erro(e as HttpErrorResponse);
      }
      if (detalhe.status !== os.status) {
        return this.desatualizada(detalhe);
      }
    }
    const ref = this.dialogo.open<FimDoModal, OrdemDeServico>(ModalConcluirOs, {
      data: detalhe,
      ariaLabelledBy: 'mv-titulo-concluir',
      backdropClass: 'mv-veu-modal-claro',
    });
    const fim = await firstValueFrom(ref.closed);
    if (fim?.tipo === 'concluida') {
      this.avisos.mostrar({ texto: avisoDaConclusao(fim.resultado) });
      return this.registrar(fim.resultado.os);
    }
    return this.fimSemMudanca(fim);
  }

  private async comMotivo(os: OrdemDeServico, modo: 'cancelar' | 'reabrir'): Promise<Desfecho> {
    const ref = this.dialogo.open<FimDoModal, DadosDoModalDeMotivo>(ModalMotivoOs, {
      data: { modo, os },
      ariaLabelledBy: 'mv-titulo-motivo',
      backdropClass: 'mv-veu-modal-claro',
    });
    const fim = await firstValueFrom(ref.closed);
    if (fim?.tipo === 'alterada') {
      this.avisos.mostrar({
        texto:
          modo === 'cancelar'
            ? `${os.numero} cancelada.`
            : `${os.numero} reaberta como retrabalho.`,
      });
      return this.registrar(fim.os);
    }
    return this.fimSemMudanca(fim);
  }

  private fimSemMudanca(fim: FimDoModal | undefined): Desfecho {
    if (fim?.tipo === 'conflito') {
      if (fim.desatualizada) {
        this.recargas.update((n) => n + 1);
        return { tipo: 'desatualizada', mensagem: fim.mensagem };
      }
      return { tipo: 'recusada', mensagem: fim.mensagem };
    }
    return { tipo: 'nada' };
  }

  private registrar(os: OrdemDeServico): Desfecho {
    this.ultima.set(os);
    return { tipo: 'mudou', os };
  }

  private desatualizada(atual: OrdemDeServico): Desfecho {
    this.recargas.update((n) => n + 1);
    return {
      tipo: 'desatualizada',
      mensagem: `Esta OS mudou de status enquanto você olhava (agora: ${ROTULO_DO_STATUS[atual.status]}). O quadro foi atualizado.`,
    };
  }

  private erro(e: HttpErrorResponse): Desfecho {
    const problema = problemaDaApi(e);
    if (e.status === 409 && problema.titulo) {
      if (problema.statusAtual) {
        this.recargas.update((n) => n + 1);
        return { tipo: 'desatualizada', mensagem: problema.titulo };
      }
      return { tipo: 'recusada', mensagem: problema.titulo };
    }
    if ((e.status === 403 || e.status === 404 || e.status === 422) && problema.titulo) {
      return { tipo: 'falha', mensagem: problema.titulo };
    }
    return { tipo: 'falha', mensagem: FALHA_AO_MUDAR };
  }
}
