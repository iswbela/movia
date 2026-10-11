import {
  ItemDeAtencao,
  TipoDaConta,
  descricaoCurta,
  diaDaSemana,
  diaDaSemanaCurto,
  diaMes,
  diasEntre,
  nomeCurto,
  reaisInteiros,
  somarDias,
} from './financeiro';

// ---------------------------------------------------------------------------------------------------------
// API (GET /api/financeiro/caixa)
// ---------------------------------------------------------------------------------------------------------

export interface LancamentoDoCaixa {
  /** "receber" entra; "pagar" sai. */
  tipo: TipoDaConta;
  /** "CR-1279". */
  numero: string;
  /** "NF 1.279 — medição ago/2026"; na conta a pagar, o fornecedor. */
  descricao: string;
  /** O nome do cadastro, só na conta a receber. */
  cliente: string | null;
  valor: number;
  /** O vencimento gravado: "2026-10-10". */
  vencimento: string;
  /** O vencimento caiu em fim de semana ou feriado (RN-4). */
  deslocada: boolean;
}

export interface DiaDoCaixa {
  /** "2026-10-06". */
  data: string;
  /** "Feriado de N. Sra. Aparecida"; nulo em dia sem feriado. */
  feriado: string | null;
  fimDeSemana: boolean;
  entradas: number;
  saidas: number;
  /** O saldo no fim do dia, sem a simulação. */
  saldo: number;
  lancamentos: LancamentoDoCaixa[];
}

export interface Caixa {
  hoje: string;
  /** O último saldo informado até hoje; nulo sem saldo (RN-12). */
  saldoHoje: number | null;
  /** De D a D + 30; vazio sem saldo. */
  dias: DiaDoCaixa[];
  /** A conta a receber vencida de maior valor e o dia em que entraria (RN-9); nula sem vencida. */
  simulacao: { conta: LancamentoDoCaixa; dia: string } | null;
}

// ---------------------------------------------------------------------------------------------------------
// A projeção, com ou sem a simulação
// ---------------------------------------------------------------------------------------------------------

export interface LinhaProjetada {
  conta: LancamentoDoCaixa;
  simulada: boolean;
}

export interface DiaProjetado {
  data: string;
  feriado: string | null;
  fimDeSemana: boolean;
  entradas: number;
  saidas: number;
  saldo: number;
  linhas: LinhaProjetada[];
}

const centavos = (v: number) => Math.round(v * 100);

/**
 * RN-5 e RN-9: o saldo de cada dia a partir do saldo de hoje; com a simulação ligada, a conta vencida entra no
 * dia dela e tudo se recalcula. As contas em centavos, para não acumular erro.
 */
export function projetar(caixa: Caixa, simulando: boolean): DiaProjetado[] {
  let saldo = centavos(caixa.saldoHoje ?? 0);
  const sim = simulando ? caixa.simulacao : null;
  return caixa.dias.map((d) => {
    const linhas: LinhaProjetada[] = d.lancamentos.map((conta) => ({ conta, simulada: false }));
    if (sim && sim.dia === d.data) {
      linhas.push({ conta: sim.conta, simulada: true });
    }
    const soma = (tipo: TipoDaConta) =>
      linhas.filter((l) => l.conta.tipo === tipo).reduce((t, l) => t + centavos(l.conta.valor), 0);
    const entradas = soma('receber');
    const saidas = soma('pagar');
    saldo += entradas - saidas;
    return {
      data: d.data,
      feriado: d.feriado,
      fimDeSemana: d.fimDeSemana,
      entradas: entradas / 100,
      saidas: saidas / 100,
      saldo: saldo / 100,
      linhas,
    };
  });
}

export interface Minimo {
  valor: number;
  /** O primeiro dia do menor saldo. */
  inicio: string;
  /** O último dia da primeira sequência de dias seguidos com o menor saldo. */
  fim: string;
  /** "09 a 12/10" ou "09/10" (RN-6). */
  quando: string;
}

/** RN-6: o menor saldo da janela e a primeira sequência de dias seguidos em que ele acontece. */
export function minimo(dias: DiaProjetado[]): Minimo {
  const valor = Math.min(...dias.map((d) => d.saldo));
  const i = dias.findIndex((d) => d.saldo === valor);
  let j = i;
  while (j + 1 < dias.length && dias[j + 1].saldo === valor) {
    j++;
  }
  const inicio = dias[i].data;
  const fim = dias[j].data;
  let quando = diaMes(inicio);
  if (inicio !== fim) {
    const mesmoMes = inicio.slice(0, 7) === fim.slice(0, 7);
    quando = `${mesmoMes ? inicio.slice(8, 10) : diaMes(inicio)} a ${diaMes(fim)}`;
  }
  return { valor, inicio, fim, quando };
}

// ---------------------------------------------------------------------------------------------------------
// O cartão (RN-6 a RN-10)
// ---------------------------------------------------------------------------------------------------------

export interface Coluna {
  data: string;
  /** Altura da coluna do saldo, em % da escala. */
  altura: number;
  menor: boolean;
  escolhida: boolean;
  fundo: 'feriado' | 'fim-de-semana' | '';
  feriado: boolean;
  /** Em % do maior movimento da janela. */
  entrada: number;
  saida: number;
  /** A data a cada 7 dias: "06/10". */
  rotulo: string;
  /** "qua 07/10 · saldo R$ 90.800 · sai R$ 157.600". */
  dica: string;
}

export interface LinhaDoDia {
  valor: string;
  entrada: boolean;
  descricao: string;
  nota: string;
}

export interface VistaDoCaixa {
  /** "próximos 30 dias · 06/10 a 05/11". */
  janela: string;
  hoje: string;
  menor: string;
  menorQuando: string;
  /** "Em 05/11". */
  rotuloDoFim: string;
  fim: string;
  colunas: Coluna[];
  escala: { base: number; rotulo: string }[];
  dia: {
    rotulo: string;
    saldo: string;
    menor: boolean;
    linhas: LinhaDoDia[];
  };
  /** "Simular: a Atlas Log paga a NF 1.282 (R$ 24.200, vencida) na quinta, 08/10"; nulo sem vencida. */
  simulacao: string | null;
  regra: string;
}

function dica(d: DiaProjetado): string {
  return [
    `${diaDaSemanaCurto(d.data)} ${diaMes(d.data)}`,
    `saldo ${reaisInteiros(d.saldo)}`,
    d.entradas ? `entra ${reaisInteiros(d.entradas)}` : '',
    d.saidas ? `sai ${reaisInteiros(d.saidas)}` : '',
    d.feriado ?? '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** RN-8: "NF 1.279 · Mineração Pedra Alta" na conta a receber; a descrição inteira na conta a pagar. */
function descricaoDaLinha(c: LancamentoDoCaixa): string {
  if (c.tipo === 'pagar') return c.descricao;
  const curta = descricaoCurta(c.descricao);
  return c.cliente ? `${curta} · ${nomeCurto(c.cliente)}` : curta;
}

function notaDaLinha(l: LinhaProjetada): string {
  if (l.simulada) return 'simulação, não é pagamento confirmado';
  if (!l.conta.deslocada) return '';
  const vence = `vence ${diaDaSemanaCurto(l.conta.vencimento)} ${diaMes(l.conta.vencimento)}`;
  return l.conta.tipo === 'receber'
    ? `${vence}, entra no próximo dia útil`
    : `${vence}, pago no dia útil anterior`;
}

/** "Simular: a Atlas Log paga a NF 1.282 (R$ 24.200, vencida) na quinta, 08/10" (RN-9). */
export function textoDaSimulacao(caixa: Caixa): string | null {
  const s = caixa.simulacao;
  if (!s) return null;
  const quem = s.conta.cliente ? `a ${nomeCurto(s.conta.cliente)}` : 'o cliente';
  return `Simular: ${quem} paga a ${descricaoCurta(s.conta.descricao)} (${reaisInteiros(
    s.conta.valor,
  )}, vencida) na ${diaDaSemana(s.dia)}, ${diaMes(s.dia)}`;
}

/** O cartão inteiro; nulo sem saldo informado (RN-12). */
export function vistaDoCaixa(
  caixa: Caixa,
  simulando: boolean,
  escolhido: string | null,
): VistaDoCaixa | null {
  if (caixa.saldoHoje === null || caixa.dias.length === 0) return null;
  const dias = projetar(caixa, simulando);
  const min = minimo(dias);
  const ultimo = dias[dias.length - 1];
  const topo = Math.max(
    Math.ceil(Math.max(...dias.map((d) => d.saldo)) / 100_000) * 100_000,
    100_000,
  );
  const maiorMovimento = Math.max(...dias.map((d) => Math.max(d.entradas, d.saidas)), 1);
  const data = escolhido && dias.some((d) => d.data === escolhido) ? escolhido : min.inicio;
  const dia = dias.find((d) => d.data === data)!;

  const escala = [{ base: 0, rotulo: 'R$ 0' }];
  for (let v = 100_000; v <= topo; v += 100_000) {
    escala.push({ base: (v / topo) * 100, rotulo: `${(v / 1000).toLocaleString('pt-BR')} mil` });
  }

  const soma = (k: 'entradas' | 'saidas') => dias.reduce((t, d) => t + centavos(d[k]), 0) / 100;
  const vencida = caixa.simulacao
    ? ` A ${descricaoCurta(caixa.simulacao.conta.descricao)}, vencida, só entra se você simular.`
    : '';

  return {
    janela: `próximos 30 dias · ${diaMes(dias[0].data)} a ${diaMes(ultimo.data)}`,
    hoje: reaisInteiros(caixa.saldoHoje),
    menor: reaisInteiros(min.valor),
    menorQuando: min.quando,
    rotuloDoFim: `Em ${diaMes(ultimo.data)}`,
    fim: reaisInteiros(ultimo.saldo),
    colunas: dias.map((d, i) => ({
      data: d.data,
      altura: Math.max(1.5, (d.saldo / topo) * 100),
      menor: d.saldo === min.valor,
      escolhida: d.data === data,
      fundo: d.feriado ? 'feriado' : d.fimDeSemana ? 'fim-de-semana' : '',
      feriado: !!d.feriado,
      entrada: (d.entradas / maiorMovimento) * 100,
      saida: (d.saidas / maiorMovimento) * 100,
      rotulo: i % 7 === 0 ? diaMes(d.data) : '',
      dica: dica(d),
    })),
    escala,
    dia: {
      rotulo: `${diaDaSemanaCurto(dia.data)}, ${diaMes(dia.data)}${
        dia.feriado ? ` · ${dia.feriado}` : dia.fimDeSemana ? ' · fim de semana' : ''
      }`,
      saldo: reaisInteiros(dia.saldo),
      menor: dia.saldo === min.valor,
      linhas: dia.linhas.map((l) => ({
        valor: `${l.conta.tipo === 'receber' ? '+' : '−'}${reaisInteiros(l.conta.valor)}`,
        entrada: l.conta.tipo === 'receber',
        descricao: descricaoDaLinha(l.conta),
        nota: notaDaLinha(l),
      })),
    },
    simulacao: textoDaSimulacao(caixa),
    regra:
      `Começa no saldo de hoje e soma só as contas já lançadas: entram ${reaisInteiros(
        soma('entradas'),
      )}, saem ${reaisInteiros(soma('saidas'))}. Vencimento em fim de semana ou feriado: ` +
      `recebimento no próximo dia útil, pagamento no dia útil anterior.${vencida}`,
  };
}

// ---------------------------------------------------------------------------------------------------------
// O item de atenção do caixa (RN-11)
// ---------------------------------------------------------------------------------------------------------

/** "no sábado", "na segunda". */
function noDia(data: string): string {
  const nome = diaDaSemana(data);
  return `${nome === 'sábado' || nome === 'domingo' ? 'no' : 'na'} ${nome}, ${diaMes(data)}`;
}

/**
 * RN-11: quando o menor saldo da janela fica abaixo do saldo de hoje, sem a simulação (que não é fato). O
 * contexto cita a maior conta a receber deslocada para o dia seguinte ao fim do mínimo.
 */
export function itemDoCaixa(caixa: Caixa | null): ItemDeAtencao | null {
  if (!caixa || caixa.saldoHoje === null || caixa.dias.length === 0) return null;
  const dias = projetar(caixa, false);
  const min = minimo(dias);
  if (min.valor >= caixa.saldoHoje) return null;

  const seguinte = somarDias(min.fim, 1);
  const culpada = (dias.find((d) => d.data === seguinte)?.linhas ?? [])
    .map((l) => l.conta)
    .filter((c) => c.tipo === 'receber' && c.deslocada)
    .sort((a, b) => b.valor - a.valor)[0];
  let contexto = 'O menor saldo dos próximos 30 dias, só com as contas já lançadas.';
  if (culpada) {
    const feriado = dias.find(
      (d) => d.feriado && d.data >= culpada.vencimento && d.data < seguinte,
    );
    const de = culpada.cliente ? ` da ${nomeCurto(culpada.cliente)}` : '';
    const entra = feriado
      ? `com o feriado de ${diaMes(feriado.data)}, deve entrar só em ${diaMes(seguinte)}`
      : `deve entrar só em ${diaDaSemana(seguinte)}, ${diaMes(seguinte)}`;
    contexto = `A ${descricaoCurta(culpada.descricao)}${de} (${reaisInteiros(
      culpada.valor,
    )}) vence ${noDia(culpada.vencimento)}; ${entra}.`;
  }
  const n = diasEntre(caixa.hoje, min.inicio);
  return {
    cor: 'laranja',
    projecao: true,
    titulo: `O caixa fica no mínimo ${min.inicio === min.fim ? 'em' : 'de'} ${min.quando}`,
    contexto,
    valor: reaisInteiros(min.valor),
    prazo: n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`,
    acao: 'Ver no gráfico',
    destino: { tipo: 'caixa', dia: min.inicio },
  };
}

/** O item do caixa entra em terceiro: depois das vencidas e dos pagamentos, antes das medições. */
export function comOItemDoCaixa(
  itens: ItemDeAtencao[],
  item: ItemDeAtencao | null,
): ItemDeAtencao[] {
  if (!item) return itens;
  const i = itens.findIndex((x) => x.destino.tipo === 'medicoes');
  return i < 0 ? [...itens, item] : [...itens.slice(0, i), item, ...itens.slice(i)];
}
