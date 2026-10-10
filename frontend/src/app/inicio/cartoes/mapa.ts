import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Marcador, MiniMapa as DadosDoMiniMapa } from '../inicio-api';

/** Margem, em fração da caixa, para os prefixos não encostarem na borda. */
const MARGEM = 0.12;

export interface PosicaoNaCaixa {
  rotulo: string;
  /** De 0 a 100, a partir da esquerda. */
  x: number;
  /** De 0 a 100, a partir do topo. */
  y: number;
}

/**
 * Posição de cada marcador na caixa das coordenadas: oeste à esquerda, norte em cima, com margem.
 * Um marcador só (ou todos no mesmo lugar) fica no centro.
 */
export function posicoesNaCaixa(marcadores: readonly Marcador[]): PosicaoNaCaixa[] {
  if (marcadores.length === 0) {
    return [];
  }
  const lats = marcadores.map((m) => m.latitude);
  const lons = marcadores.map((m) => m.longitude);
  const [latMin, latMax] = [Math.min(...lats), Math.max(...lats)];
  const [lonMin, lonMax] = [Math.min(...lons), Math.max(...lons)];
  const escala = (valor: number, min: number, max: number) =>
    max === min ? 0.5 : MARGEM + ((valor - min) / (max - min)) * (1 - 2 * MARGEM);
  return marcadores.map((m) => ({
    rotulo: m.rotulo,
    x: Math.round(escala(m.longitude, lonMin, lonMax) * 1000) / 10,
    y: Math.round((1 - escala(m.latitude, latMin, latMax)) * 1000) / 10,
  }));
}

/**
 * Mini mapa do cartão "Em viagem agora" (025, ADR-027): os prefixos dos veículos em viagem na
 * posição estimada, sobre um fundo liso (sem tiles: o Início não carrega o Leaflet), e a legenda
 * "posição estimada às HH:MM". Com link, abre o Mapa. No Início, a legenda vai ao lado do título do
 * cartão (`comLegenda` falso), como no design.
 */
@Component({
  selector: 'mv-mini-mapa',
  imports: [RouterLink],
  template: `
    @if (comLegenda()) {
      <p class="legenda">{{ mapa().legenda }}</p>
    }
    @if (link(); as destino) {
      <a class="caixa" [routerLink]="destino" [attr.aria-label]="descricao()">
        @for (p of posicoes(); track $index) {
          <span class="prefixo" [style.left.%]="p.x" [style.top.%]="p.y" aria-hidden="true">{{
            p.rotulo
          }}</span>
        }
      </a>
    } @else {
      <div class="caixa" role="img" [attr.aria-label]="descricao()">
        @for (p of posicoes(); track $index) {
          <span class="prefixo" [style.left.%]="p.x" [style.top.%]="p.y" aria-hidden="true">{{
            p.rotulo
          }}</span>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      margin-top: 12px;
    }
    .legenda {
      margin: 0 0 8px;
      font-size: 13px;
      color: var(--mv-texto-discreto);
    }
    .caixa {
      position: relative;
      display: block;
      height: 100%;
      min-height: 200px;
      border-radius: 14px;
      background: radial-gradient(circle at 30% 40%, #eef0ec 0, #e9ebe7 40%, #e3e5e1 100%);
    }
    .prefixo {
      position: absolute;
      transform: translate(-50%, -50%);
      padding: 4px 9px;
      border-radius: 999px;
      background: #2f6fd6;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
    }
  `,
})
export class MiniMapa {
  readonly mapa = input.required<DadosDoMiniMapa>();
  /** Rota do Mapa; null para quem não abre o Mapa (manutenção). */
  readonly link = input<string | null>(null);
  /** Mostra a legenda em cima da caixa. */
  readonly comLegenda = input(true);

  protected readonly posicoes = computed(() => posicoesNaCaixa(this.mapa().marcadores));
  protected readonly descricao = computed(() => {
    const rotulos = this.mapa().marcadores.map((m) => m.rotulo);
    return rotulos.length === 0
      ? 'Mapa sem veículos em viagem'
      : `Mapa com os veículos ${rotulos.join(', ')}`;
  });
}
