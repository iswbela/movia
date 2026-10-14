import {
  ClienteDoFinanceiro,
  ContaDoFinanceiro,
  Tom,
  UltimaCobranca,
  competenciaDaDescricao,
  descricaoCurta,
  diaMes,
  nomeCurto,
  nomeDoMes,
  primeiroNome,
  somarDias,
} from './financeiro';

// ---------------------------------------------------------------------------------------------------------
// Cobrar a nota vencida pelo WhatsApp (demanda 030d; design `Financeiro.dc.html`, modal COBRANÇA e `msgs`)
// ---------------------------------------------------------------------------------------------------------

/** "R$ 24.200,00": com centavos, sem o espaço especial do formato de moeda. */
export function reaisComCentavos(valor: number): string {
  const texto = Math.abs(valor).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${valor < 0 ? '−' : ''}R$ ${texto}`;
}

/** RN-6: "Bom dia" até 11:59, "Boa tarde" até 17:59, "Boa noite" depois [HIPÓTESE]. */
export function saudacao(hora: string): string {
  const h = Number(hora.slice(0, 2));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** O que o modal e as mensagens usam, tirado da conta, do cliente, da sessão e do relógio da tela. */
export interface DadosDaCobranca {
  contaId: string;
  /** "NF 1.282". */
  nota: string;
  /** "Atlas Log". */
  cliente: string;
  /** "R$ 24.200,00". */
  valor: string;
  /** "30/09". */
  venceu: string;
  /** "agosto"; nulo sem o mês da medição. */
  mes: string | null;
  contato: string;
  cargo: string | null;
  /** "(31) 90000-0404". */
  telefone: string;
  /** "Diego". */
  primeiroNome: string;
  /** "Sr. Lessa — Irmãos Lessa". */
  assinatura: string;
  /** "06:41". */
  hora: string;
  /** D + 1: "07/10". */
  amanha: string;
}

/**
 * Os dados da cobrança; nulos se a conta não pode ser cobrada (RN-5).
 * @param usuario e `empresa` são os nomes da sessão (a assinatura, RN-6)
 */
export function dadosDaCobranca(
  conta: ContaDoFinanceiro,
  cliente: ClienteDoFinanceiro | undefined,
  hoje: string,
  hora: string,
  usuario: string,
  empresa: string,
): DadosDaCobranca | null {
  if (!cliente?.contatoNome?.trim() || !cliente.contatoTelefone?.trim()) return null;
  const competencia = conta.competenciaDaMedicao ?? competenciaDaDescricao(conta.descricao);
  return {
    contaId: conta.id,
    nota: descricaoCurta(conta.descricao),
    cliente: nomeCurto(cliente.nome),
    valor: reaisComCentavos(conta.valor),
    venceu: diaMes(conta.vencimento),
    mes: competencia ? nomeDoMes(competencia) : null,
    contato: cliente.contatoNome,
    cargo: cliente.contatoCargo,
    telefone: cliente.contatoTelefone,
    primeiroNome: primeiroNome(cliente.contatoNome),
    assinatura: [usuario, empresa].filter(Boolean).join(' — '),
    hora,
    amanha: diaMes(somarDias(hoje, 1)),
  };
}

/** "Cobrar a NF 1.282 do Diego?". */
export function tituloDaCobranca(d: DadosDaCobranca): string {
  return `Cobrar a ${d.nota} do ${d.primeiroNome}?`;
}

/** "Atlas Log · R$ 24.200,00 · venceu em 30/09. Para Diego Furtado, Gerente Administrativo, pelo WhatsApp (31) 90000-0404." */
export function textoDaCobranca(d: DadosDaCobranca): string {
  const para = d.cargo ? `${d.contato}, ${d.cargo}` : d.contato;
  return `${d.cliente} · ${d.valor} · venceu em ${d.venceu}. Para ${para}, pelo WhatsApp ${d.telefone}.`;
}

/** RN-6: a mensagem de cada tom; sem o mês, o trecho da medição some. */
export function mensagem(tom: Tom, d: DadosDaCobranca): string {
  const ola = saudacao(d.hora);
  if (tom === 'direto') {
    const nota = `${d.nota} (${d.mes ? `medição de ${d.mes}, ` : ''}${d.valor})`;
    return [
      `${d.primeiroNome}, ${ola.toLowerCase()}.`,
      `A ${nota} está vencida desde ${d.venceu}. Preciso da data de pagamento até amanhã, ${d.amanha}.`,
      'Obrigado.',
      d.assinatura,
    ].join('\n');
  }
  const nota = d.mes ? `${d.nota}, da medição de ${d.mes} (${d.valor}),` : `${d.nota} (${d.valor})`;
  return [
    `${ola}, ${d.primeiroNome}! Tudo bem?`,
    `A ${nota} venceu em ${d.venceu} e ainda não consta como paga aqui. Consegue me passar a previsão de pagamento? Se já foi paga, me envie o comprovante, por favor.`,
    'Obrigado!',
    d.assinatura,
  ].join('\n');
}

/** RN-7: `https://wa.me/55<telefone só com números>?text=<mensagem codificada>`. */
export function linkDoWhatsapp(telefone: string, texto: string): string {
  return `https://wa.me/55${telefone.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}

/** "✓ Cobrança enviada ao Diego pelo WhatsApp · registrada na NF 1.282". */
export function avisoDaCobranca(d: DadosDaCobranca): string {
  return `✓ Cobrança enviada ao ${d.primeiroNome} pelo WhatsApp · registrada na ${d.nota}`;
}

/**
 * RN-10, na gaveta: "Cobrança enviada ao Diego hoje às 06:41 · aguardando resposta" (hoje) ou "Última
 * cobrança: 06/10 às 06:41, por Sr. Lessa (tom cordial)" (outro dia); nulo sem cobrança.
 */
export function textoDaUltimaCobranca(ultima: UltimaCobranca | null, hoje: string): string | null {
  if (!ultima) return null;
  if (ultima.dia === hoje) {
    return `Cobrança enviada ao ${primeiroNome(ultima.contato)} hoje às ${ultima.hora} · aguardando resposta`;
  }
  return `Última cobrança: ${diaMes(ultima.dia)} às ${ultima.hora}, por ${ultima.autor} (tom ${ultima.tom})`;
}
