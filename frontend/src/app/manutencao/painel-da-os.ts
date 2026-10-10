import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DO_STATUS,
  ROTULO_DO_TIPO_DA_OS,
  quando,
  textoDoParado,
} from './manutencao';

/** O que ainda não existe no detalhe, sem número (plano acelerado: nada de dado inventado). */
const EM_BREVE = ['Fotos', 'Peças', 'Custos', 'Histórico da OS'];

/**
 * Detalhe da OS no painel lateral (024), na rota `/manutencao/os/:id`, sobre o kanban, ou na rota
 * `/cadastros/onibus/:id/os/:os`, sobre a ficha do ônibus, para onde volta ao fechar. O endereço
 * abre direto numa aba nova (CA-2). Só leitura: a origem é texto, sem link (RN-5). Fecha com
 * "Fechar", Esc ou clique fora, mantendo a aba e os filtros.
 */
@Component({
  selector: 'mv-painel-da-os',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-os.html',
  styleUrls: ['../viagens/painel-da-viagem.scss', './manutencao.scss'],
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaOs implements OnInit {
  private readonly servico = inject(ManutencaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly os = signal<OrdemDeServico | null>(null);
  protected readonly emBreve = EM_BREVE;
  protected readonly rotuloDoStatus = ROTULO_DO_STATUS;
  protected readonly rotuloDoTipo = ROTULO_DO_TIPO_DA_OS;
  protected readonly quando = quando;
  protected readonly textoDoParado = textoDoParado;
  private id = '';

  ngOnInit(): void {
    this.rota.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      this.id = p.get('os') ?? p.get('id') ?? '';
      this.carregar();
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id).subscribe({
      next: (os) => {
        this.os.set(os);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 || e.status === 400 ? 'nao-encontrada' : 'erro'),
    });
  }

  protected fechar(): void {
    const ficha = this.rota.snapshot.data['voltaParaAFicha']
      ? this.rota.parent?.snapshot.paramMap.get('id')
      : null;
    if (ficha) {
      void this.router.navigate(['/cadastros/onibus', ficha], { queryParamsHandling: 'preserve' });
      return;
    }
    void this.router.navigate(['/manutencao'], { queryParamsHandling: 'preserve' });
  }
}
