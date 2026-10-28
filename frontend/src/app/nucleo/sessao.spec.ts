import { HttpXsrfTokenExtractor, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Sessao, SessaoService } from './sessao';
import { acessoDeTeste } from './permissoes-de-teste';

const DIRETOR: Sessao = {
  usuario: { nome: 'Sr. Lessa' },
  empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
  perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
  empresas: [],
  contato: null,
};

describe('SessaoService.entrar e o token CSRF', () => {
  let token: string | null;
  let http: HttpTestingController;
  let sessao: SessaoService;

  beforeEach(() => {
    token = null;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HttpXsrfTokenExtractor, useValue: { getToken: () => token } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    sessao = TestBed.inject(SessaoService);
  });

  afterEach(() => http.verify());

  it('com o cookie XSRF-TOKEN já recebido, envia o login direto', () => {
    token = 'abc';
    sessao.entrar('diretor@exemplo.com.br', 'segredo', true).subscribe();

    http.expectNone('/api/sessao');
    http.expectOne('/api/sessao/entrar').flush(DIRETOR);
    expect(sessao.sessao()).toEqual(DIRETOR);
  });

  it('sem o cookie (clique antes da leitura inicial), busca o cookie antes de enviar o login', () => {
    sessao.entrar('diretor@exemplo.com.br', 'segredo', false).subscribe();

    http.expectNone('/api/sessao/entrar');
    const leitura = http.expectOne('/api/sessao');
    expect(leitura.request.method).toBe('GET');
    token = 'abc';
    leitura.flush(null, { status: 401, statusText: 'Unauthorized' });

    const login = http.expectOne('/api/sessao/entrar');
    expect(login.request.body).toEqual({
      email: 'diretor@exemplo.com.br',
      senha: 'segredo',
      lembrar: false,
    });
    login.flush(DIRETOR);
    expect(sessao.sessao()).toEqual(DIRETOR);
  });

  it('se a leitura falhar, envia o login mesmo assim e deixa o erro dele para a tela', () => {
    let erro: unknown;
    sessao.entrar('diretor@exemplo.com.br', 'segredo', true).subscribe({ error: (e) => (erro = e) });

    http.expectOne('/api/sessao').error(new ProgressEvent('error'), { status: 0 });
    http.expectOne('/api/sessao/entrar').error(new ProgressEvent('error'), { status: 0 });
    expect(erro).toBeTruthy();
  });
});
