import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { FROTA_DE_TESTE } from '../frota/frota-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { AbaManutencao } from './aba-manutencao';
import {
  EntradaDoHistoricoDaOs,
  ItemDoPlano,
  OrdemDeServico,
  lerPrevisao,
  linhasDoHistoricoDaOs,
  origemDaOs,
} from './manutencao';
import { ModalCustosOs } from './modal-custos-os';
import {
  ITENS_DA_0238,
  KANBAN,
  OS_0230,
  OS_0235,
  OS_0241,
  PLANO,
  SEM_HISTORICO,
  item,
  os,
  sessao,
} from './os-de-teste';
import { DadosDaNovaOs, PainelDaNovaOs } from './painel-da-nova-os';
import { PainelDaOs } from './painel-da-os';
import { TelaDeManutencao } from './tela-de-manutencao';

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** 06/10/2026, 06:40 em São Paulo: o "agora" da massa. */
const AGORA = new Date('2026-10-06T09:40:00Z');
const RELOGIO = { provide: Relogio, useValue: { agora: () => AGORA, anoAtual: () => 2026 } };
const FALHA = 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';
const O1017 = FROTA_DE_TESTE.find((o) => o.prefixo === '1017')!;

/** A OS-0242 aberta para o 1017 (CA-1). */
const OS_0242 = os('OS-0242', '1017', 'aberta', {
  id: 'os-0242',
  veiculoId: O1017.id,
  descricao: 'Porta traseira não fecha.',
  origem: 'checklist do motorista',
  abertura: '2026-10-06T09:40:00Z',
  previsao: '2026-10-07T21:00:00Z',
  impedeRodar: true,
  deixaNaOficina: true,
  paradoHoras: 0,
});

describe('Textos e formatos da abertura e da edição (demanda 024c)', () => {
  it('CA-1 e CA-5: a previsão em dd/mm/aaaa HH:MM vira o instante de São Paulo; formato errado não passa', () => {
    expect(lerPrevisao('07/10/2026 18:00')).toBe('2026-10-07T21:00:00Z');
    expect(lerPrevisao(' 08/10/2026  18:00 ')).toBe('2026-10-08T21:00:00Z');
    expect(lerPrevisao('')).toBeNull();
    expect(lerPrevisao('31/02/2026 10:00')).toBe('invalida');
    expect(lerPrevisao('07/10/2026')).toBe('invalida');
    expect(lerPrevisao('07/10/2026 24:00')).toBe('invalida');
  });

  it('CA-7: a origem gravada volta para as opções da edição', () => {
    expect(origemDaOs('plano (troca de óleo — faltam 420 km)').origem).toBe('plano');
    expect(origemDaOs('checklist do motorista').origem).toBe('checklist');
    expect(origemDaOs('tráfego').origem).toBe('trafego');
    expect(origemDaOs('ocorrência OC-0405 (quebra em viagem)')).toEqual({
      origem: 'ocorrencia',
      ocorrencia: 'OC-0405',
      outra: '',
    });
    expect(origemDaOs('vistoria do cliente')).toEqual({
      origem: 'outra',
      ocorrencia: '',
      outra: 'vistoria do cliente',
    });
  });

  it('CA-7, CA-8, CA-10 e RN-10: as linhas do histórico de abrir, editar e corrigir custos', () => {
    const entrada = (parcial: Partial<EntradaDoHistoricoDaOs>): EntradaDoHistoricoDaOs => ({
      ocorridoEm: '2026-10-06T09:40:00Z',
      autorNome: 'Edson Pires',
      operacao: 'alteracao',
      alteracoes: [],
      motivo: null,
      ...parcial,
    });
    expect(
      linhasDoHistoricoDaOs(
        entrada({
          operacao: 'criacao',
          alteracoes: [
            { campo: 'onibus', antes: null, depois: '1003' },
            { campo: 'tipo', antes: null, depois: 'preventiva' },
            { campo: 'impedeRodar', antes: null, depois: 'false' },
            { campo: 'previsao', antes: null, depois: '2026-10-07T21:00:00Z' },
            { campo: 'itemDoPlano', antes: null, depois: 'Alinhamento e balanceamento' },
          ],
        }),
      ),
    ).toEqual([
      'Abriu a OS',
      'Ônibus: 1003',
      'Tipo: Preventiva',
      'Impede rodar: não',
      'Previsão: 07/10/2026 18:00',
      'Itens do plano: + Alinhamento e balanceamento',
    ]);
    expect(
      linhasDoHistoricoDaOs(
        entrada({
          alteracoes: [
            { campo: 'impedeRodar', antes: 'false', depois: 'true' },
            {
              campo: 'oficina',
              antes: 'Própria',
              depois: 'Terceirizada — Auto Elétrica Sol (fictícia)',
            },
            {
              campo: 'previsao',
              antes: '2026-10-07T15:00:00Z',
              depois: '2026-10-08T21:00:00Z',
            },
            { campo: 'itemDoPlano', antes: 'Lubrificação geral', depois: null },
          ],
        }),
      ),
    ).toEqual([
      'Impede rodar: não → sim',
      'Oficina: Própria → Terceirizada — Auto Elétrica Sol (fictícia)',
      'Previsão: 07/10/2026 12:00 → 08/10/2026 18:00',
      'Itens do plano: − Lubrificação geral',
    ]);
    expect(
      linhasDoHistoricoDaOs(
        entrada({
          alteracoes: [{ campo: 'custoPecas', antes: '680.00', depois: '860.00' }],
          motivo: 'Nota da peça chegou com outro valor.',
        }),
      ),
    ).toEqual(['Peças: R$ 680,00 → R$ 860,00', 'Motivo: Nota da peça chegou com outro valor.']);
  });
});

describe('Painel "Nova OS" e "Editar a OS" (demanda 024c)', () => {
  let fixture: ComponentFixture<PainelDaNovaOs>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDaNovaOs = {}) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDaNovaOs],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        RELOGIO,
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http
      .expectOne('/api/sessao')
      .flush({ ...sessao('manutencao'), usuario: { nome: 'Edson Pires' } });
    fixture = TestBed.createComponent(PainelDaNovaOs);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botao = (rotulo: string | RegExp, dentro: Element = tela) =>
    Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? texto(b) === rotulo : rotulo.test(texto(b)),
    )!;
  const grupo = (legenda: string) =>
    Array.from(tela.querySelectorAll('fieldset')).find(
      (f) => texto(f.querySelector('legend')) === legenda,
    )!;
  const escolher = async (legenda: string, rotulo: string) => {
    botao(rotulo, grupo(legenda)).click();
    await atualizar();
  };
  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLLabelElement>('label.campo')).find((l) =>
      texto(l).startsWith(rotulo),
    )!;
  const entrada = (rotulo: string) =>
    campo(rotulo).querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!;
  async function digitar(el: HTMLInputElement | HTMLTextAreaElement, valor: string) {
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('blur'));
    await atualizar();
  }
  const erros = () => Array.from(tela.querySelectorAll('.erro')).map((e) => texto(e));
  const aviso = () => texto(tela.querySelector('.rodape .aviso'));
  const marcadas = () => Array.from(tela.querySelectorAll('.opcao.marcada')).map((b) => texto(b));
  const salvar = async () => {
    tela.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await atualizar();
  };

  async function escolherO1017() {
    await digitar(tela.querySelector<HTMLInputElement>('#mv-busca-onibus')!, '1017');
    http.expectOne('/api/onibus').flush(FROTA_DE_TESTE);
    await atualizar();
    botao(/^1017/).click();
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: campos na ordem da RN-2, tipo e impede rodar sem escolha e responsável de quem abre; "Abrir OS" envia a OS', async () => {
    await montar();

    expect(texto(tela.querySelector('h2'))).toBe('Nova OS');
    const ordem = Array.from(
      tela.querySelectorAll(
        '.corpo > .campo > span:first-child, .corpo fieldset > legend, .corpo label.campo',
      ),
    ).map((e) => texto(e).split(' ')[0]);
    expect(
      ordem.filter((r) =>
        [
          'Ônibus',
          'Tipo',
          'Descrição',
          'Origem',
          'Impede',
          'Oficina',
          'Responsável',
          'Previsão',
        ].includes(r),
      ),
    ).toEqual([
      'Ônibus',
      'Tipo',
      'Descrição',
      'Origem',
      'Impede',
      'Oficina',
      'Responsável',
      'Previsão',
    ]);
    expect(marcadas()).toEqual(['Própria']);
    expect(entrada('Responsável').value).toBe('Edson Pires');
    expect(texto(tela)).toContain(
      'Com “Sim”, o ônibus fica “Na oficina” e as viagens dele viram conflito na Escala.',
    );

    await escolherO1017();
    await escolher('Tipo', 'Corretiva');
    await digitar(entrada('Descrição'), 'Porta traseira não fecha.');
    await escolher('Origem', 'Checklist do motorista');
    await escolher('Impede rodar', 'Sim');
    await digitar(entrada('Previsão de saída'), '07/10/2026 18:00');
    await salvar();

    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/manutencao/os');
    expect(pedido.request.body).toEqual({
      onibus: O1017.id,
      tipo: 'corretiva',
      itensDoPlano: [],
      descricao: 'Porta traseira não fecha.',
      origem: 'checklist',
      ocorrencia: null,
      origemOutra: null,
      impedeRodar: true,
      oficina: 'propria',
      oficinaNome: null,
      responsavel: 'Edson Pires',
      previsao: '2026-10-07T21:00:00Z',
    });
    expect(texto(botao(/Abrindo/))).toBe('Abrindo…');
    pedido.flush(OS_0242);
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'aberta', os: OS_0242 });
  });

  it('CA-5: vazio, "Abrir OS" marca os cinco campos e não envia nada; terceirizada sem nome e previsão de ontem', async () => {
    await montar();

    await salvar();

    expect(erros()).toEqual([
      'Escolha o ônibus',
      'Escolha o tipo',
      'Descreva o serviço',
      'Escolha a origem',
      'Diga se o ônibus pode rodar',
    ]);
    expect(aviso()).toBe('Corrija os campos marcados para continuar.');

    await escolher('Oficina', 'Terceirizada');
    await digitar(entrada('Previsão de saída'), '05/10/2026 18:00');
    expect(erros()).toContain('Informe o nome da oficina');
    expect(erros()).toContain('A previsão não pode ser antes de agora');
    await escolher('Origem', 'Ocorrência');
    expect(erros()).toContain('Informe o número da ocorrência');
    await salvar();
    http.expectNone((r) => r.method === 'POST');
  });

  it('CA-5 e RN-9: busca sem resultado mostra "Nenhum ônibus ativo com “1099”."', async () => {
    await montar();

    await digitar(tela.querySelector<HTMLInputElement>('#mv-busca-onibus')!, '1099');
    http.expectOne('/api/onibus').flush(FROTA_DE_TESTE);
    await atualizar();

    expect(texto(tela.querySelector('.nenhum'))).toBe('Nenhum ônibus ativo com “1099”.');
  });

  it('CA-11: sem rede o painel continua com os dados e a mensagem; dois cliques enviam uma requisição', async () => {
    await montar({ onibus: { id: O1017.id, prefixo: '1017' } });
    await escolher('Tipo', 'Corretiva');
    await digitar(entrada('Descrição'), 'Porta traseira não fecha.');
    await escolher('Origem', 'Tráfego');
    await escolher('Impede rodar', 'Não');

    const abrirOs = tela.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    abrirOs.click();
    abrirOs.click();
    await atualizar();
    http
      .expectOne('/api/manutencao/os')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();

    expect(aviso()).toBe(FALHA);
    expect(fechar).not.toHaveBeenCalled();
    expect(entrada('Descrição').value).toBe('Porta traseira não fecha.');
    expect(marcadas()).toEqual(['Corretiva', 'Tráfego', 'Não', 'Própria']);
  });

  it('CA-11: ônibus sem itens no plano, em Preventiva, avisa "Este ônibus não tem itens no plano preventivo."', async () => {
    await montar({ onibus: { id: 'o9999', prefixo: '9999' } });

    await escolher('Tipo', 'Preventiva');
    http.expectOne('/api/manutencao/onibus/o9999').flush({ os: [], plano: [] });
    await atualizar();

    expect(texto(grupo('Itens do plano'))).toContain(
      'Este ônibus não tem itens no plano preventivo.',
    );
  });

  it('CA-2: "Gerar OS" pelo plano abre com 1003, Preventiva, o item marcado, a descrição e a origem', async () => {
    const alinhamento = PLANO[0];
    await montar({ item: alinhamento });
    http
      .expectOne('/api/manutencao/onibus/o1003')
      .flush({ os: [], plano: [alinhamento, item('1003', 'Lubrificação geral')] });
    await atualizar();

    expect(texto(tela.querySelector('.escolhido'))).toContain('1003');
    expect(marcadas()).toEqual(['Preventiva', 'Plano preventivo', 'Própria']);
    const itens = Array.from(grupo('Itens do plano').querySelectorAll('label')).map((l) => ({
      texto: texto(l),
      marcado: l.querySelector('input')!.checked,
    }));
    expect(itens).toEqual([
      { texto: 'Alinhamento e balanceamento · vencida há 1.200 km', marcado: true },
      { texto: 'Lubrificação geral · faltam 10.000 km', marcado: false },
    ]);
    expect(entrada('Descrição').value).toBe('Alinhamento e balanceamento');

    await escolher('Impede rodar', 'Não');
    await salvar();
    const pedido = http.expectOne('/api/manutencao/os');
    expect(pedido.request.body).toEqual(
      expect.objectContaining({
        onibus: 'o1003',
        tipo: 'preventiva',
        itensDoPlano: ['1003:Alinhamento e balanceamento'],
        origem: 'plano',
        impedeRodar: false,
      }),
    );
    pedido.flush(os('OS-0242', '1003', 'aberta'));
  });

  it('CA-3: na Nova OS do 1005 em Preventiva, o item da OS-0240 aparece desabilitado', async () => {
    await montar({ onibus: { id: 'o1005', prefixo: '1005' } });
    await escolher('Tipo', 'Preventiva');
    http.expectOne('/api/manutencao/onibus/o1005').flush({ os: [], plano: [PLANO[2]] });
    await atualizar();

    const linha = grupo('Itens do plano').querySelector('label')!;
    expect(texto(linha.querySelector('span'))).toBe(
      'Troca de óleo do motor e filtros · faltam 420 km',
    );
    expect(texto(linha.querySelector('.dica'))).toBe('já está na OS-0240');
    expect(linha.querySelector('input')!.disabled).toBe(true);
  });

  it('CA-9 e CA-7: "Editar a OS-0241" sem ônibus e tipo, com os dados da OS; salvar envia só o que a RN-6 pede', async () => {
    await montar({ os: { ...OS_0241, versao: 3, itensDoPlano: [] } });

    expect(texto(tela.querySelector('h2'))).toBe('Editar a OS-0241');
    expect(tela.querySelector('#mv-busca-onibus')).toBeNull();
    expect(Array.from(tela.querySelectorAll('legend')).map((l) => texto(l))).not.toContain('Tipo');
    expect(marcadas()).toEqual(['Ocorrência', 'Sim', 'Própria']);
    expect(entrada('Previsão de saída').value).toBe('07/10/2026 12:00');
    expect(texto(botao(/Salvar/))).toBe('Salvar alterações');

    await digitar(entrada('Previsão de saída'), '08/10/2026 18:00');
    await escolher('Oficina', 'Terceirizada');
    await digitar(entrada('Nome da oficina'), 'Auto Elétrica Sol (fictícia)');
    await salvar();

    const pedido = http.expectOne((r) => r.method === 'PUT');
    expect(pedido.request.url).toBe('/api/manutencao/os/os-0241');
    expect(pedido.request.body).toEqual({
      versao: 3,
      descricao: 'Descrição da OS-0241',
      origem: null,
      ocorrencia: 'OC-0405',
      origemOutra: null,
      impedeRodar: true,
      oficina: 'terceirizada',
      oficinaNome: 'Auto Elétrica Sol (fictícia)',
      responsavel: 'Edson Pires',
      previsao: '2026-10-08T21:00:00Z',
      itensDoPlano: null,
    });
    expect(texto(botao(/Salvando/))).toBe('Salvando…');
    const editada = { ...OS_0241, previsao: '2026-10-08T21:00:00Z' };
    pedido.flush({ os: editada, mudancas: 2 });
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'editada', os: editada, mudancas: 2 });
  });

  it('CA-9: a OS movida por outra pessoa responde 409 e o painel mostra a mensagem, sem fechar', async () => {
    await montar({ os: { ...OS_0241, itensDoPlano: [] } });
    const mensagem =
      'Esta OS foi alterada por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';

    await salvar();
    http
      .expectOne('/api/manutencao/os/os-0241')
      .flush({ title: mensagem }, { status: 409, statusText: 'Conflict' });
    await atualizar();

    expect(aviso()).toBe(mensagem);
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('Modal "Corrigir custos" (demanda 024c)', () => {
  let fixture: ComponentFixture<ModalCustosOs>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: OrdemDeServico) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalCustosOs],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalCustosOs);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function digitar(id: string, valor: string) {
    const c = tela.querySelector<HTMLInputElement>(`#${id}`)!;
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    c.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
  }
  const corrigir = async () => {
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => texto(b) === 'Corrigir custos')!
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('CA-10: peças e mão de obra preenchidas; sem motivo não envia; com motivo envia e fecha', async () => {
    await montar({ ...OS_0235, versao: 1 });

    expect(texto(tela.querySelector('h2'))).toBe('Corrigir custos da OS-0235');
    expect(tela.querySelector<HTMLInputElement>('#mv-custo-pecas')!.value).toBe('680,00');
    expect(tela.querySelector<HTMLInputElement>('#mv-custo-mao-de-obra')!.value).toBe('120,00');

    await digitar('mv-custo-pecas', '860,00');
    await corrigir();
    expect(texto(tela.querySelector('.erro'))).toBe('Informe o motivo.');
    http.expectNone('/api/manutencao/os/os-0235/custos');

    await digitar('mv-motivo-custos', 'Nota da peça chegou com outro valor.');
    await corrigir();
    const pedido = http.expectOne('/api/manutencao/os/os-0235/custos');
    expect(pedido.request.body).toEqual({
      versao: 1,
      custoPecas: 860,
      custoMaoObra: 120,
      motivo: 'Nota da peça chegou com outro valor.',
    });
    const corrigida = { ...OS_0235, custoPecas: 860 };
    pedido.flush({ os: corrigida, mudancas: 1 });
    expect(fechar).toHaveBeenCalledWith({ os: corrigida, mudancas: 1 });
  });
});

describe('Abrir e editar pelo kanban, pelo plano, pelo detalhe e pela ficha (demanda 024c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let abrirDialogo: ReturnType<typeof vi.fn>;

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
    abrirDialogo = vi.spyOn(TestBed.inject(Dialog), 'open') as unknown as ReturnType<typeof vi.fn>;
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
    await atualizar();
    http.expectOne('/api/manutencao/os').flush(KANBAN);
    http.expectOne('/api/manutencao/plano').flush(PLANO);
    await atualizar();
  }

  function dialogoFechaCom(fim: unknown) {
    abrirDialogo.mockReturnValue({ closed: of(fim) } as unknown as ReturnType<Dialog['open']>);
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    await new Promise((fim) => setTimeout(fim, 0));
    harness.detectChanges();
  }

  const botao = (rotulo: string, dentro: Element = tela) =>
    Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    );
  const coluna = (i: number) =>
    Array.from(tela.querySelectorAll('.coluna')[i].querySelectorAll('.numero-os')).map((n) =>
      texto(n),
    );
  const avisos = () => TestBed.inject(AvisosService).atual();
  const linhaDoPlano = (prefixo: string, nome: string) =>
    Array.from(tela.querySelectorAll('.tabela-plano tbody tr')).find(
      (tr) => texto(tr.children[0]) === prefixo && texto(tr.children[1]) === nome,
    )!;

  afterEach(() => http.verify());

  it('CA-1: "Nova OS" abre o painel; a OS-0242 entra em primeiro na Aberta, "6 OS abertas" e o aviso com "Ver OS"', async () => {
    await abrir('/manutencao');
    dialogoFechaCom({ tipo: 'aberta', os: OS_0242 });

    botao('Nova OS')!.click();
    await atualizar();

    expect(abrirDialogo).toHaveBeenCalledWith(
      PainelDaNovaOs,
      expect.objectContaining({ data: {} }),
    );
    expect(coluna(0)).toEqual(['OS-0242', 'OS-0239', 'OS-0240']);
    expect(texto(tela.querySelectorAll('.coluna .contagem')[0])).toBe('3');
    expect(texto(tela.querySelector('.abertas'))).toBe('6 OS abertas');
    const cartao = Array.from(tela.querySelectorAll('.cartao-os')).find((c) =>
      texto(c).startsWith('OS-0242'),
    )!;
    expect(texto(cartao)).toContain('Impede rodar');
    expect(texto(cartao)).toContain('parado há 0 h');
    expect(avisos()).toEqual({
      texto: 'OS-0242 aberta para o 1017.',
      acao: { rotulo: 'Ver OS', rota: ['/manutencao/os', 'os-0242'] },
    });
  });

  it('CA-2 e CA-3: "Gerar OS" nas linhas vencidas e próximas sem OS; a da OS-0240 mostra o link; depois de abrir, o plano recarrega', async () => {
    await abrir('/manutencao?aba=plano');

    expect(botao('Gerar OS', linhaDoPlano('1003', 'Alinhamento e balanceamento'))).toBeDefined();
    const doOleo = linhaDoPlano('1005', 'Troca de óleo do motor e filtros');
    expect(botao('Gerar OS', doOleo)).toBeUndefined();
    expect(texto(doOleo.querySelector('.link-da-os'))).toBe('OS-0240 aberta');
    // Em dia não tem "Gerar OS".
    expect(tela.querySelectorAll('.gerar-os')).toHaveLength(2);

    const os0242 = os('OS-0242', '1003', 'aberta', { id: 'os-0242', tipo: 'preventiva' });
    dialogoFechaCom({ tipo: 'aberta', os: os0242 });
    botao('Gerar OS', linhaDoPlano('1003', 'Alinhamento e balanceamento'))!.click();
    await atualizar();

    expect(abrirDialogo).toHaveBeenCalledWith(
      PainelDaNovaOs,
      expect.objectContaining({ data: { item: PLANO[0] } }),
    );
    http
      .expectOne('/api/manutencao/plano')
      .flush(
        PLANO.map((p, i) =>
          i === 0 ? { ...p, osAberta: { id: 'os-0242', numero: 'OS-0242' } } : p,
        ),
      );
    await atualizar();
    const linha = linhaDoPlano('1003', 'Alinhamento e balanceamento');
    expect(botao('Gerar OS', linha)).toBeUndefined();
    expect(texto(linha.querySelector('.link-da-os'))).toBe('OS-0242 aberta');
  });

  it('CA-12: administrativo e tráfego não veem "Nova OS" nem "Gerar OS", mas veem a OS aberta do item', async () => {
    for (const perfil of ['administrativo', 'trafego']) {
      TestBed.resetTestingModule();
      await abrir('/manutencao?aba=plano', perfil);
      expect(botao('Nova OS')).toBeUndefined();
      expect(tela.querySelectorAll('.gerar-os')).toHaveLength(0);
      expect(texto(linhaDoPlano('1005', 'Troca de óleo do motor e filtros'))).toContain(
        'OS-0240 aberta',
      );
      http.verify();
    }
  });

  describe('detalhe da OS', () => {
    async function abrirPainel(o: OrdemDeServico, perfil = 'manutencao') {
      await abrir(`/manutencao/os/${o.id}`, perfil);
      http.expectOne(`/api/manutencao/os/${o.id}`).flush(o);
      await atualizar();
      http.expectOne(`/api/manutencao/os/${o.id}/historico`).flush(SEM_HISTORICO);
      await atualizar();
    }
    const painel = () => tela.querySelector('.painel')!;
    const acoes = () => Array.from(painel().querySelectorAll('.botao-da-os')).map((b) => texto(b));

    it('CA-9: "Editar" só em OS em andamento; concluída tem "Corrigir custos"; cancelada, nenhum', async () => {
      await abrirPainel(OS_0241);
      expect(acoes()).toEqual(['Editar']);

      for (const [o, esperado] of [
        [OS_0235, ['Corrigir custos']],
        [OS_0230, []],
      ] as const) {
        await harness.navigateByUrl(`/manutencao/os/${o.id}`);
        http.expectOne(`/api/manutencao/os/${o.id}`).flush(o);
        http.expectOne(`/api/manutencao/os/${o.id}/historico`).flush(SEM_HISTORICO);
        await atualizar();
        expect(acoes()).toEqual(esperado);
      }
    });

    it('CA-12: administrativo não tem "Editar" nem "Corrigir custos"', async () => {
      await abrirPainel(OS_0235, 'administrativo');
      expect(acoes()).toEqual([]);
    });

    it('CA-7: "Editar" salva, avisa as mudanças, mostra a nova previsão e recarrega o histórico', async () => {
      await abrirPainel(OS_0241);
      const editada = {
        ...OS_0241,
        previsao: '2026-10-08T21:00:00Z',
        oficina: 'Terceirizada — Auto Elétrica Sol (fictícia)',
      };
      dialogoFechaCom({ tipo: 'editada', os: editada, mudancas: 2 });

      botao('Editar', painel())!.click();
      await atualizar();

      expect(abrirDialogo).toHaveBeenCalledWith(
        PainelDaNovaOs,
        expect.objectContaining({ data: { os: OS_0241 } }),
      );
      expect(avisos()?.texto).toBe('Alterações da OS-0241 salvas (2 mudanças).');
      expect(texto(painel())).toContain('08/10/2026, 18:00');
      expect(texto(painel())).toContain('Terceirizada — Auto Elétrica Sol (fictícia)');
      http.expectOne('/api/manutencao/os/os-0241/historico').flush(SEM_HISTORICO);
      await atualizar();
      // O kanban troca o cartão sem pedir a lista de novo.
      expect(coluna(1)).toEqual(['OS-0241']);
    });

    it('CA-7: salvar sem mudar nada avisa "Nada mudou na OS-0241."', async () => {
      await abrirPainel(OS_0241);
      dialogoFechaCom({ tipo: 'editada', os: OS_0241, mudancas: 0 });

      botao('Editar', painel())!.click();
      await atualizar();
      http.expectOne('/api/manutencao/os/os-0241/historico').flush(SEM_HISTORICO);
      await atualizar();

      expect(avisos()?.texto).toBe('Nada mudou na OS-0241.');
    });

    it('CA-10: "Corrigir custos" mostra os custos novos no detalhe', async () => {
      await abrirPainel(OS_0235, 'diretor');
      dialogoFechaCom({ os: { ...OS_0235, custoPecas: 860 }, mudancas: 1 });

      botao('Corrigir custos', painel())!.click();
      await atualizar();
      http.expectOne('/api/manutencao/os/os-0235/historico').flush(SEM_HISTORICO);
      await atualizar();

      expect(abrirDialogo).toHaveBeenCalledWith(
        ModalCustosOs,
        expect.objectContaining({ data: OS_0235 }),
      );
      expect(texto(painel())).toContain(
        'Peças R$ 860,00 · Mão de obra R$ 120,00 · Total R$ 980,00',
      );
      expect(avisos()?.texto).toBe('Custos da OS-0235 corrigidos.');
    });
  });
});

describe('Aba Manutenção da ficha do ônibus (demanda 024c)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AbaManutencao>;
  let tela: HTMLElement;
  let abrirDialogo: ReturnType<typeof vi.fn>;

  async function montar(perfil = 'manutencao', plano: ItemDoPlano[] = []) {
    await TestBed.configureTestingModule({
      imports: [AbaManutencao],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    abrirDialogo = vi.spyOn(TestBed.inject(Dialog), 'open') as unknown as ReturnType<typeof vi.fn>;
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    fixture = TestBed.createComponent(AbaManutencao);
    fixture.componentRef.setInput('onibus', 'o1001');
    fixture.componentRef.setInput('prefixo', '1001');
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/manutencao/onibus/o1001').flush({ os: [], plano });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((fim) => setTimeout(fim, 0));
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('CA-4: "Nova OS" abre com o 1001 escolhido; aberta a OS, a aba mostra a OS nova e a ficha atualiza', async () => {
    await montar();
    expect(texto(tela)).toContain('Nenhum conserto aberto.');
    const nova = os('OS-0242', '1001', 'aberta', { id: 'os-0242', veiculoId: 'o1001' });
    abrirDialogo.mockReturnValue({
      closed: of({ tipo: 'aberta', os: nova }),
    } as unknown as ReturnType<Dialog['open']>);
    const ficha = vi.fn();
    fixture.componentInstance.mudou.subscribe(ficha);

    // 037c, RN-5: "Abrir conserto" no lugar de "Nova OS", com a mesma ação (024c).
    tela.querySelector<HTMLButtonElement>('.abrir-conserto')!.click();
    await atualizar();

    expect(abrirDialogo).toHaveBeenCalledWith(
      PainelDaNovaOs,
      expect.objectContaining({ data: { onibus: { id: 'o1001', prefixo: '1001' } } }),
    );
    http.expectOne('/api/manutencao/onibus/o1001').flush({ os: [nova], plano: [] });
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cartao-da-os .numero-da-os')).map((n) => texto(n))).toEqual(
      ['OS-0242'],
    );
    expect(ficha).toHaveBeenCalled();
  });

  it('CA-2 e CA-12: "Gerar OS" no plano da ficha para quem mexe; o tráfego não vê "Nova OS" nem "Gerar OS"', async () => {
    const vencido = item('1001', 'Revisão de freios', {
      faltamKm: -50,
      situacao: 'vencida',
      veiculoId: 'o1001',
    });
    await montar('manutencao', [vencido, ...ITENS_DA_0238.slice(1)]);
    expect(tela.querySelectorAll('.item-do-plano .gerar-os')).toHaveLength(1);

    TestBed.resetTestingModule();
    await montar('trafego', [vencido]);
    expect(tela.querySelector('.abrir-conserto')).toBeNull();
    expect(tela.querySelectorAll('.gerar-os')).toHaveLength(0);
  });
});
