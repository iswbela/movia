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

import type { Caixa } from './caixa';
import { cabecaDaConta, passosDaConta } from './de-onde-vem';
import { DeOndeVem, FinanceiroService, PainelDoFinanceiro } from './financeiro';

/**
 * A gaveta da conta (demanda 030d; design `Financeiro.dc.html`, `dw.isMov`): o cabeçalho com o valor, o status,
 * a faixa do caixa projetado e a cobrança, e a linha do tempo "De onde vem" (cliente, contrato, medição e
 * valores; na despesa, a categoria). O cabeçalho sai do painel; o "De onde vem" vem da API, com o esqueleto e
 * o erro. Fecha com "×", Esc (tratado na tela) ou clique fora; aberta a partir de outra gaveta, mostra
 * "‹ Voltar".
 */
@Component({
  selector: 'mv-gaveta-da-conta',
  templateUrl: './gaveta-da-conta.html',
  styleUrls: ['./gaveta-do-contrato.scss', './gaveta-da-conta.scss'],
})
export class GavetaDaConta implements OnInit, AfterViewInit {
  private readonly servico = inject(FinanceiroService);

  readonly contaId = input.required<string>();
  readonly painel = input.required<PainelDoFinanceiro>();
  readonly caixa = input<Caixa | null>(null);
  /** Os contratos que a gaveta do contrato sabe abrir (os da rentabilidade carregada). */
  readonly contratosAbriveis = input<ReadonlySet<string>>(new Set());
  readonly podeVoltar = input(false);
  readonly fechar = output<void>();
  readonly voltar = output<void>();
  readonly abrirContrato = output<string>();
  readonly cobrar = output<string>();

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly deOndeVem = signal<DeOndeVem | null>(null);

  private readonly botaoFechar = viewChild<ElementRef<HTMLButtonElement>>('fecharGaveta');

  protected readonly conta = computed(
    () => this.painel().contas.find((c) => c.id === this.contaId()) ?? null,
  );
  protected readonly cabeca = computed(() => {
    const c = this.conta();
    return c ? cabecaDaConta(c, this.painel(), this.caixa()) : null;
  });
  protected readonly passos = computed(() => {
    const c = this.conta();
    const g = this.deOndeVem();
    return c && g ? passosDaConta(c, this.painel(), g, this.contratosAbriveis()) : [];
  });

  ngOnInit(): void {
    this.carregar();
  }

  ngAfterViewInit(): void {
    this.botaoFechar()?.nativeElement.focus();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.deOndeVem(this.contaId()).subscribe({
      next: (g) => {
        this.deOndeVem.set(g);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }
}
