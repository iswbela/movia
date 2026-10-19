import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  ResumoDiarioService,
  ResumoPublico as Resumo,
  Severidade,
  TEXTOS_DO_RESUMO,
} from './resumo-api';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; resumo: Resumo }
  | { tipo: 'expirado' }
  | { tipo: 'invalido' }
  | { tipo: 'erro' };

/**
 * O resumo do dia aberto pelo link público (020, RN-10): sem login, fora da casca, sem nenhuma outra chamada da
 * gestão. Mostra a marca, a empresa, a hora da fotografia, o aviso de desatualizado com "Entrar no Movia" e as
 * partes do resumo; ou "Este link expirou…" (410), "Link inválido." (404) e o erro de conexão com "Tentar de
 * novo" (CA-11).
 */
@Component({
  selector: 'mv-resumo-publico',
  imports: [RouterLink],
  templateUrl: './resumo-publico.html',
  styleUrl: './resumo-publico.scss',
})
export class ResumoPublico {
  private readonly api = inject(ResumoDiarioService);

  /** Do endereço `/resumo/:codigo`. */
  readonly codigo = input.required<string>();

  protected readonly estado = signal<Estado>({ tipo: 'carregando' });
  protected readonly textos = TEXTOS_DO_RESUMO;

  constructor() {
    effect(() => this.abrir(this.codigo()));
  }

  protected tentarDeNovo(): void {
    this.abrir(this.codigo());
  }

  protected icone(severidade: Severidade): 'alerta' | 'info' {
    return severidade === 'BLOQUEANTE' || severidade === 'CRITICO' || severidade === 'ATENCAO'
      ? 'alerta'
      : 'info';
  }

  private abrir(codigo: string): void {
    this.estado.set({ tipo: 'carregando' });
    this.api.abrir(codigo).subscribe({
      next: (resumo) => this.estado.set({ tipo: 'pronto', resumo }),
      error: (erro: HttpErrorResponse) => {
        if (erro.status === 410) {
          this.estado.set({ tipo: 'expirado' });
        } else if (erro.status === 404) {
          this.estado.set({ tipo: 'invalido' });
        } else {
          this.estado.set({ tipo: 'erro' });
        }
      },
    });
  }
}
