import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  Viagem,
  ViagensService,
  statusNaTela,
  textoDaData,
  textoDoKm,
  textoDosPassageiros,
} from './viagem';

/** O que ainda não existe no detalhe, sem número (plano acelerado: nada de dado inventado). */
const EM_BREVE = [
  'Lista de passageiros',
  'Checklist',
  'Ocorrências',
  'Mapa',
  'Histórico de alterações',
];

/**
 * Detalhe da viagem no painel lateral (018a), na rota `/viagens/:id`, sobre a lista: cabeçalho com
 * nº, data, status, atraso e "Extra"; contrato, linha, turno e sentido; horários; ônibus e
 * motorista; trechos; passageiros; km; observação e motivo; pontos da linha em ordem; e o que vem
 * depois como "Em breve". Fecha com "Fechar", Esc ou clique fora, mantendo os filtros da lista.
 */
@Component({
  selector: 'mv-painel-da-viagem',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-viagem.html',
  styleUrl: './painel-da-viagem.scss',
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaViagem implements OnInit {
  private readonly servico = inject(ViagensService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly viagem = signal<Viagem | null>(null);
  protected readonly emBreve = EM_BREVE;
  protected readonly statusNaTela = statusNaTela;
  protected readonly textoDaData = textoDaData;
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDosPassageiros = textoDosPassageiros;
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
      next: (v) => {
        this.viagem.set(v);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 || e.status === 400 ? 'nao-encontrada' : 'erro'),
    });
  }

  protected fechar(): void {
    void this.router.navigate(['/viagens'], { queryParamsHandling: 'preserve' });
  }
}
