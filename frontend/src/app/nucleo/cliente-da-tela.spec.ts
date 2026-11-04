import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AvisosService } from '../compartilhado/avisos';
import { CABECALHO_DO_CLIENTE, TROCOU_EM_OUTRA_ABA, clienteDaTela } from './cliente-da-tela';
import { Sessao, SessaoService } from './sessao';

function sessao(id: string): Sessao {
  return {
    usuario: { nome: 'Patrícia Moura' },
    empresa: { id, codigo: id.toUpperCase(), nome: id },
    perfil: { codigo: 'administrativo', rotulo: 'Administrativo', acessaGestao: true },
    empresas: [],
    contato: null,
  };
}

describe('050f RN-7: cliente da tela em cada requisição', () => {
  let http: HttpClient;
  let servidor: HttpTestingController;
  let avisos: AvisosService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([clienteDaTela])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
    avisos = TestBed.inject(AvisosService);
    TestBed.inject(SessaoService).carregar().subscribe();
    servidor.expectOne('/api/sessao').flush(sessao('hml'));
  });

  afterEach(() => avisos.fechar());

  it('informa o cliente que a tela mostra, menos nas chamadas da sessão e nas públicas', () => {
    http.post('/api/pendencias', {}).subscribe();
    expect(servidor.expectOne('/api/pendencias').request.headers.get(CABECALHO_DO_CLIENTE)).toBe('hml');
    http.get('/api/sessao/empresas').subscribe();
    expect(servidor.expectOne('/api/sessao/empresas').request.headers.has(CABECALHO_DO_CLIENTE)).toBe(false);
    http.get('/api/publico/resumos/x').subscribe();
    expect(servidor.expectOne('/api/publico/resumos/x').request.headers.has(CABECALHO_DO_CLIENTE)).toBe(false);
  });

  it('CA-8: o 409 da troca em outra aba mostra o aviso com "Recarregar"', () => {
    http.post('/api/pendencias', {}).subscribe({ error: () => undefined });
    servidor
      .expectOne('/api/pendencias')
      .flush({ title: TROCOU_EM_OUTRA_ABA, outraAba: true }, { status: 409, statusText: 'Conflict' });
    expect(avisos.atual()!.texto).toBe('Você trocou de cliente em outra aba.');
    expect(avisos.atual()!.acao!.rotulo).toBe('Recarregar');
  });

  it('um 409 comum (conflito de edição) não mostra o aviso', () => {
    http.put('/api/onibus/1', {}).subscribe({ error: () => undefined });
    servidor.expectOne('/api/onibus/1').flush({ title: 'Outra pessoa alterou.' }, { status: 409, statusText: 'Conflict' });
    expect(avisos.atual()).toBeNull();
  });

  it('a requisição que saiu antes da troca feita nesta aba não avisa', () => {
    http.get('/api/alertas/total').subscribe({ error: () => undefined });
    const antiga = servidor.expectOne('/api/alertas/total');
    TestBed.inject(SessaoService).escolherEmpresa('evs').subscribe();
    servidor.expectOne('/api/sessao/empresa').flush(sessao('evs'));
    antiga.flush({ title: TROCOU_EM_OUTRA_ABA, outraAba: true }, { status: 409, statusText: 'Conflict' });
    expect(avisos.atual()).toBeNull();
  });
});
