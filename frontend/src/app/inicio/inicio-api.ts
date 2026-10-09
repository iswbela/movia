import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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
}

/** "17", "1.384" ou o texto pronto do módulo ("R$ 410.535,00"). */
export function valorDoNumero(n: Numero): string {
  return n.valorFormatado ?? n.valor.toLocaleString('pt-BR');
}

export interface LinhaDoBloco {
  texto: string;
  complemento: string;
  severidade: Severidade;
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
}

export interface ItemPrecisaDeVoce {
  /** "Bloqueante · documento". */
  rotulo: string;
  texto: string;
  severidade: Severidade;
  /** "Ver documentos". */
  acao: string;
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

  carregar(): Observable<PainelDoInicio> {
    return this.http.get<PainelDoInicio>('/api/inicio');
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

/** "Bom dia" até 11:59, "Boa tarde" até 17:59, depois "Boa noite", no horário de Brasília. */
export function saudacao(iso: string): string {
  const hora = Number(partes(iso)['hour']);
  return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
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
