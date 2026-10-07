import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { Inicio } from './inicio';

function sessao(perfil: Sessao['perfil'], contato: string | null = null): Sessao {
  return {
    usuario: { nome: 'Patrícia Moura' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil,
    empresas: [],
    contato,
  };
}

describe('Inicio provisório', () => {
  async function montar(s: Sessao) {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    TestBed.inject(SessaoService).carregar().subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/sessao').flush(s);
    const fixture = TestBed.createComponent(Inicio);
    fixture.detectChanges();
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('CA-32: mostra a empresa, o nome e o rótulo do perfil, sem dado inventado', async () => {
    const texto = await montar(sessao({ codigo: 'administrativo', rotulo: 'Administrativo', acessaGestao: true }));
    expect(texto).toContain('IML · Irmãos Lessa');
    expect(texto).toContain('Patrícia Moura');
    expect(texto).toContain('Administrativo');
    expect(texto).toContain('Início');
    expect(texto).toContain('Sair');
  });

  it('CA-33: perfil sem gestão vê "sem permissão" com quem procurar', async () => {
    const texto = await montar(sessao({ codigo: 'cliente', rotulo: 'Cliente', acessaGestao: false }, 'Sr. Lessa'));
    expect(texto).toContain('Seu perfil não tem acesso a esta área.');
    expect(texto).toContain('Fale com Sr. Lessa.');
  });

  it('CA-34: sem diretor na empresa, indica o suporte Movia', async () => {
    const texto = await montar(sessao({ codigo: 'cliente', rotulo: 'Cliente', acessaGestao: false }, null));
    expect(texto).toContain('Fale com o suporte Movia.');
  });
});
