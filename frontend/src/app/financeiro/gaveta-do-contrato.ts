import {
  AfterViewInit,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { ContaDoFinanceiro, FinanceiroService } from './financeiro';
import { Gaveta, Premissas, Rentabilidade, vistaDaGaveta } from './rentabilidade';

/**
 * A gaveta do contrato (demanda 030c, RN-9; design `Financeiro.dc.html`, `dw.isCtr`): cobrança, operação do
 * mês, "Quanto deixa" com as premissas da tela, as notas do cliente e as viagens com desconto ou atraso.
 * Fecha com "×", Esc (tratado na tela, 030d) ou clique fora. Aberta a partir da gaveta da conta, mostra
 * "‹ Voltar"; as notas abrem a gaveta da conta (030d, RN-1). Só leitura.
 */
@Component({
  selector: 'mv-gaveta-do-contrato',
  imports: [RouterLink],
  templateUrl: './gaveta-do-contrato.html',
  styleUrl: './gaveta-do-contrato.scss',
})
export class GavetaDoContrato implements OnInit, AfterViewInit {
  private readonly servico = inject(FinanceiroService);

  readonly contratoId = input.required<string>();
  readonly rentabilidade = input.required<Rentabilidade>();
  /** As premissas da tela (RN-6); nulas sem premissas de referência. */
  readonly premissas = input<Premissas | null>(null);
  readonly contas = input<ContaDoFinanceiro[]>([]);
  readonly hoje = input.required<string>();
  /** Aberta a partir de outra gaveta (030d, RN-1). */
  readonly podeVoltar = input(false);
  readonly fechar = output<void>();
  readonly voltar = output<void>();
  /** Uma nota do cliente: abre a gaveta da conta (030d, RN-1). */
  readonly abrirConta = output<string>();

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly gaveta = signal<Gaveta | null>(null);
  /** A viagem aberta: uma por vez. */
  protected readonly aberta = signal<string | null>(null);

  private readonly botaoFechar = viewChild<ElementRef<HTMLButtonElement>>('fecharGaveta');

  protected readonly vista = computed(() => {
    const g = this.gaveta();
    const r = this.rentabilidade();
    const c = r.contratos.find((x) => x.contratoId === this.contratoId());
    if (!g || !c) return null;
    return vistaDaGaveta(g, c, this.premissas(), r.premissas, this.contas(), this.hoje());
  });

  ngOnInit(): void {
    this.carregar();
  }

  ngAfterViewInit(): void {
    this.botaoFechar()?.nativeElement.focus();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.gaveta(this.contratoId()).subscribe({
      next: (g) => {
        this.gaveta.set(g);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected alternar(viagemId: string): void {
    this.aberta.set(this.aberta() === viagemId ? null : viagemId);
  }
}
