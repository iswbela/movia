import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SessaoService } from '../nucleo/sessao';

/**
 * Resposta de `GET /api/inicio` (demanda 019a, ADR-027; lugares do Home v2 desde a 031). Cada módulo
 * acende o seu bloco no backend, e o bloco sem dono vem "em breve", sem número.
 */
export type Severidade =
  'BLOQUEANTE' | 'CRITICO' | 'ATENCAO' | 'NEUTRO' | 'POSITIVO' | 'INFORMATIVO';

/** Uma marca na linha do tempo de um bloco (018a): "HH:mm" em Brasília, cor e descrição. */
export interface Marca {
  hora: string;
  severidade: Severidade;
  texto: string;
}

/** "{valor} {rotulo}": "15 de 18 prontos", "4 em andamento". */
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

/** De onde vem o fato do "Diário de hoje" (031b): dá o ícone e a cor do ícone. */
export type TipoDoFato = 'ATRASO' | 'CONSERTO' | 'QUEBRA' | 'OCORRENCIA' | 'AVISO' | 'TROCA';

/** Uma linha do "Diário de hoje" (031b): "<b>Linha 302</b> chegou 41 min atrasada · Atraso · Hoje, 06:31". */
export interface LinhaDoDiario {
  /** "HH:mm" no horário de Brasília. */
  hora: string;
  tipo: TipoDoFato;
  /** O começo da frase, em negrito. */
  destaque: string;
  /** O resto da frase, em cinza. */
  texto: string;
  /** "Atraso", "Em andamento", "Resolvido", "Problema", "Registrado", "Enviado", "Não enviado", "Cancelado". */
  selo: string;
  /** Laranja (CRITICO), azul (INFORMATIVO), verde (POSITIVO), vermelho (BLOQUEANTE) ou cinza (NEUTRO). */
  corDoSelo: Severidade;
}

export interface Bloco {
  chave: string;
  titulo: string | null;
  emBreve: boolean;
  principal: Numero | null;
  detalhes: Numero[];
  lista: LinhaDoBloco[];
  /** Só no bloco "diario" (031b): as linhas de hoje, da mais recente para a mais antiga. */
  diario?: LinhaDoDiario[] | null;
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
  /** Frase curta em minúsculas ("1011 parado por documento"), 031 RN-6. */
  resumo?: string | null;
}

/** Para onde o cartão leva ("Precisa de atenção": `/escala` ou `#notificacoes`). */
export interface LinkDoTitulo {
  texto: string;
  rota: string;
}

export interface Cartao {
  chave: string;
  ordem: number;
  titulo: string;
  /** Cada bloco num quadro próprio (Agora na operação). */
  separado: boolean;
  blocos: Bloco[];
  /** Só em "Precisa de você agora": o cartão "Precisa de atenção" e as Notificações. */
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
   * `GET /api/inicio`. Com `aproveitar`, usa a resposta que a tela de carregamento acabou de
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

/** "Terça-feira, 06 de outubro de 2026 · 06:40": a data e a hora da resposta. */
export function linhaDaData(iso: string): string {
  const p = partes(iso);
  const semana = p['weekday'].charAt(0).toUpperCase() + p['weekday'].slice(1);
  const mes = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, month: 'long' }).format(
    new Date(iso),
  );
  return `${semana}, ${p['day']} de ${mes} de ${p['year']} · ${p['hour']}:${p['minute']}`;
}

/** "Nada precisa de atenção", "1 ponto precisa de atenção", "5 pontos precisam de atenção" (RN-4). */
export function rotuloDosPontos(quantos: number): string {
  if (quantos === 0) {
    return 'Nada precisa de atenção';
  }
  return quantos === 1
    ? '1 ponto precisa de atenção'
    : `${quantos.toLocaleString('pt-BR')} pontos precisam de atenção`;
}

/** "Viagem extra em conflito": o resumo com a primeira letra maiúscula (RN-10). */
export function comMaiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Separa "/cadastros/onibus?situacao=parado" em rota e parâmetros, para o routerLink. */
export function rotaDoLink(link: string): { caminho: string; parametros: Record<string, string> } {
  const [caminho, consulta] = link.split('?');
  const parametros: Record<string, string> = {};
  new URLSearchParams(consulta ?? '').forEach((valor, chave) => (parametros[chave] = valor));
  return { caminho, parametros };
}
