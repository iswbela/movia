import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import { DetalheDaMedicao } from './detalhe-da-medicao';
import { ListaDeMedicoes } from './lista-de-medicoes';
import {
  FalhaDaMedicao,
  RespostaDaLista as Lista,
  Medicao,
  ResumoDaMedicao,
  totais,
} from './medicao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

@Component({ template: 'viagem' })
class TelaDaViagem {}

function med(
  id: string,
  contrato: string,
  cliente: string,
  n: [number, number, number, number, number],
  pontualidade: number,
  valor: number,
  status: ResumoDaMedicao['status'],
  notaFiscal: string | null = null,
  toleranciaMin = 10,
): ResumoDaMedicao {
  const [previstas, realizadas, naoRealizadas, extras, atrasos] = n;
  return {
    id,
    competencia: '2026-09',
    contratoId: `c-${id}`,
    contrato,
    cliente,
    previstas,
    realizadas,
    naoRealizadas,
    extras,
    atrasos,
    toleranciaMin,
    pontualidade,
    valor,
    status,
    notaFiscal,
  };
}

/** As 5 da massa de setembro/2026 (PROMPT-DESIGN §11), na ordem da API (a das linhas, como no design). */
const SETEMBRO: ResumoDaMedicao[] = [
  med(
    'm1',
    'CT-2024-007',
    'Mineração Pedra Alta',
    [720, 716, 4, 3, 7],
    99.0,
    233020,
    'em_conferencia',
  ),
  med(
    'm2',
    'CT-2025-002',
    'Laticínios Vertente',
    [208, 207, 1, 2, 2],
    99.0,
    44935,
    'enviada_ao_cliente',
    null,
    15,
  ),
  med('m3', 'CT-2023-011', 'Metalúrgica Ferrovale', [252, 252, 0, 0, 3], 98.8, 85680, 'aprovada'),
  med(
    'm4',
    'CT-2025-009',
    'Atlas Log — Centro de Distribuição',
    [84, 84, 0, 1, 0],
    100.0,
    24580,
    'faturada',
    'NF 1.284',
    15,
  ),
  med('m5', 'CT-2026-001', 'Hospital Vida Plena', [120, 120, 0, 4, 1], 99.2, 22320, 'rascunho'),
];

const LISTA: Lista = { competencia: '2026-09', competencias: ['2026-09'], medicoes: SETEMBRO };

function falha(
  n: number,
  viagem: string,
  data: string,
  linha: string,
  turno: string,
  sentido: string,
  motivo: string,
  atrasoMin: number | null,
  glosa: number,
  abonavel = false,
): FalhaDaMedicao {
  return {
    id: `f${n}`,
    viagemId: `v${n}`,
    viagem,
    data,
    linha,
    turno,
    sentido,
    tipo: atrasoMin == null ? 'nao_realizada' : 'atraso',
    atrasoMin,
    motivo,
    glosa,
    abonavel,
    abonada: false,
    justificativa: null,
  };
}

const DETALHE_007: Medicao = {
  resumo: SETEMBRO[0],
  versao: 1,
  diasDeOperacao: 30,
  kmEmLinha: 27861,
  regras: {
    modelo: 'fixo_mensal_por_veiculo',
    toleranciaMin: 10,
    glosaNaoRealizada: 650,
    glosaAtraso: 150,
  },
  itens: [
    { descricao: 'Valor mensal — 4 veículos × R$ 58.500,00', valor: 234000, abono: null },
    { descricao: 'Viagens extras — 3 × R$ 890,00', valor: 2670, abono: null },
    { descricao: 'Glosa — 4 viagens não realizadas × R$ 650,00', valor: -2600, abono: null },
    { descricao: 'Glosa — 7 atrasos acima da tolerância × R$ 150,00', valor: -1050, abono: null },
  ],
  falhas: [
    falha(
      1,
      'V-20260902-028',
      '2026-09-02',
      '103',
      'A',
      'volta',
      'Via interditada pela polícia (manifestação)',
      null,
      650,
    ),
    falha(
      2,
      'V-20260905-006',
      '2026-09-05',
      '104',
      'A',
      'ida',
      'Pneu furado na saída da garagem',
      null,
      650,
    ),
    falha(
      3,
      'V-20260908-010',
      '2026-09-08',
      '101',
      'C',
      'volta',
      'Quebra do veículo sem reserva disponível a tempo',
      null,
      650,
    ),
    falha(4, 'V-20260909-023', '2026-09-09', '104', 'B', 'ida', 'Chuva forte', 39, 150),
    falha(
      5,
      'V-20260912-029',
      '2026-09-12',
      '103',
      'C',
      'ida',
      'Saída atrasada da garagem',
      23,
      150,
    ),
    falha(
      6,
      'V-20260917-009',
      '2026-09-17',
      '104',
      'A',
      'ida',
      'Motorista faltou sem aviso',
      null,
      650,
    ),
    falha(7, 'V-20260918-040', '2026-09-18', '101', 'C', 'ida', 'Desvio por obra', 22, 150),
    falha(8, 'V-20260920-005', '2026-09-20', '101', 'C', 'volta', 'Trânsito intenso', 29, 150),
    falha(9, 'V-20260924-013', '2026-09-24', '104', 'C', 'volta', 'Acidente na via', 38, 150),
    falha(
      10,
      'V-20260929-048',
      '2026-09-29',
      '103',
      'B',
      'volta',
      'Passageiro passou mal no trajeto',
      23,
      150,
    ),
    falha(
      11,
      'V-20260930-043',
      '2026-09-30',
      '104',
      'C',
      'ida',
      'Bloqueio na via (obra) autorizado pelo cliente',
      26,
      150,
      true,
    ),
  ],
  historico: [
    {
      data: '2026-10-01',
      hora: '08:00',
      quem: 'sistema',
      oQue: 'Medição gerada a partir das viagens do mês',
    },
  ],
  previaConferida: false,
  envio: null,
  contato: {
    nome: 'Renata Duarte',
    cargo: 'Analista de Facilities',
    email: 'renata.duarte@pedraalta.exemplo',
    telefone: '(31) 90000-0101',
  },
  aprovacao: null,
  contestacao: null,
  faturamento: null,
  proximaNotaFiscal: null,
};

const DETALHE_009: Medicao = {
  ...DETALHE_007,
  resumo: SETEMBRO[3],
  diasDeOperacao: 21,
  kmEmLinha: 1488,
  itens: [
    { descricao: 'Valor mensal — veículo 1012 (micro), linha 401', valor: 13800, abono: null },
    { descricao: 'Valor mensal — veículo 1016 (van), linha 402', valor: 10400, abono: null },
    { descricao: 'Viagens extras — 1 × R$ 380,00', valor: 380, abono: null },
  ],
  falhas: [],
};

const DETALHE_002: Medicao = {
  ...DETALHE_007,
  resumo: SETEMBRO[1],
  regras: { modelo: 'por_viagem', toleranciaMin: 15, glosaNaoRealizada: 0, glosaAtraso: 0 },
  falhas: [
    falha(
      21,
      'V-20260907-014',
      '2026-09-07',
      '202',
      '2º',
      'ida',
      'Quebra do veículo sem reserva disponível a tempo',
      null,
      0,
    ),
    falha(22, 'V-20260914-025', '2026-09-14', '202', '1º', 'volta', 'Trânsito intenso', 36, 0),
    falha(23, 'V-20260930-025', '2026-09-30', '202', '1º', 'volta', 'Chuva forte', 25, 0),
  ],
};

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Totais das medições (demanda 026, RN-3)', () => {
  it('soma as 5 da massa e calcula a pontualidade do total: 1.366 ÷ 1.379 = 99,1%', () => {
    expect(totais(SETEMBRO)).toEqual({
      previstas: 1384,
      realizadas: 1379,
      naoRealizadas: 5,
      extras: 10,
      atrasos: 13,
      pontualidade: 99.1,
      valor: 410535,
    });
  });
});

describe('Medições (demanda 026)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'financeiro/medicoes', component: ListaDeMedicoes },
            { path: 'financeiro/medicoes/:id', component: DetalheDaMedicao },
            { path: 'viagens/:id', component: TelaDaViagem },
          ],
          withComponentInputBinding(),
        ),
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
  const contratos = () => linhas().map((l) => texto(l.querySelector('.contrato')));
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const lista = (competencia?: string) =>
    http.expectOne(
      (r) =>
        r.url === '/api/medicoes' && (r.params.get('competencia') ?? undefined) === competencia,
    );

  afterEach(() => http.verify());

  it('CA-1: "Setembro/2026", as 5 linhas com R$ e o status com ícone e texto, e a linha de total', async () => {
    await abrir('/financeiro/medicoes');
    lista().flush(LISTA);
    await atualizar();

    expect(texto(tela.querySelector('h1'))).toBe('Medições');
    expect(texto(tela.querySelector('.titulo-da-tabela h2'))).toBe('Setembro/2026');
    expect(texto(tela.querySelector('select option'))).toBe('Setembro/2026');
    expect(Array.from(tela.querySelectorAll('thead th')).map(texto)).toEqual([
      'Contrato',
      'Cliente',
      'Previstas',
      'Realizadas',
      'Não realizadas',
      'Extras',
      'Atrasos',
      'Pontualidade',
      'Valor',
      'Status',
      'Abrir',
    ]);
    // Na ordem da API, como no design (a das linhas dos contratos).
    expect(contratos()).toEqual([
      'CT-2024-007',
      'CT-2025-002',
      'CT-2023-011',
      'CT-2025-009',
      'CT-2026-001',
    ]);
    const pedraAlta = linhas().find((l) => texto(l).startsWith('CT-2024-007'))!;
    expect(Array.from(pedraAlta.querySelectorAll('td')).map(texto)).toEqual([
      'CT-2024-007',
      'Mineração Pedra Alta',
      '720',
      '716',
      '4',
      '3',
      '7 > 10 min',
      '99,0%',
      'R$ 233.020,00',
      '◐Em conferência',
      'Abrir →',
    ]);
    // "Atrasos > 10 min" com a tolerância de cada contrato: a Vertente tem 15 min.
    expect(texto(linhas()[1].querySelector('.tolerancia'))).toBe('> 15 min');
    expect(
      texto(
        linhas()
          .find((l) => texto(l).startsWith('CT-2025-009'))!
          .querySelector('.selo-medicao'),
      ),
    ).toBe('✓Faturada · NF 1.284');
    expect(Array.from(tela.querySelectorAll('tfoot .linha-total > *')).map(texto)).toEqual([
      'Total',
      '',
      '1.384',
      '1.379',
      '5',
      '10',
      '13',
      '99,1%',
      'R$ 410.535,00',
      '',
      '',
    ]);
    expect(texto(tela.querySelector('.total'))).toBe(
      'Total medido: R$ 410.535,00 · 1 de 5 faturada',
    );
    expect(texto(tela.querySelector('.ciclo'))).toBe(
      'Ciclo:○Rascunho→◐Em conferência→▶Enviada ao cliente→✓Aprovada→✓Faturada (nº da NF)· "Contestada pelo cliente" volta para Em conferência',
    );
  });

  it('CA-3: Status "Faturada" no endereço mostra só o CT-2025-009, com chip; limpar volta às 5', async () => {
    await abrir('/financeiro/medicoes?status=faturada');
    lista().flush(LISTA);
    await atualizar();

    expect(contratos()).toEqual(['CT-2025-009']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Status: Faturada×');
    expect(texto(tela.querySelector('.total'))).toBe(
      '1 medição de 5 · Total medido: R$ 24.580,00 · 1 de 1 faturada',
    );
    expect(texto(tela.querySelector('tfoot'))).toContain('R$ 24.580,00');

    botao('Limpar filtros').click();
    await atualizar();
    expect(url()).toBe('/financeiro/medicoes');
    expect(contratos()).toHaveLength(5);
  });

  it('mês sem medição: "Nenhuma medição neste mês." [HIPÓTESE]; trocar a competência recarrega', async () => {
    await abrir('/financeiro/medicoes?competencia=2026-08');
    lista('2026-08').flush({ competencia: '2026-08', competencias: ['2026-09'], medicoes: [] });
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma medição neste mês.');
    expect(Array.from(tela.querySelectorAll('select option')).map(texto)).toEqual([
      'Setembro/2026',
      'Agosto/2026',
    ]);

    await harness.navigateByUrl('/financeiro/medicoes?competencia=2026-09');
    await atualizar();
    lista('2026-09').flush(LISTA);
    await atualizar();
    expect(contratos()).toHaveLength(5);
  });

  it('CA-2: o detalhe do CT-2024-007 com trilha, status, versão, os 5 números, os itens e as 11 falhas', async () => {
    await abrir('/financeiro/medicoes/m1');
    http.expectOne('/api/medicoes/m1').flush(DETALHE_007);
    await atualizar();

    expect(texto(tela.querySelector('.caminho'))).toBe('Medições›Setembro/2026›CT-2024-007');
    expect(texto(tela.querySelector('h1'))).toBe('Mineração Pedra Alta — setembro/2026');
    expect(texto(tela.querySelector('.cabecalho-medicao .selo-medicao'))).toBe('◐Em conferência');
    expect(texto(tela.querySelector('.versao'))).toBe('versão 1');
    expect(texto(tela.querySelector('.resumo-do-contrato'))).toBe(
      'Fixo mensal por veículo · tolerância 10 min · glosa R$ 650,00 por viagem não realizada e R$ 150,00 por atraso · 30 dias de operação · 27.861 km em linha',
    );
    expect(Array.from(tela.querySelectorAll('.numero-medicao')).map(texto)).toEqual([
      'Previstas720',
      'Realizadas716',
      'Não realizadas4',
      'Extras3',
      'Atrasos7',
    ]);

    const itens = Array.from(tela.querySelectorAll('.itens li'));
    expect(itens.map((i) => texto(i.querySelector('.valor')))).toEqual([
      'R$ 234.000,00',
      'R$ 2.670,00',
      '− R$ 2.600,00',
      '− R$ 1.050,00',
      'R$ 233.020,00',
    ]);
    expect(itens.map((i) => i.classList.contains('glosa'))).toEqual([
      false,
      false,
      true,
      true,
      false,
    ]);
    expect(texto(itens[4].querySelector('.descricao'))).toBe('Total a faturar');

    const falhas = linhas();
    expect(falhas).toHaveLength(11);
    expect(texto(tela.querySelector('.secao-medicao .total'))).toBe('4 não realizadas · 7 atrasos');
    expect(Array.from(tela.querySelectorAll('.tabela-falhas thead th')).map(texto)).toEqual([
      'Data',
      'Viagem',
      'Linha / turno / sentido',
      'Falha',
      'Motivo',
      'Glosa',
      'Ação',
    ]);
    expect(Array.from(falhas[3].querySelectorAll('td')).map(texto)).toEqual([
      '09/09/2026',
      'V-20260909-023',
      '104 · turno B · ida',
      '◷Atraso de 39 min',
      'Chuva forte',
      'R$ 150,00',
      '',
    ]);
    expect(texto(falhas[0].querySelector('td'))).toBe('02/09/2026');
    expect(texto(falhas[10].querySelector('td'))).toBe('30/09/2026');
    expect(tela.querySelectorAll('.abonavel')).toHaveLength(1);
    expect(texto(falhas[10].querySelector('.abonavel'))).toBe('pode ser abonada');
    // 026b: em conferência, só a linha que pode ser abonada tem o botão.
    expect(falhas.map((f) => !!f.querySelector('.botao-abonar'))).toEqual([
      ...Array(10).fill(false),
      true,
    ]);

    expect(texto(tela.querySelector('.historico li'))).toBe(
      '01/10/2026 08:00 sistema — Medição gerada a partir das viagens do mês',
    );

    const v010 = falhas[2].querySelector('a')!;
    expect(texto(v010)).toBe('V-20260908-010');
    expect(texto(falhas[2])).toContain('Não realizada');
    expect(texto(falhas[2])).toContain('Quebra do veículo sem reserva disponível a tempo');
    v010.click();
    await atualizar();
    expect(url()).toBe('/viagens/v3');
  });

  it('CA-3: CT-2025-009 faturada, 3 itens e sem falha; CT-2025-002 com 3 falhas "sem glosa no contrato"', async () => {
    await abrir('/financeiro/medicoes/m4');
    http.expectOne('/api/medicoes/m4').flush(DETALHE_009);
    await atualizar();
    expect(texto(tela.querySelector('.cabecalho-medicao .selo-medicao'))).toBe(
      '✓Faturada · NF 1.284',
    );
    expect(tela.querySelectorAll('.itens li:not(.total-a-faturar)')).toHaveLength(3);
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma viagem com falha neste mês.');

    await harness.navigateByUrl('/financeiro/medicoes/m2');
    await atualizar();
    http.expectOne('/api/medicoes/m2').flush(DETALHE_002);
    await atualizar();
    const falhas = linhas();
    expect(falhas).toHaveLength(3);
    expect(falhas.map((f) => texto(f.querySelector('td.num')))).toEqual([
      'sem glosa no contrato',
      'sem glosa no contrato',
      'sem glosa no contrato',
    ]);
    expect(texto(tela.querySelector('.resumo-do-contrato'))).toContain('sem glosa no contrato');
  });

  it('CA-4: tráfego vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/financeiro/medicoes', 'trafego');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/medicoes');

    await harness.navigateByUrl('/financeiro/medicoes/m1');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/medicoes/m1');
  });

  it('CA-4: o administrativo vê a lista', async () => {
    await abrir('/financeiro/medicoes', 'administrativo');
    lista().flush(LISTA);
    await atualizar();
    expect(contratos()).toHaveLength(5);
  });

  it('CA-7: esqueleto enquanto carrega; erro com "Tentar de novo" na lista e no detalhe', async () => {
    await abrir('/financeiro/medicoes');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    lista().flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as medições.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    lista().flush(LISTA);
    await atualizar();
    expect(contratos()).toHaveLength(5);

    await harness.navigateByUrl('/financeiro/medicoes/m1');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/medicoes/m1').flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a medição.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/medicoes/m1').flush(DETALHE_007);
    await atualizar();
    expect(linhas()).toHaveLength(11);
  });
});
