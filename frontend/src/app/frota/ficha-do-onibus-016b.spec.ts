import { Dialog } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { ModalAvisar } from '../pendencias/modal-avisar';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { Onibus, ProblemaQueImpede, textoDoProblema } from './onibus';
import { responderProblemas } from './problemas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const O1014: Onibus = { ...FROTA_DE_TESTE[13], versao: 0 };
const PNEU: ProblemaQueImpede = {
  pendencia: 'p1',
  categoria: 'pneu_furado',
  nomeDaCategoria: 'pneu furado',
  avisadaEm: '2026-10-06T09:40:00Z',
  avisadaPor: 'Sr. Lessa',
  responsavel: 'Oficina',
};

describe('Texto do problema na ficha (016b)', () => {
  it('RN-13: o texto do quadro', () => {
    expect(textoDoProblema(PNEU)).toBe(
      'Não roda: pneu furado, avisado em 06/10/2026 às 06:40 por Sr. Lessa. Quem cuida: Oficina.',
    );
  });
});

describe('Ficha do ônibus com o problema avisado (016b)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedidoDaFicha: TestRequest;

  async function montar(perfil: string, onibus: Onibus) {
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
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    pedidoDaFicha = http.expectOne(`/api/onibus/${onibus.id}`);
    pedidoDaFicha.flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => {
    http
      .match((r) => r.url.endsWith('/documentos'))
      .forEach((r) => r.flush({ linhas: [], situacao: SITUACAO_VAZIA }));
    responderProblemas(http);
    http.verify();
  });

  it('CA-12: "Na oficina", o quadro do aviso e "Ver o aviso"', async () => {
    await montar('diretor', { ...O1014, problema: PNEU });
    expect(tela.querySelector('.situacao')!.textContent).toContain('Na oficina');
    expect(texto()).toContain(
      'Não roda: pneu furado, avisado em 06/10/2026 às 06:40 por Sr. Lessa. Quem cuida: Oficina. Não pode entrar na escala.',
    );
    expect(tela.querySelector('a.ver-o-aviso')!.getAttribute('href')).toBe('/pendencias/p1');
  });

  it('CA-12: na oficina pela OS e pelo aviso, o quadro cita os dois', async () => {
    await montar('diretor', {
      ...O1014,
      problema: { ...PNEU, categoria: 'quebrou', nomeDaCategoria: 'quebrou / não liga' },
      oficina: { os: 'os1', numero: 'OS-0241', status: 'em_diagnostico', previsao: null },
    });
    expect(texto()).toContain(
      'Na oficina pela OS-0241 (em diagnóstico). Não roda: quebrou / não liga',
    );
  });

  it('CA-3 e RN-18: "Reportar um problema" na ficha, mesmo para quem não edita, e o modal com o ônibus', async () => {
    await montar('trafego', O1014);
    const abrir = vi
      .spyOn(TestBed.inject(Dialog), 'open')
      .mockReturnValue({ closed: of(undefined) } as unknown as ReturnType<Dialog['open']>);
    const botao = tela.querySelector<HTMLButtonElement>('button.avisar')!;
    expect(botao.textContent).toContain('Reportar um problema');
    expect(tela.querySelector('button.editar')).toBeNull();
    botao.click();
    await atualizar();
    expect(abrir).toHaveBeenCalledWith(
      ModalAvisar,
      expect.objectContaining({
        data: { alvo: { tipo: 'veiculo', id: O1014.id, rotulo: 'micro 1014' } },
      }),
    );
  });
});
