import { Dialog } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { AbaDocumentos } from './aba-documentos';
import {
  AbaDeDocumentos,
  DocumentoRegistrado,
  LinhaDeDocumento,
  SITUACAO_VAZIA,
} from './documento';
import { ModalDoDocumento } from './modal-do-documento';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T10:00:00-03:00');
  }
}

const ONIBUS = 'b1011';

function linha(parcial: Partial<LinhaDeDocumento>): LinhaDeDocumento {
  return {
    tipoId: 't-crlv',
    tipo: 'CRLV',
    obrigatorio: true,
    aberturaRegistrada: true,
    documentoId: 'd-crlv',
    validade: '2027-04-01',
    situacao: 'EM_DIA',
    diasParaVencer: 177,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

/** As quatro linhas do 1011 no seed (CA-5), mais uma opcional sem data para cobrir os casos. */
const ABA_DO_1011: AbaDeDocumentos = {
  linhas: [
    linha({}),
    linha({
      tipoId: 't-seguro',
      tipo: 'Seguro APP/RC',
      aberturaRegistrada: false,
      documentoId: 'd-seguro',
      validade: '2027-05-15',
      diasParaVencer: 221,
      temArquivo: true,
      arquivoNome: 'apolice-seguro-2027.pdf',
    }),
    linha({
      tipoId: 't-licenca',
      tipo: 'Licença de fretamento',
      aberturaRegistrada: false,
      documentoId: 'd-licenca',
      validade: '2026-09-30',
      situacao: 'VENCIDO',
      diasParaVencer: -6,
    }),
    linha({
      tipoId: 't-afericao',
      tipo: 'Aferição do cronotacógrafo',
      aberturaRegistrada: false,
      documentoId: null,
      validade: null,
      situacao: 'SEM_DATA',
      diasParaVencer: null,
    }),
    linha({
      tipoId: 't-vistoria',
      tipo: 'Vistoria do cliente',
      obrigatorio: false,
      aberturaRegistrada: false,
      documentoId: 'd-vistoria',
      validade: '2026-10-15',
      situacao: 'CRITICO',
      diasParaVencer: 9,
    }),
  ],
  situacao: {
    indisponivel: true,
    vencidos: [{ tipo: 'Licença de fretamento', validade: '2026-09-30' }],
    semData: ['Aferição do cronotacógrafo'],
  },
};

describe('Aba Documentos do ônibus (demanda 011a)', () => {
  let fixture: ComponentFixture<AbaDocumentos>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(
    opcoes: {
      estado?: 'carregando' | 'pronto' | 'erro';
      aba?: AbaDeDocumentos | null;
      ativo?: boolean;
      podeAlterar?: boolean;
    } = {},
  ) {
    await TestBed.configureTestingModule({
      imports: [AbaDocumentos],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AbaDocumentos);
    fixture.componentRef.setInput('onibusId', ONIBUS);
    fixture.componentRef.setInput('prefixo', '1011');
    fixture.componentRef.setInput('ativo', opcoes.ativo ?? true);
    fixture.componentRef.setInput('podeAlterar', opcoes.podeAlterar ?? true);
    fixture.componentRef.setInput('estado', opcoes.estado ?? 'pronto');
    fixture.componentRef.setInput('aba', opcoes.aba === undefined ? ABA_DO_1011 : opcoes.aba);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');
  const linhaDo = (tipo: string) =>
    Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr')).find((tr) =>
      tr.querySelector('.documento')!.textContent!.includes(tipo),
    )!;
  const botoes = () =>
    Array.from(tela.querySelectorAll('tbody button')).map((b) => b.textContent!.trim());

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });

  it('RN-14 e CA-5: colunas, linhas na ordem, validade, chip e nota', async () => {
    await montar();

    expect(
      Array.from(tela.querySelectorAll('thead th')).map((th) => th.textContent!.trim()),
    ).toEqual(['Documento', 'Validade', 'Situação', 'Arquivo', 'Ação']);
    expect(
      Array.from(tela.querySelectorAll('tbody .documento')).map((d) => d.textContent!.trim()),
    ).toEqual([
      'CRLV',
      'Seguro APP/RC',
      'Licença de fretamento',
      'Aferição do cronotacógrafo',
      'Vistoria do cliente (opcional)',
    ]);
    const licenca = linhaDo('Licença');
    expect(licenca.querySelector('.validade')!.textContent!.trim()).toBe('30/09/2026');
    expect(licenca.querySelector('.situacao')!.classList).toContain('vencido');
    expect(licenca.querySelector('.situacao')!.textContent!.trim()).toBe('×vencido há 6 dias');
    expect(linhaDo('Aferição').querySelector('.validade')!.textContent!.trim()).toBe('sem data');
    expect(linhaDo('Aferição').querySelector('.situacao')!.textContent!.trim()).toBe(
      '○sem data — completar',
    );
    expect(linhaDo('Vistoria').querySelector('.situacao')!.textContent!.trim()).toBe(
      '!vence em 9 dias',
    );
    expect(linhaDo('CRLV').querySelector('.situacao')!.textContent!.trim()).toBe('✓em dia');
    expect(texto()).toContain(
      'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o ônibus da escala.',
    );
  });

  it('RN-15: sem arquivo, arquivo comum como link e arquivo protegido sem o nome', async () => {
    await montar({
      aba: {
        ...ABA_DO_1011,
        linhas: ABA_DO_1011.linhas.map((l) => (l.tipo === 'CRLV' ? { ...l, temArquivo: true } : l)),
      },
    });

    expect(linhaDo('Licença').querySelector('.arquivo')!.textContent!.trim()).toBe(
      '▤ nenhum arquivo',
    );
    const link = linhaDo('Seguro').querySelector<HTMLAnchorElement>('a.nome-do-arquivo')!;
    expect(link.textContent!.trim()).toBe('▤ apolice-seguro-2027.pdf');
    expect(link.getAttribute('href')).toBe(`/api/onibus/${ONIBUS}/documentos/d-seguro/arquivo`);
    expect(link.target).toBe('_blank');
    const crlv = linhaDo('CRLV').querySelector('.arquivo')!;
    expect(crlv.textContent).toContain('Arquivo protegido');
    expect(crlv.querySelector('button.abrir')!.getAttribute('title')).toBe(
      'A abertura fica registrada.',
    );
    expect(crlv.querySelector('a')).toBeNull();
  });

  it('RN-18: "Anexar renovado" quando há documento (claro se em dia) e "Informar" quando está sem data', async () => {
    await montar();
    expect(botoes().filter((b) => b !== 'Abrir')).toEqual([
      'Anexar renovado',
      'Anexar renovado',
      'Anexar renovado',
      'Informar',
      'Anexar renovado',
    ]);
    expect(linhaDo('CRLV').querySelector('.botao-linha')!.classList).toContain('claro');
    expect(linhaDo('Licença').querySelector('.botao-linha')!.classList).not.toContain('claro');
  });

  it('CA-23: quem só consulta vê a tabela, mas não "Informar" nem "Anexar renovado"', async () => {
    await montar({ podeAlterar: false });
    expect(tela.querySelectorAll('tbody tr').length).toBe(5);
    expect(tela.querySelectorAll('.botao-linha').length).toBe(0);
    expect(Array.from(tela.querySelectorAll('thead th')).length).toBe(4);
  });

  it('CA-12 e RN-17: ônibus desativado continua com a aba, sem as ações', async () => {
    await montar({ ativo: false });
    expect(linhaDo('Licença').querySelector('.situacao')!.textContent).toContain(
      'vencido há 6 dias',
    );
    expect(tela.querySelectorAll('.botao-linha').length).toBe(0);
  });

  it('CA-8: esqueleto enquanto carrega', async () => {
    await montar({ estado: 'carregando', aba: null });
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);
  });

  it('CA-8: erro com "Tentar de novo"', async () => {
    await montar({ estado: 'erro', aba: null });
    expect(texto()).toContain(
      'Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.',
    );
    const tentou = vi.fn();
    fixture.componentInstance.tentarDeNovo.subscribe(tentou);
    tela.querySelector<HTMLButtonElement>('.estado button')!.click();
    expect(tentou).toHaveBeenCalled();
  });

  it('CA-8: empresa sem tipos ativos de veículo', async () => {
    await montar({ aba: { linhas: [], situacao: SITUACAO_VAZIA } });
    expect(texto()).toContain('Nenhum tipo de documento configurado para ônibus nesta empresa.');
  });

  it('CA-21: abrir arquivo protegido busca o conteúdo e abre numa aba nova', async () => {
    await montar({
      aba: { ...ABA_DO_1011, linhas: [linha({ temArquivo: true })] },
    });
    const janela = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    URL.createObjectURL = vi.fn(() => 'blob:crlv');
    URL.revokeObjectURL = vi.fn();

    tela.querySelector<HTMLButtonElement>('button.abrir')!.click();
    http.expectOne(`/api/onibus/${ONIBUS}/documentos/d-crlv/arquivo`).flush(new Blob(['x']));
    await atualizar();

    expect(janela.location.href).toBe('blob:crlv');
    expect(tela.querySelector('.erro')).toBeNull();
  });

  it('CA-21: se a abertura falha, a linha mostra a mensagem e a aba nova fecha', async () => {
    await montar({
      aba: { ...ABA_DO_1011, linhas: [linha({ temArquivo: true })] },
    });
    const janela = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);

    tela.querySelector<HTMLButtonElement>('button.abrir')!.click();
    http
      .expectOne(`/api/onibus/${ONIBUS}/documentos/d-crlv/arquivo`)
      .flush(new Blob(['{}']), { status: 500, statusText: 'erro' });
    await atualizar();

    expect(janela.close).toHaveBeenCalled();
    expect(tela.querySelector('.erro')!.textContent!.trim()).toBe(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
  });

  it('QA 011a D-1: o link do arquivo comum abre pela API e, se falhar, a linha mostra a mensagem', async () => {
    await montar();
    const janela = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    const link = linhaDo('Seguro').querySelector<HTMLAnchorElement>('a.nome-do-arquivo')!;
    const clique = new MouseEvent('click', { cancelable: true });

    link.dispatchEvent(clique);
    expect(clique.defaultPrevented).toBe(true);
    http
      .expectOne(`/api/onibus/${ONIBUS}/documentos/d-seguro/arquivo`)
      .flush(new Blob(['{}']), { status: 503, statusText: 'indisponível' });
    await atualizar();

    expect(janela.close).toHaveBeenCalled();
    expect(linhaDo('Seguro').querySelector('.erro')!.textContent!.trim()).toBe(
      'Não foi possível abrir o arquivo agora. Tente de novo.',
    );
  });

  it('CA-13: "Anexar renovado" abre o modal com a linha e, ao salvar, avisa e recarrega', async () => {
    await montar();
    const registrado: DocumentoRegistrado = {
      linha: {
        ...ABA_DO_1011.linhas[2],
        validade: '2027-09-30',
        situacao: 'EM_DIA',
        diasParaVencer: 359,
      },
      renovacao: true,
      situacao: SITUACAO_VAZIA,
    };
    const abrir = vi
      .spyOn(TestBed.inject(Dialog), 'open')
      .mockReturnValue({ closed: of(registrado) } as unknown as ReturnType<Dialog['open']>);
    const emitiu = vi.fn();
    fixture.componentInstance.registrado.subscribe(emitiu);

    linhaDo('Licença').querySelector<HTMLButtonElement>('.botao-linha')!.click();
    await atualizar();

    expect(abrir).toHaveBeenCalledWith(
      ModalDoDocumento,
      expect.objectContaining({
        data: {
          onibusId: ONIBUS,
          prefixo: '1011',
          linha: ABA_DO_1011.linhas[2],
          hoje: '2026-10-06',
        },
      }),
    );
    expect(TestBed.inject(AvisosService).atual()!.texto).toBe(
      'Validade de licença de fretamento atualizada para 30/09/2027. O 1011 não está mais parado por documento.',
    );
    expect(emitiu).toHaveBeenCalledWith(registrado);
  });

  it('Cancelar no modal não avisa nem recarrega', async () => {
    await montar();
    vi.spyOn(TestBed.inject(Dialog), 'open').mockReturnValue({
      closed: of(undefined),
    } as unknown as ReturnType<Dialog['open']>);
    const emitiu = vi.fn();
    fixture.componentInstance.registrado.subscribe(emitiu);

    linhaDo('Aferição').querySelector<HTMLButtonElement>('.botao-linha')!.click();
    await atualizar();

    expect(TestBed.inject(AvisosService).atual()).toBeNull();
    expect(emitiu).not.toHaveBeenCalled();
  });
});
