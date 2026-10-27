import { HttpErrorResponse } from '@angular/common/http';
import { AfterViewInit, Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';

import { PontoService, ResultadoDaImportacao, milhar } from './ponto-api';

type Etapa = 'escolher' | 'lendo' | 'previa' | 'importando' | 'feito';

const SEM_CONEXAO = 'Não foi possível ler o arquivo agora. Verifique sua conexão e tente de novo.';

/**
 * O modal "Importar arquivo do relógio" (demanda 047a, CA-1, CA-2 e CA-9): escolher ou arrastar o AFD, ver a prévia
 * (novas, repetidas e CPFs não reconhecidos, sem gravar nada) e importar. Depois de importar, o resumo fica na tela e
 * a lista do mês é recarregada por quem abriu.
 */
@Component({
  selector: 'mv-modal-de-importacao-do-ponto',
  templateUrl: './modal-de-importacao.html',
  styleUrl: './ponto.scss',
})
export class ModalDeImportacaoDoPonto implements AfterViewInit {
  private readonly servico = inject(PontoService);

  readonly fechar = output<void>();
  readonly importou = output<ResultadoDaImportacao>();

  protected readonly etapa = signal<Etapa>('escolher');
  protected readonly erro = signal<string | null>(null);
  protected readonly resultado = signal<ResultadoDaImportacao | null>(null);
  protected readonly arrastando = signal(false);
  private arquivo: File | null = null;

  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly milhar = milhar;

  ngAfterViewInit(): void {
    this.titulo()?.nativeElement.focus();
  }

  protected escolheu(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const arquivo = entrada.files?.[0];
    entrada.value = '';
    if (arquivo) {
      this.ler(arquivo);
    }
  }

  protected soltou(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files?.[0];
    if (arquivo) {
      this.ler(arquivo);
    }
  }

  protected arrastou(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(true);
  }

  private ler(arquivo: File): void {
    this.arquivo = arquivo;
    this.erro.set(null);
    this.etapa.set('lendo');
    this.servico.previa(arquivo).subscribe({
      next: (r) => {
        this.resultado.set(r);
        this.etapa.set('previa');
      },
      error: (e: HttpErrorResponse) => {
        this.erro.set(mensagem(e));
        this.etapa.set('escolher');
      },
    });
  }

  protected importar(): void {
    if (!this.arquivo) {
      return;
    }
    this.etapa.set('importando');
    this.servico.importar(this.arquivo).subscribe({
      next: (r) => {
        this.resultado.set(r);
        this.etapa.set('feito');
        this.importou.emit(r);
      },
      error: (e: HttpErrorResponse) => {
        this.erro.set(mensagem(e));
        this.etapa.set('previa');
      },
    });
  }

  protected outroArquivo(): void {
    this.arquivo = null;
    this.resultado.set(null);
    this.erro.set(null);
    this.etapa.set('escolher');
  }

  /** "2.733 batidas novas · 0 repetidas · 1 CPF não reconhecido (44 batidas)" (CA-1). */
  protected resumo(r: ResultadoDaImportacao): string {
    const partes = [
      `${milhar(r.novas)} ${r.novas === 1 ? 'batida nova' : 'batidas novas'}`,
      `${milhar(r.repetidas)} ${r.repetidas === 1 ? 'repetida' : 'repetidas'}`,
    ];
    const cpfs = r.naoReconhecidos.length;
    partes.push(
      cpfs === 0
        ? '0 não reconhecidas'
        : `${cpfs} ${cpfs === 1 ? 'CPF não reconhecido' : 'CPFs não reconhecidos'} (${milhar(r.naoReconhecidas)} ${
            r.naoReconhecidas === 1 ? 'batida' : 'batidas'
          })`,
    );
    const fechado = r.emMesFechado ?? 0;
    if (fechado > 0) {
      partes.push(`${milhar(fechado)} em mês fechado`);
    }
    return partes.join(' · ');
  }

  protected rotuloDoBotao(r: ResultadoDaImportacao): string {
    if (r.novas === 0) {
      return 'Importar';
    }
    return r.novas === 1 ? 'Importar 1 batida' : `Importar ${milhar(r.novas)} batidas`;
  }
}

function mensagem(e: HttpErrorResponse): string {
  const titulo = (e.error as { title?: string } | null)?.title;
  if ((e.status === 422 || e.status === 400) && titulo) {
    return titulo;
  }
  if (e.status === 413) {
    return 'Use um arquivo AFD de até 10 MB.';
  }
  if (e.status === 403) {
    return 'Seu perfil não pode importar o arquivo do relógio.';
  }
  return SEM_CONEXAO;
}
