import { emLista, naFrase, quadroDoOnibus } from '../documentos/documento';
import { textoDaOficina } from '../manutencao/manutencao';
import {
  Onibus,
  SituacaoDoDia,
  ViagemDoOnibus,
  data,
  idade,
  textoDaIdade,
  textoDoKm,
  textoDoProblema,
} from './onibus';

/**
 * Os textos da ficha do ônibus no desenho do design atual (demanda 037b): o quadro de situação (RN-5), a
 * linha abaixo do prefixo (RN-4), as exigências do cliente (RN-8) e as linhas da aba Viagens (RN-11).
 * Funções puras: a tela só junta o que a API manda com o dia de hoje.
 */

/** As cores do quadro: as do chip da situação e o laranja de aviso do "sem data" (011a, RN-11). */
export type TomDoQuadro = SituacaoDoDia | 'aviso';

export interface Quadro {
  tom: TomDoQuadro;
  texto: string;
  /** " N viagens de hoje ainda estão com ele." já está no texto; o link "Trocar na Escala →" vai à parte. */
  trocarNaEscala: boolean;
}

/** Ícone do quadro, no círculo branco (o mesmo do chip; "!" no aviso). */
export const ICONE_DO_QUADRO: Record<TomDoQuadro, string> = {
  pronto: '✓',
  viagem: '▶',
  oficina: '◔',
  parado: '■',
  desativado: '–',
  aviso: '!',
};

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "seg", "ter"… de uma data "aaaa-mm-dd". */
export function diaDaSemana(iso: string): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return DIAS_DA_SEMANA[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()];
}

/** "2026-10-06" mais N dias, em "aaaa-mm-dd". */
export function somarDias(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

/** "2026-10-08" vira "08/10". */
export function diaEMesDaData(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** "hoje", "amanhã" ou "qua 08/10" (RN-5). */
function quandoSai(dataDaViagem: string, hoje: string): string {
  if (dataDaViagem === hoje) {
    return 'hoje';
  }
  if (dataDaViagem === somarDias(hoje, 1)) {
    return 'amanhã';
  }
  return `${diaDaSemana(dataDaViagem)} ${diaEMesDaData(dataDaViagem)}`;
}

/**
 * A situação do dia que a API calculou (037a, RN-2). Sem ela (resposta antiga), a mesma precedência com o
 * que a ficha tem: desativado, parado, na oficina e pronto.
 */
export function situacaoDaFicha(o: Onibus): SituacaoDoDia {
  if (o.situacao) {
    return o.situacao;
  }
  if (!o.ativo) {
    return 'desativado';
  }
  if (o.situacaoDocumental.indisponivel) {
    return 'parado';
  }
  return o.oficina || o.problema ? 'oficina' : 'pronto';
}

/**
 * O quadro de situação da ficha (RN-5).
 * @param veLinhas falso para a manutenção: sem linha, sem próxima saída e sem "reserva livre"
 * @param veEscala quem vê a Escala ganha o link "Trocar na Escala →" (015a, RN-8)
 */
export function quadroDaFicha(o: Onibus, hoje: string, veLinhas: boolean, veEscala: boolean): Quadro {
  const situacao = situacaoDaFicha(o);
  const deHoje = o.ficha?.viagensProgramadasDeHoje ?? 0;
  const acrescimo =
    deHoje > 0
      ? ` ${deHoje} ${deHoje === 1 ? 'viagem de hoje ainda está' : 'viagens de hoje ainda estão'} com ele.`
      : '';
  switch (situacao) {
    case 'desativado':
      return {
        tom: 'desativado',
        texto: `Desativado em ${o.desativadoEm ? data(o.desativadoEm) : '—'} — ${o.motivoDesativacao ?? ''}. Saiu da escala; a ficha e o histórico continuam aqui.`,
        trocarNaEscala: false,
      };
    case 'parado':
    case 'oficina': {
      // O texto de hoje (011a RN-11; 024; 016b RN-13) e, se ainda há viagens de hoje, o acréscimo.
      const oficina = [
        o.oficina ? textoDaOficina(o.oficina) : null,
        o.problema ? textoDoProblema(o.problema) : null,
      ].filter((p): p is string => !!p);
      const base = quadroDoOnibus(o.situacaoDocumental, oficina.length ? oficina.join(' ') : null).texto;
      return { tom: situacao, texto: base + acrescimo, trocarNaEscala: deHoje > 0 && veEscala };
    }
    case 'viagem': {
      const v = veLinhas ? o.viagemEmAndamento : null;
      const detalhe = v
        ? ` — linha ${v.linha}, ${v.sentido} das ${v.saidaPrevista}${v.motorista ? ' com ' + v.motorista : ''}`
        : '';
      return { tom: 'viagem', texto: `Em viagem agora${detalhe}`, trocarNaEscala: false };
    }
    default: {
      const proxima = veLinhas ? o.ficha?.proximaViagem : null;
      let texto = 'Pronto para rodar';
      if (proxima) {
        texto += ` — próxima saída ${quandoSai(proxima.data, hoje)} às ${proxima.saida} (linha ${proxima.linha})`;
      } else if (veLinhas && !o.linhaPadrao) {
        texto += ' — reserva livre agora';
      }
      const semData = o.situacaoDocumental.semData;
      if (semData.length > 0) {
        return {
          tom: 'aviso',
          texto: `${texto}. Falta informar a validade de: ${emLista(semData.map(naFrase))}.`,
          trocarNaEscala: false,
        };
      }
      return { tom: 'pronto', texto, trocarNaEscala: false };
    }
  }
}

/** A idade fica laranja quando chega à idade máxima do contrato da linha padrão, como na lista (037a, RN-12). */
export function idadeNoLimite(o: Onibus, anoAtual: number): boolean {
  const limite = o.linhaPadrao?.idadeMaxima;
  return limite != null && idade(o.ano, anoAtual) >= limite;
}

/**
 * A linha abaixo do prefixo (RN-4), em partes: o começo ("Linha padrão 302 — Metalúrgica Ferrovale · " ou
 * "Reserva · "), o ano com a idade e o resto. A manutenção começa pelo ano (037a, RN-18).
 */
export function linhaDoResumo(
  o: Onibus,
  anoAtual: number,
  veLinhas: boolean,
): { inicio: string; ano: string; idade: string; resto: string } {
  const inicio = !veLinhas
    ? ''
    : o.linhaPadrao
      ? `Linha padrão ${o.linhaPadrao.codigo} — ${o.linhaPadrao.cliente} · `
      : 'Reserva · ';
  const resto = [`${o.lugares} lugares`];
  if (o.kmAtual != null) {
    resto.push(`${textoDoKm(o.kmAtual)} km`);
  }
  return {
    inicio,
    ano: `${o.ano} `,
    idade: `(${textoDaIdade(idade(o.ano, anoAtual))})`,
    resto: ` · ${resto.join(' · ')}`,
  };
}

export interface LinhaDeExigencia {
  icone: '✓' | '×';
  atende: boolean;
  texto: string;
}

/**
 * "Exigências do cliente" (RN-8): só a idade máxima. Atende enquanto a idade for menor ou igual ao
 * limite, até o ano (ano do ônibus + limite); não atende a partir do ano seguinte.
 */
export function exigenciasDaFicha(o: Onibus, anoAtual: number): LinhaDeExigencia[] {
  const exigencias = o.ficha?.exigencias ?? [];
  const reserva = !o.linhaPadrao;
  const anos = idade(o.ano, anoAtual);
  return exigencias.map((e) => {
    if (e.idadeMaxima == null) {
      return { icone: '✓', atende: true, texto: `O contrato da ${e.cliente} não tem limite de idade` };
    }
    const atende = anos <= e.idadeMaxima;
    const fim = o.ano + e.idadeMaxima;
    const texto = `${reserva ? e.cliente + ': ' : ''}idade máxima ${e.idadeMaxima} anos — ${atende ? `atende até ${fim}` : `não atende desde ${fim + 1}`}`;
    return { icone: atende ? '✓' : '×', atende, texto };
  });
}

/** O chip de status de uma viagem da aba (RN-11). */
export interface ChipDaViagem {
  icone: string;
  texto: string;
  tom: 'no-horario' | 'atrasada' | 'nao-realizada' | 'em-andamento' | 'programada' | 'cancelada';
}

export function chipDaViagem(v: ViagemDoOnibus): ChipDaViagem {
  switch (v.status) {
    case 'concluida':
      return v.acimaDaTolerancia
        ? { icone: '!', texto: `atrasada ${v.atrasoMin} min`, tom: 'atrasada' }
        : { icone: '✓', texto: 'no horário', tom: 'no-horario' };
    case 'nao_realizada':
      return { icone: '×', texto: 'não realizada', tom: 'nao-realizada' };
    case 'em_andamento':
      return { icone: '▶', texto: 'em andamento', tom: 'em-andamento' };
    case 'cancelada':
      return { icone: '–', texto: 'cancelada', tom: 'cancelada' };
    default:
      return { icone: '○', texto: 'programada', tom: 'programada' };
  }
}

/** Uma linha das tabelas da aba Viagens (RN-11). */
export interface LinhaDaViagem {
  id: string;
  numero: string;
  dia: string;
  semana: string;
  saida: string;
  cliente: string;
  linha: string;
  turno: string;
  motorista: string;
  chip: ChipDaViagem;
  extra: boolean;
}

export function linhaDaViagem(v: ViagemDoOnibus, hoje: string): LinhaDaViagem {
  return {
    id: v.id,
    numero: v.numero,
    dia: diaEMesDaData(v.data),
    semana: v.data === hoje ? 'hoje' : diaDaSemana(v.data),
    saida: v.saidaPrevista ?? '—',
    cliente: v.cliente,
    linha: `Linha ${v.linha}${v.linhaNome ? ' · ' + v.linhaNome : ''}`,
    turno: `${v.turno} · ${v.sentido}`,
    motorista: v.motorista ?? 'a definir',
    chip: chipDaViagem(v),
    extra: v.extra,
  };
}

/** Selo da aba Manutenção (RN-3): consertos abertos e itens do plano vencidos ou próximos. */
export function seloDaManutencao(o: Onibus): number {
  const m = o.manutencao;
  return m ? m.consertosAbertos + (m.preventivasVencidasOuProximas ?? 0) : 0;
}

/** Texto do grupo sem viagens (RN-12). */
export function textoSemViagens(o: Onibus): string {
  if (!o.ativo) {
    return 'Desativado: não entra mais na escala.';
  }
  return o.linhaPadrao ? 'Nenhuma viagem.' : 'Nenhuma viagem marcada. Reservas entram quando a Escala precisa.';
}
