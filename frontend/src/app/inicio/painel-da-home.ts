import type { PainelDeAlertas, SeveridadeDoAlerta } from '../alertas/alertas-api';
import { projetar } from '../financeiro/caixa';
import type { Caixa } from '../financeiro/caixa';
import {
  ContaDoFinanceiro,
  DestinoDoItem,
  PainelDoFinanceiro,
  competenciaDaDescricao,
  diaMes,
  nomeCurto,
  somar,
} from '../financeiro/financeiro';
import { mesComAno } from '../financeiro/rentabilidade';
import type { OrdemDeServico } from '../manutencao/manutencao';
import { ehMotorista } from '../motoristas/motorista';
import type { MotoristaDaLista } from '../motoristas/motorista';
import type { ResumoDaViagem } from '../viagens/viagem';

/**
 * As contas do Início no layout de painel (out/2026): cada quadro lê a API do próprio módulo, e estas funções
 * só resumem o que a tela desenha. Sem a resposta de um módulo (perfil sem acesso ou falha), o quadro some.
 */

// ---------------------------------------------------------------------------------------------------------
// Viagens de hoje
// ---------------------------------------------------------------------------------------------------------

/** Uma coluna do gráfico do dia: as viagens que saem naquela meia hora, empilhadas pelo status. */
export interface ColunaDoDia {
  /** "06:30". */
  hora: string;
  concluidas: number;
  emAndamento: number;
  programadas: number;
  /** Em % da coluna mais alta. */
  altura: number;
  /** "06:30 · 3 concluídas, 1 em andamento". */
  dica: string;
}

export interface RotaEmAndamento {
  id: string;
  hora: string;
  /** "Contagem (Cidade Industrial) → Ferrovale" ou o código da linha. */
  trajeto: string;
  atrasada: boolean;
  veiculo: string;
}

export interface ResumoDasViagens {
  concluidas: number;
  emAndamento: number;
  programadas: number;
  colunas: ColunaDoDia[];
  /** As marcas do eixo: "04h", "08h"… */
  marcas: string[];
  rotas: RotaEmAndamento[];
}

/** O gráfico vai das 04h (o começo do dia da operação) até 23h30, de meia em meia hora. */
const PRIMEIRA_HORA = 4;
const COLUNAS = (24 - PRIMEIRA_HORA) * 2;
/** Quantas rotas em andamento cabem no quadro. */
export const ROTAS_NO_QUADRO = 4;

function plural(n: number, um: string, varios: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
}

export function resumoDasViagens(viagens: readonly ResumoDaViagem[]): ResumoDasViagens {
  const validas = viagens.filter(
    (v) => !v.excluida && v.status !== 'cancelada' && v.status !== 'nao_realizada',
  );
  const colunas: ColunaDoDia[] = Array.from({ length: COLUNAS }, (_, i) => {
    const minutos = PRIMEIRA_HORA * 60 + i * 30;
    const hora = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${minutos % 60 ? '30' : '00'}`;
    return { hora, concluidas: 0, emAndamento: 0, programadas: 0, altura: 0, dica: '' };
  });
  for (const v of validas) {
    const saida = v.saidaReal ?? v.saidaPrevista;
    if (!saida) {
      continue;
    }
    const [h, m] = saida.split(':').map(Number);
    const i = (h - PRIMEIRA_HORA) * 2 + (m >= 30 ? 1 : 0);
    const c = colunas[i];
    if (!c) {
      continue;
    }
    if (v.status === 'concluida') c.concluidas++;
    else if (v.status === 'em_andamento') c.emAndamento++;
    else c.programadas++;
  }
  const maior = Math.max(1, ...colunas.map((c) => c.concluidas + c.emAndamento + c.programadas));
  for (const c of colunas) {
    const total = c.concluidas + c.emAndamento + c.programadas;
    c.altura = Math.round((total / maior) * 100);
    const partes = [
      c.concluidas ? plural(c.concluidas, 'concluída', 'concluídas') : '',
      c.emAndamento ? `${c.emAndamento} em andamento` : '',
      c.programadas ? plural(c.programadas, 'programada', 'programadas') : '',
    ].filter((p) => p !== '');
    c.dica = `${c.hora} · ${partes.length ? partes.join(', ') : 'nenhuma viagem'}`;
  }
  const rotas = validas
    .filter((v) => v.status === 'em_andamento')
    .map((v) => ({
      id: v.id,
      hora: v.saidaReal ?? v.saidaPrevista ?? '',
      trajeto: v.linhaNome ?? (v.cliente ? `Linha ${v.linha} · ${v.cliente}` : `Linha ${v.linha}`),
      atrasada: v.acimaDaTolerancia,
      veiculo: v.veiculo ?? '—',
    }))
    .sort((a, b) => a.hora.localeCompare(b.hora))
    .slice(0, ROTAS_NO_QUADRO);
  return {
    concluidas: validas.filter((v) => v.status === 'concluida').length,
    emAndamento: validas.filter((v) => v.status === 'em_andamento').length,
    programadas: validas.filter((v) => v.status === 'programada').length,
    colunas,
    marcas: ['04h', '08h', '12h', '16h', '20h', '00h'],
    rotas,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Manutenção e motoristas
// ---------------------------------------------------------------------------------------------------------

/** As OS ainda não concluídas nem canceladas. */
export function osEmAberto(os: readonly OrdemDeServico[]): number {
  return os.filter((o) => o.status !== 'concluida' && o.status !== 'cancelada').length;
}

export interface ResumoDosMotoristas {
  ativos: number;
  aptos: number;
  naoAptos: number;
  /** Os aptos em % dos ativos. */
  percentual: number;
}

/** Apto é o motorista ativo sem documento obrigatório vencido (011b, RN-2). */
export function resumoDosMotoristas(motoristas: readonly MotoristaDaLista[]): ResumoDosMotoristas {
  // Só o cargo Motorista conta (051b, RN-1): mecânicos e outros cargos ficam de fora.
  const ativos = motoristas.filter((m) => m.ativo && ehMotorista(m));
  const aptos = ativos.filter((m) => !m.situacaoDocumental.indisponivel).length;
  return {
    ativos: ativos.length,
    aptos,
    naoAptos: ativos.length - aptos,
    percentual: ativos.length ? Math.round((aptos / ativos.length) * 100) : 0,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Alertas e ocorrências
// ---------------------------------------------------------------------------------------------------------

export interface FiltroDosAlertas {
  severidade: SeveridadeDoAlerta;
  /** "3 vencidos", "1 crítico". */
  texto: string;
}

export interface LinhaDosAlertas {
  severidade: SeveridadeDoAlerta;
  texto: string;
  prazo: string;
}

export interface ResumoDosAlertas {
  filtros: FiltroDosAlertas[];
  linhas: LinhaDosAlertas[];
}

/** Quantas linhas o quadro mostra antes de "Ver todos". */
export const LINHAS_DOS_ALERTAS = 3;

const ROTULOS: Record<SeveridadeDoAlerta, [string, string]> = {
  vencido: ['vencido', 'vencidos'],
  critico: ['crítico', 'críticos'],
  atencao: ['atenção', 'atenção'],
  planejamento: ['em planejamento', 'em planejamento'],
};

const ORDEM: SeveridadeDoAlerta[] = ['vencido', 'critico', 'atencao', 'planejamento'];

/** Os chips por grupo (só os que têm alerta) e os mais urgentes primeiro. */
export function resumoDosAlertas(painel: PainelDeAlertas): ResumoDosAlertas {
  const filtros = ORDEM.map((s) => {
    const n = painel.alertas.filter((a) => a.severidade === s).length;
    return { severidade: s, texto: plural(n, ROTULOS[s][0], ROTULOS[s][1]), n };
  })
    .filter((f) => f.n > 0)
    .map(({ severidade, texto }) => ({ severidade, texto }));
  const linhas = [...painel.alertas]
    .filter((a) => a.severidade !== 'planejamento')
    .sort((a, b) => ORDEM.indexOf(a.severidade) - ORDEM.indexOf(b.severidade))
    .slice(0, LINHAS_DOS_ALERTAS)
    .map((a) => ({ severidade: a.severidade, texto: a.texto, prazo: a.prazo }));
  return { filtros, linhas };
}

// ---------------------------------------------------------------------------------------------------------
// Financeiro
// ---------------------------------------------------------------------------------------------------------

export interface FatiaDoCliente {
  nome: string;
  /** "32%". */
  percentual: string;
  valor: string;
}

export interface ResumoDaReceita {
  /** "Setembro/2026". */
  competencia: string;
  /** "R$ 410.535,00". */
  total: string;
  /** "99,1%". */
  recebimento: string;
  /** De 0 a 100, a barra. */
  recebido: number;
  /** "+12%" ou "−3%" em relação à competência anterior; nulo sem ela. */
  variacao: string | null;
  subiu: boolean;
  clientes: FatiaDoCliente[];
}

/** Quantos clientes aparecem antes de "Outros". */
export const CLIENTES_NA_COMPOSICAO = 4;

function reais(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function porcento(fracao: number, casas = 0): string {
  return `${(fracao * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })}%`;
}

function competenciaAntes(competencia: string): string {
  const ano = Number(competencia.slice(0, 4));
  const mes = Number(competencia.slice(5, 7));
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, '0')}`;
}

function receitasDa(painel: PainelDoFinanceiro, competencia: string): ContaDoFinanceiro[] {
  return painel.contas.filter(
    (c) =>
      c.tipo === 'receber' &&
      (c.competenciaDaMedicao ?? competenciaDaDescricao(c.descricao)) === competencia,
  );
}

/**
 * A receita faturada da última competência (`competenciaAnterior`), quanto dela já entrou, a variação sobre
 * a competência de antes e a fatia de cada cliente. Nulo sem receita na competência.
 */
export function resumoDaReceita(painel: PainelDoFinanceiro): ResumoDaReceita | null {
  const contas = receitasDa(painel, painel.competenciaAnterior);
  const total = somar(contas);
  if (total <= 0) {
    return null;
  }
  const recebido = somar(contas.filter((c) => c.quitadaEm));
  const antes = somar(receitasDa(painel, competenciaAntes(painel.competenciaAnterior)));
  const nomes = new Map(painel.clientes.map((c) => [c.id, nomeCurto(c.nome)]));
  const porCliente = new Map<string, number>();
  for (const c of contas) {
    const nome = (c.clienteId && nomes.get(c.clienteId)) || 'Sem cliente';
    porCliente.set(nome, (porCliente.get(nome) ?? 0) + c.valor);
  }
  const ordenados = [...porCliente].sort((a, b) => b[1] - a[1]);
  const primeiros = ordenados.slice(0, CLIENTES_NA_COMPOSICAO);
  const resto = ordenados.slice(CLIENTES_NA_COMPOSICAO).reduce((t, [, v]) => t + v, 0);
  const fatias = primeiros.map(([nome, valor]) => ({
    nome,
    percentual: porcento(valor / total),
    valor: reais(valor),
  }));
  if (resto > 0) {
    fatias.push({ nome: 'Outros', percentual: porcento(resto / total), valor: reais(resto) });
  }
  return {
    competencia: mesComAno(painel.competenciaAnterior),
    total: reais(total),
    recebimento: porcento(recebido / total, 1),
    recebido: Math.round((recebido / total) * 100),
    variacao:
      antes > 0 ? `${total >= antes ? '+' : '−'}${porcento(Math.abs(total / antes - 1))}` : null,
    subiu: total >= antes,
    clientes: fatias,
  };
}

/** Para onde o "Ver" de um item de atenção do Financeiro leva. */
export function rotaDoDestino(destino: DestinoDoItem): string {
  switch (destino.tipo) {
    case 'medicoes':
      return '/financeiro/medicoes';
    case 'contrato':
      return '/financeiro/rentabilidade';
    case 'lista':
    case 'conta':
    case 'cobrar':
      return '/financeiro/contas';
    default:
      return '/financeiro';
  }
}

// ---------------------------------------------------------------------------------------------------------
// Fluxo de caixa
// ---------------------------------------------------------------------------------------------------------

export interface ColunaDoCaixa {
  data: string;
  /** Em % da faixa entre o menor e o maior saldo da janela (o menor fica com 15%). */
  altura: number;
  negativo: boolean;
  /** "06/10 · saldo R$ 90.800,00". */
  dica: string;
}

export interface ResumoDoCaixa {
  /** O saldo no fim da janela. */
  saldo: string;
  negativo: boolean;
  colunas: ColunaDoCaixa[];
  /** "22/10", a cada 7 dias. */
  marcas: string[];
}

/** O saldo projetado dia a dia (030b, sem a simulação); nulo sem saldo informado. */
export function resumoDoCaixa(caixa: Caixa): ResumoDoCaixa | null {
  if (caixa.saldoHoje === null || caixa.dias.length === 0) {
    return null;
  }
  const dias = projetar(caixa, false);
  const menor = Math.min(...dias.map((d) => d.saldo));
  const faixa = Math.max(...dias.map((d) => d.saldo)) - menor || 1;
  const final = dias[dias.length - 1].saldo;
  return {
    saldo: reais(final),
    negativo: final < 0,
    colunas: dias.map((d) => ({
      data: d.data,
      altura: 15 + Math.round(((d.saldo - menor) / faixa) * 85),
      negativo: d.saldo < 0,
      dica: `${diaMes(d.data)} · saldo ${reais(d.saldo)}`,
    })),
    marcas: dias.filter((_, i) => i % 7 === 0).map((d) => diaMes(d.data)),
  };
}
