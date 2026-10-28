import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../app.routes';
import { SessaoService } from '../nucleo/sessao';
import { CAIXA, PAINEL } from './financeiro-de-teste';
import {
  Premissas,
  TextosDasPremissas,
  comoCobra,
  campoInvalido,
  campoMudado,
  estimar,
  itensDoPrejuizo,
  lerNumero,
  premissasDaTela,
  subtitulo,
  textosDe,
  vistaDaRentabilidade,
} from './rentabilidade';
import {
  GAVETA_ATLAS,
  GAVETA_PEDRA_ALTA,
  GAVETA_VIDA_PLENA,
  PREMISSAS_DE_SETEMBRO,
  RENTABILIDADE,
  SEM_CUSTOS,
} from './rentabilidade-de-teste';
import { TelaDoFinanceiro } from './tela-do-financeiro';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const REF = PREMISSAS_DE_SETEMBRO;

function com(mudanca: Partial<TextosDasPremissas>): Premissas {
  return premissasDaTela({ ...textosDe(REF), ...mudanca }, REF);
}

/** Cada linha como [contrato, receita, custo, resultado, margem, leitura]. */
function tabela(p: Premissas) {
  return vistaDaRentabilidade(RENTABILIDADE, p).linhas.map((l) => [
    `${l.cliente} · ${l.numeroEModelo}`,
    l.receita,
    l.custo,
    l.resultado,
    l.margem,
    l.leitura.texto,
  ]);
}

const CA1 = [
  [
    'Mineração Pedra Alta · CT-2024-007 · fixo por veículo',
    'R$ 233.020',
    '≈ R$ 212.637',
    '≈ +R$ 20.383',
    '≈ 8,7%',
    'margem apertada',
  ],
  [
    'Metalúrgica Ferrovale · CT-2023-011 · por km',
    'R$ 85.680',
    '≈ R$ 79.449',
    '≈ +R$ 6.231',
    '≈ 7,3%',
    'margem apertada',
  ],
  [
    'Laticínios Vertente · CT-2025-002 · por viagem',
    'R$ 44.935',
    '≈ R$ 39.886',
    '≈ +R$ 5.049',
    '≈ 11,2%',
    'parece rentável',
  ],
  [
    'Atlas Log · CT-2025-009 · fixo por veículo',
    'R$ 24.580',
    '≈ R$ 21.827',
    '≈ +R$ 2.753',
    '≈ 11,2%',
    'parece rentável',
  ],
  [
    'Hospital Vida Plena · CT-2026-001 · por viagem',
    'R$ 22.320',
    '≈ R$ 26.443',
    '≈ −R$ 4.123',
    '≈ −18,5%',
    'parece dar prejuízo',
  ],
];

const CA2 = [
  [
    'Mineração Pedra Alta · CT-2024-007 · fixo por veículo',
    'R$ 233.020',
    '≈ R$ 222.437',
    '≈ +R$ 10.583',
    '≈ 4,5%',
    'margem apertada',
  ],
  [
    'Metalúrgica Ferrovale · CT-2023-011 · por km',
    'R$ 85.680',
    '≈ R$ 83.649',
    '≈ +R$ 2.031',
    '≈ 2,4%',
    'margem apertada',
  ],
  [
    'Laticínios Vertente · CT-2025-002 · por viagem',
    'R$ 44.935',
    '≈ R$ 42.686',
    '≈ +R$ 2.249',
    '≈ 5,0%',
    'margem apertada',
  ],
  [
    'Atlas Log · CT-2025-009 · fixo por veículo',
    'R$ 24.580',
    '≈ R$ 23.227',
    '≈ +R$ 1.353',
    '≈ 5,5%',
    'margem apertada',
  ],
  [
    'Hospital Vida Plena · CT-2026-001 · por viagem',
    'R$ 22.320',
    '≈ R$ 29.243',
    '≈ −R$ 6.923',
    '≈ −31,0%',
    'parece dar prejuízo',
  ],
];

// ---------------------------------------------------------------------------------------------------------
// A conta (sem tela)
// ---------------------------------------------------------------------------------------------------------

describe('Rentabilidade: a conta (030c)', () => {
  it('CA-1 e RN-3: com as premissas de referência, o custo é o gravado; a tabela, o total e a legenda', () => {
    expect(tabela(REF)).toEqual(CA1);
    const v = vistaDaRentabilidade(RENTABILIDADE, REF);
    expect(v.total).toEqual({
      receita: 'R$ 410.535',
      custo: '≈ R$ 380.241',
      resultado: '≈ +R$ 30.294',
      margem: '≈ 7,4%',
      comAsDeReferencia: '',
    });
    expect(v.legenda).toEqual({ receita: 'R$ 233.020', custo: '≈ R$ 212.637' });
    expect(v.mudou).toBe(false);
    const pedra = estimar(RENTABILIDADE.contratos[0], REF, REF);
    expect(pedra.combustivel).toBeCloseTo(86229.79, 6);
    expect(pedra.manutencao).toBeCloseTo(21007.19, 6);
  });

  it('CA-2: "Por motorista" em 6.000 refaz todos os contratos e o total, com a margem de setembro ao lado', () => {
    const p = com({ motorista: '6.000' });
    expect(tabela(p)).toEqual(CA2);
    const v = vistaDaRentabilidade(RENTABILIDADE, p);
    expect(v.total).toEqual({
      receita: 'R$ 410.535',
      custo: '≈ R$ 401.241',
      resultado: '≈ +R$ 9.294',
      margem: '≈ 2,3%',
      comAsDeReferencia: 'com as premissas de setembro: ≈ 7,4%',
    });
    expect(v.mudou).toBe(true);
  });

  it('CA-3 e RN-6: "abc", "0", vazio e negativo são inválidos e usam a referência; "6,5", "6.5", "5.300" e "5300" valem', () => {
    for (const t of ['abc', '0', '', '  ', '-1', '6,19x']) expect(campoInvalido(t)).toBe(true);
    expect(lerNumero('6,5')).toBe(6.5);
    expect(lerNumero('6.5')).toBe(6.5);
    expect(lerNumero('5.300')).toBe(5300);
    expect(lerNumero('5300')).toBe(5300);
    expect(lerNumero('5.300,50')).toBe(5300.5);
    for (const t of ['abc', '0', '']) expect(tabela(com({ diesel: t }))).toEqual(CA1);
    expect(campoMudado('6,19', 6.19)).toBe(false);
    expect(campoMudado('6,5', 6.19)).toBe(true);
    expect(campoMudado('abc', 6.19)).toBe(false);
    expect(Object.values(textosDe(REF))).toEqual([
      '6,19',
      '2,6',
      '4,2',
      '7,5',
      '5.300',
      '0,58',
      '0,45',
      '0,38',
      '7.800',
      '4.900',
      '3.300',
    ]);
  });

  it('CA-5 e RN-8: um item por contrato com margem negativa, com as premissas da tela', () => {
    expect(itensDoPrejuizo(RENTABILIDADE, REF)).toEqual([
      {
        cor: 'cinza',
        estimativa: true,
        titulo: 'Hospital Vida Plena parece dar prejuízo',
        contexto:
          'Recebeu R$ 22.320 em setembro; o custo estimado é ≈ R$ 26.443 (4 motoristas para 1 van)',
        valor: '≈ −R$ 4.123',
        prazo: 'margem ≈ −18,5%',
        acao: 'Ver o contrato',
        destino: { tipo: 'contrato', contratoId: 'c5' },
      },
    ]);
    const [item] = itensDoPrejuizo(RENTABILIDADE, com({ motorista: '6000' }));
    expect(item.contexto).toContain('≈ R$ 29.243');
    expect(item.valor).toBe('≈ −R$ 6.923');
    expect(item.prazo).toBe('margem ≈ −31,0%');
    expect(itensDoPrejuizo(SEM_CUSTOS, null)).toEqual([]);
  });

  it('RN-10, CA-6 e CA-7: "Como cobra" por modelo', () => {
    const pedra = RENTABILIDADE.contratos[0];
    const atlas = RENTABILIDADE.contratos[3];
    expect(comoCobra(GAVETA_PEDRA_ALTA.cobranca, pedra.frota, 10)).toBe(
      '4 ônibus × R$ 58.500/mês · extra R$ 890 · desconto de R$ 650 por viagem não realizada e R$ 150 por atraso acima de 10 min',
    );
    expect(comoCobra(GAVETA_ATLAS.cobranca, atlas.frota, 15)).toBe(
      'Micro R$ 13.800 + van R$ 10.400 por mês · extra R$ 380',
    );
    expect(comoCobra(GAVETA_VIDA_PLENA.cobranca, [], 10)).toBe(
      'R$ 180 por viagem (extra também R$ 180)',
    );
    const vazia = { ...GAVETA_VIDA_PLENA.cobranca! };
    expect(comoCobra({ ...vazia, valorPorViagem: 215, valorViagemExtra: 250 }, [], 10)).toBe(
      'R$ 215 por viagem · extra R$ 250',
    );
    expect(
      comoCobra(
        {
          ...vazia,
          modelo: 'por_km',
          valorPorViagem: null,
          valorViagemExtra: null,
          valorPorKm: 13.6,
          minimoMensal: 80000,
        },
        [],
        10,
      ),
    ).toBe('R$ 13,60 por km em linha · mínimo de R$ 80.000/mês');
    // Sem glosa, o trecho do desconto some.
    expect(
      comoCobra(
        { ...GAVETA_PEDRA_ALTA.cobranca!, glosaViagemNaoRealizada: 0, glosaAtraso: 0 },
        pedra.frota,
        10,
      ),
    ).toBe('4 ônibus × R$ 58.500/mês · extra R$ 890');
  });

  it('RN-2: o subtítulo com um mês, com mais de um e sem custo', () => {
    expect(subtitulo(RENTABILIDADE)).toBe(
      'Setembro/2026, o único mês medido. A receita é real (medição); os custos são estimados a partir das premissas. Não é resultado contábil.',
    );
    expect(subtitulo({ ...RENTABILIDADE, mesesComCusto: 2 })).toContain(
      'Setembro/2026, o último mês medido.',
    );
    expect(subtitulo(SEM_CUSTOS)).toBe('Nenhum custo estimado ainda.');
  });
});

// ---------------------------------------------------------------------------------------------------------
// A tela
// ---------------------------------------------------------------------------------------------------------

@Component({ selector: 'mv-medicao-falsa', template: '<h1>Medição</h1>' })
class MedicaoFalsa {}

@Component({ selector: 'mv-viagem-falsa', template: '<h1>Viagem</h1>' })
class ViagemFalsa {}

/** Os textos do elemento separados por espaço (o Angular tira os espaços entre as tags). */
function texto(el: Element | null): string {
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
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

/** A rota de redirecionamento de verdade, do app.routes. */
function rotaAntigaDaRentabilidade(): Route {
  const casca = routes.find((r) => r.children?.some((c) => c.path === 'financeiro/rentabilidade'))!;
  return casca.children!.find((c) => c.path === 'financeiro/rentabilidade')!;
}

describe('Rentabilidade: a tela (030c)', () => {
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
          { path: 'financeiro/medicoes/:id', component: MedicaoFalsa },
          { path: 'viagens/:id', component: ViagemFalsa },
          rotaAntigaDaRentabilidade(),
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

  async function carregado(url = '/financeiro', rentabilidade = RENTABILIDADE) {
    await abrir(url);
    http.expectOne('/api/financeiro').flush(PAINEL);
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    http.expectOne('/api/rentabilidade').flush(rentabilidade);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const secao = () => tela.querySelector('#fin-rent')!;
  const linhas = () => Array.from(secao().querySelectorAll('.linha.contrato')).map(texto);
  const total = () => texto(secao().querySelector('.linha.total'));
  const campo = (chave: string) =>
    secao().querySelector<HTMLInputElement>(`input[data-premissa="${chave}"]`)!;
  const botao = (rotulo: string, raiz: Element = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo);
  const gaveta = () => tela.querySelector('[role="dialog"]');
  const itens = () => Array.from(tela.querySelectorAll('.atencao .item'));

  async function digitar(chave: string, valor: string) {
    const c = campo(chave);
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function abrirGaveta(numero: string) {
    const linha = Array.from(secao().querySelectorAll<HTMLElement>('.linha.contrato')).find((l) =>
      texto(l).includes(numero),
    )!;
    linha.click();
    await atualizar();
  }

  // Toda chamada fora das esperadas falha aqui: a tela não grava nada (CA-4).
  afterEach(() => http.verify());

  const LINHAS_CA1 = [
    'Mineração Pedra Alta CT-2024-007 · fixo por veículo R$ 233.020 ≈ R$ 212.637 ≈ +R$ 20.383 ≈ 8,7% margem apertada',
    'Metalúrgica Ferrovale CT-2023-011 · por km R$ 85.680 ≈ R$ 79.449 ≈ +R$ 6.231 ≈ 7,3% margem apertada',
    'Laticínios Vertente CT-2025-002 · por viagem R$ 44.935 ≈ R$ 39.886 ≈ +R$ 5.049 ≈ 11,2% parece rentável',
    'Atlas Log CT-2025-009 · fixo por veículo R$ 24.580 ≈ R$ 21.827 ≈ +R$ 2.753 ≈ 11,2% parece rentável',
    'Hospital Vida Plena CT-2026-001 · por viagem R$ 22.320 ≈ R$ 26.443 ≈ −R$ 4.123 ≈ −18,5% parece dar prejuízo',
  ];

  it('CA-1: título, selo, botão, subtítulo, legenda, as 5 linhas na ordem e o total', async () => {
    await carregado();
    expect(texto(secao().querySelector('.cabeca'))).toBe(
      'Os contratos parecem rentáveis? estimado Esconder premissas',
    );
    expect(texto(secao().querySelector('.subtitulo'))).toBe(
      'Setembro/2026, o único mês medido. A receita é real (medição); os custos são estimados a partir das premissas. Não é resultado contábil.',
    );
    expect(texto(secao().querySelector('.legenda'))).toBe(
      'R$ 233.020 dado real ≈ R$ 212.637 estimativa',
    );
    expect(texto(secao().querySelector('.linha.cabecalho'))).toBe(
      'Contrato Receita Custo Resultado Margem Leitura',
    );
    expect(linhas()).toEqual(LINHAS_CA1);
    expect(total()).toBe(
      'Todos os contratos faturado em setembro R$ 410.535 ≈ R$ 380.241 ≈ +R$ 30.294 ≈ 7,4%',
    );
    // A leitura em cor (RN-4) e a barra da margem a partir do meio, negativa em laranja.
    const leituras = Array.from(secao().querySelectorAll('.linha.contrato .leitura')).map((l) =>
      l.getAttribute('data-cor'),
    );
    expect(leituras).toEqual(['cinza', 'cinza', 'verde', 'verde', 'laranja']);
    const barras = Array.from(secao().querySelectorAll<HTMLElement>('.barra'));
    expect(barras[4].classList).toContain('negativa');
    // −18,5% vai do meio para a esquerda até quase o fim (o limite é ±20%).
    const largura = parseFloat(barras[4].style.width);
    expect(largura).toBeCloseTo(46.18, 1);
    expect(parseFloat(barras[4].style.left) + largura).toBeCloseTo(50, 6);
    expect(barras[0].style.left).toBe('50%');
  });

  it('CA-2: o painel aberto com os 11 campos; "Por motorista" em 6.000 muda tudo sem clicar; "Voltar" e recarregar voltam ao CA-1', async () => {
    await carregado();
    const painel = secao().querySelector('.premissas')!;
    expect(Array.from(painel.querySelectorAll('.grupo-titulo')).map(texto)).toEqual([
      'Diesel',
      'Consumo',
      'Motoristas',
      'Manutenção',
      'Seguro e desgaste',
    ]);
    expect(Array.from(painel.querySelectorAll('input')).map((i) => i.value)).toEqual([
      '6,19',
      '2,6',
      '4,2',
      '7,5',
      '5.300',
      '0,58',
      '0,45',
      '0,38',
      '7.800',
      '4.900',
      '3.300',
    ]);
    expect(texto(painel)).toContain(
      'Valores deduzidos dos custos estimados de setembro. As regras de rateio ainda precisam ser confirmadas.',
    );
    expect(botao('Voltar às premissas de setembro')).toBeUndefined();

    await digitar('motorista', '6.000');
    expect(campo('motorista').parentElement!.classList).toContain('mudado');
    expect(linhas()).toEqual([
      'Mineração Pedra Alta CT-2024-007 · fixo por veículo R$ 233.020 ≈ R$ 222.437 ≈ +R$ 10.583 ≈ 4,5% margem apertada',
      'Metalúrgica Ferrovale CT-2023-011 · por km R$ 85.680 ≈ R$ 83.649 ≈ +R$ 2.031 ≈ 2,4% margem apertada',
      'Laticínios Vertente CT-2025-002 · por viagem R$ 44.935 ≈ R$ 42.686 ≈ +R$ 2.249 ≈ 5,0% margem apertada',
      'Atlas Log CT-2025-009 · fixo por veículo R$ 24.580 ≈ R$ 23.227 ≈ +R$ 1.353 ≈ 5,5% margem apertada',
      'Hospital Vida Plena CT-2026-001 · por viagem R$ 22.320 ≈ R$ 29.243 ≈ −R$ 6.923 ≈ −31,0% parece dar prejuízo',
    ]);
    expect(total()).toBe(
      'Todos os contratos faturado em setembro R$ 410.535 ≈ R$ 401.241 ≈ +R$ 9.294 ≈ 2,3% com as premissas de setembro: ≈ 7,4%',
    );

    botao('Voltar às premissas de setembro')!.click();
    await atualizar();
    expect(linhas()).toEqual(LINHAS_CA1);
    expect(campo('motorista').value).toBe('5.300');
    expect(campo('motorista').parentElement!.classList).not.toContain('mudado');
    expect(botao('Voltar às premissas de setembro')).toBeUndefined();

    // Recarregar a página volta às de referência: nada foi guardado.
    await digitar('motorista', '6.000');
    harness.fixture.destroy();
    TestBed.resetTestingModule();
    await carregado();
    expect(campo('motorista').value).toBe('5.300');
    expect(linhas()).toEqual(LINHAS_CA1);
  });

  it('CA-3: "abc", "0" e vazio no preço do litro deixam a borda vermelha e os números do CA-1; "Esconder premissas" fecha o painel', async () => {
    await carregado();
    for (const valor of ['abc', '0', '']) {
      await digitar('diesel', valor);
      expect(campo('diesel').parentElement!.classList).toContain('invalido');
      expect(campo('diesel').getAttribute('aria-invalid')).toBe('true');
      expect(linhas()).toEqual(LINHAS_CA1);
      expect(botao('Voltar às premissas de setembro')).toBeUndefined();
    }
    botao('Esconder premissas', secao())!.click();
    await atualizar();
    expect(secao().querySelector('.premissas')).toBeNull();
    expect(botao('Premissas', secao())).toBeDefined();
    botao('Premissas', secao())!.click();
    await atualizar();
    expect(secao().querySelector('.premissas')).not.toBeNull();
  });

  it('CA-5: a atenção sobe para 5 e o último item é o do prejuízo; muda com a premissa; "Ver o contrato" abre a gaveta do CT-2026-001', async () => {
    await carregado();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('5');
    const ultimo = itens().at(-1)!;
    expect(texto(ultimo)).toBe(
      'Hospital Vida Plena parece dar prejuízo estimativa Recebeu R$ 22.320 em setembro; o custo estimado é ≈ R$ 26.443 (4 motoristas para 1 van) Ver o contrato ≈ −R$ 4.123 margem ≈ −18,5%',
    );
    expect(ultimo.classList).toContain('estimativa');

    await digitar('motorista', '6000');
    const mudado = texto(itens().at(-1)!);
    expect(mudado).toContain('≈ R$ 29.243');
    expect(mudado).toContain('≈ −R$ 6.923');
    expect(mudado).toContain('margem ≈ −31,0%');

    botao('Ver o contrato', itens().at(-1)!)!.click();
    await atualizar();
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    expect(texto(gaveta()!.querySelector('h3'))).toBe('Hospital Vida Plena');
  });

  it('CA-6: a gaveta do Hospital Vida Plena; uma viagem aberta por vez; Esc fecha', async () => {
    await carregado();
    await abrirGaveta('CT-2026-001');
    expect(gaveta()!.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    const g = gaveta()!;
    expect(texto(g.querySelector('.topo'))).toBe(
      'Contrato × Hospital Vida Plena CT-2026-001 · Transporte de plantonistas — 12x36, todos os dias R$ 22.320 em setembro parece dar prejuízo (estimativa)',
    );
    expect(texto(g.querySelector('.fatos'))).toBe(
      'Como cobra R$ 180 por viagem (extra também R$ 180) Vigência 01/02/2026 a 31/01/2027 Reajuste IPCA em 01/02 (próximo: 01/02/2027) Contato Enf. Cláudia Reis, Gestão de Pessoas',
    );
    expect(texto(g.querySelector('.operacao'))).toBe(
      'Operação de setembro medição · rascunho Abrir medição → Previstas 120 Realizadas 120 Não realizadas 0 Extras 4 No horário 99,2% Km em linha 1.240',
    );
    expect(texto(g.querySelector('.deixa'))).toBe(
      'Quanto deixa em setembro estimativa Recebe (medição, real) R$ 22.320 Diesel 1.612 km ÷ 7,5 km/L × R$ 6,19 ≈ R$ 1.330 Motoristas 4 alocados × R$ 5.300 ≈ R$ 21.200 Manutenção 1.612 km de van × custo por km ≈ R$ 613 Seguro e desgaste 1 van × valor por veículo ≈ R$ 3.300 Deixa ≈ −R$ 4.123 (−18,5%)',
    );
    expect(Array.from(g.querySelectorAll('.nota')).map(texto)).toEqual([
      'NF 1.283 — medição ago/2026 vence 12/10/2026 Vence em 6 dias R$ 22.680',
    ]);
    // 030d: as notas abrem a gaveta da conta.
    expect(g.querySelector('.nota')!.tagName).toBe('BUTTON');
    const falhas = Array.from(g.querySelectorAll('.falha'));
    expect(falhas.map(texto)).toEqual([
      '19/09 V-20260919-025 Linha 501 · turno Noturno · ida atraso 35 min ▸',
    ]);
    falhas[0].querySelector('button')!.click();
    await atualizar();
    expect(texto(g.querySelector('.falha-fatos'))).toBe(
      'Linha 501 · BH (Estação Central) → Hospital Vida Plena Turno e sentido Turno Noturno, ida O que houve Atraso de 35 min Motivo registrado Trânsito intenso Desconto na medição sem desconto neste contrato Horários, ônibus, motorista e km desta viagem estão no registro completo, na página Viagens .',
    );
    expect(texto(g.querySelector('.rastreador'))).toBe(
      'Com o rastreador (fase 2) ainda não disponível Quando o rastreador for integrado, cada viagem poderá mostrar também: · Rota percorrida no mapa · Pontos de parada e tempo parado · Freadas bruscas · Velocidade e deslocamento Nenhum desses dados existe hoje no sistema.',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();
    expect(gaveta()).toBeNull();
  });

  it('CA-6: o "×" e o clique fora também fecham', async () => {
    await carregado();
    await abrirGaveta('CT-2026-001');
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    (tela.querySelector('.veu') as HTMLElement).click();
    await atualizar();
    expect(gaveta()).toBeNull();
    await abrirGaveta('CT-2026-001');
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    (gaveta()!.querySelector('button[aria-label="Fechar"]') as HTMLButtonElement).click();
    await atualizar();
    expect(gaveta()).toBeNull();
  });

  it('CA-7: a gaveta da Pedra Alta (11 viagens, a de 30/09 com R$ 150 e o link para Viagens) e "Abrir medição →"', async () => {
    await carregado();
    await abrirGaveta('CT-2024-007');
    http.expectOne('/api/rentabilidade/contratos/c2').flush(GAVETA_PEDRA_ALTA);
    await atualizar();
    const g = gaveta()!;
    expect(texto(g.querySelector('.fatos'))).toContain(
      'Como cobra 4 ônibus × R$ 58.500/mês · extra R$ 890 · desconto de R$ 650 por viagem não realizada e R$ 150 por atraso acima de 10 min Vigência',
    );
    expect(texto(g.querySelector('.operacao'))).toBe(
      'Operação de setembro medição · em conferência Abrir medição → Previstas 720 Realizadas 716 Não realizadas 4 Extras 3 No horário 99,0% Km em linha 27.861',
    );
    const naoRealizadas = Array.from(g.querySelectorAll('.quadro'))[2];
    expect(naoRealizadas.querySelector('.quadro-valor')!.classList).toContain('laranja');
    expect(texto(g.querySelector('.deixa'))).toContain(
      'Diesel 36.219 km ÷ 2,6 km/L × R$ 6,19 ≈ R$ 86.230',
    );
    expect(texto(g.querySelector('.deixa'))).toContain('Deixa ≈ +R$ 20.383 (8,7%)');
    const falhas = Array.from(g.querySelectorAll('.falha'));
    expect(falhas).toHaveLength(11);
    expect(texto(falhas[0])).toBe(
      '02/09 V-20260902-028 Linha 103 · turno A · volta não realizada ▸',
    );
    expect(texto(falhas[10])).toContain('30/09 V-20260930-043');

    // Uma aberta por vez.
    falhas[0].querySelector('button')!.click();
    await atualizar();
    falhas[10].querySelector('button')!.click();
    await atualizar();
    expect(g.querySelectorAll('.falha-fatos')).toHaveLength(1);
    const aberta = g.querySelector('.falha-fatos')!;
    expect(texto(aberta)).toContain('Desconto na medição R$ 150');
    expect(aberta.querySelector('a')!.getAttribute('href')).toBe('/viagens/via-V-20260930-043');

    (g.querySelector('.abrir-medicao') as HTMLAnchorElement).click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/financeiro/medicoes/med-c2');
  });

  it('CA-7: a gaveta da Atlas Log, faturada, com as duas notas e sem falha', async () => {
    await carregado();
    await abrirGaveta('CT-2025-009');
    http.expectOne('/api/rentabilidade/contratos/c4').flush(GAVETA_ATLAS);
    await atualizar();
    const g = gaveta()!;
    expect(texto(g.querySelector('.fatos'))).toContain(
      'Como cobra Micro R$ 13.800 + van R$ 10.400 por mês · extra R$ 380 Vigência',
    );
    expect(texto(g.querySelector('.operacao'))).toContain('medição · faturada · NF 1.284');
    expect(texto(g.querySelector('.deixa'))).toContain(
      'Diesel 967 km ÷ 4,2 km/L + 967 km ÷ 7,5 km/L × R$ 6,19',
    );
    expect(
      Array.from(g.querySelectorAll('.nota')).map((n) => n.getAttribute('data-numero')),
    ).toEqual(['CR-1282', 'CR-1284']);
    expect(texto(g.querySelector('.nota[data-numero="CR-1282"] .status'))).toBe('Vencida');
    expect(texto(g.querySelector('.sem-falhas'))).toBe(
      'Nenhuma falha em setembro: 84 de 84 viagens, 100,0% no horário.',
    );
  });

  it('CA-8: /financeiro/rentabilidade abre /financeiro na seção da rentabilidade, e o link antigo não existe mais', async () => {
    const rolar = vi.fn();
    const tinhaProprio = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'scrollIntoView');
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      await carregado('/financeiro/rentabilidade');
      await new Promise((r) => setTimeout(r));
      expect(TestBed.inject(Router).url).toBe('/financeiro?ver=rentabilidade');
      expect(rolar).toHaveBeenCalled();
      expect(rolar.mock.contexts.some((el) => (el as HTMLElement).id === 'fin-rent')).toBe(true);
      expect(tela.textContent).not.toContain('Ver a rentabilidade de');
    } finally {
      // Sem o próprio, devolve o herdado; atribuir undefined esconderia o stub de outros testes.
      if (tinhaProprio) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('?ver=rentabilidade espera a rentabilidade chegar e ser desenhada antes de rolar', async () => {
    const rolar = vi.fn();
    const tinhaProprio = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'scrollIntoView');
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      await abrir('/financeiro?ver=rentabilidade');
      http.expectOne('/api/financeiro').flush(PAINEL);
      http.expectOne('/api/financeiro/caixa').flush(CAIXA);
      await atualizar();
      await new Promise((r) => setTimeout(r));
      expect(secao().querySelector('[aria-label="Carregando a rentabilidade"]')).not.toBeNull();
      expect(rolar).not.toHaveBeenCalled();

      http.expectOne('/api/rentabilidade').flush(RENTABILIDADE);
      await atualizar();
      await new Promise((r) => setTimeout(r));
      expect(rolar).toHaveBeenCalledTimes(1);
      const alvo = rolar.mock.contexts[0] as HTMLElement;
      expect(alvo.id).toBe('fin-rent');
      expect(alvo.querySelectorAll('.linha.contrato').length).toBeGreaterThan(0);
    } finally {
      // Sem o próprio, devolve o herdado; atribuir undefined esconderia o stub de outros testes.
      if (tinhaProprio) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('?ver=rentabilidade também rola quando a rentabilidade falha', async () => {
    const rolar = vi.fn();
    const tinhaProprio = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'scrollIntoView');
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      await abrir('/financeiro?ver=rentabilidade');
      http.expectOne('/api/financeiro').flush(PAINEL);
      http.expectOne('/api/financeiro/caixa').flush(CAIXA);
      http
        .expectOne('/api/rentabilidade')
        .flush(null, { status: 500, statusText: 'Internal Server Error' });
      await atualizar();
      await new Promise((r) => setTimeout(r));
      expect(rolar).toHaveBeenCalledTimes(1);
      expect((rolar.mock.contexts[0] as HTMLElement).id).toBe('fin-rent');
    } finally {
      // Sem o próprio, devolve o herdado; atribuir undefined esconderia o stub de outros testes.
      if (tinhaProprio) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('CA-9: tráfego, manutenção e cliente veem "Acesso não autorizado" e nada é pedido à API', async () => {
    for (const perfil of ['trafego', 'manutencao', 'cliente']) {
      TestBed.resetTestingModule();
      await abrir('/financeiro', perfil);
      await atualizar();
      expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
      http.expectNone('/api/rentabilidade');
    }
  });

  it('CA-11: esqueleto enquanto carrega; erro com "Tentar de novo" sem derrubar a tela; sem custos, "Nenhum custo estimado ainda."', async () => {
    await abrir('/financeiro');
    http.expectOne('/api/financeiro').flush(PAINEL);
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    await atualizar();
    expect(secao().querySelector('[aria-busy="true"]')).not.toBeNull();

    http.expectOne('/api/rentabilidade').flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(secao().querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a rentabilidade.',
    );
    expect(tela.querySelector('#fin-contas')).not.toBeNull();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('4');

    botao('Tentar de novo', secao())!.click();
    await atualizar();
    http.expectOne('/api/rentabilidade').flush(SEM_CUSTOS);
    await atualizar();
    expect(texto(secao())).toBe(
      'Os contratos parecem rentáveis? estimado Nenhum custo estimado ainda.',
    );
    expect(secao().querySelector('[role="table"], .premissas, .botao-premissas')).toBeNull();
  });

  it('CA-11: a gaveta mostra o esqueleto e o erro com "Tentar de novo"', async () => {
    await carregado();
    await abrirGaveta('CT-2026-001');
    expect(gaveta()!.querySelector('[aria-busy="true"]')).not.toBeNull();
    http
      .expectOne('/api/rentabilidade/contratos/c5')
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(gaveta()!.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o contrato.',
    );
    botao('Tentar de novo', gaveta()!)!.click();
    await atualizar();
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    expect(texto(gaveta()!.querySelector('h3'))).toBe('Hospital Vida Plena');
  });
});
