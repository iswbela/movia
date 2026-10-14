import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDasViagens } from './acoes-da-viagem';
import { ListaDeViagens } from './lista-de-viagens';
import {
  DadosDoPainelDeEdicao,
  FALHA_AO_SALVAR,
  PainelDeEdicao,
  ResultadoDoPainelDeEdicao,
} from './painel-de-edicao';
import { PainelDaViagem } from './painel-da-viagem';
import {
  ContratoDaNova,
  EntradaDoHistoricoDaViagem,
  OpcaoDeEscolha,
  ResumoDaViagem,
  Viagem,
  edicaoDaViagem,
  fraseDaEntrada,
  linhasDaEntradaDaViagem,
  podeCriarViagem,
} from './viagem';

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };
const HOJE = '2026-10-06';
const AMANHA = '2026-10-07';

function viagem(
  numero: string,
  data: string,
  status: ResumoDaViagem['status'],
  extra: Partial<ResumoDaViagem> = {},
): ResumoDaViagem {
  return {
    id: `v${data}-${numero}`,
    numero,
    codigo: `V-${data.replaceAll('-', '')}-${numero}`,
    data,
    saidaPrevista: '18:05',
    chegadaPrevista: '18:30',
    saidaReal: status === 'concluida' ? '05:12' : null,
    contratoId: 'ct9',
    contrato: 'CT-2025-009',
    clienteId: 'c9',
    cliente: 'Atlas Log',
    linhaId: 'l402',
    linha: '402',
    turno: 'ADM',
    sentido: 'volta',
    tipo: 'regular',
    veiculoId: 'o1016',
    veiculo: '1016',
    motoristaId: 'mPaulo',
    motorista: 'Paulo Barbosa',
    passageirosEmbarcados: status === 'concluida' ? 30 : null,
    passageirosPrevistos: 13,
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    ...extra,
  } as ResumoDaViagem;
}

function detalhe(r: ResumoDaViagem, extra: Partial<Viagem> = {}): Viagem {
  return {
    resumo: r,
    linhaNome: 'Contagem → Atlas Log',
    toleranciaAtrasoMin: 10,
    chegadaPrevista: '18:30',
    chegadaReal: r.status === 'concluida' ? '06:04' : null,
    kmPrevisto: 10,
    kmInicial: r.status === 'concluida' ? 1000 : null,
    kmFinal: r.status === 'concluida' ? 1022 : null,
    kmRodado: null,
    observacao: null,
    trechos: [],
    pontos: [],
    exclusao: null,
    turnoId: 'tADM',
    versao: 3,
    ...extra,
  };
}

const V037 = viagem('037', AMANHA, 'programada');
const V004 = viagem('004', HOJE, 'concluida', {
  saidaPrevista: '05:10',
  linhaId: 'l102',
  linha: '102',
  cliente: 'Mineração Pedra Alta',
  atrasoMin: 14,
  acimaDaTolerancia: true,
});

const CONTRATO: ContratoDaNova = {
  id: 'ct9',
  numero: 'CT-2025-009',
  cliente: 'Atlas Log',
  vigenciaInicio: '2025-01-01',
  vigenciaFim: '2027-12-31',
  turnos: [{ id: 'tADM', codigo: 'ADM', inicio: '07:30', fim: '17:30' }],
  linhas: [{ id: 'l402', codigo: '402', nome: 'Contagem → Atlas Log', duracaoMin: 25 }],
};
const ENCERRADO: ContratoDaNova = {
  ...CONTRATO,
  id: 'ct1',
  numero: 'CT-2020-001',
  cliente: 'Cliente Antigo',
  vigenciaFim: '2026-09-30',
};

const opcao = (
  id: string,
  rotulo: string,
  grupo: OpcaoDeEscolha['grupo'],
  motivo: string | null = null,
  descricao: string | null = null,
): OpcaoDeEscolha => ({ id, rotulo, grupo, motivo, descricao });

const VEICULOS: OpcaoDeEscolha[] = [
  opcao('o1018', '1018', 'SUGERIDO', null, 'Van · 16 lugares'),
  opcao('o1016', '1016', 'INDISPONIVEL', 'já está na volta das 18:05', 'Van · 16 lugares'),
  opcao('o1009', '1009', 'INDISPONIVEL', 'na oficina', 'Ônibus · 46 lugares'),
];
const MOTORISTAS: OpcaoDeEscolha[] = [
  opcao('mAnderson', 'Anderson Rodrigues', 'SUGERIDO'),
  opcao('mPaulo', 'Paulo Barbosa', 'INDISPONIVEL', 'já está na volta das 18:05'),
  opcao('mRogerio', 'Rogério Campos', 'INDISPONIVEL', 'exame toxicológico vencido'),
];

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true },
    empresas: [],
    contato: null,
  };
}

describe('Criar, editar e corrigir: regras e textos (demanda 018d)', () => {
  it('RN-6, RN-8, RN-11 e RN-15: "Editar" na marcada, "Corrigir" na concluída, nada nas outras', () => {
    expect(edicaoDaViagem(V037, HOJE, 'trafego')).toBe('editar');
    expect(edicaoDaViagem(viagem('053', HOJE, 'programada'), HOJE, 'diretor')).toBe('editar');
    expect(edicaoDaViagem(V004, HOJE, 'administrador')).toBe('corrigir');
    // CA-11: em andamento, não realizada, cancelada e programada de ontem.
    expect(edicaoDaViagem(viagem('010', HOJE, 'em_andamento'), HOJE, 'diretor')).toBeNull();
    expect(edicaoDaViagem(viagem('015', HOJE, 'nao_realizada'), HOJE, 'diretor')).toBeNull();
    expect(edicaoDaViagem(viagem('053', HOJE, 'cancelada'), HOJE, 'diretor')).toBeNull();
    expect(edicaoDaViagem(viagem('020', '2026-10-05', 'programada'), HOJE, 'diretor')).toBeNull();
    // CA-12: o administrativo só vê.
    expect(edicaoDaViagem(V037, HOJE, 'administrativo')).toBeNull();
    expect(podeCriarViagem('administrativo')).toBe(false);
    expect(podeCriarViagem('manutencao')).toBe(false);
    expect(['administrador', 'diretor', 'trafego'].every((p) => podeCriarViagem(p))).toBe(true);
  });

  it('RN-12: "Criou a viagem", "Alterou a viagem" com Motorista e "Corrigiu a viagem (motivo)"', () => {
    const base: EntradaDoHistoricoDaViagem = {
      ocorridoEm: '2026-10-06T09:45:00Z',
      autorNome: 'Júlio Ramos',
      operacao: 'criacao',
      alteracoes: [
        { campo: 'tipo', antes: null, depois: 'extra' },
        { campo: 'data', antes: null, depois: AMANHA },
        { campo: 'sentido', antes: null, depois: 'volta' },
      ],
      motivo: null,
      detalhe: { acao: 'criacao' },
    };
    expect(fraseDaEntrada(base)).toBe('Criou a viagem');
    expect(linhasDaEntradaDaViagem(base)).toEqual([
      'Tipo: — → Extra',
      'Data: — → 07/10/2026',
      'Sentido: — → Volta',
    ]);
    const alterou = {
      ...base,
      operacao: 'alteracao',
      alteracoes: [{ campo: 'motorista', antes: 'Paulo Barbosa', depois: 'Anderson Rodrigues' }],
      detalhe: { acao: 'edicao' },
    };
    expect(fraseDaEntrada(alterou)).toBe('Alterou a viagem');
    expect(linhasDaEntradaDaViagem(alterou)).toEqual([
      'Motorista: Paulo Barbosa → Anderson Rodrigues',
    ]);
    const corrigiu = {
      ...base,
      operacao: 'alteracao',
      motivo: 'Horário anotado errado pelo motorista',
      alteracoes: [
        { campo: 'chegadaReal', antes: '06:04', depois: '05:58' },
        { campo: 'atrasoMin', antes: '14', depois: '8' },
      ],
      detalhe: { acao: 'correcao' },
    };
    expect(fraseDaEntrada(corrigiu)).toBe(
      'Corrigiu a viagem (Horário anotado errado pelo motorista)',
    );
    expect(linhasDaEntradaDaViagem(corrigiu)).toEqual([
      'Chegada real: 06:04 → 05:58',
      'Atraso: 14 min → 8 min',
    ]);
  });
});

describe('Painel "Nova viagem", "Editar" e "Corrigir" (demanda 018d)', () => {
  let fixture: ComponentFixture<PainelDeEdicao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoPainelDeEdicao) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDeEdicao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDeEdicao);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.campo')).find(
      (l) => l.childNodes[0].textContent!.trim() === rotulo,
    )!;
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const salvar = () => botao('Salvar') ?? botao('Salvando…');

  async function digitar(rotulo: string, valor: string) {
    const el = campo(rotulo).querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea',
    )!;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function escolher(rotulo: string, valor: string) {
    const el = campo(rotulo).querySelector('select')!;
    el.value = valor;
    el.dispatchEvent(new Event('change'));
    await atualizar();
  }

  const sugestoes = () =>
    http.match((r) => r.url === '/api/viagens/sugestoes').filter((t) => !t.cancelled);

  /** "Nova viagem" com a Atlas Log, 402, amanhã às 17:50 e 12 passageiros. */
  async function preencherANova() {
    await montar({ modo: 'nova' });
    http.expectOne('/api/viagens/opcoes-da-nova').flush([CONTRATO, ENCERRADO]);
    await atualizar();
    await digitar('Data', AMANHA);
    await digitar('Saída prevista', '17:50');
    await digitar('Passageiros previstos', '12');
    await botao('Volta').click();
    await atualizar();
  }

  function responderAsListas(veiculos = VEICULOS, motoristas = MOTORISTAS, pedidos = sugestoes()) {
    pedidos.find((r) => r.request.params.get('campo') === 'veiculo')!.flush(veiculos);
    pedidos.find((r) => r.request.params.get('campo') === 'motorista')!.flush(motoristas);
  }

  it('CA-1: só contratos vigentes, o único vem escolhido, chegada 18:15 e as listas com os ocupados esmaecidos', async () => {
    await preencherANova();
    const contratos = Array.from(campo('Cliente e contrato').querySelectorAll('option')).map(texto);
    expect(contratos).toEqual(['Escolha o contrato', 'Atlas Log · CT-2025-009']);
    expect(campo('Cliente e contrato').querySelector('select')!.value).toBe('ct9');
    expect(texto(tela.querySelector('output.calculada'))).toBe('18:15');

    const pedidos = sugestoes();
    const pedido = pedidos.find((r) => r.request.params.get('campo') === 'motorista')!;
    expect(pedido.request.params.get('data')).toBe(AMANHA);
    expect(pedido.request.params.get('saida')).toBe('17:50');
    expect(pedido.request.params.get('chegada')).toBe('18:15');
    expect(pedido.request.params.get('passageiros')).toBe('12');
    responderAsListas(VEICULOS, MOTORISTAS, pedidos);
    await atualizar();

    const motoristas = campo('Motorista').querySelectorAll('option');
    const paulo = Array.from(motoristas).find((o) => texto(o).startsWith('Paulo Barbosa'))!;
    expect(texto(paulo)).toBe('Paulo Barbosa — já está na volta das 18:05');
    expect(paulo.disabled).toBe(true);
    const rogerio = Array.from(motoristas).find((o) => texto(o).startsWith('Rogério Campos'))!;
    expect(texto(rogerio)).toBe('Rogério Campos — exame toxicológico vencido');
    const sugeridos = campo('Motorista').querySelector('optgroup[label="Sugeridos"]')!;
    expect(Array.from(sugeridos.querySelectorAll('option')).map(texto)).toEqual([
      'Anderson Rodrigues',
    ]);

    const onibus = Array.from(campo('Ônibus').querySelectorAll('option')).map((o) => ({
      texto: texto(o),
      desabilitado: o.disabled,
    }));
    expect(onibus).toContainEqual({
      texto: '1016 — já está na volta das 18:05',
      desabilitado: true,
    });
    expect(onibus).toContainEqual({ texto: '1009 — na oficina', desabilitado: true });
    expect(onibus[0].texto).toBe('Ônibus a definir');
  });

  it('CA-2 e CA-5: salva com a 1018 e o Anderson; sem motorista vai nulo ("a definir")', async () => {
    await preencherANova();
    responderAsListas();
    await atualizar();
    await escolher('Ônibus', 'o1018');
    await escolher('Motorista', 'mAnderson');

    salvar().click();
    await atualizar();
    const pedido = http.expectOne({ method: 'POST', url: '/api/viagens' });
    expect(pedido.request.body).toEqual({
      tipo: 'extra',
      contratoId: 'ct9',
      linhaId: 'l402',
      data: AMANHA,
      saidaPrevista: '17:50',
      chegadaPrevista: '18:15',
      turnoId: 'tADM',
      sentido: 'volta',
      passageirosPrevistos: 12,
      veiculoId: 'o1018',
      motoristaId: 'mAnderson',
      observacao: null,
    });
    pedido.flush({ id: 'v-nova', numero: '053', data: AMANHA });
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({
      tipo: 'criada',
      id: 'v-nova',
      numero: '053',
      data: AMANHA,
    } satisfies ResultadoDoPainelDeEdicao);
  });

  it('RN-4: a recusa do servidor aparece no campo, com a sugestão ao lado', async () => {
    await preencherANova();
    responderAsListas();
    await atualizar();
    salvar().click();
    await atualizar();
    http
      .expectOne({ method: 'POST', url: '/api/viagens' })
      .flush(
        { title: 'Paulo Barbosa já está na volta das 18:05 — escolha outro.', campo: 'motorista' },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    await atualizar();
    expect(texto(campo('Motorista').querySelector('.erro'))).toBe(
      'Paulo Barbosa já está na volta das 18:05 — escolha outro.',
    );
    botao('Usar Anderson Rodrigues').click();
    await atualizar();
    expect(campo('Motorista').querySelector('select')!.value).toBe('mAnderson');
    expect(campo('Motorista').querySelector('.erro')).toBeNull();
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-5: data passada e passageiros fora de 1 a 99 não salvam, com a mensagem no campo', async () => {
    await preencherANova();
    responderAsListas();
    await atualizar();
    await digitar('Data', '2026-10-05');
    responderAsListas();
    await digitar('Passageiros previstos', '0');
    responderAsListas();
    await atualizar();
    salvar().click();
    await atualizar();
    expect(texto(campo('Data').querySelector('.erro'))).toBe(
      'A data precisa ser de hoje em diante.',
    );
    expect(texto(campo('Passageiros previstos').querySelector('.erro'))).toBe(
      'Informe de 1 a 99 passageiros previstos.',
    );
    http.expectNone({ method: 'POST', url: '/api/viagens' });
  });

  it('CA-14: listas carregando, erro nas listas com "Tentar de novo" e falha ao salvar com o painel aberto', async () => {
    await preencherANova();
    expect(texto(campo('Ônibus').querySelector('select'))).toBe('Carregando…');
    expect(texto(campo('Motorista').querySelector('select'))).toBe('Carregando…');
    expect(salvar().disabled).toBe(true);

    for (const r of sugestoes()) {
      r.flush(null, { status: 500, statusText: 'Erro' });
    }
    await atualizar();
    expect(texto(campo('Ônibus'))).toContain('Não foi possível carregar as sugestões.');
    expect(texto(campo('Motorista'))).toContain('Não foi possível carregar as sugestões.');
    Array.from(campo('Ônibus').querySelectorAll('button'))
      .find((b) => texto(b) === 'Tentar de novo')!
      .click();
    await atualizar();
    responderAsListas();
    await atualizar();
    expect(salvar().disabled).toBe(false);

    salvar().click();
    await atualizar();
    http.expectOne({ method: 'POST', url: '/api/viagens' }).error(new ProgressEvent('error'));
    await atualizar();
    expect(texto(tela.querySelector('.rodape .aviso'))).toBe(FALHA_AO_SALVAR);
    expect(fechar).not.toHaveBeenCalled();
    expect(campo('Saída prevista').querySelector('input')!.value).toBe('17:50');
    expect(campo('Passageiros previstos').querySelector('input')!.value).toBe('12');
  });

  it('CA-6 e CA-7: editar a 037 manda a versão aberta; o 409 de outra pessoa aparece no rodapé', async () => {
    await montar({ modo: 'editar', viagem: detalhe(V037) });
    http.expectOne('/api/viagens/opcoes-da-nova').flush([CONTRATO]);
    await atualizar();
    expect(texto(tela.querySelector('h2'))).toBe('Editar a viagem 037');
    expect(texto(tela.querySelector('.fixos'))).toContain('Atlas Log · CT-2025-009');
    const pedidos = sugestoes();
    const pedido = pedidos.find((r) => r.request.params.get('campo') === 'motorista')!;
    expect(pedido.request.params.get('viagem')).toBe(V037.id);
    responderAsListas(
      [opcao('o1016', '1016', 'SUGERIDO', null, 'Van · 16 lugares'), ...VEICULOS.slice(0, 1)],
      [
        opcao('mPaulo', 'Paulo Barbosa', 'SUGERIDO'),
        ...MOTORISTAS.filter((m) => m.id !== 'mPaulo'),
      ],
      pedidos,
    );
    await atualizar();
    expect(campo('Motorista').querySelector('select')!.value).toBe('mPaulo');
    await escolher('Motorista', 'mAnderson');

    salvar().click();
    await atualizar();
    const editar = http.expectOne({ method: 'POST', url: `/api/viagens/${V037.id}/editar` });
    expect(editar.request.body).toMatchObject({
      versao: 3,
      data: AMANHA,
      saidaPrevista: '18:05',
      chegadaPrevista: '18:30',
      motoristaId: 'mAnderson',
      veiculoId: 'o1016',
    });
    const outraPessoa =
      'Esta viagem foi alterada por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';
    editar.flush({ title: outraPessoa }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(texto(tela.querySelector('.rodape .aviso'))).toBe(outraPessoa);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-8 e CA-9: corrigir a 004 pede o motivo; "Salvar" só habilita com ele', async () => {
    await montar({ modo: 'corrigir', viagem: detalhe(V004, { chegadaPrevista: '05:50' }) });
    http.expectOne(`/api/viagens/${V004.id}/aviso-de-medicao`).flush({ texto: null });
    responderAsListas(
      [opcao('o1016', '1016', 'INDISPONIVEL', 'já está na ida das 05:10')],
      MOTORISTAS,
    );
    await atualizar();
    expect(texto(tela.querySelector('h2'))).toBe('Corrigir a viagem 004');
    expect(salvar().disabled).toBe(true);
    // Na correção não há checagem de disponibilidade: o ônibus que fez a viagem pode ser escolhido.
    const onibus = campo('Ônibus').querySelector<HTMLOptionElement>('option[value="o1016"]')!;
    expect(onibus.disabled).toBe(false);

    await digitar('Chegada real', '05:58');
    await digitar('Motivo da correção', 'Horário anotado errado pelo motorista');
    expect(salvar().disabled).toBe(false);
    salvar().click();
    await atualizar();
    const pedido = http.expectOne({ method: 'POST', url: `/api/viagens/${V004.id}/corrigir` });
    expect(pedido.request.body).toEqual({
      versao: 3,
      saidaReal: '05:12',
      chegadaReal: '05:58',
      passageirosEmbarcados: 30,
      veiculoId: 'o1016',
      motoristaId: 'mPaulo',
      kmInicial: 1000,
      kmFinal: 1022,
      observacao: null,
      motivo: 'Horário anotado errado pelo motorista',
      cienteDaMedicao: false,
    });
    pedido.flush({ mudou: true, atrasoMin: 8 });
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'corrigida', mudou: true, numero: '004' });
  });

  it('CA-9: na 007 com trechos, ônibus e km ficam só leitura, com a nota', async () => {
    const v007 = viagem('007', HOJE, 'concluida', { veiculo: '1007', veiculoId: 'o1007' });
    await montar({
      modo: 'corrigir',
      viagem: detalhe(v007, {
        trechos: [
          {
            ordem: 1,
            veiculoId: 'o1009',
            veiculo: '1009',
            inicio: '05:10',
            fim: '05:28',
            kmInicial: 1,
            kmFinal: 8,
            observacao: null,
          },
          {
            ordem: 2,
            veiculoId: 'o1007',
            veiculo: '1007',
            inicio: '06:05',
            fim: '06:31',
            kmInicial: 1,
            kmFinal: 17,
            observacao: null,
          },
        ],
      }),
    });
    http.expectOne(`/api/viagens/${v007.id}/aviso-de-medicao`).flush({ texto: null });
    responderAsListas();
    await atualizar();
    expect(texto(tela.querySelector('.nota-dos-trechos'))).toBe(
      'Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui.',
    );
    expect(campo('Ônibus').querySelector('select')).toBeNull();
    expect(campo('Ônibus').querySelector('input')!.readOnly).toBe(true);
    expect(campo('Km inicial').querySelector('input')!.readOnly).toBe(true);
    expect(campo('Km final').querySelector('input')!.readOnly).toBe(true);
  });

  it('CA-10: com a medição já enviada, "Salvar" só habilita com "Estou ciente"', async () => {
    const aviso = 'Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.';
    const v006 = viagem('006', '2026-09-29', 'concluida', { cliente: 'Metalúrgica Ferrovale' });
    await montar({ modo: 'corrigir', viagem: detalhe(v006) });
    http.expectOne(`/api/viagens/${v006.id}/aviso-de-medicao`).flush({ texto: aviso });
    responderAsListas();
    await atualizar();
    expect(texto(tela.querySelector('.aviso-de-medicao p'))).toBe(aviso);
    await digitar('Motivo da correção', 'Faltou registrar a observação');
    expect(salvar().disabled).toBe(true);
    const ciente = tela.querySelector<HTMLInputElement>('.ciente input')!;
    ciente.click();
    await atualizar();
    expect(salvar().disabled).toBe(false);
  });
});

describe('Ações de criar e editar: avisos (demanda 018d)', () => {
  let http: HttpTestingController;
  let resultado: ResultadoDoPainelDeEdicao | undefined;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        { provide: Dialog, useValue: { open: () => ({ closed: of(resultado) }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('CA-2 e CA-3: "Viagem 053 de 07/10/2026 criada." com "Ver viagem" e "Desfazer", que exclui', async () => {
    resultado = { tipo: 'criada', id: 'v-nova', numero: '053', data: AMANHA };
    const acoes = TestBed.inject(AcoesDasViagens);
    const avisos = TestBed.inject(AvisosService);
    const antes = acoes.mudou();

    expect(await acoes.nova()).toBe(true);
    expect(acoes.mudou()).toBe(antes + 1);
    const aviso = avisos.atual()!;
    expect(aviso.texto).toBe('Viagem 053 de 07/10/2026 criada.');
    expect(aviso.acao).toMatchObject({
      rotulo: 'Ver viagem',
      rota: ['/viagens', 'v-nova'],
      parametros: { aba: 'marcadas' },
    });
    expect(aviso.outraAcao?.rotulo).toBe('Desfazer');

    aviso.outraAcao!.executar!();
    const excluir = http.expectOne({ method: 'POST', url: '/api/viagens/v-nova/excluir' });
    expect(excluir.request.body).toEqual({ motivo: null, cienteDaMedicao: false });
    excluir.flush(null);
    expect(acoes.mudou()).toBe(antes + 2);
    avisos.fechar();
  });

  it('RN-12: salvar sem mudança mostra "Nada mudou na viagem 037."', async () => {
    resultado = { tipo: 'editada', mudou: false, numero: '037', data: AMANHA };
    const acoes = TestBed.inject(AcoesDasViagens);
    const avisos = TestBed.inject(AvisosService);
    const promessa = acoes.editar(V037);
    http.expectOne(`/api/viagens/${V037.id}`).flush(detalhe(V037));
    expect(await promessa).toBe(false);
    expect(avisos.atual()?.texto).toBe('Nada mudou na viagem 037.');
    avisos.fechar();
  });
});

describe('Lista e painel com criar, editar e corrigir (demanda 018d)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil: string) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        provideRouter([
          {
            path: 'viagens',
            component: ListaDeViagens,
            children: [{ path: ':id', component: PainelDaViagem }],
          },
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
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
      await Promise.resolve();
    }
    harness.detectChanges();
  }

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  const linha = (numero: string) =>
    Array.from(tela.querySelectorAll('.linha.clicavel')).find(
      (l) => texto(l.querySelector('.numero')) === numero,
    )!;

  it('CA-2 e CA-5: "Nova viagem" para o tráfego; a nova com o selo "nova" e "Motorista a definir" (032a)', async () => {
    await abrir('/viagens?aba=marcadas', 'trafego');
    const nova = viagem('053', AMANHA, 'programada', {
      tipo: 'extra',
      nova: true,
      motorista: null,
      motoristaId: null,
    });
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V037, nova]);
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cabecalho button')).map(texto)).toContain(
      'Nova viagem',
    );
    const l053 = linha('053');
    // 032a, RN-16: "nova" em minúscula abaixo do nº, e a extra no turno, sem o selo "Extra".
    expect(texto(l053.querySelector('.selo-nova'))).toBe('nova');
    expect(texto(l053.querySelector('.turno'))).toBe('ADM · volta · extra');
    expect(texto(l053.querySelector('.selo-a-definir'))).toBe('Motorista a definir');
    expect(linha('037').querySelector('.selo-nova')).toBeNull();
  });

  it('CA-12: o administrativo não vê "Nova viagem"; a linha não tem o "⋯" (032a, RN-17)', async () => {
    await abrir('/viagens?aba=marcadas', 'administrativo');
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V037]);
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cabecalho button')).map(texto)).not.toContain(
      'Nova viagem',
    );
    expect(linha('037').querySelector('.mais')).toBeNull();
  });
});
