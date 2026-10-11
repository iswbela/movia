import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { ROTULO_DO_STATUS, StatusDaOs } from '../manutencao/manutencao';
import {
  Ocorrencia,
  OcorrenciasService,
  rotuloDoTipo,
  seloDaGravidade,
  seloDoStatus,
  textoDoQuando,
} from './ocorrencia';

/**
 * Detalhe da ocorrência no painel lateral (023), na rota `/ocorrencias/:id`, sobre a lista: nº, tipo,
 * gravidade, status, quando e a descrição completa; ônibus, viagem, linha, motorista e OS; quem
 * registrou e o responsável; e o histórico em ordem de tempo. Para a manutenção, a viagem vem sem
 * link e sem o motorista (RN-4). Fecha com "Fechar", Esc ou clique fora, mantendo os filtros.
 */
@Component({
  selector: 'mv-painel-da-ocorrencia',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-ocorrencia.html',
  styleUrls: ['../viagens/painel-da-viagem.scss', './ocorrencias.scss'],
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaOcorrencia implements OnInit {
  private readonly servico = inject(OcorrenciasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly ocorrencia = signal<Ocorrencia | null>(null);
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly seloDaGravidade = seloDaGravidade;
  protected readonly textoDoQuando = textoDoQuando;

  /** "em diagnóstico" (024), depois do número da OS (016c, RN-13). */
  protected statusDaOs(status: string | null | undefined): string {
    return (ROTULO_DO_STATUS[status as StatusDaOs] ?? status ?? '').toLowerCase();
  }
  private id = '';

  ngOnInit(): void {
    this.rota.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      this.id = p.get('id') ?? '';
      this.carregar();
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id).subscribe({
      next: (o) => {
        this.ocorrencia.set(o);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 || e.status === 400 ? 'nao-encontrada' : 'erro'),
    });
  }

  protected fechar(): void {
    void this.router.navigate(['/ocorrencias'], { queryParamsHandling: 'preserve' });
  }
}
