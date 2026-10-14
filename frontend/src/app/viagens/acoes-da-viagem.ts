import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { diaEMes } from './contas-da-lista';
import { avisoDoCancelamento, destinoDaNova, diaCurto } from './formulario-no-design';
import { AcaoDoModal, DadosDoModal, ModalDaViagem, ResultadoDoModal } from './modal-da-viagem';
import { PainelDeCorrecao, ResultadoDaCorrecao } from './painel-de-correcao';
import {
  DadosDoPainelDeEdicao,
  PainelDeEdicao,
  ResultadoDoPainelDeEdicao,
} from './painel-de-edicao';
import { AcoesDaViagem, ResumoDaViagem, Viagem, ViagensService } from './viagem';

/**
 * Ações nas viagens (018b e 018d), a partir do painel da viagem: buscam o aviso de medição quando a regra
 * pede (RN-15), abrem o modal ou o painel, mostram o aviso no rodapé com os textos do design (032b) e avisam
 * a lista e o painel pelo sinal {@link mudou}, para recarregarem.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDasViagens {
  private readonly dialogo = inject(Dialog);
  private readonly servico = inject(ViagensService);
  private readonly avisos = inject(AvisosService);
  private readonly overlay = inject(Overlay);
  private readonly relogio = inject(Relogio);
  private readonly router = inject(Router);

  /** Cresce a cada ação gravada (inclusive o "Desfazer"). */
  readonly mudou = signal(0);

  /**
   * A viagem que a lista destaca em verde-claro, na página dela, até a próxima troca de filtro ou de
   * página (032a, RN-21). Liga depois de criar (032b, RN-12).
   */
  readonly destaque = signal<string | null>(null);

  // --- criar, editar e corrigir (018d) ---

  /**
   * "Nova viagem" (032b, RN-12): ao salvar, a lista vai para a aba e o período da data, sem filtros, com a
   * nova destacada, e o aviso "✓ Viagem 053 marcada para qua 07/10" com "Desfazer", que exclui a viagem.
   */
  async nova(): Promise<boolean> {
    const r = await this.abrirPainel({ modo: 'nova' });
    if (r?.tipo !== 'criada') {
      return false;
    }
    const hoje = diaEmSaoPaulo(this.relogio.agora());
    const destino = destinoDaNova(r.data, hoje);
    const parametros: Record<string, string> = { aba: destino.aba };
    for (const chave of ['periodo', 'de', 'ate'] as const) {
      const valor = destino[chave];
      if (valor) {
        parametros[chave] = valor;
      }
    }
    await this.router.navigate(['/viagens'], { queryParams: parametros });
    this.destaque.set(r.id);
    this.mudou.update((n) => n + 1);
    this.avisos.mostrar({
      texto: `✓ Viagem ${r.numero} marcada para ${diaCurto(r.data)}${r.data === hoje ? ' · já aparece na Escala' : ''}`,
      acao: {
        rotulo: 'Desfazer',
        forte: true,
        executar: () => this.desfazerCriacao(r.id, r.numero),
      },
    });
    return true;
  }

  /** "Editar" na marcada (018d, RN-6): "✓ Viagem 037 alterada · 1 mudança · entra no histórico". */
  async editar(v: Viagem): Promise<boolean> {
    const r = await this.abrirPainel({ modo: 'editar', viagem: v });
    if (r?.tipo !== 'editada' || !r.mudou) {
      return false;
    }
    const n = r.mudancas;
    this.avisos.mostrar({
      texto: `✓ Viagem ${r.numero} alterada · ${n} ${n === 1 ? 'mudança' : 'mudanças'} · entra no histórico`,
    });
    this.mudou.update((x) => x + 1);
    return true;
  }

  /** "Editar" na concluída abre "Corrigir" (018d, RN-8; 032b, RN-8 e RN-14). */
  async corrigir(v: Viagem): Promise<boolean> {
    const ref = this.dialogo.open<ResultadoDaCorrecao, Viagem>(PainelDeCorrecao, {
      data: v,
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(560px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    const r = await firstValueFrom(ref.closed);
    if (!r?.mudou) {
      return false;
    }
    this.avisos.mostrar({
      texto: `✓ Correção salva na viagem ${v.resumo.numero} · entra no histórico`,
    });
    this.mudou.update((x) => x + 1);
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
        width: 'min(600px, 100vw)',
        height: '100vh',
        backdropClass: 'mv-veu-painel',
      },
    );
    return firstValueFrom(ref.closed);
  }

  private desfazerCriacao(id: string, numero: string): void {
    this.servico.excluir(id, null, false).subscribe({
      next: () => {
        this.mudou.update((n) => n + 1);
        this.avisos.mostrar({ texto: 'Desfeito.', duracaoMs: 3000 });
      },
      error: () =>
        this.avisos.mostrar({
          texto: `Não foi possível desfazer a criação da viagem ${numero}. Tente de novo.`,
        }),
    });
  }

  // --- cancelar, não realizada e excluir (018b) ---

  /** RN-16: "Viagem 053 cancelada · cliente cancelou · continua na lista", com "Desfazer". */
  async cancelar(v: ResumoDaViagem): Promise<boolean> {
    const r = await this.abrir('cancelar', v, null);
    if (r?.tipo !== 'feito') {
      return false;
    }
    this.avisos.mostrar({
      texto: avisoDoCancelamento(v.numero, r.motivo ?? ''),
      acao: { rotulo: 'Desfazer', forte: true, executar: () => this.desfazer(v) },
    });
    return true;
  }

  /** RN-19: "Viagem 015 marcada como não realizada · continua na medição como falta". */
  async naoRealizada(v: ResumoDaViagem): Promise<boolean> {
    const aviso = await this.aviso(v);
    if (aviso === undefined) {
      return false;
    }
    const r = await this.abrir('nao-realizada', v, aviso);
    if (r?.tipo !== 'feito') {
      return false;
    }
    this.avisos.mostrar({
      texto: `Viagem ${v.numero} marcada como não realizada · continua na medição como falta`,
    });
    return true;
  }

  /** {@code acoes} decide entre a marcada (RN-17) e a que já aconteceu (RN-18, com a troca do CA-14). */
  async excluir(v: ResumoDaViagem, acoes: AcoesDaViagem): Promise<boolean> {
    if (!acoes.excluir) {
      return false;
    }
    const aviso = await this.aviso(v);
    if (aviso === undefined) {
      return false;
    }
    const marcada = acoes.excluir === 'marcada';
    const ref = this.dialogo.open<ResultadoDoModal, DadosDoModal>(ModalDaViagem, {
      data: {
        acao: marcada ? 'excluir-marcada' : 'excluir',
        viagem: v,
        aviso,
        podeMarcarNaoRealizada: acoes.naoRealizada,
      },
      ariaLabelledBy: 'mv-titulo-acao-viagem',
      backdropClass: 'mv-veu-modal-claro',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (resultado?.tipo === 'trocar') {
      await this.naoRealizada(v);
      return false;
    }
    if (resultado?.tipo !== 'feito') {
      return false;
    }
    const dia = diaEMes(v.data);
    this.avisos.mostrar({
      texto: marcada
        ? `Viagem ${v.numero} de ${dia} excluída`
        : `Viagem ${v.numero} de ${dia} excluída · registrada no histórico`,
    });
    this.mudou.update((n) => n + 1);
    return true;
  }

  private async abrir(
    acao: AcaoDoModal,
    v: ResumoDaViagem,
    aviso: string | null,
  ): Promise<ResultadoDoModal | undefined> {
    const ref = this.dialogo.open<ResultadoDoModal, DadosDoModal>(ModalDaViagem, {
      data: { acao, viagem: v, aviso },
      ariaLabelledBy: 'mv-titulo-acao-viagem',
      backdropClass: 'mv-veu-modal-claro',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (resultado?.tipo === 'feito') {
      this.mudou.update((n) => n + 1);
    }
    return resultado;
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

  /** "Desfazer" do cancelamento: a viagem volta a programada, e o aviso passa a "Desfeito." por 3 s. */
  private desfazer(v: ResumoDaViagem): void {
    this.servico.desfazerCancelamento(v.id).subscribe({
      next: () => {
        this.mudou.update((n) => n + 1);
        this.avisos.mostrar({ texto: 'Desfeito.', duracaoMs: 3000 });
      },
      error: () =>
        this.avisos.mostrar({
          texto: `Não foi possível desfazer o cancelamento da viagem ${v.numero}. Tente de novo.`,
        }),
    });
  }
}
