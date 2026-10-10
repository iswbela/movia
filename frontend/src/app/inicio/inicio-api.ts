import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SessaoService } from '../nucleo/sessao';

/**
 * Resposta de `GET /api/inicio` (demanda 019a, ADR-027). A tela desenha tudo de forma genérica:
 * cada módulo acende o seu bloco no backend, e o bloco sem dono vem "em breve", sem número.
 */
export type Severidade =
  'BLOQUEANTE' | 'CRITICO' | 'ATENCAO' | 'NEUTRO' | 'POSITIVO' | 'INFORMATIVO';

/** Uma marca na linha do tempo de um bloco (018a): "HH:mm" em Brasília, cor e descrição. */
export interface Marca {
  hora: string;
  severidade: Severidade;
  texto: string;
}

/** Um marcador do mini mapa (025): o prefixo do veículo na posição estimada. */
export interface Marcador {
  rotulo: string;
  latitude: number;
  longitude: number;
  percentual: number;
}

/** Mini mapa de um bloco (Em viagem agora, 025). */
export interface MiniMapa {
  /** "posição estimada às 06:40". */
  legenda: string;
  marcadores: Marcador[];
}

/** "{valor} {rotulo}": "17 de 18 aptos", "1 parado por documento". */
export interface Numero {
  valor: number;
  rotulo: string;
  severidade: Severidade;
  /** Lista já filtrada (ex.: "/cadastros/onibus?situacao=parado"); null se a lista não existe. */
  link: string | null;
  /**
   * O valor já escrito pelo módulo ("R$ 410.535,00", "99,1%", "Só 1 de 5"); quando vem, a tela o mostra
   * no lugar do `valor` (026, ADR-027).
   */
  valorFormatado?: string | null;
  /**
   * Número ou texto menor embaixo deste ("+ R$ 24.200 em atraso" sob o a receber, "se tudo for pago e
   * recebido" sob o saldo previsto); polimento do Início.
   */
  apoio?: Numero | null;
}

/** "17", "1.384" ou o texto pronto do módulo ("R$ 410.535,00"). */
export function valorDoNumero(n: Numero): string {
  return n.valorFormatado ?? n.valor.toLocaleString('pt-BR');
}

/** "{valor} {rotulo}", sem o espaço quando o valor vem vazio ("se tudo for pago e recebido"). */
export function textoDoNumero(n: Numero): string {
  return [valorDoNumero(n), n.rotulo].filter((t) => t !== '').join(' ');
}

export interface LinhaDoBloco {
  texto: string;
  complemento: string;
  severidade: Severidade;
  /** De 0 a 100, desenhado como barra (o trajeto feito, em "Em viagem agora"). */
  percentual?: number | null;
}

/** Faixa de segmentos iguais, os primeiros cheios ("1 de 5 medições faturadas"). */
export interface Faixa {
  total: number;
  cheios: number;
  /** O número escrito embaixo da faixa ("Só 1 de 5 medições foi faturada"). */
  legenda: Numero;
}

export interface Bloco {
  chave: string;
  titulo: string | null;
  emBreve: boolean;
  principal: Numero | null;
  detalhes: Numero[];
  lista: LinhaDoBloco[];
  /** Faixa do dia (Viagens de hoje, 018a); null quando o bloco não tem. */
  linhaDoTempo?: Marca[] | null;
  /** Mini mapa (Em viagem agora, 025); null quando o bloco não tem. */
  mapa?: MiniMapa | null;
  /** Faixa de segmentos (Setembro); null quando o bloco não tem. */
  faixa?: Faixa | null;
}

export interface ItemPrecisaDeVoce {
  /** "Bloqueante · documento". */
  rotulo: string;
  texto: string;
  severidade: Severidade;
  /** "Ver documentos". */
  acao: string;
  rota: string;
  /** Trechos do texto em negrito (nomes, prefixos). */
  destaques?: string[];
}

/** O link no título do cartão ("ver todos", "medições", "contas"). */
export interface LinkDoTitulo {
  texto: string;
  rota: string;
}

export interface Cartao {
  chave: string;
  ordem: number;
  titulo: string;
  /** Cada bloco num cartão próprio (Frota e Motoristas). */
  separado: boolean;
  blocos: Bloco[];
  /** Só em "Precisa de você agora". */
  itens: ItemPrecisaDeVoce[];
  link?: LinkDoTitulo | null;
}

export interface PainelDoInicio {
  empresa: { codigo: string; nome: string };
  /** Instante da resposta (ISO): "atualizado às 06:40". */
  atualizadoEm: string;
  cartoes: Cartao[];
}

@Injectable({ providedIn: 'root' })
export class InicioService {
  private readonly http = inject(HttpClient);
  private readonly sessao = inject(SessaoService);

  /**
   * `GET /api/inicio`. Com `aproveitar`, usa a resposta que a tela de carregamento ou o menu acabaram de
   * pedir (a mesma chamada), para não buscar duas vezes ao entrar.
   */
  carregar(aproveitar = false): Observable<PainelDoInicio> {
    const recente = aproveitar ? this.sessao.aproveitarInicio() : null;
    return (
      (recente as Observable<PainelDoInicio> | null) ?? this.http.get<PainelDoInicio>('/api/inicio')
    );
  }
}

const FUSO = 'America/Sao_Paulo';

function partes(iso: string): Record<string, string> {
  const formato = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(formato.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
}

/**
 * "Bom dia" das 04:00 às 11:59, "Boa tarde" até 17:59 e "Boa noite" até as 03:59, no horário de
 * Brasília. A madrugada é "Boa noite": o dia da operação começa às 04h, como a linha do tempo.
 */
export function saudacao(iso: string): string {
  const hora = Number(partes(iso)['hour']);
  return hora < 4 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Um pedaço da frase de um item, em negrito ou não. */
export interface Trecho {
  texto: string;
  negrito: boolean;
}

/**
 * Separa a frase nos trechos em negrito: cada destaque, onde aparecer como palavra inteira ("1009", e
 * não o "1009" de "10090"). Sem destaques, a frase inteira.
 */
export function trechosDaFrase(texto: string, destaques: readonly string[] = []): Trecho[] {
  const validos = [...new Set(destaques.filter((d) => d.trim() !== ''))].sort(
    (a, b) => b.length - a.length,
  );
  if (validos.length === 0) {
    return [{ texto, negrito: false }];
  }
  const escapados = validos.map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const padrao = new RegExp(`(?<![\\p{L}\\p{N}])(${escapados.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const trechos: Trecho[] = [];
  let inicio = 0;
  for (const achado of texto.matchAll(padrao)) {
    const posicao = achado.index;
    if (posicao > inicio) {
      trechos.push({ texto: texto.slice(inicio, posicao), negrito: false });
    }
    trechos.push({ texto: achado[0], negrito: true });
    inicio = posicao + achado[0].length;
  }
  if (inicio < texto.length) {
    trechos.push({ texto: texto.slice(inicio), negrito: false });
  }
  return trechos;
}

/** "Terça-feira, 06/10/2026 · atualizado às 06:40". */
export function linhaDaData(iso: string): string {
  const p = partes(iso);
  const dia = p['weekday'].charAt(0).toUpperCase() + p['weekday'].slice(1);
  return `${dia}, ${p['day']}/${p['month']}/${p['year']} · atualizado às ${p['hour']}:${p['minute']}`;
}

/** Separa "/cadastros/onibus?situacao=parado" em rota e parâmetros, para o routerLink. */
export function rotaDoLink(link: string): { caminho: string; parametros: Record<string, string> } {
  const [caminho, consulta] = link.split('?');
  const parametros: Record<string, string> = {};
  new URLSearchParams(consulta ?? '').forEach((valor, chave) => (parametros[chave] = valor));
  return { caminho, parametros };
}
