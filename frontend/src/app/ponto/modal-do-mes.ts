import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  PontoService,
  SituacaoDoMes,
  incompletosNaFrase,
  infracoes,
  nomeDaPlanilha,
  nomeDoAnexo,
  nomeDoMes,
  salvarArquivo,
  tituloDoMes,
} from './ponto-api';

export type AcaoDoMes = 'fechar' | 'reabrir' | 'exportar';

const LIMITE_DO_MOTIVO = 200;
const SEM_CONEXAO = 'Não foi possível concluir agora. Verifique sua conexão e tente de novo.';

/**
 * Os modais da barra do mês do ponto (demanda 047d): "Fechar o mês" (com dia incompleto, a mensagem da RN-1; sem,
 * a confirmação com o aviso das infrações), "Reabrir mês" (motivo obrigatório, RN-3) e "Exportar planilha" (RN-4,
 * com "PREVIA" no nome no mês aberto). Quem abre recarrega o mês quando a situação muda.
 */
@Component({
  selector: 'mv-modal-do-mes',
  templateUrl: './modal-do-mes.html',
  styleUrl: './ponto.scss',
})
export class ModalDoMes implements AfterViewInit {
  private readonly servico = inject(PontoService);

  readonly acao = input.required<AcaoDoMes>();
  /** "2026-09". */
  readonly mes = input.required<string>();
  readonly fechado = input(false);
  readonly incompletos = input(0);
  readonly infracoes = input(0);

  readonly fechar = output<void>();
  readonly mudou = output<SituacaoDoMes>();

  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** A recusa do fechamento pela API (o mês mudou depois de carregado). */
  protected readonly recusa = signal<string | null>(null);
  protected readonly motivo = signal('');

  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly nomeDoMes = computed(() => nomeDoMes(this.mes()));
  protected readonly tituloDoMes = computed(() => tituloDoMes(this.mes()).toLowerCase());
  protected readonly pendente = computed(
    () => this.recusa() ?? (this.incompletos() > 0 ? incompletosNaFrase(this.incompletos()) : null),
  );
  protected readonly arquivo = computed(() => nomeDaPlanilha(this.mes(), this.fechado()));
  protected readonly motivoValido = computed(() => {
    const m = this.motivo().trim();
    return m.length > 0 && m.length <= LIMITE_DO_MOTIVO;
  });
  protected readonly limite = LIMITE_DO_MOTIVO;
  protected readonly textoDasInfracoes = infracoes;

  ngAfterViewInit(): void {
    this.titulo()?.nativeElement.focus();
  }

  protected confirmarFechamento(): void {
    this.enviar(() => this.servico.fechar(this.mes()));
  }

  protected confirmarReabertura(): void {
    if (!this.motivoValido()) {
      return;
    }
    this.enviar(() => this.servico.reabrir(this.mes(), this.motivo().trim()));
  }

  protected baixar(): void {
    this.enviando.set(true);
    this.erro.set(null);
    this.servico.planilha(this.mes()).subscribe({
      next: (r) => {
        this.enviando.set(false);
        if (r.body) {
          salvarArquivo(
            r.body,
            nomeDoAnexo(r.headers.get('Content-Disposition')) ?? this.arquivo(),
          );
        }
        this.fechar.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.erro.set(
          e.status === 403 ? 'Seu perfil não pode exportar a planilha do ponto.' : SEM_CONEXAO,
        );
      },
    });
  }

  private enviar(chamada: () => ReturnType<PontoService['fechar']>): void {
    this.enviando.set(true);
    this.erro.set(null);
    chamada().subscribe({
      next: (situacao) => {
        this.enviando.set(false);
        this.mudou.emit(situacao);
        this.fechar.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        if (this.acao() === 'fechar' && e.status === 422 && titulo) {
          this.recusa.set(titulo);
        } else if ((e.status === 409 || e.status === 422) && titulo) {
          this.erro.set(titulo);
        } else if (e.status === 403) {
          this.erro.set(
            this.acao() === 'reabrir'
              ? 'Só o administrador reabre o mês.'
              : 'Seu perfil não pode fechar o mês.',
          );
        } else {
          this.erro.set(SEM_CONEXAO);
        }
      },
    });
  }
}
