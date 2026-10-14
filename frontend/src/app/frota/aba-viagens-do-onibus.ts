import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { LinhaDaViagem, linhaDaViagem, textoSemViagens } from './ficha';
import { Onibus, OnibusService, ViagemDoOnibus, ViagensDoOnibus } from './onibus';

/**
 * A aba Viagens da ficha do ônibus (demanda 037b, RN-10 a RN-12): "Últimas viagens" e "Próximas viagens",
 * até 8 cada, com o link para Viagens. Carrega à parte: se falhar, só a aba mostra o erro.
 */
@Component({
  selector: 'mv-aba-viagens-do-onibus',
  imports: [RouterLink],
  templateUrl: './aba-viagens-do-onibus.html',
  styleUrl: './aba-viagens-do-onibus.scss',
})
export class AbaViagensDoOnibus implements OnInit {
  readonly onibus = input.required<Onibus>();

  private readonly servico = inject(OnibusService);
  private readonly relogio = inject(Relogio);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly viagens = signal<ViagensDoOnibus | null>(null);

  protected readonly grupos = computed(() => {
    const v = this.viagens();
    if (!v) {
      return [];
    }
    const hoje = diaEmSaoPaulo(this.relogio.agora());
    const linhas = (lista: ViagemDoOnibus[]): LinhaDaViagem[] => lista.map((x) => linhaDaViagem(x, hoje));
    return [
      { titulo: 'Últimas viagens', linhas: linhas(v.ultimas) },
      { titulo: 'Próximas viagens', linhas: linhas(v.proximas) },
    ];
  });

  protected readonly vazio = computed(() => textoSemViagens(this.onibus()));

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.viagens(this.onibus().id).subscribe({
      next: (v) => {
        this.viagens.set(v);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }
}
