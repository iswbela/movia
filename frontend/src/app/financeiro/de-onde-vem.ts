import type { Caixa } from './caixa';
import { reaisComCentavos, textoDaUltimaCobranca } from './cobranca';
import {
  ContaDoFinanceiro,
  DeOndeVem,
  LinhaDaLista,
  PainelDoFinanceiro,
  cobradaHoje,
  diaDaSemanaCurto,
  diaMes,
  diaMesAno,
  mesEAno,
  nomeDoMes,
  podeCobrar,
  primeiroNome,
  reaisInteiros,
  somar,
  somarDias,
  textoDoStatus,
} from './financeiro';
import { STATUS_DA_MEDICAO, mesComAno, textoDoModelo } from './rentabilidade';

// ---------------------------------------------------------------------------------------------------------
// A gaveta da conta (demanda 030d; design `Financeiro.dc.html`, `dw` de `mov` e `chain`)
// ---------------------------------------------------------------------------------------------------------

/** O cabeçalho da gaveta, que sai do painel sem esperar o "De onde vem". */
export interface CabecaDaConta {
  receita: boolean;
  titulo: string;
  /** "CR-1282 · Medição · Atlas Log — Centro de Distribuição". */
  sub: string;
  /** "R$ 24.200,00". */
  valor: string;
  status: string;
  corDoStatus: LinhaDaLista['corDoStatus'];
  /** "vence qua, 30/09/2026", "recebida em 10/09/2026". */
  quando: string;
  /** RN-2: a faixa azul do caixa projetado; nula se a conta não é deslocada. */
  faixa: string | null;
  /** RN-5: "Cobrar o Diego"; nulo se não pode cobrar agora. */
  cobrar: string | null;
  /** RN-10: o "✓" verde; nulo sem cobrança. */
  cobrada: string | null;
}

/** Um passo da linha do tempo "De onde vem" (RN-3 e RN-4). */
export interface Passo {
  rotulo: string;
  titulo: string;
  texto: string;
  /** "Abrir o contrato", "Ver as viagens": abrem a gaveta do contrato. */
  acao: { texto: string; contratoId: string } | null;
}

/** RN-2: o motivo do deslocamento no caixa projetado, pelos dias que foram pulados. */
function faixaDoCaixa(conta: ContaDoFinanceiro, caixa: Caixa | null): string | null {
  if (!caixa || conta.quitadaEm) return null;
  const dia = caixa.dias.find((d) =>
    d.lancamentos.some((l) => l.numero === conta.numero && l.deslocada),
  );
  if (!dia) return null;
  const receita = conta.tipo === 'receber';
  // Recebimento: do vencimento até a véspera do dia útil; pagamento: do dia seguinte ao útil até o vencimento.
  const [de, ate] = receita
    ? [conta.vencimento, somarDias(dia.data, -1)]
    : [somarDias(dia.data, 1), conta.vencimento];
  const pulados = caixa.dias.filter((d) => d.data >= de && d.data <= ate);
  const feriado = pulados.some((d) => !!d.feriado);
  // O vencimento pode cair antes de D (fora da janela do caixa): conta como fim de semana o que não é feriado.
  const fimDeSemana = pulados.some((d) => !d.feriado && d.fimDeSemana) || pulados.length === 0;
  const motivo =
    feriado && fimDeSemana ? 'fim de semana e feriado' : feriado ? 'feriado' : 'fim de semana';
  return `No caixa projetado ${receita ? 'entra' : 'sai'} em ${diaDaSemanaCurto(dia.data)}, ${diaMes(dia.data)} — ${motivo}.`;
}

export function cabecaDaConta(
  conta: ContaDoFinanceiro,
  painel: PainelDoFinanceiro,
  caixa: Caixa | null,
): CabecaDaConta {
  const hoje = painel.hoje;
  const receita = conta.tipo === 'receber';
  const cliente = conta.clienteId
    ? painel.clientes.find((c) => c.id === conta.clienteId)
    : undefined;
  const status = textoDoStatus(conta, hoje);
  const quando = conta.quitadaEm
    ? `${receita ? 'recebida' : 'paga'} em ${diaMesAno(conta.quitadaEm)}`
    : `vence ${diaDaSemanaCurto(conta.vencimento)}, ${diaMesAno(conta.vencimento)}`;
  const cobravel = podeCobrar(conta, cliente, hoje) && !cobradaHoje(conta, hoje);
  return {
    receita,
    titulo: conta.descricao,
    sub: [conta.numero, conta.categoria, cliente?.nome].filter(Boolean).join(' · '),
    valor: reaisComCentavos(conta.valor),
    status: status.texto,
    corDoStatus: status.cor,
    quando,
    faixa: faixaDoCaixa(conta, caixa),
    cobrar: cobravel ? `Cobrar o ${primeiroNome(cliente!.contatoNome!)}` : null,
    cobrada: receita ? textoDaUltimaCobranca(conta.ultimaCobranca, hoje) : null,
  };
}

function contaComPlural(n: number, um: string, muitos: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : muitos}`;
}

/** "último dia do mês" de "2026-08": "2026-08-31". */
function fimDoMes(competencia: string): string {
  const [a, m] = competencia.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

/**
 * RN-3 e RN-4: os passos da linha do tempo.
 * @param contratosAbriveis os contratos que a gaveta do contrato sabe abrir (os da rentabilidade carregada)
 */
export function passosDaConta(
  conta: ContaDoFinanceiro,
  painel: PainelDoFinanceiro,
  g: DeOndeVem,
  contratosAbriveis: ReadonlySet<string>,
): Passo[] {
  if (conta.tipo === 'pagar') {
    return [
      {
        rotulo: 'Categoria',
        titulo: conta.categoria,
        texto: 'Despesa da empresa, sem contrato direto.',
        acao: null,
      },
    ];
  }
  const hoje = painel.hoje;
  const passos: Passo[] = [];
  const cliente = painel.clientes.find((c) => c.id === conta.clienteId);
  if (cliente) {
    passos.push({
      rotulo: 'Cliente',
      titulo: cliente.nome,
      texto: cliente.contatoNome
        ? `Contato: ${cliente.contatoNome}${cliente.contatoCargo ? `, ${cliente.contatoCargo}` : ''}`
        : 'Contato não cadastrado',
      acao: null,
    });
  }
  const contrato = g.contrato;
  const abrir = contrato && contratosAbriveis.has(contrato.id) ? contrato.id : null;
  if (contrato) {
    const modelo = textoDoModelo(contrato.modelo);
    const vigencia = `vigência ${diaMesAno(contrato.vigenciaInicio)} a ${diaMesAno(contrato.vigenciaFim)}`;
    passos.push({
      rotulo: 'Contrato',
      titulo: modelo ? `${contrato.numero} · ${modelo}` : contrato.numero,
      texto: contrato.objeto ? `${contrato.objeto} · ${vigencia}` : vigencia,
      acao: abrir ? { texto: 'Abrir o contrato', contratoId: abrir } : null,
    });
  }
  if (g.competencia) {
    const rotulo = `Medição de ${nomeDoMes(g.competencia)}/${g.competencia.slice(0, 4)} → operação`;
    const m = g.medicao;
    if (m) {
      const pontualidade =
        m.pontualidade === null
          ? ''
          : ` · ${m.pontualidade.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% no horário`;
      passos.push({
        rotulo,
        titulo: `${m.realizadas.toLocaleString('pt-BR')} de ${contaComPlural(m.previstas, 'viagem', 'viagens')}${pontualidade}`,
        texto: `${m.kmEmLinha.toLocaleString('pt-BR')} km em linha · ${contaComPlural(m.extras, 'extra', 'extras')} · status: ${STATUS_DA_MEDICAO[m.status] ?? m.status}. As viagens estão no contrato.`,
        acao: abrir ? { texto: 'Ver as viagens', contratoId: abrir } : null,
      });
    } else if (!g.viagensDesde || g.viagensDesde > fimDoMes(g.competencia)) {
      passos.push({
        rotulo,
        titulo: 'Viagens deste mês não estão no sistema',
        texto: g.viagensDesde
          ? `Os registros de viagens começam em ${mesEAno(g.viagensDesde)}. A nota existe, mas a medição que a originou foi feita antes do Movia.`
          : 'Ainda não há registros de viagens no Movia. A nota existe, mas a medição que a originou foi feita fora dele.',
        acao: null,
      });
    } else {
      // [HIPÓTESE] Há viagens no mês, mas a medição não foi feita no Movia.
      passos.push({
        rotulo,
        titulo: 'A medição deste mês não está no sistema',
        texto: 'A nota existe, mas a medição que a originou não foi feita no Movia.',
        acao: null,
      });
    }
  }
  if (cliente) {
    const doCliente = painel.contas.filter(
      (c) => c.tipo === 'receber' && c.clienteId === cliente.id,
    );
    const aberto = somar(doCliente.filter((c) => !c.quitadaEm));
    // A regra do mês da posição de hoje (030a, RN-12): recebidas nos últimos 30 dias.
    const desde30 = somarDias(hoje, -30);
    const recebidas = doCliente.filter(
      (c) => c.quitadaEm && c.quitadaEm >= desde30 && c.quitadaEm <= hoje,
    );
    const meses = new Set(recebidas.map((c) => c.quitadaEm!.slice(0, 7)));
    const recebido = recebidas.length
      ? ` · recebido ${reaisInteiros(somar(recebidas))} ${
          meses.size === 1 ? `em ${nomeDoMes([...meses][0])}` : 'nos últimos 30 dias'
        }`
      : '';
    const mes = mesComAno(painel.competenciaAnterior).split('/')[0];
    const a = g.mesAnterior;
    passos.push({
      rotulo: 'Valores do contrato',
      titulo: `Em aberto ${reaisInteiros(aberto)}${recebido}`,
      texto: a
        ? `${mes} medido: ${reaisInteiros(a.valor)}${a.faturada ? '' : ' (ainda sem nota)'}`
        : `${mes}: sem medição no Movia`,
      acao: null,
    });
  }
  return passos;
}
