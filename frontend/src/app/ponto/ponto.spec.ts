import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { menuDoAcesso } from '../casca/menu';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EspelhoDoPonto } from './espelho-do-ponto';
import { ListaDoPonto } from './lista-do-ponto';
import { PainelDeLancamento } from './painel-de-lancamento';
import {
  DiaDoEspelho,
  Espelho,
  MesDoPonto,
  RegrasNaTela,
  ResultadoDaImportacao,
  faixasNoturnas,
  horas,
  outroMes,
  regua,
  tituloDoMes,
} from './ponto-api';
import { acessoDeTeste, acessoDoMenu } from '../nucleo/permissoes-de-teste';

/** 23/10/2026 em São Paulo. */
const AGORA = new Date('2026-10-23T12:00:00Z');

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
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

const SETEMBRO: MesDoPonto = {
  mes: '2026-09',
  temBatidas: true,
  ultimaImportacao: {
    quando: '2026-10-03T11:12:00Z',
    autor: 'Patrícia Moura',
    arquivo: 'AFD.txt',
    lidas: 2777,
    novas: 2733,
    repetidas: 0,
    naoReconhecidos: [{ cpf: '***.***.*89-00', batidas: 44 }],
  },
  regras: REGRAS,
  motoristas: [
    {
      id: 'm1',
      nome: 'Caio Barros',
      cpf: '***.***.*41-07',
      dias: 21,
      trabalhado: 8000,
      extraUtil: 90,
      extraDomingo: 0,
      noturno: 0,
      incompletos: 1,
      foraDoPonto: 0,
      infracoes: 0,
    },
    {
      id: 'm2',
      nome: 'Cícero Valadares',
      cpf: '***.***.*12-33',
      dias: 22,
      trabalhado: 8400,
      extraUtil: 0,
      extraDomingo: 30,
      noturno: 480,
      incompletos: 0,
      foraDoPonto: 0,
      infracoes: 0,
    },
    {
      id: 'm3',
      nome: 'Ademir Pereira',
      cpf: '***.***.*77-90',
      dias: 20,
      trabalhado: 7000,
      extraUtil: 0,
      extraDomingo: 0,
      noturno: 0,
      incompletos: 0,
      foraDoPonto: 2,
      infracoes: 3,
    },
  ],
};

const VAZIO: MesDoPonto = { ...SETEMBRO, temBatidas: false, ultimaImportacao: null, motoristas: [] };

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

const DUPLA = dia({
  data: '2026-09-01',
  batidas: [
    { hora: '04:50', minuto: 290, ajuste: false },
    { hora: '07:55', minuto: 475, ajuste: false },
    { hora: '17:05', minuto: 1025, ajuste: false },
    { hora: '20:40', minuto: 1240, ajuste: false },
  ],
  pares: [
    { entrada: 290, saida: 475 },
    { entrada: 1025, saida: 1240 },
  ],
  trabalhado: 400,
  viagens: [
    { id: 'v1', numero: '007', linha: '302 A', saida: '05:10', chegada: '06:31', inicio: 310, fim: 391, fora: false },
    { id: 'v2', numero: '033', linha: '302 A', saida: '18:05', chegada: '19:40', inicio: 1085, fim: 1180, fora: false },
  ],
});
const INCOMPLETO = dia({
  data: '2026-09-05',
  batidas: [
    { hora: '04:50', minuto: 290, ajuste: false },
    { hora: '17:05', minuto: 1025, ajuste: false },
    { hora: '20:40', minuto: 1240, ajuste: false },
  ],
  incompleto: true,
});
const NOTURNA = dia({
  data: '2026-09-06',
  batidas: [
    { hora: '21:00', minuto: 1260, ajuste: false },
    { hora: '05:30', minuto: 1770, ajuste: false },
  ],
  pares: [{ entrada: 1260, saida: 1770 }],
  trabalhado: 510,
  extraDomingo: 30,
  noturno: 480,
});
const FORA = dia({
  data: '2026-09-02',
  batidas: [
    { hora: '04:20', minuto: 260, ajuste: false },
    { hora: '08:10', minuto: 490, ajuste: false },
  ],
  pares: [{ entrada: 260, saida: 490 }],
  trabalhado: 230,
  foraDoPonto: true,
  viagens: [{ id: 'v3', numero: '011', linha: null, saida: '06:05', chegada: '08:55', inicio: 365, fim: 535, fora: true }],
});

const ESPELHO: Espelho = {
  mes: '2026-09',
  regras: REGRAS,
  totais: SETEMBRO.motoristas[1],
  dias: [DUPLA, FORA, INCOMPLETO, NOTURNA],
};

describe('Contas do Ponto (demanda 047a)', () => {
  it('horas, meses e a faixa noturna', () => {
    expect(horas(400)).toBe('6:40');
    expect(horas(0)).toBe('0:00');
    expect(tituloDoMes('2026-09')).toBe('Setembro de 2026');
    expect(outroMes('2026-01', -1)).toBe('2025-12');
    expect(outroMes('2026-12', 1)).toBe('2027-01');
    const [madrugada, noite] = faixasNoturnas(REGRAS);
    expect(madrugada[0]).toBe(0);
    expect(madrugada[1]).toBeCloseTo((300 / 1440) * 100, 5);
    expect(noite[0]).toBeCloseTo((1320 / 1440) * 100, 5);
    expect(noite[1]).toBe(100);
  });

  it('CA-4: a régua da dupla pegada tem dois trechos trabalhados, o intervalo do meio e as viagens', () => {
    const pedacos = regua(DUPLA);
    expect(pedacos.map((p) => p.tipo)).toEqual(['trabalho', 'intervalo', 'trabalho', 'viagem', 'viagem']);
    expect(pedacos[1].titulo).toBe('Intervalo 9:10');
  });

  it('CA-6: o trecho depois da meia-noite volta para o começo da régua', () => {
    const tipos = regua(NOTURNA).map((p) => p.tipo);
    expect(tipos).toEqual(['trabalho', 'trabalho-depois']);
  });

  it('RN-7: a viagem fora do ponto é marcada na régua', () => {
    expect(regua(FORA).find((p) => p.tipo === 'viagem-fora')?.titulo).toContain('fora do ponto');
  });

  it('CA-8: o item "Ponto" fica logo abaixo de Operadores (051a), e o tráfego não o vê', () => {
    const rotulos = (perfil: string) => menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo);
    for (const perfil of ['administrador', 'administrativo', 'diretor']) {
      const r = rotulos(perfil);
      expect(r[r.indexOf('Operadores') + 1]).toBe('Ponto');
    }
    expect(rotulos('trafego')).not.toContain('Ponto');
    expect(rotulos('manutencao')).not.toContain('Ponto');
  });
});

describe('Ponto dos motoristas (demanda 047a)', () => {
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
          { path: 'motoristas', children: [] },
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

  function botao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo);
  }

  function nomes(): string[] {
    return Array.from(tela.querySelectorAll('tbody .nome-do-motorista')).map(texto);
  }

  async function abrirSetembro(perfil = 'administrativo', dados: MesDoPonto = SETEMBRO) {
    await abrir('/ponto?mes=2026-09', perfil);
    http.expectOne('/api/ponto?mes=2026-09').flush(dados);
    await atualizar();
  }

  async function escolherArquivo(arquivo: File) {
    const entrada = document.querySelector<HTMLInputElement>('.modal input[type=file]')!;
    Object.defineProperty(entrada, 'files', { value: [arquivo] });
    entrada.dispatchEvent(new Event('change'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-3: cada motorista com trabalhado, extras, noturno e pendências; busca por nome e "Só com pendência"', async () => {
    await abrirSetembro();
    expect(nomes()).toEqual(['Caio Barros', 'Cícero Valadares', 'Ademir Pereira']);
    const cabecalho = Array.from(tela.querySelectorAll('thead th')).map(texto);
    expect(cabecalho).toEqual([
      'Motorista',
      'Dias',
      'Trabalhado',
      'Extra 50%',
      'Extra 100%',
      'Noturno',
      'Pendências e infrações',
      'Abrir',
    ]);
    const cicero = Array.from(tela.querySelectorAll('tbody tr'))[1];
    expect(Array.from(cicero.querySelectorAll('td')).map(texto).slice(1, 7)).toEqual([
      '22',
      '140:00',
      '—',
      '0:30',
      '8:00',
      'Em dia',
    ]);
    expect(texto(tela.querySelector('tbody tr'))).toContain('1 incompleto');
    expect(texto(tela.querySelector('tbody tr'))).toContain('CPF ***.***.*41-07');
    expect(texto(Array.from(tela.querySelectorAll('tbody tr'))[2])).toContain('2 viagens fora do ponto');

    const cartoes = Array.from(tela.querySelectorAll('.cartao-do-resumo'));
    expect(cartoes.map((c) => texto(c.querySelector('.nome')))).toEqual([
      'Pendências',
      'Infrações',
      'Horas extras',
      'Horas noturnas',
    ]);
    expect(cartoes.map((c) => texto(c.querySelector('.numero')))).toEqual(['3', '3', '2:00', '8:00']);
    expect(texto(cartoes[0].querySelector('.regra'))).toBe('1 dia incompleto · 2 dias com viagem fora do ponto');
    expect(texto(cartoes[2].querySelector('.regra'))).toBe('1:30 a 50% · 0:30 a 100% (domingo)');
    expect(texto(tela.querySelector('.importacao'))).toBe(
      'Última importação: 03/10 às 08:12 por Patrícia Moura · 2.777 batidas · 1 CPF não reconhecido',
    );

    const busca = tela.querySelector<HTMLInputElement>('input.busca')!;
    busca.value = 'cicero';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(nomes()).toEqual(['Cícero Valadares']);
    expect(texto(tela.querySelector('.contador'))).toBe('1 de 3 motoristas');

    busca.value = '';
    busca.dispatchEvent(new Event('input'));
    botao('Só com pendência')!.click();
    await atualizar();
    expect(nomes()).toEqual(['Caio Barros', 'Ademir Pereira']);
  });

  it('CA-1: o administrativo importa o AFD, vê o resumo e a lista é recarregada', async () => {
    await abrirSetembro('administrativo', VAZIO);
    expect(texto(tela.querySelector('.estado.vazio'))).toContain(
      'Nenhuma batida em setembro. Importe o arquivo do relógio ou lance o ponto à mão.',
    );
    botao('Importar arquivo do relógio')!.click();
    await atualizar();
    expect(document.querySelector('.modal h2')?.textContent).toContain('Importar arquivo do relógio');

    await escolherArquivo(new File(['afd'], 'AFD-setembro.txt', { type: 'text/plain' }));
    const previa: ResultadoDaImportacao = {
      arquivo: 'AFD-setembro.txt',
      lidas: 2777,
      novas: 2733,
      repetidas: 0,
      naoReconhecidas: 44,
      naoReconhecidos: [{ cpf: '***.***.*89-00', batidas: 44 }],
    };
    const pedido = http.expectOne('/api/ponto/importacoes/previa');
    expect(pedido.request.method).toBe('POST');
    expect((pedido.request.body as FormData).get('arquivo')).toBeInstanceOf(File);
    pedido.flush(previa);
    await atualizar();
    const contas = Array.from(document.querySelectorAll('.contas > div'));
    expect(contas.map((c) => texto(c.querySelector('strong')))).toEqual(['2.733', '0', '1', '0']);
    expect(texto(contas[0].querySelector('span'))).toBe('batidas novas');
    expect(texto(contas[2].querySelector('span'))).toBe('CPF não reconhecido · ***.***.*89-00');

    botao('Importar 2.733 batidas')!.click();
    http.expectOne('/api/ponto/importacoes').flush(previa);
    await atualizar();
    expect(texto(document.querySelector('.modal [role=status]'))).toBe(
      'Importado. 2.733 batidas novas · 0 repetidas · 1 CPF não reconhecido (44 batidas).',
    );
    http.expectOne('/api/ponto?mes=2026-09').flush(SETEMBRO);
    await atualizar();
    expect(nomes()).toHaveLength(3);
  });

  it('CA-2: reimportar o mesmo arquivo mostra tudo como repetido', async () => {
    await abrirSetembro();
    botao('Importar arquivo do relógio')!.click();
    await atualizar();
    await escolherArquivo(new File(['afd'], 'AFD-setembro.txt'));
    const repetido: ResultadoDaImportacao = {
      arquivo: 'AFD-setembro.txt',
      lidas: 2777,
      novas: 0,
      repetidas: 2733,
      naoReconhecidas: 44,
      naoReconhecidos: [{ cpf: '***.***.*89-00', batidas: 44 }],
    };
    http.expectOne('/api/ponto/importacoes/previa').flush(repetido);
    await atualizar();
    botao('Importar')!.click();
    http.expectOne('/api/ponto/importacoes').flush(repetido);
    await atualizar();
    expect(texto(document.querySelector('.modal [role=status]'))).toContain('0 batidas novas · 2.733 repetidas');
    http.expectOne('/api/ponto?mes=2026-09').flush(SETEMBRO);
  });

  it('CA-9: arquivo que não é AFD mostra a mensagem e deixa escolher outro', async () => {
    await abrirSetembro();
    botao('Importar arquivo do relógio')!.click();
    await atualizar();
    await escolherArquivo(new File(['nome;cpf'], 'planilha.csv'));
    http
      .expectOne('/api/ponto/importacoes/previa')
      .flush({ title: 'Este arquivo não parece um AFD.' }, { status: 422, statusText: 'Unprocessable' });
    await atualizar();
    expect(texto(document.querySelector('.modal [role=alert]'))).toBe('Este arquivo não parece um AFD.');
    expect(document.querySelector('.modal input[type=file]')).not.toBeNull();
  });

  it('CA-9: carregando, erro com "Tentar de novo" e o mês anterior pelo endereço', async () => {
    await abrir('/ponto?mes=2026-09');
    await atualizar();
    expect(tela.querySelector('[aria-busy=true]')).not.toBeNull();
    http.expectOne('/api/ponto?mes=2026-09').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role=alert]'))).toContain('Não foi possível carregar o ponto do mês.');
    botao('Tentar de novo')!.click();
    http.expectOne('/api/ponto?mes=2026-09').flush(SETEMBRO);
    await atualizar();
    expect(nomes()).toHaveLength(3);

    tela.querySelector<HTMLButtonElement>('[aria-label="Mês anterior"]')!.click();
    await atualizar();
    http.expectOne('/api/ponto?mes=2026-08').flush({ ...VAZIO, mes: '2026-08' });
    await atualizar();
    expect(texto(tela.querySelector('.mes strong'))).toBe('Agosto de 2026');
    expect(texto(tela.querySelector('.estado.vazio'))).toContain('Nenhuma batida em agosto.');
  });

  it('sem mês no endereço, abre o mês de hoje', async () => {
    await abrir('/ponto');
    http.expectOne('/api/ponto?mes=2026-10').flush({ ...VAZIO, mes: '2026-10' });
    await atualizar();
    expect(texto(tela.querySelector('.mes strong'))).toBe('Outubro de 2026');
  });

  it('CA-1: os CPFs não reconhecidos abrem com o CPF mascarado', async () => {
    await abrirSetembro();
    botao('1 CPF não reconhecido')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal'))).toContain(
      'O arquivo trouxe 44 batidas do CPF ***.***.*89-00, que não está no cadastro de motoristas.',
    );
  });

  it('051b RN-5: o CPF de um operador com outro cargo tem o aviso próprio', async () => {
    await abrirSetembro('administrativo', {
      ...SETEMBRO,
      ultimaImportacao: {
        ...SETEMBRO.ultimaImportacao!,
        naoReconhecidos: [
          { cpf: '***.***.*89-00', batidas: 44, outroCargo: false },
          { cpf: '***.***.*47-25', batidas: 2, outroCargo: true },
        ],
      },
    });
    botao('2 CPFs não reconhecidos')!.click();
    await atualizar();
    const modal = texto(document.querySelector('.modal'));
    expect(modal).toContain(
      'O arquivo trouxe 44 batidas do CPF ***.***.*89-00, que não está no cadastro de motoristas.',
    );
    expect(modal).toContain(
      'O arquivo trouxe 2 batidas do CPF ***.***.*47-25, que não é de um motorista do cadastro. Elas não foram gravadas.',
    );
  });

  it('CA-8: o diretor vê sem o botão "Importar"; o tráfego vê "sem permissão" e nada é pedido', async () => {
    await abrirSetembro('diretor');
    expect(nomes()).toHaveLength(3);
    expect(botao('Importar arquivo do relógio')).toBeUndefined();
    TestBed.resetTestingModule();

    await abrir('/ponto?mes=2026-09', 'trafego');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/ponto?mes=2026-09');
  });

  it('CA-4, CA-5 e CA-6: o espelho com a dupla pegada, o dia incompleto e a jornada noturna', async () => {
    await abrir('/ponto/m2?mes=2026-09', 'diretor');
    http.expectOne('/api/ponto/motoristas/m2?mes=2026-09').flush(ESPELHO);
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Cícero Valadares');
    expect(texto(tela.querySelector('.subtitulo'))).toBe('Espelho de setembro de 2026');
    const totais = Array.from(tela.querySelectorAll('.totais > div')).map(
      (d) => `${texto(d.querySelector('span'))}: ${texto(d.querySelector('strong'))}`,
    );
    expect(totais).toEqual([
      'Dias trabalhados: 22',
      'Trabalhado: 140:00',
      'Extra 50%: 0:00',
      'Extra 100%: 0:30',
      'Noturno (reduzido): 8:00',
      'Pendências: 0',
      'Infrações: 0',
    ]);

    const dias = Array.from(tela.querySelectorAll('.dia:not(.cab)'));
    const [dupla, fora, incompleto, noturna] = dias;
    expect(dupla.querySelectorAll('.regua .b.trabalho')).toHaveLength(2);
    expect(dupla.querySelectorAll('.regua .b.intervalo')).toHaveLength(1);
    expect(dupla.querySelectorAll('.regua .b.viagem')).toHaveLength(2);
    expect(texto(dupla.querySelector('.forte'))).toBe('6:40');
    expect(dupla.querySelector('.regua')?.getAttribute('aria-label')).toBe(
      'Viagens: viagem 007 das 05:10 às 06:31; viagem 033 das 18:05 às 19:40.',
    );

    expect(texto(fora.querySelector('.selos'))).toBe('Viagem fora do ponto');
    expect(fora.querySelectorAll('.regua .b.viagem-fora')).toHaveLength(1);

    expect(texto(incompleto.querySelector('.selos'))).toBe('Incompleto');
    expect(texto(incompleto.querySelector('.forte'))).toBe('—');
    const chips = (d: Element) => Array.from(d.querySelectorAll('.batidas .bt')).map(texto);
    expect(chips(incompleto)).toEqual(['04:50', '17:05', '20:40', 'falta 1']);

    expect(chips(noturna)).toEqual(['21:00', '05:30']);
    expect(texto(noturna.querySelector('.data small'))).toBe('dom · 100%');
    expect(texto(noturna.querySelector('.forte'))).toBe('8:30');
  });

  // --- Demanda 052 ---

  it('052 CA-2: no mês sem batida, a frase nova e os dois botões; "Lançar ponto" também no cabeçalho', async () => {
    await abrir('/ponto?mes=2026-10');
    http.expectOne('/api/ponto?mes=2026-10').flush({ ...VAZIO, mes: '2026-10' });
    await atualizar();
    const vazio = tela.querySelector('.estado.vazio')!;
    expect(texto(vazio)).toContain(
      'Nenhuma batida em outubro. Importe o arquivo do relógio ou lance o ponto à mão.',
    );
    expect(Array.from(vazio.querySelectorAll('button')).map(texto)).toEqual([
      'Lançar ponto',
      'Importar arquivo do relógio',
    ]);
    expect(Array.from(tela.querySelectorAll('.cabecalho button')).map(texto)).toContain('Lançar ponto');
    // O painel abre com o dia de hoje, porque o mês mostrado é o atual (RN-2).
    vazio.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    expect(document.querySelector<HTMLInputElement>('#lc-dia')!.value).toBe('23/10/2026');
  });

  it('052 CA-6: no mês fechado, "Lançar ponto" fica desabilitado com a dica', async () => {
    await abrirSetembro('administrativo', {
      ...SETEMBRO,
      situacao: { fechado: true, fechadoEm: '2026-10-05T12:00:00Z', fechadoPor: 'Patrícia Moura' },
    });
    const lancar = Array.from(tela.querySelectorAll<HTMLButtonElement>('.cabecalho button')).find(
      (b) => texto(b) === 'Lançar ponto',
    )!;
    expect(lancar.disabled).toBe(true);
    expect(lancar.title).toBe('O mês está fechado. Para lançar, o administrador precisa reabrir.');
  });

  it('052 CA-7: o diretor não vê "Lançar ponto"', async () => {
    await abrirSetembro('diretor');
    expect(botao('Lançar ponto')).toBeUndefined();
  });

  it('052 RN-5: depois de lançar, o painel fecha, a lista recarrega e o aviso tem "Ver espelho"', async () => {
    await abrirSetembro();
    botao('Lançar ponto')!.click();
    await atualizar();
    expect(document.querySelector('[aria-labelledby="titulo-do-lancamento"]')).not.toBeNull();
    const painel = harness.routeDebugElement!.query(By.directive(PainelDeLancamento));
    painel.componentInstance.lancou.emit({
      motoristaId: 'm1',
      nome: 'Caio Barros',
      dia: '2026-09-05',
      batidas: 4,
    });
    await atualizar();
    expect(document.querySelector('[aria-labelledby="titulo-do-lancamento"]')).toBeNull();
    http.expectOne('/api/ponto?mes=2026-09').flush(SETEMBRO);
    const aviso = TestBed.inject(AvisosService).atual();
    expect(aviso?.texto).toBe('Ponto lançado: 4 batidas de Caio Barros em 05/09.');
    expect(aviso?.acao).toEqual({ rotulo: 'Ver espelho', rota: ['/ponto', 'm1'], parametros: { mes: '2026-09' } });
  });

  it('052 CA-9: o modal de importação tem "Baixar arquivo de exemplo", com o nome do arquivo', async () => {
    await abrirSetembro();
    botao('Importar arquivo do relógio')!.click();
    await atualizar();
    const link = document.querySelector<HTMLAnchorElement>('.modal a.link-exemplo')!;
    expect(texto(link)).toBe('Baixar arquivo de exemplo');
    expect(link.getAttribute('href')).toBe('/exemplo-arquivo-do-relogio.txt');
    expect(link.getAttribute('download')).toBe('exemplo-arquivo-do-relogio.txt');
    expect(texto(document.querySelector('.modal'))).toContain(
      'O exemplo mostra o formato. Os CPFs são fictícios e não serão reconhecidos.',
    );
  });

  it('o espelho de outra empresa (404) mostra "Motorista não encontrado."', async () => {
    await abrir('/ponto/de-outra?mes=2026-09', 'diretor');
    http.expectOne('/api/ponto/motoristas/de-outra?mes=2026-09').flush(null, { status: 404, statusText: 'Não' });
    await atualizar();
    expect(texto(tela.querySelector('[role=alert]'))).toContain('Motorista não encontrado.');
  });
});
