import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  FalhaDoCliente,
  LinhaDoCliente,
  Relatorio,
  larguraDaBarra,
  mesesDoSeletor,
  rotuloDoMes,
} from './relatorio';
import { Relatorios } from './relatorios';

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

/** Setembro da massa (029, CA-1 e CA-2). */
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
  motivos: [
    { motivo: 'Trânsito intenso', atrasos: 4, naoRealizadas: 0, total: 4 },
    { motivo: 'Chuva forte', atrasos: 3, naoRealizadas: 0, total: 3 },
    { motivo: 'Acidente na via', atrasos: 2, naoRealizadas: 0, total: 2 },
    {
      motivo: 'Quebra do veículo sem reserva disponível a tempo',
      atrasos: 0,
      naoRealizadas: 2,
      total: 2,
    },
    { motivo: 'Pneu furado na saída da garagem', atrasos: 0, naoRealizadas: 1, total: 1 },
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
  motivos: [{ motivo: 'Sem motivo registrado', atrasos: 2, naoRealizadas: 0, total: 2 }],
};

const VAZIO: Relatorio = {
  mes: '2026-03',
  mesAtual: '2026-10',
  resumo: { previstas: 0, realizadas: 0, naoRealizadas: 0, atrasos: 0, pontualidade: null },
  clientes: [],
  semCliente: [],
  motivos: [],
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

describe('Funções do relatório (029)', () => {
  it('barra no eixo de 97% a 100%, e o seletor com o mês atual "até hoje"', () => {
    expect(larguraDaBarra(98.8)).toBe(60);
    expect(larguraDaBarra(100)).toBe(100);
    expect(larguraDaBarra(96)).toBe(0);
    expect(larguraDaBarra(null)).toBe(0);
    expect(mesesDoSeletor('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
    expect(rotuloDoMes('2026-10', '2026-10')).toBe('outubro (até hoje)');
    expect(rotuloDoMes('2026-09', '2026-10')).toBe('setembro de 2026');
  });
});

describe('Relatórios (demanda 029)', () => {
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
  const linhas = () => Array.from(tela.querySelectorAll('.tabela-relatorio tbody tr'));
  const url = () => decodeURIComponent(TestBed.inject(Router).url);

  afterEach(() => http.verify());

  it('CA-1: setembro aberto, com o resumo e as 5 linhas na ordem da API', async () => {
    await abrir('/relatorios');
    pedido().flush(SETEMBRO);
    await atualizar();

    expect(texto(tela.querySelector('h1'))).toBe('Relatórios');
    expect(texto(tela.querySelector('.subtitulo'))).toBe('Como foi a operação em setembro');
    const select = tela.querySelector<HTMLSelectElement>('.mes select')!;
    expect(select.selectedOptions[0].textContent!.trim()).toBe('setembro de 2026');
    expect(Array.from(select.options).map((o) => o.textContent!.trim())[0]).toBe(
      'outubro (até hoje)',
    );
    expect(Array.from(tela.querySelectorAll('.indicador .valor')).map(texto)).toEqual([
      '1.379 / 1.384',
      '5',
      '13',
      '99,1%',
    ]);
    expect(linhas().map((l) => Array.from(l.querySelectorAll('td')).map(texto))).toEqual([
      ['Atlas Log — Centro de Distribuição', 'CT-2025-009', '84 / 84', '0', '0', '100,0%', '0'],
      ['Hospital Vida Plena', 'CT-2026-001', '120 / 120', '0', '1', '99,2%', '0'],
      ['Laticínios Vertente', 'CT-2025-002', '207 / 208', '1', '2', '99,0%', '0'],
      ['Mineração Pedra Alta', 'CT-2024-007', '716 / 720', '4', '7', '99,0%', '0'],
      ['Metalúrgica Ferrovale', 'CT-2023-011', '252 / 252', '0', '3', '98,8%', '0'],
    ]);
  });

  it('cartão "Pontualidade por contrato" separado, com a barra no eixo de 97% a 100% e as marcas embaixo', async () => {
    await abrir('/relatorios');
    pedido().flush(SETEMBRO);
    await atualizar();

    const cartao = tela.querySelector('.pontualidade-por-contrato')!;
    expect(texto(cartao.querySelector('h2'))).toBe('Pontualidade por contrato');
    const itens = Array.from(cartao.querySelectorAll('.lista-de-pontualidade li'));
    expect(itens.map((i) => texto(i.querySelector('.motivo')))).toEqual([
      'Atlas Log — Centro de Distribuição · 0 atrasos100,0%',
      'Hospital Vida Plena · 1 atraso99,2%',
      'Laticínios Vertente · 2 atrasos99,0%',
      'Mineração Pedra Alta · 7 atrasos99,0%',
      'Metalúrgica Ferrovale · 3 atrasos98,8%',
    ]);
    const barra = itens[4].querySelector<HTMLElement>('.barra-pontualidade span')!;
    expect(barra.style.width).toBe('60%');
    const marcas = Array.from(cartao.querySelectorAll<HTMLElement>('.eixo span'));
    expect(marcas.map(texto)).toEqual(['97%', '98%', '99%', '100%']);
    expect(marcas.map((m) => m.style.left)).toEqual(['0%', '33.3%', '66.7%', '100%']);
    // Na tabela por cliente a pontualidade fica só em número.
    expect(tela.querySelector('.tabela-relatorio .barra-pontualidade')).toBeNull();
  });

  it('CA-2: quadro por motivo e o painel da Ferrovale com 3 atrasos e sem ocorrência', async () => {
    await abrir('/relatorios?mes=2026-09');
    pedido('2026-09').flush(SETEMBRO);
    await atualizar();

    expect(texto(tela.querySelector('.motivos .apoio'))).toBe('12 falhas em setembro, por motivo');
    // A legenda diz "acima da tolerância": a tolerância varia por contrato (10 ou 15 min).
    expect(Array.from(tela.querySelectorAll('.motivos .legenda > span')).map(texto)).toEqual([
      'Atraso acima da tolerância · 13',
      'Não realizada · 5',
    ]);
    const motivos = Array.from(tela.querySelectorAll('.lista-de-motivos .motivo')).map(texto);
    expect(motivos.slice(0, 2)).toEqual(['Trânsito intenso4', 'Chuva forte3']);

    (linhas()[4] as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/relatorios?mes=2026-09&cliente=ferrovale');
    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('h2'))).toBe('Metalúrgica Ferrovale');
    const falhas = Array.from(painel.querySelectorAll('.falhas tbody tr'));
    expect(falhas.map((f) => texto(f.querySelector('.data')))).toEqual(['16/09', '18/09', '28/09']);
    expect(falhas[0].querySelector('a')!.getAttribute('href')).toBe('/viagens/v-007-2026-09-16');
    expect(texto(falhas[0])).toContain('Atraso de 22 min');
    expect(texto(painel)).toContain('Nenhuma ocorrência registrada neste mês.');

    painel.querySelector<HTMLButtonElement>('.fechar')!.click();
    await atualizar();
    expect(url()).toBe('/relatorios?mes=2026-09');
    expect(tela.querySelector('.painel')).toBeNull();
  });

  it('CA-3: outubro (até hoje), com a OC do cliente e a linha "Sem cliente"', async () => {
    await abrir('/relatorios?mes=2026-10&cliente=sem-cliente');
    pedido('2026-10').flush(OUTUBRO);
    await atualizar();

    expect(texto(tela.querySelector('.subtitulo'))).toBe(
      'Como foi a operação em outubro (até hoje)',
    );
    expect(texto(linhas()[1].querySelector('.cliente'))).toBe(
      'Sem cliente (garagem ou sem viagem)',
    );
    expect(texto(linhas()[1].querySelector('td:last-child'))).toBe('3');
    const painel = tela.querySelector('.painel')!;
    expect(Array.from(painel.querySelectorAll('.ocorrencias a')).map(texto)).toEqual([
      'OC-0403',
      'OC-0402',
      'OC-0401',
    ]);
    expect(painel.querySelector('.ocorrencias a')!.getAttribute('href')).toBe('/ocorrencias/oc3');
  });

  it('CA-3: trocar o mês no seletor muda o endereço e carrega de novo', async () => {
    await abrir('/relatorios');
    pedido().flush(SETEMBRO);
    await atualizar();

    const select = tela.querySelector<HTMLSelectElement>('.mes select')!;
    select.value = '2026-10';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    expect(url()).toBe('/relatorios?mes=2026-10');
    pedido('2026-10').flush(OUTUBRO);
    await atualizar();
    expect(linhas().map((l) => texto(l.querySelector('.cliente')))).toEqual([
      'Mineração Pedra Alta',
      'Sem cliente (garagem ou sem viagem)',
    ]);
  });

  it('CA-7: esqueleto enquanto carrega, erro com "Tentar de novo" e mês sem viagens', async () => {
    await abrir('/relatorios?mes=2026-03');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);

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
    expect(texto(tela.querySelector('[role="status"]'))).toBe('Nenhuma viagem neste mês.');
    expect(tela.querySelector('.tabela-relatorio')).toBeNull();
  });

  it('CA-5: a manutenção vê "Acesso não autorizado" e não chama a API', async () => {
    await abrir('/relatorios', 'manutencao');
    await atualizar();
    expect(texto(tela)).toContain('Acesso não autorizado');
    http.expectNone('/api/relatorios');
  });
});
