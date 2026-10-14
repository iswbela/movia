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
  /** O último ponto da linha: a portaria do cliente. */
  chegada: boolean;
}

/** Uma linha com os pontos: desenhada só no trajeto do ônibus aberto, em "Trajetos em andamento" ou com `?linha=`. */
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

/** A situação de cada ônibus (040, RN-1), na ordem da lista. */
export type Situacao = 'em_viagem' | 'aguardando' | 'garagem' | 'oficina' | 'documento';

export interface PontoDoItinerario {
  nome: string;
  /** "06:53": a passagem estimada (025, RN-3). */
  hora: string;
  latitude: number | null;
  longitude: number | null;
  passado: boolean;
}

/** A viagem em andamento, na posição estimada pelo horário (025, RN-3, e 040, RN-8). */
export interface ViagemEmAndamento {
  viagemId: string;
  /** "010". */
  numero: string;
  linha: string;
  /** O nome no sentido: na volta, invertido nos dois lados do "→". */
  linhaNome: string | null;
  cliente: string;
  sentido: 'ida' | 'volta';
  turno: string;
  /** "HH:mm": a saída real ou, sem ela, a prevista. */
  saida: string;
  chegadaEstimada: string;
  minutosParaChegar: number;
  percentual: number;
  /** Soma das distâncias em linha reta até o fim; nula sem coordenadas. */
  kmFaltando: number | null;
  proximoPonto: string | null;
  horaDoProximo: string | null;
  /** Para onde aponta a seta do marcador, em graus a partir do norte. */
  rumo: number | null;
  itinerario: PontoDoItinerario[];
}

export interface MotoristaNoMapa {
  nome: string;
  /** Com DDD, só os números; nulo sem telefone. */
  telefone: string | null;
}

export interface OficinaNoMapa {
  osId: string | null;
  /** "OS-0241"; nula quando é só o aviso (016b). */
  os: string | null;
  descricao: string | null;
  pendenciaId: string | null;
  /** A categoria do aviso que impede rodar, no meio da frase. */
  aviso: string | null;
}

export interface DocumentoNoMapa {
  tipo: string;
  /** "30/09/2026". */
  vencidoEm: string;
}

export interface ProximaViagem {
  viagemId: string;
  hora: string;
  linha: string;
  sentido: 'ida' | 'volta';
  turno: string;
  linhaNome: string | null;
  motorista: string | null;
}

/** Um ônibus ativo, com a situação e o lugar no mapa (040, RN-1 e RN-2). */
export interface OnibusNoMapa {
  id: string;
  prefixo: string;
  placa: string;
  tipo: 'onibus' | 'micro' | 'van';
  /** "Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar". */
  ficha: string;
  situacao: Situacao;
  /** A linha de hoje; nula na reserva. */
  linha: string | null;
  /** A linha cinza da lista (RN-5). */
  resumo: string;
  /** Onde está parado; nulo em viagem ou sem coordenada. */
  localId: string | null;
  latitude: number | null;
  longitude: number | null;
  /** "05:40", "ontem, 08:00" ou "02/10". */
  desde: string | null;
  viagem: ViagemEmAndamento | null;
  motorista: MotoristaNoMapa | null;
  /** "Chegou da linha 301 (ida das 05:10)". */
  chegouDe: string | null;
  oficina: OficinaNoMapa | null;
  documento: DocumentoNoMapa | null;
  proximas: ProximaViagem[];
}

/** A garagem ou um ponto com ônibus parados (RN-2 e RN-9). */
export interface LocalNoMapa {
  id: string;
  nome: string;
  /** A da garagem ou o cliente da linha. */
  descricao: string | null;
  latitude: number;
  longitude: number;
  garagem: boolean;
}

/** Resposta de `GET /api/mapa` (025 e 040). */
export interface MapaDaEmpresa {
  /** "2026-10-06". */
  dia: string;
  /** "06:40": a hora da estimativa. */
  agora: string;
  linhas: LinhaNoMapa[];
  onibus: OnibusNoMapa[];
  locais: LocalNoMapa[];
  garagemCadastrada: boolean;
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

/** "Praça do Eldorado · 75 min antes da chegada"; a portaria vira "… · Chegada". */
export function dicaDoPonto(p: PontoNoMapa): string {
  return p.chegada || p.minutosAntesDaChegada === 0
    ? `${p.nome} · Chegada`
    : `${p.nome} · ${p.minutosAntesDaChegada} min antes da chegada`;
}

export interface DadosDaSituacao {
  situacao: Situacao;
  /** "Em viagem": título do grupo e selo do painel. */
  rotulo: string;
  /** "em viagem": no chip ("4 em viagem"). */
  noChip: string;
  /** O sufixo dos tokens do design: `--mv-mapa-<cor>`, `-fundo` e `-texto`. */
  cor: string;
}

/** Rótulos e cor de cada situação, na ordem da lista (RN-1 e RN-4). */
export const SITUACOES: readonly DadosDaSituacao[] = [
  { situacao: 'em_viagem', rotulo: 'Em viagem', noChip: 'em viagem', cor: 'em-viagem' },
  {
    situacao: 'aguardando',
    rotulo: 'Aguardando no destino',
    noChip: 'aguardando no destino',
    cor: 'aguardando',
  },
  { situacao: 'garagem', rotulo: 'Na garagem', noChip: 'na garagem', cor: 'garagem' },
  { situacao: 'oficina', rotulo: 'Na oficina', noChip: 'na oficina', cor: 'oficina' },
  {
    situacao: 'documento',
    rotulo: 'Parado por documento',
    noChip: 'parado por documento',
    cor: 'documento',
  },
];

export function daSituacao(s: Situacao): DadosDaSituacao {
  return SITUACOES.find((x) => x.situacao === s)!;
}

/** "var(--mv-mapa-em-viagem)"; com `parte`, "var(--mv-mapa-em-viagem-fundo)". */
export function corDaSituacao(s: Situacao, parte?: 'fundo' | 'texto'): string {
  return `var(--mv-mapa-${daSituacao(s).cor}${parte ? '-' + parte : ''})`;
}

/** "Ônibus", "Micro", "Van". */
export function rotuloDoTipo(tipo: OnibusNoMapa['tipo']): string {
  return tipo === 'micro' ? 'Micro' : tipo === 'van' ? 'Van' : 'Ônibus';
}

/** Sem acento e em minúsculas, para a busca. */
export function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * A busca da lista (RN-5): prefixo, placa, código da linha, motorista da viagem atual ou da próxima e
 * cliente, sem diferenciar maiúsculas, minúsculas e acentos.
 */
export function combinaComABusca(o: OnibusNoMapa, busca: string, locais: LocalNoMapa[]): boolean {
  const termo = semAcento(busca.trim());
  if (!termo) {
    return true;
  }
  const proxima = o.proximas[0];
  const local = locais.find((l) => l.id === o.localId);
  const campos = [
    o.prefixo,
    o.placa,
    o.linha ?? '',
    o.motorista?.nome ?? '',
    proxima?.motorista ?? '',
    proxima?.linha ?? '',
    o.viagem?.cliente ?? '',
    local && !local.garagem ? (local.descricao ?? '') : '',
  ];
  return semAcento(campos.join(' | ')).includes(termo);
}

/** "(31) 90000-1003" a partir de "31900001003"; com 10 dígitos, "(31) 3333-4444". */
export function telefoneFormatado(numeros: string): string {
  const d = numeros.replace(/\D/g, '');
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return numeros;
}

/** O link "Ligar": abre o telefone do aparelho. */
export function linkDeLigar(numeros: string): string {
  return `tel:+55${numeros.replace(/\D/g, '')}`;
}

/** O link "Mandar no WhatsApp": abre a conversa no aparelho, sem mensagem pronta. */
export function linkDoWhatsapp(numeros: string): string {
  return `https://wa.me/55${numeros.replace(/\D/g, '')}`;
}

/** Minutos de "06:40" a "07:05" (25), no mesmo dia. */
export function minutosEntre(de: string, ate: string): number {
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return m(ate) - m(de);
}

/** "FM" para "Fernando Martins": a primeira e a última inicial. */
export function iniciais(nome: string): string {
  const partes = nome.split(' ').filter(Boolean);
  if (partes.length === 0) {
    return '';
  }
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}
