import { ManutencaoDoOnibus, OrdemDeServico, ROTULO_DO_TIPO_DA_OS, plural, reais } from '../manutencao/manutencao';
import { diaDoInstante } from './problemas-e-consertos';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const PORCENTAGEM = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Um mês do gráfico "Gasto por mês" (055 RN-3). */
export interface MesDoGrafico {
  /** "2026-09". */
  chave: string;
  /** "set/2026". */
  rotulo: string;
  /** "set", embaixo da barra. */
  curto: string;
  /** O ano embaixo da barra, só no primeiro mês e em janeiro. */
  ano: string | null;
  /** O mês atual, ainda aberto (RN-2). */
  parcial: boolean;
  pecas: number;
  maoDeObra: number;
  total: number;
  /** Consertos concluídos no mês (com ou sem custo). */
  consertos: number;
  /** Altura da barra, em % do maior mês. */
  altura: number;
  /** A parte de peças na barra, em % da barra. */
  partePecas: number;
  /** "set/2026 · R$ 1.550,00 · peças R$ 950,00 · mão de obra R$ 600,00 · 1 conserto". */
  detalhe: string;
}

/** Uma fatia de "Para onde foi" (RN-4). */
export interface Fatia {
  rotulo: string;
  valor: number;
  /** "R$ 6.300,00". */
  texto: string;
  /** "88,7%". */
  porcentagem: string;
  /** A largura na barra de 100%. */
  largura: number;
}

/** Um dos consertos mais caros (RN-5). */
export interface ConsertoCaro {
  id: string;
  numero: string;
  /** dd/mm/aaaa. */
  conclusao: string;
  tipo: string;
  descricao: string;
  valor: string;
}

/** Tudo o que os gráficos da aba Custos mostram (055). */
export interface GraficosDosCustos {
  meses: MesDoGrafico[];
  /** O total dos 12 meses e a média por mês fechado (RN-2). */
  total: string;
  media: string;
  /** Nenhum conserto com custo nos 12 meses (RN-8). */
  vazio: boolean;
  /** "1 conserto sem custo informado" (RN-1); nula sem nenhum. */
  semCusto: string | null;
  porTipo: Fatia[];
  porOficina: Fatia[];
  caros: ConsertoCaro[];
  /** Os resumos em texto para leitor de tela (RN-7). */
  resumoDoMes: string;
  resumoDaDivisao: string;
}

/**
 * Os gráficos da aba Custos (055): os 12 meses até o atual (parcial), com a mesma base dos quadros (042 RN-17,
 * RN-1): só OS concluídas, pela data de conclusão em São Paulo, valor = peças + mão de obra (sem custo conta zero).
 */
export function graficosDosCustos(m: ManutencaoDoOnibus, agora: Date): GraficosDosCustos {
  const [ano, mes] = diaDoInstante(agora).split('-').map(Number);
  const chaves: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const total = ano * 12 + (mes - 1) - i;
    chaves.push(`${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`);
  }
  const atual = chaves[11];
  const concluidas = m.os.filter(
    (o) => o.status === 'concluida' && o.conclusao && chaves.includes(diaDoInstante(o.conclusao).slice(0, 7)),
  );
  const meses = chaves.map((chave, indice) => {
    const doMes = concluidas.filter((o) => diaDoInstante(o.conclusao!).startsWith(chave));
    const pecas = soma(doMes, (o) => o.custoPecas ?? 0);
    const maoDeObra = soma(doMes, (o) => o.custoMaoObra ?? 0);
    const rotulo = rotuloDoMes(chave);
    return {
      chave,
      rotulo,
      curto: rotulo.slice(0, 3),
      ano: indice === 0 || chave.endsWith('-01') ? chave.slice(0, 4) : null,
      parcial: chave === atual,
      pecas,
      maoDeObra,
      total: pecas + maoDeObra,
      consertos: doMes.length,
      altura: 0,
      partePecas: pecas + maoDeObra > 0 ? (pecas / (pecas + maoDeObra)) * 100 : 0,
      detalhe:
        `${rotulo} · ${reais(pecas + maoDeObra)} · peças ${reais(pecas)} · mão de obra ${reais(maoDeObra)} · ` +
        plural(doMes.length, 'conserto', 'consertos'),
    };
  });
  const maior = Math.max(...meses.map((x) => x.total));
  for (const x of meses) {
    x.altura = maior > 0 ? (x.total / maior) * 100 : 0;
  }
  const total = soma(meses, (x) => x.total);
  const fechados = meses.filter((x) => !x.parcial);
  const media = soma(fechados, (x) => x.total) / fechados.length;
  const semCusto = concluidas.filter((o) => o.custoPecas == null && o.custoMaoObra == null).length;
  const custo = (o: OrdemDeServico) => (o.custoPecas ?? 0) + (o.custoMaoObra ?? 0);
  const porTipo = fatias(total, [
    ['Corretiva', soma(concluidas.filter((o) => o.tipo === 'corretiva'), custo)],
    ['Preventiva', soma(concluidas.filter((o) => o.tipo === 'preventiva'), custo)],
  ]);
  const porOficina = fatias(total, [
    ['Própria', soma(concluidas.filter((o) => o.oficinaTipo !== 'terceirizada'), custo)],
    ['Terceirizada', soma(concluidas.filter((o) => o.oficinaTipo === 'terceirizada'), custo)],
  ]);
  const caros = concluidas
    .filter((o) => custo(o) > 0)
    .sort((a, b) => custo(b) - custo(a) || b.conclusao!.localeCompare(a.conclusao!))
    .slice(0, 5)
    .map((o) => ({
      id: o.id,
      numero: o.numero,
      conclusao: dataBrasileira(diaDoInstante(o.conclusao!)),
      tipo: ROTULO_DO_TIPO_DA_OS[o.tipo],
      descricao: o.descricao,
      valor: reais(custo(o)),
    }));
  const pico = meses.reduce((a, b) => (b.total > a.total ? b : a), meses[0]);
  return {
    meses,
    total: reais(total),
    media: reais(Math.round(media * 100) / 100),
    vazio: total === 0,
    semCusto: semCusto ? `${plural(semCusto, 'conserto', 'consertos')} sem custo informado` : null,
    porTipo,
    porOficina,
    caros,
    resumoDoMes:
      total === 0
        ? 'Nenhum gasto de oficina nos últimos 12 meses.'
        : `Maior gasto em ${pico.rotulo}, ${reais(pico.total)}. Total dos 12 meses: ${reais(total)}.`,
    resumoDaDivisao:
      total === 0
        ? ''
        : [...porTipo, ...porOficina].map((f) => `${f.rotulo} ${f.texto} (${f.porcentagem})`).join('; ') + '.',
  };
}

/** "2026-09" vira "set/2026" (RN-6). */
export function rotuloDoMes(chave: string): string {
  const [a, m] = chave.split('-').map(Number);
  return `${MESES_CURTOS[m - 1]}/${a}`;
}

function soma<T>(lista: readonly T[], valor: (x: T) => number): number {
  return Math.round(lista.reduce((t, x) => t + valor(x), 0) * 100) / 100;
}

/**
 * As fatias com uma casa decimal e soma 100,0% (RN-4): a última fatia com valor fica com o resto do arredondamento.
 */
function fatias(total: number, partes: [string, number][]): Fatia[] {
  const decimos = partes.map(([, v]) => (total > 0 ? Math.round((v / total) * 1000) : 0));
  if (total > 0) {
    const ultima = partes.map(([, v]) => v > 0).lastIndexOf(true);
    decimos[ultima] += 1000 - decimos.reduce((a, b) => a + b, 0);
  }
  return partes.map(([rotulo, valor], i) => ({
    rotulo,
    valor,
    texto: reais(valor),
    porcentagem: `${PORCENTAGEM.format(decimos[i] / 10)}%`,
    largura: decimos[i] / 10,
  }));
}

function dataBrasileira(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
