import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EspelhoDoPonto } from './espelho-do-ponto';
import {
  DiaDetalhado,
  DiaDoEspelho,
  Espelho,
  LancamentoNaTela,
  ajusteValido,
} from './ponto-api';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const AGORA = new Date('2026-10-23T12:00:00Z');

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

function dia(dados: Partial<DiaDoEspelho> & Pick<DiaDoEspelho, 'data'>): DiaDoEspelho {
  return {
    batidas: [],
    pares: [],
    incompleto: false,
    trabalhado: null,
    extraUtil: 0,
    extraDomingo: 0,
    noturno: 0,
    viagens: [],
    foraDoPonto: false,
    riscadas: [],
    infracoes: [],
    ...dados,
  };
}

function lancamento(dados: Partial<LancamentoNaTela> & Pick<LancamentoNaTela, 'chave' | 'hora' | 'minuto'>): LancamentoNaTela {
  return {
    origem: 'relogio',
    nsr: 41001,
    autor: null,
    motivo: null,
    feitoEm: null,
    situacao: 'valida',
    corrigidaPara: null,
    riscadaPor: null,
    motivoDoRisco: null,
    desfazer: null,
    ...dados,
  };
}

const INCOMPLETO = dia({
  data: '2026-09-05',
  batidas: [
    { hora: '04:50', minuto: 290, ajuste: false },
    { hora: '17:05', minuto: 1025, ajuste: false },
    { hora: '20:40', minuto: 1240, ajuste: false },
  ],
  incompleto: true,
});

const ESPELHO: Espelho = {
  mes: '2026-09',
  regras: {
    jornadaDiaria: 480,
    extraUtil: 50,
    extraDomingo: 100,
    noturnoInicio: '22:00',
    noturnoFim: '05:00',
    horaNoturna: '52:30',
  },
  totais: {
    id: 'm1',
    nome: 'Caio Barros',
    cpf: '***.***.*41-07',
    dias: 20,
    trabalhado: 9000,
    extraUtil: 0,
    extraDomingo: 0,
    noturno: 0,
    incompletos: 1,
    foraDoPonto: 0,
    infracoes: 0,
  },
  dias: [INCOMPLETO],
};

const DIA_INCOMPLETO: DiaDetalhado = {
  motorista: 'm1',
  nome: 'Caio Barros',
  dia: INCOMPLETO,
  lancamentos: [
    lancamento({ chave: 'B:1', hora: '04:50', minuto: 290, nsr: 41001 }),
    lancamento({ chave: 'B:2', hora: '17:05', minuto: 1025, nsr: 41002 }),
    lancamento({ chave: 'B:3', hora: '20:40', minuto: 1240, nsr: 41003 }),
  ],
  historico: [{ quando: '2026-10-03T11:12:00Z', autor: 'Márcia Lopes', texto: 'importou o arquivo do relógio' }],
  podeAjustar: true,
};

const COMPLETO = dia({
  data: '2026-09-05',
  batidas: [
    { hora: '04:50', minuto: 290, ajuste: false },
    { hora: '08:00', minuto: 480, ajuste: true },
    { hora: '17:05', minuto: 1025, ajuste: false },
    { hora: '20:40', minuto: 1240, ajuste: false },
  ],
  pares: [
    { entrada: 290, saida: 480 },
    { entrada: 1025, saida: 1240 },
  ],
  trabalhado: 405,
  riscadas: ['17:00'],
});

const DIA_AJUSTADO: DiaDetalhado = {
  ...DIA_INCOMPLETO,
  dia: COMPLETO,
  lancamentos: [
    lancamento({ chave: 'B:1', hora: '04:50', minuto: 290 }),
    lancamento({
      chave: 'A:9',
      hora: '08:00',
      minuto: 480,
      origem: 'ajuste',
      nsr: null,
      autor: 'Ana Souza',
      motivo: 'Esqueceu de bater',
      desfazer: 'aj-9',
    }),
    lancamento({
      chave: 'B:4',
      hora: '17:00',
      minuto: 1020,
      situacao: 'corrigida',
      corrigidaPara: '17:05',
      riscadaPor: 'Ana Souza',
      motivoDoRisco: 'Relógio com defeito',
    }),
    lancamento({
      chave: 'A:8',
      hora: '17:05',
      minuto: 1025,
      origem: 'ajuste',
      nsr: null,
      autor: 'Ana Souza',
      motivo: 'Relógio com defeito',
      desfazer: 'aj-8',
    }),
    lancamento({
      chave: 'B:5',
      hora: '20:40',
      minuto: 1240,
      situacao: 'desconsiderada',
      riscadaPor: 'Ana Souza',
      motivoDoRisco: 'Batida duplicada',
      desfazer: 'aj-7',
    }),
    lancamento({ chave: 'B:6', hora: '20:40', minuto: 1240 }),
  ],
  historico: [
    { quando: '2026-10-03T11:12:00Z', autor: 'Márcia Lopes', texto: 'importou o arquivo do relógio' },
    { quando: '2026-10-04T12:00:00Z', autor: 'Ana Souza', texto: 'incluiu 08:00 (Esqueceu de bater)' },
  ],
};

describe('Ajustes de batida na gaveta do dia (demanda 047b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrirEspelho(perfil = 'administrativo') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => AGORA } },
        provideRouter([{ path: 'ponto/:motorista', component: EspelhoDoPonto }]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ponto/m1?mes=2026-09');
    http.expectOne('/api/ponto/motoristas/m1?mes=2026-09').flush(ESPELHO);
    await atualizar();
  }

  async function abrirDia(perfil = 'administrativo', detalhe: DiaDetalhado = DIA_INCOMPLETO) {
    await abrirEspelho(perfil);
    clicarNoDia();
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m1/dias/2026-09-05').flush(detalhe);
    await atualizar();
  }

  function clicarNoDia() {
    document.querySelector<HTMLElement>('.dia.clicavel')!.click();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function texto(el: Element | null): string {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function botao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('.gaveta button')).find(
      (b) => texto(b) === rotulo,
    );
  }

  function linhas(): string[] {
    return Array.from(document.querySelectorAll('.gaveta .secao:first-of-type .lista-bt li')).map(texto);
  }

  async function digitar(seletor: string, valor: string, evento = 'input') {
    const campo = document.querySelector<HTMLInputElement>(seletor)!;
    campo.value = valor;
    campo.dispatchEvent(new Event(evento));
    await atualizar();
  }

  function salvar(): HTMLButtonElement {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('.form-ajuste button')).find(
      (b) => texto(b) === 'Salvar ajuste',
    )!;
  }

  afterEach(() => {
    http.verify();
    document.querySelectorAll('mv-gaveta-do-dia').forEach((g) => g.remove());
  });

  it('CA-1: inclui a batida que falta com o motivo; a gaveta e o espelho recarregam', async () => {
    await abrirDia();
    expect(texto(document.querySelector('.gaveta h2'))).toBe('Sábado, 05/09/2026');
    expect(texto(document.querySelector('.gaveta .aviso-box.aviso'))).toContain('Dia incompleto.');
    expect(linhas()[0]).toContain('Relógio · NSR 41001');
    expect(texto(document.querySelector('.gaveta .hist'))).toContain('Márcia Lopes importou o arquivo do relógio');

    botao('+ Incluir batida')!.click();
    await atualizar();
    expect(texto(document.querySelector('.form-ajuste b'))).toBe('Incluir batida');
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-hora', '08:00');
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-motivo', 'Esqueceu de bater', 'change');
    expect(salvar().disabled).toBe(false);

    salvar().click();
    await atualizar();
    const req = http.expectOne('/api/ponto/motoristas/m1/ajustes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      tipo: 'inclusao',
      motivo: 'Esqueceu de bater',
      dia: '2026-09-05',
      hora: '08:00',
      diaSeguinte: false,
    });
    req.flush(DIA_AJUSTADO);
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m1?mes=2026-09').flush({ ...ESPELHO, dias: [COMPLETO] });
    await atualizar();

    expect(texto(document.querySelector('.gaveta [role=status]'))).toContain('Ajuste salvo.');
    expect(linhas()[1]).toContain('Ajuste · Ana Souza · Esqueceu de bater');
    expect(document.querySelector('.gaveta .aviso-box.aviso')).toBeNull();
    // No espelho: a batida do ajuste em azul e a riscada.
    expect(document.querySelectorAll('.dia.clicavel .bt.ajuste')).toHaveLength(1);
    expect(texto(document.querySelector('.dia.clicavel .bt.riscada'))).toBe('17:00');
  });

  it('CA-2 e CA-3: a corrigida e a desconsiderada aparecem riscadas, com a origem', async () => {
    await abrirDia('administrativo', DIA_AJUSTADO);
    const riscadas = document.querySelectorAll('.gaveta .lista-bt li.riscada');
    expect(riscadas).toHaveLength(2);
    expect(texto(riscadas[0])).toContain('Corrigida para 17:05 · Ana Souza · Relógio com defeito');
    expect(riscadas[0].querySelector('s')).not.toBeNull();
    expect(texto(riscadas[1])).toContain('Desconsiderada · Ana Souza · Batida duplicada');
    // A riscada não se corrige de novo.
    expect(Array.from(riscadas).map((r) => r.querySelectorAll('button').length)).toEqual([0, 1]);
  });

  it('CA-3: desconsiderar a batida manda o alvo e só o motivo', async () => {
    await abrirDia();
    const desconsiderar = Array.from(document.querySelectorAll<HTMLButtonElement>('.gaveta .lista-bt button')).filter(
      (b) => texto(b) === 'Desconsiderar',
    );
    desconsiderar[2].click();
    await atualizar();
    expect(texto(document.querySelector('.form-ajuste b'))).toBe('Desconsiderar a batida das 20:40');
    expect(document.querySelector('#aj-hora')).toBeNull();
    await digitar('#aj-motivo', 'Batida duplicada', 'change');
    salvar().click();
    await atualizar();
    const req = http.expectOne('/api/ponto/motoristas/m1/ajustes');
    expect(req.request.body).toEqual({
      tipo: 'desconsideracao',
      motivo: 'Batida duplicada',
      dia: '2026-09-05',
      alvo: 'B:3',
    });
    req.flush({ title: 'Esta batida já foi ajustada.' }, { status: 409, statusText: 'Conflito' });
    await atualizar();
    expect(texto(document.querySelector('.form-ajuste [role=alert]'))).toBe('Esta batida já foi ajustada.');
  });

  it('CA-2: corrigir já vem com a hora da batida', async () => {
    await abrirDia();
    Array.from(document.querySelectorAll<HTMLButtonElement>('.gaveta .lista-bt button'))
      .find((b) => texto(b) === 'Corrigir')!
      .click();
    await atualizar();
    expect(texto(document.querySelector('.form-ajuste b'))).toBe('Corrigir a batida das 04:50');
    expect(document.querySelector<HTMLInputElement>('#aj-hora')!.value).toBe('04:50');
  });

  it('CA-4: sem motivo "Salvar" fica bloqueado; "Outro" pede o texto', async () => {
    await abrirDia();
    botao('+ Incluir batida')!.click();
    await atualizar();
    await digitar('#aj-hora', '08:00');
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-motivo', 'Outro', 'change');
    expect(document.querySelector('#aj-texto')).not.toBeNull();
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-texto', '   ');
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-texto', 'Lançado da papeleta');
    expect(salvar().disabled).toBe(false);
    expect(document.querySelector('#aj-texto')!.getAttribute('maxlength')).toBe('200');

    expect(ajusteValido('inclusao', '', '', '08:00')).toBe(false);
    expect(ajusteValido('inclusao', 'Papeleta', '', '')).toBe(false);
    expect(ajusteValido('desconsideracao', 'Papeleta', '', '')).toBe(true);
    expect(ajusteValido('desfazer', 'Outro', 'x'.repeat(201), '')).toBe(false);
  });

  it('RN-5: na jornada noturna, a hora da madrugada vai para o dia seguinte', async () => {
    const noturna = dia({
      data: '2026-09-05',
      batidas: [{ hora: '21:00', minuto: 1260, ajuste: false }],
      incompleto: true,
    });
    await abrirDia('administrativo', {
      ...DIA_INCOMPLETO,
      dia: noturna,
      lancamentos: [lancamento({ chave: 'B:1', hora: '21:00', minuto: 1260 })],
    });
    botao('+ Incluir batida')!.click();
    await atualizar();
    await digitar('#aj-hora', '05:30');
    const marcar = document.querySelector<HTMLInputElement>('.marcar input')!;
    expect(texto(document.querySelector('.marcar'))).toBe('Na madrugada do dia seguinte (06/09)');
    expect(marcar.checked).toBe(true);
    await digitar('#aj-motivo', 'Papeleta', 'change');
    salvar().click();
    await atualizar();
    const req = http.expectOne('/api/ponto/motoristas/m1/ajustes');
    expect(req.request.body.diaSeguinte).toBe(true);
    req.flush(DIA_INCOMPLETO);
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m1?mes=2026-09').flush(ESPELHO);
  });

  it('CA-9: desfazer um ajuste também pede motivo e manda o ajuste', async () => {
    await abrirDia('administrativo', DIA_AJUSTADO);
    Array.from(document.querySelectorAll<HTMLButtonElement>('.gaveta .lista-bt button'))
      .find((b) => texto(b) === 'Desfazer')!
      .click();
    await atualizar();
    expect(texto(document.querySelector('.form-ajuste b'))).toBe('Desfazer o ajuste das 08:00');
    expect(salvar().disabled).toBe(true);
    await digitar('#aj-motivo', 'Papeleta', 'change');
    salvar().click();
    await atualizar();
    const req = http.expectOne('/api/ponto/motoristas/m1/ajustes');
    expect(req.request.body).toEqual({ tipo: 'desfazer', motivo: 'Papeleta', ajuste: 'aj-9' });
    req.flush(DIA_AJUSTADO);
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m1?mes=2026-09').flush(ESPELHO);
  });

  it('CA-6: o diretor vê os ajustes e o histórico, sem os botões', async () => {
    await abrirDia('diretor', DIA_AJUSTADO);
    expect(linhas()[1]).toContain('Ajuste · Ana Souza · Esqueceu de bater');
    expect(texto(document.querySelector('.gaveta .hist'))).toContain('Ana Souza incluiu 08:00 (Esqueceu de bater)');
    expect(document.querySelectorAll('.gaveta .lista-bt button')).toHaveLength(0);
    expect(botao('+ Incluir batida')).toBeUndefined();
  });

  it('o mês fechado (047d) esconde os ajustes e avisa', async () => {
    await abrirDia('administrativo', { ...DIA_INCOMPLETO, podeAjustar: false });
    expect(botao('+ Incluir batida')).toBeUndefined();
    expect(texto(document.querySelector('.gaveta'))).toContain('O mês está fechado.');
  });

  it('carregando, erro com "Tentar de novo" e fechar', async () => {
    await abrirEspelho();
    clicarNoDia();
    await atualizar();
    expect(document.querySelector('.gaveta [aria-busy=true]')).not.toBeNull();
    http
      .expectOne('/api/ponto/motoristas/m1/dias/2026-09-05')
      .flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(document.querySelector('.gaveta [role=alert]'))).toContain('Não foi possível carregar o dia.');
    botao('Tentar de novo')!.click();
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m1/dias/2026-09-05').flush(DIA_INCOMPLETO);
    await atualizar();
    expect(linhas()).toHaveLength(3);
    document.querySelector<HTMLButtonElement>('.gaveta .fechar')!.click();
    await atualizar();
    expect(document.querySelector('.gaveta')).toBeNull();
  });
});
