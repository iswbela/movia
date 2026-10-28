import { Dialog } from '@angular/cdk/dialog';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { GavetaDoAviso, abrirAvisoSobreATela } from './gaveta-do-aviso';
import { PainelDaPendencia } from './painel-da-pendencia';

@Component({ template: '<h1>Tela</h1>' })
class TelaFalsa {}

/** Um diálogo de mentira: o que a gaveta usa do `DialogRef`. */
function refFalsa() {
  const closed = new Subject<void>();
  return {
    closed,
    backdropClick: new Subject<MouseEvent>(),
    keydownEvents: new Subject<KeyboardEvent>(),
    componentInstance: { fechar: vi.fn() },
    close: vi.fn(() => closed.next()),
  };
}

const AVISO_DO_ONIBUS = { id: 'p1', alvo: { tipo: 'veiculo', id: 'o1005', rotulo: 'ônibus 1005' } };
const AVISO_DO_MOTORISTA = { id: 'p2', alvo: { tipo: 'motorista', id: 'm7', rotulo: 'Thiago Santos' } };

describe('Gaveta do aviso (058)', () => {
  let router: Router;
  let location: Location;
  let http: HttpTestingController;
  let abrir: ReturnType<typeof vi.fn>;
  let ref: ReturnType<typeof refFalsa>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideLocationMocks(),
        provideRouter([
          { path: 'inicio', component: TelaFalsa },
          { path: 'alertas', component: TelaFalsa },
          { path: 'onibus/:id', component: TelaFalsa },
          { path: 'operadores/:id', component: TelaFalsa },
          { path: 'pendencias/:id', canActivate: [abrirAvisoSobreATela], children: [] },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    location = TestBed.inject(Location);
    http = TestBed.inject(HttpTestingController);
    ref = refFalsa();
    abrir = vi.spyOn(TestBed.inject(Dialog), 'open').mockReturnValue(ref as never) as unknown as ReturnType<
      typeof vi.fn
    >;
  });

  /** A gaveta carrega o painel sob demanda: espera o `import()` terminar. */
  async function esperarAGaveta() {
    await vi.waitFor(() => expect(abrir).toHaveBeenCalled());
  }

  async function esperarOEndereco(endereco: string) {
    await vi.waitFor(() => expect(location.path()).toBe(endereco));
  }

  it('CA-2/RN-2 e RN-4: um link dentro do Movia abre a gaveta sobre a tela de origem, com o endereço do aviso', async () => {
    await router.navigateByUrl('/onibus/o1005?aba=documentos');
    const navegou = await router.navigateByUrl('/pendencias/p1');

    expect(navegou).toBe(false);
    expect(router.url).toBe('/onibus/o1005?aba=documentos');
    await esperarAGaveta();
    const [componente, config] = abrir.mock.calls[0];
    expect(componente).toBe(PainelDaPendencia);
    expect(config.data).toEqual({ id: 'p1' });
    expect(config.width).toBe('min(560px, 100vw)');
    expect(config.disableClose).toBe(true);
    await esperarOEndereco('/pendencias/p1');
  });

  it('CA-2/RN-2: fechar volta ao endereço da tela de origem, sem navegar de novo', async () => {
    await router.navigateByUrl('/onibus/o1005?aba=documentos');
    await router.navigateByUrl('/pendencias/p1');
    await esperarAGaveta();
    await esperarOEndereco('/pendencias/p1');
    const navegacoes = vi.fn();
    const sub = router.events.subscribe(navegacoes);

    TestBed.inject(GavetaDoAviso).fechar();
    expect(ref.close).toHaveBeenCalled();
    await esperarOEndereco('/onibus/o1005?aba=documentos');
    expect(router.url).toBe('/onibus/o1005?aba=documentos');
    sub.unsubscribe();
  });

  it('CA-7/RN-4: "Voltar" do navegador fecha a gaveta e a tela continua', async () => {
    await router.navigateByUrl('/alertas');
    await router.navigateByUrl('/pendencias/p1');
    await esperarAGaveta();
    await esperarOEndereco('/pendencias/p1');

    location.back();
    await vi.waitFor(() => expect(ref.close).toHaveBeenCalled());
    expect(location.path()).toBe('/alertas');
    expect(router.url).toBe('/alertas');
  });

  it('RN-2: Esc e o véu passam pela gaveta (que não fecha no meio de uma ação); outra tela fecha a gaveta', async () => {
    await router.navigateByUrl('/alertas');
    await router.navigateByUrl('/pendencias/p1');
    await esperarAGaveta();

    ref.keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    ref.backdropClick.next(new MouseEvent('click'));
    expect(ref.componentInstance.fechar).toHaveBeenCalledTimes(2);

    await router.navigateByUrl('/inicio');
    expect(ref.close).toHaveBeenCalled();
    expect(router.url).toBe('/inicio');
  });

  it('CA-5/RN-3: aberto direto, a gaveta abre sobre a ficha do ônibus, na aba "Problemas e consertos"', async () => {
    const navegacao = router.navigateByUrl('/pendencias/p1');
    await vi.waitFor(() => http.expectOne('/api/pendencias/p1').flush(AVISO_DO_ONIBUS));
    await navegacao;
    expect(router.url).toBe('/onibus/o1005?aba=problemas');
    await esperarAGaveta();
    expect(abrir.mock.calls[0][1].data).toEqual({ id: 'p1' });
    await esperarOEndereco('/pendencias/p1');

    TestBed.inject(GavetaDoAviso).fechar();
    await esperarOEndereco('/onibus/o1005?aba=problemas');
  });

  it('CA-5/RN-3: o aviso de motorista abre sobre a ficha do operador', async () => {
    const navegacao = router.navigateByUrl('/pendencias/p2');
    await vi.waitFor(() => http.expectOne('/api/pendencias/p2').flush(AVISO_DO_MOTORISTA));
    await navegacao;
    expect(router.url).toBe('/operadores/m7');
    await esperarAGaveta();
  });

  it('CA-5, CA-10/RN-5: não encontrado ou sem permissão, aberto direto, abre sobre Alertas com a gaveta', async () => {
    const navegacao = router.navigateByUrl('/pendencias/nao-existe');
    await vi.waitFor(() =>
      http
        .expectOne('/api/pendencias/nao-existe')
        .flush({ title: 'Aviso não encontrado.' }, { status: 404, statusText: 'Not Found' }),
    );
    await navegacao;
    expect(router.url).toBe('/alertas');
    await esperarAGaveta();
    expect(abrir.mock.calls[0][1].data).toEqual({ id: 'nao-existe' });
  });

  it('RN-2: com uma gaveta aberta, outro aviso toma o lugar dela e o endereço troca', async () => {
    await router.navigateByUrl('/alertas');
    await router.navigateByUrl('/pendencias/p1');
    await esperarAGaveta();
    await esperarOEndereco('/pendencias/p1');
    const outra = refFalsa();
    abrir.mockReturnValue(outra as never);

    await router.navigateByUrl('/pendencias/p2');
    expect(ref.close).toHaveBeenCalled();
    await vi.waitFor(() => expect(abrir).toHaveBeenCalledTimes(2));
    await esperarOEndereco('/pendencias/p2');

    TestBed.inject(GavetaDoAviso).fechar();
    await esperarOEndereco('/alertas');
  });
});
