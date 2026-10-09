import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { reais } from '../contratos/contrato';
import { rotuloDaCompetencia } from '../medicoes/medicao';
import { SessaoService } from '../nucleo/sessao';
import {
  RentabilidadeService,
  TabelaDeRentabilidade,
  custoDosMotoristas,
  emPrejuizo,
  percentualComSinal,
  podeVerRentabilidade,
  reaisComSinal,
} from './rentabilidade';

/**
 * Rentabilidade por contrato só para ver (demanda 028; PROMPT-DESIGN B1 e §11): por contrato, a receita
 * (o valor da medição, com o link para ela), os custos estimados por categoria e a margem, com a linha de
 * total. A competência fica no endereço (`?competencia=2026-09`); sem ela, a API devolve a do mês
 * anterior. O aviso "Custos estimados — regras de rateio a confirmar" fica sempre visível no topo.
 */
@Component({
  selector: 'mv-tela-de-rentabilidade',
  imports: [RouterLink, SemPermissao],
  templateUrl: './tela-de-rentabilidade.html',
  styleUrls: ['../frota/lista-de-onibus.scss', '../medicoes/medicoes.scss', './rentabilidade.scss'],
})
export class TelaDeRentabilidade implements OnInit {
  private readonly servico = inject(RentabilidadeService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerRentabilidade(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly tabela = signal<TabelaDeRentabilidade | null>(null);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  private readonly competenciaPedida = computed(() => this.parametros().get('competencia'));

  protected readonly competencia = computed(() => this.tabela()?.competencia ?? null);
  /** Os meses que têm custo; o mês aberto entra mesmo sem custo. */
  protected readonly competencias = computed(() => {
    const t = this.tabela();
    if (!t) {
      return [];
    }
    return t.competencias.includes(t.competencia)
      ? t.competencias
      : [t.competencia, ...t.competencias].sort().reverse();
  });

  protected readonly rotuloDaCompetencia = rotuloDaCompetencia;
  protected readonly reais = reais;
  protected readonly reaisComSinal = reaisComSinal;
  protected readonly percentualComSinal = percentualComSinal;
  protected readonly custoDosMotoristas = custoDosMotoristas;
  protected readonly emPrejuizo = emPrejuizo;

  constructor() {
    // Trocar a competência no endereço carrega a tabela de novo.
    effect(() => {
      const pedida = this.competenciaPedida();
      untracked(() => {
        const atual = this.tabela()?.competencia;
        if (this.permitido() && this.estado() !== 'carregando' && pedida && pedida !== atual) {
          this.carregar();
        }
      });
    });
  }

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.tabela(this.competenciaPedida()).subscribe({
      next: (t) => {
        this.tabela.set(t);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected escolherCompetencia(competencia: string): void {
    void this.router.navigate(['/financeiro/rentabilidade'], {
      queryParams: { competencia },
      replaceUrl: true,
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
