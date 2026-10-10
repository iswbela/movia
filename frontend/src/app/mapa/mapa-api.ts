import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Um ponto de embarque com as coordenadas da 014b (nulas quando a massa não tem). */
export interface PontoNoMapa {
  ordem: number;
  nome: string;
  minutosAntesDaChegada: number;
  latitude: number | null;
  longitude: number | null;
  /** O último ponto da linha: a portaria do cliente, com marcador próprio. */
  chegada: boolean;
}

export interface LinhaNoMapa {
  id: string;
  /** "101". */
  codigo: string;
  nome: string;
  contratoId: string;
  contrato: string;
  cliente: string;
  pontos: PontoNoMapa[];
}

/** Um veículo em viagem, na posição estimada pelo horário (025, RN-3). */
export interface VeiculoNoMapa {
  viagemId: string;
  /** Número da viagem no dia: "010". */
  viagem: string;
  veiculo: string | null;
  linhaId: string;
  linha: string;
  turno: string;
  sentido: 'ida' | 'volta';
  motorista: string | null;
  contratoId: string;
  cliente: string;
  /** "HH:mm": a saída real ou, sem ela, a prevista. */
  saida: string;
  chegadaEstimada: string;
  percentual: number;
  latitude: number | null;
  longitude: number | null;
  pontoAnterior: string | null;
  /** Nulo no fim do trajeto. */
  proximoPonto: string | null;
  horaDoProximo: string | null;
}

/** Resposta de `GET /api/mapa` (025). */
export interface MapaDaEmpresa {
  /** "2026-10-06". */
  dia: string;
  /** "06:40": a hora da estimativa. */
  agora: string;
  linhas: LinhaNoMapa[];
  veiculos: VeiculoNoMapa[];
}

@Injectable({ providedIn: 'root' })
export class MapaService {
  private readonly http = inject(HttpClient);

  carregar(): Observable<MapaDaEmpresa> {
    return this.http.get<MapaDaEmpresa>('/api/mapa');
  }
}

/** Quem vê o Mapa (025, RN-5): a manutenção, o motorista e o cliente não veem. */
export const VEEM_O_MAPA: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
];

export function podeVerOMapa(perfil: string | undefined): boolean {
  return !!perfil && VEEM_O_MAPA.includes(perfil);
}

/** Quantas cores por contrato o design tem no máximo (`--mv-mapa-contrato-1` em diante). */
const MAXIMO_DE_CORES = 24;

/**
 * As cores por contrato dos tokens do design (`--mv-mapa-contrato-1`, `-2`…), lidas com
 * `getComputedStyle` porque o Leaflet desenha os traços com atributos SVG, que não leem variáveis
 * CSS. Sem os tokens (estilos globais fora do ar), fica a cor do texto (`currentColor`).
 */
export function coresDoTema(raiz: Element): string[] {
  const estilo = getComputedStyle(raiz);
  const cores: string[] = [];
  for (let i = 1; i <= MAXIMO_DE_CORES; i++) {
    const cor = estilo.getPropertyValue(`--mv-mapa-contrato-${i}`).trim();
    if (!cor) {
      break;
    }
    cores.push(cor);
  }
  return cores.length > 0 ? cores : ['currentColor'];
}

/** Uma cor por contrato, na ordem em que os contratos aparecem nas linhas; repete se faltar cor. */
export function coresDosContratos(linhas: LinhaNoMapa[], paleta: string[]): Map<string, string> {
  const cores = new Map<string, string>();
  for (const l of linhas) {
    if (!cores.has(l.contratoId)) {
      cores.set(l.contratoId, paleta[cores.size % paleta.length]);
    }
  }
  return cores;
}

/** "Praça do Eldorado · 75 min antes da chegada"; a portaria vira "… · Chegada". */
export function dicaDoPonto(p: PontoNoMapa): string {
  return p.chegada || p.minutosAntesDaChegada === 0
    ? `${p.nome} · Chegada`
    : `${p.nome} · ${p.minutosAntesDaChegada} min antes da chegada`;
}
