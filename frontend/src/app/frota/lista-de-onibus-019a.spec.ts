import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeOnibus } from './estado-da-lista';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

describe('Lista de ônibus aberta pelo Início (demanda 019a, RN-7)', () => {
  async function montar(situacao: string | null, antes: () => void = () => undefined) {
    await TestBed.configureTestingModule({
      imports: [ListaDeOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(situacao ? { situacao } : {}) },
          },
        },
      ],
    }).compileComponents();
    antes();
    const http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Sr. Lessa' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
      empresas: [],
      contato: null,
    });
    const fixture = TestBed.createComponent(ListaDeOnibus);
    fixture.detectChanges();
    http.expectOne('/api/onibus').flush(FROTA_DO_DIA);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    http.verify();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    const estado = TestBed.inject(EstadoDaListaDeOnibus);
    estado.selecao.set({});
    estado.busca.set('');
    estado.pagina.set(0);
  });

  it('CA-3: ?situacao=parado mostra só o 1011 e o chip "Situação: Parado (documento) ×", trocando o filtro guardado', async () => {
    const tela = await montar('parado', () => {
      const guardado = TestBed.inject(EstadoDaListaDeOnibus);
      guardado.busca.set('1001');
      guardado.selecao.set({ tipo: ['van'] });
      guardado.pagina.set(2);
    });
    const estado = TestBed.inject(EstadoDaListaDeOnibus);

    const prefixos = Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) =>
      td.textContent!.trim(),
    );
    expect(prefixos).toEqual(['1011']);
    const chips = Array.from(tela.querySelectorAll('.filtro-ativo')).map((b) =>
      (b.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(chips).toEqual(['Situação: Parado (documento)×']);
    expect(estado.busca()).toBe('');
    expect(estado.pagina()).toBe(0);
  });

  it('RN-7: valor que não é do filtro Situação é ignorado', async () => {
    const tela = await montar('qualquer');
    expect(tela.querySelectorAll('tbody tr').length).toBeGreaterThan(1);
    expect(tela.querySelectorAll('.filtro-ativo').length).toBe(0);
  });
});
