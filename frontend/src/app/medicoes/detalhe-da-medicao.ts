import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  Medicao,
  MedicoesService,
  dataBr,
  inteiro,
  linhaTurnoSentido,
  mesPorExtenso,
  podeVerMedicoes,
  resumoDoContrato,
  rotuloDaCompetencia,
  seloDoStatus,
  textoDaFalha,
  textoDaGlosa,
  valorDoItem,
} from './medicao';

/**
 * Detalhe da medição em página (demanda 026; Fluxo4, A10): resumo do contrato, os 5 números, os itens
 * do cálculo com as glosas em vermelho, as viagens com falha (cada uma ligada à viagem) e o histórico.
 * Só para ver: o abono, o PDF e o envio vêm na 026b.
 */
@Component({
  selector: 'mv-detalhe-da-medicao',
  imports: [SemPermissao, RouterLink],
  templateUrl: './detalhe-da-medicao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './medicoes.scss'],
})
export class DetalheDaMedicao {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly servico = inject(MedicoesService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerMedicoes(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly medicao = signal<Medicao | null>(null);

  protected readonly resumoDoContrato = computed(() => {
    const m = this.medicao();
    return m ? resumoDoContrato(m) : '';
  });
  /** "4 não realizadas · 7 atrasos". */
  protected readonly contagemDasFalhas = computed(() => {
    const falhas = this.medicao()?.falhas ?? [];
    const nao = falhas.filter((f) => f.tipo === 'nao_realizada').length;
    const atrasos = falhas.length - nao;
    return `${nao} ${nao === 1 ? 'não realizada' : 'não realizadas'} · ${atrasos} ${
      atrasos === 1 ? 'atraso' : 'atrasos'
    }`;
  });

  protected readonly seloDoStatus = seloDoStatus;
  protected readonly rotuloDaCompetencia = rotuloDaCompetencia;
  protected readonly mesPorExtenso = mesPorExtenso;
  protected readonly inteiro = inteiro;
  protected readonly valorDoItem = valorDoItem;
  protected readonly dataBr = dataBr;
  protected readonly textoDaFalha = textoDaFalha;
  protected readonly textoDaGlosa = textoDaGlosa;
  protected readonly linhaTurnoSentido = linhaTurnoSentido;

  constructor() {
    // Carrega ao abrir e de novo quando o endereço troca de medição (o componente é reaproveitado).
    effect(() => {
      this.id();
      untracked(() => {
        if (this.permitido()) {
          this.carregar();
        }
      });
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id()).subscribe({
      next: (m) => {
        this.medicao.set(m);
        this.estado.set('pronto');
      },
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  protected voltar(): void {
    const m = this.medicao();
    void this.router.navigate(['/financeiro/medicoes'], {
      queryParams: m ? { competencia: m.resumo.competencia } : {},
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
