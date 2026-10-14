import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Alvo, CodigoDaCategoria, Escolha, PedidoDeAviso, problemaDaApi } from './pendencia';

/** Uma opção da "Solução sugerida" (016c, RN-5). */
export interface Opcao {
  /** O perfil pode e ela se aplica (RN-17). */
  mostrar: boolean;
  /** Dá para marcar (sem substituto, "Trocar" fica indisponível). */
  disponivel: boolean;
  /** Como vem. */
  marcada: boolean;
}

export interface Substituto {
  id: string;
  /** "1007" ou "Adriano Gomes". */
  rotulo: string;
  /** "ônibus 1007" ou "Adriano Gomes". */
  nome: string;
  motivo: string | null;
}

export interface ViagemAfetada {
  id: string;
  numero: string;
  saida: string;
  chegada: string | null;
  linha: string | null;
  contrato: string | null;
  cliente: string | null;
  veiculoId: string | null;
  veiculo: string | null;
  motoristaId: string | null;
  motorista: string | null;
  substituto: Substituto | null;
  /** "ida" ou "volta" (041, RN-6). */
  sentido?: string | null;
  /** "Contagem (C. Industrial) → Ferrovale" (041, RN-6). */
  nomeDaLinha?: string | null;
  /** "ônibus 1009" (041, RN-6). */
  nomeDoVeiculo?: string | null;
}

/** A linha e o cliente do topo da solução (041, RN-5). */
export interface Referencia {
  linha: string | null;
  cliente: string | null;
}

/** Um apto da 015b para todas as viagens, com as prévias como ficariam com ele ("Ou usar", 041 RN-6). */
export interface Apto {
  substituto: Substituto;
  texto: string;
  mensagensAosMotoristas: Mensagem[];
  mensagensAoCliente: Mensagem[];
}

/** Uma prévia de mensagem, pelo mesmo canal da 015c (texto e link do WhatsApp). */
export interface Mensagem {
  para: string;
  telefone: string | null;
  texto: string;
  whatsapp: string | null;
}

export interface ConsertoAberto {
  id: string;
  numero: string;
  status: string;
  /** "Conserto já aberto: OS-0241 (em diagnóstico)." */
  texto: string;
}

/** A solução sugerida (RN-1 a RN-5), calculada no servidor. */
export interface Solucao {
  campo: 'veiculo' | 'motorista';
  afetadas: ViagemAfetada[];
  emAndamento: string[];
  avisos: string[];
  nenhuma: string | null;
  consertoRapido: string | null;
  /** "2026-10-06T12:05" (RN-3). */
  prazoSugerido: string | null;
  substituto: string | null;
  motivo: string | null;
  semSubstituto: string | null;
  trocar: Opcao;
  avisarMotoristas: Opcao;
  avisarCliente: Opcao;
  abrirConserto: Opcao;
  mensagensAosMotoristas: Mensagem[];
  mensagensAoCliente: Mensagem[];
  consertoAberto: ConsertoAberto | null;
  /** 041: a hora do cálculo ("06:40"), a linha e o cliente do topo, as notas dos documentos e os aptos. */
  calculadaAs?: string | null;
  referencia?: Referencia | null;
  alertas?: string[];
  aptos?: Apto[];
}

/** O que está marcado na tela. */
export interface Escolhas {
  trocar: boolean;
  avisarMotoristas: boolean;
  avisarCliente: boolean;
  abrirConserto: boolean;
}

export interface ViagemEscolhida {
  id: string;
  veiculoAtual: string | null;
  motoristaAtual: string | null;
  substituto: string | null;
}

export interface PedidoDaSolucao extends Escolhas {
  pendenciaId?: string | null;
  aviso?: PedidoDeAviso | null;
  quemCuida?: (Escolha & { versao: number }) | null;
  viagens: ViagemEscolhida[];
}

/** O que o "Resolver agora" fez (RN-6). */
export interface Aplicada {
  pendencia: string;
  /** "Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados." */
  mensagem: string;
  os: { id: string; numero: string } | null;
  motoristas: Mensagem[];
  clientes: Mensagem[];
}

export const NADA_MARCADO: Escolhas = {
  trocar: false,
  avisarMotoristas: false,
  avisarCliente: false,
  abrirConserto: false,
};

export const FALHA_DA_REDE =
  'Não foi possível aplicar a solução agora. Verifique sua conexão e tente de novo.';
export const FALHA_SEM_NADA = 'Não foi possível aplicar a solução agora. Nada foi alterado.';

/** As opções como vêm marcadas (RN-3 e RN-5). */
export function escolhasIniciais(s: Solucao): Escolhas {
  const vale = (o: Opcao) => o.mostrar && o.disponivel && o.marcada;
  return {
    trocar: vale(s.trocar),
    avisarMotoristas: vale(s.avisarMotoristas),
    avisarCliente: vale(s.avisarCliente),
    abrirConserto: vale(s.abrirConserto),
  };
}

/** Há alguma opção que o perfil pode marcar? Sem nenhuma, só "Só registrar" (RN-17). */
export function temOpcao(s: Solucao): boolean {
  return [s.trocar, s.avisarMotoristas, s.avisarCliente, s.abrirConserto].some(
    (o) => o.mostrar && o.disponivel,
  );
}

/** As viagens com o que a tela mostrava (RN-7); com o "Ou usar" (041), o apto escolhido em todas. */
export function viagensDoPedido(s: Solucao, apto = 0): ViagemEscolhida[] {
  const escolhido = apto > 0 ? s.aptos?.[apto]?.substituto : null;
  return s.afetadas.map((v) => ({
    id: v.id,
    veiculoAtual: v.veiculoId,
    motoristaAtual: v.motoristaId,
    substituto: escolhido?.id ?? v.substituto?.id ?? null,
  }));
}

/** A mensagem de uma recusa do "Resolver agora" (CA-9 e CA-17). */
export function falhaAoAplicar(e: HttpErrorResponse): string {
  if (e.status === 0) {
    return FALHA_DA_REDE;
  }
  const titulo = problemaDaApi(e).title;
  if (titulo && e.status >= 400 && e.status < 500) {
    return titulo;
  }
  return FALHA_SEM_NADA;
}

@Injectable({ providedIn: 'root' })
export class SolucaoService {
  private readonly http = inject(HttpClient);

  /** A solução do aviso que ainda está no modal. */
  doRascunho(categoria: CodigoDaCategoria, alvo: Alvo, impedeRodar: boolean): Observable<Solucao> {
    const params = new HttpParams()
      .set('categoria', categoria)
      .set(alvo.tipo === 'veiculo' ? 'veiculoId' : 'motoristaId', alvo.id)
      .set('impedeRodar', String(impedeRodar));
    return this.http.get<Solucao>('/api/solucao', { params });
  }

  /** A solução do aviso gravado ("Ver solução sugerida"). */
  doAviso(id: string): Observable<Solucao> {
    return this.http.get<Solucao>(`/api/solucao/avisos/${id}`);
  }

  aplicar(pedido: PedidoDaSolucao): Observable<Aplicada> {
    return this.http.post<Aplicada>('/api/solucao/aplicar', pedido);
  }
}
