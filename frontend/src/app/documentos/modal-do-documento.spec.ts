import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LinhaDeDocumento, SITUACAO_VAZIA, donoMotorista, donoOnibus } from './documento';
import { DadosDoModal, ModalDoDocumento } from './modal-do-documento';

const LICENCA_DO_1011: LinhaDeDocumento = {
  tipoId: 't-licenca',
  tipo: 'Licença de fretamento',
  obrigatorio: true,
  aberturaRegistrada: false,
  documentoId: 'd-licenca',
  validade: '2026-09-30',
  situacao: 'VENCIDO',
  diasParaVencer: -6,
  temArquivo: false,
  arquivoNome: null,
};

const CRLV_DO_1009: LinhaDeDocumento = {
  ...LICENCA_DO_1011,
  tipoId: 't-crlv',
  tipo: 'CRLV',
  aberturaRegistrada: true,
  documentoId: 'd-crlv',
  validade: '2027-04-01',
  situacao: 'EM_DIA',
  diasParaVencer: 177,
};

const CRLV_DO_1019: LinhaDeDocumento = {
  ...CRLV_DO_1009,
  documentoId: null,
  validade: null,
  situacao: 'SEM_DATA',
  diasParaVencer: null,
};

describe('Modal do documento (demanda 011a)', () => {
  let fixture: ComponentFixture<ModalDoDocumento>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(
    dados: Partial<DadosDoModal> & { linha: LinhaDeDocumento; prefixo?: string },
  ) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDoDocumento],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DIALOG_DATA,
          useValue: {
            dono: dados.dono ?? donoOnibus('b1', dados.prefixo ?? '1011'),
            hoje: '2026-10-06',
            linha: dados.linha,
            textoDoAlerta: dados.textoDoAlerta,
          },
        },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDoDocumento);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const campo = () => tela.querySelector<HTMLInputElement>('.campo input')!;
  const salvar = () => tela.querySelector<HTMLButtonElement>('button.principal')!;
  const mensagens = () =>
    Array.from(tela.querySelectorAll('.erro')).map((e) =>
      (e.querySelector('.texto') ?? e).textContent!.trim(),
    );

  async function digitar(valor: string) {
    campo().value = valor;
    campo().dispatchEvent(new Event('input'));
    campo().dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function escolher(arquivo: File) {
    const input = tela.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [arquivo], configurable: true });
    input.dispatchEvent(new Event('change'));
    await atualizar();
  }

  function arquivo(nome: string, tipo: string, tamanho: number): File {
    const f = new File(['x'], nome, { type: tipo });
    Object.defineProperty(f, 'size', { value: tamanho });
    return f;
  }

  afterEach(() => http.verify());

  it('CA-13: título e subtítulo da renovação; botão desabilitado até a validade ser aceita', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Anexar documento renovado');
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe(
      'Licença de fretamento do 1011 · validade atual 30/09/2026.',
    );
    expect(tela.querySelector('.campo')!.textContent).toContain('Nova validade');
    expect(salvar().textContent!.trim()).toBe('Salvar e atualizar validade');
    expect(salvar().disabled).toBe(true);
    await digitar('30/09/2027');
    expect(salvar().disabled).toBe(false);
  });

  it('033a CA-3: aberto pela linha de Alertas, mostra o texto da linha e "Salvar e encerrar alerta"', async () => {
    await montar({ linha: LICENCA_DO_1011, textoDoAlerta: 'Licença de fretamento — ônibus 1011' });
    expect(tela.querySelector('.modal')!.classList).toContain('de-alertas');
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Anexar documento renovado');
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe('Licença de fretamento — ônibus 1011');
    expect(tela.querySelector('.area')!.textContent).toContain('Arraste o PDF ou a foto aqui, ou');
    expect(tela.querySelector('.campo')!.textContent).toContain('Nova validade');
    expect(campo().placeholder).toBe('dd/mm/aaaa');
    expect(salvar().textContent!.trim()).toBe('Salvar e encerrar alerta');
  });

  it('033a CA-4: no "sem data" aberto por Alertas, continua "Informar documento" com "Salvar"', async () => {
    await montar({ linha: CRLV_DO_1019, prefixo: '1019', textoDoAlerta: 'CRLV — ônibus 1019' });
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Informar documento');
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe('CRLV do 1019 · ainda sem validade.');
    expect(salvar().textContent!.trim()).toBe('Salvar');
  });

  it('CA-15: título e subtítulo do informar', async () => {
    await montar({ linha: CRLV_DO_1019, prefixo: '1019' });
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Informar documento');
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe(
      'CRLV do 1019 · ainda sem validade.',
    );
    expect(salvar().textContent!.trim()).toBe('Salvar');
  });

  it('CA-16: mensagens da validade, com o botão desabilitado', async () => {
    await montar({ linha: CRLV_DO_1009, prefixo: '1009' });
    const casos: [string, string][] = [
      ['31/02/2027', 'Informe uma data válida (dd/mm/aaaa)'],
      ['2027-04-02', 'Informe uma data válida (dd/mm/aaaa)'],
      ['06/10/2026', 'A nova validade precisa ser depois de hoje (06/10/2026).'],
      ['01/04/2027', 'A nova validade precisa ser depois da validade atual (01/04/2027).'],
      ['01/04/2037', 'A validade pode ser no máximo 06/10/2036.'],
    ];
    for (const [valor, mensagem] of casos) {
      await digitar(valor);
      expect(mensagens()).toContain(mensagem);
      expect(salvar().disabled).toBe(true);
    }
    await digitar('02/04/2027');
    expect(mensagens()).toEqual([]);
    expect(salvar().disabled).toBe(false);
  });

  it('RN-20: no informar, data antes de 2000 é recusada; data passada é aceita com o aviso', async () => {
    await montar({ linha: CRLV_DO_1019, prefixo: '1019' });
    await digitar('31/12/1999');
    expect(mensagens()).toContain('A validade precisa ser a partir de 01/01/2000.');
    await digitar('01/09/2026');
    expect(mensagens()).toEqual([]);
    expect(tela.querySelector('.aviso')!.textContent!.trim()).toBe(
      'Essa validade já passou: o 1019 vai ficar parado por documento.',
    );
    expect(salvar().disabled).toBe(false);
  });

  it('a mensagem só aparece depois de sair do campo ou com a data completa', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    campo().value = '3/09';
    campo().dispatchEvent(new Event('input'));
    await atualizar();
    expect(mensagens()).toEqual([]);
    campo().dispatchEvent(new Event('blur'));
    await atualizar();
    expect(mensagens()).toContain('Informe uma data válida (dd/mm/aaaa)');
  });

  it('CA-17: arquivo de tipo não aceito e arquivo grande demais', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    await escolher(arquivo('planilha.xlsx', 'application/vnd.ms-excel', 1000));
    expect(mensagens()).toContain('Envie um PDF ou uma foto (JPG ou PNG).');
    expect(salvar().disabled).toBe(true);

    await escolher(arquivo('licenca.pdf', 'application/pdf', 11 * 1024 * 1024));
    expect(mensagens()).toContain('O arquivo passa de 10 MB. Envie um arquivo menor.');
    expect(salvar().disabled).toBe(true);

    await escolher(arquivo('licenca-1011.pdf', 'application/pdf', 300 * 1024));
    expect(mensagens()).toEqual([]);
    expect(tela.querySelector('.area .nome')!.textContent!.trim()).toBe('✓ licenca-1011.pdf');
    expect(tela.textContent).toContain('Trocar arquivo');
  });

  it('CA-13: envia tipo, documento atual, validade e arquivo; fecha com o resultado', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    await escolher(arquivo('licenca-1011.pdf', 'application/pdf', 300 * 1024));
    salvar().click();

    const pedido = http.expectOne('/api/onibus/b1/documentos');
    expect(pedido.request.method).toBe('POST');
    const corpo = pedido.request.body as FormData;
    expect(corpo.get('tipoId')).toBe('t-licenca');
    expect(corpo.get('documentoAtual')).toBe('d-licenca');
    expect(corpo.get('validade')).toBe('2027-09-30');
    expect((corpo.get('arquivo') as File).name).toBe('licenca-1011.pdf');
    const resultado = { linha: LICENCA_DO_1011, renovacao: true, situacao: SITUACAO_VAZIA };
    pedido.flush(resultado);
    expect(fechar).toHaveBeenCalledWith(resultado);
  });

  it('CA-15: informar sem arquivo não manda documento atual nem arquivo', async () => {
    await montar({ linha: CRLV_DO_1019, prefixo: '1019' });
    await digitar('10/03/2027');
    salvar().click();
    const corpo = http.expectOne('/api/onibus/b1/documentos').request.body as FormData;
    expect(corpo.has('documentoAtual')).toBe(false);
    expect(corpo.has('arquivo')).toBe(false);
  });

  it('CA-18: dois cliques mandam uma requisição só, com "Salvando…"', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    salvar().click();
    salvar().click();
    await atualizar();
    expect(salvar().textContent!.trim()).toBe('Salvando…');
    expect(salvar().disabled).toBe(true);
    http
      .expectOne('/api/onibus/b1/documentos')
      .flush({ linha: LICENCA_DO_1011, renovacao: true, situacao: SITUACAO_VAZIA });
  });

  it('CA-18: rede ou storage fora do ar mantém o modal com a data e o arquivo', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    await escolher(arquivo('licenca-1011.pdf', 'application/pdf', 300 * 1024));
    salvar().click();
    http
      .expectOne('/api/onibus/b1/documentos')
      .flush(
        { title: 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.' },
        { status: 503, statusText: 'indisponível' },
      );
    await atualizar();

    expect(fechar).not.toHaveBeenCalled();
    expect(tela.querySelector('.falha')!.textContent!.trim()).toBe(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
    expect(campo().value).toBe('30/09/2027');
    expect(tela.querySelector('.area .nome')!.textContent).toContain('licenca-1011.pdf');
    expect(salvar().disabled).toBe(false);
  });

  it('CA-19: renovação simultânea mostra a mensagem do servidor', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    salvar().click();
    const mensagem =
      'Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';
    http
      .expectOne('/api/onibus/b1/documentos')
      .flush({ title: mensagem }, { status: 409, statusText: 'conflito' });
    await atualizar();
    expect(tela.querySelector('.falha')!.textContent!.trim()).toBe(mensagem);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('RN-23: erro 422 do servidor aparece no campo', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    await escolher(arquivo('falso.pdf', 'application/pdf', 100));
    salvar().click();
    http
      .expectOne('/api/onibus/b1/documentos')
      .flush(
        { title: 'Dados inválidos', erros: { arquivo: 'Envie um PDF ou uma foto (JPG ou PNG).' } },
        { status: 422, statusText: 'inválido' },
      );
    await atualizar();
    expect(mensagens()).toContain('Envie um PDF ou uma foto (JPG ou PNG).');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('QA 011a D-2: arquivo recusado não impede salvar só a validade', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await digitar('30/09/2027');
    await escolher(arquivo('planilha.xlsx', 'application/vnd.ms-excel', 1000));
    expect(salvar().disabled).toBe(true);

    Array.from(tela.querySelectorAll<HTMLButtonElement>('button.link'))
      .find((b) => b.textContent!.trim() === 'Continuar sem arquivo')!
      .click();
    await atualizar();
    expect(mensagens()).toEqual([]);
    expect(salvar().disabled).toBe(false);

    salvar().click();
    const corpo = http.expectOne('/api/onibus/b1/documentos').request.body as FormData;
    expect(corpo.has('arquivo')).toBe(false);
  });

  it('QA 011a D-2: "Remover arquivo" tira o arquivo escolhido', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    await escolher(arquivo('licenca-1011.pdf', 'application/pdf', 300 * 1024));
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button.link'))
      .find((b) => b.textContent!.trim() === 'Remover arquivo')!
      .click();
    await atualizar();
    expect(tela.querySelector('.area .nome')).toBeNull();
    expect(tela.textContent).toContain('escolha um arquivo');
  });

  it('QA 011a D-3: enquanto salva, Esc, clique fora e "Cancelar" não fecham', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    const dialogo = TestBed.inject(DialogRef);
    await digitar('30/09/2027');
    salvar().click();
    await atualizar();
    expect(dialogo.disableClose).toBe(true);
    expect(tela.querySelector<HTMLButtonElement>('button.secundario')!.disabled).toBe(true);

    http
      .expectOne('/api/onibus/b1/documentos')
      .flush({ title: 'Não foi possível salvar.' }, { status: 503, statusText: 'indisponível' });
    await atualizar();
    expect(dialogo.disableClose).toBe(false);
    expect(tela.querySelector<HTMLButtonElement>('button.secundario')!.disabled).toBe(false);
  });

  it('011b CA-9 e CA-11: subtítulos e aviso do motorista; envia para a rota do motorista', async () => {
    await montar({
      linha: {
        ...LICENCA_DO_1011,
        tipo: 'CNH',
        documentoId: null,
        validade: null,
        situacao: 'SEM_DATA',
      },
      dono: donoMotorista('m3', 'Lívia Moreira'),
    });
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe(
      'CNH de Lívia Moreira · ainda sem validade.',
    );
    await digitar('01/10/2026');
    expect(tela.querySelector('.aviso')!.textContent!.trim()).toBe(
      'Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”.',
    );
    salvar().click();
    http
      .expectOne('/api/motoristas/m3/documentos')
      .flush({ linha: LICENCA_DO_1011, renovacao: false, situacao: SITUACAO_VAZIA });
  });

  it('011b CA-9: subtítulo da renovação do exame', async () => {
    await montar({
      linha: { ...LICENCA_DO_1011, tipo: 'Exame toxicológico', validade: '2026-10-05' },
      dono: donoMotorista('m1', 'Rogério Campos'),
    });
    expect(tela.querySelector('.sub')!.textContent!.trim()).toBe(
      'Exame toxicológico de Rogério Campos · validade atual 05/10/2026.',
    );
  });

  it('"Cancelar" fecha sem resultado', async () => {
    await montar({ linha: LICENCA_DO_1011 });
    tela.querySelector<HTMLButtonElement>('button.secundario')!.click();
    expect(fechar).toHaveBeenCalledWith();
  });
});
