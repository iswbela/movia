import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { DadosDoAviso, ModalAvisar } from './modal-avisar';
import { ModalTrocarResponsavel } from './modal-trocar-responsavel';
import { PainelDaPendencia } from './painel-da-pendencia';
import {
  EntradaDoHistorico,
  OpcaoDeAlvo,
  Pendencia,
  linhasDoHistorico,
  textoDoPrazo,
} from './pendencia';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 06/10/2026, 06:40 em São Paulo, como na massa. */
let agora = new Date('2026-10-06T06:40:00-03:00');

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return agora;
  }
}

const OPCOES: OpcaoDeAlvo[] = [
  {
    tipo: 'veiculo',
    id: 'v1014',
    rotulo: 'micro 1014',
    tipoDoVeiculo: 'micro',
    temViagemHoje: true,
    prefixo: '1014',
    proximaSaida: '12:35',
    linha: '202',
    cliente: 'Laticínios Vertente',
    situacao: null,
  },
  {
    tipo: 'veiculo',
    id: 'v1003',
    rotulo: 'ônibus 1003',
    tipoDoVeiculo: 'onibus',
    temViagemHoje: true,
    prefixo: '1003',
    proximaSaida: '13:05',
    linha: '103',
    cliente: 'Mineração Pedra Alta',
    situacao: null,
  },
  {
    tipo: 'veiculo',
    id: 'v1010',
    rotulo: 'ônibus 1010',
    tipoDoVeiculo: 'onibus',
    temViagemHoje: false,
    prefixo: '1010',
    proximaSaida: null,
    linha: null,
    cliente: null,
    situacao: 'reserva · na garagem',
  },
  {
    tipo: 'motorista',
    id: 'm-thiago',
    rotulo: 'Thiago Santos',
    tipoDoVeiculo: null,
    temViagemHoje: true,
    prefixo: null,
    proximaSaida: '07:05',
    linha: '401',
    cliente: 'Atlas Log — Centro de Distribuição',
    situacao: null,
  },
  {
    tipo: 'motorista',
    id: 'm-adriano',
    rotulo: 'Adriano Gomes',
    tipoDoVeiculo: null,
    temViagemHoje: false,
    prefixo: null,
    proximaSaida: null,
    linha: null,
    cliente: null,
    situacao: 'sem viagem hoje · CNH D',
  },
];

const PNEU: Pendencia = {
  id: 'p1',
  tipo: 'problema',
  origem: 'manual',
  categoria: 'pneu_furado',
  nomeDaCategoria: 'Pneu furado',
  alvo: {
    tipo: 'veiculo',
    id: 'v1014',
    rotulo: 'micro 1014',
    tipoDoVeiculo: 'micro',
    prefixo: '1014',
    ativo: true,
  },
  impedeRodar: true,
  observacao: null,
  responsavel: { papel: 'manutencao', pessoaId: null, pessoa: null, rotulo: 'Oficina' },
  prazo: '2026-10-06T15:15:00Z',
  status: 'aberta',
  avisadaPor: 'Sr. Lessa',
  avisadaEm: '2026-10-06T09:40:00Z',
  versao: 0,
  podeAssumir: true,
};

const THIAGO: Pendencia = {
  ...PNEU,
  id: 'p2',
  categoria: 'motorista_faltou',
  nomeDaCategoria: 'Motorista faltou',
  alvo: {
    tipo: 'motorista',
    id: 'm-thiago',
    rotulo: 'Thiago Santos',
    tipoDoVeiculo: null,
    prefixo: null,
    ativo: true,
  },
  responsavel: { papel: 'trafego', pessoaId: null, pessoa: null, rotulo: 'Tráfego' },
  prazo: null,
};

/** A solução sem viagens afetadas: só "Só registrar" (016c, RN-2). */
const SEM_OPCAO = { mostrar: false, disponivel: false, marcada: false };
const SOLUCAO_VAZIA = {
  campo: 'veiculo',
  afetadas: [],
  emAndamento: [],
  avisos: [],
  nenhuma: 'Nenhuma viagem de hoje é afetada.',
  consertoRapido: null,
  prazoSugerido: null,
  substituto: null,
  motivo: null,
  semSubstituto: null,
  trocar: SEM_OPCAO,
  avisarMotoristas: SEM_OPCAO,
  avisarCliente: SEM_OPCAO,
  abrirConserto: SEM_OPCAO,
  mensagensAosMotoristas: [],
  mensagensAoCliente: [],
  consertoAberto: null,
};

const AVISO: EntradaDoHistorico = {
  ocorridoEm: '2026-10-06T09:40:00Z',
  autorNome: 'Sr. Lessa',
  operacao: 'criacao',
  alteracoes: [
    { campo: 'categoria', antes: null, depois: 'pneu_furado' },
    { campo: 'alvo', antes: null, depois: 'micro 1014' },
    { campo: 'impedeRodar', antes: null, depois: 'true' },
    { campo: 'responsavel', antes: null, depois: 'Oficina' },
    { campo: 'prazo', antes: null, depois: '2026-10-06T12:15' },
    { campo: 'status', antes: null, depois: 'aberta' },
  ],
};

const ASSUMIU: EntradaDoHistorico = {
  ocorridoEm: '2026-10-06T09:40:00Z',
  autorNome: 'Edson Pires',
  operacao: 'alteracao',
  alteracoes: [
    { campo: 'responsavel', antes: 'Oficina', depois: 'Oficina · Edson Pires' },
    { campo: 'status', antes: 'aberta', depois: 'em_andamento' },
  ],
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

// 058: o histórico é uma linha do tempo; as linhas ficam no texto ao lado do ponto.
const linhasDaEntrada = (e: Element) => Array.from((e.querySelector('.texto') ?? e).children).map((c) => limpo(c));
const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Textos da pendência (016b)', () => {
  beforeEach(() => (agora = new Date('2026-10-06T06:40:00-03:00')));

  it('RN-16 e CA-6: a entrada do aviso numa linha só', () => {
    expect(linhasDoHistorico(AVISO, 'veiculo', agora)).toEqual([
      'Problema reportado: pneu furado · não roda · quem cuida: Oficina · prazo: hoje, 12:15',
    ]);
  });

  it('CA-7 e CA-8: responsável, prazo e status, só o que mudou', () => {
    expect(linhasDoHistorico(ASSUMIU, 'veiculo', agora)).toEqual([
      'Responsável: Oficina → Oficina · Edson Pires',
      'Status: Aberta → Em andamento',
    ]);
    const troca: EntradaDoHistorico = {
      ...ASSUMIU,
      alteracoes: [
        { campo: 'responsavel', antes: 'Tráfego', depois: 'Tráfego · Júlio Ramos' },
        { campo: 'prazo', antes: null, depois: '2026-10-06T06:55' },
        { campo: 'status', antes: 'aberta', depois: 'em_andamento' },
      ],
    };
    expect(linhasDoHistorico(troca, 'motorista', agora)).toEqual([
      'Responsável: Tráfego → Tráfego · Júlio Ramos',
      'Prazo: sem prazo → hoje, 06:55',
      'Status: Aberta → Em andamento',
    ]);
    expect(
      linhasDoHistorico(
        {
          ...ASSUMIU,
          alteracoes: [{ campo: 'prazo', antes: '2026-10-06T12:15', depois: '2026-10-07T09:00' }],
        },
        'veiculo',
        agora,
      ),
    ).toEqual(['Prazo: hoje, 12:15 → 07/10/2026, 09:00']);
  });

  it('RN-9 e CA-6: o prazo, e às 12:16 "venceu às 12:15"', () => {
    expect(textoDoPrazo(PNEU, agora)).toEqual({ texto: 'até hoje, 12:15', vencido: false });
    expect(textoDoPrazo({ ...PNEU, prazo: '2026-10-07T12:00:00Z' }, agora).texto).toBe(
      'até 07/10/2026, 09:00',
    );
    expect(textoDoPrazo({ ...PNEU, prazo: null }, agora).texto).toBe('sem prazo');
    expect(textoDoPrazo(PNEU, new Date('2026-10-06T12:16:00-03:00'))).toEqual({
      texto: 'venceu às 12:15',
      vencido: true,
    });
  });
});

// 041: o modal ficou igual ao design. Mudaram só a estrutura e os textos listados na CA-13 da 041 (lista única
// por horário no passo 2, "Nada encontrado…", a mensagem final, "Eu" no acidente) e o caminho até a solução: o
// passo 3 aparece também no "Motorista faltou" e a solução abre por "Ver solução sugerida".
describe('"Reportar um problema" (016b, com a solução da 016c)', () => {
  let fixture: ComponentFixture<ModalAvisar>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(perfil = 'diretor', dados: DadosDoAviso = {}) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalAvisar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    fixture = TestBed.createComponent(ModalAvisar);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botoes = (seletor: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>(seletor)).map((b) => limpo(b));
  const botao = (texto: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto)!;

  async function clicar(texto: string) {
    const b = botao(texto);
    expect(b, texto).toBeTruthy();
    b.click();
    await atualizar();
  }

  async function clicarNaCategoria(nome: string) {
    const b = Array.from(tela.querySelectorAll<HTMLButtonElement>('.categoria')).find(
      (c) => limpo(c.querySelector('span:last-child')) === nome,
    );
    expect(b, nome).toBeTruthy();
    b!.click();
    await atualizar();
  }

  async function clicarNoAlvo(nome: string) {
    const b = Array.from(tela.querySelectorAll<HTMLButtonElement>('.alvo')).find(
      (a) => limpo(a.querySelector('.nome-do-alvo')) === nome,
    );
    expect(b, nome).toBeTruthy();
    b!.click();
    await atualizar();
  }

  /** O "Sim" ou o "Não" do passo 3 (041: botões grandes com o texto de apoio). */
  async function responder(resposta: 'Sim' | 'Não') {
    const b = Array.from(tela.querySelectorAll<HTMLButtonElement>('.resposta')).find(
      (r) => limpo(r.querySelector('b')) === resposta,
    );
    b!.click();
    await atualizar();
  }

  const categorias = () =>
    Array.from(tela.querySelectorAll('.categoria span:last-child')).map((c) => limpo(c));

  async function digitar(seletor: string, valor: string) {
    const campo = tela.querySelector<HTMLInputElement>(seletor)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  /** "Ver solução sugerida", sem aviso repetido e com a solução sem viagens afetadas (016c). */
  async function verASolucao() {
    await clicar('Ver solução sugerida');
    http
      .expectOne((r) => r.url === '/api/pendencias/repetido')
      .flush(null, { status: 204, statusText: 'No Content' });
    semSolucao();
    await atualizar();
  }

  function semSolucao() {
    http.expectOne((r) => r.url === '/api/solucao').flush(SOLUCAO_VAZIA);
  }

  const marcado = () => limpo(tela.querySelector('.opcao[aria-checked="true"]'));

  afterEach(() => http.verify());

  it('CA-1: pneu furado no micro 1014, Oficina marcada, prazo às 12:15; dois cliques gravam um aviso', async () => {
    await montar();
    expect(limpo(tela.querySelector('h2'))).toBe('O que aconteceu?');
    expect(categorias()).toEqual([
      'Pneu furado',
      'Quebrou / não liga',
      'Ar-condicionado',
      'Motorista faltou',
      'Acidente',
      'Precisa abastecer',
      'Outro',
    ]);
    await clicarNaCategoria('Pneu furado');
    // CA-18: enquanto a busca não volta, linhas-esqueleto.
    expect(tela.querySelectorAll('.alvos .esqueleto').length).toBeGreaterThan(0);
    http.expectOne('/api/pendencias/alvos').flush(OPCOES);
    await atualizar();
    expect(botoes('.nome-do-alvo')).toEqual(['Micro 1014', 'Ônibus 1003', 'Ônibus 1010']);
    await digitar('#mv-busca-alvo', '1014');
    expect(botoes('.nome-do-alvo')).toEqual(['Micro 1014']);
    await clicarNoAlvo('Micro 1014');
    expect(limpo(tela.querySelector('h2'))).toBe('Dá para rodar?');
    await responder('Não');
    await verASolucao();

    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Pneu furado · Micro 1014 · sem viagem hoje',
    );
    expect(marcado()).toBe('Oficina');
    expect(tela.querySelector<HTMLInputElement>('#mv-prazo-hora')!.value).toBe('');
    await clicar('Outro dia');
    expect(tela.querySelector<HTMLInputElement>('#mv-prazo-dia')!.value).toBe('2026-10-06');
    await digitar('#mv-prazo-hora', '12:15');

    botao('Só registrar').click();
    botao('Só registrar')?.click();
    await atualizar();
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias');
    expect(pedido.request.body).toEqual({
      categoria: 'pneu_furado',
      veiculoId: 'v1014',
      motoristaId: null,
      impedeRodar: true,
      observacao: null,
      eu: false,
      papel: 'manutencao',
      pessoaId: null,
      prazo: '2026-10-06T12:15',
    });
    pedido.flush(PNEU);
    expect(fechar).toHaveBeenCalledWith({
      id: 'p1',
      mensagem: 'Problema registrado. Fica nos alertas até alguém decidir.',
    });
  });

  it('CA-2: motorista faltou só lista motoristas, sem a pergunta, com Tráfego; acidente numa lista só; outro com Eu', async () => {
    await montar();
    await clicarNaCategoria('Motorista faltou');
    http.expectOne('/api/pendencias/alvos').flush(OPCOES);
    await atualizar();
    expect(botoes('.nome-do-alvo')).toEqual(['Thiago Santos', 'Adriano Gomes']);
    await clicarNoAlvo('Thiago Santos');
    expect(limpo(tela.querySelector('h2'))).toBe('Mais algum detalhe?');
    expect(tela.querySelector('.resposta')).toBeNull();
    await verASolucao();
    expect(limpo(tela.querySelector('h2'))).toBe('Solução sugerida');
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Motorista faltou · Thiago Santos · sem viagem hoje',
    );
    expect(marcado()).toBe('Tráfego');

    await clicar('← Voltar');
    await clicar('Voltar');
    await clicar('Voltar');
    await clicarNaCategoria('Acidente');
    // 041: ônibus e motoristas numa lista só, por horário (os grupos da 016b saem).
    expect(tela.querySelector('.grupo')).toBeNull();
    expect(botoes('.nome-do-alvo')).toEqual([
      'Thiago Santos',
      'Micro 1014',
      'Ônibus 1003',
      'Ônibus 1010',
      'Adriano Gomes',
    ]);

    await clicar('Voltar');
    await clicarNaCategoria('Outro');
    await clicarNoAlvo('Thiago Santos');
    expect(limpo(tela.querySelector('h2'))).toBe('Ele pode dirigir hoje?');
    await responder('Sim');
    await verASolucao();
    expect(marcado()).toBe('Eu');
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Outro · Thiago Santos · sem viagem hoje',
    );

    await clicar('← Voltar');
    await clicar('Voltar');
    await digitar('#mv-busca-alvo', 'zzz');
    expect(limpo(tela.querySelector('.vazio'))).toBe(
      'Nada encontrado na escala de hoje. Confira o prefixo ou o nome.',
    );
  });

  it('CA-3: da ficha do 1014, o passo 2 é pulado e não há "Motorista faltou"; da ficha do motorista, só o que aceita motorista', async () => {
    await montar('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    expect(limpo(tela.querySelector('.chip'))).toBe('Micro 1014');
    expect(categorias()).not.toContain('Motorista faltou');
    await clicarNaCategoria('Pneu furado');
    expect(limpo(tela.querySelector('h2'))).toBe('Dá para rodar?');
    http.expectNone('/api/pendencias/alvos');

    TestBed.resetTestingModule();
    await montar('diretor', {
      alvo: { tipo: 'motorista', id: 'm-thiago', rotulo: 'Thiago Santos' },
    });
    expect(categorias()).toEqual(['Motorista faltou', 'Acidente', 'Outro']);
  });

  it('CA-5: o aviso repetido aparece embaixo de quem cuida, com "Ver o aviso", e não impede avisar', async () => {
    await montar('trafego', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await clicarNaCategoria('Pneu furado');
    await responder('Não');
    await clicar('Ver solução sugerida');
    const repetido = http.expectOne((r) => r.url === '/api/pendencias/repetido');
    expect(repetido.request.params.get('categoria')).toBe('pneu_furado');
    expect(repetido.request.params.get('veiculoId')).toBe('v1014');
    semSolucao();
    repetido.flush({
      id: 'p1',
      texto: 'Já existe um aviso aberto: pneu furado no micro 1014, às 06:40, com a Oficina.',
    });
    await atualizar();
    expect(limpo(tela.querySelector('.repetido'))).toBe(
      'Já existe um aviso aberto: pneu furado no micro 1014, às 06:40, com a Oficina. Ver o aviso',
    );
    expect(botao('Só registrar').disabled).toBe(false);
  });

  it('CA-14: a manutenção não tem "Motorista faltou"', async () => {
    await montar('manutencao');
    expect(categorias()).not.toContain('Motorista faltou');
    expect(categorias()).toHaveLength(6);
  });

  it('CA-18: sem rede ao avisar, o modal fica aberto com as escolhas e a mensagem', async () => {
    await montar('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await clicarNaCategoria('Pneu furado');
    await responder('Não');
    await verASolucao();
    await clicar('Só registrar');
    http
      .expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(limpo(tela.querySelector('.falha'))).toBe(
      'Não foi possível avisar agora. Verifique sua conexão e tente de novo.',
    );
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Pneu furado · Micro 1014 · sem viagem hoje',
    );
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-18: a falha da busca do passo 2 mostra "Tentar de novo"', async () => {
    await montar();
    await clicarNaCategoria('Pneu furado');
    http.expectOne('/api/pendencias/alvos').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.alvos[role="alert"] p'))).toBe(
      'Não foi possível carregar os ônibus e motoristas.',
    );
    await clicar('Tentar de novo');
    http.expectOne('/api/pendencias/alvos').flush(OPCOES);
  });

  it('CA-4: o erro do campo da API aparece no fechamento', async () => {
    await montar('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await clicarNaCategoria('Pneu furado');
    await responder('Não');
    await verASolucao();
    await digitar('#mv-prazo-hora', '06:00');
    await clicar('Só registrar');
    http
      .expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias')
      .flush(
        {
          title: 'O prazo precisa ser depois de agora.',
          erros: { prazo: 'O prazo precisa ser depois de agora.' },
        },
        { status: 422, statusText: 'Unprocessable' },
      );
    await atualizar();
    expect(limpo(tela.querySelector('.erro-do-prazo'))).toBe('O prazo precisa ser depois de agora.');
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('"Trocar responsável" (016b)', () => {
  it('CA-8: outra pessoa, Tráfego, Júlio Ramos, prazo às 06:55', async () => {
    const fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalTrocarResponsavel],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: THIAGO },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ModalTrocarResponsavel);
    const tela = fixture.nativeElement as HTMLElement;
    const atualizar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await atualizar();
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Tráfego');

    tela.querySelector<HTMLButtonElement>('.link-outra')!.click();
    await atualizar();
    http.expectOne('/api/pendencias/equipe').flush([
      { id: 'u-julio', nome: 'Júlio Ramos', perfil: 'trafego' },
      { id: 'u-edson', nome: 'Edson Pires', perfil: 'manutencao' },
    ]);
    await atualizar();
    const papel = tela.querySelector<HTMLSelectElement>('#mv-papel')!;
    papel.value = 'trafego';
    papel.dispatchEvent(new Event('change'));
    await atualizar();
    const pessoa = tela.querySelector<HTMLSelectElement>('#mv-pessoa')!;
    expect(Array.from(pessoa.options).map((o) => o.text)).toEqual(['Só o papel', 'Júlio Ramos']);
    pessoa.value = 'u-julio';
    pessoa.dispatchEvent(new Event('change'));
    const hora = tela.querySelector<HTMLInputElement>('#mv-prazo-hora')!;
    hora.value = '06:55';
    hora.dispatchEvent(new Event('input'));
    await atualizar();
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => limpo(b) === 'Confirmar')!
      .click();

    const pedido = http.expectOne('/api/pendencias/p2/responsavel');
    expect(pedido.request.body).toEqual({
      versao: 0,
      eu: false,
      papel: 'trafego',
      pessoaId: 'u-julio',
      prazo: '2026-10-06T06:55',
    });
    const trocada = { ...THIAGO, status: 'em_andamento' as const, versao: 1 };
    pedido.flush(trocada);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'trocado', pendencia: trocada });
    http.verify();
  });
});

describe('Painel da pendência (016b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let abrirModal: ReturnType<typeof vi.fn>;

  async function abrir(id = 'p1') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'pendencias/:id', component: PainelDaPendencia }]),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    abrirModal = vi.spyOn(TestBed.inject(Dialog), 'open') as unknown as ReturnType<typeof vi.fn>;
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/pendencias/${id}`);
    tela = harness.routeNativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const botao = (texto: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto);
  const texto = () => limpo(tela);

  beforeEach(() => (agora = new Date('2026-10-06T06:40:00-03:00')));
  afterEach(() => http.verify());

  it('CA-6: título, status, "Não roda", ficha, quem avisou, quem cuida, prazo e o histórico do aviso', async () => {
    await abrir();
    http.expectOne('/api/pendencias/p1').flush(PNEU);
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [AVISO], pagina: 0, total: 1, temMais: false });
    await atualizar();

    expect(limpo(tela.querySelector('h2'))).toBe('Micro 1014 · Pneu furado');
    expect(texto()).toContain('Aberta');
    expect(texto()).toContain('Não roda');
    expect(tela.querySelector('a[href="/onibus/v1014"]')).not.toBeNull();
    expect(limpo(tela.querySelector('.avisado'))).toBe('Reportado por Sr. Lessa · 06/10/2026, 06:40');
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Oficina');
    expect(limpo(tela.querySelector('.prazo'))).toBe('até hoje, 12:15');
    const entradas = Array.from(tela.querySelectorAll('.entrada'));
    expect(entradas).toHaveLength(1);
    expect(linhasDaEntrada(entradas[0])).toEqual([
      'Sr. Lessa · 06/10/2026, 06:40',
      'Problema reportado: pneu furado · não roda · quem cuida: Oficina · prazo: hoje, 12:15',
    ]);
  });

  it('CA-6: às 12:16 o prazo fica vermelho, "venceu às 12:15"', async () => {
    agora = new Date('2026-10-06T12:16:00-03:00');
    await abrir();
    http.expectOne('/api/pendencias/p1').flush(PNEU);
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [AVISO], pagina: 0, total: 1, temMais: false });
    await atualizar();
    const prazo = tela.querySelector('.prazo')!;
    expect(prazo.classList).toContain('vencido');
    expect(limpo(prazo)).toBe('! venceu às 12:15');
  });

  it('CA-7: "Assumir" deixa Em andamento com a Oficina e o Edson, e o botão some', async () => {
    await abrir();
    http.expectOne('/api/pendencias/p1').flush(PNEU);
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [AVISO], pagina: 0, total: 1, temMais: false });
    await atualizar();

    botao('Assumir')!.click();
    const pedido = http.expectOne('/api/pendencias/p1/assumir');
    expect(pedido.request.body).toEqual({ versao: 0 });
    pedido.flush({
      ...PNEU,
      status: 'em_andamento',
      versao: 1,
      podeAssumir: false,
      responsavel: {
        papel: 'manutencao',
        pessoaId: 'u-edson',
        pessoa: 'Edson Pires',
        rotulo: 'Oficina · Edson Pires',
      },
    });
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [ASSUMIU, AVISO], pagina: 0, total: 2, temMais: false });
    await atualizar();

    expect(texto()).toContain('Em andamento');
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Oficina · Edson Pires');
    expect(botao('Assumir')).toBeUndefined();
    expect(linhasDaEntrada(tela.querySelector('.entrada')!)).toEqual([
      'Edson Pires · 06/10/2026, 06:40',
      'Responsável: Oficina → Oficina · Edson Pires',
      'Status: Aberta → Em andamento',
    ]);
  });

  it('CA-8: "Trocar responsável" abre o modal e o painel mostra o que foi gravado', async () => {
    await abrir('p2');
    http.expectOne('/api/pendencias/p2').flush(THIAGO);
    await atualizar();
    http
      .expectOne('/api/pendencias/p2/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
    abrirModal.mockReturnValue({
      closed: of({
        tipo: 'trocado',
        pendencia: {
          ...THIAGO,
          status: 'em_andamento',
          versao: 1,
          prazo: '2026-10-06T09:55:00Z',
          responsavel: {
            papel: 'trafego',
            pessoaId: 'u-julio',
            pessoa: 'Júlio Ramos',
            rotulo: 'Tráfego · Júlio Ramos',
          },
        },
      }),
    });
    botao('Trocar responsável')!.click();
    await atualizar();
    http
      .expectOne('/api/pendencias/p2/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
    expect(abrirModal).toHaveBeenCalledWith(
      ModalTrocarResponsavel,
      expect.objectContaining({ data: THIAGO }),
    );
    expect(texto()).toContain('Em andamento');
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Tráfego · Júlio Ramos');
    expect(limpo(tela.querySelector('.prazo'))).toBe('até hoje, 06:55');
    expect(texto()).toContain('Não vai dirigir');
    // 051a: a ficha do operador fica em /operadores/:id.
    expect(tela.querySelector('a[href="/operadores/m-thiago"]')).not.toBeNull();
  });

  it('CA-9: alterado por outra pessoa, a mensagem e o painel recarregado', async () => {
    await abrir();
    http.expectOne('/api/pendencias/p1').flush(PNEU);
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [AVISO], pagina: 0, total: 1, temMais: false });
    await atualizar();

    botao('Assumir')!.click();
    http
      .expectOne('/api/pendencias/p1/assumir')
      .flush(
        { title: 'Este aviso foi alterado por outra pessoa. Os dados foram atualizados.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    http.expectOne('/api/pendencias/p1').flush({
      ...PNEU,
      versao: 1,
      responsavel: { papel: 'trafego', pessoaId: null, pessoa: null, rotulo: 'Tráfego' },
    });
    await atualizar();
    http
      .expectOne('/api/pendencias/p1/historico')
      .flush({ itens: [AVISO], pagina: 0, total: 1, temMais: false });
    await atualizar();
    expect(limpo(tela.querySelector('.recusa'))).toBe(
      'Este aviso foi alterado por outra pessoa. Os dados foram atualizados.',
    );
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Tráfego');
  });

  it('CA-18: aviso que não existe, falha ao carregar, sem acesso e falha só no histórico', async () => {
    await abrir('nao-existe');
    http
      .expectOne('/api/pendencias/nao-existe')
      .flush({ title: 'Aviso não encontrado.' }, { status: 404, statusText: 'Not Found' });
    await atualizar();
    expect(limpo(tela.querySelector('h2'))).toBe('Aviso não encontrado.');

    await harness.navigateByUrl('/pendencias/p1');
    await atualizar();
    http.expectOne('/api/pendencias/p1').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('h2'))).toBe('Não foi possível carregar o aviso.');
    botao('Tentar de novo')!.click();
    await atualizar();
    http.expectOne('/api/pendencias/p1').flush(null, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(limpo(tela.querySelector('h2'))).toBe('Acesso não autorizado');

    await harness.navigateByUrl('/pendencias/p2');
    await atualizar();
    http.expectOne('/api/pendencias/p2').flush(THIAGO);
    await atualizar();
    http.expectOne('/api/pendencias/p2/historico').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto()).toContain('Não foi possível carregar o histórico.');
    expect(limpo(tela.querySelector('h2'))).toBe('Thiago Santos · Motorista faltou');
  });
});
