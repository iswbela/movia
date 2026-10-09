import { InjectionToken } from '@angular/core';
import * as L from 'leaflet';

export interface PontoDesenhado {
  latitude: number;
  longitude: number;
  /** A portaria do cliente, com marcador próprio. */
  chegada: boolean;
  /** Texto ao passar o mouse: "Praça do Eldorado · 75 min antes da chegada". */
  dica: string;
}

export interface LinhaDesenhada {
  codigo: string;
  cor: string;
  /** Fora do filtro: desenhada bem clara. */
  apagada: boolean;
  /** Na ordem da linha, só os pontos com coordenada. */
  pontos: PontoDesenhado[];
}

export interface VeiculoDesenhado {
  id: string;
  prefixo: string;
  latitude: number;
  longitude: number;
  selecionado: boolean;
}

/** O que a tela do Mapa pede ao mapa de verdade; nos testes, um desenho falso grava os pedidos. */
export interface DesenhoDoMapa {
  desenhar(linhas: LinhaDesenhada[], veiculos: VeiculoDesenhado[]): void;
  /** Ajusta a vista para caber as coordenadas [latitude, longitude]. */
  ajustar(coordenadas: [number, number][]): void;
  centralizar(latitude: number, longitude: number): void;
  destruir(): void;
}

export interface OpcoesDoDesenho {
  aoClicarNoVeiculo: (id: string) => void;
  /** O fundo (tiles do OpenStreetMap) não carregou: sem internet ou servidor fora. */
  aoFalharOFundo: () => void;
}

export type FabricaDoDesenho = (elemento: HTMLElement, opcoes: OpcoesDoDesenho) => DesenhoDoMapa;

/** Fundo do OpenStreetMap, com a atribuição exigida pela licença (ODbL) e pela política de tiles. */
export const TILES_DO_OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATRIBUICAO_DO_OSM =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

/** Belo Horizonte e região, enquanto as linhas não chegam. */
const CENTRO_INICIAL: [number, number] = [-20.0, -43.95];

/** Texto num elemento, sem HTML: os nomes vêm do cadastro. */
function elementoDeTexto(texto: string, classe?: string): HTMLElement {
  const el = document.createElement('span');
  if (classe) {
    el.className = classe;
  }
  el.textContent = texto;
  return el;
}

/** O mapa com Leaflet (ADR-028): traços retos entre os pontos, sem traçado de ruas. */
export const desenhoComLeaflet: FabricaDoDesenho = (elemento, opcoes) => {
  const mapa = L.map(elemento, { zoomControl: true }).setView(CENTRO_INICIAL, 10);
  const fundo = L.tileLayer(TILES_DO_OSM, { maxZoom: 19, attribution: ATRIBUICAO_DO_OSM });
  let falhou = false;
  fundo.on('tileerror', () => {
    if (!falhou) {
      falhou = true;
      opcoes.aoFalharOFundo();
    }
  });
  fundo.addTo(mapa);
  const camada = L.layerGroup().addTo(mapa);

  return {
    desenhar(linhas, veiculos) {
      camada.clearLayers();
      for (const l of linhas) {
        const opacidade = l.apagada ? 0.18 : 0.9;
        if (l.pontos.length > 1) {
          L.polyline(
            l.pontos.map((p) => [p.latitude, p.longitude] as [number, number]),
            { color: l.cor, weight: 4, opacity: opacidade, interactive: false },
          ).addTo(camada);
        }
        for (const p of l.pontos) {
          const marcador = p.chegada
            ? L.marker([p.latitude, p.longitude], {
                icon: L.divIcon({ className: 'mv-ponto-de-chegada', iconSize: [16, 16] }),
                opacity: l.apagada ? 0.3 : 1,
                keyboard: false,
              })
            : L.circleMarker([p.latitude, p.longitude], {
                radius: 5,
                color: l.cor,
                weight: 2,
                fillColor: '#ffffff',
                fillOpacity: l.apagada ? 0.3 : 1,
                opacity: opacidade,
              });
          marcador.bindTooltip(elementoDeTexto(p.dica)).addTo(camada);
        }
      }
      for (const v of veiculos) {
        L.marker([v.latitude, v.longitude], {
          icon: L.divIcon({
            className: 'mv-veiculo-no-mapa' + (v.selecionado ? ' selecionado' : ''),
            html: elementoDeTexto(v.prefixo),
            iconSize: [48, 24],
            iconAnchor: [24, 12],
          }),
          title: `Ônibus ${v.prefixo}`,
          alt: `Ônibus ${v.prefixo}`,
          zIndexOffset: v.selecionado ? 2000 : 1000,
        })
          .on('click', () => opcoes.aoClicarNoVeiculo(v.id))
          .addTo(camada);
      }
    },
    ajustar(coordenadas) {
      if (coordenadas.length > 0) {
        // O contêiner pode ter acabado de aparecer na tela: o Leaflet relê o tamanho antes de ajustar.
        mapa.invalidateSize();
        mapa.fitBounds(L.latLngBounds(coordenadas), { padding: [32, 32], maxZoom: 14 });
      }
    },
    centralizar(latitude, longitude) {
      mapa.panTo([latitude, longitude]);
    },
    destruir() {
      mapa.remove();
    },
  };
};

export const FABRICA_DO_DESENHO = new InjectionToken<FabricaDoDesenho>('Desenho do mapa', {
  providedIn: 'root',
  factory: () => desenhoComLeaflet,
});
