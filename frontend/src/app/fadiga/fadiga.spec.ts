import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { DetalheDoDescanso } from './detalhe-do-descanso';
import { DetalheDoEvento } from './detalhe-do-evento';
import {
  DescansoDaFadiga as Descanso,
  EventoDaFadiga as Evento,
  ListaDeEventos as Lista,
  PontoDaSerie,
  horas,
  posicaoEm,
  textoDaViagem,
  textoDoQuando,
  velocidadeEm,
} from './fadiga-api';
import { ListaDaFadiga } from './lista-da-fadiga';
import { Coordenada, FABRICA_DO_MAPA_DO_TRECHO } from './mapa-do-trecho';

/** 06/10/2026, 06:40 em São Paulo: o relógio da demo. */
const AGORA = new Date('2026-10-06T09:40:00Z');

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' },
    empresas: [],
    contato: null,
  };
}

const VIAGEM_046 = {
  id: 'v46',
  numero: '046',
  linha: '101',
  turno: 'B',
  sentido: 'volta' as const,
  tipo: 'regular' as const,
};

const LISTA: Lista = {
  inicio: '2026-09-30',
  fim: '2026-10-06',
  contagem: { cochilo: 1, celular: 0, bocejo: 0, freada: 1, descanso: 1 },
  itens: [
    {
      chave: 'descanso-m24-2026-10-06',
      id: null,
      tipo: 'descanso',
      gravidade: 'media',
      situacao: 'novo',
      motoristaId: 'm24',
      motorista: 'Paulo Barbosa',
      veiculo: null,
      viagem: {
        id: 'v37',
        numero: '037',
        linha: '402',
        turno: 'ADM',
        sentido: 'volta',
        tipo: 'regular',
      },
      quando: '2026-10-06T21:05:00Z',
      dia: '2026-10-06',
      local: 'Escala do dia',
      evidencias: ['escala'],
    },
    {
      chave: 'f1',
      id: 'f1',
      tipo: 'freada',
      gravidade: 'grave',
      situacao: 'novo',
      motoristaId: 'm24',
      motorista: 'Paulo Barbosa',
      veiculo: '1001',
      viagem: VIAGEM_046,
      quando: '2026-10-06T01:52:40Z',
      dia: null,
      local: 'Av. João César de Oliveira, 2500',
      evidencias: ['cabine', 'frontal', 'mapa', 'velocidade'],
    },
    {
      chave: 'c1',
      id: 'c1',
      tipo: 'cochilo',
      gravidade: 'grave',
      situacao: 'tratado',
      motoristaId: 'm13',
      motorista: 'Caio Barros',
      veiculo: '1013',
      viagem: null,
      quando: '2026-10-04T00:58:30Z',
      dia: null,
      local: 'Trevo da MG-424',
      evidencias: ['cabine'],
    },
  ],
};

function serie(): PontoDaSerie[] {
  const pontos: PontoDaSerie[] = [];
  for (let t = 0; t <= 20; t += 0.5) {
    const v = t < 10 ? 58 : t < 12.1 ? 58 - ((58 - 6) * (t - 10)) / 2.1 : 6;
    pontos.push({ t, v, lat: -19.98 - t * 0.0001, lon: -44.0 + t * 0.0001 });
  }
  return pontos;
}

const FREADA: Evento = {
  id: 'f1',
  tipo: 'freada',
  gravidade: 'grave',
  situacao: 'novo',
  versao: 0,
  motoristaId: 'm24',
  motorista: 'Paulo Barbosa',
  veiculo: '1001',
  viagem: VIAGEM_046,
  quando: '2026-10-06T01:52:40Z',
  local: 'Av. João César de Oliveira, 2500',
  latitude: -19.98,
  longitude: -44.0,
  velocidadeKmh: 58,
  velocidadeFinalKmh: 6,
  duracaoMs: 2100,
  desaceleracaoG: 0.7,
  inicioDoTrecho: '2026-10-06T01:52:30Z',
  noTrecho: 10,
  serie: serie(),
  videos: [
    { id: 'vc', camera: 'cabine', exemplo: true, tipo: null },
    { id: 'vf', camera: 'frontal', exemplo: true, tipo: null },
  ],
  oQueHouve: ['O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,70 g).'],
  tratativa: null,
  historico: [
    { quando: '2026-10-06T01:52:40Z', autor: 'Telemetria', de: null, para: null, texto: null },
  ],
};

const DESCANSO: Descanso = {
  motoristaId: 'm24',
  motorista: 'Paulo Barbosa',
  dia: '2026-10-06',
  minutos: 590,
  minimo: 660,
  curto: true,
  frase:
    'Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00.',
  viagem: {
    id: 'v37',
    numero: '037',
    linha: '402',
    turno: 'ADM',
    sentido: 'volta',
    tipo: 'regular',
  },
  de: '2026-10-06T07:50:00',
  ate: '2026-10-06T17:40:00',
  reguaDe: '2026-10-05T18:05:00',
  reguaAte: '2026-10-06T18:30:00',
  viagens: [
    {
      id: 'a',
      numero: '046',
      linha: '101',
      turno: 'B',
      sentido: 'volta',
      tipo: 'regular',
      inicio: '2026-10-05T22:05:00',
      fim: '2026-10-05T23:20:00',
    },
    {
      id: 'b',
      numero: '017',
      linha: '402',
      turno: 'ADM',
      sentido: 'ida',
      tipo: 'regular',
      inicio: '2026-10-06T07:25:00',
      fim: '2026-10-06T07:50:00',
    },
    {
      id: 'c',
      numero: '037',
      linha: '402',
      turno: 'ADM',
      sentido: 'volta',
      tipo: 'regular',
      inicio: '2026-10-06T18:05:00',
      fim: '2026-10-06T18:30:00',
    },
  ],
};

describe('Textos e contas da Fadiga (demanda 045)', () => {
  it('quando: hoje, ontem ou dd/mm, no horário de Brasília', () => {
    expect(textoDoQuando('2026-10-06T07:31:20Z', AGORA)).toBe('Hoje, 04:31');
    expect(textoDoQuando('2026-10-06T01:52:40Z', AGORA)).toBe('Ontem, 22:52');
    expect(textoDoQuando('2026-10-04T00:58:30Z', AGORA)).toBe('03/10, 21:58');
  });

  it('viagem com linha, turno e sentido; a extra leva a marca', () => {
    expect(textoDaViagem(VIAGEM_046)).toBe('046 · 101 B volta');
    expect(
      textoDaViagem({ ...VIAGEM_046, numero: '053', linha: '402', turno: 'ADM', tipo: 'extra' }),
    ).toBe('053 extra · 402 ADM');
    expect(textoDaViagem(null)).toBe('Sem viagem');
  });

  it('velocidade e posição interpoladas entre os pontos da série', () => {
    const s = serie();
    expect(velocidadeEm(s, 5.25)).toBeCloseTo(58);
    expect(velocidadeEm(s, 30)).toBe(6);
    const [lat, lon] = posicaoEm(s, 0.25)!;
    expect(lat).toBeCloseTo(-19.980025, 6);
    expect(lon).toBeCloseTo(-43.999975, 6);
    expect(posicaoEm([{ t: 0, v: 10, lat: null, lon: null }], 0)).toBeNull();
    expect(horas(590)).toBe('9:50');
  });
});

describe('Fadiga (demanda 045)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let mapas: {
    trajeto: Coordenada[];
    evento: Coordenada | null;
    posicoes: (Coordenada | null)[];
  }[];
  const getContextOriginal = HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    // O jsdom não desenha: os vídeos de exemplo pedem o contexto e recebem nulo.
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof getContextOriginal;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = getContextOriginal;
  });

  async function abrir(url: string, perfil = 'diretor') {
    mapas = [];
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => AGORA } },
        {
          provide: FABRICA_DO_MAPA_DO_TRECHO,
          useValue: (_alvo: HTMLElement, trajeto: Coordenada[], evento: Coordenada | null) => {
            const mapa = { trajeto, evento, posicoes: [] as (Coordenada | null)[] };
            mapas.push(mapa);
            return {
              mover: (p: Coordenada | null) => mapa.posicoes.push(p),
              destruir: () => undefined,
            };
          },
        },
        provideRouter([
          { path: 'fadiga', component: ListaDaFadiga },
          { path: 'fadiga/descanso/:motorista/:dia', component: DetalheDoDescanso },
          { path: 'fadiga/:id', component: DetalheDoEvento },
          { path: 'escala', children: [] },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  function texto(el: Element | null): string {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function botao(rotulo: string): HTMLButtonElement {
    return Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  }

  it('CA-1: a lista mostra os eventos com tipo, motorista, ônibus · viagem, quando e evidência; o tipo filtra pelo endereço', async () => {
    await abrir('/fadiga?periodo=7');
    http.expectOne('/api/fadiga/eventos?periodo=7').flush(LISTA);
    await atualizar();
    const linhas = Array.from(tela.querySelectorAll('tbody tr')).map((tr) => texto(tr));
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toContain('Descanso curto');
    expect(linhas[0]).toContain('Hoje, 18:05');
    expect(linhas[0]).toContain('Na escala');
    expect(linhas[1]).toContain('Freada brusca');
    expect(linhas[1]).toContain('1001 · 046 · 101 B volta');
    expect(linhas[1]).toContain('Ontem, 22:52');
    expect(
      Array.from(tela.querySelectorAll('tbody tr')[1].querySelectorAll('.evidencias span')).map(
        texto,
      ),
    ).toEqual(['Cabine', 'Frontal', 'Mapa', 'Velocidade']);
    expect(linhas[2]).toContain('Tratado');

    tela.querySelectorAll<HTMLButtonElement>('.tipo')[3].click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/fadiga?periodo=7&tipo=freada');
    expect(tela.querySelectorAll('tbody tr')).toHaveLength(1);
    http.expectNone('/api/fadiga/eventos?periodo=7');

    (tela.querySelector('tbody tr') as HTMLElement).click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/fadiga/f1');
    http.expectOne('/api/fadiga/eventos/f1').flush(FREADA);
  });

  it('CA-2: a freada mostra o que houve, o mapa com o trajeto, o gráfico e as duas câmeras de exemplo; a linha do tempo move tudo', async () => {
    await abrir('/fadiga/f1');
    http.expectOne('/api/fadiga/eventos/f1').flush(FREADA);
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Freada brusca · Paulo Barbosa');
    expect(texto(tela.querySelector('.o-que-houve p'))).toBe(FREADA.oQueHouve[0]);
    expect(texto(tela.querySelector('.fatos'))).toContain('Velocidade 58 → 6 km/h');
    expect(tela.querySelectorAll('canvas')).toHaveLength(2);
    expect(Array.from(tela.querySelectorAll('.exemplo')).map(texto)).toEqual([
      'Vídeo de exemplo',
      'Vídeo de exemplo',
    ]);
    expect(texto(tela.querySelector('.grafico text'))).toBe('Freada: 58 → 6 km/h');
    expect(mapas).toHaveLength(1);
    expect(mapas[0].trajeto).toHaveLength(41);
    expect(mapas[0].evento![0]).toBeCloseTo(-19.981, 6);
    // Abre 3 segundos antes do evento.
    expect(texto(tela.querySelector('.tempo'))).toBe('0:07 / 0:20');

    const trilha = tela.querySelector<HTMLInputElement>('#linha-do-tempo')!;
    trilha.value = '12';
    trilha.dispatchEvent(new Event('input'));
    await atualizar();
    expect(texto(tela.querySelector('.tempo'))).toBe('0:12 / 0:20');
    const ultima = mapas[0].posicoes[mapas[0].posicoes.length - 1]!;
    expect(ultima[0]).toBeCloseTo(-19.9812, 6);
  });

  it('RN-7: Reproduzir avança a linha do tempo pelos quadros do navegador e para no fim do trecho', async () => {
    const quadros: FrameRequestCallback[] = [];
    const rafOriginal = window.requestAnimationFrame;
    const cancelarOriginal = window.cancelAnimationFrame;
    window.requestAnimationFrame = (f: FrameRequestCallback) => quadros.push(f);
    window.cancelAnimationFrame = () => undefined;
    try {
      await abrir('/fadiga/f1');
      http.expectOne('/api/fadiga/eventos/f1').flush(FREADA);
      await atualizar();
      tela.querySelector<HTMLButtonElement>('.play')!.click();
      await atualizar();
      expect(tela.querySelector('.play')!.getAttribute('aria-label')).toBe('Pausar');
      const rodar = (agora: number) => quadros.splice(0).forEach((f) => f(agora));
      rodar(1000);
      rodar(3000);
      await atualizar();
      expect(texto(tela.querySelector('.tempo'))).toBe('0:09 / 0:20');
      rodar(30000);
      await atualizar();
      expect(texto(tela.querySelector('.tempo'))).toBe('0:20 / 0:20');
      expect(tela.querySelector('.play')!.getAttribute('aria-label')).toBe('Reproduzir');
    } finally {
      window.requestAnimationFrame = rafOriginal;
      window.cancelAnimationFrame = cancelarOriginal;
    }
  });

  it('CA-4: a tratativa é obrigatória para tratar; o administrativo só vê', async () => {
    await abrir('/fadiga/f1', 'trafego');
    http.expectOne('/api/fadiga/eventos/f1').flush(FREADA);
    await atualizar();
    botao('Marcar como tratado').click();
    const pedido = http.expectOne('/api/fadiga/eventos/f1/situacao');
    expect(pedido.request.body).toEqual({ situacao: 'tratado', texto: '', versao: 0 });
    pedido.flush(
      { erros: { texto: 'Escreva o que foi feito com o motorista.' } },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await atualizar();
    expect(texto(tela.querySelector('.erro'))).toBe('Escreva o que foi feito com o motorista.');

    const campo = tela.querySelector<HTMLTextAreaElement>('#texto-da-tratativa')!;
    campo.value = 'Conversei com o Paulo; folga amanhã.';
    campo.dispatchEvent(new Event('input'));
    botao('Marcar como tratado').click();
    http.expectOne('/api/fadiga/eventos/f1/situacao').flush({
      ...FREADA,
      situacao: 'tratado',
      versao: 1,
      tratativa: 'Conversei com o Paulo; folga amanhã.',
      historico: [
        {
          quando: '2026-10-06T09:45:00Z',
          autor: 'Júlio Ramos',
          de: 'novo',
          para: 'tratado',
          texto: 'Conversei com o Paulo; folga amanhã.',
        },
        ...FREADA.historico,
      ],
    });
    await atualizar();
    expect(texto(tela.querySelector('.selos'))).toContain('Tratado');
    expect(texto(tela.querySelector('.historico li'))).toContain('Novo → Tratado');
    expect(botao('Voltar para análise')).toBeTruthy();
  });

  it('CA-4: o administrativo vê o evento sem os botões de tratativa', async () => {
    await abrir('/fadiga/f1', 'administrativo');
    http.expectOne('/api/fadiga/eventos/f1').flush(FREADA);
    await atualizar();
    expect(tela.querySelector('#texto-da-tratativa')).toBeNull();
    expect(botao('Marcar como tratado')).toBeUndefined();
    expect(texto(tela.querySelector('.lateral'))).toContain('Sem tratativa registrada.');
  });

  it('CA-5: o descanso curto mostra a frase, a régua das 24 horas e o link para a escala', async () => {
    await abrir('/fadiga/descanso/m24/2026-10-06');
    http.expectOne('/api/fadiga/descanso/m24/2026-10-06').flush(DESCANSO);
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Descanso curto · Paulo Barbosa');
    expect(texto(tela.querySelector('.o-que-houve p'))).toBe(DESCANSO.frase);
    expect(tela.querySelectorAll('.regua .viagem')).toHaveLength(3);
    expect(tela.querySelector('.regua .descanso')).not.toBeNull();
    expect(tela.querySelector('a.link')!.getAttribute('href')).toBe('/escala');
    expect(tela.querySelector('#texto-da-tratativa')).toBeNull();
  });

  it('CA-7: a manutenção vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/fadiga', 'manutencao');
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Acesso não autorizado');
    http.expectNone('/api/fadiga/eventos?periodo=hoje');
  });
});
