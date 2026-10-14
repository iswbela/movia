import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ParamMap } from '@angular/router';
import { Observable } from 'rxjs';

import { normalizar } from '../compartilhado/texto';
import type { Caixa } from './caixa';
import type { Gaveta, Rentabilidade } from './rentabilidade';

// ---------------------------------------------------------------------------------------------------------
// API (GET /api/financeiro)
// ---------------------------------------------------------------------------------------------------------

export interface ClienteDoFinanceiro {
  id: string;
  /** "Atlas Log — Centro de Distribuição". */
  nome: string;
  contatoNome: string | null;
  contatoCargo: string | null;
  /** "(31) 90000-0404": o WhatsApp da cobrança (030d); nulo sem telefone. */
  contatoTelefone: string | null;
}

export interface ContratoDoFinanceiro {
  id: string;
  /** "CT-2024-007". */
  numero: string;
  clienteId: string | null;
}

export type TipoDaConta = 'receber' | 'pagar';

export interface ContaDoFinanceiro {
  id: string;
  /** "receber" é Receita; "pagar", Despesa (RN-3). */
  tipo: TipoDaConta;
  /** "CR-1279", "CP-0901". */
  numero: string;
  /** "NF 1.279 — medição ago/2026"; na conta a pagar, o fornecedor. */
  descricao: string;
  /** "Medição" na conta a receber; a gravada na conta a pagar. */
  categoria: string;
  /** Só na conta a receber. */
  clienteId: string | null;
  /** Número do contrato (RN-5); nulo sem contrato. */
  contrato: string | null;
  /** "2026-09" quando a conta tem medição ligada. */
  competenciaDaMedicao: string | null;
  valor: number;
  /** "2026-10-10". */
  vencimento: string;
  /** Data do recebimento ou do pagamento; nula se não quitada. */
  quitadaEm: string | null;
  /** A última cobrança pelo WhatsApp (030d, RN-10); nula se nunca foi cobrada. */
  ultimaCobranca: UltimaCobranca | null;
}

export type Tom = 'cordial' | 'direto';

/** A última cobrança de uma conta a receber (030d). */
export interface UltimaCobranca {
  /** O dia de São Paulo: "2026-10-06". */
  dia: string;
  /** "06:41". */
  hora: string;
  /** Quem cobrou: "Sr. Lessa". */
  autor: string;
  tom: Tom;
  /** O contato cobrado: "Diego Furtado". */
  contato: string;
}

/** "De onde vem" a conta (030d, GET /api/financeiro/contas/:id). */
export interface DeOndeVem {
  contaId: string;
  /** Nulo sem contrato identificado e na conta a pagar. */
  contrato: {
    id: string;
    numero: string;
    /** "fixo_mensal_por_veiculo", "por_viagem" ou "por_km". */
    modelo: string | null;
    objeto: string | null;
    vigenciaInicio: string;
    vigenciaFim: string;
  } | null;
  /** O mês da conta: "2026-08"; nulo sem mês. */
  competencia: string | null;
  /** A medição do mês da conta no sistema; nula sem ela. */
  medicao: {
    id: string;
    competencia: string;
    status: string;
    previstas: number;
    realizadas: number;
    extras: number;
    pontualidade: number | null;
    kmEmLinha: number;
  } | null;
  /** O dia da viagem mais antiga no sistema; nulo sem viagem. */
  viagensDesde: string | null;
  /** A medição do contrato no mês anterior ao de hoje; nula sem ela. */
  mesAnterior: { competencia: string; valor: number; faturada: boolean } | null;
}

export interface MedicaoNaoEnviada {
  id: string;
  contrato: string | null;
  cliente: string | null;
  /** "rascunho", "em_conferencia" ou "contestada". */
  status: string;
  valor: number;
}

export interface PainelDoFinanceiro {
  /** O dia de São Paulo: "2026-10-06". */
  hoje: string;
  /** A hora da leitura: "06:40". */
  hora: string;
  clientes: ClienteDoFinanceiro[];
  contratos: ContratoDoFinanceiro[];
  contas: ContaDoFinanceiro[];
  /** "2026-09". */
  competenciaAnterior: string;
  medicoesNaoEnviadas: MedicaoNaoEnviada[];
}

@Injectable({ providedIn: 'root' })
export class FinanceiroService {
  private readonly http = inject(HttpClient);

  consultar(): Observable<PainelDoFinanceiro> {
    return this.http.get<PainelDoFinanceiro>('/api/financeiro');
  }

  /** O caixa projetado dos próximos 30 dias (030b), à parte: se falhar, o resto da tela continua. */
  caixa(): Observable<Caixa> {
    return this.http.get<Caixa>('/api/financeiro/caixa');
  }

  /** A rentabilidade da última competência com custos (030c), à parte: se falhar, o resto continua. */
  rentabilidade(): Observable<Rentabilidade> {
    return this.http.get<Rentabilidade>('/api/rentabilidade');
  }

  /** A gaveta do contrato (030c, RN-9). */
  gaveta(contratoId: string): Observable<Gaveta> {
    return this.http.get<Gaveta>(`/api/rentabilidade/contratos/${contratoId}`);
  }

  /** "De onde vem" a conta (030d, RN-3 e RN-4). */
  deOndeVem(contaId: string): Observable<DeOndeVem> {
    return this.http.get<DeOndeVem>(`/api/financeiro/contas/${contaId}`);
  }

  /** Registra a cobrança da nota vencida pelo WhatsApp (030d, RN-7 e RN-8). */
  cobrar(contaId: string, tom: Tom, texto: string): Observable<UltimaCobranca> {
    return this.http.post<UltimaCobranca>(`/api/financeiro/contas/${contaId}/cobrancas`, {
      tom,
      texto,
    });
  }
}

/** Quem vê o Financeiro (RN-17). */
export const VEEM_O_FINANCEIRO: readonly string[] = ['administrador', 'diretor', 'administrativo'];

export function podeVerOFinanceiro(perfil: string | undefined): boolean {
  return !!perfil && VEEM_O_FINANCEIRO.includes(perfil);
}

// ---------------------------------------------------------------------------------------------------------
// Estado da tela, no endereço (RN-2)
// ---------------------------------------------------------------------------------------------------------

export type Periodo =
  'hoje' | 'semana' | 'mes' | 'mes-anterior' | 'trimestre' | 'ano' | 'personalizado';

export const PERIODOS: { chave: Periodo; rotulo: string }[] = [
  { chave: 'hoje', rotulo: 'Hoje' },
  { chave: 'semana', rotulo: 'Esta semana' },
  { chave: 'mes', rotulo: 'Este mês' },
  { chave: 'mes-anterior', rotulo: 'Mês anterior' },
  { chave: 'trimestre', rotulo: 'Este trimestre' },
  { chave: 'ano', rotulo: 'Este ano' },
  { chave: 'personalizado', rotulo: 'Personalizado' },
];

export type Situacao = 'aberta' | 'vencida' | 'quitada';
export type Aba = 'todas' | 'receber' | 'pagar';
export type CampoDaOrdem = 'data' | 'valor';

export interface Filtros {
  /** Id do cliente. */
  cliente: string;
  /** Número do contrato. */
  contrato: string;
  categoria: string;
  tipo: '' | TipoDaConta;
  status: '' | Situacao;
}

export const SEM_FILTROS: Filtros = {
  cliente: '',
  contrato: '',
  categoria: '',
  tipo: '',
  status: '',
};

export interface EstadoDaTela {
  periodo: Periodo;
  /** Só no personalizado: "2026-09-01". */
  de: string | null;
  ate: string | null;
  filtros: Filtros;
  aba: Aba;
  busca: string;
  ordem: { campo: CampoDaOrdem; direcao: 1 | -1 };
}

const PERIODOS_VALIDOS = new Set(PERIODOS.map((p) => p.chave));
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lê o estado do endereço: `periodo` (sem ele, Este mês), `de` e `ate` (personalizado), `cliente`,
 * `contrato`, `categoria`, `tipo` (receita ou despesa), `status` (aberta, vencida ou quitada), `aba`
 * (receber ou pagar; sem ela, Todas), `busca` e `ordem` (data, -data, valor ou -valor).
 */
export function lerEstado(p: ParamMap): EstadoDaTela {
  const periodo = (p.get('periodo') ?? 'mes') as Periodo;
  const tipo = p.get('tipo');
  const status = p.get('status');
  const aba = p.get('aba');
  const ordem = p.get('ordem') ?? 'data';
  const data = (chave: string) => {
    const v = p.get(chave);
    return v && DATA_ISO.test(v) ? v : null;
  };
  return {
    periodo: PERIODOS_VALIDOS.has(periodo) ? periodo : 'mes',
    de: data('de'),
    ate: data('ate'),
    filtros: {
      cliente: p.get('cliente') ?? '',
      contrato: p.get('contrato') ?? '',
      categoria: p.get('categoria') ?? '',
      tipo: tipo === 'receita' ? 'receber' : tipo === 'despesa' ? 'pagar' : '',
      status: status === 'aberta' || status === 'vencida' || status === 'quitada' ? status : '',
    },
    aba: aba === 'receber' || aba === 'pagar' ? aba : 'todas',
    busca: p.get('busca') ?? '',
    ordem: {
      campo: ordem.replace('-', '') === 'valor' ? 'valor' : 'data',
      direcao: ordem.startsWith('-') ? -1 : 1,
    },
  };
}

/** Os parâmetros do endereço para os filtros (vazios saem). */
export function parametrosDosFiltros(f: Filtros): Record<string, string | null> {
  return {
    cliente: f.cliente || null,
    contrato: f.contrato || null,
    categoria: f.categoria || null,
    tipo: f.tipo === 'receber' ? 'receita' : f.tipo === 'pagar' ? 'despesa' : null,
    status: f.status || null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Datas e números
// ---------------------------------------------------------------------------------------------------------

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function utc(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** "2026-10-06" mais 7 dias vira "2026-10-13". */
export function somarDias(data: string, dias: number): string {
  const d = utc(data);
  d.setUTCDate(d.getUTCDate() + dias);
  return iso(d);
}

/** Dias de `de` até `ate`. */
export function diasEntre(de: string, ate: string): number {
  return Math.round((utc(ate).getTime() - utc(de).getTime()) / 86_400_000);
}

/** "06/10". */
export function diaMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** "06/10/2026". */
export function diaMesAno(data: string): string {
  return `${diaMes(data)}/${data.slice(0, 4)}`;
}

/** "ter". */
export function diaDaSemanaCurto(data: string): string {
  return DIAS_CURTOS[utc(data).getUTCDay()];
}

/** "quinta". */
export function diaDaSemana(data: string): string {
  return DIAS[utc(data).getUTCDay()];
}

/** "2026-09" vira "setembro". */
export function nomeDoMes(competencia: string): string {
  return MESES[Number(competencia.slice(5, 7)) - 1];
}

/** "2026-09-10" vira "setembro/2026". */
export function mesEAno(data: string): string {
  return `${nomeDoMes(data)}/${data.slice(0, 4)}`;
}

function ultimoDiaDoMes(ano: number, mes: number): string {
  return iso(new Date(Date.UTC(ano, mes, 0)));
}

/** RN-7: o intervalo do período, com as datas do personalizado trocadas se vierem invertidas. */
export function intervalo(
  periodo: Periodo,
  hoje: string,
  de: string | null = null,
  ate: string | null = null,
): [string, string] {
  const [a, m] = hoje.split('-').map(Number);
  switch (periodo) {
    case 'hoje':
      return [hoje, hoje];
    case 'semana': {
      const dia = utc(hoje).getUTCDay();
      const segunda = somarDias(hoje, -((dia + 6) % 7));
      return [segunda, somarDias(segunda, 6)];
    }
    case 'mes-anterior': {
      const ano = m === 1 ? a - 1 : a;
      const mes = m === 1 ? 12 : m - 1;
      return [`${ano}-${String(mes).padStart(2, '0')}-01`, ultimoDiaDoMes(ano, mes)];
    }
    case 'trimestre': {
      const inicio = Math.floor((m - 1) / 3) * 3 + 1;
      return [`${a}-${String(inicio).padStart(2, '0')}-01`, ultimoDiaDoMes(a, inicio + 2)];
    }
    case 'ano':
      return [`${a}-01-01`, `${a}-12-31`];
    case 'personalizado': {
      const [pa, pb] = intervaloPersonalizadoInicial(hoje);
      const r: [string, string] = [de ?? pa, ate ?? pb];
      return r[0] > r[1] ? [r[1], r[0]] : r;
    }
    default:
      return [`${a}-${String(m).padStart(2, '0')}-01`, ultimoDiaDoMes(a, m)];
  }
}

/** RN-7: ao entrar no personalizado, do 1º dia do mês anterior ao último dia do mês de hoje [HIPÓTESE]. */
export function intervaloPersonalizadoInicial(hoje: string): [string, string] {
  const [a, m] = hoje.split('-').map(Number);
  return [intervalo('mes-anterior', hoje)[0], ultimoDiaDoMes(a, m)];
}

/** "01/10/2026 a 31/10/2026"; um dia só: "06/10/2026". */
export function rotuloDoIntervalo([a, b]: [string, string]): string {
  return a === b ? diaMesAno(a) : `${diaMesAno(a)} a ${diaMesAno(b)}`;
}

export function rotuloDoPeriodo(periodo: Periodo): string {
  return PERIODOS.find((p) => p.chave === periodo)!.rotulo;
}

/** Reais sem centavos: "R$ 410.618"; negativo, "−R$ 23.790". */
export function reaisInteiros(valor: number): string {
  const texto = Math.round(Math.abs(valor)).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  return `${Math.round(valor) < 0 ? '−' : ''}R$ ${texto}`;
}

/** Soma em centavos, para não acumular erro de ponto flutuante. */
export function somar(contas: readonly { valor: number }[]): number {
  return contas.reduce((t, c) => t + Math.round(c.valor * 100), 0) / 100;
}

/** RN-4: o nome do cadastro até o primeiro " — ". */
export function nomeCurto(nome: string): string {
  return nome.split(' — ')[0];
}

/** A descrição até o primeiro " — " ("NF 1.282"). */
export function descricaoCurta(descricao: string): string {
  return descricao.split(' — ')[0];
}

/** RN-3: a data do recebimento ou do pagamento, se quitada; senão, o vencimento. */
export function dataDeReferencia(c: ContaDoFinanceiro): string {
  return c.quitadaEm ?? c.vencimento;
}

/** RN-3: quitada, vencida (antes de hoje e não quitada) ou em aberto. */
export function situacao(c: ContaDoFinanceiro, hoje: string): Situacao {
  if (c.quitadaEm) {
    return 'quitada';
  }
  return c.vencimento < hoje ? 'vencida' : 'aberta';
}

/** RN-6: a data mais antiga (vencimento ou quitação) entre as contas; nula sem conta. */
export function dataMaisAntiga(contas: readonly ContaDoFinanceiro[]): string | null {
  let menor: string | null = null;
  for (const c of contas) {
    for (const d of [c.vencimento, c.quitadaEm]) {
      if (d && (menor === null || d < menor)) {
        menor = d;
      }
    }
  }
  return menor;
}

/** "Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026" (RN-6). */
export function textoDeHoje(painel: PainelDoFinanceiro): string {
  const hoje = `Hoje: ${diaDaSemanaCurto(painel.hoje)} ${diaMesAno(painel.hoje)}, ${painel.hora}`;
  const desde = dataMaisAntiga(painel.contas);
  return desde ? `${hoje} · dados desde ${mesEAno(desde)}` : hoje;
}

// ---------------------------------------------------------------------------------------------------------
// Filtros e Visão do período
// ---------------------------------------------------------------------------------------------------------

export function noPeriodo(
  contas: readonly ContaDoFinanceiro[],
  [a, b]: [string, string],
): ContaDoFinanceiro[] {
  return contas.filter((c) => {
    const ref = dataDeReferencia(c);
    return ref >= a && ref <= b;
  });
}

/** RN-8: filtro por cliente ou contrato deixa as despesas de fora (elas não têm cliente). */
export function atende(c: ContaDoFinanceiro, f: Filtros, hoje: string): boolean {
  return (
    (!f.cliente || c.clienteId === f.cliente) &&
    (!f.contrato || c.contrato === f.contrato) &&
    (!f.categoria || c.categoria === f.categoria) &&
    (!f.tipo || c.tipo === f.tipo) &&
    (!f.status || situacao(c, hoje) === f.status)
  );
}

export interface Opcao {
  valor: string;
  rotulo: string;
}

export interface Selecao {
  chave: keyof Filtros;
  rotulo: string;
  opcoes: Opcao[];
}

/** As categorias das contas a pagar da empresa, em ordem alfabética. */
export function categoriasDasDespesas(painel: PainelDoFinanceiro): string[] {
  return [...new Set(painel.contas.filter((c) => c.tipo === 'pagar').map((c) => c.categoria))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR'),
  );
}

/** RN-8: as 5 seleções da faixa de filtros. */
export function selecoes(painel: PainelDoFinanceiro): Selecao[] {
  const clientes = new Map(painel.clientes.map((c) => [c.id, nomeCurto(c.nome)]));
  return [
    {
      chave: 'cliente',
      rotulo: 'Cliente',
      opcoes: [
        { valor: '', rotulo: 'Todos' },
        ...painel.clientes.map((c) => ({ valor: c.id, rotulo: nomeCurto(c.nome) })),
      ],
    },
    {
      chave: 'contrato',
      rotulo: 'Contrato',
      opcoes: [
        { valor: '', rotulo: 'Todos' },
        ...painel.contratos.map((c) => {
          const cliente = c.clienteId ? clientes.get(c.clienteId) : undefined;
          return { valor: c.numero, rotulo: cliente ? `${c.numero} · ${cliente}` : c.numero };
        }),
      ],
    },
    {
      chave: 'categoria',
      rotulo: 'Categoria',
      opcoes: [
        { valor: '', rotulo: 'Todas' },
        { valor: 'Medição', rotulo: 'Medição (receita)' },
        ...categoriasDasDespesas(painel).map((c) => ({ valor: c, rotulo: c })),
      ],
    },
    {
      chave: 'tipo',
      rotulo: 'Tipo',
      opcoes: [
        { valor: '', rotulo: 'Receitas e despesas' },
        { valor: 'receber', rotulo: 'Receitas' },
        { valor: 'pagar', rotulo: 'Despesas' },
      ],
    },
    {
      chave: 'status',
      rotulo: 'Status',
      opcoes: [
        { valor: '', rotulo: 'Todos' },
        { valor: 'aberta', rotulo: 'Em aberto' },
        { valor: 'vencida', rotulo: 'Vencida' },
        { valor: 'quitada', rotulo: 'Paga ou recebida' },
      ],
    },
  ];
}

/** Os chips dos filtros ativos: "Cliente: Atlas Log". */
export function filtrosAtivos(
  painel: PainelDoFinanceiro,
  f: Filtros,
): { chave: keyof Filtros; texto: string }[] {
  return selecoes(painel)
    .filter((s) => !!f[s.chave])
    .map((s) => ({
      chave: s.chave,
      texto: `${s.rotulo}: ${s.opcoes.find((o) => o.valor === f[s.chave])?.rotulo ?? f[s.chave]}`,
    }));
}

export interface Barra {
  chave: string;
  rotulo: string;
  dica: string;
  valor: string;
  percentual: string;
  largura: number;
  selecionada: boolean;
  vazia: boolean;
}

export interface Visao {
  receitas: string;
  receitasDetalhe: string;
  despesas: string;
  despesasDetalhe: string;
  rotuloDoResultado: string;
  resultado: string;
  resultadoNegativo: boolean;
  resultadoDetalhe: string;
  porCliente: Barra[];
  porCategoria: Barra[];
  quantasCategorias: number;
}

function partes(contas: ContaDoFinanceiro[], hoje: string, quitada: string): string {
  const soma = (s: Situacao) => somar(contas.filter((c) => situacao(c, hoje) === s));
  const lista: string[] = [];
  const q = soma('quitada');
  const a = soma('aberta');
  const v = soma('vencida');
  if (q) lista.push(`${reaisInteiros(q)} ${quitada}`);
  if (a) lista.push(`${reaisInteiros(a)} em aberto`);
  if (v) lista.push(`${reaisInteiros(v)} vencido`);
  return lista.length ? lista.join(' · ') : 'nada no período';
}

function pct(parte: number, total: number, casas = 0): string {
  return `${((parte / total) * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })}%`;
}

/** RN-9: os três números e os dois gráficos, sobre as contas do período nos filtros. */
export function visao(
  painel: PainelDoFinanceiro,
  selecionadas: ContaDoFinanceiro[],
  f: Filtros,
): Visao {
  const hoje = painel.hoje;
  const receitas = selecionadas.filter((c) => c.tipo === 'receber');
  const despesas = selecionadas.filter((c) => c.tipo === 'pagar');
  const totalR = somar(receitas);
  const totalD = somar(despesas);
  const resultado = Math.round((totalR - totalD) * 100) / 100;
  const aberto = selecionadas.some((c) => situacao(c, hoje) !== 'quitada');

  const barras = (
    itens: { chave: string; rotulo: string; nome: string; contas: ContaDoFinanceiro[] }[],
    total: number,
    selecionada: string,
    dica: (nome: string, v: number, n: number) => string,
  ): Barra[] =>
    itens
      .map((i) => ({ ...i, v: somar(i.contas) }))
      .sort((x, y) => y.v - x.v)
      .map((i) => ({
        chave: i.chave,
        rotulo: i.rotulo,
        dica: dica(i.nome, i.v, i.contas.length),
        valor: i.v ? reaisInteiros(i.v) : '—',
        percentual: total && i.v ? pct(i.v, total) : '',
        largura: total ? (i.v / total) * 100 : 0,
        selecionada: selecionada === i.chave,
        vazia: !i.v,
      }));

  const categorias = categoriasDasDespesas(painel);
  return {
    receitas: reaisInteiros(totalR),
    receitasDetalhe: partes(receitas, hoje, 'recebido'),
    despesas: reaisInteiros(totalD),
    despesasDetalhe: partes(despesas, hoje, 'pago'),
    rotuloDoResultado: aberto ? 'Resultado previsto' : 'Resultado',
    resultado: (resultado > 0 ? '+' : '') + reaisInteiros(resultado),
    resultadoNegativo: resultado < 0,
    resultadoDetalhe: aberto
      ? 'inclui contas ainda não pagas ou recebidas'
      : 'tudo já pago e recebido',
    porCliente: barras(
      painel.clientes.map((c) => ({
        chave: c.id,
        rotulo: nomeCurto(c.nome),
        nome: c.nome,
        contas: receitas.filter((r) => r.clienteId === c.id),
      })),
      totalR,
      f.cliente,
      (nome, v) =>
        v
          ? `${nome} · ${reaisInteiros(v)} (${pct(v, totalR, 1)} das receitas do período)`
          : `${nome} · sem receita no período`,
    ),
    porCategoria: barras(
      categorias.map((c) => ({
        chave: c,
        rotulo: c,
        nome: c,
        contas: despesas.filter((d) => d.categoria === c),
      })),
      totalD,
      f.categoria,
      (nome, v, n) =>
        v
          ? `${nome} · ${reaisInteiros(v)} em ${n} ${n > 1 ? 'contas' : 'conta'} (${pct(v, totalD, 1)})`
          : `${nome} · nada no período`,
    ),
    quantasCategorias: categorias.length,
  };
}

export interface AvisoDoPeriodo {
  titulo: string;
  texto: string;
  acao: string;
  periodo: Periodo;
}

/** RN-10: o aviso no lugar da Visão quando o período não tem nenhuma conta (antes dos filtros). */
export function avisoDoPeriodoVazio(
  painel: PainelDoFinanceiro,
  periodo: Periodo,
  [a, b]: [string, string],
): AvisoDoPeriodo {
  const hoje = painel.hoje;
  const desde = dataMaisAntiga(painel.contas);
  const inicioDosDados = desde ? `${desde.slice(0, 7)}-01` : null;
  if (inicioDosDados && b < inicioDosDados) {
    return {
      titulo: 'Sem dados neste período',
      texto: `Os registros do Movia começam em ${mesEAno(desde!)}. Não há receitas nem despesas antes disso — nada foi estimado para preencher.`,
      acao: 'Ver este mês',
      periodo: 'mes',
    };
  }
  const proximas = painel.contas
    .filter((c) => !c.quitadaEm && c.vencimento > b)
    .sort((x, y) => x.vencimento.localeCompare(y.vencimento) || x.numero.localeCompare(y.numero));
  if (a > somarDias(hoje, 30) || proximas.length === 0) {
    const fimDoMes = intervalo('mes', hoje)[1];
    return {
      titulo: `Nenhuma conta lançada para ${rotuloDoIntervalo([a, b])}`,
      texto: `Ainda não há receitas nem despesas com vencimento neste intervalo. Elas aparecem aqui quando forem lançadas (as medições de ${nomeDoMes(hoje)} fecham em ${diaMes(somarDias(fimDoMes, 1))}).`,
      acao: 'Ver este mês',
      periodo: 'mes',
    };
  }
  const dia = proximas[0].vencimento;
  const doDia = proximas.filter((c) => c.vencimento === dia);
  return {
    titulo:
      periodo === 'hoje'
        ? `Nada vence hoje, ${diaMes(hoje)}`
        : `Nada vence em ${rotuloDoIntervalo([a, b])}`,
    texto: `Próximo vencimento: ${diaDaSemanaCurto(dia)}, ${diaMes(dia)} — ${doDia
      .map((c) => descricaoCurta(c.descricao))
      .join(' e ')} (${reaisInteiros(somar(doDia))}).`,
    acao: 'Ver esta semana',
    periodo: 'semana',
  };
}

// ---------------------------------------------------------------------------------------------------------
// O que precisa de atenção (RN-11)
// ---------------------------------------------------------------------------------------------------------

/** O destino do botão de um item. */
export type DestinoDoItem =
  | { tipo: 'lista'; aba: Aba; periodo: Periodo; status: '' | Situacao }
  | { tipo: 'medicoes'; competencia: string }
  | { tipo: 'caixa'; dia: string }
  | { tipo: 'contrato'; contratoId: string }
  /** A gaveta da conta (030d, "Ver a nota"). */
  | { tipo: 'conta'; contaId: string }
  /** O modal da cobrança (030d, "Cobrar o Diego"). */
  | { tipo: 'cobrar'; contaId: string };

export interface ItemDeAtencao {
  cor: 'vermelho' | 'laranja' | 'cinza';
  /** Com o selo azul "projeção" (030b). */
  projecao?: boolean;
  /** Com o selo roxo "estimativa" e o prazo em roxo (030c, RN-8). */
  estimativa?: boolean;
  titulo: string;
  contexto: string;
  valor: string;
  prazo: string;
  acao: string;
  /** O botão escuro da ação principal ("Cobrar o Diego", 030d, RN-11). */
  escuro?: boolean;
  destino: DestinoDoItem;
}

const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** "medição ago/2026" na descrição vira "2026-08". */
export function competenciaDaDescricao(descricao: string): string | null {
  const m = /medição (\w{3})\/(\d{4})/i.exec(descricao);
  if (!m) {
    return null;
  }
  const mes = MESES_CURTOS.indexOf(m[1].toLowerCase());
  return mes < 0 ? null : `${m[2]}-${String(mes + 1).padStart(2, '0')}`;
}

function juntar(partes: string[]): string {
  return partes.length <= 1
    ? partes.join('')
    : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** "hoje", "amanhã", "na quinta", "no sábado". */
function quando(dia: string, hoje: string): string {
  const d = diasEntre(hoje, dia);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  const nome = diaDaSemana(dia);
  return nome === 'sábado' || nome === 'domingo' ? `no ${nome}` : `na ${nome}`;
}

/** "hoje", "amanhã", "em 2 dias". */
function prazoDoPagamento(dias: number): string {
  return dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`;
}

const STATUS_DA_MEDICAO: Record<string, string> = {
  rascunho: 'rascunho',
  em_conferencia: 'em conferência',
  contestada: 'contestada',
};

/** Os itens de atenção desta demanda, na ordem: vencidas, pagamentos dos próximos dias e medições. */
export function itensDeAtencao(painel: PainelDoFinanceiro): ItemDeAtencao[] {
  const hoje = painel.hoje;
  const clientes = new Map(painel.clientes.map((c) => [c.id, c]));
  const itens: ItemDeAtencao[] = [];

  // 1. Conta a receber vencida, uma por conta.
  painel.contas
    .filter((c) => c.tipo === 'receber' && situacao(c, hoje) === 'vencida')
    .sort((x, y) => x.vencimento.localeCompare(y.vencimento) || x.numero.localeCompare(y.numero))
    .forEach((c) => {
      const cliente = c.clienteId ? clientes.get(c.clienteId) : undefined;
      const competencia = c.competenciaDaMedicao ?? competenciaDaDescricao(c.descricao);
      const dias = diasEntre(c.vencimento, hoje);
      const nota = `${descricaoCurta(c.descricao)}${cliente ? ` da ${nomeCurto(cliente.nome)}` : ''}`;
      const comum = {
        cor: 'vermelho' as const,
        valor: reaisInteiros(c.valor),
        prazo: `vencida há ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
      };
      const ultima = c.ultimaCobranca;
      // 030d, RN-10: cobrada hoje, segue vencida e aguarda a resposta.
      if (ultima && ultima.dia === hoje) {
        itens.push({
          ...comum,
          titulo: `${nota} segue vencida`,
          contexto: `Cobrança enviada ao ${primeiroNome(ultima.contato)} hoje às ${ultima.hora} pelo WhatsApp (tom ${ultima.tom}) · aguardando resposta`,
          acao: 'Ver a nota',
          destino: { tipo: 'conta', contaId: c.id },
        });
        return;
      }
      const contexto: string[] = [];
      if (competencia) contexto.push(`Medição de ${nomeDoMes(competencia)}`);
      contexto.push(`venceu em ${diaMes(c.vencimento)}`);
      if (cliente?.contatoNome) {
        contexto.push(
          `contato: ${cliente.contatoNome}${cliente.contatoCargo ? `, ${cliente.contatoCargo}` : ''}`,
        );
      }
      if (ultima) contexto.push(`última cobrança em ${diaMes(ultima.dia)}`);
      const cobravel = podeCobrar(c, cliente, hoje);
      // 030d, RN-5: sem telefone, não há "Cobrar" [HIPÓTESE no texto].
      if (!cobravel) contexto.push('sem telefone do contato');
      itens.push({
        ...comum,
        titulo: `${nota} está vencida`,
        contexto: contexto.join(' · '),
        // 030d, RN-11: "Cobrar o Diego" abre o modal direto; sem telefone, "Ver a nota" abre a gaveta.
        acao: cobravel ? `Cobrar o ${primeiroNome(cliente!.contatoNome!)}` : 'Ver a nota',
        escuro: cobravel,
        destino: cobravel ? { tipo: 'cobrar', contaId: c.id } : { tipo: 'conta', contaId: c.id },
      });
    });

  // 2. Pagamentos de hoje até depois de amanhã [HIPÓTESE, P-4].
  const limite = somarDias(hoje, 2);
  const pagamentos = painel.contas
    .filter(
      (c) => c.tipo === 'pagar' && !c.quitadaEm && c.vencimento >= hoje && c.vencimento <= limite,
    )
    .sort((x, y) => x.vencimento.localeCompare(y.vencimento) || x.numero.localeCompare(y.numero));
  if (pagamentos.length > 0) {
    const dias = [...new Set(pagamentos.map((c) => c.vencimento))];
    const grupos = dias.map((dia) => {
      const doDia = pagamentos.filter((c) => c.vencimento === dia);
      return `${juntar(doDia.map((c) => `${descricaoCurta(c.descricao)} (${reaisInteiros(c.valor)})`))} ${quando(dia, hoje)}`;
    });
    const n = pagamentos.length;
    itens.push({
      cor: 'laranja',
      titulo: `${n} ${n === 1 ? 'pagamento' : 'pagamentos'} até ${diaDaSemana(limite)}, ${diaMes(limite)}`,
      contexto: grupos.join(' · '),
      valor: reaisInteiros(somar(pagamentos)),
      prazo: prazoDoPagamento(diasEntre(hoje, dias[0])),
      acao: 'Ver as contas',
      destino: { tipo: 'lista', aba: 'pagar', periodo: 'semana', status: '' },
    });
  }

  // 3. Medições do mês anterior não enviadas.
  const medicoes = painel.medicoesNaoEnviadas;
  if (medicoes.length > 0) {
    const mes = nomeDoMes(painel.competenciaAnterior);
    const n = medicoes.length;
    itens.push({
      cor: 'cinza',
      titulo:
        n === 1
          ? `1 medição de ${mes} ainda não foi enviada`
          : `${n} medições de ${mes} ainda não foram enviadas`,
      contexto: `${juntar(
        medicoes.map(
          (m) =>
            `${nomeCurto(m.cliente ?? m.contrato ?? 'Contrato')} (${STATUS_DA_MEDICAO[m.status] ?? m.status}, ${reaisInteiros(m.valor)})`,
        ),
      )} · sem envio, não há nota`,
      valor: reaisInteiros(somar(medicoes)),
      prazo: `competência ${MESES_CURTOS[Number(painel.competenciaAnterior.slice(5, 7)) - 1]}`,
      acao: 'Abrir medições',
      destino: { tipo: 'medicoes', competencia: painel.competenciaAnterior },
    });
  }
  return itens;
}

// ---------------------------------------------------------------------------------------------------------
// Cobrança pelo WhatsApp (030d)
// ---------------------------------------------------------------------------------------------------------

/** RN-5: a primeira palavra do contato que não termina em ponto ("Enf. Cláudia Reis" vira "Cláudia"). */
export function primeiroNome(contato: string): string {
  const palavras = contato.trim().split(/\s+/);
  return palavras.find((p) => !p.endsWith('.')) ?? palavras[0] ?? '';
}

/** RN-5: conta a receber vencida de cliente com contato e telefone. */
export function podeCobrar(
  c: ContaDoFinanceiro,
  cliente: ClienteDoFinanceiro | undefined,
  hoje: string,
): boolean {
  return (
    c.tipo === 'receber' &&
    situacao(c, hoje) === 'vencida' &&
    !!cliente?.contatoNome?.trim() &&
    !!cliente.contatoTelefone?.trim()
  );
}

/** RN-10: a última cobrança foi hoje (não dá para cobrar de novo no mesmo dia). */
export function cobradaHoje(c: ContaDoFinanceiro, hoje: string): boolean {
  return c.ultimaCobranca?.dia === hoje;
}

// ---------------------------------------------------------------------------------------------------------
// Posição de hoje (RN-12)
// ---------------------------------------------------------------------------------------------------------

export interface NumeroDaPosicao {
  rotulo: string;
  valor: string;
  apoio: string;
  cor: 'vermelho' | 'verde' | 'neutro';
  status: Situacao;
}

export interface QuadroDaPosicao {
  tipo: TipoDaConta;
  titulo: string;
  pendente: string;
  numeros: NumeroDaPosicao[];
}

function contas(n: number): string {
  return `${n} ${n === 1 ? 'conta' : 'contas'}`;
}

export function posicao(painel: PainelDoFinanceiro): QuadroDaPosicao[] {
  const hoje = painel.hoje;
  const ate7 = somarDias(hoje, 7);
  const desde30 = somarDias(hoje, -30);
  return (['receber', 'pagar'] as TipoDaConta[]).map((tipo) => {
    const lista = painel.contas.filter((c) => c.tipo === tipo);
    const vencidas = lista.filter((c) => situacao(c, hoje) === 'vencida');
    const em7 = lista.filter((c) => situacao(c, hoje) === 'aberta' && c.vencimento <= ate7);
    const quitadas = lista.filter(
      (c) => c.quitadaEm && c.quitadaEm >= desde30 && c.quitadaEm <= hoje,
    );
    const meses = new Set(quitadas.map((c) => c.quitadaEm!.slice(0, 7)));
    return {
      tipo,
      titulo: tipo === 'receber' ? 'A receber' : 'A pagar',
      pendente: reaisInteiros(somar(lista.filter((c) => !c.quitadaEm))),
      numeros: [
        {
          rotulo: 'Vencidas',
          valor: vencidas.length ? reaisInteiros(somar(vencidas)) : 'nenhuma',
          apoio: vencidas.length ? contas(vencidas.length) : 'em dia',
          cor: vencidas.length ? 'vermelho' : 'neutro',
          status: 'vencida',
        },
        {
          rotulo: 'Vencem em 7 dias',
          valor: reaisInteiros(somar(em7)),
          apoio: `${contas(em7.length)} até ${diaMes(ate7)}`,
          cor: 'neutro',
          status: 'aberta',
        },
        {
          rotulo: tipo === 'receber' ? 'Recebidas' : 'Pagas',
          valor: reaisInteiros(somar(quitadas)),
          apoio:
            meses.size === 1
              ? `${contas(quitadas.length)} em ${nomeDoMes([...meses][0])}`
              : `${contas(quitadas.length)} nos últimos 30 dias`,
          cor: 'verde',
          status: 'quitada',
        },
      ],
    };
  });
}

// ---------------------------------------------------------------------------------------------------------
// Movimentações (RN-13)
// ---------------------------------------------------------------------------------------------------------

export interface LinhaDaLista {
  id: string;
  numero: string;
  data: string;
  diaDaSemana: string;
  descricao: string;
  receita: boolean;
  categoria: string;
  contexto: string;
  semContrato: boolean;
  status: string;
  corDoStatus: 'verde' | 'vermelho' | 'laranja' | 'neutro';
  valor: string;
}

export function textoDoStatus(
  c: ContaDoFinanceiro,
  hoje: string,
): { texto: string; cor: LinhaDaLista['corDoStatus'] } {
  const s = situacao(c, hoje);
  if (s === 'quitada') return { texto: c.tipo === 'receber' ? 'Recebida' : 'Paga', cor: 'verde' };
  if (s === 'vencida') return { texto: 'Vencida', cor: 'vermelho' };
  const d = diasEntre(hoje, c.vencimento);
  if (d === 0) return { texto: 'Vence hoje', cor: 'laranja' };
  if (d === 1) return { texto: 'Vence amanhã', cor: 'laranja' };
  if (d <= 7) return { texto: `Vence em ${d} dias`, cor: 'neutro' };
  return { texto: c.tipo === 'receber' ? 'A receber' : 'A pagar', cor: 'neutro' };
}

/** Aba, busca e ordem sobre as contas do período nos filtros. */
export function movimentacoes(
  painel: PainelDoFinanceiro,
  selecionadas: ContaDoFinanceiro[],
  estado: EstadoDaTela,
): LinhaDaLista[] {
  const clientes = new Map(painel.clientes.map((c) => [c.id, c.nome]));
  const busca = normalizar(estado.busca);
  let lista = selecionadas.filter((c) => estado.aba === 'todas' || c.tipo === estado.aba);
  if (busca) {
    lista = lista.filter((c) =>
      normalizar(
        [
          c.descricao,
          c.numero,
          c.clienteId ? (clientes.get(c.clienteId) ?? '') : '',
          c.contrato ?? '',
          c.categoria,
        ].join(' '),
      ).includes(busca),
    );
  }
  const { campo, direcao } = estado.ordem;
  lista = [...lista].sort(
    (x, y) =>
      (campo === 'valor'
        ? x.valor - y.valor
        : dataDeReferencia(x).localeCompare(dataDeReferencia(y)) ||
          x.numero.localeCompare(y.numero)) * direcao,
  );
  return lista.map((c) => {
    const ref = dataDeReferencia(c);
    const status = textoDoStatus(c, painel.hoje);
    const cliente = c.clienteId ? clientes.get(c.clienteId) : undefined;
    const receita = c.tipo === 'receber';
    return {
      id: c.id,
      numero: c.numero,
      data: diaMes(ref),
      diaDaSemana: diaDaSemanaCurto(ref),
      descricao: c.descricao,
      receita,
      categoria: c.categoria,
      contexto: receita
        ? [c.contrato, cliente ? nomeCurto(cliente) : null].filter(Boolean).join(' · ')
        : 'sem contrato',
      semContrato: !receita,
      status: status.texto,
      corDoStatus: status.cor,
      valor: `${receita ? '+' : '−'}${reaisInteiros(c.valor)}`,
    };
  });
}
