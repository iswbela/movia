import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import { DetalheDaMedicao } from './detalhe-da-medicao';
import { FalhaDaMedicao, ItemDoCalculo, Medicao, mensagemAoCliente } from './medicao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

@Component({ template: 'viagem' })
class TelaDaViagem {}

const JUSTIFICATIVA = 'Bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)';
const MUDOU = 'A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.';
const MENSAGEM =
  'Olá, Renata. Segue a medição de *setembro/2026* do contrato CT-2024-007: *R$ 233.170,00* ' +
  '(716 de 720 viagens, 3 extras, pontualidade 99,0%).\nIrmãos Lessa — Patrícia Moura';

function falha(
  n: number,
  data: string,
  atrasoMin: number | null,
  abonavel = false,
): FalhaDaMedicao {
  return {
    id: `f${n}`,
    viagemId: `v${n}`,
    viagem: `V-${data.replaceAll('-', '')}-0${n}`,
    data,
    linha: '104',
    turno: 'C',
    sentido: 'ida',
    tipo: atrasoMin == null ? 'nao_realizada' : 'atraso',
    atrasoMin,
    motivo: atrasoMin == null ? 'Pneu furado' : 'Trânsito intenso',
    glosa: atrasoMin == null ? 650 : 150,
    abonavel,
    abonada: false,
    justificativa: null,
  };
}

/** 4 não realizadas e 7 atrasos; a última (30/09, 26 min) pode ser abonada. */
const FALHAS: FalhaDaMedicao[] = [
  falha(1, '2026-09-02', null),
  falha(2, '2026-09-05', null),
  falha(3, '2026-09-08', null),
  falha(4, '2026-09-09', 39),
  falha(5, '2026-09-12', 23),
  falha(6, '2026-09-15', null),
  falha(7, '2026-09-18', 22),
  falha(8, '2026-09-22', 29),
  falha(9, '2026-09-25', 38),
  falha(10, '2026-09-29', 23),
  { ...falha(43, '2026-09-30', 26, true), viagem: 'V-20260930-043' },
];

const ITENS: ItemDoCalculo[] = [
  { descricao: 'Valor mensal — 4 veículos × R$ 58.500,00', valor: 234000, abono: null },
  { descricao: 'Viagens extras — 3 × R$ 890,00', valor: 2670, abono: null },
  { descricao: 'Glosa — 4 viagens não realizadas × R$ 650,00', valor: -2600, abono: null },
  { descricao: 'Glosa — 7 atrasos acima da tolerância × R$ 150,00', valor: -1050, abono: null },
];

const GERADA = {
  data: '2026-10-01',
  hora: '08:00',
  quem: 'sistema',
  oQue: 'Medição gerada a partir das viagens do mês',
};

const PEDRA_ALTA: Medicao = {
  resumo: {
    id: 'm1',
    competencia: '2026-09',
    contratoId: 'c1',
    contrato: 'CT-2024-007',
    cliente: 'Mineração Pedra Alta',
    previstas: 720,
    realizadas: 716,
    naoRealizadas: 4,
    extras: 3,
    atrasos: 7,
    toleranciaMin: 10,
    pontualidade: 99.0,
    valor: 233020,
    status: 'em_conferencia',
    notaFiscal: null,
  },
  versao: 1,
  diasDeOperacao: 30,
  kmEmLinha: 27861,
  regras: {
    modelo: 'fixo_mensal_por_veiculo',
    toleranciaMin: 10,
    glosaNaoRealizada: 650,
    glosaAtraso: 150,
  },
  itens: ITENS,
  falhas: FALHAS,
  historico: [GERADA],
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

const ABONO = {
  data: '2026-10-06',
  hora: '06:41',
  quem: 'Patrícia Moura',
  oQue: `abonou a glosa de 30/09 (V-20260930-043): "${JUSTIFICATIVA}" · total R$ 233.020,00 → R$ 233.170,00 (versão 2)`,
};

/** Como a API devolve depois do abono do CA-1. */
const ABONADA: Medicao = {
  ...PEDRA_ALTA,
  resumo: { ...PEDRA_ALTA.resumo, valor: 233170 },
  versao: 2,
  itens: [
    ...ITENS.slice(0, 3),
    {
      descricao: 'Glosa — 6 atrasos acima da tolerância × R$ 150,00',
      valor: -900,
      abono: '1 abonado',
    },
  ],
  falhas: FALHAS.map((f) =>
    f.id === 'f43' ? { ...f, abonada: true, justificativa: JUSTIFICATIVA } : f,
  ),
  historico: [ABONO, GERADA],
};

const PREVIA = {
  data: '2026-10-06',
  hora: '06:41',
  quem: 'Patrícia Moura',
  oQue: 'conferiu a prévia da medição (versão 2)',
};

const CONFERIDA: Medicao = {
  ...ABONADA,
  previaConferida: true,
  historico: [PREVIA, ABONO, GERADA],
};

const ENVIADA: Medicao = {
  ...CONFERIDA,
  resumo: { ...CONFERIDA.resumo, status: 'enviada_ao_cliente' },
  envio: { data: '2026-10-06', hora: '06:41', para: 'Renata Duarte' },
  historico: [
    {
      data: '2026-10-06',
      hora: '06:41',
      quem: 'Patrícia Moura',
      oQue: 'marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)',
    },
    PREVIA,
    ABONO,
    GERADA,
  ],
};

const VIDA_PLENA: Medicao = {
  ...PEDRA_ALTA,
  resumo: {
    ...PEDRA_ALTA.resumo,
    id: 'm5',
    contrato: 'CT-2026-001',
    cliente: 'Hospital Vida Plena',
    status: 'rascunho',
    valor: 22320,
  },
  itens: [],
  falhas: [{ ...falha(50, '2026-09-10', 35), glosa: 0 }],
};

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string, nome: string) {
  return {
    usuario: { nome },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Mensagem ao cliente (demanda 026b, RN-10)', () => {
  it('CA-8: a mensagem pronta com o primeiro nome, o total, as viagens e quem envia; sem nome, "Olá."', () => {
    expect(mensagemAoCliente(ABONADA, 'Irmãos Lessa', 'Patrícia Moura')).toBe(MENSAGEM);
    expect(
      mensagemAoCliente({ ...ABONADA, contato: null }, 'Irmãos Lessa', 'Patrícia Moura'),
    ).toMatch(/^Olá\. Segue a medição/);
  });
});

describe('Ações da medição (demanda 026b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(detalhe: Medicao, perfil = 'administrativo', nome = 'Patrícia Moura') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'financeiro/medicoes/:id', component: DetalheDaMedicao },
            { path: 'viagens/:id', component: TelaDaViagem },
          ],
          withComponentInputBinding(),
        ),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil, nome));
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
  const linhas = () => Array.from(tela.querySelectorAll('.tabela-falhas tbody tr'));
  const passo = () => tela.querySelector('.proximo-passo');
  const escrever = (valor: string) => {
    const campo = modal()!.querySelector('textarea')!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };
  const abono = () =>
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/medicoes/m1/glosas/f43/abonar');

  afterEach(() => http.verify());

  it('CA-1: só a de 30/09 tem "Abonar"; o modal da RN-5; ao confirmar, tudo muda sem recarregar', async () => {
    await abrir(PEDRA_ALTA);
    expect(linhas().map((l) => !!botao('Abonar', l))).toEqual([...Array(10).fill(false), true]);
    expect(texto(tela.querySelector('.versao'))).toBe('versão 1');

    // O link da viagem abre Viagens.
    expect(linhas()[10].querySelector('a')!.getAttribute('href')).toBe('/viagens/v43');

    botao('Abonar', linhas()[10])!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Abonar glosa de R$ 150,00?');
    expect(texto(modal())).toContain(
      '30/09/2026 — V-20260930-043 — linha 104, turno C, ida — atraso de 26 min.',
    );
    expect(texto(modal())).toContain(
      'o total da medição passa de R$ 233.020,00 para R$ 233.170,00. Fica registrado quem abonou e por quê.',
    );
    expect(texto(modal()!.querySelector('label'))).toBe('Justificativa (obrigatória)');
    expect(modal()!.querySelector('textarea')!.placeholder).toBe(
      'Ex.: bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)',
    );
    expect(botao('Cancelar', modal())).toBeDefined();
    const confirmar = () => botao('Abonar e recalcular', modal())!;
    expect(confirmar().disabled).toBe(true);
    escrever('   ');
    await atualizar();
    expect(confirmar().disabled).toBe(true);
    escrever(JUSTIFICATIVA);
    await atualizar();
    expect(confirmar().disabled).toBe(false);

    confirmar().click();
    const pedido = abono();
    expect(pedido.request.body).toEqual({
      versao: 1,
      status: 'em_conferencia',
      justificativa: JUSTIFICATIVA,
    });
    pedido.flush(ABONADA);
    await atualizar();

    expect(modal()).toBeNull();
    const itens = Array.from(tela.querySelectorAll('.itens li'));
    expect(texto(itens[3].querySelector('.descricao'))).toBe(
      'Glosa — 6 atrasos acima da tolerância × R$ 150,00 · 1 abonado',
    );
    expect(texto(itens[3].querySelector('.valor'))).toBe('− R$ 900,00');
    expect(texto(tela.querySelector('.total-a-faturar .valor'))).toBe('R$ 233.170,00');
    expect(texto(tela.querySelector('.versao'))).toBe('versão 2');
    const abonada = linhas()[10];
    expect(texto(abonada.querySelector('.acao-da-falha'))).toBe('✓ abonada');
    expect(abonada.querySelector('td.num s')).not.toBeNull();
    expect(abonada.querySelector('.abonavel')).toBeNull();
    expect(botao('Abonar', abonada)).toBeUndefined();
    const numeros = Array.from(tela.querySelectorAll('.numero-medicao')).map(texto);
    expect(numeros).toContain('Atrasos6 de 7');
    expect(numeros).toContain('Não realizadas4');
    expect(texto(tela.querySelector('.historico li'))).toBe(
      `06/10/2026 06:41 Patrícia Moura — ${ABONO.oQue}`,
    );
  });

  it('CA-5: rascunho mostra só "Iniciar conferência"; ao clicar, Em conferência e o histórico; faturada sem o botão', async () => {
    await abrir(VIDA_PLENA, 'diretor', 'Sr. Lessa');
    expect(botoes(passo()).map(texto)).toEqual(['Iniciar conferência']);
    expect(tela.querySelector('.botao-abonar')).toBeNull();

    botao('Iniciar conferência', passo())!.click();
    await atualizar();
    expect(botao('Iniciando…', passo())!.disabled).toBe(true);
    const pedido = http.expectOne('/api/medicoes/m5/iniciar-conferencia');
    expect(pedido.request.body).toEqual({ versao: 1, status: 'rascunho' });
    pedido.flush({
      ...VIDA_PLENA,
      resumo: { ...VIDA_PLENA.resumo, status: 'em_conferencia' },
      historico: [
        {
          data: '2026-10-06',
          hora: '06:41',
          quem: 'Sr. Lessa',
          oQue: 'iniciou a conferência (Rascunho → Em conferência)',
        },
        GERADA,
      ],
    });
    await atualizar();
    expect(texto(tela.querySelector('.cabecalho-medicao .selo-medicao'))).toBe('◐Em conferência');
    expect(texto(tela.querySelector('.versao'))).toBe('versão 1');
    expect(texto(tela.querySelector('.historico li'))).toBe(
      '06/10/2026 06:41 Sr. Lessa — iniciou a conferência (Rascunho → Em conferência)',
    );
    expect(botao('Iniciar conferência', passo())).toBeUndefined();
  });

  it('CA-5: na faturada, nenhuma ação da 026b (a 026c mostra a NF e "Voltar à lista →")', async () => {
    await abrir({
      ...PEDRA_ALTA,
      resumo: { ...PEDRA_ALTA.resumo, status: 'faturada', notaFiscal: 'NF 1.284' },
    });
    expect(botoes(passo()).map(texto)).toEqual(['Voltar à lista →']);
    expect(texto(passo())).toBe('✓ Faturada — NF 1.284 de R$ 233.020,00. Voltar à lista →');
    expect(tela.querySelector('.botao-abonar')).toBeNull();
  });

  it('CA-6: a prévia da versão 2; Fechar não registra; Confirmar prévia vira "Ver prévia" e habilita o envio', async () => {
    await abrir(ABONADA);
    const enviar = () => botao('Enviar ao cliente', passo())!;
    expect(enviar().disabled).toBe(true);
    expect(texto(passo())).toContain('Confira a prévia da versão atual antes de enviar.');

    botao('Gerar PDF para o cliente', passo())!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Prévia da medição — setembro/2026');
    expect(texto(modal())).toContain('Irmãos Lessa');
    expect(texto(modal())).toContain('Medição de serviços — setembro/2026');
    expect(texto(modal())).toContain('Contrato CT-2024-007 · Mineração Pedra Alta');
    expect(Array.from(modal()!.querySelectorAll('.numeros-da-previa li')).map(texto)).toEqual([
      '720 previstas',
      '716 realizadas',
      '3 extras',
      '99,0% pontualidade',
    ]);
    const itens = Array.from(modal()!.querySelectorAll('.itens-da-previa tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map(texto),
    );
    expect(itens).toHaveLength(5);
    expect(itens[3]).toEqual([
      'Glosa — 6 atrasos acima da tolerância × R$ 150,00 · 1 abonado',
      '− R$ 900,00',
    ]);
    expect(itens[4]).toEqual(['Total', 'R$ 233.170,00']);
    const falhas = Array.from(modal()!.querySelectorAll('.falhas-da-previa tbody tr'));
    expect(falhas).toHaveLength(11);
    expect(texto(falhas[10])).toContain('abonada');
    expect(texto(modal())).toContain('Prévia: o arquivo PDF ainda não é gerado pelo Movia.');

    botao('Fechar', modal())!.click();
    await atualizar();
    expect(modal()).toBeNull();
    http.expectNone('/api/medicoes/m1/confirmar-previa');
    expect(enviar().disabled).toBe(true);

    botao('Gerar PDF para o cliente', passo())!.click();
    await atualizar();
    botao('Confirmar prévia', modal())!.click();
    const pedido = http.expectOne('/api/medicoes/m1/confirmar-previa');
    expect(pedido.request.body).toEqual({ versao: 2, status: 'em_conferencia' });
    pedido.flush(CONFERIDA);
    await atualizar();
    expect(texto(tela.querySelector('.historico li'))).toContain(
      'conferiu a prévia da medição (versão 2)',
    );
    expect(botoes(passo()).map(texto)).toEqual(['Ver prévia', 'Enviar ao cliente']);
    expect(enviar().disabled).toBe(false);
  });

  it('CA-7: com a prévia da versão 1, o abono (versão 2) desabilita de novo o envio, com a dica', async () => {
    await abrir({ ...PEDRA_ALTA, previaConferida: true });
    expect(botao('Enviar ao cliente', passo())!.disabled).toBe(false);

    botao('Abonar', linhas()[10])!.click();
    await atualizar();
    escrever('Autorizado');
    await atualizar();
    botao('Abonar e recalcular', modal())!.click();
    abono().flush(ABONADA);
    await atualizar();

    expect(botao('Enviar ao cliente', passo())!.disabled).toBe(true);
    expect(texto(passo())).toContain('Confira a prévia da versão atual antes de enviar.');
  });

  it('CA-8: o modal de envio com o contato e a mensagem; copiar não muda o status; marcar como enviada', async () => {
    const copiado: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (t: string) => (copiado.push(t), Promise.resolve()) },
      configurable: true,
    });
    await abrir(CONFERIDA);

    botao('Enviar ao cliente', passo())!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Enviar medição ao cliente?');
    expect(texto(modal()!.querySelector('.para'))).toBe(
      'Para: Renata Duarte (Analista de Facilities) renata.duarte@pedraalta.exemplo · (31) 90000-0101',
    );
    expect(texto(modal())).toContain(
      'O Movia ainda não envia e-mail nem WhatsApp. Copie a mensagem e envie pelo seu e-mail ou WhatsApp.',
    );
    expect(modal()!.querySelector('.mensagem')!.textContent).toBe(MENSAGEM);

    botao('Copiar mensagem', modal())!.click();
    await atualizar();
    expect(copiado).toEqual([MENSAGEM]);
    expect(texto(modal()!.querySelector('.copiada'))).toBe('Mensagem copiada.');
    http.expectNone('/api/medicoes/m1/enviar');

    botao('Marcar como enviada', modal())!.click();
    await atualizar();
    expect(botao('Enviando…', modal())!.disabled).toBe(true);
    const pedido = http.expectOne('/api/medicoes/m1/enviar');
    expect(pedido.request.body).toEqual({ versao: 2, status: 'em_conferencia' });
    pedido.flush(ENVIADA);
    await atualizar();

    expect(modal()).toBeNull();
    expect(texto(tela.querySelector('.cabecalho-medicao .selo-medicao'))).toBe(
      '▶Enviada ao cliente',
    );
    // As ações da resposta do cliente (026c) vêm abaixo do quadro.
    expect(texto(passo()!.querySelector('.quadro-enviada'))).toBe(
      '▶ Enviada em 06/10/2026 às 06:41 para Renata Duarte. Aguardando a resposta do cliente.',
    );
    expect(texto(tela.querySelector('.historico li'))).toBe(
      '06/10/2026 06:41 Patrícia Moura — marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)',
    );
    expect(tela.querySelector('.botao-abonar')).toBeNull();
  });

  it('CA-12: "Abonando…" sem segunda chamada; falha mantém o modal e a justificativa; 409 oferece "Abrir de novo"', async () => {
    await abrir(PEDRA_ALTA);
    botao('Abonar', linhas()[10])!.click();
    await atualizar();
    escrever(JUSTIFICATIVA);
    await atualizar();

    botao('Abonar e recalcular', modal())!.click();
    await atualizar();
    const abonando = botao('Abonando…', modal())!;
    expect(abonando.disabled).toBe(true);
    abonando.click();
    // Uma só chamada, mesmo com o segundo clique.
    abono().flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(modal()!.querySelector('textarea')!.value).toBe(JUSTIFICATIVA);
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível concluir. Tente de novo.',
    );
    expect(texto(tela.querySelector('.total-a-faturar .valor'))).toBe('R$ 233.020,00');
    expect(texto(tela.querySelector('.versao'))).toBe('versão 1');

    // Sem conexão: o mesmo.
    botao('Abonar e recalcular', modal())!.click();
    abono().flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível concluir. Tente de novo.',
    );
    expect(modal()!.querySelector('textarea')!.value).toBe(JUSTIFICATIVA);

    // Outra pessoa mudou a medição (RN-13): a mensagem e "Abrir de novo", que recarrega o detalhe.
    botao('Abonar e recalcular', modal())!.click();
    abono().flush({ title: MUDOU, codigo: 'mudou' }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"] p'))).toBe(MUDOU);
    botao('Abrir de novo', modal())!.click();
    await atualizar();
    expect(modal()).toBeNull();
    http.expectOne('/api/medicoes/m1').flush(ABONADA);
    await atualizar();
    expect(texto(tela.querySelector('.versao'))).toBe('versão 2');
  });

  it('CA-12: "Enviando…" e a falha no envio mantêm o modal e o status', async () => {
    await abrir(CONFERIDA);
    botao('Enviar ao cliente', passo())!.click();
    await atualizar();
    botao('Marcar como enviada', modal())!.click();
    await atualizar();
    botao('Enviando…', modal())!.click();
    http.expectOne('/api/medicoes/m1/enviar').flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível concluir. Tente de novo.',
    );
    expect(texto(tela.querySelector('.cabecalho-medicao .selo-medicao'))).toBe('◐Em conferência');
  });
});
