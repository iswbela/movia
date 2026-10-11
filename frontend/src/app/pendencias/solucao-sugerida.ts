import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Escolhas, Mensagem, Solucao } from './solucao';

/**
 * A "Solução sugerida" (016c, RN-1 a RN-5): as viagens afetadas hoje, a viagem em andamento sem troca, o
 * conserto rápido, o substituto da 015b com o motivo e as opções, cada uma com a prévia do que vai
 * acontecer. Usada no fechamento do "Avisar um problema" e no modal aberto pelo painel do aviso. Quem
 * chama guarda o que está marcado: o componente só mostra e avisa a mudança.
 */
@Component({
  selector: 'mv-solucao-sugerida',
  imports: [RouterLink],
  templateUrl: './solucao-sugerida.html',
  styleUrl: './solucao-sugerida.scss',
})
export class SolucaoSugerida {
  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly solucao = input<Solucao | null>(null);
  readonly escolhas = input.required<Escolhas>();
  readonly mudou = output<Escolhas>();
  readonly tentarDeNovo = output<void>();

  /** "Trocar" desmarcado leva junto os avisos, que dependem da troca. */
  protected marcar(opcao: keyof Escolhas, evento: Event): void {
    const marcada = (evento.target as HTMLInputElement).checked;
    const nova = { ...this.escolhas(), [opcao]: marcada };
    if (opcao === 'trocar' && !marcada) {
      nova.avisarMotoristas = false;
      nova.avisarCliente = false;
    }
    this.mudou.emit(nova);
  }

  protected linhas(m: Mensagem): string[] {
    return m.texto.split('\n');
  }
}
