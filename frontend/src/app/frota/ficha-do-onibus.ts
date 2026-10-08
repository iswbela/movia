import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import {
  EntradaDoHistorico,
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  data,
  autorDaEntrada,
  dataEHora,
  idade,
  linhasDaEntrada,
  textoDaIdade,
  textoDoKm,
} from './onibus';

/**
 * Ficha do ônibus (demanda 006): dados, situação, ações conforme o perfil e o "Histórico de
 * alterações". Sem abas nem fotos nesta fase: só o que o sistema já sabe de verdade.
 */
@Component({
  selector: 'mv-ficha-do-onibus',
  imports: [CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './ficha-do-onibus.html',
  styleUrl: './ficha-do-onibus.scss',
})
export class FichaDoOnibus implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly servico = inject(OnibusService);
  private readonly acoes = inject(AcoesDoOnibus);
  private readonly router = inject(Router);
  private readonly anoAtual = inject(Relogio).anoAtual();
  protected readonly podeAdministrar = inject(SessaoService).podeAdministrar;

  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>('carregando');
  protected readonly onibus = signal<Onibus | null>(null);
  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;

  protected readonly dataEHora = dataEHora;
  protected readonly autorDaEntrada = autorDaEntrada;
  protected readonly linhasDaEntrada = linhasDaEntrada;

  protected readonly resumo = computed(() => {
    const o = this.onibus();
    if (!o) {
      return null;
    }
    const anos = textoDaIdade(idade(o.ano, this.anoAtual));
    const partes = [`${o.ano} (${anos})`, `${o.lugares} lugares`];
    if (o.kmAtual != null) {
      partes.push(`${textoDoKm(o.kmAtual)} km`);
    }
    return {
      tipo: `${ROTULO_DO_TIPO[o.tipo]} · ${o.modelo}${o.carroceria ? ' / ' + o.carroceria : ''}`,
      linha: partes.join(' · '),
      situacao: o.ativo
        ? 'Na frota. A situação do dia (pronto para rodar, em viagem, na oficina ou parado por documento) vai aparecer aqui quando documentos e manutenção estiverem no sistema.'
        : `Desativado em ${o.desativadoEm ? data(o.desativadoEm) : '—'} — ${o.motivoDesativacao ?? ''}. Saiu da escala; a ficha e o histórico continuam aqui.`,
      dados: [
        { rotulo: 'Tipo', valor: ROTULO_DO_TIPO[o.tipo] },
        { rotulo: 'Modelo', valor: o.modelo },
        { rotulo: 'Carroceria', valor: o.carroceria || '—' },
        { rotulo: 'Ano', valor: `${o.ano} · ${anos}` },
        { rotulo: 'Lugares', valor: String(o.lugares) },
        { rotulo: 'Ar-condicionado', valor: o.arCondicionado ? 'Com' : 'Sem' },
        { rotulo: 'Acessibilidade', valor: o.acessibilidade ? 'Com elevador' : 'Sem elevador' },
        { rotulo: 'Km atual', valor: o.kmAtual != null ? `${textoDoKm(o.kmAtual)} km` : '—' },
      ],
    };
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    if (!this.onibus()) {
      this.estado.set('carregando');
    }
    this.servico.buscar(this.id()).subscribe({
      next: (o) => {
        this.onibus.set(o);
        this.estado.set('pronto');
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  protected recarregarHistorico(): void {
    this.paginaDoHistorico = 0;
    this.historico.set([]);
    this.carregarHistorico();
  }

  protected verMaisAntigas(): void {
    this.paginaDoHistorico++;
    this.carregarHistorico();
  }

  private carregarHistorico(): void {
    this.estadoDoHistorico.set('carregando');
    this.servico.historico(this.id(), this.paginaDoHistorico).subscribe({
      next: (p) => {
        this.historico.set([...this.historico(), ...p.itens]);
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/cadastros/onibus']);
  }

  protected async editar(): Promise<void> {
    const o = this.onibus();
    if (!o) {
      return;
    }
    const frota = await new Promise<Onibus[]>((resolve) =>
      this.servico.listar().subscribe({ next: resolve, error: () => resolve([o]) }),
    );
    if (await this.acoes.editar(o, frota)) {
      this.carregar();
    }
  }

  protected async desativar(): Promise<void> {
    const o = this.onibus();
    if (o && (await this.acoes.desativar(o))) {
      this.carregar();
    }
  }

  protected async reativar(): Promise<void> {
    const o = this.onibus();
    if (o && (await this.acoes.reativar(o))) {
      this.carregar();
    }
  }
}
