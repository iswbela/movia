import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  LocalNoMapa,
  OnibusNoMapa,
  corDaSituacao,
  daSituacao,
  iniciais,
  linkDeLigar,
  linkDoWhatsapp,
  minutosEntre,
  rotuloDoTipo,
  telefoneFormatado,
} from './mapa-api';

/**
 * O painel flutuante do ônibus (040, RN-8), como o `busPanel` do design: o topo com a ficha e o selo da
 * situação, o cartão do que ele está fazendo, o motorista com "Ligar" e "Mandar no WhatsApp", o
 * itinerário (em viagem), as próximas viagens de hoje e, no rodapé, a ficha e a escala.
 */
@Component({
  selector: 'mv-painel-do-onibus',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './painel-do-onibus.html',
  styleUrl: './painel-do-mapa.scss',
})
export class PainelDoOnibus {
  readonly onibus = input.required<OnibusNoMapa>();
  /** "06:40": a hora da estimativa. */
  readonly agora = input.required<string>();
  /** O local onde está parado (garagem, portaria ou ponto). */
  readonly local = input<LocalNoMapa | null>(null);
  /** A garagem da empresa: o cartão da oficina e do documento mostra onde ele está. */
  readonly garagem = input<LocalNoMapa | null>(null);
  readonly fechar = output<void>();

  protected readonly telefoneFormatado = telefoneFormatado;
  protected readonly linkDeLigar = linkDeLigar;
  protected readonly linkDoWhatsapp = linkDoWhatsapp;
  protected readonly iniciais = iniciais;

  protected readonly situacao = computed(() => daSituacao(this.onibus().situacao));
  protected readonly cor = computed(() => corDaSituacao(this.onibus().situacao));
  protected readonly corDeFundo = computed(() => corDaSituacao(this.onibus().situacao, 'fundo'));
  protected readonly corDoTexto = computed(() => corDaSituacao(this.onibus().situacao, 'texto'));

  /** "Ônibus · linha 101" ou "Micro · reserva" (em maiúsculas pelo CSS). */
  protected readonly sobretitulo = computed(() => {
    const o = this.onibus();
    return `${rotuloDoTipo(o.tipo)} · ${o.linha ? 'linha ' + o.linha : 'reserva'}`;
  });

  protected readonly parado = computed(
    () => this.onibus().situacao === 'oficina' || this.onibus().situacao === 'documento',
  );

  /** O ponto antes do qual vai a marca "1001 está aqui": o primeiro que ainda não passou. */
  protected readonly indiceDoProximo = computed(
    () => this.onibus().viagem?.itinerario.findIndex((p) => !p.passado) ?? -1,
  );

  protected readonly proximas = computed(() => this.onibus().proximas.slice(0, 4));

  protected readonly minutosParaSair = computed(() => {
    const proxima = this.onibus().proximas[0];
    return proxima ? Math.max(0, minutosEntre(this.agora(), proxima.hora)) : null;
  });

  /** "Garagem Irmãos Lessa · Contagem · pátio e oficina própria"; sem garagem, o aviso. */
  protected readonly ondeFica = computed(() => {
    const g = this.garagem();
    return g
      ? [g.nome, g.descricao].filter(Boolean).join(' · ')
      : 'Local da garagem não cadastrado';
  });
}
