import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { Alertas } from './alertas';
import { Alerta, ConferenciaDePrazos, PainelDeAlertas } from './alertas-api';

@Component({ template: '<h1>Painel</h1>' })
class PainelFalso {}

function linha(
  severidade: Alerta['severidade'],
  texto: string,
  acompanhamento: Alerta['acompanhamento'],
  categoria: Alerta['categoria'] = 'documento',
): Alerta {
  return {
    severidade,
    categoria,
    texto,
    prazo: 'vence em 9 dias',
    validade: '2026-10-15',
    donoTipo: 'veiculo',
    donoId: 'v1003',
    complemento: null,
    detalhe: null,
    acompanhamento,
  };
}

/** Três linhas da massa depois da conferência das 04:30 (017b, CA-6) e uma informada depois, sem chip. */
const PAINEL: PainelDeAlertas = {
  criticoDias: 15,
  atencaoDias: 30,
  alertas: [
    linha('vencido', 'Vistoria municipal (opcional) — ônibus 1007', null),
    linha('critico', 'Seguro APP/RC — ônibus 1003', {
      pendencia: 'pz-seguro',
      status: 'em_andamento',
      rotulo: 'em andamento · Patrícia Moura',
    }),
    linha('atencao', 'CRLV — micro 1014', { pendencia: 'pz-crlv', status: 'aberta', rotulo: 'aberta · Escritório' }),
  ],
};

const EM_DIA: ConferenciaDePrazos = {
  situacao: 'em_dia',
  concluidaHoje: '2026-10-06T07:30:00Z',
  ultimaConcluida: '2026-10-06T07:30:00Z',
  podeConferir: true,
};

const FALHOU: ConferenciaDePrazos = {
  situacao: 'falhou',
  concluidaHoje: null,
  ultimaConcluida: '2026-10-05T07:30:00Z',
  podeConferir: true,
};

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Alertas: pendências de prazo e a conferência (017b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'alertas', component: Alertas },
          { path: 'pendencias/:id', component: PainelFalso },
        ]),
        { provide: AcoesDaOs, useValue: { abrirNova: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create('/alertas');
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const aviso = () => tela().querySelector('.aviso-da-conferencia');
  const linhaDe = (texto: string) =>
    Array.from(tela().querySelectorAll('.alerta')).find((l) => limpo(l.querySelector('.texto')) === texto)!;

  it('CA-6: o chip "aberta · Escritório" ou "em andamento · <pessoa>" abre o painel; sem pendência, sem chip', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne('/api/prazos/conferencia').flush(EM_DIA);
    await atualizar();

    const numeros = Array.from(tela().querySelectorAll('.cartao-resumo .numero')).map((e) => limpo(e));
    expect(numeros).toEqual(['1', '1', '1', '0']);
    const seguro = linhaDe('Seguro APP/RC — ônibus 1003').querySelector<HTMLAnchorElement>('.chip-acompanhamento')!;
    expect(limpo(seguro)).toBe('em andamento · Patrícia Moura');
    expect(seguro.classList).toContain('em-andamento');
    const crlv = linhaDe('CRLV — micro 1014').querySelector('.chip-acompanhamento')!;
    expect(limpo(crlv)).toBe('aberta · Escritório');
    expect(crlv.classList).not.toContain('em-andamento');
    expect(linhaDe('Vistoria municipal (opcional) — ônibus 1007').querySelector('.chip-acompanhamento')).toBeNull();

    seguro.click();
    await atualizar();
    expect(router.url).toBe('/pendencias/pz-seguro');
  });

  it('RN-16: em dia, "Prazos conferidos hoje às 04:30." no quadro e nenhum aviso', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne('/api/prazos/conferencia').flush(EM_DIA);
    await atualizar();
    expect(aviso()).toBeNull();
    expect(limpo(tela().querySelector('.como-funciona .conferida'))).toBe('Prazos conferidos hoje às 04:30.');
  });

  it('CA-8: falhou, o aviso amarelo com a última concluída e "Conferir agora"', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne('/api/prazos/conferencia').flush(FALHOU);
    await atualizar();
    expect(limpo(aviso())).toContain(
      'A conferência de prazos de hoje não terminou. Os alertas desta tela continuam certos, porque são calculados na hora. Podem faltar os responsáveis dos itens novos e o encerramento dos já resolvidos. Última conferência concluída: 05/10/2026, 04:30.',
    );
    expect(limpo(aviso()!.querySelector('button'))).toBe('Conferir agora');
    expect(tela().querySelector('.como-funciona .conferida')).toBeNull();
  });

  it('CA-9: atrasada sem nenhuma concluída, e quem não pode conferir vê o aviso sem o botão', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http
      .expectOne('/api/prazos/conferencia')
      .flush({ situacao: 'atrasada', concluidaHoje: null, ultimaConcluida: null, podeConferir: false });
    await atualizar();
    expect(limpo(aviso())).toContain('Nenhuma conferência concluída ainda.');
    expect(aviso()!.querySelector('button')).toBeNull();
  });

  it('CA-10: "Conferindo…" desabilitado, um pedido só, a mensagem e a tela recarrega', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne('/api/prazos/conferencia').flush(FALHOU);
    await atualizar();

    const botao = aviso()!.querySelector<HTMLButtonElement>('button')!;
    botao.click();
    botao.click();
    await atualizar();
    expect(limpo(botao)).toBe('Conferindo…');
    expect(botao.disabled).toBe(true);
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/prazos/conferencia');
    pedido.flush({ abertas: 2, encerradas: 0, mantidas: 8, mensagem: 'Prazos conferidos: 2 abertos, 0 encerrados.' });
    await atualizar();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne((r) => r.method === 'GET' && r.url === '/api/prazos/conferencia').flush(EM_DIA);
    await atualizar();
    expect(limpo(tela().querySelector('.resultado-da-conferencia'))).toBe('Prazos conferidos: 2 abertos, 0 encerrados.');
    expect(aviso()).toBeNull();
    http.verify();
  });

  it('CA-10 e CA-15: a conferência pedida que falha (ou a rede que cai) pede para tentar de novo', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    http.expectOne('/api/prazos/conferencia').flush(FALHOU);
    await atualizar();

    aviso()!.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    http
      .expectOne((r) => r.method === 'POST' && r.url === '/api/prazos/conferencia')
      .error(new ProgressEvent('error'));
    await atualizar();
    expect(limpo(tela().querySelector('.resultado-da-conferencia'))).toBe(
      'Não foi possível conferir agora. Tente de novo em alguns minutos.',
    );
    expect(limpo(aviso()!.querySelector('button'))).toBe('Conferir agora');
  });

  it('CA-15: com a situação lenta, as linhas aparecem antes; com a situação em erro, nada de aviso', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(PAINEL);
    await atualizar();
    expect(tela().querySelectorAll('.alerta')).toHaveLength(3);
    expect(aviso()).toBeNull();

    http.expectOne('/api/prazos/conferencia').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(tela().querySelectorAll('.alerta')).toHaveLength(3);
    expect(aviso()).toBeNull();
    expect(tela().querySelector('.como-funciona .conferida')).toBeNull();
  });
});
