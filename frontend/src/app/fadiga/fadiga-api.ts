import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type TipoDeEvento = 'cochilo' | 'celular' | 'bocejo' | 'freada' | 'descanso';
export type Gravidade = 'grave' | 'media' | 'leve';
export type SituacaoDoEvento = 'novo' | 'em_analise' | 'tratado' | 'falso_alarme';
export type Evidencia = 'cabine' | 'frontal' | 'mapa' | 'velocidade' | 'escala';
export type Periodo = 'hoje' | '7' | '30';

export interface ViagemCitada {
  id: string;
  /** "046". */
  numero: string;
  linha: string | null;
  turno: string | null;
  sentido: 'ida' | 'volta' | null;
  tipo: 'regular' | 'extra' | null;
}

/** Uma linha da lista (demanda 045, RN-6). */
export interface ItemDaFadiga {
  /** O id do evento, ou "descanso-{motorista}-{dia}". */
  chave: string;
  /** Nulo no descanso curto. */
  id: string | null;
  tipo: TipoDeEvento;
  gravidade: Gravidade;
  situacao: SituacaoDoEvento;
  motoristaId: string | null;
  motorista: string | null;
  veiculo: string | null;
  viagem: ViagemCitada | null;
  /** ISO, em UTC. */
  quando: string;
  /** "2026-10-06" no descanso curto. */
  dia: string | null;
  local: string | null;
  evidencias: Evidencia[];
  /** A frase curta (045c, RN-6): "Olhos fechados por 2,4 segundos a 61 km/h." */
  resumo: string | null;
}

export interface ListaDeEventos {
  inicio: string;
  fim: string;
  contagem: Record<TipoDeEvento, number>;
  itens: ItemDaFadiga[];
}

/** Um ponto da série: segundos desde o início do trecho, km/h e posição. */
export interface PontoDaSerie {
  t: number;
  v: number;
  lat: number | null;
  lon: number | null;
}

export interface VideoDoEvento {
  id: string;
  camera: 'cabine' | 'frontal';
  /** Da massa: sem arquivo, a tela desenha (RN-9). */
  exemplo: boolean;
  tipo: string | null;
}

export interface EntradaDoHistorico {
  quando: string;
  autor: string;
  de: SituacaoDoEvento | null;
  para: SituacaoDoEvento | null;
  texto: string | null;
}

export interface EventoDaFadiga {
  id: string;
  tipo: Exclude<TipoDeEvento, 'descanso'>;
  gravidade: Gravidade;
  situacao: SituacaoDoEvento;
  versao: number;
  motoristaId: string | null;
  motorista: string | null;
  veiculo: string | null;
  viagem: ViagemCitada | null;
  quando: string;
  local: string | null;
  latitude: number | null;
  longitude: number | null;
  velocidadeKmh: number | null;
  velocidadeFinalKmh: number | null;
  duracaoMs: number | null;
  desaceleracaoG: number | null;
  inicioDoTrecho: string | null;
  /** Segundos do início do trecho até o evento. */
  noTrecho: number;
  serie: PontoDaSerie[];
  videos: VideoDoEvento[];
  oQueHouve: string[];
  tratativa: string | null;
  historico: EntradaDoHistorico[];
}

export interface ViagemNaRegua {
  id: string;
  numero: string;
  linha: string | null;
  turno: string | null;
  sentido: 'ida' | 'volta' | null;
  tipo: 'regular' | 'extra' | null;
  /** "2026-10-06T07:25:00", no horário de Brasília. */
  inicio: string;
  fim: string;
}

export interface DescansoDaFadiga {
  motoristaId: string;
  motorista: string;
  dia: string;
  minutos: number;
  minimo: number;
  curto: boolean;
  frase: string;
  viagem: ViagemCitada;
  de: string;
  ate: string;
  reguaDe: string;
  reguaAte: string;
  viagens: ViagemNaRegua[];
}

@Injectable({ providedIn: 'root' })
export class FadigaService {
  private readonly http = inject(HttpClient);

  lista(periodo: Periodo): Observable<ListaDeEventos> {
    return this.http.get<ListaDeEventos>('/api/fadiga/eventos', { params: { periodo } });
  }

  detalhe(id: string): Observable<EventoDaFadiga> {
    return this.http.get<EventoDaFadiga>(`/api/fadiga/eventos/${encodeURIComponent(id)}`);
  }

  descanso(motorista: string, dia: string): Observable<DescansoDaFadiga> {
    return this.http.get<DescansoDaFadiga>(
      `/api/fadiga/descanso/${encodeURIComponent(motorista)}/${encodeURIComponent(dia)}`,
    );
  }

  mudarSituacao(
    id: string,
    situacao: Exclude<SituacaoDoEvento, 'novo'>,
    texto: string,
    versao: number,
  ): Observable<EventoDaFadiga> {
    return this.http.post<EventoDaFadiga>(
      `/api/fadiga/eventos/${encodeURIComponent(id)}/situacao`,
      { situacao, texto, versao },
    );
  }
}

/** O endereço do vídeo do fornecedor (só sai pela API, da empresa da sessão). */
export function enderecoDoVideo(evento: string, video: string): string {
  return `/api/fadiga/eventos/${encodeURIComponent(evento)}/videos/${encodeURIComponent(video)}`;
}

const VEEM = ['administrador', 'diretor', 'administrativo', 'trafego'];
const TRATAM = ['administrador', 'diretor', 'trafego'];

/** Quem vê a Fadiga: os perfis da Escala (RN-5). */
export function podeVerFadiga(perfil: string | undefined): boolean {
  return !!perfil && VEEM.includes(perfil);
}

/** Quem muda a situação (RN-3): o administrativo só vê. */
export function podeTratarFadiga(perfil: string | undefined): boolean {
  return !!perfil && TRATAM.includes(perfil);
}

export const TIPOS: { chave: TipoDeEvento; rotulo: string; curto: string; fonte: string }[] = [
  { chave: 'cochilo', rotulo: 'Cochilo ao volante', curto: 'Cochilo', fonte: 'Câmera da cabine' },
  { chave: 'celular', rotulo: 'Uso do celular', curto: 'Celular', fonte: 'Câmera da cabine' },
  { chave: 'bocejo', rotulo: 'Bocejos repetidos', curto: 'Bocejo', fonte: 'Câmera da cabine' },
  { chave: 'freada', rotulo: 'Freada brusca', curto: 'Freada', fonte: 'Telemetria do ônibus' },
  {
    chave: 'descanso',
    rotulo: 'Descanso curto',
    curto: 'Descanso',
    fonte: 'Calculado pela escala',
  },
];

export function rotuloDoTipo(tipo: TipoDeEvento): string {
  return TIPOS.find((t) => t.chave === tipo)?.rotulo ?? tipo;
}

export function fonteDoTipo(tipo: TipoDeEvento): string {
  return TIPOS.find((t) => t.chave === tipo)?.fonte ?? '';
}

export const GRAVIDADES: Record<Gravidade, string> = {
  grave: 'Grave',
  media: 'Média',
  leve: 'Leve',
};

export const SITUACOES: Record<SituacaoDoEvento, string> = {
  novo: 'Novo',
  em_analise: 'Em análise',
  tratado: 'Tratado',
  falso_alarme: 'Falso alarme',
};

export const EVIDENCIAS: Record<Evidencia, string> = {
  cabine: 'Cabine',
  frontal: 'Frontal',
  mapa: 'Mapa',
  velocidade: 'Velocidade',
  escala: 'Escala',
};

/** "046 · 101 B volta"; a extra leva a marca ("053 extra · 402 ADM"). */
export function textoDaViagem(v: ViagemCitada | null): string {
  if (!v) {
    return 'Sem viagem';
  }
  const linha = [v.linha, v.turno].filter(Boolean).join(' ');
  const numero = v.tipo === 'extra' ? `${v.numero} extra` : v.numero;
  return [numero, [linha, v.tipo === 'extra' ? null : v.sentido].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' · ');
}

const DIA_EM_SP = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const HORA_EM_SP = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "Hoje, 04:31", "Ontem, 22:52" ou "03/10, 21:58", no horário de Brasília. */
export function textoDoQuando(iso: string, agora: Date): string {
  const quando = new Date(iso);
  const dia = DIA_EM_SP.format(quando);
  const hoje = DIA_EM_SP.format(agora);
  const ontem = DIA_EM_SP.format(new Date(agora.getTime() - 24 * 3600 * 1000));
  const hora = HORA_EM_SP.format(quando);
  if (dia === hoje) {
    return `Hoje, ${hora}`;
  }
  if (dia === ontem) {
    return `Ontem, ${hora}`;
  }
  const [, mes, d] = dia.split('-');
  return `${d}/${mes}, ${hora}`;
}

/** "04:31", no horário de Brasília. */
export function horaEmSP(iso: string): string {
  return HORA_EM_SP.format(new Date(iso));
}

/** O dia do item em Brasília ("2026-10-06"): o do descanso, ou o da hora do evento. */
export function diaDoItem(item: Pick<ItemDaFadiga, 'dia' | 'quando'>): string {
  return item.dia ?? DIA_EM_SP.format(new Date(item.quando));
}

const DIA_DA_SEMANA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long' });

/** "Hoje · terça, 06/10", "Ontem · segunda, 05/10" ou "Sábado, 03/10" (045c, RN-7). */
export function rotuloDoDia(dia: string, agora: Date): string {
  const semana = DIA_DA_SEMANA.format(new Date(`${dia}T12:00:00Z`)).replace('-feira', '');
  const [, mes, d] = dia.split('-');
  const data = `${semana}, ${d}/${mes}`;
  if (dia === DIA_EM_SP.format(agora)) {
    return `Hoje · ${data}`;
  }
  if (dia === DIA_EM_SP.format(new Date(agora.getTime() - 24 * 3600 * 1000))) {
    return `Ontem · ${data}`;
  }
  return data.charAt(0).toUpperCase() + data.slice(1);
}

/** "volta 046", "ida 017", "viagem extra 053" ou "viagem 046". */
export function nomeDaViagem(v: ViagemCitada | null): string {
  if (!v) {
    return 'sem viagem';
  }
  if (v.tipo === 'extra') {
    return `viagem extra ${v.numero}`;
  }
  return `${v.sentido ?? 'viagem'} ${v.numero}`;
}

/** Em que grupo do resumo o item conta (045c, RN-2): o descanso fica à parte e o falso alarme com os tratados. */
export type GrupoDaSituacao = 'novo' | 'em_analise' | 'tratado' | 'escala';

export function grupoDaSituacao(item: Pick<ItemDaFadiga, 'tipo' | 'situacao'>): GrupoDaSituacao {
  if (item.tipo === 'descanso') {
    return 'escala';
  }
  return item.situacao === 'falso_alarme' ? 'tratado' : item.situacao;
}

const ORDEM_DA_GRAVIDADE: Record<Gravidade, number> = { grave: 0, media: 1, leve: 2 };

/** Do mais grave para o mais leve e, na mesma gravidade, do mais recente para o mais antigo (045c, RN-3). */
export function maisGraveAntes(
  a: Pick<ItemDaFadiga, 'gravidade' | 'quando'>,
  b: Pick<ItemDaFadiga, 'gravidade' | 'quando'>,
): number {
  return (
    ORDEM_DA_GRAVIDADE[a.gravidade] - ORDEM_DA_GRAVIDADE[b.gravidade] ||
    Date.parse(b.quando) - Date.parse(a.quando)
  );
}

/** Uma linha de "Para tratar agora": o evento mais grave da viagem e os outros novos do motorista nela. */
export interface ParaTratar {
  principal: ItemDaFadiga;
  /** Na ordem da hora. */
  outros: ItemDaFadiga[];
}

/**
 * Os eventos novos de câmera e telemetria (045c, RN-3 e RN-4). Os do mesmo motorista na mesma viagem viram uma
 * linha só, a do mais grave (empate: o mais recente).
 */
export function paraTratar(itens: ItemDaFadiga[]): ParaTratar[] {
  const grupos = new Map<string, ItemDaFadiga[]>();
  for (const item of itens) {
    if (item.tipo === 'descanso' || item.situacao !== 'novo') {
      continue;
    }
    const chave =
      item.viagem && item.motoristaId ? `${item.motoristaId}|${item.viagem.id}` : item.chave;
    grupos.set(chave, [...(grupos.get(chave) ?? []), item]);
  }
  return [...grupos.values()]
    .map((grupo) => {
      const [principal, ...outros] = [...grupo].sort(maisGraveAntes);
      return {
        principal,
        outros: outros.sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando)),
      };
    })
    .sort((a, b) => maisGraveAntes(a.principal, b.principal));
}

/** "É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36." (045c, RN-4). */
export function textoDosOutros(outros: ItemDaFadiga[]): string {
  const quais = outros
    .map((o) => `${rotuloDoTipo(o.tipo).toLowerCase()} às ${horaEmSP(o.quando)}`)
    .join(', ');
  return `É o ${outros.length + 1}º alerta dele nesta viagem: ${quais}.`;
}

/** Metros andados de olhos fechados (045c, RN-10): velocidade ÷ 3,6 × duração, arredondado. */
export function metrosNoEvento(
  velocidadeKmh: number | null,
  duracaoMs: number | null,
): number | null {
  if (velocidadeKmh == null || duracaoMs == null) {
    return null;
  }
  return Math.round((velocidadeKmh / 3.6) * (duracaoMs / 1000));
}

/** A posição, em %, de uma desaceleração na régua de 0 a 1,0 g (045c, RN-10). */
export function posicaoNaReguaDeG(g: number): number {
  return Math.min(100, Math.max(0, g * 100));
}

/** 590 vira "9:50". */
export function horas(minutos: number): string {
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;
}

/** "58 → 6 km/h" na freada; "61 km/h" nos outros; "—" sem velocidade. */
export function textoDaVelocidade(
  e: Pick<EventoDaFadiga, 'velocidadeKmh' | 'velocidadeFinalKmh'>,
): string {
  if (e.velocidadeKmh == null) {
    return '—';
  }
  return e.velocidadeFinalKmh == null
    ? `${e.velocidadeKmh} km/h`
    : `${e.velocidadeKmh} → ${e.velocidadeFinalKmh} km/h`;
}

/** A velocidade no segundo `t` do trecho, interpolada entre os pontos. */
export function velocidadeEm(serie: PontoDaSerie[], t: number): number {
  return interpolar(serie, t, (p) => p.v) ?? 0;
}

/** A posição no segundo `t`, interpolada; nula sem posição na série. */
export function posicaoEm(serie: PontoDaSerie[], t: number): [number, number] | null {
  const comPosicao = serie.filter((p) => p.lat != null && p.lon != null);
  const lat = interpolar(comPosicao, t, (p) => p.lat as number);
  const lon = interpolar(comPosicao, t, (p) => p.lon as number);
  return lat == null || lon == null ? null : [lat, lon];
}

function interpolar(
  serie: PontoDaSerie[],
  t: number,
  valor: (p: PontoDaSerie) => number,
): number | null {
  if (serie.length === 0) {
    return null;
  }
  if (t <= serie[0].t) {
    return valor(serie[0]);
  }
  for (let i = 1; i < serie.length; i++) {
    const a = serie[i - 1];
    const b = serie[i];
    if (t <= b.t) {
      const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
      return valor(a) + (valor(b) - valor(a)) * f;
    }
  }
  return valor(serie[serie.length - 1]);
}

/** A duração do trecho em segundos: o último ponto, ou 20 s sem série. */
export function duracaoDoTrecho(serie: PontoDaSerie[]): number {
  return serie.length > 0 ? serie[serie.length - 1].t : 20;
}

/** A faixa do evento no trecho, em segundos (início e fim). */
export function faixaDoEvento(e: Pick<EventoDaFadiga, 'noTrecho' | 'duracaoMs'>): [number, number] {
  return [e.noTrecho, e.noTrecho + (e.duracaoMs ?? 1000) / 1000];
}

/** O gráfico de velocidade, que é a linha do tempo (045c, RN-12): um quadro de 800 × 200, eixos à esquerda e embaixo. */
export const GRAFICO = { x0: 48, x1: 784, y0: 14, y1: 170, largura: 800, altura: 200 };

export function escalaDoGrafico(serie: PontoDaSerie[]): number {
  const maior = Math.max(0, ...serie.map((p) => p.v));
  return Math.max(20, Math.ceil(maior / 20) * 20);
}

export function xDoGrafico(t: number, duracao: number): number {
  return GRAFICO.x0 + (t / duracao) * (GRAFICO.x1 - GRAFICO.x0);
}

export function yDoGrafico(v: number, maximo: number): number {
  return GRAFICO.y1 - (v / maximo) * (GRAFICO.y1 - GRAFICO.y0);
}

export function pontosDoGrafico(serie: PontoDaSerie[]): string {
  const duracao = duracaoDoTrecho(serie);
  const maximo = escalaDoGrafico(serie);
  return serie
    .map((p) => `${xDoGrafico(p.t, duracao).toFixed(1)},${yDoGrafico(p.v, maximo).toFixed(1)}`)
    .join(' ');
}

/** A área clara sob a linha do gráfico, fechada no eixo de baixo. */
export function areaDoGrafico(serie: PontoDaSerie[]): string {
  if (serie.length === 0) {
    return '';
  }
  const duracao = duracaoDoTrecho(serie);
  const maximo = escalaDoGrafico(serie);
  const linha = serie
    .map((p) => `${xDoGrafico(p.t, duracao).toFixed(1)} ${yDoGrafico(p.v, maximo).toFixed(1)}`)
    .join(' L');
  return `M${linha} L${GRAFICO.x1} ${GRAFICO.y1} L${GRAFICO.x0} ${GRAFICO.y1} Z`;
}

/** "00:07,0 de 00:20,0". */
export function textoDoTempo(t: number, duracao: number): string {
  const f = (s: number) => {
    const decimos = Math.round(s * 10);
    const minutos = Math.floor(decimos / 600);
    const segundos = (decimos % 600) / 10;
    return `${String(minutos).padStart(2, '0')}:${segundos.toFixed(1).padStart(4, '0').replace('.', ',')}`;
  };
  return `${f(t)} de ${f(duracao)}`;
}

/** Um pedaço da frase "O que houve", com os números em negrito e os alarmantes em vermelho (045c, RN-10). */
export interface PedacoDaFrase {
  texto: string;
  forte: boolean;
  alerta: boolean;
}

export function pedacosDaFrase(frase: string, tipo: TipoDeEvento): PedacoDaFrase[] {
  const pedacos: PedacoDaFrase[] = [];
  const numero = /\d+(?:,\d+)?(?: (?:km\/h|segundos?|g)\b)?/g;
  let ultimo = 0;
  for (const m of frase.matchAll(numero)) {
    if (m.index > ultimo) {
      pedacos.push({ texto: frase.slice(ultimo, m.index), forte: false, alerta: false });
    }
    const alerta = m[0].endsWith(' g') || (tipo === 'cochilo' && m[0].includes('segundo'));
    pedacos.push({ texto: m[0], forte: true, alerta });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < frase.length) {
    pedacos.push({ texto: frase.slice(ultimo), forte: false, alerta: false });
  }
  return pedacos;
}
