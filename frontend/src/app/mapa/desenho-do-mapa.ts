import { InjectionToken } from '@angular/core';
import * as L from 'leaflet';

export interface PontoDesenhado {
  latitude: number;
  longitude: number;
  /** A portaria do cliente: entra no traço, mas o marcador é o da {@link PortariaDesenhada}. */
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

/** A portaria de um cliente: um marcador só para todas as linhas que chegam nela. */
export interface PortariaDesenhada {
  /** O nome do cliente, no rótulo do marcador. */
  cliente: string;
  latitude: number;
  longitude: number;
  /** Todas as linhas que chegam nela estão fora do filtro. */
  apagada: boolean;
  /** "Portaria — Mineração Pedra Alta · Linhas 101, 102, 103 e 104". */
  dica: string;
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
  desenhar(
    linhas: LinhaDesenhada[],
    portarias: PortariaDesenhada[],
    veiculos: VeiculoDesenhado[],
  ): void;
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

/** Camada do Leaflet com os nomes dos clientes nas portarias. */
const PAINEL_DOS_ROTULOS = 'rotulosDasPortarias';

/** Largura e altura do prefixo do veículo no mapa, em pixels. */
export const TAMANHO_DO_PREFIXO: [number, number] = [48, 24];

/**
 * Afasta na vertical os prefixos que se sobreporiam na tela (o 1001 e o 1002 no começo da volta):
 * recebe as posições em pixels e devolve, na mesma ordem, quanto descer (+) ou subir (−) cada um.
 * Os primeiros da lista ficam no lugar; os seguintes vão para a vaga livre mais perto.
 */
export function afastarSobrepostos(
  posicoes: [number, number][],
  tamanho: [number, number] = TAMANHO_DO_PREFIXO,
  folga = 4,
): number[] {
  const [largura, altura] = tamanho;
  const passo = altura + folga;
  const colocados: [number, number][] = [];
  return posicoes.map(([x, y]) => {
    const sobrepoe = (alvo: number) =>
      colocados.some(([cx, cy]) => Math.abs(cx - x) < largura && Math.abs(cy - alvo) < passo);
    let deslocamento = 0;
    for (let k = 1; sobrepoe(y + deslocamento); k++) {
      // 0, +1, −1, +2, −2… passos.
      deslocamento = (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * passo;
    }
    colocados.push([x, y + deslocamento]);
    return deslocamento;
  });
}

/** Texto num elemento, sem HTML: os nomes vêm do cadastro. */
function elementoDeTexto(texto: string, classe?: string): HTMLElement {
  const el = document.createElement('span');
  if (classe) {
    el.className = classe;
  }
  el.textContent = texto;
  return el;
}

function iconeDoVeiculo(v: VeiculoDesenhado, deslocamento: number): L.DivIcon {
  const [largura, altura] = TAMANHO_DO_PREFIXO;
  return L.divIcon({
    className: 'mv-veiculo-no-mapa' + (v.selecionado ? ' selecionado' : ''),
    html: elementoDeTexto(v.prefixo),
    iconSize: TAMANHO_DO_PREFIXO,
    iconAnchor: [largura / 2, altura / 2 - deslocamento],
  });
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
  // Os nomes dos clientes ficam abaixo dos veículos (marcadores, 600) e acima dos traços (400).
  mapa.createPane(PAINEL_DOS_ROTULOS).style.zIndex = '550';
  // O miolo dos pontos vem do token do design; sem ele, o Leaflet usa a cor do traço.
  const fundoDoPonto =
    getComputedStyle(elemento).getPropertyValue('--mv-mapa-ponto-fundo').trim() || undefined;

  let veiculosNoMapa: { veiculo: VeiculoDesenhado; marcador: L.Marker; deslocamento: number }[] =
    [];

  /** Reposiciona os prefixos que se sobrepõem no zoom atual; o selecionado fica no lugar. */
  function afastarOsPrefixos(): void {
    const ordem = [...veiculosNoMapa].sort(
      (a, b) => Number(b.veiculo.selecionado) - Number(a.veiculo.selecionado),
    );
    const deslocamentos = afastarSobrepostos(
      ordem.map((item) => {
        const p = mapa.latLngToLayerPoint(item.marcador.getLatLng());
        return [p.x, p.y];
      }),
    );
    ordem.forEach((item, i) => {
      if (item.deslocamento !== deslocamentos[i]) {
        item.deslocamento = deslocamentos[i];
        item.marcador.setIcon(iconeDoVeiculo(item.veiculo, item.deslocamento));
      }
    });
  }
  mapa.on('zoomend viewreset', afastarOsPrefixos);

  return {
    desenhar(linhas, portarias, veiculos) {
      camada.clearLayers();
      for (const l of linhas) {
        const opacidade = l.apagada ? 0.18 : 0.9;
        if (l.pontos.length > 1) {
          L.polyline(
            l.pontos.map((p) => [p.latitude, p.longitude] as [number, number]),
            { color: l.cor, weight: 4, opacity: opacidade, interactive: false },
          ).addTo(camada);
        }
        for (const p of l.pontos.filter((ponto) => !ponto.chegada)) {
          L.circleMarker([p.latitude, p.longitude], {
            radius: 5,
            color: l.cor,
            weight: 2,
            fillColor: fundoDoPonto,
            fillOpacity: l.apagada ? 0.3 : 1,
            opacity: opacidade,
          })
            .bindTooltip(elementoDeTexto(p.dica))
            .addTo(camada);
        }
      }
      for (const p of portarias) {
        L.marker([p.latitude, p.longitude], {
          icon: L.divIcon({ className: 'mv-ponto-de-chegada', iconSize: [16, 16] }),
          opacity: p.apagada ? 0.3 : 1,
          keyboard: false,
          title: p.dica,
          alt: p.dica,
        })
          .bindTooltip(elementoDeTexto(p.cliente), {
            permanent: true,
            direction: 'right',
            offset: [10, 0],
            pane: PAINEL_DOS_ROTULOS,
            className: 'mv-rotulo-da-portaria' + (p.apagada ? ' apagado' : ''),
          })
          .addTo(camada);
      }
      veiculosNoMapa = veiculos.map((v) => ({
        veiculo: v,
        deslocamento: 0,
        marcador: L.marker([v.latitude, v.longitude], {
          icon: iconeDoVeiculo(v, 0),
          title: `Ônibus ${v.prefixo}`,
          alt: `Ônibus ${v.prefixo}`,
          zIndexOffset: v.selecionado ? 2000 : 1000,
        })
          .on('click', () => opcoes.aoClicarNoVeiculo(v.id))
          .addTo(camada),
      }));
      afastarOsPrefixos();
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
