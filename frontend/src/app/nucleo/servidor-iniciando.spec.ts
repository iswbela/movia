import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  INTERVALO_SERVIDOR_INICIANDO_MS,
  TENTATIVAS_SERVIDOR_INICIANDO,
  servidorIniciando,
} from './servidor-iniciando';

const PAGINA_DA_HOSPEDAGEM = { 'Content-Type': 'text/html; charset=utf-8' };

describe('servidorIniciando', () => {
  let http: HttpTestingController;
  let cliente: HttpClient;

  beforeEach(() => {
    // O timer do rxjs agenda com setInterval.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([servidorIniciando])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cliente = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('com a página "acordando" da hospedagem, repete o login até o backend responder', () => {
    let resposta: unknown;
    cliente
      .post('/api/sessao/entrar', { email: 'a@exemplo.com.br' })
      .subscribe((r) => (resposta = r));

    http.expectOne('/api/sessao/entrar').flush('<html>', {
      status: 502,
      statusText: 'Bad Gateway',
      headers: PAGINA_DA_HOSPEDAGEM,
    });
    http.expectNone('/api/sessao/entrar');
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectOne('/api/sessao/entrar').flush('<html>', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: PAGINA_DA_HOSPEDAGEM,
    });
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    const ultima = http.expectOne('/api/sessao/entrar');
    expect(ultima.request.body).toEqual({ email: 'a@exemplo.com.br' });
    ultima.flush({ ok: true });

    expect(resposta).toEqual({ ok: true });
  });

  it('com o 429 do Render acordando, em texto, repete o login', () => {
    let resposta: unknown;
    cliente
      .post('/api/sessao/entrar', { email: 'a@exemplo.com.br' })
      .subscribe((r) => (resposta = r));

    http.expectOne('/api/sessao/entrar').flush('Too Many Requests', {
      status: 429,
      statusText: 'Too Many Requests',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'x-render-routing': 'hibernate-rate-limited',
      },
    });
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectOne('/api/sessao/entrar').flush({ ok: true });

    expect(resposta).toEqual({ ok: true });
  });

  it('o bloqueio por tentativas, em JSON, chega à tela sem repetir', () => {
    let status = 0;
    cliente.post('/api/sessao/entrar', {}).subscribe({ error: (e) => (status = e.status) });
    http
      .expectOne('/api/sessao/entrar')
      .flush(
        { title: 'Muitas tentativas de entrada.' },
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectNone('/api/sessao/entrar');
    expect(status).toBe(429);
  });

  it('com o tempo da Vercel esgotado, repete a leitura, mas não a gravação', () => {
    const erroDaVercel = {
      status: 502,
      statusText: 'Bad Gateway',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'x-vercel-error': 'ROUTER_EXTERNAL_TARGET_ERROR',
      },
    };
    let sessao: unknown;
    cliente.get('/api/sessao').subscribe((r) => (sessao = r));
    http.expectOne('/api/sessao').flush('An error occurred', erroDaVercel);
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectOne('/api/sessao').flush({ usuario: 'a' });
    expect(sessao).toEqual({ usuario: 'a' });

    let status = 0;
    cliente.post('/api/viagens', {}).subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/viagens').flush('An error occurred', erroDaVercel);
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectNone('/api/viagens');
    expect(status).toBe(502);
  });

  it('erros do próprio backend, em JSON, chegam à tela sem repetir', () => {
    let status = 0;
    cliente.get('/api/sessao').subscribe({ error: (e) => (status = e.status) });
    http
      .expectOne('/api/sessao')
      .flush(
        { title: 'Indisponível' },
        {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
    vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    http.expectNone('/api/sessao');
    expect(status).toBe(503);
  });

  it('desiste depois das tentativas e entrega o erro', () => {
    let status = 0;
    cliente.get('/api/sessao').subscribe({ error: (e) => (status = e.status) });
    for (let i = 0; i <= TENTATIVAS_SERVIDOR_INICIANDO; i++) {
      http.expectOne('/api/sessao').flush('<html>', {
        status: 502,
        statusText: 'Bad Gateway',
        headers: PAGINA_DA_HOSPEDAGEM,
      });
      vi.advanceTimersByTime(INTERVALO_SERVIDOR_INICIANDO_MS);
    }
    http.expectNone('/api/sessao');
    expect(status).toBe(502);
  });
});
