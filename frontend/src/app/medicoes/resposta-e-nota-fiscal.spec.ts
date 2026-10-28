import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import { DetalheDaMedicao } from './detalhe-da-medicao';
import { EventoDaMedicao, Medicao } from './medicao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

@Component({ template: 'contas' })
class TelaDeContas {}

@Component({ template: 'lista' })
class ListaDeMedicoes {}

const APROVACAO = 'e-mail da Renata Duarte em 06/10';
const CONTESTACAO = 'Cliente diz que a viagem de 07/09 foi feita por outro veículo';
const MUDOU = 'A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.';
const FALHA = 'Não foi possível concluir. Tente de novo.';

const ENVIO: EventoDaMedicao = {
  data: '2026-10-06',
  hora: '06:41',
  quem: 'Patrícia Moura',
  oQue: 'marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 1)',
};

/** O CT-2025-002, Enviada ao cliente no seed. */
const VERTENTE: Medicao = {
  resumo: {
    id: 'm2',
    competencia: '2026-09',
    contratoId: 'c2',
    contrato: 'CT-2025-002',
    cliente: 'Vertente Alimentos',
    previstas: 208,
    realizadas: 207,
    naoRealizadas: 1,
    extras: 2,
    atrasos: 2,
    toleranciaMin: 10,
    pontualidade: 99.0,
    valor: 44935,
    status: 'enviada_ao_cliente',
    notaFiscal: null,
  },
  versao: 1,
  diasDeOperacao: 26,
  kmEmLinha: 3553,
  regras: null,
  itens: [],
  falhas: [],
  historico: [ENVIO],
  previaConferida: false,
  envio: null,
  contato: { nome: 'Renata Duarte', cargo: null, email: null, telefone: null },
  aprovacao: null,
  contestacao: null,
  faturamento: null,
  proximaNotaFiscal: null,
};

const evento = (oQue: string): EventoDaMedicao => ({
  data: '2026-10-06',
  hora: '06:45',
  quem: 'Patrícia Moura',
  oQue,
});

const APROVADA: Medicao = {
  ...VERTENTE,
  resumo: { ...VERTENTE.resumo, status: 'aprovada' },
  aprovacao: { data: '2026-10-06', hora: '06:45', quem: 'Patrícia Moura', texto: APROVACAO },
  proximaNotaFiscal: 1285,
  historico: [
    evento(
      `registrou a aprovação do cliente: "${APROVACAO}" · Enviada ao cliente → Aprovada pelo cliente`,
    ),
    ENVIO,
  ],
};

const CONTESTADA: Medicao = {
  ...VERTENTE,
  resumo: { ...VERTENTE.resumo, status: 'contestada' },
  contestacao: { data: '2026-10-06', hora: '06:45', quem: 'Patrícia Moura', texto: CONTESTACAO },
  historico: [
    evento(
      `registrou a contestação do cliente: "${CONTESTACAO}" · Enviada ao cliente → Contestada pelo cliente`,
    ),
    ENVIO,
  ],
};

/** O CT-2024-007 depois da 026b e da aprovação: R$ 233.170,00, versão 2. */
const PEDRA_APROVADA: Medicao = {
  ...APROVADA,
  resumo: {
    ...APROVADA.resumo,
    id: 'm1',
    contrato: 'CT-2024-007',
    cliente: 'Mineração Pedra Alta',
    valor: 233170,
  },
  versao: 2,
  previaConferida: true,
};

const NF =
  'registrou a NF 1.285 — R$ 233.170,00, vencimento 10/11/2026 · Aprovada pelo cliente → Faturada';

const PEDRA_FATURADA: Medicao = {
  ...PEDRA_APROVADA,
  resumo: { ...PEDRA_APROVADA.resumo, status: 'faturada', notaFiscal: 'NF 1.285' },
  proximaNotaFiscal: null,
  faturamento: { notaFiscal: 'NF 1.285', vencimento: '2026-11-10', contaReceber: 'CR-1285' },
  historico: [evento(NF), ...PEDRA_APROVADA.historico],
};

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao() {
  return {
    usuario: { nome: 'Patrícia Moura' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo: 'administrativo', rotulo: 'Administrativo', acessaGestao: true }, ...acessoDeTeste('administrativo'),
    empresas: [],
    contato: null,
  };
}

describe('Resposta do cliente, nota fiscal e "Faturada" (demanda 026c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(detalhe: Medicao) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'financeiro/medicoes/:id', component: DetalheDaMedicao },
            { path: 'financeiro/medicoes', component: ListaDeMedicoes },
            { path: 'financeiro/contas', component: TelaDeContas },
          ],
          withComponentInputBinding(),
        ),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao());
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/financeiro/medicoes/${detalhe.resumo.id}`);
    http.expectOne(`/api/medicoes/${detalhe.resumo.id}`).flush(detalhe);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement | null;
  const modal = () => overlay()?.querySelector('.modal') ?? null;
  const botoes = (raiz: Element | null) =>
    Array.from(raiz?.querySelectorAll<HTMLButtonElement>('button') ?? []);
  const botao = (rotulo: string, raiz: Element | null = tela) =>
    botoes(raiz).find((b) => texto(b) === rotulo);
  const passo = () => tela.querySelector('.proximo-passo');
  const selo = () => texto(tela.querySelector('.cabecalho-medicao .selo-medicao'));
  const topoDoHistorico = () => texto(tela.querySelector('.historico li'));
  const escrever = (seletor: string, valor: string) => {
    const campo = modal()!.querySelector<HTMLInputElement | HTMLTextAreaElement>(seletor)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };
  const campoNumero = () => modal()!.querySelector<HTMLInputElement>('#mv-numero-da-nf')!;
  const notaFiscal = () =>
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/medicoes/m1/nota-fiscal');

  async function abrirNotaFiscal(detalhe = PEDRA_APROVADA) {
    await abrir(detalhe);
    botao('Registrar nota fiscal', passo())!.click();
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: enviada mostra as duas ações; o modal da aprovação; ao registrar, aprovada com o texto e "Registrar nota fiscal"', async () => {
    await abrir(VERTENTE);
    expect(botoes(passo()).map(texto)).toEqual([
      'Registrar aprovação do cliente',
      'Registrar contestação do cliente',
    ]);

    botao('Registrar aprovação do cliente', passo())!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Registrar a aprovação do cliente?');
    expect(texto(modal())).toContain('Valor: R$ 44.935,00.');
    expect(texto(modal()!.querySelector('label'))).toBe('Como o cliente aprovou');
    expect(modal()!.querySelector('textarea')!.placeholder).toMatch(
      /^Ex\.: e-mail da Renata Duarte em \d{2}\/\d{2}$/,
    );
    expect(botao('Cancelar', modal())).toBeDefined();
    const confirmar = () => botao('Registrar aprovação', modal())!;
    expect(confirmar().disabled).toBe(true);
    escrever('textarea', '   ');
    await atualizar();
    expect(confirmar().disabled).toBe(true);
    escrever('textarea', APROVACAO);
    await atualizar();
    expect(confirmar().disabled).toBe(false);

    confirmar().click();
    const pedido = http.expectOne('/api/medicoes/m2/aprovacao');
    expect(pedido.request.body).toEqual({
      versao: 1,
      status: 'enviada_ao_cliente',
      texto: APROVACAO,
    });
    pedido.flush(APROVADA);
    await atualizar();

    expect(modal()).toBeNull();
    expect(selo()).toBe('✓Aprovada pelo cliente');
    expect(texto(passo()!.querySelector('.quadro-aprovada'))).toBe(
      `✓ Aprovação do cliente registrada por Patrícia Moura em 06/10/2026: "${APROVACAO}"`,
    );
    expect(botoes(passo()).map(texto)).toEqual(['Registrar nota fiscal']);
    expect(topoDoHistorico()).toBe(
      `06/10/2026 06:45 Patrícia Moura — registrou a aprovação do cliente: "${APROVACAO}" · Enviada ao cliente → Aprovada pelo cliente`,
    );
  });

  it('CA-2: a contestação; "Retomar conferência" volta para Em conferência, versão 1, sem prévia', async () => {
    await abrir(VERTENTE);
    botao('Registrar contestação do cliente', passo())!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Registrar a contestação do cliente?');
    expect(texto(modal()!.querySelector('label'))).toBe('O que o cliente contestou');
    expect(botao('Registrar contestação', modal())!.disabled).toBe(true);
    escrever('textarea', CONTESTACAO);
    await atualizar();
    botao('Registrar contestação', modal())!.click();
    const pedido = http.expectOne('/api/medicoes/m2/contestacao');
    expect(pedido.request.body).toEqual({
      versao: 1,
      status: 'enviada_ao_cliente',
      texto: CONTESTACAO,
    });
    pedido.flush(CONTESTADA);
    await atualizar();

    expect(selo()).toBe('!Contestada pelo cliente');
    expect(texto(passo()!.querySelector('.quadro-contestada'))).toBe(
      `Contestada pelo cliente em 06/10/2026: "${CONTESTACAO}"`,
    );
    expect(topoDoHistorico()).toContain(`registrou a contestação do cliente: "${CONTESTACAO}"`);

    botao('Retomar conferência', passo())!.click();
    await atualizar();
    expect(botao('Retomando…', passo())!.disabled).toBe(true);
    const retomar = http.expectOne('/api/medicoes/m2/retomar-conferencia');
    expect(retomar.request.body).toEqual({ versao: 1, status: 'contestada' });
    retomar.flush({
      ...CONTESTADA,
      resumo: { ...CONTESTADA.resumo, status: 'em_conferencia' },
      contestacao: null,
      historico: [
        evento('retomou a conferência · Contestada pelo cliente → Em conferência'),
        ...CONTESTADA.historico,
      ],
    });
    await atualizar();

    expect(selo()).toBe('◐Em conferência');
    expect(texto(tela.querySelector('.versao'))).toBe('versão 1');
    expect(topoDoHistorico()).toContain(
      'retomou a conferência · Contestada pelo cliente → Em conferência',
    );
    expect(botao('Gerar PDF para o cliente', passo())).toBeDefined();
    expect(botao('Enviar ao cliente', passo())!.disabled).toBe(true);
  });

  it('CA-3: o modal da NF com 1.285 sugerido e o valor só leitura; ao registrar, Faturada · NF 1.285 com a CR-1285', async () => {
    await abrirNotaFiscal();
    expect(texto(modal()!.querySelector('h2'))).toBe('Registrar nota fiscal');
    expect(texto(modal())).toContain('Medição aprovada de R$ 233.170,00.');
    expect(campoNumero().value).toBe('1.285');
    const valor = modal()!.querySelector<HTMLInputElement>('#mv-valor-da-nf')!;
    expect(valor.value).toBe('R$ 233.170,00');
    expect(valor.readOnly).toBe(true);
    const confirmar = () => botao('Registrar e marcar como faturada', modal())!;
    expect(confirmar().disabled).toBe(true);
    escrever('#mv-vencimento-da-nf', '10/11/2026');
    await atualizar();
    expect(confirmar().disabled).toBe(false);

    confirmar().click();
    const pedido = notaFiscal();
    expect(pedido.request.body).toEqual({
      versao: 2,
      status: 'aprovada',
      numero: '1.285',
      vencimento: '2026-11-10',
    });
    pedido.flush(PEDRA_FATURADA);
    await atualizar();

    expect(modal()).toBeNull();
    expect(selo()).toBe('✓Faturada · NF 1.285');
    expect(texto(passo()!.querySelector('.quadro-aprovada'))).toBe(
      '✓ Faturada — NF 1.285 de R$ 233.170,00, vencimento 10/11/2026. Entrou em Contas a receber (CR-1285).',
    );
    const link = passo()!.querySelector('a')!;
    expect(texto(link)).toBe('(CR-1285)');
    expect(link.getAttribute('href')).toBe('/financeiro/contas?aba=receber');
    expect(botoes(passo()).map(texto)).toEqual(['Voltar à lista →']);
    expect(topoDoHistorico()).toBe(`06/10/2026 06:45 Patrícia Moura — ${NF}`);

    botao('Voltar à lista →', passo())!.click();
    await atualizar();
    expect(harness.routeNativeElement?.textContent).toBe('lista');
  });

  it('CA-4: a faturada do seed mostra "Entrou em Contas a receber (CR-1284)"', async () => {
    await abrir({
      ...VERTENTE,
      resumo: {
        ...VERTENTE.resumo,
        id: 'm4',
        status: 'faturada',
        notaFiscal: 'NF 1.284',
        valor: 24580,
      },
      faturamento: { notaFiscal: 'NF 1.284', vencimento: '2026-10-31', contaReceber: 'CR-1284' },
    });
    expect(texto(passo()!.querySelector('.quadro-aprovada'))).toBe(
      '✓ Faturada — NF 1.284 de R$ 24.580,00, vencimento 31/10/2026. Entrou em Contas a receber (CR-1284).',
    );
  });

  it('CA-5: sem NF anterior, o número vem vazio; a aprovada da massa mostra só "Aprovada pelo cliente"', async () => {
    await abrirNotaFiscal({ ...PEDRA_APROVADA, aprovacao: null, proximaNotaFiscal: null });
    expect(campoNumero().value).toBe('');
    botao('Cancelar', modal())!.click();
    await atualizar();
    expect(texto(passo()!.querySelector('.quadro-aprovada'))).toBe('✓ Aprovada pelo cliente.');
  });

  it('CA-10: "Registrando…" sem segunda chamada; falha e sem conexão mantêm o modal e o que foi digitado', async () => {
    await abrirNotaFiscal();
    escrever('#mv-vencimento-da-nf', '10/11/2026');
    await atualizar();

    botao('Registrar e marcar como faturada', modal())!.click();
    await atualizar();
    const registrando = botao('Registrando…', modal())!;
    expect(registrando.disabled).toBe(true);
    registrando.click();
    // Uma só chamada, mesmo com o segundo clique.
    notaFiscal().flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(campoNumero().value).toBe('1.285');
    expect(modal()!.querySelector<HTMLInputElement>('#mv-vencimento-da-nf')!.value).toBe(
      '10/11/2026',
    );
    expect(texto(modal()!.querySelector('.falha'))).toBe(FALHA);
    expect(selo()).toBe('✓Aprovada pelo cliente');

    botao('Registrar e marcar como faturada', modal())!.click();
    notaFiscal().flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('.falha'))).toBe(FALHA);
  });

  it('CA-10: a NF repetida aparece junto ao campo do número; o vencimento inválido não chama a API', async () => {
    await abrirNotaFiscal();
    escrever('#mv-vencimento-da-nf', '31/02/2026');
    await atualizar();
    botao('Registrar e marcar como faturada', modal())!.click();
    await atualizar();
    http.expectNone('/api/medicoes/m1/nota-fiscal');
    expect(texto(modal()!.querySelector('#mv-erro-vencimento-da-nf'))).toBe(
      'Informe o vencimento.',
    );

    escrever('#mv-vencimento-da-nf', '10/11/2026');
    escrever('#mv-numero-da-nf', '1.284');
    await atualizar();
    botao('Registrar e marcar como faturada', modal())!.click();
    notaFiscal().flush(
      { title: 'A NF 1.284 já está registrada na medição do CT-2025-009.', codigo: 'nota_fiscal' },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(texto(modal()!.querySelector('#mv-erro-numero-da-nf'))).toBe(
      'A NF 1.284 já está registrada na medição do CT-2025-009.',
    );
    expect(campoNumero().getAttribute('aria-invalid')).toBe('true');
    expect(modal()!.querySelector('.falha')).toBeNull();
    expect(botao('Abrir de novo', modal())).toBeUndefined();
  });

  it('CA-10: a mudança simultânea oferece "Abrir de novo", que recarrega o detalhe', async () => {
    await abrir(VERTENTE);
    botao('Registrar aprovação do cliente', passo())!.click();
    await atualizar();
    escrever('textarea', APROVACAO);
    await atualizar();
    botao('Registrar aprovação', modal())!.click();
    await atualizar();
    expect(botao('Registrando…', modal())!.disabled).toBe(true);
    http
      .expectOne('/api/medicoes/m2/aprovacao')
      .flush({ title: MUDOU, codigo: 'mudou' }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(texto(modal()!.querySelector('.falha p'))).toBe(MUDOU);
    expect(modal()!.querySelector('textarea')!.value).toBe(APROVACAO);
    botao('Abrir de novo', modal())!.click();
    await atualizar();
    expect(modal()).toBeNull();
    http.expectOne('/api/medicoes/m2').flush(APROVADA);
    await atualizar();
    expect(selo()).toBe('✓Aprovada pelo cliente');
  });
});
