import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { ItemDoPlano, ManutencaoDoOnibus, podeGerarOs, textoDoACada } from '../manutencao/manutencao';
import { ProblemaDoOnibus } from './problemas-do-onibus';
import {
  ItemDaAba,
  itensDeAgora,
  itensDoHistorico,
  resumoDoTitulo,
  seloDoPrazo,
  totalDoHistorico,
} from './problemas-e-consertos';

type Estado = 'carregando' | 'pronto' | 'erro';

/**
 * A aba "Problemas e consertos" da ficha do ônibus (demanda 042, RN-10 a RN-16), no desenho do design
 * (Ficha-nova): "Agora", "Preventivas" e "Histórico dos últimos 90 dias". A ficha carrega as duas rotas (os
 * problemas e a manutenção do ônibus) e passa o estado de cada uma; se uma falha, só a seção que depende
 * dela mostra o erro. Cada OS abre sobre a ficha (`/onibus/:id/os/:os`) e volta para `?aba=problemas`.
 */
@Component({
  selector: 'mv-aba-problemas-e-consertos',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './aba-problemas-e-consertos.html',
  styleUrl: './aba-problemas-e-consertos.scss',
})
export class AbaProblemasEConsertos {
  readonly onibus = input.required<string>();
  readonly estadoDosProblemas = input.required<Estado>();
  readonly problemas = input<readonly ProblemaDoOnibus[] | null>(null);
  readonly estadoDaManutencao = input.required<Estado>();
  readonly manutencao = input<ManutencaoDoOnibus | null>(null);
  /** Quem abre OS (024c RN-11) vê "Gerar OS" e o link da OS do plano. */
  readonly podeMexer = input(false);
  readonly tentarProblemas = output<void>();
  readonly tentarManutencao = output<void>();

  private readonly router = inject(Router);
  private readonly acoes = inject(AcoesDaOs);
  private readonly relogio = inject(Relogio);

  protected readonly textoDoACada = textoDoACada;
  protected readonly seloDoPrazo = seloDoPrazo;
  protected readonly podeGerarOs = podeGerarOs;

  /** Sem a manutenção (falhou ou carregando), os problemas aparecem sem a faixa do conserto (RN-16). */
  private readonly manutencaoPronta = computed(() =>
    this.estadoDaManutencao() === 'pronto' ? this.manutencao() : null,
  );

  /** "Agora" e o histórico esperam as duas rotas; o erro é o dos problemas (RN-16). */
  protected readonly estadoDosProblemasEConsertos = computed<Estado>(() => {
    if (this.estadoDosProblemas() === 'erro') {
      return 'erro';
    }
    return this.estadoDosProblemas() === 'carregando' || this.estadoDaManutencao() === 'carregando'
      ? 'carregando'
      : 'pronto';
  });

  protected readonly resumo = computed(() => {
    const m = this.manutencaoPronta();
    return m ? resumoDoTitulo(m) : null;
  });

  protected readonly agora = computed(() => itensDeAgora(this.problemas() ?? [], this.manutencaoPronta()));

  protected readonly historico = computed(() =>
    itensDoHistorico(this.problemas() ?? [], this.manutencaoPronta(), this.relogio.agora()),
  );

  protected readonly totalDoHistorico = computed(() =>
    totalDoHistorico(this.manutencaoPronta(), this.relogio.agora()),
  );

  /** A barra cheia na vencida (037c, RN-5). */
  protected largura(p: ItemDoPlano): number {
    return p.situacao === 'vencida' ? 100 : Math.max(2, Math.min(100, p.progresso));
  }

  /** Abre a OS sobre a ficha; ao fechar, volta para "Problemas e consertos" (RN-15). */
  protected abrirOs(os: { id: string }): void {
    void this.router.navigate(['/onibus', this.onibus(), 'os', os.id], { queryParams: { aba: 'problemas' } });
  }

  /** A linha do histórico abre a OS, a ocorrência ou o aviso (RN-14). */
  protected abrirLinha(item: ItemDaAba): void {
    if (item.os) {
      this.abrirOs(item.os);
    } else if (item.rota) {
      void this.router.navigate(item.rota);
    }
  }

  protected tentar(qual: 'problemas' | 'manutencao'): void {
    if (qual === 'problemas') {
      this.tentarProblemas.emit();
    } else {
      this.tentarManutencao.emit();
    }
  }

  /** "Gerar OS" na linha do plano (024c RN-4). */
  protected gerarOs(item: ItemDoPlano): void {
    void this.acoes.abrirNova({ item });
  }
}
