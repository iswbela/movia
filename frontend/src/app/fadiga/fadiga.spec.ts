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
  ItemDaFadiga as Item,
  ListaDeEventos as Lista,
  PontoDaSerie,
  horas,
  metrosNoEvento,
  paraTratar,
  pedacosDaFrase,
  posicaoEm,
  rotuloDoDia,
  textoDaViagem,
  textoDoQuando,
  textoDoTempo,
  textoDosOutros,
  velocidadeEm,
} from './fadiga-api';
import { ListaDaFadiga } from './lista-da-fadiga';
import { Coordenada, FABRICA_DO_MAPA_DO_TRECHO } from './mapa-do-trecho';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 06/10/2026, 06:40 em São Paulo: o relógio da demo. */
const AGORA = new Date('2026-10-06T09:40:00Z');

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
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
const VIAGEM_047 = { ...VIAGEM_046, id: 'v47', numero: '047' };

function item(dados: Partial<Item> & Pick<Item, 'chave' | 'tipo' | 'quando'>): Item {
  return {
    id: dados.chave,
    gravidade: 'grave',
    situacao: 'novo',
    motoristaId: null,
    motorista: null,
    veiculo: null,
    viagem: null,
    dia: null,
    local: null,
    evidencias: ['cabine', 'velocidade'],
    resumo: null,
    ...dados,
  };
}

const DESCANSO_NA_LISTA = item({
  chave: 'descanso-m24-2026-10-06',
  id: null,
  tipo: 'descanso',
  gravidade: 'media',
  motoristaId: 'm24',
  motorista: 'Paulo Barbosa',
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
  resumo: 'Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00.',
});
const ROBSON = item({
  chave: 'r1',
  tipo: 'freada',
  gravidade: 'leve',
  motoristaId: 'm9',
  motorista: 'Robson Bittencourt',
  veiculo: '1014',
  viagem: { ...VIAGEM_046, id: 'v1', numero: '001', sentido: 'ida' },
  quando: '2026-10-06T07:31:20Z',
  local: 'Trevo da MG-424',
  evidencias: ['cabine', 'frontal', 'mapa', 'velocidade'],
  resumo: 'O ônibus foi de 46 para 30 km/h em 1,6 segundos (0,28 g).',
});
const PAULO = item({
  chave: 'f1',
  tipo: 'freada',
  motoristaId: 'm24',
  motorista: 'Paulo Barbosa',
  veiculo: '1001',
  viagem: VIAGEM_046,
  quando: '2026-10-06T01:52:40Z',
  local: 'Av. João César de Oliveira, 2500',
  evidencias: ['cabine', 'frontal', 'mapa', 'velocidade'],
  resumo: 'O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g).',
});
const REGINALDO_COCHILO = item({
  chave: 'c2',
  tipo: 'cochilo',
  motoristaId: 'm5',
  motorista: 'Reginaldo Tavares',
  veiculo: '1002',
  viagem: VIAGEM_047,
  quando: '2026-10-06T01:41:05Z',
  local: 'BR-040, perto do Trevo de Ouro Preto',
  resumo: 'Olhos fechados por 2,4 segundos a 61 km/h.',
});
const REGINALDO_BOCEJO = item({
  chave: 'b1',
  tipo: 'bocejo',
  gravidade: 'leve',
  motoristaId: 'm5',
  motorista: 'Reginaldo Tavares',
  veiculo: '1002',
  viagem: VIAGEM_047,
  quando: '2026-10-06T01:36:30Z',
  local: 'Praça do Cardoso',
  resumo: 'Bocejos repetidos em 4,0 segundos a 64 km/h.',
});
const CAIO = item({
  chave: 'c1',
  tipo: 'cochilo',
  situacao: 'tratado',
  motoristaId: 'm13',
  motorista: 'Caio Barros',
  veiculo: '1013',
  quando: '2026-10-04T00:58:30Z',
  local: 'Trevo da MG-424',
  evidencias: ['cabine'],
});

const LISTA: Lista = {
  inicio: '2026-09-30',
  fim: '2026-10-06',
  contagem: { cochilo: 2, celular: 0, bocejo: 1, freada: 2, descanso: 1 },
  itens: [DESCANSO_NA_LISTA, ROBSON, PAULO, REGINALDO_COCHILO, REGINALDO_BOCEJO, CAIO],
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

const COCHILO: Evento = {
  ...FREADA,
  id: 'c2',
  tipo: 'cochilo',
  motoristaId: 'm5',
  motorista: 'Reginaldo Tavares',
  veiculo: '1002',
  viagem: VIAGEM_047,
  quando: '2026-10-06T01:41:05Z',
  latitude: null,
  longitude: null,
  velocidadeKmh: 61,
  velocidadeFinalKmh: null,
  duracaoMs: 2400,
  desaceleracaoG: null,
  serie: serie().map((p) => ({ ...p, v: 61, lat: null, lon: null })),
  videos: [{ id: 'vc', camera: 'cabine', exemplo: true, tipo: null }],
  oQueHouve: [
    'A câmera da cabine detectou os olhos fechados por 2,4 segundos a 61 km/h.',
    'É o 2º alerta dele nesta viagem.',
  ],
  historico: [
    {
      quando: '2026-10-06T01:41:05Z',
      autor: 'Câmera da cabine',
      de: null,
      para: null,
      texto: null,
    },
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
      id: 'v37',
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

describe('Textos e contas da Fadiga (demandas 045 e 045c)', () => {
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

  it('045c RN-3 e RN-4: para tratar do mais grave ao mais leve, com os novos da mesma viagem juntos', () => {
    const grupos = paraTratar(LISTA.itens);
    expect(grupos.map((g) => g.principal.chave)).toEqual(['f1', 'c2', 'r1']);
    expect(grupos[1].outros.map((o) => o.chave)).toEqual(['b1']);
    expect(textoDosOutros(grupos[1].outros)).toBe(
      'É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36.',
    );
  });

  it('045c: o dia da lista, o tempo do player, a frase com os números e os metros de olhos fechados', () => {
    expect(rotuloDoDia('2026-10-06', AGORA)).toBe('Hoje · terça, 06/10');
    expect(rotuloDoDia('2026-10-05', AGORA)).toBe('Ontem · segunda, 05/10');
    expect(rotuloDoDia('2026-10-03', AGORA)).toBe('Sábado, 03/10');
    expect(textoDoTempo(7, 20)).toBe('00:07,0 de 00:20,0');
    expect(metrosNoEvento(61, 2400)).toBe(41);
    expect(
      pedacosDaFrase(FREADA.oQueHouve[0], 'freada')
        .filter((p) => p.forte)
        .map((p) => [p.texto, p.alerta]),
    ).toEqual([
      ['58', false],
      ['6 km/h', false],
      ['2,1 segundos', false],
      ['0,70 g', true],
    ]);
  });
});

describe('Fadiga (demandas 045 e 045c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let mapas: {
    trajeto: Coordenada[];
    evento: Coordenada | null;
    trechoDoEvento: Coordenada[];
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
          useValue: (
            _alvo: HTMLElement,
            trajeto: Coordenada[],
            evento: Coordenada | null,
            _rotulo: string,
            trechoDoEvento: Coordenada[] = [],
          ) => {
            const mapa = { trajeto, evento, trechoDoEvento, posicoes: [] as (Coordenada | null)[] };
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

  /** O texto de cada pedaço, separado por espaço (os blocos ficam lado a lado na tela). */
  function blocos(el: Element | null): string {
    const pedacos: string[] = [];
    const andar = document.createTreeWalker(
      el ?? document.createElement('i'),
      NodeFilter.SHOW_TEXT,
    );
    while (andar.nextNode()) {
      const t = texto({ textContent: andar.currentNode.textContent } as Element);
      if (t) {
        pedacos.push(t);
      }
    }
    return pedacos.join(' ');
  }

  function botao(rotulo: string): HTMLButtonElement {
    return Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  }

  /** O detalhe pede o evento e a lista dos 7 dias (próximo, outros sinais e "Nesta viagem"). */
  async function abrirEvento(evento: Evento, perfil = 'diretor') {
    await abrir(`/fadiga/${evento.id}`, perfil);
    http.expectOne(`/api/fadiga/eventos/${evento.id}`).flush(evento);
    http.expectOne('/api/fadiga/eventos?periodo=7').flush(LISTA);
    await atualizar();
  }

  it('045c CA-1 a CA-4: o resumo pela situação, "Para tratar agora", o descanso à parte e todos os eventos por dia', async () => {
    await abrir('/fadiga?periodo=7');
    http.expectOne('/api/fadiga/eventos?periodo=7').flush(LISTA);
    await atualizar();

    const resumo = Array.from(tela.querySelectorAll('.cartao-do-resumo')).map(blocos);
    expect(resumo).toEqual([
      'Para tratar 4 2 graves entre eles',
      'Em análise 0 Alguém já está olhando',
      'Tratados 1 Com tratativa ou falso alarme',
      'Descanso curto 1 Resolve-se trocando o motorista na escala',
    ]);

    const novos = Array.from(tela.querySelectorAll('.linhas-para-tratar > li')).map(texto);
    expect(novos).toHaveLength(3);
    expect(novos[0]).toContain('Freada brusca · Paulo Barbosa');
    expect(novos[0]).toContain('O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g).');
    expect(novos[0]).toContain('Ontem, 22:52 · ônibus 1001 · volta 046');
    expect(novos[0]).toContain('Ver vídeo e mapa');
    expect(novos[1]).toContain('Cochilo ao volante · Reginaldo Tavares');
    expect(novos[1]).toContain('É o 2º alerta dele nesta viagem: bocejos repetidos às 22:36.');
    expect(novos[2]).toContain('Freada brusca · Robson Bittencourt');
    expect(texto(tela.querySelector('.para-tratar.descanso'))).toContain(
      'Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00.',
    );
    expect(texto(tela.querySelector('.para-tratar.descanso'))).toContain('Na escala de hoje');

    expect(Array.from(tela.querySelectorAll('h3.dia')).map(texto)).toEqual([
      'Hoje · terça, 06/10',
      'Ontem · segunda, 05/10',
      'Sábado, 03/10',
    ]);
    expect(tela.querySelectorAll('a.linha.evento')).toHaveLength(6);
    expect(tela.querySelectorAll('a.linha.evento.calmo')).toHaveLength(1);

    (tela.querySelectorAll('.cartao-do-resumo')[2] as HTMLButtonElement).click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/fadiga?periodo=7&situacao=tratado');
    expect(tela.querySelectorAll('a.linha.evento')).toHaveLength(1);
    expect(texto(tela.querySelector('.chip.ativo'))).toBe('Só tratados');

    botao('Só tratados').click();
    await atualizar();
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.chips .chip'))
      .find((b) => blocos(b) === 'Freada 2')!
      .click();
    await atualizar();
    expect(TestBed.inject(Router).url).toBe('/fadiga?periodo=7&tipo=freada');
    expect(tela.querySelectorAll('a.linha.evento')).toHaveLength(2);
    http.expectNone('/api/fadiga/eventos?periodo=7');
  });

  it('045c CA-2: sem nenhum novo, "Para tratar agora" diz que não há nada', async () => {
    await abrir('/fadiga');
    http.expectOne('/api/fadiga/eventos?periodo=hoje').flush({ ...LISTA, itens: [CAIO] });
    await atualizar();
    expect(texto(tela.querySelector('.nada'))).toBe('Nada novo para tratar no período.');
    expect(tela.querySelector('.para-tratar.descanso')).toBeNull();
  });

  it('045c CA-5: a freada mostra a frase em destaque, a régua de g, o player com o mapa e o próximo para tratar', async () => {
    await abrirEvento(FREADA);
    expect(texto(tela.querySelector('h1'))).toBe('Freada brusca · Paulo Barbosa');
    expect(texto(tela.querySelector('.o-que-houve .principal'))).toBe(FREADA.oQueHouve[0]);
    expect(texto(tela.querySelector('.o-que-houve .principal b.alerta'))).toBe('0,70 g');
    expect(tela.querySelector<HTMLElement>('.regua-de-g .marcador')!.style.left).toBe('70%');
    expect(blocos(tela.querySelector('.fatos'))).toContain('Velocidade 58 → 6 km/h');
    expect(blocos(tela.querySelector('.fatos'))).toContain('Quando Ontem, 22:52:40');
    expect(blocos(tela.querySelector('.fatos'))).toContain('Viagem Volta 046 · linha 101 B');
    expect(tela.querySelectorAll('canvas')).toHaveLength(2);
    expect(Array.from(tela.querySelectorAll('.exemplo')).map(texto)).toEqual([
      'Vídeo de exemplo',
      'Vídeo de exemplo',
    ]);
    expect(texto(tela.querySelector('.rotulo-da-faixa'))).toBe('Freada · 2,1 s');
    expect(mapas).toHaveLength(1);
    expect(mapas[0].trajeto).toHaveLength(41);
    expect(mapas[0].trechoDoEvento.length).toBeGreaterThan(1);
    // Abre 3 segundos antes do evento.
    expect(texto(tela.querySelector('.tempo'))).toBe('00:07,0 de 00:20,0');
    expect(tela.querySelector('.etiqueta-do-evento')).toBeNull();

    const trilha = tela.querySelector<HTMLInputElement>('#linha-do-tempo')!;
    expect(trilha.getAttribute('aria-valuetext')).toBe('00:07,0 de 00:20,0');
    trilha.value = '11';
    trilha.dispatchEvent(new Event('input'));
    await atualizar();
    expect(texto(tela.querySelector('.tempo'))).toBe('00:11,0 de 00:20,0');
    expect(texto(tela.querySelector('.etiqueta-do-evento'))).toBe('Freada');
    const ultima = mapas[0].posicoes[mapas[0].posicoes.length - 1]!;
    expect(ultima[0]).toBeCloseTo(-19.9811, 6);

    botao('Ir para a freada').click();
    await atualizar();
    expect(texto(tela.querySelector('.tempo'))).toBe('00:09,5 de 00:20,0');

    const proximo = Array.from(tela.querySelectorAll('a')).find((a) =>
      texto(a).startsWith('Próximo para tratar'),
    )!;
    expect(texto(proximo)).toBe('Próximo para tratar: cochilo de Reginaldo');
    expect(proximo.getAttribute('href')).toBe('/fadiga/c2');
    expect(Array.from(tela.querySelectorAll('.outros-sinais li')).map(blocos)).toEqual([
      'Descanso curto hoje Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00.',
    ]);
    expect(texto(tela.querySelector('.historico li'))).toContain('Telemetria do ônibus 1001');
  });

  it('045c CA-6: o cochilo mostra os metros de olhos fechados e os alertas da mesma viagem, sem mapa nem frontal', async () => {
    await abrirEvento(COCHILO);
    expect(blocos(tela.querySelector('.destaque-dos-metros'))).toContain(
      'De olhos fechados, o ônibus andou 41 metros',
    );
    expect(texto(tela.querySelector('.extra'))).toBe('É o 2º alerta dele nesta viagem.');
    expect(tela.querySelector('.regua-de-g')).toBeNull();
    expect(tela.querySelectorAll('canvas')).toHaveLength(1);
    expect(mapas).toHaveLength(0);
    expect(texto(tela.querySelector('.nesta-viagem h3'))).toBe('Nesta viagem · volta 047');
    expect(Array.from(tela.querySelectorAll('.nesta-viagem li')).map(blocos)).toEqual([
      '22:36 · Bocejos repetidos Leve · Praça do Cardoso',
      '22:41 · Cochilo ao volante Grave · este evento',
    ]);
    expect(texto(tela.querySelector('.dica'))).toBe('Arraste no gráfico para mover o vídeo.');
    const proximo = Array.from(tela.querySelectorAll('a')).find((a) =>
      texto(a).startsWith('Próximo para tratar'),
    )!;
    expect(texto(proximo)).toBe('Próximo para tratar: freada de Robson');
  });

  it('RN-7: Reproduzir avança a linha do tempo pelos quadros do navegador e para no fim do trecho', async () => {
    const quadros: FrameRequestCallback[] = [];
    const rafOriginal = window.requestAnimationFrame;
    const cancelarOriginal = window.cancelAnimationFrame;
    window.requestAnimationFrame = (f: FrameRequestCallback) => quadros.push(f);
    window.cancelAnimationFrame = () => undefined;
    try {
      await abrirEvento(FREADA);
      tela.querySelector<HTMLButtonElement>('.play')!.click();
      await atualizar();
      expect(tela.querySelector('.play')!.getAttribute('aria-label')).toBe('Pausar');
      const rodar = (agora: number) => quadros.splice(0).forEach((f) => f(agora));
      rodar(1000);
      rodar(3000);
      await atualizar();
      expect(texto(tela.querySelector('.tempo'))).toBe('00:09,0 de 00:20,0');
      rodar(30000);
      await atualizar();
      expect(texto(tela.querySelector('.tempo'))).toBe('00:20,0 de 00:20,0');
      expect(tela.querySelector('.play')!.getAttribute('aria-label')).toBe('Reproduzir');
    } finally {
      window.requestAnimationFrame = rafOriginal;
      window.cancelAnimationFrame = cancelarOriginal;
    }
  });

  it('045c CA-7: a tratativa é obrigatória para tratar; tratado, sobra só "Voltar para análise"', async () => {
    await abrirEvento(FREADA, 'trafego');
    expect(botao('Colocar em análise')).toBeTruthy();
    expect(botao('Falso alarme')).toBeTruthy();
    botao('Marcar como tratado').click();
    const pedido = http.expectOne('/api/fadiga/eventos/f1/situacao');
    expect(pedido.request.body).toEqual({ situacao: 'tratado', texto: '', versao: 0 });
    pedido.flush(
      { erros: { texto: 'Escreva o que foi feito com o motorista.' } },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await atualizar();
    expect(texto(tela.querySelector('.erro'))).toBe('Escreva o que foi feito com o motorista.');
    expect(tela.querySelector('#texto-da-tratativa')!.getAttribute('aria-invalid')).toBe('true');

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
    expect(texto(tela.querySelector('.historico li'))).toContain('Júlio Ramos');
    expect(texto(tela.querySelector('label[for="texto-da-tratativa"]'))).toBe(
      'Motivo para reabrir',
    );
    expect(botao('Voltar para análise')).toBeTruthy();
    expect(botao('Marcar como tratado')).toBeUndefined();
  });

  it('045c CA-7: o administrativo vê o evento sem os botões de tratativa', async () => {
    await abrirEvento(FREADA, 'administrativo');
    expect(tela.querySelector('#texto-da-tratativa')).toBeNull();
    expect(botao('Marcar como tratado')).toBeUndefined();
    expect(texto(tela.querySelector('.lateral'))).toContain('Sem tratativa registrada.');
  });

  it('045c CA-8: o descanso curto mostra quanto faltou, a régua das 24 horas e a escala, sem tratativa', async () => {
    await abrir('/fadiga/descanso/m24/2026-10-06');
    http.expectOne('/api/fadiga/descanso/m24/2026-10-06').flush(DESCANSO);
    http.expectOne('/api/fadiga/eventos?periodo=7').flush(LISTA);
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Descanso curto · Paulo Barbosa');
    expect(texto(tela.querySelector('.o-que-houve .principal'))).toBe(DESCANSO.frase);
    expect(texto(tela.querySelector('.faltou'))).toContain('Faltou 1:10 de descanso');
    expect(blocos(tela.querySelector('.fatos'))).toContain('Quando Hoje, saída às 18:05');
    expect(blocos(tela.querySelector('.fatos'))).toContain(
      'Janela olhada Ontem 18:05 → hoje 18:05',
    );
    expect(tela.querySelectorAll('.regua .viagem')).toHaveLength(3);
    expect(tela.querySelector('.regua .descanso')).not.toBeNull();
    expect(Array.from(tela.querySelectorAll('.viagens-da-regua li')).map(blocos)).toEqual([
      'Ontem Volta 046 · linha 101 B Horário previsto 22:05 – 23:20',
      'Hoje Ida 017 · linha 402 ADM Horário previsto 07:25 – 07:50',
      'Descanso Maior intervalo sem viagem É o valor que entra na conta 07:50 – 17:40 · 9:50',
      'Hoje Volta 037 · linha 402 ADM A viagem que dispara o alerta Saída 18:05',
    ]);
    const escala = Array.from(tela.querySelectorAll('a')).find(
      (a) => texto(a) === 'Abrir a escala do dia',
    )!;
    expect(escala.getAttribute('href')).toBe('/escala');
    expect(tela.querySelector('#texto-da-tratativa')).toBeNull();
    expect(texto(tela.querySelector('.outros-sinais'))).toContain('Freada brusca · Novo');
  });

  it('CA-7 da 045: a manutenção vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/fadiga', 'manutencao');
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Acesso não autorizado');
    http.expectNone('/api/fadiga/eventos?periodo=hoje');
  });
});
