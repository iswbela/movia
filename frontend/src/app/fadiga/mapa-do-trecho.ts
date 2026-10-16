import { InjectionToken } from '@angular/core';
import * as L from 'leaflet';

import { ATRIBUICAO_DO_OSM, TILES_DO_OSM } from '../mapa/desenho-do-mapa';

export type Coordenada = [number, number];

/** O mapa do trecho do evento: o trajeto, o ponto do evento e o ônibus no instante da linha do tempo. */
export interface MapaDoTrecho {
  mover(posicao: Coordenada | null): void;
  destruir(): void;
}

export type FabricaDoMapaDoTrecho = (
  alvo: HTMLElement,
  trajeto: Coordenada[],
  evento: Coordenada | null,
  rotuloDoEvento: string,
) => MapaDoTrecho;

/** O mapa com Leaflet e o fundo do OpenStreetMap (ADR-028), como o Mapa (025). */
export const mapaComLeaflet: FabricaDoMapaDoTrecho = (alvo, trajeto, evento, rotuloDoEvento) => {
  const mapa = L.map(alvo, { zoomControl: false, attributionControl: true });
  L.tileLayer(TILES_DO_OSM, {
    maxZoom: 19,
    attribution: ATRIBUICAO_DO_OSM,
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(mapa);
  const cor = getComputedStyle(alvo).getPropertyValue('--mv-fadiga-trajeto').trim() || '#3d5a80';
  const marca = getComputedStyle(alvo).getPropertyValue('--mv-cor-marca').trim() || '#e11d2e';
  if (trajeto.length > 0) {
    L.polyline(trajeto, { color: cor, weight: 5, opacity: 0.9 }).addTo(mapa);
    mapa.fitBounds(L.latLngBounds(trajeto).pad(0.6), { maxZoom: 18 });
  }
  if (evento) {
    L.circleMarker(evento, {
      radius: 14,
      color: marca,
      weight: 2,
      fillColor: marca,
      fillOpacity: 0.18,
    })
      .bindTooltip(rotuloDoEvento, { permanent: true, direction: 'right', offset: [14, 0] })
      .addTo(mapa);
    if (trajeto.length === 0) {
      mapa.setView(evento, 17);
    }
  }
  const onibus = L.circleMarker(trajeto[0] ?? evento ?? [0, 0], {
    radius: 8,
    color: '#ffffff',
    weight: 3,
    fillColor: marca,
    fillOpacity: 1,
  }).addTo(mapa);
  return {
    mover: (posicao) => {
      if (posicao) {
        onibus.setLatLng(posicao);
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
