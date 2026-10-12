import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { EnvioMarcado, EscalaService, PreviaDoEnvio } from './escala-api';
import { NOTA_DO_ENVIO, afetados, alertasPendentes } from './envio';

/** {@code recarregar} atualiza a escala de trás quando a API recusa (a escala mudou). */
export interface DadosDoEnvio {
  recarregar: () => void;
}

const FALHA =
  'Não foi possível marcar como enviadas. Nada foi marcado. Verifique sua conexão e tente de novo.';

/**
 * "Enviar alterações aos motoristas" (demanda 015c, RN-5 e RN-6): a prévia da mensagem com "Copiar
 * mensagem", a lista dos motoristas afetados com o telefone e "Abrir no WhatsApp", e "Marcar como
 * enviadas". Copiar ou abrir o WhatsApp não marca nada: só o botão marca, e só as alterações da prévia.
 */
@Component({
  selector: 'mv-modal-do-envio',
  template: `
    <div class="modal" role="document">
      <h2 id="mv-titulo-envio">Enviar alterações aos motoristas</h2>
      @switch (estado()) {
        @case ('carregando') {
          <div class="esqueleto" aria-busy="true" aria-label="Carregando a prévia da mensagem">
            @for (i of [1, 2, 3, 4]; track i) {
              <span></span>
            }
          </div>
        }
        @case ('erro') {
          <div class="erro" role="alert">
            <p>Não foi possível carregar a prévia. Verifique sua conexão.</p>
            <button type="button" class="secundario" (click)="carregar()">Tentar de novo</button>
          </div>
        }
        @default {
          @if (previa(); as p) {
            @if (p.quantidade === 0) {
              <p class="sub" role="status">Nenhuma alteração para enviar.</p>
            } @else {
              <p class="sub">{{ afetados(p.motoristas.length) }} Prévia da mensagem:</p>
              <pre class="mensagem" aria-label="Prévia da mensagem">{{ p.texto }}</pre>
              <div class="copiar">
                <button type="button" class="secundario" (click)="copiar(p.texto)">
                  Copiar mensagem
                </button>
                @if (copiada()) {
                  <span class="copiada" role="status">Mensagem copiada.</span>
                }
              </div>
              <ul class="afetados" aria-label="Motoristas afetados">
                @for (m of p.motoristas; track m.id) {
                  <li>
                    <span class="quem">
                      <b>{{ m.nome }}</b>
                      <span class="telefone">{{ m.telefone ?? 'Sem telefone no cadastro' }}</span>
                    </span>
                    @if (m.whatsapp) {
                      <a
                        class="whatsapp"
                        [href]="m.whatsapp"
                        target="_blank"
                        rel="noopener noreferrer"
                        [attr.aria-label]="'Abrir no WhatsApp a mensagem de ' + m.nome"
                        >Abrir no WhatsApp</a
                      >
                    }
                  </li>
                }
              </ul>
              <p class="rodape">{{ pendentes() }}</p>
              <p class="nota">{{ nota }}</p>
            }
          }
        }
      }

      @if (falha(); as mensagem) {
        <div class="falha" role="alert">
          <p>{{ mensagem }}</p>
          @if (podeTentarDeNovo()) {
            <button type="button" class="secundario" (click)="marcar()">Tentar de novo</button>
          }
        </div>
      }
      <div class="acoes">
        <button type="button" class="secundario" (click)="voltar()">Voltar</button>
        <button
          type="button"
          class="principal"
          [disabled]="!podeMarcar() || enviando()"
          (click)="marcar()"
        >
          Marcar como enviadas
        </button>
      </div>
    </div>
  `,
  styles: `
    .modal {
      width: min(580px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      box-sizing: border-box;
      overflow: auto;
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
    }
    h2 {
      margin: 0;
      font: 800 22px/1.25 var(--mv-fonte);
      letter-spacing: -0.01em;
      color: var(--mv-lista-texto);
    }
    .sub {
      margin: 10px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .mensagem {
      margin: 14px 0 0;
      padding: 16px 18px;
      border-radius: 14px;
      background: var(--mv-casca-fundo);
      font: 400 14px/1.6 var(--mv-fonte);
      color: var(--mv-lista-texto);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .copiar {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 12px;
    }
    .copiada {
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-viagem-no-horario-texto);
    }
    .afetados {
      list-style: none;
      margin: 16px 0 0;
      padding: 0;
    }
    .afetados li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 10px 0;
      border-top: 1px solid var(--mv-lista-divisor);
      font: 400 14px/1.4 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .quem {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .telefone {
      color: var(--mv-lista-apoio);
    }
    .whatsapp {
      padding: 8px 14px;
      border-radius: 999px;
      background: var(--mv-viagem-no-horario-fundo);
      color: var(--mv-viagem-no-horario-texto);
      font: 700 14px/1.2 var(--mv-fonte);
      text-decoration: none;
      white-space: nowrap;
    }
    .rodape {
      margin: 10px 0 0;
      font: 400 13px/1.5 var(--mv-fonte);
      color: var(--mv-menu-seta);
    }
    .nota {
      margin: 10px 0 0;
      font: 400 14px/1.45 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .esqueleto {
      display: grid;
      gap: 10px;
      margin-top: 14px;
    }
    .esqueleto span {
      height: 18px;
      border-radius: 6px;
      background: var(--mv-lista-esqueleto);
    }
    .erro,
    .falha {
      margin-top: 14px;
      font: 400 15px/1.45 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .falha p {
      margin: 0 0 8px;
      font-weight: 600;
      color: var(--mv-aviso-campo);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 22px;
    }
    .secundario,
    .principal {
      border: 0;
      border-radius: 999px;
      font: 600 15px/1.5 var(--mv-fonte);
      cursor: pointer;
    }
    .secundario {
      padding: 12px 20px;
      background: var(--mv-lista-chip-neutro);
      color: var(--mv-lista-texto);
    }
    .principal {
      padding: 12px 22px;
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
      font-weight: 700;
    }
    .principal:hover:not(:disabled) {
      background: var(--mv-cor-marca-hover);
    }
    .principal:disabled {
      background: var(--mv-lista-borda-caixa);
      cursor: not-allowed;
    }
    button:focus-visible,
    a:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
    @media (max-width: 480px) {
      .modal {
        width: calc(100vw - 16px);
        padding: 20px 16px;
      }
      .acoes button {
        flex: 1 1 auto;
      }
    }
  `,
})
export class ModalDoEnvio implements OnInit {
  private readonly dados = inject<DadosDoEnvio>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<EnvioMarcado>>(DialogRef);
  private readonly servico = inject(EscalaService);

  protected readonly nota = NOTA_DO_ENVIO;
  protected readonly afetados = afetados;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly previa = signal<PreviaDoEnvio | null>(null);
  protected readonly copiada = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly podeTentarDeNovo = signal(false);

  protected readonly pendentes = computed(() => alertasPendentes(this.previa()?.alertas ?? 0));
  protected readonly podeMarcar = computed(
    () => this.estado() === 'pronto' && (this.previa()?.quantidade ?? 0) > 0,
  );

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.previa().subscribe({
      next: (p) => {
        this.previa.set(p);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Copia o texto completo; não marca nada (RN-6). */
  protected async copiar(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiada.set(true);
    } catch {
      this.copiada.set(false);
      this.falha.set('Não foi possível copiar. Selecione o texto da prévia e copie.');
      this.podeTentarDeNovo.set(false);
    }
  }

  protected voltar(): void {
    this.dialogo.close();
  }

  /** Marca só as alterações desta prévia (RN-6). Se falhar, o diálogo fica aberto e nada é marcado. */
  protected marcar(): void {
    const p = this.previa();
    if (!p || p.quantidade === 0 || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.podeTentarDeNovo.set(false);
    this.servico.marcarComoEnviadas(p.alteracoes).subscribe({
      next: (enviado) => this.dialogo.close(enviado),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        if ([403, 404, 409, 422].includes(e.status) && titulo) {
          // A escala mudou: a prévia e a escala de trás mostram o estado atual.
          this.falha.set(titulo);
          this.dados.recarregar();
          this.carregar();
        } else {
          this.falha.set(FALHA);
          this.podeTentarDeNovo.set(true);
        }
      },
    });
  }
}
