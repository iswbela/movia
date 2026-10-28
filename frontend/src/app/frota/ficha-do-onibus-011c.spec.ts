import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { EntradaDoHistorico, Onibus, linhasDaEntrada } from './onibus';
import { responderProblemas } from './problemas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const O1009: Onibus = {
  ...FROTA_DE_TESTE[8],
  versao: 0,
  renavamMascarado: '*******0090',
  chassiMascarado: '9MV********001009',
};

describe('Ficha do ônibus com RENAVAM e chassi (demanda 011c)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(onibus: Onibus) {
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
      perfil: { codigo: 'manutencao', rotulo: 'Manutenção', acessaGestao: true }, ...acessoDeTeste('manutencao'),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/onibus/${onibus.id}`).flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http
      .expectOne(`/api/onibus/${onibus.id}/documentos`)
      .flush({ linhas: [], situacao: SITUACAO_VAZIA });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const dado = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.dados > div'))
      .find((d) => d.querySelector('dt')!.textContent!.trim() === rotulo)!
      .querySelector('dd')!
      .textContent!.replace(/\s+/g, ' ')
      .trim();
  const porNome = (nome: string) =>
    tela.querySelector<HTMLButtonElement>(`button[aria-label="${nome}"]`);

  afterEach(() => {
    responderProblemas(http);
    http.verify();
  });

  it('CA-1: depois de "Km atual", RENAVAM e Chassi mascarados, cada um com "Mostrar"', async () => {
    await montar(O1009);
    const rotulos = Array.from(tela.querySelectorAll('.dados dt')).map((d) =>
      d.textContent!.trim(),
    );
    expect(rotulos.slice(rotulos.indexOf('Km atual'))).toEqual(['Km atual', 'RENAVAM', 'Chassi']);
    expect(dado('RENAVAM')).toBe('*******0090 Mostrar');
    expect(dado('Chassi')).toBe('9MV********001009 Mostrar');
  });

  it('CA-2: "Mostrar" pede o valor ao servidor; "Ocultar" só esconde', async () => {
    await montar(O1009);
    porNome('Mostrar RENAVAM')!.click();
    await atualizar();
    const leitura = http.expectOne(`/api/onibus/${O1009.id}/mostrar/renavam`);
    expect(leitura.request.method).toBe('POST');
    leitura.flush({ valor: '00000010090' });
    await atualizar();
    expect(dado('RENAVAM')).toBe('00000010090 Ocultar');

    porNome('Ocultar RENAVAM')!.click();
    await atualizar();
    http.expectNone(`/api/onibus/${O1009.id}/mostrar/renavam`);
    expect(dado('RENAVAM')).toBe('*******0090 Mostrar');

    porNome('Mostrar chassi')!.click();
    await atualizar();
    http.expectOne(`/api/onibus/${O1009.id}/mostrar/chassi`).flush({ valor: '9MVSEED0000001009' });
    await atualizar();
    expect(dado('Chassi')).toBe('9MVSEED0000001009 Ocultar');
  });

  it('CA-3: se o "Mostrar" falha, o campo continua mascarado e aparece o aviso', async () => {
    await montar(O1009);
    porNome('Mostrar RENAVAM')!.click();
    await atualizar();
    http
      .expectOne(`/api/onibus/${O1009.id}/mostrar/renavam`)
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(dado('RENAVAM')).toContain('*******0090');
    expect(tela.textContent).toContain('Não foi possível mostrar agora. Tente de novo.');
  });

  it('CA-4: sem RENAVAM nem chassi, "—" e nenhum "Mostrar"', async () => {
    await montar({ ...O1009, renavamMascarado: null, chassiMascarado: null });
    expect(dado('RENAVAM')).toBe('—');
    expect(dado('Chassi')).toBe('—');
    expect(porNome('Mostrar RENAVAM')).toBeNull();
  });
});

describe('Histórico do ônibus com o painel (demanda 011c, RN-14)', () => {
  function entrada(parcial: Partial<EntradaDoHistorico>): EntradaDoHistorico {
    return {
      ocorridoEm: '2026-10-06T09:40:00Z',
      autorNome: 'Marcela Bastos',
      autorAdminDoSistema: false,
      operacao: 'alteracao',
      alteracoes: [],
      motivo: null,
      ...parcial,
    };
  }

  it('RENAVAM e chassi aparecem sem valores', () => {
    expect(
      linhasDaEntrada(
        entrada({
          alteracoes: [
            { campo: 'renavam', antes: null, depois: null, sensivel: true },
            { campo: 'chassi', antes: null, depois: null, sensivel: true },
          ],
        }),
      ),
    ).toEqual(['RENAVAM: valor alterado', 'Chassi: valor alterado']);
  });

  it('validade corrigida e arquivo substituído', () => {
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { documento: 'Aferição do cronotacógrafo', acao: 'correcao' },
          alteracoes: [
            { campo: 'validade', antes: '2026-10-28', depois: '2027-10-28', sensivel: false },
          ],
        }),
      ),
    ).toEqual(['Aferição do cronotacógrafo — validade: 28/10/2026 → 28/10/2027']);
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { documento: 'Licença de fretamento', arquivo: 'substituido' },
          alteracoes: [{ campo: 'arquivo', antes: 'a.pdf', depois: 'b.pdf', sensivel: false }],
        }),
      ),
    ).toEqual(['Licença de fretamento — arquivo substituído']);
  });
});
