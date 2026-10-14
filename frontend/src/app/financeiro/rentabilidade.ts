import {
  ContaDoFinanceiro,
  ItemDeAtencao,
  LinhaDaLista,
  diaMes,
  diaMesAno,
  nomeCurto,
  nomeDoMes,
  reaisInteiros,
  situacao,
  textoDoStatus,
} from './financeiro';

// ---------------------------------------------------------------------------------------------------------
// API (GET /api/rentabilidade e GET /api/rentabilidade/contratos/:id)
// ---------------------------------------------------------------------------------------------------------

export type TipoDeVeiculo = 'onibus' | 'micro' | 'van';

export interface FrotaDoTipo {
  tipo: TipoDeVeiculo;
  quantidade: number;
  km: number;
}

/** Os 4 custos estimados gravados (028). */
export interface CustosGravados {
  combustivel: number;
  motoristas: number;
  manutencao: number;
  /** Seguro e desgaste. */
  veiculos: number;
}

/** As premissas (RN-1 e RN-6): o preço do diesel, o consumo, o motorista, a manutenção e o seguro. */
export interface Premissas {
  diesel: number;
  consumoOnibus: number;
  consumoMicro: number;
  consumoVan: number;
  motorista: number;
  manutencaoOnibus: number;
  manutencaoMicro: number;
  manutencaoVan: number;
  seguroOnibus: number;
  seguroMicro: number;
  seguroVan: number;
}

export type ChaveDaPremissa = keyof Premissas;

export interface ContratoDaRentabilidade {
  contratoId: string;
  numero: string | null;
  /** O nome do cadastro. */
  cliente: string | null;
  /** "fixo_mensal_por_veiculo", "por_viagem" ou "por_km". */
  modelo: string | null;
  medicaoId: string | null;
  /** O valor da medição; nulo sem medição. */
  receita: number | null;
  custos: CustosGravados;
  motoristasAlocados: number;
  frota: FrotaDoTipo[];
}

export interface Rentabilidade {
  /** "2026-09", a última com custos; nula sem custo. */
  competencia: string | null;
  mesesComCusto: number;
  /** As de referência da competência; nulas se não foram gravadas. */
  premissas: Premissas | null;
  /** Da maior receita para a menor (RN-5). */
  contratos: ContratoDaRentabilidade[];
}

export interface Cobranca {
  modelo: string | null;
  valorMensalPorVeiculo: number | null;
  valorMensalMicro: number | null;
  valorMensalVan: number | null;
  valorPorViagem: number | null;
  valorPorKm: number | null;
  minimoMensal: number | null;
  valorViagemExtra: number | null;
  glosaViagemNaoRealizada: number | null;
  glosaAtraso: number | null;
}

export interface FalhaDaViagem {
  viagemId: string;
  /** "V-20260919-025". */
  viagem: string | null;
  data: string | null;
  /** "501". */
  linha: string | null;
  linhaNome: string | null;
  turno: string | null;
  sentido: string | null;
  tipo: 'nao_realizada' | 'atraso';
  atrasoMin: number | null;
  motivo: string | null;
  glosa: number | null;
  abonada: boolean;
}

export interface Gaveta {
  contratoId: string;
  numero: string;
  objeto: string | null;
  clienteId: string;
  cliente: string;
  contatoNome: string | null;
  contatoCargo: string | null;
  vigenciaInicio: string;
  vigenciaFim: string;
  toleranciaAtrasoMin: number;
  cobranca: Cobranca | null;
  reajuste: { indice: string | null; dataBase: string | null; proximo: string | null } | null;
  competencia: string | null;
  medicao: {
    id: string;
    status: string;
    notaFiscal: string | null;
    previstas: number;
    realizadas: number;
    naoRealizadas: number;
    extras: number;
    pontualidade: number | null;
    kmEmLinha: number;
  } | null;
  falhas: FalhaDaViagem[];
}

// ---------------------------------------------------------------------------------------------------------
// Premissas digitadas (RN-6)
// ---------------------------------------------------------------------------------------------------------

export type TextosDasPremissas = Record<ChaveDaPremissa, string>;

/** Os grupos e os campos do painel, com os textos do design. */
export const GRUPOS_DAS_PREMISSAS: {
  titulo: string;
  ajuda: string;
  campos: { chave: ChaveDaPremissa; rotulo: string; unidade: string }[];
}[] = [
  {
    titulo: 'Diesel',
    ajuda: 'Combustível = km do mês ÷ consumo × preço do litro',
    campos: [{ chave: 'diesel', rotulo: 'Preço do litro', unidade: 'R$/L' }],
  },
  {
    titulo: 'Consumo',
    ajuda: 'km por litro, por tipo de veículo',
    campos: [
      { chave: 'consumoOnibus', rotulo: 'Ônibus', unidade: 'km/L' },
      { chave: 'consumoMicro', rotulo: 'Micro', unidade: 'km/L' },
      { chave: 'consumoVan', rotulo: 'Van', unidade: 'km/L' },
    ],
  },
  {
    titulo: 'Motoristas',
    ajuda: 'Custo mensal de cada motorista alocado (salário + encargos)',
    campos: [{ chave: 'motorista', rotulo: 'Por motorista', unidade: 'R$/mês' }],
  },
  {
    titulo: 'Manutenção',
    ajuda: 'Por km rodado',
    campos: [
      { chave: 'manutencaoOnibus', rotulo: 'Ônibus', unidade: 'R$/km' },
      { chave: 'manutencaoMicro', rotulo: 'Micro', unidade: 'R$/km' },
      { chave: 'manutencaoVan', rotulo: 'Van', unidade: 'R$/km' },
    ],
  },
  {
    titulo: 'Seguro e desgaste',
    ajuda: 'Por veículo, por mês',
    campos: [
      { chave: 'seguroOnibus', rotulo: 'Ônibus', unidade: 'R$' },
      { chave: 'seguroMicro', rotulo: 'Micro', unidade: 'R$' },
      { chave: 'seguroVan', rotulo: 'Van', unidade: 'R$' },
    ],
  },
];

const CHAVES = GRUPOS_DAS_PREMISSAS.flatMap((g) => g.campos.map((c) => c.chave));

/** 6.19 vira "6,19"; 5300, "5.300". */
export function textoDoNumero(valor: number): string {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** Os campos com as premissas de referência, em pt-BR. */
export function textosDe(p: Premissas): TextosDasPremissas {
  return Object.fromEntries(CHAVES.map((k) => [k, textoDoNumero(p[k])])) as TextosDasPremissas;
}

/** RN-6: aceita "6,5", "6.5", "5.300" e "5300"; o que não é número vira NaN. */
export function lerNumero(texto: string): number {
  let s = (texto ?? '').trim();
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** RN-6: vazio, zero, negativo ou que não é número. */
export function campoInvalido(texto: string): boolean {
  return !(lerNumero(texto) > 0);
}

/** RN-6: válido e diferente da referência. */
export function campoMudado(texto: string, referencia: number): boolean {
  return !campoInvalido(texto) && Math.abs(lerNumero(texto) - referencia) > 1e-9;
}

/** RN-6: o campo inválido usa o valor de referência na conta. */
export function premissasDaTela(textos: TextosDasPremissas, referencia: Premissas): Premissas {
  return Object.fromEntries(
    CHAVES.map((k) => {
      const v = lerNumero(textos[k]);
      return [k, v > 0 ? v : referencia[k]];
    }),
  ) as unknown as Premissas;
}

export function premissasMudaram(p: Premissas, referencia: Premissas): boolean {
  return CHAVES.some((k) => Math.abs(p[k] - referencia[k]) > 1e-9);
}

// ---------------------------------------------------------------------------------------------------------
// A conta da estimativa (RN-3)
// ---------------------------------------------------------------------------------------------------------

const CONSUMO: Record<TipoDeVeiculo, ChaveDaPremissa> = {
  onibus: 'consumoOnibus',
  micro: 'consumoMicro',
  van: 'consumoVan',
};
const MANUTENCAO: Record<TipoDeVeiculo, ChaveDaPremissa> = {
  onibus: 'manutencaoOnibus',
  micro: 'manutencaoMicro',
  van: 'manutencaoVan',
};
const SEGURO: Record<TipoDeVeiculo, ChaveDaPremissa> = {
  onibus: 'seguroOnibus',
  micro: 'seguroMicro',
  van: 'seguroVan',
};

/** A base de cada custo com as premissas P. */
export function base(c: ContratoDaRentabilidade, p: Premissas): CustosGravados {
  let combustivel = 0;
  let manutencao = 0;
  let veiculos = 0;
  for (const f of c.frota) {
    combustivel += (f.km / p[CONSUMO[f.tipo]]) * p.diesel;
    manutencao += f.km * p[MANUTENCAO[f.tipo]];
    veiculos += f.quantidade * p[SEGURO[f.tipo]];
  }
  return { combustivel, motoristas: c.motoristasAlocados * p.motorista, manutencao, veiculos };
}

export interface Estimativa extends CustosGravados {
  total: number;
  /** Receita − custo total; nulo sem receita. */
  resultado: number | null;
  /** Resultado ÷ receita; nula sem receita. */
  margem: number | null;
}

/**
 * RN-3: custo estimado = custo gravado × base com as premissas da tela ÷ base com as de referência. Com as de
 * referência, o custo é o gravado. Sem base de referência (sem frota ou sem motorista), fica o gravado.
 */
export function estimar(
  c: ContratoDaRentabilidade,
  p: Premissas | null,
  referencia: Premissas | null,
): Estimativa {
  const k = { ...c.custos };
  if (referencia && p) {
    const b0 = base(c, referencia);
    const b = base(c, p);
    for (const x of ['combustivel', 'motoristas', 'manutencao', 'veiculos'] as const) {
      if (b0[x] > 0) k[x] = (c.custos[x] * b[x]) / b0[x];
    }
  }
  const total = k.combustivel + k.motoristas + k.manutencao + k.veiculos;
  const resultado = c.receita === null ? null : c.receita - total;
  const margem = resultado === null || !c.receita ? null : resultado / c.receita;
  return { ...k, total, resultado, margem };
}

// ---------------------------------------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------------------------------------

/** "8,7%", "−18,5%": uma casa, com "−" no negativo. */
export function percentual(fracao: number): string {
  const v = Math.round(Math.abs(fracao) * 1000) / 10;
  const texto = v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${fracao < 0 && v > 0 ? '−' : ''}${texto}%`;
}

/** "≈ +R$ 20.383", "≈ −R$ 4.123". */
export function resultadoAproximado(valor: number): string {
  return `≈ ${Math.round(valor) > 0 ? '+' : ''}${reaisInteiros(valor)}`;
}

export type CorDaLeitura = 'verde' | 'cinza' | 'laranja';

/** RN-4: ≥ 10% parece rentável; de 0 a 10%, margem apertada; negativa, parece dar prejuízo. */
export function leitura(margem: number): { texto: string; cor: CorDaLeitura } {
  if (margem >= 0.1) return { texto: 'parece rentável', cor: 'verde' };
  if (margem >= 0) return { texto: 'margem apertada', cor: 'cinza' };
  return { texto: 'parece dar prejuízo', cor: 'laranja' };
}

const MODELOS: Record<string, string> = {
  fixo_mensal_por_veiculo: 'fixo por veículo',
  por_viagem: 'por viagem',
  por_km: 'por km',
};

export function textoDoModelo(modelo: string | null): string {
  return modelo ? (MODELOS[modelo] ?? modelo) : '';
}

/** "Setembro/2026". */
export function mesComAno(competencia: string): string {
  const mes = nomeDoMes(competencia);
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)}/${competencia.slice(0, 4)}`;
}

const NOMES: Record<TipoDeVeiculo, [string, string]> = {
  onibus: ['ônibus', 'ônibus'],
  micro: ['micro', 'micros'],
  van: ['van', 'vans'],
};

function juntar(partes: string[]): string {
  return partes.length <= 1
    ? partes.join('')
    : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

function veiculos(f: FrotaDoTipo): string {
  return `${f.quantidade} ${NOMES[f.tipo][f.quantidade === 1 ? 0 : 1]}`;
}

/** RN-8: "1 van", "4 ônibus", "1 micro e 1 van". */
export function textoDaFrota(frota: FrotaDoTipo[]): string {
  return juntar(frota.map(veiculos));
}

/** 1.612 */
function inteiro(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

/** Reais sem centavos, salvo valor com centavos: "R$ 58.500", "R$ 13,60". */
function reaisDaCobranca(v: number): string {
  if (Math.round(v * 100) % 100 === 0) return reaisInteiros(v);
  return `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** RN-10: "Como cobra", montado a partir da cobrança do contrato e da frota. */
export function comoCobra(c: Cobranca | null, frota: FrotaDoTipo[], toleranciaMin: number): string {
  if (!c) return '—';
  const extra = c.valorViagemExtra;
  let texto = '';
  if (c.modelo === 'fixo_mensal_por_veiculo') {
    const temPorTipo = c.valorMensalMicro !== null || c.valorMensalVan !== null;
    const candidatos: [string, number | null][] = [
      ['ônibus', temPorTipo ? c.valorMensalPorVeiculo : null],
      ['micro', c.valorMensalMicro],
      ['van', c.valorMensalVan],
    ];
    const porTipo = candidatos.filter((x): x is [string, number] => x[1] !== null);
    if (porTipo.length > 0) {
      texto = `${porTipo.map(([t, v]) => `${t} ${reaisDaCobranca(v)}`).join(' + ')} por mês`;
      texto = texto.charAt(0).toUpperCase() + texto.slice(1);
    } else if (c.valorMensalPorVeiculo !== null) {
      texto =
        frota.length > 0
          ? `${textoDaFrota(frota)} × ${reaisDaCobranca(c.valorMensalPorVeiculo)}/mês`
          : `${reaisDaCobranca(c.valorMensalPorVeiculo)} por veículo/mês`;
    }
    if (extra !== null) texto += ` · extra ${reaisDaCobranca(extra)}`;
  } else if (c.modelo === 'por_viagem' && c.valorPorViagem !== null) {
    const v = c.valorPorViagem;
    texto = `${reaisDaCobranca(v)} por viagem`;
    if (extra !== null && extra === v) texto += ` (extra também ${reaisDaCobranca(v)})`;
    else if (extra !== null) texto += ` · extra ${reaisDaCobranca(extra)}`;
  } else if (c.modelo === 'por_km' && c.valorPorKm !== null) {
    texto = `${reaisDaCobranca(c.valorPorKm)} por km em linha`;
    if (c.minimoMensal !== null) texto += ` · mínimo de ${reaisDaCobranca(c.minimoMensal)}/mês`;
  }
  const descontos: string[] = [];
  if (c.glosaViagemNaoRealizada) {
    descontos.push(`${reaisDaCobranca(c.glosaViagemNaoRealizada)} por viagem não realizada`);
  }
  if (c.glosaAtraso) {
    descontos.push(`${reaisDaCobranca(c.glosaAtraso)} por atraso acima de ${toleranciaMin} min`);
  }
  if (descontos.length > 0) texto += ` · desconto de ${descontos.join(' e ')}`;
  return texto || '—';
}

// ---------------------------------------------------------------------------------------------------------
// A seção (RN-2 e RN-5)
// ---------------------------------------------------------------------------------------------------------

export interface LinhaDaRentabilidade {
  contratoId: string;
  cliente: string;
  numeroEModelo: string;
  receita: string;
  custo: string;
  resultado: string;
  margem: string;
  barra: { esquerda: number; largura: number; negativa: boolean } | null;
  leitura: { texto: string; cor: CorDaLeitura | 'sem' };
}

export interface VistaDaRentabilidade {
  subtitulo: string;
  legenda: { receita: string; custo: string } | null;
  linhas: LinhaDaRentabilidade[];
  total: {
    receita: string;
    custo: string;
    resultado: string;
    margem: string;
    comAsDeReferencia: string;
  };
  mudou: boolean;
}

/** RN-2: "Setembro/2026, o único mês medido. …"; sem custo, "Nenhum custo estimado ainda.". */
export function subtitulo(r: Rentabilidade): string {
  if (!r.competencia) return 'Nenhum custo estimado ainda.';
  return `${mesComAno(r.competencia)}, ${
    r.mesesComCusto > 1 ? 'o último mês medido' : 'o único mês medido'
  }. A receita é real (medição); os custos são estimados a partir das premissas. Não é resultado contábil.`;
}

export function vistaDaRentabilidade(r: Rentabilidade, p: Premissas | null): VistaDaRentabilidade {
  const ref = r.premissas;
  const mes = r.competencia ? nomeDoMes(r.competencia) : '';
  const linhas = r.contratos.map((c): LinhaDaRentabilidade => {
    const e = estimar(c, p, ref);
    const semReceita = e.resultado === null || e.margem === null;
    const largura = semReceita ? 0 : (Math.min(Math.abs(e.margem!), 0.2) / 0.2) * 50;
    return {
      contratoId: c.contratoId,
      cliente: nomeCurto(c.cliente ?? c.numero ?? 'Contrato'),
      numeroEModelo: [c.numero, textoDoModelo(c.modelo)].filter(Boolean).join(' · '),
      receita: c.receita === null ? '—' : reaisInteiros(c.receita),
      custo: `≈ ${reaisInteiros(e.total)}`,
      resultado: semReceita ? '—' : resultadoAproximado(e.resultado!),
      margem: semReceita ? '—' : `≈ ${percentual(e.margem!)}`,
      barra: semReceita
        ? null
        : { esquerda: e.margem! >= 0 ? 50 : 50 - largura, largura, negativa: e.margem! < 0 },
      leitura: semReceita ? { texto: 'sem medição', cor: 'sem' } : leitura(e.margem!),
    };
  });
  const comReceita = r.contratos.filter((c) => c.receita !== null);
  const receita = comReceita.reduce((t, c) => t + c.receita!, 0);
  const custo = comReceita.reduce((t, c) => t + estimar(c, p, ref).total, 0);
  const custoDeReferencia = comReceita.reduce((t, c) => t + estimar(c, ref ?? p, ref).total, 0);
  const mudou = !!ref && !!p && premissasMudaram(p, ref);
  const primeira = r.contratos[0];
  return {
    subtitulo: subtitulo(r),
    legenda:
      primeira && primeira.receita !== null
        ? {
            receita: reaisInteiros(primeira.receita),
            custo: `≈ ${reaisInteiros(estimar(primeira, p, ref).total)}`,
          }
        : null,
    linhas,
    total: {
      receita: reaisInteiros(receita),
      custo: `≈ ${reaisInteiros(custo)}`,
      resultado: resultadoAproximado(receita - custo),
      margem: receita ? `≈ ${percentual((receita - custo) / receita)}` : '—',
      comAsDeReferencia:
        mudou && receita
          ? `com as premissas de ${mes}: ≈ ${percentual((receita - custoDeReferencia) / receita)}`
          : '',
    },
    mudou,
  };
}

// ---------------------------------------------------------------------------------------------------------
// O item de atenção do prejuízo (RN-8)
// ---------------------------------------------------------------------------------------------------------

/** Um item por contrato com margem estimada negativa, com as premissas da tela. */
export function itensDoPrejuizo(r: Rentabilidade | null, p: Premissas | null): ItemDeAtencao[] {
  if (!r || !r.competencia) return [];
  const mes = nomeDoMes(r.competencia);
  return r.contratos.flatMap((c) => {
    const e = estimar(c, p, r.premissas);
    if (e.resultado === null || e.margem === null || e.resultado >= 0) return [];
    const n = c.motoristasAlocados;
    const frota = c.frota.length > 0 ? ` para ${textoDaFrota(c.frota)}` : '';
    return [
      {
        cor: 'cinza' as const,
        estimativa: true,
        titulo: `${nomeCurto(c.cliente ?? c.numero ?? 'Contrato')} parece dar prejuízo`,
        contexto: `Recebeu ${reaisInteiros(c.receita!)} em ${mes}; o custo estimado é ≈ ${reaisInteiros(
          e.total,
        )} (${n} ${n === 1 ? 'motorista' : 'motoristas'}${frota})`,
        valor: `≈ ${reaisInteiros(e.resultado)}`,
        prazo: `margem ≈ ${percentual(e.margem)}`,
        acao: 'Ver o contrato',
        destino: { tipo: 'contrato' as const, contratoId: c.contratoId },
      },
    ];
  });
}

// ---------------------------------------------------------------------------------------------------------
// A gaveta do contrato (RN-9)
// ---------------------------------------------------------------------------------------------------------

export const STATUS_DA_MEDICAO: Record<string, string> = {
  rascunho: 'rascunho',
  em_conferencia: 'em conferência',
  enviada_ao_cliente: 'enviada ao cliente',
  aprovada: 'aprovada',
  faturada: 'faturada',
  contestada: 'contestada',
};

export interface VistaDaGaveta {
  titulo: string;
  sub: string;
  valor: string;
  leitura: { texto: string; cor: CorDaLeitura } | null;
  fatos: { k: string; v: string }[];
  operacao: string;
  medicaoId: string | null;
  quadros: { k: string; v: string; laranja: boolean }[];
  mes: string;
  recebe: string;
  custos: { k: string; conta: string; v: string }[];
  deixa: string;
  notas: {
    id: string;
    numero: string;
    descricao: string;
    vence: string;
    status: string;
    cor: LinhaDaLista['corDoStatus'];
    valor: string;
  }[];
  falhas: {
    viagemId: string;
    dia: string;
    viagem: string;
    linha: string;
    falha: string;
    atraso: boolean;
    fatos: { k: string; v: string }[];
  }[];
  semFalhas: string;
}

function numeroComUmaCasa(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function numeroDaPremissa(v: number, minimo: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: minimo, maximumFractionDigits: 2 });
}

/** RN-9: as notas do cliente; as em aberto pelo vencimento e depois as quitadas, da mais recente. */
export function notasDoCliente(contas: ContaDoFinanceiro[], clienteId: string, hoje: string) {
  const doCliente = contas.filter((c) => c.tipo === 'receber' && c.clienteId === clienteId);
  const abertas = doCliente
    .filter((c) => situacao(c, hoje) !== 'quitada')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.numero.localeCompare(b.numero));
  const quitadas = doCliente
    .filter((c) => situacao(c, hoje) === 'quitada')
    .sort((a, b) => (b.quitadaEm ?? '').localeCompare(a.quitadaEm ?? ''));
  return [...abertas, ...quitadas].map((c) => {
    const s = textoDoStatus(c, hoje);
    return {
      id: c.id,
      numero: c.numero,
      descricao: c.descricao,
      vence: `vence ${diaMesAno(c.vencimento)}`,
      status: s.texto,
      cor: s.cor,
      valor: reaisInteiros(c.valor),
    };
  });
}

export function vistaDaGaveta(
  g: Gaveta,
  c: ContratoDaRentabilidade,
  premissas: Premissas | null,
  referencia: Premissas | null,
  contas: ContaDoFinanceiro[],
  hoje: string,
): VistaDaGaveta {
  const mes = g.competencia ? nomeDoMes(g.competencia) : '';
  const p = premissas ?? referencia;
  const e = estimar(c, p, referencia);
  const m = g.medicao;
  const contato = [g.contatoNome, g.contatoCargo].filter(Boolean).join(', ');
  const r = g.reajuste;
  const reajuste =
    r && r.indice
      ? `${r.indice}${r.dataBase ? ` em ${r.dataBase}` : ''}${
          r.proximo ? ` (próximo: ${diaMesAno(r.proximo)})` : ''
        }`
      : '—';
  let operacao = 'sem medição neste mês';
  if (m) {
    operacao = `medição · ${STATUS_DA_MEDICAO[m.status] ?? m.status}`;
    if (m.status === 'faturada' && m.notaFiscal) operacao += ` · ${m.notaFiscal}`;
  }
  const pontualidade = m && m.pontualidade !== null ? `${numeroComUmaCasa(m.pontualidade)}%` : '—';
  const tipos: Record<TipoDeVeiculo, string> = { onibus: 'ônibus', micro: 'micro', van: 'van' };
  const diesel = p
    ? c.frota
        .map((f) => `${inteiro(f.km)} km ÷ ${numeroDaPremissa(p[CONSUMO[f.tipo]], 1)} km/L`)
        .join(' + ')
    : '';
  const kmPorTipo = c.frota.map((f) => `${inteiro(f.km)} km de ${tipos[f.tipo]}`).join(' + ');
  const n = c.motoristasAlocados;
  const lida = e.margem === null ? null : leitura(e.margem);
  return {
    titulo: g.cliente,
    sub: [g.numero, g.objeto].filter(Boolean).join(' · '),
    valor: c.receita === null ? '—' : `${reaisInteiros(c.receita)} em ${mes}`,
    leitura: lida ? { texto: `${lida.texto} (estimativa)`, cor: lida.cor } : null,
    fatos: [
      { k: 'Como cobra', v: comoCobra(g.cobranca, c.frota, g.toleranciaAtrasoMin) },
      { k: 'Vigência', v: `${diaMesAno(g.vigenciaInicio)} a ${diaMesAno(g.vigenciaFim)}` },
      { k: 'Reajuste', v: reajuste },
      { k: 'Contato', v: contato || '—' },
    ],
    operacao,
    medicaoId: m?.id ?? null,
    quadros: m
      ? [
          { k: 'Previstas', v: inteiro(m.previstas), laranja: false },
          { k: 'Realizadas', v: inteiro(m.realizadas), laranja: false },
          { k: 'Não realizadas', v: inteiro(m.naoRealizadas), laranja: m.naoRealizadas > 0 },
          { k: 'Extras', v: inteiro(m.extras), laranja: false },
          { k: 'No horário', v: pontualidade, laranja: false },
          { k: 'Km em linha', v: inteiro(m.kmEmLinha), laranja: false },
        ]
      : [],
    mes,
    recebe: c.receita === null ? '—' : reaisInteiros(c.receita),
    custos: [
      {
        k: 'Diesel',
        conta: diesel && p ? `${diesel} × R$ ${numeroDaPremissa(p.diesel, 2)}` : '—',
        v: `≈ ${reaisInteiros(e.combustivel)}`,
      },
      {
        k: 'Motoristas',
        conta: p
          ? `${n} ${n === 1 ? 'alocado' : 'alocados'} × ${reaisInteiros(p.motorista)}`
          : `${n} ${n === 1 ? 'alocado' : 'alocados'}`,
        v: `≈ ${reaisInteiros(e.motoristas)}`,
      },
      {
        k: 'Manutenção',
        conta: kmPorTipo ? `${kmPorTipo} × custo por km` : '—',
        v: `≈ ${reaisInteiros(e.manutencao)}`,
      },
      {
        k: 'Seguro e desgaste',
        conta: c.frota.length ? `${c.frota.map(veiculos).join(' + ')} × valor por veículo` : '—',
        v: `≈ ${reaisInteiros(e.veiculos)}`,
      },
    ],
    deixa:
      e.resultado === null || e.margem === null
        ? '—'
        : `${resultadoAproximado(e.resultado)} (${percentual(e.margem)})`,
    notas: notasDoCliente(contas, g.clienteId, hoje),
    falhas: g.falhas.map((f) => {
      const atraso = f.tipo === 'atraso';
      const glosa = f.glosa ?? 0;
      return {
        viagemId: f.viagemId,
        dia: f.data ? diaMes(f.data) : '',
        viagem: f.viagem ?? '',
        linha: `Linha ${f.linha ?? '—'} · turno ${f.turno ?? '—'} · ${f.sentido ?? '—'}`,
        falha: atraso ? `atraso ${f.atrasoMin} min` : 'não realizada',
        atraso,
        fatos: [
          { k: 'Linha', v: [f.linha, f.linhaNome].filter(Boolean).join(' · ') || '—' },
          { k: 'Turno e sentido', v: `Turno ${f.turno ?? '—'}, ${f.sentido ?? '—'}` },
          {
            k: 'O que houve',
            v: atraso ? `Atraso de ${f.atrasoMin} min` : 'Viagem não realizada',
          },
          { k: 'Motivo registrado', v: f.motivo || '—' },
          {
            k: 'Desconto na medição',
            v:
              glosa > 0
                ? `${reaisInteiros(glosa)}${f.abonada ? ' · abonado' : ''}`
                : 'sem desconto neste contrato',
          },
        ],
      };
    }),
    semFalhas: m
      ? `Nenhuma falha em ${mes}: ${m.realizadas} de ${m.previstas} viagens, ${pontualidade} no horário.`
      : `Sem medição em ${mes}.`,
  };
}
