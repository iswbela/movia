import { InjectionToken } from '@angular/core';
import * as L from 'leaflet';

import { ATRIBUICAO_DO_OSM, TILES_DO_OSM } from '../mapa/desenho-do-mapa';

export type Coordenada = [number, number];

/**
 * O mapa do trecho do evento (045 e 045c, RN-12): o trajeto claro, o trecho do evento em vermelho, o já
 * percorrido em azul e o ônibus no instante da linha do tempo.
 */
export interface MapaDoTrecho {
  mover(posicao: Coordenada | null, percorrido?: Coordenada[]): void;
  destruir(): void;
}

export type FabricaDoMapaDoTrecho = (
  alvo: HTMLElement,
  trajeto: Coordenada[],
  evento: Coordenada | null,
  rotuloDoEvento: string,
  trechoDoEvento?: Coordenada[],
) => MapaDoTrecho;

function cor(alvo: HTMLElement, variavel: string, padrao: string): string {
  return getComputedStyle(alvo).getPropertyValue(variavel).trim() || padrao;
}

/** O mapa com Leaflet e o fundo do OpenStreetMap (ADR-028), como o Mapa (025). */
export const mapaComLeaflet: FabricaDoMapaDoTrecho = (
  alvo,
  trajeto,
  evento,
  rotuloDoEvento,
  trechoDoEvento = [],
) => {
  const mapa = L.map(alvo, { zoomControl: false, attributionControl: true });
  L.tileLayer(TILES_DO_OSM, {
    maxZoom: 19,
    attribution: ATRIBUICAO_DO_OSM,
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(mapa);
  const azul = cor(alvo, '--mv-fadiga-azul', '#2f6fd6');
  const marca = cor(alvo, '--mv-cor-marca', '#e11d2e');
  if (trajeto.length > 0) {
    L.polyline(trajeto, {
      color: cor(alvo, '--mv-fadiga-trajeto-claro', '#9db8e8'),
      weight: 5,
      opacity: 0.9,
    }).addTo(mapa);
    mapa.fitBounds(L.latLngBounds(trajeto).pad(0.4), { maxZoom: 18 });
  }
  const percorrido = L.polyline([], { color: azul, weight: 5, opacity: 1 }).addTo(mapa);
  if (trechoDoEvento.length > 1) {
    L.polyline(trechoDoEvento, { color: marca, weight: 6, opacity: 1 }).addTo(mapa);
  }
  if (evento) {
    L.circleMarker(evento, {
      radius: 12,
      color: marca,
      weight: 2,
      fillColor: marca,
      fillOpacity: 0.15,
    })
      .bindTooltip(rotuloDoEvento, { direction: 'right', offset: [12, 0] })
      .addTo(mapa);
    if (trajeto.length === 0) {
      mapa.setView(evento, 17);
    }
  }
  const onibus = L.circleMarker(trajeto[0] ?? evento ?? [0, 0], {
    radius: 8,
    color: '#ffffff',
    weight: 3,
    fillColor: azul,
    fillOpacity: 1,
  }).addTo(mapa);
  return {
    mover: (posicao, caminho) => {
      if (posicao) {
        onibus.setLatLng(posicao);
      }
      if (caminho) {
        percorrido.setLatLngs(posicao ? [...caminho, posicao] : caminho);
      }
    },
    destruir: () => mapa.remove(),
  };
};

export const FABRICA_DO_MAPA_DO_TRECHO = new InjectionToken<FabricaDoMapaDoTrecho>(
  'Mapa do trecho',
  {
    providedIn: 'root',
    factory: () => mapaComLeaflet,
  },
);
