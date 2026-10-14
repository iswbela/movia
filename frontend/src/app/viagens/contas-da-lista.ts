import { comparar } from '../compartilhado/lista/lista';
import { somarDias } from '../compartilhado/lista/periodo';
import { ResumoDaViagem, milhar, temProblema } from './viagem';

/**
 * As contas e os textos da lista de Viagens no design 1b (demanda 032a), em funções puras: a situação
 * na tela, os filtros de chip, os indicadores de cada aba, o achado, os gráficos e a ordenação.
 */

/** A situação na tela (RN-12): a concluída vira "no horário" ou "atrasada"; a excluída tem a sua. */
export type Situacao =
  | 'atrasada'
  | 'nao_realizada'
  | 'em_andamento'
  | 'no_horario'
  | 'programada'
  | 'cancelada'
  | 'excluida';

export interface SituacaoNaTela {
  rotulo: string;
  icone: string;
  /** A classe da pílula e do ponto do gráfico. */
  classe: string;
  riscado: boolean;
}

/** Na ordem do chip Status e da ordenação da coluna (RN-6 e RN-18). */
export const SITUACOES: Record<Situacao, SituacaoNaTela> = {
  atrasada: { rotulo: 'atrasada', icone: '!', classe: 'atrasada', riscado: false },
  nao_realizada: { rotulo: 'não realizada', icone: '×', classe: 'nao-realizada', riscado: false },
  em_andamento: { rotulo: 'em andamento', icone: '▶', classe: 'em-andamento', riscado: false },
  no_horario: { rotulo: 'no horário', icone: '✓', classe: 'no-horario', riscado: false },
  programada: { rotulo: 'programada', icone: '○', classe: 'programada', riscado: false },
  cancelada: { rotulo: 'cancelada', icone: '⊘', classe: 'cancelada', riscado: true },
  excluida: { rotulo: 'excluída', icone: '–', classe: 'excluida', riscado: true },
};

const ORDEM_DA_SITUACAO = Object.keys(SITUACOES) as Situacao[];

export function situacaoDa(
  v: Pick<ResumoDaViagem, 'status' | 'acimaDaTolerancia' | 'excluida'>,
): Situacao {
  if (v.excluida) {
    return 'excluida';
  }
  if (v.status === 'concluida') {
    return v.acimaDaTolerancia ? 'atrasada' : 'no_horario';
  }
  return v.status;
}

/** Sem as canceladas e as excluídas: as que contam nos indicadores e nos gráficos (RN-10). */
export function conta(v: ResumoDaViagem): boolean {
  const s = situacaoDa(v);
  return s !== 'cancelada' && s !== 'excluida';
}

// --- chips (RN-6) ---

export type ChaveDoChip =
  | 'cliente'
  | 'linha'
  | 'turno'
  | 'sentido'
  | 'tipo'
  | 'status'
  | 'motorista'
  | 'onibus';

export const A_DEFINIR = 'A definir';

export const CHIPS: { chave: ChaveDoChip; rotulo: string }[] = [
  { chave: 'cliente', rotulo: 'Cliente' },
  { chave: 'linha', rotulo: 'Linha' },
  { chave: 'turno', rotulo: 'Turno' },
  { chave: 'sentido', rotulo: 'Sentido' },
  { chave: 'tipo', rotulo: 'Tipo' },
  { chave: 'status', rotulo: 'Status' },
  { chave: 'motorista', rotulo: 'Motorista' },
  { chave: 'onibus', rotulo: 'Ônibus' },
];

/** O valor da viagem no chip: a linha pelo código, o status pela situação e "A definir" sem ninguém. */
export function valorNoChip(v: ResumoDaViagem, chave: ChaveDoChip): string {
  switch (chave) {
    case 'cliente':
      return v.cliente;
    case 'linha':
      return v.linha;
    case 'turno':
      return v.turno;
    case 'sentido':
      return v.sentido;
    case 'tipo':
      return v.tipo;
    case 'status':
      return situacaoDa(v);
    case 'motorista':
      return v.motorista ?? A_DEFINIR;
    case 'onibus':
      return v.veiculo ?? A_DEFINIR;
  }
}

/** "302 · Contagem (Cidade Industrial) → Ferrovale" no menu; "atrasada" no Status. */
export function rotuloDaOpcao(
  chave: ChaveDoChip,
  valor: string,
  nomesDasLinhas: ReadonlyMap<string, string>,
): string {
  if (chave === 'linha') {
    const nome = nomesDasLinhas.get(valor);
    return nome ? `${valor} · ${nome}` : valor;
  }
  if (chave === 'status') {
    return SITUACOES[valor as Situacao]?.rotulo ?? valor;
  }
  return valor;
}

/** "Linha: 104", "Status: atrasada" (RN-8). */
export function rotuloDaPilula(chave: ChaveDoChip, valor: string): string {
  const rotulo = CHIPS.find((c) => c.chave === chave)!.rotulo;
  const texto = chave === 'status' ? (SITUACOES[valor as Situacao]?.rotulo ?? valor) : valor;
  return `${rotulo}: ${texto}`;
}

export interface OpcaoDoChip {
  valor: string;
  rotulo: string;
  quantidade: number;
}

/**
 * As opções do chip, das viagens da aba no período, com a quantidade de cada uma; as marcadas que não
 * aparecem ficam com 0. A excluída só conta no Status. Status na ordem da RN-6; o resto em ordem
 * alfabética.
 */
export function opcoesDoChip(
  noPeriodo: readonly ResumoDaViagem[],
  chave: ChaveDoChip,
  marcados: readonly string[],
  nomesDasLinhas: ReadonlyMap<string, string>,
): OpcaoDoChip[] {
  const quantidades = new Map<string, number>();
  for (const v of noPeriodo) {
    if (v.excluida && chave !== 'status') {
      continue;
    }
    const valor = valorNoChip(v, chave);
    quantidades.set(valor, (quantidades.get(valor) ?? 0) + 1);
  }
  for (const m of marcados) {
    if (!quantidades.has(m)) {
      quantidades.set(m, 0);
    }
  }
  const opcoes = [...quantidades].map(([valor, quantidade]) => ({
    valor,
    rotulo: rotuloDaOpcao(chave, valor, nomesDasLinhas),
    quantidade,
  }));
  return opcoes.sort((a, b) =>
    chave === 'status'
      ? ORDEM_DA_SITUACAO.indexOf(a.valor as Situacao) -
        ORDEM_DA_SITUACAO.indexOf(b.valor as Situacao)
      : comparar(a.rotulo, b.rotulo),
  );
}

// --- datas e números ---

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-10-06" vira "ter". */
export function diaDaSemana(data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  return DIAS_DA_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

/** "2026-10-06" vira "06/10". */
export function diaEMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** "ter 06/10" num dia só; "30/09 a 06/10" em mais de um. */
export function textoDoPeriodo(de: string, ate: string): string {
  return de === ate ? `${diaDaSemana(de)} ${diaEMes(de)}` : `${diaEMes(de)} a ${diaEMes(ate)}`;
}

/** 0,9858 vira "98,6%"; 1 vira "100%"; sem conta, "—". */
export function porcentagem(x: number): string {
  if (!isFinite(x)) {
    return '—';
  }
  const texto = (x * 100).toFixed(1);
  return texto === '100.0' ? '100%' : `${texto.replace('.', ',')}%`;
}

function plural(n: number, singular: string, varios: string): string {
  return `${milhar(n)} ${n === 1 ? singular : varios}`;
}

/** "05:10" vira 310; antes das 04h, conta como depois da meia-noite (o dia vai das 04h à 01h). */
export function minutosDoDia(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  const minutos = h * 60 + m;
  return minutos < 240 ? minutos + 1440 : minutos;
}

// --- indicadores (RN-10) ---

export type Aba = 'aconteceram' | 'hoje' | 'marcadas';

export interface Indicador {
  rotulo: string;
  valor: string;
  apoio: string;
  /** A cor do valor: laranja, vermelho, verde ou azul; nula no padrão. */
  cor: 'laranja' | 'vermelho' | 'verde' | 'azul' | null;
  /** O filtro que o cartão marca e tira; nulo no cartão que não filtra. */
  filtro: { chave: ChaveDoChip; valor: string } | null;
}

export interface ContextoDosIndicadores {
  /** O período da aba ("2026-09-30" a "2026-10-06"); em Hoje, o dia. */
  de: string;
  ate: string;
  /** "06:40", a hora atual. */
  agora: string;
}

/** Os cartões da aba, com as viagens filtradas (com as canceladas, para o "1 cancelada" de Hoje). */
export function indicadores(
  aba: Aba,
  filtradas: readonly ResumoDaViagem[],
  ctx: ContextoDosIndicadores,
): Indicador[] {
  const vivas = filtradas.filter(conta);
  const quantas = (s: Situacao) => vivas.filter((v) => situacaoDa(v) === s).length;
  const extras = vivas.filter((v) => v.tipo === 'extra').length;
  const atrasadas = quantas('atrasada');
  const naoRealizadas = quantas('nao_realizada');
  const realizadas = quantas('no_horario') + atrasadas;
  if (aba === 'aconteceram') {
    return [
      {
        rotulo: 'Viagens realizadas',
        valor: milhar(realizadas),
        apoio: `de ${milhar(vivas.length)} (${porcentagem(realizadas / vivas.length)})`,
        cor: null,
        filtro: null,
      },
      {
        rotulo: 'Pontualidade',
        valor: porcentagem((realizadas - atrasadas) / realizadas),
        apoio: 'pela tolerância de cada contrato',
        cor: null,
        filtro: null,
      },
      {
        rotulo: 'Atrasos acima da tolerância',
        valor: milhar(atrasadas),
        apoio: 'na chegada, pela tolerância do contrato',
        cor: atrasadas > 0 ? 'laranja' : null,
        filtro: { chave: 'status', valor: 'atrasada' },
      },
      {
        rotulo: 'Não realizadas',
        valor: milhar(naoRealizadas),
        apoio: 'entram como falta na medição',
        cor: naoRealizadas > 0 ? 'vermelho' : null,
        filtro: { chave: 'status', valor: 'nao_realizada' },
      },
      {
        rotulo: 'Extras',
        valor: milhar(extras),
        apoio: 'fora da escala regular',
        cor: null,
        filtro: { chave: 'tipo', valor: 'extra' },
      },
    ];
  }
  if (aba === 'hoje') {
    const canceladas = filtradas.filter((v) => situacaoDa(v) === 'cancelada').length;
    const dia = textoDoPeriodo(ctx.de, ctx.de);
    return [
      {
        rotulo: 'Viagens hoje',
        valor: milhar(vivas.length),
        apoio: canceladas ? `${dia} · ${plural(canceladas, 'cancelada', 'canceladas')}` : dia,
        cor: null,
        filtro: null,
      },
      {
        rotulo: 'Concluídas',
        valor: milhar(realizadas),
        apoio: naoRealizadas
          ? plural(naoRealizadas, 'não realizada', 'não realizadas')
          : `até as ${ctx.agora}`,
        cor: 'verde',
        filtro: null,
      },
      {
        rotulo: 'Em andamento',
        valor: milhar(quantas('em_andamento')),
        apoio: 'agora',
        cor: 'azul',
        filtro: { chave: 'status', valor: 'em_andamento' },
      },
      {
        rotulo: 'Programadas',
        valor: milhar(quantas('programada')),
        apoio: 'até a 01h',
        cor: null,
        filtro: { chave: 'status', valor: 'programada' },
      },
      {
        rotulo: 'Atrasadas',
        valor: milhar(atrasadas),
        apoio: 'acima da tolerância',
        cor: atrasadas > 0 ? 'laranja' : null,
        filtro: { chave: 'status', valor: 'atrasada' },
      },
    ];
  }
  const semNinguem = vivas.filter((v) => !v.motorista || !v.veiculo).length;
  return [
    {
      rotulo: 'Viagens no período',
      valor: milhar(vivas.length),
      apoio: textoDoPeriodo(ctx.de, ctx.ate),
      cor: null,
      filtro: null,
    },
    {
      rotulo: 'Extras marcadas',
      valor: milhar(extras),
      apoio: 'fora da escala regular',
      cor: null,
      filtro: { chave: 'tipo', valor: 'extra' },
    },
    {
      rotulo: 'Sem motorista ou ônibus definido',
      valor: milhar(semNinguem),
      apoio: semNinguem ? 'definir antes de publicar a escala' : 'tudo definido',
      cor: semNinguem > 0 ? 'laranja' : null,
      filtro: { chave: 'motorista', valor: A_DEFINIR },
    },
  ];
}

// --- achado (RN-11) ---

export interface Achado {
  texto: string;
  linha: string;
}

/**
 * "3 dos 13 atrasos foram na linha 104": a linha com mais atrasos, com 3 ou mais e não todos; ", todos
 * na saída das 05h" quando todos saíram na mesma hora cheia.
 */
export function achado(filtradas: readonly ResumoDaViagem[]): Achado | null {
  const atrasadas = filtradas.filter((v) => conta(v) && situacaoDa(v) === 'atrasada');
  const porLinha = new Map<string, ResumoDaViagem[]>();
  for (const v of atrasadas) {
    porLinha.set(v.linha, [...(porLinha.get(v.linha) ?? []), v]);
  }
  const [maior] = [...porLinha].sort((a, b) => b[1].length - a[1].length || comparar(a[0], b[0]));
  if (!maior || maior[1].length < 3 || atrasadas.length <= maior[1].length) {
    return null;
  }
  const horas = new Set(maior[1].map((v) => (v.saidaPrevista ?? '').slice(0, 2)));
  const [hora] = [...horas];
  return {
    texto:
      `${maior[1].length} dos ${atrasadas.length} atrasos foram na linha ${maior[0]}` +
      (horas.size === 1 && hora ? `, todos na saída das ${hora}h` : ''),
    linha: maior[0],
  };
}

// --- gráficos (RN-13 a RN-15) ---

export interface ColunaDoDia {
  data: string;
  /** Alturas em %, na escala do maior dia. */
  noHorario: number;
  atrasadas: number;
  naoRealizadas: number;
  rotulo: string;
  /** O dia da semana embaixo do dia, até 10 dias; vazio com mais. */
  rotulo2: string;
  comFalha: boolean;
  dica: string;
}

/** "Viagens por dia": uma coluna por dia do período, até 62 (RN-13). */
export function viagensPorDia(
  filtradas: readonly ResumoDaViagem[],
  de: string,
  ate: string,
): ColunaDoDia[] {
  const dias: string[] = [];
  for (let d = de; d <= ate && dias.length < 62; d = somarDias(d, 1)) {
    dias.push(d);
  }
  const contas = new Map<string, { ok: number; atraso: number; falta: number }>();
  for (const v of filtradas.filter(conta)) {
    const c = contas.get(v.data) ?? { ok: 0, atraso: 0, falta: 0 };
    const s = situacaoDa(v);
    if (s === 'atrasada') {
      c.atraso++;
    } else if (s === 'nao_realizada') {
      c.falta++;
    } else if (s === 'no_horario') {
      c.ok++;
    }
    contas.set(v.data, c);
  }
  const zero = { ok: 0, atraso: 0, falta: 0 };
  const maior = Math.max(
    1,
    ...dias.map((d) => {
      const c = contas.get(d) ?? zero;
      return c.ok + c.atraso + c.falta;
    }),
  );
  const poucos = dias.length <= 10;
  const passo = dias.length > 20 ? 3 : dias.length > 10 ? 2 : 1;
  return dias.map((d, i) => {
    const c = contas.get(d) ?? zero;
    const total = c.ok + c.atraso + c.falta;
    const partes = [
      c.ok ? `${c.ok} no horário` : '',
      c.atraso ? plural(c.atraso, 'atrasada', 'atrasadas') : '',
      c.falta ? plural(c.falta, 'não realizada', 'não realizadas') : '',
    ].filter(Boolean);
    return {
      data: d,
      noHorario: (c.ok / maior) * 100,
      atrasadas: (c.atraso / maior) * 100,
      naoRealizadas: (c.falta / maior) * 100,
      rotulo: poucos
        ? diaDaSemana(d)
        : i % passo === 0 || i === dias.length - 1
          ? d.slice(8, 10)
          : '',
      rotulo2: poucos ? d.slice(8, 10) : '',
      comFalha: c.atraso + c.falta > 0,
      dica: [
        `${diaDaSemana(d)} ${diaEMes(d)}: ${plural(total, 'viagem', 'viagens')}`,
        ...partes,
        'clique para ver o dia',
      ].join(' · '),
    };
  });
}

export interface PontualidadeDoCliente {
  cliente: string;
  valor: string;
  /** Largura da barra em %, na escala do eixo. */
  largura: number;
  /** Verde com 99% ou mais; laranja abaixo. */
  bom: boolean;
}

/**
 * "Pontualidade por cliente": os clientes com viagens realizadas, em ordem alfabética, na escala de
 * min(97, menor − 1)% a 100%, sem linha de meta (RN-13).
 */
export function pontualidadePorCliente(filtradas: readonly ResumoDaViagem[]): {
  clientes: PontualidadeDoCliente[];
  minimo: number;
} {
  const porCliente = new Map<string, { realizadas: number; atrasadas: number }>();
  for (const v of filtradas) {
    const s = situacaoDa(v);
    if (s !== 'no_horario' && s !== 'atrasada') {
      continue;
    }
    const c = porCliente.get(v.cliente) ?? { realizadas: 0, atrasadas: 0 };
    c.realizadas++;
    if (s === 'atrasada') {
      c.atrasadas++;
    }
    porCliente.set(v.cliente, c);
  }
  const valores = [...porCliente]
    .map(([cliente, c]) => ({ cliente, v: (c.realizadas - c.atrasadas) / c.realizadas }))
    .sort((a, b) => comparar(a.cliente, b.cliente));
  const minimo = Math.min(97, Math.floor(Math.min(99, ...valores.map((x) => x.v * 100))) - 1);
  const largura = (v: number) => Math.max(0, Math.min(100, ((v - minimo) / (100 - minimo)) * 100));
  return {
    minimo,
    clientes: valores.map((x) => ({
      cliente: x.cliente,
      valor: porcentagem(x.v),
      largura: largura(x.v * 100),
      bom: Math.round(x.v * 1000) / 10 >= 99,
    })),
  };
}

export const SEM_MOTIVO = 'Sem motivo informado';
export const OUTROS_MOTIVOS = 'Outros motivos';

/**
 * "Por que atrasou ou não aconteceu": os motivos gravados, do mais comum para o menos comum (no empate,
 * alfabética), até 6 linhas; com mais, a 6ª soma o resto em "Outros motivos" (RN-13).
 */
export function porMotivo(filtradas: readonly ResumoDaViagem[]): {
  subtitulo: string;
  motivos: { motivo: string; quantidade: number; largura: number }[];
} {
  const falhas = filtradas.filter((v) => {
    const s = situacaoDa(v);
    return s === 'atrasada' || s === 'nao_realizada';
  });
  const atrasos = falhas.filter((v) => situacaoDa(v) === 'atrasada').length;
  const contas = new Map<string, number>();
  for (const v of falhas) {
    const motivo = v.motivo?.trim() || SEM_MOTIVO;
    contas.set(motivo, (contas.get(motivo) ?? 0) + 1);
  }
  let lista = [...contas]
    .map(([motivo, quantidade]) => ({ motivo, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade || comparar(a.motivo, b.motivo));
  if (lista.length > 6) {
    const resto = lista.slice(5).reduce((s, m) => s + m.quantidade, 0);
    lista = [...lista.slice(0, 5), { motivo: OUTROS_MOTIVOS, quantidade: resto }];
  }
  const maior = Math.max(1, ...lista.map((m) => m.quantidade));
  return {
    subtitulo:
      `${plural(falhas.length, 'ocorrência', 'ocorrências')} · ` +
      `${plural(atrasos, 'atraso', 'atrasos')} e ` +
      `${plural(falhas.length - atrasos, 'não realizada', 'não realizadas')}`,
    motivos: lista.map((m) => ({ ...m, largura: (m.quantidade / maior) * 100 })),
  };
}

export interface TracoDoDia {
  viagem: ResumoDaViagem;
  /** Posição em % entre as 04h e a 01h. */
  esquerda: number;
  /** Em px, para empilhar as saídas da mesma faixa de 10 minutos. */
  baixo: number;
  classe: string;
  dica: string;
}

/** A posição em % da hora no dia das 04h à 01h. */
export function posicaoNoDia(minutos: number): number {
  return ((minutos - 240) / 1260) * 100;
}

/** "O dia, das 04h à 01h": um traço por viagem que conta, na saída prevista (RN-14). */
export function tracosDoDia(filtradas: readonly ResumoDaViagem[]): TracoDoDia[] {
  const porFaixa = new Map<number, number>();
  return filtradas
    .filter((v) => conta(v) && v.saidaPrevista)
    .map((v) => ({ v, m: minutosDoDia(v.saidaPrevista!) }))
    .sort((a, b) => a.m - b.m)
    .map(({ v, m }) => {
      const faixa = Math.round(m / 10);
      const n = (porFaixa.get(faixa) ?? 0) + 1;
      porFaixa.set(faixa, n);
      const s = SITUACOES[situacaoDa(v)];
      return {
        viagem: v,
        esquerda: Math.max(0, Math.min(100, posicaoNoDia(m))),
        baixo: 28 + (n - 1) * 11,
        classe: s.classe,
        dica: `${v.numero} · ${v.saidaPrevista} · linha ${v.linha} · ${v.motorista ?? 'motorista a definir'} · ${s.rotulo}`,
      };
    });
}

export interface ColunaMarcada {
  data: string;
  total: number;
  /** Alturas em %, na escala do maior dia (88% no máximo, para caber o total em cima). */
  regulares: number;
  extras: number;
  rotulo: string;
  rotulo2: string;
  noPeriodo: boolean;
  dica: string;
}

/** "Viagens marcadas por dia · próximos 14 dias", de D+1 a D+14 (RN-15). */
export function marcadasPorDia(
  daAba: readonly ResumoDaViagem[],
  hoje: string,
  de: string,
  ate: string,
): ColunaMarcada[] {
  const contas = new Map<string, { reg: number; ext: number }>();
  for (const v of daAba.filter(conta)) {
    const c = contas.get(v.data) ?? { reg: 0, ext: 0 };
    if (v.tipo === 'extra') {
      c.ext++;
    } else {
      c.reg++;
    }
    contas.set(v.data, c);
  }
  const dias = Array.from({ length: 14 }, (_, i) => somarDias(hoje, i + 1));
  const maior = Math.max(1, ...dias.map((d) => (contas.get(d)?.reg ?? 0) + (contas.get(d)?.ext ?? 0)));
  return dias.map((d) => {
    const c = contas.get(d) ?? { reg: 0, ext: 0 };
    return {
      data: d,
      total: c.reg + c.ext,
      regulares: (c.reg / maior) * 88,
      extras: (c.ext / maior) * 88,
      rotulo: diaDaSemana(d),
      rotulo2: d.slice(8, 10),
      noPeriodo: d >= de && d <= ate,
      dica:
        `${diaDaSemana(d)} ${diaEMes(d)}: ${plural(c.reg, 'regular', 'regulares')}, ` +
        `${plural(c.ext, 'extra', 'extras')} · clique para ver o dia`,
    };
  });
}

// --- tabela (RN-16 e RN-18) ---

export type ColunaDasViagens =
  | 'numero'
  | 'data'
  | 'saida'
  | 'cliente'
  | 'turno'
  | 'onibus'
  | 'motorista'
  | 'passageiros'
  | 'status'
  | 'atraso';

export const COLUNAS: { chave: ColunaDasViagens; rotulo: string }[] = [
  { chave: 'numero', rotulo: 'Nº' },
  { chave: 'data', rotulo: 'Data' },
  { chave: 'saida', rotulo: 'Saída prevista → real' },
  { chave: 'cliente', rotulo: 'Cliente / Linha' },
  { chave: 'turno', rotulo: 'Turno e sentido' },
  { chave: 'onibus', rotulo: 'Ônibus' },
  { chave: 'motorista', rotulo: 'Motorista' },
  { chave: 'passageiros', rotulo: 'Passageiros' },
  { chave: 'status', rotulo: 'Status' },
  { chave: 'atraso', rotulo: 'Atraso' },
];

export type Direcao = 'asc' | 'desc';

/** Atraso e Passageiros começam do maior; as outras, do menor (RN-18). */
export function direcaoInicial(coluna: ColunaDasViagens): Direcao {
  return coluna === 'atraso' || coluna === 'passageiros' ? 'desc' : 'asc';
}

/** A ordem inicial de cada aba (RN-4). */
export function ordemInicial(aba: Aba): { coluna: ColunaDasViagens; direcao: Direcao } {
  if (aba === 'hoje') {
    return { coluna: 'saida', direcao: 'asc' };
  }
  return { coluna: 'data', direcao: aba === 'aconteceram' ? 'desc' : 'asc' };
}

const saida = (v: ResumoDaViagem) => (v.saidaPrevista ? minutosDoDia(v.saidaPrevista) : 9999);
const texto = (a: string, b: string) => comparar(a, b);

function comparador(coluna: ColunaDasViagens): (a: ResumoDaViagem, b: ResumoDaViagem) => number {
  switch (coluna) {
    case 'numero':
      return (a, b) => texto(a.numero, b.numero);
    case 'data':
      return (a, b) => texto(a.data, b.data) || saida(a) - saida(b);
    case 'saida':
      return (a, b) => saida(a) - saida(b);
    case 'cliente':
      return (a, b) => texto(a.cliente, b.cliente) || texto(a.linha, b.linha);
    case 'turno':
      return (a, b) => texto(a.turno + a.sentido, b.turno + b.sentido);
    case 'onibus':
      return (a, b) => texto(a.veiculo ?? 'zzzz', b.veiculo ?? 'zzzz');
    case 'motorista':
      return (a, b) => texto(a.motorista ?? 'zzz', b.motorista ?? 'zzz');
    case 'passageiros':
      return (a, b) =>
        (a.passageirosEmbarcados ?? -1) - (b.passageirosEmbarcados ?? -1) ||
        (a.passageirosPrevistos ?? 0) - (b.passageirosPrevistos ?? 0);
    case 'status':
      return (a, b) =>
        ORDEM_DA_SITUACAO.indexOf(situacaoDa(a)) - ORDEM_DA_SITUACAO.indexOf(situacaoDa(b));
    case 'atraso':
      return (a, b) => atrasoParaOrdem(a) - atrasoParaOrdem(b);
  }
}

function atrasoParaOrdem(v: ResumoDaViagem): number {
  return v.status === 'concluida' ? v.atrasoMin : -999;
}

/** Pela coluna e, no empate, por data, saída e nº, sempre crescente (RN-18). */
export function ordenarViagens(
  lista: readonly ResumoDaViagem[],
  coluna: ColunaDasViagens,
  direcao: Direcao,
): ResumoDaViagem[] {
  const cmp = comparador(coluna);
  const sinal = direcao === 'desc' ? -1 : 1;
  return [...lista].sort(
    (a, b) =>
      sinal * cmp(a, b) ||
      texto(a.data, b.data) ||
      saida(a) - saida(b) ||
      texto(a.numero, b.numero),
  );
}

export interface LinhaDaTabela {
  viagem: ResumoDaViagem;
  dia: string;
  semana: string;
  prevista: string;
  real: string;
  /** A real passou mais de 5 min da prevista. */
  realAtrasada: boolean;
  linha: string;
  turno: string;
  /** "1009 → 1007" na viagem com trechos; nulo sem ônibus. */
  onibus: string | null;
  passageiros: string;
  situacao: SituacaoNaTela;
  atraso: string;
  atrasoAcima: boolean;
  problema: string | null;
}

/** Os textos de uma linha da tabela (RN-16). */
export function linhaDaTabela(v: ResumoDaViagem): LinhaDaTabela {
  const trechos = v.veiculosDosTrechos ?? [];
  const prevista = v.saidaPrevista ?? '—';
  const real = v.saidaReal ?? '—';
  const comAtraso = v.status === 'concluida' && v.atrasoMin > 0;
  return {
    viagem: v,
    dia: diaEMes(v.data),
    semana: diaDaSemana(v.data),
    prevista,
    real,
    realAtrasada:
      !!v.saidaPrevista &&
      !!v.saidaReal &&
      minutosDoDia(v.saidaReal) - minutosDoDia(v.saidaPrevista) > 5,
    linha: v.linhaNome ? `${v.linha} · ${v.linhaNome}` : v.linha,
    turno: `${v.turno} · ${v.sentido}${v.tipo === 'extra' ? ' · extra' : ''}`,
    onibus: v.veiculo ? (trechos.length ? trechos.join(' → ') : v.veiculo) : null,
    passageiros: `${v.passageirosEmbarcados ?? '—'} / ${v.passageirosPrevistos ?? '—'}`,
    situacao: SITUACOES[situacaoDa(v)],
    atraso: comAtraso ? `+${v.atrasoMin} min` : '—',
    atrasoAcima: comAtraso && v.acimaDaTolerancia,
    problema: temProblema(v)
      ? v.motivo?.trim() ||
        (v.status === 'nao_realizada' ? 'Não realizada' : `Atraso de ${v.atrasoMin} min`)
      : null,
  };
}
