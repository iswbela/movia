import { Component, input, output } from '@angular/core';

import { LocalNoMapa, OnibusNoMapa, corDaSituacao, daSituacao, rotuloDoTipo } from './mapa-api';

/**
 * O painel do local (040, RN-9), como o `sitePanel` do design: "Local", o nome, a descrição (garagem) ou o
 * cliente (portaria e ponto) e um botão por ônibus parado ali, que abre o painel dele.
 */
@Component({
  selector: 'mv-painel-do-local',
  template: `
    <section class="painel" aria-labelledby="titulo-do-local">
      <div class="corpo">
        <div class="topo">
          <div class="titulos">
            <div class="sobretitulo">Local</div>
            <h2 id="titulo-do-local" class="titulo titulo-do-local">{{ local().nome }}</h2>
            @if (local().descricao) {
              <div class="ficha">{{ local().descricao }}</div>
            }
          </div>
          <button type="button" class="fechar" aria-label="Fechar o painel" (click)="fechar.emit()">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div class="secao">
          <h3 class="secao-titulo">{{ onibus().length }} ônibus aqui agora</h3>
          @for (o of onibus(); track o.id) {
            <button
              type="button"
              class="onibus-do-local"
              [attr.data-id]="o.id"
              (click)="abrir.emit(o.id)"
            >
              <span
                class="bolinha-da-situacao"
                [style.background]="cor(o)"
                aria-hidden="true"
              ></span>
              <span class="onibus-texto">
                <span class="onibus-nome"
                  >{{ o.prefixo }}
                  <span class="onibus-placa">{{ o.placa }} · {{ tipo(o) }}</span></span
                >&ngsp;<span class="onibus-resumo">{{ situacao(o) }} · {{ o.resumo }}</span>
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          }
        </div>
      </div>
    </section>
  `,
  styleUrl: './painel-do-mapa.scss',
})
export class PainelDoLocal {
  readonly local = input.required<LocalNoMapa>();
  /** Os ônibus visíveis parados no local. */
  readonly onibus = input.required<OnibusNoMapa[]>();
  readonly abrir = output<string>();
  readonly fechar = output<void>();

  protected cor(o: OnibusNoMapa): string {
    return corDaSituacao(o.situacao);
  }

  protected situacao(o: OnibusNoMapa): string {
    return daSituacao(o.situacao).rotulo;
  }

  protected tipo(o: OnibusNoMapa): string {
    return rotuloDoTipo(o.tipo);
  }
}
