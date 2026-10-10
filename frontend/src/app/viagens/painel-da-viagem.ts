import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  OcorrenciasService,
  ResumoDaOcorrencia,
  rotuloDoTipo,
  seloDaGravidade,
  seloDoStatus,
  textoDoQuando,
} from '../ocorrencias/ocorrencia';
import {
  Viagem,
  ViagensService,
  pontosComHorario,
  statusNaTela,
  textoDaData,
  textoDoKm,
  textoDosPassageiros,
} from './viagem';

/** O que ainda não existe no detalhe, sem número (plano acelerado: nada de dado inventado). */
const EM_BREVE = ['Lista de passageiros', 'Checklist', 'Histórico de alterações'];

/**
 * Detalhe da viagem no painel lateral (018a), na rota `/viagens/:id`, sobre a lista: cabeçalho com
 * nº, data, status, atraso e "Extra"; contrato, linha, turno e sentido; horários; ônibus e
 * motorista; trechos; passageiros; km; observação e motivo; pontos da linha com o horário previsto;
 * as ocorrências da viagem (023), com hora e gravidade; e o que vem depois como "Em breve". Fecha com "Fechar", Esc ou clique fora, mantendo os filtros da lista.
 */
@Component({
  selector: 'mv-painel-da-viagem',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-viagem.html',
  styleUrls: ['./painel-da-viagem.scss', '../ocorrencias/ocorrencias.scss'],
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaViagem implements OnInit {
  private readonly servico = inject(ViagensService);
  private readonly ocorrenciasService = inject(OcorrenciasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly viagem = signal<Viagem | null>(null);
  /** As ocorrências da viagem (023); nulo enquanto carrega. */
  protected readonly ocorrencias = signal<ResumoDaOcorrencia[] | null>(null);
  protected readonly erroNasOcorrencias = signal(false);
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly seloDaGravidade = seloDaGravidade;
  protected readonly textoDoQuando = textoDoQuando;
  protected readonly pontosComHorario = pontosComHorario;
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
      this.carregarOcorrencias();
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

  protected carregarOcorrencias(): void {
    this.ocorrencias.set(null);
    this.erroNasOcorrencias.set(false);
    this.ocorrenciasService.daViagem(this.id).subscribe({
      next: (lista) => this.ocorrencias.set(lista),
      error: () => this.erroNasOcorrencias.set(true),
    });
  }

  protected fechar(): void {
    void this.router.navigate(['/viagens'], { queryParamsHandling: 'preserve' });
  }
}
