import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FERIAS_DO_RAFAEL, FOLGA_CANCELADA, FOLGA_DO_THIAGO } from './ausencias-de-teste';
import { ModalCancelarAusencia } from './modal-cancelar-ausencia';
import { perguntaDoCancelamento } from './ausencia';

describe('Confirmação "Cancelar a folga" (demanda 034, RN-7)', () => {
  let fixture: ComponentFixture<ModalCancelarAusencia>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar() {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalCancelarAusencia],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DIALOG_DATA,
          useValue: { motorista: { id: 'm-thiago', nome: 'Thiago Santos' }, ausencia: FOLGA_DO_THIAGO },
        },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalCancelarAusencia);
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
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => texto(b) === rotulo)!;

  afterEach(() => http.verify());

  it('CA-6: pede o motivo; sem ele, "Informe o motivo."; com ele, cancela com a versão', async () => {
    await montar();
    expect(texto(tela.querySelector('h2'))).toBe('Cancelar a folga de Thiago Santos em 06/10/2026?');
    expect(botao('Voltar')).toBeDefined();

    botao('Cancelar ausência').click();
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toBe('Informe o motivo.');

    const campo = tela.querySelector('textarea')!;
    campo.value = 'Trocou com Luiz Batista';
    campo.dispatchEvent(new Event('input'));
    await atualizar();
    botao('Cancelar ausência').click();
    const pedido = http.expectOne('/api/motoristas/m-thiago/ausencias/a-thiago/cancelar');
    expect(pedido.request.body).toEqual({ versao: 0, motivo: 'Trocou com Luiz Batista' });
    pedido.flush(FOLGA_CANCELADA);
    expect(fechar).toHaveBeenCalledWith(FOLGA_CANCELADA);
  });

  it('a recusa do servidor fica no modal', async () => {
    await montar();
    const campo = tela.querySelector('textarea')!;
    campo.value = 'Por engano';
    campo.dispatchEvent(new Event('input'));
    botao('Cancelar ausência').click();
    http
      .expectOne('/api/motoristas/m-thiago/ausencias/a-thiago/cancelar')
      .flush({ title: 'Esta ausência já foi cancelada e não pode mais ser alterada.' }, { status: 409, statusText: 'x' });
    await atualizar();
    expect(fechar).not.toHaveBeenCalled();
    expect(texto(tela.querySelector('[role="alert"]'))).toBe(
      'Esta ausência já foi cancelada e não pode mais ser alterada.',
    );
  });

  it('a pergunta das férias leva o período', () => {
    expect(perguntaDoCancelamento(FERIAS_DO_RAFAEL, 'Rafael Freitas')).toBe(
      'Cancelar as férias de Rafael Freitas de 21/09/2026 a 20/10/2026?',
    );
  });
});
