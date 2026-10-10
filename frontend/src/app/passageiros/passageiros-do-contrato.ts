import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { ContagemDaLinha, PassageirosService, textoDePassageiros } from './passageiro';

/**
 * Aba Passageiros da ficha do contrato (demanda 022): uma linha por linha do contrato, com o total de
 * cada turno e o total geral. Cada linha leva à aba Passageiros da ficha da linha.
 */
@Component({
  selector: 'mv-passageiros-do-contrato',
  templateUrl: './passageiros-do-contrato.html',
  styleUrl: './passageiros.scss',
})
export class PassageirosDoContrato implements OnInit {
  readonly contrato = input.required<string>();

  private readonly servico = inject(PassageirosService);
  private readonly router = inject(Router);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly linhas = signal<ContagemDaLinha[]>([]);

  /** Os turnos do contrato, iguais em todas as linhas dele. */
  protected readonly turnos = computed(() => this.linhas()[0]?.turnos.map((t) => t.turno) ?? []);
  protected readonly totalPorTurno = computed(() =>
    this.turnos().map((_, i) => this.linhas().reduce((soma, l) => soma + l.turnos[i].total, 0)),
  );
  protected readonly total = computed(() => this.linhas().reduce((soma, l) => soma + l.total, 0));
  protected readonly textoDePassageiros = textoDePassageiros;

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.contagemDoContrato(this.contrato()).subscribe({
      next: (lista) => {
        this.linhas.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected abrir(linha: ContagemDaLinha): void {
    void this.router.navigate(['/cadastros/linhas', linha.linhaId], {
      queryParams: { aba: 'passageiros' },
    });
  }
}
