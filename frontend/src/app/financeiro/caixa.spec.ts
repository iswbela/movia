import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../app.routes';
import { SessaoService } from '../nucleo/sessao';
import { itemDoCaixa, minimo, projetar, vistaDoCaixa } from './caixa';
import { deContasParaFinanceiro } from './contas-antigas';
import { CAIXA, PAINEL, caixaDe } from './financeiro-de-teste';
import { TelaDoFinanceiro } from './tela-do-financeiro';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

// ---------------------------------------------------------------------------------------------------------
// A conta (sem tela)
// ---------------------------------------------------------------------------------------------------------

describe('Caixa projetado: a conta (030b)', () => {
  const saldos = (simulando = false) =>
    Object.fromEntries(projetar(CAIXA, simulando).map((d) => [d.data.slice(5), d.saldo]));

  it('CA-2: o saldo do fim de cada dia, os dias não citados repetem o anterior, e a escala vai até 400 mil', () => {
    const s = saldos();
    expect(s['10-06']).toBe(248400);
    expect(s['10-07']).toBe(90800);
    expect(s['10-08']).toBe(31000);
    for (const d of ['10-09', '10-10', '10-11', '10-12']) expect(s[d]).toBe(26580);
    expect(s['10-13']).toBe(282990);
    expect(s['10-14']).toBe(282990);
    expect(s['10-15']).toBe(357168);
    expect(s['10-20']).toBe(347848);
    expect(s['10-23']).toBe(345008);
    expect(s['10-30']).toBe(331208);
    for (const d of ['11-03', '11-04', '11-05']) expect(s[d]).toBe(355788);
    const v = vistaDoCaixa(CAIXA, false, null)!;
    expect(v.escala.map((t) => t.rotulo)).toEqual([
      'R$ 0',
      '100 mil',
      '200 mil',
      '300 mil',
      '400 mil',
    ]);
  });

  it('CA-1 e RN-6: o menor saldo "09 a 12/10"; num dia só, "09/10"', () => {
    expect(minimo(projetar(CAIXA, false)).quando).toBe('09 a 12/10');
    const umDia = caixaDe(1000, [
      ['2026-10-09', { ...CAIXA.dias[3].lancamentos[0], valor: 500 }],
      ['2026-10-10', { ...CAIXA.dias[7].lancamentos[0], valor: 100 }],
    ]);
    expect(minimo(projetar(umDia, false)).quando).toBe('09/10');
  });

  it('CA-3: colunas de feriado e de fim de semana, "feriado" no alto e a data a cada 7 dias', () => {
    const v = vistaDoCaixa(CAIXA, false, null)!;
    const col = (d: string) => v.colunas.find((c) => c.data === d)!;
    expect(col('2026-10-12').fundo).toBe('feriado');
    expect(col('2026-10-12').feriado).toBe(true);
    expect(col('2026-11-02').fundo).toBe('feriado');
    expect(col('2026-10-10').fundo).toBe('fim-de-semana');
    expect(col('2026-10-11').fundo).toBe('fim-de-semana');
    expect(col('2026-10-09').fundo).toBe('');
    expect(v.colunas.filter((c) => c.rotulo).map((c) => c.rotulo)).toEqual([
      '06/10',
      '13/10',
      '20/10',
      '27/10',
      '03/11',
    ]);
    expect(col('2026-10-07').dica).toBe('qua 07/10 · saldo R$ 90.800 · sai R$ 157.600');
    expect(col('2026-10-12').dica).toBe(
      'seg 12/10 · saldo R$ 26.580 · Feriado de N. Sra. Aparecida',
    );
    expect(col('2026-10-09').menor).toBe(true);
    expect(col('2026-10-13').menor).toBe(false);
  });

  it('CA-5: ligada, a simulação recalcula o menor saldo, o fim e as entradas', () => {
    const v = vistaDoCaixa(CAIXA, true, null)!;
    expect(v.menorQuando).toBe('09 a 12/10');
    expect(v.menor).toBe('R$ 50.780');
    expect(v.fim).toBe('R$ 379.988');
    expect(v.regra).toContain('entram R$ 434.818');
  });

  it('RN-11: sem feriado no meio, "deve entrar só em segunda"; sem conta deslocada, o texto geral; sem queda, nada', () => {
    const nf = CAIXA.dias[7].lancamentos[0]; // NF 1.279, vence sáb 10/10
    const semFeriado = caixaDe(1000, [
      ['2026-10-09', { ...CAIXA.dias[3].lancamentos[0], valor: 500 }],
      ['2026-10-12', { ...nf, vencimento: '2026-10-10' }],
    ]);
    // A lista de feriados vem da API: sem o de 12/10 no dia, não há ponte.
    semFeriado.dias[6] = { ...semFeriado.dias[6], feriado: null };
    expect(itemDoCaixa(semFeriado)!.contexto).toBe(
      'A NF 1.279 da Mineração Pedra Alta (R$ 233.730) vence no sábado, 10/10; deve entrar só em segunda, 12/10.',
    );
    const semDeslocada = caixaDe(1000, [
      ['2026-10-09', { ...CAIXA.dias[3].lancamentos[0], valor: 500 }],
    ]);
    expect(itemDoCaixa(semDeslocada)!.contexto).toBe(
      'O menor saldo dos próximos 30 dias, só com as contas já lançadas.',
    );
    expect(itemDoCaixa(semDeslocada)!.titulo).toBe('O caixa fica no mínimo de 09/10 a 05/11');
    expect(itemDoCaixa(caixaDe(1000, []))).toBeNull();
    expect(itemDoCaixa(caixaDe(null, []))).toBeNull();
  });

  it('CA-9 e RN-13: o endereço antigo de Contas vira o do Financeiro', () => {
    expect(deContasParaFinanceiro({ aba: 'receber', situacao: 'em_atraso' })).toEqual({
      aba: 'receber',
      periodo: 'ano',
      status: 'vencida',
    });
    expect(deContasParaFinanceiro({ situacao: 'a_vencer' })).toEqual({
      periodo: 'ano',
      status: 'aberta',
    });
    expect(
      deContasParaFinanceiro({ aba: 'pagar', situacao: 'quitada', categoria: 'Frota' }),
    ).toEqual({ aba: 'pagar', periodo: 'ano', status: 'quitada', categoria: 'Frota' });
    expect(deContasParaFinanceiro({})).toEqual({});
  });
});

// ---------------------------------------------------------------------------------------------------------
// A tela
// ---------------------------------------------------------------------------------------------------------

@Component({ template: '<h1>Medições</h1>' })
class MedicoesFalsa {}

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
function rotaAntigaDeContas(): Route {
  const casca = routes.find((r) => r.children?.some((c) => c.path === 'financeiro/contas'))!;
  return casca.children!.find((c) => c.path === 'financeiro/contas')!;
}

describe('Caixa projetado: a tela (030b)', () => {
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
          rotaAntigaDeContas(),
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

  async function carregado(url = '/financeiro', caixa = CAIXA) {
    await abrir(url);
    http.expectOne('/api/financeiro').flush(PAINEL);
    http.expectOne('/api/financeiro/caixa').flush(caixa);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const cartao = () => tela.querySelector('#fin-caixa')!;
  const numeros = () => Array.from(cartao().querySelectorAll('.numeros > div')).map(texto);
  const coluna = (data: string) =>
    Array.from(cartao().querySelectorAll<HTMLButtonElement>('.coluna')).find((b) =>
      b.title.includes(` ${data} `),
    )!;
  const dia = () => cartao().querySelector('.dia-escolhido')!;
  const linhas = () => Array.from(dia().querySelectorAll('.lancamento')).map(texto);
  const interruptor = () => cartao().querySelector<HTMLButtonElement>('[role="switch"]')!;

  // A rentabilidade (030c) tem a sua chamada e os seus testes (rentabilidade.spec.ts).
  afterEach(() => {
    http.match('/api/rentabilidade');
    http.verify();
  });

  it('CA-1: título, selo, janela e os três números', async () => {
    await carregado();
    expect(texto(cartao().querySelector('.cabeca'))).toBe(
      'Caixa projetado projeção próximos 30 dias · 06/10 a 05/11',
    );
    expect(numeros()).toEqual([
      'Hoje, nos bancos R$ 248.400',
      'Menor saldo · 09 a 12/10 R$ 26.580',
      'Em 05/11 R$ 355.788',
    ]);
    expect(cartao().querySelector('.numero.menor')!.textContent).toContain('R$ 26.580');
    expect(cartao().querySelectorAll('.coluna')).toHaveLength(31);
    expect(texto(cartao().querySelector('.legenda'))).toBe(
      'saldo no fim do dia menor saldo entradas saídas feriado',
    );
  });

  it('CA-3: "feriado" no alto de 12/10 e 02/11; fundos de feriado e de fim de semana', async () => {
    await carregado();
    const flags = Array.from(cartao().querySelectorAll('.feriados > span')).map(texto);
    expect(flags.filter(Boolean)).toEqual(['feriado', 'feriado']);
    expect(flags[6]).toBe('feriado');
    expect(flags[27]).toBe('feriado');
    expect(coluna('12/10').getAttribute('data-fundo')).toBe('feriado');
    expect(coluna('10/10').getAttribute('data-fundo')).toBe('fim-de-semana');
    expect(coluna('09/10').getAttribute('data-fundo')).toBeNull();
    expect(coluna('07/10').getAttribute('aria-label')).toBe(
      'qua 07/10 · saldo R$ 90.800 · sai R$ 157.600',
    );
  });

  it('CA-4: ao abrir, sex 09/10; clicar em 13/10, 12/10 e 10/10 troca a caixa do dia', async () => {
    await carregado();
    expect(texto(dia().querySelector('.dia-topo'))).toBe(
      'sex, 09/10 saldo projetado no fim do dia R$ 26.580',
    );
    expect(dia().querySelector('.dia-saldo.menor')).not.toBeNull();
    expect(linhas()).toEqual([
      '−R$ 1.620 Rastreamento — mensalidade 18 veículos · vence sáb 10/10, pago no dia útil anterior',
      '−R$ 2.800 Escritório de contabilidade (fictício) · vence sáb 10/10, pago no dia útil anterior',
    ]);

    coluna('13/10').click();
    await atualizar();
    expect(texto(dia().querySelector('.dia-topo'))).toBe(
      'ter, 13/10 saldo projetado no fim do dia R$ 282.990',
    );
    expect(dia().querySelector('.dia-saldo.menor')).toBeNull();
    expect(linhas()).toEqual([
      '+R$ 233.730 NF 1.279 · Mineração Pedra Alta · vence sáb 10/10, entra no próximo dia útil',
      '+R$ 22.680 NF 1.283 · Hospital Vida Plena · vence seg 12/10, entra no próximo dia útil',
    ]);

    coluna('12/10').click();
    await atualizar();
    expect(texto(dia().querySelector('.dia-rotulo'))).toBe(
      'seg, 12/10 · Feriado de N. Sra. Aparecida',
    );
    expect(texto(dia().querySelector('.vazio'))).toBe('Nenhum vencimento neste dia.');

    coluna('10/10').dispatchEvent(new MouseEvent('mouseenter'));
    await atualizar();
    expect(texto(dia().querySelector('.dia-rotulo'))).toBe('sáb, 10/10 · fim de semana');
  });

  it('CA-5 e CA-6: a simulação liga e desliga sem chamar a API; a regra', async () => {
    await carregado();
    const regra =
      'Começa no saldo de hoje e soma só as contas já lançadas: entram R$ 410.618, saem R$ 303.230. ' +
      'Vencimento em fim de semana ou feriado: recebimento no próximo dia útil, pagamento no dia útil anterior. ' +
      'A NF 1.282, vencida, só entra se você simular.';
    expect(texto(cartao().querySelector('.regra'))).toBe(regra);
    expect(texto(interruptor())).toBe(
      'Simular: a Atlas Log paga a NF 1.282 (R$ 24.200, vencida) na quinta, 08/10',
    );
    expect(interruptor().getAttribute('aria-checked')).toBe('false');

    interruptor().click();
    await atualizar();
    expect(interruptor().getAttribute('aria-checked')).toBe('true');
    expect(numeros()).toEqual([
      'Hoje, nos bancos R$ 248.400',
      'Menor saldo · 09 a 12/10 R$ 50.780',
      'Em 05/11 R$ 379.988',
    ]);
    expect(texto(cartao().querySelector('.regra'))).toContain('entram R$ 434.818');
    coluna('08/10').click();
    await atualizar();
    expect(linhas()).toContain(
      '+R$ 24.200 NF 1.282 · Atlas Log · simulação, não é pagamento confirmado',
    );
    // O item de atenção usa a projeção sem a simulação (CA-7).
    expect(texto(tela.querySelectorAll('.item')[2])).toContain('R$ 26.580');

    interruptor().click();
    await atualizar();
    expect(numeros()[1]).toBe('Menor saldo · 09 a 12/10 R$ 26.580');
    expect(texto(cartao().querySelector('.regra'))).toBe(regra);
    // Nada é gravado: nenhuma outra chamada (o afterEach confere).
  });

  it('CA-7: "4" na atenção; o terceiro é o do caixa; "Ver no gráfico" volta a 09/10 e rola', async () => {
    await carregado();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('4');
    const item = tela.querySelectorAll('.item')[2];
    expect(texto(item.querySelector('.item-cabeca'))).toBe(
      'O caixa fica no mínimo de 09 a 12/10 projeção',
    );
    expect(texto(item.querySelector('.corpo .apoio'))).toBe(
      'A NF 1.279 da Mineração Pedra Alta (R$ 233.730) vence no sábado, 10/10; com o feriado de 12/10, deve entrar só em 13/10.',
    );
    expect(texto(item.querySelector('.lado'))).toBe('R$ 26.580 em 3 dias');
    expect(item.getAttribute('data-cor')).toBe('laranja');

    coluna('20/10').click();
    await atualizar();
    expect(texto(dia().querySelector('.dia-rotulo'))).toBe('ter, 20/10');
    const rolar = vi.fn();
    (cartao() as HTMLElement).scrollIntoView = rolar;
    Array.from(item.querySelectorAll('button'))
      .find((b) => texto(b) === 'Ver no gráfico')!
      .click();
    await atualizar();
    expect(texto(dia().querySelector('.dia-rotulo'))).toBe('sex, 09/10');
    expect(rolar).toHaveBeenCalled();
  });

  it('CA-8: sem saldo informado, o texto da RN-12, sem números nem gráfico, e sem o item do caixa', async () => {
    await carregado('/financeiro', caixaDe(null, []));
    expect(texto(cartao())).toBe(
      'Caixa projetado projeção O saldo dos bancos não foi informado. O caixa projetado começa nele.',
    );
    expect(cartao().querySelector('.numeros, .grafico, [role="switch"]')).toBeNull();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('3');
    expect(tela.textContent).not.toContain('O caixa fica no mínimo');
  });

  it('CA-11: esqueleto enquanto o caixa carrega; erro com "Tentar de novo" sem derrubar a tela', async () => {
    await abrir('/financeiro');
    http.expectOne('/api/financeiro').flush(PAINEL);
    await atualizar();
    expect(cartao().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(texto(tela.querySelector('h1'))).toBe('Como está o dinheiro');

    http.expectOne('/api/financeiro/caixa').flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(cartao().querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o caixa projetado.',
    );
    expect(tela.querySelector('#fin-contas')).not.toBeNull();
    expect(texto(tela.querySelector('.selo-escuro'))).toBe('3');

    Array.from(cartao().querySelectorAll('button'))
      .find((b) => texto(b) === 'Tentar de novo')!
      .click();
    await atualizar();
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    await atualizar();
    expect(numeros()[0]).toBe('Hoje, nos bancos R$ 248.400');
  });

  it('CA-9: /financeiro/contas?aba=receber&situacao=em_atraso abre A receber, Este ano, Vencida, só a NF 1.282', async () => {
    await abrir('/financeiro/contas?aba=receber&situacao=em_atraso');
    http.expectOne('/api/financeiro').flush(PAINEL);
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    await atualizar();
    const url = decodeURIComponent(TestBed.inject(Router).url);
    expect(url.startsWith('/financeiro?')).toBe(true);
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este ano');
    expect(texto(tela.querySelector('.abas .pilula.ativa'))).toBe('A receber · 1');
    expect(
      Array.from(tela.querySelectorAll('.linha[data-numero]')).map((l) =>
        l.getAttribute('data-numero'),
      ),
    ).toEqual(['CR-1282']);
  });

  it('CA-9: /financeiro/contas sem parâmetros abre /financeiro em Este mês', async () => {
    await abrir('/financeiro/contas');
    http.expectOne('/api/financeiro').flush(PAINEL);
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/financeiro');
    expect(texto(tela.querySelector('.periodo .pilula.ativa'))).toBe('Este mês');
  });

  it('Início: ?ver=caixa rola até o Caixa projetado', async () => {
    const rolar = vi.fn();
    const tinhaProprio = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'scrollIntoView');
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      await carregado('/financeiro?ver=caixa');
      await new Promise((r) => setTimeout(r));
      expect(rolar).toHaveBeenCalled();
    } finally {
      // Sem o próprio, devolve o herdado; atribuir undefined esconderia o stub de outros testes.
      if (tinhaProprio) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('?ver=caixa espera o Caixa projetado chegar e ser desenhado antes de rolar', async () => {
    const rolar = vi.fn();
    const tinhaProprio = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'scrollIntoView');
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      await abrir('/financeiro?ver=caixa');
      http.expectOne('/api/financeiro').flush(PAINEL);
      await atualizar();
      await new Promise((r) => setTimeout(r));
      expect(rolar).not.toHaveBeenCalled();

      http.expectOne('/api/financeiro/caixa').flush(CAIXA);
      await atualizar();
      await new Promise((r) => setTimeout(r));
      expect(rolar).toHaveBeenCalledTimes(1);
      const alvo = rolar.mock.contexts[0] as HTMLElement;
      expect(alvo.id).toBe('fin-caixa');
      expect(alvo.getAttribute('aria-busy')).toBeNull();
      expect(alvo.querySelector('[aria-busy="true"]')).toBeNull();
    } finally {
      // Sem o próprio, devolve o herdado; atribuir undefined esconderia o stub de outros testes.
      if (tinhaProprio) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });
});
