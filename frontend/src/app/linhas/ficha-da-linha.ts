import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { podeVerContratos } from '../contratos/contrato';
import { SessaoService } from '../nucleo/sessao';
import { Linha, LinhasService, textoDaDuracao, textoDoKm } from './linha';

/**
 * Ficha da linha, só para ver (demanda 014b): contrato, pontos de embarque na ordem do trajeto e a
 * escala padrão de cada turno (ônibus e motorista).
 */
@Component({
  selector: 'mv-ficha-da-linha',
  imports: [SemPermissao, RouterLink],
  templateUrl: './ficha-da-linha.html',
  styleUrls: ['../frota/ficha-do-onibus.scss', '../contratos/contratos.scss', './linhas.scss'],
})
export class FichaDaLinha implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly servico = inject(LinhasService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly linha = signal<Linha | null>(null);
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDaDuracao = textoDaDuracao;

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id()).subscribe({
      next: (l) => {
        this.linha.set(l);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  protected abrirContrato(contratoId: string): void {
    void this.router.navigate(['/cadastros/clientes', contratoId], {
      queryParams: { aba: 'linhas' },
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/cadastros/linhas']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
