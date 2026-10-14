import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Alertas } from '../alertas/alertas';
import { Alerta } from '../alertas/alertas-api';
import { Relogio } from '../compartilhado/relogio';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { os, sessao } from '../manutencao/os-de-teste';
import { PainelDaOs } from '../manutencao/painel-da-os';
import { SessaoService } from '../nucleo/sessao';
import { PainelDaOcorrencia } from '../ocorrencias/painel-da-ocorrencia';

@Component({ template: '' })
class Vazio {}

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function documento(severidade: Alerta['severidade'], texto: string): Alerta {
  return {
    severidade,
    categoria: 'documento',
    texto,
    prazo: 'vencido há 6 dias',
    validade: '2026-09-30',
    donoTipo: 'veiculo',
    donoId: 'v1011',
    complemento: null,
    detalhe: null,
  };
}

/** O aviso do 1009 em Alertas (016c, RN-16): o detalhe traz o id do aviso. */
const AVISO_1009 = {
  severidade: 'vencido',
  categoria: 'problema',
  texto: 'Quebrou / não liga — ônibus 1009',
  prazo: 'Em andamento · Júlio Ramos (tráfego)',
  validade: null,
  complemento: 'avisado às 05:29',
  donoTipo: 'veiculo',
  donoId: 'v1009',
  detalhe: { pendencia: 'p1009' },
} as unknown as Alerta;

const AR_1003 = {
  ...AVISO_1009,
  severidade: 'atencao',
  texto: 'Ar-condicionado — ônibus 1003',
  prazo: 'Aberta · Oficina',
  detalhe: { pendencia: 'p1003' },
} as unknown as Alerta;

describe('Ligações do aviso nas outras telas (016c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(url: string, perfil = 'diretor') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => new Date('2026-10-06T09:40:00Z') } },
        { provide: AcoesDaOs, useValue: { abrirNova: vi.fn() } },
        provideRouter([
          { path: 'alertas', component: Alertas },
          { path: 'ocorrencias/:id', component: PainelDaOcorrencia },
          { path: 'manutencao/os/:id', component: PainelDaOs },
          { path: '**', component: Vazio },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create(url);
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    await new Promise((fim) => setTimeout(fim, 0));
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('CA-14: a linha do aviso em Vencido, com o chip, o responsável, "avisado às 05:29" e "Ver o aviso"; o chip "problema" filtra', async () => {
    await abrir('/alertas');
    http.expectOne('/api/alertas').flush({
      criticoDias: 15,
      atencaoDias: 30,
      alertas: [documento('vencido', 'Licença de fretamento — ônibus 1011'), AVISO_1009, AR_1003],
    });
    // A situação da conferência de prazos (017b) vem à parte; em dia, sem aviso.
    http.expectOne('/api/prazos/conferencia').flush({
      situacao: 'em_dia',
      concluidaHoje: '2026-10-06T07:30:00Z',
      ultimaConcluida: '2026-10-06T07:30:00Z',
      podeConferir: true,
    });
    await atualizar();

    const chips = Array.from(tela().querySelectorAll('.categorias .chip')).map((c) => limpo(c));
    // 033a, RN-4: a ordem do design atual põe "problema" entre "Todas" e "documento".
    expect(chips.slice(0, 4)).toEqual(['Todas', 'problema', 'documento', 'preventiva']);
    const linha = Array.from(tela().querySelectorAll('.alerta')).find((a) =>
      limpo(a).includes('Quebrou / não liga — ônibus 1009'),
    )!;
    expect(limpo(linha.querySelector('.chip-categoria'))).toBe('problema');
    expect(limpo(linha.querySelector('.dias'))).toBe('Em andamento · Júlio Ramos (tráfego)');
    expect(limpo(linha.querySelector('.data'))).toBe('avisado às 05:29');
    const ver = linha.querySelector<HTMLAnchorElement>('a.ver')!;
    expect(limpo(ver)).toBe('Ver o aviso');
    expect(ver.getAttribute('href')).toBe('/pendencias/p1009');
    expect(
      Array.from(tela().querySelectorAll('.grupo-de-alertas h2')).map((h) => limpo(h)),
    ).toEqual(['Vencido', 'Atenção']);

    Array.from(tela().querySelectorAll<HTMLButtonElement>('.categorias .chip'))
      .find((c) => limpo(c) === 'problema')!
      .click();
    await atualizar();
    expect(Array.from(tela().querySelectorAll('.alerta .texto')).map((t) => limpo(t))).toEqual([
      'Quebrou / não liga — ônibus 1009',
      'Ar-condicionado — ônibus 1003',
    ]);
  });

  it('CA-13: a OC-0405 com o aviso e a OS como links', async () => {
    await abrir('/ocorrencias/oc0405');
    http.expectOne('/api/ocorrencias/oc0405').flush({
      resumo: {
        id: 'oc0405',
        numero: 'OC-0405',
        data: '2026-10-06',
        hora: '05:28',
        tipo: 'quebra',
        gravidade: 'alta',
        status: 'em_tratamento',
        veiculoId: 'v1009',
        veiculo: '1009',
        linha: '302',
        viagemId: 'v007',
        viagem: '007',
        responsavel: 'Júlio Ramos (tráfego)',
      },
      descricao: 'Pane elétrica.',
      viagemDescricao: '007 · linha 302 · 1º ida',
      motoristaId: 'm-vinicius',
      motorista: 'Vinícius Lima',
      os: 'OS-0241',
      osId: 'os0241',
      osStatus: 'em_diagnostico',
      aviso: { id: 'p1009', texto: 'Em andamento · Júlio Ramos (tráfego)' },
      registradaPor: 'motorista (app)',
      historico: [],
    });
    await atualizar();

    const os = tela().querySelector<HTMLAnchorElement>('dd.os a')!;
    expect(limpo(os)).toBe('OS-0241 · em diagnóstico');
    expect(os.getAttribute('href')).toBe('/manutencao/os/os0241');
    const aviso = tela().querySelector<HTMLAnchorElement>('dd.aviso a')!;
    expect(limpo(aviso)).toBe('Em andamento · Júlio Ramos (tráfego)');
    expect(aviso.getAttribute('href')).toBe('/pendencias/p1009');
  });

  it('CA-8 e CA-13: a origem da OS vira link para a ocorrência ou para o aviso', async () => {
    await abrir('/manutencao/os/os-0241');
    http.expectOne('/api/manutencao/os/os-0241').flush(
      os('OS-0241', '1009', 'em_diagnostico', {
        origem: 'ocorrência OC-0405 (quebra em viagem)',
        origemLigada: { tipo: 'ocorrencia', id: 'oc0405', texto: 'Ocorrência OC-0405 (quebra em viagem)' },
      }),
    );
    await atualizar();
    http.match((r) => r.url.startsWith('/api/manutencao/os/os-0241/')).forEach((r) =>
      r.flush({ itens: [], pagina: 0, total: 0, temMais: false }),
    );
    await atualizar();
    const origem = tela().querySelector<HTMLAnchorElement>('dd.origem a')!;
    expect(limpo(origem)).toBe('Ocorrência OC-0405 (quebra em viagem)');
    expect(origem.getAttribute('href')).toBe('/ocorrencias/oc0405');
  });

  it('CA-8: a OS aberta pelo aviso aponta para o aviso', async () => {
    await abrir('/manutencao/os/os-0242');
    http.expectOne('/api/manutencao/os/os-0242').flush(
      os('OS-0242', '1004', 'aberta', {
        origem: 'aviso: quebrou / não liga',
        origemLigada: { tipo: 'aviso', id: 'p1004', texto: 'Aviso: quebrou / não liga' },
      }),
    );
    await atualizar();
    http.match((r) => r.url.startsWith('/api/manutencao/os/os-0242/')).forEach((r) =>
      r.flush({ itens: [], pagina: 0, total: 0, temMais: false }),
    );
    await atualizar();
    const origem = tela().querySelector<HTMLAnchorElement>('dd.origem a')!;
    expect(limpo(origem)).toBe('Aviso: quebrou / não liga');
    expect(origem.getAttribute('href')).toBe('/pendencias/p1004');
  });
});
