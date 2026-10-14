import { InjectionToken } from '@angular/core';
import * as L from 'leaflet';

/** Um ônibus no mapa: pílula branca com o prefixo e o anel da cor da situação (040, RN-6). */
export interface OnibusDesenhado {
  id: string;
  prefixo: string;
  latitude: number;
  longitude: number;
  /** A cor da situação (`var(--mv-mapa-em-viagem)`): anel e círculo da pílula. */
  cor: string;
  /** Em viagem: seta para o próximo ponto, com pulso. Parado: um ponto. */
  emViagem: boolean;
  /** Para onde a seta aponta, em graus a partir do norte. */
  rumo: number | null;
  /** O local onde está parado; nulo em viagem. */
  localId: string | null;
  selecionado: boolean;
  /** "1001 · Em viagem". */
  titulo: string;
}

/** A garagem ou um ponto com ônibus parados. */
export interface LocalDesenhado {
  id: string;
  nome: string;
  latitude: number;
  longitude: number;
  selecionado: boolean;
}

export type Coordenada = [number, number];

/** O trajeto do ônibus aberto: a parte feita em cinza e a que falta em azul tracejado. */
export interface TrajetoDoAberto {
  feito: Coordenada[];
  falta: Coordenada[];
  paradas: { latitude: number; longitude: number; passada: boolean; fim: boolean }[];
}

/** A linha do endereço (`?linha=101`, 025 CA-3): o traço e os pontos com a dica. */
export interface LinhaDoEndereco {
  pontos: { latitude: number; longitude: number; dica: string; chegada: boolean }[];
}

/** O que a tela pede ao mapa de uma vez. */
export interface Cena {
  onibus: OnibusDesenhado[];
  locais: LocalDesenhado[];
  /** "Trajetos em andamento": o trajeto inteiro de cada ônibus em viagem, tracejado. */
  trajetos: Coordenada[][];
  aberto: TrajetoDoAberto | null;
  linha: LinhaDoEndereco | null;
}

/** O que a tela do Mapa pede ao mapa de verdade; nos testes, um desenho falso grava os pedidos. */
export interface DesenhoDoMapa {
  desenhar(cena: Cena): void;
  /** Ajusta a vista para caber as coordenadas, deixando à direita o espaço do painel aberto. */
  ajustar(coordenadas: Coordenada[], painelAberto: boolean): void;
  /** Leva o ponto ao centro da área livre, no zoom pedido ou maior. */
  focar(latitude: number, longitude: number, zoomMinimo: number, painelAberto: boolean): void;
  destruir(): void;
}

export interface OpcoesDoDesenho {
  aoClicarNoOnibus: (id: string) => void;
  aoClicarNoLocal: (id: string) => void;
  /** Clique no mapa vazio: fecha o painel (RN-7). */
  aoClicarNoMapa: () => void;
  /** O fundo (tiles do OpenStreetMap) não carregou: sem internet ou servidor fora. */
  aoFalharOFundo: () => void;
}

export type FabricaDoDesenho = (elemento: HTMLElement, opcoes: OpcoesDoDesenho) => DesenhoDoMapa;

/** Fundo do OpenStreetMap, com a atribuição exigida pela licença (ODbL) e pela política de tiles. */
export const TILES_DO_OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATRIBUICAO_DO_OSM =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

/** Abaixo deste zoom, os parados no mesmo local viram uma pílula só (RN-6). */
export const ZOOM_DO_AGRUPAMENTO = 14;

/** O tamanho em que duas pílulas se encostam na tela e viram uma bolha (RN-6). */
export const ENCOSTO: [number, number] = [84, 38];

/** Belo Horizonte e região, enquanto os ônibus não chegam. */
const CENTRO_INICIAL: Coordenada = [-19.92, -44.03];

/** Uma pílula antes da junção: um ônibus solto ou os parados de um local. */
export interface Unidade<T = OnibusDesenhado> {
  onibus: T[];
  /** O local, quando são os parados dele. */
  localId: string | null;
  x: number;
  y: number;
  /** Tem o ônibus aberto: nunca se junta a outra. */
  selecionada: boolean;
}

/** Pílulas que se encostam viram um grupo, no meio ponderado delas (RN-6). */
export interface Grupo<T = OnibusDesenhado> {
  onibus: T[];
  unidades: Unidade<T>[];
  x: number;
  y: number;
}

/**
 * Junta as pílulas que se encostam na tela (`largura` × `altura` px), das maiores para as menores, como
 * no design (`drawMarkers`): a unidade com o ônibus aberto nunca se junta.
 */
export function juntarEncostadas<T>(
  unidades: Unidade<T>[],
  encosto: [number, number] = ENCOSTO,
): Grupo<T>[] {
  const [largura, altura] = encosto;
  const ordem = [...unidades].sort((a, b) => b.onibus.length - a.onibus.length);
  const grupos: (Grupo<T> & { travado: boolean })[] = [];
  for (const u of ordem) {
    const alvo = u.selecionada
      ? undefined
      : grupos.find(
          (g) => !g.travado && Math.abs(g.x - u.x) < largura && Math.abs(g.y - u.y) < altura,
        );
    if (alvo) {
      const n0 = alvo.onibus.length;
      const n1 = u.onibus.length;
      alvo.x = (alvo.x * n0 + u.x * n1) / (n0 + n1);
      alvo.y = (alvo.y * n0 + u.y * n1) / (n0 + n1);
      alvo.onibus = alvo.onibus.concat(u.onibus);
      alvo.unidades.push(u);
    } else {
      grupos.push({
        onibus: [...u.onibus],
        unidades: [u],
        x: u.x,
        y: u.y,
        travado: u.selecionada,
      });
    }
  }
  return grupos.map(({ onibus, unidades: us, x, y }) => ({ onibus, unidades: us, x, y }));
}

/**
 * A partir do zoom do agrupamento, os ônibus do mesmo local se espalham numa grade ao redor do ponto
 * (RN-6): até 4 em 2 colunas, mais que isso em 3. Devolve o deslocamento em px do i-ésimo.
 */
export function posicaoNaGrade(i: number, total: number): [number, number] {
  if (total <= 1) {
    return [0, 0];
  }
  const colunas = total > 4 ? 3 : Math.min(2, total);
  const linhas = Math.ceil(total / colunas);
  const c = i % colunas;
  const l = Math.floor(i / colunas);
  return [(c - (colunas - 1) / 2) * 74, (l - (linhas - 1) / 2) * 36];
}

/** Lê um token do design para os traços do Leaflet (atributos SVG não leem variáveis CSS). */
function token(alvo: Element, nome: string): string {
  return getComputedStyle(alvo).getPropertyValue(nome).trim() || 'currentColor';
}

function elemento(tag: string, classe: string, texto?: string): HTMLElement {
  const el = document.createElement(tag);
  if (classe) {
    el.className = classe;
  }
  if (texto != null) {
    el.textContent = texto;
  }
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';

/** A seta (em viagem) ou o ponto (parado) dentro do círculo da pílula. */
function simbolo(o: OnibusDesenhado): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  if (o.emViagem) {
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.style.transform = `rotate(${Math.round(o.rumo ?? 0)}deg)`;
    const seta = document.createElementNS(SVG, 'path');
    seta.setAttribute('d', 'M12 3l7 17-7-4-7 4z');
    seta.setAttribute('fill', 'currentColor');
    svg.appendChild(seta);
  } else {
    svg.setAttribute('width', '8');
    svg.setAttribute('height', '8');
    svg.setAttribute('viewBox', '0 0 8 8');
    const ponto = document.createElementNS(SVG, 'circle');
    ponto.setAttribute('cx', '4');
    ponto.setAttribute('cy', '4');
    ponto.setAttribute('r', '3');
    ponto.setAttribute('fill', 'currentColor');
    svg.appendChild(ponto);
  }
  return svg;
}

/** A pílula do ônibus, deslocada (dx, dy) px do ponto. */
function pilulaDoOnibus(o: OnibusDesenhado, dx: number, dy: number): HTMLElement {
  const pilula = elemento(
    'div',
    'mv-pilula-do-onibus' +
      (o.emViagem ? ' em-viagem' : '') +
      (o.selecionado ? ' selecionada' : ''),
  );
  pilula.style.setProperty('--c', o.cor);
  pilula.style.left = `${dx}px`;
  pilula.style.top = `${dy}px`;
  pilula.title = o.titulo;
  pilula.dataset['prefixo'] = o.prefixo;
  const circulo = elemento('i', '');
  circulo.appendChild(simbolo(o));
  pilula.append(circulo, document.createTextNode(o.prefixo));
  return pilula;
}

/** A pílula de um local ("3 Portaria — Metalúrgica…" e as bolinhas) ou a bolha só com o número. */
function pilulaDoGrupo(
  quantos: number,
  nome: string | null,
  cores: string[],
  selecionada: boolean,
  titulo: string,
): HTMLElement {
  const pilula = elemento(
    'div',
    'mv-pilula-do-local' + (nome ? '' : ' bolha') + (selecionada ? ' selecionada' : ''),
  );
  pilula.title = titulo;
  pilula.appendChild(elemento('span', 'numero', String(quantos)));
  if (nome) {
    pilula.appendChild(elemento('span', 'nome', nome));
  }
  const bolinhas = elemento('span', 'bolinhas');
  for (const cor of cores) {
    const b = elemento('i', '');
    b.style.background = cor;
    bolinhas.appendChild(b);
  }
  pilula.appendChild(bolinhas);
  return pilula;
}

/** Ícone sem tamanho: a pílula se centra no ponto pelo CSS (translate −50%). */
function icone(html: HTMLElement): L.DivIcon {
  return L.divIcon({ className: 'mv-marcador-do-mapa', iconSize: [0, 0], html });
}

/**
 * O mapa com Leaflet (ADR-028), como o design (040): fundo em tons de cinza, zoom embaixo à esquerda,
 * pílulas por ônibus e por local, agrupadas pelo zoom e pelos pixels, e traços retos entre os pontos.
 */
export const desenhoComLeaflet: FabricaDoDesenho = (alvo, opcoes) => {
  const mapa = L.map(alvo, { zoomControl: false, attributionControl: true }).setView(
    CENTRO_INICIAL,
    10,
  );
  L.control
    .zoom({ position: 'bottomleft', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' })
    .addTo(mapa);
  const fundo = L.tileLayer(TILES_DO_OSM, {
    maxZoom: 19,
    attribution: ATRIBUICAO_DO_OSM,
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  let falhou = false;
  fundo.on('tileerror', () => {
    if (!falhou) {
      falhou = true;
      opcoes.aoFalharOFundo();
    }
  });
  fundo.addTo(mapa);
  const tracos = L.layerGroup().addTo(mapa);
  const marcadores = L.layerGroup().addTo(mapa);
  mapa.on('click', () => opcoes.aoClicarNoMapa());

  const cores = {
    trajeto: token(alvo, '--mv-mapa-em-viagem'),
    feito: token(alvo, '--mv-mapa-trajeto-feito'),
    linha: token(alvo, '--mv-mapa-grafite'),
    pontoFundo: token(alvo, '--mv-cor-branco'),
  };
  let cena: Cena = { onibus: [], locais: [], trajetos: [], aberto: null, linha: null };

  /** Largura do painel aberto na tela, para o ajuste não esconder nada atrás dele. */
  const larguraDoPainel = (aberto: boolean) => (aberto ? Math.min(440, mapa.getSize().x * 0.6) : 0);

  function adicionarOnibus(o: OnibusDesenhado, onde: L.LatLngExpression, dx = 0, dy = 0): void {
    L.marker(onde, {
      icon: icone(pilulaDoOnibus(o, dx, dy)),
      zIndexOffset: o.selecionado ? 1000 : 500,
      keyboard: false,
    })
      .on('click', () => opcoes.aoClicarNoOnibus(o.id))
      .addTo(marcadores);
  }

  function desenharMarcadores(): void {
    marcadores.clearLayers();
    const locais = new Map(cena.locais.map((l) => [l.id, l]));
    const soltos: OnibusDesenhado[] = [];
    const porLocal = new Map<string, OnibusDesenhado[]>();
    for (const o of cena.onibus) {
      if (o.emViagem || o.selecionado || !o.localId || !locais.has(o.localId)) {
        soltos.push(o);
      } else {
        porLocal.set(o.localId, [...(porLocal.get(o.localId) ?? []), o]);
      }
    }
    if (mapa.getZoom() >= ZOOM_DO_AGRUPAMENTO) {
      for (const [id, lista] of porLocal) {
        const local = locais.get(id)!;
        lista.forEach((o, i) => {
          const [dx, dy] = posicaoNaGrade(i, lista.length);
          adicionarOnibus(o, [local.latitude, local.longitude], dx, dy);
        });
      }
      soltos.forEach((o) => adicionarOnibus(o, [o.latitude, o.longitude]));
      return;
    }
    const unidades: Unidade[] = [
      ...soltos.map((o) => ({
        onibus: [o],
        localId: null as string | null,
        ll: [o.latitude, o.longitude],
      })),
      ...[...porLocal].map(([id, lista]) => ({
        onibus: lista,
        localId: id as string | null,
        ll: [locais.get(id)!.latitude, locais.get(id)!.longitude],
      })),
    ].map((u) => {
      const p = mapa.latLngToContainerPoint(u.ll as Coordenada);
      return {
        onibus: u.onibus,
        localId: u.localId,
        x: p.x,
        y: p.y,
        selecionada: u.onibus.some((o) => o.selecionado),
      };
    });
    for (const g of juntarEncostadas(unidades)) {
      if (g.unidades.length === 1 && g.onibus.length === 1) {
        const o = g.onibus[0];
        adicionarOnibus(o, [o.latitude, o.longitude]);
        continue;
      }
      const onde = mapa.containerPointToLatLng([g.x, g.y]);
      const umLocal = g.unidades.length === 1 ? g.unidades[0].localId : null;
      const local = umLocal ? locais.get(umLocal)! : null;
      const pilula = pilulaDoGrupo(
        g.onibus.length,
        local?.nome ?? null,
        [...new Set(g.onibus.map((o) => o.cor))],
        !!local?.selecionado,
        local ? local.nome : g.onibus.map((o) => o.prefixo).join(', '),
      );
      L.marker(onde, { icon: icone(pilula), zIndexOffset: 300, keyboard: false })
        .on('click', () => {
          if (local) {
            opcoes.aoClicarNoLocal(local.id);
            return;
          }
          // A bolha aproxima o mapa até separar.
          mapa.flyToBounds(
            L.latLngBounds(g.onibus.map((o) => [o.latitude, o.longitude] as Coordenada)).pad(0.3),
            {
              paddingTopLeft: [60, 80],
              paddingBottomRight: [40, 40],
              duration: 0.6,
              maxZoom: ZOOM_DO_AGRUPAMENTO,
            },
          );
        })
        .addTo(marcadores);
    }
  }

  function desenharTracos(): void {
    tracos.clearLayers();
    for (const t of cena.trajetos) {
      L.polyline(t, {
        color: cores.trajeto,
        weight: 3,
        opacity: 0.35,
        dashArray: '2 7',
        lineCap: 'round',
        interactive: false,
        className: 'mv-trajeto-em-andamento',
      }).addTo(tracos);
    }
    if (cena.linha) {
      const pontos = cena.linha.pontos;
      if (pontos.length > 1) {
        L.polyline(
          pontos.map((p) => [p.latitude, p.longitude] as Coordenada),
          {
            color: cores.linha,
            weight: 4,
            opacity: 0.8,
            interactive: false,
            className: 'mv-traco-da-linha',
          },
        ).addTo(tracos);
      }
      for (const p of pontos) {
        L.circleMarker([p.latitude, p.longitude], {
          radius: p.chegada ? 7 : 5,
          color: cores.linha,
          weight: 2,
          fillColor: p.chegada ? cores.linha : cores.pontoFundo,
          fillOpacity: 1,
          className: 'mv-ponto-da-linha',
        })
          .bindTooltip(elemento('span', '', p.dica))
          .addTo(tracos);
      }
    }
    const aberto = cena.aberto;
    if (aberto) {
      if (aberto.feito.length > 1) {
        L.polyline(aberto.feito, {
          color: cores.feito,
          weight: 5,
          opacity: 0.7,
          lineCap: 'round',
          interactive: false,
          className: 'mv-trajeto-feito',
        }).addTo(tracos);
      }
      if (aberto.falta.length > 1) {
        L.polyline(aberto.falta, {
          color: cores.trajeto,
          weight: 5,
          opacity: 0.9,
          dashArray: '1 10',
          lineCap: 'round',
          interactive: false,
          className: 'mv-trajeto-falta',
        }).addTo(tracos);
      }
      for (const p of aberto.paradas) {
        L.marker([p.latitude, p.longitude], {
          interactive: false,
          keyboard: false,
          icon: icone(
            elemento('div', 'mv-parada' + (p.passada ? ' passada' : '') + (p.fim ? ' fim' : '')),
          ),
        }).addTo(tracos);
      }
    }
  }

  mapa.on('zoomend', desenharMarcadores);

  /**
   * O Leaflet ignora um novo ajuste enquanto anima o zoom anterior (o clique no chip logo depois de abrir,
   * o ônibus do endereço logo depois do ajuste inicial): espera o zoom terminar.
   */
  function depoisDoZoom(acao: () => void): void {
    if ((mapa as unknown as { _animatingZoom?: boolean })._animatingZoom) {
      mapa.once('zoomend', acao);
    } else {
      acao();
    }
  }

  return {
    desenhar(nova) {
      cena = nova;
      desenharTracos();
      desenharMarcadores();
    },
    ajustar(coordenadas, painelAberto) {
      if (coordenadas.length === 0) {
        return;
      }
      depoisDoZoom(() => {
        // O contêiner pode ter acabado de aparecer na tela: o Leaflet relê o tamanho antes de ajustar.
        mapa.invalidateSize();
        mapa.fitBounds(L.latLngBounds(coordenadas), {
          paddingTopLeft: [60, 80],
          paddingBottomRight: [larguraDoPainel(painelAberto) + 60, 50],
          maxZoom: 15,
        });
      });
    },
    focar(latitude, longitude, zoomMinimo, painelAberto) {
      depoisDoZoom(() => {
        mapa.invalidateSize();
        const zoom = Math.max(zoomMinimo, mapa.getZoom());
        const ponto = mapa
          .project([latitude, longitude], zoom)
          .add([larguraDoPainel(painelAberto) / 2, 0]);
        mapa.setView(mapa.unproject(ponto, zoom), zoom);
      });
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
