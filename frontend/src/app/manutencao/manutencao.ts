import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { dataEHora } from '../frota/onibus';

export type StatusDaOs =
  'aberta' | 'em_diagnostico' | 'aguardando_peca' | 'em_execucao' | 'concluida' | 'cancelada';

/** Uma OS (GET /api/manutencao/os e /os/{id}). Instantes em ISO; nulos quando a OS não tem. */
export interface OrdemDeServico {
  id: string;
  /** "OS-0241". */
  numero: string;
  veiculoId: string;
  veiculo: string;
  tipo: 'preventiva' | 'corretiva';
  status: StatusDaOs;
  origem: string;
  descricao: string;
  /** "Própria" ou "Terceirizada — <nome>" (RN-5). */
  oficina: string;
  responsavel: string | null;
  abertura: string;
  previsao: string | null;
  conclusao: string | null;
  impedeRodar: boolean;
  retrabalho: boolean;
  observacao: string | null;
  motivoCancelamento: string | null;
  /** A OS deixa o ônibus na oficina agora (RN-3). */
  deixaNaOficina: boolean;
  /**
   * Horas desde que a OS prende o ônibus (a abertura, a reabertura ou a entrada em execução), só
   * quando deixa na oficina (024 RN-4; 024b RN-13).
   */
  paradoHoras: number | null;
  /** Custos em reais; nulos quando não informados (024b RN-14). */
  custoPecas: number | null;
  custoMaoObra: number | null;
  kmConclusao: number | null;
  reabertaEm: string | null;
  /** Km atual do ônibus, para a dica do modal de conclusão (024b RN-7). */
  kmAtual: number | null;
  versao: number;
  /** Itens do plano ligados à OS (024b RN-10): só no detalhe, nulo nas listas. */
  itensDoPlano: ItemDoPlano[] | null;
  /** Para preencher a edição (024c RN-6). */
  oficinaTipo: TipoDeOficina;
  oficinaNome: string | null;
  /** Quem aponta para a OS, com o link (016c, RN-14); só no detalhe, nulo sem ligação. */
  origemLigada?: OrigemLigada | null;
}

/** "Ocorrência OC-0405 (quebra em viagem)" ou "Aviso: quebrou / não liga" (016c, RN-14). */
export interface OrigemLigada {
  tipo: 'ocorrencia' | 'aviso';
  id: string;
  texto: string;
}

/** A rota de quem aponta para a OS: a ocorrência ou o aviso (016c, RN-14). */
export function rotaDaOrigem(o: OrigemLigada): string[] {
  return o.tipo === 'ocorrencia' ? ['/ocorrencias', o.id] : ['/pendencias', o.id];
}

export type TipoDeOficina = 'propria' | 'terceirizada';

/** Origens da OS no painel "Nova OS" (024c RN-2). */
export type CodigoDaOrigem = 'plano' | 'checklist' | 'trafego' | 'ocorrencia' | 'outra';

export const ORIGENS: readonly { valor: CodigoDaOrigem; rotulo: string }[] = [
  { valor: 'plano', rotulo: 'Plano preventivo' },
  { valor: 'checklist', rotulo: 'Checklist do motorista' },
  { valor: 'trafego', rotulo: 'Tráfego' },
  { valor: 'ocorrencia', rotulo: 'Ocorrência' },
  { valor: 'outra', rotulo: 'Outra' },
];

/** O que o painel "Nova OS" envia (`POST /api/manutencao/os`, 024c RN-2). */
export interface PedidoDeNovaOs {
  onibus: string | null;
  tipo: OrdemDeServico['tipo'] | null;
  itensDoPlano: string[];
  descricao: string;
  origem: CodigoDaOrigem | null;
  ocorrencia: string | null;
  origemOutra: string | null;
  impedeRodar: boolean | null;
  oficina: TipoDeOficina;
  oficinaNome: string | null;
  responsavel: string | null;
  previsao: string | null;
}

/**
 * O que o painel "Editar a OS-0241" envia (`PUT /api/manutencao/os/{id}`, 024c RN-6): sem ônibus e
 * tipo; `origem` nula mantém a gravada; `itensDoPlano` nulo (corretiva) não mexe nos itens.
 */
export interface PedidoDeEdicao {
  versao: number;
  descricao: string;
  origem: CodigoDaOrigem | null;
  ocorrencia: string | null;
  origemOutra: string | null;
  impedeRodar: boolean | null;
  oficina: TipoDeOficina;
  oficinaNome: string | null;
  responsavel: string | null;
  previsao: string | null;
  itensDoPlano: string[] | null;
}

/** Resposta da edição e da correção de custos: a OS como ficou e quantas linhas foram ao histórico. */
export interface ResultadoDaEdicao {
  os: OrdemDeServico;
  mudancas: number;
}

export interface PedidoDeCustos {
  versao: number;
  custoPecas: number;
  custoMaoObra: number;
  motivo: string;
}

/** Resposta de `POST /api/manutencao/os/{id}/concluir` (024b RN-9). */
export interface ResultadoDaConclusao {
  os: OrdemDeServico;
  /** A OS prendia o ônibus e nenhuma outra o prende agora. */
  voltouParaAFrota: boolean;
  itensAtualizados: ItemDoPlano[];
}

export interface PedidoDeConclusao {
  de: StatusDaOs;
  custoPecas: number;
  custoMaoObra: number;
  km: number;
  observacao: string | null;
}

/** Uma entrada do histórico da OS (024b RN-16). Valores sem formatação ("1840.00", "333629"). */
export interface EntradaDoHistoricoDaOs {
  ocorridoEm: string;
  autorNome: string;
  operacao: string;
  alteracoes: { campo: string; antes: string | null; depois: string | null }[];
  motivo: string | null;
}

export interface PaginaDoHistoricoDaOs {
  itens: EntradaDoHistoricoDaOs[];
  pagina: number;
  total: number;
  temMais: boolean;
}

export type SituacaoDoPlano = 'vencida' | 'proxima' | 'em_dia';

/** Um item do plano preventivo (GET /api/manutencao/plano), com o calculado na leitura (RN-2). */
export interface ItemDoPlano {
  id: string;
  veiculoId: string;
  veiculo: string;
  item: string;
  intervaloKm: number | null;
  intervaloDias: number | null;
  ultimoKm: number | null;
  ultimaData: string | null;
  proximoKm: number | null;
  proximaData: string | null;
  faltamKm: number | null;
  faltamDias: number | null;
  situacao: SituacaoDoPlano | null;
  medida: 'km' | 'dias' | null;
  progresso: number;
  /** A OS não concluída nem cancelada ligada ao item, no lugar do "Gerar OS" (024c RN-4). */
  osAberta: { id: string; numero: string } | null;
}

/** A aba Manutenção da ficha do ônibus. */
export interface ManutencaoDoOnibus {
  os: OrdemDeServico[];
  plano: ItemDoPlano[];
}

/** A OS que deixa o ônibus na oficina (campo `oficina` da ficha do ônibus). */
export interface PassagemPelaOficina {
  os: string;
  numero: string;
  status: StatusDaOs;
  previsao: string | null;
}

@Injectable({ providedIn: 'root' })
export class ManutencaoService {
  private readonly http = inject(HttpClient);

  kanban(): Observable<OrdemDeServico[]> {
    return this.http.get<OrdemDeServico[]>('/api/manutencao/os');
  }

  buscar(id: string): Observable<OrdemDeServico> {
    return this.http.get<OrdemDeServico>(`/api/manutencao/os/${id}`);
  }

  plano(): Observable<ItemDoPlano[]> {
    return this.http.get<ItemDoPlano[]>('/api/manutencao/plano');
  }

  doOnibus(id: string): Observable<ManutencaoDoOnibus> {
    return this.http.get<ManutencaoDoOnibus>(`/api/manutencao/onibus/${id}`);
  }

  /** Transição sem dados a pedir (024b RN-2); `de` é o status que a tela conhece (RN-5). */
  mover(id: string, de: StatusDaOs, para: StatusDaOs): Observable<OrdemDeServico> {
    return this.http.post<OrdemDeServico>(`/api/manutencao/os/${id}/mover`, { de, para });
  }

  concluir(id: string, pedido: PedidoDeConclusao): Observable<ResultadoDaConclusao> {
    return this.http.post<ResultadoDaConclusao>(`/api/manutencao/os/${id}/concluir`, pedido);
  }

  cancelar(id: string, de: StatusDaOs, motivo: string): Observable<OrdemDeServico> {
    return this.http.post<OrdemDeServico>(`/api/manutencao/os/${id}/cancelar`, { de, motivo });
  }

  reabrir(id: string, de: StatusDaOs, motivo: string): Observable<OrdemDeServico> {
    return this.http.post<OrdemDeServico>(`/api/manutencao/os/${id}/reabrir`, { de, motivo });
  }

  /** 024c RN-3. */
  abrir(pedido: PedidoDeNovaOs): Observable<OrdemDeServico> {
    return this.http.post<OrdemDeServico>('/api/manutencao/os', pedido);
  }

  /** 024c RN-6 e RN-7. */
  editar(id: string, pedido: PedidoDeEdicao): Observable<ResultadoDaEdicao> {
    return this.http.put<ResultadoDaEdicao>(`/api/manutencao/os/${id}`, pedido);
  }

  /** 024c RN-8. */
  corrigirCustos(id: string, pedido: PedidoDeCustos): Observable<ResultadoDaEdicao> {
    return this.http.post<ResultadoDaEdicao>(`/api/manutencao/os/${id}/custos`, pedido);
  }

  historico(id: string): Observable<PaginaDoHistoricoDaOs> {
    return this.http.get<PaginaDoHistoricoDaOs>(`/api/manutencao/os/${id}/historico`);
  }
}

/** Os 5 perfis da gestão veem a manutenção (CA-6); cliente e motorista nem entram na gestão. */
export const VEEM_MANUTENCAO: readonly string[] = [
  'administrador',
  'diretor',
  'administrativo',
  'trafego',
  'manutencao',
];

export function podeVerManutencao(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MANUTENCAO.includes(perfil);
}

/**
 * Movem, concluem, cancelam e reabrem a OS (024b RN-15); a 024c usa os mesmos para abrir e editar.
 * Administrativo e tráfego só veem. O admin do sistema entra como administrador.
 */
export const MEXEM_NA_OS: readonly string[] = ['administrador', 'diretor', 'manutencao'];

export function podeMexerNaOs(perfil: string | undefined): boolean {
  return !!perfil && MEXEM_NA_OS.includes(perfil);
}

/** As colunas do kanban, na ordem do design (A8). Canceladas ficam no filtro à parte. */
export const COLUNAS: readonly { status: StatusDaOs; rotulo: string }[] = [
  { status: 'aberta', rotulo: 'Aberta' },
  { status: 'em_diagnostico', rotulo: 'Em diagnóstico' },
  { status: 'aguardando_peca', rotulo: 'Aguardando peça' },
  { status: 'em_execucao', rotulo: 'Em execução' },
  { status: 'concluida', rotulo: 'Concluída' },
];

export const ROTULO_DO_STATUS: Record<StatusDaOs, string> = {
  aberta: 'Aberta',
  em_diagnostico: 'Em diagnóstico',
  aguardando_peca: 'Aguardando peça',
  em_execucao: 'Em execução',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

/** Transições permitidas (024b RN-1, massa `transicoes_os`), na ordem dos botões do detalhe. */
export const TRANSICOES: Record<StatusDaOs, readonly StatusDaOs[]> = {
  aberta: ['em_diagnostico', 'em_execucao', 'cancelada'],
  em_diagnostico: ['aguardando_peca', 'em_execucao', 'cancelada'],
  aguardando_peca: ['em_execucao', 'cancelada'],
  em_execucao: ['aguardando_peca', 'concluida'],
  concluida: ['em_diagnostico'],
  cancelada: [],
};

/** OS que ainda se editam (024c RN-6): as abertas. Concluída e cancelada, não. */
export function podeEditarAOs(os: Pick<OrdemDeServico, 'status'>): boolean {
  return os.status !== 'concluida' && os.status !== 'cancelada';
}

/** "Gerar OS" nas linhas vencidas ou próximas do plano, sem OS aberta (024c RN-1 e RN-4). */
export function podeGerarOs(p: ItemDoPlano): boolean {
  return (p.situacao === 'vencida' || p.situacao === 'proxima') && !p.osAberta;
}

/** Falha de rede ou do servidor ao abrir, editar ou corrigir (024c RN-9). */
export const FALHA_AO_SALVAR =
  'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

/** Massa `regras_os.mensagem_campos_faltando` (024b RN-8). */
export const CAMPOS_FALTANDO =
  'Para concluir, informe custo de peças, mão de obra e o km do veículo.';

/** Falha de rede ou do servidor ao mudar o status (024b CA-18). */
export const FALHA_AO_MUDAR =
  'Não foi possível mudar o status agora. Verifique sua conexão e tente de novo.';

/** A mensagem da RN-3 (024b) quando a transição não é permitida; nulo quando é. A API repete a regra. */
export function recusaDaTransicao(de: StatusDaOs, para: StatusDaOs): string | null {
  if (TRANSICOES[de].includes(para)) {
    return null;
  }
  if (de === 'cancelada') {
    return 'OS cancelada não muda de status.';
  }
  if (para === 'aberta') {
    return 'Uma OS não volta para Aberta.';
  }
  if (de === 'concluida') {
    return 'Para reabrir, mova a OS para Em diagnóstico.';
  }
  if (para === 'concluida') {
    return 'Antes de concluir, a OS precisa passar por Em execução.';
  }
  if (de === 'em_execucao' && para === 'cancelada') {
    return 'OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua.';
  }
  const destinos = TRANSICOES[de].map((s) => ROTULO_DO_STATUS[s]);
  const lista =
    destinos.length === 1
      ? destinos[0]
      : `${destinos.slice(0, -1).join(', ')} ou ${destinos[destinos.length - 1]}`;
  return `De ${ROTULO_DO_STATUS[de]}, a OS só pode ir para ${lista}.`;
}

/** Concluir, cancelar e reabrir pedem dados num modal (024b RN-2). */
export function pedeDados(de: StatusDaOs, para: StatusDaOs): boolean {
  return para === 'concluida' || para === 'cancelada' || de === 'concluida';
}

/** Rótulo do botão de cada transição no detalhe (024b RN-4). */
export function rotuloDaAcao(de: StatusDaOs, para: StatusDaOs): string {
  if (de === 'concluida') {
    return 'Reabrir';
  }
  if (para === 'concluida') {
    return 'Concluir';
  }
  if (para === 'cancelada') {
    return 'Cancelar OS';
  }
  return ROTULO_DO_STATUS[para];
}

/** Status que contam no "N OS abertas". */
export const ABERTOS: readonly StatusDaOs[] = [
  'aberta',
  'em_diagnostico',
  'aguardando_peca',
  'em_execucao',
];

export const ROTULO_DO_TIPO_DA_OS: Record<OrdemDeServico['tipo'], string> = {
  preventiva: 'Preventiva',
  corretiva: 'Corretiva',
};

export const ROTULO_DA_SITUACAO: Record<SituacaoDoPlano, string> = {
  vencida: 'Vencida',
  proxima: 'Próxima',
  em_dia: 'Em dia',
};

const MILHAR = new Intl.NumberFormat('pt-BR');

/** 1200 vira "1.200 km" (RN-6). */
export function km(valor: number | null): string {
  return valor == null ? '—' : `${MILHAR.format(valor)} km`;
}

/** "07/10/2026, 12:00" ou "—". */
export function quando(instante: string | null): string {
  return instante ? dataEHora(instante) : '—';
}

/** "2026-12-02" vira "02/12/2026". */
export function dataCurta(dia: string | null): string {
  if (!dia) {
    return '—';
  }
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

const REAIS = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1840 vira "R$ 1.840,00"; nulo vira "—" (024b RN-19). */
export function reais(valor: number | null): string {
  return valor == null ? '—' : `R$ ${REAIS.format(valor)}`;
}

/** 1840 vira "1.840,00", para o campo do modal. */
export function reaisNoCampo(valor: number | null): string {
  return valor == null || Number.isNaN(valor) ? '' : REAIS.format(valor);
}

/** "1.840,00", "1840,5" ou "600" viram números; vazio vira nulo; texto inválido vira NaN. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/\s|R\$/g, '');
  if (!limpo) {
    return null;
  }
  if (!/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpo)) {
    return Number.NaN;
  }
  return Number(limpo.replace(/\./g, '').replace(',', '.'));
}

/** "333.629" ou "333629" vira 333629; vazio vira nulo; texto inválido vira NaN. */
export function lerKm(texto: string): number | null {
  const limpo = texto.replace(/\s|km/gi, '');
  if (!limpo) {
    return null;
  }
  if (!/^-?(\d{1,3}(\.\d{3})+|\d+)$/.test(limpo)) {
    return Number.NaN;
  }
  return Number(limpo.replace(/\./g, ''));
}

/** 333629 vira "333.629", para o campo do modal. */
export function kmNoCampo(valor: number | null): string {
  return valor == null || Number.isNaN(valor) ? '' : MILHAR.format(valor);
}

/** "07/10/2026 12:00", como no histórico da OS (024c RN-7). */
export function previsaoNoCampo(instante: string | null): string {
  return instante ? dataEHora(instante).replace(', ', ' ') : '';
}

const PREVISAO = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/;

/**
 * "08/10/2026 18:00", no fuso de São Paulo, vira o instante ISO; vazio vira nulo; data ou hora
 * inexistente, ou fora do formato, vira `'invalida'`.
 */
export function lerPrevisao(texto: string): string | null | 'invalida' {
  const limpo = texto.trim().replace(/\s+/g, ' ');
  if (!limpo) {
    return null;
  }
  const partes = PREVISAO.exec(limpo);
  if (!partes) {
    return 'invalida';
  }
  const [dia, mes, ano, hora, minuto] = partes.slice(1).map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || hora > 23 || minuto > 59) {
    return 'invalida';
  }
  const palpite = Date.UTC(ano, mes - 1, dia, hora, minuto);
  const noCalendario = new Date(palpite);
  if (noCalendario.getUTCDate() !== dia || noCalendario.getUTCMonth() !== mes - 1) {
    return 'invalida';
  }
  // Diferença entre o relógio de São Paulo e o UTC naquele momento.
  const sp = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(noCalendario);
  const valor = (tipo: string) => Number(sp.find((p) => p.type === tipo)?.value);
  const emSaoPaulo = Date.UTC(
    valor('year'),
    valor('month') - 1,
    valor('day'),
    valor('hour'),
    valor('minute'),
  );
  return new Date(palpite + (palpite - emSaoPaulo)).toISOString().replace('.000Z', 'Z');
}

/** A origem gravada como texto (024 RN-5), de volta às opções do painel de edição (024c RN-6). */
export function origemDaOs(texto: string): {
  origem: CodigoDaOrigem;
  ocorrencia: string;
  outra: string;
} {
  if (texto === 'plano' || texto.startsWith('plano (')) {
    return { origem: 'plano', ocorrencia: '', outra: '' };
  }
  if (texto === 'checklist do motorista') {
    return { origem: 'checklist', ocorrencia: '', outra: '' };
  }
  if (texto === 'tráfego') {
    return { origem: 'trafego', ocorrencia: '', outra: '' };
  }
  const ocorrencia = /^ocorrência (\S+)/.exec(texto);
  if (ocorrencia) {
    return { origem: 'ocorrencia', ocorrencia: ocorrencia[1], outra: '' };
  }
  return { origem: 'outra', ocorrencia: '', outra: texto };
}

const CAMPOS_DA_OS: Record<string, { rotulo: string; valor: (v: string) => string }> = {
  status: { rotulo: 'Status', valor: (v) => ROTULO_DO_STATUS[v as StatusDaOs] ?? v },
  onibus: { rotulo: 'Ônibus', valor: (v) => v },
  tipo: {
    rotulo: 'Tipo',
    valor: (v) => ROTULO_DO_TIPO_DA_OS[v as OrdemDeServico['tipo']] ?? v,
  },
  descricao: { rotulo: 'Descrição', valor: (v) => v },
  origem: { rotulo: 'Origem', valor: (v) => v },
  impedeRodar: { rotulo: 'Impede rodar', valor: (v) => (v === 'true' ? 'sim' : 'não') },
  oficina: { rotulo: 'Oficina', valor: (v) => v },
  responsavel: { rotulo: 'Responsável', valor: (v) => v },
  previsao: { rotulo: 'Previsão', valor: (v) => previsaoNoCampo(v) },
  custoPecas: { rotulo: 'Peças', valor: (v) => reais(Number(v)) },
  custoMaoObra: { rotulo: 'Mão de obra', valor: (v) => reais(Number(v)) },
  kmConclusao: { rotulo: 'Km na conclusão', valor: (v) => km(Number(v)) },
  retrabalho: { rotulo: 'Retrabalho', valor: (v) => (v === 'true' ? 'sim' : 'não') },
  observacao: { rotulo: 'Observação', valor: (v) => v },
};

/**
 * O que aparece em cada entrada do histórico da OS (024b RN-16): "Status: Aberta → Em
 * diagnóstico", "Mão de obra: — → R$ 600,00", "Motivo: …".
 */
export function linhasDoHistoricoDaOs(entrada: EntradaDoHistoricoDaOs): string[] {
  const abriu = entrada.operacao === 'criacao';
  const linhas = entrada.alteracoes
    .filter((a) => CAMPOS_DA_OS[a.campo] || a.campo === 'itemDoPlano')
    .map((a) => {
      if (a.campo === 'itemDoPlano') {
        // "Itens do plano: + Alinhamento e balanceamento" / "− Lubrificação geral" (024c RN-10).
        return a.depois != null ? `Itens do plano: + ${a.depois}` : `Itens do plano: − ${a.antes}`;
      }
      const campo = CAMPOS_DA_OS[a.campo];
      const valor = (v: string | null) => (v == null || v === '' ? '—' : campo.valor(v));
      // "Abriu a OS" mostra só os valores iniciais (024c RN-10).
      return abriu
        ? `${campo.rotulo}: ${valor(a.depois)}`
        : `${campo.rotulo}: ${valor(a.antes)} → ${valor(a.depois)}`;
    });
  if (abriu) {
    linhas.unshift('Abriu a OS');
  }
  if (entrada.motivo) {
    linhas.push(`Motivo: ${entrada.motivo}`);
  }
  return linhas;
}

/** "Próxima revisão de freios em 363.629 km." (024b RN-9). */
function proximoDoItem(p: ItemDoPlano): string {
  const quando = [
    p.proximoKm != null ? km(p.proximoKm) : null,
    p.proximaData ? dataCurta(p.proximaData) : null,
  ]
    .filter((x) => x)
    .join(' ou ');
  const nome = p.item.charAt(0).toLowerCase() + p.item.slice(1);
  return `Próxima ${nome} em ${quando}.`;
}

/**
 * "OS-0238 concluída. O 1015 voltou para a frota. 2 itens do plano preventivo atualizados."
 * (024b RN-9).
 */
export function avisoDaConclusao(r: ResultadoDaConclusao): string {
  const partes = [`${r.os.numero} concluída.`];
  if (r.voltouParaAFrota) {
    partes.push(`O ${r.os.veiculo} voltou para a frota.`);
  }
  if (r.itensAtualizados.length === 1) {
    partes.push(proximoDoItem(r.itensAtualizados[0]));
  } else if (r.itensAtualizados.length > 1) {
    partes.push(`${r.itensAtualizados.length} itens do plano preventivo atualizados.`);
  }
  return partes.join(' ');
}

export function plural(n: number, um: string, varios: string): string {
  return `${MILHAR.format(n)} ${n === 1 ? um : varios}`;
}

/** "faltam 420 km", "vencida há 1.200 km", "faltam 15 dias", pela medida que decide (RN-2). */
export function textoDoFaltam(p: Pick<ItemDoPlano, 'medida' | 'faltamKm' | 'faltamDias'>): string {
  if (p.medida === 'km' && p.faltamKm != null) {
    return p.faltamKm < 0 ? `vencida há ${km(-p.faltamKm)}` : `faltam ${km(p.faltamKm)}`;
  }
  if (p.medida === 'dias' && p.faltamDias != null) {
    const d = p.faltamDias;
    return d < 0
      ? `vencida há ${plural(-d, 'dia', 'dias')}`
      : `${d === 1 ? 'falta' : 'faltam'} ${plural(d, 'dia', 'dias')}`;
  }
  return '—';
}

/** "15.000 km ou 180 dias". */
export function textoDoIntervalo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.intervaloKm != null) {
    partes.push(km(p.intervaloKm));
  }
  if (p.intervaloDias != null) {
    partes.push(plural(p.intervaloDias, 'dia', 'dias'));
  }
  return partes.join(' ou ') || '—';
}

/** "660.934 km · 05/06/2026". */
export function textoDoUltimo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.ultimoKm != null) {
    partes.push(km(p.ultimoKm));
  }
  if (p.ultimaData) {
    partes.push(dataCurta(p.ultimaData));
  }
  return partes.join(' · ') || '—';
}

export function textoDoProximo(p: ItemDoPlano): string {
  const partes: string[] = [];
  if (p.proximoKm != null) {
    partes.push(km(p.proximoKm));
  }
  if (p.proximaData) {
    partes.push(dataCurta(p.proximaData));
  }
  return partes.join(' · ') || '—';
}

/** "parado há 1 h" (RN-4); acima de 48 h, em dias inteiros: "parado há 2 dias". */
export function textoDoParado(os: Pick<OrdemDeServico, 'paradoHoras'>): string | null {
  const horas = os.paradoHoras;
  if (horas == null) {
    return null;
  }
  return horas > 48
    ? `parado há ${plural(Math.floor(horas / 24), 'dia', 'dias')}`
    : `parado há ${MILHAR.format(horas)} h`;
}

/**
 * Quadro da ficha do ônibus na oficina (RN-3, [HIPÓTESE] de texto): "Na oficina pela OS-0241 (em
 * diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala."
 */
export function textoDaOficina(p: PassagemPelaOficina): string {
  const status = ROTULO_DO_STATUS[p.status].toLowerCase();
  const previsao = p.previsao ? `, com previsão de saída em ${dataEHora(p.previsao)}` : '';
  return `Na oficina pela ${p.numero} (${status})${previsao}.`;
}

/** "a cada 15.000 km" ou "a cada 180 dias": a medida que decide a barra (037c, RN-5). */
export function textoDoACada(p: ItemDoPlano): string {
  if (p.medida === 'km' && p.intervaloKm != null) {
    return `a cada ${km(p.intervaloKm)}`;
  }
  if (p.medida === 'dias' && p.intervaloDias != null) {
    return `a cada ${plural(p.intervaloDias, 'dia', 'dias')}`;
  }
  const intervalo = textoDoIntervalo(p);
  return intervalo === '—' ? '—' : `a cada ${intervalo}`;
}
