import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SessaoService } from './sessao';
import { sessaoExpirada } from './sessao-expirada';
import { acessoDeTeste } from './permissoes-de-teste';

describe('sessaoExpirada', () => {
  it('CA-24: um 401 depois de entrar leva ao login com o aviso de sessão terminada', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessaoExpirada])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Sr. Lessa' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
      empresas: [],
      contato: null,
    });

    TestBed.inject(HttpClient).get('/api/inicio').subscribe({ error: () => undefined });
    http.expectOne('/api/inicio').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navegar).toHaveBeenCalledWith(['/entrar'], { queryParams: { sessao: 'terminou' } });
    expect(TestBed.inject(SessaoService).sessao()).toBeNull();
    http.verify();
  });
});
