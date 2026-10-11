import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Ausencia } from './ausencia';
import { FERIAS_DO_RAFAEL, FOLGA_DO_THIAGO } from './ausencias-de-teste';
import { PainelDaAusencia } from './painel-da-ausencia';

const THIAGO = { id: 'm-thiago', nome: 'Thiago Santos' };
const URL = `/api/motoristas/${THIAGO.id}/ausencias`;
const AVISO =
  'Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05). ' +
  'Depois de salvar, troque o motorista na escala do dia.';

describe('Painel "Registrar ausência" / "Editar ausência" (demanda 034)', () => {
  let fixture: ComponentFixture<PainelDaAusencia>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(ausencia?: Ausencia) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDaAusencia],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: { motorista: THIAGO, ausencia, hoje: '2026-10-06' } },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDaAusencia);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo);
  const campos = () => Array.from(tela.querySelectorAll<HTMLInputElement>('.campo input'));
  const observacao = () => tela.querySelector<HTMLTextAreaElement>('textarea')!;
  const erros = () => Array.from(tela.querySelectorAll('.erro')).map(texto);

  async function digitar(campo: HTMLInputElement | HTMLTextAreaElement, valor: string) {
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    campo.dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function salvar() {
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-2: a folga de um dia já leva o fim; antes de gravar, o aviso das viagens; "Salvar" grava sem trocar nada', async () => {
    await montar();
    expect(texto(tela.querySelector('h2'))).toBe('Registrar ausência');
    expect(texto(tela.querySelector('.dica'))).toBe('Não escreva diagnóstico nem informação de saúde.');

    botao('Folga')!.click();
    await digitar(campos()[0], '06/10/2026');
    expect(campos()[1].value).toBe('06/10/2026');
    http
      .expectOne((r) => r.url === `${URL}/viagens`)
      .flush({ viagens: [{}, {}], texto: AVISO });
    await atualizar();
    expect(texto(tela.querySelector('.viagens'))).toContain(AVISO);
    expect(botao('Salvar')).toBeDefined();

    await salvar();
    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      tipo: 'folga',
      inicio: '2026-10-06',
      fim: '2026-10-06',
      observacao: null,
    });
    pedido.flush(FOLGA_DO_THIAGO);
    expect(fechar).toHaveBeenCalledWith(FOLGA_DO_THIAGO);
  });

  it('CA-7: as mensagens da RN-2 na tela, sem chamar a API', async () => {
    await montar();
    await salvar();
    expect(erros()).toEqual(['Escolha o tipo.', 'Informe o início.', 'Informe o fim.']);

    botao('Afastamento')!.click();
    await digitar(campos()[0], '05/09/2026');
    http.expectOne((r) => r.url === `${URL}/viagens`).flush({ viagens: [], texto: null });
    await digitar(campos()[1], '04/09/2026');
    expect(erros()).toEqual([
      'O início pode ser no máximo 30 dias antes de hoje.',
      'O fim não pode ser antes do início.',
      'Informe o motivo do afastamento.',
    ]);

    await digitar(campos()[0], '07/10/2026');
    await digitar(campos()[1], '08/10/2027');
    expect(erros()).toContain('O período pode ter no máximo 366 dias.');
    expect(texto(tela.querySelector('.aviso'))).toBe('Corrija os campos marcados para continuar.');
  });

  it('CA-6: na ausência em curso só o fim e o motivo mudam; o fim antes de hoje é recusado', async () => {
    await montar(FERIAS_DO_RAFAEL);
    expect(texto(tela.querySelector('h2'))).toBe('Editar ausência');
    expect(campos()[0].readOnly).toBe(true);
    expect(botao('Folga')!.disabled).toBe(true);
    expect(botao('Férias')!.getAttribute('aria-pressed')).toBe('true');

    await digitar(campos()[1], '05/10/2026');
    expect(erros()).toEqual(['O fim não pode ser antes de hoje.']);

    await digitar(campos()[1], '15/10/2026');
    for (const r of http.match((r) => r.url === `${URL}/viagens`)) {
      r.flush({ viagens: [], texto: null });
    }
    await salvar();
    const pedido = http.expectOne(`${URL}/a-rafael`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({
      versao: 0,
      tipo: 'ferias',
      inicio: '2026-09-21',
      fim: '2026-10-15',
      observacao: 'Férias de 21/09 a 20/10/2026',
    });
    pedido.flush({ ...FERIAS_DO_RAFAEL, fim: '2026-10-15', versao: 1 });
    expect(fechar).toHaveBeenCalled();
  });

  it('CA-8 e CA-11: se salvar falha, o painel continua aberto com a mensagem', async () => {
    await montar(FERIAS_DO_RAFAEL);
    await digitar(observacao(), 'Do diretor');
    await salvar();
    http
      .expectOne(`${URL}/a-rafael`)
      .flush(
        { title: 'Esta ausência foi alterada por outra pessoa. Atualize e tente de novo.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    expect(fechar).not.toHaveBeenCalled();
    expect(texto(tela.querySelector('.rodape .aviso'))).toBe(
      'Esta ausência foi alterada por outra pessoa. Atualize e tente de novo.',
    );

    await salvar();
    http.expectOne(`${URL}/a-rafael`).flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('.rodape .aviso'))).toBe(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
  });

  it('CA-7: a recusa do servidor marca o campo (sobreposição vem no título)', async () => {
    await montar();
    botao('Folga')!.click();
    await digitar(campos()[0], '10/10/2026');
    http.expectOne((r) => r.url === `${URL}/viagens`).flush({ viagens: [], texto: null });
    await salvar();
    http
      .expectOne(URL)
      .flush(
        { title: 'Já existe uma ausência nesse período: férias de 21/09/2026 a 20/10/2026.' },
        { status: 422, statusText: 'Unprocessable' },
      );
    await atualizar();
    expect(texto(tela.querySelector('.rodape .aviso'))).toBe(
      'Já existe uma ausência nesse período: férias de 21/09/2026 a 20/10/2026.',
    );
  });
});
