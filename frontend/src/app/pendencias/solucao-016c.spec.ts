import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ModalAvisar } from './modal-avisar';
import { ModalDaSolucao } from './modal-da-solucao';
import { DadosDoEncerramento, ModalEncerrar } from './modal-encerrar';
import { PainelDaPendencia } from './painel-da-pendencia';
import { EntradaDoHistorico, Pendencia, linhasDoHistorico } from './pendencia';
import { Aplicada, Opcao, Solucao } from './solucao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 06/10/2026, 06:40 em São Paulo, como na massa. */
const AGORA = new Date('2026-10-06T06:40:00-03:00');

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return AGORA;
  }
}

@Component({ template: '' })
class Vazio {}

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

const MARCADA: Opcao = { mostrar: true, disponivel: true, marcada: true };
const ESCONDIDA: Opcao = { mostrar: false, disponivel: false, marcada: false };

/** O aviso do 1009 do seed (RN-12). */
const AVISO_1009: Pendencia = {
  id: 'p1009',
  tipo: 'problema',
  origem: 'manual',
  categoria: 'quebrou',
  nomeDaCategoria: 'Quebrou / não liga',
  alvo: { tipo: 'veiculo', id: 'v1009', rotulo: 'ônibus 1009', tipoDoVeiculo: 'onibus', prefixo: '1009', ativo: true },
  impedeRodar: true,
  observacao: 'Pane elétrica: não ligou após a parada no ponto 2 (Av. Babita Camargos, 800).',
  responsavel: { papel: 'trafego', pessoaId: 'u-julio', pessoa: 'Júlio Ramos', rotulo: 'Tráfego · Júlio Ramos' },
  prazo: null,
  status: 'em_andamento',
  avisadaPor: 'Júlio Ramos',
  avisadaEm: '2026-10-06T08:29:00Z',
  versao: 0,
  podeAssumir: true,
  ocorrencia: { id: 'oc0405', numero: 'OC-0405', tipo: 'quebra' },
  os: { id: 'os0241', numero: 'OS-0241', status: 'em_diagnostico' },
  encerramento: null,
  solucaoAplicada: false,
};

function viagem(numero: string, saida: string, motorista: string) {
  return {
    id: 'v' + numero,
    numero,
    saida,
    chegada: null,
    linha: '302',
    contrato: 'CT-2023-011',
    cliente: 'Metalúrgica Ferrovale',
    veiculoId: 'v1009',
    veiculo: '1009',
    motoristaId: 'm-' + motorista,
    motorista,
    substituto: { id: 'v1007', rotulo: '1007', nome: 'ônibus 1007', motivo: null },
  };
}

/** A solução do 1009 (CA-2). */
const SOLUCAO_1009: Solucao = {
  campo: 'veiculo',
  afetadas: [
    viagem('031', '14:10', 'Bruno Carvalho'),
    viagem('034', '15:05', 'Vinícius Lima'),
    viagem('051', '23:53', 'Bruno Carvalho'),
  ],
  emAndamento: [],
  avisos: [],
  nenhuma: null,
  consertoRapido: null,
  prazoSugerido: null,
  substituto: 'Usar o ônibus 1007 nas 3 viagens',
  motivo: '46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
  semSubstituto: null,
  trocar: MARCADA,
  avisarMotoristas: MARCADA,
  avisarCliente: MARCADA,
  abrirConserto: ESCONDIDA,
  mensagensAosMotoristas: [
    {
      para: 'Bruno Carvalho',
      telefone: '(31) 90000-1020',
      texto: '*Irmãos Lessa — escala de hoje (06/10) alterada*\nBruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).',
      whatsapp: 'https://wa.me/5531900001020?text=x',
    },
    {
      para: 'Vinícius Lima',
      telefone: '(31) 90000-1021',
      texto: '*Irmãos Lessa — escala de hoje (06/10) alterada*\nVinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).',
      whatsapp: 'https://wa.me/5531900001021?text=y',
    },
  ],
  mensagensAoCliente: [
    {
      para: 'Sílvia Rangel, Metalúrgica Ferrovale',
      telefone: '(31) 90000-0303',
      texto: 'Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus 1007.',
      whatsapp: 'https://wa.me/5531900000303?text=z',
    },
  ],
  consertoAberto: {
    id: 'os0241',
    numero: 'OS-0241',
    status: 'em_diagnostico',
    texto: 'Conserto já aberto: OS-0241 (em diagnóstico).',
  },
};

const APLICADA: Aplicada = {
  pendencia: 'p1009',
  mensagem: 'Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados.',
  os: null,
  motoristas: SOLUCAO_1009.mensagensAosMotoristas,
  clientes: SOLUCAO_1009.mensagensAoCliente,
};

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('"Ver solução sugerida" (016c)', () => {
  let fixture: ComponentFixture<ModalDaSolucao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(pendencia: Pendencia = AVISO_1009) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDaSolucao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: pendencia },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDaSolucao);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function responder(s: Solucao | null, status = 200) {
    // "Quem cuida?" com o Júlio abre "Outra pessoa" e lê a equipe.
    http.match('/api/pendencias/equipe').forEach((r) => r.flush([]));
    const pedido = http.expectOne('/api/solucao/avisos/p1009');
    if (s) {
      pedido.flush(s);
    } else {
      pedido.flush({ title: 'Erro' }, { status, statusText: 'Erro' });
    }
    await atualizar();
  }

  const botao = (texto: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto);
  // 041: as caixas de marcar do design; o título fica em .titulo-da-opcao e "Abrir pendência" está sempre lá.
  const opcoes = () =>
    Array.from(tela.querySelectorAll('.opcao-da-solucao'))
      .filter((o) => limpo(o.querySelector('.titulo-da-opcao')) !== 'Abrir pendência')
      .map(
        (o) =>
          `${limpo(o.querySelector('.titulo-da-opcao'))}: ${(o.querySelector('input') as HTMLInputElement).checked}`,
      );

  afterEach(() => {
    try {
      http?.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('CA-2: as viagens afetadas, o 1007 com o motivo, as opções marcadas com as prévias e o conserto já aberto', async () => {
    await montar();
    await responder(SOLUCAO_1009);

    expect(Array.from(tela.querySelectorAll('.afetadas .hora')).map((l) => limpo(l))).toEqual([
      '14:10',
      '15:05',
      '23:53',
    ]);
    expect(Array.from(tela.querySelectorAll('.afetadas .quem')).map((l) => limpo(l))).toEqual([
      'Bruno Carvalho · 1009',
      'Vinícius Lima · 1009',
      'Bruno Carvalho · 1009',
    ]);
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Ônibus 1007');
    expect(limpo(tela.querySelector('.substituto .motivo'))).toBe(
      '46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
    );
    expect(opcoes()).toEqual([
      'Trocar nas viagens afetadas: true',
      'Avisar os motoristas pelo WhatsApp: true',
      'Avisar o cliente: true',
    ]);
    expect(limpo(tela.querySelector('.previa-dos-motoristas .texto-da-previa'))).toContain(
      'Bruno Carvalho: viagens 031 (14:10) e 051 (23:53)',
    );
    expect(limpo(tela.querySelector('.previa-dos-motoristas .texto-da-previa'))).toContain(
      'Vinícius Lima: viagem 034 (15:05)',
    );
    expect(limpo(tela.querySelector('.previa-do-cliente .texto-da-previa'))).toBe(
      'Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus 1007.',
    );
    expect(limpo(tela.querySelector('.conserto-aberto'))).toBe(
      'Conserto já aberto: OS-0241 (em diagnóstico). Ver ordem de serviço',
    );
    expect(tela.querySelector('.conserto-aberto a')!.getAttribute('href')).toBe('/manutencao/os/os0241');
    // 041: o Júlio, do Tráfego, fica no segmento "Tráfego".
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Tráfego');
    expect(limpo(tela.querySelector('.quem-cuida'))).toBe('Júlio Ramos, tráfego');
  });

  it('CA-3: "Resolver agora" com dois cliques manda um pedido só e mostra a mensagem final com os links do WhatsApp', async () => {
    await montar();
    await responder(SOLUCAO_1009);

    botao('Resolver agora')!.click();
    botao('Aplicando…')?.click();
    await atualizar();
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/solucao/aplicar');
    expect(pedido.request.body).toEqual({
      pendenciaId: 'p1009',
      quemCuida: null,
      trocar: true,
      avisarMotoristas: true,
      avisarCliente: true,
      abrirConserto: false,
      viagens: ['031', '034', '051'].map((n) => ({
        id: 'v' + n,
        veiculoAtual: 'v1009',
        motoristaAtual: n === '034' ? 'm-Vinícius Lima' : 'm-Bruno Carvalho',
        substituto: 'v1007',
      })),
    });
    pedido.flush(APLICADA);
    await atualizar();

    expect(limpo(tela.querySelector('h2'))).toBe('Solução aplicada');
    expect(limpo(tela.querySelector('.feito'))).toBe(
      '✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego',
    );
    expect(
      Array.from(tela.querySelectorAll<HTMLAnchorElement>('.mensagens a')).map((a) => a.href),
    ).toEqual([
      'https://wa.me/5531900001020?text=x',
      'https://wa.me/5531900001021?text=y',
      'https://wa.me/5531900000303?text=z',
    ]);
    botao('Fechar')!.click();
    expect(fechar).toHaveBeenCalledWith({
      mensagem: '✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego',
      mudou: true,
    });
  });

  it('CA-7: sem substituto, "Trocar" indisponível e o link para a Escala', async () => {
    await montar();
    await responder({
      ...SOLUCAO_1009,
      substituto: null,
      motivo: null,
      semSubstituto: 'Nenhum ônibus livre atende estas viagens. Troque pela Escala.',
      afetadas: SOLUCAO_1009.afetadas.map((v) => ({ ...v, substituto: null })),
      trocar: { mostrar: true, disponivel: false, marcada: false },
      avisarMotoristas: { mostrar: true, disponivel: false, marcada: false },
      avisarCliente: ESCONDIDA,
      mensagensAosMotoristas: [],
      mensagensAoCliente: [],
    });

    // 041: a linha de apoio do design no lugar do texto da 016c, com o link para a Escala.
    expect(limpo(tela.querySelector('.opcao-da-solucao .apoio'))).toBe(
      'Sem substituto livre agora — o tráfego precisa escalar alguém',
    );
    expect(tela.querySelector('.link-da-linha')!.getAttribute('href')).toBe('/escala');
    const trocar = tela.querySelector<HTMLInputElement>('.opcao-da-solucao input')!;
    expect(trocar.disabled).toBe(true);
    expect(trocar.checked).toBe(false);
    expect(botao('Resolver agora')).toBeUndefined();
  });

  it('CA-15: sem opção que o perfil possa marcar, as viagens e o substituto aparecem, sem "Resolver agora"', async () => {
    await montar();
    await responder({
      ...SOLUCAO_1009,
      trocar: ESCONDIDA,
      avisarMotoristas: ESCONDIDA,
      avisarCliente: ESCONDIDA,
    });

    expect(tela.querySelectorAll('.afetadas li')).toHaveLength(3);
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Ônibus 1007');
    expect(opcoes()).toEqual([]);
    expect(botao('Resolver agora')).toBeUndefined();
    expect(botao('Só registrar')).toBeTruthy();
  });

  it('CA-17: linhas-esqueleto enquanto carrega; falha com "Tentar de novo"', async () => {
    await montar();
    expect(tela.querySelectorAll('.solucao .esqueleto').length).toBeGreaterThan(0);
    await responder(null, 500);
    expect(limpo(tela.querySelector('.falha-da-solucao p'))).toBe('Não foi possível calcular a solução agora.');
    botao('Tentar de novo')!.click();
    await responder(SOLUCAO_1009);
    expect(tela.querySelectorAll('.afetadas li')).toHaveLength(3);
  });

  it('CA-17: sem rede ao resolver, as escolhas ficam e a mensagem aparece', async () => {
    await montar();
    await responder(SOLUCAO_1009);
    (tela.querySelectorAll<HTMLInputElement>('.opcao-da-solucao input')[2]).click();
    await atualizar();
    botao('Resolver agora')!.click();
    http
      .expectOne('/api/solucao/aplicar')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(limpo(tela.querySelector('.falha'))).toBe(
      'Não foi possível aplicar a solução agora. Verifique sua conexão e tente de novo.',
    );
    expect(opcoes()).toEqual([
      'Trocar nas viagens afetadas: true',
      'Avisar os motoristas pelo WhatsApp: true',
      'Avisar o cliente: false',
    ]);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-17 e RN-7: a escala mudada mostra a mensagem e recalcula a solução', async () => {
    await montar();
    await responder(SOLUCAO_1009);
    botao('Resolver agora')!.click();
    http
      .expectOne('/api/solucao/aplicar')
      .flush({ title: 'A escala mudou. A solução foi atualizada.' }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    // 041: no lugar do aviso laranja.
    expect(limpo(tela.querySelector('.escala-mudou'))).toBe('A escala mudou. A solução foi atualizada.');
    await responder(SOLUCAO_1009);
  });

  it('CA-9: a falha no servidor diz que nada foi alterado e mantém as escolhas', async () => {
    await montar();
    await responder(SOLUCAO_1009);
    botao('Resolver agora')!.click();
    http.expectOne('/api/solucao/aplicar').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.falha'))).toBe(
      'Não foi possível aplicar a solução agora. Nada foi alterado.',
    );
    expect(opcoes()[0]).toBe('Trocar nas viagens afetadas: true');
  });
});

describe('"Reportar um problema" com a solução (016c)', () => {
  let fixture: ComponentFixture<ModalAvisar>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar() {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalAvisar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } } },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao('diretor'));
    fixture = TestBed.createComponent(ModalAvisar);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botao = (texto: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto);

  async function pneuFuradoNaoRoda() {
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.categoria'))
      .find((c) => limpo(c).includes('Pneu furado'))!
      .click();
    await atualizar();
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.resposta'))
      .find((r) => limpo(r.querySelector('b')) === 'Não')!
      .click();
    await atualizar();
    botao('Ver solução sugerida')!.click();
    await atualizar();
    http
      .expectOne((r) => r.url === '/api/pendencias/repetido')
      .flush(null, { status: 204, statusText: 'No Content' });
  }

  afterEach(() => {
    try {
      http?.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('CA-5: conserto rápido até 12:05, "Trocar" desmarcada e o prazo preenchido; "Só registrar" grava sem trocar', async () => {
    await montar();
    await pneuFuradoNaoRoda();
    const pedido = http.expectOne((r) => r.url === '/api/solucao');
    expect(pedido.request.params.get('categoria')).toBe('pneu_furado');
    expect(pedido.request.params.get('veiculoId')).toBe('v1014');
    expect(pedido.request.params.get('impedeRodar')).toBe('true');
    pedido.flush({
      ...SOLUCAO_1009,
      afetadas: [viagem('019', '12:35', 'Leandro'), viagem('025', '13:25', 'Robson'), viagem('045', '21:45', 'Leandro')],
      consertoRapido: 'Nenhuma viagem afetada se resolvido até 12:05',
      prazoSugerido: '2026-10-06T12:05',
      trocar: { mostrar: true, disponivel: true, marcada: false },
      avisarMotoristas: { mostrar: true, disponivel: true, marcada: false },
      avisarCliente: { mostrar: true, disponivel: true, marcada: false },
      abrirConserto: { mostrar: true, disponivel: true, marcada: false },
      consertoAberto: null,
    });
    await atualizar();

    expect(limpo(tela.querySelector('h2'))).toBe('Solução sugerida');
    // 041: o texto do design para o pneu, e "Abrir pendência" sempre marcada no fim.
    expect(limpo(tela.querySelector('.conserto-rapido'))).toBe(
      'Nenhuma viagem afetada se o pneu for trocado até 12:05',
    );
    const marcadas = Array.from(tela.querySelectorAll<HTMLInputElement>('.opcao-da-solucao input')).map(
      (i) => i.checked,
    );
    expect(marcadas).toEqual([false, false, false, false, true]);
    expect(tela.querySelector<HTMLInputElement>('#mv-prazo-hora')!.value).toBe('12:05');
    expect(botao('Resolver agora')!.disabled).toBe(true);

    botao('Só registrar')!.click();
    await atualizar();
    const aviso = http.expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias');
    expect(aviso.request.body.prazo).toBe('2026-10-06T12:05');
    expect(aviso.request.body.papel).toBe('manutencao');
    aviso.flush({ ...AVISO_1009, id: 'p1014' });
    expect(fechar).toHaveBeenCalledWith({
      id: 'p1014',
      mensagem: 'Problema registrado. Fica nos alertas até alguém decidir.',
    });
  });

  it('CA-17: enquanto a solução carrega, "Só registrar" já funciona', async () => {
    await montar();
    await pneuFuradoNaoRoda();
    const solucao = http.expectOne((r) => r.url === '/api/solucao');
    // 041: o botão mostra "Cruzando com a escala…" e, se a solução demora, ela abre com os esqueletos.
    expect(botao('Cruzando com a escala…')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 900));
    await atualizar();
    expect(tela.querySelectorAll('.solucao .esqueleto').length).toBeGreaterThan(0);
    botao('Só registrar')!.click();
    await atualizar();
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias').flush({ ...AVISO_1009, id: 'p1014' });
    expect(fechar).toHaveBeenCalled();
    solucao.flush(SOLUCAO_1009);
  });

  it('CA-8: "Abrir o conserto na oficina" sem trocar manda o aviso, o conserto e nenhuma viagem', async () => {
    await montar();
    await pneuFuradoNaoRoda();
    http.expectOne((r) => r.url === '/api/solucao').flush({
      ...SOLUCAO_1009,
      trocar: { mostrar: true, disponivel: true, marcada: false },
      avisarMotoristas: { mostrar: true, disponivel: true, marcada: false },
      avisarCliente: { mostrar: true, disponivel: true, marcada: false },
      abrirConserto: { mostrar: true, disponivel: true, marcada: true },
      consertoAberto: null,
    });
    await atualizar();
    botao('Resolver agora')!.click();
    await atualizar();
    const pedido = http.expectOne('/api/solucao/aplicar');
    expect(pedido.request.body).toEqual(
      expect.objectContaining({
        trocar: false,
        abrirConserto: true,
        viagens: [],
        aviso: expect.objectContaining({ categoria: 'pneu_furado', veiculoId: 'v1014', impedeRodar: true }),
      }),
    );
    pedido.flush({ pendencia: 'p1014', mensagem: 'Feito: conserto aberto (OS-0242).', os: { id: 'os1', numero: 'OS-0242' }, motoristas: [], clientes: [] });
    expect(fechar).toHaveBeenCalledWith({
      id: 'p1014',
      mensagem: '✓ Pronto — conserto aberto (OS-0242) · pendência: Oficina',
    });
  });
});

describe('"Dar como resolvido" e "Cancelar aviso" (016c)', () => {
  let fixture: ComponentFixture<ModalEncerrar>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoEncerramento) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalEncerrar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalEncerrar);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function escrever(texto: string) {
    const campo = tela.querySelector<HTMLTextAreaElement>('textarea')!;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  const botao = (texto: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto)!;

  afterEach(() => {
    try {
      http?.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('CA-10: sem o texto, "Conte o que foi feito."; com ele, resolve e fecha com a mensagem da oficina', async () => {
    await montar({ pendencia: AVISO_1009, tipo: 'resolver' });
    expect(limpo(tela.querySelector('h2'))).toBe('Dar como resolvido');
    expect(limpo(tela.querySelector('label'))).toBe('O que foi feito?');
    botao('Dar como resolvido').click();
    await atualizar();
    expect(limpo(tela.querySelector('.erro'))).toBe('Conte o que foi feito.');
    http.expectNone('/api/pendencias/p1009/resolver');

    await escrever('Ônibus rebocado; o conserto segue na OS-0241.');
    botao('Dar como resolvido').click();
    const pedido = http.expectOne('/api/pendencias/p1009/resolver');
    expect(pedido.request.body).toEqual({ texto: 'Ônibus rebocado; o conserto segue na OS-0241.' });
    const mensagem = 'Aviso resolvido. O ônibus 1009 continua na oficina até a OS-0241 ser concluída.';
    pedido.flush({ pendencia: { ...AVISO_1009, status: 'resolvida' }, mensagem });
    expect(fechar).toHaveBeenCalledWith({ pendencia: { ...AVISO_1009, status: 'resolvida' }, mensagem });
  });

  it('CA-12: cancelar pede o motivo, avisa que as trocas e o conserto continuam valendo e grava', async () => {
    await montar({ pendencia: { ...AVISO_1009, solucaoAplicada: true }, tipo: 'cancelar' });
    expect(limpo(tela.querySelector('h2'))).toBe('Cancelar este aviso?');
    expect(tela.textContent).toContain('O aviso sai das listas e fica no histórico, com o motivo. Nada é apagado.');
    expect(limpo(tela.querySelector('.repetido'))).toBe('As trocas e o conserto já feitos continuam valendo.');
    await escrever('   ');
    botao('Cancelar aviso').click();
    await atualizar();
    expect(limpo(tela.querySelector('.erro'))).toBe('Informe o motivo.');

    await escrever('Avisei no ônibus errado.');
    botao('Cancelar aviso').click();
    http
      .expectOne('/api/pendencias/p1009/cancelar')
      .flush({ ...AVISO_1009, status: 'cancelada' });
    expect(fechar).toHaveBeenCalledWith({
      pendencia: { ...AVISO_1009, status: 'cancelada' },
      mensagem: 'Aviso cancelado.',
    });
  });

  it('CA-12: o 409 do aviso já resolvido aparece no modal', async () => {
    await montar({ pendencia: AVISO_1009, tipo: 'cancelar' });
    await escrever('Engano.');
    botao('Cancelar aviso').click();
    http
      .expectOne('/api/pendencias/p1009/cancelar')
      .flush({ title: 'Este aviso já foi resolvido.' }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(limpo(tela.querySelector('.falha'))).toBe('Este aviso já foi resolvido.');
  });
});

describe('Painel do aviso com as ligações e o encerramento (016c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(p: Pendencia) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'pendencias/:id', component: PainelDaPendencia },
          { path: '**', component: Vazio },
        ]),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/pendencias/${p.id}`);
    http.expectOne(`/api/pendencias/${p.id}`).flush(p);
    await atualizar();
    http.expectOne((r) => r.url === `/api/pendencias/${p.id}/historico`).flush({
      itens: [],
      pagina: 0,
      total: 0,
      temMais: false,
    });
    await atualizar();
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const botoes = () =>
    Array.from(tela.querySelectorAll('.acoes-da-pendencia button')).map((b) => limpo(b));

  afterEach(() => {
    try {
      http?.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('CA-13 e CA-18: o aviso do 1009 com a ocorrência e o conserto, as ações e o histórico vazio', async () => {
    await abrir(AVISO_1009);
    expect(botoes()).toEqual([
      'Ver solução sugerida',
      'Trocar responsável',
      'Assumir',
      'Dar como resolvido',
      'Cancelar aviso',
    ]);
    const links = Array.from(tela.querySelectorAll<HTMLAnchorElement>('.ligacoes a'));
    expect(links.map((a) => limpo(a))).toEqual(['Ocorrência OC-0405', 'Conserto OS-0241 · Em diagnóstico']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ocorrencias/oc0405', '/manutencao/os/os0241']);
    expect(tela.textContent).toContain('Nenhuma mudança registrada no sistema.');
  });

  it('CA-10: resolvido mostra quem, quando e o que foi feito, sem botões', async () => {
    await abrir({
      ...AVISO_1009,
      status: 'resolvida',
      encerramento: {
        por: 'Edson Pires',
        em: '2026-10-06T09:40:00Z',
        texto: 'Ônibus rebocado; o conserto segue na OS-0241.',
      },
    });
    expect(botoes()).toEqual([]);
    expect(limpo(tela.querySelector('.encerramento'))).toBe(
      'Resolvido por Edson Pires · 06/10/2026, 06:40: Ônibus rebocado; o conserto segue na OS-0241.',
    );
  });

  it('CA-12: cancelado mostra o motivo', async () => {
    await abrir({
      ...AVISO_1009,
      status: 'cancelada',
      encerramento: { por: 'Sr. Lessa', em: '2026-10-06T09:40:00Z', texto: 'Avisei no ônibus errado.' },
    });
    expect(limpo(tela.querySelector('.encerramento'))).toBe(
      'Cancelado por Sr. Lessa · 06/10/2026, 06:40 · Motivo: Avisei no ônibus errado.',
    );
  });

  it('CA-3: "Ver solução sugerida" abre o modal com o aviso e, ao aplicar, recarrega o painel', async () => {
    await abrir(AVISO_1009);
    const abrirModal = vi
      .spyOn(TestBed.inject(Dialog), 'open')
      .mockReturnValue({ closed: of({ mensagem: '✓ Pronto — …', mudou: true }) } as never);
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => limpo(b) === 'Ver solução sugerida')!
      .click();
    await atualizar();
    expect(abrirModal).toHaveBeenCalledWith(ModalDaSolucao, expect.objectContaining({ data: AVISO_1009 }));
    http.expectOne('/api/pendencias/p1009').flush({ ...AVISO_1009, solucaoAplicada: true, versao: 1 });
    await atualizar();
    http.expectOne((r) => r.url === '/api/pendencias/p1009/historico').flush({
      itens: [],
      pagina: 0,
      total: 0,
      temMais: false,
    });
  });
});

describe('Histórico do aviso (016c, RN-18)', () => {
  const entrada = (e: Partial<EntradaDoHistorico>): EntradaDoHistorico => ({
    ocorridoEm: '2026-10-06T09:40:00Z',
    autorNome: 'Sr. Lessa',
    operacao: 'alteracao',
    alteracoes: [],
    ...e,
  });

  it('a solução aplicada, o que foi feito e o cancelamento com o motivo', () => {
    expect(
      linhasDoHistorico(
        entrada({
          alteracoes: [
            {
              campo: 'solucao',
              antes: null,
              depois:
                'Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados · cliente avisado',
            },
          ],
        }),
        'veiculo',
        AGORA,
      ),
    ).toEqual([
      'Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados · cliente avisado',
    ]);
    expect(
      linhasDoHistorico(
        entrada({
          alteracoes: [
            { campo: 'status', antes: 'em_andamento', depois: 'resolvida' },
            { campo: 'resolucao', antes: null, depois: 'Pneu trocado na garagem às 09:40.' },
          ],
        }),
        'veiculo',
        AGORA,
      ),
    ).toEqual(['Status: Em andamento → Resolvida', 'O que foi feito: Pneu trocado na garagem às 09:40.']);
    expect(
      linhasDoHistorico(
        entrada({
          operacao: 'cancelamento',
          motivo: 'avisado no ônibus errado.',
          alteracoes: [{ campo: 'status', antes: 'aberta', depois: 'cancelada' }],
        }),
        'veiculo',
        AGORA,
      ),
    ).toEqual(['Status: Aberta → Cancelada', 'Motivo: avisado no ônibus errado.']);
  });
});
