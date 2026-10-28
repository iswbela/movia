import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import type { ContratoDaRentabilidade, Rentabilidade } from '../financeiro/rentabilidade';
import type { RespostaDaLista, ResumoDaMedicao, StatusDaMedicao } from '../medicoes/medicao';
import { SessaoService } from '../nucleo/sessao';
import {
  DiaDoRelatorio,
  FalhaDoCliente,
  LinhaDoCliente,
  Motivo,
  Relatorio,
  corDaMargem,
  fatiasDaRosca,
  larguraDaBarra,
  larguraDaMargem,
  linhasDosMotivos,
  marcasDaEscala,
  mesesDoSeletor,
  milReais,
  periodo,
  porcento,
  rotuloDoMes,
  tetoDaEscala,
  tituloDoDia,
  umaCasa,
} from './relatorio';
import { Relatorios } from './relatorios';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

@Component({ template: 'outra tela' })
class OutraTela {}

function totais(previstas: number, realizadas: number, atrasos: number, pontualidade: number) {
  return { previstas, realizadas, naoRealizadas: previstas - realizadas, atrasos, pontualidade };
}

function atraso(n: string, data: string, motivo: string): FalhaDoCliente {
  return {
    viagemId: `v-${n}-${data}`,
    numero: n,
    codigo: `V-${data.replaceAll('-', '')}-${n}`,
    data,
    linha: '302',
    turno: '1º',
    sentido: 'ida',
    tipo: 'atraso',
    atrasoMin: 22,
    motivo,
  };
}

function cliente(
  id: string,
  nome: string,
  contrato: string,
  t: ReturnType<typeof totais>,
  falhas: FalhaDoCliente[] = [],
): LinhaDoCliente {
  return {
    clienteId: id,
    cliente: nome,
    contratos: [contrato],
    totais: t,
    falhas,
    ocorrencias: [],
  };
}

function motivo(texto: string, atrasos: number, naoRealizadas: number): Motivo {
  return { motivo: texto, atrasos, naoRealizadas, total: atrasos + naoRealizadas };
}

/** As 5 não realizadas de setembro, por dia. */
const NAO_REALIZADAS: Record<number, string[]> = {
  2: ['Quebra do veículo sem reserva disponível a tempo'],
  14: ['Quebra do veículo sem reserva disponível a tempo', 'Falta de motorista'],
  22: ['Pneu furado na saída da garagem'],
  25: ['Problema elétrico'],
};

/** Setembro da massa: 52 por dia útil, 36 aos sábados e em 07/09, 28 aos domingos (CA-4). */
function diasDeSetembro(): DiaDoRelatorio[] {
  return Array.from({ length: 30 }, (_, i) => {
    const dia = i + 1;
    const data = `2026-09-${String(dia).padStart(2, '0')}`;
    const semana = new Date(Date.UTC(2026, 8, dia)).getUTCDay();
    const previstas = dia === 7 || semana === 6 ? 36 : semana === 0 ? 28 : 52;
    const motivos = NAO_REALIZADAS[dia] ?? [];
    return {
      data,
      previstas,
      realizadas: previstas - motivos.length,
      naoRealizadas: motivos.length,
      extras: 0,
      motivos,
    };
  });
}

/** Setembro da massa (029, CA-1 e CA-2; 039). */
const SETEMBRO: Relatorio = {
  mes: '2026-09',
  mesAtual: '2026-10',
  resumo: { previstas: 1384, realizadas: 1379, naoRealizadas: 5, atrasos: 13, pontualidade: 99.1 },
  clientes: [
    cliente('atlas', 'Atlas Log — Centro de Distribuição', 'CT-2025-009', totais(84, 84, 0, 100)),
    cliente('vida', 'Hospital Vida Plena', 'CT-2026-001', totais(120, 120, 1, 99.2)),
    cliente('vertente', 'Laticínios Vertente', 'CT-2025-002', totais(208, 207, 2, 99.0)),
    cliente('pedra', 'Mineração Pedra Alta', 'CT-2024-007', totais(720, 716, 7, 99.0)),
    cliente('ferrovale', 'Metalúrgica Ferrovale', 'CT-2023-011', totais(252, 252, 3, 98.8), [
      atraso('007', '2026-09-16', 'Trânsito intenso'),
      atraso('008', '2026-09-18', 'Chuva forte'),
      atraso('006', '2026-09-28', 'Acidente na via'),
    ]),
  ],
  semCliente: [],
  // Fora da ordem de propósito: a tela ordena (RN-6).
  motivos: [
    motivo('Trânsito intenso', 4, 0),
    motivo('Chuva forte', 3, 0),
    motivo('Acidente na via', 2, 0),
    motivo('Quebra do veículo sem reserva disponível a tempo', 0, 2),
    motivo('Saída atrasada da garagem', 1, 0),
    motivo('Falta de motorista', 0, 1),
    motivo('Desvio por obra', 1, 0),
    motivo('Pneu furado na saída da garagem', 0, 1),
    motivo('Fila no posto', 1, 0),
    motivo('Problema elétrico', 0, 1),
    motivo('Bloqueio na rodovia', 1, 0),
  ],
  extras: 0,
  veiculos: 16,
  dias: diasDeSetembro(),
};

function medicao(
  contrato: string,
  cliente: string,
  valor: number,
  status: StatusDaMedicao,
  notaFiscal: string | null = null,
): ResumoDaMedicao {
  return {
    id: `med-${contrato}`,
    competencia: '2026-09',
    contratoId: `id-${contrato}`,
    contrato,
    cliente,
    previstas: 0,
    realizadas: 0,
    naoRealizadas: 0,
    extras: 0,
    atrasos: 0,
    toleranciaMin: 10,
    pontualidade: null,
    valor,
    status,
    notaFiscal,
  };
}

/** As medições de setembro (026): R$ 410.535,00. */
const MEDICOES: RespostaDaLista = {
  competencia: '2026-09',
  competencias: ['2026-09'],
  medicoes: [
    medicao('CT-2024-007', 'Mineração Pedra Alta', 233020, 'em_conferencia'),
    medicao('CT-2023-011', 'Metalúrgica Ferrovale', 85680, 'aprovada'),
    medicao('CT-2025-002', 'Laticínios Vertente', 44935, 'enviada_ao_cliente'),
    medicao('CT-2026-001', 'Hospital Vida Plena', 22320, 'rascunho'),
    medicao('CT-2025-009', 'Atlas Log — Centro de Distribuição', 24580, 'faturada', 'NF 1.284'),
  ],
};

function custo(
  numero: string,
  receita: number,
  [combustivel, motoristas, manutencao, veiculos]: number[],
): ContratoDaRentabilidade {
  return {
    contratoId: `id-${numero}`,
    numero,
    cliente: null,
    modelo: null,
    medicaoId: `med-${numero}`,
    receita,
    custos: { combustivel, motoristas, manutencao, veiculos },
    motoristasAlocados: 1,
    frota: [],
  };
}

/** Os custos estimados de setembro (028): R$ 380.241,08. */
const RENTABILIDADE: Rentabilidade = {
  competencia: '2026-09',
  mesesComCusto: 1,
  premissas: null,
  contratos: [
    custo('CT-2024-007', 233020, [86229.79, 74200, 21007.19, 31200]),
    custo('CT-2023-011', 85680, [19498.5, 31800, 4750.2, 23400]),
    custo('CT-2025-002', 44935, [6807.38, 21200, 2078.51, 9800]),
    custo('CT-2025-009', 24580, [2223.73, 10600, 802.78, 8200]),
    custo('CT-2026-001', 22320, [1330.44, 21200, 612.56, 3300]),
  ],
};

const OUTUBRO: Relatorio = {
  mes: '2026-10',
  mesAtual: '2026-10',
  resumo: { previstas: 230, realizadas: 230, naoRealizadas: 0, atrasos: 2, pontualidade: 99.1 },
  clientes: [
    {
      ...cliente('pedra', 'Mineração Pedra Alta', 'CT-2024-007', totais(125, 125, 1, 99.2)),
      ocorrencias: [
        {
          id: 'oc6',
          numero: 'OC-0406',
          data: '2026-10-06',
          hora: '06:04',
          tipo: 'atraso',
          status: 'aberta',
        },
      ],
    },
  ],
  semCliente: [
    {
      id: 'oc3',
      numero: 'OC-0403',
      data: '2026-10-05',
      hora: '22:41',
      tipo: 'objeto_esquecido',
      status: 'resolvida',
    },
    {
      id: 'oc2',
      numero: 'OC-0402',
      data: '2026-10-03',
      hora: '14:12',
      tipo: 'avaria',
      status: 'resolvida',
    },
    {
      id: 'oc1',
      numero: 'OC-0401',
      data: '2026-10-01',
      hora: '06:18',
      tipo: 'atraso',
      status: 'resolvida',
    },
  ],
  motivos: [motivo('Sem motivo registrado', 2, 0)],
  extras: 0,
  veiculos: 15,
  dias: Array.from({ length: 6 }, (_, i) => ({
    data: `2026-10-0${i + 1}`,
    previstas: 40,
    realizadas: 40,
    naoRealizadas: 0,
    extras: 0,
    motivos: [],
  })),
};

const VAZIO: Relatorio = {
  mes: '2026-03',
  mesAtual: '2026-10',
  resumo: { previstas: 0, realizadas: 0, naoRealizadas: 0, atrasos: 0, pontualidade: null },
  clientes: [],
  semCliente: [],
  motivos: [],
  extras: 0,
  veiculos: 0,
  dias: [],
};

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const textos = (els: Iterable<Element>) => Array.from(els).map(texto);

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Funções do relatório (029 e 039)', () => {
  it('029: barra no eixo de 97% a 100% e os 12 meses do seletor', () => {
    expect(larguraDaBarra(98.8)).toBe(60);
    expect(larguraDaBarra(100)).toBe(100);
    expect(larguraDaBarra(96)).toBe(0);
    expect(larguraDaBarra(null)).toBe(0);
    expect(mesesDoSeletor('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
  });

  it('039 RN-4: botão do mês "Setembro 2026" e "Outubro 2026 (até hoje)"; período do mês', () => {
    expect(rotuloDoMes('2026-10', '2026-10')).toBe('Outubro 2026 (até hoje)');
    expect(rotuloDoMes('2026-09', '2026-10')).toBe('Setembro 2026');
    expect(periodo('2026-09', null)).toBe('1º a 30/09/2026');
    expect(periodo('2026-02', null)).toBe('1º a 28/02/2026');
    expect(periodo('2026-10', '2026-10-06')).toBe('1º a 06/10/2026');
  });

  it('039 RN-3: contas da apresentação, meia para cima', () => {
    expect(milReais(410535)).toBe('R$ 410,5 mil');
    expect(milReais(85680)).toBe('R$ 85,7 mil');
    expect(milReais(-4123)).toBe('−R$ 4,1 mil');
    expect(porcento(1379, 1384)).toBe('99,6%');
    expect(porcento(0, 0)).toBe('—');
    expect(umaCasa(-18.47)).toBe('−18,5');
    expect(umaCasa(0.05)).toBe('0,1');
  });

  it('039 RN-6: até 6 linhas, os 5 maiores (empate pela ordem alfabética) e "Outros motivos"', () => {
    const linhas = linhasDosMotivos(SETEMBRO.motivos);
    expect(linhas.map((l) => [l.motivo, l.total])).toEqual([
      ['Trânsito intenso', 4],
      ['Chuva forte', 3],
      ['Acidente na via', 2],
      ['Quebra do veículo sem reserva disponível a tempo', 2],
      ['Bloqueio na rodovia', 1],
      ['Outros motivos', 6],
    ]);
    expect(linhas[5]).toEqual(
      expect.objectContaining({ atrasos: 3, naoRealizadas: 3, outros: true }),
    );
    expect(linhasDosMotivos(SETEMBRO.motivos.slice(0, 6))).toHaveLength(6);
    expect(linhasDosMotivos(SETEMBRO.motivos.slice(0, 6)).some((l) => l.outros)).toBe(false);
  });

  it('039 RN-7: escala em múltiplos de 20 e o título do dia', () => {
    expect(tetoDaEscala(SETEMBRO.dias)).toBe(60);
    expect(marcasDaEscala(60)).toEqual([0, 20, 40, 60]);
    expect(tetoDaEscala([])).toBe(20);
    expect(tituloDoDia('2026-09-01')).toBe('ter, 01/09');
    expect(tituloDoDia('2026-09-02')).toBe('qua, 02/09');
  });

  it('039 RN-10 e RN-11: cores e barra da margem; fatias da rosca do maior para o menor', () => {
    expect(corDaMargem(25)).toBe('verde');
    expect(corDaMargem(20)).toBe('verde');
    expect(corDaMargem(15)).toBe('amarelo');
    expect(corDaMargem(11.2)).toBe('laranja');
    expect(corDaMargem(-18.5)).toBe('negativa');
    expect(larguraDaMargem(15)).toBe(50);
    expect(larguraDaMargem(40)).toBe(100);
    expect(larguraDaMargem(-5)).toBe(0);
    const fatias = fatiasDaRosca(MEDICOES.medicoes);
    expect(fatias.map((f) => [f.cliente, umaCasa(f.participacao), f.cor])).toEqual([
      ['Mineração Pedra Alta', '56,8', 'azul'],
      ['Metalúrgica Ferrovale', '20,9', 'roxo'],
      ['Laticínios Vertente', '10,9', 'laranja'],
      ['Atlas Log — Centro de Distribuição', '6,0', 'verde'],
      ['Hospital Vida Plena', '5,4', 'amarelo'],
    ]);
    expect(fatias[1].deslocamento).toBeCloseTo(-56.76, 1);
  });
});

describe('Relatórios (demandas 029 e 039)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'relatorios', component: Relatorios },
          { path: 'viagens/:id', component: OutraTela },
          { path: 'ocorrencias/:id', component: OutraTela },
          { path: 'financeiro/medicoes', component: OutraTela },
          { path: 'financeiro/medicoes/:id', component: OutraTela },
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

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const pedido = (mes?: string) =>
    http.expectOne(
      (r) => r.url === '/api/relatorios' && (r.params.get('mes') ?? undefined) === mes,
    );
  const medicoes = (mes: string) =>
    http.expectOne((r) => r.url === '/api/medicoes' && r.params.get('competencia') === mes);
  const rentabilidade = (mes: string) =>
    http.expectOne((r) => r.url === '/api/rentabilidade' && r.params.get('competencia') === mes);
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const linhas = () => Array.from(tela.querySelectorAll('.tabela-resultado tbody tr'));
  const celulas = (tr: Element) => textos(tr.querySelectorAll('td'));

  /** Setembro aberto pelo diretor, com o dinheiro. */
  async function setembro(perfil = 'diretor') {
    await abrir('/relatorios', perfil);
    pedido().flush(SETEMBRO);
    await atualizar();
    medicoes('2026-09').flush(MEDICOES);
    rentabilidade('2026-09').flush(RENTABILIDADE);
    await atualizar();
  }

  async function passarOMouse(el: Element) {
    el.dispatchEvent(new MouseEvent('mouseenter'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('039 CA-1: cabeçalho, botão do mês, "Exportar PDF" em breve e os 4 cartões, sem blocos sem dado', async () => {
    await setembro();

    expect(texto(tela.querySelector('.rotulo-da-tela'))).toBe('Relatórios');
    expect(texto(tela.querySelector('h1'))).toBe('Como foi a operação em setembro');
    expect(texto(tela.querySelector('.periodo'))).toBe(
      '1º a 30/09/2026 · 5 contratos · 16 veículos',
    );
    expect(texto(tela.querySelector('.pilula-do-mes'))).toBe('Setembro 2026');
    const exportar = tela.querySelector<HTMLButtonElement>('.botao-exportar')!;
    expect(exportar.disabled).toBe(true);
    expect(texto(tela.querySelector('.exportar'))).toContain('Em breve');

    const cartoes = Array.from(tela.querySelectorAll('.indicador'));
    expect(cartoes.map((c) => texto(c.querySelector('.rotulo')))).toEqual([
      'Faturamento',
      'Margem operacional',
      'Viagens realizadas',
      'Pontualidade',
    ]);
    expect(cartoes.map((c) => texto(c.querySelector('.valor')))).toEqual([
      'R$ 410,5 mil',
      '7,4%',
      '1.379 / 1.384',
      '99,1%',
    ]);
    expect(cartoes.map((c) => texto(c.querySelector('.apoio')))).toEqual([
      'média de R$ 298 por viagem',
      'R$ 30,3 mil após custos estimados',
      '99,6% das previstas · 0 extras',
      '13 atrasos acima da tolerância',
    ]);

    const tudo = texto(tela);
    for (const fora of [
      'vs ago',
      'comparando com',
      'Evolução em 12 meses',
      'Leitura do mês',
      'Frota em setembro',
      'meta',
      'dados fechados',
    ]) {
      expect(tudo).not.toContain(fora);
    }
    expect(tela.querySelectorAll('.indicador svg').length).toBe(0);
  });

  it('039 CA-1 e RN-4: o botão do mês abre os 12 meses e trocar o mês muda o endereço', async () => {
    await setembro();

    const botao = tela.querySelector<HTMLButtonElement>('.pilula-do-mes')!;
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    botao.click();
    await atualizar();
    const opcoes = Array.from(tela.querySelectorAll<HTMLButtonElement>('.menu-do-mes button'));
    expect(opcoes).toHaveLength(12);
    expect(texto(opcoes[0])).toBe('Outubro 2026 (até hoje)');
    expect(texto(opcoes[1])).toBe('Setembro 2026');
    expect(opcoes[1].getAttribute('aria-current')).toBe('true');

    opcoes[0].click();
    await atualizar();
    expect(url()).toBe('/relatorios?mes=2026-10');
    expect(tela.querySelector('.menu-do-mes')).toBeNull();
    pedido('2026-10').flush(OUTUBRO);
    await atualizar();
    medicoes('2026-10').flush({ competencia: '2026-10', competencias: ['2026-09'], medicoes: [] });
    rentabilidade('2026-10').flush({ ...RENTABILIDADE, competencia: null, contratos: [] });
    await atualizar();
    expect(texto(tela.querySelector('.pilula-do-mes'))).toBe('Outubro 2026 (até hoje)');
  });

  it('039 CA-2: faturamento por cliente na ordem, com o centro "410,5" e o realce ao passar o mouse', async () => {
    await setembro();

    const quadro = tela.querySelector('.faturamento-por-cliente')!;
    expect(texto(quadro.querySelector('h2'))).toBe('Faturamento por cliente');
    expect(texto(quadro.querySelector('.apoio'))).toBe('Setembro 2026');
    const itens = Array.from(quadro.querySelectorAll('.clientes-da-rosca li'));
    expect(
      itens.map((i) => [
        texto(i.querySelector('.nome')),
        texto(i.querySelector('.participacao')),
        texto(i.querySelector('.valor')),
      ]),
    ).toEqual([
      ['Mineração Pedra Alta', '56,8%', 'R$ 233,0 mil'],
      ['Metalúrgica Ferrovale', '20,9%', 'R$ 85,7 mil'],
      ['Laticínios Vertente', '10,9%', 'R$ 44,9 mil'],
      ['Atlas Log — Centro de Distribuição', '6,0%', 'R$ 24,6 mil'],
      ['Hospital Vida Plena', '5,4%', 'R$ 22,3 mil'],
    ]);
    expect(texto(quadro.querySelector('.centro .grande'))).toBe('410,5');
    expect(texto(quadro.querySelector('.centro .pequeno'))).toBe('R$ mil no mês');

    await passarOMouse(itens[1]);
    expect(texto(quadro.querySelector('.centro .grande'))).toBe('20,9%');
    expect(texto(quadro.querySelector('.centro .pequeno'))).toBe('Metalúrgica Ferrovale');
    const fatias = Array.from(quadro.querySelectorAll('svg.fatia'));
    expect(fatias.map((f) => f.classList.contains('apagada'))).toEqual([
      true,
      false,
      true,
      true,
      true,
    ]);
    expect(fatias[1].querySelector('circle')!.getAttribute('stroke-width')).toBe('7');

    quadro.querySelector('.clientes-da-rosca')!.dispatchEvent(new MouseEvent('mouseleave'));
    await atualizar();
    expect(texto(quadro.querySelector('.centro .grande'))).toBe('410,5');
  });

  it('039 CA-3: pontualidade sem meta e com a menor; 6 linhas de motivos que somam 18', async () => {
    await setembro();

    const pontualidade = tela.querySelector('.pontualidade-por-contrato')!;
    expect(texto(pontualidade.querySelector('.apoio'))).toBe('Eixo de 97% a 100%');
    expect(textos(pontualidade.querySelectorAll('.lista-de-pontualidade .motivo'))).toEqual([
      'Atlas Log — Centro de Distribuição · 0 atrasos100,0%',
      'Hospital Vida Plena · 1 atraso99,2%',
      'Laticínios Vertente · 2 atrasos99,0%',
      'Mineração Pedra Alta · 7 atrasos99,0%',
      'Metalúrgica Ferrovale · 3 atrasos98,8%',
    ]);
    expect(textos(pontualidade.querySelectorAll('.eixo span'))).toEqual([
      '97%',
      '98%',
      '99%',
      '100%',
    ]);
    expect(pontualidade.querySelector<HTMLElement>('.barra-pontualidade span')!.style.width).toBe(
      '100%',
    );
    expect(texto(pontualidade)).not.toContain('meta');
    expect(texto(pontualidade.querySelector('.rodape-do-quadro'))).toBe(
      'Menor pontualidade: Metalúrgica Ferrovale, 3 atrasos em 252 viagens.',
    );

    const motivos = tela.querySelector('.motivos')!;
    expect(texto(motivos.querySelector('.apoio'))).toBe('18 falhas em setembro, por motivo');
    expect(textos(motivos.querySelectorAll('.legenda > span'))).toEqual([
      'Atraso acima da tolerância · 13',
      'Não realizada · 5',
    ]);
    const itens = Array.from(motivos.querySelectorAll('.lista-de-motivos li'));
    expect(itens.map((i) => texto(i.querySelector('.motivo')))).toEqual([
      'Trânsito intenso4',
      'Chuva forte3',
      'Acidente na via2',
      'Quebra do veículo sem reserva disponível a tempo2',
      'Bloqueio na rodovia1',
      'Outros motivos6',
    ]);
    expect(itens.reduce((t, i) => t + Number(texto(i.querySelector('.motivo b'))), 0)).toBe(18);
    // Largura proporcional ao motivo com mais falhas (Outros motivos, 6): 3 atrasos e 3 não realizadas.
    const outros = itens[5].querySelectorAll<HTMLElement>('.barra-motivo span');
    expect(Array.from(outros).map((s) => s.style.width)).toEqual(['50%', '50%']);
  });

  it('039 CA-4: 30 barras, chips, escala 0 · 20 · 40 · 60, fim de semana em azul-claro e a dica do dia', async () => {
    await setembro();

    const quadro = tela.querySelector('.viagens-por-dia')!;
    const colunas = Array.from(quadro.querySelectorAll('.coluna'));
    expect(colunas).toHaveLength(30);
    expect(textos(quadro.querySelectorAll('.chip'))).toEqual([
      '1.384 previstas',
      '5 não realizadas',
      '0 extras',
    ]);
    expect(textos(quadro.querySelectorAll('.linha-da-escala span'))).toEqual([
      '0',
      '20',
      '40',
      '60',
    ]);
    const realizada = (dia: number) => colunas[dia - 1].querySelector('.realizada')!;
    expect(realizada(6).classList.contains('fim-de-semana')).toBe(true);
    expect(realizada(13).classList.contains('fim-de-semana')).toBe(true);
    expect(realizada(7).classList.contains('fim-de-semana')).toBe(false);
    expect(realizada(8).classList.contains('fim-de-semana')).toBe(false);
    expect(colunas[0].querySelector<HTMLElement>('.pilha')!.style.height).toMatch(/^86\.66/);
    expect(colunas[6].querySelector<HTMLElement>('.pilha')!.style.height).toBe('60%');

    await passarOMouse(colunas[1]);
    let dica = quadro.querySelector('.dica-do-dia')!;
    expect(texto(dica.querySelector('.titulo-da-dica'))).toBe('qua, 02/09');
    expect(textos(dica.querySelectorAll('.item-da-dica'))).toEqual([
      'Previstas52',
      'Realizadas51',
      'Não realizadas1',
    ]);
    expect(textos(dica.querySelectorAll('.motivo-da-dica'))).toEqual([
      'Quebra do veículo sem reserva disponível a tempo',
    ]);

    await passarOMouse(colunas[2]);
    dica = quadro.querySelector('.dica-do-dia')!;
    expect(texto(dica.querySelector('.titulo-da-dica'))).toBe('qui, 03/09');
    expect(textos(dica.querySelectorAll('.item-da-dica'))).toEqual(['Previstas52', 'Realizadas52']);
    expect(dica.querySelector('.motivo-da-dica')).toBeNull();
    expect(quadro.querySelectorAll('.dica-do-dia')).toHaveLength(1);
  });

  it('039 CA-5: resultado por contrato pelas previstas, com margem, selo da medição e o total', async () => {
    await setembro();

    const quadro = tela.querySelector('.resultado')!;
    expect(texto(quadro.querySelector('h2'))).toBe('Resultado por contrato');
    expect(texto(quadro.querySelector('.apoio'))).toBe(
      'Setembro 2026 · margem = faturamento − custos estimados (combustível, motoristas, manutenção e veículos)',
    );
    expect(textos(quadro.querySelectorAll('thead th'))).toEqual([
      'Contrato',
      'Viagens',
      'Pontualidade',
      'Faturamento',
      'Custo',
      'Margem',
      'Medição',
    ]);
    expect(linhas().map(celulas)).toEqual([
      [
        'Mineração Pedra AltaCT-2024-007',
        '716 / 720',
        '99,0%',
        'R$ 233,0 mil',
        'R$ 212,6 mil',
        '8,7%',
        '◐Em conferência',
      ],
      [
        'Metalúrgica FerrovaleCT-2023-011',
        '252 / 252',
        '98,8%',
        'R$ 85,7 mil',
        'R$ 79,4 mil',
        '7,3%',
        '✓Aprovada pelo cliente',
      ],
      [
        'Laticínios VertenteCT-2025-002',
        '207 / 208',
        '99,0%',
        'R$ 44,9 mil',
        'R$ 39,9 mil',
        '11,2%',
        '▶Enviada ao cliente',
      ],
      [
        'Hospital Vida PlenaCT-2026-001',
        '120 / 120',
        '99,2%',
        'R$ 22,3 mil',
        'R$ 26,4 mil',
        '▼ −18,5% prejuízo',
        '○Rascunho',
      ],
      [
        'Atlas Log — Centro de DistribuiçãoCT-2025-009',
        '84 / 84',
        '100,0%',
        'R$ 24,6 mil',
        'R$ 21,8 mil',
        '11,2%',
        '✓Faturada · NF 1.284',
      ],
    ]);
    const total = quadro.querySelector('tfoot tr')!;
    expect(textos(total.querySelectorAll('th, td'))).toEqual([
      'Total · 5 contratos',
      '1.379 / 1.384',
      '99,1%',
      'R$ 410,5 mil',
      'R$ 380,2 mil',
      '7,4%',
      '',
    ]);
    const margens = linhas().map((l) => l.querySelector('.valor-da-margem')!.className);
    expect(margens.filter((c) => c.includes('texto-laranja'))).toHaveLength(4);
    expect(margens[3]).toContain('texto-negativa');

    const selo = linhas()[0].querySelector<HTMLAnchorElement>('.selo-medicao')!;
    expect(selo.getAttribute('href')).toBe('/financeiro/medicoes/med-CT-2024-007');
    const link = Array.from(quadro.querySelectorAll('a')).find(
      (a) => texto(a) === 'Ir para medições →',
    )!;
    expect(link.getAttribute('href')).toBe('/financeiro/medicoes?competencia=2026-09');

    selo.click();
    await atualizar();
    expect(url()).toBe('/financeiro/medicoes/med-CT-2024-007');
  });

  it('039 CA-5 e 029 CA-2: a linha da Ferrovale abre o painel da 029 com 3 atrasos e sem ocorrência', async () => {
    await setembro();

    (linhas()[1] as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/relatorios?cliente=ferrovale');
    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('h2'))).toBe('Metalúrgica Ferrovale');
    const falhas = Array.from(painel.querySelectorAll('.falhas tbody tr'));
    expect(falhas.map((f) => texto(f.querySelector('.data')))).toEqual(['16/09', '18/09', '28/09']);
    expect(falhas[0].querySelector('a')!.getAttribute('href')).toBe('/viagens/v-007-2026-09-16');
    expect(texto(falhas[0])).toContain('Atraso de 22 min');
    expect(texto(painel)).toContain('Nenhuma ocorrência registrada neste mês.');

    painel.querySelector<HTMLButtonElement>('.fechar')!.click();
    await atualizar();
    expect(url()).toBe('/relatorios');
    expect(tela.querySelector('.painel')).toBeNull();
  });

  it('039 CA-6: mês atual "até agora", sem medição nem custo, com a linha "Sem cliente"', async () => {
    await abrir('/relatorios?mes=2026-10&cliente=sem-cliente');
    pedido('2026-10').flush(OUTUBRO);
    await atualizar();
    // A API devolve a competência pedida, sem medição; a rentabilidade, sem custo de outubro.
    medicoes('2026-10').flush({ competencia: '2026-10', competencias: ['2026-09'], medicoes: [] });
    rentabilidade('2026-10').flush({ ...RENTABILIDADE, competencia: null, contratos: [] });
    await atualizar();

    expect(texto(tela.querySelector('h1'))).toBe('Como está a operação em outubro');
    expect(texto(tela.querySelector('.periodo'))).toBe(
      '1º a 06/10/2026 · até agora · 1 contrato · 15 veículos',
    );
    const cartoes = Array.from(tela.querySelectorAll('.indicador'));
    expect(
      cartoes.map((c) => [texto(c.querySelector('.valor')), texto(c.querySelector('.apoio'))]),
    ).toEqual([
      ['—', 'Sem medição de outubro'],
      ['—', 'Sem custos estimados de outubro'],
      ['230 / 230', '100,0% das previstas · 0 extras'],
      ['99,1%', '2 atrasos acima da tolerância'],
    ]);
    expect(texto(tela.querySelector('.faturamento-por-cliente .vazio'))).toBe(
      'Nenhuma medição neste mês.',
    );
    expect(linhas().map(celulas)).toEqual([
      ['Mineração Pedra AltaCT-2024-007', '125 / 125', '99,2%', '—', '—', '—', '—'],
      ['Sem cliente (garagem ou sem viagem)3 ocorrências', '—', '—', '—', '—', '—', '—'],
    ]);
    expect(tela.querySelectorAll('.viagens-por-dia .coluna')).toHaveLength(6);
    expect(textos(tela.querySelectorAll('.dias-do-mes span'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);

    // 029 CA-3: o painel das ocorrências sem cliente continua.
    const painel = tela.querySelector('.painel')!;
    expect(textos(painel.querySelectorAll('.ocorrencias a'))).toEqual([
      'OC-0403',
      'OC-0402',
      'OC-0401',
    ]);
  });

  it('039 CA-7: o tráfego vê a tela sem dinheiro e a tela não chama Medições nem Rentabilidade', async () => {
    await abrir('/relatorios', 'trafego');
    pedido().flush(SETEMBRO);
    await atualizar();
    http.expectNone((r) => r.url === '/api/medicoes' || r.url === '/api/rentabilidade');

    expect(textos(tela.querySelectorAll('.indicador .rotulo'))).toEqual([
      'Viagens realizadas',
      'Pontualidade',
    ]);
    expect(tela.querySelector('.faturamento-por-cliente')).toBeNull();
    expect(texto(tela)).not.toContain('Faturamento por cliente');
    expect(textos(tela.querySelectorAll('.tabela-resultado thead th'))).toEqual([
      'Contrato',
      'Viagens',
      'Pontualidade',
    ]);
    expect(celulas(linhas()[0])).toEqual(['Mineração Pedra AltaCT-2024-007', '716 / 720', '99,0%']);
    expect(texto(tela)).not.toContain('Ir para medições');
    expect(texto(tela.querySelector('.resultado .apoio'))).toBe('Setembro 2026');
    expect(tela.querySelectorAll('.viagens-por-dia .coluna')).toHaveLength(30);
  });

  it('039 CA-7: o administrativo vê a tela inteira', async () => {
    await setembro('administrativo');
    expect(tela.querySelectorAll('.indicador')).toHaveLength(4);
    expect(tela.querySelector('.faturamento-por-cliente')).not.toBeNull();
  });

  it('039 CA-7: a manutenção vê "Acesso não autorizado" e não chama a API', async () => {
    await abrir('/relatorios', 'manutencao');
    await atualizar();
    expect(texto(tela)).toContain('Acesso não autorizado');
    http.expectNone('/api/relatorios');
  });

  it('039 CA-9: esqueleto de cada quadro enquanto carrega, erro com "Tentar de novo" e mês sem viagens', async () => {
    await abrir('/relatorios?mes=2026-03');
    await atualizar();
    const carregando = tela.querySelector('[aria-busy="true"]')!;
    expect(carregando).not.toBeNull();
    expect(carregando.querySelectorAll('.indicador.esqueleto')).toHaveLength(4);
    expect(carregando.querySelector('.rosca-esqueleto')).not.toBeNull();
    expect(carregando.querySelectorAll('.barra-esqueleto').length).toBeGreaterThan(0);
    expect(carregando.querySelector('.colunas-esqueleto')).not.toBeNull();
    expect(carregando.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);

    pedido('2026-03').flush('falhou', { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o relatório',
    );
    const tentar = Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === 'Tentar de novo',
    )!;
    tentar.click();
    await atualizar();
    pedido('2026-03').flush(VAZIO);
    await atualizar();
    medicoes('2026-03').flush({ competencia: '2026-03', competencias: [], medicoes: [] });
    rentabilidade('2026-03').flush({ ...RENTABILIDADE, competencia: null, contratos: [] });
    await atualizar();
    expect(texto(tela.querySelector('[role="status"]'))).toBe('Nenhuma viagem neste mês.');
    expect(tela.querySelector('.tabela-resultado')).toBeNull();
  });

  it('039 CA-9: dinheiro carregando e depois com erro, sem derrubar os quadros de operação', async () => {
    await abrir('/relatorios');
    pedido().flush(SETEMBRO);
    await atualizar();

    // Enquanto o dinheiro carrega, os cartões e a rosca mostram o esqueleto, e a operação já aparece.
    expect(tela.querySelectorAll('.cartao-faturamento .traco')).toHaveLength(2);
    expect(tela.querySelector('.faturamento-por-cliente .rosca-esqueleto')).not.toBeNull();
    expect(tela.querySelectorAll('.viagens-por-dia .coluna')).toHaveLength(30);

    medicoes('2026-09').flush(MEDICOES);
    rentabilidade('2026-09').flush('falhou', { status: 500, statusText: 'Erro' });
    await atualizar();
    const erro = tela.querySelector('.faturamento-por-cliente [role="alert"]')!;
    expect(texto(erro)).toBe('Não foi possível carregar os valores do mês. Tentar de novo');
    expect(texto(tela.querySelector('.resultado [role="alert"]'))).toContain(
      'Não foi possível carregar os valores do mês.',
    );
    expect(texto(tela.querySelector('.cartao-faturamento .valor'))).toBe('—');
    expect(textos(tela.querySelectorAll('.indicador .valor')).slice(2)).toEqual([
      '1.379 / 1.384',
      '99,1%',
    ]);
    expect(tela.querySelectorAll('.lista-de-motivos li')).toHaveLength(6);
    expect(celulas(linhas()[0]).slice(0, 3)).toEqual([
      'Mineração Pedra AltaCT-2024-007',
      '716 / 720',
      '99,0%',
    ]);

    erro.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    medicoes('2026-09').flush(MEDICOES);
    rentabilidade('2026-09').flush(RENTABILIDADE);
    await atualizar();
    expect(texto(tela.querySelector('.cartao-faturamento .valor'))).toBe('R$ 410,5 mil');
    expect(tela.querySelector('[role="alert"]')).toBeNull();
  });
});
