import { Component, OnInit, computed, inject, input, signal } from '@angular/core';

import { normalizar } from '../compartilhado/texto';
import { Passageiro, PassageirosService, textoDePassageiros } from './passageiro';

/**
 * Aba Passageiros da ficha da linha (demanda 022): filtro por turno com a contagem, busca por nome ou
 * matrícula e a tabela com o ponto de embarque. Só nome, matrícula e ponto (RN-2, LGPD).
 */
@Component({
  selector: 'mv-passageiros-da-linha',
  templateUrl: './passageiros-da-linha.html',
  styleUrl: './passageiros.scss',
})
export class PassageirosDaLinha implements OnInit {
  readonly linha = input.required<string>();

  private readonly servico = inject(PassageirosService);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly passageiros = signal<Passageiro[]>([]);
  /** Código do turno, ou null para todos. */
  protected readonly turno = signal<string | null>(null);
  protected readonly busca = signal('');

  /** Os turnos na ordem em que vêm da API (a do contrato), com a contagem de cada um. */
  protected readonly turnos = computed(() => {
    const contagem = new Map<string, number>();
    for (const p of this.passageiros()) {
      contagem.set(p.turno, (contagem.get(p.turno) ?? 0) + 1);
    }
    return [...contagem].map(([codigo, total]) => ({ codigo, total }));
  });

  protected readonly total = computed(() => this.passageiros().length);

  protected readonly filtrados = computed(() => {
    const turno = this.turno();
    const termo = normalizar(this.busca());
    return this.passageiros().filter(
      (p) =>
        (turno === null || p.turno === turno) &&
        (!termo || normalizar(p.nome).includes(termo) || p.matricula.includes(termo)),
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    return n === this.total()
      ? textoDePassageiros(n)
      : `${textoDePassageiros(n)} de ${this.total()}`;
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.daLinha(this.linha()).subscribe({
      next: (lista) => {
        this.passageiros.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected limpar(): void {
    this.busca.set('');
    this.turno.set(null);
  }
}
