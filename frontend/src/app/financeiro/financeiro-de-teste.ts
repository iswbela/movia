import { Caixa, DiaDoCaixa, LancamentoDoCaixa } from './caixa';
import { ContaDoFinanceiro, PainelDoFinanceiro } from './financeiro';

// A massa da IML com D = 06/10/2026, como a API devolve, para os testes do Financeiro (030a e 030b).

export const HOJE = '2026-10-06';

export function cr(
  numero: string,
  cliente: string,
  contrato: string | null,
  descricao: string,
  valor: number,
  vencimento: string,
  quitadaEm: string | null = null,
  competenciaDaMedicao: string | null = null,
): ContaDoFinanceiro {
  return {
    id: numero,
    tipo: 'receber',
    numero,
    descricao,
    categoria: 'Medição',
    clienteId: cliente,
    contrato,
    competenciaDaMedicao,
    valor,
    vencimento,
    quitadaEm,
    ultimaCobranca: null,
  };
}

export function cp(
  numero: string,
  descricao: string,
  categoria: string,
  valor: number,
  vencimento: string,
  quitadaEm: string | null = null,
): ContaDoFinanceiro {
  return {
    id: numero,
    tipo: 'pagar',
    numero,
    descricao,
    categoria,
    clienteId: null,
    contrato: null,
    competenciaDaMedicao: null,
    valor,
    vencimento,
    quitadaEm,
    ultimaCobranca: null,
  };
}

/** A massa da IML com D = 06/10/2026 (026, 026c e 027), como a API devolve. */
export const PAINEL: PainelDoFinanceiro = {
  hoje: HOJE,
  hora: '06:40',
  clientes: [
    {
      id: 'at',
      nome: 'Atlas Log — Centro de Distribuição',
      contatoNome: 'Diego Furtado',
      contatoCargo: 'Gerente Administrativo',
      contatoTelefone: '(31) 90000-0404',
    },
    {
      id: 'vp',
      nome: 'Hospital Vida Plena',
      contatoNome: 'Enf. Cláudia Reis',
      contatoCargo: null,
      contatoTelefone: '(31) 90000-0505',
    },
    {
      id: 've',
      nome: 'Laticínios Vertente',
      contatoNome: null,
      contatoCargo: null,
      contatoTelefone: null,
    },
    {
      id: 'fe',
      nome: 'Metalúrgica Ferrovale',
      contatoNome: null,
      contatoCargo: null,
      contatoTelefone: null,
    },
    {
      id: 'pa',
      nome: 'Mineração Pedra Alta',
      contatoNome: 'Renata Duarte',
      contatoCargo: null,
      contatoTelefone: '(31) 90000-0101',
    },
  ],
  contratos: [
    { id: 'c1', numero: 'CT-2023-011', clienteId: 'fe' },
    { id: 'c2', numero: 'CT-2024-007', clienteId: 'pa' },
    { id: 'c3', numero: 'CT-2025-002', clienteId: 've' },
    { id: 'c4', numero: 'CT-2025-009', clienteId: 'at' },
    { id: 'c5', numero: 'CT-2026-001', clienteId: 'vp' },
  ],
  contas: [
    cr(
      'CR-1276',
      'pa',
      'CT-2024-007',
      'NF 1.276 — medição jul/2026',
      236460,
      '2026-09-10',
      '2026-09-10',
    ),
    cp(
      'CP-0895',
      'Distribuidora de diesel (fictícia)',
      'Combustível',
      61950,
      '2026-09-23',
      '2026-09-23',
    ),
    cr('CR-1282', 'at', 'CT-2025-009', 'NF 1.282 — medição ago/2026', 24200, '2026-09-30'),
    cp(
      'CP-0901',
      'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)',
      'Pessoal',
      143900,
      '2026-10-07',
    ),
    cp('CP-0902', 'FGTS — setembro', 'Encargos', 13700, '2026-10-07'),
    cp('CP-0903', 'Distribuidora de diesel (fictícia)', 'Combustível', 59800, '2026-10-08'),
    cp('CP-0904', 'Rastreamento — mensalidade 18 veículos', 'Frota', 1620, '2026-10-10'),
    cp('CP-0905', 'Escritório de contabilidade (fictício)', 'Administrativo', 2800, '2026-10-10'),
    cr('CR-1279', 'pa', 'CT-2024-007', 'NF 1.279 — medição ago/2026', 233730, '2026-10-10'),
    cr('CR-1283', 'vp', 'CT-2026-001', 'NF 1.283 — medição ago/2026', 22680, '2026-10-12'),
    cr('CR-1280', 'fe', 'CT-2023-011', 'NF 1.280 — medição ago/2026', 84048, '2026-10-15'),
    cp('CP-0906', 'Financiamento ônibus 1010 — parcela 14/48', 'Frota', 9870, '2026-10-15'),
    cr('CR-1281', 've', 'CT-2025-002', 'NF 1.281 — medição ago/2026', 45580, '2026-10-20'),
    cp('CP-0907', 'INSS — setembro', 'Encargos', 42600, '2026-10-20'),
    cp('CP-0908', 'Seguro da frota — parcela 7/12', 'Frota', 12300, '2026-10-20'),
    cp(
      'CP-0909',
      'Oficina Diesel Forte (fictícia) — OS-0231 e OS-0236',
      'Manutenção',
      2840,
      '2026-10-25',
    ),
    cp('CP-0910', 'Pneus — 6 unidades (fictício)', 'Manutenção', 13800, '2026-10-30'),
    cr(
      'CR-1284',
      'at',
      'CT-2025-009',
      'NF 1.284 — medição set/2026',
      24580,
      '2026-10-31',
      null,
      '2026-09',
    ),
  ],
  competenciaAnterior: '2026-09',
  medicoesNaoEnviadas: [
    {
      id: 'm1',
      contrato: 'CT-2024-007',
      cliente: 'Mineração Pedra Alta',
      status: 'em_conferencia',
      valor: 233020,
    },
    {
      id: 'm2',
      contrato: 'CT-2026-001',
      cliente: 'Hospital Vida Plena',
      status: 'rascunho',
      valor: 22320,
    },
  ],
};

const FERIADOS: Record<string, string> = {
  '2026-10-12': 'Feriado de N. Sra. Aparecida',
  '2026-11-02': 'Feriado de Finados',
};

function lancamento(numero: string, dia: string): [string, LancamentoDoCaixa] {
  const c = PAINEL.contas.find((x) => x.numero === numero)!;
  const cliente = c.clienteId ? PAINEL.clientes.find((x) => x.id === c.clienteId)!.nome : null;
  return [
    dia,
    {
      tipo: c.tipo,
      numero,
      descricao: c.descricao,
      cliente,
      valor: c.valor,
      vencimento: c.vencimento,
      deslocada: dia !== c.vencimento,
    },
  ];
}

/** O caixa como a API devolve: cada conta em aberto no dia útil dela (RN-4). */
export function caixaDe(
  saldoHoje: number | null,
  lancamentos: [string, LancamentoDoCaixa][],
  simulacao: Caixa['simulacao'] = null,
): Caixa {
  if (saldoHoje === null) return { hoje: HOJE, saldoHoje: null, dias: [], simulacao: null };
  const dias: DiaDoCaixa[] = [];
  let saldo = saldoHoje;
  for (let i = 0; i < 31; i++) {
    const d = new Date(Date.UTC(2026, 9, 6 + i));
    const data = d.toISOString().slice(0, 10);
    const doDia = lancamentos.filter(([dia]) => dia === data).map(([, l]) => l);
    const entradas = doDia.filter((l) => l.tipo === 'receber').reduce((t, l) => t + l.valor, 0);
    const saidas = doDia.filter((l) => l.tipo === 'pagar').reduce((t, l) => t + l.valor, 0);
    saldo += entradas - saidas;
    dias.push({
      data,
      feriado: FERIADOS[data] ?? null,
      fimDeSemana: d.getUTCDay() === 0 || d.getUTCDay() === 6,
      entradas,
      saidas,
      saldo,
      lancamentos: doDia,
    });
  }
  return { hoje: HOJE, saldoHoje, dias, simulacao };
}

/** A massa: R$ 248.400 em D, as contas em aberto e a NF 1.282 vencida para simular em 08/10. */
export const CAIXA: Caixa = caixaDe(
  248400,
  [
    lancamento('CR-1279', '2026-10-13'),
    lancamento('CR-1283', '2026-10-13'),
    lancamento('CR-1280', '2026-10-15'),
    lancamento('CR-1281', '2026-10-20'),
    lancamento('CR-1284', '2026-11-03'),
    lancamento('CP-0901', '2026-10-07'),
    lancamento('CP-0902', '2026-10-07'),
    lancamento('CP-0903', '2026-10-08'),
    lancamento('CP-0904', '2026-10-09'),
    lancamento('CP-0905', '2026-10-09'),
    lancamento('CP-0906', '2026-10-15'),
    lancamento('CP-0907', '2026-10-20'),
    lancamento('CP-0908', '2026-10-20'),
    lancamento('CP-0909', '2026-10-23'),
    lancamento('CP-0910', '2026-10-30'),
  ],
  { conta: { ...lancamento('CR-1282', '2026-09-30')[1] }, dia: '2026-10-08' },
);
