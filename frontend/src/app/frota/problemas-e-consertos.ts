import {
  ItemDoPlano,
  ManutencaoDoOnibus,
  OrdemDeServico,
  ROTULO_DO_STATUS,
  ROTULO_DO_TIPO_DA_OS,
  dataCurta,
  km,
  plural,
  reais,
} from '../manutencao/manutencao';
import { GRAVIDADES, rotuloDoTipo } from '../ocorrencias/ocorrencia';
import { ProblemaDoOnibus } from './problemas-do-onibus';

/**
 * A aba "Problemas e consertos" da ficha do ônibus (demanda 042, RN-8 a RN-17): junta os problemas (037c,
 * `GET /api/onibus/{id}/problemas`) e a manutenção do ônibus (024, `GET /api/manutencao/onibus/{id}`).
 * Funções puras, sem Angular, para a aba, o selo e a aba Custos.
 */

/** A janela do histórico e dos problemas (037c, RN-1). */
export const JANELA_EM_DIAS = 90;

const FUSO = 'America/Sao_Paulo';
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' });
const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const DIA_ISO = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "2026-10-06", o dia do instante em São Paulo. */
export function diaDoInstante(instante: string | Date): string {
  return DIA_ISO.format(typeof instante === 'string' ? new Date(instante) : instante);
}

/** "07/10, 12:00" (RN-11). */
function diaMesVirgulaHora(instante: string): string {
  const q = new Date(instante);
  return `${DIA_E_MES.format(q)}, ${HORA.format(q)}`;
}

/** "02/10 10:20" (RN-11). */
function diaMesEHora(instante: string): string {
  const q = new Date(instante);
  return `${DIA_E_MES.format(q)} ${HORA.format(q)}`;
}

/** "06/10" de "2026-10-06". */
function diaMesDoDia(dia: string): string {
  const [, m, d] = dia.split('-');
  return `${d}/${m}`;
}

/** "Troca do retrovisor direito." vira "Troca do retrovisor direito" (dentro da frase do conserto). */
function semPontoFinal(texto: string): string {
  return texto.trim().replace(/\.+$/, '');
}

const aberta = (o: OrdemDeServico) => o.status !== 'concluida' && o.status !== 'cancelada';

/** Peças + mão de obra (024c CA-10); nulo sem nenhum dos dois. */
export function custoDaOs(o: Pick<OrdemDeServico, 'custoPecas' | 'custoMaoObra'>): number | null {
  if (o.custoPecas == null && o.custoMaoObra == null) {
    return null;
  }
  return (o.custoPecas ?? 0) + (o.custoMaoObra ?? 0);
}

/** "R$ 800,00" ou "sem custo informado" (RN-14). */
function textoDoCusto(o: OrdemDeServico): string {
  const custo = custoDaOs(o);
  return custo == null ? 'sem custo informado' : reais(custo);
}

/** Pílula do problema (RN-11): "Em aberto" e "Em tratamento" em laranja; "Resolvido" em verde. */
export type TomDaPilula = 'laranja' | 'verde' | 'vermelho' | 'cinza';

const PILULA_DO_PROBLEMA: Record<ProblemaDoOnibus['situacao'], { rotulo: string; tom: TomDaPilula }> = {
  aberto: { rotulo: 'Em aberto', tom: 'laranja' },
  andamento: { rotulo: 'Em tratamento', tom: 'laranja' },
  resolvido: { rotulo: 'Resolvido', tom: 'verde' },
};

/** O título do problema (RN-11): o tipo da ocorrência ("Quebra") ou a categoria do aviso ("Pneu furado"). */
function tituloDoProblema(p: ProblemaDoOnibus): string {
  if (p.origem === 'ocorrencia') {
    return p.tipo ? rotuloDoTipo(p.tipo) : 'Ocorrência';
  }
  return p.categoria ?? 'Problema reportado';
}

function rotaDoProblema(p: ProblemaDoOnibus): string[] {
  return p.origem === 'ocorrencia' ? ['/ocorrencias', p.id] : ['/pendencias', p.id];
}

/** Um item de "Agora" ou do histórico. */
export interface ItemDaAba {
  chave: string;
  icone: 'alerta' | 'chave';
  /** O ícone em vermelho-claro (problema em aberto) ou cinza (OS e histórico). */
  destaque: boolean;
  titulo: string;
  meta: string;
  descricao: string;
  pilulas: { rotulo: string; tom: TomDaPilula }[];
  /** "Conserto: …" (a faixa em "Agora"; a linha no histórico); nulo sem faixa. */
  conserto: string | null;
  /** "Ver ocorrência" / "Ver aviso", com a rota. */
  verProblema: { rotulo: string; rota: string[] } | null;
  /** A OS que o botão "Ver OS-…" (ou a linha) abre sobre a ficha. */
  os: { id: string; numero: string } | null;
  /** A rota da linha do histórico que não é OS: a ocorrência ou o aviso. */
  rota: string[] | null;
  /** Para ordenar: "2026-10-06T05:28" ou o instante ISO. */
  quando: string;
}

/** "OS-0241, em diagnóstico com Edson Pires · previsão 07/10, 12:00" ou "OS-0235, concluída em 04/10". */
export function textoDoConsertoAgora(o: OrdemDeServico): string {
  if (o.status === 'concluida') {
    return `${o.numero}, concluída em ${o.conclusao ? DIA_E_MES.format(new Date(o.conclusao)) : '—'}`;
  }
  const status = ROTULO_DO_STATUS[o.status].toLowerCase();
  const com = o.responsavel ? ` com ${o.responsavel}` : '';
  const previsao = o.previsao ? `previsão ${diaMesVirgulaHora(o.previsao)}` : 'previsão a definir';
  return `${o.numero}, ${status}${com} · ${previsao}`;
}

/**
 * A OS ligada ao problema, se a manutenção carregou e a OS não foi cancelada. `undefined` quando a
 * manutenção não carregou (sem faixa do conserto, RN-16).
 */
function osDoProblema(
  p: ProblemaDoOnibus,
  porId: Map<string, OrdemDeServico> | null,
): OrdemDeServico | null | undefined {
  if (!porId) {
    return undefined;
  }
  const o = p.os ? porId.get(p.os) : undefined;
  return o && o.status !== 'cancelada' ? o : null;
}

function porId(m: ManutencaoDoOnibus | null): Map<string, OrdemDeServico> | null {
  return m ? new Map(m.os.map((o) => [o.id, o])) : null;
}

const ordemDecrescente = (a: { quando: string }, b: { quando: string }) => b.quando.localeCompare(a.quando);

function quandoDoProblema(p: ProblemaDoOnibus): string {
  return `${p.data}T${p.hora}`;
}

/** O instante ISO no relógio de São Paulo ("2026-10-02T10:20"), para ordenar junto com os problemas. */
function quandoDoInstante(instante: string): string {
  const q = new Date(instante);
  return `${diaDoInstante(q)}T${HORA.format(q)}`;
}

/**
 * "Agora" (RN-11): os problemas não resolvidos, do mais recente para o mais antigo, e depois as OS abertas
 * que não estão ligadas a um deles, da abertura mais recente para a mais antiga. Sem a manutenção, só os
 * problemas, sem a faixa do conserto (RN-16).
 */
export function itensDeAgora(problemas: readonly ProblemaDoOnibus[], m: ManutencaoDoOnibus | null): ItemDaAba[] {
  const mapa = porId(m);
  const abertos = problemas.filter((p) => p.situacao !== 'resolvido');
  const doProblema: ItemDaAba[] = abertos
    .map((p) => {
      const o = osDoProblema(p, mapa);
      const ocorrencia = p.origem === 'ocorrencia';
      const gravidade = p.gravidade ? GRAVIDADES.find((g) => g.valor === p.gravidade)?.rotulo.toLowerCase() : null;
      const meta = ocorrencia
        ? [diaMesDoDia(p.data), p.hora, p.numero, gravidade ? `gravidade ${gravidade}` : null]
        : [diaMesDoDia(p.data), p.hora, 'aviso'];
      return {
        chave: `${p.origem}:${p.id}`,
        icone: 'alerta' as const,
        destaque: true,
        titulo: tituloDoProblema(p),
        meta: meta.filter((x) => x).join(' · '),
        descricao: p.descricao ?? '',
        pilulas: [PILULA_DO_PROBLEMA[p.situacao]],
        conserto: o === undefined ? null : o ? textoDoConsertoAgora(o) : 'nenhum aberto',
        verProblema: { rotulo: ocorrencia ? 'Ver ocorrência' : 'Ver aviso', rota: rotaDoProblema(p) },
        os: o ? { id: o.id, numero: o.numero } : null,
        rota: null,
        quando: quandoDoProblema(p),
      };
    })
    .sort(ordemDecrescente);
  const ligadas = new Set(abertos.map((p) => p.os).filter((id): id is string => !!id));
  const daOs: ItemDaAba[] = (m?.os ?? [])
    .filter((o) => aberta(o) && !ligadas.has(o.id))
    .sort((a, b) => b.abertura.localeCompare(a.abertura))
    .map((o) => {
      const meta = [
        `aberta ${diaMesEHora(o.abertura)}`,
        o.previsao ? `previsão ${diaMesVirgulaHora(o.previsao)}` : 'previsão a definir',
        o.oficina,
        o.responsavel,
      ];
      const pilulas: ItemDaAba['pilulas'] = [{ rotulo: ROTULO_DO_STATUS[o.status], tom: 'laranja' }];
      if (o.impedeRodar) {
        pilulas.push({ rotulo: 'impede de rodar', tom: 'vermelho' });
      }
      return {
        chave: `os:${o.id}`,
        icone: 'chave' as const,
        destaque: false,
        titulo: `${ROTULO_DO_TIPO_DA_OS[o.tipo]} · ${o.numero}`,
        meta: meta.filter((x) => x).join(' · '),
        descricao: o.descricao,
        pilulas,
        conserto: null,
        verProblema: null,
        os: { id: o.id, numero: o.numero },
        rota: null,
        quando: o.abertura,
      };
    });
  return [...doProblema, ...daOs];
}

/** O primeiro dia da janela de 90 dias (037c, RN-1), em São Paulo. */
export function inicioDaJanela(agora: Date): string {
  const [a, m, d] = diaDoInstante(agora).split('-').map(Number);
  const inicio = new Date(Date.UTC(a, m - 1, d - JANELA_EM_DIAS));
  return inicio.toISOString().slice(0, 10);
}

/** As OS concluídas na janela, pela conclusão (RN-14). */
function concluidasNaJanela(m: ManutencaoDoOnibus, agora: Date): OrdemDeServico[] {
  const desde = inicioDaJanela(agora);
  return m.os.filter((o) => o.status === 'concluida' && o.conclusao && diaDoInstante(o.conclusao) >= desde);
}

/**
 * "Histórico dos últimos 90 dias" (RN-14): os problemas resolvidos e as OS concluídas na janela que não
 * estão ligadas a um problema da aba, do mais recente para o mais antigo. Canceladas não entram.
 */
export function itensDoHistorico(
  problemas: readonly ProblemaDoOnibus[],
  m: ManutencaoDoOnibus | null,
  agora: Date,
): ItemDaAba[] {
  const mapa = porId(m);
  const doProblema: ItemDaAba[] = problemas
    .filter((p) => p.situacao === 'resolvido')
    .map((p) => {
      const o = osDoProblema(p, mapa);
      const ocorrencia = p.origem === 'ocorrencia';
      const numero = ocorrencia ? `${p.numero}${o ? ` → ${o.numero}` : ''}` : 'aviso';
      let conserto: string | null = null;
      if (o) {
        conserto =
          o.status === 'concluida'
            ? `${semPontoFinal(o.descricao)} · concluído em ${o.conclusao ? DIA_E_MES.format(new Date(o.conclusao)) : '—'} · ${textoDoCusto(o)}`
            : `${o.numero}, ${ROTULO_DO_STATUS[o.status].toLowerCase()}`;
      }
      return {
        chave: `${p.origem}:${p.id}`,
        icone: 'alerta' as const,
        destaque: false,
        titulo: tituloDoProblema(p),
        meta: `${diaMesDoDia(p.data)} · ${numero}`,
        descricao: p.descricao ?? '',
        pilulas: [PILULA_DO_PROBLEMA.resolvido],
        conserto,
        verProblema: null,
        os: null,
        rota: rotaDoProblema(p),
        quando: quandoDoProblema(p),
      };
    });
  const ligadas = new Set(problemas.map((p) => p.os).filter((id): id is string => !!id));
  const daOs: ItemDaAba[] = (m ? concluidasNaJanela(m, agora) : [])
    .filter((o) => !ligadas.has(o.id))
    .map((o) => ({
      chave: `os:${o.id}`,
      icone: 'chave' as const,
      destaque: false,
      titulo: `${ROTULO_DO_TIPO_DA_OS[o.tipo]} · ${o.numero}`,
      meta: o.conclusao ? DIA_E_MES.format(new Date(o.conclusao)) : '—',
      descricao: `${semPontoFinal(o.descricao)} · ${textoDoCusto(o)}`,
      pilulas: [{ rotulo: 'Feito', tom: 'verde' as const }],
      conserto: null,
      verProblema: null,
      os: { id: o.id, numero: o.numero },
      rota: null,
      quando: quandoDoInstante(o.conclusao!),
    }));
  return [...doProblema, ...daOs].sort(ordemDecrescente);
}

/** "1 conserto · R$ 800,00": as OS concluídas na janela (RN-14); nulo sem nenhuma. */
export function totalDoHistorico(m: ManutencaoDoOnibus | null, agora: Date): string | null {
  if (!m) {
    return null;
  }
  const concluidas = concluidasNaJanela(m, agora);
  if (concluidas.length === 0) {
    return null;
  }
  const total = concluidas.reduce((soma, o) => soma + (custoDaOs(o) ?? 0), 0);
  return `${plural(concluidas.length, 'conserto', 'consertos')} · ${reais(total)}`;
}

/** "1 conserto aberto · 1 preventiva vencida" ou "Nada em aberto" (RN-10). */
export function resumoDoTitulo(m: ManutencaoDoOnibus): string {
  const consertos = m.os.filter(aberta).length;
  const vencidas = m.plano.filter((p) => p.situacao === 'vencida').length;
  const partes = [
    consertos ? plural(consertos, 'conserto aberto', 'consertos abertos') : null,
    vencidas ? plural(vencidas, 'preventiva vencida', 'preventivas vencidas') : null,
  ].filter((x) => x);
  return partes.length ? partes.join(' · ') : 'Nada em aberto';
}

/**
 * O selo da aba (RN-8): os itens de "Agora" mais as preventivas vencidas ou próximas, sem contar duas
 * vezes o problema e a OS ligada a ele.
 */
export function seloDaAba(problemas: readonly ProblemaDoOnibus[] | null, m: ManutencaoDoOnibus | null): number {
  const agora = itensDeAgora(problemas ?? [], m).length;
  const preventivas = m ? m.plano.filter((p) => p.situacao === 'vencida' || p.situacao === 'proxima').length : 0;
  return agora + preventivas;
}

/** O selo do prazo da preventiva (RN-13), no padrão do revamp. */
export interface SeloDoPrazo {
  texto: string;
  tom: 'vermelho' | 'laranja' | 'cinza';
  /** "por quilometragem" ou "em 02/12/2026". */
  apoio: string;
}

function textoDosDias(d: number): string {
  if (d < 0) {
    return d === -1 ? 'Venceu ontem' : `Venceu há ${plural(-d, 'dia', 'dias')}`;
  }
  if (d === 0) {
    return 'Vence hoje';
  }
  return d === 1 ? 'Vence amanhã' : `Vence em ${plural(d, 'dia', 'dias')}`;
}

/**
 * "Venceu há 300 km" / "Vence em 420 km" / "Vence em 9 dias" / "Vence amanhã", pela medida que decide
 * (037c, RN-5); vencida em vermelho, próxima em laranja, em dia em cinza (P-3). Nulo sem dados ("—").
 */
export function seloDoPrazo(p: ItemDoPlano): SeloDoPrazo | null {
  const tom = p.situacao === 'vencida' ? 'vermelho' : p.situacao === 'proxima' ? 'laranja' : 'cinza';
  if (p.medida === 'km' && p.faltamKm != null) {
    const texto = p.faltamKm < 0 ? `Venceu há ${km(-p.faltamKm)}` : `Vence em ${km(p.faltamKm)}`;
    return { texto, tom, apoio: 'por quilometragem' };
  }
  if (p.medida === 'dias' && p.faltamDias != null) {
    return { texto: textoDosDias(p.faltamDias), tom, apoio: p.proximaData ? `em ${dataCurta(p.proximaData)}` : '' };
  }
  return null;
}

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

/** A aba Custos (RN-17): só a oficina, no mês anterior (fechado) e no ano até ele. */
export interface CustosDaOficina {
  /** "Custos de setembro/2026". */
  titulo: string;
  /** "Só oficina" ou "Só oficina · fora o conserto aberto (OS-0241)". */
  subtitulo: string;
  noMes: string;
  /** "1 conserto concluído em setembro" ou "nenhum conserto concluído em setembro". */
  apoioDoMes: string;
  noAno: string;
  /** "janeiro a setembro" ou, em janeiro, "janeiro a dezembro de 2025". */
  apoioDoAno: string;
}

export function custosDaOficina(m: ManutencaoDoOnibus, agora: Date): CustosDaOficina {
  const [a, mes] = diaDoInstante(agora).split('-').map(Number);
  const ano = mes === 1 ? a - 1 : a;
  const anterior = mes === 1 ? 12 : mes - 1;
  const prefixoDoMes = `${ano}-${String(anterior).padStart(2, '0')}`;
  const nome = MESES[anterior - 1];
  const concluidas = m.os.filter((o) => o.status === 'concluida' && o.conclusao);
  const doMes = concluidas.filter((o) => diaDoInstante(o.conclusao!).startsWith(prefixoDoMes));
  const doAno = concluidas.filter((o) => {
    const dia = diaDoInstante(o.conclusao!);
    return dia.startsWith(`${ano}-`) && dia.slice(0, 7) <= prefixoDoMes;
  });
  const soma = (lista: OrdemDeServico[]) => reais(lista.reduce((t, o) => t + (custoDaOs(o) ?? 0), 0));
  const abertas = m.os.filter(aberta).map((o) => o.numero);
  const fora = abertas.length
    ? ` · fora ${abertas.length === 1 ? 'o conserto aberto' : 'os consertos abertos'} (${abertas.join(', ')})`
    : '';
  return {
    titulo: `Custos de ${nome}/${ano}`,
    subtitulo: `Só oficina${fora}`,
    noMes: soma(doMes),
    apoioDoMes: doMes.length
      ? `${plural(doMes.length, 'conserto concluído', 'consertos concluídos')} em ${nome}`
      : `nenhum conserto concluído em ${nome}`,
    noAno: soma(doAno),
    apoioDoAno: mes === 1 ? `janeiro a dezembro de ${ano}` : `janeiro a ${nome}`,
  };
}
