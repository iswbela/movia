import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  Conta,
  PainelDeContas,
  Situacao,
  diasEntre,
  saldoDiaADia,
  somarDias,
  textoDaSituacao,
} from './conta';
import { milReais } from './grafico-do-saldo';
import { TelaDeContas } from './tela-de-contas';

const HOJE = '2026-10-06';

function cr(
  numero: string,
  cliente: string,
  descricao: string,
  valor: number,
  vencimento: string,
  situacao: Situacao,
  quitadaEm: string | null = null,
): Conta {
  return {
    id: numero,
    numero,
    vencimento,
    cliente,
    descricao,
    categoria: null,
    valor,
    quitadaEm,
    situacao,
  };
}

function cp(
  numero: string,
  descricao: string,
  categoria: string,
  valor: number,
  vencimento: string,
  situacao: Situacao,
  quitadaEm: string | null = null,
): Conta {
  return {
    id: numero,
    numero,
    vencimento,
    cliente: null,
    descricao,
    categoria,
    valor,
    quitadaEm,
    situacao,
  };
}

const ATLAS = 'Atlas Log — Centro de Distribuição';

/** A massa da IML com D = 06/10/2026 (PROMPT-DESIGN §11, Contas), na ordem da API. */
const PAINEL: PainelDeContas = {
  hoje: HOJE,
  resumo: {
    aReceber: 410618,
    emAtraso: 24200,
    aPagar: 303230,
    saldo: { data: HOJE, valor: 248400, observacao: 'Saldo consolidado das contas (fictício)' },
    saldoPrevisto: 355788,
  },
  receber: [
    cr('CR-1282', ATLAS, 'NF 1.282 — medição ago/2026', 24200, '2026-09-30', 'em_atraso'),
    cr(
      'CR-1279',
      'Mineração Pedra Alta',
      'NF 1.279 — medição ago/2026',
      233730,
      '2026-10-10',
      'a_vencer',
    ),
    cr(
      'CR-1283',
      'Hospital Vida Plena',
      'NF 1.283 — medição ago/2026',
      22680,
      '2026-10-12',
      'a_vencer',
    ),
    cr(
      'CR-1280',
      'Metalúrgica Ferrovale',
      'NF 1.280 — medição ago/2026',
      84048,
      '2026-10-15',
      'a_vencer',
    ),
    cr(
      'CR-1281',
      'Laticínios Vertente',
      'NF 1.281 — medição ago/2026',
      45580,
      '2026-10-20',
      'a_vencer',
    ),
    cr('CR-1284', ATLAS, 'NF 1.284 — medição set/2026', 24580, '2026-10-31', 'a_vencer'),
    cr(
      'CR-1276',
      'Mineração Pedra Alta',
      'NF 1.276 — medição jul/2026',
      236460,
      '2026-09-10',
      'quitada',
      '2026-09-10',
    ),
  ],
  pagar: [
    cp(
      'CP-0901',
      'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)',
      'Pessoal',
      143900,
      '2026-10-07',
      'a_vencer',
    ),
    cp('CP-0902', 'FGTS — setembro', 'Encargos', 13700, '2026-10-07', 'a_vencer'),
    cp(
      'CP-0903',
      'Distribuidora de diesel (fictícia)',
      'Combustível',
      59800,
      '2026-10-08',
      'a_vencer',
    ),
    cp(
      'CP-0904',
      'Rastreamento — mensalidade 18 veículos',
      'Frota',
      1620,
      '2026-10-10',
      'a_vencer',
    ),
    cp(
      'CP-0905',
      'Escritório de contabilidade (fictício)',
      'Administrativo',
      2800,
      '2026-10-10',
      'a_vencer',
    ),
    cp(
      'CP-0906',
      'Financiamento ônibus 1010 — parcela 14/48',
      'Frota',
      9870,
      '2026-10-15',
      'a_vencer',
    ),
    cp('CP-0907', 'INSS — setembro', 'Encargos', 42600, '2026-10-20', 'a_vencer'),
    cp('CP-0908', 'Seguro da frota — parcela 7/12', 'Frota', 12300, '2026-10-20', 'a_vencer'),
    cp(
      'CP-0909',
      'Oficina Diesel Forte (fictícia) — OS-0231 e OS-0236',
      'Manutenção',
      2840,
      '2026-10-25',
      'a_vencer',
    ),
    cp('CP-0910', 'Pneus — 6 unidades (fictício)', 'Manutenção', 13800, '2026-10-30', 'a_vencer'),
    cp(
      'CP-0895',
      'Distribuidora de diesel (fictícia)',
      'Combustível',
      61950,
      '2026-09-23',
      'quitada',
      '2026-09-23',
    ),
  ],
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

describe('Situação das contas (demanda 027, RN-2 e CA-3)', () => {
  it('escreve "vencida há N dias", "vence hoje", "vence amanhã", "vence em N dias" e a quitação', () => {
    const c = PAINEL.receber[0];
    expect(diasEntre('2026-10-06', '2026-10-31')).toBe(25);
    expect(textoDaSituacao(c, HOJE, 'receber')).toBe('vencida há 6 dias');
    expect(textoDaSituacao({ ...c, vencimento: '2026-10-05' }, HOJE, 'receber')).toBe(
      'vencida há 1 dia',
    );
    expect(textoDaSituacao({ ...c, vencimento: HOJE, situacao: 'a_vencer' }, HOJE, 'receber')).toBe(
      'vence hoje',
    );
    expect(textoDaSituacao(PAINEL.pagar[0], HOJE, 'pagar')).toBe('vence amanhã');
    expect(textoDaSituacao(PAINEL.receber[1], HOJE, 'receber')).toBe('vence em 4 dias');
    expect(textoDaSituacao(PAINEL.receber[6], HOJE, 'receber')).toBe('recebida em 10/09/2026');
    expect(textoDaSituacao(PAINEL.pagar[10], HOJE, 'pagar')).toBe('paga em 23/09/2026');
    // CA-3: com D = 07/10/2026 o seed desloca as datas, e os textos continuam os mesmos.
    expect(textoDaSituacao({ ...c, vencimento: '2026-10-01' }, '2026-10-07', 'receber')).toBe(
      'vencida há 6 dias',
    );
    expect(
      textoDaSituacao({ ...PAINEL.pagar[0], vencimento: '2026-10-08' }, '2026-10-07', 'pagar'),
    ).toBe('vence amanhã');
  });
});

describe('Saldo previsto dia a dia (PROMPT-DESIGN B2)', () => {
  it('parte do saldo de hoje, muda no dia de cada vencimento a vencer e termina no saldo previsto', () => {
    const dias = saldoDiaADia(PAINEL)!;
    expect(dias).toHaveLength(31);
    expect(dias[0]).toEqual({ data: '2026-10-06', saldo: 248400 });
    // 07/10: folha e FGTS; 08/10: diesel, o menor saldo da janela.
    expect(dias[1]).toEqual({ data: '2026-10-07', saldo: 90800 });
    expect(dias[2]).toEqual({ data: '2026-10-08', saldo: 31000 });
    expect(Math.min(...dias.map((d) => d.saldo))).toBe(31000);
    // 10/10: entra a NF 1.279 e saem o rastreamento e a contabilidade.
    expect(dias[4].saldo).toBe(260310);
    // O em atraso (NF 1.282) fica de fora, como no saldo previsto do resumo (RN-3).
    expect(dias[30]).toEqual({ data: '2026-11-05', saldo: PAINEL.resumo.saldoPrevisto });
  });

  it('sem saldo informado não há gráfico; datas e valores do eixo', () => {
    expect(
      saldoDiaADia({ ...PAINEL, resumo: { ...PAINEL.resumo, saldo: null, saldoPrevisto: null } }),
    ).toBeNull();
    expect(somarDias('2026-10-30', 3)).toBe('2026-11-02');
    expect(milReais(250000)).toBe('R$ 250 mil');
    expect(milReais(-50000)).toBe('−R$ 50 mil');
  });
});

describe('Contas (demanda 027)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'financeiro/contas', component: TelaDeContas }]),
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

  const grupo = (situacao: Situacao) =>
    tela.querySelector<HTMLDetailsElement>(`details[data-situacao="${situacao}"]`);
  const numeros = (situacao: Situacao) =>
    Array.from(grupo(situacao)?.querySelectorAll('tbody tr') ?? []).map((l) =>
      l.getAttribute('data-numero'),
    );
  /** Cada número do resumo, com as partes separadas por espaço. */
  const resumo = () =>
    Array.from(tela.querySelectorAll('.numero-conta')).map((n) =>
      Array.from(n.children).map(texto).join(' '),
    );
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;

  afterEach(() => http.verify());

  it('CA-1: o resumo, a aba A receber com Em atraso, A vencer na ordem e Recebidas recolhido', async () => {
    await abrir('/financeiro/contas');
    http.expectOne('/api/contas').flush(PAINEL);
    await atualizar();

    expect(texto(tela.querySelector('h1'))).toBe('Contas a pagar e a receber');
    expect(resumo()).toEqual([
      'A receber R$ 410.618,00 + R$ 24.200,00 em atraso',
      'A pagar R$ 303.230,00',
      'Saldo hoje R$ 248.400,00 Saldo consolidado das contas (fictício)',
      'Saldo previsto R$ 355.788,00 se tudo for pago e recebido',
    ]);
    expect(tela.querySelector('.nota.atraso')).not.toBeNull();

    // B2: o gráfico do saldo previsto dia a dia, com o menor saldo e o do último dia.
    const grafico = tela.querySelector('.saldo-diario')!;
    expect(texto(grafico.querySelector('h2'))).toBe('Saldo previsto dia a dia');
    expect(grafico.querySelector('svg')!.getAttribute('aria-label')).toBe(
      'Saldo previsto dia a dia: R$ 248.400,00 hoje, menor saldo R$ 31.000,00 em 08/10 e R$ 355.788,00 em 05/11.',
    );
    expect(texto(grafico.querySelector('.legenda-do-saldo'))).toBe(
      'Hoje R$ 248.400,00 · menor saldo R$ 31.000,00 em 08/10 · em 05/11 R$ 355.788,00',
    );
    expect(grafico.querySelectorAll('rect.dia')).toHaveLength(31);
    expect(texto(grafico.querySelectorAll('rect.dia title')[2])).toBe('08/10: R$ 31.000,00');
    expect(Array.from(grafico.querySelectorAll('text.eixo')).map(texto)).toContain('hoje');

    expect(texto(tela.querySelector('[role="tab"][aria-selected="true"]'))).toBe('A receber');

    expect(Array.from(tela.querySelectorAll('details')).map((d) => d.dataset['situacao'])).toEqual([
      'em_atraso',
      'a_vencer',
      'quitada',
    ]);
    expect(Array.from(grupo('em_atraso')!.querySelectorAll('thead th')).map(texto)).toEqual([
      'Vencimento',
      'Cliente',
      'Descrição',
      'Valor',
      'Situação',
    ]);
    expect(Array.from(grupo('em_atraso')!.querySelectorAll('tbody td')).map(texto)).toEqual([
      '30/09/2026',
      ATLAS,
      'NF 1.282 — medição ago/2026',
      'R$ 24.200,00',
      'vencida há 6 dias',
    ]);
    expect(numeros('a_vencer')).toEqual(['CR-1279', 'CR-1283', 'CR-1280', 'CR-1281', 'CR-1284']);
    expect(texto(grupo('a_vencer')!.querySelector('tbody td:last-child'))).toBe('vence em 4 dias');
    expect(grupo('quitada')!.open).toBe(false);
    expect(texto(grupo('quitada')!.querySelector('summary'))).toBe(
      'Recebidas nos últimos 30 dias 1 conta · R$ 236.460,00',
    );
    expect(texto(grupo('quitada')!.querySelector('tbody td:last-child'))).toBe(
      'recebida em 10/09/2026',
    );
  });

  it('CA-2: A pagar com 10 a vencer, nenhuma em atraso e o diesel pago; Categoria "Frota" com chip', async () => {
    await abrir('/financeiro/contas');
    http.expectOne('/api/contas').flush(PAINEL);
    await atualizar();

    botao('A pagar').click();
    await atualizar();
    expect(url()).toBe('/financeiro/contas?aba=pagar');
    expect(grupo('em_atraso')).toBeNull();
    const aVencer = numeros('a_vencer');
    expect(aVencer).toHaveLength(10);
    expect(Array.from(grupo('a_vencer')!.querySelectorAll('thead th')).map(texto)).toEqual([
      'Vencimento',
      'Descrição',
      'Categoria',
      'Valor',
      'Situação',
    ]);
    const linhas = grupo('a_vencer')!.querySelectorAll('tbody tr');
    expect(Array.from(linhas[0].querySelectorAll('td')).map(texto)).toEqual([
      '07/10/2026',
      'Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)',
      'Pessoal',
      'R$ 143.900,00',
      'vence amanhã',
    ]);
    expect(texto(linhas[9].querySelector('.descricao'))).toBe('Pneus — 6 unidades (fictício)');
    expect(texto(linhas[9].querySelector('.num'))).toBe('R$ 13.800,00');
    expect(texto(linhas[9].querySelector('.data'))).toBe('30/10/2026');
    expect(numeros('quitada')).toEqual(['CP-0895']);
    expect(texto(grupo('quitada')!.querySelector('summary'))).toContain(
      'Pagas nos últimos 30 dias',
    );

    await harness.navigateByUrl('/financeiro/contas?aba=pagar&categoria=Frota');
    await atualizar();
    expect(numeros('a_vencer')).toEqual(['CP-0904', 'CP-0906', 'CP-0908']);
    expect(grupo('quitada')).toBeNull();
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Categoria: Frota×');
    expect(texto(tela.querySelector('.titulo-da-tabela .total'))).toBe('3 contas · R$ 23.790,00');

    botao('Limpar filtros').click();
    await atualizar();
    expect(url()).toBe('/financeiro/contas?aba=pagar');
    expect(numeros('a_vencer')).toHaveLength(10);
  });

  it('CA-6: "em atraso" do cartão abre A receber só com a NF 1.282', async () => {
    await abrir('/financeiro/contas?aba=receber&situacao=em_atraso');
    http.expectOne('/api/contas').flush(PAINEL);
    await atualizar();
    expect(numeros('em_atraso')).toEqual(['CR-1282']);
    expect(tela.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Situação: Em atraso×');
  });

  it('aba vazia e empresa sem saldo: "Nenhuma conta…" e "Saldo não informado", sem saldo previsto [HIPÓTESE]', async () => {
    await abrir('/financeiro/contas?aba=pagar');
    http.expectOne('/api/contas').flush({
      hoje: HOJE,
      resumo: { aReceber: 0, emAtraso: 0, aPagar: 0, saldo: null, saldoPrevisto: null },
      receber: [],
      pagar: [],
    });
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe(
      'Nenhuma conta a pagar nos próximos 30 dias.',
    );
    expect(resumo()).toEqual([
      'A receber R$ 0,00',
      'A pagar R$ 0,00',
      'Saldo hoje Saldo não informado',
    ]);
    expect(tela.querySelector('.saldo-diario')).toBeNull();
    botao('A receber').click();
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe(
      'Nenhuma conta a receber nos próximos 30 dias.',
    );
  });

  it('CA-4: tráfego vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/financeiro/contas', 'trafego');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/contas');
  });

  it('CA-4: o administrativo vê a tela', async () => {
    await abrir('/financeiro/contas', 'administrativo');
    http.expectOne('/api/contas').flush(PAINEL);
    await atualizar();
    expect(numeros('a_vencer')).toHaveLength(5);
  });

  it('CA-7: esqueleto enquanto carrega; erro com "Tentar de novo"', async () => {
    await abrir('/financeiro/contas');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/contas').flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as contas.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/contas').flush(PAINEL);
    await atualizar();
    expect(numeros('a_vencer')).toHaveLength(5);
  });
});
