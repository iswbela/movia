import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { AbaDocumentos } from '../documentos/aba-documentos';
import { AbaDeDocumentos, LinhaDeDocumento, SITUACAO_VAZIA, donoOnibus } from '../documentos/documento';
import { AbaManutencao, custoTotal, diaMesEHora, textoDoACada } from '../manutencao/aba-manutencao';
import { ITENS, OS_0230, OS_0235, OS_0241, item, os, sessao } from '../manutencao/os-de-teste';
import { PainelDaNovaOs } from '../manutencao/painel-da-nova-os';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DE_TESTE, SITUACAO_DO_1011 } from './frota-de-teste';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ModalDesativar } from './modal-desativar';
import { Onibus } from './onibus';
import { PainelDoOnibus } from './painel-do-onibus';
import { OC_0405, responderProblemas } from './problemas-de-teste';
import { ProblemaDoOnibus, itemDaLinhaDoTempo, problemasEmAberto } from './problemas-do-onibus';

/** 06/10/2026, 06:40 em São Paulo: o relógio dos critérios de aceite. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const limpo = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

function doDia(prefixo: string): Onibus {
  const o = structuredClone(FROTA_DO_DIA.find((x) => x.prefixo === prefixo)!);
  o.ficha = { proximaViagem: null, viagensProgramadasDeHoje: 0, exigencias: [] };
  return o;
}

function documento(tipo: string, parcial: Partial<LinhaDeDocumento> = {}): LinhaDeDocumento {
  return {
    tipoId: `t-${tipo}`,
    tipo,
    obrigatorio: true,
    aberturaRegistrada: false,
    documentoId: `d-${tipo}`,
    validade: '2027-04-01',
    situacao: 'EM_DIA',
    diasParaVencer: 177,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

/** A licença do 1011 vencida (011a). */
const ABA_DO_1011: AbaDeDocumentos = {
  linhas: ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'].map((t) =>
    t === 'Licença de fretamento'
      ? documento(t, { validade: '2026-09-30', situacao: 'VENCIDO', diasParaVencer: -6 })
      : documento(t),
  ),
  situacao: SITUACAO_DO_1011,
};

const OC_0402: ProblemaDoOnibus = {
  origem: 'ocorrencia',
  id: 'oc-0402',
  data: '2026-10-03',
  hora: '14:12',
  tipo: 'avaria',
  numero: 'OC-0402',
  categoria: null,
  descricao: 'Retrovisor direito quebrado em manobra no pátio do cliente (Ferrovale).',
  situacao: 'resolvido',
};
const OC_0403: ProblemaDoOnibus = {
  ...OC_0402,
  id: 'oc-0403',
  data: '2026-10-05',
  hora: '22:41',
  tipo: 'objeto_esquecido',
  numero: 'OC-0403',
  descricao: 'Mochila preta esquecida no ônibus 1003 (linha 103). Guardada na garagem.',
};
const PNEU_FURADO: ProblemaDoOnibus = {
  origem: 'aviso',
  id: 'aviso-1004',
  data: '2026-10-06',
  hora: '06:40',
  tipo: null,
  numero: null,
  categoria: 'Pneu furado',
  descricao: null,
  situacao: 'aberto',
};

describe('Aba Problemas da ficha do ônibus (demanda 037c)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(
    onibus: Onibus,
    opcoes: { perfil?: string; aba?: string; problemas?: ProblemaDoOnibus[] | 'erro' } = {},
  ) {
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
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(opcoes.perfil ?? 'diretor'));
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    if (opcoes.aba) {
      fixture.componentRef.setInput('aba', opcoes.aba);
    }
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/onibus/${onibus.id}`).flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/onibus/${onibus.id}/documentos`).flush({ linhas: [], situacao: SITUACAO_VAZIA });
    const pedido = http.expectOne(`/api/onibus/${onibus.id}/problemas`);
    if (opcoes.problemas === 'erro') {
      pedido.flush(null, { status: 500, statusText: 'Erro' });
    } else {
      pedido.flush(opcoes.problemas ?? []);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('.abas .aba')).find((b) => b.textContent!.includes(rotulo))!;
  const itens = () => Array.from(tela.querySelectorAll('mv-aba-problemas-do-onibus li'));

  afterEach(() => {
    responderProblemas(http);
    http.verify();
  });

  it('CA-1: o 1009 tem o selo "1" e a OC-0405 em andamento, que abre a ocorrência', async () => {
    await montar(doDia('1009'), { aba: 'problemas', problemas: [OC_0405] });
    expect(limpo(aba('Problemas'))).toBe('Problemas 1 sem resolver');
    expect(aba('Problemas').querySelector('.selo')!.classList).not.toContain('vencido');
    const [oc] = itens();
    expect(limpo(oc.querySelector('.quando'))).toBe('06/10 · 05:28');
    expect(limpo(oc.querySelector('.titulo'))).toBe('Quebra · OC-0405');
    expect(limpo(oc.querySelector('.descricao'))).toMatch(
      /^Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2/,
    );
    const pilula = oc.querySelector('.pilula')!;
    expect(limpo(pilula)).toBe('em andamento');
    expect(pilula.classList).toContain('andamento');
    expect(oc.querySelector('.ponto')!.classList).toContain('andamento');
    expect(oc.querySelector('a')!.getAttribute('href')).toBe('/ocorrencias/oc-0405');
    // Um item só: sem a linha que liga ao próximo.
    expect(oc.querySelector('.fio')).toBeNull();
  });

  it('CA-2: o 1006 sem selo, com a avaria resolvida; o 1003 com o objeto esquecido', async () => {
    await montar(doDia('1006'), { aba: 'problemas', problemas: [OC_0402] });
    expect(aba('Problemas').querySelector('.selo')).toBeNull();
    expect(limpo(itens()[0].querySelector('.quando'))).toBe('03/10 · 14:12');
    expect(limpo(itens()[0].querySelector('.titulo'))).toBe('Avaria · OC-0402');
    expect(limpo(itens()[0].querySelector('.pilula'))).toBe('resolvido');
    expect(itens()[0].querySelector('.pilula')!.classList).toContain('resolvido');

    expect(itemDaLinhaDoTempo(OC_0403)).toMatchObject({
      quando: '05/10 · 22:41',
      titulo: 'Objeto esquecido · OC-0403',
      rotulo: 'resolvido',
    });
  });

  it('CA-3: o aviso "Pneu furado" no topo, em aberto, com o selo; resolvido, o selo some', async () => {
    await montar(doDia('1004'), { aba: 'problemas', problemas: [PNEU_FURADO, OC_0402] });
    expect(limpo(aba('Problemas').querySelector('.selo'))).toBe('1 sem resolver');
    const [aviso, outro] = itens();
    expect(limpo(aviso.querySelector('.titulo'))).toBe('Pneu furado');
    expect(limpo(aviso.querySelector('.pilula'))).toBe('em aberto');
    expect(aviso.querySelector('.pilula')!.classList).toContain('aberto');
    expect(aviso.querySelector('.ponto')!.classList).toContain('aberto');
    expect(aviso.querySelector('a')!.getAttribute('href')).toBe('/pendencias/aviso-1004');
    expect(aviso.querySelector('.fio')).not.toBeNull();
    expect(outro.querySelector('.fio')).toBeNull();

    expect(problemasEmAberto([{ ...PNEU_FURADO, situacao: 'resolvido' }, OC_0402])).toBe(0);
  });

  it('CA-4: vazio, "Nenhum problema nos últimos 90 dias."', async () => {
    await montar(doDia('1010'), { aba: 'problemas', problemas: [] });
    expect(limpo(tela.querySelector('mv-aba-problemas-do-onibus'))).toBe('Nenhum problema nos últimos 90 dias.');
    expect(aba('Problemas').querySelector('.selo')).toBeNull();
  });

  it('CA-4: a rota falha, a aba mostra o erro com "Tentar de novo" e o Resumo continua', async () => {
    await montar(doDia('1009'), { problemas: 'erro' });
    expect(tela.querySelector('h1')!.textContent).toBe('1009');
    expect(aba('Problemas').querySelector('.selo')).toBeNull();

    fixture.componentRef.setInput('aba', 'problemas');
    await atualizar();
    expect(limpo(tela.querySelector('mv-aba-problemas-do-onibus [role=alert] p'))).toBe(
      'Não foi possível carregar os problemas. Verifique sua conexão e tente de novo.',
    );
    tela.querySelector<HTMLButtonElement>('mv-aba-problemas-do-onibus .tentar')!.click();
    await atualizar();
    http.expectOne(`/api/onibus/${doDia('1009').id}/problemas`).flush([OC_0405]);
    await atualizar();
    expect(itens()).toHaveLength(1);
    expect(limpo(aba('Problemas').querySelector('.selo'))).toBe('1 sem resolver');
  });

  it('CA-11: a manutenção e o tráfego também têm a aba Problemas', async () => {
    for (const perfil of ['manutencao', 'trafego']) {
      TestBed.resetTestingModule();
      await montar(doDia('1009'), { perfil, aba: 'problemas', problemas: [OC_0405] });
      expect(limpo(aba('Problemas'))).toBe('Problemas 1 sem resolver');
      expect(itens()).toHaveLength(1);
      responderProblemas(http);
      http.verify();
    }
  });
});

describe('Aba Manutenção da ficha no desenho do design (demanda 037c)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AbaManutencao>;
  let tela: HTMLElement;
  let abrirDialogo: ReturnType<typeof vi.fn>;

  async function montar(perfil: string, dados: { os: ReturnType<typeof os>[]; plano: ReturnType<typeof item>[] }) {
    await TestBed.configureTestingModule({
      imports: [AbaManutencao],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    abrirDialogo = vi.spyOn(TestBed.inject(Dialog), 'open') as unknown as ReturnType<typeof vi.fn>;
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    fixture = TestBed.createComponent(AbaManutencao);
    fixture.componentRef.setInput('onibus', 'o1009');
    fixture.componentRef.setInput('prefixo', '1009');
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/manutencao/onibus/o1009').flush(dados);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const titulos = () => Array.from(tela.querySelectorAll('h3')).map((h) => limpo(h));

  afterEach(() => http.verify());

  it('CA-5: o plano do 1009 com "a cada", a barra e "faltam"; o cartão da OS-0241; "Abrir conserto" abre a "Nova OS"', async () => {
    const plano = ITENS.map((i, n) =>
      item('1009', i, {
        intervaloKm: 15000,
        faltamKm: n === 0 ? -200 : n === 1 ? 800 : 6000,
        situacao: n === 0 ? 'vencida' : n === 1 ? 'proxima' : 'em_dia',
        progresso: n === 0 ? 100 : 60,
      }),
    );
    await montar('manutencao', { os: [OS_0241], plano });
    expect(titulos()).toEqual(['Plano preventivo', 'Consertos abertos', 'Histórico de consertos']);

    const linhas = Array.from(tela.querySelectorAll('.item-do-plano'));
    expect(linhas).toHaveLength(5);
    expect(linhas.every((l) => limpo(l.querySelector('.apoio')) === 'a cada 15.000 km')).toBe(true);
    expect(linhas.every((l) => l.querySelector('[role=progressbar]'))).toBe(true);
    expect(limpo(linhas[0].querySelector('.faltam b'))).toBe('vencida há 200 km');
    expect(linhas[0].querySelector('.preenchido')!.classList).toContain('vencida');
    expect(limpo(linhas[1].querySelector('.faltam b'))).toBe('faltam 800 km');
    expect(linhas[1].querySelector('.preenchido')!.classList).toContain('proxima');
    expect(limpo(linhas[2].querySelector('.faltam b'))).toBe('faltam 6.000 km');
    expect(linhas[2].querySelector('.preenchido')!.classList).toContain('em_dia');

    const cartao = tela.querySelector('.cartao-da-os')!;
    expect(limpo(cartao.querySelector('.numero-da-os'))).toBe('OS-0241');
    expect(limpo(cartao.querySelector('.impede'))).toBe('impede de rodar');
    expect(limpo(cartao.querySelector('.descricao-da-os'))).toBe('Descrição da OS-0241');
    expect(limpo(cartao.querySelector('.oficina'))).toBe('Própria · Edson Pires');
    expect(limpo(cartao)).toContain('Aberto 06/10 05:40 · previsão 07/10 12:00');
    expect(limpo(tela)).toContain('Nenhum conserto registrado ainda.');

    abrirDialogo.mockReturnValue({ closed: { subscribe: () => undefined } } as unknown as ReturnType<Dialog['open']>);
    tela.querySelector<HTMLButtonElement>('.abrir-conserto')!.click();
    expect(limpo(tela.querySelector('.abrir-conserto'))).toBe('Abrir conserto');
    expect(abrirDialogo).toHaveBeenCalledWith(
      PainelDaNovaOs,
      expect.objectContaining({ data: { onibus: { id: 'o1009', prefixo: '1009' } } }),
    );
  });

  it('CA-5: sem previsão, "previsão a definir"', () => {
    expect(diaMesEHora('2026-10-06T08:40:00Z')).toBe('06/10 05:40');
    expect(textoDoACada(item('1009', 'Freios', { medida: 'dias', intervaloKm: null, intervaloDias: 180 }))).toBe(
      'a cada 180 dias',
    );
  });

  it('CA-6: o 1006 com "Nenhum conserto aberto." e o histórico com "R$ 800,00"; cancelada não entra', async () => {
    const semPrevisao = os('OS-0242', '1009', 'aberta', { previsao: null });
    await montar('diretor', {
      os: [semPrevisao, { ...OS_0235, descricao: 'Troca do retrovisor direito.' }, OS_0230],
      plano: [],
    });
    expect(limpo(tela.querySelector('.cartao-da-os'))).toContain('previsão a definir');
    const historico = Array.from(tela.querySelectorAll('.linha-do-historico')).map((l) =>
      Array.from(l.children).map((c) => limpo(c)),
    );
    expect(historico).toEqual([['04/10', 'Troca do retrovisor direito.', 'R$ 800,00']]);
    expect(limpo(tela)).not.toContain('OS-0230');
    expect(tela.querySelector('.abrir-conserto')).not.toBeNull();
    expect(custoTotal({ custoPecas: null, custoMaoObra: null })).toBe('—');
    expect(custoTotal({ custoPecas: 950, custoMaoObra: null })).toBe('R$ 950,00');
  });

  it('CA-6: só a OS concluída do 1006, "Nenhum conserto aberto."', async () => {
    await montar('manutencao', { os: [OS_0235], plano: [] });
    expect(limpo(tela)).toContain('Nenhum conserto aberto.');
    expect(limpo(tela)).toContain('Nenhum item no plano preventivo deste ônibus.');
  });

  it('CA-6: o administrativo e o tráfego não veem "Abrir conserto"', async () => {
    for (const perfil of ['administrativo', 'trafego']) {
      TestBed.resetTestingModule();
      await montar(perfil, { os: [], plano: [] });
      expect(tela.querySelector('.abrir-conserto')).toBeNull();
      http.verify();
    }
  });
});

describe('Aba Documentos, painel e modais no desenho do design (demanda 037c)', () => {
  it('CA-7: a aba Documentos do 1011 com a tabela em grade e o botão grafite "Anexar renovado" na licença', async () => {
    await TestBed.configureTestingModule({
      imports: [AbaDocumentos],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(AbaDocumentos);
    fixture.componentRef.setInput('dono', donoOnibus('o1011', '1011'));
    fixture.componentRef.setInput('ativo', true);
    fixture.componentRef.setInput('podeAlterar', true);
    fixture.componentRef.setInput('estado', 'pronto');
    fixture.componentRef.setInput('aba', ABA_DO_1011);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(Array.from(tela.querySelectorAll('thead th')).map((t) => limpo(t))).toEqual([
      'Documento',
      'Validade',
      'Situação',
      'Arquivo',
      'Ação',
    ]);
    const licenca = Array.from(tela.querySelectorAll('tbody tr')).find((tr) => limpo(tr).includes('Licença'))!;
    const botao = licenca.querySelector('.botao-linha')!;
    expect(limpo(botao)).toBe('Anexar renovado');
    expect(botao.classList).not.toContain('claro');
  });

  it('CA-8: "Novo ônibus" com o título, a barra dos dois passos e "Continuar" cinza enquanto o passo Dados tem erro', async () => {
    await TestBed.configureTestingModule({
      imports: [PainelDoOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: { frota: FROTA_DE_TESTE } },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PainelDoOnibus);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(limpo(tela.querySelector('h2'))).toBe('Novo ônibus');
    expect(Array.from(tela.querySelectorAll('.passos .passo')).map((p) => limpo(p))).toEqual([
      '1. Dados',
      '2. Documentos',
    ]);
    const continuar = Array.from(tela.querySelectorAll('button')).find((b) => limpo(b) === 'Continuar')!;
    expect(continuar.classList).toContain('com-erro');

    const digitar = (rotulo: string, valor: string) => {
      const campo = Array.from(tela.querySelectorAll('label.campo')).find((c) =>
        c.childNodes[0].textContent!.trim().startsWith(rotulo),
      )!;
      const input = campo.querySelector('input')!;
      input.value = valor;
      input.dispatchEvent(new Event('input'));
    };
    digitar('Prefixo', '1019');
    digitar('Placa', 'RTA4C21');
    digitar('Modelo', 'Volare W9 Fly');
    digitar('Ano', '2025');
    digitar('Lugares', '30');
    fixture.detectChanges();
    expect(continuar.classList).not.toContain('com-erro');
    TestBed.inject(HttpTestingController).verify();
  });

  it('CA-9: "Desativar" do 1009 com o aviso da linha 302; o 1010 (Reserva) sem o aviso', async () => {
    const montar = async (onibus: Onibus) => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [ModalDesativar],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: DIALOG_DATA, useValue: onibus },
          { provide: DialogRef, useValue: { close: vi.fn() } },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(ModalDesativar);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    let tela = await montar(doDia('1009'));
    expect(limpo(tela.querySelector('h2'))).toBe('Desativar o ônibus 1009?');
    expect(limpo(tela.querySelector('.sub'))).toBe(
      'Ele sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Ônibus com histórico não é apagado.',
    );
    expect(Array.from(tela.querySelectorAll('.opcao')).map((b) => limpo(b))).toEqual(['Vendido', 'Sucata', 'Devolvido']);
    expect(limpo(tela.querySelector('.aviso'))).toBe(
      'As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala.',
    );
    const desativar = Array.from(tela.querySelectorAll('button')).find((b) => limpo(b) === 'Desativar')!;
    expect(desativar.disabled).toBe(true);

    tela = await montar(doDia('1010'));
    expect(tela.querySelector('.aviso')).toBeNull();
  });
});
