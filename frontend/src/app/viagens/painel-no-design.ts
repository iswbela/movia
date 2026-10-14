import { SITUACOES, SituacaoNaTela, diaDaSemana, situacaoDa } from './contas-da-lista';
import {
  OnibusDaViagem,
  Viagem,
  faixaDeExcluida,
  pontosComHorario,
  textoDaData,
  textoDoKm,
} from './viagem';

/**
 * As contas do painel da viagem no design 1b (demanda 032b), em funções puras: o cabeçalho, a linha do
 * tempo, os cartões de ônibus e motorista, os fatos e os problemas.
 */

/** "Ter 06/10/2026": o dia da semana com inicial maiúscula (RN-2). */
export function rotuloDoDia(data: string): string {
  const dia = diaDaSemana(data);
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${textoDaData(data)}`;
}

/** "Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida" (RN-2). */
export function linhaDoCabecalho(v: Viagem): string {
  const r = v.resumo;
  return `Linha ${r.linha} · ${v.linhaNome} · ${r.cliente} · turno ${r.turno} · ${r.sentido}`;
}

/** A pílula de status, com a tabela da lista (032a, RN-12); a excluída tem a sua. */
export function situacaoDoPainel(v: Viagem): SituacaoNaTela {
  return SITUACOES[situacaoDa({ ...v.resumo, excluida: !!v.exclusao })];
}

/** "41 min de atraso": só com a chegada real e atraso maior que 0, mesmo dentro da tolerância (RN-2). */
export function pilulaDoAtraso(v: Viagem): string | null {
  return v.chegadaReal && v.resumo.atrasoMin > 0 ? `${v.resumo.atrasoMin} min de atraso` : null;
}

// --- linha do tempo (RN-3) ---

/** Aconteceu (verde), ainda não (anel cinza), problema (vermelho) ou em andamento (azul com halo). */
export type CorDaEtapa = 'feito' | 'pendente' | 'problema' | 'agora';

export interface Etapa {
  hora: string;
  titulo: string;
  descricao: string;
  cor: CorDaEtapa;
}

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/** Minutos depois da saída prevista; o que passa da meia-noite continua depois. */
function depoisDa(referencia: string, hora: string): number {
  let m = minutos(hora) - minutos(referencia);
  if (m < -120) {
    m += 1440;
  }
  return m;
}

/**
 * As etapas da viagem, em ordem de hora (RN-3): saída, embarques, trocas de ônibus e chegada; na não
 * realizada, "Não saiu"; na cancelada e na excluída, a saída prevista e a etapa do motivo. {@code hoje} e
 * {@code agora} ("06:40") decidem, na em andamento, os embarques que já passaram, como no design.
 */
export function etapasDaViagem(v: Viagem, hoje: string, agora: string): Etapa[] {
  const r = v.resumo;
  const pontos = pontosComHorario(v);
  const primeiro = pontos[0]?.nome ?? '—';
  const ultimo = pontos[pontos.length - 1]?.nome ?? '—';
  const prevista = r.saidaPrevista ?? '—';

  if (v.exclusao || r.status === 'cancelada') {
    return [
      { hora: prevista, titulo: 'Saída prevista', descricao: primeiro, cor: 'pendente' },
      v.exclusao
        ? {
            hora: '—',
            titulo: 'Viagem excluída',
            descricao: faixaDeExcluida(v.exclusao),
            cor: 'problema',
          }
        : { hora: '—', titulo: 'Viagem cancelada', descricao: r.motivo ?? '', cor: 'problema' },
    ];
  }
  if (r.status === 'nao_realizada') {
    return [
      {
        hora: prevista,
        titulo: 'Não saiu',
        descricao: r.motivo ?? 'Marcada como não realizada',
        cor: 'problema',
      },
    ];
  }

  const concluida = r.status === 'concluida';
  const emAndamento = r.status === 'em_andamento';
  const referencia = r.saidaPrevista ?? '00:00';
  const passou = (hora: string): boolean => {
    if (concluida) {
      return true;
    }
    if (!emAndamento || hora === '—' || r.data > hoje) {
      return false;
    }
    return r.data < hoje || depoisDa(referencia, hora) <= depoisDa(referencia, agora);
  };
  const meio: (Etapa & { ordem: number })[] = [];

  for (const p of pontos.slice(1, -1)) {
    const hora = p.horario ?? '—';
    meio.push({
      hora,
      titulo: 'Embarque',
      descricao: p.nome,
      cor: passou(hora) ? 'feito' : 'pendente',
      ordem: hora === '—' ? 0 : depoisDa(referencia, hora),
    });
  }
  const trechos = [...v.trechos].sort((a, b) => a.ordem - b.ordem);
  for (let i = 0; i + 1 < trechos.length; i++) {
    const saiu = trechos[i];
    const entrou = trechos[i + 1];
    if (saiu.fim) {
      meio.push({
        hora: saiu.fim,
        titulo: `Ônibus ${saiu.veiculo ?? '—'} deixou a viagem`,
        descricao: saiu.observacao ?? '',
        cor: 'problema',
        ordem: depoisDa(referencia, saiu.fim),
      });
    }
    if (entrou.inicio) {
      meio.push({
        hora: entrou.inicio,
        titulo: `Ônibus ${entrou.veiculo ?? '—'} assume`,
        descricao: entrou.observacao ?? '',
        cor: 'feito',
        ordem: depoisDa(referencia, entrou.inicio),
      });
    }
  }
  meio.sort((a, b) => a.ordem - b.ordem);

  const saida: Etapa = {
    hora: r.saidaReal ?? prevista,
    titulo: 'Saída',
    descricao: `${primeiro} · prevista ${prevista}${r.saidaReal ? `, real ${r.saidaReal}` : ''}`,
    cor: r.saidaReal && (concluida || emAndamento) ? 'feito' : 'pendente',
  };
  const chegadaPrevista = v.chegadaPrevista ?? '—';
  const real = v.chegadaReal;
  const atraso = real && r.atrasoMin > 0 ? ` (+${r.atrasoMin} min)` : '';
  const chegada: Etapa = {
    hora: real ?? chegadaPrevista,
    titulo: 'Chegada',
    descricao: `${ultimo} · prevista ${chegadaPrevista}${real ? `, real ${real}${atraso}` : ''}`,
    cor: real && concluida ? (r.acimaDaTolerancia ? 'problema' : 'feito') : 'pendente',
  };
  if (concluida && !real) {
    chegada.cor = r.acimaDaTolerancia ? 'problema' : 'feito';
  }

  const etapas: Etapa[] = [
    saida,
    ...meio.map((e) => ({ hora: e.hora, titulo: e.titulo, descricao: e.descricao, cor: e.cor })),
    chegada,
  ];
  if (emAndamento) {
    const primeiraPendente = etapas.find((e) => e.cor === 'pendente');
    if (primeiraPendente) {
      primeiraPendente.cor = 'agora';
    }
  }
  return etapas;
}

// --- ônibus e motorista (RN-4) ---

export interface CartaoDaViagem {
  rotulo: string;
  /** O prefixo no rótulo do trecho ("Ônibus 1009"), ligado à ficha. */
  rotuloLigado: { texto: string; link: string[] } | null;
  valor: string;
  /** A ficha do ônibus ou do motorista; nula sem ligação. */
  link: string[] | null;
  /** "ônibus · 46 lugares · 2017"; nulo sem complemento (trecho sem observação). */
  complemento: string | null;
}

const NOME_DO_TIPO: Record<string, string> = { onibus: 'ônibus', micro: 'micro', van: 'van' };

/** "ônibus", "micro" ou "van", em minúscula. */
export function nomeDoTipo(tipo: string | null | undefined): string {
  return tipo ? (NOME_DO_TIPO[tipo] ?? tipo) : '';
}

/** "Ônibus", "Micro" ou "Van". */
export function nomeDoTipoMaiusculo(tipo: string | null | undefined): string {
  const nome = nomeDoTipo(tipo);
  return nome ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)}` : '';
}

function descricaoDoOnibus(o: OnibusDaViagem | undefined): string | null {
  return o ? `${nomeDoTipo(o.tipo)} · ${o.lugares} lugares · ${o.ano}` : null;
}

const A_DEFINIR = 'A definir';
const ESCOLHA_EM_EDITAR = 'escolha em Editar';

/** Os cartões cinza: um por trecho (ou o ônibus da viagem) e o motorista (RN-4). */
export function cartoesDaViagem(v: Viagem): CartaoDaViagem[] {
  const r = v.resumo;
  const cartoes: CartaoDaViagem[] = [];
  if (v.trechos.length > 0) {
    for (const t of [...v.trechos].sort((a, b) => a.ordem - b.ordem)) {
      cartoes.push({
        rotulo: 'Ônibus',
        rotuloLigado: t.veiculo
          ? { texto: t.veiculo, link: t.veiculoId ? ['/cadastros/onibus', t.veiculoId] : [] }
          : null,
        valor: `${t.inicio ?? '—'} → ${t.fim ?? '—'}`,
        link: null,
        complemento: t.observacao || null,
      });
    }
  } else if (r.veiculoId) {
    const o = v.complemento?.onibus.find((x) => x.id === r.veiculoId);
    cartoes.push({
      rotulo: 'Ônibus',
      rotuloLigado: null,
      valor: r.veiculo ?? '—',
      link: ['/cadastros/onibus', r.veiculoId],
      complemento: descricaoDoOnibus(o),
    });
  } else {
    cartoes.push({
      rotulo: 'Ônibus',
      rotuloLigado: null,
      valor: A_DEFINIR,
      link: null,
      complemento: ESCOLHA_EM_EDITAR,
    });
  }
  if (r.motoristaId) {
    const m = v.complemento?.motorista;
    const partes = [m?.cnh ? `CNH ${m.cnh}` : null, m?.situacao ?? null].filter(Boolean);
    cartoes.push({
      rotulo: 'Motorista',
      rotuloLigado: null,
      valor: r.motorista ?? '—',
      link: ['/cadastros/motoristas', r.motoristaId],
      complemento: partes.length ? partes.join(' · ') : null,
    });
  } else {
    cartoes.push({
      rotulo: 'Motorista',
      rotuloLigado: null,
      valor: A_DEFINIR,
      link: null,
      complemento: ESCOLHA_EM_EDITAR,
    });
  }
  return cartoes;
}

// --- fatos (RN-5) ---

export interface Fato {
  rotulo: string;
  valor: string;
}

const KM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function juntarComE(partes: string[]): string {
  return partes.length <= 1
    ? (partes[0] ?? '')
    : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

function textoDoKmRodado(v: Viagem): string {
  const r = v.resumo;
  if (v.exclusao || r.status === 'cancelada' || r.status === 'nao_realizada') {
    return '0 km';
  }
  if (r.status === 'concluida') {
    const comKm = v.trechos.filter((t) => t.kmInicial != null && t.kmFinal != null);
    if (v.trechos.length > 1 && comKm.length === v.trechos.length) {
      const partes = [...comKm]
        .sort((a, b) => a.ordem - b.ordem)
        .map((t) => `${KM.format(t.kmFinal! - t.kmInicial!)} no ${t.veiculo ?? '—'}`);
      const total = comKm.reduce((s, t) => s + (t.kmFinal! - t.kmInicial!), 0);
      return `${KM.format(total)} km (${juntarComE(partes)})`;
    }
    return textoDoKm(v.kmRodado);
  }
  return v.kmPrevisto == null ? '—' : `${KM.format(v.kmPrevisto)} km previstos`;
}

/** Passageiros, km rodado, tipo, contato do cliente e observação (RN-5). */
export function fatosDaViagem(v: Viagem): Fato[] {
  const r = v.resumo;
  const fatos: Fato[] = [
    {
      rotulo: 'Passageiros',
      valor:
        r.passageirosEmbarcados != null
          ? `${r.passageirosEmbarcados} de ${r.passageirosPrevistos ?? '—'} embarcados`
          : r.passageirosPrevistos != null
            ? `${r.passageirosPrevistos} previstos`
            : '—',
    },
    { rotulo: 'Km rodado', valor: textoDoKmRodado(v) },
    {
      rotulo: 'Tipo',
      valor:
        r.tipo === 'extra'
          ? 'Viagem extra'
          : v.complemento?.avulsa
            ? 'Regular avulsa'
            : 'Regular, da escala',
    },
  ];
  const contato = v.complemento?.contatoDoCliente;
  if (contato) {
    fatos.push({ rotulo: 'Contato do cliente', valor: `${contato} · ${r.cliente}` });
  }
  if (v.observacao) {
    fatos.push({ rotulo: 'Observação', valor: v.observacao });
  }
  return fatos;
}

// --- problemas (RN-6) ---

/** O atraso acima da tolerância e a não realizada; as ocorrências vêm à parte (023). */
export function problemasDaViagem(v: Viagem): string[] {
  const r = v.resumo;
  if (r.status === 'nao_realizada') {
    return [r.motivo || 'Não realizada'];
  }
  if (r.acimaDaTolerancia && r.atrasoMin > 0) {
    return [`Atraso de ${r.atrasoMin} min${r.motivo ? ` — ${r.motivo}` : ''}`];
  }
  return [];
}
