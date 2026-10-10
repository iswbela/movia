import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  LinhaDaRentabilidade,
  TabelaDeRentabilidade,
  percentualComSinal,
  reaisComSinal,
} from './rentabilidade';
import { TelaDeRentabilidade } from './tela-de-rentabilidade';

@Component({ template: 'medição' })
class TelaDaMedicao {}

function linha(
  n: number,
  contrato: string,
  cliente: string,
  receita: number | null,
  custos: [number, number, number, number, number],
  margem: number | null,
  margemPercentual: number | null,
): LinhaDaRentabilidade {
  const [combustivel, motoristas, motoristasAlocados, manutencao, veiculos] = custos;
  return {
    contratoId: `c${n}`,
    contrato,
    cliente,
    medicaoId: receita == null ? null : `m${n}`,
    receita,
    combustivel,
    motoristas,
    motoristasAlocados,
    manutencao,
    veiculos,
    kmEstimado: 1000,
    custoTotal: combustivel + motoristas + manutencao + veiculos,
    margem,
    margemPercentual,
  };
}

/** A tabela de setembro/2026 (PROMPT-DESIGN §11), na ordem do número do contrato. */
const SETEMBRO: TabelaDeRentabilidade = {
  competencia: '2026-09',
  competencias: ['2026-09'],
  contratos: [
    linha(
      3,
      'CT-2023-011',
      'Metalúrgica Ferrovale',
      85680,
      [19498.5, 31800, 6, 4750.2, 23400],
      6231.3,
      7.3,
    ),
    linha(
      1,
      'CT-2024-007',
      'Mineração Pedra Alta',
      233020,
      [86229.79, 74200, 14, 21007.19, 31200],
      20383.02,
      8.7,
    ),
    linha(
      2,
      'CT-2025-002',
      'Laticínios Vertente',
      44935,
      [6807.38, 21200, 4, 2078.51, 9800],
      5049.11,
      11.2,
    ),
    linha(
      4,
      'CT-2025-009',
      'Atlas Log — Centro de Distribuição',
      24580,
      [2223.73, 10600, 2, 802.78, 8200],
      2753.49,
      11.2,
    ),
    linha(
      5,
      'CT-2026-001',
      'Hospital Vida Plena',
      22320,
      [1330.44, 21200, 4, 612.56, 3300],
      -4123,
      -18.5,
    ),
  ],
  total: {
    receita: 410535,
    combustivel: 116089.84,
    motoristas: 159000,
    motoristasAlocados: 30,
    manutencao: 29251.24,
    veiculos: 75900,
    custoTotal: 380241.08,
    margem: 30293.92,
    margemPercentual: 7.4,
  },
};

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' },
    empresas: [],
    contato: null,
  };
}

describe('Formatação da rentabilidade (demanda 028)', () => {
  it('margem com o sinal de menos: −R$ 4.123,00 e −18,5%; zero e nulo', () => {
    expect(reaisComSinal(-4123)).toBe('−R$ 4.123,00');
    expect(percentualComSinal(-18.5)).toBe('−18,5%');
    expect(reaisComSinal(0)).toBe('R$ 0,00');
    expect(percentualComSinal(0)).toBe('0,0%');
    expect(reaisComSinal(null)).toBe('—');
    expect(percentualComSinal(null)).toBe('—');
  });
});

describe('Rentabilidade (demanda 028)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'financeiro/rentabilidade', component: TelaDeRentabilidade },
          { path: 'financeiro/medicoes/:id', component: TelaDaMedicao },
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

  const linhas = () => Array.from(tela.querySelectorAll('tbody tr'));
  const celulas = (tr: Element) => Array.from(tr.querySelectorAll('th, td')).map((c) => texto(c));
  const linhaDo = (contrato: string) => linhas().find((l) => texto(l).startsWith(contrato))!;
  const aviso = () => texto(tela.querySelector('.aviso-estimativa'));
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const tabela = (competencia?: string) =>
    http.expectOne(
      (r) =>
        r.url === '/api/rentabilidade' &&
        (r.params.get('competencia') ?? undefined) === competencia,
    );

  afterEach(() => http.verify());

  it('CA-1: "Setembro/2026", o aviso, as 5 linhas e o total da tabela em R$ pt-BR', async () => {
    await abrir('/financeiro/rentabilidade');
    tabela().flush(SETEMBRO);
    await atualizar();

    expect(texto(tela.querySelector('h1'))).toBe('Rentabilidade por contrato');
    expect(texto(tela.querySelector('select option:checked'))).toBe('Setembro/2026');
    expect(texto(tela.querySelector('h2'))).toBe('Setembro/2026');
    expect(aviso()).toContain('Custos estimados — regras de rateio a confirmar');
    expect(linhas()).toHaveLength(5);

    expect(celulas(linhaDo('CT-2024-007'))).toEqual([
      'CT-2024-007 — Mineração Pedra Alta',
      'R$ 233.020,00',
      'R$ 86.229,79',
      'R$ 74.200,00 (14 mot.)',
      'R$ 21.007,19',
      'R$ 31.200,00',
      'R$ 20.383,02',
      '8,7%',
    ]);
    expect(celulas(linhaDo('CT-2025-002'))).toEqual([
      'CT-2025-002 — Laticínios Vertente',
      'R$ 44.935,00',
      'R$ 6.807,38',
      'R$ 21.200,00 (4 mot.)',
      'R$ 2.078,51',
      'R$ 9.800,00',
      'R$ 5.049,11',
      '11,2%',
    ]);
    expect(celulas(linhaDo('CT-2023-011'))).toEqual([
      'CT-2023-011 — Metalúrgica Ferrovale',
      'R$ 85.680,00',
      'R$ 19.498,50',
      'R$ 31.800,00 (6 mot.)',
      'R$ 4.750,20',
      'R$ 23.400,00',
      'R$ 6.231,30',
      '7,3%',
    ]);
    expect(celulas(linhaDo('CT-2025-009'))).toEqual([
      'CT-2025-009 — Atlas Log — Centro de Distribuição',
      'R$ 24.580,00',
      'R$ 2.223,73',
      'R$ 10.600,00 (2 mot.)',
      'R$ 802,78',
      'R$ 8.200,00',
      'R$ 2.753,49',
      '11,2%',
    ]);
    expect(celulas(linhaDo('CT-2026-001')).slice(0, 6)).toEqual([
      'CT-2026-001 — Hospital Vida Plena',
      'R$ 22.320,00',
      'R$ 1.330,44',
      'R$ 21.200,00 (4 mot.)',
      'R$ 612,56',
      'R$ 3.300,00',
    ]);
    expect(celulas(tela.querySelector('tfoot tr')!)).toEqual([
      'Total',
      'R$ 410.535,00',
      'R$ 116.089,84',
      'R$ 159.000,00 (30 mot.)',
      'R$ 29.251,24',
      'R$ 75.900,00',
      'R$ 30.293,92',
      '7,4%',
    ]);
    expect(texto(tela.querySelector('.nota-da-massa'))).toBe(
      'Custo de motorista usado: R$ 5.300,00/mês com encargos. A rentabilidade rateia 30 dos 31 motoristas; o motorista de férias fica no custo geral.',
    );
  });

  it('CA-2: só o Hospital Vida Plena em vermelho, com ícone e "prejuízo"; a receita do CT-2024-007 abre a medição', async () => {
    await abrir('/financeiro/rentabilidade');
    tabela().flush(SETEMBRO);
    await atualizar();

    const vidaPlena = linhaDo('CT-2026-001');
    const margem = vidaPlena.querySelector('.margem')!;
    expect(margem.classList).toContain('negativa');
    expect(texto(margem.querySelector('.valor'))).toBe('−R$ 4.123,00');
    expect(texto(margem.querySelector('.texto'))).toBe('prejuízo');
    expect(margem.querySelector('.icone[aria-hidden="true"]')).not.toBeNull();
    const percentual = vidaPlena.querySelector('.margem-percentual')!;
    expect(percentual.classList).toContain('negativa');
    expect(texto(percentual)).toBe('−18,5%');

    expect(tela.querySelectorAll('.negativa')).toHaveLength(2);
    expect(tela.querySelectorAll('.prejuizo')).toHaveLength(1);
    expect(tela.querySelectorAll('tr.em-prejuizo')).toHaveLength(1);

    const receita = linhaDo('CT-2024-007').querySelector<HTMLAnchorElement>('.receita a')!;
    expect(receita.getAttribute('href')).toBe('/financeiro/medicoes/m1');
    receita.click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/financeiro/medicoes/m1');
  });

  it('CA-3 (tela): margem zero sai "R$ 0,00" e "0,0%", neutra', async () => {
    await abrir('/financeiro/rentabilidade');
    const empatado = structuredClone(SETEMBRO);
    const vp = empatado.contratos[4];
    vp.receita = 26443;
    vp.margem = 0;
    vp.margemPercentual = 0;
    tabela().flush(empatado);
    await atualizar();

    const vidaPlena = linhaDo('CT-2026-001');
    expect(celulas(vidaPlena).slice(6)).toEqual(['R$ 0,00', '0,0%']);
    expect(vidaPlena.querySelector('.negativa')).toBeNull();
    expect(tela.querySelectorAll('.negativa')).toHaveLength(0);
  });

  it('contrato com custo e sem medição: receita e margem "—", sem link [HIPÓTESE]', async () => {
    await abrir('/financeiro/rentabilidade');
    const semMedicao = structuredClone(SETEMBRO);
    semMedicao.contratos = [
      linha(9, 'CT-2026-099', 'Cliente Novo', null, [100, 200, 1, 30, 70], null, null),
    ];
    semMedicao.total = {
      receita: null,
      combustivel: 100,
      motoristas: 200,
      motoristasAlocados: 1,
      manutencao: 30,
      veiculos: 70,
      custoTotal: 400,
      margem: null,
      margemPercentual: null,
    };
    tabela().flush(semMedicao);
    await atualizar();

    const l = linhaDo('CT-2026-099');
    expect(celulas(l)[1]).toBe('—');
    expect(celulas(l).slice(6)).toEqual(['—', '—']);
    expect(l.querySelector('a')).toBeNull();
  });

  it('mês sem custos: "Nenhum custo estimado neste mês." com o aviso; trocar a competência recarrega', async () => {
    await abrir('/financeiro/rentabilidade?competencia=2026-08');
    tabela('2026-08').flush({
      competencia: '2026-08',
      competencias: ['2026-09'],
      contratos: [],
      total: null,
    } satisfies TabelaDeRentabilidade);
    await atualizar();

    expect(texto(tela.querySelector('[role="status"]'))).toBe('Nenhum custo estimado neste mês.');
    expect(aviso()).toContain('Custos estimados — regras de rateio a confirmar');
    expect(tela.querySelector('table')).toBeNull();

    const select = tela.querySelector('select')!;
    select.value = '2026-09';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    tabela('2026-09').flush(SETEMBRO);
    await atualizar();
    expect(linhas()).toHaveLength(5);
  });

  it('CA-4: tráfego vê "Acesso não autorizado" e nada é pedido à API; o administrativo vê a tabela', async () => {
    await abrir('/financeiro/rentabilidade', 'trafego');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    expect(tela.querySelector('.aviso-estimativa')).toBeNull();
    http.expectNone('/api/rentabilidade');

    TestBed.resetTestingModule();
    await abrir('/financeiro/rentabilidade', 'administrativo');
    tabela().flush(SETEMBRO);
    await atualizar();
    expect(linhas()).toHaveLength(5);
  });

  it('CA-6: esqueleto enquanto carrega (com o aviso); erro com "Tentar de novo"', async () => {
    await abrir('/financeiro/rentabilidade');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(aviso()).toContain('Custos estimados — regras de rateio a confirmar');

    tabela().flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a rentabilidade.',
    );
    expect(aviso()).toContain('Custos estimados — regras de rateio a confirmar');
    botao('Tentar de novo').click();
    await atualizar();
    tabela().flush(SETEMBRO);
    await atualizar();
    expect(linhas()).toHaveLength(5);
  });
});
