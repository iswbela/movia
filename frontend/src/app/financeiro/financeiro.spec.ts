import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  ContaDoFinanceiro,
  EstadoDaTela,
  PainelDoFinanceiro,
  Periodo,
  SEM_FILTROS,
  atende,
  avisoDoPeriodoVazio,
  filtrosAtivos,
  intervalo,
  itensDeAtencao,
  lerEstado,
  movimentacoes,
  noPeriodo,
  nomeCurto,
  posicao,
  reaisInteiros,
  rotuloDoIntervalo,
  textoDeHoje,
  visao,
} from './financeiro';
import { TelaDoFinanceiro } from './tela-do-financeiro';

const HOJE = '2026-10-06';

function cr(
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
  };
}

function cp(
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
  };
}

/** A massa da IML com D = 06/10/2026 (026, 026c e 027), como a API devolve. */
const PAINEL: PainelDoFinanceiro = {
  hoje: HOJE,
  hora: '06:40',
  clientes: [
    {
      id: 'at',
      nome: 'Atlas Log — Centro de Distribuição',
      contatoNome: 'Diego Furtado',
      contatoCargo: 'Gerente Administrativo',
    },
    { id: 'vp', nome: 'Hospital Vida Plena', contatoNome: 'Enf. Cláudia Reis', contatoCargo: null },
    { id: 've', nome: 'Laticínios Vertente', contatoNome: null, contatoCargo: null },
    { id: 'fe', nome: 'Metalúrgica Ferrovale', contatoNome: null, contatoCargo: null },
    { id: 'pa', nome: 'Mineração Pedra Alta', contatoNome: 'Renata Duarte', contatoCargo: null },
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

const VAZIO: PainelDoFinanceiro = {
  hoje: HOJE,
  hora: '06:40',
  clientes: [],
  contratos: [],
  contas: [],
  competenciaAnterior: '2026-09',
  medicoesNaoEnviadas: [],
};

function estado(parametros: Record<string, string> = {}): EstadoDaTela {
  return lerEstado(convertToParamMap(parametros));
}

/** As contas do período nos filtros, como a tela as conta. */
function doPeriodo(e: EstadoDaTela, painel = PAINEL) {
  const faixa = intervalo(e.periodo, painel.hoje, e.de, e.ate);
  return noPeriodo(painel.contas, faixa).filter((c) => atende(c, e.filtros, painel.hoje));
}

function visaoDe(parametros: Record<string, string> = {}) {
  const e = estado(parametros);
  return visao(PAINEL, doPeriodo(e), e.filtros);
}

const barras = (lista: { rotulo: string; valor: string; percentual: string }[]) =>
  lista.map((b) => `${b.rotulo} ${b.valor} ${b.percentual}`.trim());

describe('Financeiro: período, datas e números (030a, RN-3 a RN-7)', () => {
  it('RN-7: os atalhos dão os intervalos do calendário de D; personalizado troca as datas invertidas', () => {
    const r = (p: Periodo, de?: string, ate?: string) =>
      rotuloDoIntervalo(intervalo(p, HOJE, de ?? null, ate ?? null));
    expect(r('hoje')).toBe('06/10/2026');
    expect(r('semana')).toBe('05/10/2026 a 11/10/2026');
    expect(r('mes')).toBe('01/10/2026 a 31/10/2026');
    expect(r('mes-anterior')).toBe('01/09/2026 a 30/09/2026');
    expect(r('trimestre')).toBe('01/10/2026 a 31/12/2026');
    expect(r('ano')).toBe('01/01/2026 a 31/12/2026');
    expect(r('personalizado')).toBe('01/09/2026 a 31/10/2026');
    expect(r('personalizado', '2026-07-31', '2026-07-01')).toBe('01/07/2026 a 31/07/2026');
    expect(rotuloDoIntervalo(intervalo('mes-anterior', '2026-01-15'))).toBe(
      '01/12/2025 a 31/12/2025',
    );
  });

  it('RN-4 e valores sem centavos: nome até o " — " e "−R$" no negativo', () => {
    expect(nomeCurto('Atlas Log — Centro de Distribuição')).toBe('Atlas Log');
    expect(nomeCurto('Mineração Pedra Alta')).toBe('Mineração Pedra Alta');
    expect(reaisInteiros(410617.6)).toBe('R$ 410.618');
    expect(reaisInteiros(-23790)).toBe('−R$ 23.790');
    expect(reaisInteiros(0)).toBe('R$ 0');
  });

  it('RN-2: o estado vem do endereço, com Este mês, Todas e data crescente sem parâmetro', () => {
    const e = estado({
      periodo: 'ano',
      aba: 'receber',
      status: 'vencida',
      tipo: 'receita',
      cliente: 'at',
      busca: 'nf',
      ordem: '-valor',
    });
    expect(e.periodo).toBe('ano');
    expect(e.aba).toBe('receber');
    expect(e.filtros).toEqual({
      cliente: 'at',
      contrato: '',
      categoria: '',
      tipo: 'receber',
      status: 'vencida',
    });
    expect(e.busca).toBe('nf');
    expect(e.ordem).toEqual({ campo: 'valor', direcao: -1 });
    const padrao = estado();
    expect(padrao.periodo).toBe('mes');
    expect(padrao.aba).toBe('todas');
    expect(padrao.ordem).toEqual({ campo: 'data', direcao: 1 });
    expect(estado({ periodo: 'qualquer' }).periodo).toBe('mes');
  });

  it('CA-1 (RN-6): "Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026"; sem conta, só o "Hoje"', () => {
    expect(textoDeHoje(PAINEL)).toBe('Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026');
    expect(textoDeHoje(VAZIO)).toBe('Hoje: ter 06/10/2026, 06:40');
  });
});

describe('Financeiro: Visão do período (030a, RN-9 e RN-10)', () => {
  it('CA-2: Este mês, com as receitas por cliente e as despesas por categoria', () => {
    const v = visaoDe();
    expect([v.receitas, v.receitasDetalhe]).toEqual(['R$ 410.618', 'R$ 410.618 em aberto']);
    expect([v.despesas, v.despesasDetalhe]).toEqual(['R$ 303.230', 'R$ 303.230 em aberto']);
    expect([v.rotuloDoResultado, v.resultado, v.resultadoDetalhe]).toEqual([
      'Resultado previsto',
      '+R$ 107.388',
      'inclui contas ainda não pagas ou recebidas',
    ]);
    expect(barras(v.porCliente)).toEqual([
      'Mineração Pedra Alta R$ 233.730 57%',
      'Metalúrgica Ferrovale R$ 84.048 20%',
      'Laticínios Vertente R$ 45.580 11%',
      'Atlas Log R$ 24.580 6%',
      'Hospital Vida Plena R$ 22.680 6%',
    ]);
    expect(v.quantasCategorias).toBe(6);
    expect(barras(v.porCategoria)).toEqual([
      'Pessoal R$ 143.900 47%',
      'Combustível R$ 59.800 20%',
      'Encargos R$ 56.300 19%',
      'Frota R$ 23.790 8%',
      'Manutenção R$ 16.640 5%',
      'Administrativo R$ 2.800 1%',
    ]);
  });

  it('CA-3: Mês anterior e Este ano', () => {
    const anterior = visaoDe({ periodo: 'mes-anterior' });
    expect([anterior.receitas, anterior.receitasDetalhe]).toEqual([
      'R$ 260.660',
      'R$ 236.460 recebido · R$ 24.200 vencido',
    ]);
    expect([anterior.despesas, anterior.despesasDetalhe]).toEqual(['R$ 61.950', 'R$ 61.950 pago']);
    expect([anterior.rotuloDoResultado, anterior.resultado]).toEqual([
      'Resultado previsto',
      '+R$ 198.710',
    ]);
    const lista = doPeriodo(estado({ periodo: 'mes-anterior' }));
    expect(lista).toHaveLength(3);
    expect(lista.filter((c) => c.tipo === 'receber')).toHaveLength(2);

    const ano = visaoDe({ periodo: 'ano' });
    expect([ano.receitas, ano.receitasDetalhe]).toEqual([
      'R$ 671.278',
      'R$ 236.460 recebido · R$ 410.618 em aberto · R$ 24.200 vencido',
    ]);
    expect([ano.despesas, ano.resultado]).toEqual(['R$ 365.180', '+R$ 306.098']);
  });

  it('CA-3: Hoje sem conta mostra o próximo vencimento; Esta semana; julho antes dos dados', () => {
    expect(doPeriodo(estado({ periodo: 'hoje' }))).toHaveLength(0);
    expect(avisoDoPeriodoVazio(PAINEL, 'hoje', intervalo('hoje', HOJE))).toEqual({
      titulo: 'Nada vence hoje, 06/10',
      texto: 'Próximo vencimento: qua, 07/10 — Folha de pagamento e FGTS (R$ 157.600).',
      acao: 'Ver esta semana',
      periodo: 'semana',
    });
    const semana = visaoDe({ periodo: 'semana' });
    expect([semana.receitas, semana.despesas, semana.resultado]).toEqual([
      'R$ 233.730',
      'R$ 221.820',
      '+R$ 11.910',
    ]);
    expect(avisoDoPeriodoVazio(PAINEL, 'personalizado', ['2026-07-01', '2026-07-31'])).toEqual({
      titulo: 'Sem dados neste período',
      texto:
        'Os registros do Movia começam em setembro/2026. Não há receitas nem despesas antes disso — nada foi estimado para preencher.',
      acao: 'Ver este mês',
      periodo: 'mes',
    });
    expect(avisoDoPeriodoVazio(PAINEL, 'personalizado', ['2026-12-01', '2026-12-31'])).toEqual({
      titulo: 'Nenhuma conta lançada para 01/12/2026 a 31/12/2026',
      texto:
        'Ainda não há receitas nem despesas com vencimento neste intervalo. Elas aparecem aqui quando forem lançadas (as medições de outubro fecham em 01/11).',
      acao: 'Ver este mês',
      periodo: 'mes',
    });
  });

  it('CA-4: Atlas Log liga o filtro de cliente (despesas de fora); Frota dá resultado negativo', () => {
    const atlas = estado({ cliente: 'at' });
    const v = visao(PAINEL, doPeriodo(atlas), atlas.filtros);
    expect([v.receitas, v.despesas, v.despesasDetalhe]).toEqual([
      'R$ 24.580',
      'R$ 0',
      'nada no período',
    ]);
    expect(v.porCliente.find((b) => b.rotulo === 'Atlas Log')!.selecionada).toBe(true);
    expect(doPeriodo(atlas).map((c) => c.numero)).toEqual(['CR-1284']);
    expect(filtrosAtivos(PAINEL, atlas.filtros).map((c) => c.texto)).toEqual([
      'Cliente: Atlas Log',
    ]);

    const frota = estado({ categoria: 'Frota' });
    const f = visao(PAINEL, doPeriodo(frota), frota.filtros);
    expect([f.despesas, f.resultado, f.resultadoNegativo]).toEqual([
      'R$ 23.790',
      '−R$ 23.790',
      true,
    ]);
    expect(doPeriodo(frota).map((c) => c.numero)).toEqual(['CP-0904', 'CP-0906', 'CP-0908']);

    const receitasVencidas = estado({ periodo: 'ano', tipo: 'receita', status: 'vencida' });
    expect(doPeriodo(receitasVencidas).map((c) => c.numero)).toEqual(['CR-1282']);
    expect(filtrosAtivos(PAINEL, receitasVencidas.filtros).map((c) => c.texto)).toEqual([
      'Tipo: Receitas',
      'Status: Vencida',
    ]);
    expect(
      filtrosAtivos(PAINEL, { ...SEM_FILTROS, contrato: 'CT-2024-007' }).map((c) => c.texto),
    ).toEqual(['Contrato: CT-2024-007 · Mineração Pedra Alta']);
  });
});

describe('Financeiro: atenção e posição de hoje (030a, RN-11 e RN-12)', () => {
  it('CA-5: os três itens, nesta ordem, com os textos e os destinos', () => {
    const itens = itensDeAtencao(PAINEL);
    expect(itens.map((i) => [i.titulo, i.contexto, i.valor, i.prazo, i.acao])).toEqual([
      [
        'NF 1.282 da Atlas Log está vencida',
        'Medição de agosto · venceu em 30/09 · contato: Diego Furtado, Gerente Administrativo',
        'R$ 24.200',
        'vencida há 6 dias',
        'Ver as contas',
      ],
      [
        '3 pagamentos até quinta, 08/10',
        'Folha de pagamento (R$ 143.900) e FGTS (R$ 13.700) amanhã · Distribuidora de diesel (fictícia) (R$ 59.800) na quinta',
        'R$ 217.400',
        'amanhã',
        'Ver as contas',
      ],
      [
        '2 medições de setembro ainda não foram enviadas',
        'Mineração Pedra Alta (em conferência, R$ 233.020) e Hospital Vida Plena (rascunho, R$ 22.320) · sem envio, não há nota',
        'R$ 255.340',
        'competência set',
        'Abrir medições',
      ],
    ]);
    expect(itens.map((i) => i.cor)).toEqual(['vermelho', 'laranja', 'cinza']);
    expect(itens[0].destino).toEqual({
      tipo: 'lista',
      aba: 'receber',
      periodo: 'ano',
      status: 'vencida',
    });
    expect(itens[1].destino).toEqual({
      tipo: 'lista',
      aba: 'pagar',
      periodo: 'semana',
      status: '',
    });
    expect(itens[2].destino).toEqual({ tipo: 'medicoes', competencia: '2026-09' });
  });

  it('RN-11: sem contato e sem mês, os trechos somem; um pagamento e uma medição no singular', () => {
    const painel: PainelDoFinanceiro = {
      ...PAINEL,
      clientes: [{ id: 'x', nome: 'Cliente X', contatoNome: null, contatoCargo: null }],
      contas: [
        cr('CR-1', 'x', null, 'NF 9', 100, '2026-10-05'),
        cp('CP-1', 'Diesel — outubro', 'Combustível', 50, '2026-10-06'),
      ],
      medicoesNaoEnviadas: [PAINEL.medicoesNaoEnviadas[1]],
    };
    expect(itensDeAtencao(painel).map((i) => [i.titulo, i.contexto, i.prazo])).toEqual([
      ['NF 9 da Cliente X está vencida', 'venceu em 05/10', 'vencida há 1 dia'],
      ['1 pagamento até quinta, 08/10', 'Diesel (R$ 50) hoje', 'hoje'],
      [
        '1 medição de setembro ainda não foi enviada',
        'Hospital Vida Plena (rascunho, R$ 22.320) · sem envio, não há nota',
        'competência set',
      ],
    ]);
  });

  it('CA-6: a posição de hoje das contas a receber e a pagar', () => {
    const q = posicao(PAINEL).map((p) => ({
      titulo: p.titulo,
      pendente: p.pendente,
      numeros: p.numeros.map((n) => `${n.rotulo} ${n.valor} ${n.apoio}`),
    }));
    expect(q).toEqual([
      {
        titulo: 'A receber',
        pendente: 'R$ 434.818',
        numeros: [
          'Vencidas R$ 24.200 1 conta',
          'Vencem em 7 dias R$ 256.410 2 contas até 13/10',
          'Recebidas R$ 236.460 1 conta em setembro',
        ],
      },
      {
        titulo: 'A pagar',
        pendente: 'R$ 303.230',
        numeros: [
          'Vencidas nenhuma em dia',
          'Vencem em 7 dias R$ 221.820 5 contas até 13/10',
          'Pagas R$ 61.950 1 conta em setembro',
        ],
      },
    ]);
  });

  it('CA-12: empresa sem conta nem medição: nada na atenção e R$ 0 nos dois quadros', () => {
    expect(itensDeAtencao(VAZIO)).toEqual([]);
    expect(posicao(VAZIO).map((p) => p.pendente)).toEqual(['R$ 0', 'R$ 0']);
    expect(avisoDoPeriodoVazio(VAZIO, 'mes', intervalo('mes', HOJE)).titulo).toBe(
      'Nenhuma conta lançada para 01/10/2026 a 31/10/2026',
    );
  });
});

describe('Financeiro: movimentações (030a, RN-13)', () => {
  const lista = (parametros: Record<string, string> = {}) => {
    const e = estado(parametros);
    return movimentacoes(PAINEL, doPeriodo(e), e);
  };

  it('CA-7: Este mês com 15, a primeira é a folha de 07/10 e a NF 1.279 vence em 4 dias', () => {
    const l = lista();
    expect(l).toHaveLength(15);
    expect(l[0]).toMatchObject({
      data: '07/10',
      diaDaSemana: 'qua',
      descricao: 'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)',
      numero: 'CP-0901',
      receita: false,
      categoria: 'Pessoal',
      contexto: 'sem contrato',
      status: 'Vence amanhã',
      corDoStatus: 'laranja',
      valor: '−R$ 143.900',
    });
    expect(l.find((x) => x.numero === 'CR-1279')).toMatchObject({
      data: '10/10',
      contexto: 'CT-2024-007 · Mineração Pedra Alta',
      status: 'Vence em 4 dias',
      valor: '+R$ 233.730',
      receita: true,
    });
    // Na massa, "diesel" também está na Oficina Diesel Forte (CP-0909, 25/10); o CA-7 conta só a
    // distribuidora (diferença registrada nas Notas do dev).
    expect(lista({ busca: 'DIESEL' }).map((x) => x.numero)).toEqual(['CP-0903', 'CP-0909']);
    expect(lista({ busca: 'distribuidora' }).map((x) => x.numero)).toEqual(['CP-0903']);
    expect(lista({ busca: 'xyz' })).toHaveLength(0);
    expect(lista({ ordem: 'valor' })[0].descricao).toBe('Rastreamento — mensalidade 18 veículos');
    expect(lista({ ordem: '-valor' })[0].numero).toBe('CR-1279');
    expect(lista({ aba: 'pagar' })).toHaveLength(10);
    expect(lista({ aba: 'receber' })).toHaveLength(5);
  });

  it('RN-13: status Recebida, Paga, Vencida, Vence hoje e "A receber" depois de 7 dias', () => {
    const ano = lista({ periodo: 'ano' });
    const status = (n: string) => ano.find((x) => x.numero === n)!.status;
    expect(status('CR-1276')).toBe('Recebida');
    expect(status('CP-0895')).toBe('Paga');
    expect(status('CR-1282')).toBe('Vencida');
    expect(status('CR-1280')).toBe('A receber');
    expect(status('CP-0910')).toBe('A pagar');
  });
});

// ---------------------------------------------------------------------------------------------------------
// A tela
// ---------------------------------------------------------------------------------------------------------

@Component({ template: '<h1>Medições</h1>' })
class MedicoesFalsa {}

@Component({ template: '<h1>Rentabilidade</h1>' })
class RentabilidadeFalsa {}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Os textos do elemento separados por espaço (o Angular tira os espaços entre as tags). */
function folhas(el: Element | null): string {
  if (!el) return '';
  const partes: string[] = [];
  const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (andar.nextNode()) {
    const t = (andar.currentNode.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (t) partes.push(t);
  }
  return partes.join(' ');
}

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' },
    empresas: [],
    contato: null,
  };
}

describe('Financeiro: a tela (030a)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'financeiro', component: TelaDoFinanceiro },
          { path: 'financeiro/medicoes', component: MedicoesFalsa },
          { path: 'financeiro/rentabilidade', component: RentabilidadeFalsa },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function carregado(url = '/financeiro', painel = PAINEL, perfil = 'diretor') {
    await abrir(url, perfil);
    http.expectOne('/api/financeiro').flush(painel);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const botao = (rotulo: string, raiz: Element = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const botaoQueComeca = (inicio: string, raiz: Element = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      texto(b).startsWith(inicio),
    )!;
  const numeros = () =>
    Array.from(tela.querySelectorAll('.linha[data-numero]')).map((l) =>
      l.getAttribute('data-numero'),
    );
  const chips = () => Array.from(tela.querySelectorAll('.chip')).map(texto);

  afterEach(() => http.verify());

  it('CA-1: cabeçalho, "Hoje" e Este mês marcado com o intervalo', async () => {
    await carregado();
    expect(texto(tela.querySelector('.rotulo-da-tela'))).toBe('Financeiro');
    expect(texto(tela.querySelector('h1'))).toBe('Como está o dinheiro');
    expect(texto(tela.querySelector('.hoje'))).toBe(
      'Hoje: ter 06/10/2026, 06:40 · dados desde setembro/2026',
    );
    const ativa = tela.querySelector('.periodo .pilula.ativa');
    expect(texto(ativa)).toBe('Este mês');
    expect(Array.from(tela.querySelectorAll('.periodo .pilula')).map(texto)).toEqual([
      'Hoje',
      'Esta semana',
      'Este mês',
      'Mês anterior',
      'Este trimestre',
      'Este ano',
      'Personalizado',
    ]);
    expect(texto(tela.querySelector('.intervalo'))).toBe('01/10/2026 a 31/10/2026');
    expect(tela.textContent).not.toContain('dados de exemplo');
    expect(tela.textContent).not.toContain('Relógio da demo');
  });

  it('CA-2: Visão do período, números e gráficos de Este mês', async () => {
    await carregado();
    const visao = tela.querySelector('.visao')!;
    expect(folhas(visao.querySelector('.cabeca'))).toBe(
      'Visão do período Este mês · 01/10/2026 a 31/10/2026 · pela data de vencimento ou de pagamento',
    );
    expect(Array.from(visao.querySelectorAll('.tres-numeros .numero')).map(folhas)).toEqual([
      'Receitas R$ 410.618 R$ 410.618 em aberto',
      'Despesas R$ 303.230 R$ 303.230 em aberto',
      'Resultado previsto +R$ 107.388 inclui contas ainda não pagas ou recebidas',
    ]);
    expect(folhas(visao.querySelectorAll('.grafico .cabeca')[1])).toBe(
      'Despesas por categoria as 6 categorias das contas a pagar',
    );
    expect(folhas(visao.querySelector('.barra'))).toBe('Mineração Pedra Alta R$ 233.730 57%');
  });

  it('CA-3: Hoje mostra o aviso e "Ver esta semana" leva a Esta semana; julho e "Ver este mês"', async () => {
    await carregado('/financeiro?periodo=hoje');
    expect(tela.querySelector('.visao')).toBeNull();
    expect(folhas(tela.querySelector('.aviso-vazio'))).toBe(
      'Nada vence hoje, 06/10 Próximo vencimento: qua, 07/10 — Folha de pagamento e FGTS (R$ 157.600). Ver esta semana',
    );
    botao('Ver esta semana').click();
    await atualizar();
    expect(url()).toContain('periodo=semana');
    expect(Array.from(tela.querySelectorAll('.tres-numeros .valor')).map(texto)).toEqual([
      'R$ 233.730',
      'R$ 221.820',
      '+R$ 11.910',
    ]);

    botao('Personalizado').click();
    await atualizar();
    expect(url()).toContain('de=2026-09-01');
    expect(url()).toContain('ate=2026-10-31');
    const de = tela.querySelector<HTMLInputElement>('input[aria-label="De"]')!;
    const ate = tela.querySelector<HTMLInputElement>('input[aria-label="Até"]')!;
    ate.value = '2026-07-31';
    ate.dispatchEvent(new Event('change'));
    await atualizar();
    // "de" (01/09) depois de "até" (31/07): a tela troca as duas.
    expect(url()).toContain('de=2026-07-31');
    expect(url()).toContain('ate=2026-09-01');
    de.value = '2026-07-01';
    de.dispatchEvent(new Event('change'));
    await atualizar();
    const ate2 = tela.querySelector<HTMLInputElement>('input[aria-label="Até"]')!;
    ate2.value = '2026-07-31';
    ate2.dispatchEvent(new Event('change'));
    await atualizar();
    expect(texto(tela.querySelector('.intervalo'))).toBe('01/07/2026 a 31/07/2026');
    expect(texto(tela.querySelector('.aviso-titulo'))).toBe('Sem dados neste período');
    expect(texto(tela.querySelector('.lista-vazia-texto'))).toBe(
      'Nenhuma movimentação em 01/07/2026 a 31/07/2026',
    );
    botao('Ver este mês').click();
    await atualizar();
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este mês');
    expect(url()).not.toContain('de=');
  });

  it('CA-3: Este ano avisa que antes de setembro/2026 não há dados; Mês anterior conta 3, 2 e 1', async () => {
    await carregado('/financeiro?periodo=ano');
    expect(texto(tela.querySelector('.cobertura'))).toBe(
      'Antes de setembro/2026 não há dados no sistema; o período mostra só o que existe.',
    );
    botao('Mês anterior').click();
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.abas .pilula')).map(texto)).toEqual([
      'Todas · 3',
      'A receber · 2',
      'A pagar · 1',
    ]);
    expect(tela.querySelector('.cobertura')).toBeNull();
  });

  it('CA-4: clicar em Atlas Log liga e desliga o filtro; Frota em laranja; Filtros com Tipo e Status; recarregar mantém', async () => {
    await carregado();
    botaoQueComeca('Atlas Log').click();
    await atualizar();
    expect(chips()).toEqual(['Cliente: Atlas Log×']);
    expect(texto(botaoQueComeca('Filtros'))).toBe('Filtros 1');
    expect(botaoQueComeca('Filtros').classList).toContain('ligado');
    expect(
      Array.from(tela.querySelectorAll('.tres-numeros .numero')).map(folhas).slice(0, 2),
    ).toEqual(['Receitas R$ 24.580 R$ 24.580 em aberto', 'Despesas R$ 0 nada no período']);
    expect(numeros()).toEqual(['CR-1284']);
    expect(botaoQueComeca('Atlas Log').classList).toContain('selecionada');
    botaoQueComeca('Atlas Log').click();
    await atualizar();
    expect(chips()).toEqual([]);

    botaoQueComeca('Frota').click();
    await atualizar();
    const resultado = tela.querySelector('.resultado')!;
    expect(texto(resultado)).toBe('−R$ 23.790');
    expect(resultado.classList).toContain('negativo');
    expect(numeros()).toEqual(['CP-0904', 'CP-0906', 'CP-0908']);
    botaoQueComeca('Categoria: Frota').click();
    await atualizar();

    botao('Este ano').click();
    await atualizar();
    botaoQueComeca('Filtros').click();
    await atualizar();
    const selects = Array.from(tela.querySelectorAll<HTMLSelectElement>('.faixa-filtros select'));
    expect(selects.map((s) => s.parentElement!.firstChild!.textContent!.trim())).toEqual([
      'Cliente',
      'Contrato',
      'Categoria',
      'Tipo',
      'Status',
    ]);
    expect(Array.from(selects[2].options).map((o) => o.text)).toEqual([
      'Todas',
      'Medição (receita)',
      'Administrativo',
      'Combustível',
      'Encargos',
      'Frota',
      'Manutenção',
      'Pessoal',
    ]);
    selects[3].value = 'receber';
    selects[3].dispatchEvent(new Event('change'));
    await atualizar();
    const status = tela.querySelectorAll<HTMLSelectElement>('.faixa-filtros select')[4];
    status.value = 'vencida';
    status.dispatchEvent(new Event('change'));
    await atualizar();
    expect(numeros()).toEqual(['CR-1282']);
    expect(chips()).toEqual(['Tipo: Receitas×', 'Status: Vencida×']);

    // Recarregar com os filtros ligados mantém período, filtros e aba.
    botaoQueComeca('A receber').click();
    await atualizar();
    const endereco = TestBed.inject(Router).url;
    await harness.navigateByUrl('/financeiro/rentabilidade');
    await harness.navigateByUrl(endereco);
    http.expectOne('/api/financeiro').flush(PAINEL);
    await atualizar();
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este ano');
    expect(chips()).toEqual(['Tipo: Receitas×', 'Status: Vencida×']);
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A receber · 1');
    expect(numeros()).toEqual(['CR-1282']);

    botaoQueComeca('Filtros').click();
    await atualizar();
    botao('Limpar').click();
    await atualizar();
    expect(chips()).toEqual([]);
  });

  it('CA-5: o selo com 3, "Ver as contas" dos pagamentos rola até A pagar de Esta semana, "Abrir medições" abre setembro', async () => {
    await carregado();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('3');
    const titulos = Array.from(tela.querySelectorAll('.item-titulo')).map(texto);
    expect(titulos).toEqual([
      'NF 1.282 da Atlas Log está vencida',
      '3 pagamentos até quinta, 08/10',
      '2 medições de setembro ainda não foram enviadas',
    ]);
    expect(Array.from(tela.querySelectorAll('.item .lado')).map(folhas)).toEqual([
      'R$ 24.200 vencida há 6 dias',
      'R$ 217.400 amanhã',
      'R$ 255.340 competência set',
    ]);
    const rolar = vi.fn();
    tela.querySelector<HTMLElement>('#fin-contas')!.scrollIntoView = rolar;
    const itens = tela.querySelectorAll('.item');
    botao('Ver as contas', itens[1]).click();
    await atualizar();
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A pagar · 5');
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Esta semana');
    expect(numeros()).toEqual(['CP-0901', 'CP-0902', 'CP-0903', 'CP-0904', 'CP-0905']);
    expect(rolar).toHaveBeenCalled();

    botao('Abrir medições').click();
    await atualizar();
    expect(url()).toBe('/financeiro/medicoes?competencia=2026-09');
  });

  it('CA-6: a posição de hoje e "Vencidas" de A receber abre A receber, Este ano, Status Vencida', async () => {
    await carregado();
    const quadros = Array.from(tela.querySelectorAll('.quadro')).map((q) =>
      Array.from(q.querySelectorAll('.quadro-topo, .numero-clicavel')).map(folhas),
    );
    expect(quadros).toEqual([
      [
        'A receber pendente R$ 434.818',
        'Vencidas R$ 24.200 1 conta',
        'Vencem em 7 dias R$ 256.410 2 contas até 13/10',
        'Recebidas R$ 236.460 1 conta em setembro',
      ],
      [
        'A pagar pendente R$ 303.230',
        'Vencidas nenhuma em dia',
        'Vencem em 7 dias R$ 221.820 5 contas até 13/10',
        'Pagas R$ 61.950 1 conta em setembro',
      ],
    ]);
    expect(folhas(tela.querySelector('.contas .cabeca'))).toBe(
      'Contas a receber e a pagar posição de hoje, 06/10 · clique num número para ver as contas',
    );
    botaoQueComeca('Vencidas', tela.querySelector('.quadro[data-tipo="receber"]')!).click();
    await atualizar();
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A receber · 1');
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este ano');
    expect(chips()).toEqual(['Status: Vencida×']);
    expect(numeros()).toEqual(['CR-1282']);
  });

  it('CA-7: 15 movimentações, busca, ordem por valor e "Limpar busca e filtros"; a linha não abre nada', async () => {
    await carregado();
    expect(texto(tela.querySelector('.contagem'))).toBe('15 movimentações');
    expect(Array.from(tela.querySelectorAll('.abas .pilula')).map(texto)).toEqual([
      'Todas · 15',
      'A receber · 5',
      'A pagar · 10',
    ]);
    const primeira = tela.querySelector('.linha[data-numero]')!;
    expect(Array.from(primeira.children).map(folhas)).toEqual([
      '07/10 qua',
      'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina) CP-0901',
      'Despesa',
      'Pessoal',
      'sem contrato',
      'Vence amanhã',
      '−R$ 143.900',
    ]);
    expect(primeira.querySelector('.status')!.getAttribute('data-cor')).toBe('laranja');
    const nf1279 = tela.querySelector('.linha[data-numero="CR-1279"]')!;
    expect(texto(nf1279.querySelector('.contexto'))).toBe('CT-2024-007 · Mineração Pedra Alta');
    expect(texto(nf1279.querySelector('.status'))).toBe('Vence em 4 dias');
    expect(nf1279.querySelector('.valor-da-linha')!.classList).toContain('receita');

    const busca = tela.querySelector<HTMLInputElement>('.busca input')!;
    busca.value = 'distribuidora de diesel';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(texto(tela.querySelector('.contagem'))).toBe('1 movimentação');
    expect(numeros()).toEqual(['CP-0903']);
    busca.value = '';
    busca.dispatchEvent(new Event('input'));
    await atualizar();

    botaoQueComeca('Valor').click();
    await atualizar();
    expect(numeros()[0]).toBe('CP-0904');
    expect(texto(tela.querySelector('.rodape-da-lista'))).toBe(
      'Período: Este mês (01/10/2026 a 31/10/2026) · ordenado por valor',
    );
    botaoQueComeca('Valor').click();
    await atualizar();
    expect(numeros()[0]).toBe('CR-1279');
    expect(texto(botaoQueComeca('Valor'))).toBe('Valor↓');

    const busca2 = tela.querySelector<HTMLInputElement>('.busca input')!;
    busca2.value = 'xyz';
    busca2.dispatchEvent(new Event('input'));
    await atualizar();
    expect(texto(tela.querySelector('.lista-vazia-texto'))).toBe(
      'Nenhuma movimentação com essa busca ou esses filtros',
    );
    botao('Limpar busca e filtros').click();
    await atualizar();
    expect(numeros()).toHaveLength(15);

    const antes = url();
    (tela.querySelector('.linha[data-numero]') as HTMLElement).click();
    await atualizar();
    expect(url()).toBe(antes);
    expect(tela.querySelector('[role="dialog"]')).toBeNull();
  });

  it('CA-8: o link "em atraso" do Início abre A receber, Este ano, Status Vencida, só com a NF 1.282', async () => {
    await carregado('/financeiro?aba=receber&periodo=ano&status=vencida');
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A receber · 1');
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este ano');
    expect(chips()).toEqual(['Status: Vencida×']);
    expect(numeros()).toEqual(['CR-1282']);
  });

  it('CA-8: "a pagar" do Início abre a aba A pagar', async () => {
    await carregado('/financeiro?aba=pagar');
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A pagar · 10');
  });

  it('CA-9: Caixa e Rentabilidade "Em breve", o link da rentabilidade, o rodapé e nada de "Trajeto"', async () => {
    await carregado();
    const caixa = tela.querySelector('#fin-caixa')!;
    expect(folhas(caixa)).toBe('Caixa projetado Em breve');
    const rent = tela.querySelector('#fin-rent')!;
    expect(folhas(rent)).toBe(
      'Os contratos parecem rentáveis? Em breve Ver a rentabilidade de setembro →',
    );
    expect(rent.querySelector('a')!.getAttribute('href')).toBe('/financeiro/rentabilidade');
    expect(folhas(tela.querySelector('.ainda-nao-existe'))).toBe(
      'Ainda não existe no Movia Contas bancárias e conciliação Centro de custos Parcelas e recorrências Dados do rastreador (fase 2)',
    );
    expect(tela.textContent).not.toContain('Trajeto');
    // A ordem das seções do design.
    const ordem = Array.from(
      tela.querySelectorAll(
        '#fin-periodo, .visao, .atencao, #fin-caixa, #fin-rent, #fin-contas, .ainda-nao-existe',
      ),
    ).map((s) => s.id || s.classList[1] || s.classList[0]);
    expect(ordem).toEqual([
      'fin-periodo',
      'visao',
      'atencao',
      'fin-caixa',
      'fin-rent',
      'fin-contas',
      'ainda-nao-existe',
    ]);
    (rent.querySelector('a') as HTMLAnchorElement).click();
    await atualizar();
    expect(url()).toBe('/financeiro/rentabilidade');
  });

  it('CA-10: tráfego, manutenção e cliente veem "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/financeiro', 'trafego');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    expect(tela.textContent).toContain('Acesso não autorizado');
    http.expectNone('/api/financeiro');
  });

  it('CA-10: o administrativo vê a tela', async () => {
    await carregado('/financeiro', PAINEL, 'administrativo');
    expect(texto(tela.querySelector('h1'))).toBe('Como está o dinheiro');
  });

  it('CA-12: esqueleto enquanto carrega; erro com "Tentar de novo", que chama de novo', async () => {
    await abrir('/financeiro');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/financeiro').flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o financeiro.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/financeiro').flush(PAINEL);
    await atualizar();
    expect(numeros()).toHaveLength(15);
  });

  it('CA-12: empresa sem conta nem medição: sem "dados desde", aviso do mês, nada na atenção e R$ 0', async () => {
    await carregado('/financeiro', VAZIO);
    expect(texto(tela.querySelector('.hoje'))).toBe('Hoje: ter 06/10/2026, 06:40');
    expect(texto(tela.querySelector('.aviso-titulo'))).toBe(
      'Nenhuma conta lançada para 01/10/2026 a 31/10/2026',
    );
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('0');
    expect(texto(tela.querySelector('.nada'))).toBe('Nada pede a sua ação agora.');
    expect(Array.from(tela.querySelectorAll('.quadro-total')).map(texto)).toEqual(['R$ 0', 'R$ 0']);
  });
});
