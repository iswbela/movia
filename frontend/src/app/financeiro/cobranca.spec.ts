import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  dadosDaCobranca,
  linkDoWhatsapp,
  mensagem,
  saudacao,
  textoDaCobranca,
  tituloDaCobranca,
} from './cobranca';
import { cabecaDaConta, passosDaConta } from './de-onde-vem';
import {
  ContaDoFinanceiro,
  DeOndeVem,
  PainelDoFinanceiro,
  UltimaCobranca,
  itensDeAtencao,
  primeiroNome,
} from './financeiro';
import { CAIXA, PAINEL, cr } from './financeiro-de-teste';
import { GAVETA_ATLAS, GAVETA_VIDA_PLENA, RENTABILIDADE } from './rentabilidade-de-teste';
import { TelaDoFinanceiro } from './tela-do-financeiro';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

// Demanda 030d com a massa da IML (D = 06/10/2026), como a API devolve.

const CORDIAL = [
  'Bom dia, Diego! Tudo bem?',
  'A NF 1.282, da medição de agosto (R$ 24.200,00), venceu em 30/09 e ainda não consta como paga aqui. Consegue me passar a previsão de pagamento? Se já foi paga, me envie o comprovante, por favor.',
  'Obrigado!',
  'Sr. Lessa — Irmãos Lessa',
].join('\n');

const DIRETO = [
  'Diego, bom dia.',
  'A NF 1.282 (medição de agosto, R$ 24.200,00) está vencida desde 30/09. Preciso da data de pagamento até amanhã, 07/10.',
  'Obrigado.',
  'Sr. Lessa — Irmãos Lessa',
].join('\n');

const ATLAS = {
  id: 'c4',
  numero: 'CT-2025-009',
  modelo: 'fixo_mensal_por_veiculo',
  objeto: 'Transporte do turno administrativo — segunda a sexta',
  vigenciaInicio: '2025-11-01',
  vigenciaFim: '2027-10-31',
};
const PEDRA_ALTA = {
  id: 'c2',
  numero: 'CT-2024-007',
  modelo: 'fixo_mensal_por_veiculo',
  objeto: 'Transporte dos turnos da mina',
  vigenciaInicio: '2024-03-01',
  vigenciaFim: '2027-02-28',
};
const VIDA_PLENA = {
  id: 'c5',
  numero: 'CT-2026-001',
  modelo: 'por_viagem',
  objeto: 'Transporte do plantão noturno',
  vigenciaInicio: '2026-01-01',
  vigenciaFim: '2026-12-31',
};
const SETEMBRO_ATLAS = { competencia: '2026-09', valor: 24580, faturada: true };
const SETEMBRO_PEDRA_ALTA = { competencia: '2026-09', valor: 233020, faturada: false };

/** "De onde vem" de cada conta, como a API devolve. */
const DE_ONDE_VEM: Record<string, DeOndeVem> = {
  'CR-1282': {
    contaId: 'CR-1282',
    contrato: ATLAS,
    competencia: '2026-08',
    medicao: null,
    viagensDesde: '2026-09-01',
    mesAnterior: SETEMBRO_ATLAS,
  },
  'CR-1284': {
    contaId: 'CR-1284',
    contrato: ATLAS,
    competencia: '2026-09',
    medicao: {
      id: 'm4',
      competencia: '2026-09',
      status: 'faturada',
      previstas: 84,
      realizadas: 84,
      extras: 1,
      pontualidade: 100,
      kmEmLinha: 1488,
    },
    viagensDesde: '2026-09-01',
    mesAnterior: SETEMBRO_ATLAS,
  },
  'CR-1276': {
    contaId: 'CR-1276',
    contrato: PEDRA_ALTA,
    competencia: '2026-07',
    medicao: null,
    viagensDesde: '2026-09-01',
    mesAnterior: SETEMBRO_PEDRA_ALTA,
  },
  'CR-1279': {
    contaId: 'CR-1279',
    contrato: PEDRA_ALTA,
    competencia: '2026-08',
    medicao: null,
    viagensDesde: '2026-09-01',
    mesAnterior: SETEMBRO_PEDRA_ALTA,
  },
  'CR-1283': {
    contaId: 'CR-1283',
    contrato: VIDA_PLENA,
    competencia: '2026-08',
    medicao: null,
    viagensDesde: '2026-09-01',
    mesAnterior: { competencia: '2026-09', valor: 22320, faturada: false },
  },
  'CP-0906': semContrato('CP-0906'),
  'CP-0904': semContrato('CP-0904'),
};

function semContrato(contaId: string): DeOndeVem {
  return {
    contaId,
    contrato: null,
    competencia: null,
    medicao: null,
    viagensDesde: null,
    mesAnterior: null,
  };
}

const CONTRATOS = new Set(['c1', 'c2', 'c3', 'c4', 'c5']);
const COBRANCA_DE_HOJE: UltimaCobranca = {
  dia: '2026-10-06',
  hora: '06:41',
  autor: 'Sr. Lessa',
  tom: 'cordial',
  contato: 'Diego Furtado',
};

function conta(numero: string, painel: PainelDoFinanceiro = PAINEL): ContaDoFinanceiro {
  return painel.contas.find((c) => c.numero === numero)!;
}

function comCobranca(painel: PainelDoFinanceiro, cobranca: UltimaCobranca): PainelDoFinanceiro {
  return {
    ...painel,
    contas: painel.contas.map((c) =>
      c.numero === 'CR-1282' ? { ...c, ultimaCobranca: cobranca } : c,
    ),
  };
}

function dados(painel = PAINEL, hora = '06:41', usuario = 'Sr. Lessa') {
  const c = conta('CR-1282', painel);
  return dadosDaCobranca(
    c,
    painel.clientes.find((x) => x.id === c.clienteId),
    painel.hoje,
    hora,
    usuario,
    'Irmãos Lessa',
  )!;
}

function passos(numero: string, painel = PAINEL) {
  return passosDaConta(conta(numero, painel), painel, DE_ONDE_VEM[numero], CONTRATOS).map((p) => [
    p.rotulo,
    p.titulo,
    p.texto,
    p.acao ? `${p.acao.texto} → ${p.acao.contratoId}` : null,
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Sem tela
// ---------------------------------------------------------------------------------------------------------

describe('Cobrança e gaveta da conta: as regras (030d)', () => {
  it('RN-5: o primeiro nome é a primeira palavra que não termina em ponto', () => {
    expect(primeiroNome('Diego Furtado')).toBe('Diego');
    expect(primeiroNome('Enf. Cláudia Reis')).toBe('Cláudia');
    expect(primeiroNome('Dr. Sr. João')).toBe('João');
  });

  it('CA-3 e RN-6: o título, o texto e as duas mensagens exatas', () => {
    const d = dados();
    expect(tituloDaCobranca(d)).toBe('Cobrar a NF 1.282 do Diego?');
    expect(textoDaCobranca(d)).toBe(
      'Atlas Log · R$ 24.200,00 · venceu em 30/09. Para Diego Furtado, Gerente Administrativo, pelo WhatsApp (31) 90000-0404.',
    );
    expect(mensagem('cordial', d)).toBe(CORDIAL);
    expect(mensagem('direto', d)).toBe(DIRETO);
  });

  it('RN-6: a saudação segue a hora; sem o mês da medição, o trecho some', () => {
    expect(['00:00', '11:59', '12:00', '17:59', '18:00', '23:59'].map(saudacao)).toEqual([
      'Bom dia',
      'Bom dia',
      'Boa tarde',
      'Boa tarde',
      'Boa noite',
      'Boa noite',
    ]);
    expect(mensagem('direto', dados(PAINEL, '14:10')).split('\n')[0]).toBe('Diego, boa tarde.');
    expect(mensagem('cordial', dados(PAINEL, '19:00')).split('\n')[0]).toBe(
      'Boa noite, Diego! Tudo bem?',
    );
    const semMes: PainelDoFinanceiro = {
      ...PAINEL,
      contas: [cr('CR-1282', 'at', null, 'NF 1.282', 24200, '2026-09-30')],
    };
    expect(mensagem('cordial', dados(semMes)).split('\n')[1]).toBe(
      'A NF 1.282 (R$ 24.200,00) venceu em 30/09 e ainda não consta como paga aqui. Consegue me passar a previsão de pagamento? Se já foi paga, me envie o comprovante, por favor.',
    );
    expect(mensagem('direto', dados(semMes)).split('\n')[1]).toBe(
      'A NF 1.282 (R$ 24.200,00) está vencida desde 30/09. Preciso da data de pagamento até amanhã, 07/10.',
    );
  });

  it('CA-4 e RN-7: o link do WhatsApp com o telefone só com números e a mensagem codificada', () => {
    const link = linkDoWhatsapp('(31) 90000-0404', CORDIAL);
    expect(link.startsWith('https://wa.me/5531900000404?text=')).toBe(true);
    expect(decodeURIComponent(link.split('?text=')[1])).toBe(CORDIAL);
    expect(link).not.toContain(' ');
  });

  it('CA-8: a assinatura é o nome de quem está logado e o da empresa', () => {
    expect(mensagem('cordial', dados(PAINEL, '06:41', 'Patrícia Moura')).split('\n')[3]).toBe(
      'Patrícia Moura — Irmãos Lessa',
    );
  });

  it('CA-6: no outro dia, a prévia direta diz "até amanhã, 08/10"', () => {
    const dia7 = { ...PAINEL, hoje: '2026-10-07', hora: '08:00' };
    expect(mensagem('direto', dados(dia7, '08:00')).split('\n')[1]).toContain(
      'Preciso da data de pagamento até amanhã, 08/10.',
    );
  });

  it('RN-11: antes da cobrança, "Cobrar o Diego" (escuro) abre o modal da NF 1.282', () => {
    const item = itensDeAtencao(PAINEL)[0];
    expect([item.titulo, item.contexto, item.acao, item.escuro]).toEqual([
      'NF 1.282 da Atlas Log está vencida',
      'Medição de agosto · venceu em 30/09 · contato: Diego Furtado, Gerente Administrativo',
      'Cobrar o Diego',
      true,
    ]);
    expect(item.destino).toEqual({ tipo: 'cobrar', contaId: 'CR-1282' });
  });

  it('CA-4 e RN-10: cobrada hoje, o item segue vencido com "Ver a nota" (claro), que abre a gaveta', () => {
    const item = itensDeAtencao(comCobranca(PAINEL, COBRANCA_DE_HOJE))[0];
    expect([item.titulo, item.contexto, item.valor, item.prazo, item.acao, !!item.escuro]).toEqual([
      'NF 1.282 da Atlas Log segue vencida',
      'Cobrança enviada ao Diego hoje às 06:41 pelo WhatsApp (tom cordial) · aguardando resposta',
      'R$ 24.200',
      'vencida há 6 dias',
      'Ver a nota',
      false,
    ]);
    expect(item.destino).toEqual({ tipo: 'conta', contaId: 'CR-1282' });
  });

  it('CA-6: no outro dia, o item volta a "está vencida", com a última cobrança, e "Cobrar o Diego"', () => {
    const dia7 = comCobranca({ ...PAINEL, hoje: '2026-10-07', hora: '08:00' }, COBRANCA_DE_HOJE);
    const item = itensDeAtencao(dia7)[0];
    expect([item.titulo, item.contexto, item.acao]).toEqual([
      'NF 1.282 da Atlas Log está vencida',
      'Medição de agosto · venceu em 30/09 · contato: Diego Furtado, Gerente Administrativo · última cobrança em 06/10',
      'Cobrar o Diego',
    ]);
    const cabeca = cabecaDaConta(conta('CR-1282', dia7), dia7, CAIXA);
    expect(cabeca.cobrada).toBe('Última cobrança: 06/10 às 06:41, por Sr. Lessa (tom cordial)');
    expect(cabeca.cobrar).toBe('Cobrar o Diego');
  });

  it('CA-10: cliente sem telefone, o item termina com "· sem telefone do contato" e não tem "Cobrar"', () => {
    const semTelefone: PainelDoFinanceiro = {
      ...PAINEL,
      clientes: PAINEL.clientes.map((c) => (c.id === 'at' ? { ...c, contatoTelefone: null } : c)),
    };
    const item = itensDeAtencao(semTelefone)[0];
    expect(item.contexto.endsWith(' · sem telefone do contato')).toBe(true);
    expect(item.acao).toBe('Ver a nota');
    expect(item.destino).toEqual({ tipo: 'conta', contaId: 'CR-1282' });
    expect(cabecaDaConta(conta('CR-1282', semTelefone), semTelefone, CAIXA).cobrar).toBeNull();
  });

  it('CA-1: o cabeçalho e o "De onde vem" da NF 1.282', () => {
    const c = cabecaDaConta(conta('CR-1282'), PAINEL, CAIXA);
    expect(c).toEqual({
      receita: true,
      titulo: 'NF 1.282 — medição ago/2026',
      sub: 'CR-1282 · Medição · Atlas Log — Centro de Distribuição',
      valor: 'R$ 24.200,00',
      status: 'Vencida',
      corDoStatus: 'vermelho',
      quando: 'vence qua, 30/09/2026',
      faixa: null,
      cobrar: 'Cobrar o Diego',
      cobrada: null,
    });
    expect(passos('CR-1282')).toEqual([
      [
        'Cliente',
        'Atlas Log — Centro de Distribuição',
        'Contato: Diego Furtado, Gerente Administrativo',
        null,
      ],
      [
        'Contrato',
        'CT-2025-009 · fixo por veículo',
        'Transporte do turno administrativo — segunda a sexta · vigência 01/11/2025 a 31/10/2027',
        'Abrir o contrato → c4',
      ],
      [
        'Medição de agosto/2026 → operação',
        'Viagens deste mês não estão no sistema',
        'Os registros de viagens começam em setembro/2026. A nota existe, mas a medição que a originou foi feita antes do Movia.',
        null,
      ],
      ['Valores do contrato', 'Em aberto R$ 48.780', 'Setembro medido: R$ 24.580', null],
    ]);
  });

  it('CA-2: a NF 1.279 deslocada, a NF 1.284 com a medição, a NF 1.276 recebida e a CP-0906 e CP-0904', () => {
    const nf1279 = cabecaDaConta(conta('CR-1279'), PAINEL, CAIXA);
    expect(nf1279.faixa).toBe('No caixa projetado entra em ter, 13/10 — fim de semana e feriado.');
    expect(nf1279.cobrar).toBeNull();

    expect(passos('CR-1284')[2]).toEqual([
      'Medição de setembro/2026 → operação',
      '84 de 84 viagens · 100,0% no horário',
      '1.488 km em linha · 1 extra · status: faturada. As viagens estão no contrato.',
      'Ver as viagens → c4',
    ]);

    const nf1276 = cabecaDaConta(conta('CR-1276'), PAINEL, CAIXA);
    expect([nf1276.status, nf1276.quando]).toEqual(['Recebida', 'recebida em 10/09/2026']);
    expect(passos('CR-1276').slice(2)).toEqual([
      [
        'Medição de julho/2026 → operação',
        'Viagens deste mês não estão no sistema',
        'Os registros de viagens começam em setembro/2026. A nota existe, mas a medição que a originou foi feita antes do Movia.',
        null,
      ],
      [
        'Valores do contrato',
        'Em aberto R$ 233.730 · recebido R$ 236.460 em setembro',
        'Setembro medido: R$ 233.020 (ainda sem nota)',
        null,
      ],
    ]);

    const cp0906 = cabecaDaConta(conta('CP-0906'), PAINEL, CAIXA);
    expect([
      cp0906.receita,
      cp0906.titulo,
      cp0906.sub,
      cp0906.valor,
      cp0906.status,
      cp0906.quando,
      cp0906.faixa,
      cp0906.cobrar,
      cp0906.cobrada,
    ]).toEqual([
      false,
      'Financiamento ônibus 1010 — parcela 14/48',
      'CP-0906 · Frota',
      'R$ 9.870,00',
      'A pagar',
      'vence qui, 15/10/2026',
      null,
      null,
      null,
    ]);
    expect(passos('CP-0906')).toEqual([
      ['Categoria', 'Frota', 'Despesa da empresa, sem contrato direto.', null],
    ]);

    expect(cabecaDaConta(conta('CP-0904'), PAINEL, CAIXA).faixa).toBe(
      'No caixa projetado sai em sex, 09/10 — fim de semana.',
    );
  });

  it('RN-3: sem contato, "Contato não cadastrado"; sem a rentabilidade, o contrato não tem "Abrir"', () => {
    const semContato: PainelDoFinanceiro = {
      ...PAINEL,
      clientes: PAINEL.clientes.map((c) =>
        c.id === 'at' ? { ...c, contatoNome: null, contatoCargo: null } : c,
      ),
    };
    expect(passos('CR-1282', semContato)[0][2]).toBe('Contato não cadastrado');
    const semAbrir = passosDaConta(conta('CR-1284'), PAINEL, DE_ONDE_VEM['CR-1284'], new Set());
    expect(semAbrir.map((p) => p.acao)).toEqual([null, null, null, null]);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Na tela
// ---------------------------------------------------------------------------------------------------------

@Component({ selector: 'mv-medicao-falsa', template: '<h1>Medição</h1>' })
class MedicaoFalsa {}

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

/** Uma aba falsa: o que a tela faz com a janela aberta no clique. */
function abaFalsa() {
  return { location: { href: '' }, close: vi.fn(), opener: {} as unknown };
}

describe('Cobrança e gaveta da conta: a tela (030d)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function carregado(url = '/financeiro?periodo=ano', painel = PAINEL) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'financeiro', component: TelaDoFinanceiro },
          { path: 'financeiro/medicoes/:id', component: MedicaoFalsa },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Sr. Lessa' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
      empresas: [],
      contato: null,
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    http.expectOne('/api/financeiro').flush(painel);
    http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    http.expectOne('/api/rentabilidade').flush(RENTABILIDADE);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  const botao = (rotulo: string, raiz: Element = document.body) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo);
  const gaveta = () => document.querySelector('aside[role="dialog"]');
  const modal = () => document.querySelector('.modal[role="dialog"]');
  const itemDaAtencao = () => tela.querySelector('.atencao .item')!;
  const passosNaTela = () => Array.from(gaveta()!.querySelectorAll('.passo')).map(texto);

  async function abrirLinha(numero: string) {
    tela.querySelector<HTMLElement>(`.linha[data-numero="${numero}"]`)!.click();
    await atualizar();
    http.expectOne(`/api/financeiro/contas/${numero}`).flush(DE_ONDE_VEM[numero]);
    await atualizar();
  }

  async function clicar(b: HTMLButtonElement | undefined) {
    expect(b).toBeDefined();
    b!.click();
    await atualizar();
  }

  async function esc() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();
  }

  // Toda chamada fora das esperadas falha aqui.
  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('CA-1: a gaveta da NF 1.282 (Este ano), "Abrir o contrato →" com "‹ Voltar", que volta à nota', async () => {
    await carregado('/financeiro?periodo=ano');
    expect(texto(tela.querySelector('.rodape-da-lista'))).toBe(
      'Período: Este ano (01/01/2026 a 31/12/2026) · ordenado por data · clique numa linha para ver de onde vem',
    );
    await abrirLinha('CR-1282');
    const topo = texto(gaveta()!.querySelector('.topo'));
    expect(topo).toBe(
      'Receita × NF 1.282 — medição ago/2026 CR-1282 · Medição · Atlas Log — Centro de Distribuição R$ 24.200,00 Vencida vence qua, 30/09/2026 Cobrar o Diego',
    );
    expect(texto(gaveta()!.querySelector('.bloco-titulo'))).toBe('De onde vem');
    expect(passosNaTela()).toEqual([
      'Cliente Atlas Log — Centro de Distribuição Contato: Diego Furtado, Gerente Administrativo',
      'Contrato CT-2025-009 · fixo por veículo Transporte do turno administrativo — segunda a sexta · vigência 01/11/2025 a 31/10/2027 Abrir o contrato →',
      'Medição de agosto/2026 → operação Viagens deste mês não estão no sistema Os registros de viagens começam em setembro/2026. A nota existe, mas a medição que a originou foi feita antes do Movia.',
      'Valores do contrato Em aberto R$ 48.780 Setembro medido: R$ 24.580',
    ]);
    expect(botao('‹ Voltar')).toBeUndefined();

    await clicar(botao('Abrir o contrato →'));
    http.expectOne('/api/rentabilidade/contratos/c4').flush(GAVETA_ATLAS);
    await atualizar();
    expect(texto(gaveta()!.querySelector('.selo-tipo'))).toBe('Contrato');
    expect(texto(gaveta()!.querySelector('h3'))).toBe('Atlas Log — Centro de Distribuição');

    await clicar(botao('‹ Voltar'));
    http.expectOne('/api/financeiro/contas/CR-1282').flush(DE_ONDE_VEM['CR-1282']);
    await atualizar();
    expect(texto(gaveta()!.querySelector('h3'))).toBe('NF 1.282 — medição ago/2026');
    expect(botao('‹ Voltar')).toBeUndefined();

    // Esc fecha a gaveta; "×" e o clique fora também.
    await esc();
    expect(gaveta()).toBeNull();
  });

  it('CA-2: a NF 1.279 com a faixa azul e sem "Cobrar"; a CP-0906 com o aviso; a NF 1.283 pela gaveta do contrato', async () => {
    await carregado();
    await abrirLinha('CR-1279');
    expect(texto(gaveta()!.querySelector('.faixa'))).toBe(
      'No caixa projetado entra em ter, 13/10 — fim de semana e feriado.',
    );
    expect(gaveta()!.querySelector('.cobrar')).toBeNull();
    await clicar(gaveta()!.querySelector<HTMLButtonElement>('.fechar')!);
    expect(gaveta()).toBeNull();

    await abrirLinha('CP-0906');
    expect(texto(gaveta()!.querySelector('.selo-tipo'))).toBe('Despesa');
    expect(passosNaTela()).toEqual(['Categoria Frota Despesa da empresa, sem contrato direto.']);
    expect(texto(gaveta()!.querySelector('.sem-ligacao'))).toBe(
      'A ligação desta conta com veículo, ordem de serviço ou folha ainda não existe no Movia.',
    );
    document.querySelector<HTMLElement>('.veu')!.click();
    await atualizar();
    expect(gaveta()).toBeNull();

    // Na gaveta do contrato (030c), a NF 1.283 abre a gaveta dela, com "‹ Voltar".
    const linha = Array.from(tela.querySelectorAll<HTMLElement>('#fin-rent .linha.contrato')).find(
      (l) => texto(l).includes('CT-2026-001'),
    )!;
    linha.click();
    await atualizar();
    http.expectOne('/api/rentabilidade/contratos/c5').flush(GAVETA_VIDA_PLENA);
    await atualizar();
    await clicar(gaveta()!.querySelector<HTMLButtonElement>('button.nota[data-numero="CR-1283"]')!);
    http.expectOne('/api/financeiro/contas/CR-1283').flush(DE_ONDE_VEM['CR-1283']);
    await atualizar();
    expect(texto(gaveta()!.querySelector('h3'))).toBe('NF 1.283 — medição ago/2026');
    expect(botao('‹ Voltar')).toBeDefined();
  });

  it('CA-3: "Cobrar o Diego" abre o modal com a prévia cordial; "Direto" troca a prévia; Esc e "Voltar" fecham sem gravar', async () => {
    await carregado();
    const cobrar = botao('Cobrar o Diego', itemDaAtencao());
    expect(cobrar!.classList).toContain('botao-escuro');
    await clicar(cobrar);
    expect(texto(modal()!.querySelector('h3'))).toBe('Cobrar a NF 1.282 do Diego?');
    expect(texto(modal()!.querySelector('.texto'))).toBe(
      'Atlas Log · R$ 24.200,00 · venceu em 30/09. Para Diego Furtado, Gerente Administrativo, pelo WhatsApp (31) 90000-0404.',
    );
    expect(texto(modal()!.querySelector('.pilula.ativa'))).toBe('Cordial');
    expect(modal()!.querySelector('.balao')!.textContent).toBe(CORDIAL);
    expect(texto(modal()!.querySelector('.anexo'))).toBe(
      'PDF A nota em PDF ainda não existe no Movia. Anexe pelo WhatsApp, se precisar.',
    );
    expect(texto(modal()!.querySelector('.aviso'))).toBe(
      'Nada é enviado sem a sua aprovação. O envio fica registrado na nota.',
    );

    await clicar(botao('Direto', modal()!));
    expect(modal()!.querySelector('.balao')!.textContent).toBe(DIRETO);

    await esc();
    expect(modal()).toBeNull();

    // Pela gaveta: o modal por cima; Esc fecha só o modal; "Voltar" também.
    await abrirLinha('CR-1282');
    await clicar(botao('Cobrar o Diego', gaveta()!));
    expect(modal()).not.toBeNull();
    await esc();
    expect(modal()).toBeNull();
    expect(gaveta()).not.toBeNull();
    await clicar(botao('Cobrar o Diego', gaveta()!));
    await clicar(botao('Voltar', modal()!));
    expect(modal()).toBeNull();
    expect(gaveta()).not.toBeNull();
  });

  it('CA-4: "Aprovar e enviar" registra, abre o WhatsApp, fecha o modal, avisa e muda o item e a gaveta', async () => {
    await carregado();
    const aba = abaFalsa();
    const abrir = vi.spyOn(window, 'open').mockReturnValue(aba as unknown as Window);
    await clicar(botao('Cobrar o Diego', itemDaAtencao()));
    await clicar(botao('Aprovar e enviar', modal()!));

    // A aba abre no clique, em branco; o WhatsApp só depois do registro.
    expect(abrir).toHaveBeenCalledWith('', '_blank');
    expect(aba.opener).toBeNull();
    expect(aba.location.href).toBe('');
    const pedido = http.expectOne('/api/financeiro/contas/CR-1282/cobrancas');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ tom: 'cordial', texto: CORDIAL });
    pedido.flush(COBRANCA_DE_HOJE);
    await atualizar();

    expect(aba.location.href).toBe(linkDoWhatsapp('(31) 90000-0404', CORDIAL));
    expect(aba.location.href.startsWith('https://wa.me/5531900000404?text=')).toBe(true);
    expect(decodeURIComponent(aba.location.href.split('?text=')[1])).toBe(CORDIAL);
    expect(modal()).toBeNull();
    expect(texto(document.querySelector('.aviso-da-cobranca'))).toBe(
      '✓ Cobrança enviada ao Diego pelo WhatsApp · registrada na NF 1.282',
    );
    expect(texto(itemDaAtencao().querySelector('.item-titulo'))).toBe(
      'NF 1.282 da Atlas Log segue vencida',
    );
    expect(texto(itemDaAtencao().querySelector('.apoio'))).toBe(
      'Cobrança enviada ao Diego hoje às 06:41 pelo WhatsApp (tom cordial) · aguardando resposta',
    );
    const verANota = botao('Ver a nota', itemDaAtencao());
    expect(verANota!.classList).toContain('botao-claro');

    await clicar(verANota);
    http.expectOne('/api/financeiro/contas/CR-1282').flush(DE_ONDE_VEM['CR-1282']);
    await atualizar();
    expect(texto(gaveta()!.querySelector('.cobrada'))).toBe(
      '✓ Cobrança enviada ao Diego hoje às 06:41 · aguardando resposta',
    );
    expect(botao('Cobrar o Diego', gaveta()!)).toBeUndefined();
  });

  it('CA-4: recarregar a página mantém o item e a gaveta da cobrança de hoje', async () => {
    await carregado('/financeiro?periodo=ano', comCobranca(PAINEL, COBRANCA_DE_HOJE));
    expect(texto(itemDaAtencao().querySelector('.item-titulo'))).toBe(
      'NF 1.282 da Atlas Log segue vencida',
    );
    await abrirLinha('CR-1282');
    expect(texto(gaveta()!.querySelector('.cobrada'))).toBe(
      '✓ Cobrança enviada ao Diego hoje às 06:41 · aguardando resposta',
    );
    expect(gaveta()!.querySelector('.cobrar')).toBeNull();
  });

  it('CA-5: clique duplo faz uma chamada só, com o botão desabilitado; falha mantém o modal, com o erro, e fecha a aba', async () => {
    await carregado();
    const aba = abaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(aba as unknown as Window);
    await clicar(botao('Cobrar o Diego', itemDaAtencao()));
    const aprovar = botao('Aprovar e enviar', modal()!)!;
    aprovar.click();
    aprovar.click();
    await atualizar();
    expect(aprovar.disabled).toBe(true);
    http
      .expectOne('/api/financeiro/contas/CR-1282/cobrancas')
      .flush({ title: 'Esta nota já foi cobrada hoje.' }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível registrar a cobrança. Tente de novo.',
    );
    expect(aba.close).toHaveBeenCalled();
    expect(aba.location.href).toBe('');
    expect(aprovar.disabled).toBe(false);
    expect(document.querySelector('.aviso-da-cobranca')).toBeNull();

    // Sem conexão: o mesmo.
    aprovar.click();
    await atualizar();
    http
      .expectOne('/api/financeiro/contas/CR-1282/cobrancas')
      .error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível registrar a cobrança. Tente de novo.',
    );
    expect(aba.location.href).toBe('');
    expect(texto(itemDaAtencao().querySelector('.item-titulo'))).toBe(
      'NF 1.282 da Atlas Log está vencida',
    );
  });

  it('CA-6: no outro dia, o item e a gaveta mostram a última cobrança, e a prévia direta diz 08/10', async () => {
    const dia7 = comCobranca({ ...PAINEL, hoje: '2026-10-07', hora: '08:00' }, COBRANCA_DE_HOJE);
    await carregado('/financeiro?periodo=ano', dia7);
    expect(texto(itemDaAtencao().querySelector('.item-titulo'))).toBe(
      'NF 1.282 da Atlas Log está vencida',
    );
    expect(
      texto(itemDaAtencao().querySelector('.apoio')).endsWith('· última cobrança em 06/10'),
    ).toBe(true);
    await abrirLinha('CR-1282');
    expect(texto(gaveta()!.querySelector('.cobrada'))).toBe(
      '✓ Última cobrança: 06/10 às 06:41, por Sr. Lessa (tom cordial)',
    );
    await clicar(botao('Cobrar o Diego', gaveta()!));
    await clicar(botao('Direto', modal()!));
    expect(modal()!.querySelector('.balao')!.textContent).toContain(
      'Preciso da data de pagamento até amanhã, 08/10.',
    );
  });

  it('Estados: a gaveta mostra o esqueleto e, se a API falha, o erro com "Tentar de novo"', async () => {
    await carregado();
    tela.querySelector<HTMLElement>('.linha[data-numero="CR-1282"]')!.click();
    await atualizar();
    expect(gaveta()!.querySelector('.esqueleto[aria-busy="true"]')).not.toBeNull();
    // O cabeçalho sai do painel, sem esperar.
    expect(texto(gaveta()!.querySelector('h3'))).toBe('NF 1.282 — medição ago/2026');
    http
      .expectOne('/api/financeiro/contas/CR-1282')
      .flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(gaveta()!.querySelector('[role="alert"] p'))).toBe(
      'Não foi possível carregar de onde vem a conta. Verifique sua conexão e tente de novo.',
    );
    await clicar(botao('Tentar de novo', gaveta()!));
    http.expectOne('/api/financeiro/contas/CR-1282').flush(DE_ONDE_VEM['CR-1282']);
    await atualizar();
    expect(passosNaTela()).toHaveLength(4);
  });
});
