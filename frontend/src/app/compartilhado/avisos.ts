import { Component, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export interface Aviso {
  texto: string;
  /** Leva a uma rota ou executa algo (ex.: "Desfazer" do cancelamento da viagem, 018b). */
  acao?: AcaoDoAviso;
  /** Uma segunda ação, depois da primeira (ex.: "Ver viagem" e "Desfazer" da criação, 018d). */
  outraAcao?: AcaoDoAviso;
  /** Quanto tempo fica, em milissegundos; sem valor, 10 segundos (ex.: o "Desfeito." de 3 s, 032b, e os 12 s do "Avisar um problema", 041). */
  duracaoMs?: number;
}

export interface AcaoDoAviso {
  rotulo: string;
  rota?: string[];
  /** Parâmetros do endereço junto com a rota. */
  parametros?: Record<string, string>;
  executar?: () => void;
  /** No estilo do design de Viagens (032b, RN-20): em negrito e salmão, sem sublinhado. */
  forte?: boolean;
}

/** Avisos de rotina no rodapé da tela (ex.: "O 1019 foi cadastrado."), que somem em 10 segundos (ou na duração pedida). */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly estado = signal<Aviso | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  readonly atual = this.estado.asReadonly();

  mostrar(aviso: Aviso): void {
    clearTimeout(this.temporizador);
    this.estado.set(aviso);
    this.temporizador = setTimeout(() => this.fechar(), aviso.duracaoMs ?? 10_000);
  }

  fechar(): void {
    clearTimeout(this.temporizador);
    this.estado.set(null);
  }
}

@Component({
  selector: 'mv-avisos',
  template: `
    @if (avisos.atual(); as aviso) {
      <div class="aviso" role="status">
        <span class="texto">{{ aviso.texto }}</span>
        @if (aviso.acao; as acao) {
          <button type="button" class="acao" [class.forte]="acao.forte" (click)="seguir(acao)">
            {{ acao.rotulo }}
          </button>
        }
        @if (aviso.outraAcao; as outra) {
          <button type="button" class="acao" [class.forte]="outra.forte" (click)="seguir(outra)">
            {{ outra.rotulo }}
          </button>
        }
        <button type="button" class="fechar" aria-label="Fechar aviso" (click)="avisos.fechar()">
          ×
        </button>
      </div>
    }
  `,
  styles: `
    .aviso {
      position: fixed;
      left: 50%;
      bottom: 28px;
      transform: translateX(-50%);
      z-index: 90;
      display: flex;
      align-items: center;
      gap: 16px;
      width: max-content;
      max-width: calc(100vw - 48px);
      padding: 14px 16px 14px 22px;
      border-radius: 999px;
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
      font: 400 14px/1.4 var(--mv-fonte);
      box-shadow: 0 12px 32px rgba(20, 24, 40, 0.25);
    }
    button {
      border: 0;
      background: transparent;
      color: var(--mv-cor-branco);
      cursor: pointer;
      font: inherit;
    }
    .acao {
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
      white-space: nowrap;
    }
    .acao.forte {
      color: #ff9783;
      font-weight: 700;
      text-decoration: none;
    }
    .fechar {
      padding: 0 4px;
      color: var(--mv-lista-desabilitado);
      font-size: 18px;
      line-height: 1;
    }
    button:focus-visible {
      outline: 2px solid var(--mv-cor-branco);
      outline-offset: 2px;
    }
  `,
})
export class Avisos {
  protected readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);

  protected seguir(acao: AcaoDoAviso): void {
    this.avisos.fechar();
    if (acao.executar) {
      acao.executar();
    } else if (acao.rota) {
      void (acao.parametros
        ? this.router.navigate(acao.rota, { queryParams: acao.parametros })
        : this.router.navigate(acao.rota));
    }
  }
}
