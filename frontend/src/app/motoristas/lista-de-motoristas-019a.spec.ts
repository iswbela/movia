import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeMotoristas } from './estado-da-lista';
import { ListaDeMotoristas } from './lista-de-motoristas';
import { CARGOS_DE_TESTE, MOTORISTAS_DE_TESTE } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

describe('Lista de motoristas aberta pelo Início (demanda 019a, RN-7)', () => {
  async function montar(situacao: string, antes: () => void = () => undefined) {
    await TestBed.configureTestingModule({
      imports: [ListaDeMotoristas],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ situacao }) } },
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
    const fixture = TestBed.createComponent(ListaDeMotoristas);
    fixture.detectChanges();
    http.expectOne('/api/motoristas').flush(MOTORISTAS_DE_TESTE);
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    http.verify();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    const estado = TestBed.inject(EstadoDaListaDeMotoristas);
    estado.selecao.set({});
    estado.busca.set('');
    estado.pagina.set(0);
  });

  it('CA-3: ?situacao=nao-pode mostra só Rogério Campos e o chip "Situação: Não pode dirigir ×"', async () => {
    const tela = await montar('nao-pode', () =>
      TestBed.inject(EstadoDaListaDeMotoristas).busca.set('Ademir'),
    );

    const nomes = Array.from(tela.querySelectorAll('tbody td.nome')).map((td) =>
      td.textContent!.trim(),
    );
    expect(nomes).toEqual(['Rogério Campos']);
    const chips = Array.from(tela.querySelectorAll('.filtro-ativo')).map((b) =>
      (b.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(chips).toEqual(['Situação: Não pode dirigir×']);
  });

  it('RN-7: ?situacao=pode tira quem não pode dirigir', async () => {
    const tela = await montar('pode');
    const nomes = Array.from(tela.querySelectorAll('tbody td.nome')).map((td) =>
      td.textContent!.trim(),
    );
    expect(nomes).not.toContain('Rogério Campos');
    expect(nomes.length).toBeGreaterThan(0);
  });
});
