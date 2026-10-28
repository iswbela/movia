import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EspelhoDoPonto } from './espelho-do-ponto';
import { ListaDoPonto } from './lista-do-ponto';
import {
  DiaDetalhado,
  DiaDoEspelho,
  Espelho,
  InfracaoNaTela,
  MesDoPonto,
  RegrasNaTela,
  TotaisDoMotorista,
  diaValido,
  infracoes,
} from './ponto-api';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 23/10/2026 em São Paulo. */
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

const REGRAS: RegrasNaTela = {
  jornadaDiaria: 480,
  extraUtil: 50,
  extraDomingo: 100,
  noturnoInicio: '22:00',
  noturnoFim: '05:00',
  horaNoturna: '52:30',
};

function motorista(dados: Partial<TotaisDoMotorista> & Pick<TotaisDoMotorista, 'id' | 'nome'>): TotaisDoMotorista {
  return {
    cpf: '***.***.*41-07',
    dias: 20,
    trabalhado: 9000,
    extraUtil: 0,
    extraDomingo: 0,
    noturno: 0,
    incompletos: 0,
    foraDoPonto: 0,
    infracoes: 0,
    ...dados,
  };
}

const SETEMBRO: MesDoPonto = {
  mes: '2026-09',
  temBatidas: true,
  ultimaImportacao: null,
  regras: REGRAS,
  motoristas: [
    motorista({ id: 'm1', nome: 'Paulo Barbosa', infracoes: 1 }),
    motorista({ id: 'm2', nome: 'Márcio Costa', infracoes: 2, foraDoPonto: 1 }),
    motorista({ id: 'm3', nome: 'Cícero Valadares' }),
    motorista({ id: 'm4', nome: 'Caio Barros', incompletos: 1 }),
  ],
};

const DESCANSO: InfracaoNaTela = {
  tipo: 'descanso',
  selo: 'Descanso curto',
  frase: 'Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de 29/09 às 07:10). Mínimo: 11:00.',
};
const DIRECAO: InfracaoNaTela = {
  tipo: 'direcao',
  selo: 'Direção contínua',
  frase: 'Dirigiu 4:10 sem pausa de 30 min (das 04:45 às 08:55). Limite: 4:00.',
};
const INTERVALO: InfracaoNaTela = {
  tipo: 'intervalo',
  selo: 'Intervalo curto',
  frase: 'Intervalo curto: maior intervalo de 0:40 numa jornada de 7:00. Mínimo: 1:00.',
};
const EXTRA: InfracaoNaTela = {
  tipo: 'extra',
  selo: 'Extra acima de 2 h',
  frase: 'Fez 2:30 de extra no dia. Limite: 2:00.',
};

function dia(dados: Partial<DiaDoEspelho> & Pick<DiaDoEspelho, 'data'>): DiaDoEspelho {
  return {
    batidas: [
      { hora: '07:10', minuto: 430, ajuste: false },
      { hora: '08:00', minuto: 480, ajuste: false },
    ],
    pares: [{ entrada: 430, saida: 480 }],
    incompleto: false,
    trabalhado: 50,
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

const DIA_DO_DESCANSO = dia({ data: '2026-09-30', infracoes: [DESCANSO] });
const DIA_DO_DESIGN = dia({
  data: '2026-09-11',
  batidas: [
    { hora: '04:20', minuto: 260, ajuste: false },
    { hora: '08:10', minuto: 490, ajuste: false },
  ],
  pares: [{ entrada: 260, saida: 490 }],
  trabalhado: 230,
  foraDoPonto: true,
  viagens: [
    { id: 'v1', numero: '010', linha: null, saida: '04:45', chegada: '06:00', inicio: 285, fim: 360, fora: false },
    {
      id: 'v2',
      numero: '011',
      linha: null,
      saida: '06:05',
      chegada: '08:55',
      inicio: 365,
      fim: 535,
      fora: true,
      motivo: 'A viagem das 06:05 às 08:55 termina depois da saída batida às 08:10.',
    },
  ],
  infracoes: [DIRECAO],
});
const DIA_DOS_DOIS = dia({ data: '2026-09-07', trabalhado: 630, extraUtil: 150, infracoes: [INTERVALO, EXTRA] });
const DIA_INCOMPLETO = dia({
  data: '2026-09-05',
  batidas: [
    { hora: '04:50', minuto: 290, ajuste: false },
    { hora: '17:05', minuto: 1025, ajuste: false },
    { hora: '20:40', minuto: 1240, ajuste: false },
  ],
  pares: [],
  trabalhado: null,
  incompleto: true,
});

const ESPELHO: Espelho = {
  mes: '2026-09',
  regras: REGRAS,
  totais: motorista({ id: 'm2', nome: 'Márcio Costa', infracoes: 4, foraDoPonto: 1, incompletos: 1 }),
  dias: [DIA_INCOMPLETO, DIA_DOS_DOIS, DIA_DO_DESIGN, DIA_DO_DESCANSO],
};

function detalhe(d: DiaDoEspelho): DiaDetalhado {
  return { motorista: 'm2', nome: 'Márcio Costa', dia: d, lancamentos: [], historico: [], podeAjustar: true };
}

describe('Infrações da jornada no Ponto (demanda 047c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'administrativo') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => AGORA } },
        provideRouter([
          { path: 'ponto', component: ListaDoPonto },
          { path: 'ponto/:motorista', component: EspelhoDoPonto },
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
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  function texto(el: Element | null): string {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function nomes(): string[] {
    return Array.from(tela.querySelectorAll('tbody .nome-do-motorista')).map(texto);
  }

  function botao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo);
  }

  function linha(nome: string): Element {
    return Array.from(tela.querySelectorAll('tbody tr')).find((t) => texto(t).includes(nome))!;
  }

  async function abrirDia(d: DiaDoEspelho) {
    const alvo = Array.from(document.querySelectorAll<HTMLElement>('.dia.clicavel')).find((e) =>
      texto(e).includes(`${d.data.slice(8, 10)}/${d.data.slice(5, 7)}`),
    )!;
    alvo.click();
    await atualizar();
    http.expectOne(`/api/ponto/motoristas/m2/dias/${d.data}`).flush(detalhe(d));
    await atualizar();
  }

  function avisos(): string[] {
    return Array.from(document.querySelectorAll('.gaveta .aviso-box')).map(texto);
  }

  afterEach(() => http?.verify());

  it('contas: "1 infração", "3 infrações" e o dia do endereço só no mês', () => {
    expect(infracoes(1)).toBe('1 infração');
    expect(infracoes(3)).toBe('3 infrações');
    expect(diaValido('2026-09-30', '2026-09')).toBe('2026-09-30');
    expect(diaValido('2026-10-01', '2026-09')).toBeNull();
    expect(diaValido('ontem', '2026-09')).toBeNull();
    expect(diaValido(null, '2026-09')).toBeNull();
  });

  it('CA-5: o cartão "Infrações" com a contagem do mês, o selo na linha e "Só com infração"', async () => {
    await abrir('/ponto?mes=2026-09');
    http.expectOne('/api/ponto?mes=2026-09').flush(SETEMBRO);
    await atualizar();

    const cartao = Array.from(tela.querySelectorAll<HTMLButtonElement>('.cartao-do-resumo')).find(
      (c) => texto(c.querySelector('.nome')) === 'Infrações',
    )!;
    expect(texto(cartao.querySelector('.numero'))).toBe('3');
    expect(texto(cartao.querySelector('.regra'))).toBe('Descanso, direção contínua, intervalo e extra acima do limite.');
    expect(cartao.querySelector('.bolinha.grave')).not.toBeNull();

    expect(texto(linha('Paulo Barbosa').querySelector('.selo.grave'))).toBe('1 infração');
    expect(texto(linha('Márcio Costa').querySelector('.selo.grave'))).toBe('2 infrações');
    expect(texto(linha('Márcio Costa').querySelector('.selos'))).toContain('1 viagem fora do ponto');
    expect(linha('Cícero Valadares').querySelector('.selo.grave')).toBeNull();
    expect(texto(linha('Cícero Valadares').querySelector('.selos'))).toBe('Em dia');
    expect(texto(linha('Caio Barros').querySelector('.selos'))).toBe('1 incompleto');

    cartao.click();
    await atualizar();
    expect(cartao.getAttribute('aria-pressed')).toBe('true');
    expect(nomes()).toEqual(['Paulo Barbosa', 'Márcio Costa']);
    expect(texto(tela.querySelector('.contador'))).toBe('2 de 4 motoristas');

    cartao.click();
    await atualizar();
    expect(nomes()).toHaveLength(4);

    botao('Só com infração')!.click();
    await atualizar();
    expect(botao('Só com infração')!.getAttribute('aria-pressed')).toBe('true');
    expect(nomes()).toEqual(['Paulo Barbosa', 'Márcio Costa']);
    botao('Só com pendência')!.click();
    await atualizar();
    expect(nomes()).toEqual(['Márcio Costa', 'Caio Barros']);
  });

  it('CA-1 a CA-4: no espelho, os selos vermelhos de cada dia e o contador "Infrações"', async () => {
    await abrir('/ponto/m2?mes=2026-09', 'diretor');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    const totais = Array.from(tela.querySelectorAll('.totais > div'));
    const infracoesNoTotal = totais.find((d) => texto(d.querySelector('span')) === 'Infrações')!;
    expect(texto(infracoesNoTotal.querySelector('strong'))).toBe('4');
    expect(infracoesNoTotal.querySelector('strong.com-infracao')).not.toBeNull();

    const selos = (d: string) =>
      Array.from(
        Array.from(tela.querySelectorAll('.dia:not(.cab)'))
          .find((e) => texto(e.querySelector('.data strong')) === d)!
          .querySelectorAll('.selo.grave'),
      ).map(texto);
    expect(selos('30/09')).toEqual(['Descanso curto']);
    expect(selos('11/09')).toEqual(['Direção contínua']);
    expect(selos('07/09')).toEqual(['Intervalo curto', 'Extra acima de 2 h']);
    expect(selos('05/09')).toEqual([]);
  });

  it('CA-1 e RN-7: na gaveta, um aviso vermelho por infração com a frase e os números', async () => {
    await abrir('/ponto/m2?mes=2026-09');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    await abrirDia(DIA_DOS_DOIS);
    const graves = Array.from(document.querySelectorAll('.gaveta .aviso-box.grave')).map(texto);
    expect(graves).toEqual([INTERVALO.frase, EXTRA.frase]);
    expect(avisos().some((a) => a.startsWith('Dia em dia'))).toBe(false);
  });

  it('RN-7: a viagem fora do ponto ganha as horas da viagem e da batida, ao lado da direção contínua', async () => {
    await abrir('/ponto/m2?mes=2026-09');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    await abrirDia(DIA_DO_DESIGN);
    expect(avisos()).toEqual([
      DIRECAO.frase,
      'Viagem fora do ponto. A viagem das 06:05 às 08:55 termina depois da saída batida às 08:10.',
    ]);
  });

  it('RN-5: o dia incompleto pede para completar o dia antes de checar as infrações', async () => {
    await abrir('/ponto/m2?mes=2026-09');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    await abrirDia(DIA_INCOMPLETO);
    expect(avisos()[0]).toContain('Dia incompleto.');
    expect(avisos()[0]).toContain('Complete o dia para checar as infrações.');
    expect(document.querySelectorAll('.gaveta .aviso-box.grave')).toHaveLength(0);
  });

  it('CA-6: "?dia=" (o link dos Alertas) abre o espelho com a gaveta do dia', async () => {
    await abrir('/ponto/m2?mes=2026-09&dia=2026-09-30', 'diretor');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    http.expectOne('/api/ponto/motoristas/m2/dias/2026-09-30').flush(detalhe(DIA_DO_DESCANSO));
    await atualizar();
    expect(texto(document.querySelector('.gaveta h2'))).toBe('Quarta, 30/09/2026');
    expect(Array.from(document.querySelectorAll('.gaveta .aviso-box.grave')).map(texto)).toEqual([DESCANSO.frase]);
  });

  it('CA-6: um dia fora do mês no endereço não abre a gaveta', async () => {
    await abrir('/ponto/m2?mes=2026-09&dia=2026-10-01', 'diretor');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    expect(document.querySelector('.gaveta')).toBeNull();
    http.expectNone('/api/ponto/motoristas/m2/dias/2026-10-01');
  });
});
