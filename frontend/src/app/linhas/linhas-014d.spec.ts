import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDaLinha } from './acoes-da-linha';
import { FichaDaLinha } from './ficha-da-linha';
import {
  Linha,
  OpcoesDasLinhas,
  ResumoDaLinha,
  diasDoContrato,
  linhasDaEntradaDaLinha,
  textoDaChegada,
  textoDosDias,
} from './linha';
import { ListaDeLinhas } from './lista-de-linhas';
import { ModalDesativarLinha } from './modal-desativar-linha';
import { PainelDaLinha } from './painel-da-linha';
import { PainelDoTurno } from './painel-do-turno';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 06/10/2026, 06:40 em São Paulo: o relógio da demo. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T09:40:00Z');
  }
}

const RESUMO = (codigo: string, situacao: ResumoDaLinha['situacao']): ResumoDaLinha => ({
  id: `l${codigo}`,
  codigo,
  nome: `Linha ${codigo}`,
  contratoId: 'ct7',
  contrato: 'CT-2024-007',
  cliente: 'Mineração Pedra Alta',
  turnos: ['A'],
  pontos: 5,
  kmPorViagem: 62,
  duracaoMin: 75,
  ativa: situacao !== 'desativada',
  situacao,
});

function linha101(): Linha {
  return {
    id: 'l101',
    codigo: '101',
    nome: 'Contagem (Eldorado) → Mina Pedra Alta',
    contratoId: 'ct7',
    contrato: 'CT-2024-007',
    cliente: 'Mineração Pedra Alta',
    kmPorViagem: 62,
    duracaoMin: 75,
    pontos: [
      {
        id: 'p1',
        ordem: 1,
        nome: 'Praça do Eldorado',
        minutosAntesDaChegada: 75,
        latitude: null,
        longitude: null,
      },
      {
        id: 'p2',
        ordem: 2,
        nome: 'Av. João César',
        minutosAntesDaChegada: 65,
        latitude: null,
        longitude: null,
      },
      {
        id: 'p3',
        ordem: 3,
        nome: 'Trevo do Riacho',
        minutosAntesDaChegada: 55,
        latitude: null,
        longitude: null,
      },
      {
        id: 'p4',
        ordem: 4,
        nome: 'Posto da BR-040 (km 530)',
        minutosAntesDaChegada: 45,
        latitude: null,
        longitude: null,
      },
      {
        id: 'p5',
        ordem: 5,
        nome: 'Portaria da mina',
        minutosAntesDaChegada: 0,
        latitude: null,
        longitude: null,
      },
    ],
    escalaPadrao: [
      {
        turnoId: 'ta',
        turno: 'A',
        inicio: '06:00',
        fim: '14:00',
        veiculoId: 'v1001',
        veiculo: '1001',
        motoristaId: 'm1',
        motorista: 'Ademir Pereira',
        horarios: [
          {
            sentido: 'ida',
            saida: '04:35',
            chegada: '05:50',
            chegaNoDiaSeguinte: false,
            dias: [1, 2, 3, 4, 5, 6, 7],
          },
          {
            sentido: 'volta',
            saida: '14:05',
            chegada: '15:20',
            chegaNoDiaSeguinte: false,
            dias: [1, 2, 3, 4, 5, 6, 7],
          },
        ],
      },
      {
        turnoId: 'tb',
        turno: 'B',
        inicio: '14:00',
        fim: '22:00',
        veiculoId: null,
        veiculo: null,
        motoristaId: null,
        motorista: null,
        horarios: [],
      },
    ],
    valeDe: '2024-03-01',
    valeAte: null,
    vigenciaDoContratoInicio: '2024-03-01',
    vigenciaDoContratoFim: '2027-02-28',
    diasDeOperacao: 'segunda a sexta',
    turnosDoContrato: [
      { id: 'ta', codigo: 'A', inicio: '06:00', fim: '14:00' },
      { id: 'tb', codigo: 'B', inicio: '14:00', fim: '22:00' },
      { id: 'tc', codigo: 'C', inicio: '22:00', fim: '06:00' },
    ],
    ativa: true,
    desativadaEm: null,
    motivoDesativacao: null,
    ultimaViagemEm: null,
    versao: 3,
  };
}

const OPCOES: OpcoesDasLinhas = {
  contratos: [
    {
      id: 'ct9',
      numero: 'CT-2025-009',
      cliente: 'Atlas Log',
      vigenciaInicio: '2025-11-01',
      vigenciaFim: '2027-10-31',
      diasDeOperacao: 'segunda a sexta',
      turnos: 1,
    },
  ],
  veiculos: [
    { id: 'v1001', rotulo: '1001', aviso: null },
    { id: 'v1009', rotulo: '1009', aviso: 'na oficina hoje' },
  ],
  motoristas: [
    { id: 'm1', rotulo: 'Ademir Pereira', aviso: null },
    { id: 'm2', rotulo: 'Cícero Valadares', aviso: null },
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

const texto = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

function botao(tela: HTMLElement, rotulo: string): HTMLButtonElement | undefined {
  return Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) => texto(b) === rotulo,
  );
}

function digitar(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  valor: string,
  evento = 'input',
) {
  el.value = valor;
  el.dispatchEvent(new Event(evento));
}

async function atualizar(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function configurar(perfil: string, extras: unknown[] = []) {
  await TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: Relogio, useClass: RelogioDaDemo },
      ...(extras as never[]),
    ],
  }).compileComponents();
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);
  TestBed.inject(SessaoService).carregar().subscribe();
  http.expectOne('/api/sessao').flush(sessao(perfil));
  return { http, router };
}

describe('Textos do molde (014d)', () => {
  it('RN-10: dias por extenso curto, chegada com (+1) e os dias do contrato', () => {
    expect(textoDosDias([1, 2, 3, 4, 5, 6, 7])).toBe('todos os dias');
    expect(textoDosDias([1, 2, 3, 4, 5])).toBe('seg a sex');
    expect(textoDosDias([1, 3, 5])).toBe('seg, qua e sex');
    expect(textoDaChegada('07:10', 50)).toBe('08:00');
    expect(textoDaChegada('23:30', 75)).toBe('00:45 (+1)');
    expect(textoDaChegada('25:00', 75)).toBeNull();
    expect(diasDoContrato('segunda a sexta')).toEqual([1, 2, 3, 4, 5]);
    expect(diasDoContrato('segunda a sábado')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(diasDoContrato('todos os dias')).toHaveLength(7);
    expect(diasDoContrato('dias úteis e sábados alternados')).toEqual([]);
  });

  it('RN-20: o histórico mostra "campo: antes → depois", a criação e o motivo', () => {
    expect(
      linhasDaEntradaDaLinha({
        ocorridoEm: '2026-10-06T10:00:00Z',
        autorNome: 'Júlio',
        operacao: 'alteracao',
        alteracoes: [
          { campo: 'Turno B, ônibus padrão', antes: '1001', depois: '1009' },
          { campo: 'Ponto removido', antes: 'Rodoviária', depois: null },
          { campo: 'Ponto incluído', antes: null, depois: 'Rodoviária (posição 2)' },
        ],
        motivo: null,
      }),
    ).toEqual([
      'Turno B, ônibus padrão: 1001 → 1009',
      'Ponto removido: Rodoviária',
      'Ponto incluído: Rodoviária (posição 2)',
    ]);
    expect(
      linhasDaEntradaDaLinha({
        ocorridoEm: '2026-10-06T10:00:00Z',
        autorNome: 'Sr. Lessa',
        operacao: 'desativacao',
        alteracoes: [{ campo: 'Última viagem em', antes: null, depois: '06/10/2026' }],
        motivo: 'Cliente encerrou a rota de Itabirito',
      }),
    ).toEqual([
      'Desativou a linha',
      'Última viagem em: 06/10/2026',
      'Motivo: Cliente encerrou a rota de Itabirito',
    ]);
  });
});

describe('Lista de linhas (014d)', () => {
  it('RN-17 e RN-15: coluna Situação, desativadas só com "Mostrar desativadas" e "Nova linha" para o tráfego', async () => {
    const { http } = await configurar('trafego');
    const fixture = TestBed.createComponent(ListaDeLinhas);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http
      .expectOne('/api/linhas')
      .flush([RESUMO('101', 'ativa'), RESUMO('104', 'desativada'), RESUMO('403', 'sem_horarios')]);
    await atualizar(fixture);

    expect(texto(tela.querySelector('.total')!)).toBe('2 linhas');
    expect(Array.from(tela.querySelectorAll('tbody tr td:last-child')).map(texto)).toEqual([
      'Ativa',
      'Sem horários',
    ]);
    expect(tela.querySelector('tbody tr:nth-child(2) .situacao.oficina')).not.toBeNull();
    expect(botao(tela, 'Nova linha')).toBeDefined();

    (tela.querySelector('[role="switch"]') as HTMLElement).click();
    await atualizar(fixture);
    expect(texto(tela.querySelector('.total')!)).toBe('3 linhas');
    expect(texto(tela.querySelector('tbody tr:nth-child(2) .situacao.desativado')!)).toBe(
      'Desativada',
    );
    http.verify();
  });

  it('CA-14 e CA-12: vazio com "Nova linha" para quem cria e sem o botão para o administrativo', async () => {
    const { http } = await configurar('administrativo');
    const fixture = TestBed.createComponent(ListaDeLinhas);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/linhas').flush([]);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhuma linha cadastrada ainda.');
    expect(botao(tela, 'Nova linha')).toBeUndefined();
    http.verify();
  });

  it('CA-14: vazio com "Nova linha" para o diretor, que abre o painel e depois a ficha da nova', async () => {
    const nova = vi.fn().mockResolvedValue({ id: 'l403', mudou: true, versao: 0, aviso: null });
    const { http, router } = await configurar('diretor', [
      { provide: AcoesDaLinha, useValue: { nova } },
    ]);
    const fixture = TestBed.createComponent(ListaDeLinhas);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/linhas').flush([]);
    await atualizar(fixture);
    botao(tela, 'Nova linha')!.click();
    await atualizar(fixture);
    expect(nova).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/linhas', 'l403']);
    http.verify();
  });
});

describe('Ficha da linha (014d)', () => {
  async function montar(perfil: string, l: Linha = linha101(), extras: unknown[] = []) {
    const ctx = await configurar(perfil, extras);
    const fixture = TestBed.createComponent(FichaDaLinha);
    fixture.componentRef.setInput('id', l.id);
    fixture.detectChanges();
    ctx.http.expectOne(`/api/linhas/${l.id}`).flush(l);
    await atualizar(fixture);
    ctx.http
      .expectOne((r) => r.url === `/api/linhas/${l.id}/historico`)
      .flush({
        itens: [
          {
            ocorridoEm: '2026-10-06T10:00:00Z',
            autorNome: 'Júlio Ramos',
            operacao: 'alteracao',
            alteracoes: [{ campo: 'Turno B, ônibus padrão', antes: '1001', depois: 'a definir' }],
            motivo: null,
          },
        ],
        pagina: 0,
        total: 1,
        temMais: false,
      });
    await atualizar(fixture);
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  it('CA-12: o administrativo vê tudo, sem "Editar", "Editar pontos", "Adicionar turno" nem "Desativar linha"', async () => {
    const { tela, http } = await montar('administrativo');
    expect(texto(tela)).toContain('Vale de 01/03/2024 até o fim do contrato');
    expect(texto(tela)).toContain('Turno B, ônibus padrão: 1001 → a definir');
    for (const rotulo of [
      'Editar',
      'Editar pontos',
      'Adicionar turno',
      'Desativar linha',
      'Reativar linha',
      'Remover turno',
    ]) {
      expect(botao(tela, rotulo)).toBeUndefined();
    }
    http.verify();
  });

  it('RN-8 e RN-10: os turnos com os horários, o selo "Sem horários" e "Adicionar turno" com o turno livre', async () => {
    const { tela, http } = await montar('diretor');
    const turnos = Array.from(tela.querySelectorAll('.escala > div')).map(texto);
    expect(turnos[0]).toContain('Ida 04:35 → 05:50 · todos os dias');
    expect(turnos[0]).toContain('Volta 14:05 → 15:20 · todos os dias');
    expect(turnos[1]).toContain('Sem horários: não gera viagens');
    expect(turnos[1]).toContain('Sem ônibus definido');
    expect(botao(tela, 'Adicionar turno')!.disabled).toBe(false);
    expect(botao(tela, 'Editar')).toBeDefined();
    expect(botao(tela, 'Desativar linha')).toBeDefined();
    http.verify();
  });

  it('CA-7 e CA-14: contrato sem turnos e linha sem turnos nem pontos', async () => {
    const l = { ...linha101(), pontos: [], escalaPadrao: [], turnosDoContrato: [] };
    const { tela, http } = await montar('trafego', l);
    expect(texto(tela)).toContain(
      'Este contrato não tem turnos. Cadastre os turnos no contrato antes.',
    );
    expect(texto(tela)).toContain(
      'Nenhum turno nesta linha ainda. Sem turnos, a linha não gera viagens.',
    );
    expect(texto(tela)).toContain('Nenhum ponto cadastrado ainda.');
    expect(botao(tela, 'Editar pontos')).toBeDefined();
    expect(botao(tela, 'Adicionar turno')!.disabled).toBe(true);
    http.verify();
  });

  it('CA-3: adiciona um ponto antes do destino, sobe o Posto e salva a lista inteira na ordem nova', async () => {
    const { tela, http, fixture } = await montar('diretor');
    botao(tela, 'Editar pontos')!.click();
    await atualizar(fixture);
    botao(tela, 'Adicionar ponto')!.click();
    await atualizar(fixture);
    let linhas = tela.querySelectorAll('.pontos-em-edicao li');
    expect(linhas).toHaveLength(6);
    expect(texto(linhas[5])).toContain('Chegada');
    digitar(linhas[4].querySelector('input')!, 'Rodoviária de Contagem');
    digitar(linhas[4].querySelectorAll('input')[1], '40');
    await atualizar(fixture);
    (tela.querySelector('[aria-label="Subir o ponto 4"]') as HTMLElement).click();
    await atualizar(fixture);
    // O Posto (45) subiu para cima do Trevo (55): corrige os minutos para a ordem nova.
    linhas = tela.querySelectorAll('.pontos-em-edicao li');
    digitar(linhas[2].querySelectorAll('input')[1], '55');
    digitar(linhas[3].querySelectorAll('input')[1], '50');
    await atualizar(fixture);
    botao(tela, 'Salvar pontos')!.click();
    await atualizar(fixture);

    const pedido = http.expectOne('/api/linhas/l101/pontos');
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body.versao).toBe(3);
    expect(pedido.request.body.pontos.map((p: { nome: string }) => p.nome)).toEqual([
      'Praça do Eldorado',
      'Av. João César',
      'Posto da BR-040 (km 530)',
      'Trevo do Riacho',
      'Rodoviária de Contagem',
      'Portaria da mina',
    ]);
    expect(pedido.request.body.pontos[4].id).toBeNull();
    expect(pedido.request.body.pontos[5].minutosAntesDaChegada).toBe(0);
    pedido.flush({ id: 'l101', mudou: true, versao: 4, aviso: null });
    await atualizar(fixture);
    http.expectOne('/api/linhas/l101').flush(linha101());
    await atualizar(fixture);
    http
      .expectOne((r) => r.url === '/api/linhas/l101/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar(fixture);
    expect(tela.querySelector('.pontos-em-edicao')).toBeNull();
    http.verify();
  });

  it('CA-4: minutos acima da duração, minutos que sobem, só a latitude e um ponto só são recusados na tela', async () => {
    const { tela, http, fixture } = await montar('diretor');
    botao(tela, 'Editar pontos')!.click();
    await atualizar(fixture);
    let linhas = tela.querySelectorAll('.pontos-em-edicao li');
    digitar(linhas[0].querySelectorAll('input')[1], '80');
    digitar(linhas[2].querySelectorAll('input')[1], '70');
    digitar(linhas[3].querySelectorAll('input')[2], '-19,9');
    await atualizar(fixture);
    botao(tela, 'Salvar pontos')!.click();
    await atualizar(fixture);
    const erros = Array.from(tela.querySelectorAll('.erro-do-ponto')).map(texto);
    expect(erros).toContain('O ponto 1 tem 80 min, mais que a duração da linha (75 min).');
    expect(erros).toContain('O ponto 3 não pode ter mais minutos que o ponto 2.');
    expect(erros).toContain(
      'Preencha a latitude e a longitude do ponto 4, ou deixe as duas vazias.',
    );

    for (let i = 0; i < 4; i++) {
      (tela.querySelector('[aria-label="Remover o ponto 1"]') as HTMLElement).click();
      await atualizar(fixture);
    }
    linhas = tela.querySelectorAll('.pontos-em-edicao li');
    expect(linhas).toHaveLength(1);
    botao(tela, 'Salvar pontos')!.click();
    await atualizar(fixture);
    expect(texto(tela.querySelector('.rodape-dos-pontos .falha')!)).toBe(
      'A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.',
    );
    http.expectNone('/api/linhas/l101/pontos');
    http.verify();
  });

  it('CA-4 e CA-14: a recusa da API aparece e a falha de rede mantém o que foi digitado', async () => {
    const { tela, http, fixture } = await montar('diretor');
    botao(tela, 'Editar pontos')!.click();
    await atualizar(fixture);
    (tela.querySelector('[aria-label="Remover o ponto 3"]') as HTMLElement).click();
    await atualizar(fixture);
    botao(tela, 'Salvar pontos')!.click();
    await atualizar(fixture);
    http.expectOne('/api/linhas/l101/pontos').flush(
      {
        title:
          'O ponto Trevo do Riacho tem 28 passageiros. Ele só sai da linha quando não houver passageiros nele.',
        campo: 'pontos',
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    await atualizar(fixture);
    expect(texto(tela.querySelector('.rodape-dos-pontos .falha')!)).toBe(
      'O ponto Trevo do Riacho tem 28 passageiros. Ele só sai da linha quando não houver passageiros nele.',
    );

    botao(tela, 'Salvar pontos')!.click();
    await atualizar(fixture);
    http.expectOne('/api/linhas/l101/pontos').flush({}, { status: 500, statusText: 'Erro' });
    await atualizar(fixture);
    expect(tela.querySelectorAll('.pontos-em-edicao li')).toHaveLength(4);
    expect(texto(tela.querySelector('.rodape-dos-pontos .falha')!)).toBe(
      'Não foi possível salvar. Tente de novo.',
    );
    http.verify();
  });

  it('CA-5 e RN-13: depois de salvar o turno, a ficha avisa que as viagens marcadas não mudam', async () => {
    const turno = vi.fn().mockResolvedValue({
      id: 'l101',
      mudou: true,
      versao: 4,
      aviso:
        'As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam. Para mudá-las, use a Escala do dia ou Viagens.',
    });
    const { tela, http, fixture } = await montar('trafego', linha101(), [
      { provide: AcoesDaLinha, useValue: { turno } },
    ]);
    (tela.querySelector('[aria-label="Editar o turno B"]') as HTMLElement).click();
    await atualizar(fixture);
    expect(turno.mock.calls[0][1].turno).toBe('B');
    http.expectOne('/api/linhas/l101').flush(linha101());
    await atualizar(fixture);
    http
      .expectOne((r) => r.url === '/api/linhas/l101/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar(fixture);
    expect(texto(tela.querySelector('.faixa.marcadas')!)).toBe(
      'As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam. Para mudá-las, use a Escala do dia ou Viagens.',
    );
    http.verify();
  });

  it('CA-10: a desativada mostra o motivo, não se edita e oferece "Reativar linha"', async () => {
    const l = {
      ...linha101(),
      ativa: false,
      desativadaEm: '2026-10-06T13:00:00Z',
      motivoDesativacao: 'Cliente encerrou a rota de Itabirito',
      ultimaViagemEm: '2026-10-06',
    };
    const { tela, http } = await montar('diretor', l);
    expect(texto(tela.querySelector('.faixa.desativada')!)).toContain(
      'Desativada em 06/10/2026: Cliente encerrou a rota de Itabirito',
    );
    for (const rotulo of [
      'Editar',
      'Editar pontos',
      'Adicionar turno',
      'Desativar linha',
      'Remover turno',
    ]) {
      expect(botao(tela, rotulo)).toBeUndefined();
    }
    expect(botao(tela, 'Reativar linha')).toBeDefined();
    http.verify();
  });
});

describe('Painel do turno (014d)', () => {
  async function montar(dados: unknown) {
    const fechar = vi.fn();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PainelDoTurno);
    fixture.detectChanges();
    http.expectOne('/api/linhas/opcoes').flush(OPCOES);
    await atualizar(fixture);
    return { http, fixture, fechar, tela: fixture.nativeElement as HTMLElement };
  }

  it('CA-7: ao incluir a ida e a volta, os dias vêm do contrato e a chegada é calculada', async () => {
    const l = { ...linha101(), duracaoMin: 50 };
    const { tela, http, fixture, fechar } = await montar({ linha: l });
    const turno = tela.querySelector<HTMLSelectElement>('select')!;
    expect(Array.from(turno.options).map((o) => o.textContent!.trim())).toEqual([
      'Escolha o turno',
      'Turno C · 22:00–06:00',
    ]);
    digitar(turno, 'tc', 'change');
    botao(tela, 'Incluir horário de ida')!.click();
    botao(tela, 'Incluir horário de volta')!.click();
    await atualizar(fixture);
    const saidas = tela.querySelectorAll<HTMLInputElement>('.horario input[inputmode="numeric"]');
    digitar(saidas[0], '07:10');
    digitar(saidas[1], '17:20');
    await atualizar(fixture);
    expect(texto(tela.querySelector('[aria-label="Chegada da ida"]')!)).toBe('08:00');
    expect(texto(tela.querySelector('[aria-label="Chegada da volta"]')!)).toBe('18:10');
    expect(
      Array.from(tela.querySelectorAll('.horario')[0].querySelectorAll('label.marcado')).map(texto),
    ).toEqual(['seg', 'ter', 'qua', 'qui', 'sex']);
    expect(Array.from(tela.querySelectorAll('option')).map((o) => o.textContent!.trim())).toContain(
      '1009 — na oficina hoje',
    );
    botao(tela, 'Salvar turno')!.click();
    await atualizar(fixture);
    const pedido = http.expectOne('/api/linhas/l101/turnos/tc');
    expect(pedido.request.body).toEqual({
      versao: 3,
      veiculoId: null,
      motoristaId: null,
      horarios: [
        { sentido: 'ida', saida: '07:10', dias: [1, 2, 3, 4, 5] },
        { sentido: 'volta', saida: '17:20', dias: [1, 2, 3, 4, 5] },
      ],
    });
    pedido.flush({ id: 'l101', mudou: true, versao: 4, aviso: null });
    expect(fechar).toHaveBeenCalledWith({ id: 'l101', mudou: true, versao: 4, aviso: null });
    http.verify();
  });

  it('CA-7: a saída às 23:30 chega "00:45 (+1)" e o horário sem dia é recusado no campo', async () => {
    const l = linha101();
    const { tela, http, fixture } = await montar({ linha: l, turno: l.escalaPadrao[0] });
    const saida = tela.querySelector<HTMLInputElement>('.horario input')!;
    digitar(saida, '23:30');
    await atualizar(fixture);
    expect(texto(tela.querySelector('[aria-label="Chegada da ida"]')!)).toBe('00:45 (+1)');
    for (const dia of Array.from(
      tela
        .querySelectorAll<HTMLInputElement>('.horario')[0]
        .querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    )) {
      dia.click();
    }
    await atualizar(fixture);
    botao(tela, 'Salvar turno')!.click();
    await atualizar(fixture);
    expect(texto(tela)).toContain('Marque pelo menos um dia.');
    http.expectNone('/api/linhas/l101/turnos/ta');
    http.verify();
  });

  it('CA-5: a recusa do ônibus desativado aparece no campo', async () => {
    const l = linha101();
    const { tela, http, fixture } = await montar({ linha: l, turno: l.escalaPadrao[0] });
    botao(tela, 'Salvar turno')!.click();
    await atualizar(fixture);
    http
      .expectOne('/api/linhas/l101/turnos/ta')
      .flush(
        { title: 'Escolha um ônibus ativo.', campo: 'veiculo' },
        { status: 422, statusText: 'x' },
      );
    await atualizar(fixture);
    expect(texto(tela)).toContain('Escolha um ônibus ativo.');
    http.verify();
  });
});

describe('Painel da linha (014d)', () => {
  async function montar(dados: unknown) {
    const fechar = vi.fn();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PainelDaLinha);
    fixture.detectChanges();
    return { http, fixture, fechar, tela: fixture.nativeElement as HTMLElement };
  }

  it('CA-1 e CA-2: valida na tela, manda a nova linha e mostra o código repetido no campo', async () => {
    const { tela, http, fixture, fechar } = await montar({});
    http.expectOne('/api/linhas/opcoes').flush(OPCOES);
    await atualizar(fixture);
    botao(tela, 'Salvar linha')!.click();
    await atualizar(fixture);
    for (const frase of [
      'Escolha o contrato.',
      'Informe o código da linha.',
      'Informe o nome da linha.',
      'Informe o km por viagem, de 0,1 a 9.999,9.',
      'Informe a duração, de 1 a 600 minutos.',
    ]) {
      expect(texto(tela)).toContain(frase);
    }

    const campos = tela.querySelectorAll<HTMLInputElement>('input');
    digitar(tela.querySelector('select')!, 'ct9', 'change');
    await atualizar(fixture);
    expect(campos[4].value).toBe('06/10/2026');
    digitar(campos[0], '101');
    digitar(campos[1], '38,5');
    digitar(campos[2], 'Betim (Centro) → CD Atlas');
    digitar(campos[3], '50');
    digitar(campos[4], '15/10/2026');
    await atualizar(fixture);
    botao(tela, 'Salvar linha')!.click();
    await atualizar(fixture);
    const pedido = http.expectOne('/api/linhas');
    expect(pedido.request.body).toEqual({
      contratoId: 'ct9',
      codigo: '101',
      nome: 'Betim (Centro) → CD Atlas',
      kmPorViagem: 38.5,
      duracaoMin: 50,
      valeDe: '2026-10-15',
      valeAte: null,
    });
    pedido.flush(
      { title: 'Já existe a linha 101 nesta empresa.', campo: 'codigo' },
      { status: 422, statusText: 'x' },
    );
    await atualizar(fixture);
    expect(texto(tela)).toContain('Já existe a linha 101 nesta empresa.');
    expect(fechar).not.toHaveBeenCalled();

    digitar(campos[0], '403');
    await atualizar(fixture);
    botao(tela, 'Salvar linha')!.click();
    await atualizar(fixture);
    http.expectOne('/api/linhas').flush({}, { status: 0, statusText: 'Unknown Error' });
    await atualizar(fixture);
    expect(texto(tela.querySelector('.rodape .aviso')!)).toBe(
      'Não foi possível salvar. Tente de novo.',
    );
    expect(campos[0].value).toBe('403');
    http.verify();
  });

  it('RN-3: no editar, o contrato aparece e não muda, e a versão vai junto', async () => {
    const { tela, http, fixture } = await montar({ linha: linha101() });
    http.expectNone('/api/linhas/opcoes');
    expect(texto(tela)).toContain('CT-2024-007 — Mineração Pedra Alta');
    expect(tela.querySelector('select')).toBeNull();
    const nome = tela.querySelectorAll<HTMLInputElement>('input')[2];
    digitar(nome, 'Contagem → Pedra Alta');
    await atualizar(fixture);
    botao(tela, 'Salvar alterações')!.click();
    await atualizar(fixture);
    const pedido = http.expectOne('/api/linhas/l101');
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body.versao).toBe(3);
    expect(pedido.request.body.valeDe).toBe('2024-03-01');
    expect(pedido.request.body.kmPorViagem).toBe(62);
    pedido.flush(
      { title: 'Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual.' },
      { status: 409, statusText: 'x' },
    );
    await atualizar(fixture);
    expect(texto(tela.querySelector('.rodape .aviso')!)).toBe(
      'Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual.',
    );
    http.verify();
  });
});

describe('Modal de desativar a linha (014d)', () => {
  it('CA-10: mostra as marcadas depois da data e só confirma com o motivo', async () => {
    const fechar = vi.fn();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: linha101() },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ModalDesativarLinha);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http
      .expectOne(
        (r) => r.url === '/api/linhas/l101/programadas-depois' && r.params.get('dia') === '2026-10-06',
      )
      .flush({ marcadas: 8 });
    await atualizar(fixture);
    expect(texto(tela.querySelector('.marcadas')!)).toBe(
      'Esta linha tem 8 viagens marcadas depois de 06/10/2026. Elas continuam; cancele em Viagens as que não vão rodar.',
    );
    botao(tela, 'Desativar linha')!.click();
    await atualizar(fixture);
    expect(texto(tela)).toContain('Informe o motivo.');
    http.expectNone('/api/linhas/l101/desativar');

    digitar(tela.querySelector('input')!, '05/10/2026');
    await atualizar(fixture);
    expect(texto(tela)).toContain('A última viagem não pode ser antes de hoje.');
    digitar(tela.querySelector('input')!, '06/10/2026');
    http.expectOne((r) => r.url === '/api/linhas/l101/programadas-depois').flush({ marcadas: 8 });
    digitar(tela.querySelector('textarea')!, 'Cliente encerrou a rota de Itabirito');
    await atualizar(fixture);
    botao(tela, 'Desativar linha')!.click();
    await atualizar(fixture);
    const pedido = http.expectOne('/api/linhas/l101/desativar');
    expect(pedido.request.body).toEqual({
      versao: 3,
      motivo: 'Cliente encerrou a rota de Itabirito',
      ultimaViagemEm: '2026-10-06',
    });
    pedido.flush({ id: 'l101', mudou: true, versao: 4, aviso: null });
    expect(fechar).toHaveBeenCalled();
    http.verify();
  });
});
