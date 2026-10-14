import {
  BlocoDaEscala,
  Escolhido,
  FileiraDaEscala,
  PedidoDeTroca,
  TipoDoConflito,
} from './escala-api';

/** Uma viagem do quadro com a linha dela. */
export interface ViagemDaTroca {
  bloco: BlocoDaEscala;
  linha: FileiraDaEscala;
}

/** O que a confirmação mostra e o que vai para a API (015b, RN-7). */
export interface TrocaNaTela {
  viagens: ViagemDaTroca[];
  /** O veículo que entra, ou nulo quando o veículo não muda. */
  veiculo: Escolhido | null;
  /** O motorista que entra, ou nulo quando o motorista não muda. */
  motorista: Escolhido | null;
  /** Ao aplicar a sugestão: o tipo do conflito, que vira o motivo no histórico (RN-10). */
  conflito: TipoDoConflito | null;
  /** O que o escolhido não atende no contrato (RN-4), para o aviso em destaque. */
  naoAtende: string | null;
}

/** A frase fixa da confirmação, a do design (036, RN-14): o envio aos motoristas existe desde a 015c. */
export const NOTA_DA_TROCA =
  'Os motoristas serão avisados quando você clicar em "Enviar alterações". A troca entra no histórico de cada viagem.';

/** "a", "a e b", "a, b e c". */
export function emLista(itens: readonly string[]): string {
  if (itens.length <= 1) {
    return itens.join('');
  }
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** "ônibus", "micro", "van". */
export function nomeDoTipo(tipo: string | null | undefined): string {
  return tipo === 'micro' ? 'micro' : tipo === 'van' ? 'van' : 'ônibus';
}

/** "o ônibus 1007", "a van 1018". */
export function veiculoComTipo(v: Escolhido): string {
  return `${v.tipo === 'van' ? 'a' : 'o'} ${nomeDoTipo(v.tipo)} ${v.rotulo}`;
}

/**
 * O título da confirmação: "Trocar o 1009 pelo 1007 nas 3 viagens?", "Trocar Rogério Campos por Adriano
 * Gomes?" ou, trocando os dois, "Fazer a extra 053 com a van 1018 e Anderson Rodrigues?".
 */
export function tituloDaTroca(t: TrocaNaTela): string {
  const n = t.viagens.length;
  const nas = n > 1 ? ` nas ${n} viagens` : '';
  const primeira = t.viagens[0]?.bloco;
  if (t.veiculo && t.motorista) {
    const viagem = `${primeira?.tipo === 'extra' ? 'a extra' : 'a viagem'} ${primeira?.numero ?? ''}`;
    return `Fazer ${viagem} com ${veiculoComTipo(t.veiculo)} e ${t.motorista.rotulo}?`;
  }
  if (t.veiculo) {
    const atual = primeira?.veiculo;
    return atual
      ? `Trocar o ${atual} pelo ${t.veiculo.rotulo}${nas}?`
      : `Pôr o ${t.veiculo.rotulo}${nas}?`;
  }
  const atual = primeira?.motorista;
  const novo = t.motorista?.rotulo ?? '';
  return atual ? `Trocar ${atual} por ${novo}${nas}?` : `Escalar ${novo}${nas}?`;
}

/**
 * As viagens da confirmação: "Linha 302 — viagens 031 (14:10, Bruno Carvalho), 034 (15:05, Vinícius
 * Lima) e 051 (23:53, Bruno Carvalho)." Na troca de veículo, cada viagem leva o motorista; na de
 * motorista, o veículo.
 */
export function viagensDaTroca(t: TrocaNaTela): string {
  const linhas = new Set(t.viagens.map((v) => v.linha.codigo));
  const prefixo = linhas.size === 1 ? `Linha ${[...linhas][0]} — ` : '';
  const itens = t.viagens.map(({ bloco: b }) => {
    const horario = b.chegada ? `${b.saida}–${b.chegada}` : b.saida;
    if (t.veiculo && !t.motorista) {
      return `${b.numero} (${b.saida}, ${b.motorista ?? 'sem motorista'})`;
    }
    if (t.motorista && !t.veiculo) {
      return `${b.numero} (${horario}, ${b.veiculo ?? 'sem veículo'})`;
    }
    return `${b.numero} (${horario})`;
  });
  return `${prefixo}${t.viagens.length > 1 ? 'viagens' : 'viagem'} ${emLista(itens)}.`;
}

/** O aviso do rodapé depois de trocar: "1009 → 1007 nas viagens 031, 034 e 051." [HIPÓTESE no texto]. */
export function avisoDaTroca(t: TrocaNaTela): string {
  const primeira = t.viagens[0]?.bloco;
  const partes: string[] = [];
  if (t.veiculo) {
    partes.push(`${primeira?.veiculo ?? '—'} → ${t.veiculo.rotulo}`);
  }
  if (t.motorista) {
    partes.push(`${primeira?.motorista ?? '—'} → ${t.motorista.rotulo}`);
  }
  const numeros = t.viagens.map((v) => v.bloco.numero);
  return `${partes.join(' e ')} ${numeros.length > 1 ? 'nas viagens' : 'na viagem'} ${emLista(numeros)}.`;
}

/** O pedido à API, com o que a tela mostrava em cada viagem (RN-11). */
export function pedidoDaTroca(t: TrocaNaTela, motivo: string | null): PedidoDeTroca {
  return {
    viagens: t.viagens.map(({ bloco: b }) => ({
      id: b.id,
      veiculoAtual: b.veiculoId,
      motoristaAtual: b.motoristaId,
    })),
    veiculo: t.veiculo?.id ?? null,
    motorista: t.motorista?.id ?? null,
    conflito: t.conflito,
    motivo: t.conflito ? null : motivo?.trim() || null,
  };
}
