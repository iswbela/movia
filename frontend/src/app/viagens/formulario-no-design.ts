import { somarDias } from '../compartilhado/lista/periodo';
import { diaDaSemana, diaEMes } from './contas-da-lista';
import { nomeDoTipoMaiusculo } from './painel-no-design';
import { ContratoDaNova, OpcaoDeEscolha } from './viagem';

/**
 * As contas e os textos dos painéis "Nova viagem", "Editar" e "Corrigir" e dos modais no design 1b (demanda
 * 032b), em funções puras.
 */

/** "o cliente, a linha e a data": vírgulas e "e" antes do último. */
export function juntar(partes: readonly string[]): string {
  if (partes.length <= 1) {
    return partes[0] ?? '';
  }
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** "qua 07/10". */
export function diaCurto(data: string): string {
  return `${diaDaSemana(data)} ${diaEMes(data)}`;
}

/**
 * As pílulas de cliente (RN-10): uma por contrato vigente, com o nome do cliente; o cliente com dois
 * contratos vigentes ganha o número ("Atlas Log · CT-2024-007") [HIPÓTESE da demanda].
 */
export function rotulosDosClientes(contratos: readonly ContratoDaNova[]): Map<string, string> {
  const porCliente = new Map<string, number>();
  for (const c of contratos) {
    porCliente.set(c.cliente, (porCliente.get(c.cliente) ?? 0) + 1);
  }
  return new Map(
    contratos.map((c) => [
      c.id,
      (porCliente.get(c.cliente) ?? 0) > 1 ? `${c.cliente} · ${c.numero}` : c.cliente,
    ]),
  );
}

const KM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** "Contagem (Centro) → CD Atlas · 11 km · 25 min"; sem linha, "Escolha a linha do contrato." (RN-10). */
export function descricaoDaLinha(
  linha: { nome: string; km?: number | null; duracaoMin: number | null } | null,
): string {
  if (!linha) {
    return 'Escolha a linha do contrato.';
  }
  return [
    linha.nome,
    linha.km != null ? `${KM.format(linha.km)} km` : null,
    linha.duracaoMin != null ? `${linha.duracaoMin} min` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "Chega às 18:15 · a linha 402 leva 25 min · qua 07/10" (RN-10). */
export function textoDaChegada(
  chegada: string,
  linha: { codigo: string; duracaoMin: number | null },
  data: string,
): string {
  return `Chega às ${chegada} · a linha ${linha.codigo} leva ${linha.duracaoMin} min${data ? ` · ${diaCurto(data)}` : ''}`;
}

// --- cartões de sugestão (RN-11) ---

/** "Van 1018"; sem o tipo, só o prefixo. */
export function rotuloDoCartaoDeOnibus(o: OpcaoDeEscolha): string {
  const tipo = nomeDoTipoMaiusculo(o.tipo);
  return tipo ? `${tipo} ${o.rotulo}` : o.rotulo;
}

/** "16 lug. · 2024 · livre, docs em dia". */
export function descricaoDoCartaoDeOnibus(o: OpcaoDeEscolha): string {
  return [
    o.lugares != null ? `${o.lugares} lug.` : null,
    o.ano != null ? String(o.ano) : null,
    'livre, docs em dia',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "CNH D · livre neste horário" [HIPÓTESE da demanda: sem a contagem de viagens do dia]. */
export function descricaoDoCartaoDeMotorista(o: OpcaoDeEscolha): string {
  return o.cnh ? `CNH ${o.cnh} · livre neste horário` : 'livre neste horário';
}

/** "1009 — na oficina", uma linha cinza por indisponível. */
export function linhaDoIndisponivel(o: OpcaoDeEscolha): string {
  return `${o.rotulo} — ${o.motivo ?? 'indisponível'}`;
}

// --- dicas do rodapé (RN-12) ---

export interface CamposDaNova {
  contratoId: string;
  linhaId: string;
  data: string;
  saida: string;
}

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** "Falta o cliente, a linha, a data e o horário.", só com os que faltam (RN-12). */
export function dicaDoQueFalta(c: CamposDaNova): string | null {
  const faltam = [
    c.contratoId ? null : 'o cliente',
    c.linhaId ? null : 'a linha',
    c.data ? null : 'a data',
    HORA.test(c.saida.trim()) ? null : 'o horário',
  ].filter((x): x is string => x !== null);
  return faltam.length ? `Falta ${juntar(faltam)}.` : null;
}

/** "A data já passou." e "Para hoje, a saída precisa ser depois das 06:40." (RN-12 e RN-13). */
export function dicaDaData(
  data: string,
  saida: string,
  hoje: string,
  agora: string,
): string | null {
  if (data < hoje) {
    return 'A data já passou.';
  }
  if (data === hoje && saida.trim().padStart(5, '0') <= agora) {
    return `Para hoje, a saída precisa ser depois das ${agora}.`;
  }
  return null;
}

// --- correção (RN-14) ---

function minutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Chegada real menos a prevista, em minutos, nunca menor que 0, como no servidor (018d, RN-9): a chegada
 * antes da saída é do dia seguinte.
 */
export function atrasoCalculado(
  saidaPrevista: string | null,
  chegadaPrevista: string,
  saidaReal: string | null,
  chegadaReal: string,
): number {
  let prevista = minutos(chegadaPrevista);
  if (saidaPrevista && prevista < minutos(saidaPrevista)) {
    prevista += 1440;
  }
  let real = minutos(chegadaReal);
  const referencia = saidaReal || saidaPrevista;
  if (referencia && real < minutos(referencia)) {
    real += 1440;
  }
  return Math.max(0, real - prevista);
}

/** "Atraso calculado: 14 min (acima da tolerância de 10 min)", "…(dentro da tolerância)" ou "Chegou no horário". */
export function textoDoAtrasoCalculado(atraso: number, tolerancia: number): string {
  if (atraso > tolerancia) {
    return `Atraso calculado: ${atraso} min (acima da tolerância de ${tolerancia} min)`;
  }
  return atraso > 0
    ? `Atraso calculado: ${atraso} min (dentro da tolerância)`
    : 'Chegou no horário';
}

// --- depois de criar (RN-12) ---

export interface DestinoDaNova {
  aba: 'hoje' | 'marcadas';
  periodo: string | null;
  de: string | null;
  ate: string | null;
}

/**
 * A aba e o período que contêm a data: hoje; amanhã; até 7 dias; até 30 dias; ou o dia, como
 * personalizado (RN-12).
 */
export function destinoDaNova(data: string, hoje: string): DestinoDaNova {
  if (data <= hoje) {
    return { aba: 'hoje', periodo: null, de: null, ate: null };
  }
  if (data === somarDias(hoje, 1)) {
    return { aba: 'marcadas', periodo: 'amanha', de: null, ate: null };
  }
  if (data <= somarDias(hoje, 7)) {
    return { aba: 'marcadas', periodo: 'proximos-7', de: null, ate: null };
  }
  if (data <= somarDias(hoje, 30)) {
    return { aba: 'marcadas', periodo: 'proximos-30', de: null, ate: null };
  }
  return { aba: 'marcadas', periodo: 'personalizado', de: data, ate: data };
}

// --- modais (RN-16 a RN-18) ---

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

/** "2026-10-05" vira "outubro". */
export function nomeDoMes(data: string): string {
  return MESES[Number(data.slice(5, 7)) - 1];
}

/** "Viagem 053 cancelada · cliente cancelou · continua na lista" (RN-16). */
export function avisoDoCancelamento(numero: string, motivo: string): string {
  return `Viagem ${numero} cancelada · ${motivo.toLowerCase()} · continua na lista`;
}
