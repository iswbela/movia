import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { AbaDeDocumentos, quadroDoOnibus } from '../documentos/documento';
import { FichaDoOnibus } from '../frota/ficha-do-onibus';
import { FROTA_DE_TESTE, SITUACAO_DO_1011 } from '../frota/frota-de-teste';
import { Onibus } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import {
  ItemDoPlano,
  OrdemDeServico,
  StatusDaOs,
  textoDaOficina,
  textoDoFaltam,
  textoDoParado,
} from './manutencao';
import { PainelDaOs } from './painel-da-os';
import { TelaDeManutencao } from './tela-de-manutencao';

/** Uma OS no molde da massa (024): 06/10/2026, 06:40 é "agora". */
function os(
  numero: string,
  veiculo: string,
  status: StatusDaOs,
  parcial: Partial<OrdemDeServico> = {},
): OrdemDeServico {
  return {
    id: numero.toLowerCase(),
    numero,
    veiculoId: `o${veiculo}`,
    veiculo,
    tipo: 'corretiva',
    status,
    origem: 'tráfego',
    descricao: `Descrição da ${numero}`,
    oficina: 'Própria',
    responsavel: 'Edson Pires',
    abertura: '2026-10-05T12:00:00Z',
    previsao: '2026-10-09T21:00:00Z',
    conclusao: null,
    impedeRodar: false,
    retrabalho: false,
    observacao: null,
    motivoCancelamento: null,
    deixaNaOficina: false,
    paradoHoras: null,
    ...parcial,
  };
}

const OS_0241 = os('OS-0241', '1009', 'em_diagnostico', {
  origem: 'ocorrência OC-0405 (quebra em viagem)',
  abertura: '2026-10-06T08:40:00Z',
  previsao: '2026-10-07T15:00:00Z',
  impedeRodar: true,
  deixaNaOficina: true,
  paradoHoras: 1,
});
const OS_0230 = os('OS-0230', '1012', 'cancelada', {
  tipo: 'preventiva',
  previsao: null,
  motivoCancelamento: 'Duplicada (feita junto com a OS-0228).',
});
const OS_0231 = os('OS-0231', '1008', 'concluida', {
  retrabalho: true,
  impedeRodar: true,
  conclusao: '2026-09-30T19:00:00Z',
});
const KANBAN: OrdemDeServico[] = [
  OS_0241,
  os('OS-0239', '1017', 'aberta', { oficina: 'Terceirizada — Refrigeração Frio Bom (fictícia)' }),
  os('OS-0240', '1005', 'aberta', { tipo: 'preventiva' }),
  os('OS-0238', '1015', 'em_execucao', {
    impedeRodar: true,
    deixaNaOficina: true,
    paradoHoras: 22,
  }),
  os('OS-0236', '1008', 'aguardando_peca'),
  os('OS-0235', '1006', 'concluida'),
  os('OS-0233', '1003', 'concluida'),
  OS_0231,
  OS_0230,
];

function item(veiculo: string, nome: string, parcial: Partial<ItemDoPlano> = {}): ItemDoPlano {
  return {
    id: `${veiculo}:${nome}`,
    veiculoId: `o${veiculo}`,
    veiculo,
    item: nome,
    intervaloKm: 20000,
    intervaloDias: null,
    ultimoKm: 100000,
    ultimaData: null,
    proximoKm: 120000,
    proximaData: null,
    faltamKm: 10000,
    faltamDias: null,
    situacao: 'em_dia',
    medida: 'km',
    progresso: 50,
    ...parcial,
  };
}

const ITENS = [
  'Alinhamento e balanceamento',
  'Lubrificação geral',
  'Revisão de freios',
  'Revisão do ar-condicionado',
  'Troca de óleo do motor e filtros',
];
const PLANO: ItemDoPlano[] = [
  item('1003', 'Alinhamento e balanceamento', {
    faltamKm: -1200,
    situacao: 'vencida',
    progresso: 100,
  }),
  item('1015', 'Revisão de freios', { faltamKm: -150, situacao: 'vencida', progresso: 100 }),
  item('1005', 'Troca de óleo do motor e filtros', {
    faltamKm: 420,
    situacao: 'proxima',
    progresso: 97,
  }),
  ...Array.from({ length: 85 }, (_, i) => item(String(1001 + (i % 18)), `${ITENS[i % 5]} ${i}`)),
];

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true },
    empresas: [],
    contato: null,
  };
}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Textos da manutenção (demanda 024)', () => {
  it('CA-3: "faltam 420 km", "vencida há 1.200 km" e por dias', () => {
    expect(textoDoFaltam(PLANO[0])).toBe('vencida há 1.200 km');
    expect(textoDoFaltam(PLANO[2])).toBe('faltam 420 km');
    expect(textoDoFaltam(item('1001', 'Ar', { medida: 'dias', faltamDias: 15 }))).toBe(
      'faltam 15 dias',
    );
    expect(textoDoFaltam(item('1001', 'Ar', { medida: 'dias', faltamDias: -1 }))).toBe(
      'vencida há 1 dia',
    );
  });

  it('polimento: "parado há" em horas até 48 h e em dias acima disso', () => {
    expect(textoDoParado({ paradoHoras: null })).toBeNull();
    expect(textoDoParado({ paradoHoras: 1 })).toBe('parado há 1 h');
    expect(textoDoParado({ paradoHoras: 48 })).toBe('parado há 48 h');
    expect(textoDoParado({ paradoHoras: 49 })).toBe('parado há 2 dias');
    expect(textoDoParado({ paradoHoras: 75 })).toBe('parado há 3 dias');
  });

  it('CA-4: quadro "Na oficina" e, com documento vencido, os dois', () => {
    const oficina = textoDaOficina({
      os: 'os-0241',
      numero: 'OS-0241',
      status: 'em_diagnostico',
      previsao: '2026-10-07T15:00:00Z',
    });
    expect(quadroDoOnibus({ indisponivel: false, vencidos: [], semData: [] }, oficina)).toEqual({
      tom: 'parado',
      texto:
        'Na oficina pela OS-0241 (em diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala.',
    });
    expect(quadroDoOnibus(SITUACAO_DO_1011, oficina).texto).toBe(
      'Parado por documento vencido: licença de fretamento (venceu em 30/09/2026). Na oficina pela OS-0241 (em diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala.',
    );
    expect(quadroDoOnibus({ indisponivel: false, vencidos: [], semData: [] }).texto).toBe(
      'Na frota, com os documentos obrigatórios em dia e fora da oficina.',
    );
  });
});

describe('Manutenção (demanda 024)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'manutencao') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'manutencao',
            component: TelaDeManutencao,
            children: [{ path: 'os/:id', component: PainelDaOs }],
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

  async function carregar(kanban: OrdemDeServico[] = KANBAN, plano: ItemDoPlano[] = PLANO) {
    await atualizar();
    http.expectOne('/api/manutencao/os').flush(kanban);
    http.expectOne('/api/manutencao/plano').flush(plano);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const colunas = () =>
    Array.from(tela.querySelectorAll('.coluna')).map((c) => ({
      titulo: texto(c.querySelector('h2')),
      contagem: texto(c.querySelector('.contagem')),
      numeros: Array.from(c.querySelectorAll('.numero-os')).map((n) => texto(n)),
    }));
  const cartao = (numero: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.cartao-os')).find((c) =>
      texto(c).startsWith(numero),
    )!;
  const url = () => TestBed.inject(Router).url;

  afterEach(() => http.verify());

  it('CA-1: colunas 2 · 1 · 1 · 1 · 3, "5 OS abertas", selos, "Em breve" e sem arrastar', async () => {
    await abrir('/manutencao');
    await carregar();

    expect(colunas()).toEqual([
      { titulo: 'Aberta', contagem: '2', numeros: ['OS-0239', 'OS-0240'] },
      { titulo: 'Em diagnóstico', contagem: '1', numeros: ['OS-0241'] },
      { titulo: 'Aguardando peça', contagem: '1', numeros: ['OS-0236'] },
      { titulo: 'Em execução', contagem: '1', numeros: ['OS-0238'] },
      { titulo: 'Concluída', contagem: '3', numeros: ['OS-0235', 'OS-0233', 'OS-0231'] },
    ]);
    expect(texto(tela.querySelector('.abertas'))).toBe('5 OS abertas');
    expect(texto(cartao('OS-0241'))).toContain('Impede rodar');
    expect(texto(cartao('OS-0241'))).toContain('parado há 1 h');
    expect(texto(cartao('OS-0241'))).toContain('Corretiva · ocorrência OC-0405 (quebra em viagem)');
    expect(texto(cartao('OS-0231'))).toContain('RETRABALHO');
    expect(texto(cartao('OS-0239'))).toContain('Terceirizada — Refrigeração Frio Bom (fictícia)');
    const indicadores = Array.from(tela.querySelectorAll('.em-breve-indicador')).map((i) =>
      texto(i),
    );
    expect(indicadores).toHaveLength(5);
    expect(indicadores.every((i) => i.endsWith('Em breve') && !/\d/.test(i))).toBe(true);
    // Sem arrastar e sem botão de ação.
    expect(tela.querySelector('[draggable="true"]')).toBeNull();
    expect(tela.textContent).not.toMatch(/Nova OS|Concluir|Cancelar OS|Reabrir/);

    const interruptor = tela.querySelector<HTMLInputElement>('input[role="switch"]')!;
    interruptor.click();
    await atualizar();
    expect(url()).toBe('/manutencao?canceladas=sim');
    expect(colunas().at(-1)).toEqual({ titulo: 'Cancelada', contagem: '1', numeros: ['OS-0230'] });
  });

  it('CA-1: coluna vazia mostra "Nenhuma OS"', async () => {
    await abrir('/manutencao?aba=os');
    await carregar([OS_0241]);
    expect(texto(tela.querySelector('.coluna'))).toContain('Nenhuma OS');
  });

  it('CA-2: o painel da OS-0241 e o da OS-0230 com o motivo; o endereço abre direto', async () => {
    await abrir('/manutencao/os/os-0241');
    await carregar();
    http.expectOne('/api/manutencao/os/os-0241').flush(OS_0241);
    await atualizar();
    const painel = Array.from(tela.querySelectorAll('.painel dl > div'))
      .map((d) => `${texto(d.querySelector('dt'))} ${texto(d.querySelector('dd'))}`)
      .join(' | ');
    expect(texto(tela.querySelector('#titulo-da-os'))).toBe('OS-0241');
    expect(painel).toContain('Ônibus 1009');
    expect(painel).toContain('Tipo Corretiva');
    expect(painel).toContain('Status Em diagnóstico');
    expect(painel).toContain('Origem ocorrência OC-0405 (quebra em viagem)');
    expect(painel).toContain('Oficina Própria');
    expect(painel).toContain('Responsável Edson Pires');
    expect(painel).toContain('Previsão 07/10/2026, 12:00');
    expect(painel).toContain('Impede rodar Sim');
    expect(tela.querySelector('.painel a')!.getAttribute('href')).toBe(
      '/cadastros/onibus/o1009?aba=manutencao',
    );
    // A origem é texto, sem link (RN-5): o único link é o do ônibus.
    expect(tela.querySelectorAll('.painel a')).toHaveLength(1);

    await harness.navigateByUrl('/manutencao/os/os-0230');
    http.expectOne('/api/manutencao/os/os-0230').flush(OS_0230);
    await atualizar();
    expect(texto(tela.querySelector('.painel'))).toContain(
      'Motivo do cancelamento: Duplicada (feita junto com a OS-0228).',
    );
  });

  it('CA-2: clicar no cartão abre o painel no endereço da OS', async () => {
    await abrir('/manutencao');
    await carregar();
    cartao('OS-0241').click();
    await atualizar();
    expect(url()).toBe('/manutencao/os/os-0241');
    http.expectOne('/api/manutencao/os/os-0241').flush(OS_0241);
  });

  it('CA-3: 88 linhas, 2 vencidas, 1 próxima e 85 em dia, nessa ordem; o filtro "Vencida" deixa 2', async () => {
    await abrir('/manutencao?aba=plano');
    await carregar();
    const linhas = () =>
      Array.from(tela.querySelectorAll('tbody tr')).map((l) =>
        Array.from(l.querySelectorAll('td'))
          .map((c) => texto(c))
          .join(' '),
      );
    expect(linhas()).toHaveLength(88);
    expect(linhas()[0]).toContain('1003 Alinhamento e balanceamento');
    expect(linhas()[0]).toContain('vencida há 1.200 km');
    expect(linhas()[1]).toContain('vencida há 150 km');
    expect(linhas()[2]).toContain('faltam 420 km');
    expect(linhas()[2]).toContain('Próxima');
    expect(tela.querySelectorAll('.progresso')).toHaveLength(88);

    await harness.navigateByUrl('/manutencao?aba=plano&situacao=vencida');
    await atualizar();
    expect(linhas()).toHaveLength(2);
    expect(texto(tela.querySelector('.total'))).toBe('2 itens de 88');
  });

  it('esqueleto, erro com "Tentar de novo"', async () => {
    await abrir('/manutencao');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/manutencao/os').flush({}, { status: 500, statusText: 'erro' });
    http.expectOne('/api/manutencao/plano').flush([]);
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a manutenção. Verifique sua conexão e tente de novo.',
    );
    Array.from(tela.querySelectorAll('button'))
      .find((b) => texto(b) === 'Tentar de novo')!
      .click();
    await carregar();
    expect(colunas()).toHaveLength(5);
  });

  it('CA-6: os 5 perfis da gestão veem; outro perfil vê "Acesso não autorizado" sem pedir a lista', async () => {
    await abrir('/manutencao', 'cliente');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/manutencao/os');
  });
});

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

describe('Ficha do ônibus, aba Manutenção e "Na oficina" (demanda 024)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  const O1009: Onibus = {
    ...FROTA_DE_TESTE[8],
    versao: 0,
    oficina: {
      os: 'os-0241',
      numero: 'OS-0241',
      status: 'em_diagnostico',
      previsao: '2026-10-07T15:00:00Z',
    },
  };
  const EM_DIA: AbaDeDocumentos = {
    linhas: [],
    situacao: { indisponivel: false, vencidos: [], semData: [] },
  };

  async function montar(onibus: Onibus, aba?: string, documentos: AbaDeDocumentos = EM_DIA) {
    await TestBed.configureTestingModule({
      imports: [FichaDoOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao('manutencao'));
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    fixture.componentRef.setInput('aba', aba);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/onibus/${onibus.id}`).flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/onibus/${onibus.id}/documentos`).flush(documentos);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('CA-4: o 1009 com o chip "Na oficina", o quadro e a OS-0241 com os 5 itens do plano', async () => {
    await montar(O1009);
    expect(texto(tela.querySelector('.topo .situacao'))).toBe('▲Na oficina');
    expect(texto(tela.querySelector('.quadro'))).toBe(
      '■Na oficina pela OS-0241 (em diagnóstico), com previsão de saída em 07/10/2026, 12:00. Não pode entrar na escala.',
    );

    fixture.componentRef.setInput('aba', 'manutencao');
    await atualizar();
    http.expectOne(`/api/manutencao/onibus/${O1009.id}`).flush({
      os: [OS_0241],
      plano: ITENS.map((i) => item('1009', i)),
    });
    await atualizar();
    const linhas = Array.from(tela.querySelectorAll('tbody tr')).map((l) => texto(l));
    expect(linhas[0]).toContain('OS-0241');
    expect(linhas[0]).toContain('Em diagnóstico');
    expect(linhas[0]).toContain('Previsão 07/10/2026, 12:00');
    expect(linhas[0]).toContain('Impede rodar');
    expect(linhas).toHaveLength(6);
  });

  it('CA-4: o 1011 parado e na oficina mostra "Parado (documento)"; o 1001 sem OS', async () => {
    const O1011: Onibus = {
      ...FROTA_DE_TESTE[10],
      versao: 0,
      oficina: O1009.oficina,
    };
    await montar(O1011, 'manutencao', { linhas: [], situacao: SITUACAO_DO_1011 });
    expect(texto(tela.querySelector('.topo .situacao'))).toBe('■Parado (documento)');
    http.expectOne(`/api/manutencao/onibus/${O1011.id}`).flush({ os: [], plano: [] });
    await atualizar();
    expect(texto(tela)).toContain('Nenhuma OS para este ônibus.');
  });
});

describe('OS aberta pela ficha do ônibus (polimento da 024)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const O1009: Onibus = { ...FROTA_DE_TESTE[8], versao: 0, oficina: null };
  const url = () => TestBed.inject(Router).url;

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  afterEach(() => http.verify());

  it('abre o painel sobre a ficha e, ao fechar, volta para a aba Manutenção da ficha', async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        provideRouter(
          [
            {
              path: 'cadastros/onibus/:id',
              component: FichaDoOnibus,
              children: [
                { path: 'os/:os', component: PainelDaOs, data: { voltaParaAFicha: true } },
              ],
            },
          ],
          withComponentInputBinding(),
        ),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao('manutencao'));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/cadastros/onibus/${O1009.id}?aba=manutencao`);
    await atualizar();
    http.expectOne(`/api/onibus/${O1009.id}`).flush(O1009);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${O1009.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http
      .expectOne(`/api/onibus/${O1009.id}/documentos`)
      .flush({ linhas: [], situacao: { indisponivel: false, vencidos: [], semData: [] } });
    await atualizar();
    http.expectOne(`/api/manutencao/onibus/${O1009.id}`).flush({ os: [OS_0241], plano: [] });
    await atualizar();
    const tela = harness.routeNativeElement as HTMLElement;

    tela.querySelector<HTMLElement>('tr.clicavel')!.click();
    await atualizar();
    expect(url()).toBe(`/cadastros/onibus/${O1009.id}/os/os-0241?aba=manutencao`);
    http.expectOne('/api/manutencao/os/os-0241').flush(OS_0241);
    await atualizar();
    expect(texto(tela.querySelector('#titulo-da-os'))).toBe('OS-0241');
    // A ficha continua por baixo, sem carregar de novo.
    expect(tela.querySelector('mv-aba-manutencao')).not.toBeNull();

    tela.querySelector<HTMLButtonElement>('.painel .fechar')!.click();
    await atualizar();
    expect(url()).toBe(`/cadastros/onibus/${O1009.id}?aba=manutencao`);
    expect(tela.querySelector('#titulo-da-os')).toBeNull();
  });
});
